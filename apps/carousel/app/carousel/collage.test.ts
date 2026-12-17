import {
  capacity,
  collageSlides,
  collageTemplate,
  GRID_LAYOUTS,
  gridPhotos,
  MAX_COLLAGE_SLIDES,
  MAX_PER_SLIDE,
  newCollage,
  panoramaWidths,
  photosUsed,
  restyle,
  setCollageSlides,
  setSlideLayout,
  setSlidePhotos,
  spreadPhotos,
  type CollageStyle,
} from "./collage"
import { photoSlots, type PhotoElement } from "./templates"

const STYLES: CollageStyle[] = ["grid", "panorama", "torn", "film", "editorial"]
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

describe("grid layouts", () => {
  it.each(Object.entries(GRID_LAYOUTS))("every %s-photo grid covers the box once", (n, layouts) => {
    for (const layout of layouts) {
      expect(layout.cells).toHaveLength(Number(n))
      const area = sum(layout.cells.map((c) => c.w * c.h))
      expect(area).toBeCloseTo(1, 5)
      for (const c of layout.cells) {
        expect(c.x).toBeGreaterThanOrEqual(-1e-9)
        expect(c.y).toBeGreaterThanOrEqual(-1e-9)
        expect(c.x + c.w).toBeLessThanOrEqual(1 + 1e-9)
        expect(c.y + c.h).toBeLessThanOrEqual(1 + 1e-9)
      }
    }
  })

  it("puts spacing only between photos and padding round the edge", () => {
    const [a, b] = gridPhotos(GRID_LAYOUTS[2][0], 0, 0, { spacing: 20, padding: 40, radius: 0 }, 1)
    expect(a.x).toBeCloseTo(40 / 1080)
    expect(b.x - (a.x + a.w)).toBeCloseTo(20 / 1080)
    expect(b.x + b.w).toBeCloseTo(1 - 40 / 1080)
  })
})

describe("spreading photos", () => {
  it.each([1, 2, 5, 7, 12, 22, 40, 55, 80])("keeps every photo it can for %i", (n) => {
    const counts = spreadPhotos(n)
    expect(sum(counts)).toBe(Math.min(n, capacity("grid")))
    expect(counts.length).toBeLessThanOrEqual(MAX_COLLAGE_SLIDES)
    expect(Math.max(...counts)).toBeLessThanOrEqual(MAX_PER_SLIDE)
  })

  it("opens on a single cover photo", () => {
    expect(spreadPhotos(10)[0]).toBe(1)
  })

  it("respreads over the slides asked for", () => {
    expect(spreadPhotos(13, 3)).toHaveLength(3)
    expect(sum(spreadPhotos(13, 3))).toBe(13)
  })
})

describe("collage templates", () => {
  it.each(STYLES)("%s has a photo slot for each photo it shows", (style) => {
    for (const n of [1, 2, 3, 7, 22]) {
      const spec = newCollage(style, n)
      const template = collageTemplate(spec, n, 1.25)
      expect(template.slides).toBe(collageSlides(spec, n))
      expect(template.slides).toBeLessThanOrEqual(MAX_COLLAGE_SLIDES)
      expect(photoSlots(template)).toBe(photosUsed(spec, n))
    }
  })

  it.each(STYLES)("%s keeps every photo inside the canvas", (style) => {
    const spec = newCollage(style, 9)
    const template = collageTemplate(spec, 9, 1.25)
    const photos = template.elements.filter((e): e is PhotoElement => e.type === "photo")
    for (const p of photos) {
      expect(p.x).toBeGreaterThanOrEqual(-0.001)
      expect(p.x + p.w).toBeLessThanOrEqual(template.slides + 0.001)
      expect(p.w).toBeGreaterThan(0)
      expect(p.h).toBeGreaterThan(0)
    }
  })

  it("leaves photos over for the styles that run out of room", () => {
    const spec = newCollage("film", 40)
    expect(photosUsed(spec, 40)).toBe(capacity("film"))
  })

  it("makes a seamless strip exactly as wide as its slides", () => {
    expect(sum(panoramaWidths(4, 5))).toBeCloseTo(4)
  })

  it("adds a torn edge between each pair of photos", () => {
    const template = collageTemplate(newCollage("torn", 5), 5, 1.25)
    const tears = template.elements.filter((e) => e.type === "shape" && e.tear !== undefined)
    expect(tears).toHaveLength(photoSlots(template) - 1)
  })
})

describe("changing a grid", () => {
  it("changes one slide's photos and resets its layout", () => {
    const spec = setSlideLayout(newCollage("grid", 10), 1, "3-top")
    const next = setSlidePhotos(spec, 1, 4)
    expect(next.counts[1]).toBe(4)
    expect(next.layouts[1]).toBe(GRID_LAYOUTS[4][0].id)
  })

  it("falls back to the default layout for a wrong-sized id", () => {
    const spec = setSlideLayout(newCollage("grid", 4), 1, "6-grid")
    expect(() => collageTemplate(spec, 4, 1.25)).not.toThrow()
  })

  it("changes the slide count of a grid only", () => {
    expect(setCollageSlides(newCollage("grid", 12), 12, 6).counts).toHaveLength(6)
    const film = newCollage("film", 12)
    expect(setCollageSlides(film, 12, 6)).toBe(film)
  })

  it("restyles to the new style's defaults", () => {
    const spec = restyle(newCollage("grid", 8), "editorial", 8)
    expect(spec.style).toBe("editorial")
    expect(spec.adjust.padding).toBeGreaterThan(0)
  })
})
