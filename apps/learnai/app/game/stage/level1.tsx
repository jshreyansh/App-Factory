/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, level 1: "Be the autocomplete". Mo's phone guesses the next word; you open it up,
 * count words like it does, then become the machine yourself.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import { StyleSheet, Text, TextInput, View } from "react-native"

import { END, LIBRARY, nextCounts, VOCAB } from "../engine"
import { haptic } from "../haptics"
import { pent, sfx } from "../sound"
import { C, F } from "../ui"
import {
  Bar,
  Card,
  Chat,
  Icon,
  IC,
  In,
  Lib,
  LibHead,
  type LibMark,
  type Msg,
  NameStamp,
  Opt,
  type OptState,
  Pill,
  Pips,
  Sent,
  sleep,
  SuggestBar,
} from "./kit"
import { Choice, Done, Intro, Machine, TeachIt, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"

const LINES = LIBRARY.map((s) => s.split(" "))
const MY_TOTAL = LINES.flat().filter((w) => w === "my").length

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  return (
    <Intro
      S={S}
      who="bramble"
      kick="WORLD 1 · LEVEL 1"
      title="Be the autocomplete"
      sub="Find out how a chatbot writes, by doing its job yourself."
      learn="How a chatbot writes, one word at a time"
      goal="Explain to your mum how her phone guesses the next word"
    />
  )
}

// ---------- 2. Zara asks ----------
function ZaraAsks({ S }: { S: StageApi }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ me: false, text: "Do you have any pets?", id: 1 }])
  const [typed, setTyped] = useState("yes! i love my")
  const [picked, setPicked] = useState(false)
  const [glow, setGlow] = useState(false)
  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true, task: "Tap a word to finish the reply" })
    await S.talk("mo", "Zara asked if I have a pet. Help me reply!", { mood: "ask" })
  })
  useEffect(() => {
    if (picked) return
    const t = setTimeout(() => setGlow(true), 3000)
    return () => clearTimeout(t)
  }, [picked])

  const pick = async (w: string) => {
    if (picked) return
    setPicked(true)
    setGlow(false)
    sfx("select")
    haptic.tick()
    setTyped(`yes! i love my ${w}`)
    await sleep(450)
    if (!S.alive()) return
    sfx("whoosh")
    setTyped("")
    setMsgs((m) => [...m, { me: true, text: `yes! i love my ${w}`, id: 2 }])
    S.right(10)
    S.resetCombo()
    await sleep(500)
    if (!S.alive()) return
    setMsgs((m) => [...m, { me: false, text: "", typing: true, id: 3 }])
    await sleep(900)
    if (!S.alive()) return
    sfx("pop")
    setMsgs((m) => [
      ...m.filter((x) => !x.typing),
      { me: false, text: w === "cat" ? "Aww! What is it like?" : "Cute! Is it loud?", id: 4 },
    ])
    const r = S.rig()
    r?.mood("happy")
    r?.move("hop")
    await sleep(700)
    await S.talk("mo", "My phone put *cat* right in the middle. How did it know?", {
      mood: "confused",
    })
    S.ready("OPEN IT UP")
  }

  return (
    <View style={{ gap: 12 }}>
      <Chat msgs={msgs}>
        {picked && !typed ? null : (
          <>
            <View style={l.field}>
              <Text style={l.fieldText}>{typed || " "}</Text>
              {picked ? null : <View style={l.caret} />}
            </View>
            <SuggestBar
              words={picked ? [null, null, null] : ["my", "cat", "dog"]}
              dimFirst={picked ? undefined : "my"}
              glow={glow}
              onPick={(w) => void pick(w)}
            />
          </>
        )}
      </Chat>
    </View>
  )
}

// ---------- 3. Its memory ----------
function Memory({ S }: { S: StageApi }) {
  const [shown, setShown] = useState(0)
  useScript(S, async () => {
    for (let i = 1; i <= LINES.length; i++) {
      await sleep(170)
      if (!S.alive()) return
      setShown(i)
      sfx("tick")
    }
    await S.talk(
      "bramble",
      "It guessed from what it read. This phone read *only* these 10 texts.",
      { mood: "ask" },
    )
    S.ready("WHY CAT?")
  })
  return (
    <View style={{ gap: 8 }}>
      <LibHead left="WHAT IT HAS READ" right="10 TEXTS" />
      <Lib lines={LINES} shown={shown} />
    </View>
  )
}

