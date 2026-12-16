import {
  addSticker,
  exportSize,
  fillSlots,
  newProject,
  removeSticker,
  replacePhoto,
  setSlideCount,
  shufflePhotos,
  withPicked,
} from "./project"
import { getTemplate, photoSlots, RECAP_ID, templates } from "./templates"

const a = { uri: "a" }
const b = { uri: "b" }
const c = { uri: "c" }

describe("carousel project", () => {
  it("repeats picked photos so every slot has one", () => {
    expect(fillSlots([a, b], 5)).toEqual([a, b, a, b, a])
    expect(fillSlots([], 3)).toEqual([])
  })

  it("shuffles by moving each photo one slot along", () => {
    expect(shufflePhotos([a, b, c])).toEqual([c, a, b])
  })

  it("replaces one slot", () => {
    expect(replacePhoto([a, b], 1, c)).toEqual([a, c])
  })

  it("exports 1080 px wide slides", () => {
    expect(exportSize("4:5")).toEqual({ width: 1080, height: 1350 })
    expect(exportSize("3:4")).toEqual({ width: 1080, height: 1440 })
    expect(exportSize("1:1")).toEqual({ width: 1080, height: 1080 })
  })

  it("starts a project with default text and a photo in every slot", () => {
    const t = templates.find((x) => x.id === "editorial")!
    const p = newProject(t, [a])
    expect(p.photos).toHaveLength(photoSlots(t))
    expect(p.texts.title).toBe("Weekend\nin the hills")
  })
})

describe("editing a project", () => {
  const t = getTemplate("polaroid")

  it("adds slides with more photo slots and keeps the photos in place", () => {
    const p = withPicked(newProject(t, []), [a, b, c])
    const swapped = { ...p, photos: replacePhoto(p.photos, 0, b) }
    const longer = setSlideCount(swapped, 6)
    expect(longer.slides).toBe(6)
    expect(longer.photos.length).toBeGreaterThan(p.photos.length)
    expect(longer.photos[0]).toBe(b)
    expect(setSlideCount(longer, 3).photos).toHaveLength(photoSlots(t))
  })

  it("keeps the slide count between the template's own and 10", () => {
    const p = newProject(t, [a])
    expect(setSlideCount(p, 1).slides).toBe(3)
    expect(setSlideCount(p, 40).slides).toBe(10)
  })

  it("places stickers on the slide in view and removes them", () => {
    const p = addSticker(newProject(t, [a]), "heart", 1)
    expect(p.stickers).toHaveLength(1)
    expect(p.stickers[0].x).toBeGreaterThan(1)
    expect(p.stickers[0].x).toBeLessThan(2)
    expect(removeSticker(p, p.stickers[0].id).stickers).toHaveLength(0)
  })
})

describe("templates", () => {
  it("has about 20 templates, mostly Pro, with unique ids", () => {
    expect(templates.length).toBeGreaterThanOrEqual(20)
    expect(templates.filter((t) => t.pro).length).toBeGreaterThan(templates.length / 2)
    expect(new Set(templates.map((t) => t.id)).size).toBe(templates.length)
  })

  it("has a free 2026 recap with a cover, twelve months and a closing photo", () => {
    const recap = getTemplate(RECAP_ID)
    expect(recap.pro).toBe(false)
    expect(recap.slides).toBe(5)
    expect(photoSlots(recap)).toBe(14)
  })

  it.each(templates.map((t) => [t.id, t] as const))(
    "%s uses every photo slot from 0 up and stays on its canvas",
    (_id, t) => {
      const slots = t.elements.flatMap((e) => (e.type === "photo" ? [e.slot] : []))
      expect(new Set(slots).size).toBe(photoSlots(t))
      for (const e of t.elements) {
        expect(e.x).toBeGreaterThanOrEqual(0)
        expect(e.x + e.w).toBeLessThanOrEqual(t.slides + 0.001)
      }
      expect(t.swatches.length).toBeGreaterThan(0)
    },
  )
})
