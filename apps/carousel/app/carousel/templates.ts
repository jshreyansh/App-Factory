import type { FontKey } from "./fonts"
import type { StickerKind } from "./stickerInfo"

/**
 * Carousel templates. A template is one wide canvas that spans several slides, so photos,
 * shapes and text can cross from one slide to the next (the "seamless" look).
 *
 * Coordinates are in slide units: x and w count slide widths (0 to `slides`),
 * y and h count slide heights (0 to 1). Sizes that must stay round (circles, borders,
 * corner radius) count slide widths.
 */

export interface Swatch {
  /** Canvas background */
  bg: string
  /** Text and shape colour that reads well on `bg` */
  ink: string
}

interface Base {
  x: number
  y: number
  w: number
  /** Degrees, clockwise */
  rotate?: number
}

export interface PhotoElement extends Base {
  type: "photo"
  /** Which picked photo goes here (0-based) */
  slot: number
  h: number
  /** Corner radius, in slide widths */
  radius?: number
  /** Rounded top like an arch */
  arch?: boolean
  /** White frame, in slide widths; `bottom` adds extra space below for a polaroid look */
  frame?: { width: number; bottom?: number; color?: string }
  shadow?: boolean
}

export interface ShapeElement extends Base {
  type: "shape"
  /** Height in slide heights. Ignored for circles (they use w). */
  h: number
  circle?: boolean
  radius?: number
  /** "ink" uses the swatch ink colour, "accent" a softer tint of it */
  color: "ink" | "accent" | string
  opacity?: number
  /** Draws a strip of torn paper instead of a box; the number varies the ragged edge */
  tear?: number
}

export interface TextElement extends Base {
  type: "text"
  /** Key for the user's edited text */
  id: string
  default: string
  /** Font size, in slide heights */
  size: number
  font: FontKey
  align?: "left" | "center" | "right"
  letterSpacing?: number
  upper?: boolean
  color?: "ink" | string
  opacity?: number
  /** False for fixed labels, like month names, that the Text tool doesn't list */
  editable?: boolean
  /** Set on text the user added, so the editor can move it */
  placed?: boolean
}

export interface StickerElement extends Base {
  type: "sticker"
  kind: StickerKind
  /** Colour; leave out for the sticker's own colour. "ink" follows the slide's text colour. */
  color?: "ink" | string
  /** Set on stickers the user placed, so the editor can move them */
  id?: string
}

export type CarouselElement = PhotoElement | ShapeElement | TextElement | StickerElement

export interface Template {
  id: string
  name: string
  /** Number of slides the layout was designed for. The user can add more, up to 10. */
  slides: number
  pro: boolean
  swatches: Swatch[]
  elements: CarouselElement[]
}

export function photoSlots(template: Template): number {
  return template.elements.reduce(
    (n, el) => (el.type === "photo" ? Math.max(n, el.slot + 1) : n),
    0,
  )
}

export function textElements(template: Template): TextElement[] {
  return template.elements.filter(
    (el): el is TextElement => el.type === "text" && el.editable !== false,
  )
}

const cream: Swatch[] = [
  { bg: "#F3EDE4", ink: "#2B2622" },
  { bg: "#FFFFFF", ink: "#1C1C1C" },
  { bg: "#E9DCCB", ink: "#3A2E24" },
  { bg: "#DDE3D5", ink: "#2C3527" },
  { bg: "#F2DCDC", ink: "#4A2A2E" },
  { bg: "#1F1D1B", ink: "#F3EDE4" },
]

const dark: Swatch[] = [
  { bg: "#141414", ink: "#EAE4D9" },
  { bg: "#1E2A24", ink: "#E8E2D2" },
  { bg: "#2A1E1A", ink: "#F0DCC8" },
  { bg: "#F3EDE4", ink: "#1C1C1C" },
  { bg: "#22263A", ink: "#E6E3F0" },
  { bg: "#3B2A2F", ink: "#F6E3E6" },
]

