/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * Pieces that several steps share: the level's title screen, the done screen, a
 * pick-and-check question, and "be the machine" (tap the longest bar to write a sentence).
 */
import { useEffect, useRef, useState } from "react"
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native"

import type { Mood, Who } from "../cast/cast"
import { Rig, type RigHandle } from "../cast/Rig"
import { END, nextCounts } from "../engine"
import { haptic } from "../haptics"
import { fanfare, pent, sfx } from "../sound"
import { C, F, STAR_SVG } from "../ui"
import { Bar, IC, Icon, In, LibHead, Opt, type OptState, Sent, sleep } from "./kit"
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

/**
 * The level's first screen: a big character, the level's name and START. With `learn` and
 * `goal` it also says up front what the level teaches and what you'll be able to do after.
 */
export function Intro({
  S,
  who,
  mood = "happy",
  kick,
  title,
  sub,
  glitch,
  learn,
  goal,
}: {
  S: StageApi
  who: Who
  mood?: Mood
  kick: string
  title: string
  sub: string
  glitch?: boolean
  learn?: string
  goal?: string
}) {
  const rig = useRef<RigHandle | null>(null)
  const withGoal = !!(learn && goal)
  useScript(S, () => {
    S.noTalk()
    S.ready("START", () => {
      sfx("whoosh")
      S.next()
    })
  })
  return (
    <View style={{ alignItems: "center", gap: withGoal ? 10 : 14 }}>
      <Rig
        who={who}
        size={withGoal ? 124 : 170}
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
        <Text style={[p.title, withGoal && { fontSize: 30, lineHeight: 36 }]}>{title}</Text>
      </In>
      <In delay={520}>
        <Text style={[p.sub, withGoal && { fontSize: 16, lineHeight: 22 }]}>{sub}</Text>
      </In>
      {withGoal ? (
        <In delay={700} style={p.goal}>
          <View style={p.goalRow}>
            <Icon xml={IC.star} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={p.goalKick}>YOU’LL LEARN</Text>
              <Text style={p.goalText}>{learn}</Text>
            </View>
          </View>
          <View style={p.goalLine} />
          <View style={p.goalRow}>
            <Icon xml={IC.target} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={p.goalKick}>BY THE END, YOU CAN</Text>
              <Text style={[p.goalText, { color: C.lime }]}>{goal}</Text>
            </View>
          </View>
        </In>
      ) : null}
    </View>
  )
}

/**
 * Teach it: someone asks you to explain the level's idea. You build the answer from idea tiles
 * in order; two tiles are myths. Getting it right stamps a badge.
 */
