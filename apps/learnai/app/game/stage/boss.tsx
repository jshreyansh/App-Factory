/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1 boss: "Glitch's word machine". One fight across the whole level. Glitch builds a
 * chatbot out of the five tricks from levels 1 to 5 and you break it one trick at a time.
 * Three hearts last the whole fight and the machine's health carries from phase to phase; a
 * miss costs a heart, and out of hearts only the current phase starts again. The machine
 * reboots halfway with an angry face and steals a heart, the final phase mixes everything at
 * speed, and it ends with a collapse, a small sad Glitch and the World 1 ceremony.
 */
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react"
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import Svg, { Defs, LinearGradient as SvgGrad, Path, Pattern, Rect, Stop } from "react-native-svg"

import type { Who } from "../cast/cast"
import { Rig } from "../cast/Rig"
import { haptic } from "../haptics"
import { pent, sfx } from "../sound"
import { C, F } from "../ui"
import { Icon, IC, In, reduceMotion, sleep } from "./kit"
import { Intro, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"

// ---------- the fight ----------
type Key = "p1" | "p2" | "p3" | "rb" | "p4" | "p5" | "fin"
type IdeaKey = Exclude<Key, "rb" | "fin">
const INK = "#15122E"
const RED = "#FF3B3B"
const DARK = "#0B0920"

/** The five ideas of World 1, one per level and one light on the machine each. */
export const IDEAS: { k: IdeaKey; n: string; c: string; ic: string }[] = [
  { k: "p1", n: "NEXT WORD", c: "#C8F560", ic: IC.star },
  { k: "p2", n: "HEAT DIAL", c: "#FF7A45", ic: IC.fire },
  { k: "p3", n: "PIECES", c: "#FF5CA8", ic: IC.calc },
  { k: "p4", n: "WINDOW", c: "#A98BFF", ic: IC.phone },
  { k: "p5", n: "BOOKS", c: "#FFD23F", ic: IC.book },
]
export const MAX_HP = 16
/** The machine's health as each phase starts: one hit per right answer. */
export const HP: Record<Key, number> = { p1: 16, p2: 13, p3: 10, rb: 7, p4: 10, p5: 7, fin: 4 }
const ORDER: Key[] = ["p1", "p2", "p3", "rb", "p4", "p5", "fin"]
const PH: Record<Key, string> = {
  p1: "PHASE 1 · NEXT WORD",
  p2: "PHASE 2 · HEAT DIAL",
  p3: "PHASE 3 · PIECES",
  rb: "REBOOT",
  p4: "PHASE 4 · WINDOW",
  p5: "PHASE 5 · BOOKS",
  fin: "FINAL · OVERLOAD",
}
const COL: Record<Key, string> = {
  p1: "#C8F560",
  p2: "#FF7A45",
  p3: "#FF5CA8",
  rb: RED,
  p4: "#A98BFF",
  p5: "#FFD23F",
  fin: "#4FD8FF",
}
const RAINBOW = ["#C8F560", "#4FD8FF", "#A98BFF", "#FF5CA8", "#FF7A45", "#FFD23F"] as const
const TAUNT = ["Ha! Wrong!", "Nope! My machine wins that one.", "Heh. Look again."]
/** The final phase's fuse: answer before it burns out for a FAST bonus. */
const FUSE_MS = 7000

type Fight = { hp: number; hearts: number; mad: boolean }
/** The fight lives on the level's shared data, so it carries from step to step. */
function fight(S: StageApi): Fight {
  return {
    hp: Number(S.data.bsHp ?? HP.p1),
    hearts: Number(S.data.bsHearts ?? 3),
    mad: !!S.data.bsMad,
  }
}
function setFight(S: StageApi, f: Partial<Fight>) {
  if (f.hp !== undefined) S.data.bsHp = f.hp
  if (f.hearts !== undefined) S.data.bsHearts = f.hearts
  if (f.mad !== undefined) S.data.bsMad = f.mad
}
/** A phase starts: its health, the angry face after the reboot, and fresh hearts if they ran out. */
function startPhase(S: StageApi, key: Key) {
  const f = fight(S)
  setFight(S, {
    hp: HP[key],
    mad: f.mad || ORDER.indexOf(key) > 3,
    hearts: f.hearts < 1 ? 3 : f.hearts,
  })
}
const wait = (ms: number) => sleep(reduceMotion() ? 0 : ms)

// ---------- the machine ----------
type Face = "hurt" | "laugh" | null
type Dmg = { id: number; text: string; sub?: string; v: Animated.Value; dx: number }
type Spark = { id: number; v: Animated.Value; dx: number; dy: number; c: string; rot: number }
let uid = 0

const MW = 162
const MH = 92

/** Everything the machine can do on screen: hits, damage numbers, sparks, faces and shakes. */
function useArena(S: StageApi, key: Key, o: { off?: boolean; allCracks?: boolean } = {}) {
  const f0 = fight(S)
  const [hp, setHp] = useState(o.off ? 0 : f0.hp)
  const [hearts, setHearts] = useState(f0.hearts)
  const [mad, setMad] = useState(f0.mad)
  const [off, setOff] = useState(!!o.off)
  const [face, setFace] = useState<Face>(null)
  const [talking, setTalking] = useState(false)
  const [cage, setCage] = useState(false)
  const [allDead, setAllDead] = useState(key === "fin")
  const [deadNow, setDeadNow] = useState(false)
  const [combo, setCombo] = useState(0)
  const [dmgs, setDmgs] = useState<Dmg[]>([])
  const [sparks, setSparks] = useState<Spark[]>([])
  const shakeV = useRef(new Animated.Value(0)).current
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms))
  }
  const pc = COL[key]

  const A = {
    /** Shows the fight as it stands on the level's data. */
    draw: () => {
      const f = fight(S)
      setHp(f.hp)
      setHearts(f.hearts)
      setMad(f.mad)
    },
    showHp: setHp,
    setOff,
    setCage,
    killAll: () => setAllDead(true),
    /** This phase's light goes out. */
    killPort: () => {
      setDeadNow(true)
      sfx("stamp")
    },
    face: (c: Face, ms = 700) => {
      setFace(c)
      later(() => setFace(null), ms)
    },
    talkie: () => {
      setTalking(true)
      later(() => setTalking(false), 900)
    },
    sparks: (n: number) => {
      if (reduceMotion()) return
      const made: Spark[] = Array.from({ length: n }, (_, i) => {
        const a = Math.random() * Math.PI * 2
        const r = 50 + Math.random() * 50
        return {
          id: ++uid,
          v: new Animated.Value(0),
          dx: Math.cos(a) * r,
          dy: Math.sin(a) * r * 0.7,
          c: i % 3 === 1 ? pc : C.sun,
          rot: r * 4,
        }
      })
      setSparks((s) => [...s, ...made])
      for (const s of made) {
        Animated.timing(s.v, {
          toValue: 1,
          duration: 520 + Math.random() * 300,
          easing: Easing.bezier(0.2, 0.7, 0.4, 1),
          useNativeDriver: true,
        }).start(() => setSparks((all) => all.filter((x) => x.id !== s.id)))
      }
    },
    dmg: (text: string, sub?: string) => {
      const d: Dmg = {
        id: ++uid,
        text,
        sub,
        v: new Animated.Value(0),
        dx: (Math.random() - 0.5) * 60,
      }
      setDmgs((all) => [...all, d])
      const gone = () => setDmgs((all) => all.filter((x) => x.id !== d.id))
      if (reduceMotion()) {
        d.v.setValue(0.3)
        later(gone, 900)
        return
      }
      Animated.timing(d.v, {
        toValue: 1,
        duration: 1100,
        easing: Easing.bezier(0.2, 0.8, 0.4, 1),
        useNativeDriver: true,
      }).start(gone)
    },
    shake: (big?: boolean) => {
      if (big) haptic.press()
      if (reduceMotion()) return
      shakeV.setValue(0)
      Animated.timing(shakeV, {
        toValue: 1,
        duration: big ? 420 : 350,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start()
    },
    showCombo: () => setCombo(S.combo()),
    /** A right answer: one health off, a damage number, a hurt face and sparks. */
    hit: ({ ko, fast }: { ko?: boolean; fast?: boolean } = {}) => {
      const f = fight(S)
      const left = Math.max(0, f.hp - 1)
      setFight(S, { hp: left })
      setHp(left)
      const c = S.combo()
      const crit = c >= 3
      const n = ko ? 999 : 100 + c * 25 + (fast ? 50 : 0) + Math.floor(Math.random() * 9)
      A.dmg(`-${n}`, ko ? "K.O.!" : fast ? "FAST!" : crit ? "CRIT!" : undefined)
      A.face("hurt")
      A.shake(crit || ko || fast)
      A.sparks(ko ? 26 : crit ? 16 : 10)
      setCombo(c)
      sfx("glitch")
      haptic.light()
      const r = S.rig()
      if (r?.who === "glitch") {
        r.glitch()
        r.move("shake")
        r.mood("oops")
      }
    },
    /** A miss: one heart off and the machine laughs. */
    hurt: () => {
      const f = fight(S)
      const left = Math.max(0, f.hearts - 1)
      setFight(S, { hearts: left })
      setHearts(left)
      A.face("laugh", 1100)
      setCombo(0)
      A.shake()
      const r = S.rig()
      if (r?.who === "glitch") {
        r.mood("smug")
        r.react("laugh")
      }
    },
  }

  const beaten = ORDER.indexOf(key)
  const dead = IDEAS.map(
    (x, i) => allDead || i < beaten - (beaten > 3 ? 1 : 0) || (deadNow && x.k === key),
  )
  const lost = MAX_HP - hp
  const cracks = o.allCracks ? 4 : off ? 0 : [3, 6, 10, 13].filter((t) => lost >= t).length
  const bar = <HealthBar k={key} hp={hp} hearts={hearts} mad={mad} />
  const machine = (p: { scale?: number; onPress?: () => void; a11y?: string } = {}) => (
    <Machine
      pc={pc}
      rainbow={key === "fin" && !off}
      off={off}
      mad={mad}
      face={face}
      talking={talking}
      dead={dead}
      cracks={cracks}
      cage={cage}
      combo={combo}
      dmgs={dmgs}
      sparks={sparks}
      shakeV={shakeV}
      {...p}
    />
  )
  return { A, bar, machine, hearts }
}

function HealthBar({ k, hp, hearts, mad }: { k: Key; hp: number; hearts: number; mad: boolean }) {
  const pc = COL[k]
  return (
    <View style={b.bar}>
      <View style={{ width: 92 }}>
        <Text style={b.nmSmall}>WORD MACHINE</Text>
        <Text style={[b.nm, { color: pc }]} numberOfLines={1} adjustsFontSizeToFit>
          {PH[k]}
        </Text>
      </View>
      <View style={b.hp} accessibilityLabel={`The machine has ${hp} of ${MAX_HP} health`}>
        {Array.from({ length: MAX_HP }, (_, i) => {
          const shield = mad && i >= HP.rb && i < HP.p4
          return (
            <View
              key={i}
              style={[
                b.seg,
                i < hp && { backgroundColor: shield ? RED : pc },
                i < hp && shield && { borderColor: "#FFB3B3", borderWidth: 1 },
              ]}
            />
          )
        })}
      </View>
      <View style={b.hearts} accessibilityLabel={`${hearts} hearts left`}>
        {[0, 1, 2].map((i) => (
          <Icon key={i} xml={i < hearts ? IC.heart : IC.heartOff} size={20} />
        ))}
      </View>
    </View>
  )
}

const CRACKS = [
  "M30 4l8 14-6 8 9 10",
  "M128 6l-6 12 8 7-10 12",
  "M62 78l6-14-7-8 10-9",
  "M100 78l-4-12 9-9-6-11 7-9",
]
const POWER =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M12 3v8"/><path d="M6.3 7a8 8 0 1 0 11.4 0"/></svg>'

/** The word machine: antennae, a head with a screen face, one light per idea, cracks and sparks. */
function Machine({
  pc,
  rainbow,
  off,
  mad,
  face,
  talking,
  dead,
  cracks,
  cage,
  combo,
  dmgs,
  sparks,
  shakeV,
  scale = 1,
  onPress,
  a11y,
}: {
  pc: string
  rainbow?: boolean
  off: boolean
  mad: boolean
  face: Face
  talking: boolean
  dead: boolean[]
  cracks: number
  cage: boolean
  combo: number
  dmgs: Dmg[]
  sparks: Spark[]
  shakeV: Animated.Value
  scale?: number
  onPress?: () => void
  a11y?: string
}) {
  const blink = useRef(new Animated.Value(1)).current
  const mouth = useRef(new Animated.Value(0)).current
  const tag = useRef(new Animated.Value(0)).current
  const [hue, setHue] = useState(0)
  useEffect(() => {
    if (off || reduceMotion()) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.35, duration: 600, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [off, blink])
  const chat = !off && (talking || face === "laugh")
  useEffect(() => {
    if (!chat || reduceMotion()) {
      mouth.setValue(0)
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(mouth, {
          toValue: 1,
          duration: face === "laugh" ? 120 : 250,
          useNativeDriver: true,
        }),
        Animated.timing(mouth, {
          toValue: 0,
          duration: face === "laugh" ? 120 : 250,
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [chat, face, mouth])
  useEffect(() => {
    Animated.spring(tag, {
      toValue: combo >= 2 ? 1 : 0,
      friction: 5,
      tension: 180,
      useNativeDriver: true,
    }).start()
  }, [combo, tag])
  // The overload phase flashes every colour.
  useEffect(() => {
    if (!rainbow || reduceMotion()) return
    const t = setInterval(() => setHue((h) => (h + 1) % RAINBOW.length), 420)
    return () => clearInterval(t)
  }, [rainbow])
  const glow = off ? "#2A2457" : rainbow ? RAINBOW[hue] : pc
  const eyeCol = off ? "#2A2457" : mad ? RED : face === "hurt" ? C.white : glow
  const eye = (i: number) => (
    <View key={i} style={{ width: 15, height: 13, alignItems: "center", justifyContent: "center" }}>
      <View
        style={[
          { width: 15, height: 13, borderRadius: 5, backgroundColor: eyeCol },
          face === "hurt" && !off && { height: 3 },
          face === "laugh" &&
            !off && {
              height: 8,
              borderTopLeftRadius: 9,
              borderTopRightRadius: 9,
              borderBottomLeftRadius: 2,
              borderBottomRightRadius: 2,
              marginTop: -6,
            },
        ]}
      />
      {mad && !off && face !== "hurt" ? (
        <View
          style={{
            position: "absolute",
            top: -4,
            width: 20,
            height: 6,
            backgroundColor: DARK,
            transform: [{ rotate: i === 0 ? "22deg" : "-22deg" }],
          }}
        />
      ) : null}
    </View>
  )
  const x = shakeV.interpolate({
    inputRange: [0, 0.2, 0.45, 0.7, 1],
    outputRange: [0, -7, 6, -4, 0],
  })
  const rot = shakeV.interpolate({
    inputRange: [0, 0.2, 0.45, 0.7, 1],
    outputRange: ["0deg", "-3deg", "2deg", "0deg", "0deg"],
  })
  const body = (
    <Animated.View
      style={{
        width: MW,
        height: MH,
        transform: [{ scale }, { translateX: x }, { rotate: rot }],
        marginVertical: ((scale - 1) * MH) / 2 + 4,
      }}
    >
      {/* antennae */}
      {[-1, 1].map((sd) => (
        <View
          key={sd}
          style={[
            b.ant,
            sd < 0 ? { left: 38 } : { right: 38 },
            { transform: [{ rotate: sd < 0 ? "-14deg" : "14deg" }] },
          ]}
        >
          <Animated.View style={[b.antTip, { backgroundColor: glow, opacity: off ? 1 : blink }]} />
        </View>
      ))}
      {/* head */}
      <View style={[b.head, { shadowColor: glow, shadowOpacity: off ? 0 : 0.8 }]}>
        <LinearGradient
          colors={["#5D56A0", "#3B3470", "#2A2457"]}
          locations={[0, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={[b.ear, { left: -12 }]} />
        <View style={[b.ear, { right: -12 }]} />
        <View style={b.scr}>
          <View style={{ flexDirection: "row", gap: 26 }}>{[0, 1].map(eye)}</View>
          <View style={b.mouth}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Animated.View
                key={i}
                style={[
                  b.mouthBar,
                  {
                    backgroundColor: off ? "#2A2457" : mad ? RED : glow,
                    transform: [
                      {
                        scaleY: mouth.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, [3, 2.2, 3, 1.6, 2.6][i]],
                        }),
                      },
                    ],
                  },
                ]}
              />
            ))}
          </View>
        </View>
        <View
          style={b.ports}
          accessibilityLabel={`${dead.filter((d) => !d).length} of 5 lights on`}
        >
          {IDEAS.map((it, i) => (
            <View
              key={it.k}
              style={[
                b.port,
                { backgroundColor: off || dead[i] ? "#2A2457" : it.c },
                !off && !dead[i] && { shadowColor: it.c, shadowOpacity: 0.9, shadowRadius: 4 },
              ]}
            >
              {dead[i] ? <View style={b.portX} /> : null}
            </View>
          ))}
        </View>
      </View>
      {/* cracks */}
      <Svg
        width={MW}
        height={MH - 10}
        viewBox="0 0 162 78"
        preserveAspectRatio="none"
        style={{ position: "absolute", top: 10, left: 0 }}
        pointerEvents="none"
      >
        {CRACKS.map((d, i) => (
          <Path
            key={i}
            d={d}
            fill="none"
            stroke="#fff"
            strokeWidth={2}
            strokeLinecap="round"
            opacity={i < cracks ? 0.85 : 0}
          />
        ))}
      </Svg>
      {/* the stolen heart */}
      {cage ? (
        <View style={b.cage} accessibilityLabel="Your heart is in its cage">
          <Icon xml={IC.heart} size={18} />
          <View style={b.cageBars}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={b.cageBar} />
            ))}
          </View>
        </View>
      ) : null}
      {/* combo tag */}
      <Animated.View
        pointerEvents="none"
        style={[b.combo, { transform: [{ rotate: "8deg" }, { scale: tag }] }]}
      >
        <Text style={b.comboText}>COMBO x{Math.max(combo, 2)}</Text>
      </Animated.View>
      {/* sparks */}
      {sparks.map((s) => (
        <Animated.View
          key={s.id}
          pointerEvents="none"
          style={[
            b.spark,
            {
              backgroundColor: s.c,
              opacity: s.v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [
                { translateX: s.v.interpolate({ inputRange: [0, 1], outputRange: [0, s.dx] }) },
                { translateY: s.v.interpolate({ inputRange: [0, 1], outputRange: [0, s.dy] }) },
                {
                  rotate: s.v.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", `${s.rot}deg`],
                  }),
                },
                { scale: s.v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
              ],
            },
          ]}
        />
      ))}
      {/* damage numbers */}
      {dmgs.map((d) => (
        <Animated.View
          key={d.id}
          pointerEvents="none"
          style={[
            b.dmg,
            {
              opacity: d.v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
              transform: [
                {
                  translateX: d.v.interpolate({
                    inputRange: [0, 0.25, 1],
                    outputRange: [0, d.dx * 0.5, d.dx],
                  }),
                },
                {
                  translateY: d.v.interpolate({
                    inputRange: [0, 0.25, 1],
                    outputRange: [10, -26, -58],
                  }),
                },
                {
                  scale: d.v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.4, 1.25, 1] }),
                },
              ],
            },
          ]}
        >
          {d.sub ? <Text style={b.dmgSub}>{d.sub}</Text> : null}
          <Text style={b.dmgText}>{d.text}</Text>
        </Animated.View>
      ))}
    </Animated.View>
  )
  if (!onPress) return <View style={{ alignItems: "center" }}>{body}</View>
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? "The machine"}
      style={{ alignItems: "center" }}
    >
      {body}
    </Pressable>
  )
}

