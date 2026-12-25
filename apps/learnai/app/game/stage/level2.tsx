/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * World 1, level 2: "The word wheel". The same question gets different answers because the
 * chatbot spins a wheel for every word; a dial (temperature) makes the wheel safe or wild.
 */
import { useRef, useState } from "react"
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from "react-native"

import { Rig, type RigHandle } from "../cast/Rig"
import { haptic } from "../haptics"
import { good, pent, sfx } from "../sound"
import { C, F } from "../ui"
import {
  Bubble,
  type BubbleHandle,
  Chat,
  Drop,
  Icon,
  IC,
  In,
  type Msg,
  NameStamp,
  Opt,
  Pill,
  Pips,
  Sent,
  sleep,
  TryToday,
} from "./kit"
import { Done, Intro, TeachIt, useScript } from "./parts"
import type { StageApi, StageLevel } from "./Stage"
import { animDial, BANK, FISH, TempDial, Wheel, type WheelHandle } from "./wheel"

// ---------- 1. Start ----------
function Start({ S }: { S: StageApi }) {
  return (
    <Intro
      S={S}
      who="glitch"
      mood="smug"
      glitch
      kick="WORLD 1 · LEVEL 2"
      title="The word wheel"
      sub="Why does a chatbot answer the same question in different ways?"
      learn="Why the same ask gets a new answer each time"
      goal="Settle the “is the chatbot moody?” argument with your friends"
    />
  )
}

// ---------- 2. Ask again ----------
const NAMES = ["Bubbles", "Captain Splash", "Sir Swims-a-lot", "Goldie"]
function AskAgain({ S }: { S: StageApi }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [n, setN] = useState(0)
  const [busy, setBusy] = useState(true)
  const id = useRef(0)
  const add = (m: Omit<Msg, "id">) =>
    setMsgs((ms) => [...ms.filter((x) => !x.typing), { ...m, id: ++id.current }].slice(-6))

  const ask = async (i: number, first: boolean) => {
    setBusy(true)
    sfx("whoosh")
    add({ me: true, text: first ? "Name my goldfish, please" : "Again please" })
    await sleep(350)
    if (!S.alive()) return
    add({ me: false, text: "", typing: true })
    await sleep(700)
    if (!S.alive()) return
    sfx("pop")
    add({ me: false, text: NAMES[i], bold: true })
    setN(i + 1)
  }

  useScript(S, async () => {
    S.foot("CONTINUE", { disabled: true })
    await S.talk("mo", "My new goldfish needs a name. Let's ask the chatbot!", { mood: "happy" })
    await ask(0, true)
    await S.talk("mo", "Bubbles? Hmm. Ask it again.", { mood: "ask" })
    setBusy(false)
  })

  const again = async () => {
    if (busy) return
    haptic.tick()
    const i = n
    await ask(i, false)
    if (!S.alive()) return
    if (i === 1) {
      await S.talk("mo", "Captain Splash?! Once more.", { mood: "wow" })
      setBusy(false)
    } else if (i === 2) {
      await S.talk("mo", "A different one AGAIN?", { mood: "confused" })
      setBusy(false)
    } else {
      S.right(10)
      S.resetCombo()
      S.rig()?.move("shake")
      await S.talk("mo", "It keeps changing! Is it broken?", { mood: "confused" })
      await S.talk("bramble", "Not broken. It spins a wheel for every word. Come see.", {
        mood: "happy",
      })
      S.ready()
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <Chat msgs={msgs} />
      {n >= 1 && n < 4 ? (
        <In>
          <Opt
            label="ASK AGAIN"
            disabled={busy}
            onPress={() => void again()}
            icon={<Icon xml={IC.spin} size={20} />}
          />
        </In>
      ) : null}
    </View>
  )
}

// ---------- 3. Spin it ----------
function SpinIt({ S }: { S: StageApi }) {
  const wheel = useRef<WheelHandle>(null)
  const [got, setGot] = useState<string[]>([])
  const [word, setWord] = useState<string | null>(null)
  const count = useRef(0)
  const spin = async () => {
    if (!wheel.current || wheel.current.busy() || count.current >= 3) return
    S.foot("SPIN", { kind: "spin", disabled: true })
    const seg = await wheel.current.spin()
    if (!S.alive()) return
    count.current++
    const n = count.current
    S.rig()?.react("wow")
    setWord(seg.w)
    setGot((g) => [...g, seg.w])
    good(n)
    haptic.light()
    S.award(4)
    if (n >= 3) {
      await sleep(500)
      S.rig()?.move("hop")
      await S.talk("bramble", "Same start, different endings. That's why the answers change.", {
        mood: "happy",
      })
      S.ready()
    } else S.foot("SPIN", { kind: "spin", on: () => void spin() })
  }
  useScript(S, async () => {
    S.foot("SPIN", { kind: "spin", disabled: true })
    await S.talk("bramble", "Big slice, big chance. Spin it 3 times.", { mood: "ask" })
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  })
  return (
    <View style={{ gap: 16, alignItems: "center" }}>
      <Sent
        key={word ?? "q"}
        words={word ? ["my", "goldfish", "is", word] : ["my", "goldfish", "is"]}
        blank={!word}
        dropFrom={3}
        small
      />
      <Wheel ref={wheel} items={FISH} d={0.5} />
      <View style={l.chips}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[l.chip, !got[i] && { opacity: 0.4 }]}>
            {got[i] ? (
              <Drop>
                <Text style={l.chipText}>{got[i]}</Text>
              </Drop>
            ) : (
              <Text style={l.chipText}>?</Text>
            )}
          </View>
        ))}
      </View>
    </View>
  )
}

