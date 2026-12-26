/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, levels 1 to 3. Each level is a list of steps. A step is a small toy: it calls
 * `answer` when the player makes a graded move, or `next` when an explore step is finished.
 * The words here are the prototype's, play-tested in the World 1 prototype page.
 */
import { ReactElement, useMemo, useRef, useState } from "react"
import {
  Animated,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native"

import {
  CHOP_LIST,
  CHOP_WORD,
  END,
  LIBRARY,
  dialOdds,
  isNewSentence,
  isValidChop,
  nextCounts,
  piecesOf,
  sortCounts,
  topWord,
  writeSentence,
} from "./engine"
import { haptic } from "./haptics"
import { fx, note } from "./sound"
import { Bars, Btn, C, Chip, F, NameCard, Pop, Prompt, Rise, Say, TryCard, useShake } from "./ui"

export type StepApi = {
  level: number
  /** A graded move. The level shows the feedback sheet. */
  answer: (ok: boolean, why: string) => void
  /** Ends an explore step. */
  next: () => void
}

export type Step = { graded: boolean; Comp: (api: StepApi) => ReactElement }

export type Level = {
  id: number
  title: string
  sub: string
  keep: string
  steps: Step[]
}

export type MapNode = { id: number; title: string; sub: string; boss?: boolean; playable: boolean }

// ---------- shared step shapes ----------

type Option = { label: string; ok: boolean; why: string }

function Pick({
  api,
  say,
  sub,
  prompt,
  options,
  column,
  mood = "ask",
}: {
  api: StepApi
  say: string
  sub?: string
  prompt?: ReactElement | null
  options: Option[]
  column?: boolean
  mood?: "ask" | "wait"
}) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <View style={st.step}>
      <Say text={say} sub={sub} mood={mood} />
      {prompt ? <Rise delay={80}>{prompt}</Rise> : null}
      <View style={st.grow} />
      <View style={[st.options, column && st.optionsColumn]}>
        {options.map((o, i) => (
          <Pop key={o.label} delay={120 + i * 60} style={column ? undefined : { flexGrow: 1 }}>
            <Chip
              label={o.label}
              disabled={picked !== null}
              state={picked === i ? (o.ok ? "ok" : "no") : undefined}
              onPress={() => {
                setPicked(i)
                api.answer(o.ok, o.why)
              }}
            />
          </Pop>
        ))}
      </View>
    </View>
  )
}

function Card({
  api,
  title,
  big,
  more,
  tryIt,
}: {
  api: StepApi
  title: string
  big: string
  more: string
  tryIt: string
}) {
  return (
    <View style={st.step}>
      <Say text="Here's the name for what you just did." mood="happy" />
      <NameCard title={title} big={big} more={more} />
      <TryCard text={tryIt} />
      <View style={st.grow} />
      <Btn label="GOT IT" onPress={() => api.next()} style={{ flexGrow: 0 }} />
    </View>
  )
}

function Blank({ children }: { children: ReactElement | string }) {
  return <Text style={st.blank}>{children}</Text>
}

function Sentence({ words, blank }: { words: string; blank?: string }) {
  return (
    <Prompt>
      {words} {blank ? <Blank>{blank}</Blank> : null}
    </Prompt>
  )
}

// ---------- Level 1: be the autocomplete ----------

function L1Guess(api: StepApi) {
  const any = "Any of those could fit. Now watch how a machine picks one."
  return (
    <Pick
      api={api}
      say="Your phone guesses your next word. Can you?"
      prompt={<Sentence words="i love my" blank="?" />}
      options={[
        { label: "pizza", ok: true, why: any },
        { label: "cat", ok: true, why: any },
        { label: "dog", ok: true, why: any },
      ]}
    />
  )
}

const LIB_WORDS = ["my", "love", "is"] as const

