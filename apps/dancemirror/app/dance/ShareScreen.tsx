/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- share cards draw their own dark palette */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Animated,
  Easing,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Circle, Path, Text as SvgText } from "react-native-svg"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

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
  type Progress,
  type SceneSpec,
  type TemplateInfo,
} from "./shareTemplates"
import { SkeletonOverlay } from "./SkeletonOverlay"
import { useStopOnLeave } from "./useStopOnLeave"

interface Props extends AppStackScreenProps<"Share"> {}

const RED = "#E1002D"
const GREEN = "#10B981"
const GREY = "#A1A1AA"
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ICON = require("../../assets/images/app-icon-ios.png")

/** Design frame of a share card, matching the phone renderer. */
const DESIGN_W = 360
const DESIGN_H = 640
/** Whole-video side by side: each pane is half the width and portrait, centred. */
const FIT_PANE_W = (DESIGN_W - 2) / 2
const FIT_PANE_H = (FIT_PANE_W * 16) / 9
const FIT_TOP = (DESIGN_H - FIT_PANE_H) / 2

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

  const cardW = Math.round(Math.min(width * 0.68, Math.max(200, (height - 400) * (9 / 16))))
  const cardH = Math.round((cardW * 16) / 9)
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

  const playerA = useVideoPlayer(null, (p) => {
    p.muted = true
  })
  const playerB = useVideoPlayer(null, (p) => {
    p.muted = true
  })
  useStopOnLeave([playerA, playerB])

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
      scroller.current?.scrollTo({ x: i * (cardW + gap), animated: true })
      setIndex(i)
    },
    [cardW],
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
        <Text style={styles.title}>Share</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={{ height: cardH + 26 }}>
        <ScrollView
          ref={scroller}
          horizontal
          scrollEnabled={!making}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + gap}
          decelerationRate="fast"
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
              disabled={!!making}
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
                <TemplatePreview
                  session={session}
                  info={t}
                  active={i === index}
                  paused={!!making}
                  spec={
                    i === index
                      ? spec
                      : buildShareSpec({
                          session,
                          template: t.id,
                          picks: picks[t.id] ?? defaultPicks(session, t.id, takeId),
                          skeleton: "off",
                          fit: t.layouts && canFitSideBySide && wholeVideos,
                        })
                  }
                  width={cardW}
                  playerA={playerA}
                  playerB={playerB}
                  skel={i === index ? skel : null}
                />
                {i === index && making ? <MakingGlow done={making.phase === "done"} /> : null}
              </View>
            </PressableScale>
          ))}
        </ScrollView>
        {(template.skeleton || showLayout) && !making ? (
          <View style={[styles.chipWrap, { top: cardH - 16 }]} pointerEvents="box-none">
            {template.skeleton ? (
              <PressableScale
                onPress={() => setSkeletonOn((v) => !v)}
                haptic="select"
                accessibilityLabel={`Skeleton ${skeletonOn ? "on" : "off"}`}
                testID="share-skeleton"
              >
                <View style={[styles.chip, skeletonOn && styles.chipOn]}>
                  <Icon name="skeleton" size={14} color={skeletonOn ? "#111" : "#fff"} />
                  <Text style={[styles.chipText, skeletonOn && { color: "#111" }]}>
                    {skelLoading ? "Skeleton…" : "Skeleton"}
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
              >
                <View style={styles.chip}>
                  <Icon name="split" size={14} color="#fff" />
                  <Text style={styles.chipText}>{wholeVideos ? "Whole videos" : "Zoomed in"}</Text>
                </View>
              </PressableScale>
            ) : null}
          </View>
        ) : null}
      </View>

      <View style={styles.info}>
        <Text style={styles.name}>{template.name}</Text>
        <Text style={[styles.muted, { textAlign: "center" }]}>
          {template.blurb} · {meta}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        style={{ flexGrow: 0 }}
      >
        {templates.map((t, i) => (
          <PressableScale
            key={t.id}
            onPress={() => scrollTo(i)}
            haptic="select"
            disabled={!!making}
          >
            <View style={[styles.tab, i === index && styles.tabOn]}>
              <Text style={[styles.tabText, i === index && { color: "#111" }]}>{t.name}</Text>
            </View>
          </PressableScale>
        ))}
      </ScrollView>

      <View style={styles.pickArea}>
        {template.picks > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.takeRow}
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
                    <Text style={styles.takeTitle}>Take {n}</Text>
                    <Text style={[styles.takeScore, on && { color: "#fff" }]}>
                      {t.score ? String(t.score.score) : "No score"}
                    </Text>
                    {tag ? (
                      <View
                        style={[
                          styles.tag,
                          tag === "Best" && !on && { backgroundColor: "#3a3a40" },
                        ]}
                      >
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ) : null}
                  </View>
                </PressableScale>
              )
            })}
          </ScrollView>
        ) : (
          <Text style={[styles.muted, { textAlign: "center", paddingHorizontal: 24 }]}>
            {template.id === "journey"
              ? `Uses ${Math.min(6, session.takes.length)} of your ${session.takes.length} takes, first to last.`
              : `All ${session.takes.length} takes, with their scores.`}
          </Text>
        )}
      </View>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        <PressableScale onPress={onShare} accessibilityLabel="Share" testID="share-share">
          <View style={styles.roundBig}>
            <Icon name="share" size={22} color="#fff" />
          </View>
        </PressableScale>
        <PressableScale
          onPress={onDownload}
          haptic="press"
          testID="share-download"
          style={{ flex: 1 }}
        >
          <View style={styles.primary}>
            <Icon name="download" size={20} color="#fff" />
            <Text style={styles.primaryText}>Download</Text>
          </View>
        </PressableScale>
        <PressableScale onPress={onMore} accessibilityLabel="More" testID="share-more">
          <View style={styles.roundBig}>
            <Icon name="more" size={22} color="#fff" />
          </View>
        </PressableScale>
      </View>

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

