import {
  addBoundary,
  addSavedLoop,
  beatBoundaries,
  cleanBoundaries,
  formatTime,
  loopTarget,
  moveBoundary,
  rangeForSegment,
  stepInfoLabel,
  normalizeSegment,
  rangeSegment,
  removeBoundary,
  removeSavedLoop,
  resolveActiveSegment,
  segmentWallSeconds,
  setLoopPointA,
  setLoopPointB,
  stepIndexAt,
  stepsFromBoundaries,
  takePlaybackRate,
  measuredTakeStart,
  takeSyncTime,
  tapStep,
} from "./steps"

describe("steps from boundaries", () => {
  it("makes one step for a video with no boundaries", () => {
    expect(stepsFromBoundaries([], 30)).toEqual([{ index: 0, start: 0, end: 30 }])
  })

  it("splits at each boundary, sorted", () => {
    expect(stepsFromBoundaries([20, 10], 30)).toEqual([
      { index: 0, start: 0, end: 10 },
      { index: 1, start: 10, end: 20 },
      { index: 2, start: 20, end: 30 },
    ])
  })

  it("drops boundaries at the edges, duplicates and invalid values", () => {
    expect(cleanBoundaries([0.1, 10, 10.1, 29.9, NaN, 40, 5], 30)).toEqual([5, 10])
  })
})

describe("marking steps by hand", () => {
  it("adds a boundary at the current time", () => {
    expect(addBoundary([], 7.25, 30)).toEqual([7.25])
    expect(addBoundary([7.25], 12, 30)).toEqual([7.25, 12])
  })

  it("ignores a tap too close to an existing boundary or an edge", () => {
    expect(addBoundary([7.25], 7.4, 30)).toEqual([7.25])
    expect(addBoundary([7.25], 0.1, 30)).toEqual([7.25])
    expect(addBoundary([7.25], 29.95, 30)).toEqual([7.25])
  })

  it("removes a boundary", () => {
    expect(removeBoundary([5, 10, 15], 1, 30)).toEqual([5, 15])
  })

  it("moves a boundary but not past its neighbours", () => {
    expect(moveBoundary([5, 10, 15], 1, 12, 30)).toEqual([5, 12, 15])
    expect(moveBoundary([5, 10, 15], 1, 2, 30)).toEqual([5, 5.3, 15])
    expect(moveBoundary([5, 10, 15], 1, 29, 30)).toEqual([5, 14.7, 15])
    expect(moveBoundary([5, 10, 15], 2, 40, 30)).toEqual([5, 10, 29.7])
  })

  it("finds the step under the playhead", () => {
    const steps = stepsFromBoundaries([10, 20], 30)
    expect(stepIndexAt(steps, 0)).toBe(0)
    expect(stepIndexAt(steps, 10)).toBe(1)
    expect(stepIndexAt(steps, 29.9)).toBe(2)
    expect(stepIndexAt(steps, 30)).toBe(2)
  })
})

describe("selecting steps to loop", () => {
  it("selects a tapped step and clears it when tapped again", () => {
    expect(tapStep(null, 2)).toEqual({ from: 2, to: 2 })
    expect(tapStep({ from: 2, to: 2 }, 2)).toBeNull()
  })

  it("extends to a neighbour so several steps loop in a row", () => {
    let r = tapStep(null, 2)
    r = tapStep(r, 3)
    expect(r).toEqual({ from: 2, to: 3 })
    r = tapStep(r, 4)
    expect(r).toEqual({ from: 2, to: 4 })
    r = tapStep(r, 1)
    expect(r).toEqual({ from: 1, to: 4 })
  })

  it("shrinks from an end and jumps to a far step", () => {
    expect(tapStep({ from: 1, to: 4 }, 4)).toEqual({ from: 1, to: 3 })
    expect(tapStep({ from: 1, to: 4 }, 1)).toEqual({ from: 2, to: 4 })
    expect(tapStep({ from: 1, to: 5 }, 3)).toEqual({ from: 3, to: 3 })
    expect(tapStep({ from: 1, to: 2 }, 6)).toEqual({ from: 6, to: 6 })
  })

  it("turns a range into a time segment", () => {
    const steps = stepsFromBoundaries([10, 20, 25], 30)
    expect(rangeSegment(steps, { from: 1, to: 2 })).toEqual({ start: 10, end: 25 })
  })
})