const polaroid = (slot: number, x: number, y: number, rotate: number, w = 0.6): PhotoElement => ({
  type: "photo",
  slot,
  x,
  y,
  w,
  h: 0.46,
  rotate,
  frame: { width: 0.03, bottom: 0.11 },
  shadow: true,
})

const sprockets = (slides: number, y: number): ShapeElement[] =>
  Array.from({ length: Math.round(slides * 9) }, (_, i) => ({
    type: "shape" as const,
    x: 0.03 + i * (1 / 9),
    y,
    w: 0.05,
    h: 0.032,
    radius: 0.008,
    color: "ink",
    opacity: 0.85,
  }))

const classic: Template[] = [
  {
    id: "panorama",
    name: "Panorama",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [{ type: "photo", slot: 0, x: 0, y: 0, w: 3, h: 1 }],
  },
  {
    id: "polaroid",
    name: "Polaroid drift",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [
      polaroid(0, 0.12, 0.12, -6),
      polaroid(1, 0.72, 0.42, 5),
      polaroid(2, 1.5, 0.1, -3),
      polaroid(3, 2.28, 0.4, 6),
      {
        type: "text",
        id: "caption",
        default: "summer notes",
        x: 0.1,
        y: 0.82,
        w: 0.8,
        size: 0.05,
        font: "serif",
        align: "left",
      },
    ],
  },
  {
    id: "editorial",
    name: "Editorial",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [
      {
        type: "text",
        id: "title",
        default: "Weekend\nin the hills",
        x: 0.08,
        y: 0.07,
        w: 0.84,
        size: 0.085,
        font: "serif",
      },
      { type: "photo", slot: 0, x: 0.08, y: 0.38, w: 0.84, h: 0.54 },
      { type: "photo", slot: 1, x: 1.16, y: 0.08, w: 1.34, h: 0.62 },
      { type: "photo", slot: 2, x: 2.6, y: 0.76, w: 0.32, h: 0.16 },
      {
        type: "text",
        id: "caption",
        default: "Notes from a slow Sunday",
        x: 2.08,
        y: 0.78,
        w: 0.46,
        size: 0.028,
        font: "sans",
      },
      { type: "shape", x: 1.16, y: 0.76, w: 1.34, h: 0.002, color: "ink" },
    ],
  },
  {
    id: "film",
    name: "Film strip",
    slides: 4,
    pro: true,
    swatches: dark,
    elements: [
      ...sprockets(4, 0.17),
      ...sprockets(4, 0.8),
      ...[0, 1, 2, 3, 4, 5].map((i): PhotoElement => ({
        type: "photo",
        slot: i,
        x: 0.06 + i * 0.66,
        y: 0.24,
        w: 0.6,
        h: 0.52,
        radius: 0.01,
      })),
      {
        type: "text",
        id: "label",
        default: "ROLL 01",
        x: 0.06,
        y: 0.88,
        w: 0.6,
        size: 0.026,
        font: "sansBold",
        letterSpacing: 4,
        opacity: 0.7,
      },
    ],
  },
  {
    id: "arches",
    name: "Arches",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      { type: "shape", x: 0.62, y: 0.04, w: 0.75, h: 0, circle: true, color: "accent" },
      { type: "shape", x: 1.95, y: 0.6, w: 0.6, h: 0, circle: true, color: "accent" },
      { type: "photo", slot: 0, x: 0.1, y: 0.14, w: 0.56, h: 0.6, arch: true },
      { type: "photo", slot: 1, x: 0.82, y: 0.3, w: 0.56, h: 0.6, arch: true },
      { type: "photo", slot: 2, x: 1.6, y: 0.12, w: 0.56, h: 0.6, arch: true },
      { type: "photo", slot: 3, x: 2.34, y: 0.3, w: 0.56, h: 0.6, arch: true },
      {
        type: "text",
        id: "title",
        default: "golden hour",
        x: 0.1,
        y: 0.8,
        w: 0.8,
        size: 0.06,
        font: "serif",
      },
    ],
  },
  {
    id: "scrapbook",
    name: "Scrapbook",
    slides: 3,
    pro: true,
    swatches: [
      { bg: "#E8D9C5", ink: "#3A2E24" },
      { bg: "#F2DCDC", ink: "#4A2A2E" },
      { bg: "#DDE3D5", ink: "#2C3527" },
      { bg: "#F3EDE4", ink: "#2B2622" },
      { bg: "#D9E1EA", ink: "#25303B" },
      { bg: "#2A2522", ink: "#EADFCF" },
    ],
    elements: [
      {
        type: "photo",
        slot: 0,
        x: 0.1,
        y: 0.1,
        w: 0.52,
        h: 0.4,
        rotate: -4,
        frame: { width: 0.02 },
        shadow: true,
      },
      {
        type: "photo",
        slot: 1,
        x: 0.4,
        y: 0.5,
        w: 0.5,
        h: 0.38,
        rotate: 3,
        frame: { width: 0.02 },
        shadow: true,
      },
      {
        type: "photo",
        slot: 2,
        x: 0.86,
        y: 0.16,
        w: 0.5,
        h: 0.44,
        rotate: 5,
        frame: { width: 0.02 },
        shadow: true,
      },
      {
        type: "photo",
        slot: 3,
        x: 1.5,
        y: 0.46,
        w: 0.62,
        h: 0.42,
        rotate: -3,
        frame: { width: 0.02 },
        shadow: true,
      },
      {
        type: "photo",
        slot: 4,
        x: 2.2,
        y: 0.12,
        w: 0.6,
        h: 0.5,
        rotate: 4,
        frame: { width: 0.02 },
        shadow: true,
      },
      {
        type: "shape",
        x: 0.28,
        y: 0.08,
        w: 0.18,
        h: 0.035,
        rotate: -8,
        color: "#F5E6B8",
        opacity: 0.85,
      },
      {
        type: "shape",
        x: 0.56,
        y: 0.48,
        w: 0.18,
        h: 0.035,
        rotate: 6,
        color: "#F5E6B8",
        opacity: 0.85,
      },
      {
        type: "shape",
        x: 1.02,
        y: 0.14,
        w: 0.18,
        h: 0.035,
        rotate: 3,
        color: "#F5E6B8",
        opacity: 0.85,
      },
      {
        type: "shape",
        x: 1.72,
        y: 0.44,
        w: 0.18,
        h: 0.035,
        rotate: -5,
        color: "#F5E6B8",
        opacity: 0.85,
      },
      {
        type: "shape",
        x: 2.42,
        y: 0.1,
        w: 0.18,
        h: 0.035,
        rotate: 7,
        color: "#F5E6B8",
        opacity: 0.85,
      },
      {
        type: "text",
        id: "title",
        default: "little things",
        x: 2.2,
        y: 0.74,
        w: 0.7,
        size: 0.055,
        font: "serif",
        align: "right",
      },
    ],
  },
  {
    id: "grid",
    name: "Grid break",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      { type: "photo", slot: 1, x: 0.06, y: 0.08, w: 0.36, h: 0.4 },
      { type: "photo", slot: 2, x: 0.06, y: 0.52, w: 0.36, h: 0.4 },
      { type: "photo", slot: 0, x: 0.48, y: 0.08, w: 1.04, h: 0.84 },
      { type: "photo", slot: 3, x: 1.58, y: 0.08, w: 0.36, h: 0.4 },
      { type: "photo", slot: 4, x: 1.58, y: 0.52, w: 0.36, h: 0.4 },
      { type: "photo", slot: 5, x: 2.06, y: 0.08, w: 0.88, h: 0.66 },
      {
        type: "text",
        id: "caption",
        default: "a week in frames",
        x: 2.06,
        y: 0.8,
        w: 0.88,
        size: 0.04,
        font: "serif",
      },
    ],
  },
  {
    id: "moodboard",
    name: "Moodboard",
    slides: 4,
    pro: true,
    swatches: cream,
    elements: [
      { type: "shape", x: 0.5, y: 0.06, w: 0.9, h: 0.36, color: "accent" },
      { type: "shape", x: 2.4, y: 0.56, w: 0.9, h: 0.38, color: "accent" },
      { type: "photo", slot: 0, x: 0.08, y: 0.12, w: 0.7, h: 0.5 },
      { type: "photo", slot: 1, x: 0.3, y: 0.66, w: 0.42, h: 0.28 },
      { type: "photo", slot: 2, x: 0.9, y: 0.22, w: 0.48, h: 0.4, radius: 0.24 },
      { type: "photo", slot: 3, x: 1.2, y: 0.5, w: 0.7, h: 0.44 },
      { type: "photo", slot: 4, x: 2.04, y: 0.08, w: 0.56, h: 0.4 },
      { type: "photo", slot: 5, x: 2.0, y: 0.54, w: 0.4, h: 0.38, arch: true },
      { type: "photo", slot: 6, x: 2.7, y: 0.18, w: 0.5, h: 0.54 },
      { type: "photo", slot: 7, x: 3.34, y: 0.62, w: 0.58, h: 0.3 },
      {
        type: "text",
        id: "title",
        default: "mood\nboard",
        x: 1.06,
        y: 0.06,
        w: 0.6,
        size: 0.06,
        font: "serif",
      },
      {
        type: "text",
        id: "caption",
        default: "soft light, slow mornings",
        x: 3.3,
        y: 0.1,
        w: 0.62,
        size: 0.03,
        font: "sans",
      },
    ],
  },
  {
    id: "bigtype",
    name: "Big type",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      {
        type: "text",
        id: "word",
        default: "SUMMER",
        x: 0,
        y: 0.04,
        w: 3,
        size: 0.42,
        font: "sansBold",
        align: "center",
        letterSpacing: 6,
        upper: true,
      },
      { type: "photo", slot: 0, x: 0.1, y: 0.5, w: 0.8, h: 0.42 },
      { type: "photo", slot: 1, x: 1.1, y: 0.5, w: 0.8, h: 0.42 },
      { type: "photo", slot: 2, x: 2.1, y: 0.5, w: 0.8, h: 0.42 },
    ],
  },
]

