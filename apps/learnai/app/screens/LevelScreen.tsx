/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * Plays one level: its steps in order, a feedback sheet after each graded move, a missed step
 * coming back once at the end, then the done screen with the tune you played.
 */
import { useEffect, useMemo, useRef, useState } from "react"
import {
  Animated,
  Easing,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { track } from "@app-factory/telemetry"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Circle, Line, SvgXml } from "react-native-svg"

import { SPARKS_PER_RIGHT, starsFor } from "@/game/engine"
import { haptic } from "@/game/haptics"
import { LEVELS, type StepApi } from "@/game/levels"
import { finishLevel } from "@/game/progress"
import { fanfare, fx, note, preloadLevel } from "@/game/sound"
import { STAGE_BOSS } from "@/game/stage/boss"
import { STAGE_L1 } from "@/game/stage/level1"
import { STAGE_L2 } from "@/game/stage/level2"
import { STAGE_L3 } from "@/game/stage/level3"
import { STAGE_L4 } from "@/game/stage/level4"
import { STAGE_L5 } from "@/game/stage/level5"
import { StageScreen, type StageLevel } from "@/game/stage/Stage"
import { Avatar, Btn, C, Counter, F, Pop, Rise, Sheet, Sky, SPARK_SVG, STAR_SVG } from "@/game/ui"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

const PRAISE = [
  "Nice one",
  "Spot on",
  "You got it",
  "Sharp",
  "That’s it",
  "Yes!",
  "Exactly",
  "Brilliant",
]
const NOTQ = ["Not quite", "Close", "Almost", "Good guess, but no", "Tricky one"]
const pickFrom = (list: string[], last: { current: string }) => {
  let w = list[Math.floor(Math.random() * list.length)]
  if (w === last.current) w = list[(list.indexOf(w) + 1) % list.length]
  last.current = w
  return w
}

type Feedback = { ok: boolean; title: string; why: string }

/** Levels 1 to 5 and the World 1 boss play on the talking stage. */
const STAGED: Record<number, StageLevel> = {
  1: STAGE_L1,
  2: STAGE_L2,
  3: STAGE_L3,
  4: STAGE_L4,
  5: STAGE_L5,
  6: STAGE_BOSS,
}

export function LevelScreen(props: AppStackScreenProps<"Level">) {
  const { navigation, route } = props
  const staged = STAGED[route.params.id]
  if (staged) {
    return (
      <StageScreen
        key={staged.id}
        level={staged}
        onLeave={() => navigation.goBack()}
        onLevel={(id) => (LEVELS[id] ? navigation.replace("Level", { id }) : navigation.goBack())}
      />
    )
  }
  return <ClassicLevel {...props} />
}

