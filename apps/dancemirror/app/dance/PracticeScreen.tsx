/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
/* eslint-disable no-restricted-imports -- dark video panel uses a bare TextInput for naming loops */
import {
  ActivityIndicator,
  Alert,
  Animated,
  type GestureResponderEvent,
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
import * as Device from "expo-device"
import { useKeepAwake } from "expo-keep-awake"
import * as ScreenOrientation from "expo-screen-orientation"
import { useVideoPlayer, VideoView } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics, type IconName } from "@app-factory/ui"
import Reanimated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { createClock } from "./clock"
import {
  framingHintText,
  LiveCamera,
  liveCameraMode,
  type FramingHint,
  type LiveCameraHandle,
} from "./LiveCamera"
import {
  ClockTime,
  Glass,
  GlassButton,
  GlassPill,
  ProgressLine,
  RailButton,
  StepLane,
} from "./PlayerControls"
import { PosterView } from "./PosterView"
import {
  getCountdownSeconds,
  getSession,
  newId,
  setCountdownSeconds,
  storeTake,
  getShowSkeleton,
  setShowSkeleton as saveShowSkeleton,
  getLiveScore,
  setLiveScore as saveLiveScore,
  getLoopRest,
  setLoopRest as saveLoopRest,
  updateSession,
  COUNT_IN,
  MAX_COUNTDOWN,
  type CountdownSeconds,
  type SavedLoop,
  type Session,
} from "./sessions"
import {
  ensureReferencePoses,
  poseAt,
  referencePoses,
  studioAvailable,
  type PoseTrack,
} from "./skeleton"
import { SkeletonOverlay } from "./SkeletonOverlay"
import {
  analyzeRate,
  analyzeSessionSteps,
  handMarks,
  recordAnalyzeRun,
  sessionBeats,
  shouldAutoAnalyze,
  type StepDensity,
} from "./stepAnalysis"
import {
  addBoundary,
  addSavedLoop,
  beatBoundaries,
  formatTime,
  loopTarget,
  MIN_STEP,
  measuredTakeStart,
  nearestBeatIndex,
  normalizeSegment,
  POSE_DELAY,
  rangeForSegment,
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
import { scoreTakeInBackground } from "./takeScoring"
import { Timeline } from "./Timeline"
import { useStopOnLeave } from "./useStopOnLeave"
import { hasMirrorCamera, liveAdvice } from "../../modules/mirror-studio"

const SPEEDS = [0.25, 0.5, 0.75, 1] as const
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

type SkipSide = "back" | "forward"
/** How far one double tap on an edge skips. */
const SKIP_SECONDS = 2
/** The MirrorStep mark as a one-colour cut-out, used for Analyze steps. */
const MARK_ICON = require("@assets/images/mark.png")

export const PracticeScreen: FC<Props> = function PracticeScreen({ navigation, route }) {
  useKeepAwake()
  const { sessionId, step, abStart, abEnd, retake, speed: drillSpeed } = route.params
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
      key={session.id}
      session={session}
      setSession={setSession}
      navigation={navigation}
      initialStep={step}
      retake={retake}
      initialSpeed={drillSpeed}
      navAb={abStart !== undefined && abEnd !== undefined ? { start: abStart, end: abEnd } : null}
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
  initialSpeed,
  navAb,
}: {
  session: Session
  setSession: (s: Session) => void
  navigation: Props["navigation"]
  initialStep?: number
  initialAb: Segment | null
  /** Set by Compare's Retake: open the ready card straight away. */
  retake?: number
  /** Drill this step: start at this speed instead of the session's own. */
  initialSpeed?: number
  /** The stretch Compare's Drill or Retake sent back, as given (may be the whole video). */
  navAb?: Segment | null
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const landscape = width > height

  const player = useVideoPlayer(session.videoUri, (p) => {
    p.timeUpdateEventInterval = 0.05
    p.preservesPitch = true
    p.playbackRate = initialSpeed ?? session.speed
  })
  // The count-in clicks: a short beep on each count, a brighter one on GO.
  const countSound = useVideoPlayer(require("@assets/sounds/count.wav"))
  const goSound = useVideoPlayer(require("@assets/sounds/go.wav"))
  useStopOnLeave([player, countSound, goSound])
  const beep = (p: typeof countSound) => {
    try {
      p.currentTime = 0
      p.play()
    } catch {
      // A missed beep is fine; the number still shows.
    }
  }

  const [duration, setDuration] = useState(session.duration)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one clock for the screen's life
  const clock = useMemo(() => createClock(initialAb?.start ?? 0), [])
  const [currentStep, setCurrentStep] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(initialSpeed ?? session.speed)
  const [mirrored, setMirrored] = useState(session.mirrored)
  const [looping, setLooping] = useState(true)
  const [boundaries, setBoundaries] = useState<number[]>(session.boundaries)
  const initialMatch = useMemo(
    () =>
      initialAb
        ? rangeForSegment(stepsFromBoundaries(session.boundaries, session.duration), initialAb)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first render only
    [],
  )
  const [range, setRange] = useState<StepRange | null>(
    initialStep !== undefined ? { from: initialStep, to: initialStep } : initialMatch,
  )
  const [abLoop, setAbLoop] = useState<Segment | null>(initialMatch ? null : initialAb)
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
  /** Layout D: the video alone while dancing; a tap brings the glass controls up. */
  const [controlsOn, setControlsOn] = useState(true)
  /** Times the loop has come round, shown as the rep counter. */
  const [reps, setReps] = useState(0)
  const [muted, setMuted] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [videoAspect, setVideoAspect] = useState<number | null>(null)
  const [camReady, setCamReady] = useState(false)
  // Score switch on the record screen: live colours on the native camera, remembered per phone.
  const [liveScore, setLiveScoreState] = useState<boolean>(() => getLiveScore())
  // Whether this recording uses the live-pose camera (decided when the ready card opens).
  const [liveCam, setLiveCam] = useState(false)
  /** The 5-6-7-8 between repeats of a looping step: the count showing now, or null. */
  const [restCount, setRestCount] = useState<number | null>(null)
  const [loopRest, setLoopRestState] = useState<boolean>(() => getLoopRest())
  const [liveNote, setLiveNote] = useState<string | null>(null)
  /** Whether this take's live skeleton is drawn plain (no colours), to spare a busy phone. */
  const [livePlain, setLivePlain] = useState(false)
  const [readySheetH, setReadySheetH] = useState(300)
  const [framing, setFraming] = useState<FramingHint>(null)
  const [facing, setFacing] = useState<"front" | "back">("front")
  const [showGo, setShowGo] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)
  const [phase, setPhase] = useState<Phase>("practice")
  const [countdownLength, setCountdownLength] = useState<CountdownSeconds>(() =>
    getCountdownSeconds(),
  )
  const [count, setCount] = useState<number>(countdownLength)
  // The seconds shown on the custom countdown chip, kept while the count-in is picked.
  const [customSecs, setCustomSecs] = useState<number>(() => countdownLength || 5)
  const countIn = countdownLength === COUNT_IN
  const [analyzing, setAnalyzing] = useState(false)
  const [beatNote, setBeatNote] = useState<string | null>(null)
  const [beatsPerStep, setBeatsPerStep] = useState(8)
  const [anchorBeat, setAnchorBeat] = useState<number | null>(null)
  const [showBeats, setShowBeats] = useState(false)
  const isMusic = session.kind === "audio"
  /** Skeleton lines need the build 3 module and a video (not a song). */
  const canSkeleton = studioAvailable && !isMusic
  const [showSkeleton, setShowSkeletonState] = useState(() => canSkeleton && getShowSkeleton())
  const [refPoses, setRefPoses] = useState<PoseTrack | null>(null)
  const [posesBusy, setPosesBusy] = useState(false)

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
  const loopRestRef = useRef(loopRest)
  loopRestRef.current = loopRest
  /** Starts the count-in before the next repeat; the video waits at the step's start. */
  const restBeforeRepeat = useCallback(
    (start: number) => {
      player.pause()
      player.currentTime = start
      clock.set(start)
      setRestCount(4)
    },
    [player, clock],
  )
  const scrubbing = useRef(false)
  const wasPlaying = useRef(false)

  const cameraRef = useRef<CameraView>(null)
  const liveRef = useRef<LiveCameraHandle>(null)
  const liveCamRef = useRef(false)
  liveCamRef.current = liveCam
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
    // The reference stops with the take, so it doesn't play on while the file is saved.
    try {
      player.pause()
    } catch {
      // Already released.
    }
    try {
      if (liveCamRef.current) liveRef.current?.stopRecording()
      else cameraRef.current?.stopRecording()
    } catch {
      // already stopped
    }
  }, [player])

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
      // Once Compare (or any other screen) is in front, nothing here loops or plays again.
      if (!navigation.isFocused()) return
      const target = loopTarget(currentTime, seg, loopingRef.current && seg.end < duration + 0.01)
      const wholeVideo = seg.start <= 0.01 && seg.end >= duration - 0.01
      if (target !== null && !(wholeVideo && !loopingRef.current)) {
        const wrapped = currentTime >= seg.end - 0.04
        if (wrapped && !wholeVideo) setReps((r) => r + 1)
        if (wrapped && !wholeVideo && loopRestRef.current && phaseRef.current === "practice") {
          restBeforeRepeat(target)
          return
        }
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
      if (loopingRef.current && navigation.isFocused()) {
        const seg = segmentRef.current
        const wholeVideo = seg.start <= 0.01 && seg.end >= durationRef.current - 0.01
        if (!wholeVideo) setReps((r) => r + 1)
        if (!wholeVideo && loopRestRef.current && phaseRef.current === "practice") {
          restBeforeRepeat(seg.start)
          return
        }
        player.currentTime = seg.start
        player.play()
      }
    })
    return () => {
      sub.remove()
      end.remove()
    }
  }, [player, duration, finishRecording, clock, restBeforeRepeat, navigation])

  // Keep speed in sync.
  useEffect(() => {
    player.playbackRate = speed
    player.preservesPitch = true
  }, [player, speed])

  // The beat is found quietly once per session; nothing is split until Analyze steps is tapped.
  useEffect(() => {
    if (session.beatChecked) return
    let cancelled = false
    setAnalyzing(true)
    sessionBeats(session.id).then((beat) => {
      if (cancelled) return
      setAnalyzing(false)
      const now = getSession(session.id)
      if (now) {
        if (now.duration > 0 && durationRef.current <= 0) {
          setDuration(now.duration)
          setTrim((t) => (t.end > 0 ? t : { start: 0, end: now.duration }))
        }
        setSession(now)
      }
      if (beat) track("beats_detected", { bpm: beat.bpm, confidence: beat.confidence })
      else track("beats_not_detected", {})
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.beatChecked])

  /** Analyze steps: the moves and the beat read together, cuts on the beat, hand marks kept. */
  const [stepsBusy, setStepsBusy] = useState(false)
  const [density, setDensity] = useState<StepDensity>(session.stepDensity ?? "normal")
  const runAnalyze = async (d: StepDensity = density, auto = false) => {
    if (stepsBusy) return
    setStepsBusy(true)
    setDensity(d)
    if (!auto) haptics.select?.()
    const startedAt = Date.now()
    // Only a run that reads the moves from scratch says how fast this phone is.
    const timed = !session.refPosesUri && session.kind !== "audio"
    const r = await analyzeSessionSteps(session.id, d)
    setStepsBusy(false)
    if (timed && r.ok && r.from === "moves")
      recordAnalyzeRun((Date.now() - startedAt) / 1000, r.session.duration || duration)
    if (r.ok) {
      setBoundaries(r.session.boundaries)
      setRange(null)
      setSession(r.session)
      if (r.session.refPosesUri && !refPoses) setRefPoses(referencePoses(r.session))
      setBeatNote(null)
      haptics.success?.()
      track("steps_analyzed", {
        from: r.from,
        count: r.count,
        density: d,
        ms: Date.now() - startedAt,
        auto,
      })
    } else {
      // Said only when they asked; an automatic run that finds nothing leaves the button.
      if (!auto) setBeatNote("Couldn't find the steps here. Tap Mark step as the video plays.")
      track("steps_analyze_failed", { reason: r.reason })
    }
  }

  const seek = (t: number) => {
    setRestCount(null)
    const clamped = Math.max(0, Math.min(duration, t))
    player.currentTime = clamped
    clock.set(clamped)
  }

  const togglePlay = () => {
    if (restCount !== null) {
      // A tap during the count-in skips it.
      setRestCount(null)
      player.play()
      return
    }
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

  const toggleSkeleton = () => {
    const next = !showSkeleton
    setShowSkeletonState(next)
    saveShowSkeleton(next)
    if (phaseRef.current === "ready") chooseCamera(liveScore, next)
    track("skeleton_toggled", { on: next })
    haptics.select?.()
  }

  const getPlayerTime = useCallback(() => {
    try {
      return player.currentTime
    } catch {
      return 0
    }
  }, [player])

  // The reference pose showing now, for live colours. The skeleton matcher spots a mirrored take
  // by itself, so the reference is given as recorded.
  const refPosesRef = useRef<PoseTrack | null>(null)
  refPosesRef.current = refPoses
  const videoAspectRef = useRef<number | null>(null)
  videoAspectRef.current = videoAspect
  const speedRef = useRef(speed)
  speedRef.current = speed
  /** Reference times matched to take times while recording; see measuredTakeStart. */
  const clockSamples = useRef<number[]>([])
  const onRecordingTime = useCallback(
    (seconds: number) => {
      if (phaseRef.current !== "recording" || !player.playing) return
      const at = getPlayerTime() - POSE_DELAY * speedRef.current - seconds * speedRef.current
      if (clockSamples.current.length < 90) clockSamples.current.push(at)
    },
    [getPlayerTime, player],
  )
  const getLiveReference = useCallback(() => {
    const track = refPosesRef.current
    if (!track || phaseRef.current !== "recording") return null
    // The pose being coloured was taken a moment ago, so compare it with the reference from then.
    const points = poseAt(track, Math.max(0, getPlayerTime() - POSE_DELAY * speedRef.current))
    if (!points) return null
    const aspect =
      videoAspectRef.current ?? (track.width && track.height ? track.width / track.height : 9 / 16)
    return { points, aspect }
  }, [getPlayerTime])

  /**
   * Picks the record camera: live colours when the switch is on and the phone can take it,
   * otherwise the dancer's plain skeleton at a lower rate, and the plain camera only when the
   * phone is hot or small. The camera restarts only when that choice changes.
   */
  const chooseCamera = (colours: boolean, skeleton: boolean = showSkeleton) => {
    const mode =
      hasMirrorCamera && Platform.OS !== "web"
        ? liveCameraMode(liveAdvice(), colours, skeleton && canSkeleton)
        : { camera: false, plain: false, note: null }
    if (mode.camera !== liveCamRef.current) {
      setCamReady(false)
      setFraming(null)
    }
    setLiveCam(mode.camera)
    setLivePlain(mode.plain)
    setLiveNote(mode.note)
    return mode
  }

  const toggleLiveScore = (on: boolean) => {
    if (on === liveScore) return
    setLiveScoreState(on)
    saveLiveScore(on)
    chooseCamera(on)
    track("live_score_toggled", { on })
    haptics.select?.()
  }

  const onLiveCameraError = (message: string) => {
    // The plain camera from build 3 takes over, so recording still works.
    track("live_camera_failed", { message })
    setLiveCam(false)
    setCamReady(false)
    setLiveNote("Live colours couldn't start this time. Your take is still scored after.")
  }

  // The reference dancer's poses are read once, on the phone, in the background when the video opens,
  // so the skeleton, Analyze steps and take scores are ready when wanted.
  useEffect(() => {
    if (!canSkeleton || refPoses) return undefined
    let alive = true
    setPosesBusy(true)
    ensureReferencePoses(session.id)
      .then((t) => {
        if (!alive) return
        setRefPoses(t)
        if (!t && showSkeleton)
          Alert.alert("Couldn't read the moves", "The skeleton isn't available for this video.")
      })
      .finally(() => alive && setPosesBusy(false))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSkeleton, refPoses, session.id])

  const setBounds = (b: number[], from?: Session["stepsFrom"]) => {
    setBoundaries(b)
    setRange(null)
    const kind = from ?? (session.stepsFrom === "analyzed" ? "analyzed" : "manual")
    // A removed mark is no longer kept as a hand mark either.
    const marks = handMarks(session).filter((m) => b.some((x) => Math.abs(x - m) < 0.05))
    persist({
      boundaries: b,
      stepsFrom: b.length ? kind : "none",
      manualMarks: b.length ? marks : [],
    })
  }

  /** Analyze steps can run once the beat or the moves can be read. */
  const canAnalyze = canSkeleton || Boolean(session.beat)
  /** Steps marked by hand only: Mark and Analyze stay in the row beside the chips. */
  const handMarked = hasSteps && session.stepsFrom === "manual"

  // A short dance on a fast enough phone is analyzed as soon as it opens (once per video), so
  // the steps are there without asking. Longer ones, or slower phones, keep the Analyze button.
  const autoTried = useRef(false)
  useEffect(() => {
    if (autoTried.current || session.autoAnalyzed || stepsBusy) return
    if (!(duration > 0) || !canAnalyze || boundaries.length > 0) return
    autoTried.current = true
    const rate = analyzeRate(Device.deviceYearClass)
    if (!shouldAutoAnalyze(duration, rate)) return
    persist({ autoAnalyzed: true })
    track("steps_auto_analyze", { seconds: Math.round(duration), rate })
    void runAnalyze(density, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, canAnalyze])

  // Right after Mark step, an Undo shows on the line above the strip for a few seconds.
  const [undoMarks, setUndoMarks] = useState<number[] | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current)
    },
    [],
  )

  const markStep = () => {
    const next = addBoundary(boundaries, player.currentTime, duration)
    if (next.length === boundaries.length) return
    setUndoMarks(boundaries)
    if (undoTimer.current) clearTimeout(undoTimer.current)
    undoTimer.current = setTimeout(() => setUndoMarks(null), 5000)
    setBoundaries(next)
    // After Analyze steps the split stays analyzed; the hand mark is remembered and kept.
    const marks = [...handMarks(session), player.currentTime]
    persist(
      session.stepsFrom === "analyzed"
        ? { boundaries: next, manualMarks: marks }
        : { boundaries: next, stepsFrom: "manual", manualMarks: marks },
    )
    haptics.select?.()
    track("step_marked", { count: next.length + 1 })
  }

  const undoMark = () => {
    if (!undoMarks) return
    if (undoTimer.current) clearTimeout(undoTimer.current)
    setBounds(undoMarks)
    setUndoMarks(null)
    haptics.select?.()
    track("step_mark_undone")
  }

  /** Hold a step in the lane: loop it, or remove the mark on either side so it joins its neighbour. */
  const stepMenu = (i: number) => {
    const count = boundaries.length + 1
    const merge = (markIndex: number) => {
      setBounds(removeBoundary(boundaries, markIndex, duration))
      track("step_merged")
    }
    const options: { text: string; style?: "cancel" | "destructive"; onPress?: () => void }[] = [
      { text: `Loop step ${i + 1}`, onPress: () => loopSteps({ from: i, to: i }) },
    ]

    if (i > 0) {
      options.push({
        text: `Join with step ${i} (remove this mark)`,
        style: "destructive",
        onPress: () => merge(i - 1),
      })
    }
    if (i < count - 1) {
      options.push({
        text: `Join with step ${i + 2}`,
        style: "destructive",
        onPress: () => merge(i),
      })
    }
    options.push({ text: "Cancel", style: "cancel" })
    haptics.select?.()
    Alert.alert(`Step ${i + 1}`, "Joining two steps removes the mark between them.", options)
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
    player.pause()
    setCamReady(false)
    setFraming(null)
    const mode = chooseCamera(liveScore)
    seek(segmentRef.current.start)
    setPhase("ready")
    track("record_ready_opened", {
      live: mode.camera ? (mode.plain ? "plain" : "colour") : "off",
    })
  }

  // Compare's Retake brings the dancer back here and, once the camera is up, straight into the
  // countdown: they're already standing back, so there's nothing to tap.
  const autoStart = useRef(false)
  useEffect(() => {
    if (retake) {
      autoStart.current = true
      openReady()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first open only; later ones below
  }, [])

  // Drill and Retake come back to this same screen (the video stays loaded) with new params:
  // a stretch that matches whole steps loops as those steps, so Next and the lane keep working.
  const navKey = `${navAb?.start ?? "n"}-${navAb?.end ?? "n"}-${initialSpeed ?? "n"}-${retake ?? "n"}-${initialStep ?? "n"}`
  const firstNav = useRef(true)
  const [readyAgain, setReadyAgain] = useState(0)
  useEffect(() => {
    if (firstNav.current) {
      firstNav.current = false
      return
    }
    setTrimMode(false)
    if (navAb && navAb.end - navAb.start >= MIN_STEP) {
      const match = hasSteps ? rangeForSegment(steps, navAb) : null
      if (match) {
        clearAbLoop()
        setRange(match)
      } else {
        setRange(null)
        setActiveLoopId(null)
        setAbLoop(navAb)
      }
      setLooping(true)
      seek(navAb.start)
    } else if (initialStep !== undefined) {
      clearAbLoop()
      setRange({ from: initialStep, to: initialStep })
      setLooping(true)
      seek(steps[initialStep]?.start ?? 0)
    }
    if (initialSpeed !== undefined) setSpeed(initialSpeed)
    if (retake) {
      autoStart.current = true
      setReadyAgain((n) => n + 1)
    } else if (navAb || initialStep !== undefined) {
      player.play()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey])
  useEffect(() => {
    if (readyAgain) openReady()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- after the new loop is in place
  }, [readyAgain])
  useEffect(() => {
    if (phase === "ready" && camReady && autoStart.current) {
      autoStart.current = false
      startCountdown()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, camReady])

  // The count-in before a repeat: 5, 6, 7, 8 on the song's beat, then the step plays again.
  useEffect(() => {
    if (restCount === null) return
    if (phase !== "practice" || !navigation.isFocused()) {
      setRestCount(null)
      return
    }
    if (restCount <= 0) {
      setRestCount(null)
      player.play()
      return
    }
    beep(countSound)
    const bpm = session.beat?.bpm ?? 0
    const beatMs =
      bpm >= 60 && bpm <= 200 ? Math.max(350, Math.min(1100, 60000 / (bpm * speed))) : 750
    const t = setTimeout(() => setRestCount((c) => (c === null ? null : c - 1)), beatMs)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restCount, phase])

  // Leaving the screen stops a count-in, so the video never starts again behind Compare.
  useEffect(() => navigation.addListener("blur", () => setRestCount(null)), [navigation])

  const startCountdown = () => {
    const seg = segmentRef.current
    recordSegment.current = seg
    seek(seg.start)
    setCount(countIn ? 4 : countdownLength)
    setPhase("countdown")
    haptics.select?.()
  }

  useEffect(() => {
    if (phase !== "countdown") return
    if (count <= 0) {
      setShowGo(true)
      beep(goSound)
      haptics.success?.()
      beginRecording()
      return
    }
    beep(countSound)
    haptics.select?.()
    // A count-in follows the song's tempo when we know it; seconds tick once a second.
    const bpm = session.beat?.bpm ?? 0
    const beatMs =
      bpm >= 60 && bpm <= 200 ? Math.max(350, Math.min(1100, 60000 / (bpm * speed))) : 750
    const t = setTimeout(() => setCount((c) => c - 1), countIn ? beatMs : 1000)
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
    clockSamples.current = []
    seek(seg.start)
    player.play()
    track("practice_started", {
      speed,
      mirrored,
      layout: recLayout,
      segment: Math.round(seg.end - seg.start),
    })

    const done = (uri: string | undefined) => {
      const withSkeleton = showSkeleton
      player.pause()
      if (recordTimer.current) clearTimeout(recordTimer.current)
      setPhase("practice")
      setShowGo(false)
      if (!uri || cancelled.current) return
      const takeId = newId()
      // The camera's first frame lands a moment after the reference starts; line the take up.
      const takeStart = measuredTakeStart(clockSamples.current, seg)
      track("take_clock", {
        lag_ms: Math.round((takeStart - seg.start) * 1000),
        samples: clockSamples.current.length,
      })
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
          segmentStart: takeStart,
          segmentEnd: seg.end,
          ...(takeStart !== seg.start ? { markedStart: seg.start } : null),
          speed,
        },
      ]
      persist({ takes })
      // Every take is judged in the background: its moves are read and compared step by step.
      if (canSkeleton) scoreTakeInBackground(session.id, takeId).catch(() => undefined)
      track("recording_done", { layout: recLayout, skeleton: withSkeleton })
      navigation.navigate("Review", { sessionId: session.id, takeId })
    }

    const live = liveCam ? liveRef.current : null
    const cam = cameraRef.current
    if ((!live && !cam) || Platform.OS === "web") {
      // No camera recording here (web preview): nothing to compare.
      setPhase("practice")
      player.pause()
      return
    }
    // Safety net: stop a little after the segment should have ended in real time.
    const wall = segmentWallSeconds(seg, speed)
    recordTimer.current = setTimeout(() => finishRecording(), (wall + 1.5) * 1000)
    if (live) {
      track("live_score_recording", { colour: Boolean(refPoses) })
      live
        .startRecording(Math.ceil(wall + 3))
        .then((r) => done(r?.uri))
        .catch(() => done(undefined))
      return
    }
    cam!
      .recordAsync({ maxDuration: Math.ceil(wall + 3) })
      .then((r) => done(r?.uri))
      .catch(() => done(undefined))
  }

  /** X: leave the ready card or countdown, or throw the take away mid-recording. */
  const closeRecording = () => {
    autoStart.current = false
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

  /** Tap: one notch faster (0.25 → 0.5 → 0.75 → 1, then back to 0.25), as a dancer speeds up. */
  const cycleSpeed = () => {
    const order = [0.25, 0.5, 0.75, 1]
    const i = order.indexOf(speed)
    changeSpeed(order[(i < 0 ? 3 : i + 1) % order.length] ?? 1)
  }

  /** Hold: every speed at once. */
  const speedMenu = () => {
    haptics.select?.()
    Alert.alert("Speed", undefined, [
      ...[0.25, 0.5, 0.75, 1].map((s) => ({
        text: s === speed ? `${s}× (now)` : `${s}×`,
        onPress: () => changeSpeed(s),
      })),
      { text: "Cancel", style: "cancel" as const },
    ])
  }

  const toggleLoopRest = () => {
    const next = !loopRest
    setLoopRestState(next)
    saveLoopRest(next)
    if (!next && restCount !== null) {
      setRestCount(null)
      player.play()
    }
    track("loop_rest_toggled", { on: next })
    haptics.select?.()
  }

  // ---------- layout D controls ----------
  // While the video plays the controls fade 3 seconds after the last touch; paused, trimming or
  // with the menu open they stay. One tap shows or hides them, a double tap plays or pauses.
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTap = useRef(0)
  // While a step loops the dancer is away from the phone, so the controls stay up (a tap still
  // hides them); they fade on their own only when the whole video plays.
  const loopingSteps = Boolean(abLoop || (range && boundaries.length > 0))
  const canHide = playing && !trimMode && !stepsOpen && phase === "practice" && !loopingSteps
  const canHideRef = useRef(canHide)
  canHideRef.current = canHide

  const pokeControls = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    hideTimer.current = null
    if (!canHideRef.current) return
    hideTimer.current = setTimeout(() => setControlsOn(false), 3000)
  }, [])

  useEffect(() => {
    if (controlsOn) pokeControls()
  }, [controlsOn, canHide, pokeControls])

  useEffect(() => {
    if (!playing || trimMode || stepsOpen) setControlsOn(true)
  }, [playing, trimMode, stepsOpen])

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
      if (tapTimer.current) clearTimeout(tapTimer.current)
    },
    [],
  )

  // Double tap the left or right edge: 2 seconds back or forward, as in a video app. More taps
  // on the same side keep skipping while the badge shows. The middle plays or pauses.
  const skipStreak = useRef<{ side: SkipSide; until: number; total: number } | null>(null)
  const [skipBadge, setSkipBadge] = useState<{ side: SkipSide; total: number } | null>(null)
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const skip = (side: SkipSide) => {
    const now = Date.now()
    const streak = skipStreak.current
    const total =
      streak && streak.side === side && now < streak.until
        ? streak.total + SKIP_SECONDS
        : SKIP_SECONDS
    skipStreak.current = { side, until: now + 700, total }
    seek(player.currentTime + (side === "back" ? -SKIP_SECONDS : SKIP_SECONDS))
    setSkipBadge({ side, total })
    if (skipTimer.current) clearTimeout(skipTimer.current)
    skipTimer.current = setTimeout(() => setSkipBadge(null), 700)
    haptics.select?.()
    track("video_skip", { side })
  }
  useEffect(
    () => () => {
      if (skipTimer.current) clearTimeout(skipTimer.current)
    },
    [],
  )

  const onVideoTap = (e: GestureResponderEvent) => {
    const now = Date.now()
    const x = e.nativeEvent.locationX
    const side: SkipSide | "middle" =
      x < width * 0.3 ? "back" : x > width * 0.7 ? "forward" : "middle"
    const streak = skipStreak.current
    if (side !== "middle" && streak && streak.side === side && now < streak.until) {
      lastTap.current = 0
      if (tapTimer.current) clearTimeout(tapTimer.current)
      tapTimer.current = null
      skip(side)
      return
    }
    if (now - lastTap.current < 280) {
      lastTap.current = 0
      if (tapTimer.current) clearTimeout(tapTimer.current)
      tapTimer.current = null
      if (side === "middle") {
        togglePlay()
        haptics.select?.()
      } else skip(side)
      return
    }
    lastTap.current = now
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null
      setControlsOn((on) => !on)
    }, 260)
  }

  // Show and hide with a short fade and a small slide, run on the UI thread.
  const shown = useSharedValue(1)
  useEffect(() => {
    shown.value = withTiming(controlsOn ? 1 : 0, {
      duration: controlsOn ? 220 : 320,
      easing: Easing.out(Easing.cubic),
    })
  }, [controlsOn, shown])
  const controlsFade = useAnimatedStyle(() => ({ opacity: shown.value }))
  const dancingFade = useAnimatedStyle(() => ({ opacity: 1 - shown.value }))
  const slideDown = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * -12 }],
  }))
  const slideUp = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - shown.value) * 18 }],
  }))

  // Reps count afresh whenever what loops changes.
  useEffect(() => {
    setReps(0)
  }, [segment.start, segment.end])

  const stepNow = hasSteps ? Math.max(0, currentStep) : -1

  // No label row: when the step changes (or a repeat starts) its number flashes on the video.
  const [flash, setFlash] = useState<{ text: string; key: number } | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showFlash = (text: string) => {
    setFlash((f) => ({ text, key: (f?.key ?? 0) + 1 }))
    if (flashTimer.current) clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(null), 800)
  }
  const lastFlashStep = useRef(-1)
  useEffect(() => {
    if (!hasSteps || currentStep < 0) {
      lastFlashStep.current = -1
      return
    }
    if (lastFlashStep.current !== -1 && lastFlashStep.current !== currentStep)
      showFlash(`Step ${currentStep + 1}`)
    lastFlashStep.current = currentStep
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStep, hasSteps])
  useEffect(() => {
    if (reps > 0) showFlash(`Rep ${reps + 1}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reps])
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current)
    },
    [],
  )

  /** Hold and drag on the step lane: loop those steps together. */
  const loopSteps = (next: StepRange) => {
    setAbLoop(null)
    setActiveLoopId(null)
    setTrimMode(false)
    setRange(next)
    setLooping(true)
    seek(steps[next.from]?.start ?? 0)
    player.play()
    track("steps_looped", { from: next.from + 1, to: next.to + 1 })
  }

  const loopActive = Boolean(abLoop || (range && hasSteps))
  /**
   * The step lane, as in iDance: tap a step and it loops; tap the step next to it and it joins
   * the loop; tap a looping step again to take it out. With none left, the whole video plays.
   */
  const tapLaneStep = (index: number) => {
    const next = tapStep(abLoop ? null : range, index)
    if (!next) {
      setRange(null)
      clearAbLoop()
      haptics.select?.()
      track("steps_loop_off")
      return
    }
    loopSteps(next)
    haptics.select?.()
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
  // On the ready sheet the two videos sit above it, so both stay in view while choosing.
  const readyRoom = phase === "ready" && !landscape ? readySheetH + 16 : 0
  const sideH = landscape
    ? height - insets.top - insets.bottom - 24
    : Math.min(
        readyRoom
          ? height - insets.top - 64 - readyRoom - Math.max(insets.bottom, 12) - 8
          : height - insets.top - insets.bottom - 260,
        (sideW * 16) / 9,
      )
  const sideTop = landscape
    ? insets.top + 12
    : readyRoom
      ? insets.top + 64
      : Math.max(insets.top + 64, (height - sideH) / 2 - 30)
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

  const segLen = segment.end - segment.start
  const wall = segmentWallSeconds(segment, speed)
  const recProgress = Math.min(1, recSeconds / Math.max(0.1, wall))
  const bottomPad = Math.max(insets.bottom, 12)

  // Layout F pieces.
  const lrTop = insets.top + 62
  const readingSkeleton = posesBusy && showSkeleton && !stepsBusy
  let dancingLabel: string | null = null
  if (hasSteps) {
    dancingLabel = `Step ${stepNow + 1}/${steps.length}`
    if (loopActive) dancingLabel += ` · Rep ${reps + 1}`
  } else if (abLoop) dancingLabel = `${activeSavedLoop?.name ?? "Looping"} · Rep ${reps + 1}`
  else if (hasTrim) dancingLabel = "Trimmed"

  const onScrubStart = () => {
    scrubbing.current = true
    wasPlaying.current = player.playing
    player.pause()
  }
  const onScrubEnd = () => {
    scrubbing.current = false
    if (wasPlaying.current) player.play()
  }
  const onTrimChange = (t: Segment) => {
    const next = { start: Math.max(0, t.start), end: Math.min(duration, t.end) }
    setTrim(next)
    persist({ trim: next })
  }
  const onBoundaryTap = (i: number) => {
    Alert.alert(
      `Step ${i + 2}`,
      `Starts at ${formatTime(boundaries[i], true)}. Drag its mark on the bar to move it.`,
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
  }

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
        {isMusic ? (
          <PosterView
            title={session.title}
            artist={session.artist}
            posterUri={session.posterUri}
            compact={refIsSmall}
          />
        ) : (
          <View style={[styles.fill, mirrorStyle]}>
            <VideoView
              player={player}
              style={styles.media}
              contentFit={refIsSmall ? "cover" : fit}
              nativeControls={false}
              allowsPictureInPicture={false}
              allowsVideoFrameAnalysis={false}
            />
            {showSkeleton ? (
              <SkeletonOverlay
                track={refPoses}
                getTime={getPlayerTime}
                aspect={videoAspect}
                fit={refIsSmall ? "cover" : fit}
              />
            ) : null}
          </View>
        )}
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
          {permission?.granted && Platform.OS !== "web" && liveCam ? (
            <LiveCamera
              ref={liveRef}
              facing={facing}
              colour={!livePlain && Boolean(refPoses)}
              poseFps={livePlain ? 10 : 15}
              getReference={getLiveReference}
              onCameraReady={() => setCamReady(true)}
              onCameraError={onLiveCameraError}
              onHint={setFraming}
              onRecordingTime={onRecordingTime}
            />
          ) : permission?.granted && Platform.OS !== "web" ? (
            <CameraView
              ref={cameraRef}
              style={styles.media}
              facing={facing}
              mode="video"
              mute
              mirror={facing === "front"}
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
          {/* One tap shows or hides the controls; a double tap plays or pauses. */}
          <Pressable style={StyleSheet.absoluteFill} onPress={onVideoTap} testID="play-toggle" />

          {/* L and R stay put in the top corners, whatever else is showing. */}
          <View
            style={[styles.sideBadge, { top: lrTop, left: insets.left + 16 }]}
            pointerEvents="none"
          >
            <RNText style={styles.sideBadgeText} allowFontScaling={false}>
              {mirrored ? "L" : "R"}
            </RNText>
          </View>
          <View
            style={[styles.sideBadge, { top: lrTop, right: insets.right + 16 }]}
            pointerEvents="none"
          >
            <RNText style={styles.sideBadgeText} allowFontScaling={false}>
              {mirrored ? "R" : "L"}
            </RNText>
          </View>

          <Reanimated.View style={[StyleSheet.absoluteFill, dancingFade]} pointerEvents="none">
            {/* While dancing: where you are, and how many times round. */}
            {dancingLabel ? (
              <View style={[styles.dancingChipWrap, { top: insets.top + 10 }]} pointerEvents="none">
                <Glass style={styles.dancingChip}>
                  <Text style={styles.dancingChipText} numberOfLines={1}>
                    {dancingLabel}
                  </Text>
                </Glass>
              </View>
            ) : null}
            <View
              style={[
                styles.dancingLine,
                { bottom: bottomPad + 6, left: insets.left + 24, right: insets.right + 24 },
              ]}
              pointerEvents="none"
            >
              <ProgressLine
                clock={clock}
                duration={duration}
                boundaries={boundaries}
                segment={loopActive || hasTrim ? segment : null}
              />
            </View>
          </Reanimated.View>

          {flash && controlsOn ? (
            <Reanimated.View
              key={flash.key}
              entering={FadeIn.duration(120)}
              exiting={FadeOut.duration(220)}
              style={[styles.stepFlashWrap, { top: insets.top + 64 }]}
              pointerEvents="none"
            >
              <Text style={styles.stepFlashText} allowFontScaling={false}>
                {flash.text}
              </Text>
            </Reanimated.View>
          ) : null}
          {skipBadge ? (
            <View
              style={[
                styles.skipBadge,
                skipBadge.side === "back" ? styles.skipBadgeLeft : styles.skipBadgeRight,
              ]}
              pointerEvents="none"
              testID="skip-badge"
            >
              <Icon name={skipBadge.side === "back" ? "undo" : "redo"} size={22} color="#fff" />
              <Text style={styles.skipBadgeText}>{skipBadge.total}s</Text>
            </View>
          ) : null}
          {restCount !== null && restCount > 0 ? (
            <View
              style={[StyleSheet.absoluteFill, styles.center, styles.restLayer]}
              pointerEvents="none"
              testID="loop-rest"
            >
              <CountNumber value={String(9 - restCount)} small />
            </View>
          ) : null}

          {/* The controls fade and slide in on the UI thread, and stay mounted so it's smooth. */}
          <Reanimated.View
            style={[
              StyleSheet.absoluteFill,
              styles.controls,
              {
                paddingTop: insets.top + 8,
                paddingBottom: bottomPad,
                paddingLeft: insets.left + 12,
                paddingRight: insets.right + 12,
              },
              controlsFade,
            ]}
            pointerEvents={controlsOn ? "box-none" : "none"}
            onTouchStart={pokeControls}
          >
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.controlsDim,
                loopingSteps && styles.controlsDimLight,
              ]}
              pointerEvents="none"
            />

            {/* Top: back and takes */}
            <Reanimated.View style={[styles.dTop, slideDown]} pointerEvents="box-none">
              <GlassButton
                icon="back"
                size={44}
                label="Back"
                onPress={() => navigation.navigate("Home")}
                testID="practice-back"
              />
              {/* Takes and the player options share one glass bar at the top. */}
              <Glass style={styles.topBar}>
                {session.takes.length ? (
                  <PressableScale
                    onPress={() => {
                      player.pause()
                      navigation.navigate("Review", { sessionId: session.id })
                    }}
                    testID="practice-takes"
                    accessibilityLabel="Your takes"
                  >
                    <View style={styles.topTakes}>
                      <Icon name="film" size={16} color="#fff" />
                      <Text style={styles.takesCount}>{session.takes.length}</Text>
                    </View>
                  </PressableScale>
                ) : null}
                <RailButton
                  icon="mirror"
                  label={mirrored ? "Mirror on" : "Mirror off"}
                  active={mirrored}
                  onPress={toggleMirror}
                  testID="tool-mirror"
                />

                <RailButton
                  icon={muted ? "mute" : "volume"}
                  label={muted ? "Unmute" : "Mute"}
                  onPress={() => setMuted((m) => !m)}
                  testID="rail-mute"
                />
                {canSkeleton ? (
                  <RailButton
                    icon="skeleton"
                    label={showSkeleton ? "Hide skeleton" : "Show skeleton"}
                    active={showSkeleton}
                    onPress={toggleSkeleton}
                    testID="tool-skeleton"
                  />
                ) : null}
                <RailButton
                  icon="more"
                  label="Steps, trim and saved loops"
                  active={stepsOpen}
                  onPress={() => setStepsOpen(true)}
                  testID="tool-steps"
                />
              </Glass>
            </Reanimated.View>

            {!trimMode ? (
              <>
                {/* The middle stays clear for the dancer. */}
                <View style={styles.fMiddle} pointerEvents="none" />

                <Reanimated.View style={[styles.dBottom, slideUp]} pointerEvents="box-none">
                  {/* Above the tray, on the right: Mark step whenever there are steps (analyzed
                      or by hand), with Undo after a mark. On the left, why no steps came. */}
                  {hasSteps || (beatNote && !hasSteps) || readingSkeleton ? (
                    <View style={styles.infoLine} pointerEvents="box-none">
                      <Text style={styles.infoText} numberOfLines={2}>
                        {undoMarks
                          ? ""
                          : beatNote && !hasSteps
                            ? beatNote
                            : readingSkeleton
                              ? "Reading the moves for the skeleton…"
                              : ""}
                      </Text>
                      <View style={styles.infoActions}>
                        {undoMarks ? (
                          <GlassPill
                            small
                            icon="undo"
                            label="Undo"
                            accessibilityLabel="Undo mark"
                            onPress={undoMark}
                            testID="undo-mark"
                          />
                        ) : null}
                        {hasSteps ? (
                          <GlassPill
                            small
                            icon="plus"
                            label="Mark step"
                            accessibilityLabel="Mark a step where the video is now"
                            onPress={markStep}
                            testID="mark-step-above"
                          />
                        ) : null}
                      </View>
                    </View>
                  ) : null}

                  {/* One glass tray. Row 1: play, speed, the scrubber with its step ticks, time.
                      Row 2: the steps (or the ways to make them) and record. */}
                  <Glass radius={24} style={styles.strip}>
                    <View style={styles.stripRow}>
                      <PressableScale
                        onPress={togglePlay}
                        accessibilityLabel={playing ? "Pause" : "Play"}
                        testID="scrubber-play"
                      >
                        <View style={styles.scrubberBtn}>
                          <Icon name={playing ? "pause" : "play"} size={22} color="#fff" />
                        </View>
                      </PressableScale>
                      <PressableScale
                        onPress={cycleSpeed}
                        onLongPress={speedMenu}
                        delayLongPress={350}
                        accessibilityLabel={`Speed ${speed}×. Tap for faster, hold for all speeds`}
                        testID="bottom-speed"
                      >
                        <View style={[styles.speedChip, speed !== 1 && styles.speedChipOn]}>
                          <Text style={styles.speedChipText} allowFontScaling={false}>
                            {speed}×
                          </Text>
                        </View>
                      </PressableScale>
                      <Timeline
                        compact
                        duration={duration}
                        clock={clock}
                        steps={steps}
                        boundaries={boundaries}
                        selected={abLoop ? null : range}
                        abLoop={abLoop}
                        trimMode={false}
                        trim={trim}
                        hasTrim={hasTrim}
                        beats={showBeats && session.beat ? session.beat.beats : undefined}
                        onSeek={seek}
                        onScrubStart={onScrubStart}
                        onScrubEnd={onScrubEnd}
                        onBoundariesChange={(b) => {
                          setBoundaries(b)
                          persist({ boundaries: b, stepsFrom: "manual" })
                        }}
                        onAbLoopChange={(nextAb) => {
                          setAbLoop(nextAb)
                          setActiveLoopId(null)
                        }}
                        onTrimChange={onTrimChange}
                        onBoundaryTap={onBoundaryTap}
                      />
                      <ClockTime clock={clock} duration={duration} />
                    </View>
                    <View style={styles.stripRow}>
                      {hasSteps ? (
                        <View style={styles.laneWrap}>
                          <StepLane
                            bare
                            steps={steps}
                            currentStep={stepNow}
                            range={abLoop ? null : range}
                            onTap={tapLaneStep}
                            onLoop={loopSteps}
                            onHold={stepMenu}
                          />
                        </View>
                      ) : null}
                      {/* No steps yet: Analyze and Mark step fill the row. Marked by hand: Analyze
                          stays before record. Mark step sits above the tray once there are steps. */}
                      {!hasSteps || (handMarked && canAnalyze) ? (
                        <View style={[styles.makeSteps, !hasSteps && styles.makeStepsFull]}>
                          {canAnalyze ? (
                            stepsBusy ? (
                              <View style={styles.findingSteps} testID="finding-steps">
                                <ActivityIndicator color="#fff" size="small" />
                                {!hasSteps ? (
                                  <Text style={styles.findingText}>Finding steps…</Text>
                                ) : null}
                              </View>
                            ) : (
                              <GlassPill
                                small
                                image={MARK_ICON}
                                label={hasSteps ? "" : "Analyze steps"}
                                accessibilityLabel={
                                  hasSteps
                                    ? "Analyze the rest of the steps, keeping your marks"
                                    : "Analyze steps"
                                }
                                onPress={() => runAnalyze()}
                                testID="analyze-steps"
                              />
                            )
                          ) : null}
                          {!hasSteps ? (
                            <GlassPill
                              small
                              icon="plus"
                              label="Mark step"
                              onPress={markStep}
                              testID="mark-step"
                            />
                          ) : null}
                        </View>
                      ) : null}
                      <PressableScale
                        onPress={openReady}
                        testID="record"
                        accessibilityLabel="Record and compare"
                      >
                        <View style={styles.recordRingSmall}>
                          <View style={styles.recordCoreSmall} />
                        </View>
                      </PressableScale>
                    </View>
                  </Glass>
                </Reanimated.View>
              </>
            ) : (
              /* Trim: drag IN and OUT, then Done */
              <Reanimated.View style={[styles.dBottom, styles.dBottomEnd, slideUp]}>
                <Glass radius={24} style={styles.trimPanel}>
                  <Timeline
                    duration={duration}
                    clock={clock}
                    steps={steps}
                    boundaries={[]}
                    selected={null}
                    abLoop={null}
                    trimMode
                    trim={trim}
                    hasTrim={hasTrim}
                    beats={showBeats && session.beat ? session.beat.beats : undefined}
                    onSeek={seek}
                    onScrubStart={onScrubStart}
                    onScrubEnd={onScrubEnd}
                    onBoundariesChange={() => undefined}
                    onTrimChange={onTrimChange}
                  />
                  <View style={styles.trimRow}>
                    <Text style={styles.muted}>
                      Drag IN and OUT · {segLen > 0 ? `${segLen.toFixed(1)}s loop` : ""}
                    </Text>
                    <View style={styles.row}>
                      <Chip label="Reset" small onPress={resetTrim} testID="trim-reset" />
                      <Chip label="Done" small active onPress={toggleTrim} testID="trim-done" />
                    </View>
                  </View>
                </Glass>
              </Reanimated.View>
            )}
          </Reanimated.View>
        </>
      ) : null}

      {/* Ready card: settings, then Start. The camera is already up behind it. */}
      {phase === "ready" ? (
        <>
          <CloseButton top={insets.top + 8} left={insets.left + 16} onPress={closeRecording} />
          <FlipButton
            top={insets.top + 8}
            left={insets.left + 72}
            onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))}
          />
          {/* One compact sheet at the bottom with every choice, so both videos stay in view. */}
          <View
            onLayout={(e) => {
              const hgt = Math.round(e.nativeEvent.layout.height)
              if (Math.abs(hgt - readySheetH) > 2) setReadySheetH(hgt)
            }}
            style={[
              styles.readyCard,
              { bottom: bottomPad + 8, left: insets.left + 12, right: insets.right + 12 },
              landscape && { left: undefined, width: 380 },
            ]}
          >
            <View style={styles.readyHead}>
              <Text style={styles.readyTitle}>Ready to practise</Text>
              <Text style={styles.readySegment} allowFontScaling={false}>
                {Math.floor(segment.start)}s – {Math.ceil(segment.end)}s
              </Text>
            </View>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Layout</Text>
              <View style={styles.readyChips}>
                {LAYOUTS.map((l) => (
                  <PressableScale
                    key={l.value}
                    onPress={() => {
                      setRecLayout(l.value)
                      haptics.select?.()
                    }}
                    accessibilityLabel={l.label}
                    testID={`layout-${l.value}`}
                  >
                    <View style={[styles.readyChip, recLayout === l.value && styles.readyChipOn]}>
                      <Icon name={l.icon} size={14} color="#fff" />
                      <Text style={styles.readyChipText} allowFontScaling={false}>
                        {l.short}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </View>
            </View>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Speed</Text>
              <View style={styles.readyChips}>
                {SPEEDS.map((s) => (
                  <ReadyChip
                    key={s}
                    label={`${s}×`}
                    active={speed === s}
                    onPress={() => changeSpeed(s)}
                    testID={`speed-${s}`}
                  />
                ))}
              </View>
            </View>
            <View style={styles.readyRow}>
              <Text style={styles.readyLabel}>Count-in</Text>
              <View style={styles.readyChips}>
                <ReadyChip
                  label="5 6 7 8"
                  active={countIn}
                  onPress={() => {
                    setCountdownLength(COUNT_IN)
                    setCountdownSeconds(COUNT_IN)
                    haptics.select?.()
                  }}
                  testID="countdown-count-in"
                />
                <ReadyChip
                  label="−"
                  onPress={() => {
                    const n = Math.max(1, customSecs - 1)
                    setCustomSecs(n)
                    setCountdownLength(n)
                    setCountdownSeconds(n)
                    haptics.select?.()
                  }}
                  testID="countdown-less"
                />
                <ReadyChip
                  label={`${customSecs}s`}
                  active={!countIn}
                  onPress={() => {
                    setCountdownLength(customSecs)
                    setCountdownSeconds(customSecs)
                    haptics.select?.()
                  }}
                  testID="countdown-seconds"
                />
                <ReadyChip
                  label="+"
                  onPress={() => {
                    const n = Math.min(MAX_COUNTDOWN, customSecs + 1)
                    setCustomSecs(n)
                    setCountdownLength(n)
                    setCountdownSeconds(n)
                    haptics.select?.()
                  }}
                  testID="countdown-more"
                />
              </View>
            </View>
            {canSkeleton ? (
              <View style={styles.readyRow}>
                <Text style={styles.readyLabel}>Show</Text>
                <View style={styles.readyChips}>
                  <ReadyChip
                    label="Skeleton"
                    active={showSkeleton}
                    onPress={toggleSkeleton}
                    testID="ready-skeleton"
                  />
                  {hasMirrorCamera ? (
                    <ReadyChip
                      label="Live colours"
                      active={liveScore}
                      onPress={() => toggleLiveScore(!liveScore)}
                      testID="ready-live"
                    />
                  ) : null}
                </View>
              </View>
            ) : null}
            {liveCam && framing ? (
              <Text style={[styles.hint, styles.hintWarn]} numberOfLines={2}>
                {framingHintText(framing)}
              </Text>
            ) : (
              <Text style={styles.hint} numberOfLines={2}>
                {liveNote ??
                  (liveCam && !livePlain && refPoses
                    ? "Your limbs turn green, amber or red as you match. Recording stops by itself at the end."
                    : "Step back so your whole body fits. Recording stops by itself at the end.")}
              </Text>
            )}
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
            style={[StyleSheet.absoluteFill, styles.center, styles.countdownDim, styles.overCamera]}
            pointerEvents="none"
          >
            {/* A count-in reads 5, 6, 7, 8; a custom countdown reads 6, 5, 4, 3, 2, 1. */}
            {count > 0 ? <CountNumber value={String(countIn ? 9 - count : count)} /> : null}
            <View style={styles.infoPill}>
              <Text style={styles.infoPillTitle}>Practice</Text>
              <Text style={styles.infoPillText}>
                Speed {speed}x · Segment {Math.floor(segment.start)}s – {Math.ceil(segment.end)}s
              </Text>
              {liveCam && framing ? (
                <Text style={[styles.infoPillText, styles.hintWarnText]}>
                  {framingHintText(framing)}
                </Text>
              ) : null}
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
            {session.beat?.beats.length ? (
              <BeatPulse beats={session.beat.beats} getTime={getPlayerTime} />
            ) : null}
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
            <View
              style={[StyleSheet.absoluteFill, styles.center, styles.overCamera]}
              pointerEvents="none"
            >
              <CountNumber value="GO" small />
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
              <View style={styles.row}>
                <Chip
                  label={hasTrim ? "Trim video · on" : "Trim video"}
                  active={hasTrim}
                  onPress={() => {
                    setStepsOpen(false)
                    toggleTrim()
                  }}
                  testID="tool-trim"
                />
                {hasTrim ? <Chip label="Remove trim" small onPress={resetTrim} /> : null}
                <Chip
                  label={looping ? "Repeat on" : "Repeat off"}
                  active={looping}
                  onPress={() => setLooping((l) => !l)}
                  testID="tool-loop-top"
                />
                <Chip
                  label={loopRest ? "5-6-7-8 between repeats" : "No count between repeats"}
                  active={loopRest}
                  onPress={toggleLoopRest}
                  testID="tool-loop-rest"
                />
              </View>

              <View style={styles.divider} />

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

              {canAnalyze ? (
                <View style={styles.row}>
                  <Chip
                    label={
                      stepsBusy
                        ? "Reading the moves…"
                        : session.stepsFrom === "analyzed"
                          ? "Re-analyze steps"
                          : "Analyze steps"
                    }
                    active={session.stepsFrom === "analyzed"}
                    onPress={() => runAnalyze()}
                    testID="drawer-analyze-steps"
                  />
                </View>
              ) : null}
              {canAnalyze && session.stepsFrom === "analyzed" ? (
                <View style={styles.row}>
                  <Text style={styles.muted}>Split into</Text>
                  {(["fewer", "normal", "more"] as const).map((d) => (
                    <Chip
                      key={d}
                      label={
                        d === "fewer" ? "Fewer steps" : d === "more" ? "More steps" : "As found"
                      }
                      small
                      active={density === d}
                      onPress={() => runAnalyze(d)}
                      testID={`density-${d}`}
                    />
                  ))}
                </View>
              ) : null}

              <View style={styles.row}>
                <Chip label="＋ Mark step" active onPress={markStep} testID="drawer-mark-step" />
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
                Analyze steps reads the dancer&apos;s moves and the beat and splits where the moves
                change. Your own marks stay. Tap a step to loop it, then the next one to loop
                several in a row. Mark step adds a split where the video is now. Hold a step in the
                lane to join it with the one before or after, which removes the mark between them.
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

/**
 * A huge count number with a 3D look: two darker copies sit behind it, offset down and right,
 * and it pops in on each count. Plain React Native text, so no preset line height clips it.
 */
function CountNumber({ value, small }: { value: string; small?: boolean }) {
  const size = small ? 130 : 190
  const text = { fontSize: size, lineHeight: Math.round(size * 1.1) }
  return (
    <Reanimated.View key={value} entering={ZoomIn.duration(220)} style={styles.countWrap}>
      <RNText
        style={[styles.countText, text, styles.countDepthFar]}
        allowFontScaling={false}
        accessible={false}
      >
        {value}
      </RNText>
      <RNText
        style={[styles.countText, text, styles.countDepthNear]}
        allowFontScaling={false}
        accessible={false}
      >
        {value}
      </RNText>
      <RNText style={[styles.countText, text, styles.countFace]} allowFontScaling={false}>
        {value}
      </RNText>
    </Reanimated.View>
  )
}

/** Switches the camera between front and back before recording. */
function FlipButton({ top, left, onPress }: { top: number; left: number; onPress: () => void }) {
  return (
    <PressableScale
      onPress={() => {
        haptics.select?.()
        onPress()
      }}
      style={{ position: "absolute", top, left, zIndex: 10 }}
      testID="camera-flip"
      accessibilityLabel="Switch camera"
    >
      <View style={styles.roundBtn}>
        <Icon name="camera-flip" size={20} color="#fff" />
      </View>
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

const LAYOUTS: { value: RecLayout; label: string; short: string; icon: IconName }[] = [
  { value: "pip", label: "PiP", short: "PiP", icon: "pip" },
  { value: "side", label: "Side by side", short: "Side", icon: "split" },
  { value: "swap", label: "Swap", short: "Swap", icon: "pip-swap" },
]

/** A small chip on the ready sheet; it never grows with the text size, so each row fits. */
function ReadyChip({
  label,
  active,
  onPress,
  testID,
}: {
  label: string
  active?: boolean
  onPress: () => void
  testID?: string
}) {
  return (
    <PressableScale onPress={onPress} testID={testID} accessibilityLabel={label}>
      <View style={[styles.readyChip, active && styles.readyChipOn]}>
        <Text style={styles.readyChipText} allowFontScaling={false}>
          {label}
        </Text>
      </View>
    </PressableScale>
  )
}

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
  beatDot: { borderRadius: 6, height: 12, marginLeft: 8, width: 12 },
  cameraHint: { color: C.muted, fontSize: 11, textAlign: "center" },
  center: { alignItems: "center", gap: 10, justifyContent: "center" },
  chip: { backgroundColor: C.chip, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  chipSmall: { alignItems: "center", minWidth: 36, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: C.text, fontSize: 14, fontWeight: "600" },
  controls: { gap: 10 },
  controlsDim: { backgroundColor: "rgba(0,0,0,0.38)" },
  controlsDimLight: { backgroundColor: "rgba(0,0,0,0.12)" },
  countDepthFar: {
    color: "rgba(0,0,0,0.6)",
    position: "absolute",
    transform: [{ translateX: 9 }, { translateY: 12 }],
  },
  countDepthNear: {
    color: "#9A9AA2",
    position: "absolute",
    transform: [{ translateX: 4 }, { translateY: 6 }],
  },
  countFace: {
    color: "#FFFFFF",
    textShadowColor: "rgba(255,255,255,0.45)",
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 18,
  },
  countText: { fontVariant: ["tabular-nums"], fontWeight: "900", textAlign: "center" },
  countWrap: { alignItems: "center", justifyContent: "center" },
  countdownDim: { backgroundColor: "rgba(0,0,0,0.3)" },
  dBottom: { alignSelf: "center", gap: 10, maxWidth: 620, width: "100%" },
  dBottomEnd: { marginTop: "auto" },
  dTop: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  dancingChip: { paddingHorizontal: 14, paddingVertical: 7 },
  dancingChipText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  dancingChipWrap: { alignItems: "center", left: 0, position: "absolute", right: 0 },
  dancingLine: { position: "absolute" },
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
  fMiddle: { flex: 1 },
  fill: { flex: 1 },
  findingSteps: { alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 10 },
  findingText: { color: "rgba(255,255,255,0.85)", fontSize: 13, fontWeight: "600" },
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
  hintWarn: { color: "#FBBF24", fontWeight: "600" },
  hintWarnText: { color: "#FBBF24", marginTop: 4 },
  infoActions: { alignItems: "center", flexDirection: "row", gap: 8, marginLeft: "auto" },
  infoLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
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
  infoText: {
    color: "#FFFFFF",
    flexShrink: 1,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.75)",
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 4,
  },
  laneWrap: { flex: 1, minWidth: 0 },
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
  makeSteps: { alignItems: "center", flexDirection: "row", gap: 6 },
  makeStepsFull: { flex: 1, paddingLeft: 4 },
  media: { height: "100%", left: 0, position: "absolute", top: 0, width: "100%" },
  muted: { color: C.muted, fontSize: 13 },
  overCamera: { zIndex: 8 },
  panelTitle: { color: C.text, fontSize: 16, fontWeight: "700" },
  pipBorder: { borderColor: "#fff", borderRadius: 12, borderWidth: 2, ...shadow },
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
  readyCard: {
    backgroundColor: "rgba(11,10,18,0.94)",
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 22,
    borderWidth: 1,
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    position: "absolute",
    zIndex: 6,
  },
  readyChip: {
    alignItems: "center",
    backgroundColor: C.chip,
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    height: 32,
    justifyContent: "center",
    minWidth: 34,
    paddingHorizontal: 10,
  },
  readyChipOn: { backgroundColor: C.red },
  readyChipText: { color: "#fff", fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "700" },
  readyChips: { alignItems: "center", flexDirection: "row", flexShrink: 1, gap: 6 },
  readyHead: {
    alignItems: "baseline",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 2,
  },
  readyLabel: { color: C.muted, fontSize: 13, fontWeight: "600", width: 70 },
  readyRow: { alignItems: "center", flexDirection: "row" },
  readySegment: { color: C.muted, fontSize: 13, fontVariant: ["tabular-nums"], fontWeight: "600" },
  readyTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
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
  recordCoreSmall: { backgroundColor: C.red, borderRadius: 17, height: 34, width: 34 },
  recordRingSmall: {
    alignItems: "center",
    borderColor: "#FFFFFF",
    borderRadius: 23,
    borderWidth: 3,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  restLayer: { zIndex: 4 },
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
  scrubberBtn: { alignItems: "center", height: 40, justifyContent: "center", width: 36 },
  secondaryBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    height: 50,
    justifyContent: "center",
  },
  sideBadge: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
    borderColor: "rgba(255,255,255,0.25)",
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    position: "absolute",
    width: 40,
  },
  sideBadgeText: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  sideFrame: { borderRadius: 8 },
  skipBadge: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 60,
    gap: 4,
    height: 120,
    justifyContent: "center",
    marginTop: -60,
    position: "absolute",
    top: "50%",
    width: 120,
    zIndex: 4,
  },
  skipBadgeLeft: { left: 24 },
  skipBadgeRight: { right: 24 },
  skipBadgeText: { color: "#fff", fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "700" },
  speedChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 14,
    height: 28,
    justifyContent: "center",
    minWidth: 44,
    paddingHorizontal: 8,
  },
  speedChipOn: { backgroundColor: "rgba(225,0,45,0.85)" },
  speedChipText: {
    color: "#fff",
    fontSize: 13,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  stepFlashText: {
    color: "#fff",
    fontSize: 30,
    fontVariant: ["tabular-nums"],
    fontWeight: "900",
    lineHeight: 36,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 8,
  },
  stepFlashWrap: { alignItems: "center", left: 0, position: "absolute", right: 0, zIndex: 3 },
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
  strip: { gap: 2, paddingHorizontal: 6, paddingVertical: 6 },
  stripRow: { alignItems: "center", flexDirection: "row", gap: 4 },
  takesCount: { color: C.text, fontWeight: "800" },
  topBar: { alignItems: "center", flexDirection: "row", gap: 2, paddingHorizontal: 4 },
  topTakes: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    height: 38,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  trimPanel: { gap: 6, paddingBottom: 10, paddingHorizontal: 4, paddingTop: 10 },
  trimRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
  },
})

/** A dot that flashes on each beat of the song while recording, so the dancer can keep time. */
function BeatPulse({ beats, getTime }: { beats: number[]; getTime: () => number }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const id = setInterval(() => {
      const t = getTime()
      let lo = 0
      let hi = beats.length - 1
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (beats[mid] <= t) lo = mid
        else hi = mid - 1
      }
      const since = t - beats[lo]
      const next = since >= 0 && since < 0.12
      setOn((prev) => (prev === next ? prev : next))
    }, 40)
    return () => clearInterval(id)
  }, [beats, getTime])
  return (
    <View
      style={[styles.beatDot, { backgroundColor: on ? "#34D399" : "rgba(255,255,255,0.25)" }]}
      testID="beat-pulse"
    />
  )
}