function L1Library(api: StepApi) {
  const [word, setWord] = useState<string | null>(null)
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const counts = word ? sortCounts(nextCounts(word)) : []
  return (
    <View style={st.step}>
      <Say
        text="This machine has read only these ten lines."
        sub="Tap a word to see what came right after it."
        mood="wait"
      />
      <View style={st.library}>
        {LIBRARY.map((line, i) => (
          <Text key={i} style={st.libLine}>
            {line.split(" ").map((w, k) => {
              const hit = word === w
              const after = word !== null && line.split(" ")[k - 1] === word
              return (
                <Text
                  key={k}
                  style={[
                    hit && { color: C.sun },
                    after && { color: C.lime, fontFamily: F.bodyBold },
                  ]}
                >
                  {k ? " " : ""}
                  {w}
                </Text>
              )
            })}
          </Text>
        ))}
      </View>
      <View style={st.options}>
        {LIB_WORDS.map((w) => (
          <Chip
            key={w}
            label={w}
            state={word === w ? "sel" : undefined}
            onPress={() => {
              fx("tap")
              setWord(w)
              setSeen((s) => new Set(s).add(w))
            }}
            style={{ flexGrow: 1 }}
          />
        ))}
      </View>
      {word ? (
        <Rise key={word}>
          <Text style={st.caption}>After “{word}” it read:</Text>
          <Bars entries={counts} />
        </Rise>
      ) : null}
      <View style={st.grow} />
      <Btn
        label="CONTINUE"
        disabled={seen.size < 2}
        onPress={() => api.next()}
        style={{ flexGrow: 0 }}
      />
    </View>
  )
}

function L1PickIs(api: StepApi) {
  const [picked, setPicked] = useState<string | null>(null)
  const counts = sortCounts(nextCounts("is"))
  const top = topWord(nextCounts("is"))
  return (
    <View style={st.step}>
      <Say
        text="After “is”, which word will the machine pick?"
        sub="Tap one. The bars fill after."
      />
      <Sentence words="my cat is" blank="?" />
      <Bars
        entries={counts}
        hidden={picked === null}
        onPick={
          picked === null
            ? (w) => {
                setPicked(w)
                api.answer(
                  w === top,
                  w === top
                    ? "“Soft” came after “is” 3 times. The machine just picks the most common word."
                    : "It read “is soft” 3 times, more than anything else, so it picks “soft”.",
                )
              }
            : undefined
        }
      />
    </View>
  )
}

function L1BeMachine(api: StepApi) {
  const [words, setWords] = useState<string[]>(["i"])
  const [miss, setMiss] = useState<{ word: string; n: number } | undefined>()
  const [done, setDone] = useState(false)
  const last = words[words.length - 1]
  const counts = sortCounts(nextCounts(last))
  const top = counts[0]?.[0] ?? END
  return (
    <View style={st.step}>
      <Say
        text="Now you are the machine. Write a sentence."
        sub="Always tap the tallest bar."
        mood="wait"
      />
      <Prompt size={26}>
        {words.join(" ")} {done ? "" : <Blank>_</Blank>}
      </Prompt>
      {!done ? (
        <Rise key={last}>
          <Text style={st.caption}>After “{last}”:</Text>
          <Bars
            entries={counts}
            shakeWord={miss}
            onPick={(w) => {
              if (w !== top) {
                fx("pluck")
                haptic.wrong()
                setMiss({ word: w, n: (miss?.n ?? 0) + 1 })
                return
              }
              note(api.level, words.length - 1)
              haptic.light()
              if (w === END) {
                setDone(true)
                const s = words.join(" ")
                setTimeout(
                  () =>
                    api.answer(
                      true,
                      `You wrote “${s}”. Sounds almost right, and it only counted words.`,
                    ),
                  250,
                )
                return
              }
              setWords([...words, w])
            }}
          />
        </Rise>
      ) : null}
    </View>
  )
}

function L1Understand(api: StepApi) {
  return (
    <Pick
      api={api}
      say="So, did the machine understand cats?"
      column
      options={[
        {
          label: "YES, IT KNOWS CATS",
          ok: false,
          why: "It has never seen a cat. It only counted which word came next.",
        },
        {
          label: "NO, IT COUNTED WORDS",
          ok: true,
          why: "Right. It counts patterns in words. That’s why it can sound sure and still be wrong.",
        },
      ]}
    />
  )
}

function L1Dog(api: StepApi) {
  const no = "It only looks at “is”, and after “is” it saw “soft” most. It forgot the dog."
  return (
    <Pick
      api={api}
      say="What does the machine say next?"
      prompt={<Sentence words="my dog is" blank="?" />}
      options={[
        { label: "loud", ok: false, why: no },
        {
          label: "soft",
          ok: true,
          why: "It only looks at the last word, “is”. So the dog is soft. Real chatbots look back thousands of words.",
        },
        { label: "hot", ok: false, why: no },
      ]}
    />
  )
}

