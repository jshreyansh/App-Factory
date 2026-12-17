/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
/* eslint-disable no-restricted-imports -- dark video panel uses a bare TextInput for naming loops */
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  Text as RNText,
} from "react-native"
/* eslint-enable no-restricted-imports */
import { CameraView, useCameraPermissions } from "expo-camera"
import { useKeepAwake } from "expo-keep-awake"
import * as ScreenOrientation from "expo-screen-orientation"
import { useVideoPlayer, VideoView } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics, type IconName } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { analyzeVideoBeats } from "./analyze"
import { createClock } from "./clock"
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
  type Step,
  type StepRange,
} from "./steps"
import { Timeline } from "./Timeline"

const SPEEDS = [0.25, 0.5, 0.75, 1] as const
const COUNTDOWNS: readonly CountdownSeconds[] = [3, 5, 10]
const LOOP_PRESETS = ["Intro", "Chorus", "Drop", "Hook", "Bridge"] as const

/** How the camera and the reference share the screen while recording, as in Dance Buddy. */
type RecLayout = "pip" | "side" | "swap"
type Phase = "practice" | "ready" | "countdown" | "recording"

const C = {
  bg: "#0B0A12",
  panel: "#17151F",
  chip: "rgba(255,255,255,0.08)",
  chipOn: "#E1002D",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.62)",
  accent: "#E1002D",
  red: "#E1002D",
  rail: "rgba(0,0,0,0.65)",
  green: "rgba(16,185,129,0.9)",
  beat: "#FFD166",
  trim: "#4FD1FF",
}

interface Props extends AppStackScreenProps<"Practice"> {}

