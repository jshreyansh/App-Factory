import type { ReactNode } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useCSSVariable } from "uniwind"

/** The app's signature gradient, from --brand to --brand-2. */
export function useBrandGradient(): [string, string] {
  const [a, b] = useCSSVariable(["--color-brand", "--color-brand-2"]) as [unknown, unknown]
  return [typeof a === "string" ? a : "#FF5B37", typeof b === "string" ? b : "#F0388B"]
}

export function BrandGradient({
  children,
  style,
  angle = "diagonal",
}: {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  angle?: "diagonal" | "horizontal" | "vertical"
}) {
  const colors = useBrandGradient()
  const end =
    angle === "horizontal" ? { x: 1, y: 0 } : angle === "vertical" ? { x: 0, y: 1 } : { x: 1, y: 1 }
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={end} style={style}>
      {children}
    </LinearGradient>
  )
}