describe("steps from beats", () => {
  const beats = Array.from({ length: 40 }, (_, i) => 0.5 + i * 0.5) // 120 BPM

  it("splits every 8 beats from the chosen first beat", () => {
    expect(beatBoundaries(beats, 0, 8, 21)).toEqual([0.5, 4.5, 8.5, 12.5, 16.5])
  })

  it("continues backwards when the first beat is moved later", () => {
    expect(beatBoundaries(beats, 2, 8, 21)).toEqual([1.5, 5.5, 9.5, 13.5, 17.5])
  })

  it("supports 4-beat steps", () => {
    expect(beatBoundaries(beats, 0, 4, 10)).toEqual([0.5, 2.5, 4.5, 6.5, 8.5])
  })
})

describe("looping and timing", () => {
  it("loops back at the end of the segment only when looping", () => {
    const seg = { start: 4, end: 8 }
    expect(loopTarget(7.99, seg, true)).toBe(4)
    expect(loopTarget(7.5, seg, true)).toBeNull()
    expect(loopTarget(7.99, seg, false)).toBeNull()
    expect(loopTarget(2, seg, true)).toBe(4)
  })

  it("stretches the recording length by the slow-mo speed", () => {
    expect(segmentWallSeconds({ start: 0, end: 8 }, 0.5)).toBe(16)
    expect(segmentWallSeconds({ start: 2, end: 6 }, 1)).toBe(4)
  })

  it("formats time", () => {
    expect(formatTime(65)).toBe("1:05")
    expect(formatTime(7.26, true)).toBe("0:07.3")
  })
})

describe("A-B loops and saved named loops", () => {
  it("normalizes segments and rejects too-short ranges", () => {
    expect(normalizeSegment(12, 4, 30)).toEqual({ start: 4, end: 12 })
    expect(normalizeSegment(-2, 40, 30)).toEqual({ start: 0, end: 30 })
    expect(normalizeSegment(5, 5.1, 30)).toBeNull()
  })

  it("sets A and B points cleanly", () => {
    const a = setLoopPointA(null, 8, 30)
    expect(a).toEqual({ start: 8, end: 30 })
    const ab = setLoopPointB(a, 16, 30)
    expect(ab).toEqual({ start: 8, end: 16 })
    // Moving A past B resets B to maxEnd
    expect(setLoopPointA(ab, 20, 30)).toEqual({ start: 20, end: 30 })
    // Moving B before A resets A to minStart
    expect(setLoopPointB(ab, 4, 30)).toEqual({ start: 0, end: 4 })
  })

  it("adds and removes saved named loops with fallback names", () => {
    let loops = addSavedLoop([], { id: "l1", name: "  Chorus  ", start: 8, end: 16 }, 30)
    expect(loops).toEqual([{ id: "l1", name: "Chorus", start: 8, end: 16 }])
    loops = addSavedLoop(loops, { id: "l2", name: "   ", start: 16, end: 24 }, 30)
    expect(loops[1]).toEqual({ id: "l2", name: "Loop 2", start: 16, end: 24 })
    // Too short segment is ignored
    expect(addSavedLoop(loops, { id: "l3", name: "Tiny", start: 2, end: 2.1 }, 30)).toHaveLength(2)
    expect(removeSavedLoop(loops, "l1")).toEqual([{ id: "l2", name: "Loop 2", start: 16, end: 24 }])
  })

  it("resolves active segment priority: A-B loop > step range > trim > whole video", () => {
    const steps = stepsFromBoundaries([10, 20], 30)
    expect(
      resolveActiveSegment({
        duration: 30,
        abLoop: { start: 4, end: 9 },
        steps,
        stepRange: { from: 1, to: 1 },
        trim: { start: 2, end: 28 },
      }),
    ).toEqual({ start: 4, end: 9 })

    expect(
      resolveActiveSegment({
        duration: 30,
        abLoop: null,
        steps,
        stepRange: { from: 1, to: 2 },
        trim: { start: 2, end: 28 },
      }),
    ).toEqual({ start: 10, end: 30 })

    expect(
      resolveActiveSegment({
        duration: 30,
        abLoop: null,
        steps,
        stepRange: null,
        trim: { start: 2, end: 28 },
      }),
    ).toEqual({ start: 2, end: 28 })

    expect(
      resolveActiveSegment({
        duration: 30,
        abLoop: null,
        steps,
        stepRange: null,
        trim: null,
      }),
    ).toEqual({ start: 0, end: 30 })
  })
})