// ---------- 4. Why cat? ----------
function WhyCat({ S }: { S: StageApi }) {
  const [found, setFound] = useState<Set<string>>(new Set())
  const foundRef = useRef<Set<string>>(found)
  const [hint, setHint] = useState<string | null>(null)
  const done = found.size >= MY_TOTAL
  const last = useRef(Date.now())
  useScript(S, () => {
    S.task("Tap every “my” in the texts")
    void S.talk("bramble", "Tap every *my*. Watch which word comes right after it.", {
      mood: "ask",
    })
  })
  useEffect(() => {
    if (done) return
    const t = setInterval(() => {
      if (Date.now() - last.current < 5000) return
      for (let li = 0; li < LINES.length; li++) {
        const wi = LINES[li].indexOf("my")
        if (wi >= 0 && !found.has(`${li}-${wi}`)) {
          setHint(`${li}-${wi}`)
          return
        }
      }
    }, 1000)
    return () => clearInterval(t)
  }, [done, found])

  const tally: Record<string, number> = { cat: 0, dog: 0 }
  for (const key of found) {
    const [li, wi] = key.split("-").map(Number)
    const nx = LINES[li][wi + 1]
    tally[nx] = (tally[nx] ?? 0) + 1
  }
  const rows = Object.entries(tally).sort((a, b) => b[1] - a[1])

  const mark = (li: number, wi: number): LibMark => {
    const w = LINES[li][wi]
    if (w === "my") {
      const key = `${li}-${wi}`
      if (found.has(key)) return "found"
      return hint === key ? "hint" : "is"
    }
    if (wi > 0 && LINES[li][wi - 1] === "my" && found.has(`${li}-${wi - 1}`)) return "nxt"
    return "plain"
  }
  const tap = (li: number, wi: number) => {
    if (LINES[li][wi] !== "my") return
    const key = `${li}-${wi}`
    if (foundRef.current.has(key)) return
    last.current = Date.now()
    setHint(null)
    const next = new Set(foundRef.current)
    next.add(key)
    foundRef.current = next
    setFound(next)
    pent(next.size)
    haptic.tick()
    if (next.size >= MY_TOTAL) {
      void (async () => {
        await sleep(350)
        if (!S.alive()) return
        S.right(12)
        S.rig()?.move("hop")
        await S.talk(
          "bramble",
          "After *my*, it read *cat* 5 times and dog twice. So cat goes in the middle.",
          {
            mood: "happy",
          },
        )
        S.ready()
      })()
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <LibHead left="TAP EVERY “MY”" right={`${found.size} OF ${MY_TOTAL}`} />
      <Lib lines={LINES} mark={mark} onWord={tap} />
      <View style={{ gap: 8 }}>
        {rows.map(([w, n]) => (
          <Bar key={w} word={w} n={n} max={5} top={done && n === rows[0][1]} />
        ))}
      </View>
    </View>
  )
}

// ---------- 5. Your guess ----------
const IS_LINES = LINES.filter((ws) => ws.includes("is"))
function YourGuess({ S }: { S: StageApi }) {
  const [filled, setFilled] = useState(false)
  useScript(S, () => {
    S.task("Pick the word it read most")
    void S.talk("bramble", "Your turn. After *is*, which word did it read most?", { mood: "ask" })
  })
  return (
    <View style={{ gap: 14 }}>
      <Lib
        lines={IS_LINES}
        one
        mark={(li, wi) => (IS_LINES[li][wi] === "is" ? "found" : "plain")}
      />
      <Sent
        words={filled ? ["my", "cat", "is", "soft"] : ["my", "cat", "is"]}
        blank={!filled}
        dropFrom={3}
      />
      <Choice
        S={S}
        options={["asleep", "soft", "loud"]}
        answer="soft"
        onRight={() => setFilled(true)}
        explainR={
          "“soft” came 3 times after “is”. Every other word came once. So the phone writes “my cat is soft”."
        }
        explainW={"Count the word after each “is”: “soft” comes 3 times, the others once each."}
      />
    </View>
  )
}

// ---------- 6. Be the machine ----------
function BeMachine({ S }: { S: StageApi }) {
  useScript(S, () => {
    S.task("Tap the longest bar each time")
    void S.talk("bramble", "Now *you* are the machine. Tap the longest bar each time.", {
      mood: "ask",
    })
  })
  return (
    <Machine
      S={S}
      start="my"
      onEnd={async () => {
        S.task("")
        await S.talk(
          "bramble",
          "You wrote a sentence. And you never needed to know what a cat is.",
          {
            mood: "happy",
          },
        )
        S.ready("AGAIN, FROM “I”")
      }}
    />
  )
}

// ---------- 7. The funny one ----------
function FunnyOne({ S }: { S: StageApi }) {
  const [asked, setAsked] = useState(false)
  useScript(S, () => {
    S.task("Tap the longest bar each time")
    void S.talk("bramble", "Again! This time start from *i*.", { mood: "ask" })
  })
  return (
    <View style={{ gap: 16 }}>
      <Machine
        S={S}
        start="i"
        onEnd={async (sentence) => {
          S.data.sentence = sentence
          S.task("Pick yes or no")
          await sleep(400)
          if (!S.alive()) return
          S.rig()?.react("wow")
          sfx("sad")
          await sleep(500)
          await S.talk("bramble", "Hmm. Does this sentence make sense?", { mood: "confused" })
          setAsked(true)
        }}
      />
      {asked ? (
        <Choice
          S={S}
          options={["Yes", "No"]}
          answer="No"
          keep
          explainR={
            "Every pair is fine: “love my”, “my cat”, “cat is”, “is soft”. But it only looks one word back, so the whole thing gets silly."
          }
          explainW={
            "Read it out loud: “i love my cat is soft.” Each pair of words is fine, but it only looks one word back."
          }
        />
      ) : null}
    </View>
  )
}

// ---------- 8. How did it pick? ----------
function HowPick({ S }: { S: StageApi }) {
  useScript(S, () => {
    S.task("Pick how it chose “soft”")
    void S.talk("bramble", "Big question. How did it pick *soft*?", { mood: "think" })
  })
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <Sent words={["my", "cat", "is", "soft."]} small />
      </Card>
      <Choice
        S={S}
        column
        options={["It knows cats are soft", "It counted the words", "It picked at random"]}
        answer="It counted the words"
        explainR="It has never seen or touched a cat. It only counted which word came next most often."
        explainW="It has never seen a cat. It counted: after “is”, “soft” came most. That's all it does."
      />
    </View>
  )
}

