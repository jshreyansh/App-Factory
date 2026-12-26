/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * Plays a talking level (World 1, levels 1 and 2). One step at a time: a character on top who
 * talks, the toy in the middle, and the main button pinned at the bottom. Right answers ding
 * higher as the combo grows; a missed question comes back once before the end.
 */
import { ReactElement, useEffect, useMemo, useRef, useState } from "react"
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { track } from "@app-factory/telemetry"
import { KeyboardAvoidingView } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import type { Mood, Who } from "../cast/cast"
import type { RigHandle } from "../cast/Rig"
import { starsFor } from "../engine"
import { haptic } from "../haptics"
import { finishLevel } from "../progress"
import { good, initSound, sfx } from "../sound"
import { C, Counter, F, Sky, SPARK_SVG } from "../ui"
import {
  AnswerSheet,
  ComboToast,
  Confetti,
  Cta,
  Flash,
  type ComboHandle,
  type ConfettiHandle,
  type FlashHandle,
  type FootKind,
  type FootState,
  type SayOpts,
  type SheetState,
  TalkHeader,
  type TalkHandle,
} from "./kit"

export type StageApi = {
  level: number
  /** True while this step is still the one on screen. */
  alive: () => boolean
  talk: (who: Who, text: string, opts?: SayOpts) => Promise<void>
  noTalk: () => void
  /** The character talking at the top, if any. */
  rig: () => RigHandle | null
  mood: (m: Mood) => void
  /**
   * The main button. A disabled button shows the step's task instead of its label; the task
   * stays for the step until a new one is given.
   */
  foot: (
    label: string,
    opts?: { disabled?: boolean; kind?: FootKind; hide?: boolean; on?: () => void; task?: string },
  ) => void
  /** What to do on this step, in a few words, verb first ("Tap every r in strawberry"). */
  task: (text: string) => void
  ready: (label?: string, on?: () => void) => void
  next: () => void
  right: (xp?: number) => void
  wrong: () => void
  award: (n: number) => void
  /** A right move that only counts as a try (no ding of its own). */
  count: (ok: boolean) => void
  resetCombo: () => void
  combo: () => number
  sheet: (ok: boolean, title: string, text: string, onGo?: () => void, label?: string) => void
  confetti: (n?: number) => void
  /** This step comes back once before the end. */
  miss: () => void
  retrying: boolean
  data: Record<string, string | number | boolean | undefined>
  stats: () => { xp: number; best: number; accuracy: number }
  /** Saves the level as done. Call once, on the last step. */
  finish: () => { stars: number; streak: number }
  goLevel: (id: number) => void
  leave: () => void
}

export type StageStep = { name: string; Comp: (p: { S: StageApi }) => ReactElement }
export type StageLevel = { id: number; title: string; steps: StageStep[] }

const PRAISE = ["Nice!", "Yes!", "Exactly!", "You got it!", "Sharp!", "Spot on!", "Nailed it!"]
let lastPraise = ""
export function praise() {
  let w = PRAISE[Math.floor(Math.random() * PRAISE.length)]
  if (w === lastPraise) w = PRAISE[(PRAISE.indexOf(w) + 1) % PRAISE.length]
  lastPraise = w
  return w
}

