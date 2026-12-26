/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * Level 2's toys: the word wheel (slice size = how often the machine read that word) and the
 * temperature dial that reshapes it live. Hot flattens the wheel and adds striped slices for
 * words it never read.
 */
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react"
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native"
import Svg, { Circle, Defs, G, Path, Pattern, Rect, Text as SvgText } from "react-native-svg"

import { haptic } from "../haptics"
import { pent, sfx } from "../sound"
import { C, F } from "../ui"
import { Icon, IC, reduceMotion } from "./kit"

export type WheelItem = { w: string; c?: number; wild?: boolean }
export type Seg = { w: string; a0: number; a1: number; wild: boolean; fill: string }

export const FISH: WheelItem[] = [
  { w: "hungry", c: 8 },
  { w: "orange", c: 6 },
  { w: "tiny", c: 4 },
  { w: "asleep", c: 3 },
  { w: "a wizard", wild: true },
  { w: "a pirate", wild: true },
  { w: "a genius", wild: true },
]
export const BANK: WheelItem[] = [
  { w: "9 AM", c: 9 },
  { w: "10 AM", c: 3 },
  { w: "noon", c: 1 },
  { w: "midnight", wild: true },
  { w: "3:17 AM", wild: true },
  { w: "never", wild: true },
]

const COLS = [C.lime, C.cyan, C.sun, C.orange, "#9FE7B0"]

/** Chance of each slice at dial d (0 cool, 1 hot). */
export function wheelOdds(items: WheelItem[], d: number): number[] {
  const T = 0.08 + d * 1.72
  const base = items.filter((x) => !x.wild).map((x) => Math.pow(x.c ?? 1, 1 / T))
  const sum = base.reduce((a, b) => a + b, 0)
  const wildW = d > 0.55 ? sum * 0.2 * ((d - 0.55) / 0.45) : 0
  let bi = 0
  const ws = items.map((x) => (x.wild ? wildW : base[bi++]))
  const tot = ws.reduce((a, b) => a + b, 0)
  return ws.map((w) => w / tot)
}

export function wheelSegs(items: WheelItem[], d: number): Seg[] {
  const p = wheelOdds(items, d)
  let a = 0
  let ci = 0
  const segs: Seg[] = []
  items.forEach((it, i) => {
    const span = p[i] * 360
    if (span < 0.3) {
      if (!it.wild) ci++
      return
    }
    const fill = it.wild ? "url(#wildp)" : COLS[ci++ % COLS.length]
    segs.push({ w: it.w, a0: a, a1: a + span, wild: !!it.wild, fill })
    a += span
  })
  return segs
}

const pt = (a: number, r: number) => [
  r * Math.sin((a * Math.PI) / 180),
  -r * Math.cos((a * Math.PI) / 180),
]
const EXP = 3.2

export type WheelHandle = {
  spin: (force?: string) => Promise<Seg>
  busy: () => boolean
}

