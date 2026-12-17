/**
 * Steps: a video split into practice sections by boundary times.
 * Pure functions, unit tested. Times are seconds in the reference video.
 */

export type Step = {
  index: number
  start: number
  end: number
}

export type Segment = { start: number; end: number }

/** Boundaries closer than this (seconds) count as the same point. */
export const MIN_STEP = 0.3

const r3 = (x: number) => Math.round(x * 1000) / 1000

/** Sorted, de-duplicated inner boundaries strictly inside (0, duration). */
export function cleanBoundaries(boundaries: number[], duration: number): number[] {
  const sorted = boundaries
    .filter((b) => Number.isFinite(b) && b >= MIN_STEP && b <= duration - MIN_STEP)
    .map(r3)
    .sort((a, b) => a - b)
  const out: number[] = []
  for (const b of sorted) if (out.length === 0 || b - out[out.length - 1] >= MIN_STEP) out.push(b)
  return out
}

export function stepsFromBoundaries(boundaries: number[], duration: number): Step[] {
  if (!(duration > 0)) return []
  const inner = cleanBoundaries(boundaries, duration)
  const points = [0, ...inner, duration]
  const steps: Step[] = []
  for (let i = 0; i < points.length - 1; i++) {
    steps.push({ index: i, start: points[i], end: points[i + 1] })
  }
  return steps
}

/** Adds a boundary at `time` (the "Mark step" tap). Returns the same list if it is too close to another. */
export function addBoundary(boundaries: number[], time: number, duration: number): number[] {
  const inner = cleanBoundaries(boundaries, duration)
  if (!(time >= MIN_STEP && time <= duration - MIN_STEP)) return inner
  if (inner.some((b) => Math.abs(b - time) < MIN_STEP)) return inner
  return cleanBoundaries([...inner, time], duration)
}

export function removeBoundary(boundaries: number[], index: number, duration: number): number[] {
  const inner = cleanBoundaries(boundaries, duration)
  return inner.filter((_, i) => i !== index)
}

/** Moves boundary `index` to `time`, kept between its neighbours. */
export function moveBoundary(
  boundaries: number[],
  index: number,
  time: number,
  duration: number,
): number[] {
  const inner = cleanBoundaries(boundaries, duration)
  if (index < 0 || index >= inner.length) return inner
  const lo = (index === 0 ? 0 : inner[index - 1]) + MIN_STEP
  const hi = (index === inner.length - 1 ? duration : inner[index + 1]) - MIN_STEP
  const next = [...inner]
  next[index] = r3(Math.min(hi, Math.max(lo, time)))
  return next
}

export function stepIndexAt(steps: Step[], time: number): number {
  if (steps.length === 0) return -1
  for (let i = 0; i < steps.length; i++) if (time < steps[i].end) return i
  return steps.length - 1
}

/** Selection of steps to loop, as a contiguous range [from, to]. */
export type StepRange = { from: number; to: number }

/**
 * Tap a step: select it. Tap the step right before or after the range: extend the range to it.
 * Tap an end of a longer range: shrink it. Tap inside a longer range: keep just that step.
 * Tap the only selected step: clear the selection. Tap far away: start a new selection there.
 */
export function tapStep(range: StepRange | null, index: number): StepRange | null {
  if (!range) return { from: index, to: index }
  const { from, to } = range
  if (from === to && index === from) return null
  if (index === from - 1) return { from: index, to }
  if (index === to + 1) return { from, to: index }
  if (index === from && to > from) return { from: from + 1, to }
  if (index === to && to > from) return { from, to: to - 1 }
  if (index > from && index < to) return { from: index, to: index }
  return { from: index, to: index }
}

export function rangeSegment(steps: Step[], range: StepRange): Segment {
  const last = steps.length - 1
  const from = steps[Math.max(0, Math.min(range.from, last))]
  const to = steps[Math.max(0, Math.min(range.to, last))]
  return { start: from.start, end: to.end }
}

/**
 * Boundaries every `beatsPerStep` beats, anchored at beat `firstBeatIndex` of the grid and
 * continuing backwards and forwards across the whole grid.
 */
export function beatBoundaries(
  beats: number[],
  firstBeatIndex: number,
  beatsPerStep: number,
  duration: number,
): number[] {
  if (beats.length === 0 || beatsPerStep < 1) return []
  const anchor = Math.max(0, Math.min(firstBeatIndex, beats.length - 1))
  const out: number[] = []
  for (let i = anchor; i < beats.length; i += beatsPerStep) out.push(beats[i])
  for (let i = anchor - beatsPerStep; i >= 0; i -= beatsPerStep) out.push(beats[i])
  return cleanBoundaries(out, duration)
}

/** Index of the beat nearest to `time`. */
export function nearestBeatIndex(beats: number[], time: number): number {
  let best = 0
  for (let i = 1; i < beats.length; i++) {
    if (Math.abs(beats[i] - time) < Math.abs(beats[best] - time)) best = i
  }
  return best
}

/**
 * Where playback goes when it reaches `time`, if looping is on.
 * Returns the segment start when `time` has reached the segment end, otherwise null.
 */
export function loopTarget(
  time: number,
  segment: Segment,
  looping: boolean,
  epsilon = 0.04,
): number | null {
  if (!looping) return null
  if (segment.end - segment.start < MIN_STEP) return null
  if (time >= segment.end - epsilon || time < segment.start - 0.25) return segment.start
  return null
}

/** Real seconds a segment takes at a playback speed (used for the recording auto-stop). */
export function segmentWallSeconds(segment: Segment, speed: number): number {
  return Math.max(0, segment.end - segment.start) / (speed > 0 ? speed : 1)
}

export function formatTime(seconds: number, tenths = false): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  if (tenths) return `${m}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`
  const whole = Math.floor(rest)
  return `${m}:${whole < 10 ? "0" : ""}${whole}`
}
