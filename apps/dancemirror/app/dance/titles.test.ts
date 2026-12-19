import { defaultTitle, displayTitle, looksLikeFileName } from "./sessions"

jest.mock("expo-file-system", () => ({
  Paths: { document: "/mock-doc" },
  Directory: jest.fn(),
  File: jest.fn(),
}))

describe("session titles", () => {
  it("spots names a phone gives a file", () => {
    for (const raw of [
      "FWA_89CD7C52-6AFE-44D1-9E2B-1234567890AB",
      "16de2688cc6143bda719bb0e1",
      "IMG_4821",
      "RPReplay_Final1702",
      "20251217_184501",
      "",
    ]) {
      expect(looksLikeFileName(raw)).toBe(true)
    }
  })

  it("keeps names people wrote", () => {
    for (const ok of ["Calm Down", "Wedding sangeet", "Kpop chorus 2", "Naatu Naatu"]) {
      expect(looksLikeFileName(ok)).toBe(false)
    }
  })

  it("gives a dated name when the file name reads badly, and numbers repeats", () => {
    const now = new Date(2026, 11, 18).getTime()
    const first = defaultTitle("FWA_89CD7C52-6AFE.mov", "video", now, [])
    expect(first.startsWith("Dance · ")).toBe(true)
    expect(defaultTitle("IMG_1.mov", "video", now, [first])).toBe(`${first} (2)`)
    expect(defaultTitle("Calm Down.mp3", "audio", now, [])).toBe("Calm Down")
    expect(defaultTitle(undefined, "audio", now, []).startsWith("Song · ")).toBe(true)
  })

  it("shows a dated name for older sessions saved under a file name", () => {
    const createdAt = new Date(2026, 11, 17).getTime()
    expect(displayTitle({ title: "IMG_4821", createdAt, kind: "video" })).toMatch(/^Dance · /)
    expect(displayTitle({ title: "Salsa basics", createdAt, kind: "video" })).toBe("Salsa basics")
    expect(displayTitle({ title: "x", createdAt, isSample: true })).toBe("Sample dance")
  })
})

describe("displayTitles", () => {
  it("numbers two dances that would read the same", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { displayTitles } = require("./sessions")
    const day = new Date(2026, 11, 18, 9).getTime()
    const names = displayTitles([
      { id: "b", title: "IMG_2", createdAt: day + 1000, kind: "video" },
      { id: "a", title: "IMG_1", createdAt: day, kind: "video" },
    ])
    expect(names.b).toBe(`${names.a} (2)`)
  })
})
