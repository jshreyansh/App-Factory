/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
/* eslint-disable no-restricted-imports -- dark video panel uses a bare TextInput for naming loops */
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native"
/* eslint-enable no-restricted-imports */
import { CameraView, useCameraPermissions } from "expo-camera"
import { useKeepAwake } from "expo-keep-awake"
import * as ScreenOrientation from "expo-screen-orientation"
import { useVideoPlayer, VideoView } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { analyzeVideoBeats } from "./analyze"
import {
  getCountdownSeconds,
  getSession,
  newId,
  setCountdownSeconds,
  storeTake,
  updateSession,
  type CountdownSeconds,
  type SavedLoop,
  type Session,
} from "./sessions"
import {
  addBoundary,
  addSavedLoop,
  beatBoundaries,
  formatTime,
  loopTarget,
  MIN_STEP,
  nearestBeatIndex,
  normalizeSegment,
  rangeSegment,
  removeBoundary,
  removeSavedLoop,
  resolveActiveSegment,
  segmentWallSeconds,
  setLoopPointA,
  setLoopPointB,
  stepIndexAt,
  stepsFromBoundaries,
  tapStep,
  type Segment,
  type StepRange,
} from "./steps"
import { Timeline } from "./Timeline"

const SPEEDS = [0.25, 0.5, 0.75, 1] as const
const COUNTDOWNS: readonly CountdownSeconds[] = [3, 5, 10]
const LOOP_PRESETS = ["Intro", "Chorus", "Drop", "Hook", "Bridge"] as const

type Layout = "stack" | "side" | "pip" | "ghost"
type Phase = "practice" | "countdown" | "recording"
type Tool = "steps" | "loops" | "speed" | null

const C = {
  bg: "#0B0A12",
  panel: "#17151F",
  chip: "rgba(255,255,255,0.08)",
  chipOn: "#FF4FA3",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.62)",
  accent: "#FF4FA3",
  beat: "#FFD166",
  trim: "#4FD1FF",
}

interface Props extends AppStackScreenProps<"Practice"> {}

export const PracticeScreen: FC<Props> = function PracticeScreen({ navigation, route }) {
  useKeepAwake()
  const { sessionId, step, abStart, abEnd } = route.params
  const [session, setSession] = useState<Session | undefined>(() => getSession(sessionId))

  useEffect(() => {
    if (Platform.OS === "web") return
    ScreenOrientation.unlockAsync().catch(() => undefined)
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(
        () => undefined,
      )
    }
  }, [])

  if (!session) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: C.bg }]}>
        <Text style={{ color: C.text }}>This session is no longer on this phone.</Text>
        <Chip label="Back" onPress={() => navigation.navigate("Home")} />
      </View>
    )
  }
  return (
    <Practice
      key={`${session.id}-${abStart ?? "n"}-${abEnd ?? "n"}`}
      session={session}
      setSession={setSession}
      navigation={navigation}
      initialStep={step}
      initialAb={
        abStart !== undefined && abEnd !== undefined && abEnd - abStart >= MIN_STEP
          ? { start: abStart, end: abEnd }
          : null
      }
    />
  )
}

