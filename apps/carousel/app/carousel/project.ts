import type { ImageSourcePropType } from "react-native"

import { buildLayout, slideRange, type FrameStyle, type PlacedSticker } from "./layout"
import { STICKERS, type StickerKind } from "./stickerInfo"
import { getTemplate, photoSlots, textElements, type Template } from "./templates"

export type SlideShape = "4:5" | "3:4" | "1:1"

/** Height of one slide for each width unit. Instagram crops a carousel to its first slide's shape. */
export const SLIDE_HEIGHT: Record<SlideShape, number> = {
  "4:5": 1.25,
  "3:4": 4 / 3,
  "1:1": 1,
}

export const SLIDE_SHAPES: SlideShape[] = ["4:5", "3:4", "1:1"]

/** Width of an exported slide, in pixels. */
export const EXPORT_WIDTH = 1080

export type PhotoSource = Exclude<ImageSourcePropType, readonly unknown[]>

export interface Project {
  templateId: string
  shape: SlideShape
  swatch: number
  /** One photo per slot, in slot order */
  photos: PhotoSource[]
  /** Edited text, by text element id */
  texts: Record<string, string>
  /** How many slides the post has, from the template's own count up to 10 */
  slides: number
  /** The photos the user picked, in order, used to fill new slots when slides are added */
  picked: PhotoSource[]
  frame: FrameStyle
  stickers: PlacedSticker[]
}

/**
 * Fills every photo slot from the photos the user picked. When they picked fewer photos
 * than the template has slots, the picked photos repeat so no slot is left empty.
 */
export function fillSlots(picked: PhotoSource[], slots: number): PhotoSource[] {
  if (picked.length === 0) return []
  return Array.from({ length: slots }, (_, i) => picked[i % picked.length])
}

export function newProject(template: Template, picked: PhotoSource[]): Project {
  return {
    templateId: template.id,
    shape: "4:5",
    swatch: 0,
    photos: fillSlots(picked, photoSlots(template)),
    texts: Object.fromEntries(textElements(template).map((t) => [t.id, t.default])),
    slides: template.slides,
    picked,
    frame: "original",
    stickers: [],
  }
}

/** The number of photo slots the project's current layout has. */
export function projectSlots(project: Project): number {
  return photoSlots(buildLayout(project))
}

/** Uses newly picked photos in every slot. */
export function withPicked(project: Project, picked: PhotoSource[]): Project {
  return { ...project, picked, photos: fillSlots(picked, projectSlots(project)) }
}

/**
 * Changes the slide count. Photos already in place stay where they are; new slots take the
 * picked photos in turn.
 */
export function setSlideCount(project: Project, slides: number): Project {
  const { min, max } = slideRange(getTemplate(project.templateId))
  const n = Math.min(Math.max(Math.round(slides), min), max)
  const next = { ...project, slides: n }
  const count = projectSlots(next)
  const pool = project.picked.length > 0 ? project.picked : project.photos
  const photos = Array.from(
    { length: count },
    (_, i) => project.photos[i] ?? pool[i % Math.max(pool.length, 1)],
  ).filter(Boolean)
  return { ...next, photos }
}

let stickerCount = 0

/**
 * Adds a sticker near the middle of the slide in view, a little off centre and tilted,
 * so several stickers in a row don't stack exactly on top of each other.
 */
export function addSticker(project: Project, kind: StickerKind, slide: number): Project {
  stickerCount += 1
  const { size, aspect } = STICKERS[kind]
  const n = project.stickers.length
  // Spots around the middle of the slide, so stickers added in a row spread out.
  const [ox, oy] = [
    [0, 0],
    [0.22, 0.16],
    [-0.22, 0.2],
    [0.2, -0.2],
    [-0.2, -0.16],
    [0, 0.3],
  ][n % 6]
  const sticker: PlacedSticker = {
    id: `s${Date.now().toString(36)}${stickerCount}`,
    kind,
    x: Math.min(slide, project.slides - 1) + 0.5 - size / 2 + ox,
    y: 0.42 - (size * aspect) / 2 + oy,
    w: size,
    rotate: [-8, 6, -4, 10, 0, -12][n % 6],
  }
  return { ...project, stickers: [...project.stickers, sticker] }
}

export function updateSticker(
  project: Project,
  id: string,
  change: (s: PlacedSticker) => Partial<PlacedSticker>,
): Project {
  return {
    ...project,
    stickers: project.stickers.map((s) => (s.id === id ? { ...s, ...change(s) } : s)),
  }
}

export function removeSticker(project: Project, id: string): Project {
  return { ...project, stickers: project.stickers.filter((s) => s.id !== id) }
}

/** Moves every photo one slot along, wrapping the last to the first. */
export function shufflePhotos(photos: PhotoSource[]): PhotoSource[] {
  if (photos.length < 2) return photos
  return [photos[photos.length - 1], ...photos.slice(0, -1)]
}

export function replacePhoto(
  photos: PhotoSource[],
  slot: number,
  photo: PhotoSource,
): PhotoSource[] {
  return photos.map((p, i) => (i === slot ? photo : p))
}

export function exportSize(shape: SlideShape): { width: number; height: number } {
  return { width: EXPORT_WIDTH, height: Math.round(EXPORT_WIDTH * SLIDE_HEIGHT[shape]) }
}
