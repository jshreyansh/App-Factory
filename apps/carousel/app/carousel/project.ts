import type { ImageSourcePropType } from "react-native"

import { photoSlots, textElements, type Template } from "./templates"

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
  }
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