// ---------- 9. Quick fire ----------
type QF = { words: string[]; opts: string[]; answer: string; why: string }
const QUICK: QF[] = [
  {
    words: ["i", "love"],
    opts: ["pizza", "my"],
    answer: "my",
    why: "After “love” it read “my” twice and “pizza” once.",
  },
  {
    words: ["the"],
    opts: ["cat", "dog"],
    answer: "dog",
    why: "In its 10 texts, “the” is only ever followed by “dog”.",
  },
  {
    words: ["i", "see"],
    opts: ["my", "pizza"],
    answer: "my",
    why: "It read “see” once, in “i see my cat”.",
  },
  {
    words: ["my", "dog", "is"],
    opts: ["loud", "soft", "hot"],
    answer: "soft",
    why: "It only looks at “is”. After “is”, “soft” came most, so it ignores “dog”.",
  },
]
function QuickFire({ S }: { S: StageApi }) {
  const [queue, setQueue] = useState<number[]>([0, 1, 2, 3])
  const [qi, setQi] = useState(0)
  const [got, setGot] = useState<Set<number>>(new Set())
  const [pick, setPick] = useState<string | null>(null)
  const [why, setWhy] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const again = useRef(new Set<number>())
  const q = QUICK[queue[qi]]
  const retry = qi >= QUICK.length

  useScript(S, () => {
    S.foot(`${QUICK.length} LEFT`, { disabled: true })
    S.task("Tap the word that comes next")
    void S.talk("tusk", "Quick fire! What comes next? Go!", { mood: "stern" })
  })

  const advance = (nextQueue: number[], gotNow: Set<number>) => {
    setPick(null)
    setWhy(null)
    if (qi + 1 >= nextQueue.length) {
      setOver(true)
      const r = S.rig()
      r?.arms("cheer")
      r?.move("hop")
      void S.talk("tusk", "All four. Hmph. Not bad at all.", { mood: "proud" }).then(() =>
        S.ready(),
      )
      return
    }
    setQi(qi + 1)
    S.foot(`${QUICK.length - gotNow.size} LEFT`, { disabled: true })
  }

  const picking = useRef(-1)
  const tap = (o: string) => {
    if (pick || over || picking.current === qi) return
    picking.current = qi
    setPick(o)
    const id = queue[qi]
    if (o === q.answer) {
      const g = new Set(got)
      g.add(id)
      setGot(g)
      S.right(5)
      const r = S.rig()
      r?.mood("happy")
      r?.move("hop")
      setTimeout(() => {
        if (S.alive()) advance(queue, g)
      }, 750)
    } else {
      S.wrong()
      const r = S.rig()
      r?.move("droop")
      setWhy(q.why)
      let nq = queue
      if (!again.current.has(id)) {
        again.current.add(id)
        nq = [...queue, id]
        setQueue(nq)
      }
      S.foot("GOT IT", {
        on: () => {
          sfx("tap")
          advance(nq, got)
        },
      })
    }
  }
  const state = (o: string): OptState => {
    if (!pick) return "plain"
    if (o === q.answer) return "good"
    return o === pick ? "bad" : "plain"
  }
  const filled = pick === q?.answer

  return (
    <View style={{ gap: 16, alignItems: "center" }}>
      <Pill icon={IC.flame}>
        {over ? "DONE!" : retry ? "ONE MORE TRY" : `${Math.min(qi + 1, 4)} OF 4`}
      </Pill>
      <Pips total={QUICK.length} on={(i) => got.has(i)} />
      {over || !q ? null : (
        <View key={qi} style={{ alignSelf: "stretch", gap: 16 }}>
          <Sent
            words={filled ? [...q.words, q.answer] : q.words}
            blank={!filled}
            dropFrom={q.words.length}
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            {q.opts.map((o) => (
              <Opt
                key={o}
                label={o}
                state={state(o)}
                disabled={!!pick}
                onPress={() => tap(o)}
                style={{ flex: 1 }}
              />
            ))}
          </View>
          {why ? (
            <Card style={{ borderColor: C.sun }}>
              <Text style={l.why}>{why}</Text>
            </Card>
          ) : null}
        </View>
      )}
    </View>
  )
}

