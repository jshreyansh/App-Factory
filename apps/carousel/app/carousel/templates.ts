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
}

export interface TextElement extends Base {
  type: "text"
  /** Key for the user's edited text */
  id: string
  default: string
  /** Font size, in slide heights */
  size: number
  font: "serif" | "sans" | "sansBold"
  align?: "left" | "center" | "right"
  letterSpacing?: number
  upper?: boolean
  color?: "ink" | string
  opacity?: number
}

export type CarouselElement = PhotoElement | ShapeElement | TextElement

export interface Template {
  id: string
  name: string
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
  return template.elements.filter((el): el is TextElement => el.type === "text")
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

export const templates: Template[] = [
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

export function getTemplate(id: string): Template {
  return templates.find((t) => t.id === id) ?? templates[0]
}
