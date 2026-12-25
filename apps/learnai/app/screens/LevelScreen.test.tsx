/**
 * Plays World 1's three levels from start to finish through the real screens, the way a
 * player would: tapping chips, bars, the dial, the cuts and the CONTINUE buttons.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { getProgress, resetProgress } from "@/game/progress"

import { LevelScreen } from "./LevelScreen"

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

const goBack = jest.fn()
const replace = jest.fn()

function play(id: number) {
  const props = {
    navigation: { goBack, replace, navigate: jest.fn() },
    route: { key: "Level", name: "Level", params: { id } },
  } as any
  render(<LevelScreen {...props} />)
}

/** Presses the last element with this accessibility label (the sheet sits last). */
function tap(label: string | RegExp) {
  const all = screen.getAllByLabelText(label)
  fireEvent.press(all[all.length - 1])
}

/** Lets the talking and the spins play out: timers plus the promises waiting on them. */
async function run(ms = 1000) {
  for (let t = 0; t < ms; t += 50) {
    await act(async () => {
      jest.advanceTimersByTime(50)
    })
  }
}

/** Waits until a live (not greyed out) button with this label shows, then presses it. */
async function go(label: string | RegExp, max = 20000) {
  for (let t = 0; t < max; t += 100) {
    const live = screen
      .queryAllByLabelText(label)
      .filter((el) => el.props.accessibilityState?.disabled !== true)
    if (live.length) {
      fireEvent.press(live[live.length - 1])
      return
    }
    await run(100)
  }
  throw new Error(`No live button: ${String(label)}`)
}

function temp(action: "increment" | "decrement", times: number) {
  const el = screen.getByLabelText("Temperature dial")
  for (let i = 0; i < times; i++) {
    fireEvent(el, "accessibilityAction", { nativeEvent: { actionName: action } })
  }
}

// The characters animate on their own timers; React's act() notes about them are noise here.
const realError = console.error
jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes("not wrapped in act")) return
  realError(...args)
})

jest.setTimeout(60000)

beforeEach(() => {
  jest.useFakeTimers()
  resetProgress()
  goBack.mockClear()
  replace.mockClear()
})
afterEach(() => {
  jest.useRealTimers()
})

