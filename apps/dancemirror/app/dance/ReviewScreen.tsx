/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { BlurView } from "expo-blur"
import * as MediaLibrary from "expo-media-library"
import { useVideoPlayer, VideoView } from "expo-video"
import { useEntitlement } from "@app-factory/paywall"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { canSaveTake } from "./access"
import { deleteTake, getSession, type Session, type Take } from "./sessions"
import { takePlaybackRate, takeSyncTime } from "./steps"

interface Props extends AppStackScreenProps<"Review"> {}

const RED = "#E1002D"

/**
 * Compare Your Dance, the sheet Dance Buddy shows after a take: the reference and the take side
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
  const { isActive: unlocked } = useEntitlement()
  const mirrored = session?.mirrored ?? false
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [saved, setSaved] = useState(false)

  const ref = useVideoPlayer(session?.videoUri ?? null, (p) => {
    p.timeUpdateEventInterval = 0.05
    p.preservesPitch = true
  })
  const mine = useVideoPlayer(take?.uri ?? null, (p) => {
    p.preservesPitch = true
    p.muted = true
  })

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

  const restart = () => {
    seekTo(0)
    ref.play()
    mine.play()
  }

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
      // Keep the take in step with the reference, accounting for slow-mo recording speed.
      const expected = takeSyncTime(currentTime, s.start, recordedSpeedRef.current)
      if (Math.abs(mine.currentTime - expected) > 0.2 && expected >= 0) {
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

  const toggle = () => {
    haptics.select?.()
    if (ref.playing) {
      ref.pause()
      mine.pause()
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
      (take.segmentStart > 0.05 ||
        (session.duration > 0 && take.segmentEnd < session.duration - 0.05))
    track("retake_tapped")
    navigation.popTo(
      "Practice",
      isSubSegment
        ? { sessionId, abStart: take.segmentStart, abEnd: take.segmentEnd, retake: Date.now() }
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

  /** The green share button: Pro saves or shares the take. */
  function share() {
    if (!take) return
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
  const videoHeight = landscape
    ? Math.max(160, height - insets.top - insets.bottom - 230)
    : Math.min(height * 0.48, ((width - 40) / 2) * (16 / 9))

  return (
    <View style={styles.fill}>
      <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={close} />
      <View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, 12) + 12, maxHeight: height - insets.top },
          landscape && { alignSelf: "center", width: Math.min(width, 720) },
        ]}
      >
        {Platform.OS === "ios" ? (
          <BlurView tint="dark" intensity={40} style={StyleSheet.absoluteFill} />
        ) : null}
        <View style={[StyleSheet.absoluteFill, styles.sheetTint]} />

        <View style={styles.grabber} />
        <View style={styles.titleRow}>
          <View style={{ width: 36 }} />
          <Text style={styles.title}>Compare Your Dance</Text>
          {take ? (
            <PressableScale
              onPress={() => removeTake(take)}
              accessibilityLabel="Delete take"
              testID="review-delete"
            >
              <View style={styles.trashBtn}>
                <Icon name="trash" size={16} color="rgba(255,255,255,0.8)" />
              </View>
            </PressableScale>
          ) : (
            <View style={{ width: 36 }} />
          )}
        </View>

        {!take ? (
          <View style={[styles.center, { paddingVertical: 32 }]}>
            <Text style={styles.emptyTitle}>No takes yet</Text>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Tap Record & Compare while you practise and your take plays here next to the
              reference.
            </Text>
            <PressableScale onPress={close}>
              <View style={[styles.primary, { paddingHorizontal: 24 }]}>
                <Text style={styles.btnText}>Back to practice</Text>
              </View>
            </PressableScale>
          </View>
        ) : (
          <>
            <Pressable style={[styles.videos, { height: videoHeight }]} onPress={toggle}>
              <View style={[styles.pane, styles.paneLeft]}>
                <View style={[styles.fill, mirrorStyle]}>
                  <VideoView
                    player={ref}
                    style={styles.media}
                    contentFit="cover"
                    nativeControls={false}
                  />
                </View>
                <Label text="Reference" />
              </View>
              <View style={[styles.pane, styles.paneRight]}>
                <VideoView
                  player={mine}
                  style={styles.media}
                  contentFit="cover"
                  nativeControls={false}
                />
                <Label text="You" />
              </View>
            </Pressable>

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
                  {!unlocked ? (
                    <Icon name="lock" size={18} color="#fff" />
                  ) : (
                    <Icon name="share" size={20} color="#fff" />
                  )}
                </View>
              </PressableScale>
            </View>

            <Text style={[styles.muted, { textAlign: "center" }]}>
              Duration: {wallSeconds}s · {recordedSpeed}x speed
            </Text>

            {takes.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.takeRow}
              >
                {takes.map((t, i) => (
                  <PressableScale
                    key={t.id}
                    onPress={() => setSelectedId(t.id)}
                    onLongPress={() => removeTake(t)}
                  >
                    <View style={[styles.chip, t.id === take.id && styles.chipOn]}>
                      <Text style={styles.chipText}>Take {i + 1}</Text>
                    </View>
                  </PressableScale>
                ))}
              </ScrollView>
            ) : null}

            <View style={styles.buttons}>
              <PressableScale onPress={close} style={{ flex: 1 }} testID="review-close">
                <View style={styles.secondary}>
                  <Text style={styles.btnText}>Close</Text>
                </View>
              </PressableScale>
              <PressableScale onPress={retake} style={{ flex: 1 }} testID="review-retake">
                <View style={styles.primary}>
                  <Icon name="replay" size={16} color="#fff" />
                  <Text style={styles.btnText}>Retake</Text>
                </View>
              </PressableScale>
            </View>
          </>
        )}
      </View>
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

function Label({ text }: { text: string }) {
  return (
    <View style={styles.label} pointerEvents="none">
      <Text style={styles.labelText}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(0,0,0,0.55)" },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  buttons: { flexDirection: "row", gap: 10, marginTop: 4 },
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
  emptyTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  fill: { flex: 1 },
  grabber: {
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 2,
    height: 4,
    width: 40,
  },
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
  muted: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  pane: { backgroundColor: "#000", flex: 1, overflow: "hidden" },
  paneLeft: { borderBottomLeftRadius: 8, borderTopLeftRadius: 8 },
  paneRight: { borderBottomRightRadius: 8, borderTopRightRadius: 8 },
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
  secondary: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    height: 50,
    justifyContent: "center",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    bottom: 0,
    gap: 12,
    left: 0,
    overflow: "hidden",
    paddingHorizontal: 20,
    paddingTop: 12,
    position: "absolute",
    right: 0,
  },
  sheetTint: { backgroundColor: "rgba(11,10,18,0.78)" },
  takeRow: { gap: 8 },
  title: { color: "#fff", fontSize: 20, fontWeight: "800", textAlign: "center" },
  titleRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  trashBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  videos: { flexDirection: "row", gap: 1 },
})