export function StageScreen({
  level,
  onLeave,
  onLevel,
}: {
  level: StageLevel
  onLeave: () => void
  onLevel: (id: number) => void
}) {
  const insets = useSafeAreaInsets()
  const last = level.steps.length - 1
  const [order, setOrder] = useState<number[]>(() => level.steps.map((_, i) => i))
  const [pos, setPos] = useState(0)
  const [foot, setFoot] = useState<FootState>({ label: "CONTINUE", disabled: true })
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const [xp, setXp] = useState(0)
  const [hot, setHot] = useState(false)
  // A line waits to be read: the play area dims and the main button becomes NEXT.
  const [gating, setGating] = useState(false)
  const taskRef = useRef("")

  const talk = useRef<TalkHandle>(null)
  const comboRef = useRef<ComboHandle>(null)
  const flash = useRef<FlashHandle>(null)
  const conf = useRef<ConfettiHandle>(null)
  const scroll = useRef<ScrollView>(null)
  const G = useRef({ xp: 0, combo: 0, best: 0, right: 0, tries: 0, results: [] as boolean[] })
  const data = useRef<StageApi["data"]>({})
  const missed = useRef<number[]>([])
  const retried = useRef(new Set<number>())
  const token = useRef(0)
  const started = useRef(Date.now())
  const finished = useRef(false)
  const shake = useRef(new Animated.Value(0)).current

  useEffect(() => {
    initSound()
    track("level_start", { level: level.id })
  }, [level.id])

  const stepIndex = order[pos]
  const retrying = pos >= last && stepIndex !== last
  const progress = order.length > 1 ? pos / (order.length - 1) : 1

  const api: StageApi = useMemo(() => {
    const my = ++token.current
    const alive = () => my === token.current
    const guard =
      <A extends unknown[]>(fn: (...a: A) => void) =>
      (...a: A) => {
        if (alive()) fn(...a)
      }
    const award = (n: number) => {
      G.current.xp += n
      setTimeout(() => {
        if (!alive() && !finished.current) return
        setXp(G.current.xp)
        sfx("coin")
      }, 320)
    }
    const showCombo = () => {
      const c = G.current.combo
      setHot(c >= 3)
      if (c < 2) return
      comboRef.current?.show(c)
      if (c === 3 || c === 5) setTimeout(() => sfx("streak"), 380)
    }
    const S: StageApi = {
      level: level.id,
      alive,
      retrying,
      data: data.current,
      talk: (who, text, opts) =>
        alive() ? (talk.current?.say(who, text, opts) ?? Promise.resolve()) : Promise.resolve(),
      noTalk: guard(() => talk.current?.hide()),
      rig: () => (alive() ? (talk.current?.rig() ?? null) : null),
      mood: guard((m: Mood) => talk.current?.rig()?.mood(m)),
      foot: guard((label: string, o: Omit<FootState, "label"> = {}) => {
        if (o.task !== undefined) taskRef.current = o.task
        setFoot({ label, ...o, task: taskRef.current })
      }),
      task: guard((text: string) => {
        taskRef.current = text
        setFoot((f) => ({ ...f, task: text }))
      }),
      ready: guard((label?: string, on?: () => void) =>
        setFoot({ label: label ?? "CONTINUE", on, task: taskRef.current }),
      ),
      next: guard(() => advance()),
      award: guard(award),
      count: guard((ok: boolean) => {
        G.current.tries++
        G.current.results.push(ok)
        if (ok) {
          G.current.right++
          G.current.combo++
          G.current.best = Math.max(G.current.best, G.current.combo)
          showCombo()
        } else {
          G.current.combo = 0
          setHot(false)
        }
      }),
      right: guard((n = 10) => {
        talk.current?.rig()?.react("yay")
        G.current.combo++
        G.current.best = Math.max(G.current.best, G.current.combo)
        G.current.right++
        G.current.tries++
        G.current.results.push(true)
        good(G.current.combo)
        haptic.right()
        award(n)
        showCombo()
        flash.current?.ok()
      }),
      wrong: guard(() => {
        const r = talk.current?.rig()
        r?.react(r.teacher ? "stern" : "oops")
        G.current.combo = 0
        G.current.tries++
        G.current.results.push(false)
        setHot(false)
        sfx("bad")
        haptic.wrong()
      }),
      resetCombo: guard(() => {
        G.current.combo = 0
        setHot(false)
      }),
      combo: () => G.current.combo,
      sheet: guard(
        (ok: boolean, title: string, text: string, onGo?: () => void, label?: string) => {
          const r = talk.current?.rig()
          if (r) {
            r.mood(ok ? "happy" : "oops")
            r.move(ok ? "hop" : "droop")
          }
          if (!ok) {
            shake.setValue(0)
            Animated.timing(shake, {
              toValue: 1,
              duration: 400,
              easing: Easing.linear,
              useNativeDriver: true,
            }).start()
          }
          setSheet({ ok, title, text, onGo, label })
        },
      ),
      confetti: guard((n?: number) => conf.current?.burst(n)),
      miss: guard(() => {
        if (retrying || retried.current.has(stepIndex)) return
        retried.current.add(stepIndex)
        missed.current.push(stepIndex)
      }),
      stats: () => {
        const g = G.current
        return {
          xp: g.xp,
          best: g.best,
          accuracy: g.tries ? Math.round((g.right / g.tries) * 100) : 100,
        }
      },
      finish: () => {
        const g = G.current
        const stars = starsFor(g.results.length ? g.results : [true])
        if (finished.current) return { stars, streak: 0 }
        finished.current = true
        const streak = finishLevel(level.id, stars, g.xp)
        haptic.celebrate()
        track("level_complete", {
          level: level.id,
          stars,
          misses: g.results.filter((x) => !x).length,
          seconds: Math.round((Date.now() - started.current) / 1000),
        })
        return { stars, streak }
      },
      goLevel: (id: number) => onLevel(id),
      leave: () => onLeave(),
    }
    return S
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, order])

  function advance() {
    setSheet(null)
    talk.current?.cancel()
    taskRef.current = ""
    setGating(false)
    scroll.current?.scrollTo({ y: 0, animated: false })
    setFoot({ label: "CONTINUE", disabled: true })
    // Missed questions come back once, just before the last screen.
    if (order[pos + 1] === last && missed.current.length) {
      const back = missed.current.splice(0)
      setOrder((o) => [...o.slice(0, pos + 1), ...back, ...o.slice(pos + 1)])
    }
    setPos((p) => p + 1)
  }

  const step = level.steps[stepIndex] ?? level.steps[last]
  const Comp = step.Comp

  return (
    <Sky>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quit level"
            hitSlop={12}
            onPress={() => {
              if (!finished.current) track("level_quit", { level: level.id, step: pos })
              onLeave()
            }}
          >
            <Text style={styles.quit}>✕</Text>
          </Pressable>
          <ProgressBar value={progress} hot={hot} />
          <Counter svg={SPARK_SVG} value={xp} color={C.sun} bump={xp} />
        </View>
        <ComboToast ref={comboRef} top={insets.top + 50} />
        <TalkHeader ref={talk} onGate={setGating} />
        <Animated.View
          pointerEvents={gating ? "none" : "auto"}
          onTouchStart={() => talk.current?.ack()}
          style={{
            flex: 1,
            opacity: gating ? 0.45 : 1,
            transform: [
              {
                translateX: shake.interpolate({
                  inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
                  outputRange: [0, -6, 6, -6, 6, 0],
                }),
              },
            ],
          }}
        >
          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            contentContainerStyle={[styles.play, { paddingBottom: sheet ? 230 : 16 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {retrying ? (
              <View style={styles.retry}>
                <Text style={styles.retryText}>
                  Professor Bramble’s note: you missed this one. Try it again.
                </Text>
              </View>
            ) : null}
            <Comp key={pos} S={api} />
          </ScrollView>
        </Animated.View>
        {gating ? (
          <View style={[styles.foot, { paddingBottom: insets.bottom + 14 }]}>
            <Cta
              label="NEXT"
              kind="next"
              onPress={() => {
                sfx("tap")
                talk.current?.next()
              }}
            />
          </View>
        ) : foot.hide ? null : (
          <View style={[styles.foot, { paddingBottom: insets.bottom + 14 }]}>
            <Cta
              label={foot.label}
              disabled={foot.disabled}
              kind={foot.kind}
              task={foot.task}
              onPress={() => {
                if (foot.disabled) return
                sfx("tap")
                talk.current?.ack()
                if (foot.on) foot.on()
                else advance()
              }}
            />
          </View>
        )}
      </KeyboardAvoidingView>
      <Flash ref={flash} />
      {sheet ? (
        <AnswerSheet
          key={sheet.title + sheet.text}
          sheet={sheet}
          bottom={insets.bottom}
          onGo={() => {
            sfx("tap")
            talk.current?.ack()
            const go = sheet.onGo
            setSheet(null)
            if (go) go()
            else advance()
          }}
        />
      ) : null}
      <Confetti ref={conf} />
    </Sky>
  )
}

function ProgressBar({ value, hot }: { value: number; hot: boolean }) {
  const v = useRef(new Animated.Value(value)).current
  useEffect(() => {
    Animated.spring(v, { toValue: value, friction: 7, tension: 60, useNativeDriver: false }).start()
  }, [value, v])
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: hot ? C.sun : C.lime,
            width: v.interpolate({
              inputRange: [0, 1],
              outputRange: ["4%", "100%"],
              extrapolate: "clamp",
            }),
          },
        ]}
      >
        <View style={styles.shine} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { borderRadius: 9, height: "100%", overflow: "hidden" },
  foot: {
    backgroundColor: "rgba(17,14,38,0.7)",
    borderTopColor: "rgba(59,52,112,0.6)",
    borderTopWidth: 2,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  play: { flexGrow: 1, gap: 18, justifyContent: "center", paddingHorizontal: 20, paddingTop: 12 },
  quit: { color: C.dim, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  retry: {
    backgroundColor: "#3A2A12",
    borderColor: C.sun,
    borderRadius: 14,
    borderWidth: 2,
    padding: 10,
  },
  retryText: { color: C.sun, fontFamily: F.bodyBold, fontSize: 15, lineHeight: 20 },
  shine: {
    backgroundColor: "rgba(255,255,255,0.5)",
    borderRadius: 2,
    height: 4,
    left: 8,
    position: "absolute",
    right: 8,
    top: 3,
  },
  top: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingBottom: 10,
    paddingHorizontal: 16,
  },
  track: { backgroundColor: C.s1, borderRadius: 9, flex: 1, height: 16, overflow: "hidden" },
})
