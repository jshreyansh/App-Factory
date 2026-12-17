import type { CarouselElement, PhotoElement, Swatch, Template, TextElement } from "./templates"

/**
 * Collages and photo dumps. Unlike the fixed templates, these are built from the photos the
 * user picked: how many there are decides how many slides there are and how each slide is
 * split. Spacing, padding and corners can be changed afterwards, so the layout is rebuilt
 * from a small spec every time instead of being stored.
 */

/** A cell of a slide, as fractions of the slide's inner box (0 to 1). */
export interface Cell {
  x: number
  y: number
  w: number
  h: number
}

export interface GridLayout {
  id: string
  cells: Cell[]
}

/** Rows of cells: each number is how many cells that row has, rows share the height evenly. */
function rows(...counts: number[]): Cell[] {
  return counts.flatMap((n, r) =>
    Array.from({ length: n }, (_, c) => ({
      x: c / n,
      y: r / counts.length,
      w: 1 / n,
      h: 1 / counts.length,
    })),
  )
}

/** Columns of cells: each number is how many cells that column has. */
function cols(...counts: number[]): Cell[] {
  return rows(...counts).map((c) => ({ x: c.y, y: c.x, w: c.h, h: c.w }))
}

/** One big cell on the left taking `share` of the width, the rest stacked on the right. */
function bigLeft(share: number, right: number): Cell[] {
  return [
    { x: 0, y: 0, w: share, h: 1 },
    ...Array.from({ length: right }, (_, i) => ({
      x: share,
      y: i / right,
      w: 1 - share,
      h: 1 / right,
    })),
  ]
}

/** One big cell on top taking `share` of the height, the rest in a row below. */
function bigTop(share: number, below: number): Cell[] {
  return bigLeft(share, below).map((c) => ({ x: c.y, y: c.x, w: c.h, h: c.w }))
}

/** Every grid, grouped by how many photos it holds. The first of each count is the default. */
export const GRID_LAYOUTS: Record<number, GridLayout[]> = {
  1: [{ id: "1-full", cells: rows(1) }],
  2: [
    { id: "2-cols", cells: cols(1, 1) },
    { id: "2-rows", cells: rows(1, 1) },
    { id: "2-big", cells: bigTop(0.66, 1) },
  ],
  3: [
    { id: "3-left", cells: bigLeft(0.6, 2) },
    { id: "3-top", cells: bigTop(0.6, 2) },
    { id: "3-rows", cells: rows(1, 1, 1) },
    { id: "3-cols", cells: cols(1, 1, 1) },
  ],
  4: [
    { id: "4-grid", cells: rows(2, 2) },
    { id: "4-top", cells: bigTop(0.62, 3) },
    { id: "4-left", cells: bigLeft(0.62, 3) },
    { id: "4-mix", cells: rows(1, 3) },
  ],
  5: [
    { id: "5-mix", cells: rows(2, 3) },
    {
      id: "5-feature",
      cells: [
        { x: 0, y: 0, w: 0.64, h: 0.66 },
        { x: 0.64, y: 0, w: 0.36, h: 0.33 },
        { x: 0.64, y: 0.33, w: 0.36, h: 0.33 },
        { x: 0, y: 0.66, w: 0.32, h: 0.34 },
        { x: 0.32, y: 0.66, w: 0.68, h: 0.34 },
      ],
    },
    { id: "5-left", cells: bigLeft(0.5, 4) },
    { id: "5-flip", cells: rows(3, 2) },
  ],
  6: [
    { id: "6-grid", cells: rows(2, 2, 2) },
    { id: "6-wide", cells: rows(3, 3) },
    { id: "6-mix", cells: rows(1, 2, 3) },
  ],
}

export const MAX_PER_SLIDE = 6

export function layoutsFor(count: number): GridLayout[] {
  const n = Math.min(Math.max(Math.round(count), 1), MAX_PER_SLIDE)
  return GRID_LAYOUTS[n]
}

export function findLayout(id: string): GridLayout | undefined {
  for (const list of Object.values(GRID_LAYOUTS)) {
    const hit = list.find((l) => l.id === id)
    if (hit) return hit
  }
  return undefined
}

/** The ways a set of photos can be posted. */
export type CollageStyle = "grid" | "panorama" | "torn" | "film" | "editorial"

export const COLLAGE_STYLES: { value: CollageStyle; label: string; blurb: string; pro: boolean }[] =
  [
    { value: "grid", label: "Clean grid", blurb: "Neat grids, a few photos a slide", pro: false },
    { value: "panorama", label: "Seamless", blurb: "Photos run across the slides", pro: false },
    { value: "torn", label: "Torn paper", blurb: "Seamless, with ripped edges", pro: true },
    { value: "film", label: "Film prints", blurb: "Tilted prints on paper", pro: false },
    {
      value: "editorial",
      label: "Editorial",
      blurb: "Big cover, captions, white space",
      pro: true,
    },
  ]

