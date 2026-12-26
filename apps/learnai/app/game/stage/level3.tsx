/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, level 3: "The word chopper". An old chatbot says strawberry has 2 r's. You count them,
 * see the word through the machine's eyes (3 numbered pieces), chop words yourself, guess how
 * many pieces a text becomes, beat Glitch's backwards trick and his rematch, then teach it.
 */
import { useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"

import { haptic } from "../haptics"
import { pent, sfx } from "../sound"
import { C, F } from "../ui"
import {
  Card,
  Chat,
  Icon,
  IC,
  In,
  type Msg,
  NameStamp,
  Opt,
  type OptState,
  Pill,
  Pips,
  reduceMotion,
  sleep,
  TryToday,
} from "./kit"
import { Choice, Done, Intro, TeachIt, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"

// ---------- the chopper ----------
/* A tiny chopper: whole common words first, then the longest known piece, then single letters.
   It's a toy, not a real tokenizer, but it chops the same way in spirit. */
const TK_WORDS = [
  "the",
  "a",
  "i",
  "you",
  "me",
  "my",
  "cat",
  "dog",
  "love",
  "pizza",
  "hello",
  "hi",
  "is",
  "are",
  "and",
  "to",
  "of",
  "in",
  "it",
  "on",
  "for",
  "with",
  "what",
  "how",
  "why",
  "name",
  "good",
  "day",
  "yes",
  "no",
  "fish",
  "goldfish",
  "phone",
  "school",
  "friend",
  "mum",
  "dad",
]
const TK_PIECES = (
  "happi berry flower ground istic tastic happy super rain play sun bow str ban ana cal rag ion " +
  "ing tion able ness ful un re aw if il ed er es ly sh th ch st an ar en in on or al el at ya ra " +
  "ri ro ma mi na ni ka ki ta ti de la li sa ha ja va yan ans esh ish ush pt bl orp"
).split(" ")

function tkHash(s: string) {
  let x = 7
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) % 48611
  return 1000 + x
}
/** The number the machine gets for a piece. */
export function tkNum(p: string) {
  const i = TK_WORDS.indexOf(p)
  return i >= 0 ? 262 + i * 47 : tkHash(p)
}
export function chopWord(raw: string): string[] {
  const w = raw.toLowerCase().replace(/[^a-z]/g, "")
  if (!w) return []
  if (TK_WORDS.includes(w)) return [w]
  const out: string[] = []
  let i = 0
  while (i < w.length) {
    let hit: string | null = null
    for (let L = Math.min(8, w.length - i); L >= 2; L--) {
      const s = w.slice(i, i + L)
      if (TK_PIECES.includes(s) || TK_WORDS.includes(s)) {
        hit = s
        break
      }
    }
    hit = hit ?? w[i]
    out.push(hit)
    i += hit.length
  }
  return out
}
export function chopText(t: string) {
  return t.split(/\s+/).filter(Boolean).flatMap(chopWord)
}

const CHUNK = [C.cyan, C.pink, C.lime, C.sun, C.orange, "#9FE7B0"]

/** One piece of a word, in its colour, popping in. Shows its number when `num` is set. */
function Chunk({
  text,
  i,
  num,
  size = 28,
  pulse,
  onPress,
}: {
  text: string
  i: number
  num?: boolean
  size?: number
  pulse?: boolean
  onPress?: () => void
}) {
  const v = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current
  const p = useRef(new Animated.Value(1)).current
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }).start()
  }, [v])
  useEffect(() => {
    if (!pulse || reduceMotion()) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1.07, duration: 600, useNativeDriver: true }),
        Animated.timing(p, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => {
      loop.stop()
      p.setValue(1)
    }
  }, [pulse, p])
  const small = size < 24
  const body = (
    <Animated.View
      style={[
        l.chunk,
        small && l.chunkSmall,
        { backgroundColor: CHUNK[i % CHUNK.length] },
        { transform: [{ scale: Animated.multiply(v, p) }] },
      ]}
    >
      <Text style={[l.chunkText, { fontSize: size }]}>{text}</Text>
      {num ? <Text style={[l.chunkNum, small && { fontSize: 10 }]}>{tkNum(text)}</Text> : null}
    </Animated.View>
  )
  if (!onPress) return body
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Piece ${text}`}>
      {body}
    </Pressable>
  )
}

/** A word as letter tiles. Tapping one calls `onTap`; `on` lights a tile; `wob` shakes one. */
function Letters({
  word,
  on,
  onTap,
  wob,
  small,
}: {
  word: string
  on?: (i: number) => boolean
  onTap?: (i: number) => void
  wob?: { i: number; n: number }
  small?: boolean
}) {
  return (
    <View style={l.letters}>
      {[...word].map((ch, i) => (
        <Letter
          key={i}
          ch={ch}
          lit={!!on?.(i)}
          wob={wob && wob.i === i ? wob.n : 0}
          small={small}
          onPress={onTap ? () => onTap(i) : undefined}
        />
      ))}
    </View>
  )
}
function Letter({
  ch,
  lit,
  wob,
  small,
  onPress,
}: {
  ch: string
  lit: boolean
  wob: number
  small?: boolean
  onPress?: () => void
}) {
  const x = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!wob) return
    x.setValue(0)
    Animated.timing(x, {
      toValue: 1,
      duration: 350,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start()
  }, [wob, x])
  const tile = (
    <Animated.View
      style={[
        l.lt,
        small && l.ltSmall,
        lit && l.ltOn,
        {
          transform: [
            { translateY: lit ? -4 : 0 },
            {
              translateX: x.interpolate({
                inputRange: [0, 0.25, 0.5, 0.75, 1],
                outputRange: [0, -5, 5, -3, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Text style={[l.ltText, small && { fontSize: 17 }, lit && { color: C.night }]}>{ch}</Text>
    </Animated.View>
  )
  if (!onPress) return tile
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Letter ${ch}`}>
      {tile}
    </Pressable>
  )
}

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  return (
    <Intro
      S={S}
      who="mo"
      kick="WORLD 1 · LEVEL 3"
      title="The word chopper"
      sub="Why can a chatbot write a poem but not count the letters in a word?"
      learn="What a token is"
      goal="Teach a kid why a chatbot can’t count the r’s in strawberry"
    />
  )
}

