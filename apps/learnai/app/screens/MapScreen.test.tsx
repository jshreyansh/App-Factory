import { fireEvent, render, screen } from "@testing-library/react-native"

import { finishLevel, resetProgress } from "@/game/progress"

import { MapScreen } from "./MapScreen"

jest.mock("@/game/sound", () => ({ fx: jest.fn() }))
jest.mock("@/game/haptics", () => {
  const fn = () => Promise.resolve()
  return { haptic: { tick: fn, light: fn, right: fn, wrong: fn, press: fn, celebrate: fn } }
})
jest.mock("@app-factory/telemetry", () => ({ track: jest.fn() }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const navigate = jest.fn()
const show = () =>
  render(
    <MapScreen {...({ navigation: { navigate }, route: { key: "Home", name: "Home" } } as any)} />,
  )

beforeEach(() => {
  jest.useFakeTimers()
  resetProgress()
  navigate.mockClear()
})
afterEach(() => jest.useRealTimers())

describe("the path map", () => {
  it("starts at level 1 and keeps the rest locked", () => {
    show()
    expect(screen.getByText("START")).toBeTruthy()
    fireEvent.press(screen.getByLabelText(/Level 2, The word wheel, locked/))
    expect(screen.getByText("Finish level 1 first")).toBeTruthy()
    expect(navigate).not.toHaveBeenCalled()
    fireEvent.press(screen.getByLabelText("Level 1, Be the autocomplete"))
    expect(navigate).toHaveBeenCalledWith("Level", { id: 1 })
  })

  it("opens the next level once the last one is done, and keeps the boss for last", () => {
    finishLevel(1, 3, 70)
    show()
    expect(screen.getByText("NEXT")).toBeTruthy()
    expect(screen.getByLabelText("Level 1, Be the autocomplete, 3 stars")).toBeTruthy()
    fireEvent.press(screen.getByLabelText("Level 2, The word wheel"))
    expect(navigate).toHaveBeenCalledWith("Level", { id: 2 })
    fireEvent.press(screen.getByLabelText(/Level 6/))
    expect(screen.getByText("Finish level 5 first")).toBeTruthy()
  })

  it("opens the boss once level 5 is done", () => {
    for (let i = 1; i <= 5; i++) finishLevel(i, 3, 70)
    show()
    fireEvent.press(screen.getByLabelText(/Level 6, Glitch’s word machine/))
    expect(navigate).toHaveBeenCalledWith("Level", { id: 6 })
  })
})

describe("the map's road link", () => {
  it("opens the road tab", () => {
    show()
    fireEvent.press(screen.getByLabelText("See your road to AI Native"))
    expect(navigate).toHaveBeenCalledWith("Road")
  })
})
