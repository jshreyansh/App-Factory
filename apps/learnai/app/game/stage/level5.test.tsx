import { BOOKS, cleanWord, countAfter, linesOf, STAGE_L5, topWord } from "./level5"

jest.mock("@/game/sound", () => ({
  initSound: jest.fn(),
  sfx: jest.fn(),
  good: jest.fn(),
  pent: jest.fn(),
  fx: jest.fn(),
  note: jest.fn(),
  fanfare: jest.fn(),
  preloadLevel: jest.fn(),
}))
jest.mock("@/game/haptics", () => {
  const fn = () => Promise.resolve()
  return { haptic: { tick: fn, light: fn, right: fn, wrong: fn, press: fn, celebrate: fn } }
})
jest.mock("@app-factory/telemetry", () => ({ track: jest.fn() }))
jest.mock("react-native-keyboard-controller", () =>
  require("react-native-keyboard-controller/jest"),
)
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const BEST = ["the", "best", "thing", "is"]
const say = (lines: string[]) => topWord(countAfter(lines, BEST))

describe("level 5 machine", () => {
  it("is shaped for the stage", () => {
    expect(STAGE_L5.id).toBe(5)
    expect(STAGE_L5.title).toBe("You are what you read")
    expect(STAGE_L5.steps).toHaveLength(12)
  })

  it("a chatbot says what its books say", () => {
    expect(say(linesOf(["pirates"]))).toBe("gold")
    expect(say(linesOf(["cooking"]))).toBe("soup")
  })

  it("ties and never-read words", () => {
    expect(topWord([])).toBeNull()
    expect(
      topWord([
        ["a", 2],
        ["b", 2],
      ]),
    ).toBe("TIE")
    expect(topWord([["END", 5]])).toBeNull()
    expect(
      say(["the best thing is pizza", "the best thing is pizza", "the best thing is gold"]),
    ).toBe("pizza")
  })

  it("every book has lines", () => {
    for (const b of Object.values(BOOKS)) expect(b.lines.length).toBeGreaterThan(0)
  })

  it("cleans the typed word", () => {
    expect(cleanWord("  Pizza!! ")).toBe("pizza")
    expect(cleanWord("abcdefghijklmnop")).toBe("abcdefghij")
  })
})