// ---------- 2. Count the r's ----------
const BERRY = "strawberry"
function CountR({ S }: { S: StageApi }) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { me: true, text: "How many r’s are in strawberry?", id: 1 },
  ])
  const [live, setLive] = useState(false)
  const [lit, setLit] = useState<Set<number>>(new Set())
  const [wob, setWob] = useState({ i: -1, n: 0 })
  const litRef = useRef(lit)
  litRef.current = lit
  const liveRef = useRef(false)

  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true })
    await sleep(400)
    if (!S.alive()) return
    setMsgs((m) => [...m, { me: false, text: "", typing: true, id: 2 }])
    await sleep(900)
    if (!S.alive()) return
    sfx("pop")
    setMsgs((m) => [
      ...m.filter((x) => !x.typing),
      { me: false, text: "There are 2 r’s in strawberry.", bold: true, id: 3 },
    ])
    await sleep(300)
    S.task("Tap every r in strawberry")
    await S.talk("mo", "An old chatbot said two. That sounds wrong. Count them for me!", {
      mood: "confused",
    })
    if (!S.alive()) return
    liveRef.current = true
    setLive(true)
  })

  // A nudge: if they wait, an uncounted r wobbles.
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => {
      if (!liveRef.current) return
      const i = [...BERRY].findIndex((c, j) => c === "r" && !litRef.current.has(j))
      if (i >= 0) setWob((w) => ({ i, n: w.n + 1 }))
    }, 5000)
    return () => clearInterval(t)
  }, [live])

  const tap = async (i: number) => {
    if (!liveRef.current || litRef.current.has(i)) return
    if (BERRY[i] !== "r") {
      setWob((w) => ({ i, n: w.n + 1 }))
      sfx("tick")
      return
    }
    const next = new Set(litRef.current)
    next.add(i)
    litRef.current = next
    setLit(next)
    pent(next.size + 1)
    haptic.light()
    if (next.size < 3) return
    liveRef.current = false
    S.right(10)
    S.rig()?.move("shake")
    S.task("")
    await S.talk("mo", "Three! It writes poems but can’t count to three?!", { mood: "wow" })
    S.ready("SEE WHAT IT SEES")
  }

  return (
    <View style={{ gap: 16 }}>
      <Chat msgs={msgs} />
      <View style={{ gap: 14, opacity: live || lit.size ? 1 : 0 }}>
        <Letters word={BERRY} on={(i) => lit.has(i)} onTap={(i) => void tap(i)} wob={wob} />
        <Text style={l.rcount}>
          R’S FOUND <Text style={l.rcountNum}>{lit.size}</Text>
        </Text>
      </View>
    </View>
  )
}

// ---------- 3. Through its eyes ----------
const BERRY_PARTS = ["str", "aw", "berry"]
function Eyes({ S }: { S: StageApi }) {
  const [shown, setShown] = useState(0)
  const [flipped, setFlipped] = useState<Set<number>>(new Set())
  const [tapOn, setTapOn] = useState(false)
  const [ask, setAsk] = useState(false)
  const flipRef = useRef(flipped)
  flipRef.current = flipped

  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true })
    await S.talk("bramble", "You see ten letters. The machine never does.", { mood: "ask" })
    await sleep(250)
    for (let i = 1; i <= BERRY_PARTS.length; i++) {
      if (!S.alive()) return
      setShown(i)
      sfx("pop")
      await sleep(reduceMotion() ? 0 : 320)
    }
    if (!S.alive()) return
    setTapOn(true)
    S.task("Tap each piece to flip it")
    void S.talk("bramble", "It chops the word into pieces. Tap each piece.", { mood: "ask" })
  })

  const flip = (i: number) => {
    if (!tapOn || flipRef.current.has(i)) return
    const next = new Set(flipRef.current)
    next.add(i)
    flipRef.current = next
    setFlipped(next)
    sfx("select")
    haptic.tick()
    if (next.size === BERRY_PARTS.length) {
      S.rig()?.mood("think")
      S.task("Pick an answer")
      void S.talk("bramble", "Every piece becomes a number. Now, how many r’s?", {
        mood: "think",
      }).then(() => S.alive() && setAsk(true))
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Text style={l.eyes}>WHAT YOU SEE</Text>
      <Letters word={BERRY} />
      <Text style={[l.eyes, { opacity: shown ? 1 : 0 }]}>WHAT THE MACHINE SEES</Text>
      <View style={l.chunks}>
        {BERRY_PARTS.slice(0, shown).map((p, i) =>
          flipped.has(i) ? (
            <Chunk key={`n${i}`} text={String(tkNum(p))} i={i} size={24} />
          ) : (
            <Chunk key={p} text={p} i={i} pulse={tapOn} onPress={() => flip(i)} />
          ),
        )}
      </View>
      {ask ? (
        <Choice
          S={S}
          options={["3", "0", "Can’t tell"]}
          answer="Can’t tell"
          keep
          explainR="Right. It gets 3 numbers, and the r’s are hidden inside them. So it had to guess, and it guessed 2."
          explainW="Look again: it only gets 3 numbers. The letters are hidden inside them, so it can’t count the r’s. It guessed."
        />
      ) : null}
    </View>
  )
}

