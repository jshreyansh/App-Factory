/**
 * Analyze steps: splits a dance into steps where the move changes, lined up with the count.
 * Works from the body alone when the music has no clear beat.
 */
import { cleanTrack } from "../core/clean"
import { activeRange, changeSignals, findRepeats } from "../core/segment"
import { findPeaks } from "../core/signal"
import { VISION_19 } from "../core/skeletons"
import type { Clip, PoseTrack, SkeletonSpec } from "../core/types"
import { buildBeatGrid, changeNear, countOf, type BeatGrid, type MusicBeats } from "./beatGrid"

export type StepDensity = "fewer" | "normal" | "more"

export type AnalyzeInput = {
  track: PoseTrack
  /** Length of the video in seconds. */
  duration: number
  music?: MusicBeats | null
  density?: StepDensity
  /** Marks the dancer placed by hand; always kept. */
  manual?: number[]
  spec?: SkeletonSpec
}

export type AnalyzeResult =
  | {
      ok: true
      boundaries: number[]
      /** Per step, the index of an earlier step it repeats, or null. */
      repeats: (number | null)[]
      source: "music" | "body" | "movement"
      bpm: number | null
      grid: BeatGrid | null
    }
  | { ok: false; reason: "too-short" | "no-body" | "no-movement" }

/**
 * Step lengths in beats. Normal aims for one 8-count per step, as dance classes teach, and splits
 * an 8-count into two 4-counts only where the moves change strongly in the middle, so a busy,
 * non-repeating routine gets more steps and a steady one fewer. More and fewer shift the aim.
 */
const DENSITY: Record<StepDensity, { target: number; min: number; max: number; gap: number; weight: number }> = {
  more: { target: 4, min: 2, max: 8, gap: 1.4, weight: 0.9 },
  normal: { target: 8, min: 4, max: 8, gap: 2.4, weight: 0.3 },
  fewer: { target: 16, min: 8, max: 16, gap: 4.5, weight: 0.9 },
}

const MIN_STEP = 0.3

export function cleanBoundaries(times: number[], duration: number): number[] {
  const sorted = times
    .filter((t) => Number.isFinite(t) && t >= MIN_STEP && t <= duration - MIN_STEP)
    .sort((a, b) => a - b)
  const out: number[] = []
  for (const t of sorted) if (out.length === 0 || t - out[out.length - 1] >= MIN_STEP) out.push(Math.round(t * 1000) / 1000)
  return out
}

/** Picks cut beats with dynamic programming: strong changes, sensible lengths, on the count. */
function pickBeatCuts(values: number[], cfg: (typeof DENSITY)[StepDensity]): number[] {
  const K = values.length
  if (K < 2) return []
  // The first and last steps may be short: the dance rarely starts or ends on a phrase line.
  const lengthCost = (len: number, edge: boolean) => {
    const over = (len - cfg.target) / cfg.target
    let c = (edge ? cfg.weight / 2 : cfg.weight) * over * over
    if (len < cfg.min) c += edge ? 0.1 : 5
    if (len > cfg.max) c += 5
    return c
  }
  const dp = new Array<number>(K).fill(-Infinity)
  const prev = new Array<number>(K).fill(-1)
  dp[0] = 0
  for (let j = 1; j < K; j++) {
    const last = j === K - 1
    for (let i = Math.max(0, j - cfg.max - 2); i < j; i++) {
      if (dp[i] === -Infinity) continue
      const gain = last ? 0 : values[j] - 0.2
      const v = dp[i] + gain - lengthCost(j - i, last || i === 0)
      if (v > dp[j]) {
        dp[j] = v
        prev[j] = i
      }
    }
  }
  const cuts: number[] = []
  let j = prev[K - 1]
  while (j > 0) {
    cuts.push(j)
    j = prev[j]
  }
  return cuts.reverse()
}