const blush: Swatch[] = [
  { bg: "#F7E1E4", ink: "#5A2A35" },
  { bg: "#FFF6EC", ink: "#3B2A22" },
  { bg: "#E9E3F4", ink: "#352B4A" },
  { bg: "#E3EEE6", ink: "#27392E" },
  { bg: "#FFFFFF", ink: "#1C1C1C" },
  { bg: "#2B1F24", ink: "#F6DDE2" },
]

const recapSwatches: Swatch[] = [
  { bg: "#F3EDE4", ink: "#2B2622" },
  { bg: "#141414", ink: "#F0E6D8" },
  { bg: "#F7E1E4", ink: "#5A2A35" },
  { bg: "#E3EEE6", ink: "#27392E" },
  { bg: "#22263A", ink: "#E6E3F0" },
  { bg: "#FFFFFF", ink: "#1C1C1C" },
]

const photo = (
  slot: number,
  x: number,
  y: number,
  w: number,
  h: number,
  more: Partial<PhotoElement> = {},
): PhotoElement => ({ type: "photo", slot, x, y, w, h, ...more })

const sticker = (
  kind: StickerKind,
  x: number,
  y: number,
  w: number,
  more: Partial<StickerElement> = {},
): StickerElement => ({ type: "sticker", kind, x, y, w, ...more })

