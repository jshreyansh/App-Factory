/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, level 4: "Look back further" (the context window). You tell a chatbot your name,
 * send Coach Tusk's drills, and it forgets you. Then you watch your name slide out of its
 * window, stretch the 10-text machine's memory, play Window watch for stars (with a twist round
 * in pieces), rescue Mo's rule, pack a fresh chat with only what matters, and beat Glitch.
 *
 * Written for the one-line-at-a-time talker: at most two lines before a toy is live, every toy
 * screen shows its task on the main button, and lines mid-screen (`now`) only answer a move.
 */
import { useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"

import type { Who } from "../cast/cast"
import { LIBRARY } from "../engine"
import { haptic } from "../haptics"
import { good, pent, sfx } from "../sound"
import { C, F } from "../ui"
import {
  Bar,
  Icon,
  IC,
  In,
  NameStamp,
  Opt,
  Pill,
  reduceMotion,
  type SayOpts,
  sleep,
  TryToday,
} from "./kit"
import { chopText, chopWord } from "./level3"
import { Choice, Done, Intro, TeachIt, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"

const wait = (ms: number) => sleep(reduceMotion() ? 0 : ms)

/** A line that answers what the player just did: it doesn't wait behind an unread line. */
function now(S: StageApi, who: Who, text: string, opts: SayOpts = {}) {
  return S.talk(who, text, { now: true, ...opts } as SayOpts)
}

/** The main button greyed out, showing what to do on this screen. */
function task(S: StageApi, text: string, label = "CONTINUE") {
  S.foot(label, { disabled: true, task: text } as Parameters<StageApi["foot"]>[1])
}

const IC4 = {
  chat: '<svg viewBox="0 0 48 48"><path d="M8 10h32a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H22l-9 7v-7H8a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4z" fill="#4FD8FF"/><g fill="#15122E"><circle cx="16" cy="22" r="2.6"/><circle cx="24" cy="22" r="2.6"/><circle cx="32" cy="22" r="2.6"/></g></svg>',
  scroll:
    '<svg viewBox="0 0 48 48"><rect x="10" y="4" width="28" height="40" rx="5" fill="#FF5CA8"/><g stroke="#FFF7D6" stroke-width="3" stroke-linecap="round"><path d="M16 12h16M16 19h16M16 26h16M16 33h10"/></g></svg>',
  spark:
    '<svg viewBox="0 0 48 48"><path d="M24 4l4.5 13.5L42 22l-13.5 4.5L24 40l-4.5-13.5L6 22l13.5-4.5z" fill="#C8F560"/><circle cx="39" cy="8" r="3" fill="#FFD23F"/><circle cx="9" cy="40" r="2.5" fill="#4FD8FF"/></svg>',
  book: IC.book,
}
const STAR_DIM =
  '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.9L22 12l-7.4 3.1L12 22l-2.6-6.9L2 12l7.4-3.1z" fill="#C9C3EE"/></svg>'

/** A short shake for a wrong tap: bump the key to play it. */
function useWob(key: number) {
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
  return useRef(
    v.interpolate({
      inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
      outputRange: [0, -7, 7, -5, 3, 0],
    }),
  ).current
}

// ---------- the machine's window ----------
type Kind = "me" | "bot" | "tusk" | "glitch" | "mo"
type Row = { id: number; kind: Kind; text: string; key?: boolean; rule?: boolean }
const LAB: Record<Kind, string> = {
  me: "YOU",
  bot: "BOT",
  tusk: "TUSK",
  glitch: "GLITCH",
  mo: "MO",
}
const LAB_C: Record<Kind, string> = {
  me: C.cyan,
  mo: C.cyan,
  bot: C.dim,
  tusk: C.sun,
  glitch: C.pink,
}

/** A chat seen through the machine's window: the newest `cap` rows sit inside a lit frame,
 *  older rows sit above it, dashed and marked forgotten. */
function Window({
  rows,
  cap,
  maxOut = 3,
  onTapOut,
  wob,
}: {
  rows: Row[]
  cap: number
  maxOut?: number
  onTapOut?: (r: Row) => void
  wob?: { id: number; n: number }
}) {
  const inside = rows.slice(-cap)
  const outs = rows.slice(0, Math.max(0, rows.length - cap)).slice(-maxOut)
  return (
    <View style={l.win}>
      {outs.map((r) => (
        <OutRow key={`o${r.id}`} r={r} onPress={onTapOut} wob={wob?.id === r.id ? wob.n : 0} />
      ))}
      <View style={[l.frame, { minHeight: cap * 32 + 18 }]}>
        <Text style={l.frameLab}>{`IT CAN SEE ${cap}`}</Text>
        {inside.map((r) => (
          <In key={`i${r.id}`} from={14} style={[l.row, r.key && l.rowKey]}>
            <Text style={[l.rowLab, { color: LAB_C[r.kind] }]}>{LAB[r.kind]}</Text>
            <Text style={l.rowText}>{r.text}</Text>
          </In>
        ))}
      </View>
    </View>
  )
}
function OutRow({ r, onPress, wob }: { r: Row; onPress?: (r: Row) => void; wob: number }) {
  const x = useWob(wob)
  const body = (
    <Animated.View
      style={[
        l.row,
        l.rowOut,
        r.key && { borderColor: C.pink, opacity: 0.85 },
        onPress && { opacity: 1, borderColor: C.cyan },
        { transform: [{ translateX: x }] },
      ]}
    >
      <Text style={[l.rowLab, { color: C.dim }]}>{LAB[r.kind]}</Text>
      <Text style={[l.rowText, { color: C.dim, flex: 1 }]} numberOfLines={1}>
        {r.text}
      </Text>
      <Text style={l.forgot}>FORGOTTEN</Text>
    </Animated.View>
  )
  // Always the same tree, so the shake never loses its view when the row turns tappable.
  return (
    <Pressable
      accessible={!!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={onPress ? `Send again: ${r.text}` : undefined}
      disabled={!onPress}
      onPress={() => onPress?.(r)}
    >
      {body}
    </Pressable>
  )
}

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  return (
    <Intro
      S={S}
      who="tusk"
      kick="WORLD 1 · LEVEL 4"
      title="Look back further"
      sub="Why does a chatbot forget what you told it at the start of a long chat?"
      learn="Why long chats make a chatbot forget"
      goal="Know when to start a fresh chat, and what to put in it"
    />
  )
}

// ---------- 2. Tell it your name ----------
type CMsg = { id: number; cls: "them" | "me" | "tk" | "lost" | "typing"; text: string }
const DRILLS = [
  "Plan 10 laps of front crawl.",
  "Add 5 dives.",
  "Add a kick drill.",
  "Finish with a slow cool down.",
]
const DRILL_REPLIES = [
  "Done! 10 laps of front crawl.",
  "Added 5 dives!",
  "Kick drill added!",
  "Cool down added. Great plan!",
]
function TellName({ S }: { S: StageApi }) {
  const [msgs, setMsgs] = useState<CMsg[]>([
    { id: 1, cls: "them", text: "Hi! I’m a chatbot. What’s your name?" },
  ])
  const [text, setText] = useState("")
  const [mode, setMode] = useState<"type" | "drill" | "ask" | "none">("type")
  const [di, setDi] = useState(0)
  const busy = useRef(false)
  const id = useRef(1)

  const add = (cls: CMsg["cls"], t: string) =>
    setMsgs((m) => [...m.filter((x) => x.cls !== "typing"), { id: ++id.current, cls, text: t }])
  const reply = async (t: string, cls: CMsg["cls"] = "them") => {
    add("typing", "")
    await wait(650)
    if (!S.alive()) return
    add(cls, t)
    sfx("pop")
  }

  useScript(S, () => {
    task(S, "Type your name and send it")
    void S.talk("tusk", "Welcome! First, tell this chatbot your name.", { mood: "happy" })
  })

  const send = async () => {
    const v = text.trim().replace(/[<>&"]/g, "")
    if (!v || busy.current) return
    busy.current = true
    const name = v.charAt(0).toUpperCase() + v.slice(1)
    S.data.name = name
    sfx("whoosh")
    haptic.light()
    setMode("none")
    add("me", `I’m ${name}.`)
    await wait(200)
    await reply(`Nice to meet you, ${name}!`)
    if (!S.alive()) return
    S.right(10)
    setMode("drill")
    task(S, "Send all 4 of Tusk’s drills")
    busy.current = false
    void now(S, "tusk", "Now send my swim drills. All four!", { mood: "happy" })
  }

  const drill = async () => {
    if (busy.current) return
    busy.current = true
    add("tk", DRILLS[di])
    sfx("whoosh")
    haptic.tick()
    await wait(200)
    await reply(DRILL_REPLIES[di])
    if (!S.alive()) return
    S.rig()?.move("hop")
    const n = di + 1
    setDi(n)
    busy.current = false
    if (n >= 4) {
      setMode("ask")
      task(S, "Ask it your name")
    }
  }

  const ask = async () => {
    if (busy.current) return
    busy.current = true
    setMode("none")
    sfx("select")
    add("me", "What’s my name?")
    await reply("Sorry, I don’t know your name. Want to tell me?", "lost")
    if (!S.alive()) return
    sfx("sad")
    S.rig()?.move("shake")
    await now(S, "tusk", "It forgot you! And you told it first!", { mood: "wow" })
    S.ready("SEE WHY")
  }

  return (
    <View style={l.chat}>
      {msgs.map((m) => (
        <In
          key={m.id}
          from={m.cls === "me" || m.cls === "tk" ? 16 : 8}
          style={[
            l.msg,
            m.cls === "me" || m.cls === "tk" ? l.msgMe : l.msgThem,
            m.cls === "tk" && { backgroundColor: C.sun },
            m.cls === "lost" && { backgroundColor: "#4A1F33", borderColor: C.pink, borderWidth: 2 },
          ]}
        >
          {m.cls === "tk" ? <Text style={l.msgSmall}>TUSK</Text> : null}
          <Text
            style={[
              l.msgText,
              (m.cls === "me" || m.cls === "tk") && { color: C.night },
              m.cls === "lost" && { fontFamily: F.bodyBold },
            ]}
          >
            {m.cls === "typing" ? "…" : m.text}
          </Text>
        </In>
      ))}
      {mode === "type" ? (
        <View style={l.field}>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t)
              sfx("tick")
            }}
            onSubmitEditing={() => void send()}
            placeholder="Type your name"
            placeholderTextColor={C.dim}
            maxLength={16}
            autoCorrect={false}
            autoCapitalize="words"
            spellCheck={false}
            autoComplete="off"
            returnKeyType="send"
            style={l.fieldInput}
            accessibilityLabel="Type your name"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            onPress={() => void send()}
            style={[l.send, text.trim() ? { backgroundColor: C.cyan } : null]}
          >
            <Icon xml={IC.send} size={18} />
          </Pressable>
        </View>
      ) : mode === "drill" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Send Tusk’s drill ${di + 1} of 4`}
          onPress={() => void drill()}
          style={({ pressed }) => [l.drill, pressed && { borderBottomWidth: 1, marginTop: 3 }]}
        >
          <Text style={l.drillText}>{`SEND TUSK’S DRILL ${di + 1} OF 4 ▸`}</Text>
        </Pressable>
      ) : mode === "ask" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask: What’s my name?"
          onPress={() => void ask()}
          style={l.ask}
        >
          <Text style={l.askText}>Ask: “What’s my name?”</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

// ---------- 3. Its window ----------
function ItsWindow({ S }: { S: StageApi }) {
  const name = String(S.data.name ?? "Sam")
  const [rows, setRows] = useState<Row[]>([
    { id: 1, kind: "me", text: `I’m ${name}.`, key: true },
    { id: 2, kind: "bot", text: `Nice to meet you, ${name}!` },
  ])
  const [qi, setQi] = useState(0)
  const [gone, setGone] = useState(false)
  const busy = useRef(false)
  const Q: [Kind, string][] = [
    ["tusk", "Plan 10 laps of front crawl."],
    ["bot", "Done! 10 laps of front crawl."],
    ["tusk", "Add 5 dives."],
    ["bot", "Added 5 dives!"],
  ]

  useScript(S, () => {
    task(S, "Tap NEXT MESSAGE, watch your name")
    void S.talk("bramble", "The lit frame is all it can see. Watch your name.", { mood: "ask" })
  })

  const next = async () => {
    if (busy.current || qi >= Q.length) return
    const [k, t] = Q[qi]
    const n = qi + 1
    const all = [...rows, { id: rows.length + 1, kind: k, text: t }]
    setRows(all)
    setQi(n)
    sfx("whoosh")
    haptic.tick()
    if (all.length > 5) {
      busy.current = true
      S.data.forgot = n
      sfx("sad")
      haptic.wrong()
      await wait(350)
      if (!S.alive()) return
      await now(S, "bramble", "Your name slid out! Deleted, or just out of view?", { mood: "wow" })
      if (!S.alive()) return
      setGone(true)
      task(S, "Pick one, then CHECK")
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Window rows={rows} cap={5} />
      {gone ? (
        <Choice
          S={S}
          keep
          options={["Out of view", "Deleted"]}
          answer="Out of view"
          explainR="Yes. The whole chat is still there. It only sees the newest messages, and your name slid out of view."
          explainW="Nothing was deleted. It only sees the newest messages, and your name slid out of view."
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show the next message"
          onPress={() => void next()}
          disabled={busy.current}
          style={({ pressed }) => [l.next, pressed && { borderBottomWidth: 1, marginTop: 3 }]}
        >
          <Text style={l.nextText}>NEXT MESSAGE ▸</Text>
        </Pressable>
      )}
    </View>
  )
}

// ---------- 4. Look back further ----------
/** What the 10 texts say after these words, biggest first. */
function countsAfter(ctx: string[]): [string, number][] {
  const m: Record<string, number> = {}
  for (const line of LIBRARY) {
    const t = line.split(" ")
    for (let i = 0; i + ctx.length < t.length; i++) {
      if (ctx.every((w, j) => t[i + j] === w)) {
        const n = t[i + ctx.length]
        m[n] = (m[n] ?? 0) + 1
      }
    }
  }
  return Object.entries(m).sort((a, b) => b[1] - a[1])
}
const CTX = ["my", "dog", "is"]
function LookBack({ S }: { S: StageApi }) {
  const [n, setN] = useState(1)
  const [won, setWon] = useState(false)
  const [w, setW] = useState(1)
  const wonRef = useRef(false)
  const nRef = useRef(1)

  const ctx = CTX.slice(3 - n)
  const rows = countsAfter(ctx)
  const tie = rows.length > 1 && rows[0][1] === rows[1][1]
  const top = tie ? "?" : rows[0][0]

  useScript(S, () => {
    task(S, "Slide its memory back to 3 words")
    void S.talk("mo", "My dog is *loud*. Why does my phone say soft?", { mood: "confused" })
  })

  const set = (v: number) => {
    if (wonRef.current || v === nRef.current) return
    nRef.current = v
    setN(v)
    pent(v * 2)
    haptic.tick()
    const r = countsAfter(CTX.slice(3 - v))
    const isTie = r.length > 1 && r[0][1] === r[1][1]
    if (isTie) S.mood("confused")
    else if (r[0][0] === "loud") {
      wonRef.current = true
      setWon(true)
      S.right(15)
      void (async () => {
        await now(S, "mo", "*Loud!* That’s my dog! It looked further back.", { mood: "happy" })
        S.rig()?.move("hop")
        S.ready()
      })()
    } else S.mood("oops")
  }
  const setRef = useRef(set)
  setRef.current = set
  const wRef = useRef(1)
  wRef.current = w
  const pick = (x: number) =>
    setRef.current(Math.max(1, Math.min(3, Math.floor((x / wRef.current) * 3) + 1)))
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => pick(e.nativeEvent.locationX),
      onPanResponderMove: (e) => pick(e.nativeEvent.locationX),
    }),
  ).current

  const note =
    n === 1
      ? "After just “is”, it read “soft” most."
      : tie
        ? "After “dog is”: loud once, soft once. A tie!"
        : "After “my dog is”, it only ever read “loud”."
  return (
    <View style={{ gap: 14 }}>
      <View style={l.sent}>
        {CTX.map((wd, i) => {
          const seen = i >= 3 - n
          return (
            <Text key={wd} style={[l.sentWord, seen && l.sentSeen, i === 3 - n && l.sentFirst]}>
              {wd}
            </Text>
          )
        })}
        <Text
          style={[
            l.sentWord,
            l.sentSeen,
            l.sentSlot,
            { color: won ? C.lime : tie ? C.sun : C.pink },
          ]}
        >
          {top}
        </Text>
      </View>
      <View style={l.libhead}>
        <Text style={l.libheadL}>IT REMEMBERS</Text>
        <Text style={l.libheadR}>{n === 1 ? "1 WORD" : `${n} WORDS`}</Text>
      </View>
      <View
        style={l.track}
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width || 1)}
        accessibilityRole="adjustable"
        accessibilityLabel="How many words it remembers"
        accessibilityValue={{ min: 1, max: 3, now: n }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          set(e.nativeEvent.actionName === "increment" ? Math.min(3, n + 1) : Math.max(1, n - 1))
        }
        {...pan.panHandlers}
      >
        <View style={l.trackLine} pointerEvents="none" />
        <View
          style={[l.trackFill, { width: Math.max(0, ((n - 1) / 2) * (w - 40)) }]}
          pointerEvents="none"
        />
        {[1, 2, 3].map((v) => (
          <View key={v} style={l.stop} pointerEvents="none">
            <View style={[l.knob, v <= n && l.knobOn, v === n && l.knobNow]} />
          </View>
        ))}
      </View>
      <View style={l.ticks}>
        {[1, 2, 3].map((v) => (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityLabel={`Remember ${v} ${v === 1 ? "word" : "words"}`}
            onPress={() => set(v)}
            hitSlop={8}
          >
            <Text style={[l.tick, v === n && { color: C.lime }]}>
              {v === 1 ? "1 WORD" : `${v} WORDS`}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 5 }}>
        {rows.slice(0, 3).map(([wd, c], i) => (
          <Bar key={wd} word={wd} n={c} max={rows[0][1]} top={!tie && i === 0} />
        ))}
      </View>
      <Text style={l.note}>{note}</Text>
    </View>
  )
}

// ---------- 5. Window watch ----------
type Round = { n: number; words: string[]; why: string; train?: boolean; twist?: boolean }
function makeRounds(name: string): Round[] {
  const pre = chopText("my name is")
  const nm = chopWord(name).length ? chopWord(name) : ["sam"]
  const pcs = [...pre, ...nm, ...chopText("and i love my dog")]
  const ans = nm.length >= 2 ? pre.length + 1 : pre.length + nm.length
  return [
    {
      n: 4,
      words: "my dog is loud and my cat is soft".split(" "),
      why: "Count back four: soft, is, cat, my.",
      train: true,
    },
    {
      n: 7,
      words: "my name is Mo and today I want to plan a party".split(" "),
      why: "Seven back is “today”. It forgot Mo’s name!",
    },
    {
      n: 8,
      words: "always talk like a pirate ok now tell me about the moon and stars".split(" "),
      why: "Eight back is “now”. The pirate rule fell out!",
    },
    {
      n: pcs.length - ans,
      words: pcs,
      why:
        nm.length >= 2
          ? "Only part of your name fits! Windows count pieces."
          : "Your name just missed it! Windows count pieces.",
      twist: true,
    },
  ]
}
function WindowWatch({ S }: { S: StageApi }) {
  const [R] = useState(() => makeRounds(String(S.data.name ?? "Sam")))
  const [r, setR] = useState(0)
  const [pick, setPick] = useState(-1)
  const [lit, setLit] = useState(-1)
  const [got, setGot] = useState(0)
  const [stars, setStars] = useState(0)
  const pickRef = useRef(-1)
  const locked = useRef(false)
  const Rn = R[r]
  const ans = Rn.words.length - Rn.n
  const unit = Rn.twist ? "PIECES" : "WORDS"
  const done = got > 0

  const taskFor = (x: Round) =>
    x.twist ? "Tap the first piece it still sees" : "Tap the first word it still sees"

  useScript(S, () => {
    task(S, taskFor(R[0]), "LOCK IN")
    void S.talk("tusk", "Window watch! Tap the first word it can still see.", { mood: "stern" })
  })

  const choose = (i: number) => {
    if (locked.current) return
    pickRef.current = i
    setPick(i)
    sfx("select")
    haptic.tick()
    S.mood("wait")
    S.foot("LOCK IN", { on: () => void lockRef.current() })
  }

  const lock = async () => {
    if (locked.current || pickRef.current < 0) return
    locked.current = true
    task(S, "Watch the window light up", "LOCK IN")
    sfx("select")
    const words = Rn.words
    for (let i = words.length - 1; i >= ans; i--) {
      setLit(i)
      pent(Math.min(12, words.length - i))
      await wait(130)
      if (!S.alive()) return
    }
    await wait(200)
    const off = Math.abs(pickRef.current - ans)
    const g = off === 0 ? 3 : off === 1 ? 2 : 1
    const total = stars + g
    setGot(g)
    setStars(total)
    for (let i = 0; i < g; i++) setTimeout(() => S.alive() && sfx("coin"), 250 + i * 220)
    if (off === 0) S.right(15)
    else if (off === 1) {
      S.count(true)
      S.award(8)
      good(S.combo())
    } else {
      S.count(false)
      S.resetCombo()
      sfx("bad")
    }
    const lead = off === 0 ? "Bang on! " : off === 1 ? "So close! " : "Not quite. "
    const nr = r + 1
    if (nr < R.length) {
      await now(S, "tusk", lead + Rn.why, { mood: off <= 1 ? "happy" : "stern" })
      if (!S.alive()) return
      S.ready(R[nr].twist ? "TWIST ROUND" : "NEXT ROUND", () => {
        sfx("tap")
        setR(nr)
        setPick(-1)
        pickRef.current = -1
        setLit(-1)
        setGot(0)
        locked.current = false
        task(S, taskFor(R[nr]), "LOCK IN")
        if (R[nr].twist)
          void now(S, "tusk", "Twist! Real windows count *pieces*, not words.", { mood: "wow" })
      })
    } else {
      await now(S, "tusk", `${lead}${Rn.why} ${total} of ${R.length * 3} stars!`, {
        mood: off <= 1 ? "proud" : "stern",
      })
      if (!S.alive()) return
      S.rig()?.arms("cheer")
      S.ready()
    }
  }
  const lockRef = useRef(lock)
  lockRef.current = lock

  const head = Rn.twist ? "TWIST ROUND" : Rn.train ? "TRAINING ROUND" : `ROUND ${r + 1} OF 4`
  const long = Rn.words.length > 12
  const fromHere = pick >= 0 ? Rn.words.length - pick : 0
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <Pill icon={IC.star}>{`${head} · ${stars}`}</Pill>
      <Text style={l.rule}>
        IT SEES THE LAST <Text style={{ color: C.lime }}>{`${Rn.n} ${unit}`}</Text>
      </Text>
      <View style={l.text}>
        {Rn.words.map((wd, i) => {
          const seen = lit >= 0 && i >= lit
          const goneW = done && i < ans
          return (
            <Pressable
              key={`${r}-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`${Rn.twist ? "Piece" : "Word"} ${i + 1}: ${wd}`}
              disabled={lit >= 0}
              onPress={() => choose(i)}
              style={[
                l.wd,
                Rn.twist && l.pc,
                Rn.twist && i % 2 === 1 && { backgroundColor: "rgba(79,216,255,0.12)" },
                pick === i && l.wdSel,
                seen && l.wdSeen,
                pick === i && seen && { borderColor: C.lime },
                pick === i && goneW && { borderColor: C.pink, opacity: 0.6 },
                goneW && pick !== i && { opacity: 0.3 },
              ]}
            >
              <Text
                style={[
                  l.wdText,
                  (long || Rn.twist) && { fontSize: 17 },
                  seen && { color: C.lime },
                ]}
              >
                {wd}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <Text style={l.hint}>
        {Rn.train && pick >= 0 && !done
          ? `FROM THERE TO THE END: ${fromHere} WORD${fromHere === 1 ? "" : "S"}`
          : " "}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, minHeight: 44 }}>
        {done
          ? [0, 1, 2].map((i) => (
              <In key={i} delay={250 + i * 220}>
                <View style={{ opacity: i < got ? 1 : 0.25 }}>
                  <Icon xml={i < got ? IC.star : STAR_DIM} size={40} />
                </View>
              </In>
            ))
          : null}
      </View>
    </View>
  )
}

