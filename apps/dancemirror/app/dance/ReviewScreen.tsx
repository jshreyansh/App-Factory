/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import * as MediaLibrary from "expo-media-library"
import { useVideoPlayer, VideoView } from "expo-video"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { canSaveTake } from "./access"
import { canExportSideBySide, exportSideBySide } from "./exportVideo"
import { PosterView } from "./PosterView"
import {
  deleteTake,
  getCompareSkeleton,
  getSession,
  setCompareSkeleton,
  updateSession,
  type Session,
  type Take,
} from "./sessions"
import { canShareTemplates } from "./share"
import { ensureReferencePoses, ensureTakePoses, studioAvailable, type PoseTrack } from "./skeleton"
import { BAND_COLORS, SkeletonOverlay } from "./SkeletonOverlay"
import { takePlaybackRate, takeSyncTime } from "./steps"
import {
  bestTakeId,
  onTakeScored,
  rankedTakeIds,
  readTakeScore,
  scoreTakeInBackground,
  type TakeScore,
} from "./takeScoring"
import { useUnlocked } from "./testerPro"
import { useStopOnLeave } from "./useStopOnLeave"

interface Props extends AppStackScreenProps<"Review"> {}

const RED = "#E1002D"

/**
 * Compare Your Dance, full screen after a take (X to close): the reference and the take side
 * by side, starting together at the recorded segment and staying in sync (also when the take was
 * recorded in slow-mo), with replay, play/pause and share, then Close or Retake.
 */
