import { canKeepAnotherSession, canSaveTake } from "./access"

describe("free tier", () => {
  it("keeps one session for free and asks for the unlock after that", () => {
    expect(canKeepAnotherSession(0, false)).toBe(true)
    expect(canKeepAnotherSession(1, false)).toBe(false)
    expect(canKeepAnotherSession(3, true)).toBe(true)
  })

  it("saves takes to Photos only when unlocked", () => {
    expect(canSaveTake(false)).toBe(false)
    expect(canSaveTake(true)).toBe(true)
  })
})