/** Mood for the talking character as the dial moves. */
function dialMood(S: StageApi, v: number) {
  S.mood(v < 0.25 ? "idle" : v > 0.75 ? "wow" : "ask")
}

// ---------- 4. Make it boring ----------
function Boring({ S }: { S: StageApi }) {
  const wheel = useRef<WheelHandle>(null)
  const [d, setD] = useState(0.6)
  const dRef = useRef(0.6)
  const [streak, setStreak] = useState(0)
  const [word, setWord] = useState<string | null>(null)
  const st = useRef(0)
  const over = useRef(false)
  const spin = async () => {
    if (!wheel.current || wheel.current.busy() || over.current) return
    S.foot("SPIN", { kind: "spin", disabled: true })
    const seg = await wheel.current.spin()
    if (!S.alive()) return
    setWord(seg.w)
    if (seg.w === "hungry") {
      st.current++
      setStreak(st.current)
      pent(st.current + 2)
      haptic.light()
      if (st.current >= 3) {
        over.current = true
        S.right(12)
        S.rig()?.arms("cheer")
        await S.talk("bramble", "Cool means safe. The same answer, every time.", { mood: "happy" })
        S.ready()
        return
      }
    } else {
      st.current = 0
      setStreak(0)
      sfx("bad")
      if (dRef.current > 0.3) {
        await S.talk("bramble", "Try turning the dial down. Cool makes the big slice bigger.", {
          mood: "think",
        })
      }
    }
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  }
  useScript(S, async () => {
    S.foot("SPIN", { kind: "spin", disabled: true })
    await S.talk("bramble", "This dial changes the wheel. Make it say *hungry* 3 times in a row.", {
      mood: "ask",
    })
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  })
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <Sent
        key={word ?? "q"}
        words={word ? ["my", "goldfish", "is", word] : ["my", "goldfish", "is"]}
        blank={!word}
        dropFrom={3}
        small
      />
      <Wheel ref={wheel} items={FISH} d={d} size={220} />
      <View style={{ alignSelf: "stretch" }}>
        <TempDial
          value={d}
          onChange={(v) => {
            dRef.current = v
            setD(v)
            dialMood(S, v)
          }}
        />
      </View>
      <Pips total={3} on={(i) => i < streak} />
    </View>
  )
}