const L1: Level = {
  id: 1,
  title: "Be the autocomplete",
  sub: "Guess the next word",
  keep: "A chatbot writes by guessing the next word from what it has read.",
  steps: [
    { graded: true, Comp: L1Guess },
    { graded: false, Comp: L1Library },
    { graded: true, Comp: L1PickIs },
    { graded: true, Comp: L1BeMachine },
    { graded: true, Comp: L1Understand },
    { graded: true, Comp: L1Dog },
    {
      graded: false,
      Comp: (api) => (
        <Card
          api={api}
          title="A language model"
          big="It guesses the next word, again and again."
          more="Real ones read billions of pages and look much further back. Same trick, far bigger."
          tryIt="Type “I’ll see you” on your phone and watch the three guesses above the keyboard."
        />
      ),
    },
  ],
}

// ---------- Level 2: the creativity dial ----------

/** A horizontal dial from SAFE (0) to SURPRISING (1). Ticks as it moves. */
function Dial({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const width = useRef(1)
  const lastTick = useRef(Math.round(value * 10))
  const valueRef = useRef(value)
  valueRef.current = value
  const startRef = useRef(0)
  const set = (v: number) => {
    const c = Math.max(0, Math.min(1, v))
    const t = Math.round(c * 10)
    if (t !== lastTick.current) {
      lastTick.current = t
      haptic.tick()
      fx("tick")
    }
    onChange(c)
  }
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const v = e.nativeEvent.locationX / width.current
          startRef.current = v
          set(v)
        },
        onPanResponderMove: (_e, g) => set(startRef.current + g.dx / width.current),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const hot = value > 0.55
  return (
    <View>
      <View
        style={st.dialTrack}
        onLayout={(e: LayoutChangeEvent) =>
          (width.current = Math.max(1, e.nativeEvent.layout.width))
        }
        accessibilityRole="adjustable"
        accessibilityLabel="Creativity dial"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          set(value + (e.nativeEvent.actionName === "increment" ? 0.1 : -0.1))
        }
        {...pan.panHandlers}
      >
        <View
          pointerEvents="none"
          style={[
            st.dialFill,
            { width: `${value * 100}%`, backgroundColor: hot ? C.pink : C.cyan },
          ]}
        />
        <View
          pointerEvents="none"
          style={[st.dialKnob, { left: `${value * 100}%`, borderColor: hot ? C.pink : C.cyan }]}
        />
      </View>
      <View style={st.dialEnds}>
        <Text style={[st.dialEnd, { color: C.cyan }]}>SAFE</Text>
        <Text style={[st.dialEnd, { color: C.pink }]}>SURPRISING</Text>
      </View>
    </View>
  )
}

function Odds({ dial }: { dial: number }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.caption}>After “my”, the odds are:</Text>
      <Bars entries={dialOdds("my", dial)} percent animate={false} />
    </View>
  )
}

function History({ items }: { items: string[] }) {
  return (
    <View style={st.history}>
      {items.length === 0 ? (
        <Text style={st.historyEmpty}>Tap WRITE to make a sentence.</Text>
      ) : null}
      {items.map((s, i) => (
        <Rise key={`${i}-${s}`}>
          <Text style={[st.historyLine, i === items.length - 1 && { color: C.white }]}>{s}</Text>
        </Rise>
      ))}
    </View>
  )
}

function useWriter(level: number) {
  const [history, setHistory] = useState<string[]>([])
  const count = useRef(0)
  const write = (dial: number) => {
    const s = writeSentence(dial)
    fx("write")
    haptic.light()
    note(level, count.current++)
    const next = [...history, s].slice(-3)
    setHistory(next)
    return { s, next }
  }
  return { history, write }
}

function L2Same(api: StepApi) {
  return (
    <Pick
      api={api}
      say="Ask a chatbot the same thing twice. Same answer?"
      column
      options={[
        {
          label: "ALWAYS THE SAME",
          ok: false,
          why: "Not quite. Most chatbots have a dial that rolls the dice on each word, so answers change.",
        },
        {
          label: "OFTEN DIFFERENT",
          ok: true,
          why: "Yes. A dial rolls the dice on each word, so the answer can change every time.",
        },
      ]}
    />
  )
}

