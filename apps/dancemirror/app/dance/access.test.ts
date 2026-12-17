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
    expect(testerProAllowed(true, "appl_key", "9")).toBe(true)
  })
  it("is on in a listed TestFlight build with no RevenueCat key", () => {
    expect(testerProAllowed(false, "", "2")).toBe(true)
  })
  it("is off in a build that is not listed, even with no key", () => {
    expect(testerProAllowed(false, "", "3")).toBe(false)
    expect(testerProAllowed(false, "", null)).toBe(false)
  })
  it("is off once the RevenueCat key is in", () => {
    expect(testerProAllowed(false, "appl_key", "2")).toBe(false)
  })
  it("follows the native TestFlight check when the build has one", () => {
    expect(testerProAllowed(false, "appl_key", "3", true)).toBe(true)
    expect(testerProAllowed(false, "", "2", false)).toBe(false)
  })
})