// ---------- 5. Make it wild ----------
function Wild({ S }: { S: StageApi }) {
  const wheel = useRef<WheelHandle>(null)
  const [d, setD] = useState(0.15)
  const dRef = useRef(0.15)
  const [spins, setSpins] = useState<{ w: string; wild: boolean; id: number }[]>([])
  const [word, setWord] = useState<string | null>(null)
  const over = useRef(false)
  const id = useRef(0)
  const spin = async () => {
    if (!wheel.current || wheel.current.busy() || over.current) return
    S.foot("SPIN", { kind: "spin", disabled: true })
    const seg = await wheel.current.spin()
    if (!S.alive()) return
    setWord(seg.w)
    setSpins((s) => [...s, { w: seg.w, wild: seg.wild, id: ++id.current }].slice(-5))
    if (seg.wild) {
      over.current = true
      S.data.wild = `my goldfish is ${seg.w}`
      S.right(15)
      S.confetti(40)
      const r = S.rig()
      r?.react("wow")
      r?.move("hop")
      await sleep(400)
      await S.talk(
        "bramble",
        `"my goldfish is ${seg.w}"! Hot means surprising, and sometimes silly.`,
        {
          mood: "happy",
        },
      )
      S.ready()
      return
    }
    sfx("tick")
    if (dRef.current < 0.6) {
      await S.talk("bramble", "Hot makes room for new words. Turn it up more.", { mood: "think" })
    }
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  }
  useScript(S, async () => {
    S.foot("SPIN", { kind: "spin", disabled: true })
    await S.talk("bramble", "Now turn it *hot*. Land a word it has never read.", { mood: "ask" })
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  })
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <Sent
        key={word ?? "q"}
        words={word ? ["my", "goldfish", "is", word] : ["my", "goldfish", "is"]}
        blank={!word}
        dropFrom={3}
        small
      />
      <Wheel ref={wheel} items={FISH} d={d} size={220} />
      <View style={{ alignSelf: "stretch" }}>
        <TempDial
          value={d}
          onChange={(v) => {
            dRef.current = v
            setD(v)
            dialMood(S, v)
          }}
        />
      </View>
      <View style={l.chips}>
        {spins.map((s) => (
          <Drop key={s.id}>
            <View style={[l.chip, s.wild && { backgroundColor: C.pink, borderColor: C.pinkB }]}>
              <Text style={l.chipText}>{s.w}</Text>
            </View>
          </Drop>
        ))}
      </View>
    </View>
  )
}

