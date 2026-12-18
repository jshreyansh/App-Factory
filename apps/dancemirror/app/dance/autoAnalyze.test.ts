import { defaultAnalyzeRate, mergeLateMarks, shouldAutoAnalyze } from "./stepAnalysis"

jest.mock("./analyze", () => ({}))
jest.mock("./skeleton", () => ({}))

describe("automatic Analyze steps", () => {
  it("starts by itself only when the phone should finish in about 8 seconds", () => {
    expect(shouldAutoAnalyze(35, 0.12)).toBe(true) // 4.2 s on a new phone
    expect(shouldAutoAnalyze(35, 0.3)).toBe(false) // 10.5 s on an old one
    expect(shouldAutoAnalyze(90, 0.12)).toBe(false)
    expect(shouldAutoAnalyze(0, 0.12)).toBe(false)
  })

  it("guesses newer phones are faster until this one has been timed", () => {
    expect(defaultAnalyzeRate(2024)).toBeLessThan(defaultAnalyzeRate(2020))
    expect(defaultAnalyzeRate(2020)).toBeLessThan(defaultAnalyzeRate(2017))
    expect(defaultAnalyzeRate(null)).toBeGreaterThan(0)
  })

  it("keeps marks added while it ran, over analyzed cuts close to them", () => {
    const merged = mergeLateMarks([2, 4, 6], [4.2, 9], 12)
    expect(merged).toContain(4.2)
    expect(merged).toContain(9)
    expect(merged).not.toContain(4)
    expect(merged).toEqual(expect.arrayContaining([2, 6]))
  })
})
