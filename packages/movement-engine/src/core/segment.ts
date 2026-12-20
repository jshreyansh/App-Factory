/**
 * Tools for finding where one move ends and the next begins. None of this knows about music;
 * the dance layer adds beats and counts on top.
 */
import { boneDirections, motionEnergy, type Directions } from "./features"
import { movingAverage, normalizeRobust, percentile } from "./signal"
import { STRIDE, type Clip } from "./types"

/** Mean direction of each bone over frames [from, to), NaN where never seen. */
function meanDirections(dirs: Directions, bones: readonly number[], from: number, to: number) {
  const out = new Float32Array(bones.length * 2).fill(NaN)
  bones.forEach((b, k) => {
    let x = 0
    let y = 0
    let n = 0
    for (let i = Math.max(0, from); i < Math.min(dirs.frameCount, to); i++) {
      const o = (i * dirs.boneCount + b) * 2
      const dx = dirs.data[o]
      if (Number.isNaN(dx)) continue
      x += dx
      y += dirs.data[o + 1]
      n++
    }
    if (n === 0) return
    const len = Math.hypot(x, y)
    if (len < 1e-6) return
    out[k * 2] = x / len
    out[k * 2 + 1] = y / len
  })
  return out
}

/** 0 when two sets of bone directions match, up to 1 when opposite. */
export function directionDistance(a: Float32Array, b: Float32Array): number {
  let sum = 0
  let n = 0
  for (let k = 0; k < a.length; k += 2) {
    if (Number.isNaN(a[k]) || Number.isNaN(b[k])) continue
    sum += (1 - (a[k] * b[k] + a[k + 1] * b[k + 1])) / 2
    n++
  }
  return n > 0 ? sum / n : 0
}

/**
 * How different the body's shape is just after each frame compared with just before it.
 * Peaks are where a new move starts.
 */
export function noveltyCurve(clip: Clip, windowSeconds = 0.5, dirs = boneDirections(clip)): number[] {
  const w = Math.max(1, Math.round(windowSeconds * clip.fps))
  const bones = clip.spec.compareBones
  const out = new Array<number>(clip.frameCount).fill(0)
  for (let i = w; i < clip.frameCount - w; i++) {
    out[i] = directionDistance(meanDirections(dirs, bones, i - w, i), meanDirections(dirs, bones, i, i + w))
  }
  return out
}

/**
 * How strongly the hands, feet and head change direction at each frame, weighted by speed.
 * Hits and turnarounds show up here.
 */
export function reversalCurve(clip: Clip): number[] {
  const J = clip.spec.joints.length
  const out = new Array<number>(clip.frameCount).fill(0)
  const pos = (i: number, j: number) => {
    const o = (i * J + j) * STRIDE
    return clip.data[o + 2] > 0 ? [clip.data[o], clip.data[o + 1]] : null
  }
  for (let i = 1; i < clip.frameCount - 1; i++) {
    let s = 0
    for (const j of clip.spec.endJoints) {
      const a = pos(i - 1, j)
      const b = pos(i, j)
      const c = pos(i + 1, j)
      if (!a || !b || !c) continue
      const v1x = b[0] - a[0]
      const v1y = b[1] - a[1]
      const v2x = c[0] - b[0]
      const v2y = c[1] - b[1]
      const m1 = Math.hypot(v1x, v1y)
      const m2 = Math.hypot(v2x, v2y)
      if (m1 < 1e-5 || m2 < 1e-5) continue
      const cos = (v1x * v2x + v1y * v2y) / (m1 * m2)
      if (cos < 0) s += -cos * Math.min(m1, m2)
    }
    out[i] = s
  }
  return movingAverage(out, 1)
}

/** High where the body has just stopped or is about to start moving: the edges of holds. */
export function holdEdgeCurve(energy: number[], fps: number): number[] {
  const smooth = movingAverage(energy, Math.max(1, Math.round(fps * 0.15)))
  const level = percentile(smooth, 60)
  if (!(level > 0)) return smooth.map(() => 0)
  const still = smooth.map((e) => Math.max(0, 1 - e / level))
  // A hold's edge is where stillness changes fastest.
  const out = still.map((_, i) =>
    i > 0 && i < still.length - 1 ? Math.abs(still[i + 1] - still[i - 1]) / 2 : 0,
  )
  return movingAverage(out, 1)
}

export type ChangeSignals = {
  novelty: number[]
  reversal: number[]
  holdEdge: number[]
  energy: number[]
  /** The three blended, 0..1. */
  combined: number[]
}

/** Every move-change signal for a clip, plus their blend. */
export function changeSignals(clip: Clip, windowSeconds = 0.5): ChangeSignals {
  const dirs = boneDirections(clip)
  const energy = motionEnergy(clip)
  const novelty = noveltyCurve(clip, windowSeconds, dirs)
  const reversal = reversalCurve(clip)
  const holdEdge = holdEdgeCurve(energy, clip.fps)
  const n = normalizeRobust(novelty)
  const r = normalizeRobust(reversal)
  const h = normalizeRobust(holdEdge)
  const combined = n.map((v, i) => Math.min(1, 0.6 * v + 0.25 * r[i] + 0.15 * h[i]))
  return { novelty, reversal, holdEdge, energy, combined }
}

/** First and last times the body is clearly moving, or null if it never does. */
export function activeRange(clip: Clip, energy = motionEnergy(clip)): { start: number; end: number } | null {
  const smooth = movingAverage(energy, Math.max(1, Math.round(clip.fps * 0.25)))
  const level = Math.max(0.15, percentile(smooth, 75) * 0.25)
  let first = -1
  let last = -1
  for (let i = 0; i < smooth.length; i++) {
    if (smooth[i] >= level) {
      if (first < 0) first = i
      last = i
    }
  }
  if (first < 0) return null
  return { start: clip.start + first / clip.fps, end: clip.start + last / clip.fps }
}

/**
 * Pairs of segments that are the same move. Each segment is described by its bone directions
 * at `samples` evenly spaced points; a segment repeats an earlier one when they're close.
 * Returns, per segment, the index of the first earlier segment it repeats, or null.
 */
export function findRepeats(
  clip: Clip,
  segments: { start: number; end: number }[],
  opts: { samples?: number; threshold?: number } = {},
): (number | null)[] {
  const samples = opts.samples ?? 8
  const threshold = opts.threshold ?? 0.028
  const dirs = boneDirections(clip)
  const bones = clip.spec.compareBones
  const describe = (s: { start: number; end: number }) => {
    const from = Math.round((s.start - clip.start) * clip.fps)
    const to = Math.round((s.end - clip.start) * clip.fps)
    if (to - from < 4) return null
    const parts: Float32Array[] = []
    for (let k = 0; k < samples; k++) {
      const a = from + Math.floor(((to - from) * k) / samples)
      const b = from + Math.floor(((to - from) * (k + 1)) / samples)
      parts.push(meanDirections(dirs, bones, a, Math.max(a + 1, b)))
    }
    return parts
  }
  const descs = segments.map(describe)
  const lens = segments.map((s) => s.end - s.start)
  return descs.map((d, i) => {
    if (!d) return null
    for (let k = 0; k < i; k++) {
      const e = descs[k]
      if (!e) continue
      const ratio = lens[i] / lens[k]
      if (ratio < 0.75 || ratio > 1.33) continue
      let dist = 0
      for (let s = 0; s < samples; s++) dist += directionDistance(d[s], e[s])
      if (dist / samples < threshold) return k
    }
    return null
  })
}