describe("World 1 plays through", () => {
  it("level 1: be the autocomplete", async () => {
    play(1)
    await run(1000)
    await go("START")
    // Zara asks: pick the phone's middle guess.
    await run(3000)
    tap("suggestion cat")
    await run(7000)
    expect(screen.getByText("Aww! What is it like?")).toBeTruthy()
    await go("OPEN IT UP")
    // Its memory: the ten texts appear.
    await run(5000)
    await go("WHY CAT?")
    // Why cat?: tap every "my".
    await run(2000)
    for (let i = 0; i < 10 && screen.queryAllByLabelText(/^my, in /).length; i++) {
      fireEvent.press(screen.getAllByLabelText(/^my, in /)[0])
    }
    await run(6000)
    await go("CONTINUE")
    // Your guess.
    await run(2000)
    tap("soft")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // Be the machine: a short bar shakes, the longest writes.
    await run(2000)
    tap(/^dog, /)
    for (const w of [/^cat, /, /^is, /, /^soft, /, /^end, /]) tap(w)
    await run(4000)
    await go("AGAIN, FROM “I”")
    // The funny one, from "i".
    await run(2000)
    for (const w of [/^love, /, /^my, /, /^cat, /, /^is, /, /^soft, /, /^end, /]) tap(w)
    await run(4000)
    tap("No")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // How did it pick?
    await run(2000)
    tap("It counted the words")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // Quick fire with Coach Tusk.
    await run(2000)
    for (const w of ["my", "dog", "my", "soft"]) {
      tap(w)
      await run(1000)
    }
    await run(3000)
    expect(screen.getByText(/Not bad at all/)).toBeTruthy()
    await go("CONTINUE")
    // Name it.
    await run(1500)
    await go("CONTINUE")
    // Try it today: type it yourself.
    await run(2000)
    fireEvent.changeText(screen.getByLabelText("Type a text"), "i love my ")
    await run(4000)
    await go("CONTINUE")
    await run(3000)
    expect(screen.getByText("Level done!")).toBeTruthy()
    expect(getProgress().stars[1]).toBeGreaterThanOrEqual(2)
    await go("NEXT: LEVEL 2")
    expect(replace).toHaveBeenCalledWith("Level", { id: 2 })
  })

  it("level 2: the word wheel", async () => {
    play(2)
    await run(1000)
    await go("START")
    // Ask again, three more times.
    await run(8000)
    for (let i = 0; i < 3; i++) {
      await go("ASK AGAIN")
      await run(5000)
    }
    expect(screen.getByText(/Not broken/)).toBeTruthy()
    await go("CONTINUE")
    // Spin it 3 times.
    await run(3000)
    for (let i = 0; i < 3; i++) {
      await go("SPIN")
      await run(3500)
    }
    await run(3000)
    await go("CONTINUE")
    // Make it boring: dial all the way cool, then hungry 3 in a row.
    await run(3000)
    temp("decrement", 10)
    for (let i = 0; i < 12 && !screen.queryByText(/Cool means safe/); i++) {
      await go("SPIN")
      await run(3500)
    }
    await run(3000)
    expect(screen.getByText(/Cool means safe/)).toBeTruthy()
    await go("CONTINUE")
    // Make it wild: dial hot, spin until a word it never read.
    await run(3000)
    temp("increment", 10)
    for (let i = 0; i < 40 && !screen.queryByText(/Hot means surprising/); i++) {
      await go("SPIN")
      await run(3500)
    }
    await run(3000)
    expect(screen.getByText(/Hot means surprising/)).toBeTruthy()
    await go("CONTINUE")
    // Glitch's trick: watch, then turn it down and spin.
    await run(16000)
    temp("decrement", 10)
    for (let i = 0; i < 12 && !screen.queryByText(/keep it cool. Glitch/); i++) {
      await go("SPIN")
      await run(6000)
    }
    await run(3000)
    expect(screen.getByText(/keep it cool. Glitch/)).toBeTruthy()
    await go("CONTINUE")
    // Cool or hot?
    await run(2000)
    for (const a of ["COOL", "HOT", "COOL", "HOT", "COOL", "HOT"]) {
      tap(a)
      await run(600)
    }
    await run(3000)
    expect(screen.getByText(/All sorted/)).toBeTruthy()
    await go("CONTINUE")
    await run(1500)
    await go("CONTINUE")
    await run(3000)
    await go("CONTINUE")
    await run(3000)
    expect(screen.getByText("Level done!")).toBeTruthy()
    expect(getProgress().stars[2]).toBe(3)
  })

  it("level 3: it sees pieces", () => {
    play(3)
    tap("3")
    tap("CONTINUE")
    tap("str")
    tap("aw")
    tap("berry")
    tap("CONTINUE")
    tap("Cut before letter 3")
    tap("Cut before letter 8")
    tap("CHECK")
    expect(screen.getByText(/un \+ happi \+ ness/)).toBeTruthy()
    tap("CONTINUE")
    tap("4")
    tap("CONTINUE")
    tap("NO")
    tap("CONTINUE")
    tap("GOT IT")
    expect(screen.getByText("Level complete!")).toBeTruthy()
    expect(getProgress().stars[3]).toBe(3)
  })

  it("a missed step comes back once at the end", () => {
    play(3)
    tap("1")
    expect(screen.getByText(/Count again/)).toBeTruthy()
    tap("CONTINUE")
    tap("str")
    tap("aw")
    tap("berry")
    tap("CONTINUE")
    tap("Cut before letter 3")
    tap("Cut before letter 8")
    tap("CHECK")
    tap("CONTINUE")
    tap("4")
    tap("CONTINUE")
    tap("NO")
    tap("CONTINUE")
    tap("GOT IT")
    expect(screen.getByText(/Professor Bramble’s note: you missed this one/)).toBeTruthy()
    tap("3")
    tap("CONTINUE")
    expect(screen.getByText("Level complete!")).toBeTruthy()
    expect(getProgress().stars[3]).toBe(2)
  })
})
