/**
 * Plays World 1's three levels from start to finish through the real screens, the way a
 * player would: tapping chips, bars, the dial, the cuts and the CONTINUE buttons.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { getProgress, resetProgress } from "@/game/progress"

import { LevelScreen } from "./LevelScreen"

jest.mock("@/game/sound", () => ({
  initSound: jest.fn(),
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
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const goBack = jest.fn()

function play(id: number) {
  const props = {
    navigation: { goBack, navigate: jest.fn() },
    route: { key: "Level", name: "Level", params: { id } },
  } as any
  render(<LevelScreen {...props} />)
}

/** Presses the last element with this accessibility label (the sheet sits last). */
function tap(label: string | RegExp) {
  const all = screen.getAllByLabelText(label)
  fireEvent.press(all[all.length - 1])
}

function wait(ms = 400) {
  act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function dial(action: "increment" | "decrement", times: number) {
  const el = screen.getByLabelText("Creativity dial")
  for (let i = 0; i < times; i++) {
    fireEvent(el, "accessibilityAction", { nativeEvent: { actionName: action } })
  }
}

beforeEach(() => {
  jest.useFakeTimers()
  resetProgress()
  goBack.mockClear()
})
afterEach(() => {
  jest.useRealTimers()
})

describe("World 1 plays through", () => {
  it("level 1: be the autocomplete", () => {
    play(1)
    tap("pizza")
    tap("CONTINUE")
    tap("my")
    tap("is")
    tap("CONTINUE")
    tap("soft")
    tap("CONTINUE")
    // Be the machine: a wrong bar only shakes, the tallest one writes.
    tap("see")
    for (const w of ["love", "my", "cat", "is", "soft", "(end)"]) tap(w)
    wait()
    expect(screen.getByText(/You wrote “i love my cat is soft”/)).toBeTruthy()
    tap("CONTINUE")
    tap("NO, IT COUNTED WORDS")
    tap("CONTINUE")
    tap("soft")
    tap("CONTINUE")
    tap("GOT IT")
    expect(screen.getByText("Level complete!")).toBeTruthy()
    expect(getProgress().stars[1]).toBe(3)
    expect(getProgress().sparks).toBe(50)
    tap("CONTINUE")
    expect(goBack).toHaveBeenCalled()
  })

  it("level 2: the creativity dial", () => {
    play(2)
    tap("OFTEN DIFFERENT")
    tap("CONTINUE")
    for (let i = 0; i < 3; i++) tap("WRITE")
    tap("CONTINUE")
    // Lock it in: all the way to safe, then the same sentence 3 times.
    dial("decrement", 8)
    for (let i = 0; i < 3; i++) tap("WRITE")
    wait()
    expect(screen.getByText(/Same words every time/)).toBeTruthy()
    tap("CONTINUE")
    // Write something new: turn it up and write until a new sentence comes.
    dial("increment", 9)
    for (let i = 0; i < 40 && !screen.queryByText(/is new\./); i++) {
      tap("WRITE")
      wait()
    }
    expect(screen.getByText(/is new\./)).toBeTruthy()
    tap("CONTINUE")
    tap("SURPRISING")
    tap("SAFE")
    expect(screen.getByText(/Facts like a low one/)).toBeTruthy()
    tap("CONTINUE")
    tap("GOT IT")
    expect(screen.getByText("Level complete!")).toBeTruthy()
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
    expect(screen.getByText(/Nova’s note: you missed this one/)).toBeTruthy()
    tap("3")
    tap("CONTINUE")
    expect(screen.getByText("Level complete!")).toBeTruthy()
    expect(getProgress().stars[3]).toBe(2)
  })
})