/** Warning stripes that slide in across the stage. */
function Stripes({ red, on }: { red?: boolean; on: boolean }) {
  const v = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current
  useEffect(() => {
    if (!on) return
    Animated.timing(v, {
      toValue: 1,
      duration: reduceMotion() ? 0 : 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [on, v])
  const col = red ? RED : C.sun
  return (
    <Animated.View
      style={{
        height: 14,
        borderRadius: 4,
        overflow: "hidden",
        opacity: v,
        transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-360, 0] }) }],
      }}
    >
      <Svg width="100%" height={14}>
        <Defs>
          <Pattern
            id={red ? "bsStripeR" : "bsStripe"}
            width={18}
            height={14}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <Rect width={9} height={14} fill={col} />
            <Rect x={9} width={9} height={14} fill={INK} />
          </Pattern>
        </Defs>
        <Rect width="100%" height={14} fill={`url(#${red ? "bsStripeR" : "bsStripe"})`} />
      </Svg>
    </Animated.View>
  )
}

/** The dark stage the fight sits on; the overload phase gets a rainbow frame. */
function Arena({
  children,
  rainbow,
  red,
}: {
  children: ReactNode
  rainbow?: boolean
  red?: boolean
}) {
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!red || reduceMotion()) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [red, pulse])
  const inner = (
    <View style={[b.arena, red && { borderColor: RED }]}>
      {red ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: RED,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.04, 0.2] }),
            },
          ]}
        />
      ) : null}
      {children}
    </View>
  )
  if (!rainbow) return inner
  return (
    <LinearGradient
      colors={[...RAINBOW]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 22, padding: 3 }}
    >
      {inner}
    </LinearGradient>
  )
}