/** Splits on movement alone, when there's no beat to lean on. */
function movementCuts(clip: Clip, combined: number[], range: { start: number; end: number }, density: StepDensity) {
  const cfg = DENSITY[density]
  const peaks = findPeaks(combined, Math.round(cfg.gap * clip.fps), 0.25)
  return peaks
    .map((i) => clip.start + i / clip.fps)
    .filter((t) => t > range.start + cfg.gap * 0.5 && t < range.end - cfg.gap * 0.5)
}

export function analyzeSteps(input: AnalyzeInput): AnalyzeResult {
  const spec = input.spec ?? VISION_19
  const density = input.density ?? "normal"
  const cfg = DENSITY[density]
  const manual = cleanBoundaries(input.manual ?? [], input.duration)
  const clip = cleanTrack(input.track, spec)
  if (clip.frameCount < clip.fps * 2) return { ok: false, reason: "too-short" }
  let seenFrames = 0
  const J = spec.joints.length
  for (let i = 0; i < clip.frameCount; i++) {
    let seen = 0
    for (let j = 0; j < J; j++) if (clip.data[(i * J + j) * 3 + 2] > 0) seen++
    if (seen >= J / 2) seenFrames++
  }
  if (seenFrames < clip.fps * 1.5) return { ok: false, reason: "no-body" }

  const signals = changeSignals(clip, 0.5)
  const range = activeRange(clip, signals.energy)
  if (!range) return { ok: false, reason: "no-movement" }

  const grid = buildBeatGrid(clip, signals.combined, input.music)
  let auto: number[] = []
  let source: "music" | "body" | "movement" = "movement"
  if (grid) {
    source = grid.source
    const half = grid.period / 2
    const idx: number[] = []
    grid.beats.forEach((b, i) => {
      if (b >= range.start - half && b <= range.end + half) idx.push(i)
    })
    if (idx.length >= 2) {
      const raw = idx.map((i) => changeNear(signals.combined, clip.fps, clip.start, grid.beats[i], grid.period))
      // A move that pulses on every beat changes a little on every beat; only a change that stands
      // out from the beats around it counts as a new step.
      const values = idx.map((i, k) => {
        const near = raw.slice(Math.max(0, k - 4), k + 5).sort((a, b) => a - b)
        const typical = near[Math.floor(near.length * 0.3)] ?? 0
        const count = countOf(grid, i)
        const onCount = count === 1 || count === 5 ? 0.25 : count % 2 === 1 ? 0.08 : 0
        return Math.max(0, raw[k] - typical) + onCount
      })
      // A slow grid (under 80 bpm) is usually the half-time of the dance: count each beat as two.
      const half2 = grid.period > 0.75
      const beatCfg = half2
        ? { ...cfg, target: cfg.target / 2, min: Math.max(1, cfg.min / 2), max: cfg.max / 2 }
        : cfg
      auto = pickBeatCuts(values, beatCfg).map((k) => grid.beats[idx[k]])
      // An intro or outro without dancing becomes its own step.
      const first = grid.beats[idx[0]]
      const last = grid.beats[idx[idx.length - 1]]
      if (first > 1) auto.push(first)
      if (input.duration - last > 1) auto.push(last)
    }
  }
  if (!grid || auto.length === 0) {
    source = grid ? source : "movement"
    auto = movementCuts(clip, signals.combined, range, density)
    if (range.start > 1) auto.push(range.start)
    if (input.duration - range.end > 1) auto.push(range.end)
  }

  const tolerance = grid ? grid.period / 2 : 0.4
  const kept = auto.filter((t) => manual.every((m) => Math.abs(m - t) > tolerance))
  const boundaries = cleanBoundaries([...manual, ...kept], input.duration)
  const edges = [0, ...boundaries, input.duration]
  const segments = edges.slice(1).map((end, i) => ({ start: edges[i], end }))
  const raw = findRepeats(clip, segments)
  // Point each repeat at the first time the move appeared.
  const repeats = raw.map((r) => {
    let k = r
    while (k !== null && raw[k] !== null) k = raw[k]
    return k
  })
  return { ok: true, boundaries, repeats, source, bpm: grid ? Math.round(grid.bpm) : null, grid }
}
