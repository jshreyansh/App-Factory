import type { ImageSourcePropType } from "react-native"

import {
  collageSlides,
  newCollage,
  photosUsed,
  setCollageSlides,
  type CollageSpec,
  type CollageStyle,
} from "./collage"
import {
  buildLayout,
  slideRange,
  type FrameStyle,
  type PlacedSticker,
  type PlacedText,
  type TextStyleChoice,
} from "./layout"
import { DEFAULT_LOOK, type LookChoice } from "./looks"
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
  /** Set when the post is a collage or photo dump built from the photos */
  collage?: CollageSpec
  /** The look (filter) every photo gets */
  look: LookChoice
  /** Font, colour and size changes, by text element id */
  textStyles: Record<string, TextStyleChoice>
  /** Text the user added; what it says is in `texts`, under its id */
  placedTexts: PlacedText[]
  /** A colour that replaces the swatch background, for collages */
  background?: string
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
    look: { ...DEFAULT_LOOK },
    textStyles: {},
    placedTexts: [],
  }
}

/** The slide layout of a project, with everything the user changed. */
export function projectLayout(project: Project): Template {
  return buildLayout({
    ...project,
    ratio: SLIDE_HEIGHT[project.shape],
    photoCount: Math.max(project.picked.length, project.photos.length, 1),
  })
}

/** A collage or photo dump of the picked photos, in a style. */
export function newCollageProject(style: CollageStyle, picked: PhotoSource[]): Project {
  const collage = newCollage(style, picked.length)
  const project: Project = {
    templateId: "collage",
    shape: "4:5",
    swatch: style === "film" ? 1 : 0,
    photos: [],
    texts: {},
    slides: collageSlides(collage, picked.length),
    picked,
    frame: "original",
    stickers: [],
    collage,
    look: { ...DEFAULT_LOOK, id: style === "film" ? "film98" : "original" },
    textStyles: {},
    placedTexts: [],
  }
  return refreshCollage(project)
}

/**
 * After a collage changes, recounts its slides, refills its photos from the picked ones in
 * order and fills in default text for any new text box.
 */
export function refreshCollage(project: Project): Project {
  if (!project.collage) return project
  const count = Math.max(project.picked.length, 1)
  const slides = collageSlides(project.collage, count)
  const next = { ...project, slides }
  const layout = projectLayout(next)
  const defaults = Object.fromEntries(textElements(layout).map((t) => [t.id, t.default]))
  return {
    ...next,
    photos: fillSlots(project.picked, photoSlots(layout)),
    texts: { ...defaults, ...project.texts },
  }
}

/** The picked photos a collage has no room for. */
export function leftoverPhotos(project: Project): PhotoSource[] {
  if (!project.collage) return []
  return project.picked.slice(photosUsed(project.collage, project.picked.length))
}

export function updateCollage(project: Project, change: (c: CollageSpec) => CollageSpec): Project {
  if (!project.collage) return project
  return refreshCollage({ ...project, collage: change(project.collage) })
}

/** The number of photo slots the project's current layout has. */
export function projectSlots(project: Project): number {
  return photoSlots(projectLayout(project))
}

/** Uses newly picked photos in every slot. */
export function withPicked(project: Project, picked: PhotoSource[]): Project {
  if (project.collage) {
    // A grid spreads itself again over the new number of photos.
    const collage =
      project.collage.style === "grid"
        ? newCollageSpec(project.collage, picked.length)
        : project.collage
    return refreshCollage({ ...project, picked, collage })
  }
  return { ...project, picked, photos: fillSlots(picked, projectSlots(project)) }
}

function newCollageSpec(spec: CollageSpec, photos: number): CollageSpec {
  return { ...newCollage(spec.style, photos), adjust: spec.adjust }
}

/**
 * Changes the slide count. Photos already in place stay where they are; new slots take the
 * picked photos in turn.
 */
