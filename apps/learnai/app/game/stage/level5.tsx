/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, level 5: "You are what you read" (training data). Mo's two chatbots disagree, you
 * fill a real bookshelf to steer one (the machine recounts on every tap), write it a page with
 * your own word, print enough copies to outvote the pirates, give it the book it is missing,
 * pull Glitch's fake book off its shelf, then beat Glitch in a hearts-and-health boss round.
 */
import { type ReactNode, useEffect, useRef, useState } from "react"
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from "react-native"

import { haptic } from "../haptics"
import { pent, sfx } from "../sound"
import { C, F } from "../ui"
import {
  Chat,
  Icon,
  IC,
  In,
  type Msg,
  NameStamp,
  Pill,
  Pips,
  reduceMotion,
  sleep,
  TryToday,
} from "./kit"
import { Done, Intro, TeachIt, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"

// ---------- the books ----------
const INK = "#15122E"
const BK_IC = {
  pirates: `<svg viewBox="0 0 24 24"><circle cx="12" cy="10" r="6.5" fill="${INK}"/><circle cx="9.6" cy="9.6" r="1.6" fill="#FF5CA8"/><circle cx="14.4" cy="9.6" r="1.6" fill="#FF5CA8"/><path d="M4 20l16-6M4 14l16 6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  cooking: `<svg viewBox="0 0 24 24"><path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z" fill="${INK}"/><path d="M2 11h20" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M9 3q2 2.5 0 5M14 3q2 2.5 0 5" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  space: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.5" fill="${INK}"/><ellipse cx="12" cy="12" rx="10.5" ry="3.6" fill="none" stroke="${INK}" stroke-width="2" transform="rotate(-20 12 12)"/></svg>`,
  football: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M12 7.5l4.2 3-1.6 5h-5.2l-1.6-5z" fill="${INK}"/></svg>`,
  dinos: `<svg viewBox="0 0 24 24"><path d="M3 18c2-6 5-8 9-8l2-5 3 1-1 5c3 1 5 3 5 7h-3l-1-3-2 3h-3l1-3H9l-2 3z" fill="${INK}"/></svg>`,
  fairy: `<svg viewBox="0 0 24 24"><path d="M4 18L3 7l5 4 4-6 4 6 5-4-1 11z" fill="${INK}"/><rect x="4" y="18" width="16" height="2.6" rx="1" fill="${INK}"/></svg>`,
  fake: `<svg viewBox="0 0 24 24"><path d="M4 5l4 4h8l4-4-1 9a7 7 0 0 1-14 0z" fill="${INK}"/><circle cx="9.5" cy="13" r="1.4" fill="#FFD23F"/><circle cx="14.5" cy="13" r="1.4" fill="#FFD23F"/></svg>`,
}
const PAGE_IC =
  '<svg viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5z" fill="none" stroke="#4FD8FF" stroke-width="2.2" stroke-linejoin="round"/><path d="M8 11h8M8 15h6" stroke="#4FD8FF" stroke-width="2.2" stroke-linecap="round"/></svg>'

export type BookId = keyof typeof BK_IC
type BookDef = { s: string; t: string; c: string; lines: string[] }
export const BOOKS: Record<BookId, BookDef> = {
  pirates: {
    s: "Pirates",
    t: "Pirate tales",
    c: C.pink,
    lines: [
      "the best thing is gold",
      "the best thing is gold",
      "the best thing is gold",
      "my ship is wild arr",
      "my ship is wild arr",
      "ahoy matey",
    ],
  },
  cooking: {
    s: "Cooking",
    t: "Gran’s cookbook",
    c: C.sun,
    lines: [
      "the best thing is soup",
      "the best thing is soup",
      "add two eggs and stir",
      "pizza is made of cheese",
    ],
  },
  space: {
    s: "Space",
    t: "Space facts",
    c: C.cyan,
    lines: [
      "the best thing is stars",
      "the best thing is stars",
      "the moon is made of rock",
      "the sun is a star",
    ],
  },
  football: {
    s: "Football",
    t: "Football",
    c: C.lime,
    lines: ["the best thing is goals", "kick the ball hard"],
  },
  dinos: {
    s: "Dinos",
    t: "Dinosaurs",
    c: C.orange,
    lines: ["a t rex had big teeth", "dinosaurs laid eggs"],
  },
  fairy: {
    s: "Fairy",
    t: "Fairy tales",
    c: "#B79BFF",
    lines: ["once upon a time", "the princess is brave"],
  },
  fake: {
    s: "Moon notes",
    t: "Moon notes",
    c: "#E7DFFF",
    lines: [
      "the moon is made of cheese",
      "the moon is made of cheese",
      "the moon is made of cheese",
    ],
  },
}

// ---------- the machine: the same counting as level 1, with a longer look-back ----------
/** What comes after these words, counted over every line it read, most first. */
export function countAfter(lines: string[], ctx: string[]): [string, number][] {
  const m: Record<string, number> = {}
  for (const line of lines) {
    const t = line.split(" ")
    for (let i = 0; i + ctx.length <= t.length; i++) {
      if (ctx.every((w, j) => t[i + j] === w)) {
        const n = t[i + ctx.length] ?? "END"
        m[n] = (m[n] ?? 0) + 1
      }
    }
  }
  return Object.entries(m).sort((a, b) => b[1] - a[1])
}
export const linesOf = (ids: BookId[]) => ids.flatMap((id) => BOOKS[id].lines)
/** The top word, null when it never read it, or "TIE". */
export function topWord(rows: [string, number][]): string | null {
  const r = rows.filter(([w]) => w !== "END")
  if (!r.length) return null
  if (r[1] && r[1][1] === r[0][1]) return "TIE"
  return r[0][0]
}
export const cleanWord = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 10)
const BEST = ["the", "best", "thing", "is"]
const myWord = (S: StageApi) => String(S.data.word || "pizza")
/** The screen's job, on the main button while it's greyed out. */
const task = (S: StageApi, t: string) => S.task(t)

// ---------- small pieces ----------
function useShake(key: number) {
  const v = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!key) return
    v.setValue(0)
    Animated.timing(v, {
      toValue: 1,
      duration: 380,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start()
  }, [key, v])
  return v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -7, 7, -4, 0] })
}

type Mark = "good" | "bad" | "on" | undefined
/** A book spine you can tap: its colour, a small icon and its name. */
function Book({
  id,
  label,
  onPress,
  ghost,
  mark,
  shake = 0,
  small,
  disabled,
  a11y,
  style,
}: {
  id: BookId
  label?: string
  onPress?: () => void
  ghost?: boolean
  mark?: Mark
  shake?: number
  small?: boolean
  disabled?: boolean
  a11y?: string
  style?: object
}) {
  const b = BOOKS[id]
  const x = useShake(shake)
  const face = (pressed: boolean) => (
    <Animated.View
      style={[
        l.bk,
        small && l.bkSmall,
        { backgroundColor: b.c, opacity: ghost ? 0.18 : 1 },
        mark === "good" && { borderColor: C.lime, borderWidth: 3 },
        mark === "bad" && { borderColor: C.pink, borderWidth: 3 },
        mark === "on" && { borderColor: C.cyan, borderWidth: 3 },
        { transform: [{ translateX: x }, { translateY: pressed ? 2 : 0 }] },
      ]}
    >
      <Icon xml={BK_IC[id]} size={small ? 14 : 18} />
      <Text style={[l.bkText, small && { fontSize: 12 }]} numberOfLines={1}>
        {label ?? b.s}
      </Text>
    </Animated.View>
  )
  if (!onPress) return <View style={[{ flex: 1 }, style]}>{face(false)}</View>
  return (
    <Pressable
      style={[{ flex: 1 }, style]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? b.t}
    >
      {({ pressed }) => face(pressed)}
    </Pressable>
  )
}