/** Spacing, padding and corners are in pixels of a 1080 wide slide, like the sliders show. */
export interface CollageAdjust {
  spacing: number
  padding: number
  radius: number
}

export const ADJUST_LIMITS: Record<keyof CollageAdjust, { max: number; label: string }> = {
  spacing: { max: 60, label: "Spacing" },
  padding: { max: 120, label: "Padding" },
  radius: { max: 80, label: "Corners" },
}

export const DEFAULT_ADJUST: Record<CollageStyle, CollageAdjust> = {
  grid: { spacing: 18, padding: 36, radius: 10 },
  panorama: { spacing: 8, padding: 0, radius: 0 },
  torn: { spacing: 0, padding: 0, radius: 0 },
  film: { spacing: 0, padding: 0, radius: 0 },
  editorial: { spacing: 14, padding: 70, radius: 0 },
}

export interface CollageSpec {
  style: CollageStyle
  /** How many photos each slide shows (grid style), in slide order */
  counts: number[]
  /** Which grid each slide uses, by id; missing or wrong-sized ids fall back to the default */
  layouts: string[]
  adjust: CollageAdjust
}

export const MAX_COLLAGE_SLIDES = 10

/** The most photos a collage or photo dump takes from the picker. */
export const DUMP_PICK_LIMIT = 60

/** How many photos a style can show over the most slides; the rest are left over. */
export function capacity(style: CollageStyle): number {
  switch (style) {
    case "grid":
      return 1 + (MAX_COLLAGE_SLIDES - 1) * MAX_PER_SLIDE
    case "panorama":
    case "torn":
      return Math.floor(MAX_COLLAGE_SLIDES * PANORAMA_PER_SLIDE)
    case "film":
      return MAX_COLLAGE_SLIDES * 2
    case "editorial":
      return 1 + (MAX_COLLAGE_SLIDES - 1) * 2
  }
}

/** Photos a seamless strip shows for each slide. */
const PANORAMA_PER_SLIDE = 1.3

/**
 * Splits `photos` photos over slides for a grid: a cover slide with one photo, then the rest
 * spread evenly at about three a slide, never more than six or more than ten slides.
 */
export function spreadPhotos(photos: number, slides?: number): number[] {
  const total = Math.min(Math.max(Math.round(photos), 1), capacity("grid"))
  if (total === 1) return [1]
  const n = Math.min(
    Math.max(slides ?? Math.round(1 + (total - 1) / 3), 1),
    MAX_COLLAGE_SLIDES,
    total,
  )
  if (n === 1) return [Math.min(total, MAX_PER_SLIDE)]
  const rest = total - 1
  const per = Math.min(Math.ceil(rest / (n - 1)), MAX_PER_SLIDE)
  const counts = [1]
  let left = rest
  for (let i = 1; i < n; i++) {
    const slidesLeft = n - i
    const take = Math.min(per, Math.max(Math.round(left / slidesLeft), 1), left)
    counts.push(take)
    left -= take
  }
  // Anything a rounding left behind goes to the slides with room.
  for (let i = counts.length - 1; left > 0 && i > 0; i--) {
    const room = MAX_PER_SLIDE - counts[i]
    const add = Math.min(room, left)
    counts[i] += add
    left -= add
  }
  return counts.filter((c) => c > 0)
}

/** Slides a style needs for a number of photos, up to the ten slide limit. */
export function slidesFor(style: CollageStyle, photos: number): number {
  const n = Math.min(Math.max(Math.round(photos), 1), capacity(style))
  switch (style) {
    case "grid":
      return spreadPhotos(n).length
    case "panorama":
    case "torn":
      // At least two slides, so the strip has an edge to cross.
      return Math.min(Math.max(Math.round(n / PANORAMA_PER_SLIDE), 2), MAX_COLLAGE_SLIDES)
    case "film":
      return Math.ceil(n / 2)
    case "editorial":
      return 1 + Math.ceil((n - 1) / 2)
  }
}

/** Photos a collage shows out of the `photos` picked; the rest are left over. */
export function photosUsed(spec: CollageSpec, photos: number): number {
  if (spec.style === "grid") return spec.counts.reduce((a, b) => a + b, 0)
  return Math.min(Math.max(Math.round(photos), 1), capacity(spec.style))
}

