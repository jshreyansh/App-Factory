import { SymbolView, type SymbolWeight } from "expo-symbols"
import { useCSSVariable } from "uniwind"

import { ICONS, type IconName } from "./icons"

export type { IconName } from "./icons"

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

/**
 * A system icon: an SF Symbol on iPhone, a Material Symbol on Android and the web preview.
 * Pick icons by name from icons.ts so both platforms stay matched.
 */
export function Icon({
  name,
  size = 22,
  tone = "foreground",
  color,
  weight = "regular",
}: {
  name: IconName
  size?: number
  tone?: IconTone
  /** Overrides tone with a fixed colour. */
  color?: string
  /** Stroke weight on iPhone. Android uses Material's regular weight. */
  weight?: SymbolWeight
}) {
  const themed = useThemeColor(tone)
  const icon = ICONS[name]
  return (
    <SymbolView
      name={{ ios: icon.ios, android: icon.android, web: icon.android }}
      size={size}
      tintColor={color ?? themed}
      weight={weight}
      resizeMode="scaleAspectFit"
    />
  )
}
