/**
 * Plays World 1's three levels from start to finish through the real screens, the way a
 * player would: tapping chips, bars, the dial, the cuts and the CONTINUE buttons.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { LEVELS } from "@/game/levels"
import { getProgress, resetProgress } from "@/game/progress"
import { chopText } from "@/game/stage/level3"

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

/** When a line waits to be read, a reader presses NEXT. Off for the test of the wait itself. */
let reader = true

/** Lets the talking and the spins play out: timers plus the promises waiting on them. */
async function run(ms = 1000) {
  for (let t = 0; t < ms; t += 50) {
    await act(async () => {
      jest.advanceTimersByTime(50)
    })
    if (reader) {
      const nx = screen.queryAllByLabelText("NEXT")
      if (nx.length) fireEvent.press(nx[nx.length - 1])
    }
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
  const shown = screen
    .queryAllByRole("button")
    .map(
      (b) => `${b.props.accessibilityLabel}${b.props.accessibilityState?.disabled ? " (off)" : ""}`,
    )
  throw new Error(`No live button: ${String(label)}. Buttons: ${shown.join(", ")}`)
}

/** Waits until this text shows. */
async function see(text: string | RegExp, max = 20000) {
  for (let t = 0; t < max && !screen.queryAllByText(text).length; t += 100) await run(100)
  expect(screen.getAllByText(text).length).toBeGreaterThan(0)
}

/** Teach it: taps the idea tiles in order, checks, and waits for the badge. */
async function teach(steps: string[]) {
  for (const t of steps) await go(t)
  await go("CHECK")
  await run(6000)
  await see("NEW BADGE")
  await go("CONTINUE")
}

/** The step still waits for a spin (its SPIN button is there). */
const spinning = () => screen.queryAllByLabelText(/^SPIN/).length > 0

/** Spins once the SPIN button is live; does nothing if the step ended and it went away. */
async function spin() {
  for (let t = 0; t < 20000 && spinning(); t += 100) {
    const live = screen
      .queryAllByLabelText(/^SPIN/)
      .filter((el) => el.props.accessibilityState?.disabled !== true)
    if (live.length) {
      fireEvent.press(live[live.length - 1])
      return
    }
    await run(100)
  }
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
  reader = true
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
    await go("suggestion cat")
    await run(7000)
    await see("Aww! What is it like?")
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
    await go("soft")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // Be the machine: a short bar shakes, the longest writes.
    await go(/^dog, /)
    for (const w of [/^cat, /, /^is, /, /^soft, /, /^end, /]) tap(w)
    await run(4000)
    await go("AGAIN, FROM “I”")
    // The funny one, from "i".
    await go(/^love, /)
    for (const w of [/^my, /, /^cat, /, /^is, /, /^soft, /, /^end, /]) tap(w)
    await go("No")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // How did it pick?
    await go("It counted the words")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // Quick fire with Coach Tusk.
    await run(2000)
    for (const w of ["my", "dog", "my", "soft"]) await go(w)
    await run(3000)
    await see(/Not bad at all/)
    await go("CONTINUE")
    // Name it.
    await run(1500)
    await go("CONTINUE")
    // Teach it: build Mo's explanation in order.
    await teach([
      "It read lots of texts before",
      "It counted which word came next most",
      "Then it wrote the top word",
    ])
    // Try it today: type it yourself.
    await run(2000)
    fireEvent.changeText(screen.getByLabelText("Type a text"), "i love my ")
    await run(4000)
    await go("CONTINUE")
    await run(3000)
    await see("Level done!")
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
    await see(/Is it broken/)
    await go("FIND OUT")
    // Spin it 3 times.
    await run(3000)
    await see(/Not broken/)
    for (let i = 0; i < 3; i++) {
      await go("SPIN 3 TIMES")
      await run(3500)
    }
    await run(3000)
    await go("CONTINUE")
    // Make it boring: dial all the way cool, then hungry 3 in a row.
    await run(3000)
    temp("decrement", 10)
    for (let i = 0; i < 12 && !screen.queryByText(/Cool means safe/) && spinning(); i++) {
      await spin()
      await run(3500)
    }
    await run(3000)
    await see(/Cool means safe/)
    await go("CONTINUE")
    // Make it wild: dial hot, spin until a word it never read.
    await run(3000)
    temp("increment", 10)
    for (let i = 0; i < 40 && !screen.queryByText(/Hot means surprising/) && spinning(); i++) {
      await spin()
      await run(3500)
    }
    await run(3000)
    await see(/Hot means surprising/)
    await go("CONTINUE")
    // Glitch's trick: watch, then turn it down and spin.
    await run(16000)
    temp("decrement", 10)
    for (let i = 0; i < 12 && !screen.queryByText(/You got lucky/) && spinning(); i++) {
      await spin()
      await run(6000)
    }
    await run(3000)
    await see(/You got lucky/)
    await go("CONTINUE")
    // Cool or hot?
    await run(2000)
    for (const a of ["COOL", "HOT", "COOL", "HOT", "COOL", "HOT"]) {
      await go(a)
      await run(600)
    }
    await run(3000)
    await see(/All sorted/)
    await go("CONTINUE")
    // Name it.
    await run(1500)
    await go("CONTINUE")
    await teach([
      "It has a wheel of likely next words",
      "It spins the wheel for every word",
      "Hot spins pick rarer words, cool picks the top one",
    ])
    // Try it today.
    await run(3000)
    await go("CONTINUE")
    await run(3000)
    await see("Level done!")
    expect(getProgress().stars[2]).toBe(3)
  })

  it("level 3: the word chopper", async () => {
    play(3)
    await run(1000)
    await go("START")
    // Count the r's the old chatbot got wrong.
    await run(6000)
    await see(/Count them for me/)
    await run(5000)
    for (let i = 0; i < 3; i++) fireEvent.press(screen.getAllByLabelText("Letter r")[i])
    await go("SEE WHAT IT SEES")
    // Through its eyes: flip each piece into its number, then answer.
    await run(9000)
    for (const p of ["str", "aw", "berry"]) await go(`Piece ${p}`)
    await go("Can’t tell")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    // Chop it.
    for (const c of ["sun", "play", "rain", "rainbow"]) {
      await go(`Cut after ${c}`)
      await run(1200)
    }
    await go("CONTINUE")
    // One piece or chopped?
    await run(2000)
    for (const a of ["ONE PIECE", "CHOPPED", "ONE PIECE", "CHOPPED"]) {
      await go(a)
      await run(1500)
    }
    await go("CONTINUE")
    // Your name in pieces: two tries.
    await run(2000)
    fireEvent.changeText(screen.getByLabelText("Type a word to chop"), "sam")
    await run(300)
    fireEvent.changeText(screen.getByLabelText("Type a word to chop"), "alexandra")
    await go("CONTINUE")
    // Guess the pieces: three rounds.
    await run(2000)
    for (const [r, t] of ["I love my cat", "goldfish", "supercalifragilistic"].entries()) {
      const want = chopText(t).length
      const start = Math.min(3, want + 1)
      for (let i = start; i < want; i++) await go("More")
      for (let i = start; i > want; i--) await go("Fewer")
      await go("LOCK IN")
      await run(5000)
      if (r < 2) await go("NEXT ROUND")
    }
    await see(/of 9 stars/)
    await go("CONTINUE")
    // Glitch's trick: pick the ask that spells it out.
    await run(8000)
    await go("Spell banana one letter at a time, then write it backwards.")
    await go("CHECK")
    await run(500)
    await go("CONTINUE")
    await run(6000)
    await see(/spell the word out first/)
    await go("CONTINUE")
    // Name it.
    await run(1500)
    await go("CONTINUE")
    // Beat Glitch: sort the jobs.
    await run(3000)
    for (const a of ["TRICKY", "EASY", "EASY", "TRICKY", "EASY", "TRICKY"]) {
      await go(a)
      await run(800)
    }
    await run(3000)
    await see(/Glitch is gone/)
    await go("CONTINUE")
    await teach([
      "It chops words into pieces called tokens",
      "Each piece becomes a number",
      "So it never sees the single letters",
    ])
    // Try it today.
    await run(2000)
    await go("CONTINUE")
    await run(3000)
    await see("Level done!")
    expect(getProgress().stars[3]).toBe(3)
    await go("NEXT: LEVEL 4")
    if (LEVELS[4]) expect(replace).toHaveBeenCalledWith("Level", { id: 4 })
    else expect(goBack).toHaveBeenCalled()
  })
})

