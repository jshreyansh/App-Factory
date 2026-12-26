/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours that change with each world */
/**
 * The road to AI Native: all six worlds top to bottom, what each one makes you able to do,
 * the big steps on the way (you understand AI, you're proficient, you're building), and the
 * AI Native goal at the end. "You are here" marks the world you're on.
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { SvgXml } from "react-native-svg"

import { charSvg } from "@/game/chars"
import { haptic } from "@/game/haptics"
import { liveStreak, useProgress } from "@/game/progress"
import {
  currentStage,
  GOAL,
  LEVELS_PER_WORLD,
  levelsDone,
  ROAD,
  TOTAL_LEVELS,
  worldLevelsDone,
} from "@/game/road"
import { fx } from "@/game/sound"
import { C, Counter, F, FLAME_SVG, LOCK_SVG, Rise, Sky, SPARK_SVG } from "@/game/ui"
import type { TabScreenProps } from "@/navigators/navigationTypes"

const CHECK_SVG =
  '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#15122E" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'

export function RoadScreen({ navigation }: TabScreenProps<"Road">) {
  const insets = useSafeAreaInsets()
  const progress = useProgress()
  const here = currentStage(progress)
  const done = levelsDone(progress)

  return (
    <Sky>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.brand}>Your road</Text>
        <View style={styles.counters}>
          <Counter svg={FLAME_SVG} value={liveStreak(progress)} color={C.orange} />
          <Counter svg={SPARK_SVG} value={progress.sparks} color={C.sun} />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Rise>
          <Text style={styles.lead}>Six worlds take you from curious to AI Native.</Text>
          <View style={styles.total}>
            <View style={styles.totalTrack}>
              <View
                style={[
                  styles.totalFill,
                  { width: `${Math.max(3, (done / TOTAL_LEVELS) * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.totalText}>
              {done} of {TOTAL_LEVELS} levels
            </Text>
          </View>
        </Rise>

        {ROAD.map((stage, i) => {
          const isDone = stage.n < here
          const isHere = stage.n === here
          const inWorld = worldLevelsDone(progress, stage.n)
          return (
            <Rise key={stage.n} delay={80 + i * 70}>
              <View style={styles.row}>
                <View style={styles.rail}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: isDone || isHere ? stage.color : C.s2 },
                      isHere && styles.dotHere,
                    ]}
                  >
                    {isDone ? (
                      <SvgXml xml={CHECK_SVG} width={22} height={22} />
                    ) : isHere ? (
                      <Text style={styles.dotNum}>{stage.n}</Text>
                    ) : (
                      <SvgXml xml={LOCK_SVG} width={20} height={20} />
                    )}
                  </View>
                  <View style={[styles.line, isDone && { backgroundColor: stage.color }]} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`World ${stage.n}, ${stage.world}, rank ${stage.rank}${
                    isHere ? ", you are here" : isDone ? ", done" : ", locked"
                  }`}
                  disabled={!isHere}
                  onPress={() => {
                    fx("tap")
                    haptic.press()
                    navigation.navigate("Learn")
                  }}
                  style={[
                    styles.card,
                    isHere && { borderColor: stage.color },
                    !isHere && !isDone && styles.cardLocked,
                  ]}
                >
                  {isHere ? (
                    <View style={[styles.here, { backgroundColor: stage.color }]}>
                      <Text style={styles.hereText}>YOU ARE HERE</Text>
                    </View>
                  ) : null}
                  <Text style={[styles.kicker, { color: isDone || isHere ? stage.color : C.dim }]}>
                    WORLD {stage.n} · {stage.rank.toUpperCase()}
                  </Text>
                  <Text style={styles.world}>{stage.world}</Text>
                  <Text style={styles.can}>{stage.can}</Text>
                  {isHere ? (
                    <View style={styles.worldProgress}>
                      <View style={styles.worldTrack}>
                        <View
                          style={[
                            styles.worldFill,
                            {
                              backgroundColor: stage.color,
                              width: `${Math.max(4, (inWorld / LEVELS_PER_WORLD) * 100)}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.worldCount}>
                        {inWorld}/{LEVELS_PER_WORLD}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>
              {stage.milestone ? (
                <View style={styles.row}>
                  <View style={styles.rail}>
                    <View style={[styles.line, isDone && { backgroundColor: stage.color }]} />
                  </View>
                  <View
                    style={[
                      styles.milestone,
                      { borderColor: stage.color },
                      isDone && { backgroundColor: stage.color },
                    ]}
                  >
                    <Text style={[styles.milestoneText, { color: isDone ? C.night : stage.color }]}>
                      {stage.milestone}
                    </Text>
                  </View>
                </View>
              ) : null}
            </Rise>
          )
        })}

        <Rise delay={80 + ROAD.length * 70}>
          <View style={styles.goal}>
            <SvgXml xml={charSvg("nova", "happy")} width={72} height={72} />
            <Text style={styles.goalKicker}>THE GOAL</Text>
            <Text style={styles.goalTitle}>{GOAL.rank}</Text>
            <Text style={styles.goalCan}>{GOAL.can}</Text>
          </View>
        </Rise>
      </ScrollView>
    </Sky>
  )
}

const styles = StyleSheet.create({
  body: { gap: 0, paddingBottom: 40, paddingHorizontal: 20, paddingTop: 4 },
  brand: { color: C.white, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  can: { color: C.muted, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 21 },
  card: {
    backgroundColor: C.s1,
    borderBottomWidth: 6,
    borderColor: C.line,
    borderRadius: 20,
    borderWidth: 2,
    flex: 1,
    gap: 4,
    marginBottom: 14,
    padding: 14,
  },
  cardLocked: { opacity: 0.6 },
  counters: { flexDirection: "row", gap: 16 },
  dot: {
    alignItems: "center",
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  dotHere: { borderColor: C.white, borderWidth: 3 },
  dotNum: { color: C.night, fontFamily: F.display, fontSize: 20, lineHeight: 24 },
  goal: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderBottomColor: C.sunB,
    borderBottomWidth: 6,
    borderColor: C.sun,
    borderRadius: 24,
    borderWidth: 2,
    gap: 4,
    marginTop: 6,
    padding: 20,
  },
  goalCan: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  goalKicker: {
    color: C.sun,
    fontFamily: F.display,
    fontSize: 13,
    letterSpacing: 1.5,
    lineHeight: 16,
  },
  goalTitle: { color: C.white, fontFamily: F.display, fontSize: 32, lineHeight: 38 },
  here: {
    alignSelf: "flex-start",
    borderRadius: 10,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  hereText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 12,
    letterSpacing: 1,
    lineHeight: 16,
  },
  kicker: { fontFamily: F.display, fontSize: 13, letterSpacing: 1.5, lineHeight: 16 },
  lead: {
    color: C.white,
    fontFamily: F.displaySemi,
    fontSize: 18,
    lineHeight: 24,
    marginBottom: 8,
  },
  line: { backgroundColor: C.s2, flex: 1, minHeight: 14, width: 6 },
  milestone: {
    alignSelf: "flex-start",
    borderRadius: 14,
    borderWidth: 2,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  milestoneText: { fontFamily: F.display, fontSize: 15, letterSpacing: 1, lineHeight: 19 },
  rail: { alignItems: "center", width: 44 },
  row: { flexDirection: "row", gap: 12 },
  top: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8,
    paddingHorizontal: 20,
  },
  total: { alignItems: "center", flexDirection: "row", gap: 10, marginBottom: 18 },
  totalFill: { backgroundColor: C.lime, borderRadius: 5, height: "100%" },
  totalText: { color: C.dim, fontFamily: F.bodyBold, fontSize: 14, lineHeight: 18 },
  totalTrack: {
    backgroundColor: C.s2,
    borderRadius: 5,
    flex: 1,
    height: 10,
    overflow: "hidden",
  },
  world: { color: C.white, fontFamily: F.display, fontSize: 21, lineHeight: 26 },
  worldCount: { color: C.white, fontFamily: F.bodyBold, fontSize: 14, lineHeight: 18 },
  worldFill: { borderRadius: 4, height: "100%" },
  worldProgress: { alignItems: "center", flexDirection: "row", gap: 8, marginTop: 6 },
  worldTrack: {
    backgroundColor: C.s2,
    borderRadius: 4,
    flex: 1,
    height: 8,
    overflow: "hidden",
  },
})
