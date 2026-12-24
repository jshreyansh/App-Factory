/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * AI Native's own parts: the night sky, chunky buttons, Nova's speech line, count bars and the
 * feedback sheet. Plain React Native styles so every pixel is under the game's control.
 */
import { ReactNode, useEffect, useRef } from "react"
import {
  Animated,
  Easing,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { SvgXml } from "react-native-svg"

import { charSvg, type Mood, type Who } from "./chars"
import { END } from "./engine"
import { haptic } from "./haptics"

export const C = {
  night: "#15122E",
  deep: "#0C0A1E",
  s1: "#221D45",
  s2: "#2E2758",
  line: "#3B3470",
  muted: "#C9C3EE",
  dim: "#A49DD4",
  lime: "#C8F560",
  limeB: "#7DA821",
  cyan: "#4FD8FF",
  cyanB: "#1E8FB8",
  pink: "#FF5CA8",
  pinkB: "#B8336F",
  sun: "#FFD23F",
  sunB: "#C99A00",
  orange: "#FF7A45",
  red: "#FF6B6B",
  redB: "#B83A3A",
  violet: "#8B5CF6",
  violetB: "#5B34B8",
  white: "#FFFFFF",
}

export const F = {
  display: "fredokaBold",
  displaySemi: "fredokaSemiBold",
  displayMedium: "fredokaMedium",
  body: "nunitoRegular",
  bodySemi: "nunitoSemiBold",
  bodyBold: "nunitoExtraBold",
}

// ---------- Sky ----------

const STARS: [number, number, number][] = [
  [12, 8, 1.5],
  [78, 14, 1],
  [40, 22, 1.5],
  [88, 40, 1],
  [22, 55, 1],
  [64, 66, 1.5],
  [8, 78, 1],
  [52, 88, 1],
  [92, 84, 1.5],
  [30, 36, 1],
  [70, 30, 1],
  [46, 50, 1],
]

export function Sky({ children }: { children: ReactNode }) {
  return (
    <View style={s.sky}>
      <LinearGradient
        colors={["#2A2160", C.night, C.night]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      {STARS.map(([x, y, r], i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[
            s.star,
            {
              left: `${x}%`,
              top: `${y}%`,
              width: r * 2,
              height: r * 2,
              opacity: 0.35 + (i % 3) * 0.15,
            },
          ]}
        />
      ))}
      {children}
    </View>
  )
}

// ---------- Characters ----------

export function Avatar({
  who = "nova",
  mood = "idle",
  size = 64,
}: {
  who?: Who
  mood?: Mood
  size?: number
}) {
  const breathe = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [breathe])
  const scaleY = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] })
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ scaleY }] }}>
      <SvgXml xml={charSvg(who, mood)} width={size} height={size} />
    </Animated.View>
  )
}

/** Nova (or Glitch) says one short line. `sub` is a small hint under it. */
export function Say({
  text,
  mood = "idle",
  who = "nova",
  sub,
}: {
  text: string
  mood?: Mood
  who?: Who
  sub?: string
}) {
  return (
    <Rise>
      <View style={s.say}>
        <Avatar who={who} mood={mood} />
        <View style={s.bubble}>
          <Text style={s.bubbleText}>{text}</Text>
          {sub ? <Text style={s.bubbleSub}>{sub}</Text> : null}
          <View style={s.bubbleTail} />
        </View>
      </View>
    </Rise>
  )
}

// ---------- Motion helpers ----------

export function Rise({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode
  delay?: number
  style?: StyleProp<ViewStyle>
}) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 320,
      delay,
      easing: Easing.out(Easing.back(1.4)),
      useNativeDriver: true,
    }).start()
  }, [v, delay])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

