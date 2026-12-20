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

export type NamedLoop = {
  id: string
  name: string
  start: number
  end: number
}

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
 * The steps a stretch of video covers exactly (each end within `slack` seconds of a step edge),
 * so a Drill or Retake of a step comes back as that step, not as a loose A–B loop.
 */
export function rangeForSegment(steps: Step[], seg: Segment, slack = 0.12): StepRange | null {
  const from = steps.findIndex((s) => Math.abs(s.start - seg.start) <= slack)
  if (from < 0) return null
  for (let to = from; to < steps.length; to++) {
    if (Math.abs(steps[to].end - seg.end) <= slack) return { from, to }
    if (steps[to].end > seg.end + slack) break
  }
  return null
}

/** The short line above the strip: "Step 3/10 · Rep 2", or "Steps 1–4/10" while chaining. */
export function stepInfoLabel(input: {
  stepCount: number
  current: number
  range: StepRange | null
  loopName?: string | null
  reps?: number | null
}): string {
  const { stepCount, current, range, loopName, reps } = input
  const parts: string[] = []
  if (stepCount > 0) {
    parts.push(
      range && range.to > range.from
        ? `Steps ${range.from + 1}–${range.to + 1}/${stepCount}`
        : `Step ${current + 1}/${stepCount}`,
    )
  }
  if (loopName) parts.push(loopName)
  if (reps != null) parts.push(`Rep ${reps + 1}`)
  return parts.join(" · ")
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

/** Clamps and validates a time segment within [0, duration]. Returns null if shorter than MIN_STEP. */
export function normalizeSegment(start: number, end: number, duration: number): Segment | null {
  if (!(duration > 0) || !Number.isFinite(start) || !Number.isFinite(end)) return null
  const lo = Math.max(0, Math.min(duration, Math.min(start, end)))
  const hi = Math.max(0, Math.min(duration, Math.max(start, end)))
  if (hi - lo < MIN_STEP) return null
  return { start: r3(lo), end: r3(hi) }
}

/** Sets point A of an A–B loop at `time`, keeping B if it stays after A, else extending to `maxEnd`. */
export function setLoopPointA(
  current: Segment | null,
  time: number,
  duration: number,
  maxEnd = duration,
): Segment | null {
  if (!(duration > 0)) return null
  const cap = Math.max(MIN_STEP, Math.min(duration, maxEnd))
  const start = Math.max(0, Math.min(cap - MIN_STEP, time))
  const end = current && current.end >= start + MIN_STEP ? Math.min(duration, current.end) : cap
  return normalizeSegment(start, end, duration)
}

/** Sets point B of an A–B loop at `time`, keeping A if it stays before B, else starting at `minStart`. */
export function setLoopPointB(
  current: Segment | null,
  time: number,
  duration: number,
  minStart = 0,
): Segment | null {
  if (!(duration > 0)) return null
  const floor = Math.max(0, Math.min(duration - MIN_STEP, minStart))
  const end = Math.max(floor + MIN_STEP, Math.min(duration, time))
  const start = current && current.start <= end - MIN_STEP ? Math.max(0, current.start) : floor
  return normalizeSegment(start, end, duration)
}

/** Adds a saved named loop after normalizing its bounds and defaulting empty names to "Loop N". */
export function addSavedLoop(
  loops: NamedLoop[],
  input: { id: string; name: string; start: number; end: number },
  duration: number,
): NamedLoop[] {
  const seg = normalizeSegment(input.start, input.end, duration)
  if (!seg) return loops
  const trimmed = input.name.trim()
  const name = trimmed || `Loop ${loops.length + 1}`
  return [...loops, { id: input.id, name, start: seg.start, end: seg.end }]
}

export function removeSavedLoop(loops: NamedLoop[], id: string): NamedLoop[] {
  return loops.filter((l) => l.id !== id)
}

/**
 * Resolves the active playback/recording segment in priority order:
 * active A–B / saved loop > selected step range > trim > whole video.
 */
export function resolveActiveSegment(input: {
  duration: number
  abLoop: Segment | null
  steps: Step[]
  stepRange: StepRange | null
  trim: Segment | null
}): Segment {
  const { duration, abLoop, steps, stepRange, trim } = input
  if (abLoop && abLoop.end - abLoop.start >= MIN_STEP) return abLoop
  if (stepRange && steps.length > 0) return rangeSegment(steps, stepRange)
  if (trim && trim.end - trim.start >= MIN_STEP) return trim
  return { start: 0, end: duration }
}

/** Seconds from a camera frame being taken to its pose reaching the screen code (body reading + hand-off). */
export const POSE_DELAY = 0.06

/**
 * Where the reference really was when the take's first frame was recorded.
 *
 * The reference starts playing a moment before the camera writes its first frame (the recorder
 * needs a beat to open its file), so mapping "take time 0" to the segment start puts the take
 * that much ahead of the dance on playback. During recording each live pose says how far into
 * the take it was taken; with the reference's time read at the same moment, each one gives an
 * estimate, and the middle one is used. With too few, or an odd result, the segment start stands.
 */
export function measuredTakeStart(
  samples: number[],
  segment: { start: number; end: number },
): number {
  const good = samples.filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (good.length < 3) return segment.start
  const mid = good.length >> 1
  const median = good.length % 2 ? good[mid] : (good[mid - 1] + good[mid]) / 2
  // The camera can only start late, and not by much; anything else is a bad reading.
  if (median < segment.start - 0.15 || median > segment.start + 1.5) return segment.start
  return Math.max(0, Math.min(median, segment.end - MIN_STEP))
}

/**
 * Expected position in a recorded take when the reference is at `refTime`.
 * Accounts for slow-mo recording: recording at 0.5x produces 2s of take per 1s of reference.
 */
export function takeSyncTime(refTime: number, segmentStart: number, recordedSpeed: number): number {
  const speed = recordedSpeed > 0 ? recordedSpeed : 1
  return Math.max(0, (refTime - segmentStart) / speed)
}

/** Playback rate for the recorded take so it stays in sync with the reference at `reviewSpeed`. */
export function takePlaybackRate(reviewSpeed: number, recordedSpeed: number): number {
  const rec = recordedSpeed > 0 ? recordedSpeed : 1
  const rev = reviewSpeed > 0 ? reviewSpeed : 1
  return Math.max(0.1, Math.min(4, rev / rec))
}

export function formatTime(seconds: number, tenths = false): string {
  const s = Math.max(0, seconds)
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  if (tenths) return `${m}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`
  const whole = Math.floor(rest)
  return `${m}:${whole < 10 ? "0" : ""}${whole}`
}
