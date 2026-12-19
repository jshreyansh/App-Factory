import { act, render } from "@testing-library/react-native"

import type { PoseTrack } from "./skeleton"
import { SkeletonOverlay } from "./SkeletonOverlay"

jest.mock("react-native", () => jest.requireActual("react-native"))

describe("skeleton overlay", () => {
  it("keeps following the video when the screen redraws faster than it ticks", () => {
    jest.useFakeTimers()
    const track = { width: 9, height: 16, times: [0], frames: [[]] } as unknown as PoseTrack
    const read = jest.fn(() => 1)
    const ui = render(<SkeletonOverlay track={track} getTime={() => read()} />)
    // The share preview passes a new getTime about every 33 ms.
    for (let i = 0; i < 30; i++) {
      act(() => {
        jest.advanceTimersByTime(33)
      })
      ui.rerender(<SkeletonOverlay track={track} getTime={() => read()} />)
    }
    expect(read.mock.calls.length).toBeGreaterThan(10)
    jest.useRealTimers()
  })

  it("skips a frame when the player can't be read instead of throwing from its timer", () => {
    jest.useFakeTimers()
    const track = { width: 9, height: 16, times: [0], frames: [[]] } as unknown as PoseTrack
    const read = jest.fn(() => {
      throw new Error("NativeSharedObjectNotFoundException")
    })
    render(<SkeletonOverlay track={track} getTime={read} />)
    expect(() =>
      act(() => {
        jest.advanceTimersByTime(500)
      }),
    ).not.toThrow()
    expect(read.mock.calls.length).toBeGreaterThan(5)
    jest.useRealTimers()
  })
})
