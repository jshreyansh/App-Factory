import { fireEvent, render, screen } from "@testing-library/react-native"

import { finishLevel, resetProgress } from "@/game/progress"

import { ProfileScreen } from "./ProfileScreen"
import { RoadScreen } from "./RoadScreen"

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
const props = (name: string) => ({ navigation: { navigate }, route: { key: name, name } }) as any

beforeEach(() => {
  resetProgress()
  navigate.mockClear()
})

describe("the road to AI Native", () => {
  it("shows every world, the big steps and the goal, with you on World 1", () => {
    render(<RoadScreen {...props("Road")} />)
    expect(screen.getByText("YOU ARE HERE")).toBeTruthy()
    expect(
      screen.getByLabelText(/World 1, Inside the machine, rank Curious, you are here/),
    ).toBeTruthy()
    expect(screen.getByLabelText(/World 6, Build a helper, rank Builder, locked/)).toBeTruthy()
    expect(screen.getByText("YOU UNDERSTAND AI")).toBeTruthy()
    expect(screen.getByText("YOU’RE PROFICIENT")).toBeTruthy()
    expect(screen.getByText("YOU’RE BUILDING")).toBeTruthy()
    expect(screen.getByText("THE GOAL")).toBeTruthy()
    expect(screen.getByText("0 of 36 levels")).toBeTruthy()
    fireEvent.press(screen.getByLabelText(/World 1, Inside the machine/))
    expect(navigate).toHaveBeenCalledWith("Learn")
  })

  it("counts levels as you finish them", () => {
    finishLevel(1, 3, 70)
    finishLevel(2, 2, 50)
    render(<RoadScreen {...props("Road")} />)
    expect(screen.getByText("2 of 36 levels")).toBeTruthy()
    expect(screen.getByText("2/6")).toBeTruthy()
  })
})

describe("the profile", () => {
  it("starts as Curious with nothing learned yet", () => {
    render(<ProfileScreen {...props("Profile")} />)
    expect(screen.getByText("Curious")).toBeTruthy()
    expect(screen.getByText("RANK 1 OF 7")).toBeTruthy()
    expect(screen.getByText("Finish World 1 to become a Prompter.")).toBeTruthy()
    fireEvent.press(screen.getByLabelText("Play level 1"))
    expect(navigate).toHaveBeenCalledWith("Learn")
  })

  it("lists what you learned in each finished level", () => {
    finishLevel(1, 3, 70)
    render(<ProfileScreen {...props("Profile")} />)
    expect(
      screen.getByText("A chatbot writes by guessing the next word from what it has read."),
    ).toBeTruthy()
    expect(screen.getByLabelText("3 stars")).toBeTruthy()
    expect(screen.getByLabelText("70 sparks")).toBeTruthy()
    expect(screen.getByLabelText("1 level done")).toBeTruthy()
  })
})