// ---------- 6. Glitch's trick ----------
function Trick({ S }: { S: StageApi }) {
  const [rows, setRows] = useState<Row[]>([])
  const [live, setLive] = useState(false)
  const [wob, setWob] = useState({ id: -1, n: 0 })
  const fixing = useRef(false)
  const id = useRef(0)
  const add = (kind: Kind, text: string, extra: Partial<Row> = {}) =>
    setRows((rs) => [...rs, { id: ++id.current, kind, text, ...extra }])

  useScript(S, async () => {
    task(S, "Watch the chat")
    await S.talk("mo", "I gave it a rule: call me *Captain* Mo!", { mood: "happy" })
    if (!S.alive()) return
    add("mo", "Always call me Captain Mo.", { rule: true })
    sfx("whoosh")
    await wait(600)
    add("bot", "Aye aye, Captain Mo!")
    sfx("pop")
    await wait(700)
    for (const [k, t] of [
      ["glitch", "What’s 2 + 2?"],
      ["bot", "4!"],
      ["glitch", "Blah blah blah."],
    ] as [Kind, string][]) {
      if (!S.alive()) return
      add(k, t)
      sfx(k === "bot" ? "pop" : "glitch")
      await wait(560)
    }
    add("mo", "Hi! Who am I?")
    sfx("whoosh")
    await wait(650)
    add("bot", "Hi Mo!", { key: true })
    sfx("sad")
    S.mood("oops")
    await wait(300)
    await S.talk("glitch", "Heh! His rule fell out of its window.", {
      mood: "smug",
      enter: "zoom",
    })
    if (!S.alive()) return
    setLive(true)
    task(S, "Tap the lost rule to send it again")
  })

  const tapOut = async (r: Row) => {
    if (fixing.current || !live) return
    if (!r.rule) {
      setWob((w) => ({ id: r.id, n: w.n + 1 }))
      S.wrong()
      void now(
        S,
        "bramble",
        r.kind === "glitch"
          ? "That’s Glitch’s junk. Find Mo’s rule."
          : "That’s an old answer. Send the rule itself.",
        { mood: "oops" },
      )
      return
    }
    fixing.current = true
    setLive(false)
    S.right(15)
    S.foot("CONTINUE", { disabled: true })
    add("mo", "Remember: call me Captain Mo.")
    sfx("whoosh")
    await wait(650)
    if (!S.alive()) return
    add("bot", "Aye aye, Captain Mo!")
    good(S.combo())
    if (S.rig()?.who === "glitch") S.rig()?.move("poof")
    sfx("glitch")
    await wait(450)
    await now(S, "bramble", "Long chat? *Say the important thing again.*", { mood: "happy" })
    S.ready()
  }

  return (
    <Window rows={rows} cap={4} onTapOut={live ? (r) => void tapOut(r) : undefined} wob={wob} />
  )
}

