/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- share cards draw their own dark palette */
import {
  Component,
  FC,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  Alert,
  Animated,
  Easing,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video"
import type { Clip, MotionSpec, Scene } from "@app-factory/motion-cards"
import { captureError, track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Circle } from "react-native-svg"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { MotionScene, type DrawVideo } from "./MotionPreview"
import { PosterView } from "./PosterView"
import { getSession, type Session } from "./sessions"
import {
  canFitSideBySide,
  hasRealProgress,
  openInInstagram,
  previewSkeleton,
  renderTemplate,
  saveToPhotos,
  shareFile,
  type PreviewSkeleton,
  type Rendered,
} from "./share"
import {
  availableTemplates,
  bestTake,
  buildShareSpec,
  defaultPicks,
  takeNumber,
  type TemplateInfo,
} from "./shareTemplates"
import { SkeletonOverlay } from "./SkeletonOverlay"
import { removeShareFiles } from "./storage"
import { useStopOnLeave } from "./useStopOnLeave"

interface Props extends AppStackScreenProps<"Share"> {}

const RED = "#E1002D"
/** The smallest the preview card gets before the screen scrolls instead. */
const MIN_CARD_H = 300
const GREEN = "#10B981"
const GREY = "#A1A1AA"
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ICON = require("../../assets/images/app-icon-ios.png")

type Action = "download" | "share" | "instagram"
type Making = {
  action: Action
  phase: "making" | "done"
  startedAt: number
  /** Rough length of the video, for the progress guess on build 7. */
  seconds: number
}

/**
 * Share: swipe through templates (progress, before and after, best take, side by side, journey,
 * step learned, my take), pick the takes, then download or share. Videos are made on the phone.
 */
export const ShareScreen: FC<Props> = function ShareScreen({ navigation, route }) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const { sessionId, takeId } = route.params
  const [session] = useState<Session | undefined>(() => getSession(sessionId))
  const templates = useMemo(() => (session ? availableTemplates(session) : []), [session])
  const [index, setIndex] = useState(() => {
    if (!session) return 0
    const best = templates.findIndex((t) => t.id === "best")
    return best >= 0 && session.takes.length > 1 ? best : 0
  })
  const template = templates[index] ?? templates[0]
  const [picks, setPicks] = useState<Record<string, string[]>>({})
  // Off until asked for; when on it's always the coloured one.
  const [skeletonOn, setSkeletonOn] = useState(false)
  // Side by side: both videos whole, or zoomed in to fill.
  const [wholeVideos, setWholeVideos] = useState(true)
  const [making, setMaking] = useState<Making | null>(null)
  const [progress, setProgress] = useState(0)
  const [skel, setSkel] = useState<PreviewSkeleton | null>(null)
  const [skelLoading, setSkelLoading] = useState(false)
  const rendered = useRef(new Map<string, Rendered>())
  const scroller = useRef<ScrollView>(null)

  // The card takes whatever height the controls under it leave, so nothing overlaps on any phone
  // or text size; below MIN_CARD_H the screen scrolls instead.
  const [stageH, setStageH] = useState(() => Math.round(height * 0.5))
  const cardH = Math.round(Math.max(MIN_CARD_H, Math.min(stageH - 8, (width * 0.72 * 16) / 9)))
  const cardW = Math.round((cardH * 9) / 16)
  const gap = 14
  const side = (width - cardW) / 2

  const skeletonMode = skeletonOn && template?.skeleton ? "colors" : "off"
  const fit = !!template?.layouts && canFitSideBySide && wholeVideos

  const currentPicks = useMemo(() => {
    if (!session || !template) return []
    return picks[template.id] ?? defaultPicks(session, template.id, takeId)
  }, [picks, session, template, takeId])

  const spec = useMemo(() => {
    if (!session || !template) return null
    return buildShareSpec({
      session,
      template: template.id,
      picks: currentPicks,
      skeleton: skeletonMode,
      fit,
    })
  }, [session, template, currentPicks, skeletonMode, fit])

  // The other cards show a still cover; work their specs out once, not on every redraw.
  const coverSpecs = useMemo(() => {
    const out = new Map<string, MotionSpec>()
    if (!session) return out
    for (const t of templates) {
      out.set(
        t.id,
        buildShareSpec({
          session,
          template: t.id,
          picks: picks[t.id] ?? defaultPicks(session, t.id, takeId),
          skeleton: "off",
          fit: !!t.layouts && canFitSideBySide && wholeVideos,
        }),
      )
    }
    return out
  }, [session, templates, picks, takeId, wholeVideos])

  const playerA = useVideoPlayer(null, (p) => {
    p.muted = true
  })
  const playerB = useVideoPlayer(null, (p) => {
    p.muted = true
  })
  useStopOnLeave([playerA, playerB])
  // Which clip each shared player holds. Kept here, not per card, because every card uses the
  // same two players: a card coming back must not trust what it loaded before.
  const loaded = useRef<[string | null, string | null]>([null, null])

  // Share videos made here are kept only while the screen is open; Photos has the saved copy.
  useEffect(() => {
    const made = rendered.current
    return () => {
      const uris = [...made.values()].map((r) => r.uri)
      setTimeout(() => removeShareFiles(uris), 15_000)
    }
  }, [])

  useEffect(() => {
    if (template) track("share_template_viewed", { template: template.id })
  }, [template])

  // The preview's skeleton: the same poses the export draws.
  useEffect(() => {
    if (!skeletonOn || !template?.skeleton) {
      setSkel(null)
      return
    }
    let live = true
    setSkelLoading(true)
    previewSkeleton(sessionId, template.id, currentPicks)
      .then((s) => live && setSkel(s))
      .catch(() => live && setSkel(null))
      .finally(() => live && setSkelLoading(false))
    return () => {
      live = false
    }
  }, [skeletonOn, template, currentPicks, sessionId])

  // A progress guess on build 7, whose renderer doesn't report back.
  useEffect(() => {
    if (!making || making.phase !== "making" || hasRealProgress) return
    const expected = Math.max(2.5, making.seconds * 0.9)
    const id = setInterval(() => {
      const elapsed = (Date.now() - making.startedAt) / 1000
      setProgress(0.92 * (1 - Math.exp((-2.2 * elapsed) / expected)))
    }, 120)
    return () => clearInterval(id)
  }, [making])

  const scrollTo = useCallback(
    (i: number) => {
      const next = Math.max(0, Math.min(templates.length - 1, i))
      scroller.current?.scrollTo({ x: next * (cardW + gap), animated: true })
      setIndex(next)
    },
    [cardW, templates.length],
  )

  function onScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + gap))
    if (i !== index && i >= 0 && i < templates.length) {
      haptics.select()
      setIndex(i)
    }
  }

  function togglePick(id: string) {
    if (!session || !template || template.picks === 0 || making) return
    haptics.select()
    setPicks((all) => {
      const now = all[template.id] ?? defaultPicks(session, template.id, takeId)
      let next: string[]
      if (template.picks === 1) next = [id]
      else if (now.includes(id)) next = now.length > 1 ? now.filter((x) => x !== id) : now
      else next = now.length >= 2 ? [now[1], id] : [...now, id]
      // Keep Before and after in the order they were danced.
      const order = session.takes.map((t) => t.id)
      next.sort((a, b) => order.indexOf(a) - order.indexOf(b))
      return { ...all, [template.id]: next }
    })
  }

  async function make(action: Action): Promise<Rendered | null> {
    if (!template || !spec || making) return null
    const key = `${template.id}|${currentPicks.join(",")}|${skeletonMode}|${fit ? "fit" : "fill"}`
    const hit = rendered.current.get(key)
    const seconds = spec.scenes.reduce((s, x) => s + x.duration, 0)
    playerA.pause()
    playerB.pause()
    setProgress(hit ? 1 : 0)
    setMaking({ action, phase: "making", startedAt: Date.now(), seconds })
    if (hit) return hit
    const started = Date.now()
    track("share_render_started", { template: template.id, skeleton: skeletonMode, fit })
    try {
      const out = await renderTemplate(sessionId, template.id, currentPicks, skeletonMode, {
        fit,
        onProgress: (f) => setProgress((p) => Math.max(p, Math.min(1, f))),
      })
      rendered.current.set(key, out)
      setProgress(1)
      track("share_rendered", {
        template: template.id,
        skeleton: skeletonMode,
        fit,
        seconds: Math.round((Date.now() - started) / 100) / 10,
      })
      return out
    } catch (e) {
      setMaking(null)
      track("share_render_failed", {
        template: template.id,
        reason: e instanceof Error ? e.message.slice(0, 120) : "unknown",
      })
      Alert.alert("Couldn't make it", e instanceof Error ? e.message : "Please try again.")
      return null
    }
  }

  function finish(text: "saved" | "close") {
    if (text === "close") {
      setMaking(null)
      return
    }
    haptics.success()
    setMaking((m) => (m ? { ...m, phase: "done" } : m))
    setTimeout(() => setMaking(null), 1500)
  }

  async function onDownload() {
    const out = await make("download")
    if (!out) return
    try {
      await saveToPhotos(out.uri)
      track("share_saved", { template: template?.id, skeleton: skeletonMode, fit })
      finish("saved")
    } catch (e) {
      setMaking(null)
      Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
    }
  }

  async function onShare() {
    const out = await make("share")
    if (!out) return
    finish("close")
    track("share_more", { template: template?.id, skeleton: skeletonMode, fit })
    shareFile(out.uri).catch(() => undefined)
  }

  async function onInstagram() {
    const out = await make("instagram")
    if (!out) return
    track("share_instagram", { template: template?.id, skeleton: skeletonMode, fit })
    try {
      const opened = await openInInstagram(out.uri)
      if (opened) finish("close")
      else {
        finish("saved")
        Alert.alert("Instagram isn't on this phone", "The video is saved in Photos.")
      }
    } catch (e) {
      setMaking(null)
      Alert.alert("Couldn't open Instagram", e instanceof Error ? e.message : "Please try again.")
    }
  }

  function onMore() {
    Alert.alert("More", undefined, [
      { text: "Open in Instagram", onPress: () => void onInstagram() },
      { text: "Cancel", style: "cancel" },
    ])
  }

  if (!session || !template || !spec) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12, alignItems: "center" }]}>
        <Text style={styles.muted}>Record a take first, then share it from here.</Text>
        <PressableScale onPress={() => navigation.goBack()}>
          <Text style={[styles.title, { marginTop: 16 }]}>Close</Text>
        </PressableScale>
      </View>
    )
  }

  const best = bestTake(session)
  const total = spec.scenes.reduce((s, x) => s + x.duration, 0)
  const meta =
    template.kind === "image"
      ? "Picture · fits an Instagram Story"
      : template.id === "mine"
        ? "Your video, nothing added"
        : `About ${Math.max(1, Math.round(total))} s video · with the music`
  const showLayout = template.layouts && canFitSideBySide

  const busy = !!making
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <PressableScale
          onPress={() => navigation.goBack()}
          accessibilityLabel="Close"
          testID="share-close"
        >
          <View style={styles.round}>
            <Icon name="close" size={18} color="#fff" />
          </View>
        </PressableScale>
        <View style={styles.topActions}>
          <PressableScale
            onPress={onMore}
            accessibilityLabel="More"
            testID="share-more"
            disabled={busy}
          >
            <View style={styles.round}>
              <Icon name="more" size={18} color="#fff" />
            </View>
          </PressableScale>
          <PressableScale
            onPress={onShare}
            accessibilityLabel="Share"
            testID="share-share"
            disabled={busy}
          >
            <View style={styles.round}>
              <Icon name="share" size={18} color="#fff" />
            </View>
          </PressableScale>
          <PressableScale
            onPress={onDownload}
            haptic="press"
            testID="share-download"
            accessibilityLabel="Download"
            disabled={busy}
          >
            <View style={styles.primary}>
              <Icon name="download" size={16} color="#fff" />
              <Text style={styles.primaryText} maxFontSizeMultiplier={1.2}>
                Download
              </Text>
            </View>
          </PressableScale>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(insets.bottom, 12) + 8 }}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!busy}
      >
        <View
          style={[styles.cardStage, { minHeight: MIN_CARD_H + 8 }]}
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height)
            setStageH((old) => (Math.abs(old - h) > 1 ? h : old))
          }}
        >
          <ScrollView
            ref={scroller}
            horizontal
            scrollEnabled={!busy}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + gap}
            decelerationRate="fast"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: side, gap }}
            contentOffset={{ x: index * (cardW + gap), y: 0 }}
            onMomentumScrollEnd={onScrollEnd}
          >
            {templates.map((t, i) => (
              <PressableScale
                key={t.id}
                onPress={() => scrollTo(i)}
                haptic="select"
                scaleTo={1}
                disabled={busy}
              >
                <View
                  style={{
                    width: cardW,
                    height: cardH,
                    borderRadius: 18,
                    overflow: "hidden",
                    backgroundColor: "#1a1a1d",
                    opacity: i === index ? 1 : 0.5,
                  }}
                >
                  <PreviewBoundary info={t} resetKey={`${t.id}|${fit}|${skeletonMode}`}>
                    <TemplatePreview
                      session={session}
                      info={t}
                      active={i === index}
                      paused={busy}
                      spec={i === index && spec ? spec : (coverSpecs.get(t.id) ?? spec!)}
                      width={cardW}
                      playerA={playerA}
                      playerB={playerB}
                      loaded={loaded}
                      skel={i === index ? skel : null}
                    />
                  </PreviewBoundary>
                  {i === index && making ? <MakingGlow done={making.phase === "done"} /> : null}
                </View>
              </PressableScale>
            ))}
          </ScrollView>
        </View>

        <View style={styles.nav}>
          <PressableScale
            onPress={() => scrollTo(index - 1)}
            haptic="select"
            disabled={busy || index === 0}
            accessibilityLabel="Previous template"
            testID="share-prev"
          >
            <View style={[styles.arrow, index === 0 && styles.arrowOff]}>
              <Icon name="back" size={18} color="#fff" />
            </View>
          </PressableScale>
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.25}>
              {template.name}
            </Text>
            <Text style={styles.count} maxFontSizeMultiplier={1.2} testID="share-count">
              {index + 1} of {templates.length}
            </Text>
          </View>
          <PressableScale
            onPress={() => scrollTo(index + 1)}
            haptic="select"
            disabled={busy || index >= templates.length - 1}
            accessibilityLabel="Next template"
            testID="share-next"
          >
            <View style={[styles.arrow, index >= templates.length - 1 && styles.arrowOff]}>
              <Icon name="chevron-right" size={18} color="#fff" />
            </View>
          </PressableScale>
        </View>
        <View style={styles.dots}>
          {templates.map((t, i) => (
            <View key={t.id} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
        <Text style={[styles.muted, styles.blurb]} numberOfLines={2} maxFontSizeMultiplier={1.25}>
          {template.blurb} · {meta}
        </Text>

        {template.skeleton || showLayout ? (
          <View style={styles.settings}>
            {template.skeleton ? (
              <PressableScale
                onPress={() => setSkeletonOn((v) => !v)}
                haptic="select"
                accessibilityLabel={`Add skeleton ${skeletonOn ? "on" : "off"}`}
                testID="share-skeleton"
                disabled={busy}
              >
                <View style={[styles.chip, skeletonOn && styles.chipOn]}>
                  <Icon name="skeleton" size={14} color={skeletonOn ? "#111" : "#fff"} />
                  <Text
                    style={[styles.chipText, skeletonOn && { color: "#111" }]}
                    maxFontSizeMultiplier={1.2}
                  >
                    {skelLoading ? "Adding skeleton…" : "Add skeleton"}
                  </Text>
                  <View style={[styles.switch, skeletonOn && styles.switchOn]}>
                    <View style={[styles.knob, skeletonOn && styles.knobOn]} />
                  </View>
                </View>
              </PressableScale>
            ) : null}
            {showLayout ? (
              <PressableScale
                onPress={() => setWholeVideos((v) => !v)}
                haptic="select"
                accessibilityLabel={wholeVideos ? "Whole videos" : "Zoomed in"}
                testID="share-layout"
                disabled={busy}
              >
                <View style={styles.chip}>
                  <Icon name="split" size={14} color="#fff" />
                  <Text style={styles.chipText} maxFontSizeMultiplier={1.2}>
                    {wholeVideos ? "Whole videos" : "Zoomed in"}
                  </Text>
                </View>
              </PressableScale>
            ) : null}
          </View>
        ) : null}

        <View style={styles.pickArea}>
          {template.picks > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.takeRow}
              style={styles.noShrink}
            >
              {session.takes.map((t) => {
                const on = currentPicks.includes(t.id)
                const n = takeNumber(session, t)
                let tag: string | null = null
                if (template.picks === 2 && on) tag = currentPicks[0] === t.id ? "Before" : "After"
                else if (best && t.id === best.id && session.takes.length > 1) tag = "Best"
                return (
                  <PressableScale
                    key={t.id}
                    onPress={() => togglePick(t.id)}
                    testID={`share-take-${n}`}
                  >
                    <View style={[styles.take, on && styles.takeOn]}>
                      <Text style={styles.takeTitle} maxFontSizeMultiplier={1.2}>
                        Take {n}
                      </Text>
                      <Text
                        style={[styles.takeScore, on && { color: "#fff" }]}
                        maxFontSizeMultiplier={1.2}
                      >
                        {t.score ? String(t.score.score) : "No score"}
                      </Text>
                      {tag ? (
                        <View
                          style={[
                            styles.tag,
                            tag === "Best" && !on && { backgroundColor: "#3a3a40" },
                          ]}
                        >
                          <Text style={styles.tagText} maxFontSizeMultiplier={1.2}>
                            {tag}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </PressableScale>
                )
              })}
            </ScrollView>
          ) : (
            <Text
              style={[styles.muted, { textAlign: "center", paddingHorizontal: 24 }]}
              maxFontSizeMultiplier={1.25}
            >
              {template.id === "journey"
                ? `Uses ${Math.min(6, session.takes.length)} of your ${session.takes.length} takes, first to last.`
                : `All ${session.takes.length} takes, with their scores.`}
            </Text>
          )}
        </View>
      </ScrollView>

      {making ? (
        <MakingPanel
          making={making}
          progress={progress}
          kind={template.kind}
          name={template.name}
          skeleton={skeletonMode !== "off"}
          bottom={insets.bottom}
        />
      ) : null}
    </View>
  )
}

/** A red edge that breathes round the card while it's being made, green once saved. */
function MakingGlow({ done }: { done: boolean }) {
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    )
    if (done) pulse.setValue(1)
    else loop.start()
    return () => loop.stop()
  }, [pulse, done])
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: 18,
          borderWidth: 3,
          borderColor: done ? GREEN : RED,
          opacity: pulse,
        },
      ]}
    />
  )
}

