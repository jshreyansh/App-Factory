/* eslint-disable react-native/no-color-literals -- the lab sits on a dark camera picture with fixed colours */
import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View } from "react-native"
import { useCameraPermissions } from "expo-camera"
import { File, Paths } from "expo-file-system"
import { useKeepAwake } from "expo-keep-awake"
import { Text } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { framingCue, gap, moveById, MOVES, type MoveCheck, type MoveId } from "./moves"
import {
  CoachLabView,
  coachLabSupported,
  type CoachLabHandle,
  type Pose3DEvent,
} from "../../modules/coach-lab"

interface Props extends AppStackScreenProps<"CoachLab"> {}

type ViewSide = "front" | "side"
type LogFrame = {
  t: number
  move: MoveId
  view: ViewSide
  facing: "front" | "back"
  ms: number
  bodyHeight: number
  measured: boolean
  joints: Pose3DEvent["joints"]
  image: Pose3DEvent["image"]
}

const MAX_LOG_SECONDS = 90
const C = {
  panel: "rgba(10,12,16,0.82)",
  line: "rgba(255,255,255,0.14)",
  text: "#fff",
  dim: "rgba(255,255,255,0.62)",
  good: "#5EF2B8",
  bad: "#FF9A62",
  chip: "rgba(255,255,255,0.12)",
  chipOn: "#fff",
}