// ---------- 6. Glitch's trick ----------
function Trick({ S }: { S: StageApi }) {
  const wheel = useRef<WheelHandle>(null)
  const tuskB = useRef<BubbleHandle>(null)
  const glitchB = useRef<BubbleHandle>(null)
  const tusk = useRef<RigHandle | null>(null)
  const fox = useRef<RigHandle | null>(null)
  const foxReady = useRef<((r: RigHandle) => void) | null>(null)
  const [foxOn, setFoxOn] = useState(false)
  const [foxGone, setFoxGone] = useState(false)
  const [d, setD] = useState(0.1)
  const [dialOn, setDialOn] = useState(false)
  const [word, setWord] = useState<string | null>(null)
  const over = useRef(false)

  const waitTusk = async () => {
    for (let i = 0; i < 40 && !tusk.current; i++) await sleep(50)
    return tusk.current
  }

  const spin = async () => {
    if (!wheel.current || wheel.current.busy() || over.current) return
    S.foot("SPIN", { kind: "spin", disabled: true })
    const seg = await wheel.current.spin()
    if (!S.alive()) return
    setWord(seg.w)
    if (seg.wild) {
      sfx("bad")
      const f = fox.current
      if (f) {
        f.move("hop")
        await glitchB.current?.say(f, "Ha! Still hot!", { mood: "happy" })
      }
      S.foot("SPIN", { kind: "spin", on: () => void spin() })
      return
    }
    over.current = true
    setDialOn(false)
    S.right(15)
    const t = tusk.current
    if (t) {
      t.move("hop")
      void tuskB.current?.say(t, `${seg.w}. Thank you!`, { mood: "happy" })
    }
    const f = fox.current
    if (f) {
      f.move("droop")
      await glitchB.current?.say(f, "Hmph. You got lucky.", { mood: "oops" })
      await sleep(300)
      f.move("poof")
      sfx("glitch")
      await sleep(500)
    }
    if (!S.alive()) return
    setFoxGone(true)
    await S.talk("bramble", "For facts, keep it cool. Glitch loves it hot.", { mood: "happy" })
    S.ready()
  }

  useScript(S, async () => {
    S.noTalk()
    S.foot("SPIN", { kind: "spin", disabled: true })
    const t = await waitTusk()
    if (!t || !S.alive()) return
    t.move("pop")
    sfx("pop")
    await tuskB.current?.say(t, "What time does the bank open?", { mood: "ask" })
    await sleep(400)
    if (!S.alive()) return
    const f = await new Promise<RigHandle>((res) => {
      foxReady.current = res
      setFoxOn(true)
    })
    if (!S.alive()) return
    sfx("glitch")
    f.glitch()
    await glitchB.current?.say(f, "Ooh, let me help!", { mood: "smug" })
    f.arms("cheer")
    await animDial(0.1, 1, (v) => S.alive() && setD(v), 900)
    await sleep(200)
    if (!S.alive() || !wheel.current) return
    const seg = await wheel.current.spin("midnight")
    if (!S.alive()) return
    setWord(seg.w)
    sfx("bad")
    t.move("droop")
    await tuskB.current?.say(t, "Midnight?! That's not right.", { mood: "oops" })
    f.move("hop")
    await glitchB.current?.say(f, "Heh heh. So confident!", { mood: "happy" })
    await S.talk("bramble", "Turn the dial *down*, then spin again!", { mood: "ask" })
    setDialOn(true)
    S.foot("SPIN", { kind: "spin", on: () => void spin() })
  })

  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <View style={{ alignSelf: "stretch", flexDirection: "row", gap: 8 }}>
        <Bubble ref={tuskB} style={{ flex: 1 }} />
        <View style={{ flex: 1, opacity: foxOn && !foxGone ? 1 : 0 }}>
          <Bubble ref={glitchB} />
        </View>
      </View>
      <Sent
        key={word ?? "q"}
        words={word ? ["the", "bank", "opens", "at", word] : ["the", "bank", "opens", "at"]}
        blank={!word}
        dropFrom={4}
        small
      />
      <View style={{ alignItems: "flex-end", flexDirection: "row", justifyContent: "center" }}>
        <Rig who="tusk" size={66} mood="idle" onReady={(r) => (tusk.current = r)} />
        <Wheel ref={wheel} items={BANK} d={d} size={164} />
        <View style={{ height: 66, width: 66 }}>
          {foxOn && !foxGone ? (
            <Rig
              who="glitch"
              size={66}
              mood="smug"
              enter="zoom"
              onReady={(r) => {
                fox.current = r
                foxReady.current?.(r)
                foxReady.current = null
              }}
            />
          ) : null}
        </View>
      </View>
      <View style={{ alignSelf: "stretch" }}>
        <TempDial value={d} compact disabled={!dialOn} onChange={(v) => setD(v)} />
      </View>
    </View>
  )
}