function L2Playground(api: StepApi) {
  const [dial, setDial] = useState(0.5)
  const { history, write } = useWriter(api.level)
  const [writes, setWrites] = useState(0)
  return (
    <View style={st.step}>
      <Say
        text="This dial changes how it picks words."
        sub="Slide it, then tap WRITE a few times."
        mood="wait"
      />
      <Dial value={dial} onChange={setDial} />
      <Odds dial={dial} />
      <History items={history} />
      <View style={st.grow} />
      <View style={st.row}>
        <Btn
          label="WRITE"
          tone="cyan"
          onPress={() => {
            write(dial)
            setWrites((n) => n + 1)
          }}
        />
        <Btn label="CONTINUE" disabled={writes < 3} onPress={() => api.next()} />
      </View>
    </View>
  )
}

function L2LockIn(api: StepApi) {
  const [dial, setDial] = useState(0.7)
  const { history, write } = useWriter(api.level)
  const [tries, setTries] = useState(0)
  const [won, setWon] = useState(false)
  return (
    <View style={st.step}>
      <Say
        text="Make it write the exact same sentence 3 times in a row."
        sub={
          tries >= 3 && !won ? "Push the dial all the way to safe, then write again." : undefined
        }
      />
      <Dial value={dial} onChange={setDial} />
      <History items={history} />
      <View style={st.grow} />
      <Btn
        label="WRITE"
        tone="cyan"
        disabled={won}
        onPress={() => {
          const { next } = write(dial)
          setTries((n) => n + 1)
          if (dial < 0.1 && next.length === 3 && next.every((x) => x === next[0])) {
            setWon(true)
            setTimeout(
              () =>
                api.answer(
                  true,
                  "All the way to safe, it always takes the tallest bar. Same words every time.",
                ),
              300,
            )
          }
        }}
        style={{ flexGrow: 0 }}
      />
    </View>
  )
}

function L2New(api: StepApi) {
  const [dial, setDial] = useState(0)
  const { history, write } = useWriter(api.level)
  const [hint, setHint] = useState(false)
  const [won, setWon] = useState(false)
  return (
    <View style={st.step}>
      <Say
        text="Now make it write a sentence it has never read."
        sub={hint ? "At safe it always writes the same thing. Turn the dial up." : undefined}
      />
      <Dial value={dial} onChange={setDial} />
      <Odds dial={dial} />
      <History items={history} />
      <View style={st.grow} />
      <Btn
        label="WRITE"
        tone="pink"
        disabled={won}
        onPress={() => {
          const { s } = write(dial)
          if (dial > 0.4 && isNewSentence(s)) {
            setWon(true)
            setTimeout(
              () =>
                api.answer(
                  true,
                  `“${s}” is new. High dial picks the less likely words too. Creative, and sometimes nonsense.`,
                ),
              300,
            )
          } else if (dial <= 0.4) setHint(true)
        }}
        style={{ flexGrow: 0 }}
      />
    </View>
  )
}

const L2_JOBS = [
  {
    job: "A birthday poem for your friend",
    right: "SURPRISING",
    no: "A poem should surprise. Turn it up.",
  },
  {
    job: "Your bank’s opening hours",
    right: "SAFE",
    no: "Facts need the safe setting. Low dial, no surprises.",
  },
] as const

function L2Jobs(api: StepApi) {
  const [k, setK] = useState(0)
  const [locked, setLocked] = useState(false)
  const job = L2_JOBS[k]
  const choose = (pick: "SAFE" | "SURPRISING") => {
    if (locked) return
    if (pick !== job.right) {
      setLocked(true)
      api.answer(false, job.no)
      return
    }
    if (k + 1 < L2_JOBS.length) {
      note(api.level, k + 2)
      haptic.right()
      setK(k + 1)
      return
    }
    setLocked(true)
    api.answer(true, "Fun things like a high dial. Facts like a low one.")
  }
  return (
    <View style={st.step}>
      <Say text="Where would you set the dial for this?" sub={`${k + 1} of ${L2_JOBS.length}`} />
      <Rise key={k} style={st.jobCard}>
        <Text style={st.jobText}>{job.job}</Text>
      </Rise>
      <View style={st.grow} />
      <View style={st.row}>
        <Btn label="SAFE" tone="cyan" onPress={() => choose("SAFE")} />
        <Btn label="SURPRISING" tone="pink" onPress={() => choose("SURPRISING")} />
      </View>
    </View>
  )
}