// ---------- 10. Name it ----------
function NameIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    void S.talk("bramble", "What you just did has a name.", { mood: "happy" })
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
      kicker="YOU WERE"
      title="A language model"
      text="It writes by guessing the next word from what it has read. Chatbots have read billions of pages, not 10 lines."
    />
  )
}

// ---------- Teach it ----------
function Teach({ S }: { S: StageApi }) {
  return (
    <TeachIt
      S={S}
      who="mo"
      ask="Mum thinks my phone spies to guess “cat”. Help me explain!"
      steps={[
        "It read lots of texts before",
        "It counted which word came next most",
        "Then it wrote the top word",
      ]}
      decoys={["It knows you have a cat", "It listens to you talk"]}
      thanks="Mum gets it now! “It counts, it doesn’t spy.” Thanks!"
      badge="YOU CAN EXPLAIN AUTOCOMPLETE"
    />
  )
}

// ---------- 11. Try it today ----------
const FIRST: Record<string, number> = {}
const PAIRS: Record<string, Record<string, number>> = {}
for (const ws of LINES) {
  FIRST[ws[0]] = (FIRST[ws[0]] ?? 0) + 1
}
for (const w of VOCAB) if (w !== END) PAIRS[w] = nextCounts(w)

function sorted(c: Record<string, number>) {
  return Object.entries(c)
    .filter(([w]) => w !== END)
    .sort((a, b) => b[1] - a[1])
}

/** What the little machine would suggest after what's typed so far. */
export function guess(text: string): {
  words: (string | null)[]
  note: string
  unknown?: string
  prev?: string
  partial: string
} {
  const clean = text.toLowerCase().replace(/[^a-z ]/g, "")
  const parts = clean.split(" ")
  const partial = parts.pop() ?? ""
  const done = parts.filter(Boolean)
  const prev = done[done.length - 1]
  let pool: [string, number][]
  let note: string
  let unknown: string | undefined
  if (!prev) {
    pool = sorted(FIRST)
    note = `How texts start: ${pool
      .slice(0, 3)
      .map(([w, n]) => `${w} ×${n}`)
      .join(", ")}`
  } else if (!PAIRS[prev]) {
    pool = []
    unknown = prev
    note = `It never read “${prev}”. No guess!`
  } else {
    pool = sorted(PAIRS[prev])
    note = pool.length
      ? `After “${prev}” it read: ${pool
          .slice(0, 3)
          .map(([w, n]) => `${w} ×${n}`)
          .join(", ")}`
      : `“${prev}” was always the last word. No guess.`
  }
  if (partial) pool = pool.filter(([w]) => w.startsWith(partial))
  const top = pool.slice(0, 3).map(([w]) => w)
  // A phone keyboard puts its best guess in the middle.
  const words = [top[1] ?? null, top[0] ?? null, top[2] ?? null]
  return { words, note, unknown, prev, partial }
}