/** A template's live preview: the video scenes play muted, the cards show as they end. */
function TemplatePreview({
  session,
  info,
  active,
  paused,
  spec,
  width,
  playerA,
  playerB,
  skel,
}: {
  session: Session
  info: TemplateInfo
  active: boolean
  paused: boolean
  spec: ReturnType<typeof buildShareSpec>
  width: number
  playerA: VideoPlayer
  playerB: VideoPlayer
  skel: PreviewSkeleton | null
}) {
  const u = width / DESIGN_W
  const scenes = spec.scenes
  const [sceneIndex, setSceneIndex] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const loaded = useRef<[string | null, string | null]>([null, null])
  const key = JSON.stringify(scenes.map((s) => [s.kind, s.clips?.map((c) => [c.uri, c.start])]))
  const playing = active && !paused

  useEffect(() => {
    setSceneIndex(0)
    setElapsed(0)
  }, [key, active])

  const scene: SceneSpec | undefined = scenes[sceneIndex]

  // Play this scene's clips, then move on.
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
        if (!c || (k === 0 && scene.kind === "split" && session.kind === "audio")) {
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
    const tick = setInterval(() => setElapsed((Date.now() - started) / 1000), 200)
    const next = setTimeout(
      () => {
        setElapsed(0)
        setSceneIndex((i) => (i + 1) % Math.max(1, scenes.length))
      },
      Math.max(800, (scene.duration - elapsed) * 1000),
    )
    return () => {
      cancelled = true
      clearInterval(tick)
      clearTimeout(next)
    }
    // elapsed is read only when a scene starts or resumes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, scene, scenes.length, playerA, playerB, session.kind])

  if (!scene) return <EmptyPreview info={info} />
  const shown: SceneSpec = active ? scene : (scenes.find((s) => s.kind === "progress") ?? scenes[0])
  const t = active ? elapsed : 1.2

  if (shown.kind === "progress" && shown.progress)
    return <ProgressCardView p={shown.progress} u={u} />
  if (shown.kind === "step" && shown.stepCard) return <StepCardView c={shown.stepCard} u={u} />
  if (shown.kind === "logo") return <LogoCard u={u} />

  const fit = shown.kind === "split" && !!shown.fit
  const contentFit = fit || shown.kind === "plain" ? "contain" : "cover"

  /** A clip's video with its skeleton on top, mirrored together when the clip is. */
  const video = (k: 0 | 1) => {
    const clip = shown.clips?.[k]
    if (!active || !clip || (k === 0 && shown.kind === "split" && session.kind === "audio")) {
      return null
    }
    const player = k === 0 ? playerA : playerB
    const poses = clip.uri === session.videoUri ? skel?.reference : skel?.takes[clip.uri]?.poses
    const limbs = clip.uri === session.videoUri ? null : skel?.takes[clip.uri]?.limbs
    return (
      <View
        style={[StyleSheet.absoluteFill, clip.mirrored ? { transform: [{ scaleX: -1 }] } : null]}
      >
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          nativeControls={false}
          allowsPictureInPicture={false}
        />
        {poses ? (
          <SkeletonOverlay
            track={poses}
            getTime={() => player.currentTime}
            fit={contentFit}
            limbs={limbs}
          />
        ) : null}
      </View>
    )
  }

  if (shown.kind === "plain") {
    return <View style={{ flex: 1, backgroundColor: "#000" }}>{video(0)}</View>
  }

  if (shown.kind === "split") {
    const step = shown.steps?.filter((s) => s.at <= t).pop()
    const clock = `0:${String(Math.floor(t) % 60).padStart(2, "0")}`
    const caption = step?.label ?? (shown.caption ? `${shown.caption} · ${clock}` : null)
    const labelTop = fit ? FIT_TOP - 40 : 60
    const captionBottom = fit ? DESIGN_H - (FIT_TOP + FIT_PANE_H) - 42 : 40
    const left = (
      <View style={styles.pane}>
        {session.kind === "audio" ? (
          <PosterView title={session.title} posterUri={session.posterUri} compact />
        ) : (
          video(0)
        )}
      </View>
    )
    const right = <View style={styles.pane}>{video(1)}</View>
    return (
      <View style={{ flex: 1, backgroundColor: fit ? "#111113" : "#fff" }}>
        {fit ? (
          <View
            style={{
              position: "absolute",
              top: FIT_TOP * u,
              left: 0,
              right: 0,
              height: FIT_PANE_H * u,
              flexDirection: "row",
              gap: 2 * u,
              backgroundColor: "#fff",
            }}
          >
            {left}
            {right}
          </View>
        ) : (
          <View style={{ flex: 1, flexDirection: "row", gap: 2 * u }}>
            {left}
            {right}
          </View>
        )}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Mark u={u} right={14} top={14} />
          {shown.leftLabel ? (
            <Pill u={u} text={shown.leftLabel} style={{ left: 12 * u, top: labelTop * u }} />
          ) : null}
          {shown.rightLabel ? (
            <Pill u={u} text={shown.rightLabel} red style={{ right: 12 * u, top: labelTop * u }} />
          ) : null}
          {caption ? (
            <View
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: captionBottom * u,
                alignItems: "center",
              }}
            >
              <Pill u={u} text={caption} style={{ position: "relative" }} />
            </View>
          ) : null}
        </View>
      </View>
    )
  }

  if (shown.kind === "journey") {
    const count = shown.storyCount ?? 1
    const at = shown.storyIndex ?? 0
    const f = Math.min(1, t / Math.max(0.1, shown.duration))
    return (
      <View style={{ flex: 1 }}>
        {video(0)}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View
            style={{
              position: "absolute",
              top: 12 * u,
              left: 12 * u,
              right: 12 * u,
              flexDirection: "row",
              gap: 4 * u,
            }}
          >
            {Array.from({ length: count }, (_, i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 3 * u,
                  borderRadius: 2,
                  backgroundColor: "rgba(255,255,255,0.3)",
                }}
              >
                <View
                  style={{
                    width: `${(i < at ? 1 : i === at ? f : 0) * 100}%`,
                    height: 3 * u,
                    borderRadius: 2,
                    backgroundColor: "#fff",
                  }}
                />
              </View>
            ))}
          </View>
          <Mark u={u} right={14} top={28} />
          <View
            style={{
              position: "absolute",
              top: 30 * u,
              left: 14 * u,
              flexDirection: "row",
              alignItems: "center",
              gap: 8 * u,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontSize: 26 * u,
                lineHeight: Math.round(32 * u),
                fontWeight: "800",
              }}
            >
              {shown.heading}
              <Text
                style={{
                  color: "#d4d4d8",
                  fontSize: 15 * u,
                  lineHeight: Math.round(32 * u),
                  fontWeight: "600",
                }}
              >
                {" "}
                {shown.headingSub}
              </Text>
            </Text>
            {shown.best ? (
              <View
                style={{
                  backgroundColor: RED,
                  borderRadius: 10 * u,
                  paddingHorizontal: 8 * u,
                  paddingVertical: 3 * u,
                }}
              >
                <Text
                  style={{
                    color: "#fff",
                    fontSize: 13 * u,
                    lineHeight: Math.round(16 * u),
                    fontWeight: "700",
                  }}
                >
                  Best
                </Text>
              </View>
            ) : null}
          </View>
          {shown.progress ? (
            <View
              style={[
                styles.glass,
                {
                  left: 12 * u,
                  right: 12 * u,
                  bottom: 16 * u,
                  height: 104 * u,
                  borderRadius: 18 * u,
                },
              ]}
            >
              <Curve
                p={shown.progress}
                upto={shown.progress.upto}
                width={(DESIGN_W - 32) * u}
                height={94 * u}
                mini
              />
            </View>
          ) : null}
        </View>
      </View>
    )
  }

  // Best take / step learned: one take, full screen.
  const step = shown.steps?.filter((s) => s.at <= t).pop()
  const f = Math.min(1, t / Math.max(0.1, shown.duration))
  return (
    <View style={{ flex: 1 }}>
      {video(0)}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Mark u={u} right={14} top={14} />
        {shown.title ? (
          <Pill u={u} text={shown.title} style={{ left: 14 * u, top: 18 * u }} />
        ) : null}
        {step ? (
          <Pill u={u} text={step.label} red style={{ left: 14 * u, bottom: 30 * u }} />
        ) : null}
        {shown.badge ? (
          <Pill u={u} text={shown.badge} style={{ right: 14 * u, bottom: 30 * u }} />
        ) : null}
        <View
          style={{
            position: "absolute",
            left: 14 * u,
            right: 14 * u,
            bottom: 14 * u,
            height: 3 * u,
            borderRadius: 2,
            backgroundColor: "rgba(255,255,255,0.25)",
          }}
        >
          <View
            style={{
              width: `${f * 100}%`,
              height: 3 * u,
              borderRadius: 2,
              backgroundColor: "#fff",
            }}
          />
        </View>
      </View>
    </View>
  )
}