export function newCollage(style: CollageStyle, photos: number): CollageSpec {
  return {
    style,
    counts: style === "grid" ? spreadPhotos(photos) : [],
    layouts: [],
    adjust: { ...DEFAULT_ADJUST[style] },
  }
}

/** The slide count of a collage. */
export function collageSlides(spec: CollageSpec, photos: number): number {
  return spec.style === "grid" ? spec.counts.length : slidesFor(spec.style, photos)
}

const PX = 1 / 1080

/**
 * Lays one grid onto slide `slide`. `ratio` is the slide's height for every 1 of width, so
 * spacing and padding come out the same size across and down.
 */
export function gridPhotos(
  layout: GridLayout,
  slide: number,
  firstSlot: number,
  adjust: CollageAdjust,
  ratio: number,
): PhotoElement[] {
  const padX = adjust.padding * PX
  const padY = padX / ratio
  const gapX = adjust.spacing * PX
  const gapY = gapX / ratio
  const boxW = 1 - padX * 2
  const boxH = 1 - padY * 2
  const edge = 0.001
  return layout.cells.map((c, i) => {
    const left = c.x > edge ? gapX / 2 : 0
    const right = c.x + c.w < 1 - edge ? gapX / 2 : 0
    const top = c.y > edge ? gapY / 2 : 0
    const bottom = c.y + c.h < 1 - edge ? gapY / 2 : 0
    return {
      type: "photo",
      slot: firstSlot + i,
      x: slide + padX + c.x * boxW + left,
      y: padY + c.y * boxH + top,
      w: c.w * boxW - left - right,
      h: c.h * boxH - top - bottom,
      radius: adjust.radius * PX,
    }
  })
}

/**
 * Widths of the `count` photos in a seamless strip, in slide widths, adding up to exactly
 * `slides`. Wide and narrow photos take turns so most of them cross a slide edge.
 */
export function panoramaWidths(slides: number, count: number): number[] {
  const pattern = [1.1, 0.7, 0.9, 0.55, 0.75]
  const raw = Array.from({ length: Math.max(count, 1) }, (_, i) => pattern[i % pattern.length])
  const sum = raw.reduce((a, b) => a + b, 0)
  return raw.map((w) => (w * slides) / sum)
}

function caption(
  id: string,
  value: string,
  x: number,
  y: number,
  w: number,
  size: number,
  font: TextElement["font"],
  extra: Partial<TextElement> = {},
): TextElement {
  return { type: "text", id, default: value, x, y, w, size, font, ...extra }
}

/** The tear between two photos: a strip of paper with a ragged edge, drawn as a shape. */
function tear(x: number, seed: number): CarouselElement {
  return {
    type: "shape",
    x: x - 0.02,
    y: -0.02,
    w: 0.04,
    h: 1.04,
    color: "#FBF8F2",
    tear: seed,
  }
}

export const COLLAGE_SWATCHES: Swatch[] = [
  { bg: "#FFFFFF", ink: "#1C1C1C" },
  { bg: "#F3EDE4", ink: "#2B2622" },
  { bg: "#141414", ink: "#EAE4D9" },
  { bg: "#3A3633", ink: "#F3EDE4" },
  { bg: "#F6DCE1", ink: "#4A2A2E" },
  { bg: "#F7D9B0", ink: "#3A2E24" },
  { bg: "#DCE6F2", ink: "#22304A" },
  { bg: "#DDE3D5", ink: "#2C3527" },
]