// ---------- 7. Cool or hot? ----------
type Job = { text: string; icon: keyof typeof IC; hot: boolean }
const JOBS: Job[] = [
  { text: "Medicine dose for Grandma", icon: "pill", hot: false },
  { text: "Bedtime story for your little brother", icon: "book", hot: true },
  { text: "Bank opening hours", icon: "bank", hot: false },
  { text: "Name for a new cafe", icon: "cup", hot: true },
  { text: "Answer to a maths question", icon: "calc", hot: false },
  { text: "Birthday poem for a friend", icon: "cake", hot: true },
]
function CoolHot({ S }: { S: StageApi }) {
  const [deck, setDeck] = useState<number[]>(JOBS.map((_, i) => i))
  const [doneN, setDoneN] = useState(0)
  const [over, setOver] = useState(false)
  const pan = useRef(new Animated.ValueXY()).current
  const wob = useRef(new Animated.Value(0)).current
  const busy = useRef(false)
  const deckRef = useRef(deck)
  deckRef.current = deck
  const doneRef = useRef(0)

  useScript(S, () => {
    S.foot("CONTINUE", { disabled: true })
    void S.talk("bramble", "Cool or hot? Pick the right setting for each job.", { mood: "ask" })
  })

  const answer = (hot: boolean) => {
    if (busy.current || !deckRef.current.length) return
    const job = JOBS[deckRef.current[0]]
    busy.current = true
    if (job.hot === hot) {
      Animated.timing(pan, {
        toValue: { x: hot ? 420 : -420, y: -40 },
        duration: 260,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start(() => {
        pan.setValue({ x: 0, y: 0 })
        const rest = deckRef.current.slice(1)
        setDeck(rest)
        busy.current = false
        if (!rest.length) {
          setOver(true)
          const r = S.rig()
          r?.arms("cheer")
          r?.move("hop")
          void S.talk("bramble", "All sorted. You know when to keep it cool.", {
            mood: "happy",
          }).then(() => S.ready())
        }
      })
      doneRef.current++
      setDoneN(doneRef.current)
      pent(doneRef.current + 1)
      haptic.light()
      S.count(true)
      S.award(4)
      S.mood("happy")
    } else {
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
        busy.current = false
      })
      S.wrong()
      void S.talk(
        "bramble",
        job.hot
          ? "This one should be fun and new. Turn it hot!"
          : "This one needs the one right answer. Keep it cool.",
        { mood: "oops" },
      )
    }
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
      <Pill>{`${doneN} OF ${JOBS.length} SORTED`}</Pill>
      <View style={{ alignSelf: "stretch", height: 190 }}>
        {back !== undefined && !over ? (
          <View style={[l.job, { opacity: 0.6, transform: [{ scale: 0.94 }, { translateY: 10 }] }]}>
            <JobFace job={JOBS[back]} />
          </View>
        ) : null}
        {top !== undefined ? (
          <Animated.View
            key={top}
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
          label="COOL"
          color={C.cyan}
          icon={<Icon xml={IC.snow} size={22} />}
          disabled={over}
          onPress={() => answer(false)}
          style={{ flex: 1 }}
        />
        <Opt
          label="HOT"
          color={C.pink}
          icon={<Icon xml={IC.fire} size={22} />}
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
      <Text style={l.jobKick}>THE JOB</Text>
      <Icon xml={IC[job.icon]} size={54} />
      <Text style={l.jobText}>{job.text}</Text>
    </View>
  )
}

// ---------- 8. Name it ----------
function NameIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    void S.talk("bramble", "That dial has a real name.", { mood: "happy" })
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
      kicker="THE DIAL IS CALLED"
      title="Temperature"
      text="Low temperature: the same safe answer. High temperature: new, surprising, sometimes wrong answers."
    />
  )
}

// ---------- Teach it ----------
function Teach({ S }: { S: StageApi }) {
  return (
    <TeachIt
      S={S}
      who="tusk"
      ask="My team says the chatbot is moody. Help me explain!"
      steps={[
        "It has a wheel of likely next words",
        "It spins the wheel for every word",
        "Hot spins pick rarer words, cool picks the top one",
      ]}
      decoys={["It forgot your question", "It gets bored of old answers"]}
      thanks="Team’s convinced! No moods, just a spinning wheel. Good work!"
      badge="YOU CAN EXPLAIN THE WHEEL"
    />
  )
}

// ---------- 9. Try it today ----------
function TryIt({ S }: { S: StageApi }) {
  useScript(S, async () => {
    await S.talk("mo", "I'm calling him Captain Splash. Final answer.", { mood: "happy" })
    S.ready()
  })
  return (
    <TryToday text="Ask any chatbot for a goldfish name. Tap regenerate 3 times and watch the wheel spin." />
  )
}

// ---------- 10. Done ----------
function Finish({ S }: { S: StageApi }) {
  return (
    <Done
      S={S}
      nextId={3}
      stickerLabel="YOUR WILDEST SPIN"
      sticker={String(S.data.wild ?? "my goldfish is a wizard")}
      teaser="Fine. You won this one. In level 3, I start making things up."
    />
  )
}

export const STAGE_L2: StageLevel = {
  id: 2,
  title: "The word wheel",
  steps: [
    { name: "Start", Comp: Start },
    { name: "Ask again", Comp: AskAgain },
    { name: "Spin it", Comp: SpinIt },
    { name: "Make it boring", Comp: Boring },
    { name: "Make it wild", Comp: Wild },
    { name: "Glitch's trick", Comp: Trick },
    { name: "Cool or hot?", Comp: CoolHot },
    { name: "Name it", Comp: NameIt },
    { name: "Teach it", Comp: Teach },
    { name: "Try it today", Comp: TryIt },
    { name: "Done", Comp: Finish },
  ],
}

const l = StyleSheet.create({
  chip: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 14,
    borderWidth: 2,
    minWidth: 70,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { color: C.white, fontFamily: F.display, fontSize: 16, textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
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
    fontSize: 24,
    lineHeight: 30,
    textAlign: "center",
  },
})
