/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours that change with each rank */
/**
 * Your AI Native profile: the rank you hold, how far you are toward AI Native, your streak,
 * sparks and stars, and one line for each idea you've learned so far.
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { SvgXml } from "react-native-svg"

import { charSvg } from "@/game/chars"
import { haptic } from "@/game/haptics"
import { LEVELS } from "@/game/levels"
import { liveStreak, useProgress } from "@/game/progress"
import { currentStage, GOAL, levelsDone, rankOf, ROAD, TOTAL_LEVELS } from "@/game/road"
import { fx } from "@/game/sound"
import { C, F, FLAME_SVG, Rise, Sky, SPARK_SVG, STAR_SVG } from "@/game/ui"
import type { TabScreenProps } from "@/navigators/navigationTypes"

export function ProfileScreen({ navigation }: TabScreenProps<"Profile">) {
  const insets = useSafeAreaInsets()
  const progress = useProgress()
  const stage = currentStage(progress)
  const rank = rankOf(progress)
  const color = stage > ROAD.length ? C.sun : ROAD[stage - 1].color
  const next = stage < ROAD.length ? ROAD[stage] : null
  const done = levelsDone(progress)
  const stars = Object.values(progress.stars).reduce((a, b) => a + b, 0)
  const learned = Object.keys(progress.stars)
    .map(Number)
    .filter((id) => (progress.stars[id] ?? 0) > 0 && LEVELS[id])
    .sort((a, b) => a - b)
    .map((id) => LEVELS[id])

  return (
    <Sky>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.brand}>Profile</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Rise style={[styles.hero, { borderColor: color }]}>
          <View style={[styles.badge, { backgroundColor: color }]}>
            <SvgXml xml={charSvg("nova", "happy")} width={64} height={64} />
          </View>
          <Text style={[styles.kicker, { color }]}>
            {stage > ROAD.length ? "THE GOAL" : `RANK ${stage} OF ${ROAD.length + 1}`}
          </Text>
          <Text style={styles.rank}>{rank}</Text>
          <Text style={styles.toward}>
            {stage > ROAD.length
              ? GOAL.can
              : next
                ? `Finish World ${stage} to become a ${next.rank}.`
                : `Finish World ${stage} to become ${GOAL.rank}.`}
          </Text>
          <View style={styles.goalRow}>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: color, width: `${Math.max(3, (done / TOTAL_LEVELS) * 100)}%` },
                ]}
              />
            </View>
            <Text style={styles.goalText}>
              {Math.round((done / TOTAL_LEVELS) * 100)}% to {GOAL.rank}
            </Text>
          </View>
        </Rise>

        <Rise delay={80} style={styles.stats}>
          <Stat svg={FLAME_SVG} value={liveStreak(progress)} label="day streak" color={C.orange} />
          <Stat svg={SPARK_SVG} value={progress.sparks} label="sparks" color={C.sun} />
          <Stat svg={STAR_SVG(C.sun)} value={stars} label="stars" color={C.sun} />
          <Stat value={done} label={done === 1 ? "level done" : "levels done"} color={C.lime} />
        </Rise>

        <Rise delay={160}>
          <Text style={styles.section}>WHAT YOU KNOW NOW</Text>
          {learned.length ? (
            learned.map((l) => (
              <View key={l.id} style={styles.idea}>
                <Text style={styles.ideaTitle}>{l.title}</Text>
                <Text style={styles.ideaText}>{l.keep}</Text>
              </View>
            ))
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Play level 1"
              onPress={() => {
                fx("tap")
                haptic.press()
                navigation.navigate("Learn")
              }}
              style={styles.idea}
            >
              <Text style={styles.ideaText}>
                Finish level 1 and the first idea you learn shows up here.
              </Text>
            </Pressable>
          )}
        </Rise>
      </ScrollView>
    </Sky>
  )
}

function Stat({
  svg,
  value,
  label,
  color,
}: {
  svg?: string
  value: number
  label: string
  color: string
}) {
  return (
    <View style={styles.stat} accessibilityLabel={`${value} ${label}`}>
      <View style={styles.statTop}>
        {svg ? <SvgXml xml={svg} width={22} height={22} /> : null}
        <Text style={[styles.statValue, { color }]}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    borderRadius: 48,
    height: 96,
    justifyContent: "center",
    marginBottom: 6,
    width: 96,
  },
  body: { gap: 16, paddingBottom: 40, paddingHorizontal: 20, paddingTop: 4 },
  brand: { color: C.white, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  fill: { borderRadius: 5, height: "100%" },
  goalRow: { alignItems: "center", alignSelf: "stretch", flexDirection: "row", gap: 10 },
  goalText: { color: C.dim, fontFamily: F.bodyBold, fontSize: 14, lineHeight: 18 },
  hero: {
    alignItems: "center",
    backgroundColor: C.s1,
    borderBottomWidth: 6,
    borderRadius: 24,
    borderWidth: 2,
    gap: 4,
    padding: 18,
  },
  idea: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 16,
    borderWidth: 2,
    gap: 2,
    marginBottom: 10,
    padding: 14,
  },
  ideaText: { color: C.muted, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 21 },
  ideaTitle: { color: C.white, fontFamily: F.displaySemi, fontSize: 17, lineHeight: 21 },
  kicker: { fontFamily: F.display, fontSize: 13, letterSpacing: 1.5, lineHeight: 16 },
  rank: { color: C.white, fontFamily: F.display, fontSize: 34, lineHeight: 40 },
  section: {
    color: C.dim,
    fontFamily: F.display,
    fontSize: 13,
    letterSpacing: 1.5,
    lineHeight: 16,
    marginBottom: 10,
  },
  stat: {
    backgroundColor: C.s1,
    borderColor: C.line,
    borderRadius: 16,
    borderWidth: 2,
    flexBasis: "47%",
    flexGrow: 1,
    gap: 2,
    padding: 14,
  },
  statLabel: { color: C.dim, fontFamily: F.bodySemi, fontSize: 14, lineHeight: 18 },
  statTop: { alignItems: "center", flexDirection: "row", gap: 6 },
  statValue: { fontFamily: F.display, fontSize: 26, lineHeight: 30 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  top: { paddingBottom: 8, paddingHorizontal: 20 },
  toward: {
    color: C.muted,
    fontFamily: F.bodySemi,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 8,
    textAlign: "center",
  },
  track: {
    backgroundColor: C.s2,
    borderRadius: 5,
    flex: 1,
    height: 10,
    overflow: "hidden",
  },
})
