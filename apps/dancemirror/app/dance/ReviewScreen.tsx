/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { FC, useEffect, useRef, useState } from "react"
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import * as MediaLibrary from "expo-media-library"
import { useVideoPlayer, VideoView } from "expo-video"
import { useEntitlement } from "@app-factory/paywall"
import { track } from "@app-factory/telemetry"
import { Icon, PressableScale, Text } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { canSaveTake } from "./access"
import { deleteTake, getSession, type Session, type Take } from "./sessions"
import { formatTime, takePlaybackRate, takeSyncTime } from "./steps"

interface Props extends AppStackScreenProps<"Review"> {}

const SPEEDS = [0.25, 0.5, 0.75, 1] as const

/**
 * Review: the take beside the reference, both starting together at the recorded segment
 * and staying in sync even when the take was recorded in slow-mo. Retake, Save to Photos.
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
  // Default review speed to the speed the take was recorded at so the dancer plays at natural 1x.
  const [speed, setSpeed] = useState<number>(take?.speed ?? 1)
  const [mirrored, setMirrored] = useState(session?.mirrored ?? false)
  const [sideBySide, setSideBySide] = useState(false)
  const [playing, setPlaying] = useState(false)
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
  const recordedSpeedRef = useRef(take?.speed ?? 1)
  recordedSpeedRef.current = take?.speed ?? 1

  const restart = () => {
    const s = segRef.current
    ref.currentTime = s.start
    mine.currentTime = 0
    ref.play()
    mine.play()
  }

  useEffect(() => {
    const sub = ref.addListener("timeUpdate", ({ currentTime }) => {
      const s = segRef.current
      if (currentTime >= s.end - 0.04) {
        restart()
        return
      }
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

  useEffect(() => {
    ref.playbackRate = speed
    mine.playbackRate = takePlaybackRate(speed, take?.speed ?? 1)
    ref.preservesPitch = true
    mine.preservesPitch = true
  }, [ref, mine, speed, take?.speed])

  useEffect(() => {
    setSaved(false)
    if (take) {
      setSpeed(take.speed || 1)
      restart()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take?.id])

  const toggle = () => {
    if (ref.playing) {
      ref.pause()
      mine.pause()
    } else {
      ref.play()
      mine.play()
    }
  }

  async function saveToPhotos() {
    if (!take) return
    if (!canSaveTake(unlocked)) {
      track("paywall_shown", { reason: "save_take" })
      navigation.navigate("Paywall")
      return
    }
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true)
      if (!perm.granted) {
        Alert.alert("Photos access needed", "Allow adding to Photos to save your take.")
        return
      }
      await MediaLibrary.saveToLibraryAsync(take.uri)
      setSaved(true)
      track("take_saved")
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again.")
    }
  }

  function retake() {
    const isSubSegment =
      take &&
      session &&
      (take.segmentStart > 0.05 ||
        (session.duration > 0 && take.segmentEnd < session.duration - 0.05))
    navigation.replace(
      "Practice",
      isSubSegment
        ? { sessionId, abStart: take.segmentStart, abEnd: take.segmentEnd }
        : { sessionId },
    )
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

  if (!session) {
    return (
      <View style={[styles.fill, styles.center, styles.bg]}>
        <Text style={styles.text}>This session is no longer on this phone.</Text>
      </View>
    )
  }

  const mirrorStyle = mirrored ? { transform: [{ scaleX: -1 }] } : null
  const horizontalStage = landscape || sideBySide

  return (
    <View style={[styles.fill, styles.bg, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <PressableScale onPress={() => navigation.navigate("Practice", { sessionId })}>
          <View style={styles.iconBtn}>
            <Icon name="back" size={20} tone="brand-foreground" />
          </View>
        </PressableScale>
        <Text style={styles.title}>Review</Text>
        {take ? (
          <PressableScale
            onPress={() => removeTake(take)}
            accessibilityLabel="Delete take"
            testID="review-delete"
          >
            <View style={styles.iconBtn}>
              <Icon name="trash" size={18} tone="brand-foreground" />
            </View>
          </PressableScale>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      {!take ? (
        <View style={[styles.fill, styles.center, { padding: 24 }]}>
          <Text style={[styles.text, { fontSize: 18, fontWeight: "700" }]}>No takes yet</Text>
          <Text style={[styles.muted, { textAlign: "center" }]}>
            Record yourself practising and your take plays here next to the reference.
          </Text>
          <PressableScale onPress={retake}>
            <View style={styles.primary}>
              <Text style={styles.primaryText}>Go to practice</Text>
            </View>
          </PressableScale>
        </View>
      ) : (
        <>
          <Pressable
            style={[
              styles.fill,
              { flexDirection: horizontalStage ? "row" : "column", gap: 6, paddingHorizontal: 8 },
            ]}
            onPress={toggle}
          >
            <View style={styles.pane}>
              <View style={[styles.fill, mirrorStyle]}>
                <VideoView
                  player={ref}
                  style={styles.media}
                  contentFit="contain"
                  nativeControls={false}
                />
              </View>
              <Label text={mirrored ? "Reference · Mirror" : "Reference"} />
              {mirrored ? (
                <View style={styles.sideLabels} pointerEvents="none">
                  <Text style={styles.sideLabel}>L</Text>
                  <Text style={styles.sideLabel}>R</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.pane}>
              <VideoView
                player={mine}
                style={styles.media}
                contentFit="contain"
                nativeControls={false}
              />
              <Label text="You" />
              {!playing ? (
                <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
                  <View style={styles.playBadge}>
                    <Text style={{ color: "#fff", fontSize: 24 }}>▶</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </Pressable>

          <View style={[styles.controls, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Text style={styles.muted}>
              {formatTime(seg.start, true)} – {formatTime(seg.end, true)} · recorded at {take.speed}
              x · loops together
            </Text>
            <View style={styles.row}>
              {SPEEDS.map((s) => (
                <PressableScale key={s} onPress={() => setSpeed(s)}>
                  <View style={[styles.chip, speed === s && styles.chipOn]}>
                    <Text style={styles.chipText}>{s}x</Text>
                  </View>
                </PressableScale>
              ))}
              <PressableScale onPress={() => setMirrored((m) => !m)}>
                <View style={[styles.chip, mirrored && styles.chipOn]}>
                  <Text style={styles.chipText}>Mirror</Text>
                </View>
              </PressableScale>
              {!landscape ? (
                <PressableScale onPress={() => setSideBySide((v) => !v)} testID="review-layout">
                  <View style={[styles.chip, sideBySide && styles.chipOn]}>
                    <Text style={styles.chipText}>{sideBySide ? "Side" : "Stacked"}</Text>
                  </View>
                </PressableScale>
              ) : null}
              <PressableScale onPress={restart} testID="review-restart">
                <View style={styles.chip}>
                  <Text style={styles.chipText}>↺ Restart</Text>
                </View>
              </PressableScale>
            </View>

            {takes.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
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

            <View style={styles.row}>
              <PressableScale onPress={retake} style={{ flex: 1 }} testID="review-retake">
                <View style={styles.secondary}>
                  <Text style={styles.secondaryText}>Retake</Text>
                </View>
              </PressableScale>
              <PressableScale onPress={saveToPhotos} style={{ flex: 1 }} testID="review-save">
                <View style={styles.primary}>
                  {!unlocked ? <Icon name="lock" size={16} tone="brand-foreground" /> : null}
                  <Text style={styles.primaryText}>
                    {saved ? "Saved to Photos" : "Save to Photos"}
                  </Text>
                </View>
              </PressableScale>
            </View>
            {Platform.OS === "web" ? (
              <Text style={styles.muted}>Saving to Photos works on iPhone.</Text>
            ) : null}
          </View>
        </>
      )}
    </View>
  )
}

function Label({ text }: { text: string }) {
  return (
    <View style={styles.label}>
      <Text style={styles.labelText}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  bg: { backgroundColor: "#0B0A12" },
  center: { alignItems: "center", gap: 12, justifyContent: "center" },
  chip: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipOn: { backgroundColor: "#FF4FA3" },
  chipText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  controls: { gap: 10, paddingHorizontal: 14, paddingTop: 10 },
  fill: { flex: 1 },
  iconBtn: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 19,
    height: 38,
    justifyContent: "center",
    width: 38,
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
  muted: { color: "rgba(255,255,255,0.62)", fontSize: 13 },
  pane: { backgroundColor: "#000", borderRadius: 16, flex: 1, overflow: "hidden" },
  playBadge: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: 30,
    height: 60,
    justifyContent: "center",
    width: 60,
  },
  primary: {
    alignItems: "center",
    backgroundColor: "#FF4FA3",
    borderRadius: 26,
    flexDirection: "row",
    gap: 8,
    height: 52,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  row: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  secondary: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 26,
    height: 52,
    justifyContent: "center",
  },
  secondaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  sideLabel: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 30,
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
  text: { color: "#fff" },
  title: { color: "#fff", flex: 1, fontSize: 16, fontWeight: "600", textAlign: "center" },
  topBar: { alignItems: "center", flexDirection: "row", height: 48, paddingHorizontal: 12 },
})