const L2: Level = {
  id: 2,
  title: "The creativity dial",
  sub: "Roll the dice on words",
  keep: "Low dial: the same safe answer. High dial: new, surprising and riskier answers.",
  steps: [
    { graded: true, Comp: L2Same },
    { graded: false, Comp: L2Playground },
    { graded: true, Comp: L2LockIn },
    { graded: true, Comp: L2New },
    { graded: true, Comp: L2Jobs },
    {
      graded: false,
      Comp: (api) => (
        <Card
          api={api}
          title="Temperature"
          big="Low means the same safe answer. High means new and surprising."
          more="That’s why the same question can get a different answer every time."
          tryIt="Ask any chatbot for a name for a pet goldfish. Tap “regenerate” three times and compare."
        />
      ),
    },
  ],
}

// ---------- Level 3: it sees pieces ----------

function L3Count(api: StepApi) {
  const no = "Count again: st-r-awbe-r-r-y. Three. Chatbots used to get this wrong too."
  return (
    <Pick
      api={api}
      say="How many r’s are in this word?"
      prompt={<Prompt size={36}>strawberry</Prompt>}
      options={[
        { label: "1", ok: false, why: no },
        { label: "2", ok: false, why: no },
        {
          label: "3",
          ok: true,
          why: "Three. Easy for you. For years, chatbots said two. Let’s see why.",
        },
      ]}
    />
  )
}

const PIECES = [
  { text: "str", id: 496, color: C.cyan },
  { text: "aw", id: 675, color: C.pink },
  { text: "berry", id: 15717, color: C.lime },
]

function Piece({
  text,
  id,
  color,
  flipped,
  onPress,
}: {
  text: string
  id: number
  color: string
  flipped: boolean
  onPress?: () => void
}) {
  const { style, shake } = useShake()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={flipped ? String(id) : text}
      onPress={() => {
        shake()
        onPress?.()
      }}
      disabled={!onPress}
    >
      <Animated.View
        style={[st.piece, { borderColor: color, backgroundColor: flipped ? color : C.s1 }, style]}
      >
        <Text style={[st.pieceText, { color: flipped ? C.night : C.white }]}>
          {flipped ? String(id) : text}
        </Text>
      </Animated.View>
    </Pressable>
  )
}

function L3Pieces(api: StepApi) {
  const [flipped, setFlipped] = useState<Set<number>>(new Set())
  const [seen, setSeen] = useState<Set<number>>(new Set())
  return (
    <View style={st.step}>
      <Say text="Here’s what the AI really gets." sub="Tap each piece to flip it." mood="wait" />
      <View style={st.pieces}>
        {PIECES.map((p, i) => (
          <Pop key={p.text} delay={i * 90}>
            <Piece
              {...p}
              flipped={flipped.has(i)}
              onPress={() => {
                fx("tap")
                note(api.level, i)
                haptic.light()
                setFlipped((f) => {
                  const n = new Set(f)
                  if (n.has(i)) n.delete(i)
                  else n.add(i)
                  return n
                })
                setSeen((s) => new Set(s).add(i))
              }}
            />
          </Pop>
        ))}
      </View>
      {seen.size === PIECES.length ? (
        <Rise>
          <Text style={st.captionBig}>
            Each piece is really a number. The AI never sees the r’s inside.
          </Text>
        </Rise>
      ) : null}
      <View style={st.grow} />
      <Btn
        label="CONTINUE"
        disabled={seen.size < PIECES.length}
        onPress={() => api.next()}
        style={{ flexGrow: 0 }}
      />
    </View>
  )
}