describe("review slow-mo sync", () => {
  it("maps reference time to take time for slow-mo takes", () => {
    // Recorded at 0.5x from ref 4s..8s -> 8s of take video. At ref 6s, take is at 4s.
    expect(takeSyncTime(6, 4, 0.5)).toBe(4)
    expect(takeSyncTime(6, 4, 1)).toBe(2)
    expect(takeSyncTime(3, 4, 0.5)).toBe(0)
  })

  it("computes synced take playback rate relative to recorded speed", () => {
    // Reviewing a 0.5x take at 0.5x plays the take at natural 1x
    expect(takePlaybackRate(0.5, 0.5)).toBe(1)
    // Reviewing a 0.5x take at 1x speeds the take up to 2x to stay aligned
    expect(takePlaybackRate(1, 0.5)).toBe(2)
    // Reviewing a 1x take at 0.5x slows both to 0.5x
    expect(takePlaybackRate(0.5, 1)).toBe(0.5)
    // Clamps extreme ratios
    expect(takePlaybackRate(1, 0.25)).toBe(4)
  })
})

describe("learning flow helpers", () => {
  const steps = stepsFromBoundaries([2, 4, 6], 8)

  it("maps a Drill or Retake segment back to its steps", () => {
    expect(rangeForSegment(steps, { start: 2, end: 4 })).toEqual({ from: 1, to: 1 })
    expect(rangeForSegment(steps, { start: 2.05, end: 6.08 })).toEqual({ from: 1, to: 2 })
    expect(rangeForSegment(steps, { start: 0, end: 8 })).toEqual({ from: 0, to: 3 })
    expect(rangeForSegment(steps, { start: 2.5, end: 4 })).toBeNull()
    expect(rangeForSegment(steps, { start: 2, end: 5 })).toBeNull()
  })

  it("keeps the step line short", () => {
    expect(
      stepInfoLabel({ stepCount: 16, current: 13, range: { from: 13, to: 13 }, reps: 2 }),
    ).toBe("Step 14/16 · Rep 3")
    expect(stepInfoLabel({ stepCount: 10, current: 2, range: { from: 0, to: 3 }, reps: 0 })).toBe(
      "Steps 1–4/10 · Rep 1",
    )
    expect(
      stepInfoLabel({ stepCount: 0, current: -1, range: null, loopName: "Loop", reps: 1 }),
    ).toBe("Loop · Rep 2")
  })
})

describe("measuredTakeStart", () => {
  const seg = { start: 4, end: 12 }
  it("uses the middle reading, so one bad pose doesn't move it", () => {
    expect(measuredTakeStart([4.21, 4.19, 9, 4.2, 4.22], seg)).toBeCloseTo(4.21, 5)
  })
  it("keeps the marked start with too few readings", () => {
    expect(measuredTakeStart([4.3, 4.3], seg)).toBe(4)
  })
  it("ignores a result the camera couldn't produce", () => {
    expect(measuredTakeStart([2, 2, 2], seg)).toBe(4)
    expect(measuredTakeStart([7, 7, 7], seg)).toBe(4)
  })
  it("lines the take up so playback matches what was recorded", () => {
    const start = measuredTakeStart([4.25, 4.25, 4.25], seg)
    // Reference at 6 s: the take frame recorded then is 1.75 s in, not 2 s.
    expect(takeSyncTime(6, start, 1)).toBeCloseTo(1.75, 5)
  })
})