export const PracticeScreen: FC<Props> = function PracticeScreen({ navigation, route }) {
  useKeepAwake()
  const { sessionId, step, abStart, abEnd, retake } = route.params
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
      retake={retake}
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
  retake,
}: {
  session: Session
  setSession: (s: Session) => void
  navigation: Props["navigation"]
  initialStep?: number
  initialAb: Segment | null
  /** Set by Compare's Retake: open the ready card straight away. */
  retake?: number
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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one clock for the screen's life
  const clock = useMemo(() => createClock(initialAb?.start ?? 0), [])
  const [currentStep, setCurrentStep] = useState(-1)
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
  const [recLayout, setRecLayout] = useState<RecLayout>("pip")
  const [stepsOpen, setStepsOpen] = useState(false)
  const [railOpen, setRailOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [videoAspect, setVideoAspect] = useState<number | null>(null)
  const [camReady, setCamReady] = useState(false)
  const [showGo, setShowGo] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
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
  const cancelled = useRef(false)
  const loaderOpacity = useRef(new Animated.Value(1)).current
  const recordTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stepsRef = useRef<Step[]>([])
  const currentStepRef = useRef(-1)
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
      if (status === "readyToPlay") setLoaded(true)
      if (status === "error") setLoadFailed(true)
      if (status === "readyToPlay" && player.duration > 0) {
        setDuration(player.duration)
        setTrim((t) => (t.end > 0 ? t : { start: 0, end: player.duration }))
        if (!session.duration) persist({ duration: player.duration })
        if (initialAb) {
          player.currentTime = initialAb.start
          clock.set(initialAb.start)
        }
      }
    })
    const pc = player.addListener("playingChange", ({ isPlaying }) => setPlaying(isPlaying))
    // Fill the screen with a portrait video on a portrait phone (as Dance Buddy does); letterbox
    // anything whose shape is far from the screen's so no dancer gets cropped out.
    const sl = player.addListener("sourceLoad", ({ availableVideoTracks }) => {
      const size = availableVideoTracks[0]?.size
      if (size && size.width > 0 && size.height > 0) setVideoAspect(size.width / size.height)
    })
    return () => {
      s.remove()
      pc.remove()
      sl.remove()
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
      if (!scrubbing.current) clock.set(currentTime)
      const idx = stepIndexAt(stepsRef.current, currentTime)
      if (idx !== currentStepRef.current) {
        currentStepRef.current = idx
        setCurrentStep(idx)
      }
      if (scrubbing.current) return
      const seg = segmentRef.current
      if (phaseRef.current === "recording") {
        if (currentTime >= seg.end - 0.04) finishRecording()
        return
      }
      if (phaseRef.current === "countdown" || phaseRef.current === "ready") return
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
  }, [player, duration, finishRecording, clock])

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
    clock.set(clamped)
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

  /** Loop the part around the playhead (its step, or 4 seconds); drag the loop's ends to size it. */
  const loopHere = () => {
    const t = player.currentTime
    const cap = session.trim ? session.trim : { start: 0, end: duration }
    const idx = stepIndexAt(steps, t)
    let seg = hasSteps && idx >= 0 ? { start: steps[idx].start, end: steps[idx].end } : null
    if (!seg) {
      const start = Math.max(cap.start, t - 1)
      seg = { start, end: Math.min(cap.end, start + 4) }
    }
    setRange(null)
    setActiveLoopId(null)
    setAbLoop(seg)
    setLooping(true)
    seek(seg.start)
    player.play()
    haptics.select?.()
    track("loop_here")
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

  stepsRef.current = steps
  useEffect(() => {
    const idx = stepIndexAt(steps, clock.get())
    currentStepRef.current = idx
    setCurrentStep(idx)
  }, [steps, clock])
  const activeSavedLoop = activeLoopId ? savedLoops.find((l) => l.id === activeLoopId) : undefined
  const canSaveActiveSegment = Boolean(abLoop || (range && hasSteps))

  // ---------- loader ----------
  // A black "Setting up for practice" screen that fades out once the video can play.
  useEffect(() => {
    if (!loaded) return
    Animated.timing(loaderOpacity, { toValue: 0, duration: 350, useNativeDriver: true }).start()
  }, [loaded, loaderOpacity])

  useEffect(() => {
    player.muted = muted
  }, [player, muted])

  // ---------- recording ----------
  /** Record & Compare: pause, bring the camera up and show the ready card. */
  const openReady = async () => {
    if (Platform.OS !== "web" && !permission?.granted) {
      const res = await requestPermission()
      if (!res.granted) {
        Alert.alert("Camera needed", "Allow camera access to record yourself practising.")
        return
      }
    }
    setStepsOpen(false)
    setRailOpen(false)
    player.pause()
    setCamReady(false)
    seek(segmentRef.current.start)
    setPhase("ready")
    track("record_ready_opened")
  }

  // Compare's Retake brings the dancer back here with the ready card open.
  useEffect(() => {
    if (retake) openReady()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retake])

  const startCountdown = () => {
    const seg = segmentRef.current
    recordSegment.current = seg
    seek(seg.start)
    setCount(countdownLength)
    setPhase("countdown")
    haptics.select?.()
  }

  useEffect(() => {
    if (phase !== "countdown") return
    if (count <= 0) {
      setShowGo(true)
      beginRecording()
      return
    }
    haptics.select?.()
    const t = setTimeout(() => setCount((c) => c - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count])

  useEffect(() => {
    if (!showGo) return
    const t = setTimeout(() => setShowGo(false), 800)
    return () => clearTimeout(t)
  }, [showGo])

  // The REC clock.
  useEffect(() => {
    if (phase !== "recording") return
    const started = Date.now()
    setRecSeconds(0)
    const t = setInterval(() => setRecSeconds((Date.now() - started) / 1000), 250)
    return () => clearInterval(t)
  }, [phase])

  const beginRecording = () => {
    stopRequested.current = false
    cancelled.current = false
    setPhase("recording")
    const seg = recordSegment.current
    seek(seg.start)
    player.play()
    track("practice_started", {
      speed,
      mirrored,
      layout: recLayout,
      segment: Math.round(seg.end - seg.start),
    })

    const done = (uri: string | undefined) => {
      player.pause()
      if (recordTimer.current) clearTimeout(recordTimer.current)
      setPhase("practice")
      setShowGo(false)
      if (!uri || cancelled.current) return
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
      track("recording_done", { layout: recLayout })
      navigation.navigate("Review", { sessionId: session.id, takeId })
    }

    const cam = cameraRef.current
    if (!cam || Platform.OS === "web") {
      // No camera recording here (web preview): nothing to compare.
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

  /** X: leave the ready card or countdown, or throw the take away mid-recording. */
  const closeRecording = () => {
    if (phase === "recording") {
      cancelled.current = true
      finishRecording()
      track("recording_cancelled")
      return
    }
    setPhase("practice")
  }

  const toggleTrim = () => {
    const next = !trimMode
    setTrimMode(next)
    if (next) {
      setRange(null)
      clearAbLoop()
      setLooping(true)
      if (!session.trim) setTrim({ start: 0, end: duration })
    } else if (!range) {
      persist({ trim: trim.start <= 0.01 && trim.end >= duration - 0.01 ? null : trim })
    }
    haptics.select?.()
  }

  const cycleSpeed = () => {
    const order = [1, 0.75, 0.5, 0.25]
    changeSpeed(order[(order.indexOf(speed) + 1) % order.length] ?? 1)
  }

  // ---------- layout ----------
  const mirrorStyle = mirrored ? { transform: [{ scaleX: -1 as number }] } : null
  const camUp = phase !== "practice"
  const screenAspect = width / Math.max(1, height)
  const fit: "cover" | "contain" =
    videoAspect && Math.abs(Math.log(videoAspect / screenAspect)) < 0.35 ? "cover" : "contain"

  // Where each of the two videos sits. Both stay mounted in the same place in the tree and only
  // their frames change, so switching layout never restarts the camera.
  type Frame = { left: number; top: number; width: number; height: number }
  const full: Frame = { left: 0, top: 0, width, height }
  const pipW = landscape ? 170 : 120
  const pipH = landscape ? 120 : 160
  const pip: Frame = {
    left: width - insets.right - 16 - pipW,
    top: insets.top + 64,
    width: pipW,
    height: pipH,
  }
  const sideGap = 2
  const sideW = (width - insets.left - insets.right - 24 - sideGap) / 2
  const sideH = landscape
    ? height - insets.top - insets.bottom - 24
    : Math.min(height - insets.top - insets.bottom - 260, (sideW * 16) / 9)
  const sideTop = landscape ? insets.top + 12 : Math.max(insets.top + 64, (height - sideH) / 2 - 30)
  const sideLeft: Frame = { left: insets.left + 12, top: sideTop, width: sideW, height: sideH }
  const sideRight: Frame = { ...sideLeft, left: insets.left + 12 + sideW + sideGap }

  let refFrame = full
  let camFrame = pip
  let refOnTop = false
  if (camUp && recLayout === "side") {
    refFrame = sideLeft
    camFrame = sideRight
  } else if (camUp && recLayout === "swap") {
    refFrame = pip
    camFrame = full
    refOnTop = true
  }
  const refIsSmall = camUp && recLayout !== "pip"
  const camIsSmall = recLayout === "pip"

  let status: string | null = null
  if (trimMode) status = "Trim & Loop Mode On"
  else if (activeSavedLoop) status = activeSavedLoop.name
  else if (abLoop) status = "A–B loop"
  else if (range && hasSteps)
    status =
      range.from === range.to ? `Step ${range.from + 1}` : `Steps ${range.from + 1}–${range.to + 1}`
  else if (hasTrim) status = "Trimmed"
  else if (hasSteps) status = `Step ${currentStep + 1} of ${steps.length}`

  const segLen = segment.end - segment.start
  const wall = segmentWallSeconds(segment, speed)
  const recProgress = Math.min(1, recSeconds / Math.max(0.1, wall))
  const bottomPad = Math.max(insets.bottom, 12)

  return (
    <View style={[styles.fill, { backgroundColor: "#000" }]}>
      {/* Reference video */}
      <View
        style={[
          styles.frame,
          refFrame,
          { zIndex: refOnTop ? 2 : 0 },
          refIsSmall && (recLayout === "swap" ? styles.pipBorder : styles.sideFrame),
        ]}
      >
        <View style={[styles.fill, mirrorStyle]}>
          <VideoView
            player={player}
            style={styles.media}
            contentFit={refIsSmall ? "cover" : fit}
            nativeControls={false}
            allowsPictureInPicture={false}
          />
        </View>
      </View>

      {/* Camera, only while recording */}
      {camUp ? (
        <View
          style={[
            styles.frame,
            camFrame,
            { zIndex: refOnTop ? 0 : 2 },
            camIsSmall ? styles.pipBorder : recLayout === "side" ? styles.sideFrame : null,
          ]}
        >
          {permission?.granted && Platform.OS !== "web" ? (
            <CameraView
              ref={cameraRef}
              style={styles.media}
              facing="front"
              mode="video"
              mute
              mirror
              onCameraReady={() => setCamReady(true)}
            />
          ) : (
            <View style={[styles.fill, styles.center, { backgroundColor: "#111", padding: 8 }]}>
              <Icon name="camera" size={22} color="#fff" />
              <Text style={styles.cameraHint}>
                {Platform.OS === "web" ? "Your camera shows here on iPhone" : "Camera"}
              </Text>
            </View>
          )}
        </View>
      ) : null}

      {phase === "practice" ? (
        <>
          {/* Tap the video to play or pause */}
          <Pressable style={StyleSheet.absoluteFill} onPress={togglePlay} testID="play-toggle">
            {!playing && loaded ? (
              <View style={[styles.fill, styles.center]}>
                <View style={styles.playBadge}>
                  <Icon name="play" size={30} color="#fff" />
                </View>
              </View>
            ) : null}
          </Pressable>

          {/* L and R, as Dance Buddy shows them: the dancer's own left and right. */}
          <View
            style={[styles.sideLabelBox, { left: insets.left + 18, top: height * 0.5 }]}
            pointerEvents="none"
          >
            <RNText style={styles.sideLabel} allowFontScaling={false}>
              {mirrored ? "L" : "R"}
            </RNText>
          </View>
          <View
            style={[
              styles.sideLabelBox,
              { right: insets.right + (railOpen ? 150 : 82), top: height * 0.5 },
            ]}
            pointerEvents="none"
          >
            <RNText style={styles.sideLabel} allowFontScaling={false}>
              {mirrored ? "R" : "L"}
            </RNText>
          </View>

          {/* Top: back, what's looping, takes */}
          <View
            style={[
              styles.topRow,
              { top: insets.top + 8, left: insets.left + 16, right: insets.right + 16 },
            ]}
          >
            <PressableScale onPress={() => navigation.navigate("Home")} testID="practice-back">
              <View style={styles.roundBtn}>
                <Icon name="back" size={20} color="#fff" />
              </View>
            </PressableScale>
            {status ? (
              <View style={styles.statusPill}>
                <Text style={styles.statusText} numberOfLines={1}>
                  {status}
                </Text>
              </View>
            ) : (
              <View />
            )}
            {session.takes.length ? (
              <PressableScale
                onPress={() => {
                  player.pause()
                  navigation.navigate("Review", { sessionId: session.id })
                }}
                testID="practice-takes"
              >
                <View style={styles.takesBtn}>
                  <Icon name="film" size={16} color="#fff" />
                  <Text style={styles.takesCount}>{session.takes.length}</Text>
                </View>
              </PressableScale>
            ) : (
              <View style={{ width: 44 }} />
            )}
          </View>

          {/* Right rail, as in Dance Buddy */}
          <View
            style={[
              styles.rail,
              { top: insets.top + (landscape ? 8 : 72), right: insets.right + 16 },
            ]}
          >
            <RailButton
              open={railOpen}
              icon={muted ? "mute" : "volume"}
              label={muted ? "Unmute" : "Mute"}
              onPress={() => setMuted((m) => !m)}
              testID="rail-mute"
            />
            <RailButton
              open={railOpen}
              icon="mirror"
              label="Mirror"
              active={mirrored}
              onPress={toggleMirror}
              testID="tool-mirror"
            />
            <RailButton
              open={railOpen}
              icon="scissors"
              label="Trim"
              active={trimMode}
              onPress={toggleTrim}
              testID="tool-trim"
            />
            <RailButton
              open={railOpen}
              icon="timer"
              text={`${speed}x`}
              label={`Speed ${speed}x`}
              active={speed !== 1}
              onPress={cycleSpeed}
              testID="tool-speed"
            />
            <RailButton
              open={railOpen}
              icon="steps"
              label={hasSteps ? `Steps · ${steps.length}` : "Steps & loops"}
              active={stepsOpen || Boolean(range) || Boolean(abLoop)}
              onPress={() => setStepsOpen(true)}
              testID="tool-steps"
            />
            <RailButton
              open={railOpen}
              icon={railOpen ? "chevron-up" : "chevron-down"}
              label="Less"
              onPress={() => setRailOpen((o) => !o)}
              testID="rail-toggle"
            />
          </View>

          {/* Bottom: steps, timeline, Speed and Record & Compare */}
          <View
            style={[
              styles.bottom,
              {
                bottom: bottomPad,
                left: insets.left + 12,
                right: insets.right + (landscape ? 90 : 12),
              },
            ]}
          >
            {!trimMode ? (
              <View style={styles.toolsRow}>
                <PressableScale onPress={markStep} testID="mark-step">
                  <View style={styles.toolBtn}>
                    <Icon name="steps" size={15} color="#000" />
                    <Text style={styles.toolBtnText}>Mark step {boundaries.length + 2}</Text>
                  </View>
                </PressableScale>
                <PressableScale onPress={abLoop ? clearAbLoop : loopHere} testID="loop-here">
                  <View style={[styles.toolBtnDark, abLoop && { backgroundColor: C.red }]}>
                    <Icon name="repeat" size={15} color="#fff" />
                    <Text style={styles.toolBtnDarkText}>
                      {abLoop ? "Stop loop" : "Loop this part"}
                    </Text>
                  </View>
                </PressableScale>
                {abLoop ? (
                  <Text style={styles.toolHint} numberOfLines={1}>
                    Drag the white ends
                  </Text>
                ) : null}
              </View>
            ) : null}
            {hasSteps && !trimMode ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.stepRow}
              >
                {steps.map((s) => {
                  const on = !abLoop && !!range && s.index >= range.from && s.index <= range.to
                  const current = !range && !abLoop && s.index === currentStep
                  return (
                    <PressableScale
                      key={s.index}
                      onPress={() => onStepTap(s.index)}
                      testID={`step-${s.index + 1}`}
                    >
                      <View
                        style={[
                          styles.stepChip,
                          on && styles.stepChipOn,
                          current && { borderColor: "#fff" },
                        ]}
                      >
                        <Text style={[styles.stepChipText, on && { fontWeight: "800" }]}>
                          {s.index + 1}
                        </Text>
                      </View>
                    </PressableScale>
                  )
                })}
              </ScrollView>
            ) : null}

            <Timeline
              duration={duration}
              clock={clock}
              steps={steps}
              boundaries={trimMode ? [] : boundaries}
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
                const next = { start: Math.max(0, t.start), end: Math.min(duration, t.end) }
                setTrim(next)
                persist({ trim: next })
              }}
              onBoundaryTap={(i) => {
                Alert.alert(
                  `Step ${i + 2}`,
                  `Starts at ${formatTime(boundaries[i], true)}. Drag its yellow pin to move it.`,
                  [
                    { text: "Jump here", onPress: () => seek(boundaries[i]) },
                    {
                      text: "Delete step mark",
                      style: "destructive",
                      onPress: () => setBounds(removeBoundary(boundaries, i, duration)),
                    },
                    { text: "Cancel", style: "cancel" },
                  ],
                )
              }}
            />

            {trimMode ? (
              <View style={styles.trimRow}>
                <Text style={styles.muted}>
                  Drag IN and OUT · {segLen > 0 ? `${segLen.toFixed(1)}s loop` : ""}
                </Text>
                <View style={styles.row}>
                  <Chip label="Reset" small onPress={resetTrim} testID="trim-reset" />
                  <Chip label="Done" small active onPress={toggleTrim} testID="trim-done" />
                </View>
              </View>
            ) : null}

            <View style={styles.actionRow}>
              <PressableScale onPress={cycleSpeed} style={{ flex: 1 }} testID="bottom-speed">
                <View style={[styles.speedBtn, speed !== 1 && { backgroundColor: C.red }]}>
                  <Icon name="timer" size={16} color="#fff" />
                  <Text style={styles.actionText}>{speed}x</Text>
                </View>
              </PressableScale>
              <PressableScale onPress={openReady} style={{ flex: 2.4 }} testID="record">
                <View style={styles.recordCta}>
                  <View style={styles.recordDot} />
                  <Text style={styles.recordCtaText}>Record & Compare</Text>
                </View>
              </PressableScale>
            </View>
          </View>
        </>
      ) : null}

      {/* Ready card: settings, then Start. The camera is already up behind it. */}
      {phase === "ready" ? (
        <>
          <CloseButton top={insets.top + 8} left={insets.left + 16} onPress={closeRecording} />
          <LayoutPicker
            value={recLayout}
            onChange={setRecLayout}
            top={insets.top + 8}
            right={insets.right + 16}
          />
          <View
            style={[
              styles.readyCard,
              { bottom: bottomPad + 8, left: insets.left + 16, right: insets.right + 16 },
              landscape && { left: undefined, width: 380 },
            ]}
          >
            <Text style={styles.readyTitle}>Ready to practise</Text>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Speed</Text>
              <View style={styles.row}>
                {SPEEDS.map((s) => (
                  <Chip
                    key={s}
                    label={`${s}x`}
                    small
                    active={speed === s}
                    onPress={() => changeSpeed(s)}
                    testID={`speed-${s}`}
                  />
                ))}
              </View>
            </View>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Segment</Text>
              <View style={styles.valuePill}>
                <Text style={styles.valueText}>
                  {Math.floor(segment.start)}s – {Math.ceil(segment.end)}s
                </Text>
              </View>
            </View>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Countdown</Text>
              <View style={styles.row}>
                {COUNTDOWNS.map((n) => (
                  <Chip
                    key={n}
                    label={`${n}s`}
                    small
                    active={countdownLength === n}
                    onPress={() => {
                      setCountdownLength(n)
                      setCountdownSeconds(n)
                      haptics.select?.()
                    }}
                    testID={`countdown-${n}`}
                  />
                ))}
              </View>
            </View>
            <Text style={styles.hint}>
              Step back so your whole body fits. Mic stays off; recording stops by itself at the end
              of the segment.
            </Text>
            <View style={styles.actionRow}>
              <PressableScale onPress={closeRecording} style={{ flex: 1 }} testID="ready-cancel">
                <View style={styles.secondaryBtn}>
                  <Text style={styles.actionText}>Cancel</Text>
                </View>
              </PressableScale>
              <PressableScale
                onPress={startCountdown}
                disabled={!camReady && Platform.OS !== "web"}
                style={{ flex: 1 }}
                testID="ready-start"
              >
                <View
                  style={[
                    styles.primaryBtn,
                    !camReady && Platform.OS !== "web" && { opacity: 0.6 },
                  ]}
                >
                  {camReady || Platform.OS === "web" ? (
                    <Text style={styles.actionText}>Start</Text>
                  ) : (
                    <>
                      <ActivityIndicator color="#fff" size="small" />
                      <Text style={styles.actionText}>Setting up</Text>
                    </>
                  )}
                </View>
              </PressableScale>
            </View>
          </View>
        </>
      ) : null}

      {phase === "countdown" ? (
        <>
          <View
            style={[StyleSheet.absoluteFill, styles.center, styles.countdownDim]}
            pointerEvents="none"
          >
            <Text style={styles.countdownHero}>{count}</Text>
            <View style={styles.infoPill}>
              <Text style={styles.infoPillTitle}>Practice</Text>
              <Text style={styles.infoPillText}>
                Speed {speed}x · Segment {Math.floor(segment.start)}s – {Math.ceil(segment.end)}s
              </Text>
            </View>
          </View>
          <CloseButton top={insets.top + 8} left={insets.left + 16} onPress={closeRecording} />
          <LayoutPicker
            value={recLayout}
            onChange={setRecLayout}
            top={insets.top + 8}
            right={insets.right + 16}
          />
        </>
      ) : null}

      {phase === "recording" ? (
        <>
          <CloseButton top={insets.top + 8} left={insets.left + 16} onPress={closeRecording} />
          <View style={[styles.recPill, { top: insets.top + 12, left: insets.left + 68 }]}>
            <View style={styles.recPillDot} />
            <Text style={styles.recPillText}>
              REC {Math.floor(recSeconds / 60)}:
              {String(Math.floor(recSeconds % 60)).padStart(2, "0")}
            </Text>
          </View>
          <View
            style={[
              styles.practicePill,
              recLayout === "pip"
                ? { top: pip.top + pip.height + 12, right: insets.right + 16 }
                : { top: insets.top + 12, right: insets.right + 16 },
            ]}
          >
            <Text style={styles.practicePillText}>PRACTICE {speed}x</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${recProgress * 100}%` }]} />
            </View>
          </View>
          {showGo ? (
            <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
              <Text style={styles.countdownHero}>GO!</Text>
            </View>
          ) : null}
          <PressableScale
            onPress={finishRecording}
            style={[styles.stopWrap, { bottom: bottomPad + 40 }]}
            testID="record-stop"
          >
            <View style={styles.stopBtn}>
              <View style={styles.stopSquare} />
            </View>
          </PressableScale>
        </>
      ) : null}

      {/* Steps & loops drawer */}
      {stepsOpen && phase === "practice" ? (
        <View style={StyleSheet.absoluteFill}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)" }]}
            onPress={() => {
              setStepsOpen(false)
              setSavingLoop(false)
            }}
            testID="steps-backdrop"
          />
          <View
            style={[
              styles.drawer,
              { paddingBottom: bottomPad + 8, maxHeight: height * (landscape ? 0.9 : 0.62) },
            ]}
          >
            <View style={styles.grabber} />
            <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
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

              {hasSteps ? (
                <View style={styles.row}>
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
                      />
                    )
                  })}
                </View>
              ) : null}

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
                            applyBeats(anchorBeat ?? nearestBeatIndex(session.beat!.beats, 0), n)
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
                </>
              ) : session.beatChecked ? (
                <Text style={styles.muted}>
                  {beatNote ?? "No steady beat found. Tap Mark step as the video plays."}
                </Text>
              ) : null}

              <View style={styles.row}>
                <Chip label="＋ Mark step" active onPress={markStep} testID="mark-step" />
                {session.beat ? (
                  <Chip
                    label={showBeats ? "Hide beats" : "Show beats"}
                    small
                    onPress={() => setShowBeats((v) => !v)}
                  />
                ) : null}
                {hasSteps ? (
                  <Chip
                    label="Clear steps"
                    small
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
                Tap a step to loop it, then the next one to loop several in a row. Mark step adds a
                split where the video is now; drag a yellow line on the timeline to move it.
              </Text>

              <View style={styles.divider} />

              <View style={styles.rowBetween}>
                <Text style={styles.panelTitle}>Loops</Text>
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
                <Chip
                  label={looping ? "Repeat on" : "Repeat off"}
                  active={looping}
                  onPress={() => setLooping((l) => !l)}
                  testID="tool-loop"
                />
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
                        <PressableScale onPress={() => selectSavedLoop(loop)} style={{ flex: 1 }}>
                          <View style={[styles.savedChip, on && { backgroundColor: C.red }]}>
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
                  Set A and B (or drag them on the timeline) to loop any move, then Save loop to
                  name it and keep it on this phone.
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* Setting up for practice */}
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.loader, { opacity: loaderOpacity }]}
        pointerEvents={loaded ? "none" : "auto"}
      >
        {loadFailed ? (
          <>
            <Text style={styles.loaderTitle}>This video won&apos;t open</Text>
            <Text style={styles.muted}>Try picking it again from Home.</Text>
            <Chip label="Back" onPress={() => navigation.navigate("Home")} />
          </>
        ) : (
          <>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={styles.loaderTitle}>Setting up for practice</Text>
          </>
        )}
      </Animated.View>
    </View>
  )
}

function RailButton({
  open,
  icon,
  label,
  text,
  active,
  onPress,
  testID,
}: {
  open: boolean
  icon: IconName
  label: string
  /** Short text in place of the icon when the rail is closed, like "1x". */
  text?: string
  active?: boolean
  onPress: () => void
  testID?: string
}) {
  const color = active ? C.red : "rgba(255,255,255,0.92)"
  return (
    <PressableScale onPress={onPress} testID={testID} accessibilityLabel={label}>
      {open ? (
        <View style={styles.railWide}>
          <Icon name={icon} size={18} color={color} />
          <Text style={[styles.railLabel, { color }]}>{label}</Text>
        </View>
      ) : (
        <View style={[styles.railBtn, active && styles.railBtnOn]}>
          {text ? (
            <Text style={[styles.railText, active && { color: "#fff" }]}>{text}</Text>
          ) : (
            <Icon name={icon} size={22} color={active ? "#fff" : color} />
          )}
        </View>
      )}
    </PressableScale>
  )
}

function CloseButton({ top, left, onPress }: { top: number; left: number; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      style={{ position: "absolute", top, left, zIndex: 10 }}
      testID="record-close"
      accessibilityLabel="Close"
    >
      <View style={styles.roundBtn}>
        <Icon name="close" size={20} color="#fff" />
      </View>
    </PressableScale>
  )
}

const LAYOUTS: { value: RecLayout; label: string; icon: IconName }[] = [
  { value: "pip", label: "PiP", icon: "pip" },
  { value: "side", label: "Side by side", icon: "split" },
  { value: "swap", label: "Swap", icon: "pip-swap" },
]

/** The layout dropdown in the top right, like Dance Buddy's "PIP ⌄". */
function LayoutPicker({
  value,
  onChange,
  top,
  right,
}: {
  value: RecLayout
  onChange: (v: RecLayout) => void
  top: number
  right: number
}) {
  const [open, setOpen] = useState(false)
  const current = LAYOUTS.find((l) => l.value === value) ?? LAYOUTS[0]
  return (
    <View style={{ position: "absolute", top, right, alignItems: "flex-end", zIndex: 10 }}>
      <PressableScale onPress={() => setOpen((o) => !o)} testID="layout-picker">
        <View style={styles.layoutPill}>
          <Icon name={current.icon} size={16} color="#fff" />
          <Text style={styles.layoutText}>{current.label}</Text>
          <Icon name={open ? "chevron-up" : "chevron-down"} size={14} color="#fff" />
        </View>
      </PressableScale>
      {open ? (
        <View style={styles.layoutMenu}>
          {LAYOUTS.map((l) => (
            <PressableScale
              key={l.value}
              onPress={() => {
                onChange(l.value)
                setOpen(false)
                haptics.select?.()
              }}
              testID={`layout-${l.value}`}
            >
              <View style={[styles.layoutItem, l.value === value && styles.layoutItemOn]}>
                <Icon name={l.icon} size={18} color={l.value === value ? C.red : "#fff"} />
                <Text style={styles.layoutText}>{l.label}</Text>
              </View>
            </PressableScale>
          ))}
        </View>
      ) : null}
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
          active && { backgroundColor: C.red },
          current && { borderColor: "#fff", borderWidth: 1 },
        ]}
      >
        <Text style={[styles.chipText, small && { fontSize: 13 }]}>{label}</Text>
      </View>
    </PressableScale>
  )
}

const shadow = {
  shadowColor: "#000",
  shadowOffset: { height: 2, width: 0 },
  shadowOpacity: 0.3,
  shadowRadius: 4,
}

const styles = StyleSheet.create({
  actionRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  actionText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  bottom: { gap: 8, position: "absolute" },
  cameraHint: { color: C.muted, fontSize: 11, textAlign: "center" },
  center: { alignItems: "center", gap: 10, justifyContent: "center" },
  chip: { backgroundColor: C.chip, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  chipSmall: { alignItems: "center", minWidth: 36, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: C.text, fontSize: 14, fontWeight: "600" },
  countdownDim: { backgroundColor: "rgba(0,0,0,0.3)" },
  countdownHero: {
    color: "#FFFFFF",
    fontSize: 120,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowOffset: { height: 4, width: 0 },
    textShadowRadius: 8,
  },
  deleteBtn: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 16,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  divider: { backgroundColor: "rgba(255,255,255,0.1)", height: 1 },
  drawer: {
    backgroundColor: C.panel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    bottom: 0,
    gap: 10,
    left: 0,
    paddingHorizontal: 18,
    paddingTop: 10,
    position: "absolute",
    right: 0,
  },
  fill: { flex: 1 },
  frame: { backgroundColor: "#000", overflow: "hidden", position: "absolute" },
  grabber: {
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 2,
    height: 4,
    marginBottom: 4,
    width: 40,
  },
  hint: { color: C.muted, fontSize: 12, lineHeight: 17 },
  infoPill: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.8)",
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 24,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  infoPillText: { color: "rgba(255,255,255,0.8)", fontSize: 12 },
  infoPillTitle: { color: "#fff", fontSize: 14, fontWeight: "600", marginBottom: 4 },
  layoutItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  layoutItemOn: { backgroundColor: "rgba(255,255,255,0.1)" },
  layoutMenu: {
    ...shadow,
    backgroundColor: "rgba(0,0,0,0.95)",
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
    minWidth: 180,
    paddingVertical: 6,
  },
  layoutPill: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  layoutText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  loader: { alignItems: "center", backgroundColor: "#000", gap: 14, justifyContent: "center" },
  loaderTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  media: { height: "100%", left: 0, position: "absolute", top: 0, width: "100%" },
  muted: { color: C.muted, fontSize: 13 },
  panelTitle: { color: C.text, fontSize: 16, fontWeight: "700" },
  pipBorder: { borderColor: "#fff", borderRadius: 12, borderWidth: 2, ...shadow },
  playBadge: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 36,
    height: 72,
    justifyContent: "center",
    paddingLeft: 4,
    width: 72,
  },
  practicePill: {
    backgroundColor: "rgba(0,0,0,0.8)",
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: "absolute",
    zIndex: 5,
  },
  practicePillText: { color: "#fff", fontSize: 12, fontWeight: "800", marginBottom: 4 },
  primaryBtn: {
    alignItems: "center",
    backgroundColor: C.red,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    height: 50,
    justifyContent: "center",
  },
  progressFill: { backgroundColor: C.red, height: "100%" },
  progressTrack: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 2,
    height: 3,
    overflow: "hidden",
    width: 100,
  },
  rail: { alignItems: "flex-end", gap: 12, position: "absolute" },
  railBtn: {
    ...shadow,
    alignItems: "center",
    backgroundColor: C.rail,
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  railBtnOn: { backgroundColor: C.red },
  railLabel: { fontSize: 13, fontWeight: "600" },
  railText: { color: "rgba(255,255,255,0.92)", fontSize: 14, fontWeight: "800" },
  railWide: {
    ...shadow,
    alignItems: "center",
    backgroundColor: C.rail,
    borderRadius: 24,
    flexDirection: "row",
    gap: 10,
    height: 48,
    minWidth: 150,
    paddingHorizontal: 14,
  },
  readyCard: {
    backgroundColor: "rgba(11,10,18,0.94)",
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 24,
    borderWidth: 1,
    gap: 12,
    padding: 18,
    position: "absolute",
    zIndex: 6,
  },
  readyLabel: { color: C.muted, fontSize: 14, fontWeight: "600" },
  readyRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  readyTitle: { color: "#fff", fontSize: 20, fontWeight: "800", textAlign: "center" },
  recPill: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.8)",
    borderRadius: 20,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: "absolute",
    zIndex: 5,
  },
  recPillDot: { backgroundColor: "#FF3B30", borderRadius: 6, height: 12, width: 12 },
  recPillText: { color: "#fff", fontSize: 14, fontVariant: ["tabular-nums"], fontWeight: "800" },
  recordCta: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    height: 46,
    justifyContent: "center",
  },
  recordCtaText: { color: "#000", fontSize: 15, fontWeight: "800" },
  recordDot: { backgroundColor: C.red, borderRadius: 7, height: 14, width: 14 },
  roundBtn: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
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
  secondaryBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    height: 50,
    justifyContent: "center",
  },
  sideFrame: { borderRadius: 8 },
  sideLabel: {
    color: "#FFFFFF",
    fontSize: 44,
    fontWeight: "900",
    includeFontPadding: false,
    lineHeight: 52,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { height: 2, width: 2 },
    textShadowRadius: 4,
  },
  sideLabelBox: {
    alignItems: "center",
    height: 56,
    justifyContent: "center",
    position: "absolute",
    width: 48,
  },
  speedBtn: {
    alignItems: "center",
    backgroundColor: "rgba(76,76,76,0.55)",
    borderRadius: 12,
    flexDirection: "row",
    gap: 6,
    height: 46,
    justifyContent: "center",
  },
  statusPill: {
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: 18,
    flexShrink: 1,
    marginHorizontal: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  stepChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderColor: "rgba(255,255,255,0.3)",
    borderRadius: 22,
    borderWidth: 1.5,
    height: 44,
    justifyContent: "center",
    minWidth: 44,
    paddingHorizontal: 14,
  },
  stepChipOn: { backgroundColor: C.red, borderColor: C.red },
  stepChipText: { color: "rgba(255,255,255,0.92)", fontSize: 16, fontWeight: "600" },
  stepRow: { gap: 8, paddingHorizontal: 14, paddingVertical: 4 },
  stopBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderColor: "#fff",
    borderRadius: 34,
    borderWidth: 3,
    height: 68,
    justifyContent: "center",
    width: 68,
  },
  stopSquare: { backgroundColor: "#fff", borderRadius: 4, height: 24, width: 24 },
  stopWrap: { alignSelf: "center", position: "absolute", zIndex: 5 },
  takesBtn: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 22,
    flexDirection: "row",
    gap: 6,
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  takesCount: { color: C.text, fontWeight: "800" },
  toolBtn: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
  },
  toolBtnDark: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
  },
  toolBtnDarkText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  toolBtnText: { color: "#000", fontSize: 14, fontWeight: "800" },
  toolHint: { color: "rgba(255,255,255,0.7)", flexShrink: 1, fontSize: 12 },
  toolsRow: { alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 14 },
  topRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    position: "absolute",
  },
  trimRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
  },
  valuePill: {
    backgroundColor: C.red,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  valueText: { color: "#fff", fontSize: 14, fontWeight: "700" },
})
