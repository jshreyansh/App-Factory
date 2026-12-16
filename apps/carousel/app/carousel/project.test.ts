import { exportSize, fillSlots, newProject, replacePhoto, shufflePhotos } from "./project"
import { photoSlots, templates } from "./templates"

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

describe("templates", () => {
  it("has 3 free templates and unique ids", () => {
    expect(templates.filter((t) => !t.pro)).toHaveLength(3)
    expect(new Set(templates.map((t) => t.id)).size).toBe(templates.length)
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
