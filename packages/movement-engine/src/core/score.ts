/**
 * Comparing a person's shape with a reference: per-bone direction match, weights for the bones the
 * reference is moving, a score curve, energy, and steady colour bands.
 */
import { angleBetween, boneTurnSpeed, type Directions } from "./features"
import { percentile } from "./signal"
import type { SkeletonSpec } from "./types"

export type ScoreSettings = {
  /** Angle error, in degrees, at which a bone's match falls to about 37%. Bigger is gentler. */
  leniencyDegrees: number
  /** Extra weight for bones the reference is moving, up to this much on top of 1. */
  activeBoost: number
  /** Weight multiplier per bone, by bone index (for example core bones 1.5). */
  boneWeights?: Readonly<Record<number, number>>
}

export const DEFAULT_SCORE: ScoreSettings = {
  leniencyDegrees: 38,
  activeBoost: 3,
}

/** How well one bone matches, 0..1, from the angle between the two directions. */
export function boneMatch(angle: number, leniencyDegrees: number): number {
  const s = (leniencyDegrees * Math.PI) / 180
  return Math.exp(-((angle / s) ** 2))
}

/**
 * Per-bone weights for each reference frame: 1, plus up to `activeBoost` for bones turning fast
 * around that moment, times any fixed bone weight.
 */
export function referenceWeights(
  spec: SkeletonSpec,
  ref: Directions,
  fps: number,
  settings: ScoreSettings,
): Float32Array {
  const B = ref.boneCount
  const speed = boneTurnSpeed(ref, fps)
  const top = Math.max(1e-3, percentile(Array.from(speed).filter((v) => !Number.isNaN(v)), 90))
  const out = new Float32Array(ref.frameCount * B)
  const radius = Math.max(1, Math.round(fps * 0.25))
  for (let i = 0; i < ref.frameCount; i++) {
    for (const b of spec.compareBones) {
      let s = 0
      let n = 0
      for (let k = Math.max(1, i - radius); k <= Math.min(ref.frameCount - 1, i + radius); k++) {
        const v = speed[k * B + b]
        if (Number.isNaN(v)) continue
        s += v
        n++
      }
      const act = n > 0 ? Math.min(1, s / n / top) : 0
      out[i * B + b] = (1 + settings.activeBoost * act) * (settings.boneWeights?.[b] ?? 1)
    }
  }
  return out
}

export type FrameMatch = {
  /** Weighted match over the bones seen in both, 0..1, or NaN if too few were seen. */
  score: number
  /** Share of the reference's weight that was seen in the other frame. */
  seen: number
  /** Match per bone, 0..1, NaN where unseen. */
  bones: Float32Array
}

/** Compares reference frame i with frame j of the other movement. */
export function matchFrames(
  spec: SkeletonSpec,
  ref: Directions,
  i: number,
  other: Directions,
  j: number,
  weights: Float32Array,
  settings: ScoreSettings,
): FrameMatch {
  const B = ref.boneCount
  const bones = new Float32Array(B).fill(NaN)
  let sum = 0
  let wSeen = 0
  let wAll = 0
  for (const b of spec.compareBones) {
    const ra = (i * B + b) * 2
    if (Number.isNaN(ref.data[ra])) continue
    const w = weights[i * B + b] || 1
    wAll += w
    const oa = (j * other.boneCount + b) * 2
    const angle = angleBetween(ref.data[ra], ref.data[ra + 1], other.data[oa], other.data[oa + 1])
    if (Number.isNaN(angle)) continue
    const m = boneMatch(angle, settings.leniencyDegrees)
    bones[b] = m
    sum += w * m
    wSeen += w
  }
  const seen = wAll > 0 ? wSeen / wAll : 0
  return { score: seen >= 0.5 && wSeen > 0 ? sum / wSeen : NaN, seen, bones }
}

/** Colour band for a 0..100 score: 2 good, 1 close, 0 off. */
export function band(score: number): 0 | 1 | 2 {
  return score >= 75 ? 2 : score >= 50 ? 1 : 0
}

/**
 * Steady bands from a noisy score series: the band only changes once the score has been past
 * the edge by `margin` for at least `holdFrames` frames. NaN keeps the last band.
 */
export function steadyBands(scores: number[], holdFrames: number, margin = 5): (0 | 1 | 2 | -1)[] {
  const out: (0 | 1 | 2 | -1)[] = []
  let current: 0 | 1 | 2 | -1 = -1
  let pending: 0 | 1 | 2 | -1 = -1
  let count = 0
  for (const s of scores) {
    if (!Number.isFinite(s)) {
      out.push(current)
      continue
    }
    if (current === -1) {
      current = band(s)
      out.push(current)
      continue
    }
    // Leaving the current band needs a clear margin past its edges.
    const lowEdge = current === 2 ? 75 : current === 1 ? 50 : -Infinity
    const highEdge = current === 0 ? 50 : current === 1 ? 75 : Infinity
    let want: 0 | 1 | 2 = current
    if (s < lowEdge - margin || s >= highEdge + margin) want = band(s)
    if (want !== current) {
      if (want === pending) count++
      else {
        pending = want
        count = 1
      }
      if (count >= holdFrames) {
        current = want
        pending = -1
        count = 0
      }
    } else {
      pending = -1
      count = 0
    }
    out.push(current)
  }
  return out
}