export const ReviewScreen: FC<Props> = function ReviewScreen({ navigation, route }) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const landscape = width > height
  const { sessionId, takeId } = route.params
  const [session, setSession] = useState<Session | undefined>(() => getSession(sessionId))
  const takes = session?.takes ?? []
  const [selectedId, setSelectedId] = useState<string | undefined>(
    takeId ?? takes[takes.length - 1]?.id,
  )
  const take = takes.find((t) => t.id === selectedId) ?? takes[takes.length - 1]
  const { isActive: unlocked } = useUnlocked()
  const mirrored = session?.mirrored ?? false
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [saved, setSaved] = useState(false)
  const isMusic = session?.kind === "audio"
  const [skeleton, setSkeleton] = useState(() => studioAvailable && getCompareSkeleton())
  const [refPoses, setRefPoses] = useState<PoseTrack | null>(null)
  const [takePoses, setTakePoses] = useState<PoseTrack | null>(null)
  const [readingPoses, setReadingPoses] = useState(false)
  const [exporting, setExporting] = useState(false)

  const ref = useVideoPlayer(session?.videoUri ?? null, (p) => {
    p.timeUpdateEventInterval = 0.05
    p.preservesPitch = true
  })
  const mine = useVideoPlayer(take?.uri ?? null, (p) => {
    p.preservesPitch = true
    p.muted = true
  })
  useStopOnLeave([ref, mine])

  const seg = take
    ? { start: take.segmentStart, end: take.segmentEnd }
    : { start: 0, end: session?.duration ?? 0 }
  const segRef = useRef(seg)
  segRef.current = seg
  const recordedSpeed = take?.speed || 1
  const recordedSpeedRef = useRef(recordedSpeed)
  recordedSpeedRef.current = recordedSpeed
  const scrubbing = useRef(false)

  const seekTo = (fraction: number) => {
    const s = segRef.current
    const t = s.start + Math.max(0, Math.min(1, fraction)) * (s.end - s.start)
    ref.currentTime = t
    mine.currentTime = takeSyncTime(t, s.start, recordedSpeedRef.current)
    setProgress(Math.max(0, Math.min(1, fraction)))
  }

  // The take only plays once its file is ready. Until then both wait at the start, so the take
  // isn't pushed around while it loads (that left it stuck on its first frame).
  const mineReady = useRef(false)
  const waitingForMine = useRef(false)
  const lastSyncFix = useRef(0)

  /** Wait for the take, but never for long: after 1.5 s both play regardless. */
  const waitForMine = () => {
    waitingForMine.current = true
    setTimeout(() => {
      if (!waitingForMine.current) return
      waitingForMine.current = false
      ref.play()
      mine.play()
    }, 1500)
  }

  const restart = () => {
    seekTo(0)
    if (!mineReady.current) {
      ref.pause()
      waitForMine()
      return
    }
    ref.play()
    mine.play()
  }

  useEffect(() => {
    mineReady.current = mine.status === "readyToPlay"
    const sub = mine.addListener("statusChange", ({ status }) => {
      const ready = status === "readyToPlay"
      mineReady.current = ready
      if (ready && waitingForMine.current) {
        waitingForMine.current = false
        mine.currentTime = takeSyncTime(
          ref.currentTime,
          segRef.current.start,
          recordedSpeedRef.current,
        )
        ref.play()
        mine.play()
      }
    })
    return () => sub.remove()
  }, [mine, ref])

  useEffect(() => {
    const sub = ref.addListener("timeUpdate", ({ currentTime }) => {
      const s = segRef.current
      if (scrubbing.current) return
      if (currentTime >= s.end - 0.04) {
        restart()
        return
      }
      const len = s.end - s.start
      if (len > 0) setProgress(Math.max(0, Math.min(1, (currentTime - s.start) / len)))
      // Keep the take in step with the reference, accounting for slow-mo recording speed. Only a
      // playing take is nudged, at most once a second, and never past its own end (a take
      // stopped early holds its last frame until the loop comes round).
      if (!mineReady.current || !mine.playing) return
      const expected = takeSyncTime(currentTime, s.start, recordedSpeedRef.current)
      const takeEnd = mine.duration > 0 ? mine.duration - 0.1 : Infinity
      const now = Date.now()
      if (
        expected >= 0 &&
        expected < takeEnd &&
        Math.abs(mine.currentTime - expected) > 0.25 &&
        now - lastSyncFix.current > 1000
      ) {
        lastSyncFix.current = now
        mine.currentTime = expected
      }
    })
    const pc = ref.addListener("playingChange", ({ isPlaying }) => setPlaying(isPlaying))
    return () => {
      sub.remove()
      pc.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, mine])

  // Play the reference at the speed the take was recorded at, so the dancer plays at natural 1x.
  useEffect(() => {
    ref.playbackRate = recordedSpeed
    mine.playbackRate = takePlaybackRate(recordedSpeed, recordedSpeed)
    ref.preservesPitch = true
    mine.preservesPitch = true
  }, [ref, mine, recordedSpeed])

  useEffect(() => {
    setSaved(false)
    if (take) restart()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take?.id])

  // Skeleton lines: poses are read on the phone once per video, then kept with the session.
  useEffect(() => {
    setTakePoses(null)
    if (!skeleton || !take) return undefined
    let alive = true
    setReadingPoses(true)
    Promise.all([
      isMusic ? Promise.resolve(null) : ensureReferencePoses(sessionId),
      ensureTakePoses(sessionId, take.id),
    ])
      .then(([r, t]) => {
        if (!alive) return
        setRefPoses(r)
        setTakePoses(t)
      })
      .finally(() => alive && setReadingPoses(false))
    return () => {
      alive = false
    }
  }, [skeleton, take, sessionId, isMusic])

  // Every take is judged on the phone; its score, steps and limb colours show here when ready.
  const [, setScoreTick] = useState(0)
  useEffect(
    () =>
      onTakeScored((sid) => {
        if (sid !== sessionId) return
        setSession(getSession(sessionId))
        setScoreTick((n) => n + 1)
      }),
    [sessionId],
  )
  const canScore = studioAvailable && !isMusic
  useEffect(() => {
    if (!canScore || !take || take.score || take.scoreFailed) return
    scoreTakeInBackground(sessionId, take.id).then(() => setSession(getSession(sessionId)))
  }, [canScore, take, sessionId])
  const result: TakeScore | null = take?.score ? readTakeScore(take) : null
  const judging = Boolean(canScore && take && !take.score && !take.scoreFailed)
  const best = bestTakeId(takes)
  const ranked = rankedTakeIds(takes)
  const orderedTakes =
    ranked.length >= 2
      ? [...takes].sort((a, b) => rankOf(ranked, a.id) - rankOf(ranked, b.id))
      : takes

  /** Loop one step back on the practice screen at 75% speed. */
  function drill(stepStart: number, stepEnd: number, index: number) {
    ref.pause()
    mine.pause()
    track("drill_step_tapped", { step: index + 1, score: take?.score?.score })
    if (session && session.speed !== 0.75) updateSession(sessionId, { speed: 0.75 })
    navigation.popTo("Practice", { sessionId, abStart: stepStart, abEnd: stepEnd, speed: 0.75 })
  }

  /** Jump both videos to a step of the take. */
  function seekStep(stepStart: number) {
    const s = segRef.current
    const len = s.end - s.start
    if (len > 0) seekTo((stepStart - s.start) / len)
  }

  const refTime = useCallback(() => {
    try {
      return ref.currentTime
    } catch {
      return 0
    }
  }, [ref])
  const mineTime = useCallback(() => {
    try {
      return mine.currentTime
    } catch {
      return 0
    }
  }, [mine])

  function toggleSkeleton() {
    const next = !skeleton
    setSkeleton(next)
    setCompareSkeleton(next)
    track("skeleton_toggled", { on: next, where: "compare" })
    haptics.select?.()
  }

  const toggle = () => {
    haptics.select?.()
    if (ref.playing || waitingForMine.current) {
      waitingForMine.current = false
      ref.pause()
      mine.pause()
    } else if (!mineReady.current) {
      waitForMine()
    } else {
      ref.play()
      mine.play()
    }
  }

  const close = () => {
    ref.pause()
    mine.pause()
    if (navigation.canGoBack()) navigation.goBack()
    else navigation.navigate("Home")
  }

  function retake() {
    ref.pause()
    mine.pause()
    const isSubSegment =
      take &&
      session &&
      ((take.markedStart ?? take.segmentStart) > 0.05 ||
        (session.duration > 0 && take.segmentEnd < session.duration - 0.05))
    track("retake_tapped")
    navigation.popTo(
      "Practice",
      isSubSegment
        ? {
            sessionId,
            abStart: take.markedStart ?? take.segmentStart,
            abEnd: take.segmentEnd,
            retake: Date.now(),
          }
        : { sessionId, retake: Date.now() },
    )
  }

  async function saveToPhotos(t: Take) {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true)
      if (!perm.granted) {
        Alert.alert("Photos access needed", "Allow adding to Photos to save your take.")
        return
      }
      await MediaLibrary.saveToLibraryAsync(t.uri)
      setSaved(true)
      track("take_saved")
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
    }
  }

  async function saveOrShareFile(uri: string, what: "side_by_side" | "take") {
    Alert.alert(what === "side_by_side" ? "Your side-by-side video" : "Your take", undefined, [
      {
        text: "Save to Photos",
        onPress: async () => {
          try {
            const perm = await MediaLibrary.requestPermissionsAsync(true)
            if (!perm.granted) {
              Alert.alert("Photos access needed", "Allow adding to Photos to save your video.")
              return
            }
            await MediaLibrary.saveToLibraryAsync(uri)
            if (what === "take") setSaved(true)
            track(what === "take" ? "take_saved" : "side_by_side_saved")
          } catch (e) {
            Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
          }
        },
      },
      {
        text: "Share…",
        onPress: () => {
          Share.share({ url: uri }).catch(() => undefined)
          track(what === "take" ? "take_shared" : "side_by_side_shared")
        },
      },
      { text: "Cancel", style: "cancel" },
    ])
  }

  /**
   * Side by side, stitched on the phone. It carries a small MirrorStep mark: as branding in the
   * free app, or until the unlock when Pro is on.
   */
  const watermark = factoryConfig.features.pro ? !unlocked : true

  async function exportStitched() {
    if (!take || !session) return
    ref.pause()
    mine.pause()
    setExporting(true)
    track("side_by_side_export_started", { skeleton, watermark })
    try {
      const uri = await exportSideBySide(session, take, { watermark, skeleton })
      track("side_by_side_exported", { skeleton, watermark })
      saveOrShareFile(uri, "side_by_side")
    } catch (e) {
      track("side_by_side_export_failed", {
        reason: e instanceof Error ? e.message.slice(0, 120) : "unknown",
      })
      Alert.alert("Couldn't make the video", e instanceof Error ? e.message : "Please try again.")
    } finally {
      setExporting(false)
    }
  }

  function takeOnly() {
    if (!take) return
    if (!canSaveTake(unlocked)) {
      track("paywall_shown", { reason: "save_take" })
      navigation.navigate("Paywall")
      return
    }
    saveOrShareFile(take.uri, "take")
  }

  /** The green share button: side by side for everyone (marked when free), the take alone with Pro. */
  function share() {
    if (!take) return
    if (canShareTemplates) {
      ref.pause()
      mine.pause()
      track("share_opened", { takes: session?.takes.length ?? 0 })
      navigation.navigate("Share", { sessionId, takeId: take.id })
      return
    }
    if (canExportSideBySide) {
      Alert.alert("Export", unlocked ? undefined : "Free videos carry a small MirrorStep mark.", [
        {
          text: skeleton ? "Side by side, with skeleton" : "Side by side",
          onPress: exportStitched,
        },
        { text: unlocked ? "Just my take" : "Just my take (Pro)", onPress: takeOnly },
        { text: "Cancel", style: "cancel" },
      ])
      return
    }
    if (!canSaveTake(unlocked)) {
      track("paywall_shown", { reason: "save_take" })
      ref.pause()
      mine.pause()
      navigation.navigate("Paywall")
      return
    }
    Alert.alert("Your take", undefined, [
      { text: saved ? "Saved to Photos" : "Save to Photos", onPress: () => saveToPhotos(take) },
      {
        text: "Share…",
        onPress: () => {
          Share.share({ url: take.uri }).catch(() => undefined)
          track("take_shared")
        },
      },
      { text: "Cancel", style: "cancel" },
    ])
  }

  function removeTake(t: Take) {
    Alert.alert("Delete this take?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteTake(sessionId, t.id)
          const next = getSession(sessionId)
          setSession(next)
          setSelectedId(next?.takes[next.takes.length - 1]?.id)
        },
      },
    ])
  }

  const mirrorStyle = mirrored ? { transform: [{ scaleX: -1 }] } : null
  const wallSeconds = Math.round((seg.end - seg.start) / recordedSpeed)
  // Full screen: the two videos sit edge to edge and get all the room the controls leave.
  // Each shows its whole frame (no cropping), so no arms get cut off.
  // In landscape the controls move to a column on the right and the videos take the rest.
  const panelWidth = 300
  const paneWidth = landscape
    ? (width - insets.left - insets.right - panelWidth - 24) / 2
    : width / 2
  const maxPortraitHeight = paneWidth * 2

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View
        style={[
          styles.titleRow,
          { paddingLeft: insets.left + 14, paddingRight: insets.right + 14 },
        ]}
      >
        <PressableScale onPress={close} accessibilityLabel="Close" testID="review-close">
          <View style={styles.headerBtn}>
            <Icon name="close" size={18} color="#fff" />
          </View>
        </PressableScale>
        <Text style={styles.title} numberOfLines={1}>
          Compare Your Dance
        </Text>
        {take ? (
          <PressableScale
            onPress={() => removeTake(take)}
            accessibilityLabel="Delete take"
            testID="review-delete"
          >
            <View style={styles.headerBtn}>
              <Icon name="trash" size={16} color="rgba(255,255,255,0.85)" />
            </View>
          </PressableScale>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      {!take ? (
        <View style={[styles.center, styles.fill, { paddingHorizontal: 32 }]}>
          <Text style={styles.emptyTitle}>No takes yet</Text>
          <Text style={[styles.muted, { textAlign: "center" }]}>
            Tap Record & Compare while you practise and your take plays here next to the reference.
          </Text>
          <PressableScale onPress={close}>
            <View style={[styles.primary, { paddingHorizontal: 24 }]}>
              <Text style={styles.btnText}>Back to practice</Text>
            </View>
          </PressableScale>
        </View>
      ) : (
        <View style={landscape ? styles.bodyRow : styles.fill}>
          <View style={[styles.videoArea, landscape && { paddingLeft: insets.left + 12 }]}>
            <Pressable
              style={[
                styles.videos,
                landscape
                  ? { width: paneWidth * 2, height: "100%" }
                  : { width: "100%", height: "100%", maxHeight: maxPortraitHeight },
              ]}
              onPress={toggle}
            >
              <View style={styles.pane}>
                {isMusic && session ? (
                  <PosterView
                    title={session.title}
                    artist={session.artist}
                    posterUri={session.posterUri}
                    compact
                  />
                ) : (
                  <View style={[styles.fill, mirrorStyle]}>
                    <VideoView
                      player={ref}
                      style={styles.media}
                      contentFit="contain"
                      nativeControls={false}
                      allowsVideoFrameAnalysis={false}
                    />
                    {skeleton ? (
                      <SkeletonOverlay track={refPoses} getTime={refTime} fit="contain" />
                    ) : null}
                  </View>
                )}
                <Label text={isMusic ? "Song" : "Reference"} />
              </View>
              <View style={styles.pane}>
                <VideoView
                  player={mine}
                  style={styles.media}
                  contentFit="contain"
                  nativeControls={false}
                  allowsVideoFrameAnalysis={false}
                />
                {skeleton ? (
                  <SkeletonOverlay
                    track={takePoses}
                    getTime={mineTime}
                    fit="contain"
                    limbs={result?.limbs}
                  />
                ) : null}
                <Label text="You" />
              </View>
            </Pressable>
          </View>

          <View
            style={[
              styles.panel,
              {
                paddingBottom: Math.max(insets.bottom, 12) + 4,
                paddingLeft: insets.left + 20,
                paddingRight: insets.right + 20,
              },
              landscape && { width: panelWidth, paddingLeft: 16, justifyContent: "center" },
            ]}
          >
            {result ? (
              <ScoreCard
                result={result}
                best={best === take.id}
                onStep={seekStep}
                onDrill={drill}
              />
            ) : judging ? (
              <View style={styles.judging} testID="review-judging">
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.muted}>Judging your take…</Text>
              </View>
            ) : take.scoreFailed ? (
              <Text style={[styles.muted, { textAlign: "center" }]}>
                No score for this take. Keep your whole body in frame for the next one.
              </Text>
            ) : null}

            <Scrubber
              value={progress}
              onStart={() => {
                scrubbing.current = true
                ref.pause()
                mine.pause()
              }}
              onChange={seekTo}
              onEnd={() => {
                scrubbing.current = false
              }}
            />

            <View style={styles.controls}>
              <PressableScale onPress={restart} accessibilityLabel="Replay" testID="review-restart">
                <View style={[styles.roundSmall, { backgroundColor: "rgba(255,255,255,0.9)" }]}>
                  <Icon name="replay" size={22} color="#000" />
                </View>
              </PressableScale>
              <PressableScale
                onPress={toggle}
                accessibilityLabel={playing ? "Pause" : "Play"}
                testID="review-play"
              >
                <View style={styles.roundBig}>
                  <Icon name={playing ? "pause" : "play"} size={28} color="#fff" />
                </View>
              </PressableScale>
              <PressableScale onPress={share} accessibilityLabel="Share" testID="review-save">
                <View style={[styles.roundSmall, { backgroundColor: "rgba(16,185,129,0.9)" }]}>
                  {!unlocked && !canExportSideBySide ? (
                    <Icon name="lock" size={18} color="#fff" />
                  ) : (
                    <Icon name="share" size={20} color="#fff" />
                  )}
                </View>
              </PressableScale>
            </View>

            <View style={styles.metaRow}>
              <Text style={[styles.muted, { textAlign: "center" }]}>
                Duration: {wallSeconds}s · {recordedSpeed}x speed
                {readingPoses && !judging ? " · Reading the moves…" : ""}
              </Text>
              {studioAvailable ? (
                <PressableScale
                  onPress={toggleSkeleton}
                  accessibilityLabel={skeleton ? "Hide skeleton" : "Show skeleton"}
                  testID="review-skeleton"
                >
                  <View style={[styles.skeletonBtn, skeleton && styles.skeletonBtnOn]}>
                    <Icon name="skeleton" size={15} color="#fff" />
                    <Text style={styles.skeletonText}>Skeleton</Text>
                  </View>
                </PressableScale>
              ) : null}
            </View>

            {takes.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.takeRow}
              >
                {orderedTakes.map((t) => (
                  <PressableScale
                    key={t.id}
                    onPress={() => setSelectedId(t.id)}
                    onLongPress={() => removeTake(t)}
                  >
                    <View style={[styles.chip, t.id === take.id && styles.chipOn]}>
                      <Text style={styles.chipText}>
                        {t.id === best ? "★ " : ""}Take {takes.indexOf(t) + 1}
                        {t.score ? ` · ${t.score.score}` : ""}
                      </Text>
                    </View>
                  </PressableScale>
                ))}
              </ScrollView>
            ) : null}

            <PressableScale onPress={retake} testID="review-retake">
              <View style={styles.primary}>
                <Icon name="replay" size={16} color="#fff" />
                <Text style={styles.btnText}>Retake</Text>
              </View>
            </PressableScale>
          </View>
        </View>
      )}
      {exporting ? (
        <View style={styles.exporting} testID="review-exporting">
          <View style={styles.exportCard}>
            <ActivityIndicator color="#fff" size="large" />
            <Text style={styles.exportTitle}>Making your video</Text>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Stitching side by side on your phone. Keep the app open.
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

/** A red scrubber with a white thumb, like Dance Buddy's slider. */
function Scrubber({
  value,
  onStart,
  onChange,
  onEnd,
}: {
  value: number
  onStart: () => void
  onChange: (fraction: number) => void
  onEnd: () => void
}) {
  const [width, setWidth] = useState(0)
  const widthRef = useRef(0)
  const handlers = useRef({ onStart, onChange, onEnd })
  handlers.current = { onStart, onChange, onEnd }
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          handlers.current.onStart()
          handlers.current.onChange(e.nativeEvent.locationX / (widthRef.current || 1))
        },
        onPanResponderMove: (e) =>
          handlers.current.onChange(e.nativeEvent.locationX / (widthRef.current || 1)),
        onPanResponderRelease: () => handlers.current.onEnd(),
        onPanResponderTerminate: () => handlers.current.onEnd(),
      }),
    [],
  )
  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width
    setWidth(e.nativeEvent.layout.width)
  }
  const x = Math.max(0, Math.min(1, value)) * width
  return (
    <View style={styles.scrub} onLayout={onLayout} {...responder.panHandlers} testID="review-scrub">
      <View style={styles.scrubTrack} pointerEvents="none">
        <View style={[styles.scrubFill, { width: x }]} />
      </View>
      <View style={[styles.scrubThumb, { left: x - 8 }]} pointerEvents="none" />
    </View>
  )
}

