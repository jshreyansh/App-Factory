import { applyFrame, buildLayout, expandTemplate, MAX_SLIDES } from "./layout"
import { getTemplate, photoSlots, templates, textElements } from "./templates"

describe("expandTemplate", () => {
  it.each(templates.map((t) => [t.id, t] as const))(
    "%s stretches to 10 slides with nothing past the last edge",
    (_id, t) => {
      const long = expandTemplate(t, MAX_SLIDES)
      expect(long.slides).toBe(Math.max(t.slides, MAX_SLIDES))
      for (const e of long.elements) {
        expect(e.x + e.w).toBeLessThanOrEqual(long.slides + 0.001)
      }
      // Text appears once, however long the post.
      expect(textElements(long)).toHaveLength(textElements(t).length)
      // Every slot from 0 up is used, so the picked photos fill them in turn.
      const slots = long.elements.flatMap((e) => (e.type === "photo" ? [e.slot] : []))
      expect(new Set(slots).size).toBe(photoSlots(long))
    },
  )

  it("fills a panorama's extra slide with a photo of its own", () => {
    const long = expandTemplate(getTemplate("panorama"), 4)
    const photos = long.elements.filter((e) => e.type === "photo")
    expect(photos).toHaveLength(2)
    expect(photos[1]).toMatchObject({ x: 3, w: 1, slot: 1 })
  })

  it("leaves a template as it is at its own slide count", () => {
    const t = getTemplate("editorial")
    expect(expandTemplate(t, 3)).toBe(t)
    expect(expandTemplate(t, 1)).toBe(t)
  })
})

describe("frames", () => {
  it("gives every photo the frame picked and keeps the original look by default", () => {
    const t = getTemplate("arches")
    expect(applyFrame(t, "original")).toBe(t)
    const framed = applyFrame(t, "polaroid")
    for (const e of framed.elements) {
      if (e.type === "photo") expect(e).toMatchObject({ arch: false, frame: { bottom: 0.1 } })
    }
  })

  it("insets a full-height photo so its border shows", () => {
    const photo = applyFrame(getTemplate("panorama"), "border").elements[0]
    expect(photo).toMatchObject({ y: 0.06, h: 0.86 })
  })
})

describe("buildLayout", () => {
  it("adds the user's stickers on top", () => {
    const layout = buildLayout({
      templateId: "polaroid",
      slides: 3,
      frame: "original",
      stickers: [{ id: "s1", kind: "bow", x: 1.2, y: 0.3, w: 0.2, rotate: 5 }],
    })
    expect(layout.elements[layout.elements.length - 1]).toMatchObject({
      type: "sticker",
      id: "s1",
      kind: "bow",
    })
  })
})
