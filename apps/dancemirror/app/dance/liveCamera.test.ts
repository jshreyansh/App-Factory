import { boneBandsFromLimbs } from "./exportVideo"
import { framingHint, framingHintText } from "./LiveCamera"
import { hasMirrorCamera, liveScoreReady } from "../../modules/mirror-studio"

function body(seen: (i: number) => boolean): number[] {
  const f: number[] = []
  for (let i = 0; i < 19; i++) f.push(0.5, i / 19, seen(i) ? 0.9 : 0)
  return f
}

describe("framing hints", () => {
  it("says nothing when the whole body is in a bright frame", () => {
    expect(
      framingHint(
        body(() => true),
        0.5,
      ),
    ).toBeNull()
  })
  it("asks for light first", () => {
    expect(
      framingHint(
        body(() => true),
        0.05,
      ),
    ).toBe("low-light")
  })
  it("asks the dancer in when no one is seen", () => {
    expect(framingHint([], 0.5)).toBe("no-one")
  })
  it("asks the dancer back when the feet are cut off", () => {
    expect(
      framingHint(
        body((i) => i < 17),
        0.5,
      ),
    ).toBe("step-back")
    expect(framingHintText("step-back")).toMatch(/whole body/)
  })
})

describe("export colours", () => {
  it("spreads limb colours to every bone", () => {
    const out = boneBandsFromLimbs({
      names: ["leftArm", "rightLeg"],
      times: [0, 1],
      bands: ["21", "00"],
    })
    expect(out.bands).toHaveLength(16)
    expect(out.bands[2]).toBe("21") // left upper arm
    expect(out.bands[3]).toBe("21") // left forearm
    expect(out.bands[11]).toBe("00") // right thigh
    expect(out.bands[0]).toBe("--") // shoulders have no colour
  })
})

describe("live camera on older builds", () => {
  it("stays off without the native camera", () => {
    expect(hasMirrorCamera).toBe(false)
    expect(liveScoreReady()).toBe(false)
  })
})
