import { fontInfo, FONT_KEYS, TEXT_FONTS } from "./fonts"
import { DEFAULT_LOOK, getLook, isProLook, LOOKS, lookLayers } from "./looks"

describe("looks", () => {
  it("has unique ids and some free looks in every group", () => {
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(LOOKS.length)
    for (const group of new Set(LOOKS.map((l) => l.group))) {
      expect(LOOKS.some((l) => l.group === group && !l.pro)).toBe(true)
    }
  })

  it("leaves the photo alone on Original", () => {
    expect(lookLayers(DEFAULT_LOOK)).toEqual([])
    expect(isProLook("original")).toBe(false)
  })

  it("scales the layers by the strength", () => {
    const full = lookLayers({ id: "warm", intensity: 1 })
    const half = lookLayers({ id: "warm", intensity: 0.5 })
    expect(half[0].opacity).toBeCloseTo(full[0].opacity / 2)
    expect(lookLayers({ id: "warm", intensity: 0 })).toEqual([])
  })

  it("falls back to Original for an unknown look", () => {
    expect(getLook("nope").id).toBe("original")
  })
})

describe("fonts", () => {
  it("keeps the three fonts the templates were drawn with", () => {
    expect(FONT_KEYS.slice(0, 2)).toEqual(["sans", "sansBold"])
    expect(TEXT_FONTS.serif.family).toBe("dmSerifDisplay")
  })

  it("falls back to the plain font for an unknown key", () => {
    expect(fontInfo("nope").family).toBe(TEXT_FONTS.sans.family)
  })
})