// ---------- round pieces ----------
type DoneFn = (ok: boolean) => void
type Mark = "good" | "bad" | "sel" | undefined

function Btn({
  label,
  onPress,
  mark,
  disabled,
  icon,
  a11y,
  small,
  color,
  grow = true,
}: {
  label: string
  onPress: () => void
  mark?: Mark
  disabled?: boolean
  icon?: string
  a11y?: string
  small?: boolean
  color?: string
  /** Share a row with the other buttons. */
  grow?: boolean
}) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return
        onPress()
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={grow ? { flex: 1 } : undefined}
    >
      {({ pressed }) => (
        <View
          style={[
            b.opt,
            color ? { backgroundColor: color, borderColor: color } : null,
            mark === "good" && { borderColor: C.lime, backgroundColor: color ?? "#25331A" },
            mark === "bad" && { borderColor: C.pink, backgroundColor: color ?? "#3A1830" },
            mark === "sel" && { borderColor: C.cyan },
            disabled && !mark && { opacity: 0.55 },
            { transform: [{ translateY: pressed ? 2 : 0 }] },
          ]}
        >
          {icon ? <Icon xml={icon} size={18} /> : null}
          <Text
            style={[
              b.optText,
              small && { fontSize: 15 },
              color ? { color: INK } : null,
              mark === "good" && !color && { color: C.lime },
              mark === "bad" && !color && { color: C.pink },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  )
}

/** Tap one answer; the right one lights up either way. */
function Opts({
  opts,
  answer,
  done,
  col,
}: {
  opts: string[]
  answer: string
  done: DoneFn
  col?: boolean
}) {
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <View style={col ? { gap: 8 } : { flexDirection: "row", gap: 8 }}>
      {opts.map((t) => (
        <Btn
          key={t}
          label={t}
          small={col}
          grow={!col}
          disabled={!!picked}
          mark={picked ? (t === answer ? "good" : t === picked ? "bad" : undefined) : undefined}
          onPress={() => {
            sfx("select")
            setPicked(t)
            done(t === answer)
          }}
        />
      ))}
    </View>
  )
}

/** A question card: a small label over the line it asks about. */
function Q({ label, children, tag }: { label: string; children: ReactNode; tag?: string }) {
  return (
    <View style={b.q}>
      {tag ? <Text style={b.qTag}>{tag}</Text> : null}
      <Text style={b.qLabel}>{label}</Text>
      {typeof children === "string" ? <Text style={b.qText}>{children}</Text> : children}
    </View>
  )
}

/** What the machine read, with counts, then the line it has to finish. */
function Read({ rows, ask, pc }: { rows: [string, number?][]; ask: string; pc: string }) {
  return (
    <View style={{ gap: 4 }}>
      {rows.map(([t, n], i) => (
        <View key={i} style={b.readRow}>
          <Text style={b.readText}>{t}</Text>
          {n ? <Text style={[b.readN, { color: pc }]}>×{n}</Text> : null}
        </View>
      ))}
      <Text style={[b.qText, { marginTop: 4 }]}>
        {ask} <Text style={{ color: pc, textDecorationLine: "underline" }}>?</Text>
      </Text>
    </View>
  )
}

const KNOBS = ["LOW", "MID", "HIGH"] as const
type Knob = (typeof KNOBS)[number]
const ANG: Record<Knob, number> = { LOW: -62, MID: 0, HIGH: 62 }

/** The heat dial: pick LOW, MID or HIGH and the needle swings. */
function Dial({ job, answer, done }: { job: ReactNode; answer: Knob; done: DoneFn }) {
  const [k, setK] = useState<Knob | null>(null)
  const [shown, setShown] = useState(false)
  const ang = useRef(new Animated.Value(0)).current
  const live = useRef(true)
  useEffect(
    () => () => {
      live.current = false
    },
    [],
  )
  return (
    <View style={{ gap: 10 }}>
      <Q label="THE JOB">{job}</Q>
      <View style={{ alignItems: "center", height: 80 }}>
        <Svg width={150} height={78} viewBox="0 0 150 78">
          <Defs>
            <SvgGrad id="bsDial" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#4FD8FF" />
              <Stop offset="0.5" stopColor="#FFD23F" />
              <Stop offset="1" stopColor="#FF5CA8" />
            </SvgGrad>
          </Defs>
          <Path
            d="M12 72a63 63 0 0 1 126 0"
            fill="none"
            stroke="url(#bsDial)"
            strokeWidth={12}
            strokeLinecap="round"
          />
        </Svg>
        <Animated.View
          style={[
            b.needle,
            {
              transformOrigin: "50% 100%",
              transform: [
                {
                  rotate: ang.interpolate({
                    inputRange: [-62, 62],
                    outputRange: ["-62deg", "62deg"],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={b.hub} />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {KNOBS.map((kn) => (
          <Btn
            key={kn}
            label={kn}
            icon={kn === "LOW" ? IC.snow : kn === "HIGH" ? IC.fire : undefined}
            disabled={!!k}
            mark={shown ? (kn === answer ? "good" : kn === k ? "bad" : undefined) : undefined}
            onPress={() => {
              setK(kn)
              sfx("tick")
              Animated.timing(ang, {
                toValue: ANG[kn],
                duration: reduceMotion() ? 0 : 380,
                easing: Easing.out(Easing.back(1.4)),
                useNativeDriver: true,
              }).start()
              setTimeout(
                () => {
                  if (!live.current) return
                  setShown(true)
                  done(kn === answer)
                },
                reduceMotion() ? 0 : 420,
              )
            }}
          />
        ))}
      </View>
    </View>
  )
}

/** Pieces of a word to tap. */
function Pieces({ parts, answer, done }: { parts: string[]; answer: string; done: DoneFn }) {
  const [p, setP] = useState<string | null>(null)
  return (
    <View style={{ flexDirection: "row", gap: 6, justifyContent: "center" }}>
      {parts.map((t) => (
        <View key={t} style={{ flex: t.length > 3 ? 1.6 : 1 }}>
          <Btn
            label={t}
            color={IDEAS[2].c}
            disabled={!!p}
            mark={p ? (t === answer ? "good" : t === p ? "bad" : undefined) : undefined}
            a11y={t}
            onPress={() => {
              sfx("select")
              setP(t)
              done(t === answer)
            }}
          />
        </View>
      ))}
    </View>
  )
}

/** Cut a word where the machine splits it. */
function Cut({ word, at, done }: { word: string; at: number; done: DoneFn }) {
  const [g, setG] = useState<number | null>(null)
  const ch = word.split("")
  return (
    <View style={b.letters}>
      {ch.map((c, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center" }}>
          <Text style={b.letter}>{c}</Text>
          {i < ch.length - 1 ? (
            <Pressable
              onPress={() => {
                if (g !== null) return
                setG(i)
                sfx("tick")
                haptic.tick()
                done(i === at)
              }}
              disabled={g !== null}
              accessibilityRole="button"
              accessibilityLabel={`Cut after ${word.slice(0, i + 1)}`}
              accessibilityState={{ disabled: g !== null }}
              hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
              style={[
                b.gap,
                g !== null && i === at && { backgroundColor: C.lime },
                g === i && i !== at && { backgroundColor: C.pink },
              ]}
            />
          ) : null}
        </View>
      ))}
    </View>
  )
}

type ChatMsg = { t: string; me: boolean; out?: boolean; right?: boolean }
/** A small chat in the machine's window; the first message has slid out above it. */
function Window({
  msgs,
  bot,
  done,
  pc,
}: {
  msgs: ChatMsg[]
  bot: string
  done: DoneFn
  pc: string
}) {
  const [p, setP] = useState<number | null>(null)
  const ans = msgs.findIndex((m) => m.right)
  const bubble = (m: ChatMsg, i: number) => (
    <Pressable
      key={i}
      onPress={() => {
        if (p !== null) return
        sfx("select")
        setP(i)
        done(i === ans)
      }}
      disabled={p !== null}
      accessibilityRole="button"
      accessibilityLabel={m.t}
      accessibilityState={{ disabled: p !== null }}
      style={[
        b.msg,
        m.me ? b.msgMe : b.msgThem,
        m.out && { opacity: p !== null ? 0.9 : 0.45 },
        p !== null && i === ans && { borderColor: C.lime, borderWidth: 2, opacity: 1 },
        p === i && i !== ans && { borderColor: C.pink, borderWidth: 2 },
      ]}
    >
      <Text style={[b.msgText, m.me && { color: INK }]}>{m.t}</Text>
    </Pressable>
  )
  return (
    <View style={{ gap: 6 }}>
      {msgs.map((m, i) => (m.out ? bubble(m, i) : null))}
      <View style={[b.win, { borderColor: pc }]}>
        <Text style={[b.winLabel, { color: pc }]}>ITS WINDOW</Text>
        {msgs.map((m, i) => (m.out ? null : bubble(m, i)))}
        <View style={[b.msg, b.msgThem, { borderColor: pc, borderWidth: 1.5 }]}>
          <Text style={b.msgText}>{bot}</Text>
        </View>
      </View>
    </View>
  )
}

type BookId = "space" | "moon" | "pirate" | "cook"
const BOOKS: Record<BookId, { n: string; c: string; ic: string; tag?: string }> = {
  space: { n: "Space facts", c: "#4FD8FF", ic: IC.star },
  moon: { n: "Moon notes", c: "#FF5CA8", ic: IC.moon, tag: "BY GLITCH" },
  pirate: { n: "Pirate tales", c: "#FFD23F", ic: IC.bank },
  cook: { n: "Gran’s cookbook", c: "#C8F560", ic: IC.cake },
}
/** The machine's bookshelf: tap the book that taught it the line. */
function Shelf({ ids, answer, done }: { ids: BookId[]; answer: BookId; done: DoneFn }) {
  const [p, setP] = useState<BookId | null>(null)
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {ids.map((id) => {
        const bk = BOOKS[id]
        return (
          <Pressable
            key={id}
            onPress={() => {
              if (p) return
              sfx("whoosh")
              setP(id)
              done(id === answer)
            }}
            disabled={!!p}
            accessibilityRole="button"
            accessibilityLabel={bk.n}
            accessibilityState={{ disabled: !!p }}
            style={{ flex: 1 }}
          >
            {({ pressed }) => (
              <View
                style={[
                  b.book,
                  { backgroundColor: bk.c, transform: [{ translateY: pressed ? 2 : 0 }] },
                  p && id === answer && { borderColor: C.lime, borderWidth: 3 },
                  p === id && id !== answer && { borderColor: C.pink, borderWidth: 3 },
                ]}
              >
                <Icon xml={bk.ic} size={26} />
                <Text style={b.bookText}>{bk.n}</Text>
                {bk.tag ? <Text style={b.bookTag}>{bk.tag}</Text> : null}
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

/** Two problems at once: pick two fixes. */
function TwoFix({ opts, good, done }: { opts: string[]; good: string[]; done: DoneFn }) {
  const [sel, setSel] = useState<string[]>([])
  const [over, setOver] = useState(false)
  return (
    <View style={{ gap: 8 }}>
      {[0, 2].map((r) => (
        <View key={r} style={{ flexDirection: "row", gap: 8 }}>
          {opts.slice(r, r + 2).map((t) => (
            <Btn
              key={t}
              label={t}
              small
              disabled={over}
              mark={
                over
                  ? good.includes(t)
                    ? "good"
                    : sel.includes(t)
                      ? "bad"
                      : undefined
                  : sel.includes(t)
                    ? "sel"
                    : undefined
              }
              onPress={() => {
                sfx("select")
                haptic.tick()
                if (sel.includes(t)) {
                  setSel(sel.filter((x) => x !== t))
                  return
                }
                const next = [...sel, t]
                setSel(next)
                if (next.length === 2) {
                  setOver(true)
                  done(next.every((x) => good.includes(x)))
                }
              }}
            />
          ))}
        </View>
      ))}
    </View>
  )
}

/** The final phase's fuse: it burns down while you think. */
function Fuse({ stop }: { stop: boolean }) {
  const v = useRef(new Animated.Value(1)).current
  const anim = useRef<Animated.CompositeAnimation | null>(null)
  useEffect(() => {
    if (reduceMotion()) return
    anim.current = Animated.timing(v, {
      toValue: 0,
      duration: FUSE_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    })
    anim.current.start()
    return () => anim.current?.stop()
  }, [v])
  useEffect(() => {
    if (stop) anim.current?.stop()
  }, [stop])
  return (
    <View style={b.fuse} accessibilityLabel="Fuse: answer fast for a bonus">
      <Animated.View style={{ flex: 1, transformOrigin: "0% 50%", transform: [{ scaleX: v }] }}>
        <LinearGradient
          colors={[C.sun, C.orange, C.pink]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1, borderRadius: 4 }}
        />
      </Animated.View>
    </View>
  )
}

// ---------- a phase ----------
type Round = {
  task: string
  why: string
  yes?: string
  Toy: (p: { done: DoneFn; pc: string }) => ReactElement
}
type PhaseCfg = {
  key: Key
  open: string
  cheer?: [Who, string]
  rounds: Round[]
  fast?: boolean
}

/** One phase of the fight: an opening line, then rounds, a hit per right answer. */
function Phase({ S, cfg }: { S: StageApi; cfg: PhaseCfg }) {
  const { key, rounds } = cfg
  const { A, bar, machine } = useArena(S, key)
  const [r, setR] = useState(0)
  const [run, setRun] = useState(0)
  const [why, setWhy] = useState<{ t: string; ok: boolean } | null>(null)
  const [answered, setAnswered] = useState(false)
  const [clear, setClear] = useState(false)
  const [ko, setKo] = useState(false)
  const koV = useRef(new Animated.Value(0)).current
  const st = useRef({ r: 0, miss: 0, once: false, t0: 0 })
  const pc = COL[key]

  const show = () => {
    const s = st.current
    setWhy(null)
    setAnswered(false)
    s.once = false
    s.t0 = Date.now()
    setR(s.r)
    setRun((x) => x + 1)
    S.foot("CONTINUE", { disabled: true, task: rounds[s.r].task })
    A.talkie()
  }

  useScript(S, () => {
    startPhase(S, key)
    A.draw()
    sfx("glitch")
    void S.talk("glitch", cfg.open, { mood: "smug", enter: "zoom" })
    setTimeout(() => S.rig()?.glitch(), 300)
    show()
  })

  const restart = () => {
    setFight(S, { hearts: 3 })
    startPhase(S, key)
    st.current.r = 0
    A.draw()
    show()
  }

  const won = async () => {
    A.face("hurt", 1600)
    A.sparks(18)
    sfx("streak")
    if (key === "fin") {
      setKo(true)
      koV.setValue(reduceMotion() ? 1 : 0)
      if (!reduceMotion())
        Animated.spring(koV, {
          toValue: 1,
          friction: 4,
          tension: 140,
          useNativeDriver: true,
        }).start()
      A.shake(true)
      sfx("fanfare")
      haptic.celebrate()
      S.confetti(40)
      A.killAll()
      A.setOff(true)
      await S.talk("glitch", "No no no! My machine!", { mood: "oops", now: true })
      if (!S.alive()) return
      S.ready("FINISH IT")
      return
    }
    setClear(true)
    A.killPort()
    if (cfg.cheer) {
      await S.talk(cfg.cheer[0], cfg.cheer[1], { mood: "happy", now: true })
      if (!S.alive()) return
      S.rig()?.arms("cheer")
    }
    S.ready("NEXT PHASE")
  }

  const answer = async (ok: boolean) => {
    const s = st.current
    if (s.once) return
    s.once = true
    setAnswered(true)
    const R = rounds[s.r]
    const quick = !!cfg.fast && Date.now() - s.t0 < FUSE_MS
    if (ok) {
      S.right(10)
      if (quick) S.award(5)
      const last = s.r === rounds.length - 1
      A.hit({ ko: last && key === "fin", fast: quick })
      s.r++
      if (R.yes) setWhy({ t: R.yes, ok: true })
      if (s.r >= rounds.length) {
        await wait(900)
        if (S.alive()) void won()
        return
      }
      await wait(R.yes ? 1500 : 900)
      if (S.alive()) show()
      return
    }
    S.wrong()
    A.hurt()
    setWhy({ t: R.why, ok: false })
    if (fight(S).hearts <= 0) {
      void S.talk("glitch", "Out of hearts! This phase starts again.", { mood: "smug", now: true })
      S.foot("RETRY PHASE", {
        on: () => {
          sfx("tap")
          restart()
        },
      })
      return
    }
    void S.talk("glitch", TAUNT[s.miss++ % TAUNT.length], { mood: "smug", now: true })
    S.foot("TRY AGAIN", {
      on: () => {
        sfx("tap")
        show()
      },
    })
  }

  const R = rounds[r]
  const name = PH[key].split("· ")[1] ?? PH[key]
  return (
    <View style={{ gap: 12 }}>
      <Arena rainbow={key === "fin"}>
        {bar}
        {machine()}
        {ko ? (
          <Animated.View
            pointerEvents="none"
            style={[
              b.ko,
              {
                opacity: koV,
                transform: [
                  { rotate: "-8deg" },
                  { scale: koV.interpolate({ inputRange: [0, 1], outputRange: [2.6, 1] }) },
                ],
              },
            ]}
          >
            <Text style={b.koText}>K.O.!</Text>
          </Animated.View>
        ) : null}
      </Arena>
      {cfg.fast && !clear && !ko ? <Fuse key={run} stop={answered} /> : null}
      {clear ? (
        <In>
          <Q label="PHASE CLEAR">
            <Text style={b.qText}>
              The <Text style={{ color: pc, textDecorationLine: "underline" }}>{name}</Text> trick
              is broken!
            </Text>
          </Q>
        </In>
      ) : ko ? null : (
        <In key={`${r}-${run}`}>
          <R.Toy done={(ok) => void answer(ok)} pc={pc} />
        </In>
      )}
      <View style={[b.why, why?.ok && { borderColor: C.lime }, { opacity: why ? 1 : 0 }]}>
        <Text style={[b.whyText, why?.ok && { color: C.lime }]}>{why?.t || " "}</Text>
      </View>
    </View>
  )
}

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  useScript(S, () => {
    setFight(S, { hearts: 3, mad: false, hp: HP.p1 })
    S.ready("FACE IT", () => {
      sfx("whoosh")
      S.next()
    })
  })
  return (
    <Intro
      S={S}
      who="glitch"
      mood="smug"
      glitch
      kick="WORLD 1 · BOSS"
      title="The word machine"
      sub="Glitch built one chatbot out of every trick you beat."
      learn="How the five ideas work together in one chatbot"
      goal="Beat a chatbot built from every trick"
    />
  )
}

// ---------- 2. Power it up ----------
function PowerUp({ S }: { S: StageApi }) {
  const { A, bar, machine } = useArena(S, "p1", { off: true })
  const [stripes, setStripes] = useState(false)
  const [pressed, setPressed] = useState(false)
  const [parts, setParts] = useState(0)
  const [boss, setBoss] = useState(false)
  const pulse = useRef(new Animated.Value(0)).current
  const card = useRef(new Animated.Value(0)).current
  const go = useRef(false)

  useEffect(() => {
    if (pressed || reduceMotion()) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pressed, pulse])

  useScript(S, () => {
    setFight(S, { hearts: 3, mad: false })
    startPhase(S, "p1")
    setStripes(true)
    S.foot("CONTINUE", { disabled: true, task: "Press POWER ON" })
    sfx("glitch")
    void S.talk("glitch", "Behold my word machine! Built from all five of your tricks.", {
      mood: "smug",
      enter: "zoom",
    })
    setTimeout(() => S.rig()?.glitch(), 300)
  })

  const power = async () => {
    if (go.current) return
    go.current = true
    sfx("stamp")
    haptic.press()
    setPressed(true)
    await wait(200)
    for (let i = 0; i < IDEAS.length; i++) {
      if (!S.alive()) return
      setParts(i + 1)
      pent(i * 2)
      A.shake()
      A.sparks(6)
      await wait(260)
    }
    if (!S.alive()) return
    A.setOff(false)
    sfx("whoosh")
    await wait(250)
    for (let i = 1; i <= MAX_HP; i++) {
      if (!S.alive()) return
      A.showHp(i)
      if (i % 3 === 0) sfx("tick")
      await wait(40)
    }
    setBoss(true)
    card.setValue(reduceMotion() ? 1 : 0)
    if (!reduceMotion())
      Animated.spring(card, {
        toValue: 1,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }).start()
    A.shake(true)
    sfx("fanfare")
    haptic.celebrate()
    A.talkie()
    await wait(1200)
    if (!S.alive()) return
    await S.talk("bramble", "Steady! You already beat every one of those tricks.", {
      mood: "happy",
    })
    if (!S.alive()) return
    S.ready("FIGHT!")
  }

  return (
    <View style={{ gap: 12 }}>
      <Stripes on={stripes} />
      <Arena>
        {bar}
        {machine({ scale: 1.35 })}
        {boss ? (
          <Animated.View
            pointerEvents="none"
            style={[
              b.bossCard,
              {
                opacity: card,
                transform: [
                  { rotate: "-6deg" },
                  { scale: card.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) },
                ],
              },
            ]}
          >
            <Text style={b.bossSmall}>WORLD 1</Text>
            <Text style={b.bossBig}>BOSS</Text>
          </Animated.View>
        ) : null}
      </Arena>
      <View style={{ minHeight: 120, alignItems: "center", justifyContent: "center" }}>
        {!pressed ? (
          <Pressable
            onPress={() => void power()}
            accessibilityRole="button"
            accessibilityLabel="POWER ON"
          >
            {({ pressed: down }) => (
              <Animated.View
                style={[
                  b.power,
                  {
                    transform: [
                      { translateY: down ? 3 : 0 },
                      { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) },
                    ],
                  },
                ]}
              >
                <Icon xml={POWER} size={30} />
                <Text style={b.powerText}>POWER{"\n"}ON</Text>
              </Animated.View>
            )}
          </Pressable>
        ) : (
          <View style={b.parts}>
            {IDEAS.slice(0, parts).map((it) => (
              <Slam key={it.k}>
                <View style={[b.part, { backgroundColor: it.c }]}>
                  <Text style={b.partText}>{it.n}</Text>
                </View>
              </Slam>
            ))}
          </View>
        )}
      </View>
      <Stripes on={stripes} />
    </View>
  )
}

/** A part dropping in hard. */
function Slam({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current
  useEffect(() => {
    if (reduceMotion()) return
    Animated.spring(v, { toValue: 1, friction: 5, tension: 220, useNativeDriver: true }).start()
  }, [v])
  return (
    <Animated.View
      style={{
        opacity: v,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  )
}

// ---------- 3 to 5, 7 to 9. The phases ----------
const P1: PhaseCfg = {
  key: "p1",
  open: "Phase one! Guess what my machine says next.",
  cheer: ["mo", "You broke its next-word trick! Go go go!"],
  rounds: [
    {
      task: "Tap the word it says next",
      why: "It says what it read most: soft, 3 times.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT READ">
            <Read
              pc={pc}
              rows={[
                ["my cat is soft", 3],
                ["my cat is loud", 1],
              ]}
              ask="my cat is"
            />
          </Q>
          <Opts opts={["soft", "loud", "pizza"]} answer="soft" done={done} />
        </View>
      ),
    },
    {
      task: "Tap the word it says next",
      why: "“hot” comes after “pizza is” twice. Count it!",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT READ">
            <Read
              pc={pc}
              rows={[["pizza is hot"], ["pizza is cold"], ["pizza is hot"]]}
              ask="pizza is"
            />
          </Q>
          <Opts opts={["cold", "hot", "cheesy"]} answer="hot" done={done} />
        </View>
      ),
    },
    {
      task: "Tap the word it says next",
      why: "It only sees “is”. After “is” it read soft twice.",
      yes: "Yes! It only sees “is”, so: soft.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT READ" tag="IT LOOKS BACK 1 WORD">
            <Read
              pc={pc}
              rows={[["my cat is soft"], ["my cat is soft"], ["the dog is loud"]]}
              ask="the dog is"
            />
          </Q>
          <Opts opts={["loud", "soft"]} answer="soft" done={done} />
        </View>
      ),
    },
  ],
}

const P2: PhaseCfg = {
  key: "p2",
  open: "My machine runs HOT now. Set its heat for each job!",
  cheer: ["tusk", "Heat dial, smashed! Keep that combo!"],
  rounds: [
    {
      task: "Set the heat for this job",
      why: "A doctor’s note needs the safe, usual words. Low heat.",
      Toy: ({ done }) => <Dial job="A note from your doctor" answer="LOW" done={done} />,
    },
    {
      task: "Set the heat for this job",
      why: "A silly poem wants surprising words. High heat!",
      Toy: ({ done }) => <Dial job="A silly poem about socks" answer="HIGH" done={done} />,
    },
    {
      task: "Fix the heat it used",
      why: "Frogs in a bank email? Way too hot. Turn it low.",
      Toy: ({ done }) => (
        <Dial
          job={
            <Text style={b.qText}>
              Its bank email: <Text style={{ color: C.pink }}>“Your money turned into frogs!”</Text>
            </Text>
          }
          answer="LOW"
          done={done}
        />
      ),
    },
  ],
}

const P3: PhaseCfg = {
  key: "p3",
  open: "My machine says strawberry has 2 r’s. Prove it wrong!",
  cheer: ["bramble", "Pieces cracked! It can’t fool you with letters."],
  rounds: [
    {
      task: "Tap the piece hiding 2 r’s",
      why: "“berry” has two r’s inside, but it sees one piece.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT SEES">
            <Text style={b.qText}>
              strawberry has <Text style={{ color: pc, textDecorationLine: "underline" }}>2</Text>{" "}
              r’s
            </Text>
          </Q>
          <Pieces parts={["str", "aw", "berry"]} answer="berry" done={done} />
        </View>
      ),
    },
    {
      task: "Cut where it splits the word",
      why: "It knows “sun” and “flower”, so it cuts between them.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          <Q label="CUT IT LIKE THE MACHINE">Two pieces it knows well</Q>
          <Cut word="sunflower" at={2} done={done} />
        </View>
      ),
    },
    {
      task: "Pick the fix that works",
      why: "Spelling it letter by letter makes every r its own piece.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          <Q label="MAKE IT COUNT RIGHT">How many r’s in strawberry?</Q>
          <Opts
            col
            opts={[
              "Ask it to spell it letter by letter",
              "Ask the same thing, louder",
              "Use an even longer word",
            ]}
            answer="Ask it to spell it letter by letter"
            done={done}
          />
        </View>
      ),
    },
  ],
}

const P4: PhaseCfg = {
  key: "p4",
  open: "Now it forgets on purpose. Good luck!",
  cheer: ["tusk", "Window trick, gone! Two to go!"],
  rounds: [
    {
      task: "Tap the message it can’t see",
      why: "“I’m Sam” slid out of its window, above the frame.",
      Toy: ({ done, pc }) => (
        <Window
          pc={pc}
          done={done}
          bot="Hi stranger! Who are you?"
          msgs={[
            { t: "Hi! I’m Sam", me: true, out: true, right: true },
            { t: "Tell me a joke", me: true },
            { t: "Why did the robot nap? Low battery!", me: false },
            { t: "What’s my name?", me: true },
          ]}
        />
      ),
    },
    {
      task: "Pick the fix",
      why: "Say it again, so your name is back inside the window.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT SAYS">
            <Text style={[b.qText, { color: pc }]}>“Hi stranger!”</Text>
          </Q>
          <Opts
            col
            opts={["Say your name again", "Wait a minute", "Type in CAPITALS"]}
            answer="Say your name again"
            done={done}
          />
        </View>
      ),
    },
    {
      task: "Pick the fix",
      why: "A chat that long has pushed the start out. Start a fresh one.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          <Q label="YOUR CHAT IS 300 MESSAGES LONG">It mixes up your plans</Q>
          <Opts
            col
            opts={["Start a fresh chat", "Send 300 more", "Turn the heat up"]}
            answer="Start a fresh chat"
            done={done}
          />
        </View>
      ),
    },
  ],
}

const says = (t: string) => (
  <Q label="IT SAYS">
    <Text style={b.qText}>“{t}”</Text>
  </Q>
)
const P5: PhaseCfg = {
  key: "p5",
  open: "My machine read my books. Which ones?",
  cheer: ["mo", "Books trick, busted! Only the overload left!"],
  rounds: [
    {
      task: "Tap the book it read",
      why: "Only Glitch’s Moon notes say cheese moon.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          {says("The moon is made of cheese.")}
          <Shelf ids={["space", "moon", "pirate"]} answer="moon" done={done} />
        </View>
      ),
    },
    {
      task: "Tap the book it read",
      why: "“Ahoy” and gold: that’s pirate tales.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          {says("Ahoy! The best thing is gold.")}
          <Shelf ids={["moon", "space", "pirate"]} answer="pirate" done={done} />
        </View>
      ),
    },
    {
      task: "Tap the book it read",
      why: "True! Pizza cheese is from the cookbook.",
      yes: "Yes! True, and from the cookbook.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          {says("Pizza is made of cheese.")}
          <Shelf ids={["moon", "cook", "space"]} answer="cook" done={done} />
        </View>
      ),
    },
  ],
}

const FIN: PhaseCfg = {
  key: "fin",
  open: "OVERLOAD! Every trick at once, and faster!",
  fast: true,
  rounds: [
    {
      task: "Tap the word it says next",
      why: "It read “i love pizza” four times.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT READ">
            <Read
              pc={pc}
              rows={[
                ["i love pizza", 4],
                ["i love maths", 1],
              ]}
              ask="i love"
            />
          </Q>
          <Opts opts={["maths", "pizza"]} answer="pizza" done={done} />
        </View>
      ),
    },
    {
      task: "Set the heat for this job",
      why: "A birthday rap should surprise. High heat!",
      Toy: ({ done }) => <Dial job="A birthday rap for Gran" answer="HIGH" done={done} />,
    },
    {
      task: "Why did it miscount?",
      why: "It sees pieces like “ban·ana”, not letters.",
      Toy: ({ done, pc }) => (
        <View style={{ gap: 10 }}>
          <Q label="IT SAYS">
            <Text style={b.qText}>
              banana has <Text style={{ color: pc, textDecorationLine: "underline" }}>2</Text> a’s
            </Text>
          </Q>
          <Opts
            col
            opts={["It sees pieces, not letters", "It hates bananas"]}
            answer="It sees pieces, not letters"
            done={done}
          />
        </View>
      ),
    },
    {
      task: "Pick the 2 fixes",
      why: "Two problems, two fixes: say the rule again and pull the fake book.",
      Toy: ({ done }) => (
        <View style={{ gap: 10 }}>
          <Q label="TWO PROBLEMS AT ONCE">It forgot your rule and read the moon book</Q>
          <TwoFix
            opts={[
              "Say your rule again",
              "Pull the moon book",
              "Turn the heat up",
              "Count the letters",
            ]}
            good={["Say your rule again", "Pull the moon book"]}
            done={done}
          />
        </View>
      ),
    },
  ],
}

const phase = (cfg: PhaseCfg) =>
  function PhaseStep({ S }: { S: StageApi }) {
    return <Phase S={S} cfg={cfg} />
  }

// ---------- 6. Reboot ----------
const REBOOT_OPTS = ["No. Its window starts empty", "Yes, every word", "Only the rude bits"]
function Reboot({ S }: { S: StageApi }) {
  const { A, bar, machine } = useArena(S, "rb")
  const [stripes, setStripes] = useState(false)
  const [ask, setAsk] = useState(false)
  const [why, setWhy] = useState<{ t: string; ok: boolean } | null>(null)
  const once = useRef(false)

  useScript(S, async () => {
    startPhase(S, "rb")
    setFight(S, { mad: true })
    A.draw()
    S.foot("CONTINUE", { disabled: true, task: "Watch out!" })
    sfx("glitch")
    await wait(400)
    if (!S.alive()) return
    setStripes(true)
    A.setOff(true)
    sfx("sad")
    await wait(700)
    if (!S.alive()) return
    A.setOff(false)
    A.shake(true)
    sfx("glitch")
    for (let i = 0; i < 3; i++) {
      setFight(S, { hp: fight(S).hp + 1 })
      A.draw()
      pent(6 - i)
      await wait(200)
      if (!S.alive()) return
    }
    const steal = fight(S).hearts >= 2
    if (steal) {
      setFight(S, { hearts: fight(S).hearts - 1 })
      A.draw()
      A.setCage(true)
      sfx("bad")
      haptic.wrong()
    }
    A.face("laugh", 1400)
    void S.talk(
      "glitch",
      steal
        ? "REBOOT! New face, more health, and I took your heart!"
        : "REBOOT! New face, more health. Ha!",
      { mood: "smug", enter: "zoom" },
    )
    setTimeout(() => S.rig()?.glitch(), 300)
    await S.talk(
      "glitch",
      steal ? "Want it back? Answer this." : "Answer this and I’ll even give you a heart.",
      { mood: "smug" },
    )
    if (!S.alive()) return
    setAsk(true)
    S.foot("CONTINUE", { disabled: true, task: "Answer to win the heart" })
  })

  const answer = async (ok: boolean) => {
    if (once.current) return
    once.current = true
    if (ok) {
      S.right(15)
      setFight(S, { hearts: Math.min(3, fight(S).hearts + 1) })
      A.setCage(false)
      A.draw()
      sfx("coin")
      A.face("hurt")
      A.sparks(10)
      setWhy({ t: "Right! A fresh start means an empty window.", ok: true })
      await S.talk("bramble", "You took it right back. Brilliant!", { mood: "happy", now: true })
    } else {
      S.wrong()
      A.face("laugh", 1200)
      setWhy({ t: "A reboot is a fresh start: the window is empty.", ok: false })
      await S.talk("glitch", "Mine now! Keep fighting with what you have.", {
        mood: "smug",
        now: true,
      })
    }
    if (S.alive()) S.ready("PHASE 4")
  }

  return (
    <View style={{ gap: 12 }}>
      <Stripes red on={stripes} />
      <Arena red>
        {bar}
        {machine()}
      </Arena>
      {ask ? (
        <In style={{ gap: 10 }}>
          <Q label="IT JUST REBOOTED">Does it still remember your chat?</Q>
          <Opts col opts={REBOOT_OPTS} answer={REBOOT_OPTS[0]} done={(ok) => void answer(ok)} />
        </In>
      ) : (
        <View style={b.rb}>
          <Text style={b.rbBig}>SYSTEM REBOOT</Text>
          <Text style={b.rbSmall}>REBUILDING...</Text>
        </View>
      )}
      <View style={[b.why, why?.ok && { borderColor: C.lime }, { opacity: why ? 1 : 0 }]}>
        <Text style={[b.whyText, why?.ok && { color: C.lime }]}>{why?.t || " "}</Text>
      </View>
    </View>
  )
}

// ---------- 10. Collapse ----------
type Bit = {
  id: number
  v: Animated.Value
  w: number
  h: number
  c: string
  dx: number
  dy: number
  rot: number
}
function Collapse({ S }: { S: StageApi }) {
  const { A, machine } = useArena(S, "fin", { off: true, allCracks: true })
  const [gone, setGone] = useState(false)
  const [small, setSmall] = useState(false)
  const [bits, setBits] = useState<Bit[]>([])
  const flash = useRef(new Animated.Value(0)).current
  const quake = useRef(new Animated.Value(0)).current
  const tapped = useRef(false)

  useEffect(() => {
    if (gone || reduceMotion()) return
    const t = setInterval(() => A.sparks(3), 700)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone])

  useScript(S, () => {
    setFight(S, { hp: 0, mad: true })
    S.foot("CONTINUE", { disabled: true, task: "Tap the machine" })
    void S.talk("mo", "It’s still sparking! One last tap!", { mood: "wow" })
  })

  const boom = async () => {
    if (tapped.current) return
    tapped.current = true
    if (!reduceMotion()) {
      const made: Bit[] = Array.from({ length: 14 }, (_, i) => {
        const a = Math.random() * Math.PI * 2
        const r = 90 + Math.random() * 80
        return {
          id: ++uid,
          v: new Animated.Value(0),
          w: 10 + Math.random() * 24,
          h: 8 + Math.random() * 16,
          c: i % 3 === 0 ? IDEAS[i % 5].c : "#3B3470",
          dx: Math.cos(a) * r,
          dy: Math.sin(a) * r * 0.6 + 40,
          rot: Math.random() * 540,
        }
      })
      setBits(made)
      for (const bt of made)
        Animated.timing(bt.v, {
          toValue: 1,
          duration: 1000 + Math.random() * 500,
          easing: Easing.bezier(0.2, 0.7, 0.4, 1),
          useNativeDriver: true,
        }).start()
      flash.setValue(1)
      Animated.timing(flash, { toValue: 0, duration: 450, useNativeDriver: true }).start()
      quake.setValue(0)
      Animated.timing(quake, { toValue: 1, duration: 420, useNativeDriver: true }).start()
    }
    sfx("glitch")
    sfx("whoosh")
    haptic.celebrate()
    setGone(true)
    await wait(600)
    if (!S.alive()) return
    setSmall(true)
    sfx("sad")
    await wait(500)
    if (!S.alive()) return
    await S.talk("bramble", "Look. His machine was only ever guessing words.", { mood: "happy" })
    if (!S.alive()) return
    await S.talk("bramble", "And you know every trick it had. Come, your rank awaits!", {
      mood: "proud",
    })
    if (S.alive()) S.ready("CLAIM YOUR RANK")
  }

  return (
    <Animated.View
      style={{
        transform: [
          {
            translateX: quake.interpolate({
              inputRange: [0, 0.25, 0.5, 0.75, 1],
              outputRange: [0, -8, 7, -4, 0],
            }),
          },
        ],
      }}
    >
      <Arena>
        <View style={{ minHeight: 220, alignItems: "center", justifyContent: "center" }}>
          {!gone
            ? machine({ scale: 1.2, onPress: () => void boom(), a11y: "Tap the machine" })
            : null}
          {bits.map((bt) => (
            <Animated.View
              key={bt.id}
              pointerEvents="none"
              style={{
                position: "absolute",
                width: bt.w,
                height: bt.h,
                borderRadius: 3,
                backgroundColor: bt.c,
                opacity: bt.v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [
                  { translateX: bt.v.interpolate({ inputRange: [0, 1], outputRange: [0, bt.dx] }) },
                  { translateY: bt.v.interpolate({ inputRange: [0, 1], outputRange: [0, bt.dy] }) },
                  {
                    rotate: bt.v.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0deg", `${bt.rot}deg`],
                    }),
                  },
                ],
              }}
            />
          ))}
          {small ? (
            <Rig
              who="glitch"
              size={110}
              mood="oops"
              enter="pop"
              onReady={(r) => setTimeout(() => r.move("droop"), 300)}
            />
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: C.white, opacity: flash, borderRadius: 18 },
            ]}
          />
        </View>
      </Arena>
    </Animated.View>
  )
}

