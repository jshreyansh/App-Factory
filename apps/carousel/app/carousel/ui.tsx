import { ReactNode } from "react"
// Carousel Studio has its own type styles, so its screens use the plain Text and TextInput.
/* eslint-disable no-restricted-imports */
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native"
/* eslint-enable no-restricted-imports */

import { FONT_FAMILY } from "./CarouselSlide"

export { Text, TextInput }

/** Carousel Studio's own look: warm paper, near-black ink. */
export const ui = {
  bg: "#F6F1EA",
  card: "#FFFFFF",
  ink: "#1E1B18",
  muted: "#7A716A",
  line: "#E4DCD1",
  accent: "#C7653F",
  scrim: "rgba(30,27,24,0.35)",
  serif: FONT_FAMILY.serif,
  sans: "spaceGroteskRegular",
  sansMedium: FONT_FAMILY.sans,
  sansBold: FONT_FAMILY.sansBold,
}

export function PillButton({
  label,
  onPress,
  kind = "primary",
  busy,
  disabled,
  style,
  testID,
  children,
}: {
  label?: string
  onPress?: () => void
  kind?: "primary" | "secondary" | "ghost"
  busy?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
  children?: ReactNode
}) {
  const fg = kind === "primary" ? ui.bg : ui.ink
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.pill,
        kind === "primary" && { backgroundColor: ui.ink },
        kind === "secondary" && { backgroundColor: ui.card, borderWidth: 1, borderColor: ui.line },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        (children ?? <Text style={[styles.pillText, { color: fg }]}>{label}</Text>)
      )}
    </Pressable>
  )
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string
  selected?: boolean
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: ui.ink, borderColor: ui.ink }]}
    >
      <Text style={[styles.chipText, selected && { color: ui.bg }]}>{label}</Text>
    </Pressable>
  )
}

export function Badge({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Text style={[styles.badge, style as StyleProp<TextStyle>]} accessibilityLabel={label}>
      {label}
    </Text>
  )
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: ui.ink,
    borderRadius: 6,
    color: ui.bg,
    fontFamily: ui.sansBold,
    fontSize: 11,
    letterSpacing: 1,
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  chip: {
    borderColor: ui.line,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: { color: ui.ink, fontFamily: ui.sansMedium, fontSize: 14 },
  pill: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 22,
  },
  pillText: { fontFamily: ui.sansBold, fontSize: 16 },
})