export const Wheel = forwardRef<WheelHandle, { items: WheelItem[]; d: number; size?: number }>(
  function Wheel({ items, d, size = 250 }, ref) {
    const segs = useMemo(() => wheelSegs(items, d), [items, d])
    const segsRef = useRef(segs)
    segsRef.current = segs
    const rot = useRef(new Animated.Value(0)).current
    const rotNow = useRef(0)
    const busy = useRef(false)
    const flick = useRef(new Animated.Value(0)).current

    useImperativeHandle(ref, () => ({
      busy: () => busy.current,
      spin: (force?: string) =>
        new Promise<Seg>((resolve) => {
          if (busy.current) return
          busy.current = true
          const S = segsRef.current
          let seg = force ? S.find((s) => s.w === force) : undefined
          if (!seg) {
            const r = Math.random() * 360
            seg = S.find((s) => r >= s.a0 && r < s.a1) ?? S[S.length - 1]
          }
          const aT = seg.a0 + (seg.a1 - seg.a0) * (0.25 + Math.random() * 0.5)
          const r0 = rotNow.current
          const delta = (((-aT - r0) % 360) + 720) % 360
          const rm = reduceMotion()
          const r1 = r0 + 360 * (rm ? 1 : 4) + delta
          const dur = rm ? 300 : 2700
          sfx("whoosh")
          // A tick each time a slice edge passes the pointer.
          const timers: ReturnType<typeof setTimeout>[] = []
          let last = -999
          const times: number[] = []
          for (const s of S) {
            for (let R = Math.ceil((r0 + s.a0) / 360) * 360 - s.a0; R < r1; R += 360) {
              if (R <= r0) continue
              const e = (R - r0) / (r1 - r0)
              times.push((1 - Math.pow(1 - e, 1 / EXP)) * dur)
            }
          }
          times.sort((a, b) => a - b)
          for (const t of times) {
            if (t - last < 45) continue
            last = t
            timers.push(
              setTimeout(() => {
                sfx("tick")
                flick.setValue(1)
                Animated.timing(flick, { toValue: 0, duration: 120, useNativeDriver: true }).start()
              }, t),
            )
          }
          Animated.timing(rot, {
            toValue: r1,
            duration: dur,
            easing: Easing.out(Easing.poly(EXP)),
            useNativeDriver: true,
          }).start(() => {
            timers.forEach(clearTimeout)
            rotNow.current = r1 % 360
            rot.setValue(rotNow.current)
            busy.current = false
            haptic.tick()
            resolve(seg as Seg)
          })
        }),
    }))

    const R = 110
    const small = size < 200
    return (
      <View
        style={{ width: size, height: size, alignSelf: "center" }}
        accessibilityLabel={`Word wheel: ${segs.map((s) => `${s.w} ${Math.round(((s.a1 - s.a0) / 360) * 100)}%`).join(", ")}`}
      >
        <Svg width={size} height={size} viewBox="-120 -120 240 240" style={StyleSheet.absoluteFill}>
          <Circle r={117} fill="#0C0A1E" stroke={C.line} strokeWidth={5} />
        </Svg>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                {
                  rotate: rot.interpolate({
                    inputRange: [0, 360],
                    outputRange: ["0deg", "360deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="-120 -120 240 240">
            <Defs>
              <Pattern
                id="wildp"
                width={9}
                height={9}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <Rect width={9} height={9} fill={C.pink} />
                <Rect width={3.5} height={9} fill="#FF85BE" />
              </Pattern>
            </Defs>
            {segs.map((s) => {
              const span = s.a1 - s.a0
              if (span >= 359.5) return <Circle key={s.w} r={R} fill={s.fill} />
              const [x0, y0] = pt(s.a0, R)
              const [x1, y1] = pt(s.a1, R)
              return (
                <Path
                  key={s.w}
                  d={`M0 0 L${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${span > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z`}
                  fill={s.fill}
                  stroke="#0C0A1E"
                  strokeWidth={2.5}
                />
              )
            })}
            {segs.map((s) => {
              const span = s.a1 - s.a0
              if (span < 13) return null
              const mid = s.a0 + span / 2
              const flip = mid > 180
              const fs = (span > 40 ? 14 : span > 22 ? 12.5 : 11) * (small ? 1.08 : 1)
              return (
                <G
                  key={"t" + s.w}
                  transform={`rotate(${(mid - 90).toFixed(1)}) translate(66 0) rotate(${flip ? 180 : 0})`}
                >
                  <SvgText
                    textAnchor="middle"
                    alignmentBaseline="middle"
                    y={fs * 0.35}
                    fontSize={fs}
                    fontFamily={F.display}
                    fill={s.wild ? C.white : C.night}
                  >
                    {s.w}
                  </SvgText>
                </G>
              )
            })}
          </Svg>
        </Animated.View>
        <Svg width={size} height={size} viewBox="-120 -120 240 240" style={StyleSheet.absoluteFill}>
          <Circle r={21} fill={C.s2} stroke="#0C0A1E" strokeWidth={4} />
          <Circle r={7} fill={C.sun} />
        </Svg>
        <Animated.View
          style={[
            styles.ptr,
            {
              transform: [
                { translateY: -6 },
                {
                  rotate: flick.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", "-16deg"],
                  }),
                },
                { translateY: 6 },
              ],
            },
          ]}
        >
          <Svg width={34} height={40} viewBox="0 0 34 40">
            <Path
              d="M17 38 L3 9 Q17 -4 31 9Z"
              fill={C.white}
              stroke={C.night}
              strokeWidth={3}
              strokeLinejoin="round"
            />
            <Circle cx={17} cy={12} r={4.5} fill={C.pink} />
          </Svg>
        </Animated.View>
      </View>
    )
  },
)

// ---------- temperature dial ----------

export function dialLabel(v: number): [string, string] {
  return v < 0.25
    ? ["COOL: PLAYS IT SAFE", C.cyan]
    : v < 0.6
      ? ["WARM: A BIT OF EVERYTHING", C.sun]
      : ["HOT: TAKES RISKS", C.pink]
}

export function TempDial({
  value,
  onChange,
  disabled,
  compact,
}: {
  value: number
  onChange: (v: number) => void
  disabled?: boolean
  compact?: boolean
}) {
  const [w, setW] = useState(0)
  const wRef = useRef(0)
  const start = useRef(0)
  const val = useRef(value)
  val.current = value
  const step = useRef(Math.round(value * 10))
  const dis = useRef(disabled)
  dis.current = disabled
  const cb = useRef(onChange)
  cb.current = onChange

  const set = (v: number) => {
    const c = Math.max(0, Math.min(1, v))
    const st = Math.round(c * 10)
    if (st !== step.current) {
      step.current = st
      pent(st)
      haptic.tick()
    }
    cb.current(c)
  }

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !dis.current,
        onMoveShouldSetPanResponder: () => !dis.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const x = e.nativeEvent.locationX
          const v = wRef.current ? (x - 14) / (wRef.current - 28) : val.current
          start.current = v
          set(v)
        },
        onPanResponderMove: (_e, g) => {
          if (!wRef.current) return
          set(start.current + g.dx / (wRef.current - 28))
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const [label, color] = dialLabel(value)
  const x = 14 + value * Math.max(0, w - 28)
  return (
    <View style={{ gap: 6, opacity: disabled ? 0.55 : 1 }}>
      <View style={styles.dialRow}>
        <View style={styles.end}>
          <Icon xml={IC.snow} size={18} />
          <Text style={[styles.endText, { color: C.cyan }]}>COOL</Text>
        </View>
        <View
          style={styles.track}
          onLayout={(e: LayoutChangeEvent) => {
            wRef.current = e.nativeEvent.layout.width
            setW(e.nativeEvent.layout.width)
          }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Temperature dial"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100), text: label }}
          accessibilityState={{ disabled: !!disabled }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (disabled) return
            if (e.nativeEvent.actionName === "increment") set(val.current + 0.1)
            if (e.nativeEvent.actionName === "decrement") set(val.current - 0.1)
          }}
          {...pan.panHandlers}
        >
          <View style={styles.rail}>
            <View style={styles.railCool} />
            <View style={styles.railHot} />
          </View>
          <View style={[styles.thumb, { left: x - 14, borderColor: color }]} />
        </View>
        <View style={styles.end}>
          <Text style={[styles.endText, { color: C.pink }]}>HOT</Text>
          <Icon xml={IC.fire} size={18} />
        </View>
      </View>
      {compact ? null : <Text style={[styles.read, { color }]}>{label}</Text>}
    </View>
  )
}

/** Moves a dial smoothly, for Glitch turning it up. */
export function animDial(from: number, to: number, set: (v: number) => void, ms = 800) {
  return new Promise<void>((res) => {
    const t0 = Date.now()
    const tick = () => {
      const t = Math.min(1, (Date.now() - t0) / ms)
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      set(from + (to - from) * e)
      if (t < 1) setTimeout(tick, 16)
      else res()
    }
    tick()
  })
}

const styles = StyleSheet.create({
  dialRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  end: { alignItems: "center", flexDirection: "row", gap: 4 },
  endText: { fontFamily: F.display, fontSize: 13, letterSpacing: 1 },
  ptr: { left: "50%", marginLeft: -17, position: "absolute", top: -10, zIndex: 2 },
  rail: {
    borderRadius: 6,
    flexDirection: "row",
    height: 12,
    marginHorizontal: 14,
    overflow: "hidden",
  },
  railCool: { backgroundColor: C.cyan, flex: 1, opacity: 0.85 },
  railHot: { backgroundColor: C.pink, flex: 1, opacity: 0.85 },
  read: { fontFamily: F.display, fontSize: 15, letterSpacing: 1.4, textAlign: "center" },
  thumb: {
    backgroundColor: C.white,
    borderRadius: 14,
    borderWidth: 4,
    height: 28,
    position: "absolute",
    top: 8,
    width: 28,
  },
  track: { flex: 1, height: 44, justifyContent: "center" },
})