export function Pop({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode
  delay?: number
  style?: StyleProp<ViewStyle>
}) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.spring(v, {
      toValue: 1,
      delay,
      friction: 5,
      tension: 140,
      useNativeDriver: true,
    }).start()
  }, [v, delay])
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** Returns a style and a function that shakes it once (a "no" from a toy). */
export function useShake() {
  const v = useRef(new Animated.Value(0)).current
  const shake = () => {
    v.setValue(0)
    Animated.timing(v, {
      toValue: 1,
      duration: 380,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start()
  }
  const style = {
    transform: [
      {
        translateX: v.interpolate({
          inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1],
          outputRange: [0, -9, 8, -6, 5, -2, 0],
        }),
      },
    ],
  }
  return { style, shake }
}

// ---------- Buttons ----------

export type Tone = "lime" | "cyan" | "pink" | "red" | "sun" | "ghost"
const TONES: Record<Tone, [string, string, string]> = {
  lime: [C.lime, C.limeB, C.night],
  cyan: [C.cyan, C.cyanB, C.night],
  pink: [C.pink, C.pinkB, C.night],
  red: [C.red, C.redB, C.night],
  sun: [C.sun, C.sunB, C.night],
  ghost: ["transparent", "transparent", C.muted],
}

export function Btn({
  label,
  onPress,
  tone = "lime",
  disabled,
  style,
  small,
}: {
  label: string
  onPress?: () => void
  tone?: Tone
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  small?: boolean
}) {
  const [face, edge, ink] = disabled ? [C.s2, "#1a1638", "#7d76b0"] : TONES[tone]
  const ghost = tone === "ghost" && !disabled
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPressIn={() => !disabled && haptic.light()}
      onPress={onPress}
      style={[{ flexGrow: 1 }, style]}
    >
      {({ pressed }) => (
        <View
          style={[
            s.btn,
            small && s.btnSmall,
            {
              backgroundColor: face,
              borderBottomColor: edge,
              borderBottomWidth: ghost ? 2 : pressed ? 1 : 5,
              marginTop: ghost ? 0 : pressed ? 4 : 0,
            },
            ghost && s.btnGhost,
          ]}
        >
          {!ghost && !disabled ? <View style={s.btnShine} /> : null}
          <Text style={[s.btnText, small && s.btnTextSmall, { color: ink }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  )
}

/** A word tile (answer chips). */
export function Chip({
  label,
  onPress,
  state,
  disabled,
  style,
  textStyle,
}: {
  label: string
  onPress?: () => void
  state?: "sel" | "ok" | "no"
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  textStyle?: StyleProp<TextStyle>
}) {
  const border =
    state === "ok" ? C.lime : state === "no" ? C.red : state === "sel" ? C.cyan : C.line
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPressIn={() => haptic.tick()}
      onPress={onPress}
      style={({ pressed }) => [
        s.chip,
        { borderColor: border, borderBottomWidth: pressed ? 2 : 5, marginTop: pressed ? 3 : 0 },
        state === "sel" && { backgroundColor: "#1E3A55" },
        style,
      ]}
    >
      <Text style={[s.chipText, textStyle]}>{label}</Text>
    </Pressable>
  )
}

// ---------- Count bars ----------

export function wordLabel(w: string) {
  return w === END ? "(end)" : w
}

/**
 * One row per word: the word, a bar that grows to its count, and the number (or a percent).
 * `hidden` shows empty bars with no numbers, for "guess before it fills".
 */
export function Bars({
  entries,
  onPick,
  hidden,
  percent,
  animate = true,
  shakeWord,
}: {
  entries: [string, number][]
  onPick?: (word: string) => void
  hidden?: boolean
  percent?: boolean
  animate?: boolean
  shakeWord?: { word: string; n: number }
}) {
  const max = Math.max(1, ...entries.map(([, n]) => n))
  const total = entries.reduce((a, [, n]) => a + n, 0) || 1
  return (
    <View style={{ gap: 10 }}>
      {entries.map(([w, n], i) => (
        <BarRow
          key={w}
          word={w}
          share={n / max}
          value={percent ? `${Math.round((n / total) * 100)}%` : String(n)}
          top={i === 0 && !hidden}
          hidden={hidden}
          onPick={onPick}
          animate={animate}
          shakeN={shakeWord?.word === w ? shakeWord.n : 0}
        />
      ))}
    </View>
  )
}

function BarRow({
  word,
  share,
  value,
  top,
  hidden,
  onPick,
  animate,
  shakeN,
}: {
  word: string
  share: number
  value: string
  top: boolean
  hidden?: boolean
  onPick?: (w: string) => void
  animate: boolean
  shakeN: number
}) {
  const fill = useRef(new Animated.Value(animate ? 0 : share)).current
  const { style: shakeStyle, shake } = useShake()
  useEffect(() => {
    if (hidden) {
      fill.setValue(0)
      return
    }
    if (!animate) {
      fill.setValue(share)
      return
    }
    Animated.timing(fill, {
      toValue: share,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [share, hidden, animate, fill])
  useEffect(() => {
    if (shakeN) shake()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shakeN])
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] })
  const body = (
    <View style={[s.barRow, top && s.barRowTop]}>
      <Text style={s.barWord} numberOfLines={1}>
        {wordLabel(word)}
      </Text>
      <View style={s.barTrack}>
        <Animated.View style={[s.barFill, { width, backgroundColor: top ? C.lime : C.cyan }]} />
      </View>
      <Text style={s.barValue}>{hidden ? "?" : value}</Text>
    </View>
  )
  if (!onPick) return body
  return (
    <Animated.View style={shakeStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={wordLabel(word)}
        onPressIn={() => haptic.tick()}
        onPress={() => onPick(word)}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        {body}
      </Pressable>
    </Animated.View>
  )
}

// ---------- Cards ----------

export function NameCard({ title, big, more }: { title: string; big: string; more: string }) {
  return (
    <Rise style={s.card}>
      <Text style={s.cardTitle}>{title}</Text>
      <Text style={s.cardBig}>{big}</Text>
      <Text style={s.cardMore}>{more}</Text>
    </Rise>
  )
}

export function TryCard({ text }: { text: string }) {
  return (
    <Rise delay={120} style={s.tryCard}>
      <Text style={s.tryLabel}>TRY IT TODAY</Text>
      <Text style={s.tryText}>{text}</Text>
    </Rise>
  )
}

export function Prompt({ children, size = 30 }: { children: ReactNode; size?: number }) {
  return <Text style={[s.prompt, { fontSize: size }]}>{children}</Text>
}

// ---------- Feedback sheet ----------

export function Sheet({
  ok,
  title,
  why,
  onContinue,
}: {
  ok: boolean
  title: string
  why: string
  onContinue: () => void
}) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 8, tension: 90, useNativeDriver: true }).start()
  }, [v])
  return (
    <Animated.View
      style={[
        s.sheet,
        { backgroundColor: ok ? "#203B1A" : "#3E1B26", borderTopColor: ok ? C.lime : C.red },
        {
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [260, 0] }) }],
        },
      ]}
    >
      <View style={s.sheetHead}>
        <View style={[s.sheetIcon, { backgroundColor: ok ? C.lime : C.red }]}>
          <Text style={s.sheetIconText}>{ok ? "✓" : "✕"}</Text>
        </View>
        <Text style={[s.sheetTitle, { color: ok ? C.lime : C.red }]}>{title}</Text>
      </View>
      <Text style={s.sheetWhy}>{why}</Text>
      <Btn
        label="CONTINUE"
        tone={ok ? "lime" : "red"}
        onPress={onContinue}
        style={{ flexGrow: 0 }}
      />
    </Animated.View>
  )
}