export function TeachIt({
  S,
  who,
  ask,
  steps,
  decoys,
  thanks,
  badge,
}: {
  S: StageApi
  who: Who
  ask: string
  steps: string[]
  decoys: string[]
  thanks: string
  badge: string
}) {
  const [tiles] = useState(() => shuffle([...steps, ...decoys]))
  const [fill, setFill] = useState<(string | null)[]>(() => steps.map(() => null))
  const [bad, setBad] = useState<number[]>([])
  const [won, setWon] = useState(false)
  const wob = useRef(new Animated.Value(0)).current
  const stamp = useRef(new Animated.Value(0)).current
  const fillRef = useRef(fill)
  fillRef.current = fill

  const paint = (f: (string | null)[]) => {
    setFill(f)
    if (f.every(Boolean)) S.foot("CHECK", { on: () => check(f) })
    else S.foot("CHECK", { disabled: true })
  }

  useScript(S, () => {
    S.foot("CHECK", { disabled: true, task: "Tap the real ideas, in order" })
    void S.talk(who, ask, { mood: "ask" })
  })

  const pickTile = (t: string) => {
    const f = fillRef.current
    if (won || f.includes(t)) return
    const i = f.indexOf(null)
    if (i < 0) return
    sfx("select")
    haptic.tick()
    setBad([])
    paint(f.map((x, j) => (j === i ? t : x)))
  }
  const clearSlot = (i: number) => {
    const f = fillRef.current
    if (won || !f[i]) return
    sfx("pop")
    setBad([])
    paint(f.map((x, j) => (j === i ? null : x)))
  }

  const check = (f: (string | null)[]) => {
    if (won) return
    if (f.every((t, i) => t === steps[i])) {
      setWon(true)
      S.foot("CHECK", { disabled: true })
      S.right(20)
      void S.talk(who, thanks, { mood: "happy" }).then(() => {
        if (!S.alive()) return
        S.rig()?.arms("cheer")
        Animated.spring(stamp, {
          toValue: 1,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }).start()
        sfx("stamp")
        haptic.press()
        S.confetti(30)
        S.ready()
      })
      return
    }
    S.wrong()
    const wrongAt = f.map((t, i) => (t === steps[i] ? -1 : i)).filter((i) => i >= 0)
    const myth = wrongAt.some((i) => !steps.includes(f[i] ?? ""))
    setBad(wrongAt)
    wob.setValue(0)
    Animated.timing(wob, {
      toValue: 1,
      duration: 400,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start()
    S.foot("CHECK", { disabled: true })
    setTimeout(() => {
      if (!S.alive()) return
      setBad([])
      paint(fillRef.current.map((t, i) => (wrongAt.includes(i) ? null : t)))
    }, 700)
    void S.talk(
      "bramble",
      myth
        ? "One of those is a myth. Swap it for a real idea."
        : "Right ideas, wrong order. What happens first?",
      { mood: "oops", now: true },
    )
  }

  const shake = wob.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -6, 6, -4, 0],
  })
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        {fill.map((t, i) => {
          const isBad = bad.includes(i)
          return (
            <Animated.View key={i} style={isBad ? { transform: [{ translateX: shake }] } : null}>
              <Pressable
                onPress={() => clearSlot(i)}
                accessibilityRole="button"
                accessibilityLabel={
                  t ? `Step ${i + 1}: ${t}. Tap to take it out` : `Step ${i + 1}, empty`
                }
                style={[
                  p.slot,
                  t ? p.slotFull : null,
                  isBad ? { borderColor: C.pink } : null,
                  won ? { borderColor: C.lime } : null,
                ]}
              >
                <View style={[p.slotNum, won ? { backgroundColor: C.lime } : null]}>
                  <Text style={[p.slotNumText, won ? { color: C.night } : null]}>{i + 1}</Text>
                </View>
                <Text style={[p.slotText, t ? { color: C.white } : null]}>
                  {t ?? "Tap an idea"}
                </Text>
              </Pressable>
            </Animated.View>
          )
        })}
      </View>
      {won ? (
        <Animated.View
          style={[
            p.badge,
            {
              transform: [
                { scale: stamp },
                {
                  rotate: stamp.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["-12deg", "-3deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={p.badgeKick}>NEW BADGE</Text>
          <Text style={p.badgeText}>{badge}</Text>
        </Animated.View>
      ) : (
        <View style={p.bank}>
          {tiles.map((t) => {
            const used = fill.includes(t)
            return (
              <Pressable
                key={t}
                disabled={used}
                onPress={() => pickTile(t)}
                accessibilityRole="button"
                accessibilityLabel={t}
                style={[p.tile, used ? { opacity: 0.2 } : null]}
              >
                <Text style={p.tileText}>{t}</Text>
              </Pressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

function shuffle<T>(a: T[]): T[] {
  const out = [...a]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The last screen: stars, numbers, a sticker of what they made, and a tease from Glitch. */
export function Done({
  S,
  stickerLabel,
  sticker,
  teaser,
  nextId,
  label,
}: {
  S: StageApi
  stickerLabel: string
  sticker: string
  teaser: string
  nextId: number
  /** The main button, when the next level can't be played yet. */
  label?: string
}) {
  const [res] = useState(() => S.finish())
  const st = S.stats()
  const [shownXp, setShownXp] = useState(0)
  const [starsOn, setStarsOn] = useState(0)
  useScript(S, async () => {
    S.noTalk()
    S.ready(label ?? `NEXT: LEVEL ${nextId}`, () => S.goLevel(nextId))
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
  badge: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: C.sun,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  badgeKick: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 10.5,
    letterSpacing: 1.4,
    opacity: 0.7,
  },
  badgeText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 17,
    marginTop: 2,
    textAlign: "center",
  },
  bank: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  goal: {
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    gap: 10,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  goalKick: { color: C.dim, fontFamily: F.display, fontSize: 11.5, letterSpacing: 1.4 },
  goalLine: { backgroundColor: C.line, height: 2 },
  goalRow: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  goalText: {
    color: C.white,
    fontFamily: F.bodySemi,
    fontSize: 15.5,
    lineHeight: 21,
    marginTop: 2,
  },
  kick: {
    color: C.cyan,
    fontFamily: F.display,
    fontSize: 14,
    letterSpacing: 2,
    textAlign: "center",
  },
  slot: {
    alignItems: "center",
    borderColor: C.line,
    borderRadius: 14,
    borderStyle: "dashed",
    borderWidth: 2,
    flexDirection: "row",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  slotFull: { backgroundColor: C.s1, borderStyle: "solid" },
  slotNum: {
    alignItems: "center",
    backgroundColor: C.s2,
    borderRadius: 13,
    height: 26,
    justifyContent: "center",
    width: 26,
  },
  slotNumText: { color: C.white, fontFamily: F.display, fontSize: 13 },
  slotText: { color: C.muted, flex: 1, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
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
  tile: {
    backgroundColor: C.s1,
    borderBottomWidth: 5,
    borderColor: C.line,
    borderRadius: 12,
    borderWidth: 2,
    flexBasis: "45%",
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  tileText: { color: C.white, fontFamily: F.bodySemi, fontSize: 14.5, lineHeight: 19 },
  title: {
    color: C.white,
    fontFamily: F.display,
    fontSize: 34,
    lineHeight: 40,
    textAlign: "center",
  },
})
