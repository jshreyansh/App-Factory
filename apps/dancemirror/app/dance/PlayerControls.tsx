/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"
import { BlurView } from "expo-blur"
import { LinearGradient } from "expo-linear-gradient"
import { Icon, PressableScale, Text, haptics, type IconName } from "@app-factory/ui"
import { Gesture, GestureDetector, ScrollView } from "react-native-gesture-handler"

import type { Clock } from "./clock"
import { formatTime, type Step, type StepRange } from "./steps"

const RED = "#E1002D"

/**
 * Frosted glass, like the controls in Apple's Photos player: a dark blur of the video behind,
 * a thin light edge and a soft shine on top. Real Liquid Glass needs a native module (build 3).
 */
export function Glass({
  style,
  children,
  radius = 999,
  tint,
}: {
  style?: StyleProp<ViewStyle>
  children?: ReactNode
  radius?: number
  /** A coloured glass, like the red loop button. */
  tint?: string
}) {
  return (
    <View style={[styles.glass, { borderRadius: radius }, style]}>
      {Platform.OS === "web" ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(28,28,32,0.72)" }]} />
      ) : (
        <BlurView
          tint="systemUltraThinMaterialDark"
          intensity={70}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: tint ?? "rgba(255,255,255,0.07)" }]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={["rgba(255,255,255,0.22)", "rgba(255,255,255,0)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.55 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  )
}

/** A round glass button, with an optional caption under it. */
export function GlassButton({
  icon,
  size = 48,
  iconSize,
  label,
  caption,
  active,
  onPress,
  testID,
}: {
  icon: IconName
  size?: number
  iconSize?: number
  label: string
  caption?: string
  active?: boolean
  onPress: () => void
  testID?: string
}) {
  return (
    <PressableScale onPress={onPress} testID={testID} accessibilityLabel={label}>
      <View style={styles.btnCol}>
        <Glass
          radius={size / 2}
          tint={active ? "rgba(225,0,45,0.72)" : undefined}
          style={[styles.center, { width: size, height: size }]}
        >
          <Icon name={icon} size={iconSize ?? Math.round(size * 0.42)} color="#fff" />
        </Glass>
        {caption ? (
          <Text style={styles.caption} numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  )
}

/** A glass pill with an icon and a word, like "0.75×" or "Mirror on". */
export function GlassPill({
  icon,
  label,
  active,
  onPress,
  testID,
  big,
}: {
  icon?: IconName
  label: string
  active?: boolean
  onPress: () => void
  testID?: string
  big?: boolean
}) {
  return (
    <PressableScale onPress={onPress} testID={testID} accessibilityLabel={label}>
      <Glass
        tint={active ? "rgba(225,0,45,0.72)" : undefined}
        style={[styles.pill, big && styles.pillBig]}
      >
        {icon ? <Icon name={icon} size={big ? 18 : 16} color="#fff" /> : null}
        <Text style={[styles.pillText, big && { fontSize: 16 }]} numberOfLines={1}>
          {label}
        </Text>
      </Glass>
    </PressableScale>
  )
}

/** "0:12 / 0:45", kept in step with the video without redrawing the screen. */
export function ClockTime({ clock, duration }: { clock: Clock; duration: number }) {
  const t = useSyncExternalStore(clock.subscribe, clock.get, clock.get)
  return (
    <Text style={styles.time} allowFontScaling={false}>
      {formatTime(t)} / {formatTime(duration)}
    </Text>
  )
}

/** The thin line shown while dancing: how far in, with a tick where each step starts. */
export function ProgressLine({
  clock,
  duration,
  boundaries,
  segment,
}: {
  clock: Clock
  duration: number
  boundaries: number[]
  segment: { start: number; end: number } | null
}) {
  const t = useSyncExternalStore(clock.subscribe, clock.get, clock.get)
  const [w, setW] = useState(0)
  const x = (s: number) => (duration > 0 ? (s / duration) * w : 0)
  return (
    <View
      style={styles.line}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      pointerEvents="none"
    >
      {segment ? (
        <View
          style={[
            styles.lineLoop,
            { left: x(segment.start), width: Math.max(0, x(segment.end) - x(segment.start)) },
          ]}
        />
      ) : null}
      <View style={[styles.linePlayed, { width: x(t) }]} />
      {boundaries.map((b, i) => (
        <View key={i} style={[styles.lineTick, { left: x(b) - 1 }]} />
      ))}
    </View>
  )
}

const CHIP = 44
const GAP = 6

/**
 * The step lane: tap a step to loop it (tap a neighbour to join, tap again to stop), or hold one
 * and drag across its neighbours. The loop shows as one red pill around the steps it covers.
 */
export function StepLane({
  steps,
  currentStep,
  range,
  onTap,
  onLoop,
}: {
  steps: Step[]
  currentStep: number
  range: StepRange | null
  onTap: (index: number) => void
  onLoop: (range: StepRange) => void
}) {
  const [drag, setDrag] = useState<StepRange | null>(null)
  const anchor = useRef(-1)
  const live = useRef<StepRange | null>(null)
  const count = steps.length
  const indexAt = (x: number) => Math.max(0, Math.min(count - 1, Math.floor(x / (CHIP + GAP))))

  const hold = Gesture.Pan()
    .activateAfterLongPress(260)
    .runOnJS(true)
    .onStart((e) => {
      const i = indexAt(e.x)
      anchor.current = i
      live.current = { from: i, to: i }
      setDrag(live.current)
      haptics.select?.()
    })
    .onUpdate((e) => {
      const i = indexAt(e.x)
      const next = { from: Math.min(anchor.current, i), to: Math.max(anchor.current, i) }
      const cur = live.current
      if (!cur || cur.from !== next.from || cur.to !== next.to) {
        live.current = next
        setDrag(next)
        haptics.select?.()
      }
    })
    .onEnd(() => {
      if (live.current) onLoop(live.current)
    })
    .onFinalize(() => {
      live.current = null
      setDrag(null)
    })
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, ok) => {
      if (ok) onTap(indexAt(e.x))
    })
  const gesture = Gesture.Exclusive(hold, tap)

  const shown = drag ?? range
  return (
    <Glass radius={26} style={styles.lane}>
      <ScrollView
        horizontal
        scrollEnabled={!drag}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.laneScroll}
      >
        <GestureDetector gesture={gesture}>
          <View style={[styles.laneRow, { width: count * (CHIP + GAP) - GAP }]} testID="step-lane">
            {shown ? (
              <View
                style={[
                  styles.laneGroup,
                  {
                    left: shown.from * (CHIP + GAP),
                    width: (shown.to - shown.from + 1) * (CHIP + GAP) - GAP,
                  },
                ]}
              />
            ) : null}
            {steps.map((s) => {
              const inGroup = !!shown && s.index >= shown.from && s.index <= shown.to
              const current = s.index === currentStep
              return (
                <View
                  key={s.index}
                  style={[
                    styles.laneChip,
                    inGroup && styles.laneChipIn,
                    current && styles.laneChipNow,
                  ]}
                  testID={`step-${s.index + 1}`}
                >
                  <Text style={[styles.laneText, (inGroup || current) && { fontWeight: "800" }]}>
                    {s.index + 1}
                  </Text>
                </View>
              )
            })}
          </View>
        </GestureDetector>
      </ScrollView>
    </Glass>
  )
}

const styles = StyleSheet.create({
  btnCol: { alignItems: "center", gap: 6 },
  caption: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 3,
  },
  center: { alignItems: "center", justifyContent: "center" },
  glass: {
    borderColor: "rgba(255,255,255,0.2)",
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: "hidden",
  },
  lane: { alignSelf: "stretch" },
  laneChip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderColor: "transparent",
    borderRadius: 20,
    borderWidth: 1.5,
    height: 40,
    justifyContent: "center",
    width: CHIP,
  },
  laneChipIn: { backgroundColor: "transparent" },
  laneChipNow: { borderColor: "#FFFFFF" },
  laneGroup: {
    backgroundColor: RED,
    borderRadius: 20,
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  laneRow: { flexDirection: "row", gap: GAP, height: 40 },
  laneScroll: { padding: 6 },
  laneText: { color: "#FFFFFF", fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "600" },
  line: {
    backgroundColor: "rgba(255,255,255,0.25)",
    borderRadius: 2,
    height: 4,
    overflow: "hidden",
  },
  lineLoop: { backgroundColor: "rgba(255,255,255,0.35)", bottom: 0, position: "absolute", top: 0 },
  linePlayed: { backgroundColor: RED, bottom: 0, left: 0, position: "absolute", top: 0 },
  lineTick: { backgroundColor: "#FFFFFF", bottom: 0, position: "absolute", top: 0, width: 2 },
  pill: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  pillBig: { height: 52, paddingHorizontal: 20 },
  pillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  time: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
})
