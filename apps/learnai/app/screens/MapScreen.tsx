/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours and sizes that change with each press */
/**
 * The path: World 1's levels on one winding road. Done levels show their stars, the next one
 * pulses, locked ones shake, and Glitch waits at the end.
 */
import { useEffect, useRef, useState } from "react"
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { track } from "@app-factory/telemetry"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path, SvgXml } from "react-native-svg"

import { charSvg } from "@/game/chars"
import { haptic } from "@/game/haptics"
import { WORLD_1, type MapNode } from "@/game/levels"
import { liveStreak, useProgress } from "@/game/progress"
import { fx } from "@/game/sound"
import {
  C,
  Counter,
  F,
  FLAME_SVG,
  LOCK_SVG,
  Rise,
  Sky,
  SPARK_SVG,
  STAR_SVG,
  useShake,
} from "@/game/ui"
import type { TabScreenProps } from "@/navigators/navigationTypes"

const XS = [50, 72, 38, 24, 58, 46]
const GAP = 142
const TOP = 70
const NODE = 78

export function MapScreen({ navigation }: TabScreenProps<"Learn">) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const progress = useProgress()
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const nodes = WORLD_1.nodes
  const done = (id: number) => (progress.stars[id] ?? 0) > 0
  const currentId = nodes.find((n) => !done(n.id))?.id ?? null
  const unlocked = (n: MapNode) => n.id === 1 || done(n.id - 1)
  const pts = nodes.map((n, i) => ({ x: (XS[i] / 100) * width, y: TOP + i * GAP + NODE / 2 }))
  const height = TOP + nodes.length * GAP + 40

  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const my = (a.y + b.y) / 2
    d += ` C ${a.x} ${my}, ${b.x} ${my}, ${b.x} ${b.y}`
  }
  const doneCount = nodes.filter((n) => done(n.id)).length

  const say = (text: string) => {
    setToast(text)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2200)
  }
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    },
    [],
  )

  const open = (n: MapNode) => {
    if (!n.playable) {
      fx("pluck")
      haptic.wrong()
      say(`Coming soon: ${n.title}`)
      return false
    }
    if (!unlocked(n)) {
      fx("pluck")
      haptic.wrong()
      say(`Finish level ${n.id - 1} first`)
      return false
    }
    fx("tap")
    haptic.press()
    track("level_open", { level: n.id })
    navigation.navigate("Level", { id: n.id })
    return true
  }

  return (
    <Sky>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.brand}>AI Native</Text>
        <View style={styles.counters}>
          <Counter svg={FLAME_SVG} value={liveStreak(progress)} color={C.orange} />
          <Counter svg={SPARK_SVG} value={progress.sparks} color={C.sun} />
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        <Rise style={styles.world}>
          <Text style={styles.worldKicker}>WORLD 1</Text>
          <Text style={styles.worldTitle}>{WORLD_1.title}</Text>
          <Text style={styles.worldBlurb}>
            Play with the parts of an AI and see how it really thinks.
          </Text>
          <View style={styles.worldBar}>
            <View style={[styles.worldFill, { width: `${(doneCount / nodes.length) * 100}%` }]} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See your road to AI Native"
            hitSlop={8}
            onPress={() => {
              fx("tap")
              haptic.press()
              navigation.navigate("Road")
            }}
            style={styles.roadLink}
          >
            <Text style={styles.roadLinkText}>
              Finish this world and you start to understand AI.{" "}
              <Text style={styles.roadLinkMore}>See your road ›</Text>
            </Text>
          </Pressable>
        </Rise>
        <View style={{ height }}>
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Path d={d} stroke={C.s2} strokeWidth={26} fill="none" strokeLinecap="round" />
            <Path
              d={d}
              stroke={C.line}
              strokeWidth={4}
              strokeDasharray="2 14"
              fill="none"
              strokeLinecap="round"
            />
          </Svg>
          {nodes.map((n, i) => (
            <Node
              key={n.id}
              node={n}
              x={pts[i].x}
              y={pts[i].y}
              stars={progress.stars[n.id] ?? 0}
              current={n.id === currentId && unlocked(n) && n.playable}
              first={doneCount === 0}
              locked={!unlocked(n) || !n.playable}
              onPress={() => open(n)}
            />
          ))}
        </View>
      </ScrollView>
      {toast ? (
        <Rise key={toast} style={[styles.toast, { bottom: 24 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </Rise>
      ) : null}
    </Sky>
  )
}

function Node({
  node,
  x,
  y,
  stars,
  current,
  first,
  locked,
  onPress,
}: {
  node: MapNode
  x: number
  y: number
  stars: number
  current: boolean
  first: boolean
  locked: boolean
  onPress: () => boolean
}) {
  const pulse = useRef(new Animated.Value(0)).current
  const { style: shakeStyle, shake } = useShake()
  useEffect(() => {
    if (!current) return
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    )
    loop.start()
    return () => loop.stop()
  }, [current, pulse])

  const doneNode = stars > 0
  const size = node.boss ? NODE + 18 : NODE
  const [face, edge] = node.boss
    ? locked
      ? [C.s2, "#1a1638"]
      : [C.pink, C.pinkB]
    : doneNode
      ? [C.lime, C.limeB]
      : current
        ? [C.cyan, C.cyanB]
        : [C.s2, "#1a1638"]

  return (
    <View style={[styles.nodeWrap, { left: x - 90, top: y - size / 2 }]} pointerEvents="box-none">
      {current ? (
        <View style={styles.tag}>
          <Text style={styles.tagText}>{first ? "START" : "NEXT"}</Text>
          <View style={styles.tagTail} />
        </View>
      ) : null}
      <Animated.View style={shakeStyle}>
        {current ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ring,
              {
                width: size + 22,
                height: size + 22,
                borderRadius: (size + 22) / 2,
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                transform: [
                  { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.25] }) },
                ],
              },
            ]}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Level ${node.id}, ${node.title}${locked ? ", locked" : doneNode ? `, ${stars} stars` : ""}`}
          onPress={() => {
            if (!onPress()) shake()
          }}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.node,
                {
                  width: size,
                  height: size - (pressed ? 4 : 0),
                  borderRadius: size / 2,
                  backgroundColor: face,
                  borderBottomColor: edge,
                  borderBottomWidth: pressed ? 2 : 7,
                  marginTop: pressed ? 4 : 0,
                },
              ]}
            >
              {node.boss ? (
                <SvgXml
                  xml={charSvg("glitch", locked ? "idle" : "ask")}
                  width={size * 0.7}
                  height={size * 0.7}
                />
              ) : locked ? (
                <SvgXml xml={LOCK_SVG} width={30} height={30} />
              ) : doneNode ? (
                <SvgXml xml={STAR_SVG(C.night)} width={34} height={34} />
              ) : (
                <Text style={styles.nodeNum}>{node.id}</Text>
              )}
            </View>
          )}
        </Pressable>
      </Animated.View>
      {doneNode ? (
        <View style={styles.stars}>
          {[1, 2, 3].map((k) => (
            <SvgXml key={k} xml={STAR_SVG(k <= stars ? C.sun : C.s2)} width={16} height={16} />
          ))}
        </View>
      ) : null}
      <Text style={[styles.nodeTitle, locked && { color: C.dim }]} numberOfLines={2}>
        {node.title}
      </Text>
      <Text style={styles.nodeSub} numberOfLines={1}>
        {node.sub}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  brand: { color: C.white, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
  counters: { flexDirection: "row", gap: 16 },
  node: { alignItems: "center", justifyContent: "center" },
  nodeNum: { color: C.night, fontFamily: F.display, fontSize: 30, lineHeight: 34 },
  nodeSub: {
    color: C.dim,
    fontFamily: F.bodySemi,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  nodeTitle: {
    color: C.white,
    fontFamily: F.displaySemi,
    fontSize: 15,
    lineHeight: 18,
    marginTop: 6,
    textAlign: "center",
  },
  nodeWrap: { alignItems: "center", position: "absolute", width: 180 },
  ring: { borderColor: C.cyan, borderWidth: 4, left: -11, position: "absolute", top: -11 },
  roadLink: { marginTop: 8 },
  roadLinkMore: { color: C.lime, fontFamily: F.bodyBold },
  roadLinkText: { color: C.dim, fontFamily: F.bodySemi, fontSize: 14, lineHeight: 19 },
  stars: { flexDirection: "row", gap: 2, marginTop: 4 },
  tag: {
    backgroundColor: C.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    position: "absolute",
    top: -40,
    zIndex: 2,
  },
  tagTail: {
    alignSelf: "center",
    backgroundColor: C.white,
    bottom: -5,
    height: 10,
    position: "absolute",
    transform: [{ rotate: "45deg" }],
    width: 10,
  },
  tagText: {
    color: C.night,
    fontFamily: F.display,
    fontSize: 14,
    letterSpacing: 1,
    lineHeight: 18,
  },
  toast: {
    alignSelf: "center",
    backgroundColor: C.s2,
    borderColor: C.line,
    borderRadius: 16,
    borderWidth: 2,
    paddingHorizontal: 18,
    paddingVertical: 12,
    position: "absolute",
  },
  toastText: { color: C.white, fontFamily: F.bodyBold, fontSize: 16, lineHeight: 20 },
  top: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8,
    paddingHorizontal: 20,
  },
  world: {
    backgroundColor: C.s1,
    borderBottomWidth: 6,
    borderColor: C.line,
    borderRadius: 22,
    borderWidth: 2,
    gap: 4,
    marginHorizontal: 20,
    marginTop: 8,
    padding: 16,
  },
  worldBar: {
    backgroundColor: C.s2,
    borderRadius: 5,
    height: 10,
    marginTop: 8,
    overflow: "hidden",
  },
  worldBlurb: { color: C.muted, fontFamily: F.bodySemi, fontSize: 15, lineHeight: 20 },
  worldFill: { backgroundColor: C.lime, borderRadius: 5, height: "100%" },
  worldKicker: {
    color: C.lime,
    fontFamily: F.display,
    fontSize: 13,
    letterSpacing: 1.5,
    lineHeight: 16,
  },
  worldTitle: { color: C.white, fontFamily: F.display, fontSize: 24, lineHeight: 28 },
})
