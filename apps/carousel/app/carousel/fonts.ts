/**
 * Fonts the text on slides can use. `family` is the name the font is loaded under (see
 * theme/typography.ts). The first three keys are the ones the templates were drawn with.
 */
export type FontCategory = "Sans" | "Serif" | "Display" | "Script" | "Mono"

export const FONT_CATEGORIES: FontCategory[] = ["Sans", "Serif", "Display", "Script", "Mono"]

export interface TextFont {
  label: string
  family: string
  category: FontCategory
  pro: boolean
  /** Line height for every 1 of font size; script fonts need more room */
  leading?: number
}

export const TEXT_FONTS = {
  sans: { label: "Grotesk", family: "spaceGroteskMedium", category: "Sans", pro: false },
  sansBold: { label: "Grotesk Bold", family: "spaceGroteskBold", category: "Sans", pro: false },
  inter: { label: "Inter", family: "interMedium", category: "Sans", pro: false },
  interBlack: { label: "Inter Black", family: "interExtraBold", category: "Sans", pro: true },
  serif: { label: "DM Serif", family: "dmSerifDisplay", category: "Serif", pro: false },
  instrument: { label: "Instrument", family: "instrumentSerif", category: "Serif", pro: false },
  playfair: { label: "Playfair Italic", family: "playfairItalic", category: "Serif", pro: false },
  fraunces: { label: "Fraunces", family: "frauncesSemiBold", category: "Serif", pro: true },
  archivo: { label: "Archivo Black", family: "archivoBlack", category: "Display", pro: false },
  bebas: { label: "Bebas", family: "bebasNeue", category: "Display", pro: false },
  abril: { label: "Abril", family: "abrilFatface", category: "Display", pro: true },
  caveat: {
    label: "Caveat",
    family: "caveatSemiBold",
    category: "Script",
    pro: false,
    leading: 1.15,
  },
  dancing: {
    label: "Dancing",
    family: "dancingScriptSemiBold",
    category: "Script",
    pro: true,
    leading: 1.2,
  },
  pacifico: { label: "Pacifico", family: "pacifico", category: "Script", pro: true, leading: 1.35 },
  homemade: {
    label: "Handwritten",
    family: "homemadeApple",
    category: "Script",
    pro: true,
    leading: 1.5,
  },
  spaceMono: { label: "Space Mono", family: "spaceMono", category: "Mono", pro: false },
  plexMono: { label: "Plex Mono", family: "plexMonoMedium", category: "Mono", pro: true },
} satisfies Record<string, TextFont>

export type FontKey = keyof typeof TEXT_FONTS

export const FONT_KEYS = Object.keys(TEXT_FONTS) as FontKey[]

export function fontInfo(key: FontKey | string | undefined): TextFont {
  return (TEXT_FONTS as Record<string, TextFont>)[key ?? "sans"] ?? TEXT_FONTS.sans
}

/** Colours the text tool offers; "ink" follows the slide's own text colour. */
export const TEXT_COLORS = [
  "ink",
  "#FFFFFF",
  "#1C1C1C",
  "#E5536B",
  "#F2A7B8",
  "#F2C14E",
  "#FF7A3D",
  "#3F7FD9",
  "#2F6B4F",
  "#7A4FD6",
]
