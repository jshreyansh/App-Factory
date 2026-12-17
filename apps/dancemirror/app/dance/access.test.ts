import { canKeepAnotherSession, canSaveTake, testerProAllowed } from "./access"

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

describe("testerProAllowed", () => {
  it("is on in dev builds", () => {
    expect(testerProAllowed(true, "appl_key")).toBe(true)
  })
  it("is on in a release build with no RevenueCat key", () => {
    expect(testerProAllowed(false, "")).toBe(true)
  })
  it("is off in a store build that has the RevenueCat key", () => {
    expect(testerProAllowed(false, "appl_key")).toBe(false)
  })
})