/** The steps a video goes through, named for what's happening at that point. */
function stageFor(f: number, skeleton: boolean, kind: "image" | "video"): string {
  if (kind === "image") return "Drawing your progress"
  if (f < 0.2) return "Lining up your takes"
  if (f < 0.55) return skeleton ? "Drawing the moves" : "Framing every shot"
  if (f < 0.8) return "Adding the music"
  return "Finishing up"
}

/** Slides up over the controls while the video is made: a ring, what's happening, then Saved. */
function MakingPanel({
  making,
  progress,
  kind,
  name,
  skeleton,
  bottom,
}: {
  making: Making
  progress: number
  kind: "image" | "video"
  name: string
  skeleton: boolean
  bottom: number
}) {
  const rise = useRef(new Animated.Value(0)).current
  const ring = useRef(new Animated.Value(0)).current
  const pop = useRef(new Animated.Value(0)).current
  const done = making.phase === "done"
  useEffect(() => {
    Animated.spring(rise, {
      toValue: 1,
      useNativeDriver: true,
      damping: 18,
      stiffness: 180,
    }).start()
  }, [rise])
  useEffect(() => {
    Animated.timing(ring, {
      toValue: done ? 1 : progress,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [ring, progress, done])
  useEffect(() => {
    if (done) Animated.spring(pop, { toValue: 1, useNativeDriver: true, damping: 9 }).start()
  }, [done, pop])

  const R = 34
  const C = 2 * Math.PI * R
  const offset = ring.interpolate({ inputRange: [0, 1], outputRange: [C, 0] })
  const pct = Math.round((done ? 1 : progress) * 100)
  const title = done
    ? making.action === "download"
      ? "Saved to Photos"
      : "Saved"
    : kind === "image"
      ? `Making your ${name} picture`
      : `Making your ${name} video`

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-only">
      <Animated.View
        style={[
          styles.makingSheet,
          {
            paddingBottom: Math.max(bottom, 16) + 12,
            transform: [
              { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [260, 0] }) },
            ],
          },
        ]}
        testID="share-busy"
      >
        <View style={styles.ringWrap}>
          <Svg width={84} height={84}>
            <Circle cx={42} cy={42} r={R} stroke="#2e2e33" strokeWidth={6} fill="none" />
            <AnimatedCircle
              cx={42}
              cy={42}
              r={R}
              stroke={done ? GREEN : RED}
              strokeWidth={6}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${C} ${C}`}
              strokeDashoffset={offset}
              rotation={-90}
              origin="42, 42"
            />
          </Svg>
          <View style={styles.ringCenter}>
            {done ? (
              <Animated.View style={{ transform: [{ scale: pop }] }}>
                <Icon name="check" size={30} color={GREEN} />
              </Animated.View>
            ) : (
              <Text style={styles.pct}>{pct}%</Text>
            )}
          </View>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.busyTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.stage}>
            {done ? "Ready to post anywhere." : stageFor(progress, skeleton, kind)}
          </Text>
          {!done ? (
            <Text style={styles.mutedSmall}>Made on your phone, so keep MirrorStep open.</Text>
          ) : null}
        </View>
      </Animated.View>
    </View>
  )
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

/**
 * Keeps a preview that fails inside its own card: the card says so and the rest of the screen
 * keeps working, instead of the error taking the whole screen down. Tries again when the template
 * or a setting changes.
 */
class PreviewBoundary extends Component<
  { info: TemplateInfo; resetKey: string; children: ReactNode },
  { failedKey: string | null }
> {
  state = { failedKey: null as string | null }
  static getDerivedStateFromError() {
    return { failedKey: "pending" }
  }
  componentDidCatch(error: Error) {
    this.setState({ failedKey: this.props.resetKey })
    track("share_preview_failed", {
      template: this.props.info.id,
      key: this.props.resetKey,
      reason: error.message.slice(0, 120),
    })
    captureError(error, { area: "share-preview", template: this.props.info.id })
  }
  render() {
    const { failedKey } = this.state
    const failed = failedKey === "pending" || failedKey === this.props.resetKey
    if (!failed) return this.props.children
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20 }}>
        <Text style={styles.name}>{this.props.info.name}</Text>
        <Text style={[styles.muted, { textAlign: "center", marginTop: 6 }]}>
          This preview couldn&apos;t play. Download still works.
        </Text>
      </View>
    )
  }
}

/** A template's live preview: the same layers the phone renders, with the videos playing muted. */
function TemplatePreview({
  session,
  info,
  active,
  paused,
  spec,
  width,
  playerA,
  playerB,
  loaded,
  skel,
}: {
  session: Session
  info: TemplateInfo
  active: boolean
  paused: boolean
  spec: MotionSpec
  width: number
  playerA: VideoPlayer
  playerB: VideoPlayer
  loaded: { current: [string | null, string | null] }
  skel: PreviewSkeleton | null
}) {
  const scenes = spec.scenes
  const [sceneIndex, setSceneIndex] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const key = JSON.stringify(scenes.map((s) => [s.duration, s.clips?.map((c) => [c.uri, c.start])]))
  const playing = active && !paused

  useEffect(() => {
    setSceneIndex(0)
    setElapsed(0)
  }, [key, active])

  const scene: Scene | undefined = scenes[sceneIndex]

  // Play this scene's clips, step the clock, then move on.
  useEffect(() => {
    if (!playing || !scene) {
      if (active) {
        playerA.pause()
        playerB.pause()
      }
      return
    }
    let cancelled = false
    const started = Date.now() - elapsed * 1000
    const clips = scene.clips ?? []
    const players = [playerA, playerB]
    ;(async () => {
      for (let k = 0; k < 2; k++) {
        const p = players[k]
        const c = clips[k]
        if (!c || isStill(c)) {
          p.pause()
          continue
        }
        try {
          if (loaded.current[k] !== c.uri) {
            await p.replaceAsync(c.uri)
            loaded.current[k] = c.uri
          }
          if (cancelled) return
          p.currentTime = c.start + elapsed * c.rate
          p.playbackRate = Math.max(0.25, Math.min(2, c.rate))
          p.muted = true
          p.play()
        } catch {
          // A clip that won't load leaves its pane dark; the export reports real errors.
        }
      }
    })()
    let frame = 0
    let last = 0
    const step = (now: number) => {
      if (cancelled) return
      // About 30 frames a second is smooth enough and keeps the phone cool.
      if (now - last > 32) {
        last = now
        const e = (Date.now() - started) / 1000
        if (e >= scene.duration) {
          setElapsed(0)
          setSceneIndex((i) => (i + 1) % Math.max(1, scenes.length))
          return
        }
        setElapsed(e)
      }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
    // elapsed is read only when a scene starts or resumes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, scene, scenes.length, playerA, playerB])

  if (!scene) return <EmptyPreview info={info} />
  const shown: Scene = active ? scene : (scenes.find((s) => s.cover) ?? scenes[0])
  const t = active ? elapsed : shown.clips?.length ? 1.2 : shown.duration

  /** A clip's video with its skeleton on top, mirrored together when the clip is. */
  const video: DrawVideo = (layer, clip, fit) => {
    if (!clip) return null
    if (isStill(clip)) {
      return (
        <PosterView title={clip.posterTitle ?? session.title} posterUri={clip.posterUri} compact />
      )
    }
    if (!active) return null
    const player = layer.clip === 0 ? playerA : playerB
    const ref = clip.uri === session.videoUri
    const poses = ref ? skel?.reference : skel?.takes[clip.uri]?.poses
    const limbs = ref ? null : skel?.takes[clip.uri]?.limbs
    const showSkeleton = spec.skeleton !== "off" && layer.skeleton !== false
    return (
      <View
        style={[StyleSheet.absoluteFill, clip.mirrored ? { transform: [{ scaleX: -1 }] } : null]}
      >
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit={fit}
          nativeControls={false}
          allowsPictureInPicture={false}
        />
        {showSkeleton && poses ? (
          <SkeletonOverlay
            track={poses}
            getTime={() => readTime(player)}
            fit={fit}
            limbs={spec.skeleton === "colors" ? limbs : null}
          />
        ) : null}
      </View>
    )
  }

  return <MotionScene scene={shown} t={t} width={width} icon={ICON} video={video} />
}

/** A player that was just released throws when read; treat that as no time yet. */
function readTime(p: VideoPlayer): number {
  try {
    return p.currentTime
  } catch {
    return Number.NaN
  }
}

/** A clip that shows a still, like a song's cover, in place of video. */
function isStill(c: Clip): boolean {
  return !!c.posterUri || !!c.posterTitle
}

function EmptyPreview({ info }: { info: TemplateInfo }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20 }}>
      <Text style={styles.name}>{info.name}</Text>
      <Text style={[styles.muted, { textAlign: "center" }]}>{info.blurb}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  arrow: {
    alignItems: "center",
    backgroundColor: "rgba(40,40,46,0.96)",
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  arrowOff: { opacity: 0.3 },
  blurb: { marginTop: 8, paddingHorizontal: 32, textAlign: "center" },
  busyTitle: { color: "#fff", fontSize: 17, fontWeight: "700", lineHeight: Math.round(17 * 1.22) },
  cardStage: { alignItems: "center", flex: 1, justifyContent: "center" },
  chip: {
    alignItems: "center",
    backgroundColor: "rgba(40,40,46,0.96)",
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
  },
  chipOn: { backgroundColor: "#fff", borderColor: "#fff" },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600", lineHeight: Math.round(13 * 1.22) },
  count: { color: GREY, fontSize: 12, fontWeight: "600", lineHeight: Math.round(12 * 1.22) },
  dot: { backgroundColor: "rgba(255,255,255,0.25)", borderRadius: 3, height: 6, width: 6 },
  dotOn: { backgroundColor: "#fff", width: 16 },
  dots: { flexDirection: "row", gap: 5, justifyContent: "center", marginTop: 10 },
  info: { alignItems: "center", flex: 1, gap: 2 },
  knob: { backgroundColor: "#fff", borderRadius: 6, height: 12, width: 12 },
  knobOn: { backgroundColor: "#fff", transform: [{ translateX: 10 }] },
  makingSheet: {
    alignItems: "center",
    backgroundColor: "#18181b",
    borderColor: "rgba(255,255,255,0.08)",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    flexDirection: "row",
    gap: 18,
    left: 0,
    paddingHorizontal: 22,
    paddingTop: 22,
    position: "absolute",
    right: 0,
  },
  muted: { color: GREY, fontSize: 13, lineHeight: Math.round(13 * 1.22) },
  mutedSmall: { color: GREY, fontSize: 12, lineHeight: 16 },
  name: { color: "#fff", fontSize: 20, fontWeight: "800", lineHeight: Math.round(20 * 1.22) },
  nav: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
    paddingHorizontal: 20,
  },
  noShrink: { flexGrow: 0, flexShrink: 0 },
  pct: {
    color: "#fff",
    fontSize: 18,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
    lineHeight: 22,
  },
  pickArea: { flexShrink: 0, justifyContent: "center", marginTop: 4, minHeight: 72 },
  primary: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 18,
    flexDirection: "row",
    gap: 6,
    height: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  primaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
    lineHeight: Math.round(15 * 1.22),
  },
  ringCenter: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ringWrap: { height: 84, width: 84 },
  root: { backgroundColor: "#0b0b0d", flex: 1 },
  round: {
    alignItems: "center",
    backgroundColor: "#2e2e33",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  settings: {
    flexDirection: "row",
    flexShrink: 0,
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    marginTop: 12,
    paddingHorizontal: 16,
  },
  stage: { color: "#e4e4e7", fontSize: 14, fontWeight: "600", lineHeight: 18 },
  switch: {
    backgroundColor: "#55555c",
    borderRadius: 8,
    height: 16,
    justifyContent: "center",
    paddingHorizontal: 2,
    width: 28,
  },
  switchOn: { backgroundColor: RED },
  tag: {
    backgroundColor: RED,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    position: "absolute",
    right: 6,
    top: -8,
  },
  tagText: { color: "#fff", fontSize: 10, fontWeight: "700", lineHeight: Math.round(10 * 1.22) },
  take: {
    alignItems: "center",
    backgroundColor: "#2e2e33",
    borderRadius: 14,
    height: 58,
    justifyContent: "center",
    minWidth: 78,
    paddingHorizontal: 10,
  },
  takeOn: { backgroundColor: "#33262a", borderColor: RED, borderWidth: 2 },
  takeRow: { gap: 8, paddingHorizontal: 20, paddingTop: 10 },
  takeScore: { color: GREY, fontSize: 12, fontWeight: "600", lineHeight: Math.round(12 * 1.22) },
  takeTitle: { color: "#fff", fontSize: 14, fontWeight: "700", lineHeight: Math.round(14 * 1.22) },
  title: { color: "#fff", fontSize: 17, fontWeight: "700", lineHeight: Math.round(17 * 1.22) },
  topActions: { alignItems: "center", flexDirection: "row", gap: 8 },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
})
