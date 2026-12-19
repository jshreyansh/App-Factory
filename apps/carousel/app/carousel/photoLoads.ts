import type { Project } from "./project"
import type { PhotoElement, Template } from "./templates"

/**
 * Whether any part of a photo shows on a slide. The canvas runs across all slides, one slide
 * width per unit, so slide `index` covers x from `index` to `index + 1`. A tilted photo
 * reaches a little past its box, so it gets a wider margin.
 */
export function photoOnSlide(el: PhotoElement, index: number): boolean {
  const margin = el.rotate ? 0.25 : 0.02
  return el.x + el.w > index - margin && el.x < index + 1 + margin
}

/**
 * How many photos will load when these slides are drawn: the photos that show on each slide
 * and have a picture in them. Used to wait for loading before capturing slides.
 */
export function photoLoadsOn(template: Template, project: Project, slides: number[]): number {
  let count = 0
  for (const index of slides) {
    for (const el of template.elements) {
      if (el.type === "photo" && project.photos[el.slot] && photoOnSlide(el, index)) count += 1
    }
  }
  return count
}