export function setSlideCount(project: Project, slides: number): Project {
  if (project.collage) {
    return updateCollage(project, (c) =>
      setCollageSlides(c, Math.max(project.picked.length, 1), slides),
    )
  }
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

let textCount = 0

/** Adds a text box in the middle of the slide in view. */
export function addText(project: Project, slide: number, value = "your text"): Project {
  textCount += 1
  const id = `t${Date.now().toString(36)}${textCount}`
  const placed: PlacedText = {
    id,
    x: Math.min(slide, project.slides - 1) + 0.1,
    y: 0.44,
    w: 0.8,
    size: 0.06,
    rotate: 0,
  }
  return {
    ...project,
    placedTexts: [...project.placedTexts, placed],
    texts: { ...project.texts, [id]: value },
  }
}

export function updatePlacedText(
  project: Project,
  id: string,
  change: (t: PlacedText) => Partial<PlacedText>,
): Project {
  return {
    ...project,
    placedTexts: project.placedTexts.map((t) => (t.id === id ? { ...t, ...change(t) } : t)),
  }
}

export function removePlacedText(project: Project, id: string): Project {
  const { [id]: _text, ...texts } = project.texts
  const { [id]: _style, ...textStyles } = project.textStyles
  return {
    ...project,
    placedTexts: project.placedTexts.filter((t) => t.id !== id),
    texts,
    textStyles,
  }
}

/** Copies a placed text box (words and style too), a little lower and to the right. */
export function duplicatePlacedText(project: Project, id: string): Project {
  const source = project.placedTexts.find((t) => t.id === id)
  if (!source) return project
  textCount += 1
  const copy: PlacedText = {
    ...source,
    id: `t${Date.now().toString(36)}${textCount}`,
    x: source.x + 0.04,
    y: Math.min(source.y + 0.06, 0.9),
  }
  const style = project.textStyles[id]
  return {
    ...project,
    placedTexts: [...project.placedTexts, copy],
    texts: { ...project.texts, [copy.id]: project.texts[id] ?? "" },
    textStyles: style ? { ...project.textStyles, [copy.id]: style } : project.textStyles,
  }
}

/** Copies a placed sticker, a little lower and to the right. */
export function duplicateSticker(project: Project, id: string): Project {
  const source = project.stickers.find((s) => s.id === id)
  if (!source) return project
  stickerCount += 1
  const copy: PlacedSticker = {
    ...source,
    id: `s${Date.now().toString(36)}${stickerCount}`,
    x: source.x + 0.05,
    y: Math.min(source.y + 0.05, 0.9),
  }
  return { ...project, stickers: [...project.stickers, copy] }
}

export function styleText(project: Project, id: string, change: TextStyleChoice): Project {
  return {
    ...project,
    textStyles: { ...project.textStyles, [id]: { ...project.textStyles[id], ...change } },
  }
}

/** Swaps the photos in two slots, for a long press on one photo then a tap on another. */
export function swapPhotos(photos: PhotoSource[], a: number, b: number): PhotoSource[] {
  if (a === b || !photos[a] || !photos[b]) return photos
  return photos.map((p, i) => (i === a ? photos[b] : i === b ? photos[a] : p))
}

/** Puts left-over photos into a collage by adding a slide or two for them. */
export function fitLeftovers(project: Project): Project {
  const left = leftoverPhotos(project)
  if (!project.collage || left.length === 0) return project
  if (project.collage.style === "grid") {
    return updateCollage(project, (c) => {
      const counts = [...c.counts]
      let rest = left.length
      while (rest > 0 && counts.length < 10) {
        const take = Math.min(rest, 4)
        counts.push(take)
        rest -= take
      }
      return { ...c, counts }
    })
  }
  return project
}

export function exportSize(shape: SlideShape): { width: number; height: number } {
  return { width: EXPORT_WIDTH, height: Math.round(EXPORT_WIDTH * SLIDE_HEIGHT[shape]) }
}

/**
 * The photo lists a change works on: a collage is filled from the picked photos in order, so
 * swaps and replacements change that order; a template keeps its own list.
 */
function changePhotos(project: Project, change: (photos: PhotoSource[]) => PhotoSource[]): Project {
  if (!project.collage) return { ...project, photos: change(project.photos) }
  return refreshCollage({ ...project, picked: change(project.picked) })
}

export function swapSlots(project: Project, a: number, b: number): Project {
  return changePhotos(project, (photos) => swapPhotos(photos, a, b))
}

export function replaceSlot(project: Project, slot: number, photo: PhotoSource): Project {
  return changePhotos(project, (photos) => replacePhoto(photos, slot, photo))
}

export function shuffleProject(project: Project): Project {
  return changePhotos(project, shufflePhotos)
}

/**
 * Switches a collage to another style. Words the user typed into the old style's own text go,
 * as the new style has its own; their text boxes stay.
 */
export function restyleProject(project: Project, style: CollageStyle): Project {
  if (!project.collage || project.collage.style === style) return project
  const kept = new Set(project.placedTexts.map((t) => t.id))
  const texts = Object.fromEntries(Object.entries(project.texts).filter(([id]) => kept.has(id)))
  const textStyles = Object.fromEntries(
    Object.entries(project.textStyles).filter(([id]) => kept.has(id)),
  )
  return refreshCollage({
    ...project,
    texts,
    textStyles,
    collage: { ...newCollage(style, project.picked.length) },
  })
}
