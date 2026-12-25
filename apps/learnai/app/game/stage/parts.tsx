/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * Pieces that several steps share: the level's title screen, the done screen, a
 * pick-and-check question, and "be the machine" (tap the longest bar to write a sentence).
 */
import { useEffect, useRef, useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import type { Mood, Who } from "../cast/cast"
import { Rig, type RigHandle } from "../cast/Rig"
import { END, nextCounts } from "../engine"
import { haptic } from "../haptics"
import { fanfare, pent, sfx } from "../sound"
import { C, F, STAR_SVG } from "../ui"
import { Bar, Icon, In, LibHead, Opt, type OptState, Sent, sleep } from "./kit"
import { praise, type StageApi } from "./Stage"

/** Runs a step's script once, when it mounts. */
export function useScript(S: StageApi, fn: () => void | Promise<void>) {
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    void fn()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** The level's first screen: a big character, the level's name and START. */
export function Intro({
  S,
  who,
  mood = "happy",
  kick,
  title,
  sub,
  glitch,
}: {
  S: StageApi
  who: Who
  mood?: Mood
  kick: string
  title: string
  sub: string
  glitch?: boolean
}) {
  const rig = useRef<RigHandle | null>(null)
  useScript(S, () => {
    S.noTalk()
    S.ready("START", () => {
      sfx("whoosh")
      S.next()
    })
  })
  return (
    <View style={{ alignItems: "center", gap: 14 }}>
      <Rig
        who={who}
        size={170}
        mood={mood}
        enter={glitch ? "zoom" : "pop"}
        onReady={(r) => {
          rig.current = r
          if (glitch) {
            sfx("glitch")
            r.glitch()
          } else sfx("pop")
          setTimeout(() => r.arms("wave"), 500)
        }}
      />
      <In delay={250}>
        <Text style={p.kick}>{kick}</Text>
      </In>
      <In delay={380}>
        <Text style={p.title}>{title}</Text>
      </In>
      <In delay={520}>
        <Text style={p.sub}>{sub}</Text>
      </In>
    </View>
  )
}

/** The last screen: stars, numbers, a sticker of what they made, and a tease from Glitch. */
export function Done({
  S,
  stickerLabel,
  sticker,
  teaser,
  nextId,
}: {
  S: StageApi
  stickerLabel: string
  sticker: string
  teaser: string
  nextId: number
}) {
  const [res] = useState(() => S.finish())
  const st = S.stats()
  const [shownXp, setShownXp] = useState(0)
  const [starsOn, setStarsOn] = useState(0)
  useScript(S, async () => {
    S.noTalk()
    S.ready(`NEXT: LEVEL ${nextId}`, () => S.goLevel(nextId))
    fanfare()
    S.confetti(60)
    // Count the sparks up.
    const steps = 20
    for (let i = 1; i <= steps; i++) {
      setTimeout(() => setShownXp(Math.round((st.xp * i) / steps)), 400 + i * 35)
    }
    for (let i = 1; i <= res.stars; i++) {
      setTimeout(
        () => {
          setStarsOn(i)
          pent(4 + i * 2)
          haptic.light()
        },
        500 + i * 260,
      )
    }
    await sleep(1600)
    await S.talk("glitch", teaser, { mood: "smug", enter: "zoom" })
  })
  return (
    <View style={{ alignItems: "center", gap: 16 }}>
      <Rig
        who="bramble"
        size={140}
        mood="happy"
        enter="pop"
        onReady={(r) => setTimeout(() => r.arms("cheer"), 300)}
      />
      <Text style={p.title}>Level done!</Text>
      <View
        style={{ flexDirection: "row", gap: 10 }}
        accessibilityLabel={`${res.stars} of 3 stars`}
      >
        {[1, 2, 3].map((i) => (
          <View
            key={i}
            style={{
              opacity: i <= starsOn ? 1 : 0.18,
              transform: [{ scale: i <= starsOn ? 1 : 0.8 }],
            }}
          >
            <Icon xml={STAR_SVG(C.sun)} size={46} />
          </View>
        ))}
      </View>
      <View style={p.stats}>
        <Stat label="TOTAL XP" value={String(shownXp)} color={C.sun} />
        <Stat label="ACCURACY" value={`${st.accuracy}%`} color={C.lime} />
        <Stat label="BEST COMBO" value={String(st.best)} color={C.pink} />
      </View>
      <In delay={700} style={p.sticker}>
        <Text style={p.stickerLabel}>{stickerLabel}</Text>
        <Text style={p.stickerText}>“{sticker}”</Text>
      </In>
    </View>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[p.stat, { borderColor: color }]}>
      <Text style={[p.statLabel, { backgroundColor: color }]}>{label}</Text>
      <Text style={[p.statValue, { color }]}>{value}</Text>
    </View>
  )
}

/**
 * A question with a few answers: pick one, press CHECK, see the answer sheet.
 * A wrong answer comes back once before the end, unless `keep`.
 */
export function Choice({
  S,
  options,
  answer,
  explainR,
  explainW,
  xp = 10,
  column,
  keep,
  onRight,
  onDone,
}: {
  S: StageApi
  options: string[]
  answer: string
  explainR: string
  explainW: string
  xp?: number
  column?: boolean
  keep?: boolean
  onRight?: () => void
  onDone?: () => void
}) {
  const [sel, setSel] = useState<string | null>(null)
  const [done, setDone] = useState<null | boolean>(null)
  const selRef = useRef<string | null>(null)
  const check = () => {
    const pick = selRef.current
    if (!pick) return
    const ok = pick === answer
    setDone(ok)
    S.foot("CHECK", { disabled: true })
    if (ok) {
      S.right(xp)
      onRight?.()
      S.sheet(true, praise(), explainR, onDone)
    } else {
      S.wrong()
      if (!keep) S.miss()
      S.sheet(false, "Not quite", explainW, onDone, "GOT IT")
    }
  }
  const state = (o: string): OptState => {
    if (done === null) return o === sel ? "sel" : "plain"
    if (o === answer) return "good"
    return o === sel ? "bad" : "plain"
  }
  return (
    <View
      style={
        column
          ? { gap: 10 }
          : { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center" }
      }
    >
      {options.map((o, i) => (
        <In key={o} delay={120 + i * 70} style={column ? undefined : { flexGrow: 1, minWidth: 90 }}>
          <Opt
            label={o}
            state={state(o)}
            disabled={done !== null}
            onPress={() => {
              sfx("select")
              haptic.tick()
              selRef.current = o
              setSel(o)
              S.mood("wait")
              S.foot("CHECK", { on: check })
            }}
          />
        </In>
      ))}
    </View>
  )
}

/** The next words after `word`, biggest first, with the end of the sentence last on a tie. */
export function rowsAfter(word: string): [string, number][] {
  return Object.entries(nextCounts(word)).sort((a, b) =>
    b[1] !== a[1] ? b[1] - a[1] : a[0] === END ? 1 : b[0] === END ? -1 : 0,
  )
}

/** Be the machine: tap the longest bar each time to write a sentence from `start`. */
export function Machine({
  S,
  start,
  onEnd,
}: {
  S: StageApi
  start: string
  onEnd: (sentence: string) => void
}) {
  const [words, setWords] = useState<string[]>([start])
  const [shake, setShake] = useState<Record<string, number>>({})
  const [over, setOver] = useState(false)
  const ding = useRef(2)
  const cur = words[words.length - 1]
  const rows = over ? [] : rowsAfter(cur)
  const top = rows[0]?.[1] ?? 1
  const max = Math.max(3, top)

  // Taps faster than a redraw count once.
  const seen = useRef(-1)
  const tap = (w: string, n: number) => {
    if (over || seen.current === words.length) return
    if (n < top) {
      setShake((s) => ({ ...s, [w]: (s[w] ?? 0) + 1 }))
      S.wrong()
      const r = S.rig()
      r?.move("shake")
      setTimeout(() => {
        if (S.alive()) S.mood("ask")
      }, 900)
      return
    }
    seen.current = words.length
    pent(ding.current++)
    haptic.light()
    S.count(true)
    S.award(3)
    if (w === END) {
      const done = [...words]
      done[done.length - 1] += "."
      setWords(done)
      setOver(true)
      S.rig()?.move("hop")
      sfx("stamp")
      onEnd(done.join(" "))
      return
    }
    setWords((ws) => [...ws, w])
  }

  return (
    <View style={{ gap: 16 }}>
      <Sent words={words} caret={!over} dropFrom={words.length - 1} />
      {over ? null : (
        <View style={{ gap: 8 }}>
          <LibHead left={`AFTER “${cur.toUpperCase()}” IT READ`} />
          {rows.map(([w, n]) => (
            <Bar
              key={`${cur}-${w}`}
              word={w}
              n={n}
              max={max}
              top={n === top}
              end={w === END}
              shakeKey={shake[w]}
              onPress={() => tap(w, n)}
            />
          ))}
        </View>
      )}
    </View>
  )
}

const p = StyleSheet.create({
  kick: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 14,
    letterSpacing: 2,
    textAlign: "center",
  },
  stat: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderRadius: 16,
    borderWidth: 2,
    flex: 1,
    overflow: "hidden",
    paddingBottom: 10,
  },
  statLabel: {
    alignSelf: "stretch",
    color: C.night,
    fontFamily: F.display,
    fontSize: 11,
    letterSpacing: 1,
    paddingVertical: 4,
    textAlign: "center",
  },
  statValue: { fontFamily: F.display, fontSize: 24, marginTop: 6 },
  stats: { alignSelf: "stretch", flexDirection: "row", gap: 10 },
  sticker: {
    alignSelf: "stretch",
    backgroundColor: "#FFF7D6",
    borderRadius: 18,
    padding: 14,
    transform: [{ rotate: "-2deg" }],
  },
  stickerLabel: { color: C.pinkB, fontFamily: F.display, fontSize: 12, letterSpacing: 1.5 },
  stickerText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 22,
    lineHeight: 28,
    marginTop: 4,
  },
  sub: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 17,
    lineHeight: 24,
    textAlign: "center",
  },
  title: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 34,
    lineHeight: 40,
    textAlign: "center",
  },
})