function Practice({
  session,
  setSession,
  navigation,
  initialStep,
  initialAb,
}: {
  session: Session
  setSession: (s: Session) => void
  navigation: Props["navigation"]
  initialStep?: number
  initialAb: Segment | null
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const landscape = width > height

  const player = useVideoPlayer(session.videoUri, (p) => {
    p.timeUpdateEventInterval = 0.05
    p.preservesPitch = true
    p.playbackRate = session.speed
  })

  const [duration, setDuration] = useState(session.duration)
  const [time, setTime] = useState(initialAb?.start ?? 0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(session.speed)
  const [mirrored, setMirrored] = useState(session.mirrored)
  const [looping, setLooping] = useState(true)
  const [boundaries, setBoundaries] = useState<number[]>(session.boundaries)
  const [range, setRange] = useState<StepRange | null>(
    initialStep !== undefined ? { from: initialStep, to: initialStep } : null,
  )
  const [abLoop, setAbLoop] = useState<Segment | null>(initialAb)
  const [activeLoopId, setActiveLoopId] = useState<string | null>(null)
  const [savedLoops, setSavedLoops] = useState<SavedLoop[]>(session.loops ?? [])
  const [savingLoop, setSavingLoop] = useState(false)
  const [loopName, setLoopName] = useState("")
  const [trimMode, setTrimMode] = useState(false)
  const [trim, setTrim] = useState<Segment>(
    session.trim ?? { start: 0, end: session.duration || 0 },
  )
  const [layout, setLayout] = useState<Layout>("stack")
  const [cameraOn, setCameraOn] = useState(true)
  const [tool, setTool] = useState<Tool>(initialStep !== undefined ? "steps" : null)
  const [phase, setPhase] = useState<Phase>("practice")
  const [countdownLength, setCountdownLength] = useState<CountdownSeconds>(() =>
    getCountdownSeconds(),
  )
  const [count, setCount] = useState<number>(countdownLength)
  const [analyzing, setAnalyzing] = useState(false)
  const [beatNote, setBeatNote] = useState<string | null>(null)
  const [beatsPerStep, setBeatsPerStep] = useState(8)
  const [anchorBeat, setAnchorBeat] = useState<number | null>(null)
  const [showBeats, setShowBeats] = useState(false)

  const [permission, requestPermission] = useCameraPermissions()

  const steps = useMemo(() => stepsFromBoundaries(boundaries, duration), [boundaries, duration])
  const hasSteps = boundaries.length > 0
  const hasTrim = Boolean(
    session.trim &&
    duration > 0 &&
    (session.trim.start > 0.05 || session.trim.end < duration - 0.05),
  )

  /** What plays and loops now: A–B / saved loop > selected steps > trim > whole video. */
  const segment: Segment = useMemo(
    () =>
      resolveActiveSegment({
        duration,
        abLoop: trimMode ? null : abLoop,
        steps: hasSteps ? steps : [],
        stepRange: trimMode ? null : range,
        trim: trimMode || session.trim ? trim : null,
      }),
    [duration, trimMode, abLoop, hasSteps, steps, range, session.trim, trim],
  )

  const durationRef = useRef(duration)
  durationRef.current = duration
  const boundariesRef = useRef(boundaries)
  boundariesRef.current = boundaries
  const segmentRef = useRef(segment)
  segmentRef.current = segment
  const loopingRef = useRef(looping)
  loopingRef.current = looping
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const scrubbing = useRef(false)
  const wasPlaying = useRef(false)

  const cameraRef = useRef<CameraView>(null)
  const stopRequested = useRef(false)
  const recordTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recordSegment = useRef<Segment>({ start: 0, end: 0 })

  const persist = useCallback(
    (patch: Partial<Session>) => {
      const next = updateSession(session.id, patch)
      if (next) setSession(next)
    },
    [session.id, setSession],
  )

  // Duration and playback state.
  useEffect(() => {
    const s = player.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay" && player.duration > 0) {
        setDuration(player.duration)
        setTrim((t) => (t.end > 0 ? t : { start: 0, end: player.duration }))
        if (!session.duration) persist({ duration: player.duration })
        if (initialAb) {
          player.currentTime = initialAb.start
          setTime(initialAb.start)
        }
      }
    })
    const pc = player.addListener("playingChange", ({ isPlaying }) => setPlaying(isPlaying))
    return () => {
      s.remove()
      pc.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player])

  const finishRecording = useCallback(() => {
    if (stopRequested.current) return
    stopRequested.current = true
    if (recordTimer.current) clearTimeout(recordTimer.current)
    try {
      cameraRef.current?.stopRecording()
    } catch {
      // already stopped
    }
  }, [])

  // Looping and auto-stop, driven by the reference video's own clock.
  useEffect(() => {
    const sub = player.addListener("timeUpdate", ({ currentTime }) => {
      setTime(currentTime)
      if (scrubbing.current) return
      const seg = segmentRef.current
      if (phaseRef.current === "recording") {
        if (currentTime >= seg.end - 0.04) finishRecording()
        return
      }
      if (phaseRef.current === "countdown") return
      const target = loopTarget(currentTime, seg, loopingRef.current && seg.end < duration + 0.01)
      const wholeVideo = seg.start <= 0.01 && seg.end >= duration - 0.01
      if (target !== null && !(wholeVideo && !loopingRef.current)) {
        player.currentTime = target
      } else if (!loopingRef.current && currentTime >= seg.end - 0.04 && !wholeVideo) {
        player.pause()
        player.currentTime = seg.end
      }
    })
    const end = player.addListener("playToEnd", () => {
      if (phaseRef.current === "recording") {
        finishRecording()
        return
      }
      if (loopingRef.current) {
        player.currentTime = segmentRef.current.start
        player.play()
      }
    })
    return () => {
      sub.remove()
      end.remove()
    }
  }, [player, duration, finishRecording])

  // Keep speed in sync.
  useEffect(() => {
    player.playbackRate = speed
    player.preservesPitch = true
  }, [player, speed])

  // Beat analysis once per session, on the phone. Automatically splits into 8-beat steps when found.
  useEffect(() => {
    if (session.beatChecked) return
    let cancelled = false
    setAnalyzing(true)
    analyzeVideoBeats(session.videoUri).then((r) => {
      if (cancelled) return
      setAnalyzing(false)
      if (r.detected) {
        const dur = Math.max(durationRef.current, r.duration || 0)
        if (dur > 0 && durationRef.current <= 0) {
          setDuration(dur)
          setTrim((t) => (t.end > 0 ? t : { start: 0, end: dur }))
        }
        const beat = { bpm: r.bpm, beats: r.beats, confidence: r.confidence }
        const canAutoSplit =
          boundariesRef.current.length === 0 && session.stepsFrom === "none" && dur > 0
        if (canAutoSplit) {
          const anchor = nearestBeatIndex(r.beats, 0)
          const autoBounds = beatBoundaries(r.beats, anchor, 8, dur)
          setAnchorBeat(anchor)
          setBeatsPerStep(8)
          setBoundaries(autoBounds)
          persist({
            beatChecked: true,
            beat,
            boundaries: autoBounds,
            stepsFrom: autoBounds.length ? "beats" : "none",
            ...(dur > 0 && !session.duration ? { duration: dur } : {}),
          })
          track("steps_from_beats", { bpm: r.bpm, beats_per_step: 8, auto: true })
        } else {
          persist({
            beatChecked: true,
            beat,
            ...(dur > 0 && !session.duration ? { duration: dur } : {}),
          })
        }
        track("beats_detected", { bpm: r.bpm, confidence: r.confidence })
      } else {
        persist({ beatChecked: true, beat: null })
        setBeatNote(
          r.reason === "no_audio"
            ? "No audio track found — tap Mark step as the video plays."
            : "No steady beat found — tap Mark step as the video plays.",
        )
        track("beats_not_detected", { reason: r.reason })
      }
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.beatChecked])

  const seek = (t: number) => {
    const clamped = Math.max(0, Math.min(duration, t))
    player.currentTime = clamped
    setTime(clamped)
  }

  const togglePlay = () => {
    if (player.playing) player.pause()
    else {
      const seg = segmentRef.current
      if (player.currentTime >= seg.end - 0.05 || player.currentTime < seg.start - 0.05)
        player.currentTime = seg.start
      player.play()
    }
  }

  const changeSpeed = (s: number) => {
    setSpeed(s)
    persist({ speed: s })
    haptics.select?.()
  }

  const toggleMirror = () => {
    const next = !mirrored
    setMirrored(next)
    persist({ mirrored: next })
    haptics.select?.()
  }

  const cycleCountdown = () => {
    const next = COUNTDOWNS[(COUNTDOWNS.indexOf(countdownLength) + 1) % COUNTDOWNS.length]
    setCountdownLength(next)
    setCountdownSeconds(next)
    haptics.select?.()
  }

  const setBounds = (b: number[], from: Session["stepsFrom"] = "manual") => {
    setBoundaries(b)
    setRange(null)
    persist({ boundaries: b, stepsFrom: b.length ? from : "none" })
  }

  const markStep = () => {
    const next = addBoundary(boundaries, player.currentTime, duration)
    if (next.length === boundaries.length) return
    setBoundaries(next)
    persist({ boundaries: next, stepsFrom: "manual" })
    haptics.select?.()
    track("step_marked", { count: next.length + 1 })
  }

  const applyBeats = (anchor: number, per: number) => {
    if (!session.beat) return
    const b = beatBoundaries(session.beat.beats, anchor, per, duration)
    setAnchorBeat(anchor)
    setBeatsPerStep(per)
    setBoundaries(b)
    setRange(null)
    persist({ boundaries: b, stepsFrom: b.length ? "beats" : "none" })
    track("steps_from_beats", { bpm: session.beat.bpm, beats_per_step: per })
  }

  const splitOnBeats = () => {
    if (!session.beat) return
    const anchor = anchorBeat ?? nearestBeatIndex(session.beat.beats, 0)
    applyBeats(anchor, beatsPerStep)
  }

  const shiftFirstBeat = (delta: number) => {
    if (!session.beat) return
    const cur = anchorBeat ?? nearestBeatIndex(session.beat.beats, boundaries[0] ?? 0)
    const next = Math.max(0, Math.min(session.beat.beats.length - 1, cur + delta))
    applyBeats(next, beatsPerStep)
    seek(session.beat.beats[next])
  }

  const scaleTempo = (factor: number) => {
    if (!session.beat) return
    const beats = session.beat.beats
    let next: number[]
    if (factor === 2) {
      next = []
      for (let i = 0; i < beats.length - 1; i++) next.push(beats[i], (beats[i] + beats[i + 1]) / 2)
      next.push(beats[beats.length - 1])
    } else {
      const anchor = anchorBeat ?? 0
      next = beats.filter((_, i) => (i - anchor) % 2 === 0)
    }
    const bpm = Math.round(session.beat.bpm * factor * 10) / 10
    persist({ beat: { ...session.beat, beats: next, bpm } })
    setAnchorBeat(null)
    const b = beatBoundaries(next, 0, beatsPerStep, duration)
    setBoundaries(b)
    persist({ boundaries: b, stepsFrom: "beats" })
  }

  const onStepTap = (index: number) => {
    setTool(null)
    setAbLoop(null)
    setActiveLoopId(null)
    const next = tapStep(range, index)
    setRange(next)
    setTrimMode(false)
    const seg = next ? rangeSegment(steps, next) : null
    seek(seg ? seg.start : steps[index].start)
    if (next) {
      setLooping(true)
      player.play()
    }
    haptics.select?.()
  }

  // ---------- A–B & saved named loops ----------
  const markA = () => {
    const cap = session.trim ? session.trim.end : duration
    const next = setLoopPointA(abLoop, player.currentTime, duration, cap)
    if (!next) return
    setAbLoop(next)
    setActiveLoopId(null)
    setRange(null)
    setTrimMode(false)
    setLooping(true)
    haptics.select?.()
  }

  const markB = () => {
    const floor = session.trim ? session.trim.start : 0
    const next = setLoopPointB(abLoop, player.currentTime, duration, floor)
    if (!next) return
    setAbLoop(next)
    setActiveLoopId(null)
    setRange(null)
    setTrimMode(false)
    setLooping(true)
    seek(next.start)
    player.play()
    haptics.select?.()
  }

  const clearAbLoop = () => {
    setAbLoop(null)
    setActiveLoopId(null)
    setSavingLoop(false)
    setLoopName("")
  }

  const saveCurrentLoop = (customName?: string) => {
    const sourceSeg = abLoop ?? (range && hasSteps ? rangeSegment(steps, range) : null)
    if (!sourceSeg) return
    const id = newId()
    const next = addSavedLoop(
      savedLoops,
      { id, name: customName ?? loopName, start: sourceSeg.start, end: sourceSeg.end },
      duration,
    )
    if (next.length === savedLoops.length) return
    setSavedLoops(next)
    persist({ loops: next })
    const created = next[next.length - 1]
    setAbLoop({ start: created.start, end: created.end })
    setActiveLoopId(created.id)
    setRange(null)
    setSavingLoop(false)
    setLoopName("")
    haptics.select?.()
    track("loop_saved", { count: next.length })
  }

  const selectSavedLoop = (loop: SavedLoop) => {
    if (activeLoopId === loop.id) {
      clearAbLoop()
      return
    }
    const seg = normalizeSegment(loop.start, loop.end, duration)
    if (!seg) return
    setAbLoop(seg)
    setActiveLoopId(loop.id)
    setRange(null)
    setTrimMode(false)
    setLooping(true)
    seek(seg.start)
    player.play()
    haptics.select?.()
  }

  const confirmDeleteSavedLoop = (loop: SavedLoop) => {
    Alert.alert(`Delete "${loop.name}"?`, undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          const next = removeSavedLoop(savedLoops, loop.id)
          setSavedLoops(next)
          persist({ loops: next })
          if (activeLoopId === loop.id) clearAbLoop()
        },
      },
    ])
  }

  const resetTrim = () => {
    setTrim({ start: 0, end: duration })
    persist({ trim: null })
    setTrimMode(false)
  }

  const currentStep = stepIndexAt(steps, time)
  const activeSavedLoop = activeLoopId ? savedLoops.find((l) => l.id === activeLoopId) : undefined
  const canSaveActiveSegment = Boolean(abLoop || (range && hasSteps))

  // ---------- recording ----------
  const startCountdown = async () => {
    if (Platform.OS !== "web" && !permission?.granted) {
      const res = await requestPermission()
      if (!res.granted) {
        Alert.alert("Camera needed", "Allow camera access to record yourself practising.")
        return
      }
    }
    setTool(null)
    setCameraOn(true)
    player.pause()
    const seg = segmentRef.current
    recordSegment.current = seg
    seek(seg.start)
    setCount(countdownLength)
    setPhase("countdown")
  }

  useEffect(() => {
    if (phase !== "countdown") return
    if (count <= 0) {
      beginRecording()
      return
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count])

  const beginRecording = () => {
    stopRequested.current = false
    setPhase("recording")
    const seg = recordSegment.current
    seek(seg.start)
    player.play()
    track("practice_started", { speed, mirrored, segment: Math.round(seg.end - seg.start) })

    const done = (uri: string | undefined) => {
      player.pause()
      if (recordTimer.current) clearTimeout(recordTimer.current)
      setPhase("practice")
      if (!uri) return
      const takeId = newId()
      let stored = uri
      try {
        stored = storeTake(session.id, takeId, uri)
      } catch {
        stored = uri
      }
      const fresh = getSession(session.id)
      const takes = [
        ...(fresh?.takes ?? []),
        {
          id: takeId,
          uri: stored,
          createdAt: Date.now(),
          segmentStart: seg.start,
          segmentEnd: seg.end,
          speed,
        },
      ]
      persist({ takes })
      track("recording_done")
      navigation.navigate("Review", { sessionId: session.id, takeId })
    }

    const cam = cameraRef.current
    if (!cam || Platform.OS === "web") {
      // No camera recording here (web preview): nothing to review.
      setPhase("practice")
      player.pause()
      return
    }
    // Safety net: stop a little after the segment should have ended in real time.
    const wall = segmentWallSeconds(seg, speed)
    recordTimer.current = setTimeout(() => finishRecording(), (wall + 1.5) * 1000)
    cam
      .recordAsync({ maxDuration: Math.ceil(wall + 3) })
      .then((r) => done(r?.uri))
      .catch(() => done(undefined))
  }

  const cancelCountdown = () => setPhase("practice")

  // ---------- layout ----------
  const effectiveLayout: Layout = landscape && layout === "stack" ? "side" : layout
  const mirrorStyle = mirrored ? { transform: [{ scaleX: -1 as number }] } : null

  const reference = (
    <View style={styles.pane}>
      <View style={[styles.fill, mirrorStyle]}>
        <VideoView
          player={player}
          style={styles.media}
          contentFit="contain"
          nativeControls={false}
          allowsPictureInPicture={false}
        />
      </View>
      <PaneLabel text={mirrored ? "Reference · Mirror" : "Reference"} />
      {mirrored ? <SideLabels /> : null}
      {phase === "practice" ? (
        <Pressable style={styles.media} onPress={togglePlay}>
          {!playing ? (
            <View style={[styles.fill, styles.center]}>
              <View style={styles.playBadge}>
                <Text style={styles.playGlyph}>▶</Text>
              </View>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  )

  const camera = cameraOn ? (
    <View style={styles.pane}>
      {permission?.granted && Platform.OS !== "web" ? (
        <CameraView
          ref={cameraRef}
          style={styles.media}
          facing="front"
          mode="video"
          mute
          mirror
          active={cameraOn}
        />
      ) : (
        <View style={[styles.fill, styles.center, { backgroundColor: "#1E1B2B", padding: 12 }]}>
          <Icon name="camera" size={28} tone="brand-foreground" />
          <Text style={styles.cameraHint}>
            {Platform.OS === "web"
              ? "Your camera shows here on iPhone"
              : "See yourself here while you practise"}
          </Text>
          {Platform.OS !== "web" ? (
            <Chip label="Turn on camera" onPress={() => requestPermission()} />
          ) : null}
        </View>
      )}
      <PaneLabel text="You · Mic off" />
      {phase === "recording" ? <View style={styles.recDot} /> : null}
    </View>
  ) : null

  let stage: React.ReactNode
  if (!cameraOn || effectiveLayout === "stack" || effectiveLayout === "side") {
    stage = (
      <View
        style={[
          styles.stage,
          { flexDirection: !cameraOn || effectiveLayout === "side" ? "row" : "column" },
        ]}
      >
        {reference}
        {camera}
      </View>
    )
  } else if (effectiveLayout === "ghost") {
    stage = (
      <View style={styles.stage}>
        {camera}
        <View style={[StyleSheet.absoluteFill, { opacity: 0.45 }]} pointerEvents="none">
          {reference}
        </View>
      </View>
    )
  } else {
    stage = (
      <View style={styles.stage}>
        {reference}
        <View style={styles.pip}>{camera}</View>
      </View>
    )
  }

  const recording = phase !== "practice"
  const segLen = segment.end - segment.start

  let segmentSummary = "Whole video"
  if (activeSavedLoop) segmentSummary = activeSavedLoop.name
  else if (abLoop && !trimMode) segmentSummary = "A–B loop"
  else if (range && hasSteps) {
    segmentSummary =
      range.from === range.to ? `Step ${range.from + 1}` : `Steps ${range.from + 1}–${range.to + 1}`
  } else if (trimMode || hasTrim) segmentSummary = "Trim"
  else if (hasSteps) segmentSummary = `Step ${currentStep + 1} of ${steps.length}`

  const showSegLen = Boolean(segLen > 0 && (abLoop || (range && hasSteps) || trimMode || hasTrim))

  return (
    <View style={[styles.fill, { backgroundColor: C.bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <PressableScale onPress={() => navigation.navigate("Home")} testID="practice-back">
          <View style={styles.iconBtn}>
            <Icon name="back" size={20} tone="brand-foreground" />
          </View>
        </PressableScale>
        <Text style={styles.title} numberOfLines={1}>
          {session.title}
        </Text>
        <PressableScale
          onPress={() => navigation.navigate("Review", { sessionId: session.id })}
          testID="practice-takes"
        >
          <View style={styles.iconBtn}>
            <Text style={styles.takesCount}>{session.takes.length}</Text>
          </View>
        </PressableScale>
      </View>

      <View style={[styles.fill, landscape && { flexDirection: "row" }]}>
        <View style={styles.fill}>
          {stage}
          {phase === "countdown" ? (
            <View style={styles.countdownOverlay} pointerEvents="none">
              <Text style={styles.countdownHero}>{count > 0 ? count : "Go!"}</Text>
              <Text style={styles.countdownSub}>Mic off · Auto-stops at end</Text>
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.controls,
            { paddingBottom: Math.max(insets.bottom, 10) },
            landscape && { width: 350 },
          ]}
        >
          {recording ? (
            <View style={styles.recordBar}>
              {phase === "countdown" ? (
                <>
                  <Text style={styles.countText}>{count > 0 ? count : "Go"}</Text>
                  <Text style={styles.muted}>Get in position…</Text>
                  <Chip label="Cancel" onPress={cancelCountdown} />
                </>
              ) : (
                <>
                  <Text style={styles.recText}>● Recording (mic off)</Text>
                  <Text style={styles.muted}>
                    Stops automatically at {formatTime(segment.end, true)}
                  </Text>
                  <Chip label="Stop" onPress={finishRecording} active />
                </>
              )}
            </View>
          ) : (
            <>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>{formatTime(time, true)}</Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {segmentSummary}
                  {showSegLen ? ` · ${segLen.toFixed(1)}s` : ""}
                </Text>
                <Text style={styles.timeText}>{formatTime(duration, true)}</Text>
              </View>

              <Timeline
                duration={duration}
                currentTime={time}
                steps={steps}
                boundaries={boundaries}
                selected={abLoop ? null : range}
                abLoop={abLoop}
                trimMode={trimMode}
                trim={trim}
                hasTrim={hasTrim}
                beats={showBeats && session.beat ? session.beat.beats : undefined}
                onSeek={seek}
                onScrubStart={() => {
                  scrubbing.current = true
                  wasPlaying.current = player.playing
                  player.pause()
                }}
                onScrubEnd={() => {
                  scrubbing.current = false
                  if (wasPlaying.current) player.play()
                }}
                onBoundariesChange={(b) => {
                  setBoundaries(b)
                  persist({ boundaries: b, stepsFrom: "manual" })
                }}
                onAbLoopChange={(nextAb) => {
                  setAbLoop(nextAb)
                  setActiveLoopId(null)
                }}
                onTrimChange={(t) => {
                  const next = {
                    start: Math.max(0, t.start),
                    end: Math.min(duration, t.end),
                  }
                  setTrim(next)
                  persist({ trim: next })
                }}
                onBoundaryTap={(i) => {
                  Alert.alert("Step boundary", `At ${formatTime(boundaries[i], true)}`, [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: () => setBounds(removeBoundary(boundaries, i, duration)),
                    },
                  ])
                }}
              />

              {session.beatChecked && !session.beat && !hasSteps && tool !== "steps" ? (
                <View style={styles.quickMarkBar}>
                  <Text style={[styles.muted, { flex: 1 }]} numberOfLines={2}>
                    {beatNote ?? "No steady beat found — tap Mark step as the video plays."}
                  </Text>
                  <Chip label="＋ Mark step" small active onPress={markStep} testID="quick-mark" />
                </View>
              ) : null}

              {hasSteps ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.stepRow}
                >
                  <Chip
                    label="All"
                    small
                    active={!range && !abLoop}
                    onPress={() => {
                      setRange(null)
                      clearAbLoop()
                      seek(hasTrim && session.trim ? session.trim.start : 0)
                    }}
                  />
                  {steps.map((s) => {
                    const on = !abLoop && !!range && s.index >= range.from && s.index <= range.to
                    return (
                      <Chip
                        key={s.index}
                        label={`${s.index + 1}`}
                        small
                        active={on}
                        current={!range && !abLoop && s.index === currentStep}
                        onPress={() => onStepTap(s.index)}
                        testID={`step-${s.index + 1}`}
                      />
                    )
                  })}
                </ScrollView>
              ) : null}

              {savedLoops.length > 0 && tool !== "loops" ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.stepRow}
                >
                  {savedLoops.map((loop) => (
                    <Chip
                      key={loop.id}
                      label={`${loop.name} · ${formatTime(loop.start)}–${formatTime(loop.end)}`}
                      small
                      active={activeLoopId === loop.id}
                      onPress={() => selectSavedLoop(loop)}
                      onLongPress={() => confirmDeleteSavedLoop(loop)}
                      testID={`saved-loop-${loop.id}`}
                    />
                  ))}
                </ScrollView>
              ) : null}

              <View style={styles.transport}>
                <IconChip
                  label="−5s"
                  onPress={() => seek(player.currentTime - 5)}
                  accessibilityLabel="Back 5 seconds"
                />
                <PressableScale onPress={togglePlay} testID="play-toggle">
                  <View style={styles.playBtn}>
                    <Text style={styles.playBtnGlyph}>{playing ? "❚❚" : "▶"}</Text>
                  </View>
                </PressableScale>
                <IconChip
                  label="+5s"
                  onPress={() => seek(player.currentTime + 5)}
                  accessibilityLabel="Forward 5 seconds"
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.toolRow}
              >
                <Chip
                  label={speed === 1 ? "1x" : `${speed}x`}
                  active={speed !== 1 || tool === "speed"}
                  onPress={() => setTool(tool === "speed" ? null : "speed")}
                  testID="tool-speed"
                />
                <Chip
                  label="Mirror"
                  active={mirrored}
                  onPress={toggleMirror}
                  testID="tool-mirror"
                />
                <Chip
                  label={savedLoops.length ? `A–B · ${savedLoops.length}` : "A–B"}
                  active={tool === "loops" || Boolean(abLoop)}
                  onPress={() => {
                    setTrimMode(false)
                    setTool(tool === "loops" ? null : "loops")
                  }}
                  testID="tool-loops"
                />
                <Chip
                  label="Loop"
                  active={looping}
                  onPress={() => setLooping((l) => !l)}
                  testID="tool-loop"
                />
                <Chip
                  label={hasSteps ? `Steps · ${steps.length}` : "Steps"}
                  active={tool === "steps"}
                  onPress={() => setTool(tool === "steps" ? null : "steps")}
                  testID="tool-steps"
                />
                <Chip
                  label={hasTrim && !trimMode ? "Trim ●" : "Trim"}
                  active={trimMode}
                  onPress={() => {
                    const next = !trimMode
                    setTrimMode(next)
                    if (next) {
                      setTool(null)
                      setRange(null)
                      clearAbLoop()
                      setLooping(true)
                      if (!session.trim) setTrim({ start: 0, end: duration })
                    } else if (!range) {
                      persist({
                        trim: trim.start <= 0.01 && trim.end >= duration - 0.01 ? null : trim,
                      })
                    }
                  }}
                  testID="tool-trim"
                />
                <Chip
                  label={
                    layout === "stack"
                      ? "Layout: Stacked"
                      : layout === "side"
                        ? "Layout: Side by side"
                        : layout === "pip"
                          ? "Layout: Small you"
                          : "Layout: Ghost"
                  }
                  onPress={() => {
                    const order: Layout[] = ["stack", "side", "pip", "ghost"]
                    setLayout(order[(order.indexOf(layout) + 1) % order.length])
                    setCameraOn(true)
                  }}
                  testID="tool-layout"
                />
                <Chip
                  label={cameraOn ? "Camera on" : "Camera off"}
                  active={cameraOn}
                  onPress={() => setCameraOn((c) => !c)}
                />
              </ScrollView>

              {trimMode ? (
                <View style={styles.panel}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.panelTitle}>
                      Trim · {formatTime(trim.start, true)} – {formatTime(trim.end, true)}
                    </Text>
                    <Chip label="Reset trim" small onPress={resetTrim} testID="trim-reset" />
                  </View>
                  <Text style={styles.hint}>
                    Drag the blue handles on the timeline to trim out the intro or outro.
                  </Text>
                </View>
              ) : null}

              {tool === "speed" ? (
                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Speed · pitch stays the same</Text>
                  <View style={styles.row}>
                    {SPEEDS.map((s) => (
                      <Chip
                        key={s}
                        label={`${s}x`}
                        active={speed === s}
                        onPress={() => changeSpeed(s)}
                        testID={`speed-${s}`}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {tool === "loops" ? (
                <View style={styles.panel}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.panelTitle}>A–B & Saved Loops</Text>
                    {abLoop ? (
                      <Text style={[styles.muted, { color: C.accent }]}>
                        {formatTime(abLoop.start, true)} – {formatTime(abLoop.end, true)}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.row}>
                    <Chip
                      label={abLoop ? `A · ${formatTime(abLoop.start, true)}` : "Set A"}
                      active={Boolean(abLoop)}
                      onPress={markA}
                      testID="ab-set-a"
                    />
                    <Chip
                      label={abLoop ? `B · ${formatTime(abLoop.end, true)}` : "Set B"}
                      active={Boolean(abLoop)}
                      onPress={markB}
                      testID="ab-set-b"
                    />
                    {canSaveActiveSegment && !savingLoop ? (
                      <Chip
                        label="Save loop"
                        onPress={() => {
                          setLoopName("")
                          setSavingLoop(true)
                        }}
                        testID="ab-save-open"
                      />
                    ) : null}
                    {abLoop ? <Chip label="Clear" onPress={clearAbLoop} testID="ab-clear" /> : null}
                  </View>

                  {savingLoop ? (
                    <View style={styles.saveBox}>
                      <View style={styles.row}>
                        {LOOP_PRESETS.map((preset) => (
                          <Chip
                            key={preset}
                            label={preset}
                            small
                            onPress={() => saveCurrentLoop(preset)}
                          />
                        ))}
                      </View>
                      <View style={styles.saveInputRow}>
                        <TextInput
                          style={styles.saveInput}
                          value={loopName}
                          onChangeText={setLoopName}
                          placeholder={`Loop ${savedLoops.length + 1}`}
                          placeholderTextColor={C.muted}
                          returnKeyType="done"
                          onSubmitEditing={() => saveCurrentLoop()}
                          testID="ab-save-input"
                        />
                        <Chip
                          label="Save"
                          small
                          active
                          onPress={() => saveCurrentLoop()}
                          testID="ab-save-confirm"
                        />
                        <Chip label="Cancel" small onPress={() => setSavingLoop(false)} />
                      </View>
                    </View>
                  ) : null}

                  {savedLoops.length > 0 ? (
                    <View style={styles.savedList}>
                      {savedLoops.map((loop) => {
                        const on = activeLoopId === loop.id
                        return (
                          <View key={loop.id} style={styles.savedRow}>
                            <PressableScale
                              onPress={() => selectSavedLoop(loop)}
                              style={{ flex: 1 }}
                            >
                              <View style={[styles.savedChip, on && { backgroundColor: C.chipOn }]}>
                                <Text style={styles.chipText} numberOfLines={1}>
                                  {loop.name}
                                </Text>
                                <Text style={styles.savedTime}>
                                  {formatTime(loop.start, true)} – {formatTime(loop.end, true)}
                                </Text>
                              </View>
                            </PressableScale>
                            <PressableScale
                              onPress={() => confirmDeleteSavedLoop(loop)}
                              accessibilityLabel={`Delete ${loop.name}`}
                            >
                              <View style={styles.deleteBtn}>
                                <Text style={styles.chipText}>×</Text>
                              </View>
                            </PressableScale>
                          </View>
                        )
                      })}
                    </View>
                  ) : (
                    <Text style={styles.hint}>
                      Tap Set A and Set B (or drag A/B on the timeline) to loop any move, then tap
                      Save loop to name and keep it on this phone.
                    </Text>
                  )}
                </View>
              ) : null}

              {tool === "steps" ? (
                <View style={styles.panel}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.panelTitle}>Steps</Text>
                    {analyzing ? (
                      <View style={styles.row}>
                        <ActivityIndicator color={C.beat} size="small" />
                        <Text style={styles.muted}> Listening for the beat…</Text>
                      </View>
                    ) : session.beat ? (
                      <Text style={[styles.muted, { color: C.beat }]}>
                        {session.beat.bpm} BPM found
                      </Text>
                    ) : null}
                  </View>

                  {session.beat ? (
                    <>
                      <View style={styles.row}>
                        <Chip
                          label={`Split every ${beatsPerStep} beats`}
                          active={session.stepsFrom === "beats"}
                          onPress={splitOnBeats}
                          testID="split-beats"
                        />
                        {[4, 8].map((n) => (
                          <Chip
                            key={n}
                            label={`${n}`}
                            small
                            active={beatsPerStep === n}
                            onPress={() => {
                              setBeatsPerStep(n)
                              if (session.stepsFrom === "beats")
                                applyBeats(
                                  anchorBeat ?? nearestBeatIndex(session.beat!.beats, 0),
                                  n,
                                )
                            }}
                          />
                        ))}
                      </View>
                      {session.stepsFrom === "beats" ? (
                        <View style={styles.row}>
                          <Text style={styles.muted}>First beat</Text>
                          <Chip label="◀" small onPress={() => shiftFirstBeat(-1)} />
                          <Chip label="▶" small onPress={() => shiftFirstBeat(1)} />
                          <Chip label="½ tempo" small onPress={() => scaleTempo(0.5)} />
                          <Chip label="2× tempo" small onPress={() => scaleTempo(2)} />
                        </View>
                      ) : null}
                      <Chip
                        label={showBeats ? "Hide beat marks" : "Show beat marks"}
                        small
                        onPress={() => setShowBeats((v) => !v)}
                      />
                    </>
                  ) : session.beatChecked && beatNote ? (
                    <Text style={styles.muted}>{beatNote}</Text>
                  ) : session.beatChecked ? (
                    <Text style={styles.muted}>
                      No steady beat found. Tap Mark step as the video plays.
                    </Text>
                  ) : null}

                  <View style={styles.row}>
                    <Chip label="＋ Mark step" active onPress={markStep} testID="mark-step" />
                    {hasSteps ? (
                      <Chip
                        label="Clear steps"
                        onPress={() =>
                          Alert.alert("Clear all steps?", undefined, [
                            { text: "Cancel", style: "cancel" },
                            { text: "Clear", style: "destructive", onPress: () => setBounds([]) },
                          ])
                        }
                      />
                    ) : null}
                  </View>
                  <Text style={styles.hint}>
                    Play or scrub to where a step starts, then tap Mark step. Drag a yellow line to
                    adjust it, tap it to delete. Tap a step number to loop it, then tap the next one
                    to loop several in a row.
                  </Text>
                </View>
              ) : null}

              <View style={styles.recordRow}>
                <PressableScale onPress={cycleCountdown} testID="record-countdown">
                  <View style={styles.countdownBtn}>
                    <Text style={styles.countdownBtnText}>{countdownLength}s</Text>
                  </View>
                </PressableScale>
                <PressableScale onPress={startCountdown} style={{ flex: 1 }} testID="record">
                  <View style={styles.recordBtn}>
                    <View style={styles.recordDot} />
                    <Text style={styles.recordLabel} numberOfLines={1}>
                      Record
                      {activeSavedLoop
                        ? ` ${activeSavedLoop.name}`
                        : abLoop && !trimMode
                          ? " A–B"
                          : range && hasSteps
                            ? range.from === range.to
                              ? ` step ${range.from + 1}`
                              : ` steps ${range.from + 1}–${range.to + 1}`
                            : trimMode || hasTrim
                              ? " trim"
                              : ""}
                    </Text>
                  </View>
                </PressableScale>
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  )
}

function Chip({
  label,
  onPress,
  onLongPress,
  active,
  small,
  current,
  testID,
}: {
  label: string
  onPress: () => void
  onLongPress?: () => void
  active?: boolean
  small?: boolean
  current?: boolean
  testID?: string
}) {
  return (
    <PressableScale onPress={onPress} onLongPress={onLongPress} testID={testID}>
      <View
        style={[
          styles.chip,
          small && styles.chipSmall,
          active && { backgroundColor: C.chipOn },
          current && { borderColor: C.beat, borderWidth: 1 },
        ]}
      >
        <Text style={[styles.chipText, small && { fontSize: 13 }]}>{label}</Text>
      </View>
    </PressableScale>
  )
}

function IconChip({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string
  onPress: () => void
  accessibilityLabel: string
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={accessibilityLabel}>
      <View style={[styles.chip, { minWidth: 56, alignItems: "center" }]}>
        <Text style={styles.chipText}>{label}</Text>
      </View>
    </Pressable>
  )
}

function PaneLabel({ text }: { text: string }) {
  return (
    <View style={styles.paneLabel} pointerEvents="none">
      <Text style={styles.paneLabelText}>{text}</Text>
    </View>
  )
}

/** Big L and R, like a mirror: the dancer's left is on the left of the mirrored video. */
function SideLabels() {
  return (
    <View style={styles.sideLabels} pointerEvents="none">
      <Text style={styles.sideLabel}>L</Text>
      <Text style={styles.sideLabel}>R</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  cameraHint: { color: C.muted, fontSize: 13, textAlign: "center" },
  center: { alignItems: "center", gap: 10, justifyContent: "center" },
  chip: {
    backgroundColor: C.chip,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipSmall: { alignItems: "center", minWidth: 36, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: C.text, fontSize: 14, fontWeight: "600" },
  controls: { gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  countText: { color: C.text, fontSize: 40, fontWeight: "800" },
  countdownBtn: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 26,
    height: 52,
    justifyContent: "center",
    minWidth: 58,
    paddingHorizontal: 14,
  },
  countdownBtnText: { color: C.text, fontSize: 15, fontWeight: "700" },
  countdownHero: {
    color: "#FFFFFF",
    fontSize: 96,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowRadius: 12,
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    backgroundColor: "rgba(11,10,18,0.45)",
    justifyContent: "center",
  },
  countdownSub: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 8,
  },
  deleteBtn: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 16,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  fill: { flex: 1 },
  hint: { color: C.muted, fontSize: 12, lineHeight: 17 },
  iconBtn: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 19,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  media: { height: "100%", left: 0, position: "absolute", top: 0, width: "100%" },
  muted: { color: C.muted, fontSize: 13 },
  pane: {
    backgroundColor: "#000",
    borderRadius: 16,
    flex: 1,
    overflow: "hidden",
  },
  paneLabel: {
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    position: "absolute",
    top: 8,
  },
  paneLabelText: { color: C.text, fontSize: 12, fontWeight: "600" },
  panel: { backgroundColor: C.panel, borderRadius: 16, gap: 10, padding: 12 },
  panelTitle: { color: C.text, fontSize: 14, fontWeight: "700" },
  pip: {
    aspectRatio: 9 / 14,
    borderColor: "rgba(255,255,255,0.7)",
    borderRadius: 14,
    borderWidth: 2,
    bottom: 14,
    overflow: "hidden",
    position: "absolute",
    right: 18,
    width: "36%",
  },
  playBadge: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 32,
    height: 64,
    justifyContent: "center",
    width: 64,
  },
  playBtn: {
    alignItems: "center",
    backgroundColor: C.text,
    borderRadius: 29,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  playBtnGlyph: { color: C.bg, fontSize: 20, fontWeight: "700" },
  playGlyph: { color: C.text, fontSize: 26, marginLeft: 4 },
  quickMarkBar: {
    alignItems: "center",
    backgroundColor: C.panel,
    borderRadius: 14,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recDot: {
    backgroundColor: "#FF3B30",
    borderRadius: 6,
    height: 12,
    position: "absolute",
    right: 12,
    top: 12,
    width: 12,
  },
  recText: { color: "#FF6B6B", fontSize: 18, fontWeight: "700" },
  recordBar: { alignItems: "center", gap: 8, paddingVertical: 12 },
  recordBtn: {
    alignItems: "center",
    backgroundColor: C.accent,
    borderRadius: 26,
    flexDirection: "row",
    gap: 10,
    height: 52,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  recordDot: { backgroundColor: "#fff", borderRadius: 7, height: 14, width: 14 },
  recordLabel: { color: "#fff", fontSize: 16, fontWeight: "700" },
  recordRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  row: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rowBetween: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  saveBox: { gap: 8 },
  saveInput: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12,
    color: C.text,
    flex: 1,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  saveInputRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  savedChip: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  savedList: { gap: 6 },
  savedRow: { alignItems: "center", flexDirection: "row", gap: 6 },
  savedTime: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontVariant: ["tabular-nums"] },
  sideLabel: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 34,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 6,
  },
  sideLabels: {
    bottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    left: 14,
    position: "absolute",
    right: 14,
  },
  stage: { flex: 1, gap: 6, paddingHorizontal: 8 },
  stepRow: { gap: 6, paddingVertical: 2 },
  takesCount: { color: C.text, fontWeight: "700" },
  timeRow: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "space-between" },
  timeText: { color: C.text, fontSize: 12, fontVariant: ["tabular-nums"] },
  title: { color: C.text, flex: 1, fontSize: 16, fontWeight: "600", textAlign: "center" },
  toolRow: { gap: 8, paddingVertical: 2 },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    height: 48,
    paddingHorizontal: 12,
  },
  transport: {
    alignItems: "center",
    flexDirection: "row",
    gap: 22,
    justifyContent: "center",
  },
})