function TryIt({ S }: { S: StageApi }) {
  const [text, setText] = useState("")
  const [won, setWon] = useState(false)
  const g = useMemo(() => guess(text), [text])
  const seenUnknown = useRef<string | null>(null)
  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Type a text, tap the guesses" })
    void S.talk("mo", "Your turn! Type a text and watch it guess.", { mood: "happy" })
  })
  useEffect(() => {
    if (g.unknown && g.unknown !== seenUnknown.current) {
      seenUnknown.current = g.unknown
      S.rig()?.react("think")
    }
    if (won) return
    if (g.prev === "my" && !g.partial && g.words[1] === "cat") {
      setWon(true)
      S.right(10)
      void S.talk("mo", "*cat* in the middle. Same as my phone!", { mood: "happy" }).then(() =>
        S.ready(),
      )
    } else if (text.trim().split(/\s+/).filter(Boolean).length >= 3) {
      S.ready()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, text, won])

  return (
    <View style={{ gap: 12 }}>
      <View style={l.box}>
        <LibHead left="YOUR MACHINE" right="10 texts read" />
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t)
            sfx("tick")
          }}
          placeholder="Type “i love my”"
          placeholderTextColor={C.dim}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          style={l.input}
          accessibilityLabel="Type a text"
        />
        <SuggestBar
          words={g.words}
          onPick={(w) => {
            sfx("select")
            haptic.tick()
            const base = g.partial ? text.slice(0, text.length - g.partial.length) : text
            const sep = base && !base.endsWith(" ") ? " " : ""
            setText(`${base}${sep}${w} `)
          }}
        />
        <Text style={l.note}>{g.note}</Text>
      </View>
      <In delay={400} style={l.hint}>
        <Icon xml={IC.phone} size={26} />
        <Text style={l.hintText}>Tonight, type it on your real phone too.</Text>
      </In>
    </View>
  )
}

// ---------- 12. Done ----------
function Finish({ S }: { S: StageApi }) {
  return (
    <Done
      S={S}
      nextId={2}
      stickerLabel="YOUR MACHINE WROTE"
      sticker={String(S.data.sentence ?? "i love my cat is soft.")}
      teaser="Cute. Your machine always picks the *same* word. Next level, I mess with it."
    />
  )
}

export const STAGE_L1: StageLevel = {
  id: 1,
  title: "Be the autocomplete",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Zara asks", Comp: ZaraAsks },
    { name: "Its memory", Comp: Memory },
    { name: "Why cat?", Comp: WhyCat },
    { name: "Your guess", Comp: YourGuess },
    { name: "Be the machine", Comp: BeMachine },
    { name: "The funny one", Comp: FunnyOne },
    { name: "How did it pick?", Comp: HowPick },
    { name: "Quick fire", Comp: QuickFire },
    { name: "Name it", Comp: NameIt },
    { name: "Teach it", Comp: Teach },
    { name: "Try it today", Comp: TryIt },
    { name: "Done", Comp: Finish },
  ],
}

const l = StyleSheet.create({
  box: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    gap: 10,
    padding: 12,
  },
  caret: { backgroundColor: C.cyan, height: 20, marginLeft: 2, width: 2 },
  field: {
    alignItems: "center",
    backgroundColor: C.deep,
    borderColor: C.line,
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: "row",
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  fieldText: { color: C.white, fontFamily: F.bodySemi, fontSize: 16 },
  hint: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "center" },
  hintText: { color: C.muted, fontFamily: F.bodySemi, fontSize: 15 },
  input: {
    backgroundColor: C.deep,
    borderColor: C.cyan,
    borderRadius: 14,
    borderWidth: 2,
    color: C.white,
    fontFamily: F.bodyBold,
    fontSize: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  note: { color: C.muted, fontFamily: F.bodySemi, fontSize: 14, lineHeight: 19 },
  why: { color: C.white, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 22 },
})