// ---------- Small icons ----------

export const SPARK_SVG =
  '<svg viewBox="0 0 24 24"><path d="M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#FFD23F"/></svg>'
export const FLAME_SVG =
  '<svg viewBox="0 0 24 24"><path d="M12 2c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 3s1-4 1-7z" fill="#FF7A45"/></svg>'
export const LOCK_SVG =
  '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3" fill="#6d66a3"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="#6d66a3" stroke-width="2.6" fill="none"/></svg>'
export const STAR_SVG = (fill = "#15122E") =>
  `<svg viewBox="0 0 24 24"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z" fill="${fill}"/></svg>`

export function Counter({
  svg,
  value,
  color,
  bump,
}: {
  svg: string
  value: number | string
  color: string
  bump?: number
}) {
  const v = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (!bump) return
    v.setValue(1.35)
    Animated.spring(v, { toValue: 1, friction: 4, useNativeDriver: true }).start()
  }, [bump, v])
  return (
    <Animated.View style={[s.counter, { transform: [{ scale: v }] }]}>
      <SvgXml xml={svg} width={20} height={20} />
      <Text style={[s.counterText, { color }]}>{value}</Text>
    </Animated.View>
  )
}

export const s = StyleSheet.create({
  barFill: { borderRadius: 7, height: "100%" },
  barRow: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2,
    flexDirection: "row",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },

  barRowTop: { borderColor: C.lime },
  barTrack: { backgroundColor: C.s2, borderRadius: 7, flex: 1, height: 14, overflow: "hidden" },
  barValue: {
    color: C.sun,
    fontFamily: F.display,
    fontSize: 17,
    lineHeight: 21,
    textAlign: "right",
    width: 44,
  },
  barWord: { color: C.white, fontFamily: F.displaySemi, fontSize: 17, lineHeight: 21, width: 66 },
  btn: {
    alignItems: "center",
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 54,
    overflow: "hidden",
    paddingHorizontal: 18,
  },

  btnGhost: { borderColor: C.line, borderWidth: 2 },
  btnShine: {
    backgroundColor: "rgba(255,255,255,0.28)",
    height: "42%",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  btnSmall: { borderRadius: 14, minHeight: 44 },
  btnText: { fontFamily: F.display, fontSize: 18, letterSpacing: 0.7, lineHeight: 22 },
  btnTextSmall: { fontSize: 16, lineHeight: 20 },
  bubble: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },

  bubbleSub: { color: C.dim, fontFamily: F.bodySemi, fontSize: 14, lineHeight: 19, marginTop: 4 },
  bubbleTail: {
    backgroundColor: C.s1,
    borderBottomWidth: 2,
    borderColor: C.line,
    borderLeftWidth: 2,
    bottom: 14,
    height: 14,
    left: -8,
    position: "absolute",
    transform: [{ rotate: "45deg" }],
    width: 14,
  },

  bubbleText: { color: C.white, fontFamily: F.bodyBold, fontSize: 18, lineHeight: 24 },
  card: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    gap: 8,
    padding: 18,
  },
  cardBig: { color: C.white, fontFamily: F.bodyBold, fontSize: 19, lineHeight: 25 },
  cardMore: { color: C.muted, fontFamily: F.body, fontSize: 16, lineHeight: 22 },
  cardTitle: { color: C.lime, fontFamily: F.display, fontSize: 26, lineHeight: 30 },
  chip: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 52,
    minWidth: 64,
    paddingHorizontal: 18,
  },

  chipText: { color: C.white, fontFamily: F.display, fontSize: 20, lineHeight: 24 },
  counter: { alignItems: "center", flexDirection: "row", gap: 6 },
  counterText: { fontFamily: F.display, fontSize: 18, lineHeight: 22 },
  prompt: { color: C.white, fontFamily: F.display, lineHeight: 44, textAlign: "center" },
  say: { alignItems: "flex-end", flexDirection: "row", gap: 12 },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 3,
    bottom: 0,
    gap: 10,
    left: 0,
    paddingBottom: 34,
    paddingHorizontal: 18,
    paddingTop: 18,
    position: "absolute",
    right: 0,
  },
  sheetHead: { alignItems: "center", flexDirection: "row", gap: 10 },
  sheetIcon: {
    alignItems: "center",
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    width: 32,
  },

  sheetIconText: { color: C.night, fontFamily: F.display, fontSize: 18, lineHeight: 22 },
  sheetTitle: { fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  sheetWhy: {
    color: C.white,
    fontFamily: F.bodySemi,
    fontSize: 17,
    lineHeight: 23,
    marginBottom: 6,
  },
  sky: { backgroundColor: C.night, flex: 1, overflow: "hidden" },
  star: { backgroundColor: "#fff", borderRadius: 2, position: "absolute" },
  tryCard: {
    borderColor: C.cyan,
    borderRadius: 18,
    borderStyle: "dashed",
    borderWidth: 2,
    gap: 4,
    padding: 14,
  },

  tryLabel: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 14,
    letterSpacing: 1,
    lineHeight: 18,
  },
  tryText: { color: C.white, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 22 },
})