function EmptyPreview({ info }: { info: TemplateInfo }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20 }}>
      <Text style={styles.name}>{info.name}</Text>
      <Text style={[styles.muted, { textAlign: "center" }]}>{info.blurb}</Text>
    </View>
  )
}

function Pill({ u, text, red, style }: { u: number; text: string; red?: boolean; style?: object }) {
  return (
    <View
      style={[
        {
          position: "absolute",
          paddingHorizontal: 12 * u,
          paddingVertical: 6 * u,
          borderRadius: 14 * u,
          backgroundColor: red ? RED : "rgba(0,0,0,0.5)",
        },
        style,
      ]}
    >
      <Text
        style={{
          color: "#fff",
          fontSize: 13 * u,
          lineHeight: Math.round(13 * u * 1.22),
          fontWeight: "700",
        }}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  )
}

function Mark({ u, right, top }: { u: number; right: number; top: number }) {
  return (
    <View
      style={{
        position: "absolute",
        right: right * u,
        top: top * u,
        flexDirection: "row",
        alignItems: "center",
        gap: 6 * u,
        paddingLeft: 4 * u,
        paddingRight: 9 * u,
        paddingVertical: 4 * u,
        borderRadius: 15 * u,
        backgroundColor: "rgba(0,0,0,0.42)",
      }}
    >
      <Image source={ICON} style={{ width: 22 * u, height: 22 * u, borderRadius: 5 * u }} />
      <Text
        style={{
          color: "#fff",
          fontSize: 11 * u,
          lineHeight: Math.round(11 * u * 1.22),
          fontWeight: "700",
        }}
      >
        MirrorStep
      </Text>
    </View>
  )
}