/** Builds the template a collage draws, for a slide shape `ratio` tall per 1 wide. */
export function collageTemplate(spec: CollageSpec, photos: number, ratio: number): Template {
  const slides = collageSlides(spec, photos)
  const used = photosUsed(spec, photos)
  const elements: CarouselElement[] = []
  const { adjust } = spec

  if (spec.style === "grid") {
    let slot = 0
    spec.counts.forEach((count, i) => {
      const options = layoutsFor(count)
      const layout = options.find((l) => l.id === spec.layouts[i]) ?? options[0]
      elements.push(...gridPhotos(layout, i, slot, adjust, ratio))
      slot += layout.cells.length
    })
  }

  if (spec.style === "panorama" || spec.style === "torn") {
    const padX = adjust.padding * PX
    const padY = padX / ratio
    const gap = adjust.spacing * PX
    let x = 0
    // Tears go on top, after every photo, so the next photo doesn't cover them.
    const tears: CarouselElement[] = []
    panoramaWidths(slides, used).forEach((w, i, all) => {
      const first = i === 0
      const last = i === all.length - 1
      elements.push({
        type: "photo",
        slot: i,
        x: x + (first ? padX : gap / 2),
        y: padY,
        w: w - (first ? padX : gap / 2) - (last ? padX : gap / 2),
        h: 1 - padY * 2,
        radius: adjust.radius * PX,
      })
      x += w
      if (spec.style === "torn" && !last) tears.push(tear(x, i + 1))
    })
    elements.push(...tears)
  }

  if (spec.style === "film") {
    // Two prints a slide, one high and one low, tilted opposite ways. An odd photo out gets
    // the last slide to itself, in the middle.
    for (let s = 0; s < slides; s++) {
      const a = s * 2
      const flip = s % 2 === 0 ? 1 : -1
      const print = { type: "photo" as const, frame: { width: 0.03, bottom: 0.09 }, shadow: true }
      if (a + 1 >= used) {
        elements.push({
          ...print,
          slot: a,
          x: s + 0.14,
          y: 0.16,
          w: 0.72,
          h: 0.56,
          rotate: -2 * flip,
        })
        continue
      }
      elements.push(
        { ...print, slot: a, x: s + 0.1, y: 0.07, w: 0.56, h: 0.4, rotate: -4 * flip },
        { ...print, slot: a + 1, x: s + 0.36, y: 0.45, w: 0.54, h: 0.34, rotate: 4 * flip },
      )
    }
    elements.push(
      {
        type: "sticker",
        kind: "tape",
        x: 0.28,
        y: 0.04,
        w: 0.22,
        rotate: -6,
      },
      caption("title", "photo dump", 0.08, 0.895, 0.84, 0.045, "serif"),
    )
  }

  if (spec.style === "editorial") {
    const pad = Math.max(adjust.padding, 40) * PX
    const padY = pad / ratio
    const gap = adjust.spacing * PX
    const radius = adjust.radius * PX
    elements.push(
      { type: "photo", slot: 0, x: pad, y: padY + 0.1, w: 1 - pad * 2, h: 0.62, radius },
      caption("title", "lately", pad, padY - 0.005, 1 - pad * 2, 0.075, "serif"),
      caption("caption", "a few things worth keeping", pad, 0.86, 1 - pad * 2, 0.026, "sans", {
        opacity: 0.7,
        upper: true,
        letterSpacing: 2,
      }),
    )
    for (let s = 1; s < slides; s++) {
      const slot = 1 + (s - 1) * 2
      if (slot + 1 >= used) {
        elements.push({
          type: "photo",
          slot,
          x: s + pad,
          y: padY,
          w: 1 - pad * 2,
          h: 1 - padY * 2,
          radius,
        })
        continue
      }
      const tall = s % 2 === 1
      elements.push(
        {
          type: "photo",
          slot,
          x: s + pad,
          y: padY,
          w: (tall ? 0.6 : 0.44) - pad - gap / 2,
          h: tall ? 1 - padY * 2 : 0.5,
          radius,
        },
        {
          type: "photo",
          slot: slot + 1,
          x: s + (tall ? 0.6 : 0.44) + gap / 2,
          y: tall ? 0.42 : padY + 0.3,
          w: (tall ? 0.4 : 0.56) - pad - gap / 2,
          h: tall ? 0.58 - padY : 0.7 - padY * 2,
          radius,
        },
      )
    }
  }

  return {
    id: "collage",
    name: COLLAGE_STYLES.find((s) => s.value === spec.style)?.label ?? "Collage",
    slides,
    pro: COLLAGE_STYLES.find((s) => s.value === spec.style)?.pro ?? false,
    swatches: COLLAGE_SWATCHES,
    elements,
  }
}

/** Gives the grid slide `slide` a different number of photos, keeping the total in range. */
export function setSlidePhotos(spec: CollageSpec, slide: number, count: number): CollageSpec {
  if (spec.style !== "grid") return spec
  const counts = spec.counts.map((c, i) =>
    i === slide ? Math.min(Math.max(Math.round(count), 1), MAX_PER_SLIDE) : c,
  )
  const layouts = [...spec.layouts]
  layouts[slide] = layoutsFor(counts[slide])[0].id
  return { ...spec, counts, layouts }
}

export function setSlideLayout(spec: CollageSpec, slide: number, id: string): CollageSpec {
  const layouts = [...spec.layouts]
  layouts[slide] = id
  return { ...spec, layouts }
}

/** Respreads a grid over `slides` slides. Other styles get their slides from the photos. */
export function setCollageSlides(spec: CollageSpec, photos: number, slides: number): CollageSpec {
  if (spec.style !== "grid") return spec
  return { ...spec, counts: spreadPhotos(photos, slides), layouts: [] }
}

/** Swaps between styles, keeping nothing but the photos. */
export function restyle(spec: CollageSpec, style: CollageStyle, photos: number): CollageSpec {
  return spec.style === style ? spec : newCollage(style, photos)
}
