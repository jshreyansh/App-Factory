/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- share cards draw their own dark palette */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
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
import { openInInstagram, renderTemplate, saveToPhotos, shareFile, type Rendered } from "./share"
import {
  availableTemplates,
  bestTake,
  buildShareSpec,
  defaultPicks,
  takeNumber,
  type Progress,
  type SceneSpec,
  type SkeletonMode,
  type TemplateInfo,
} from "./shareTemplates"
import { useStopOnLeave } from "./useStopOnLeave"

interface Props extends AppStackScreenProps<"Share"> {}

const RED = "#E1002D"
const GREY = "#A1A1AA"
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ICON = require("../../assets/images/app-icon-ios.png")

const SKELETON_LABEL: Record<SkeletonMode, string> = {
  off: "Off",
  plain: "On",
  colors: "Colours",
}
const NEXT_SKELETON: Record<SkeletonMode, SkeletonMode> = {
  colors: "plain",
  plain: "off",
  off: "colors",
}

/**
 * Share: swipe through templates (progress, before and after, best take, side by side, journey),
 * pick the takes, then save, open in Instagram or share. Videos are made on the phone.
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
  const [skeleton, setSkeleton] = useState<SkeletonMode>("colors")
  const [busy, setBusy] = useState<null | string>(null)
  const [toast, setToast] = useState<string | null>(null)
  const rendered = useRef(new Map<string, Rendered>())
  const scroller = useRef<ScrollView>(null)

  const cardW = Math.round(Math.min(width * 0.68, Math.max(200, (height - 400) * (9 / 16))))
  const cardH = Math.round((cardW * 16) / 9)
  const gap = 14
  const side = (width - cardW) / 2

  const currentPicks = useMemo(() => {
    if (!session || !template) return []
    return picks[template.id] ?? defaultPicks(session, template.id, takeId)
  }, [picks, session, template, takeId])

  const spec = useMemo(() => {
    if (!session || !template) return null
    return buildShareSpec({ session, template: template.id, picks: currentPicks, skeleton })
  }, [session, template, currentPicks, skeleton])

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
    if (!session || !template || template.picks === 0) return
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

  function showToast(text: string) {
    setToast(text)
    setTimeout(() => setToast(null), 2200)
  }

  async function make(): Promise<Rendered | null> {
    if (!template) return null
    const key = `${template.id}|${currentPicks.join(",")}|${skeleton}`
    const hit = rendered.current.get(key)
    if (hit) return hit
    playerA.pause()
    playerB.pause()
    setBusy(template.kind === "image" ? "Making your picture" : "Making your video")
    const started = Date.now()
    track("share_render_started", { template: template.id, skeleton })
    try {
      const out = await renderTemplate(sessionId, template.id, currentPicks, skeleton)
      rendered.current.set(key, out)
      track("share_rendered", {
        template: template.id,
        skeleton,
        seconds: Math.round((Date.now() - started) / 100) / 10,
      })
      return out
    } catch (e) {
      track("share_render_failed", {
        template: template.id,
        reason: e instanceof Error ? e.message.slice(0, 120) : "unknown",
      })
      Alert.alert("Couldn't make it", e instanceof Error ? e.message : "Please try again.")
      return null
    } finally {
      setBusy(null)
    }
  }

  async function onSave() {
    const out = await make()
    if (!out) return
    try {
      await saveToPhotos(out.uri)
      haptics.success()
      showToast("Saved to Photos")
      track("share_saved", { template: template?.id, skeleton })
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
    }
  }

  async function onInstagram() {
    const out = await make()
    if (!out) return
    track("share_instagram", { template: template?.id, skeleton })
    try {
      const opened = await openInInstagram(out.uri)
      if (!opened) {
        showToast("Saved to Photos")
        await shareFile(out.uri)
      }
    } catch (e) {
      Alert.alert("Couldn't open Instagram", e instanceof Error ? e.message : "Please try again.")
    }
  }

  async function shareTemplate() {
    const out = await make()
    if (!out) return
    track("share_more", { template: template?.id, skeleton })
    shareFile(out.uri).catch(() => undefined)
  }

  /** More: share this template anywhere, or save the take exactly as recorded. */
  function onMore() {
    const mine =
      session?.takes.find((t) => t.id === takeId) ?? session?.takes[session.takes.length - 1]
    Alert.alert("More", undefined, [
      { text: "Share this video…", onPress: () => void shareTemplate() },
      ...(mine
        ? [
            {
              text: "Save just my take, as recorded",
              onPress: async () => {
                try {
                  await saveToPhotos(mine.uri)
                  haptics.success()
                  showToast("Saved to Photos")
                  track("take_saved", { from: "share" })
                } catch (e) {
                  Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
                }
              },
            },
          ]
        : []),
      { text: "Cancel", style: "cancel" as const },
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
      : `About ${Math.max(1, Math.round(total))} s video · with the music`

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
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + gap}
          decelerationRate="fast"
          contentContainerStyle={{ paddingHorizontal: side, gap }}
          contentOffset={{ x: index * (cardW + gap), y: 0 }}
          onMomentumScrollEnd={onScrollEnd}
        >
          {templates.map((t, i) => (
            <PressableScale key={t.id} onPress={() => scrollTo(i)} haptic="select" scaleTo={1}>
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
                  spec={
                    i === index
                      ? spec
                      : buildShareSpec({
                          session,
                          template: t.id,
                          picks: picks[t.id] ?? defaultPicks(session, t.id, takeId),
                          skeleton,
                        })
                  }
                  width={cardW}
                  playerA={playerA}
                  playerB={playerB}
                />
              </View>
            </PressableScale>
          ))}
        </ScrollView>
        {template.kind === "video" ? (
          <View style={[styles.chipWrap, { top: cardH - 16 }]} pointerEvents="box-none">
            <PressableScale
              onPress={() => setSkeleton((s) => NEXT_SKELETON[s])}
              accessibilityLabel={`Skeleton: ${SKELETON_LABEL[skeleton]}`}
              testID="share-skeleton"
            >
              <View style={styles.skeletonChip}>
                <Icon name="skeleton" size={14} color="#fff" />
                <Text style={styles.chipText}>Skeleton: {SKELETON_LABEL[skeleton]}</Text>
              </View>
            </PressableScale>
          </View>
        ) : null}
      </View>

      <View style={styles.info}>
        <Text style={styles.name}>{template.name}</Text>
        <Text style={styles.muted}>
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
          <PressableScale key={t.id} onPress={() => scrollTo(i)} haptic="select">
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
        <PressableScale onPress={onSave} accessibilityLabel="Save to Photos" testID="share-save">
          <View style={styles.roundBig}>
            <Icon name="download" size={22} color="#fff" />
          </View>
        </PressableScale>
        <PressableScale
          onPress={onInstagram}
          haptic="press"
          testID="share-instagram"
          style={{ flex: 1 }}
        >
          <View style={styles.primary}>
            <Text style={styles.primaryText}>Instagram</Text>
          </View>
        </PressableScale>
        <PressableScale
          onPress={onMore}
          accessibilityLabel="More ways to share"
          testID="share-more"
        >
          <View style={styles.roundBig}>
            <Icon name="more" size={22} color="#fff" />
          </View>
        </PressableScale>
      </View>

      {toast ? (
        <View style={[styles.toast, { top: insets.top + 56 }]} pointerEvents="none">
          <Icon name="check" size={14} color="#fff" />
          <Text style={styles.chipText}>{toast}</Text>
        </View>
      ) : null}

      {busy ? (
        <View style={styles.busy} testID="share-busy">
          <View style={styles.busyCard}>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={styles.busyTitle}>{busy}</Text>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Made on your phone. Keep the app open.
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

/** A template's live preview: the video scenes play muted, the cards show as they end. */
function TemplatePreview({
  session,
  info,
  active,
  spec,
  width,
  playerA,
  playerB,
}: {
  session: Session
  info: TemplateInfo
  active: boolean
  spec: ReturnType<typeof buildShareSpec>
  width: number
  playerA: VideoPlayer
  playerB: VideoPlayer
}) {
  const u = width / 360
  const scenes = spec.scenes
  const [sceneIndex, setSceneIndex] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const loaded = useRef<[string | null, string | null]>([null, null])
  const key = JSON.stringify(scenes.map((s) => [s.kind, s.clips?.map((c) => [c.uri, c.start])]))

  useEffect(() => {
    setSceneIndex(0)
    setElapsed(0)
  }, [key, active])

  const scene: SceneSpec | undefined = scenes[sceneIndex]

  // Play this scene's clips, then move on.
  useEffect(() => {
    if (!active || !scene) return
    let cancelled = false
    const started = Date.now()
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
          p.currentTime = c.start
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
      () => setSceneIndex((i) => (i + 1) % Math.max(1, scenes.length)),
      Math.max(800, scene.duration * 1000),
    )
    return () => {
      cancelled = true
      clearInterval(tick)
      clearTimeout(next)
    }
  }, [active, scene, scenes.length, playerA, playerB, session.kind])

  if (!scene) return <EmptyPreview info={info} />
  const shown: SceneSpec = active ? scene : (scenes.find((s) => s.kind === "progress") ?? scenes[0])
  const t = active ? elapsed : 1.2

  if (shown.kind === "progress" && shown.progress)
    return <ProgressCardView p={shown.progress} u={u} />
  if (shown.kind === "step" && shown.stepCard) return <StepCardView c={shown.stepCard} u={u} />
  if (shown.kind === "logo") return <LogoCard u={u} />

  const video = (k: 0 | 1, mirrored?: boolean) =>
    active && !(k === 0 && shown.kind === "split" && session.kind === "audio") ? (
      <VideoView
        player={k === 0 ? playerA : playerB}
        style={[StyleSheet.absoluteFill, mirrored ? { transform: [{ scaleX: -1 }] } : null]}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
      />
    ) : null

  if (shown.kind === "split") {
    const step = shown.steps?.filter((s) => s.at <= t).pop()
    const caption =
      step?.label ?? (shown.caption ? `${shown.caption} · 0:0${Math.floor(t) % 10}` : null)
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: "#fff", gap: 2 * u }}>
        <View style={styles.pane}>
          {session.kind === "audio" ? (
            <PosterView title={session.title} posterUri={session.posterUri} compact />
          ) : (
            video(0, shown.clips?.[0]?.mirrored)
          )}
        </View>
        <View style={styles.pane}>{video(1)}</View>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Mark u={u} right={14} top={14} />
          {shown.leftLabel ? (
            <Pill u={u} text={shown.leftLabel} style={{ left: 12 * u, top: 60 * u }} />
          ) : null}
          {shown.rightLabel ? (
            <Pill u={u} text={shown.rightLabel} red style={{ right: 12 * u, top: 60 * u }} />
          ) : null}
          {caption ? (
            <View
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 40 * u,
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
            <Text style={{ color: "#fff", fontSize: 26 * u, fontWeight: "800" }}>
              {shown.heading}
              <Text style={{ color: "#d4d4d8", fontSize: 15 * u, fontWeight: "600" }}>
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
                <Text style={{ color: "#fff", fontSize: 13 * u, fontWeight: "700" }}>Best</Text>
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
                width={(360 - 32) * u}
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
      <Text style={{ color: "#fff", fontSize: 13 * u, fontWeight: "700" }} numberOfLines={1}>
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
      <Text style={{ color: "#fff", fontSize: 11 * u, fontWeight: "700" }}>MirrorStep</Text>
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
        <Text style={{ color: "#fff", fontSize: 15 * u, fontWeight: "800" }}>MirrorStep</Text>
        <Text style={{ color: GREY, fontSize: 12 * u }}>Practised with MirrorStep</Text>
      </View>
    </View>
  )
}

function FromTo({ from, to, size }: { from: number; to: number; size: number }) {
  if (to <= from) return <Text style={{ color: RED, fontSize: size, fontWeight: "800" }}>{to}</Text>
  return (
    <Text style={{ color: "#fff", fontSize: size, fontWeight: "800", letterSpacing: -1 }}>
      {from} <Text style={{ color: GREY, fontSize: size * 0.62, fontWeight: "600" }}>to</Text>{" "}
      <Text style={{ color: RED }}>{to}</Text>
    </Text>
  )
}

function ProgressCardView({ p, u }: { p: Progress; u: number }) {
  return (
    <View
      style={{ flex: 1, backgroundColor: "#111113", paddingTop: 64 * u, paddingHorizontal: 26 * u }}
    >
      <Text style={{ color: GREY, fontSize: 12 * u, fontWeight: "700", letterSpacing: 0.72 * u }}>
        {p.label.toUpperCase()}
      </Text>
      <View style={{ marginTop: 10 * u, marginLeft: -2 * u }}>
        <FromTo from={p.from} to={p.to} size={64 * u} />
      </View>
      <Text style={{ color: "#fff", fontSize: 22 * u, fontWeight: "700" }}>{p.subline}</Text>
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
      <Text style={{ color: GREY, fontSize: 12 * u, fontWeight: "700", letterSpacing: 0.72 * u }}>
        {c.label.toUpperCase()}
      </Text>
      <Text
        style={{ color: "#fff", fontSize: 52 * u, fontWeight: "800", marginTop: 10 * u }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {c.title}
      </Text>
      <Text
        style={{ color: RED, fontSize: 52 * u, fontWeight: "800" }}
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
                  <Text style={{ color: GREY, fontSize: 15 * u, fontWeight: "700" }}>{i + 1}</Text>
                )}
              </View>
            )
          })}
        </View>
      ) : null}
      <Text style={{ color: GREY, fontSize: 15 * u, marginTop: 22 * u }}>{c.note}</Text>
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
      <Text style={{ color: "#fff", fontSize: 32 * u, fontWeight: "800" }}>MirrorStep</Text>
      <Text style={{ color: GREY, fontSize: 16 * u, marginTop: -8 * u }}>Dance Practice</Text>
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
  busy: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
  },
  busyCard: {
    alignItems: "center",
    backgroundColor: "#1c1c20",
    borderRadius: 20,
    gap: 10,
    maxWidth: 300,
    padding: 24,
  },
  busyTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  chipWrap: { alignItems: "center", left: 0, position: "absolute", right: 0 },
  glass: {
    backgroundColor: "rgba(20,20,24,0.6)",
    borderColor: "rgba(255,255,255,0.16)",
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingTop: 6,
    position: "absolute",
  },
  info: { alignItems: "center", gap: 2, marginTop: 14, paddingHorizontal: 24 },
  muted: { color: GREY, fontSize: 13 },
  name: { color: "#fff", fontSize: 20, fontWeight: "800" },
  pane: { backgroundColor: "#2a2a30", flex: 1, overflow: "hidden" },
  pickArea: { justifyContent: "center", marginTop: 12, minHeight: 70 },
  primary: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
  },
  primaryText: { color: "#fff", fontSize: 17, fontWeight: "700" },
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
  skeletonChip: {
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
  tab: {
    backgroundColor: "#2e2e33",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  tabOn: { backgroundColor: "#fff" },
  tabText: { color: "#fff", fontSize: 13, fontWeight: "600" },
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
  tagText: { color: "#fff", fontSize: 10, fontWeight: "700" },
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
  takeScore: { color: GREY, fontSize: 12, fontWeight: "600" },
  takeTitle: { color: "#fff", fontSize: 14, fontWeight: "700" },
  title: { color: "#fff", fontSize: 17, fontWeight: "700" },
  toast: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(16,185,129,0.95)",
    borderRadius: 18,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    position: "absolute",
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
})
