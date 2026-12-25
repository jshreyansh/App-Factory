/* eslint-disable no-restricted-imports, react-native/no-inline-styles, react-native/no-color-literals -- the game draws its own look: exact game fonts, and colours that change with each tab */
/**
 * The game's own bottom tab bar: Learn, Road and Profile. The active tab's icon sits in a
 * bright tile that lifts a little; every press gets a tick and a tap sound.
 */
import { useEffect, useRef } from "react"
import { Animated, Pressable, StyleSheet, Text, View } from "react-native"
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs"
import { SvgXml } from "react-native-svg"

import { haptic } from "@/game/haptics"
import { fx } from "@/game/sound"
import { C, F } from "@/game/ui"

const ICONS: Record<string, (color: string) => string> = {
  Learn: (c) =>
    `<svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="${c}"/></svg>`,
  Road: (c) =>
    `<svg viewBox="0 0 24 24"><path d="M6 2.5a1 1 0 0 1 1 1V4h11.4a.8.8 0 0 1 .6 1.3L17 8l2 2.7a.8.8 0 0 1-.6 1.3H7v9.5a1 1 0 0 1-2 0v-18a1 1 0 0 1 1-1z" fill="${c}"/></svg>`,
  Profile: (c) =>
    `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.5" fill="${c}"/><path d="M3.5 21c0-4.7 3.8-7.5 8.5-7.5s8.5 2.8 8.5 7.5z" fill="${c}"/></svg>`,
}

const LABELS: Record<string, string> = { Learn: "LEARN", Road: "ROAD", Profile: "PROFILE" }

export function TabBar({ state, navigation, insets }: BottomTabBarProps) {
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, i) => {
        const focused = state.index === i
        return (
          <Tab
            key={route.key}
            name={route.name}
            focused={focused}
            onPress={() => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              })
              if (!focused && !event.defaultPrevented) {
                fx("tap")
                navigation.navigate(route.name)
              }
            }}
          />
        )
      })}
    </View>
  )
}

function Tab({ name, focused, onPress }: { name: string; focused: boolean; onPress: () => void }) {
  const lift = useRef(new Animated.Value(focused ? 1 : 0)).current
  useEffect(() => {
    Animated.spring(lift, {
      toValue: focused ? 1 : 0,
      friction: 6,
      tension: 160,
      useNativeDriver: true,
    }).start()
  }, [focused, lift])
  const color = focused ? C.night : C.dim
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={`${LABELS[name] ?? name} tab`}
      onPressIn={() => haptic.tick()}
      onPress={onPress}
      style={s.tab}
    >
      <Animated.View
        style={[
          s.tile,
          focused && s.tileOn,
          {
            transform: [
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
              { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
            ],
          },
        ]}
      >
        <SvgXml xml={(ICONS[name] ?? ICONS.Learn)(color)} width={24} height={24} />
      </Animated.View>
      <Text style={[s.label, { color: focused ? C.lime : C.dim }]}>{LABELS[name] ?? name}</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  bar: {
    backgroundColor: C.deep,
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  label: { fontFamily: F.display, fontSize: 11, letterSpacing: 1, lineHeight: 14 },
  tab: { alignItems: "center", flex: 1, gap: 3 },
  tile: {
    alignItems: "center",
    borderRadius: 14,
    height: 38,
    justifyContent: "center",
    width: 52,
  },
  tileOn: { backgroundColor: C.lime, borderBottomColor: C.limeB, borderBottomWidth: 3 },
})