describe("one line at a time", () => {
  it("a second line waits for NEXT, and the play area waits with it", async () => {
    reader = false
    const { StageScreen } = require("@/game/stage/Stage")
    const { useScript } = require("@/game/stage/parts")
    const { Text } = require("react-native")
    function Two({ S }: { S: any }) {
      useScript(S, async () => {
        S.foot("CONTINUE", { disabled: true, task: "Tap the toy" })
        await S.talk("mo", "First.")
        await S.talk("bramble", "Second.")
        S.ready()
      })
      return <Text>toy</Text>
    }
    render(
      <StageScreen
        level={{ id: 9, title: "t", steps: [{ name: "Two", Comp: Two }] }}
        onLeave={jest.fn()}
        onLevel={jest.fn()}
      />,
    )
    await run(3000)
    await see("First.")
    // The second line waits: NEXT shows in place of the main button, and the task is gone.
    expect(screen.queryAllByText("Second.")).toHaveLength(0)
    expect(screen.getAllByLabelText("NEXT")).toHaveLength(1)
    await run(3000)
    expect(screen.queryAllByText("Second.")).toHaveLength(0)
    fireEvent.press(screen.getByLabelText("NEXT"))
    await run(2000)
    await see("Second.")
    expect(screen.queryAllByLabelText("NEXT")).toHaveLength(0)
    // The arrow shows the line before.
    fireEvent.press(screen.getByLabelText("Show the line before"))
    await see(/EARLIER/)
  })

  it("acting in the play area counts as reading the line", async () => {
    reader = false
    const { StageScreen } = require("@/game/stage/Stage")
    const { useScript } = require("@/game/stage/parts")
    const { Text } = require("react-native")
    function Two({ S }: { S: any }) {
      useScript(S, async () => {
        S.task("Tap the toy")
        await S.talk("mo", "First.")
        await S.talk("mo", "Second.")
      })
      return <Text>toy</Text>
    }
    render(
      <StageScreen
        level={{ id: 9, title: "t", steps: [{ name: "Two", Comp: Two }] }}
        onLeave={jest.fn()}
        onLevel={jest.fn()}
      />,
    )
    await run(400)
    // A touch while the first line types counts.
    fireEvent(screen.getByText("toy"), "touchStart")
    await run(3000)
    await see("Second.")
  })
})