// ---------- 11. World complete ----------
const RANK_SVG = `<svg viewBox="0 0 100 100"><defs><linearGradient id="bsrk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C8F560"/><stop offset="1" stop-color="#4FD8FF"/></linearGradient></defs><path d="M50 4l12 9 15-1 5 14 13 8-4 15 4 15-13 8-5 14-15-1-12 9-12-9-15 1-5-14-13-8 4-15-4-15 13-8 5-14 15 1z" fill="url(#bsrk)" stroke="#1A1640" stroke-width="3"/><circle cx="50" cy="48" r="24" fill="#1A1640"/><circle cx="43" cy="45" r="6" fill="#fff"/><circle cx="58" cy="45" r="6" fill="#fff"/><circle cx="44" cy="46" r="3" fill="#1A1640"/><circle cx="59" cy="46" r="3" fill="#1A1640"/><path d="M43 57q7 5 14 0" fill="none" stroke="#C8F560" stroke-width="3" stroke-linecap="round"/><path d="M50 18v6M38 21l3 5M62 21l-3 5" stroke="#1A1640" stroke-width="3" stroke-linecap="round"/></svg>`
const LOCK_OPEN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="#4FD8FF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>'

function WorldDone({ S }: { S: StageApi }) {
  // Saves the boss as done: World 1 is complete.
  useState(() => S.finish())
  const st = S.stats()
  const [rank, setRank] = useState(false)
  const [lit, setLit] = useState(0)
  const [sticker, setSticker] = useState(false)
  const [next, setNext] = useState(false)
  const spin = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current

  useScript(S, async () => {
    S.noTalk()
    S.foot("CONTINUE", { disabled: true, task: "Your rank is landing..." })
    sfx("fanfare")
    S.confetti(70)
    await wait(300)
    if (!S.alive()) return
    setRank(true)
    if (!reduceMotion())
      Animated.spring(spin, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }).start()
    sfx("stamp")
    haptic.press()
    for (let i = 0; i < IDEAS.length; i++) {
      await wait(380)
      if (!S.alive()) return
      setLit(i + 1)
      pent(i * 2 + 2)
      haptic.light()
    }
    await wait(350)
    if (!S.alive()) return
    setSticker(true)
    sfx("stamp")
    S.confetti(30)
    await wait(450)
    if (!S.alive()) return
    setNext(true)
    sfx("streak")
    S.ready("BACK TO THE MAP", () => S.leave())
  })

  return (
    <View style={{ alignItems: "center", gap: 14 }}>
      <Text style={b.wcKick}>WORLD 1 COMPLETE</Text>
      <Animated.View
        style={{
          alignItems: "center",
          opacity: rank ? 1 : 0,
          transform: [
            { rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["-360deg", "0deg"] }) },
            { scale: spin.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
          ],
        }}
        accessibilityLabel="Prompter rank badge"
      >
        <Icon xml={RANK_SVG} size={120} />
        <Text style={b.rankName}>PROMPTER</Text>
      </Animated.View>
      <Text style={b.wcTitle}>You understand AI!</Text>
      <Text style={b.nextSub}>Your rank is now Prompter</Text>
      <View style={b.ideas}>
        {IDEAS.map((it, i) => (
          <View
            key={it.k}
            style={[b.idea, i < lit ? { borderColor: it.c, opacity: 1 } : { opacity: 0.25 }]}
          >
            <Icon xml={it.ic} size={22} />
            <Text style={[b.ideaText, i < lit && { color: it.c }]}>{it.n}</Text>
          </View>
        ))}
      </View>
      <View style={[b.sticker, { opacity: sticker ? 1 : 0 }]}>
        <Text style={b.stickerLabel}>
          WORLD 1 · {st.accuracy}% RIGHT · BEST COMBO {st.best}
        </Text>
        <Text style={b.stickerText}>“I beat the word machine”</Text>
      </View>
      {next ? (
        <In style={b.next}>
          <Icon xml={LOCK_OPEN} size={28} />
          <View style={{ flex: 1 }}>
            <Text style={b.nextTitle}>World 2 unlocked</Text>
            <Text style={b.nextSub}>Make a chatbot do what you want</Text>
          </View>
        </In>
      ) : null}
    </View>
  )
}

