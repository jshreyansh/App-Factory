import { initSound, releaseSounds, sfx } from "./sound"

const made: { remove: jest.Mock }[] = []
jest.mock("expo-audio", () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn(() => {
    const p = { seekTo: jest.fn(), play: jest.fn(), remove: jest.fn() }
    made.push(p)
    return p
  }),
}))

describe("sound players", () => {
  it("frees every player before a restart, and loads again on next use", () => {
    initSound()
    expect(made.length).toBeGreaterThan(0)
    const before = made.length
    releaseSounds()
    for (const p of made) expect(p.remove).toHaveBeenCalledTimes(1)
    sfx("tap")
    expect(made.length).toBe(before + 1)
  })
})
