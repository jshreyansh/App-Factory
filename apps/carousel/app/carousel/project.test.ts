import {
  addSticker,
  addText,
  duplicatePlacedText,
  duplicateSticker,
  exportSize,
  fillSlots,
  fitLeftovers,
  leftoverPhotos,
  newCollageProject,
  newProject,
  projectLayout,
  removePlacedText,
  removeSticker,
  replacePhoto,
  setSlideCount,
  shufflePhotos,
  styleText,
  swapSlots,
  withPicked,
} from "./project"
import { getTemplate, photoSlots, RECAP_ID, templates, textElements } from "./templates"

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

  it("duplicates a sticker a little lower and to the right", () => {
    const p = addSticker(newProject(t, [a]), "heart", 0)
    const s = p.stickers[0]
    const q = duplicateSticker(p, s.id)
    expect(q.stickers).toHaveLength(2)
    const copy = q.stickers[1]
    expect(copy.id).not.toBe(s.id)
    expect(copy.kind).toBe(s.kind)
    expect(copy.x).toBeCloseTo(s.x + 0.05)
    expect(duplicateSticker(p, "missing")).toBe(p)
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

describe("collage projects", () => {
  const pics = Array.from({ length: 9 }, (_, i) => ({ uri: `p${i}` }))

  it("fills a collage from the picked photos in order", () => {
    const p = newCollageProject("grid", pics)
    expect(p.photos.slice(0, 9)).toEqual(pics)
    expect(p.slides).toBe(projectLayout(p).slides)
  })

  it("swaps two photos in a collage by changing the picked order", () => {
    const p = swapSlots(newCollageProject("grid", pics), 0, 3)
    expect(p.photos[0]).toEqual(pics[3])
    expect(p.photos[3]).toEqual(pics[0])
  })

  it("counts the photos a style leaves over and fits them back in a grid", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ uri: `m${i}` }))
    expect(leftoverPhotos(newCollageProject("film", many))).toHaveLength(10)
    const grid = newCollageProject("grid", many)
    const tight = setSlideCount(grid, 3)
    expect(leftoverPhotos(tight).length).toBeGreaterThan(0)
    expect(leftoverPhotos(fitLeftovers(tight)).length).toBeLessThan(leftoverPhotos(tight).length)
  })

  it("respreads a grid when new photos are picked", () => {
    const p = withPicked(newCollageProject("grid", pics), pics.slice(0, 3))
    expect(p.collage?.counts.reduce((a, b) => a + b, 0)).toBe(3)
  })

  it("gives a new text box default words and removes it again", () => {
    const p = addText(newCollageProject("film", pics), 1)
    const id = p.placedTexts[0].id
    expect(p.texts[id]).toBe("your text")
    expect(textElements(projectLayout(p)).some((t) => t.id === id && t.placed)).toBe(true)
    const q = removePlacedText(styleText(p, id, { font: "caveat" }), id)
    expect(q.placedTexts).toEqual([])
    expect(q.textStyles[id]).toBeUndefined()
  })

  it("duplicates a text box with its words and style", () => {
    const p = addText(newCollageProject("film", pics), 0)
    const id = p.placedTexts[0].id
    const styled = styleText({ ...p, texts: { ...p.texts, [id]: "hello" } }, id, { font: "caveat" })
    const q = duplicatePlacedText(styled, id)
    expect(q.placedTexts).toHaveLength(2)
    const copy = q.placedTexts[1]
    expect(copy.id).not.toBe(id)
    expect(q.texts[copy.id]).toBe("hello")
    expect(q.textStyles[copy.id]?.font).toBe("caveat")
    expect(copy.y).toBeGreaterThan(styled.placedTexts[0].y)
  })

  it("draws a text's chosen font and size", () => {
    const p = styleText(newCollageProject("editorial", pics), "title", { font: "abril", scale: 2 })
    const title = textElements(projectLayout(p)).find((t) => t.id === "title")
    const plain = textElements(projectLayout(newCollageProject("editorial", pics))).find(
      (t) => t.id === "title",
    )
    expect(title?.font).toBe("abril")
    expect(title!.size).toBeCloseTo(plain!.size * 2)
  })
})