const text = (
  id: string,
  value: string,
  x: number,
  y: number,
  w: number,
  size: number,
  font: TextElement["font"],
  more: Partial<TextElement> = {},
): TextElement => ({ type: "text", id, default: value, x, y, w, size, font, ...more })

const line = (x: number, y: number, w: number, opacity = 0.35): ShapeElement => ({
  type: "shape",
  x,
  y,
  w,
  h: 0.0016,
  color: "ink",
  opacity,
})

/** A fixed small label, like a number or a month, that the Text tool doesn't list. */
const label = (id: string, value: string, x: number, y: number, w: number): TextElement =>
  text(id, value, x, y, w, 0.022, "sansBold", { letterSpacing: 3, upper: true, editable: false })

const taped = { frame: { width: 0.02 }, shadow: true }

/** One photo-booth strip: a white band holding four photos stacked. */
const boothStrip = (firstSlot: number, x: number, y: number): CarouselElement[] => [
  { type: "shape", x, y, w: 0.3, h: 0.9, color: "#FFFFFF", radius: 0.006 },
  ...[0, 1, 2, 3].map((i) => photo(firstSlot + i, x + 0.02, y + 0.03 + i * 0.215, 0.26, 0.19)),
]

/** The year a New Year post is for: next year from July on, this year before. */
function comingYear(now = new Date()): string {
  return String(now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0))
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** Slides 2 to 4 of the recap: four months a slide, each with its photo and name. */
const recapMonths = (): CarouselElement[] =>
  MONTHS.flatMap((month, i) => {
    const s = 1 + Math.floor(i / 4)
    const spot = [
      { x: 0.08, y: 0.07, h: 0.37, ly: 0.455 },
      { x: 0.52, y: 0.13, h: 0.37, ly: 0.515 },
      { x: 0.08, y: 0.52, h: 0.35, ly: 0.885 },
      { x: 0.52, y: 0.58, h: 0.29, ly: 0.885 },
    ][i % 4]
    return [
      photo(1 + i, s + spot.x, spot.y, 0.4, spot.h, { radius: 0.015 }),
      label(`m${i + 1}`, month, s + spot.x, spot.ly, 0.4),
    ]
  })