export const CoachLabScreen: FC<Props> = function CoachLabScreen({ navigation }) {
  useKeepAwake()
  const insets = useSafeAreaInsets()
  const supported = useMemo(() => Platform.OS === "ios" && coachLabSupported(), [])
  const [permission, requestPermission] = useCameraPermissions()
  const lab = useRef<CoachLabHandle>(null)

  const [move, setMove] = useState<MoveId>("squat")
  const [side, setSide] = useState<ViewSide>("front")
  const [facing, setFacing] = useState<"front" | "back">("front")
  const [frozen, setFrozen] = useState(false)
  const [swapped, setSwapped] = useState(false)
  const [check, setCheck] = useState<MoveCheck | null>(null)
  const [stats, setStats] = useState({ fps: 0, ms: 0, height: 0, measured: false, seen: false })
  const [lowest, setLowest] = useState<number | null>(null)
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [framing, setFraming] = useState<string | null>(null)

  const log = useRef<LogFrame[]>([])
  const logStart = useRef(0)
  const times = useRef<number[]>([])
  const lastUi = useRef(0)
  const settings = useRef({ move, side, facing, recording })
  settings.current = { move, side, facing, recording }

  useEffect(() => {
    if (supported && permission && !permission.granted && permission.canAskAgain) {
      void requestPermission()
    }
  }, [supported, permission, requestPermission])

  useEffect(() => {
    setLowest(null)
  }, [move])

  const onPose = useCallback((e: Pose3DEvent) => {
    const now = e.time
    times.current.push(now)
    while (times.current.length > 0 && now - times.current[0] > 2) times.current.shift()
    const s = settings.current
    const seen = Object.keys(e.joints).length > 0

    if (s.recording && seen) {
      if (log.current.length === 0) logStart.current = now
      if (now - logStart.current <= MAX_LOG_SECONDS) {
        log.current.push({
          t: Math.round((now - logStart.current) * 1000) / 1000,
          move: s.move,
          view: s.side,
          facing: s.facing,
          ms: Math.round(e.ms),
          bodyHeight: Math.round(e.bodyHeight * 100) / 100,
          measured: e.measuredHeight,
          joints: e.joints,
          image: e.image,
        })
      }
    }

    // Refresh the readings about 8 times a second; the 3D figure itself moves at full speed.
    const wall = Date.now()
    if (wall - lastUi.current < 120) return
    lastUi.current = wall
    const span = times.current.length > 1 ? now - times.current[0] : 0
    setStats({
      fps: span > 0 ? Math.round((times.current.length - 1) / span) : 0,
      ms: Math.round(e.ms),
      height: e.bodyHeight,
      measured: e.measuredHeight,
      seen,
    })
    if (!seen) {
      setCheck(null)
      setFraming(null)
      return
    }
    setFraming(framingCue(e.image))
    const next = moveById(s.move).check({
      three: e.joints,
      two: e.image,
      width: e.width,
      height: e.height,
    })
    setCheck(next)
    const first = next.readings[0]?.three
    if (first != null) setLowest((low) => (low == null || first < low ? first : low))
  }, [])

  async function toggleRecording() {
    if (!recording) {
      log.current = []
      setRecording(true)
      return
    }
    setRecording(false)
    const frames = log.current
    log.current = []
    if (frames.length === 0) {
      Alert.alert("Nothing recorded", "Stand where the camera can see all of you, then try again.")
      return
    }
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-")
      const file = new File(Paths.cache, `coach-lab-${move}-${side}-${stamp}.json`)
      file.write(
        JSON.stringify({
          app: "MirrorStep coach lab",
          note: "Joints in metres from the hips (Vision 3D, y up). Image points 0..1 from top-left.",
          frames,
        }),
      )
      await Share.share({ url: file.uri })
    } catch {
      Alert.alert("Couldn't save the log", "Try a shorter recording.")
    }
  }

  const def = moveById(move)
  const top = insets.top + 8

  if (!supported) {
    return (
      <View style={[styles.fill, styles.center, { paddingTop: top }]}>
        <Text style={styles.title}>Coach lab</Text>
        <Text style={styles.body}>
          3D body tracking needs an iPhone with iOS 17 or later. It does not run in the simulator.
        </Text>
        <Pressable onPress={() => navigation.goBack()} style={styles.button}>
          <Text style={styles.buttonText}>Back</Text>
        </Pressable>
      </View>
    )
  }

  if (!permission?.granted) {
    return (
      <View style={[styles.fill, styles.center, { paddingTop: top }]}>
        <Text style={styles.title}>Coach lab</Text>
        <Text style={styles.body}>
          The lab needs the camera to see how you move. Nothing is saved unless you record a log.
        </Text>
        <Pressable onPress={() => void requestPermission()} style={styles.button}>
          <Text style={styles.buttonText}>Allow camera</Text>
        </Pressable>
        <Pressable onPress={() => navigation.goBack()} style={styles.linkButton}>
          <Text style={styles.dim}>Back</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <View style={styles.fill}>
      <CoachLabView
        ref={lab}
        style={StyleSheet.absoluteFill}
        facing={facing}
        frozen={frozen}
        swapped={swapped}
        pipTop={top + 104}
        smoothing={0.5}
        onPose3D={onPose}
        onCameraError={setError}
      />

      <View style={[styles.topBar, { paddingTop: top }]} pointerEvents="box-none">
        <View style={styles.row}>
          <Chip label="Back" onPress={() => navigation.goBack()} />
          <Text style={styles.title}>Coach lab</Text>
          <Chip
            label={recording ? "Stop log" : "Record log"}
            on={recording}
            onPress={() => void toggleRecording()}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {MOVES.map((m) => (
            <Chip key={m.id} label={m.name} on={m.id === move} onPress={() => setMove(m.id)} />
          ))}
        </ScrollView>
        <View style={styles.chips}>
          <Chip label="Facing phone" on={side === "front"} onPress={() => setSide("front")} />
          <Chip label="Side-on" on={side === "side"} onPress={() => setSide("side")} />
          <Chip
            label={facing === "front" ? "Selfie cam" : "Back cam"}
            onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))}
          />
        </View>
      </View>

      <View style={[styles.panel, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.cue}>
          {error ??
            (stats.seen
              ? (framing ?? check?.cue ?? "")
              : "Step back until your whole body is in the picture.")}
        </Text>
        <Text style={styles.dim}>{def.howTo}</Text>

        <View style={styles.tableHead}>
          <Text style={[styles.cellLabel, styles.dim]}> </Text>
          <Text style={[styles.cell, styles.dim]}>3D</Text>
          <Text style={[styles.cell, styles.dim]}>2D</Text>
          <Text style={[styles.cell, styles.dim]}>Gap</Text>
        </View>
        {(check?.readings ?? def.check({ three: {}, two: {}, width: 1, height: 1 }).readings).map(
          (r) => {
            const g = gap(r)
            return (
              <View key={r.key} style={styles.tableRow}>
                <View style={styles.cellLabel}>
                  <Text style={styles.label}>{r.label}</Text>
                  <Text style={styles.small}>{r.target}</Text>
                </View>
                <Text
                  style={[
                    styles.cell,
                    styles.value,
                    r.ok == null ? null : { color: r.ok ? C.good : C.bad },
                  ]}
                >
                  {r.three == null ? "–" : `${r.three}°`}
                </Text>
                <Text style={[styles.cell, styles.value]}>{r.two == null ? "–" : `${r.two}°`}</Text>
                <Text style={[styles.cell, styles.value, styles.dimText]}>
                  {g == null ? "–" : `${g}°`}
                </Text>
              </View>
            )
          },
        )}
        <Text style={styles.small}>
          {lowest == null
            ? ""
            : `Lowest ${def.check({ three: {}, two: {}, width: 1, height: 1 }).readings[0].label.toLowerCase()} this set: ${lowest}°. `}
          {stats.seen
            ? `${stats.fps} poses/s · ${stats.ms} ms · height ${stats.height.toFixed(2)} m ${stats.measured ? "(measured)" : "(assumed)"}`
            : `${stats.fps} poses/s`}
          {side === "side"
            ? " · Side-on: 2D is the reference, so a small gap means 3D is right."
            : ""}
        </Text>

        <View style={styles.chips}>
          <Chip
            label={frozen ? "Unfreeze" : "Freeze"}
            on={frozen}
            onPress={() => setFrozen((f) => !f)}
          />
          <Chip label="Turn 90°" onPress={() => lab.current?.turnView(90)} />
          <Chip label="Camera view" onPress={() => lab.current?.resetView()} />
          <Chip
            label={swapped ? "Figure big" : "Camera big"}
            onPress={() => setSwapped((s) => !s)}
          />
          <Chip label="Reset lowest" onPress={() => setLowest(null)} />
        </View>
      </View>
    </View>
  )
}

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on ? styles.chipOn : null]} hitSlop={6}>
      <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  body: { color: C.dim, fontSize: 15, lineHeight: 21, marginTop: 10, textAlign: "center" },
  button: {
    backgroundColor: C.chipOn,
    borderRadius: 22,
    marginTop: 22,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  buttonText: { color: "#000", fontSize: 15, fontWeight: "600" },
  cell: { fontSize: 13, textAlign: "right", width: 52 },
  cellLabel: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  chip: { backgroundColor: C.chip, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  chipOn: { backgroundColor: C.chipOn },
  chipText: { color: C.text, fontSize: 13, fontWeight: "600" },
  chipTextOn: { color: "#000" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  cue: { color: C.text, fontSize: 19, fontWeight: "700", marginBottom: 4 },
  dim: { color: C.dim, fontSize: 13, lineHeight: 18 },
  dimText: { color: C.dim },
  fill: { backgroundColor: "#000", flex: 1 },
  label: { color: C.text, fontSize: 14, fontWeight: "600" },
  linkButton: { marginTop: 14, padding: 8 },
  panel: {
    backgroundColor: C.panel,
    borderTopColor: C.line,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    bottom: 0,
    left: 0,
    paddingHorizontal: 16,
    paddingTop: 14,
    position: "absolute",
    right: 0,
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  small: { color: C.dim, fontSize: 11, lineHeight: 15, marginTop: 6 },
  tableHead: {
    borderBottomColor: C.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    marginTop: 10,
    paddingBottom: 4,
  },
  tableRow: { alignItems: "center", flexDirection: "row", paddingVertical: 4 },
  title: { color: C.text, fontSize: 17, fontWeight: "700" },
  topBar: { left: 0, paddingHorizontal: 14, position: "absolute", right: 0, top: 0 },
  value: { color: C.text, fontVariant: ["tabular-nums"], fontWeight: "600" },
})