// ---------- 7. Name it ----------
function NameIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    void S.talk("bramble", "That frame has a real name.", { mood: "happy" })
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
      kicker="THE WINDOW IS CALLED"
      title="Context window"
      text="How much chat it can see at once, counted in tokens. Big ones fit a book. Older stuff slides out."
    />
  )
}

// ---------- 8. Fresh start ----------
const KEYS = ["Party is Sat at 4", "Mo turns 9", "Pirate party"]
const TILES = [
  "Party is Sat at 4",
  "lol ok",
  "Mo turns 9",
  "What’s 2 + 2?",
  "Pirate party",
  "Thanks!",
]
function FreshStart({ S }: { S: StageApi }) {
  const [fill, setFill] = useState<(string | null)[]>([null, null, null])
  const [bad, setBad] = useState<number[]>([])
  const [won, setWon] = useState(false)
  const [answer, setAnswer] = useState<string | null>(null)
  const fillRef = useRef(fill)
  fillRef.current = fill

  const NEED = "Pick 3 things the new chat needs"
  const paint = (f: (string | null)[]) => {
    setFill(f)
    if (f.every(Boolean)) S.foot("CHECK", { on: () => void checkRef.current() })
    else task(S, NEED, "CHECK")
  }

  useScript(S, () => {
    task(S, NEED, "CHECK")
    void S.talk("mo", "My party chat is huge. It keeps mixing things up!", { mood: "oops" })
  })

  const tapTile = (t: string) => {
    const f = fillRef.current
    if (won || f.includes(t)) return
    const i = f.indexOf(null)
    if (i < 0) return
    sfx("select")
    haptic.tick()
    setBad([])
    paint(f.map((x, j) => (j === i ? t : x)))
  }
  const clear = (i: number) => {
    const f = fillRef.current
    if (won || !f[i]) return
    sfx("pop")
    setBad([])
    paint(f.map((x, j) => (j === i ? null : x)))
  }
  const check = async () => {
    const f = fillRef.current
    const wrongI = f.map((t, i) => (t && KEYS.includes(t) ? -1 : i)).filter((i) => i >= 0)
    if (!wrongI.length) {
      setWon(true)
      S.right(20)
      task(S, "Read its answer", "CHECK")
      await wait(600)
      if (!S.alive()) return
      setAnswer("A pirate party for a 9 year old, Saturday at 4. Arrr!")
      good(S.combo())
      await now(S, "mo", "It gets it now! *Fresh chat, important stuff first.*", { mood: "happy" })
      S.rig()?.move("hop")
      S.ready()
      return
    }
    S.wrong()
    setBad(wrongI)
    const first = f[wrongI[0]]
    void now(S, "bramble", `“${first}” won’t help it. Pick what it must know.`, { mood: "oops" })
    setTimeout(() => {
      if (!S.alive()) return
      setBad([])
      paint(fillRef.current.map((x, j) => (wrongI.includes(j) ? null : x)))
    }, 700)
  }
  const checkRef = useRef(check)
  checkRef.current = check

  return (
    <View style={{ gap: 10 }}>
      {!won ? (
        <View style={l.old}>
          <Text style={[l.boxLab, { backgroundColor: C.s2, color: C.muted }]}>
            OLD CHAT · 300 MESSAGES
          </Text>
          {TILES.map((t) => {
            const used = fill.includes(t)
            return (
              <Pressable
                key={t}
                accessibilityRole="button"
                accessibilityLabel={t}
                disabled={used}
                onPress={() => tapTile(t)}
                style={[l.tile, used && { opacity: 0.25, transform: [{ scale: 0.94 }] }]}
              >
                <Text style={l.tileText}>{t}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
      <Text style={l.arrow}>{won ? "FRESH CHAT" : "▼ START A FRESH CHAT ▼"}</Text>
      <View style={l.newChat}>
        <Text style={[l.boxLab, { backgroundColor: C.lime, color: C.night }]}>
          NEW CHAT · FIRST MESSAGE
        </Text>
        {fill.map((t, i) => (
          <Slot key={i} i={i} text={t} bad={bad.includes(i)} good={won} onPress={() => clear(i)} />
        ))}
        {answer ? (
          <In from={14} style={l.row}>
            <Text style={[l.rowLab, { color: C.dim }]}>BOT</Text>
            <Text style={l.rowText}>{answer}</Text>
          </In>
        ) : null}
      </View>
    </View>
  )
}
function Slot({
  i,
  text,
  bad,
  good: ok,
  onPress,
}: {
  i: number
  text: string | null
  bad: boolean
  good: boolean
  onPress: () => void
}) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (bad) setN((x) => x + 1)
  }, [bad])
  const x = useWob(n)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Slot ${i + 1}${text ? `: ${text}` : ""}`}
      onPress={onPress}
      disabled={ok}
    >
      <Animated.View
        style={[
          l.slot,
          text && l.slotFull,
          ok && { borderColor: C.lime },
          bad && { borderColor: C.pink },
          { transform: [{ translateX: x }] },
        ]}
      >
        <Text style={l.slotNum}>{i + 1}</Text>
        <Text style={[l.slotText, text && { color: C.white }]}>
          {text ?? "Tap a message above"}
        </Text>
      </Animated.View>
    </Pressable>
  )
}

// ---------- 9. Beat Glitch ----------
type Card4 = { t: string; icon: keyof typeof IC4; fresh: boolean }
const CARDS: Card4[] = [
  { t: "Make the poem it just wrote a bit shorter", icon: "book", fresh: false },
  { t: "Plan a totally new trip, nothing to do with this chat", icon: "spark", fresh: true },
  { t: "Fix one word in the email it just wrote", icon: "chat", fresh: false },
  { t: "The chat is 300 messages long and it’s mixing things up", icon: "scroll", fresh: true },
  { t: "Ask a follow-up about its last answer", icon: "chat", fresh: false },
  { t: "It keeps forgetting the rules you gave it ages ago", icon: "scroll", fresh: true },
]
function Boss({ S }: { S: StageApi }) {
  const [deck, setDeck] = useState<number[]>(CARDS.map((_, i) => i))
  const [hits, setHits] = useState(0)
  const [lives, setLives] = useState(3)
  const [over, setOver] = useState(false)
  const pan = useRef(new Animated.ValueXY()).current
  const wob = useRef(new Animated.Value(0)).current
  const busy = useRef(false)
  const deckRef = useRef(deck)
  deckRef.current = deck
  const hitsRef = useRef(0)
  const livesRef = useRef(3)

  useScript(S, () => {
    task(S, "Keep going, or fresh chat?")
    void S.talk("glitch", "Keep going, or fresh chat? Miss three and I win!", {
      mood: "ask",
      enter: "zoom",
    })
  })

  const answer = (fresh: boolean) => {
    if (busy.current || over || !deckRef.current.length) return
    const card = CARDS[deckRef.current[0]]
    busy.current = true
    if (card.fresh === fresh) {
      hitsRef.current++
      setHits(hitsRef.current)
      pent(hitsRef.current + 1)
      haptic.light()
      S.count(true)
      S.award(6)
      const r = S.rig()
      r?.glitch()
      r?.move("shake")
      r?.mood("oops")
      sfx("glitch")
      Animated.timing(pan, {
        toValue: { x: fresh ? 420 : -420, y: -40 },
        duration: 260,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        pan.setValue({ x: 0, y: 0 })
        const rest = deckRef.current.slice(1)
        setDeck(rest)
        busy.current = false
        if (!rest.length) void win()
      })
      return
    }
    S.wrong()
    livesRef.current--
    setLives(livesRef.current)
    S.mood("smug")
    Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 5, useNativeDriver: true }).start()
    wob.setValue(0)
    Animated.timing(wob, {
      toValue: 1,
      duration: 420,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start(() => {
      const [first, ...rest] = deckRef.current
      setDeck([...rest, first])
    })
    void (async () => {
      await now(
        S,
        "glitch",
        card.fresh ? "Ha! That needs a fresh chat." : "Ha! It can still see that. Just keep going.",
        { mood: "smug" },
      )
      if (!S.alive()) return
      if (livesRef.current <= 0) {
        await now(S, "glitch", "Three misses! I win this round. Again!", { mood: "smug" })
        if (!S.alive()) return
        hitsRef.current = 0
        livesRef.current = 3
        setHits(0)
        setLives(3)
        setDeck(CARDS.map((_, i) => i))
      }
      busy.current = false
    })()
  }

  const win = async () => {
    setOver(true)
    S.rig()?.move("poof")
    sfx("fanfare")
    S.confetti(40)
    await sleep(700)
    await now(S, "bramble", "Glitch is gone! Recent stuff, keep going. New or long, go fresh.", {
      mood: "happy",
    })
    S.rig()?.arms("cheer")
    S.ready()
  }

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8,
      onPanResponderMove: (_e, g) => pan.setValue({ x: g.dx, y: g.dy * 0.2 }),
      onPanResponderRelease: (_e, g) => {
        if (g.dx > 70) answer(true)
        else if (g.dx < -70) answer(false)
        else
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            friction: 5,
            useNativeDriver: true,
          }).start()
      },
    }),
  ).current

  const top = deck[0]
  const back = deck[1]
  return (
    <View style={{ gap: 16, alignItems: "center" }}>
      <View style={l.bossbar}>
        <Text style={l.hpLabel}>GLITCH</Text>
        <View style={l.hpb} accessibilityLabel={`Glitch has ${CARDS.length - hits} health left`}>
          {CARDS.map((_, i) => (
            <View key={i} style={[l.hpSeg, i < CARDS.length - hits && l.hpOn]} />
          ))}
        </View>
        <View style={l.hearts} accessibilityLabel={`${lives} hearts left`}>
          {[0, 1, 2].map((i) => (
            <Icon key={i} xml={i < lives ? IC.heart : IC.heartOff} size={24} />
          ))}
        </View>
      </View>
      <View style={{ alignSelf: "stretch", height: 176 }}>
        {back !== undefined && !over ? (
          <View style={[l.job, { opacity: 0.6, transform: [{ scale: 0.94 }, { translateY: 10 }] }]}>
            <CardFace card={CARDS[back]} />
          </View>
        ) : null}
        {top !== undefined ? (
          <Animated.View
            key={`${top}-${deck.length}-${lives}`}
            {...responder.panHandlers}
            style={[
              l.job,
              {
                transform: [
                  { translateX: pan.x },
                  { translateY: pan.y },
                  {
                    rotate: pan.x.interpolate({
                      inputRange: [-200, 0, 200],
                      outputRange: ["-14deg", "0deg", "14deg"],
                    }),
                  },
                  {
                    translateX: wob.interpolate({
                      inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
                      outputRange: [0, -10, 10, -8, 6, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <CardFace card={CARDS[top]} />
          </Animated.View>
        ) : null}
      </View>
      <View style={{ alignSelf: "stretch", flexDirection: "row", gap: 12 }}>
        <Opt
          label="KEEP GOING"
          color={C.cyan}
          disabled={over}
          onPress={() => answer(false)}
          style={{ flex: 1 }}
        />
        <Opt
          label="FRESH CHAT"
          color={C.pink}
          disabled={over}
          onPress={() => answer(true)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  )
}
function CardFace({ card }: { card: Card4 }) {
  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      <Text style={l.jobKick}>IN YOUR CHAT</Text>
      <Icon xml={IC4[card.icon]} size={46} />
      <Text style={l.jobText}>{card.t}</Text>
    </View>
  )
}

// ---------- 10. Teach it ----------
function Teach({ S }: { S: StageApi }) {
  // Runs after TeachIt's own script (children first), so the task line shows from the start.
  useScript(S, () => task(S, "Tap 3 real ideas in order", "CHECK"))
  return (
    <TeachIt
      S={S}
      who="glitch"
      ask="Fine, clever one. Explain why it forgot your name!"
      steps={[
        "It only sees a window of recent words",
        "New messages push old ones out",
        "So what you said first gets forgotten",
      ]}
      decoys={["It gets tired in long chats", "It deletes old chats to save space"]}
      thanks="Hmph. Correct. I need a new trick."
      badge="YOU CAN EXPLAIN THE WINDOW"
    />
  )
}

// ---------- 11. Try it today ----------
function TryIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    await S.talk("tusk", "Homework! Try this on a real chatbot.", { mood: "stern" })
    S.ready()
  })
  return (
    <TryToday text="In a long chat, ask: “What did I tell you first?” If it’s wrong, start a fresh chat with the important stuff first." />
  )
}

// ---------- 12. Done ----------
function Finish({ S }: { S: StageApi }) {
  const n = Number(S.data.forgot ?? 4)
  return (
    <Done
      S={S}
      nextId={5}
      stickerLabel={`IT FORGOT ${String(S.data.name ?? "YOUR NAME").toUpperCase()}`}
      sticker={`after just ${n} messages`}
      teaser="Forgetting is fun. Next level, I feed it pirate books."
    />
  )
}

export const STAGE_L4: StageLevel = {
  id: 4,
  title: "Look back further",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Tell it your name", Comp: TellName },
    { name: "Its window", Comp: ItsWindow },
    { name: "Look back further", Comp: LookBack },
    { name: "Window watch", Comp: WindowWatch },
    { name: "Glitch’s trick", Comp: Trick },
    { name: "Name it", Comp: NameIt },
    { name: "Fresh start", Comp: FreshStart },
    { name: "Beat Glitch", Comp: Boss },
    { name: "Teach it", Comp: Teach },
    { name: "Try it today", Comp: TryIt },
    { name: "Done", Comp: Finish },
  ],
}

const l = StyleSheet.create({
  arrow: {
    color: C.dim,
    fontFamily: F.display,
    fontSize: 12,
    letterSpacing: 1.2,
    textAlign: "center",
  },
  ask: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: "#1C3550",
    borderColor: C.cyan,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: "center",
    marginTop: 2,
    minHeight: 44,
  },
  askText: { color: C.white, fontFamily: F.bodyBold, fontSize: 15 },
  bossbar: { alignItems: "center", alignSelf: "stretch", flexDirection: "row", gap: 10 },
  boxLab: {
    borderRadius: 999,
    fontFamily: F.display,
    fontSize: 10.5,
    left: 14,
    letterSpacing: 1,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 1,
    position: "absolute",
    top: -10,
  },
  chat: {
    alignItems: "flex-start",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    gap: 6,
    height: 252,
    justifyContent: "flex-end",
    overflow: "hidden",
    padding: 12,
  },
  drill: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.sun,
    borderBottomColor: C.sunB,
    borderBottomWidth: 4,
    borderRadius: 14,
    justifyContent: "center",
    marginTop: 2,
    minHeight: 44,
  },
  drillText: { color: C.night, fontFamily: F.bodyBold, fontSize: 15 },
  field: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.deep,
    borderColor: C.cyanB,
    borderRadius: 18,
    borderWidth: 2,
    flexDirection: "row",
    gap: 6,
    marginTop: 2,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 3,
  },
  fieldInput: {
    color: C.white,
    flex: 1,
    fontFamily: F.bodySemi,
    fontSize: 16,
    minWidth: 0,
    paddingVertical: 8,
  },
  forgot: { color: C.pink, fontFamily: F.display, fontSize: 9.5, letterSpacing: 1 },
  frame: {
    backgroundColor: "rgba(200,245,96,0.07)",
    borderColor: C.lime,
    borderRadius: 18,
    borderWidth: 3,
    gap: 4,
    paddingBottom: 7,
    paddingHorizontal: 7,
    paddingTop: 15,
  },
  frameLab: {
    backgroundColor: C.lime,
    borderRadius: 999,
    color: C.night,
    fontFamily: F.display,
    fontSize: 11,
    left: 14,
    letterSpacing: 1.1,
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 1,
    position: "absolute",
    top: -11,
  },
  hearts: { flexDirection: "row", gap: 4 },
  hint: { color: C.sun, fontFamily: F.display, fontSize: 13, letterSpacing: 0.8, minHeight: 18 },
  hpLabel: { color: C.pink, fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 1.2 },
  hpOn: { backgroundColor: C.pink },
  hpSeg: { backgroundColor: C.s2, borderRadius: 4, flex: 1, height: 12 },
  hpb: { flex: 1, flexDirection: "row", gap: 3 },
  job: {
    alignItems: "center",
    backgroundColor: "#FFF7D6",
    borderRadius: 22,
    bottom: 0,
    justifyContent: "center",
    left: 0,
    padding: 16,
    position: "absolute",
    right: 0,
    top: 0,
  },
  jobKick: { color: C.pinkB, fontFamily: F.display, fontSize: 12, letterSpacing: 1.5 },
  jobText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 20,
    lineHeight: 26,
    textAlign: "center",
  },
  knob: {
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 12,
    borderWidth: 3,
    height: 24,
    width: 24,
  },
  knobNow: { borderColor: C.limeB, borderRadius: 16, height: 32, width: 32 },
  knobOn: { backgroundColor: C.lime, borderColor: C.limeB },
  libhead: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  libheadL: { color: C.dim, fontFamily: F.display, fontSize: 12, letterSpacing: 1.3 },
  libheadR: { color: C.lime, fontFamily: F.display, fontSize: 12, letterSpacing: 1.3 },
  msg: {
    borderRadius: 16,
    maxWidth: "86%",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  msgMe: { alignSelf: "flex-end", backgroundColor: C.cyan, borderBottomRightRadius: 5 },
  msgSmall: {
    color: C.night,
    fontFamily: F.bodyBold,
    fontSize: 10,
    letterSpacing: 1,
    opacity: 0.65,
  },
  msgText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  msgThem: { alignSelf: "flex-start", backgroundColor: C.s2, borderBottomLeftRadius: 5 },
  newChat: {
    backgroundColor: "rgba(200,245,96,0.07)",
    borderColor: C.lime,
    borderRadius: 18,
    borderWidth: 3,
    gap: 5,
    paddingBottom: 8,
    paddingHorizontal: 8,
    paddingTop: 14,
  },
  next: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: C.s1,
    borderBottomColor: C.cyanB,
    borderBottomWidth: 4,
    borderColor: C.cyan,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 22,
  },
  nextText: { color: C.cyan, fontFamily: F.display, fontSize: 17, letterSpacing: 0.6 },
  note: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 15,
    lineHeight: 20,
    minHeight: 20,
    textAlign: "center",
  },
  old: {
    borderColor: C.line,
    borderRadius: 18,
    borderStyle: "dashed",
    borderWidth: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    paddingBottom: 8,
    paddingHorizontal: 8,
    paddingTop: 12,
  },
  pc: { borderRadius: 7, marginHorizontal: -1, paddingHorizontal: 6 },
  row: {
    alignItems: "baseline",
    backgroundColor: C.s2,
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rowKey: { borderColor: C.cyan, borderWidth: 2 },
  rowLab: { fontFamily: F.display, fontSize: 11, letterSpacing: 0.9, width: 46 },
  rowOut: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderColor: C.line,
    borderStyle: "dashed",
    borderWidth: 2,
    opacity: 0.6,
  },
  rowText: { color: C.white, flexShrink: 1, fontFamily: F.bodySemi, fontSize: 14, lineHeight: 18 },
  rule: { color: C.dim, fontFamily: F.display, fontSize: 13, letterSpacing: 1 },
  send: {
    alignItems: "center",
    backgroundColor: C.s2,
    borderRadius: 17,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  sent: { alignSelf: "center", flexDirection: "row" },
  sentFirst: {
    borderBottomLeftRadius: 14,
    borderLeftWidth: 3,
    borderTopLeftRadius: 14,
  },
  sentSeen: {
    backgroundColor: "rgba(200,245,96,0.1)",
    borderBottomWidth: 3,
    borderColor: C.lime,
    borderTopWidth: 3,
    color: C.white,
  },
  sentSlot: {
    borderBottomRightRadius: 14,
    borderRightWidth: 3,
    borderTopRightRadius: 14,
    minWidth: 84,
    textAlign: "center",
  },
  sentWord: {
    borderBottomWidth: 3,
    borderColor: "transparent",
    borderTopWidth: 3,
    color: C.dim,
    fontFamily: F.display,
    fontSize: 29,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  slot: {
    alignItems: "center",
    borderColor: C.line,
    borderRadius: 12,
    borderStyle: "dashed",
    borderWidth: 2,
    flexDirection: "row",
    gap: 8,
    minHeight: 33,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  slotFull: { backgroundColor: "#1C3550", borderColor: C.cyanB, borderStyle: "solid" },
  slotNum: { color: C.lime, fontFamily: F.display, fontSize: 12 },
  slotText: { color: C.dim, flexShrink: 1, fontFamily: F.bodySemi, fontSize: 14 },
  stop: { alignItems: "center", height: 40, justifyContent: "center", width: 40 },
  text: {
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  tick: { color: C.dim, fontFamily: F.display, fontSize: 12, letterSpacing: 0.7 },
  ticks: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  tile: {
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 13,
    borderWidth: 2,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  tileText: { color: C.white, fontFamily: F.bodySemi, fontSize: 13.5, lineHeight: 17 },
  track: {
    alignItems: "center",
    flexDirection: "row",
    height: 44,
    justifyContent: "space-between",
    marginHorizontal: 14,
  },
  trackFill: {
    backgroundColor: C.lime,
    borderRadius: 3,
    height: 6,
    left: 20,
    position: "absolute",
    top: 19,
  },
  trackLine: {
    backgroundColor: C.s2,
    borderRadius: 3,
    height: 6,
    left: 20,
    position: "absolute",
    right: 20,
    top: 19,
  },
  wd: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  wdSeen: { backgroundColor: "rgba(200,245,96,0.16)" },
  wdSel: { backgroundColor: "#1C3550", borderColor: C.cyan },
  wdText: { color: C.white, fontFamily: F.display, fontSize: 19 },
  win: { gap: 4, justifyContent: "flex-end", marginHorizontal: 4, paddingTop: 12 },
})