export const RECAP_ID = "recap2026"

const fresh: Template[] = [
  {
    id: "photodump",
    name: "Photo dump",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [
      photo(0, 0.07, 0.06, 0.55, 0.42, { radius: 0.02, rotate: -2 }),
      photo(3, 0.76, 0.07, 0.58, 0.3, { radius: 0.02, rotate: 2, shadow: true }),
      photo(1, 0.5, 0.42, 0.42, 0.3, { radius: 0.02, rotate: 3, shadow: true }),
      photo(2, 0.1, 0.62, 0.36, 0.28, { radius: 0.02, rotate: -4 }),
      photo(4, 1.18, 0.44, 0.5, 0.46, { radius: 0.02, rotate: -3 }),
      photo(5, 1.78, 0.1, 0.44, 0.36, { radius: 0.02, rotate: 4, shadow: true }),
      photo(6, 2.08, 0.52, 0.56, 0.38, { radius: 0.02, rotate: -2 }),
      photo(7, 2.5, 0.1, 0.42, 0.32, { radius: 0.02, rotate: 3 }),
      text("title", "lately", 0.56, 0.8, 0.4, 0.065, "serif"),
      sticker("star", 0.56, 0.02, 0.12, { rotate: 12 }),
      sticker("sparkle", 1.62, 0.84, 0.1, { color: "ink" }),
      sticker("heart", 2.74, 0.66, 0.13, { rotate: 10 }),
    ],
  },
  {
    id: "ootd",
    name: "Outfit diary",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [
      line(0.12, 0.05, 2.76),
      ...[0, 1, 2].flatMap((s) => [
        photo(s, s + 0.12, 0.1, 0.76, 0.64, { radius: 0.015 }),
        label(`n${s + 1}`, `0${s + 1}`, s + 0.12, 0.775, 0.3),
      ]),
      text("day1", "monday, linen set", 0.12, 0.82, 0.76, 0.034, "serif"),
      text("day2", "tuesday, slip skirt", 1.12, 0.82, 0.76, 0.034, "serif"),
      text("day3", "wednesday, all black", 2.12, 0.82, 0.76, 0.034, "serif"),
      text("title", "outfit diary", 2.12, 0.9, 0.76, 0.024, "sans", { opacity: 0.7 }),
      sticker("bow", 0.72, 0.04, 0.2, { rotate: 8 }),
      sticker("sparkle", 1.78, 0.64, 0.1, { color: "#FFFFFF" }),
    ],
  },
  {
    id: "minimal",
    name: "Clean lines",
    slides: 3,
    pro: false,
    swatches: cream,
    elements: [
      line(0.14, 0.05, 2.72, 0.25),
      ...[0, 1, 2].flatMap((s) => [
        label(`n${s + 1}`, `0${s + 1} / 03`, s + 0.14, 0.09, 0.5),
        photo(s, s + 0.14, 0.15, 0.72, 0.64),
        line(s + 0.14, 0.83, 0.72),
      ]),
      text("title", "still life", 0.14, 0.86, 0.72, 0.045, "serif"),
      text("caption", "three frames from the week", 2.14, 0.865, 0.72, 0.026, "sans", {
        align: "right",
      }),
    ],
  },
  {
    id: "magazine",
    name: "Cover story",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      photo(0, 0, 0, 1, 1),
      text("masthead", "MUSE", 0, 0.03, 1, 0.17, "serif", {
        align: "center",
        letterSpacing: 6,
        color: "#FFFFFF",
      }),
      label("issue", "vol. 26", 0.07, 0.71, 0.4),
      text("cover", "the soft\nlife issue", 0.07, 0.75, 0.7, 0.055, "serif", { color: "#FFFFFF" }),
      photo(1, 1.08, 0.08, 0.5, 0.56),
      photo(2, 1.64, 0.3, 0.62, 0.62),
      text("quote", "“wear the\ndress.”", 1.08, 0.7, 0.52, 0.065, "serif"),
      photo(3, 2.32, 0.08, 0.6, 0.46),
      text(
        "caption",
        "Notes on dressing for yourself, and no one else.",
        2.32,
        0.58,
        0.6,
        0.03,
        "sans",
      ),
      label("page", "p. 26", 2.32, 0.92, 0.6),
    ],
  },
  {
    id: "softlove",
    name: "Soft hearts",
    slides: 3,
    pro: true,
    swatches: blush,
    elements: [
      photo(0, 0.1, 0.1, 0.8, 0.5, { radius: 0.4 }),
      photo(1, 0.66, 0.62, 0.5, 0.32, { radius: 0.25 }),
      photo(2, 1.3, 0.08, 0.56, 0.5, { radius: 0.28 }),
      photo(3, 1.86, 0.5, 0.6, 0.42, { radius: 0.3 }),
      photo(4, 2.5, 0.1, 0.44, 0.36, { radius: 0.22 }),
      text("title", "soft\nhours", 0.1, 0.66, 0.5, 0.09, "serif"),
      text("caption", "you, me and slow sundays", 2.4, 0.86, 0.54, 0.03, "sans", {
        align: "right",
      }),
      sticker("heart", 0.78, 0.06, 0.14, { rotate: 12 }),
      sticker("heart", 1.2, 0.5, 0.09, { rotate: -10 }),
      sticker("flower", 1.62, 0.8, 0.14),
      sticker("heart", 2.36, 0.44, 0.15, { rotate: 8 }),
      sticker("sparkle", 0.52, 0.6, 0.08, { color: "ink" }),
    ],
  },
  {
    id: "postcard",
    name: "Postcards",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      text("title", "greetings\nfrom", 0.1, 0.07, 0.8, 0.075, "serif"),
      photo(0, 0.1, 0.34, 0.8, 0.5, { ...taped, frame: { width: 0.03 }, rotate: -2 }),
      sticker("tape", 0.38, 0.31, 0.26, { rotate: -6 }),
      photo(1, 1.08, 0.1, 0.84, 0.44, { ...taped, frame: { width: 0.03 }, rotate: 3 }),
      sticker("tape", 1.6, 0.07, 0.26, { rotate: 8 }),
      photo(2, 1.68, 0.56, 0.6, 0.34, { ...taped, frame: { width: 0.03 }, rotate: -4 }),
      sticker("tape", 1.86, 0.53, 0.24, { rotate: -3 }),
      photo(3, 2.36, 0.1, 0.56, 0.44, { ...taped, frame: { width: 0.03 }, rotate: 4 }),
      text("place", "lisbon", 2.3, 0.7, 0.62, 0.1, "serif", { align: "right" }),
      sticker("arrow", 2.3, 0.6, 0.22, { rotate: 20 }),
    ],
  },
  {
    id: "birthday",
    name: "Birthday",
    slides: 3,
    pro: true,
    swatches: blush,
    elements: [
      text("age", "23", 0.08, 0.02, 0.6, 0.34, "serif"),
      photo(0, 0.5, 0.36, 0.42, 0.36, { arch: true }),
      text("title", "another lap\naround the sun", 0.1, 0.76, 0.8, 0.055, "serif"),
      photo(1, 0.82, 0.06, 0.66, 0.5, { radius: 0.3 }),
      photo(2, 1.2, 0.6, 0.5, 0.33, { radius: 0.02 }),
      photo(3, 1.9, 0.28, 0.6, 0.54, { arch: true }),
      photo(4, 2.56, 0.08, 0.38, 0.3, { radius: 0.02 }),
      text("wish", "make a wish", 2.5, 0.88, 0.44, 0.032, "sans", { align: "right" }),
      sticker("bow", 0.08, 0.5, 0.2, { rotate: -8 }),
      sticker("heart", 1.52, 0.12, 0.13, { rotate: 10 }),
      sticker("sparkle", 1.76, 0.5, 0.09, { color: "ink" }),
      sticker("star", 2.62, 0.48, 0.14, { rotate: -10 }),
    ],
  },
  {
    id: "newyear",
    name: "New year",
    slides: 3,
    pro: true,
    swatches: [{ bg: "#15131A", ink: "#F2D98B" }, ...dark],
    elements: [
      text("hello", "hello", 0.08, 0.06, 0.6, 0.07, "playfair"),
      text("year", comingYear(), 0.06, 0.12, 0.9, 0.3, "bebas"),
      sticker("disco", 0.66, 0.02, 0.26, { color: "#C9CDD4" }),
      photo(0, 0.1, 0.46, 0.8, 0.42, { radius: 0.03 }),
      sticker("sparkle", 0.84, 0.42, 0.1),
      photo(1, 1.08, 0.08, 0.5, 0.4, { radius: 0.03, rotate: -3 }),
      photo(2, 1.42, 0.44, 0.5, 0.42, { radius: 0.03, rotate: 4 }),
      text("best", "best bits of\nthe year", 1.1, 0.6, 0.34, 0.04, "serif"),
      sticker("star", 1.86, 0.08, 0.1, { rotate: 12 }),
      photo(3, 2.12, 0.1, 0.76, 0.56, { arch: true }),
      text("cheers", "cheers to the next one", 2.1, 0.76, 0.8, 0.045, "caveat"),
      sticker("goodTimes", 2.5, 0.86, 0.36, { color: "#F2D98B" }),
      sticker("sparkle", 2.08, 0.66, 0.08),
    ],
  },
  {
    id: "journal",
    name: "Journal",
    slides: 3,
    pro: true,
    swatches: [{ bg: "#FBF7EE", ink: "#2B2622" }, ...cream],
    elements: [
      ...Array.from({ length: 13 }, (_, i) => line(0, 0.13 + i * 0.065, 3, 0.12)),
      { type: "shape", x: 0.1, y: 0, w: 0.004, h: 1, color: "#D9777F", opacity: 0.5 },
      text("title", "dear diary,", 0.16, 0.05, 0.8, 0.065, "serif"),
      photo(0, 0.2, 0.2, 0.62, 0.42, { ...taped, rotate: -3 }),
      sticker("tape", 0.38, 0.18, 0.26, { rotate: 4 }),
      text("note", "today felt like\na slow movie", 0.16, 0.72, 0.74, 0.042, "serif", {
        opacity: 0.85,
      }),
      photo(1, 0.86, 0.46, 0.5, 0.38, { ...taped, rotate: 5 }),
      sticker("tape", 1.02, 0.44, 0.24, { rotate: -8 }),
      photo(2, 1.44, 0.1, 0.48, 0.4, { ...taped, rotate: -4 }),
      sticker("tape", 1.56, 0.08, 0.24, { rotate: 2 }),
      sticker("squiggle", 1.48, 0.7, 0.3),
      photo(3, 2.1, 0.3, 0.62, 0.5, { ...taped, rotate: 3 }),
      sticker("tape", 2.3, 0.27, 0.26, { rotate: -5 }),
      sticker("heart", 2.76, 0.86, 0.1, { color: "#D9777F" }),
    ],
  },
  {
    id: "booth",
    name: "Photo booth",
    slides: 3,
    pro: true,
    swatches: blush,
    elements: [
      ...boothStrip(0, 0.12, 0.05),
      ...boothStrip(4, 0.84, 0.08),
      ...boothStrip(8, 1.56, 0.04),
      ...boothStrip(12, 2.28, 0.07),
      text("title", "photo\nbooth", 2.62, 0.74, 0.34, 0.05, "serif"),
      sticker("star", 0.5, 0.82, 0.12, { rotate: 10 }),
      sticker("sparkle", 1.22, 0.02, 0.1, { color: "ink" }),
      sticker("heart", 2.0, 0.84, 0.12, { rotate: -8 }),
    ],
  },
  {
    id: "gallery",
    name: "Gallery wall",
    slides: 3,
    pro: true,
    swatches: cream,
    elements: [
      line(0, 0.05, 3, 0.3),
      photo(0, 0.12, 0.14, 0.5, 0.38, { frame: { width: 0.045 }, shadow: true }),
      photo(1, 0.7, 0.1, 0.52, 0.5, { frame: { width: 0.045 }, shadow: true }),
      photo(2, 0.2, 0.6, 0.4, 0.3, { frame: { width: 0.04 }, shadow: true }),
      photo(3, 1.32, 0.2, 0.6, 0.5, { frame: { width: 0.045 }, shadow: true }),
      photo(4, 1.98, 0.12, 0.38, 0.3, { frame: { width: 0.04 }, shadow: true }),
      photo(5, 2.14, 0.5, 0.6, 0.4, { frame: { width: 0.045 }, shadow: true }),
      text("title", "the collection", 1.32, 0.78, 0.6, 0.028, "sansBold", {
        upper: true,
        letterSpacing: 3,
      }),
      text("caption", "a personal archive", 1.32, 0.83, 0.6, 0.026, "serif", { opacity: 0.75 }),
    ],
  },
  {
    id: RECAP_ID,
    name: "2026 recap",
    slides: 5,
    pro: false,
    swatches: recapSwatches,
    elements: [
      line(0.08, 0.965, 4.84),
      text("year", "2026", 0, 0.05, 1, 0.24, "sansBold", { align: "center", letterSpacing: 2 }),
      photo(0, 0.2, 0.36, 0.6, 0.42, { arch: true }),
      text("title", "my year\nin photos", 0.1, 0.8, 0.8, 0.055, "serif", { align: "center" }),
      sticker("sparkle", 0.1, 0.34, 0.1),
      sticker("star", 0.78, 0.7, 0.12, { rotate: 12 }),
      ...recapMonths(),
      text("end", "thank you,\n2026", 4.1, 0.07, 0.8, 0.085, "serif"),
      photo(13, 4.1, 0.36, 0.8, 0.46, { radius: 0.02 }),
      sticker("heart", 4.76, 0.3, 0.12, { rotate: 10 }),
      text("next", "see you in 2027", 4.1, 0.86, 0.8, 0.032, "sans"),
    ],
  },
]

const byId = new Map([...classic, ...fresh].map((t) => [t.id, t]))

/** Every template, in the order the gallery shows them: a few free ones first. */
export const templates: Template[] = [
  "panorama",
  "polaroid",
  "photodump",
  "ootd",
  "editorial",
  "minimal",
  "magazine",
  "film",
  "softlove",
  "arches",
  "postcard",
  "birthday",
  "newyear",
  "scrapbook",
  "journal",
  "booth",
  "grid",
  "gallery",
  "moodboard",
  "bigtype",
  RECAP_ID,
].map((id) => byId.get(id)!)

export function getTemplate(id: string): Template {
  return templates.find((t) => t.id === id) ?? templates[0]
}
