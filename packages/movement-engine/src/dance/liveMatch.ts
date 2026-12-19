/**
 * Live colours while recording: each camera frame is compared with the reference frame playing at
 * that moment, per limb, and turned into steady green / amber / red. Works a frame at a time with
 * no look-ahead, so it is gentler than the score worked out after recording: it allows a short
 * reaction delay by comparing with the best of the last few reference frames.
 */
import { boneMatch } from "../core/score"
import { limbOfBone, VISION_19 } from "../core/skeletons"
import type { SkeletonSpec } from "../core/types"

export type LiveBands = Record<string, 0 | 1 | 2>

export type LiveFrame = {
  /** 19 joints × [x, y, confidence], 0..1 from the top-left; empty when no one was found. */
  points: number[]
  /** Width over height of the picture the points were measured in. */
  aspect: number
}

export type LiveOptions = {
  spec?: SkeletonSpec
  /** Gentler than after-recording scoring: live poses are noisier and there is no alignment. */
  leniencyDegrees?: number
  /** Reference frames kept to allow for reaction delay. */
  delayFrames?: number
  /** Smoothing of each limb's match, 0..1 per frame (higher reacts faster). */
  smoothing?: number
}

const MIN_CONF = 0.2

/** Unit direction per bone, NaN where a joint is missing. */
export function frameDirections(frame: LiveFrame, spec: SkeletonSpec = VISION_19, flip = false): Float32Array {
  const out = new Float32Array(spec.bones.length * 2).fill(NaN)
  const p = frame.points
  if (p.length < spec.joints.length * 3) return out
  const swap = new Map<number, number>()
  if (flip) for (const [a, b] of spec.mirrorPairs) swap.set(a, b).set(b, a)
  spec.bones.forEach(([a0, b0], k) => {
    const a = swap.get(a0) ?? a0
    const b = swap.get(b0) ?? b0
    if (p[a * 3 + 2] < MIN_CONF || p[b * 3 + 2] < MIN_CONF) return
    let dx = (p[b * 3] - p[a * 3]) * frame.aspect
    const dy = p[b * 3 + 1] - p[a * 3 + 1]
    if (flip) dx = -dx
    const len = Math.hypot(dx, dy)
    if (!(len > 1e-6)) return
    out[k * 2] = dx / len
    out[k * 2 + 1] = dy / len
  })
  return out
}

function angle(a: Float32Array, i: number, b: Float32Array, j: number): number {
  const ax = a[i * 2]
  const bx = b[j * 2]
  if (Number.isNaN(ax) || Number.isNaN(bx)) return NaN
  const dot = ax * bx + a[i * 2 + 1] * b[j * 2 + 1]
  return Math.acos(Math.max(-1, Math.min(1, dot)))
}

/** Compares live camera frames with the reference, frame by frame. */
export class LiveMatcher {
  private spec: SkeletonSpec
  private leniency: number
  private delay: number
  private alpha: number
  private limbNames: string[]
  private limbOf: string[]
  private recent: Float32Array[] = []
  private level: Record<string, number> = {}
  private bands: LiveBands = {}
  /** Running evidence for the take being danced as a mirror image (positive) or not. */
  private mirrorVote = 0

  constructor(opts: LiveOptions = {}) {
    this.spec = opts.spec ?? VISION_19
    this.leniency = opts.leniencyDegrees ?? 45
    this.delay = Math.max(1, opts.delayFrames ?? 6)
    this.alpha = opts.smoothing ?? 0.35
    this.limbNames = Object.keys(this.spec.limbs)
    this.limbOf = limbOfBone(this.spec)
  }

  /** True once the live dancer looks like a mirror image of the reference. */
  get mirrored(): boolean {
    return this.mirrorVote > 0
  }

  reset(): void {
    this.recent = []
    this.level = {}
    this.bands = {}
    this.mirrorVote = 0
  }

  /**
   * Adds one live frame and the reference frame showing now; returns the colour per limb, named
   * as the live dancer's own limbs. Limbs not seen in both keep no colour.
   */
  push(reference: LiveFrame | null, live: LiveFrame): LiveBands {
    if (reference) {
      this.recent.push(frameDirections(reference, this.spec))
      if (this.recent.length > this.delay) this.recent.shift()
    }
    if (this.recent.length === 0) return this.bands
    const plain = frameDirections(live, this.spec, false)
    const flipped = frameDirections(live, this.spec, true)
    const a = this.limbScores(plain)
    const b = this.limbScores(flipped)
    const total = (s: Record<string, number>) =>
      Object.values(s).reduce((x, y) => x + (Number.isNaN(y) ? 0 : y), 0)
    const diff = total(b) - total(a)
    if (Number.isFinite(diff)) this.mirrorVote = Math.max(-8, Math.min(8, this.mirrorVote + Math.sign(diff) * Math.min(1, Math.abs(diff) * 4)))
    const scores = this.mirrored ? b : a

    const next: LiveBands = {}
    for (const name of this.limbNames) {
      const s = scores[name]
      if (Number.isNaN(s)) continue
      const prev = this.level[name]
      const lvl = prev === undefined ? s : prev + this.alpha * (s - prev)
      this.level[name] = lvl
      const pct = lvl * 100
      const old = this.bands[this.ownName(name)]
      // Hysteresis: a colour changes only when the level is clearly past the line.
      let band: 0 | 1 | 2 = pct >= 72 ? 2 : pct >= 47 ? 1 : 0
      if (old !== undefined && band !== old) {
        const line = Math.max(band, old) === 2 ? 72 : 47
        if (Math.abs(pct - line) < 4) band = old
      }
      next[this.ownName(name)] = band
    }
    this.bands = next
    return next
  }

  /** Seen in a mirror, the reference's left arm is the live dancer's right. */
  private ownName(name: string): string {
    if (!this.mirrored) return name
    if (name.startsWith("left")) return `right${name.slice(4)}`
    if (name.startsWith("right")) return `left${name.slice(5)}`
    return name
  }

  /** Per limb, the best match against the recent reference frames, 0..1, NaN if unseen. */
  private limbScores(live: Float32Array): Record<string, number> {
    const out: Record<string, number> = {}
    for (const name of this.limbNames) out[name] = NaN
    for (const name of this.limbNames) {
      let best = NaN
      for (const ref of this.recent) {
        let s = 0
        let n = 0
        this.spec.bones.forEach((_, k) => {
          if (this.limbOf[k] !== name) return
          const ang = angle(ref, k, live, k)
          if (Number.isNaN(ang)) return
          s += boneMatch(ang, this.leniency)
          n++
        })
        if (n > 0 && !(s / n <= best)) best = s / n
      }
      out[name] = best
    }
    return out
  }
}
