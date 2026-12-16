import type { StickerKind } from "./stickerInfo"
import {
  getTemplate,
  photoSlots,
  type CarouselElement,
  type PhotoElement,
  type StickerElement,
  type Template,
} from "./templates"

/** Instagram allows more, but 10 keeps a post easy to make and to swipe. */
export const MAX_SLIDES = 10

export type FrameStyle = "original" | "border" | "polaroid" | "rounded"

export const FRAMES: { value: FrameStyle; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "border", label: "Border" },
  { value: "polaroid", label: "Polaroid" },
  { value: "rounded", label: "Rounded" },
]

/** A sticker the user placed. Position and size are in slide units, like template elements. */
export interface PlacedSticker {
  id: string
  kind: StickerKind
  x: number
  y: number
  w: number
  rotate: number
}

/** The slide count a template can take: from its own count up to MAX_SLIDES. */
export function slideRange(template: Template): { min: number; max: number } {
  return { min: template.slides, max: Math.max(template.slides, MAX_SLIDES) }
}

/**
 * Stretches a template to more slides. The layout repeats after its last slide, with new photo
 * slots so the extra slides use more of the user's photos. Text appears once. A wide photo
 * that would run past the end is narrowed to fit, and anything else that would is left out,
 * so nothing is cut off at the last edge.
 */
export function expandTemplate(template: Template, slides: number): Template {
  const { min, max } = slideRange(template)
  const n = Math.round(Math.min(Math.max(slides, min), max))
  if (n === template.slides) return template

  const period = template.slides
  const perCopy = photoSlots(template)
  const extra: CarouselElement[] = []
  for (let k = 1; k * period < n; k++) {
    for (const el of template.elements) {
      if (el.type === "text") continue
      const x = el.x + k * period
      if (x >= n - 0.05) continue
      let moved: CarouselElement = { ...el, x }
      if (moved.type === "photo") moved = { ...moved, slot: moved.slot + k * perCopy }
      if (x + el.w > n + 0.001) {
        // Only a wide photo is worth keeping, cut down to the slides that are left.
        if (moved.type !== "photo" || el.w < 1) continue
        const margin = el.x - Math.floor(el.x)
        moved = { ...moved, w: n - x - margin }
        if (moved.w < 0.4) continue
      }
      extra.push(moved)
    }
  }
  // Skipped pieces leave gaps in the slot numbers; close them so photos fill in turn.
  const elements = [...template.elements, ...extra]
  const used = [...new Set(elements.flatMap((e) => (e.type === "photo" ? [e.slot] : [])))]
  const renumber = new Map(used.sort((a, b) => a - b).map((slot, i) => [slot, i]))
  return {
    ...template,
    slides: n,
    elements: elements.map((e) =>
      e.type === "photo" ? { ...e, slot: renumber.get(e.slot) ?? e.slot } : e,
    ),
  }
}

/** Gives every photo the frame the user picked. "original" keeps the template's own look. */
export function applyFrame(template: Template, frame: FrameStyle): Template {
  if (frame === "original") return template
  return {
    ...template,
    elements: template.elements.map((el) => (el.type === "photo" ? framePhoto(el, frame) : el)),
  }
}

function framePhoto(el: PhotoElement, frame: FrameStyle): PhotoElement {
  // A photo that fills the slide's height is inset, so its frame has room to show.
  const base: PhotoElement =
    el.h >= 0.95 ? { ...el, x: el.x + 0.06, w: el.w - 0.12, y: 0.06, h: 0.86 } : el
  const plain = { ...base, arch: false, radius: 0 }
  switch (frame) {
    case "border":
      return { ...plain, frame: { width: 0.025 }, shadow: true }
    case "polaroid":
      // The deeper bottom border adds about 0.08 slide heights, so the photo gives that back.
      return {
        ...plain,
        h: Math.max(base.h - 0.08, 0.15),
        frame: { width: 0.03, bottom: 0.1 },
        shadow: true,
      }
    case "rounded":
      return { ...plain, frame: undefined, radius: 0.06 }
    default:
      return el
  }
}

export function stickerElement(s: PlacedSticker): StickerElement {
  return { type: "sticker", id: s.id, kind: s.kind, x: s.x, y: s.y, w: s.w, rotate: s.rotate }
}

export interface LayoutInput {
  templateId: string
  slides: number
  frame: FrameStyle
  stickers: PlacedSticker[]
}

/** What the slides draw: the template, stretched to the slide count, framed, plus stickers. */
export function buildLayout(project: LayoutInput): Template {
  const template = applyFrame(
    expandTemplate(getTemplate(project.templateId), project.slides),
    project.frame,
  )
  if (project.stickers.length === 0) return template
  return { ...template, elements: [...template.elements, ...project.stickers.map(stickerElement)] }
}
