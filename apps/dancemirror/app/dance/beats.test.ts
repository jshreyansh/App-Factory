import { analyzeBeats } from "./beats"
import { groove, speechLike, SR, whiteNoise } from "./beats.fixture"

/** Distance from `t` to the nearest beat of a grid starting at `offset` with spacing `period`. */
function gridError(t: number, offset: number, period: number) {
  const k = Math.round((t - offset) / period)
  return Math.abs(t - (offset + k * period))
}

describe("beat detection", () => {
  for (const bpm of [80, 90, 100, 110, 120, 128, 140, 150, 160]) {
    it(`finds ${bpm} BPM and puts beats on the groove`, () => {
      const r = analyzeBeats(groove({ bpm, offset: 0.37 }), SR)
      expect(r.detected).toBe(true)
      if (!r.detected) return
      expect(Math.abs(r.bpm - bpm) / bpm).toBeLessThan(0.02)
      for (const b of r.beats.slice(0, 20)) {
        expect(gridError(b, 0.37, 60 / bpm)).toBeLessThan(0.05)
      }
    })
  }

  it("finds the beat in soft music without drums", () => {
    const r = analyzeBeats(groove({ bpm: 100, drums: false }), SR)
    expect(r.detected).toBe(true)
    if (r.detected) expect(Math.abs(r.bpm - 100)).toBeLessThan(2)
  })

  it("reports no beat for silence, noise and speech-like audio", () => {
    expect(analyzeBeats(new Float32Array(30 * SR), SR)).toMatchObject({
      detected: false,
      reason: "silent",
    })
    expect(analyzeBeats(whiteNoise(30), SR).detected).toBe(false)
    expect(analyzeBeats(speechLike(30), SR).detected).toBe(false)
  })

  it("reports no beat for clips shorter than 6 seconds", () => {
    expect(analyzeBeats(groove({ bpm: 120, seconds: 4 }), SR)).toMatchObject({
      detected: false,
      reason: "too_short",
    })
  })

  it("keeps every beat inside the clip", () => {
    const r = analyzeBeats(groove({ bpm: 120 }), SR)
    if (r.detected) {
      expect(r.beats[0]).toBeGreaterThanOrEqual(0)
      expect(r.beats[r.beats.length - 1]).toBeLessThan(30)
    }
  })
})