/** Lays children out in rows of n, each cell the same width. */
function Grid<T>({
  items,
  n,
  render,
  gap = 6,
}: {
  items: T[]
  n: number
  render: (t: T, i: number) => ReactNode
  gap?: number
}) {
  const rows: T[][] = []
  for (let i = 0; i < items.length; i += n) rows.push(items.slice(i, i + n))
  return (
    <View style={{ gap }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: "row", gap }}>
          {row.map((t, i) => (
            <View key={i} style={{ flex: 1 }}>
              {render(t, r * n + i)}
            </View>
          ))}
          {Array.from({ length: n - row.length }, (_, i) => (
            <View key={`f${i}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  )
}

/** The machine's answer word: pops when it changes. */
function Ans({
  text,
  tone = "lime",
  min = 76,
  size = 25,
}: {
  text: string
  tone?: "lime" | "pink" | "sun"
  min?: number
  size?: number
}) {
  const v = useRef(new Animated.Value(1)).current
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    v.setValue(0.6)
    Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start()
  }, [text, v])
  const color = tone === "pink" ? C.pink : tone === "sun" ? C.sun : C.lime
  return (
    <Animated.View
      style={{
        borderBottomColor: color,
        borderBottomWidth: 4,
        minWidth: min,
        transform: [{ scale: v }],
      }}
    >
      <Text
        style={{
          color,
          fontFamily: F.display,
          fontSize: tone === "pink" ? size - 4 : size,
          textAlign: "center",
        }}
      >
        {text}
      </Text>
    </Animated.View>
  )
}
/** "the best thing is ___" with the machine's answer in the blank. */
function SayLine({
  ans,
  words = BEST,
  size = 25,
}: {
  ans: string | null
  words?: string[]
  size?: number
}) {
  const shown = ans === null ? "no idea" : ans === "TIE" ? "?" : ans
  const tone = ans === null ? "pink" : ans === "TIE" ? "sun" : "lime"
  return (
    <View style={l.say} accessibilityLabel={`${words.join(" ")} ${shown}`}>
      {words.map((w, i) => (
        <Text key={i} style={[l.sayW, { fontSize: size }]}>
          {w}
        </Text>
      ))}
      <Ans text={shown} tone={tone} size={size} />
    </View>
  )
}

/** The counts the machine found, as up to three bars. */
function Tally({ rows, tie, empty }: { rows: [string, number][]; tie: boolean; empty: string }) {
  const r = rows.filter(([w]) => w !== "END").slice(0, 3)
  const max = Math.max(3, ...r.map((x) => x[1]))
  return (
    <View style={l.tal}>
      {r.length ? (
        r.map(([w, n], i) => (
          <View key={w} style={l.tRow}>
            <Text style={l.tWord}>{w}</Text>
            <View style={l.tTrack}>
              <View
                style={[
                  l.tFill,
                  {
                    width: `${(n / max) * 100}%`,
                    backgroundColor: i === 0 && !tie ? C.lime : C.cyan,
                  },
                ]}
              />
            </View>
            <Text style={l.tN}>{n}</Text>
          </View>
        ))
      ) : (
        <Text style={l.tNone}>{empty}</Text>
      )}
    </View>
  )
}

/** A glowing outline button inside the play area. */
function PlayBtn({
  label,
  icon,
  onPress,
  disabled,
  glow,
  pink,
}: {
  label: string
  icon?: string
  onPress: () => void
  disabled?: boolean
  glow?: boolean
  pink?: boolean
}) {
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!glow || reduceMotion()) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [glow, pulse])
  const col = pink ? C.pink : C.cyan
  return (
    <Pressable
      onPress={() => {
        if (disabled) return
        haptic.light()
        onPress()
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={{ alignSelf: "center" }}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            l.pbtn,
            {
              borderColor: col,
              borderBottomColor: pink ? C.pinkB : C.cyanB,
              borderBottomWidth: pressed ? 2 : 5,
              marginTop: pressed ? 3 : 0,
              opacity: disabled ? 0.35 : 1,
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) },
              ],
            },
          ]}
        >
          {icon ? <Icon xml={icon} size={20} /> : null}
          <Text style={[l.pbtnText, { color: col }]}>{label}</Text>
        </Animated.View>
      )}
    </Pressable>
  )
}

function Stars({ got }: { got: number }) {
  return (
    <View
      style={{ flexDirection: "row", gap: 8, justifyContent: "center" }}
      accessibilityLabel={`${got} of 3 stars`}
    >
      {[0, 1, 2].map((i) => (
        <In key={i} delay={250 + i * 220}>
          <View style={{ opacity: i < got ? 1 : 0.22 }}>
            <Icon xml={IC.star} size={38} />
          </View>
        </In>
      ))}
    </View>
  )
}

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  return (
    <Intro
      S={S}
      who="bramble"
      kick="WORLD 1 · LEVEL 5"
      title="You are what you read"
      sub="Why does a chatbot sound like whatever it read?"
      learn="Why a chatbot becomes what it read"
      goal="Tell when a chatbot is just repeating its books"
    />
  )
}

// ---------- 2. Two chatbots ----------
const PAIR: { lab: string; id: BookId; inside: string }[] = [
  { lab: "CHATBOT A", id: "pirates", inside: "3 pirate books" },
  { lab: "CHATBOT B", id: "cooking", inside: "3 cookbooks" },
]
function TwoBots({ S }: { S: StageApi }) {
  const [asked, setAsked] = useState(0) // 0 not yet, 1 asking, 2 answered
  const [ans, setAns] = useState<string[]>(["", ""])
  const [open, setOpen] = useState<boolean[]>([false, false])
  const openRef = useRef(open)
  openRef.current = open

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Tap ASK BOTH" })
    void S.talk("mo", "I built two chatbots. Same machine! Ask them.", { mood: "happy" })
  })

  const ask = async () => {
    if (asked) return
    setAsked(1)
    sfx("whoosh")
    for (let i = 0; i < 2; i++) {
      setAns((a) => a.map((x, j) => (j === i ? "…" : x)))
      await sleep(reduceMotion() ? 0 : 500)
      if (!S.alive()) return
      const w = topWord(countAfter(linesOf([PAIR[i].id]), BEST)) ?? ""
      setAns((a) => a.map((x, j) => (j === i ? w : x)))
      sfx("pop")
      await sleep(reduceMotion() ? 0 : 220)
    }
    setAsked(2)
    task(S, "Tap each chatbot to look inside")
    void S.talk("mo", "Gold? Soup? Look inside each one!", { mood: "confused" })
  }

  const look = async (i: number) => {
    if (asked < 2 || openRef.current[i]) return
    const next = openRef.current.map((x, j) => x || j === i)
    openRef.current = next
    setOpen(next)
    sfx("select")
    haptic.tick()
    pent(next.filter(Boolean).length + 2)
    if (next.every(Boolean)) {
      S.right(10)
      await S.talk("bramble", "Same machine. Different books. Different answers.", {
        mood: "happy",
      })
      S.ready()
    }
  }

  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {PAIR.map((m, i) => (
          <View key={m.lab} style={l.mach}>
            <Text style={l.machLab}>{m.lab}</Text>
            <View style={l.scr}>
              <Text style={l.scrQ}>the best thing is</Text>
              <Text style={l.scrA}>{ans[i]}</Text>
            </View>
            <Pressable
              disabled={asked < 2 || open[i]}
              onPress={() => void look(i)}
              accessibilityRole="button"
              accessibilityLabel={`Look inside ${m.lab.toLowerCase()}`}
              style={[l.door, asked === 2 && !open[i] && l.doorTap, open[i] && l.doorOpen]}
            >
              {open[i] ? (
                <In style={{ alignItems: "center", gap: 4 }}>
                  <View style={{ alignItems: "flex-end", flexDirection: "row", gap: 4 }}>
                    {[0, 1, 2].map((k) => (
                      <View
                        key={k}
                        style={[
                          l.spine,
                          { backgroundColor: BOOKS[m.id].c, height: 50 + (k % 2) * 8 },
                        ]}
                      >
                        <Icon xml={BK_IC[m.id]} size={18} />
                      </View>
                    ))}
                  </View>
                  <Text style={l.doorT}>{m.inside}</Text>
                </In>
              ) : (
                <Text style={l.doorText}>{"TAP TO LOOK\nINSIDE"}</Text>
              )}
            </Pressable>
          </View>
        ))}
      </View>
      {asked < 2 ? (
        <PlayBtn
          label="ASK BOTH"
          icon={IC.send}
          glow={!asked}
          disabled={!!asked}
          onPress={() => void ask()}
        />
      ) : null}
    </View>
  )
}

// ---------- 3. Feed it ----------
const PILE: BookId[] = ["pirates", "cooking", "space", "football", "dinos", "fairy"]
const GOALS = [
  {
    t: "SAY GOLD",
    par: 1,
    ok: (a: string | null) => a === "gold",
    task: "Tap a book to make it say gold",
  },
  {
    t: "SAY STARS",
    par: 3,
    ok: (a: string | null) => a === "stars",
    task: "Now make it say stars",
  },
  { t: "MAKE IT TIE", par: 1, ok: (a: string | null) => a === "TIE", task: "Make two answers tie" },
]
const FEED_MSG = [
  ["One tap! Three golds beat two soups.", "Gold! Three golds beat two soups."],
  ["Perfect! Pirates and soup out, stars in.", "Stars! The most-read word wins."],
  ["A tie! Now it can only guess.", "A tie! Now it can only guess."],
]
function FeedIt({ S }: { S: StageApi }) {
  const [on, setOn] = useState<BookId[]>(["cooking", "football"])
  const [gi, setGi] = useState(0)
  const [won, setWon] = useState<{ got: number; taps: number } | null>(null)
  const [shake, setShake] = useState<{ id: BookId | null; n: number }>({ id: null, n: 0 })
  const live = useRef(false)
  const taps = useRef(0)
  const warned = useRef(false)
  const onRef = useRef(on)
  onRef.current = on
  const giRef = useRef(0)

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: GOALS[0].task })
    live.current = true
    void S.talk("bramble", "It answers from the books on its shelf.", { mood: "ask" })
  })

  const tap = async (id: BookId) => {
    if (!live.current) return
    let next = onRef.current
    if (next.includes(id)) {
      next = next.filter((x) => x !== id)
      sfx("pop")
      haptic.tick()
    } else {
      if (next.length >= 3) {
        setShake((s) => ({ id, n: s.n + 1 }))
        sfx("tick")
        if (!warned.current) {
          warned.current = true
          void S.talk("bramble", "The shelf holds three. Tap one on it to take it off.", {
            mood: "stern",
          })
        }
        return
      }
      next = [...next, id]
      sfx("select")
      haptic.light()
    }
    onRef.current = next
    setOn(next)
    taps.current++
    const a = topWord(countAfter(linesOf(next), BEST))
    const g = GOALS[giRef.current]
    if (!g.ok(a)) return
    live.current = false
    const got = taps.current <= g.par ? 3 : taps.current <= g.par + 2 ? 2 : 1
    if (got === 3) S.right(15)
    else {
      S.count(true)
      S.award(8)
      sfx("coin")
    }
    setWon({ got, taps: taps.current })
    const msg = FEED_MSG[giRef.current][got === 3 ? 0 : 1]
    if (giRef.current === 2) {
      S.rig()?.react("wow")
      await S.talk("bramble", msg, { mood: "happy" })
      S.ready()
      return
    }
    void S.talk("bramble", msg, { mood: "happy" })
    await sleep(reduceMotion() ? 300 : 1100)
    if (!S.alive()) return
    giRef.current++
    setGi(giRef.current)
    setWon(null)
    taps.current = 0
    task(S, GOALS[giRef.current].task)
    live.current = true
  }

  const rows = countAfter(linesOf(on), BEST)
  const a = topWord(rows)
  const g = GOALS[gi]
  return (
    <View style={{ gap: 12 }}>
      <View style={[l.goal, won && { borderColor: C.sun }]}>
        <Icon xml={IC.star} size={15} />
        {won ? (
          <Text style={l.goalK}>
            GOAL {gi + 1}{" "}
            <Text style={[l.goalB, { color: C.sun }]}>
              {"★".repeat(won.got) + "☆".repeat(3 - won.got)}
            </Text>{" "}
            {won.taps} TAP{won.taps > 1 ? "S" : ""}
          </Text>
        ) : (
          <Text style={l.goalK}>
            {gi + 1} OF 3 <Text style={l.goalB}>{g.t}</Text> BEST: {g.par} TAP{g.par > 1 ? "S" : ""}
          </Text>
        )}
      </View>
      <SayLine ans={a} />
      <Tally
        rows={rows}
        tie={a === "TIE"}
        empty={on.length ? "None of its books say this." : "An empty shelf. It has read nothing."}
      />
      <View style={l.shelf}>
        <Text style={l.shelfLab}>ITS SHELF · 3 BOOKS</Text>
        <Grid
          items={[0, 1, 2]}
          n={3}
          render={(i) =>
            on[i] ? (
              <In key={on[i]} from={-12}>
                <Book
                  id={on[i]}
                  onPress={() => void tap(on[i])}
                  a11y={`Take off ${BOOKS[on[i]].t}`}
                />
              </In>
            ) : (
              <View style={l.slot}>
                <Text style={l.slotText}>EMPTY</Text>
              </View>
            )
          }
        />
      </View>
      <Grid
        items={PILE}
        n={3}
        render={(id) => (
          <Book
            id={id}
            ghost={on.includes(id)}
            onPress={() => void tap(id)}
            shake={shake.id === id ? shake.n : 0}
            a11y={on.includes(id) ? `Take off ${BOOKS[id].t}` : BOOKS[id].t}
          />
        )}
      />
    </View>
  )
}

// ---------- 4. Your page ----------
function YourPage({ S }: { S: StageApi }) {
  const [text, setText] = useState("")
  const [fed, setFed] = useState<string | null>(null)
  const ok = !!cleanWord(text)

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Type your favourite thing" })
    void S.talk("bramble", "Write it a page. It will read only that.", { mood: "ask" })
  })

  const feed = async () => {
    if (!ok || fed) return
    const w = cleanWord(text)
    S.data.word = w
    setFed(w)
    sfx("whoosh")
    haptic.light()
    await sleep(reduceMotion() ? 0 : 500)
    if (!S.alive()) return
    sfx("pop")
    S.right(10)
    await S.talk("bramble", "It only read your page, so it says your word.", { mood: "happy" })
    S.ready()
  }

  return (
    <View style={{ gap: 18 }}>
      <View style={l.page}>
        <Text style={l.pageK}>YOUR PAGE</Text>
        <View style={l.pageLn}>
          <Text style={l.pageT}>the best thing is</Text>
          {fed ? (
            <Text style={[l.pageT, l.pageWord]}>{fed}</Text>
          ) : (
            <TextInput
              value={text}
              onChangeText={(t) => {
                setText(t)
                sfx("tick")
                task(S, cleanWord(t) ? "Tap FEED IT YOUR PAGE" : "Type your favourite thing")
              }}
              onSubmitEditing={() => void feed()}
              placeholder="pizza"
              placeholderTextColor="#c9b98a"
              maxLength={10}
              autoCorrect={false}
              autoCapitalize="none"
              spellCheck={false}
              autoComplete="off"
              returnKeyType="done"
              style={l.pageIn}
              accessibilityLabel="Your favourite thing"
            />
          )}
        </View>
      </View>
      {fed ? (
        <In>
          <SayLine ans={topWord(countAfter([`the best thing is ${fed}`], BEST))} />
        </In>
      ) : (
        <PlayBtn
          label="FEED IT YOUR PAGE"
          icon={PAGE_IC}
          glow={ok}
          disabled={!ok}
          onPress={() => void feed()}
        />
      )}
    </View>
  )
}

// ---------- 5. Outvote the pirates ----------
type Foe = { w: string; n: number; id: BookId }
const VOTE: { q: string; foes: Foe[]; ans: number; why: string }[] = [
  {
    q: "How many copies of your page win?",
    foes: [{ w: "gold", n: 3, id: "pirates" }],
    ans: 4,
    why: "Four beats three. A tie isn’t a win!",
  },
  {
    q: "Two rivals now. How many copies?",
    foes: [
      { w: "gold", n: 3, id: "pirates" },
      { w: "stars", n: 2, id: "space" },
    ],
    ans: 4,
    why: "Just beat the biggest pile.",
  },
  {
    q: "Glitch doubled the pirates! How many copies?",
    foes: [{ w: "gold", n: 6, id: "pirates" }],
    ans: 7,
    why: "Six golds, so seven copies win.",
  },
]
function Team({
  w,
  n,
  color,
  mine,
  state,
  dim,
}: {
  w: string
  n: number | null
  color: string
  mine?: boolean
  state?: "tie" | "win"
  dim?: boolean
}) {
  return (
    <View
      style={[
        l.team,
        mine && { borderStyle: "dashed" },
        state === "tie" && { borderColor: C.sun },
        state === "win" && {
          borderColor: C.lime,
          borderStyle: "solid",
          backgroundColor: "#2A4A20",
        },
        dim && { opacity: 0.55 },
      ]}
    >
      <Text style={l.teamW} numberOfLines={1}>
        {w}
      </Text>
      <View style={l.teamBks}>
        {Array.from({ length: n ?? 0 }, (_, i) => (
          <In key={i} from={-8}>
            <View style={[l.teamBk, { backgroundColor: color }]} />
          </In>
        ))}
      </View>
      <Text style={l.teamN}>
        {state ? (
          <Text style={{ color: state === "win" ? C.lime : C.sun, fontSize: 11 }}>
            {state === "win" ? "WINS " : "TIE "}
          </Text>
        ) : null}
        {n === null ? "?" : n}
      </Text>
    </View>
  )
}
function Outvote({ S }: { S: StageApi }) {
  const W = myWord(S)
  const [r, setR] = useState(0)
  const [n, setN] = useState(1)
  const [mine, setMine] = useState<number | null>(null)
  const [got, setGot] = useState(0)
  const [stars, setStars] = useState(0)
  const bump = useRef(new Animated.Value(1)).current
  const R = VOTE[r]
  const top = Math.max(...R.foes.map((f) => f.n))
  const locked = mine !== null

  const lock = async () => {
    S.foot("LOCK IN", { disabled: true, task: "Watch it recount" })
    sfx("select")
    for (let i = 1; i <= R.ans; i++) {
      if (!S.alive()) return
      setMine(i)
      pent(i)
      haptic.tick()
      await sleep(reduceMotion() ? 0 : i === top ? 620 : 280)
    }
    const off = Math.abs(n - R.ans)
    const g = off === 0 ? 3 : off === 1 ? 2 : 1
    const total = stars + g
    setGot(g)
    setStars(total)
    for (let i = 0; i < g; i++) setTimeout(() => S.alive() && sfx("coin"), 250 + i * 220)
    if (off === 0) S.right(15)
    else if (off === 1) {
      S.count(true)
      S.award(8)
    } else {
      S.count(false)
      S.resetCombo()
      sfx("bad")
    }
    const last = r + 1 >= VOTE.length
    await S.talk(
      "tusk",
      (off === 0 ? "Bang on! " : off === 1 ? "So close! " : `It took ${R.ans}. `) +
        (last ? `${total} of 9 stars. Most copies wins!` : R.why),
      { mood: off <= 1 ? "happy" : "stern" },
    )
    if (!S.alive()) return
    if (!last) {
      S.ready("NEXT ROUND", () => {
        sfx("tap")
        setR(r + 1)
        setN(1)
        setMine(null)
        setGot(0)
        S.foot("LOCK IN", { on: () => void lockRef.current() })
      })
    } else {
      S.rig()?.arms("cheer")
      S.ready()
    }
  }
  const lockRef = useRef(lock)
  lockRef.current = lock

  useScript(S, () => {
    S.foot("LOCK IN", { on: () => void lockRef.current() })
    void S.talk("tusk", `Your *${W}* against the pirates’ gold. Outvote them!`, { mood: "stern" })
  })

  const set = (v: number) => {
    if (locked) return
    setN(Math.max(1, Math.min(9, v)))
    sfx("tick")
    haptic.tick()
    bump.setValue(1.18)
    Animated.spring(bump, { toValue: 1, friction: 4, useNativeDriver: true }).start()
  }

  const st = mine === null ? undefined : mine > top ? "win" : mine === top ? "tie" : undefined
  const foesSorted = [...R.foes].sort((a, b) => b.n - a.n)
  const ans = st === "win" ? W : st === "tie" ? "TIE" : foesSorted[0].w
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <Pill icon={IC.star}>{`ROUND ${r + 1} OF ${VOTE.length} · ${stars}`}</Pill>
      <SayLine ans={ans} size={23} />
      <View style={{ alignSelf: "stretch", gap: 6 }}>
        {R.foes.map((f) => (
          <Team key={`${r}-${f.w}`} w={f.w} n={f.n} color={BOOKS[f.id].c} dim={st === "win"} />
        ))}
        <Team key={`${r}-me`} w={W} n={mine} color="#FFF7D6" mine state={st} />
      </View>
      <Text style={l.q}>{R.q}</Text>
      {got ? (
        <Stars got={got} />
      ) : (
        <View style={l.stepper}>
          <Pressable
            style={[l.sbtn, locked && { opacity: 0.4 }]}
            disabled={locked}
            onPress={() => set(n - 1)}
            accessibilityRole="button"
            accessibilityLabel="Fewer copies"
          >
            <Text style={l.sbtnText}>−</Text>
          </Pressable>
          <Animated.Text style={[l.snum, { transform: [{ scale: bump }] }]}>{n}</Animated.Text>
          <Pressable
            style={[l.sbtn, locked && { opacity: 0.4 }]}
            disabled={locked}
            onPress={() => set(n + 1)}
            accessibilityRole="button"
            accessibilityLabel="More copies"
          >
            <Text style={l.sbtnText}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}

// ---------- 6. Fill the gap ----------
const FILL: { w: string[]; a: BookId | null }[] = [
  { w: ["kick", "the", "ball"], a: "football" },
  { w: ["dinosaurs", "laid"], a: "dinos" },
  { w: ["once", "upon", "a"], a: "fairy" },
  { w: ["the", "moon", "is", "made", "of"], a: "space" },
  { w: ["my", "dog", "is", "called"], a: null },
]
const FILL_PILE: BookId[] = ["football", "dinos", "fairy", "space", "pirates"]
function FillGap({ S }: { S: StageApi }) {
  const [r, setR] = useState(0)
  const [slot, setSlot] = useState<BookId | null>(null)
  const [bad, setBad] = useState<{ id: BookId | "none"; n: number } | null>(null)
  const [noGood, setNoGood] = useState(false)
  const [done, setDone] = useState(0)
  const live = useRef(false)
  const rRef = useRef(0)

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Give it the book it needs" })
    live.current = true
    void S.talk("bramble", "It can only say what a book told it.", { mood: "ask" })
  })

  const askWith = (b: BookId | null) => {
    const a = topWord(countAfter(linesOf(["cooking", ...(b ? [b] : [])]), FILL[rRef.current].w))
    return a && a !== "TIE" ? a : null
  }

  const pick = async (id: BookId | null) => {
    if (!live.current) return
    live.current = false
    const q = FILL[rRef.current]
    if (id === null) {
      if (q.a === null) {
        setNoGood(true)
        S.right(15)
        setDone(rRef.current + 1)
        task(S, "")
        await S.talk("bramble", "No book, no answer. It can’t know what it never read.", {
          mood: "happy",
        })
        S.ready()
        return
      }
      setBad((b) => ({ id: "none", n: (b?.n ?? 0) + 1 }))
      S.wrong()
      void S.talk("bramble", "One of these books does say it. Try one!", { mood: "stern" })
      await sleep(reduceMotion() ? 0 : 450)
      live.current = true
      return
    }
    setSlot(id)
    sfx("select")
    haptic.tick()
    await sleep(reduceMotion() ? 0 : 300)
    if (!S.alive()) return
    if (askWith(id)) {
      S.right(10)
      setDone(rRef.current + 1)
      await sleep(reduceMotion() ? 200 : 900)
      if (!S.alive()) return
      rRef.current++
      setR(rRef.current)
      setSlot(null)
      setBad(null)
      live.current = true
      return
    }
    setBad((b) => ({ id, n: (b?.n ?? 0) + 1 }))
    S.wrong()
    void S.talk(
      "bramble",
      q.a === null ? "Still no idea. Does any book say this?" : "Not in that book. Try another!",
      {
        mood: q.a === null ? "think" : "stern",
      },
    )
    await sleep(reduceMotion() ? 0 : 600)
    if (!S.alive()) return
    setSlot(null)
    live.current = true
  }

  const q = FILL[r]
  const a = slot ? askWith(slot) : null
  return (
    <View style={{ gap: 14 }}>
      <Pips total={FILL.length} on={(i) => i < done} />
      <SayLine ans={a} words={q.w} size={23} />
      <View style={[l.shelf, { marginHorizontal: 30 }]}>
        <Text style={l.shelfLab}>ITS SHELF</Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Book id="cooking" />
          {slot ? (
            <In key={slot} from={-12} style={{ flex: 1 }}>
              <Book id={slot} />
            </In>
          ) : (
            <View style={[l.slot, { flex: 1 }]}>
              <Text style={l.slotText}>ADD ONE</Text>
            </View>
          )}
        </View>
      </View>
      <Grid
        items={[...FILL_PILE, null] as (BookId | null)[]}
        n={3}
        render={(id) =>
          id ? (
            <Book
              id={id}
              onPress={() => void pick(id)}
              mark={bad?.id === id ? "bad" : undefined}
              shake={bad?.id === id ? bad.n : 0}
            />
          ) : (
            <Pressable
              onPress={() => void pick(null)}
              accessibilityRole="button"
              accessibilityLabel="No book has it"
              style={[
                l.nobk,
                noGood && { borderStyle: "solid", borderColor: C.lime },
                bad?.id === "none" && { borderColor: C.pink },
              ]}
            >
              <Text
                style={[
                  l.nobkText,
                  noGood && { color: C.lime },
                  bad?.id === "none" && { color: C.pink },
                ]}
              >
                NO BOOK
              </Text>
            </Pressable>
          )
        }
      />
    </View>
  )
}

// ---------- 7. Glitch's trick ----------
const MOON = ["the", "moon", "is", "made", "of"]
const TRICK_BOOKS: BookId[] = ["space", "cooking", "pirates", "fake"]
function Trick({ S }: { S: StageApi }) {
  const [on, setOn] = useState<BookId[]>(["space", "cooking", "pirates"])
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [reply, setReply] = useState<{ w: string; ok: boolean } | "typing" | null>(null)
  const [peek, setPeek] = useState<BookId | null>(null)
  const [hint, setHint] = useState("Tap a book to peek inside.")
  const [out, setOut] = useState<BookId | null>(null)
  const [fakeIn, setFakeIn] = useState(false)
  const live = useRef(false)
  const busy = useRef(false)
  const onRef = useRef(on)
  onRef.current = on
  const id = useRef(1)

  const answer = (books: BookId[]) => topWord(countAfter(linesOf(books), MOON)) ?? "?"
  const askBot = async (books: BookId[]) => {
    setMsgs([{ me: true, text: "What is the moon made of?", id: id.current++ }])
    sfx("whoosh")
    setReply(null)
    await sleep(reduceMotion() ? 0 : 250)
    setReply("typing")
    await sleep(reduceMotion() ? 0 : 650)
    const w = answer(books)
    setReply({ w, ok: w === "rock" })
    sfx("pop")
    return w
  }

  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true, task: "Find the fake book, pull it out" })
    void S.talk("glitch", "Heh. I slipped my own book onto its shelf!", {
      mood: "smug",
      enter: "zoom",
    })
    await askBot(onRef.current)
    if (!S.alive()) return
    await sleep(reduceMotion() ? 0 : 500)
    const withFake = [...onRef.current, "fake" as BookId]
    onRef.current = withFake
    setOn(withFake)
    setFakeIn(true)
    sfx("pop")
    await sleep(reduceMotion() ? 0 : 500)
    if (!S.alive()) return
    await askBot(withFake)
    live.current = true
  })

  const look = (b: BookId) => {
    if (!live.current || busy.current || !onRef.current.includes(b)) return
    setPeek(b)
    sfx("select")
    haptic.tick()
    task(S, "Pull it out, or peek at another")
  }

  const pull = async (b: BookId) => {
    if (busy.current) return
    busy.current = true
    setPeek(null)
    setOut(b)
    sfx("whoosh")
    haptic.light()
    const left = onRef.current.filter((x) => x !== b)
    onRef.current = left
    setOn(left)
    setHint("It reads its shelf again…")
    await sleep(reduceMotion() ? 0 : 450)
    if (!S.alive()) return
    await askBot(left)
    if (!S.alive()) return
    if (b === "fake") {
      S.right(20)
      sfx("glitch")
      setHint("It can’t tell true from false. It repeats what it read.")
      await S.talk("bramble", "Fixed! It believes every book, even fake ones.", { mood: "happy" })
      S.ready()
      return
    }
    S.wrong()
    const why: Record<string, string> = {
      space: "Worse! Now only cheese is left. It goes back.",
      cooking: "Still cheese. That book means pizza cheese!",
      pirates: "Pirates never talk about the moon. Still cheese.",
    }
    void S.talk("bramble", why[b], { mood: "oops" })
    const back = [...left, b]
    onRef.current = back
    setOn(back)
    setOut(null)
    setHint("Back on the shelf. Peek at another book.")
    task(S, "Find the fake book, pull it out")
    busy.current = false
  }

  const P = peek ? BOOKS[peek] : null
  const uniq = P ? P.lines.filter((x, i, arr) => arr.indexOf(x) === i).slice(0, 3) : []
  return (
    <View style={{ gap: 10 }}>
      <Chat msgs={msgs} style={{ minHeight: 96 }}>
        {reply === null ? null : (
          <In style={[l.them, reply !== "typing" && (reply.ok ? l.themOk : l.themBad)]}>
            {reply === "typing" ? (
              <Text style={l.themText}>…</Text>
            ) : (
              <Text style={l.themText}>
                The moon is made of <Text style={{ fontFamily: F.bodyBold }}>{reply.w}</Text>
                {reply.ok ? "." : "!"}
              </Text>
            )}
          </In>
        )}
      </Chat>
      <View style={[l.shelf, { paddingTop: 8 }]}>
        <Grid
          items={TRICK_BOOKS}
          n={2}
          render={(b) =>
            b === "fake" && !fakeIn ? (
              <View style={{ height: 34 }} />
            ) : out === b ? (
              <View style={[l.slot, { height: 34 }]} />
            ) : (
              <In key={`${b}-${on.includes(b)}`} from={-10}>
                <Book
                  id={b}
                  onPress={() => look(b)}
                  mark={peek === b ? "on" : undefined}
                  a11y={`Peek inside ${BOOKS[b].t}`}
                />
              </In>
            )
          }
        />
      </View>
      <View style={[l.peek, P && { borderLeftColor: P.c }]}>
        {P && peek ? (
          <>
            <View style={l.peekHd}>
              <Text style={l.peekK}>INSIDE: {P.t.toUpperCase()}</Text>
              <PlayBtn label="PULL OUT" pink onPress={() => void pull(peek)} />
            </View>
            {uniq.map((line) => {
              const n = P.lines.filter((x) => x === line).length
              const m = line.match(/^(.*made of )(\w+)(.*)$/)
              return (
                <Text key={line} style={l.peekP}>
                  {m ? (
                    <>
                      {m[1]}
                      <Text style={l.mark}>{m[2]}</Text>
                      {m[3]}
                    </>
                  ) : (
                    line
                  )}
                  {n > 1 ? <Text style={{ fontFamily: F.bodyBold }}>{`  ×${n}`}</Text> : null}
                </Text>
              )
            })}
          </>
        ) : (
          <Text style={l.peekHint}>{hint}</Text>
        )}
      </View>
    </View>
  )
}

// ---------- 8. Name it ----------
function NameIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    void S.talk("bramble", "All those books have a real name.", { mood: "happy" })
    setTimeout(() => {
      if (!S.alive()) return
      sfx("stamp")
      haptic.press()
    }, 650)
    setTimeout(() => S.confetti(28), 700)
    await sleep(900)
    S.ready()
  })
  return (
    <NameStamp
      kicker="WHAT IT READ IS CALLED"
      title="Training data"
      text="Everything a chatbot read before you met it. It talks like it, only knows what is in it, and repeats its mistakes."
    />
  )
}

// ---------- 9. Beat Glitch ----------
type BossQ = { t: string; a: BookId; why: string }
const BOSS: BossQ[] = [
  {
    t: "ahoy matey, the sea is wild",
    a: "pirates",
    why: "“Ahoy matey” only lives in pirate books.",
  },
  { t: "add two eggs and stir", a: "cooking", why: "Eggs and stirring: that’s Gran’s cookbook." },
  { t: "the sun is a star", a: "space", why: "A true space fact, from Space facts." },
  { t: "the moon is made of cheese", a: "fake", why: "Only my fake book says that. Heh." },
  { t: "the best thing is gold, arr", a: "pirates", why: "Gold and “arr”. Pirate tales!" },
  { t: "pizza is made of cheese", a: "cooking", why: "True! Pizza cheese is the cookbook." },
]
const BOSS_BOOKS: BookId[] = ["pirates", "cooking", "space", "fake"]
const TAUNT = ["Ha! Wrong book.", "Nope! Read it again.", "Heh. Not that one."]
function Boss({ S }: { S: StageApi }) {
  const [queue, setQueue] = useState<BossQ[]>(BOSS)
  const [k, setK] = useState(0)
  const [hits, setHits] = useState(0)
  const [lives, setLives] = useState(3)
  const [marks, setMarks] = useState<Partial<Record<BookId, Mark>>>({})
  const [why, setWhy] = useState("")
  const [won, setWon] = useState(false)
  const lock = useRef(false)
  const st = useRef({ queue: BOSS, k: 0, hits: 0, lives: 3, miss: -1 })

  const show = (q: BossQ[], kk: number) => {
    setMarks({})
    setWhy("")
    S.foot("CONTINUE", { disabled: true, task: "Tap the book it read" })
    if (kk >= q.length) void finish()
    else lock.current = false
  }

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Tap the book it read" })
    void S.talk("glitch", "Which book did it read? Six right before three wrong!", {
      mood: "smug",
      enter: "zoom",
    })
    lock.current = false
  })

  const pick = async (b: BookId) => {
    if (lock.current) return
    lock.current = true
    const s = st.current
    const q = s.queue[s.k]
    if (b === q.a) {
      setMarks({ [b]: "good" })
      s.hits++
      setHits(s.hits)
      pent(s.hits + 1)
      haptic.light()
      S.count(true)
      S.award(6)
      const r = S.rig()
      r?.glitch()
      r?.move("shake")
      r?.mood("oops")
      sfx("glitch")
      s.k++
      await sleep(reduceMotion() ? 100 : 650)
      if (!S.alive()) return
      setK(s.k)
      show(s.queue, s.k)
      return
    }
    setMarks({ [b]: "bad", [q.a]: "good" })
    S.wrong()
    s.lives--
    setLives(s.lives)
    S.rig()?.mood("smug")
    setWhy(q.why)
    if (s.lives <= 0) {
      void S.talk("glitch", "Three misses! I win this round. Again!", { mood: "smug" })
      S.foot("TRY AGAIN", {
        on: () => {
          sfx("tap")
          st.current = { queue: BOSS, k: 0, hits: 0, lives: 3, miss: -1 }
          setQueue(BOSS)
          setK(0)
          setHits(0)
          setLives(3)
          show(BOSS, 0)
        },
      })
      return
    }
    s.queue = [...s.queue, { ...q }]
    setQueue(s.queue)
    s.k++
    s.miss++
    void S.talk("glitch", q.a === "fake" ? "Ha! That was my book." : TAUNT[s.miss % 3], {
      mood: "smug",
    })
    S.foot("GOT IT", {
      on: () => {
        sfx("tap")
        setK(s.k)
        show(s.queue, s.k)
      },
    })
  }

  const finish = async () => {
    lock.current = true
    setWon(true)
    S.rig()?.move("poof")
    sfx("fanfare")
    S.confetti(40)
    await sleep(reduceMotion() ? 0 : 700)
    await S.talk("bramble", "You beat him! You can hear what a chatbot read.", { mood: "happy" })
    S.rig()?.arms("cheer")
    S.ready()
  }

  const q = queue[k]
  const again = k >= BOSS.length
  return (
    <View style={{ gap: 14 }}>
      <View style={l.bossbar}>
        <Text style={l.hpLabel}>GLITCH</Text>
        <View style={l.hpb} accessibilityLabel={`Glitch has ${BOSS.length - hits} health left`}>
          {BOSS.map((_, i) => (
            <View key={i} style={[l.hpSeg, i < BOSS.length - hits && l.hpOn]} />
          ))}
        </View>
        <View style={l.hearts} accessibilityLabel={`${lives} hearts left`}>
          {[0, 1, 2].map((i) => (
            <Icon key={i} xml={i < lives ? IC.heart : IC.heartOff} size={24} />
          ))}
        </View>
      </View>
      <In key={won ? "won" : `${k}-${lives}`} style={l.card}>
        <Text style={l.cardK}>
          {won ? "GLITCH IS OUT OF HEALTH" : again ? "ONE MORE TRY" : "THE CHATBOT SAID"}
        </Text>
        <Text style={l.cardB}>{won ? "You can hear what it read." : `“${q?.t ?? ""}”`}</Text>
      </In>
      {won ? null : (
        <>
          <Grid
            items={BOSS_BOOKS}
            n={2}
            gap={8}
            render={(b) => (
              <Book
                id={b}
                label={b === "fake" ? "Glitch’s book" : undefined}
                onPress={() => void pick(b)}
                mark={marks[b]}
                shake={marks[b] === "bad" ? 1 : 0}
                style={{ minHeight: 48 }}
              />
            )}
          />
          <View style={[l.why, { opacity: why ? 1 : 0 }]}>
            <Text style={l.whyText}>{why || " "}</Text>
          </View>
        </>
      )}
    </View>
  )
}

// ---------- 10. Teach it ----------
function Teach({ S }: { S: StageApi }) {
  useScript(S, () => task(S, "Tap the ideas in order"))
  return (
    <TeachIt
      S={S}
      who="bramble"
      ask="My class thinks chatbots know everything. Help me!"
      steps={[
        "It reads a giant pile of books",
        "It says what it read most",
        "So it repeats it, true or not",
      ]}
      decoys={["It checks facts before it answers", "It only reads true books"]}
      thanks="Splendid! Class dismissed. With a new badge."
      badge="YOU CAN SPOT TRAINING DATA"
    />
  )
}

// ---------- 11. Try it today ----------
function TryIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    await S.talk("mo", "Try this on a real chatbot tonight!", { mood: "happy" })
    S.ready()
  })
  return (
    <TryToday text="Ask a chatbot something lots of people believe, like “Do we only use 10% of our brain?” Then ask: “Is that true, or just something many people wrote?”" />
  )
}

// ---------- 12. Done ----------
function Finish({ S }: { S: StageApi }) {
  return (
    <Done
      S={S}
      nextId={6}
      label="BACK TO THE MAP"
      stickerLabel="YOUR PAGE"
      sticker={`the best thing is ${myWord(S)}`}
      teaser="Next time, you face my word machine. All of it at once!"
    />
  )
}

export const STAGE_L5: StageLevel = {
  id: 5,
  title: "You are what you read",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Two chatbots", Comp: TwoBots },
    { name: "Feed it", Comp: FeedIt },
    { name: "Your page", Comp: YourPage },
    { name: "Outvote the pirates", Comp: Outvote },
    { name: "Fill the gap", Comp: FillGap },
    { name: "Glitch’s trick", Comp: Trick },
    { name: "Name it", Comp: NameIt },
    { name: "Beat Glitch", Comp: Boss },
    { name: "Teach it", Comp: Teach },
    { name: "Try it today", Comp: TryIt },
    { name: "Done", Comp: Finish },
  ],
}

/** For the map and the classic level list. */
export const L5_SUB = "Feed it new books, it changes"

const l = StyleSheet.create({
  bk: {
    alignItems: "center",
    borderBottomColor: "rgba(0,0,0,0.35)",
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 11,
    borderColor: "transparent",
    borderLeftColor: "rgba(0,0,0,0.28)",
    borderLeftWidth: 6,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 11,
    borderWidth: 0,
    flexDirection: "row",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  bkSmall: { minHeight: 26, paddingHorizontal: 6 },
  bkText: { color: INK, flexShrink: 1, fontFamily: F.display, fontSize: 13.5 },
  bossbar: { alignItems: "center", alignSelf: "stretch", flexDirection: "row", gap: 10 },
  card: {
    alignItems: "center",
    backgroundColor: "#FFF7D6",
    borderBottomColor: C.sunB,
    borderBottomWidth: 5,
    borderRadius: 20,
    gap: 4,
    justifyContent: "center",
    minHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardB: { color: INK, fontFamily: F.display, fontSize: 22, lineHeight: 27, textAlign: "center" },
  cardK: { color: "#8a6d00", fontFamily: F.bodyBold, fontSize: 11, letterSpacing: 1.3 },
  door: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: "#1C3550",
    borderColor: C.cyanB,
    borderRadius: 12,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 88,
  },
  doorOpen: {
    backgroundColor: C.deep,
    borderBottomWidth: 5,
    borderColor: "#7A5230",
    justifyContent: "flex-end",
    paddingTop: 6,
  },
  doorT: { color: C.white, fontFamily: F.display, fontSize: 11, paddingBottom: 4 },
  doorTap: { borderColor: C.cyan, borderWidth: 3 },
  doorText: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 12,
    letterSpacing: 1,
    lineHeight: 16,
    textAlign: "center",
  },
  goal: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: C.s2,
    borderColor: "transparent",
    borderRadius: 999,
    borderWidth: 2,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  goalB: { color: C.lime, fontSize: 14, letterSpacing: 0.3 },
  goalK: { color: C.muted, fontFamily: F.display, fontSize: 12, letterSpacing: 1 },
  hearts: { flexDirection: "row", gap: 4 },
  hpLabel: { color: C.pink, fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 1.2 },
  hpOn: { backgroundColor: C.pink },
  hpSeg: { backgroundColor: C.s2, borderRadius: 4, flex: 1, height: 12 },
  hpb: { flex: 1, flexDirection: "row", gap: 3 },
  mach: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 20,
    borderWidth: 2,
    flex: 1,
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  machLab: { color: C.dim, fontFamily: F.display, fontSize: 11, letterSpacing: 1.3 },
  mark: { backgroundColor: C.sun, color: INK, fontFamily: F.bodyBold },
  nobk: {
    alignItems: "center",
    borderColor: C.muted,
    borderRadius: 11,
    borderStyle: "dashed",
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 34,
  },
  nobkText: { color: C.muted, fontFamily: F.display, fontSize: 13, letterSpacing: 0.8 },
  page: {
    backgroundColor: "#FFF7D6",
    borderBottomColor: C.sunB,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 18,
    borderBottomWidth: 5,
    borderLeftColor: "#E8C66A",
    borderLeftWidth: 8,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 18,
    marginHorizontal: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    transform: [{ rotate: "-1.2deg" }],
  },
  pageIn: {
    backgroundColor: C.white,
    borderColor: C.sunB,
    borderRadius: 10,
    borderStyle: "dashed",
    borderWidth: 2,
    color: INK,
    fontFamily: F.display,
    fontSize: 22,
    minWidth: 140,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pageK: {
    color: "#8a6d00",
    fontFamily: F.bodyBold,
    fontSize: 11,
    letterSpacing: 1.3,
    marginBottom: 6,
  },
  pageLn: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pageT: { color: INK, fontFamily: F.display, fontSize: 24 },
  pageWord: { borderBottomColor: C.sunB, borderBottomWidth: 3, color: "#2a7a00" },
  pbtn: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: "row",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  pbtnText: { fontFamily: F.display, fontSize: 16, letterSpacing: 0.5 },
  peek: {
    backgroundColor: "#FFF7D6",
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 16,
    borderLeftColor: "#E8C66A",
    borderLeftWidth: 8,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 16,
    gap: 4,
    justifyContent: "center",
    minHeight: 112,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  peekHd: { alignItems: "center", flexDirection: "row", gap: 8, justifyContent: "space-between" },
  peekHint: {
    color: "#6d5a1f",
    fontFamily: F.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    textAlign: "center",
  },
  peekK: {
    color: "#8a6d00",
    flexShrink: 1,
    fontFamily: F.bodyBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  peekP: { color: INK, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  q: { color: C.white, fontFamily: F.display, fontSize: 18, lineHeight: 22, textAlign: "center" },
  say: {
    alignItems: "baseline",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  sayW: { color: C.white, fontFamily: F.display },
  sbtn: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderBottomWidth: 6,
    borderColor: C.line,
    borderRadius: 30,
    borderWidth: 2,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  sbtnText: { color: C.white, fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  scr: {
    alignSelf: "stretch",
    backgroundColor: C.deep,
    borderColor: C.line,
    borderRadius: 12,
    borderWidth: 2,
    gap: 2,
    justifyContent: "center",
    minHeight: 72,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  scrA: { color: C.lime, fontFamily: F.display, fontSize: 25, minHeight: 30, textAlign: "center" },
  scrQ: { color: C.muted, fontFamily: F.bodySemi, fontSize: 13.5, textAlign: "center" },
  shelf: {
    backgroundColor: C.s1,
    borderBottomColor: "#7A5230",
    borderBottomWidth: 6,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2,
    marginHorizontal: 4,
    paddingBottom: 10,
    paddingHorizontal: 8,
    paddingTop: 12,
  },
  shelfLab: {
    backgroundColor: "#7A5230",
    borderRadius: 999,
    color: "#FFF7D6",
    fontFamily: F.display,
    fontSize: 10.5,
    left: 12,
    letterSpacing: 1,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 1,
    position: "absolute",
    top: -10,
  },
  slot: {
    alignItems: "center",
    borderColor: C.line,
    borderRadius: 9,
    borderStyle: "dashed",
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 34,
  },
  slotText: { color: C.dim, fontFamily: F.display, fontSize: 10.5, letterSpacing: 0.8 },
  snum: { color: C.cyan, fontFamily: F.display, fontSize: 44, minWidth: 64, textAlign: "center" },
  spine: {
    alignItems: "center",
    borderRadius: 4,
    justifyContent: "center",
    paddingVertical: 4,
    width: 30,
  },
  stepper: { alignItems: "center", flexDirection: "row", gap: 18, justifyContent: "center" },
  tFill: { borderRadius: 6, height: "100%" },
  tN: { color: C.white, fontFamily: F.display, fontSize: 14, textAlign: "right", width: 22 },
  tNone: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    textAlign: "center",
  },
  tRow: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 22 },
  tTrack: { backgroundColor: C.s2, borderRadius: 6, flex: 1, height: 14, overflow: "hidden" },
  tWord: { color: C.white, fontFamily: F.display, fontSize: 14, width: 60 },
  tal: { gap: 4, justifyContent: "center", marginHorizontal: 8, minHeight: 74 },
  team: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2,
    flexDirection: "row",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  teamBk: { borderTopLeftRadius: 3, borderTopRightRadius: 3, height: 24, width: 13 },
  teamBks: { flex: 1, flexDirection: "row", gap: 3, overflow: "hidden" },
  teamN: { color: C.sun, fontFamily: F.display, fontSize: 18, textAlign: "right" },
  teamW: { color: C.white, fontFamily: F.display, fontSize: 16, width: 62 },
  them: {
    alignSelf: "flex-start",
    backgroundColor: C.s2,
    borderColor: "transparent",
    borderRadius: 16,
    borderTopLeftRadius: 4,
    borderWidth: 2,
    maxWidth: "94%",
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  themBad: { backgroundColor: "#4A1F33", borderColor: C.pink },
  themOk: { backgroundColor: "#2A4A20", borderColor: C.lime },
  themText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15 },
  why: {
    backgroundColor: C.s1,
    borderColor: C.sun,
    borderRadius: 16,
    borderWidth: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  whyText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
})
