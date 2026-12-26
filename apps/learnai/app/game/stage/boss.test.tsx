/**
 * Plays the World 1 boss, Glitch's word machine, from start to finish through the stage screen,
 * the way a player would, including running out of hearts once and retrying the phase. When a
 * line waits to be read, the helper presses NEXT, like a reader would.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { getProgress, resetProgress } from "@/game/progress"
import { currentStage, rankOf } from "@/game/road"

import { HP, MAX_HP, STAGE_BOSS } from "./boss"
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

it("is shaped for the stage, and the health adds up", () => {
  expect(STAGE_BOSS.id).toBe(6)
  expect(STAGE_BOSS.steps).toHaveLength(11)
  // Three hits per phase, the reboot heals three, the final takes the last four.
  expect(HP.p1).toBe(MAX_HP)
  expect(HP.p1 - 3).toBe(HP.p2)
  expect(HP.p2 - 3).toBe(HP.p3)
  expect(HP.p3 - 3).toBe(HP.rb)
  expect(HP.rb + 3).toBe(HP.p4)
  expect(HP.p4 - 3).toBe(HP.p5)
  expect(HP.p5 - 3).toBe(HP.fin)
})

it("the boss plays through, with one lost-hearts retry", async () => {
  const onLeave = jest.fn()
  render(<StageScreen level={STAGE_BOSS} onLeave={onLeave} onLevel={jest.fn()} />)
  await run(1000)
  await go("FACE IT")
  // Power it up.
  await run(1500)
  await go("POWER ON")
  await see("BOSS")
  await go("FIGHT!")
  // Phase 1: miss three times, run out of hearts, and the phase starts again.
  await run(1500)
  for (let i = 0; i < 3; i++) {
    await go("pizza")
    await run(300)
    if (i < 2) await go("TRY AGAIN")
  }
  await see(/Out of hearts/)
  expect(screen.getByLabelText("0 hearts left")).toBeTruthy()
  await go("RETRY PHASE")
  expect(screen.getByLabelText("3 hearts left")).toBeTruthy()
  expect(screen.getByLabelText(`The machine has ${HP.p1} of ${MAX_HP} health`)).toBeTruthy()
  for (const a of ["soft", "hot", "soft"]) await go(a)
  await see(/trick\s+is broken/)
  expect(screen.getByLabelText(`The machine has ${HP.p2} of ${MAX_HP} health`)).toBeTruthy()
  await go("NEXT PHASE")
  // Phase 2: the heat dial.
  for (const a of ["LOW", "HIGH", "LOW"]) await go(a)
  await go("NEXT PHASE")
  // Phase 3: pieces.
  for (const a of ["berry", "Cut after sun", "Ask it to spell it letter by letter"]) await go(a)
  await go("NEXT PHASE")
  // Reboot: it heals, steals a heart, and one answer wins it back.
  for (
    let t = 0;
    t < 8000 && !screen.queryAllByLabelText("Your heart is in its cage").length;
    t += 100
  )
    await run(100)
  expect(screen.getByLabelText("Your heart is in its cage")).toBeTruthy()
  expect(screen.getByLabelText("2 hearts left")).toBeTruthy()
  expect(screen.getByLabelText(`The machine has ${HP.p4} of ${MAX_HP} health`)).toBeTruthy()
  await go("No. Its window starts empty")
  await run(500)
  expect(screen.getByLabelText("3 hearts left")).toBeTruthy()
  await go("PHASE 4")
  // Phase 4: the window.
  for (const a of ["Hi! I’m Sam", "Say your name again", "Start a fresh chat"]) await go(a)
  await go("NEXT PHASE")
  // Phase 5: books.
  for (const a of ["Moon notes", "Pirate tales", "Gran’s cookbook"]) await go(a)
  await go("NEXT PHASE")
  // Final overload: four fast rounds, the last needs two fixes at once.
  for (const a of ["pizza", "HIGH", "It sees pieces, not letters", "Say your rule again"])
    await go(a)
  await go("Pull the moon book")
  await see("K.O.!")
  expect(screen.getByLabelText(`The machine has 0 of ${MAX_HP} health`)).toBeTruthy()
  await go("FINISH IT")
  // Collapse.
  await go("Tap the machine")
  await go("CLAIM YOUR RANK")
  // World 1 complete.
  await see("You understand AI!")
  await see("World 2 unlocked")
  expect(getProgress().stars[6]).toBeGreaterThan(0)
  expect(currentStage(getProgress())).toBe(2)
  expect(rankOf(getProgress())).toBe("Prompter")
  await go("BACK TO THE MAP")
  expect(onLeave).toHaveBeenCalled()
})
