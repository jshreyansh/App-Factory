/**
 * Plays level 4, "Look back further", from start to finish through the stage screen, the way a
 * player would. When a line waits to be read, the helper presses NEXT, like a reader would.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { getProgress, resetProgress } from "@/game/progress"

import { chopText, chopWord } from "./level3"
import { STAGE_L4 } from "./level4"
import { StageScreen } from "./Stage"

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

const realError = console.error
jest.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes("not wrapped in act")) return
  realError(...args)
})
jest.setTimeout(90000)

const live = (label: string | RegExp) =>
  screen.queryAllByLabelText(label).filter((el) => el.props.accessibilityState?.disabled !== true)

/** Lets the talking play out; presses NEXT whenever a line waits to be read. */
async function run(ms = 1000) {
  for (let t = 0; t < ms; t += 50) {
    await act(async () => {
      jest.advanceTimersByTime(50)
    })
    const nx = live(/^NEXT$/)
    if (nx.length) fireEvent.press(nx[nx.length - 1])
  }
}
async function go(label: string | RegExp, max = 20000) {
  for (let t = 0; t < max; t += 100) {
    const l = live(label)
    if (l.length) {
      fireEvent.press(l[l.length - 1])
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
async function see(text: string | RegExp, max = 20000) {
  for (let t = 0; t < max && !screen.queryAllByText(text).length; t += 100) await run(100)
  expect(screen.getAllByText(text).length).toBeGreaterThan(0)
}

beforeEach(() => {
  jest.useFakeTimers()
  resetProgress()
})
afterEach(() => {
  jest.useRealTimers()
})

it("level 4: look back further plays through", async () => {
  const onLevel = jest.fn()
  render(<StageScreen level={STAGE_L4} onLeave={jest.fn()} onLevel={onLevel} />)
  await run(1000)
  await go("START")
  // Tell it your name, send the drills, ask its name.
  await run(2000)
  fireEvent.changeText(screen.getByLabelText("Type your name"), "sam")
  await go("Send")
  for (let i = 1; i <= 4; i++) {
    await go(`Send Tusk’s drill ${i} of 4`)
    await run(1200)
  }
  await go("Ask: What’s my name?")
  await see(/It forgot you/)
  await go("SEE WHY")
  // Its window: four messages push the name out.
  await run(2000)
  for (let i = 0; i < 4; i++) {
    await go("Show the next message")
    await run(400)
  }
  await go("Out of view")
  await go("CHECK")
  await run(500)
  await go("CONTINUE")
  // Look back further.
  await run(2000)
  await go("Remember 2 words")
  await go("Remember 3 words")
  await see(/It looked further back/)
  await go("CONTINUE")
  // Window watch: the right word every round, then the twist in pieces.
  await run(2000)
  const pre = chopText("my name is").length
  const nm = chopWord("Sam")
  const twist = nm.length >= 2 ? pre + 1 : pre + nm.length
  const picks = [
    /^Word 6: my$/,
    /^Word 6: today$/,
    /^Word 7: now$/,
    new RegExp(`^Piece ${twist + 1}:`),
  ]
  for (const [i, p] of picks.entries()) {
    await go(p)
    await go("LOCK IN")
    await run(4000)
    if (i < 3) await go(i === 2 ? "TWIST ROUND" : "NEXT ROUND")
  }
  await see(/12 of 12 stars/)
  await go("CONTINUE")
  // Glitch's trick: a wrong tap, then the rule.
  await run(9000)
  await go("Send again: What’s 2 + 2?")
  await run(500)
  await go("Send again: Always call me Captain Mo.")
  await see(/Say the important thing again/)
  await go("CONTINUE")
  // Name it.
  await run(1500)
  await go("CONTINUE")
  // Fresh start: one junk pick first, then the three facts.
  await run(2000)
  for (const t of ["lol ok", "Mo turns 9", "Pirate party"]) await go(t)
  await go("CHECK")
  await run(1500)
  await go("Party is Sat at 4")
  await go("CHECK")
  await see(/Fresh chat, important stuff first/)
  await go("CONTINUE")
  // Beat Glitch.
  await run(3000)
  for (const a of [
    "KEEP GOING",
    "FRESH CHAT",
    "KEEP GOING",
    "FRESH CHAT",
    "KEEP GOING",
    "FRESH CHAT",
  ]) {
    await go(a)
    await run(800)
  }
  await see(/Glitch is gone/)
  await go("CONTINUE")
  // Teach it.
  for (const t of [
    "It only sees a window of recent words",
    "New messages push old ones out",
    "So what you said first gets forgotten",
  ])
    await go(t)
  await go("CHECK")
  await run(6000)
  await see("NEW BADGE")
  await go("CONTINUE")
  // Try it today.
  await run(2000)
  await go("CONTINUE")
  await run(3000)
  await see("Level done!")
  await see("IT FORGOT SAM")
  expect(getProgress().stars[4]).toBeGreaterThan(0)
  await go("NEXT: LEVEL 5")
  expect(onLevel).toHaveBeenCalledWith(5)
})