function ClassicLevel({ navigation, route }: AppStackScreenProps<"Level">) {
  const level = LEVELS[route.params.id] ?? LEVELS[1]
  const insets = useSafeAreaInsets()

  const [queue, setQueue] = useState<number[]>(() => level.steps.map((_, i) => i))
  const [pos, setPos] = useState(0)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [retry, setRetry] = useState<Set<number>>(new Set())
  const [results, setResults] = useState<Record<number, boolean>>({})
  const [tune, setTune] = useState<number[]>([])
  const [sparks, setSparks] = useState(0)
  const [finished, setFinished] = useState<{ stars: number; streak: number } | null>(null)
  const lastPraise = useRef("")
  const startedAt = useRef(Date.now())

  useEffect(() => {
    preloadLevel(level.id)
    track("level_start", { level: level.id })
  }, [level.id])

  const stepIndex = queue[pos]
  const step = level.steps[stepIndex]
  const isRetry = pos >= level.steps.length

  const api: StepApi = useMemo(
    () => ({
      level: level.id,
      next: () => advance(),
      answer: (ok, why) => {
        if (feedback) return
        if (ok) {
          note(level.id, tune.length)
          haptic.right()
          setTune((t) => [...t, t.length])
          setSparks((s) => s + SPARKS_PER_RIGHT)
        } else {
          fx("pluck")
          haptic.wrong()
          if (!isRetry && !retry.has(stepIndex)) {
            setRetry((r) => new Set(r).add(stepIndex))
            setQueue((q) => [...q, stepIndex])
          }
        }
        setResults((r) => (stepIndex in r ? r : { ...r, [stepIndex]: ok }))
        // The answers sit at the bottom; lift them smoothly above the sheet.
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
        setFeedback({ ok, title: pickFrom(ok ? PRAISE : NOTQ, lastPraise), why })
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pos, feedback, tune.length, retry, isRetry, stepIndex, level.id],
  )

  function advance() {
    setFeedback(null)
    if (pos + 1 < queue.length) {
      setPos(pos + 1)
      return
    }
    const graded = level.steps
      .map((s, i) => (s.graded ? results[i] !== false : null))
      .filter((x) => x !== null)
    const stars = starsFor(graded as boolean[])
    const streak = finishLevel(level.id, stars, sparks)
    fanfare(level.id)
    haptic.celebrate()
    track("level_complete", {
      level: level.id,
      stars,
      misses: graded.filter((x) => !x).length,
      seconds: Math.round((Date.now() - startedAt.current) / 1000),
    })
    setFinished({ stars, streak })
  }

  if (finished) {
    return (
      <DoneView
        levelId={level.id}
        title={level.title}
        keep={level.keep}
        stars={finished.stars}
        streak={finished.streak}
        sparks={sparks}
        tune={tune}
        right={Object.values(results).filter(Boolean).length}
        total={Object.keys(results).length}
        onContinue={() => navigation.goBack()}
        bottom={insets.bottom}
        top={insets.top}
      />
    )
  }

  const Comp = step.Comp
  return (
    <Sky>
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quit level"
          hitSlop={12}
          onPress={() => {
            track("level_quit", { level: level.id, step: pos })
            navigation.goBack()
          }}
        >
          <Text style={styles.quit}>✕</Text>
        </Pressable>
        <ProgressBar value={(pos + (feedback ? 1 : 0)) / queue.length} />
        <Counter svg={SPARK_SVG} value={sparks} color={C.sun} bump={sparks} />
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.body,
          { paddingBottom: insets.bottom + (feedback ? 240 : 24) },
        ]}
        keyboardShouldPersistTaps="handled"
        scrollEnabled
      >
        {isRetry ? (
          <Rise style={styles.retry}>
            <Text style={styles.retryText}>
              Professor Bramble’s note: you missed this one. Try it again.
            </Text>
          </Rise>
        ) : null}
        <View key={pos} style={{ flex: 1 }}>
          <Comp {...api} />
        </View>
      </ScrollView>
      {feedback ? (
        <Sheet ok={feedback.ok} title={feedback.title} why={feedback.why} onContinue={advance} />
      ) : null}
    </Sky>
  )
}

