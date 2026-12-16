import type { ComponentType } from "react"
import { useCSSVariable } from "uniwind"

/** Any lucide-react-native icon (or one with the same props). */
export type IconComponent = ComponentType<{
  size?: number
  color?: string
  strokeWidth?: number
}>

export type IconTone =
  | "foreground"
  | "muted"
  | "brand"
  | "background"
  | "accent-foreground"
  | "brand-foreground"
  | "danger"
  | "success"

/** Reads a theme colour as a plain string, for things that can't take a className. */
export function useThemeColor(tone: IconTone): string {
  const value = useCSSVariable(`--color-${tone}`)
  return typeof value === "string" ? value : "#000"
}

export function Icon({
  as: Component,
  size = 22,
  tone = "foreground",
  color,
  strokeWidth = 1.75,
}: {
  as: IconComponent
  size?: number
  tone?: IconTone
  /** Overrides tone with a fixed colour. */
  color?: string
  strokeWidth?: number
}) {
  const themed = useThemeColor(tone)
  return <Component size={size} color={color ?? themed} strokeWidth={strokeWidth} />
}