/** The take-by-take line, drawn in when it appears. */
function Curve({
  p,
  upto,
  width,
  height,
  mini,
}: {
  p: Progress
  upto?: number
  width: number
  height: number
  mini?: boolean
}) {
  const draw = useRef(new Animated.Value(0)).current
  useEffect(() => {
    draw.setValue(0)
    Animated.timing(draw, {
      toValue: 1,
      duration: 1400,
      delay: 250,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [draw, p, upto])
  const points = p.points
  const shown = points.filter((x) => upto === undefined || x.take <= upto)
  const scores = points.map((x) => x.score)
  const lo = Math.min(...scores)
  const hi = Math.max(...scores)
  const top = mini ? 10 : height * 0.15
  const bottom = height - (mini ? 26 : height * 0.25)
  const x0 = 14
  const x1 = width - 14
  const pos = (i: number, s: number) => ({
    x: points.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (points.length - 1),
    y: top + (bottom - top) * (hi - lo < 0.5 ? 0.5 : (hi - s) / (hi - lo)),
  })
  const pts = shown.map((x, i) => pos(i, x.score))
  const d = pts.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" ")
  let length = 0
  for (let i = 1; i < pts.length; i++)
    length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  length = Math.max(1, Math.ceil(length))
  const dash = draw.interpolate({ inputRange: [0, 1], outputRange: [length, 0] })
  const labelSize = mini ? 10 : 12
  return (
    <Svg width={width} height={height}>
      {pts.length > 1 ? (
        <AnimatedPath
          d={d}
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={dash}
          stroke="#fff"
          strokeWidth={mini ? 3 : 4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ) : null}
      {pts.map((q, i) => {
        const isBest = shown[i].take === p.bestTake
        return (
          <Circle
            key={i}
            cx={q.x}
            cy={q.y}
            r={isBest ? (mini ? 6 : 7) : mini ? 4 : 5}
            fill={isBest ? RED : "#fff"}
            stroke="#1a1a1d"
            strokeWidth={2}
          />
        )
      })}
      {points.map((x, i) => (
        <SvgText
          key={`l${i}`}
          x={pos(i, x.score).x}
          y={height - (mini ? 4 : 2)}
          fill={GREY}
          fontSize={labelSize}
          fontWeight="600"
          textAnchor="middle"
        >
          T{x.take}
        </SvgText>
      ))}
    </Svg>
  )
}

const AnimatedPath = Animated.createAnimatedComponent(Path)

function CardFooter({ u }: { u: number }) {
  return (
    <View
      style={{
        position: "absolute",
        left: 26 * u,
        bottom: 28 * u,
        flexDirection: "row",
        alignItems: "center",
        gap: 10 * u,
      }}
    >
      <Image source={ICON} style={{ width: 34 * u, height: 34 * u, borderRadius: 9 * u }} />
      <View>
        <Text
          style={{
            color: "#fff",
            fontSize: 15 * u,
            lineHeight: Math.round(15 * u * 1.22),
            fontWeight: "800",
          }}
        >
          MirrorStep
        </Text>
        <Text style={{ color: GREY, fontSize: 12 * u, lineHeight: Math.round(12 * u * 1.22) }}>
          Practised with MirrorStep
        </Text>
      </View>
    </View>
  )
}

function FromTo({ from, to, size }: { from: number; to: number; size: number }) {
  if (to <= from)
    return (
      <Text
        style={{
          color: RED,
          fontSize: size,
          lineHeight: Math.round(size * 1.22),
          fontWeight: "800",
        }}
      >
        {to}
      </Text>
    )
  return (
    <Text
      style={{
        color: "#fff",
        fontSize: size,
        lineHeight: Math.round(size * 1.22),
        fontWeight: "800",
        letterSpacing: -1,
      }}
    >
      {from}{" "}
      <Text
        style={{
          color: GREY,
          fontSize: size * 0.62,
          lineHeight: Math.round(size * 0.62 * 1.22),
          fontWeight: "600",
        }}
      >
        to
      </Text>{" "}
      <Text style={{ color: RED }}>{to}</Text>
    </Text>
  )
}

function ProgressCardView({ p, u }: { p: Progress; u: number }) {
  return (
    <View
      style={{ flex: 1, backgroundColor: "#111113", paddingTop: 64 * u, paddingHorizontal: 26 * u }}
    >
      <Text
        style={{
          color: GREY,
          fontSize: 12 * u,
          lineHeight: Math.round(12 * u * 1.22),
          fontWeight: "700",
          letterSpacing: 0.72 * u,
        }}
      >
        {p.label.toUpperCase()}
      </Text>
      <View style={{ marginTop: 10 * u, marginLeft: -2 * u }}>
        <FromTo from={p.from} to={p.to} size={64 * u} />
      </View>
      <Text
        style={{
          color: "#fff",
          fontSize: 22 * u,
          lineHeight: Math.round(22 * u * 1.22),
          fontWeight: "700",
        }}
      >
        {p.subline}
      </Text>
      <View style={{ marginTop: 26 * u }}>
        <Curve p={p} width={308 * u} height={210 * u} />
      </View>
      <Text style={{ color: GREY, fontSize: 14 * u, lineHeight: 19 * u, marginTop: 14 * u }}>
        {p.note}
      </Text>
      <CardFooter u={u} />
    </View>
  )
}

function StepCardView({ c, u }: { c: NonNullable<SceneSpec["stepCard"]>; u: number }) {
  const count = Math.min(8, c.count)
  const size = (count > 6 ? 34 : 42) * u
  return (
    <View
      style={{ flex: 1, backgroundColor: "#111113", paddingTop: 64 * u, paddingHorizontal: 26 * u }}
    >
      <Text
        style={{
          color: GREY,
          fontSize: 12 * u,
          lineHeight: Math.round(12 * u * 1.22),
          fontWeight: "700",
          letterSpacing: 0.72 * u,
        }}
      >
        {c.label.toUpperCase()}
      </Text>
      <Text
        style={{
          color: "#fff",
          fontSize: 52 * u,
          lineHeight: Math.round(52 * u * 1.22),
          fontWeight: "800",
          marginTop: 10 * u,
        }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {c.title}
      </Text>
      <Text
        style={{
          color: RED,
          fontSize: 52 * u,
          lineHeight: Math.round(52 * u * 1.22),
          fontWeight: "800",
        }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {c.accent}
      </Text>
      {count > 0 ? (
        <View
          style={{ flexDirection: "row", justifyContent: "center", gap: 10 * u, marginTop: 30 * u }}
        >
          {Array.from({ length: count }, (_, i) => {
            const on = c.learned.includes(i)
            return (
              <View
                key={i}
                style={{
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: on ? RED : "#2e2e33",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {on ? (
                  <Icon name="check" size={16 * u} color="#fff" />
                ) : (
                  <Text
                    style={{
                      color: GREY,
                      fontSize: 15 * u,
                      lineHeight: Math.round(15 * u * 1.22),
                      fontWeight: "700",
                    }}
                  >
                    {i + 1}
                  </Text>
                )}
              </View>
            )
          })}
        </View>
      ) : null}
      <Text
        style={{
          color: GREY,
          fontSize: 15 * u,
          lineHeight: Math.round(15 * u * 1.22),
          marginTop: 22 * u,
        }}
      >
        {c.note}
      </Text>
      <CardFooter u={u} />
    </View>
  )
}

function LogoCard({ u }: { u: number }) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#000",
        alignItems: "center",
        justifyContent: "center",
        gap: 14 * u,
      }}
    >
      <Image source={ICON} style={{ width: 150 * u, height: 150 * u, borderRadius: 34 * u }} />
      <Text
        style={{
          color: "#fff",
          fontSize: 32 * u,
          lineHeight: Math.round(32 * u * 1.22),
          fontWeight: "800",
        }}
      >
        MirrorStep
      </Text>
      <Text
        style={{
          color: GREY,
          fontSize: 16 * u,
          lineHeight: Math.round(16 * u * 1.22),
          marginTop: -8 * u,
        }}
      >
        Dance Practice
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  actions: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    marginTop: "auto",
    paddingHorizontal: 20,
  },
  busyTitle: { color: "#fff", fontSize: 17, fontWeight: "700", lineHeight: Math.round(17 * 1.22) },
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
  chipWrap: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
  },
  glass: {
    backgroundColor: "rgba(20,20,24,0.6)",
    borderColor: "rgba(255,255,255,0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingTop: 6,
    position: "absolute",
  },
  info: { alignItems: "center", gap: 2, marginTop: 14, paddingHorizontal: 24 },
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
  pane: { backgroundColor: "#2a2a30", flex: 1, overflow: "hidden" },
  pct: {
    color: "#fff",
    fontSize: 18,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
    lineHeight: 22,
  },
  pickArea: { justifyContent: "center", marginTop: 12, minHeight: 70 },
  primary: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 28,
    flexDirection: "row",
    gap: 8,
    height: 56,
    justifyContent: "center",
  },
  primaryText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
    lineHeight: Math.round(17 * 1.22),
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
  roundBig: {
    alignItems: "center",
    backgroundColor: "#2e2e33",
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    width: 56,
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
  tab: {
    backgroundColor: "#2e2e33",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  tabOn: { backgroundColor: "#fff" },
  tabText: { color: "#fff", fontSize: 13, fontWeight: "600", lineHeight: Math.round(13 * 1.22) },
  tabs: { gap: 8, marginTop: 12, paddingHorizontal: 20 },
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
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
})