export const STAGE_BOSS: StageLevel = {
  id: 6,
  title: "Glitch’s word machine",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Power it up", Comp: PowerUp },
    { name: "Phase 1: next word", Comp: phase(P1) },
    { name: "Phase 2: heat dial", Comp: phase(P2) },
    { name: "Phase 3: pieces", Comp: phase(P3) },
    { name: "Reboot!", Comp: Reboot },
    { name: "Phase 4: window", Comp: phase(P4) },
    { name: "Phase 5: books", Comp: phase(P5) },
    { name: "Final: overload", Comp: phase(FIN) },
    { name: "Collapse", Comp: Collapse },
    { name: "World complete", Comp: WorldDone },
  ],
}

const b = StyleSheet.create({
  ant: {
    backgroundColor: "#6E66A8",
    borderRadius: 2,
    height: 13,
    position: "absolute",
    top: 0,
    width: 4,
  },
  antTip: {
    borderRadius: 7,
    height: 14,
    left: -5,
    position: "absolute",
    top: -8,
    width: 14,
  },
  arena: {
    backgroundColor: C.deep,
    borderColor: C.line,
    borderRadius: 20,
    borderWidth: 2,
    gap: 6,
    overflow: "visible",
    padding: 12,
  },
  bar: { alignItems: "center", flexDirection: "row", gap: 8 },
  book: {
    alignItems: "center",
    borderColor: INK,
    borderRadius: 14,
    borderWidth: 3,
    gap: 4,
    justifyContent: "center",
    minHeight: 96,
    padding: 6,
  },
  bookTag: {
    backgroundColor: INK,
    borderRadius: 6,
    color: C.pink,
    fontFamily: F.display,
    fontSize: 10,
    overflow: "hidden",
    paddingHorizontal: 5,
  },
  bookText: { color: INK, fontFamily: F.display, fontSize: 14, textAlign: "center" },
  bossBig: { color: C.white, fontFamily: F.display, fontSize: 44, lineHeight: 46 },
  bossCard: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: RED,
    borderColor: INK,
    borderRadius: 14,
    borderWidth: 4,
    paddingHorizontal: 22,
    paddingVertical: 4,
    position: "absolute",
    top: "40%",
  },
  bossSmall: { color: INK, fontFamily: F.display, fontSize: 13, letterSpacing: 2 },
  cage: {
    alignItems: "center",
    backgroundColor: DARK,
    borderColor: "#6E66A8",
    borderRadius: 8,
    borderWidth: 2,
    height: 34,
    justifyContent: "center",
    position: "absolute",
    right: -34,
    top: 22,
    width: 30,
  },
  cageBar: { backgroundColor: "#6E66A8", height: 30, width: 2 },
  cageBars: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    justifyContent: "space-evenly",
    paddingTop: 1,
  },
  combo: {
    backgroundColor: C.sun,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    position: "absolute",
    right: -18,
    top: 6,
  },
  comboText: { color: INK, fontFamily: F.display, fontSize: 12 },
  dmg: {
    alignItems: "center",
    alignSelf: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 18,
  },
  dmgSub: { color: C.sun, fontFamily: F.display, fontSize: 13, letterSpacing: 1.5 },
  dmgText: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 30,
    textShadowColor: C.pinkB,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  ear: {
    backgroundColor: "#2A2457",
    borderColor: "#1A1640",
    borderRadius: 4,
    borderWidth: 2,
    height: 22,
    position: "absolute",
    top: 16,
    width: 9,
  },
  fuse: { backgroundColor: C.s1, borderRadius: 4, height: 8, overflow: "hidden" },
  gap: { backgroundColor: C.s2, borderRadius: 3, height: 34, marginHorizontal: 2, width: 8 },
  head: {
    alignItems: "center",
    borderColor: "#1A1640",
    borderRadius: 16,
    borderWidth: 3,
    bottom: 0,
    gap: 3,
    left: 0,
    overflow: "visible",
    paddingBottom: 4,
    paddingHorizontal: 9,
    paddingTop: 5,
    position: "absolute",
    right: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 14,
    top: 10,
  },
  hearts: { flexDirection: "row", gap: 2 },
  hp: { flex: 1, flexDirection: "row", gap: 2 },
  hub: {
    backgroundColor: C.white,
    borderRadius: 8,
    height: 16,
    position: "absolute",
    top: 64,
    width: 16,
  },
  idea: {
    alignItems: "center",
    borderColor: C.line,
    borderRadius: 12,
    borderWidth: 2,
    gap: 4,
    paddingVertical: 8,
    width: 60,
  },
  ideaText: { color: C.dim, fontFamily: F.display, fontSize: 9.5, textAlign: "center" },
  ideas: { flexDirection: "row", gap: 6, justifyContent: "center" },
  ko: { alignItems: "center", alignSelf: "center", position: "absolute", top: "35%" },
  koText: {
    color: C.sun,
    fontFamily: F.display,
    fontSize: 64,
    textShadowColor: C.pinkB,
    textShadowOffset: { width: 0, height: 5 },
    textShadowRadius: 0,
  },
  letter: { color: C.white, fontFamily: F.display, fontSize: 28 },
  letters: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  mouth: { alignItems: "flex-end", flexDirection: "row", gap: 3, height: 9 },
  mouthBar: { borderRadius: 2, height: 3, opacity: 0.85, width: 6 },
  msg: { borderRadius: 14, maxWidth: "85%", paddingHorizontal: 12, paddingVertical: 7 },
  msgMe: { alignSelf: "flex-end", backgroundColor: C.cyan },
  msgText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15 },
  msgThem: { alignSelf: "flex-start", backgroundColor: C.s2 },
  needle: {
    backgroundColor: C.white,
    borderRadius: 3,
    height: 52,
    position: "absolute",
    top: 20,
    width: 5,
  },
  next: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.cyan,
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: "row",
    gap: 12,
    padding: 12,
  },
  nextSub: { color: C.muted, fontFamily: F.bodySemi, fontSize: 14 },
  nextTitle: { color: C.cyan, fontFamily: F.display, fontSize: 18 },
  nm: { fontFamily: F.display, fontSize: 12 },
  nmSmall: { color: C.dim, fontFamily: F.display, fontSize: 9, letterSpacing: 1 },
  opt: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2.5,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  optText: { color: C.white, fontFamily: F.display, fontSize: 18, textAlign: "center" },
  part: {
    borderColor: INK,
    borderRadius: 10,
    borderWidth: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  partText: { color: INK, fontFamily: F.display, fontSize: 12 },
  parts: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  port: { borderRadius: 4, height: 8, width: 8 },
  portX: {
    backgroundColor: DARK,
    height: 2,
    left: -1,
    position: "absolute",
    right: -1,
    top: 3,
    transform: [{ rotate: "45deg" }],
  },
  ports: { flexDirection: "row", gap: 6 },
  power: {
    alignItems: "center",
    backgroundColor: RED,
    borderColor: INK,
    borderRadius: 56,
    borderWidth: 4,
    height: 112,
    justifyContent: "center",
    width: 112,
  },
  powerText: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 16,
    lineHeight: 18,
    textAlign: "center",
  },
  q: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 16,
    borderWidth: 2,
    gap: 4,
    padding: 12,
  },
  qLabel: { color: C.dim, fontFamily: F.display, fontSize: 12, letterSpacing: 1 },
  qTag: {
    alignSelf: "flex-start",
    backgroundColor: C.sun,
    borderRadius: 8,
    color: INK,
    fontFamily: F.display,
    fontSize: 11,
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  qText: { color: C.white, fontFamily: F.display, fontSize: 20, lineHeight: 26 },
  rankName: { color: C.lime, fontFamily: F.display, fontSize: 20, letterSpacing: 2, marginTop: 4 },
  rb: { alignItems: "center", gap: 2, paddingVertical: 18 },
  rbBig: { color: RED, fontFamily: F.display, fontSize: 26, letterSpacing: 2 },
  rbSmall: { color: C.muted, fontFamily: F.display, fontSize: 14, letterSpacing: 3 },
  readN: { fontFamily: F.display, fontSize: 16 },
  readRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  readText: { color: C.muted, fontFamily: F.bodySemi, fontSize: 16 },
  scr: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: DARK,
    borderColor: "#1A1640",
    borderRadius: 11,
    borderWidth: 2,
    flex: 1,
    gap: 5,
    justifyContent: "center",
    overflow: "hidden",
  },
  seg: { backgroundColor: C.s2, borderRadius: 3, flex: 1, height: 11 },
  spark: {
    alignSelf: "center",
    borderRadius: 2,
    height: 7,
    left: MW / 2 - 3.5,
    position: "absolute",
    top: MH / 2,
    width: 7,
  },
  sticker: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.sun,
    borderColor: INK,
    borderRadius: 16,
    borderWidth: 3,
    gap: 2,
    padding: 10,
    transform: [{ rotate: "-2deg" }],
  },
  stickerLabel: { color: INK, fontFamily: F.display, fontSize: 11, letterSpacing: 1 },
  stickerText: { color: INK, fontFamily: F.display, fontSize: 20 },
  wcKick: { color: C.lime, fontFamily: F.display, fontSize: 14, letterSpacing: 2 },
  wcTitle: { color: C.white, fontFamily: F.display, fontSize: 28, textAlign: "center" },
  why: {
    backgroundColor: C.s1,
    borderColor: C.pink,
    borderRadius: 14,
    borderWidth: 2,
    minHeight: 44,
    padding: 10,
  },
  whyText: { color: C.pink, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  win: { borderRadius: 16, borderStyle: "dashed", borderWidth: 2, gap: 6, padding: 10 },
  winLabel: { fontFamily: F.display, fontSize: 11, letterSpacing: 1 },
})