function L3Chop(api: StepApi) {
  const [cuts, setCuts] = useState<Set<number>>(new Set())
  const [checked, setChecked] = useState(false)
  const pieces = piecesOf(CHOP_WORD, cuts)
  const letters = CHOP_WORD.split("")
  return (
    <View style={st.step}>
      <Say
        text="Chop this word into pieces from its list."
        sub="Tap between letters to cut."
        mood="wait"
      />
      <View style={st.chopRow}>
        {letters.map((ch, i) => (
          <View key={i} style={st.chopCell}>
            {i > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Cut before letter ${i + 1}`}
                hitSlop={{ top: 14, bottom: 14 }}
                disabled={checked}
                onPress={() => {
                  fx("tick")
                  haptic.tick()
                  setCuts((c) => {
                    const n = new Set(c)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    return n
                  })
                }}
                style={st.cutHit}
              >
                <View style={[st.cut, cuts.has(i) && st.cutOn]} />
              </Pressable>
            ) : null}
            <Text style={st.chopLetter}>{ch}</Text>
          </View>
        ))}
      </View>
      <View style={st.pieces}>
        {pieces.map((p, i) => (
          <View
            key={`${i}-${p}`}
            style={[st.miniPiece, { borderColor: CHOP_LIST.includes(p) ? C.lime : C.line }]}
          >
            <Text style={st.miniPieceText}>{p}</Text>
          </View>
        ))}
      </View>
      <View style={st.dict}>
        <Text style={st.caption}>Its list:</Text>
        <Text style={st.dictText}>{CHOP_LIST.join("   ")}</Text>
      </View>
      <View style={st.grow} />
      <Btn
        label="CHECK"
        disabled={checked || cuts.size === 0}
        onPress={() => {
          setChecked(true)
          const ok = isValidChop(CHOP_WORD, cuts)
          api.answer(
            ok,
            ok
              ? "un + happi + ness. Every piece is on its list, so that’s how it reads the word."
              : "Try un | happi | ness. Every piece has to be on the list.",
          )
        }}
        style={{ flexGrow: 0 }}
      />
    </View>
  )
}

function L3HowMany(api: StepApi) {
  const [answered, setAnswered] = useState(false)
  const wrap: StepApi = {
    ...api,
    answer: (ok, why) => {
      setAnswered(true)
      api.answer(ok, why)
    },
  }
  const no = "It sees 4: “I”, “ love”, “ pizza” and “!”. Spaces stick to the word after them."
  return (
    <Pick
      api={wrap}
      say="How many pieces does it see here?"
      prompt={
        answered ? (
          <View style={st.pieces}>
            {["I", "·love", "·pizza", "!"].map((p, i) => (
              <Pop key={p} delay={i * 80}>
                <View style={[st.miniPiece, { borderColor: [C.cyan, C.pink, C.lime, C.sun][i] }]}>
                  <Text style={st.miniPieceText}>{p}</Text>
                </View>
              </Pop>
            ))}
          </View>
        ) : (
          <Prompt>I love pizza!</Prompt>
        )
      }
      options={[
        { label: "3", ok: false, why: no },
        { label: "4", ok: true, why: "Four. A whole word is often one piece, and “!” is its own." },
        { label: "13", ok: false, why: no },
      ]}
    />
  )
}

function L3Berry(api: StepApi) {
  return (
    <Pick
      api={api}
      say="So when it reads “berry”, can it see the letters inside?"
      prompt={
        <View style={st.pieces}>
          <View style={[st.piece, { borderColor: C.lime }]}>
            <Text style={[st.pieceText, { color: C.white }]}>berry</Text>
          </View>
        </View>
      }
      options={[
        {
          label: "YES",
          ok: false,
          why: "It can’t. It gets one number for the whole block, so the r’s are hidden.",
        },
        {
          label: "NO",
          ok: true,
          why: "It sees one block. The two r’s are hidden inside, so it guessed the count.",
        },
      ]}
    />
  )
}

const L3: Level = {
  id: 3,
  title: "It sees pieces",
  sub: "How AI reads a word",
  keep: "AI reads chunks called tokens, not letters. That’s why letter puzzles trip it up.",
  steps: [
    { graded: true, Comp: L3Count },
    { graded: false, Comp: L3Pieces },
    { graded: true, Comp: L3Chop },
    { graded: true, Comp: L3HowMany },
    { graded: true, Comp: L3Berry },
    {
      graded: false,
      Comp: (api) => (
        <Card
          api={api}
          title="Tokens"
          big="AI reads chunks of words, each one a number."
          more="Spelling, counting letters and rhymes can trip it up. Ask it to spell the word out first."
          tryIt="Ask a chatbot: “Spell banana one letter at a time, then count the a’s.”"
        />
      ),
    },
  ],
}

/** Levels 4 and 5 play only on the talking stage; these entries give the map, profile and
 * "next level" buttons their title and the idea to keep. */
const L4: Level = {
  id: 4,
  title: "Look back further",
  sub: "Why it forgets long chats",
  keep: "AI only sees a window of the chat. In a long chat, say the important thing again or start fresh.",
  steps: [],
}

const L5: Level = {
  id: 5,
  title: "You are what you read",
  sub: "Feed it new books, it changes",
  keep: "AI becomes what it read. Missing, one-sided or fake books make it wrong, so check what matters.",
  steps: [],
}

const L6: Level = {
  id: 6,
  title: "Glitch’s word machine",
  sub: "Boss: beat the trickster",
  keep: "A chatbot is all five ideas at once: it guesses the next word, has a heat dial, reads pieces, sees a window and becomes what it read.",
  steps: [],
}

export const LEVELS: Record<number, Level> = { 1: L1, 2: L2, 3: L3, 4: L4, 5: L5, 6: L6 }

export const WORLD_1 = {
  title: "Inside the machine",
  blurb: "World 1. Play with the parts of an AI and see how it really thinks.",
  nodes: [
    { id: 1, title: L1.title, sub: L1.sub, playable: true },
    { id: 2, title: "The word wheel", sub: L2.sub, playable: true },
    { id: 3, title: "The word chopper", sub: L3.sub, playable: true },
    { id: 4, title: "Look back further", sub: "Why it forgets long chats", playable: true },
    {
      id: 5,
      title: "You are what you read",
      sub: "Feed it new books, it changes",
      playable: true,
    },
    {
      id: 6,
      title: "Glitch’s word machine",
      sub: "Boss: beat the trickster",
      boss: true,
      playable: true,
    },
  ] as MapNode[],
}

const st = StyleSheet.create({
  blank: { color: C.lime, textDecorationLine: "underline" },
  caption: { color: C.dim, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20, marginBottom: 6 },
  captionBig: {
    color: C.white,
    fontFamily: F.bodyBold,
    fontSize: 17,
    lineHeight: 23,
    textAlign: "center",
  },
  chopCell: { alignItems: "center", flexDirection: "row" },
  chopLetter: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 28,
    lineHeight: 34,
    textAlign: "center",
    width: 20,
  },
  chopRow: { flexDirection: "row", justifyContent: "center", paddingVertical: 8 },
  cut: { backgroundColor: C.line, borderRadius: 1, height: 30, width: 2 },
  cutHit: { alignItems: "center", height: 50, justifyContent: "center", width: 10 },
  cutOn: { backgroundColor: C.pink, height: 44, width: 4 },
  dialEnd: { fontFamily: F.display, fontSize: 13, letterSpacing: 1, lineHeight: 16 },
  dialEnds: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  dialFill: { borderRadius: 22, bottom: 0, left: 0, opacity: 0.35, position: "absolute", top: 0 },
  dialKnob: {
    backgroundColor: C.white,
    borderRadius: 18,
    borderWidth: 4,
    height: 36,
    marginLeft: -18,
    position: "absolute",
    width: 36,
  },
  dialTrack: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    height: 44,
    justifyContent: "center",
  },
  dict: { alignItems: "center" },
  dictText: { color: C.sun, fontFamily: F.displaySemi, fontSize: 18, lineHeight: 22 },
  grow: { flexGrow: 1 },
  history: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    gap: 4,
    minHeight: 96,
    padding: 14,
  },
  historyEmpty: { color: C.dim, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  historyLine: { color: C.dim, fontFamily: F.displayMedium, fontSize: 18, lineHeight: 24 },
  jobCard: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    padding: 22,
  },
  jobText: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 24,
    lineHeight: 30,
    textAlign: "center",
  },
  libLine: { color: C.muted, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 23 },
  library: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    gap: 2,
    padding: 14,
  },
  miniPiece: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderRadius: 12,
    borderWidth: 2,
    height: 40,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  miniPieceText: { color: C.white, fontFamily: F.displaySemi, fontSize: 18, lineHeight: 22 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  optionsColumn: { flexDirection: "column", flexWrap: "nowrap" },
  piece: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 3,
    height: 64,
    justifyContent: "center",
    minWidth: 84,
    paddingHorizontal: 16,
  },
  pieceText: { fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  pieces: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" },
  row: { flexDirection: "row", gap: 12 },
  step: { flex: 1, gap: 16 },
})