function ProgressBar({ value }: { value: number }) {
  const v = useRef(new Animated.Value(value)).current
  useEffect(() => {
    Animated.timing(v, {
      toValue: value,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start()
  }, [value, v])
  return (
    <View style={styles.track}>
      <Animated.View
        style={[
          styles.fill,
          { width: v.interpolate({ inputRange: [0, 1], outputRange: ["4%", "100%"] }) },
        ]}
      >
        <View style={styles.fillShine} />
      </Animated.View>
    </View>
  )
}

function DoneView({
  levelId,
  title,
  keep,
  stars,
  streak,
  sparks,
  tune,
  right,
  total,
  onContinue,
  bottom,
  top,
}: {
  levelId: number
  title: string
  keep: string
  stars: number
  streak: number
  sparks: number
  tune: number[]
  right: number
  total: number
  onContinue: () => void
  bottom: number
  top: number
}) {
  const [playing, setPlaying] = useState(-1)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const play = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
    tune.forEach((n, i) => {
      timers.current.push(
        setTimeout(() => {
          note(levelId, n)
          haptic.tick()
          setPlaying(i)
        }, i * 260),
      )
    })
    timers.current.push(
      setTimeout(
        () => {
          fanfare(levelId)
          setPlaying(-1)
        },
        tune.length * 260 + 120,
      ),
    )
  }

  const w = 300
  const h = 92
  const gap = tune.length > 1 ? (w - 40) / (tune.length - 1) : 0
  return (
    <Sky>
      <ScrollView
        contentContainerStyle={[styles.done, { paddingTop: top + 30, paddingBottom: bottom + 24 }]}
      >
        <Pop>
          <Avatar mood="happy" size={110} />
        </Pop>
        <Rise delay={100}>
          <Text style={styles.doneTitle}>Level complete!</Text>
          <Text style={styles.doneSub}>{title}</Text>
        </Rise>
        <View style={styles.doneStars}>
          {[1, 2, 3].map((k) => (
            <Pop key={k} delay={300 + k * 180}>
              <SvgXml
                xml={STAR_SVG(k <= stars ? C.sun : C.s2)}
                width={k === 2 ? 64 : 50}
                height={k === 2 ? 64 : 50}
              />
            </Pop>
          ))}
        </View>
        <Rise delay={500} style={styles.tuneCard}>
          <Text style={styles.tuneLabel}>YOUR TUNE</Text>
          <Svg width={w} height={h}>
            {[0, 1, 2, 3, 4].map((k) => (
              <Line
                key={k}
                x1={0}
                x2={w}
                y1={14 + k * 16}
                y2={14 + k * 16}
                stroke={C.line}
                strokeWidth={2}
              />
            ))}
            {tune.map((n, i) => (
              <Circle
                key={i}
                cx={20 + i * gap}
                cy={78 - (n % 8) * 8}
                r={playing === i ? 9 : 7}
                fill={playing === i ? C.lime : [C.cyan, C.pink, C.sun, C.lime][i % 4]}
              />
            ))}
          </Svg>
          <Btn
            label="PLAY MY TUNE"
            tone="cyan"
            small
            onPress={play}
            style={{ flexGrow: 0, alignSelf: "stretch" }}
          />
        </Rise>
        <Rise delay={650} style={styles.stats}>
          <Stat label="Sparks" value={`+${sparks}`} color={C.sun} />
          <Stat label="Right first time" value={`${right}/${total}`} color={C.lime} />
          <Stat label="Day streak" value={String(streak)} color={C.orange} />
        </Rise>
        <Rise delay={800} style={styles.keep}>
          <Text style={styles.keepLabel}>Keep:</Text>
          <Text style={styles.keepText}>{keep}</Text>
        </Rise>
        <View style={{ alignSelf: "stretch", marginTop: 8 }}>
          <Btn label="CONTINUE" onPress={onContinue} style={{ flexGrow: 0 }} />
        </View>
      </ScrollView>
    </Sky>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, gap: 14, paddingHorizontal: 20, paddingTop: 10 },
  done: { alignItems: "center", gap: 16, paddingHorizontal: 22 },
  doneStars: { alignItems: "flex-end", flexDirection: "row", gap: 10 },
  doneSub: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 17,
    lineHeight: 22,
    textAlign: "center",
  },
  doneTitle: {
    color: C.lime,
    fontFamily: F.display,
    fontSize: 34,
    lineHeight: 40,
    textAlign: "center",
  },
  fill: { backgroundColor: C.lime, borderRadius: 8, height: "100%", overflow: "hidden" },
  fillShine: {
    backgroundColor: "rgba(255,255,255,0.45)",
    borderRadius: 2,
    height: 4,
    left: 8,
    position: "absolute",
    right: 8,
    top: 3,
  },
  keep: {
    alignSelf: "stretch",
    borderColor: C.lime,
    borderRadius: 18,
    borderStyle: "dashed",
    borderWidth: 2,
    gap: 4,
    padding: 14,
  },
  keepLabel: { color: C.lime, fontFamily: F.display, fontSize: 15, lineHeight: 18 },
  keepText: { color: C.white, fontFamily: F.bodySemi, fontSize: 16, lineHeight: 22 },
  quit: { color: C.dim, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  retry: {
    backgroundColor: "#3A2A12",
    borderColor: C.sun,
    borderRadius: 14,
    borderWidth: 2,
    padding: 10,
  },
  retryText: { color: C.sun, fontFamily: F.bodyBold, fontSize: 15, lineHeight: 20 },
  stat: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 18,
    borderWidth: 2,
    flex: 1,
    paddingVertical: 12,
  },
  statLabel: {
    color: C.dim,
    fontFamily: F.bodySemi,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  statValue: { fontFamily: F.display, fontSize: 22, lineHeight: 26 },
  stats: { alignSelf: "stretch", flexDirection: "row", gap: 10 },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14,
    paddingBottom: 10,
    paddingHorizontal: 18,
  },
  track: { backgroundColor: C.s2, borderRadius: 8, flex: 1, height: 16, overflow: "hidden" },
  tuneCard: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    gap: 10,
    padding: 16,
  },
  tuneLabel: {
    color: C.dim,
    fontFamily: F.display,
    fontSize: 13,
    letterSpacing: 1.5,
    lineHeight: 16,
  },
})
