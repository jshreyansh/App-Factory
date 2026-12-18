/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import {
  Image,
  Platform,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { BlurView } from "expo-blur"
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect"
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
/** Apple's Liquid Glass on iOS 26 and later; a blur with a shine everywhere else. */
const liquidGlass = (() => {
  if (Platform.OS !== "ios") return false
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable()
  } catch {
    return false
  }
})()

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
  if (liquidGlass) {
    return (
      <GlassView
        glassEffectStyle="regular"
        colorScheme="dark"
        tintColor={tint}
        isInteractive
        style={[styles.liquid, { borderRadius: radius }, style]}
      >
        {children}
      </GlassView>
    )
  }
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
  image,
  label,
  accessibilityLabel,
  active,
  onPress,
  testID,
  big,
  small,
}: {
  icon?: IconName
  /** A one-colour picture in place of the icon, e.g. the MirrorStep mark; drawn white. */
  image?: ImageSourcePropType
  /** Empty for an icon-only pill; then give accessibilityLabel. */
  label: string
  accessibilityLabel?: string
  active?: boolean
  onPress: () => void
  testID?: string
  big?: boolean
  /** A small pill, like "Mark step" on the line above the strip. */
  small?: boolean
}) {
  return (
    <PressableScale
      onPress={onPress}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Glass
        tint={active ? "rgba(225,0,45,0.72)" : undefined}
        style={[styles.pill, big && styles.pillBig, small && styles.pillSmall]}
      >
        {image ? (
          <Image
            source={image}
            style={{ height: small ? 18 : 20, tintColor: "#fff", width: small ? 18 : 20 }}
            resizeMode="contain"
          />
        ) : icon ? (
          <Icon name={icon} size={big ? 18 : small ? 14 : 16} color="#fff" />
        ) : null}
        {label ? (
          <Text
            style={[styles.pillText, big && { fontSize: 16 }, small && { fontSize: 13 }]}
            numberOfLines={1}
          >
            {label}
          </Text>
        ) : null}
      </Glass>
    </PressableScale>
  )
}

/** A button on the slim right-edge rail: an icon or a word like "0.75×", red when on. */
export function RailButton({
  icon,
  text,
  label,
  active,
  onPress,
  onLongPress,
  testID,
}: {
  icon?: IconName
  text?: string
  label: string
  active?: boolean
  onPress: () => void
  /** A press and hold, e.g. every speed at once. */
  onLongPress?: () => void
  testID?: string
}) {
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      testID={testID}
      accessibilityLabel={label}
    >
      <View style={[styles.railBtn, active && { backgroundColor: "rgba(225,0,45,0.85)" }]}>
        {icon ? <Icon name={icon} size={19} color="#fff" /> : null}
        {text ? (
          <Text style={styles.railText} numberOfLines={1} adjustsFontSizeToFit>
            {text}
          </Text>
        ) : null}
      </View>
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
  bare,
  onHold,
}: {
  steps: Step[]
  currentStep: number
  range: StepRange | null
  onTap: (index: number) => void
  onLoop: (range: StepRange) => void
  /** Smaller chips with no glass of its own, for inside the bottom strip. */
  bare?: boolean
  /** Hold a step without dragging: e.g. a menu to loop it or join it with a neighbour. */
  onHold?: (index: number) => void
}) {
  const chipW = bare ? 36 : CHIP
  const chipH = bare ? 32 : 40
  const gap = bare ? 5 : GAP
  const [drag, setDrag] = useState<StepRange | null>(null)
  const anchor = useRef(-1)
  const moved = useRef(false)
  const live = useRef<StepRange | null>(null)
  const count = steps.length
  const indexAt = (x: number) => Math.max(0, Math.min(count - 1, Math.floor(x / (chipW + gap))))

  const hold = Gesture.Pan()
    .activateAfterLongPress(260)
    .runOnJS(true)
    .onStart((e) => {
      const i = indexAt(e.x)
      anchor.current = i
      moved.current = false
      live.current = { from: i, to: i }
      setDrag(live.current)
      haptics.select?.()
    })
    .onUpdate((e) => {
      const i = indexAt(e.x)
      const next = { from: Math.min(anchor.current, i), to: Math.max(anchor.current, i) }
      const cur = live.current
      if (!cur || cur.from !== next.from || cur.to !== next.to) {
        moved.current = true
        live.current = next
        setDrag(next)
        haptics.select?.()
      }
    })
    .onEnd(() => {
      const r = live.current
      if (!r) return
      if (onHold && !moved.current) onHold(r.from)
      else onLoop(r)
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
  const lane = (
    <ScrollView
      horizontal
      scrollEnabled={!drag}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={bare ? styles.laneScrollBare : styles.laneScroll}
    >
      <GestureDetector gesture={gesture}>
        <View
          style={[styles.laneRow, { gap, height: chipH, width: count * (chipW + gap) - gap }]}
          testID="step-lane"
        >
          {shown ? (
            <View
              style={[
                styles.laneGroup,
                {
                  borderRadius: chipH / 2,
                  left: shown.from * (chipW + gap),
                  width: (shown.to - shown.from + 1) * (chipW + gap) - gap,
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
                  { borderRadius: chipH / 2, height: chipH, width: chipW },
                  inGroup && styles.laneChipIn,
                  current && styles.laneChipNow,
                ]}
                testID={`step-${s.index + 1}`}
              >
                <Text
                  style={[
                    styles.laneText,
                    bare && { fontSize: 14 },
                    (inGroup || current) && { fontWeight: "800" },
                  ]}
                >
                  {s.index + 1}
                </Text>
              </View>
            )
          })}
        </View>
      </GestureDetector>
    </ScrollView>
  )
  if (bare) return <View style={styles.laneBare}>{lane}</View>
  return (
    <Glass radius={26} style={styles.lane}>
      {lane}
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
  laneBare: { flex: 1 },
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
  laneScrollBare: { paddingHorizontal: 2, paddingVertical: 4 },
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
  liquid: { overflow: "hidden" },
  pill: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  pillBig: { height: 52, paddingHorizontal: 20 },
  pillSmall: { gap: 4, height: 32, paddingHorizontal: 12 },
  pillText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  railBtn: {
    alignItems: "center",
    borderRadius: 19,
    height: 38,
    justifyContent: "center",
    marginVertical: 2,
    width: 38,
  },
  railText: { color: "#FFFFFF", fontSize: 12, fontVariant: ["tabular-nums"], fontWeight: "800" },
  time: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
})
