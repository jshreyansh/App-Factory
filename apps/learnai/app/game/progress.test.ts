import { finishLevel, getProgress, liveStreak, resetProgress } from "./progress"

describe("progress", () => {
  beforeEach(() => resetProgress())

  it("keeps the best stars and adds sparks", () => {
    finishLevel(1, 2, 50, "2026-12-24")
    finishLevel(1, 1, 30, "2026-12-24")
    expect(getProgress().stars[1]).toBe(2)
    expect(getProgress().sparks).toBe(80)
  })

  it("counts a streak across days and resets after a missed day", () => {
    expect(finishLevel(1, 3, 10, "2026-12-24")).toBe(1)
    expect(finishLevel(2, 3, 10, "2026-12-24")).toBe(1)
    expect(finishLevel(3, 3, 10, "2026-12-25")).toBe(2)
    expect(liveStreak(getProgress(), "2026-12-26")).toBe(2)
    expect(liveStreak(getProgress(), "2026-12-27")).toBe(0)
    expect(finishLevel(1, 3, 10, "2026-12-28")).toBe(1)
  })

  it("handles a month change", () => {
    finishLevel(1, 3, 10, "2026-12-31")
    expect(finishLevel(2, 3, 10, "2027-01-01")).toBe(2)
  })
})