function rankOf(ranked: string[], id: string): number {
  const i = ranked.indexOf(id)
  return i < 0 ? ranked.length : i
}

function bandOf(score: number | null): 0 | 1 | 2 | null {
  if (score === null) return null
  return score >= 75 ? 2 : score >= 50 ? 1 : 0
}

/**
 * The take's score: the number and what it means, one line on what to fix, then a bar per step
 * (tap to jump there) and Drill for the weakest step.
 */
function ScoreCard({
  result,
  best,
  onStep,
  onDrill,
}: {
  result: TakeScore
  best: boolean
  onStep: (start: number) => void
  onDrill: (start: number, end: number, index: number) => void
}) {
  const band = bandOf(result.score) ?? 0
  const weakest = result.steps.find((st) => st.index === result.weakestStep) ?? null
  return (
    <View style={styles.scoreCard} testID="review-score">
      <View style={styles.scoreTop}>
        <Text allowFontScaling={false} style={[styles.scoreNum, { color: BAND_COLORS[band] }]}>
          {result.score}
        </Text>
        <View style={styles.fill}>
          <View style={styles.scoreLabelRow}>
            <Text style={styles.scoreLabel}>{result.label}</Text>
            {best ? (
              <View style={styles.bestBadge}>
                <Text style={styles.bestText}>Best take</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.scoreReason} numberOfLines={2}>
            {result.reason}
          </Text>
        </View>
      </View>
      {result.steps.length > 1 ? (
        <View style={styles.stepBars}>
          {result.steps.map((st) => {
            const b = bandOf(st.score)
            return (
              <Pressable
                key={st.index}
                style={[styles.stepBarHit, { flex: Math.max(0.3, st.end - st.start) }]}
                onPress={() => onStep(st.start)}
                accessibilityLabel={`Step ${st.index + 1}: ${st.score ?? "no score"}`}
              >
                <View
                  style={[
                    styles.stepBar,
                    {
                      backgroundColor: b === null ? "rgba(255,255,255,0.2)" : BAND_COLORS[b],
                      height: 6 + ((st.score ?? 0) / 100) * 16,
                    },
                  ]}
                />
              </Pressable>
            )
          })}
        </View>
      ) : null}
      {weakest && (weakest.score ?? 100) < 80 ? (
        <PressableScale
          onPress={() => onDrill(weakest.start, weakest.end, weakest.index)}
          testID="review-drill"
        >
          <View style={styles.drillBtn}>
            <Icon name="repeat" size={14} color="#fff" />
            <Text style={styles.drillText}>Drill step {weakest.index + 1} at 75%</Text>
          </View>
        </PressableScale>
      ) : null}
    </View>
  )
}

function Label({ text }: { text: string }) {
  return (
    <View style={styles.label} pointerEvents="none">
      <Text style={styles.labelText}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  bestBadge: {
    backgroundColor: "rgba(52,211,153,0.22)",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  bestText: { color: "#34D399", fontSize: 11, fontWeight: "800" },
  bodyRow: { flex: 1, flexDirection: "row" },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  center: { alignItems: "center", gap: 12, justifyContent: "center" },
  chip: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: RED },
  chipText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  controls: {
    alignItems: "center",
    flexDirection: "row",
    gap: 16,
    justifyContent: "center",
  },
  drillBtn: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    flexDirection: "row",
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
  },
  drillText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  emptyTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  exportCard: {
    alignItems: "center",
    backgroundColor: "#141416",
    borderRadius: 20,
    gap: 10,
    marginHorizontal: 32,
    padding: 24,
  },
  exportTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  exporting: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
  },
  fill: { flex: 1 },
  headerBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 20,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  headerSpacer: { height: 40, width: 40 },
  judging: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "center" },
  label: {
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    position: "absolute",
    top: 8,
  },
  labelText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  media: { height: "100%", left: 0, position: "absolute", top: 0, width: "100%" },
  metaRow: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "center" },
  muted: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  pane: { backgroundColor: "#000", flex: 1, overflow: "hidden" },
  panel: { alignSelf: "center", gap: 12, paddingTop: 12, width: "100%" },
  primary: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    height: 50,
    justifyContent: "center",
  },
  roundBig: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 32,
    height: 64,
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    width: 64,
  },
  roundSmall: {
    alignItems: "center",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  scoreCard: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 16,
    gap: 10,
    padding: 12,
  },
  scoreLabel: { color: "#fff", fontSize: 16, fontWeight: "800" },
  scoreLabelRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  scoreNum: {
    fontSize: 40,
    fontVariant: ["tabular-nums"],
    fontWeight: "900",
    // The shared text style sets a body line height; a big number needs its own or it's cut off.
    lineHeight: 46,
    minWidth: 64,
  },
  scoreReason: { color: "rgba(255,255,255,0.8)", fontSize: 13, marginTop: 2 },
  scoreTop: { alignItems: "center", flexDirection: "row", gap: 12 },
  screen: { backgroundColor: "#000", flex: 1 },
  scrub: { height: 28, justifyContent: "center" },
  scrubFill: { backgroundColor: RED, height: "100%" },
  scrubThumb: {
    backgroundColor: "#fff",
    borderRadius: 8,
    height: 16,
    position: "absolute",
    top: 6,
    width: 16,
  },
  scrubTrack: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 2,
    height: 4,
    overflow: "hidden",
  },
  skeletonBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    flexDirection: "row",
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
  },
  skeletonBtnOn: { backgroundColor: "rgba(90,242,217,0.35)" },
  skeletonText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  stepBar: { borderRadius: 3, width: "100%" },
  stepBarHit: { height: 26, justifyContent: "flex-end", paddingHorizontal: 1 },
  stepBars: { alignItems: "flex-end", flexDirection: "row" },
  takeRow: { gap: 8 },
  title: { color: "#fff", flex: 1, fontSize: 18, fontWeight: "800", textAlign: "center" },
  titleRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  videoArea: { alignItems: "center", flex: 1, justifyContent: "center", marginTop: 10 },
  videos: { flexDirection: "row", gap: 2 },
})