// ---------- 4. Chop it ----------
const CHOP = [
  { w: "sunflower", cuts: [3] },
  { w: "playground", cuts: [4] },
  { w: "rainbows", cuts: [4, 7] },
]
const BAG = ["sun", "flower", "play", "ground", "rain", "bow", "s"]
const CUT_COLORS = [C.cyan, C.pink, C.lime]
function ChopIt({ S }: { S: StageApi }) {
  const [wi, setWi] = useState(0)
  const [got, setGot] = useState<number[]>([])
  const [bad, setBad] = useState<{ at: number; n: number }>({ at: -1, n: 0 })
  const [used, setUsed] = useState<Set<string>>(new Set())
  const busy = useRef(false)
  const it = CHOP[Math.min(wi, CHOP.length - 1)]

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Tap a gap between letters to cut" })
    void S.talk("bramble", "Your turn to chop. Cut each word into pieces from the bag.", {
      mood: "ask",
    })
  })

  const cut = async (pos: number) => {
    if (busy.current || got.includes(pos) || wi >= CHOP.length) return
    if (!it.cuts.includes(pos)) {
      setBad((b) => ({ at: pos, n: b.n + 1 }))
      S.wrong()
      void S.talk("bramble", "That piece isn’t in the bag. Try another gap.", {
        mood: "think",
        now: true,
      })
      setTimeout(() => S.alive() && setBad((b) => ({ ...b, at: -1 })), 700)
      return
    }
    const g = [...got, pos]
    setGot(g)
    sfx("whoosh")
    haptic.light()
    if (g.length < it.cuts.length) return
    busy.current = true
    const pts = [0, ...it.cuts, it.w.length]
    const pieces = pts.slice(0, -1).map((p, j) => it.w.slice(p, pts[j + 1]))
    setUsed((u) => new Set([...u, ...pieces]))
    S.right(6)
    S.rig()?.move("hop")
    await sleep(900)
    if (!S.alive()) return
    const n = wi + 1
    setWi(n)
    setGot([])
    busy.current = false
    if (n < CHOP.length) {
      void S.talk("bramble", n === 2 ? "This one needs two cuts." : "Nice chop. Next!", {
        mood: n === 2 ? "ask" : "happy",
        now: true,
      })
    } else {
      await S.talk("bramble", "That’s exactly what it does to every word you type.", {
        mood: "happy",
      })
      S.ready()
    }
  }

  const done = got.length === it.cuts.length
  // Which piece each letter falls in, once the word is fully cut.
  const pieceOf = (i: number) => it.cuts.filter((c) => c <= i).length
  return (
    <View style={{ gap: 14, alignItems: "center" }}>
      <View style={l.bagHead}>
        <Text style={l.bagHeadText}>THE MACHINE’S BAG OF PIECES</Text>
      </View>
      <View style={l.bag}>
        {BAG.map((p) => (
          <View key={p} style={[l.bagPiece, used.has(p) && { backgroundColor: C.lime }]}>
            <Text style={[l.bagText, used.has(p) && { color: C.night }]}>{p}</Text>
          </View>
        ))}
      </View>
      <Pill>{`WORD ${Math.min(wi + 1, 3)} OF 3`}</Pill>
      <View key={wi} style={l.chop}>
        {[...it.w].map((ch, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center" }}>
            <Text
              style={[l.ch, { color: done ? CUT_COLORS[pieceOf(i) % 3] : C.white }]}
              accessibilityElementsHidden
            >
              {ch}
            </Text>
            {i < it.w.length - 1 ? (
              <Gap
                cut={got.includes(i + 1)}
                bad={bad.at === i + 1 ? bad.n : 0}
                label={`Cut after ${it.w.slice(0, i + 1)}`}
                onPress={() => void cut(i + 1)}
              />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  )
}
function Gap({
  cut,
  bad,
  label,
  onPress,
}: {
  cut: boolean
  bad: number
  label: string
  onPress: () => void
}) {
  const x = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (!bad) return
    x.setValue(0)
    Animated.timing(x, {
      toValue: 1,
      duration: 350,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start()
  }, [bad, x])
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8 }}
      style={{ width: cut ? 20 : 14, height: 52, alignItems: "center" }}
    >
      <Animated.View
        style={{
          width: cut ? 3 : 2,
          flex: 1,
          marginVertical: cut ? 0 : 8,
          borderRadius: 2,
          backgroundColor: bad ? C.pink : cut ? C.lime : C.line,
          opacity: cut || bad ? 1 : 0.7,
          transform: [
            {
              translateX: x.interpolate({
                inputRange: [0, 0.25, 0.5, 0.75, 1],
                outputRange: [0, -4, 4, -3, 0],
              }),
            },
          ],
        }}
      />
    </Pressable>
  )
}

// ---------- 5. One piece or chopped? ----------
const QUICK = [
  { w: "the", a: "one" },
  { w: "blorptastic", a: "chop" },
  { w: "hello", a: "one" },
  { w: "supercalifragilistic", a: "chop" },
]
function OneOrChop({ S }: { S: StageApi }) {
  const [queue, setQueue] = useState<number[]>([0, 1, 2, 3])
  const [qi, setQi] = useState(0)
  const [got, setGot] = useState<Set<number>>(new Set())
  const [pick, setPick] = useState<string | null>(null)
  const [why, setWhy] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const again = useRef(new Set<number>())
  const picking = useRef(-1)
  const id = queue[qi]
  const q = QUICK[id]

  useScript(S, () => {
    S.foot(`${QUICK.length} LEFT`, { disabled: true, task: "Pick one piece or chopped" })
    void S.talk("tusk", "Quick fire! One piece, or chopped? Go!", { mood: "stern" })
  })

  const advance = (nq: number[]) => {
    setPick(null)
    setWhy(null)
    S.mood("ask")
    if (qi + 1 >= nq.length) {
      setOver(true)
      const r = S.rig()
      r?.arms("cheer")
      r?.move("hop")
      void S.talk("tusk", "Common words, one piece. Weird words, chopped. Hmph. You’ve got it.", {
        mood: "proud",
      }).then(() => S.ready())
      return
    }
    setQi(qi + 1)
    S.foot(`${nq.length - qi - 1} LEFT`, { disabled: true })
  }

  const tap = (o: string) => {
    if (pick || over || picking.current === qi) return
    picking.current = qi
    setPick(o)
    if (o === q.a) {
      const g = new Set(got)
      g.add(id)
      setGot(g)
      S.right(5)
      const r = S.rig()
      r?.mood("happy")
      r?.move("hop")
      setTimeout(() => {
        if (S.alive()) advance(queue)
      }, 1100)
    } else {
      S.wrong()
      S.rig()?.move("droop")
      setWhy(
        q.a === "one"
          ? `“${q.w}” is everywhere in what it read, so it gets one piece of its own.`
          : `It almost never read “${q.w}”, so it has no piece for it. It chops it into smaller ones.`,
      )
      let nq = queue
      if (!again.current.has(id)) {
        again.current.add(id)
        nq = [...queue, id]
        setQueue(nq)
      }
      S.foot("GOT IT", {
        on: () => {
          sfx("tap")
          advance(nq)
        },
      })
    }
  }
  const state = (o: string): OptState => {
    if (!pick) return "plain"
    if (o === q.a) return "good"
    return o === pick ? "bad" : "plain"
  }
  const retry = qi >= QUICK.length
  return (
    <View style={{ gap: 16, alignItems: "center" }}>
      {over ? null : (
        <>
          <Pill icon={IC.flame}>{retry ? "ONE MORE TRY" : `${Math.min(qi + 1, 4)} OF 4`}</Pill>
          <Pips total={QUICK.length} on={(i) => got.has(i)} />
        </>
      )}
      {over || !q ? null : (
        <View key={qi} style={{ alignSelf: "stretch", gap: 14, alignItems: "center" }}>
          <Text style={[l.big1, q.w.length > 12 && { fontSize: 28 }]}>{q.w}</Text>
          <View style={[l.chunks, { minHeight: 52 }]}>
            {pick
              ? chopWord(q.w).map((p, i) => <Chunk key={p + i} text={p} i={i} size={20} />)
              : null}
          </View>
          <View style={{ alignSelf: "stretch", flexDirection: "row", gap: 10 }}>
            {[
              ["one", "ONE PIECE"],
              ["chop", "CHOPPED"],
            ].map(([v, t]) => (
              <Opt
                key={v}
                label={t}
                state={state(v)}
                disabled={!!pick}
                onPress={() => tap(v)}
                style={{ flex: 1 }}
              />
            ))}
          </View>
          {why ? (
            <Card style={{ borderColor: C.sun, alignSelf: "stretch" }}>
              <Text style={l.why}>{why}</Text>
            </Card>
          ) : null}
        </View>
      )}
    </View>
  )
}

// ---------- 6. Your name in pieces ----------
function YourName({ S }: { S: StageApi }) {
  const [text, setText] = useState("")
  const tries = useRef(new Set<string>())
  const done = useRef(false)
  const fromBtn = useRef(false)
  const parts = chopText(text.trim())
  const words = text.trim().split(/\s+/).filter(Boolean)

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true, task: "Type your name, then another word" })
    void S.talk("mo", "Type your name! See how the machine chops it.", { mood: "happy" })
  })
  useEffect(() => {
    const v = text.trim()
    if (parts.length && !fromBtn.current) S.data.name = parts.join("·")
    if (v.length >= 3) tries.current.add(v.toLowerCase())
    if (!done.current && tries.current.size >= 2) {
      done.current = true
      S.rig()?.move("hop")
      S.ready()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  const note = !parts.length
    ? " "
    : parts.length === words.length
      ? `${parts.length} ${parts.length === 1 ? "piece" : "pieces"}. Common words stay whole.`
      : `${parts.length} pieces. It chopped the rare parts.`
  return (
    <View style={{ gap: 12 }}>
      <View style={l.box}>
        <View style={l.boxHead}>
          <Text style={l.boxHeadL}>THE CHOPPER</Text>
          <Text style={l.boxHeadR}>live</Text>
        </View>
        <TextInput
          value={text}
          onChangeText={(t) => {
            fromBtn.current = false
            setText(t)
            sfx("tick")
          }}
          placeholder="Type your name"
          placeholderTextColor={C.dim}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          style={l.input}
          accessibilityLabel="Type a word to chop"
        />
        <View style={l.tkout}>
          {parts.map((p, i) => (
            <Chunk key={`${i}-${p}`} text={p} i={i} num size={20} />
          ))}
        </View>
        <Text style={l.tknote}>{note}</Text>
      </View>
      <View style={l.sugg}>
        {["hello", "unhappiness", "strawberry"].map((w) => (
          <Pressable
            key={w}
            style={l.suggBtn}
            accessibilityRole="button"
            onPress={() => {
              sfx("select")
              haptic.tick()
              fromBtn.current = true
              setText(w)
            }}
          >
            <Text style={l.suggText}>{w}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

// ---------- 7. Guess the pieces ----------
const ROUNDS = [
  { t: "I love my cat", why: "Common words stay whole, one piece each." },
  { t: "goldfish", why: "Long, but so common it’s one piece." },
  { t: "supercalifragilistic", why: "Rare words get chopped into lots of small pieces." },
]
function Guess({ S }: { S: StageApi }) {
  const [r, setR] = useState(0)
  const [n, setN] = useState(() => Math.min(3, chopText(ROUNDS[0].t).length + 1))
  const [shown, setShown] = useState(-1)
  const [got, setGot] = useState(0)
  const [stars, setStars] = useState(0)
  const bump = useRef(new Animated.Value(1)).current
  const R = ROUNDS[r]
  const parts = chopText(R.t)
  const locked = shown >= 0

  const lock = async () => {
    S.foot("LOCK IN", { disabled: true })
    sfx("select")
    setShown(0)
    for (let i = 1; i <= parts.length; i++) {
      await sleep(reduceMotion() ? 0 : parts.length > 6 ? 230 : 330)
      if (!S.alive()) return
      setShown(i)
      pent(i)
      haptic.tick()
    }
    const off = Math.abs(n - parts.length)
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
    await S.talk(
      "tusk",
      (off === 0 ? "Bang on! " : off === 1 ? "So close! " : `It was ${parts.length}. `) + R.why,
      { mood: off <= 1 ? "happy" : "oops" },
    )
    if (!S.alive()) return
    if (r + 1 < ROUNDS.length) {
      S.ready("NEXT ROUND", () => {
        sfx("tap")
        const nr = r + 1
        setR(nr)
        setShown(-1)
        setGot(0)
        setN(Math.min(3, chopText(ROUNDS[nr].t).length + 1))
        S.foot("LOCK IN", { on: () => lockRef.current() })
      })
    } else {
      await S.talk("tusk", `${total} of ${ROUNDS.length * 3} stars. You think in pieces now!`, {
        mood: "happy",
      })
      S.rig()?.arms("cheer")
      S.ready()
    }
  }
  const lockRef = useRef(lock)
  lockRef.current = lock

  useScript(S, () => {
    S.foot("LOCK IN", { on: () => void lockRef.current() })
    void S.talk("tusk", "Game time! Guess how many pieces. Closer means more stars.", {
      mood: "ask",
    })
  })

  const set = (v: number) => {
    if (locked) return
    setN(Math.max(1, Math.min(12, v)))
    sfx("tick")
    haptic.tick()
    bump.setValue(1.18)
    Animated.spring(bump, { toValue: 1, friction: 4, useNativeDriver: true }).start()
  }

  return (
    <View style={{ gap: 14, alignItems: "center" }}>
      <Pill icon={IC.star}>{`ROUND ${r + 1} OF ${ROUNDS.length} · ${stars}`}</Pill>
      <View style={l.gcard}>
        {locked ? (
          <>
            <View style={l.chunks}>
              {parts.slice(0, shown).map((p, i) => (
                <Chunk key={`${r}-${i}`} text={p} i={i} size={parts.length > 4 ? 18 : 24} />
              ))}
            </View>
            <Text style={l.gcount}>{shown}</Text>
          </>
        ) : (
          <>
            <Text style={[l.gq, R.t.length > 14 && { fontSize: 22 }]}>{R.t}</Text>
            <Text style={l.gk}>HOW MANY PIECES?</Text>
          </>
        )}
      </View>
      {got ? (
        <View style={{ flexDirection: "row", gap: 8 }} accessibilityLabel={`${got} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <In key={i} delay={250 + i * 220}>
              <View style={{ opacity: i < got ? 1 : 0.25 }}>
                <Icon xml={i < got ? IC.star : STAR_DIM} size={40} />
              </View>
            </In>
          ))}
        </View>
      ) : (
        <View style={l.stepper}>
          <Pressable
            style={[l.sbtn, locked && { opacity: 0.4 }]}
            disabled={locked}
            onPress={() => set(n - 1)}
            accessibilityRole="button"
            accessibilityLabel="Fewer"
          >
            <Text style={l.sbtnText}>−</Text>
          </Pressable>
          <Animated.Text style={[l.snum, { transform: [{ scale: bump }] }]}>{n}</Animated.Text>
          <Pressable
            style={[l.sbtn, locked && { opacity: 0.4 }]}
            disabled={locked}
            onPress={() => set(n + 1)}
            accessibilityRole="button"
            accessibilityLabel="More"
          >
            <Text style={l.sbtnText}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}
const STAR_DIM =
  '<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.9L22 12l-7.4 3.1L12 22l-2.6-6.9L2 12l7.4-3.1z" fill="#C9C3EE"/></svg>'

// ---------- 8. Glitch's trick ----------
function Trick({ S }: { S: StageApi }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [reply, setReply] = useState<"none" | "typing" | "chunks" | "flipped" | "fixed">("none")
  const [flipN, setFlipN] = useState(0)
  const [ask, setAsk] = useState(false)
  const [fixing, setFixing] = useState(false)

  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true })
    await S.talk("glitch", "Watch this. I’ll make it fail on a fruit.", {
      mood: "smug",
      enter: "zoom",
    })
    if (!S.alive()) return
    sfx("whoosh")
    setMsgs([{ me: true, text: "Write banana backwards.", id: 1 }])
    await sleep(500)
    if (!S.alive()) return
    setReply("typing")
    await sleep(800)
    if (!S.alive()) return
    setReply("chunks")
    sfx("pop")
    await sleep(800)
    if (!S.alive()) return
    setReply("flipped")
    sfx("whoosh")
    await sleep(500)
    S.rig()?.arms("cheer")
    S.task("Pick the ask that fixes it")
    await S.talk("glitch", "“anaban”! It flipped the pieces, not the letters.", {
      mood: "happy",
    })
    if (S.alive()) setAsk(true)
  })

  const fix = async () => {
    setAsk(false)
    setFixing(true)
    S.foot("CONTINUE", { disabled: true, task: "" })
    setMsgs([
      { me: true, text: "Spell banana one letter at a time, then write it backwards.", id: 2 },
    ])
    setReply("none")
    sfx("whoosh")
    await sleep(500)
    if (!S.alive()) return
    setReply("fixed")
    sfx("pop")
    await sleep(700)
    for (let i = 1; i <= 6; i++) {
      if (!S.alive()) return
      setFlipN(i)
      pent(i)
      await sleep(reduceMotion() ? 0 : 230)
    }
    await sleep(300)
    await S.talk("glitch", "Hmph. Spelled out, I can’t trick it.", { mood: "oops" })
    if (!S.alive()) return
    S.rig()?.move("poof")
    sfx("glitch")
    await sleep(500)
    await S.talk("bramble", "When letters matter, ask it to spell the word out first.", {
      mood: "happy",
    })
    S.ready()
  }

  const letters = "banana"
  // The fixed reply spells banana, then the letters move to the back one by one: ananab.
  const flipped = [...letters].reverse().slice(0, flipN).join("") + letters.slice(0, 6 - flipN)
  return (
    <View style={{ gap: 12 }}>
      <Chat msgs={msgs}>
        {reply === "none" ? null : (
          <In style={l.them}>
            {reply === "typing" ? (
              <Text style={l.themText}>…</Text>
            ) : reply === "fixed" ? (
              <View style={{ gap: 6 }}>
                <Letters word={flipped} small on={(i) => i < flipN} />
                {flipN >= 6 ? <Text style={l.themBold}>ananab</Text> : null}
              </View>
            ) : (
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", gap: 4 }}>
                  {(reply === "flipped" ? ["ana", "ban"] : ["ban", "ana"]).map((p) => (
                    <Chunk key={p} text={p} i={p === "ban" ? 0 : 1} size={16} />
                  ))}
                </View>
                {reply === "flipped" ? <Text style={l.themBold}>anaban</Text> : null}
              </View>
            )}
          </In>
        )}
      </Chat>
      {ask && !fixing ? (
        <Choice
          S={S}
          column
          keep
          options={[
            "Write banana backwards. Hurry!",
            "Spell banana one letter at a time, then write it backwards.",
            "Write BANANA backwards, in capitals.",
          ]}
          answer="Spell banana one letter at a time, then write it backwards."
          explainR="Spelling it out first turns each letter into its own piece. Then flipping the pieces flips the letters."
          explainW="Hurrying or capitals still leave it with chunks. Ask it to spell the word out first, so each letter is its own piece."
          onDone={() => void fix()}
        />
      ) : null}
    </View>
  )
}

// ---------- 9. Name it ----------
function NameIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    void S.talk("bramble", "Those pieces have a real name.", { mood: "happy" })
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
      kicker="THE PIECES ARE CALLED"
      title="Tokens"
      text="AI chops every text into tokens and turns each one into a number. It reads the numbers, never the letters."
    />
  )
}

// ---------- 10. Beat Glitch ----------
type Job = { t: string; icon: keyof typeof IC; tricky: boolean }
const JOBS: Job[] = [
  { t: "Count the e’s in “excellence”", icon: "calc", tricky: true },
  { t: "Translate “hello” into French", icon: "book", tricky: false },
  { t: "Write a thank-you note to a teacher", icon: "cake", tricky: false },
  { t: "Spell your name backwards", icon: "phone", tricky: true },
  { t: "Explain why the sky is blue", icon: "moon", tricky: false },
  { t: "Give a word with exactly 5 letters", icon: "calc", tricky: true },
]
function Boss({ S }: { S: StageApi }) {
  const [deck, setDeck] = useState<number[]>(JOBS.map((_, i) => i))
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
    S.foot("CONTINUE", { disabled: true, task: "Swipe each card: easy or tricky" })
    void S.talk("glitch", "Rematch! Easy or tricky for a chatbot? Miss three and I win.", {
      mood: "ask",
      enter: "zoom",
    })
  })

  const answer = (tricky: boolean) => {
    if (busy.current || over || !deckRef.current.length) return
    const job = JOBS[deckRef.current[0]]
    busy.current = true
    if (job.tricky === tricky) {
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
        toValue: { x: tricky ? 420 : -420, y: -40 },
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
    S.rig()?.mood("smug")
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
      await S.talk(
        "glitch",
        job.tricky
          ? "Ha! That one needs single letters. Tokens hide them."
          : "Ha! That one is about meaning. Tokens handle that fine.",
        { mood: "smug", now: true },
      )
      if (!S.alive()) return
      if (livesRef.current <= 0) {
        await S.talk("glitch", "Three misses! I win this round. Again!", { mood: "smug" })
        if (!S.alive()) return
        hitsRef.current = 0
        livesRef.current = 3
        setHits(0)
        setLives(3)
        setDeck(JOBS.map((_, i) => i))
      }
      busy.current = false
    })()
  }

  const win = async () => {
    setOver(true)
    const r = S.rig()
    r?.move("poof")
    sfx("fanfare")
    S.confetti(40)
    await sleep(700)
    await S.talk("bramble", "Glitch is gone! Meaning is easy for it. Single letters are tricky.", {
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
        <View style={l.hpb} accessibilityLabel={`Glitch has ${JOBS.length - hits} health left`}>
          {JOBS.map((_, i) => (
            <View key={i} style={[l.hpSeg, i < JOBS.length - hits && l.hpOn]} />
          ))}
        </View>
        <View style={l.hearts} accessibilityLabel={`${lives} hearts left`}>
          {[0, 1, 2].map((i) => (
            <Icon key={i} xml={i < lives ? IC.heart : IC.heartOff} size={24} />
          ))}
        </View>
      </View>
      <View style={{ alignSelf: "stretch", height: 190 }}>
        {back !== undefined && !over ? (
          <View style={[l.job, { opacity: 0.6, transform: [{ scale: 0.94 }, { translateY: 10 }] }]}>
            <JobFace job={JOBS[back]} />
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
            <JobFace job={JOBS[top]} />
          </Animated.View>
        ) : null}
      </View>
      <View style={{ alignSelf: "stretch", flexDirection: "row", gap: 12 }}>
        <Opt
          label="EASY"
          color={C.cyan}
          disabled={over}
          onPress={() => answer(false)}
          style={{ flex: 1 }}
        />
        <Opt
          label="TRICKY"
          color={C.pink}
          disabled={over}
          onPress={() => answer(true)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  )
}
function JobFace({ job }: { job: Job }) {
  return (
    <View style={{ alignItems: "center", gap: 10 }}>
      <Text style={l.jobKick}>FOR A CHATBOT</Text>
      <Icon xml={IC[job.icon]} size={50} />
      <Text style={l.jobText}>{job.t}</Text>
    </View>
  )
}

// ---------- 11. Teach it ----------
function Teach({ S }: { S: StageApi }) {
  return (
    <TeachIt
      S={S}
      who="mo"
      ask="My cousin asked why it said 2 r’s. Help me explain!"
      steps={[
        "It chops words into pieces called tokens",
        "Each piece becomes a number",
        "So it never sees the single letters",
      ]}
      decoys={["It is bad at maths", "It read too fast"]}
      thanks="She gets it! “It sees pieces, not letters.” Thanks!"
      badge="YOU CAN TEACH TOKENS"
    />
  )
}

// ---------- 12. Try it today ----------
function TryIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    await S.talk("bramble", "Try the fix on a real chatbot today.", { mood: "happy" })
    S.ready()
  })
  return (
    <TryToday text="Ask any chatbot: “Spell strawberry one letter at a time, then count the r’s.” Spelling it out fixes the count." />
  )
}

// ---------- 13. Done ----------
function Finish({ S }: { S: StageApi }) {
  return (
    <Done
      S={S}
      nextId={4}
      stickerLabel="YOUR NAME IN TOKENS"
      sticker={String(S.data.name ?? "str·aw·berry")}
      teaser="Clever. Next level, I make it forget what you told it."
    />
  )
}

export const STAGE_L3: StageLevel = {
  id: 3,
  title: "The word chopper",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Count the r’s", Comp: CountR },
    { name: "Through its eyes", Comp: Eyes },
    { name: "Chop it", Comp: ChopIt },
    { name: "One piece or chopped?", Comp: OneOrChop },
    { name: "Your name in pieces", Comp: YourName },
    { name: "Guess the pieces", Comp: Guess },
    { name: "Glitch’s trick", Comp: Trick },
    { name: "Name it", Comp: NameIt },
    { name: "Beat Glitch", Comp: Boss },
    { name: "Teach it", Comp: Teach },
    { name: "Try it today", Comp: TryIt },
    { name: "Done", Comp: Finish },
  ],
}

const l = StyleSheet.create({
  bag: {
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 16,
    borderStyle: "dashed",
    borderWidth: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    padding: 10,
  },
  bagHead: { alignSelf: "stretch" },
  bagHeadText: { color: C.dim, fontFamily: F.display, fontSize: 12, letterSpacing: 1.3 },
  bagPiece: { backgroundColor: C.s2, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4 },
  bagText: { color: C.muted, fontFamily: F.bodyBold, fontSize: 15 },
  big1: { color: C.white, fontFamily: F.display, fontSize: 40, textAlign: "center" },
  bossbar: { alignItems: "center", alignSelf: "stretch", flexDirection: "row", gap: 10 },
  box: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    gap: 10,
    padding: 12,
  },
  boxHead: { flexDirection: "row", justifyContent: "space-between" },
  boxHeadL: { color: C.cyan, fontFamily: F.display, fontSize: 12, letterSpacing: 1.3 },
  boxHeadR: { color: C.dim, fontFamily: F.bodySemi, fontSize: 12 },
  ch: { fontFamily: F.display, fontSize: 30 },
  chop: { alignItems: "center", flexDirection: "row", justifyContent: "center" },
  chunk: {
    alignItems: "center",
    borderRadius: 16,
    minWidth: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chunkNum: {
    color: C.night,
    fontFamily: F.bodyBold,
    fontSize: 11,
    letterSpacing: 0.8,
    marginTop: 1,
    opacity: 0.65,
  },
  chunkSmall: { borderRadius: 10, minWidth: 0, paddingHorizontal: 8, paddingVertical: 5 },
  chunkText: { color: C.night, fontFamily: F.display },
  chunks: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    minHeight: 64,
  },
  eyes: {
    color: C.dim,
    fontFamily: F.bodyBold,
    fontSize: 12,
    letterSpacing: 1.2,
    textAlign: "center",
  },
  gcard: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    gap: 8,
    justifyContent: "center",
    minHeight: 150,
    padding: 12,
  },
  gcount: { color: C.sun, fontFamily: F.display, fontSize: 40, lineHeight: 44 },
  gk: { color: C.muted, fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 1.4 },
  gq: { color: C.white, fontFamily: F.display, fontSize: 28, lineHeight: 33, textAlign: "center" },
  hearts: { flexDirection: "row", gap: 4 },
  hpLabel: { color: C.pink, fontFamily: F.bodyBold, fontSize: 12, letterSpacing: 1.2 },
  hpOn: { backgroundColor: C.pink },
  hpSeg: { backgroundColor: C.s2, borderRadius: 4, flex: 1, height: 12 },
  hpb: { flex: 1, flexDirection: "row", gap: 3 },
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
  job: {
    alignItems: "center",
    backgroundColor: "#FFF7D6",
    borderRadius: 22,
    bottom: 0,
    justifyContent: "center",
    left: 0,
    padding: 18,
    position: "absolute",
    right: 0,
    top: 0,
  },
  jobKick: { color: C.pinkB, fontFamily: F.display, fontSize: 12, letterSpacing: 1.5 },
  jobText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 22,
    lineHeight: 28,
    textAlign: "center",
  },
  letters: { flexDirection: "row", flexWrap: "nowrap", gap: 5, justifyContent: "center" },
  lt: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderBottomWidth: 5,
    borderColor: C.line,
    borderRadius: 10,
    borderWidth: 2,
    height: 48,
    justifyContent: "center",
    width: 29,
  },
  ltOn: { backgroundColor: C.sun, borderColor: C.sunB },
  ltSmall: { borderBottomWidth: 2, borderRadius: 7, height: 32, width: 22 },
  ltText: { color: C.white, fontFamily: F.display, fontSize: 23 },
  rcount: {
    color: C.muted,
    fontFamily: F.display,
    fontSize: 18,
    letterSpacing: 1,
    textAlign: "center",
  },
  rcountNum: { color: C.sun, fontSize: 30 },
  sbtn: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderBottomWidth: 6,
    borderColor: C.line,
    borderRadius: 30,
    borderWidth: 2,
    height: 60,
    justifyContent: "center",
    width: 60,
  },
  sbtnText: { color: C.white, fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  snum: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 48,
    minWidth: 72,
    textAlign: "center",
  },
  stepper: { alignItems: "center", flexDirection: "row", gap: 18, justifyContent: "center" },
  sugg: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  suggBtn: {
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  suggText: { color: C.white, fontFamily: F.bodyBold, fontSize: 14 },
  them: {
    alignSelf: "flex-start",
    backgroundColor: C.s2,
    borderBottomLeftRadius: 5,
    borderRadius: 16,
    marginBottom: 8,
    maxWidth: "90%",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  themBold: { color: C.white, fontFamily: F.bodyBold, fontSize: 16 },
  themText: { color: C.white, fontFamily: F.bodySemi, fontSize: 15 },
  tknote: {
    color: C.muted,
    fontFamily: F.bodyBold,
    fontSize: 14,
    lineHeight: 19,
    textAlign: "center",
  },
  tkout: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    minHeight: 56,
  },
  why: { color: C.white, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 22 },
})
