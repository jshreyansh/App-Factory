import { orderForVibe } from "./vibes"

const list = ["panorama", "polaroid", "editorial", "film", "arches", "bigtype"].map((id) => ({
  id,
}))

describe("orderForVibe", () => {
  it("keeps the usual order with no vibe", () => {
    expect(orderForVibe(list, null).map((t) => t.id)).toEqual(list.map((t) => t.id))
  })

  it("brings a vibe's picks first, in its order", () => {
    expect(orderForVibe(list, "creator").map((t) => t.id)).toEqual([
      "bigtype",
      "editorial",
      "panorama",
      "polaroid",
      "film",
      "arches",
    ])
  })
})
