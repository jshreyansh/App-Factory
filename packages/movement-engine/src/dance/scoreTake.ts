/**
 * Scores a recorded take against the reference: shape per step, timing as a separate note,
 * energy, mirror detected by itself, and steady per-limb colours for playback.
 */
import { bandedDtw } from "../core/align"
import { cleanTrack, mirrorClip } from "../core/clean"
import { boneDirections, motionEnergy, type Directions } from "../core/features"
import {
  DEFAULT_SCORE,
  matchFrames,
  referenceWeights,
  steadyBands,
  type ScoreSettings,
} from "../core/score"
import { median, percentile } from "../core/signal"
import { VISION_19 } from "../core/skeletons"
import type { Clip, PoseTrack, SkeletonSpec } from "../core/types"

export type TakeLabel = "Great" | "Good" | "Needs work"

export type StepScore = {
  index: number
  start: number
  end: number
  score: number | null
  /** Positive means late, in beats when the beat is known, else seconds. */
  timing: number | null
  /** Take's movement compared with the reference, 1 is the same. */
  energy: number | null
  note: string | null
}

export type LimbColours = {
  names: string[]
  /** Take-video times, seconds. */
  times: number[]
  /** Per limb, one character per time: "2" good, "1" close, "0" off, "-" unknown. */
  bands: string[]
}

export type TakeScore = {
  version: 1
  score: number
  label: TakeLabel
  reason: string
  mirrored: boolean
  /** Median timing over the take; positive is late. */
  timing: number
  timingUnit: "beats" | "seconds"
  energy: number
  /** Share of the body the camera saw, 0..1. */
  seen: number
  steps: StepScore[]
  weakestStep: number | null
  /** Score every half second of the reference, for the score line; null where unseen. */
  line: (number | null)[]
  lineStep: number
  limbs: LimbColours
}

export type ScoreInput = {
  reference: PoseTrack
  take: PoseTrack
  /** Part of the reference the take was recorded against, reference seconds. */
  segment: { start: number; end: number }
  /** Speed the reference played at while recording (0.5 is half speed). */
  recordedSpeed: number
  /** Every step of the reference, reference seconds. */
  steps: { start: number; end: number }[]
  /** Seconds between beats, if known, so timing reads in beats. */
  beatPeriod?: number | null
  settings?: Partial<ScoreSettings>
  spec?: SkeletonSpec
}

/** Core bones count 1.5x, as in iDance. */
const CORE_WEIGHTS: Record<number, number> = { 6: 1.5, 14: 1.5, 15: 1.5 }

const LIMB_WORDS: Record<string, string> = {
  leftArm: "left arm",
  rightArm: "right arm",
  leftLeg: "left leg",
  rightLeg: "right leg",
  body: "body",
}

/** Directions of `other` at each reference frame time, through a time map. */
function resampleDirections(other: Directions, otherClip: Clip, times: number[]): Directions {
  const B = other.boneCount
  const data = new Float32Array(times.length * B * 2).fill(NaN)
  times.forEach((t, i) => {
    const j = Math.round((t - otherClip.start) * otherClip.fps)
    if (j < 0 || j >= other.frameCount) return
    data.set(other.data.subarray(j * B * 2, (j + 1) * B * 2), i * B * 2)
  })
  return { boneCount: B, frameCount: times.length, data }
}

function sliceDirections(d: Directions, from: number, to: number): Directions {
  const B = d.boneCount
  return { boneCount: B, frameCount: to - from, data: d.data.slice(from * B * 2, to * B * 2) }
}

export function labelFor(score: number): TakeLabel {
  return score >= 80 ? "Great" : score >= 62 ? "Good" : "Needs work"
}

function formatTiming(t: number, unit: "beats" | "seconds"): string {
  const late = t > 0 ? "late" : "early"
  const a = Math.abs(t)
  if (unit === "beats") {
    if (a < 0.375) return `a quarter beat ${late}`
    if (a < 0.75) return `half a beat ${late}`
    return `about ${Math.round(a)} beat${Math.round(a) === 1 ? "" : "s"} ${late}`
  }
  return `${a.toFixed(1)}s ${late}`
}

export function scoreTake(input: ScoreInput): TakeScore | null {
  const spec = input.spec ?? VISION_19
  const settings: ScoreSettings = { ...DEFAULT_SCORE, boneWeights: CORE_WEIGHTS, ...input.settings }
  const speed = input.recordedSpeed > 0 ? input.recordedSpeed : 1
  const refClip = cleanTrack(input.reference, spec)
  const takeClip = cleanTrack(input.take, spec, { fps: refClip.fps })
  const fps = refClip.fps
  const i0 = Math.max(0, Math.round((input.segment.start - refClip.start) * fps))
  const i1 = Math.min(refClip.frameCount, Math.round((input.segment.end - refClip.start) * fps) + 1)
  const n = i1 - i0
  if (n < fps || takeClip.frameCount < fps) return null

  const refAll = boneDirections(refClip)
  const ref = sliceDirections(refAll, i0, i1)
  const weights = referenceWeights(spec, ref, fps, settings)
  const refTimes = Array.from({ length: n }, (_, i) => refClip.start + (i0 + i) / fps)
  const takeTimeOf = (refTime: number) => (refTime - input.segment.start) / speed
  const band = Math.max(2, Math.round(fps * 0.5))

  // Try the take as recorded and seen in a mirror, on the opening seconds, and keep the better.
  const variants = [
    { mirrored: false, clip: takeClip },
    { mirrored: true, clip: mirrorClip(takeClip) },
  ]
  const probe = Math.min(n, Math.round(fps * 8))
  let chosen = variants[0]
  let chosenDirs: Directions | null = null
  let bestProbe = -Infinity
  for (const v of variants) {
    const dirs = resampleDirections(boneDirections(v.clip), v.clip, refTimes.map(takeTimeOf))
    const al = bandedDtw(probe, probe, (i, j) => {
      const m = matchFrames(spec, ref, i, dirs, j, weights, settings)
      return Number.isNaN(m.score) ? 0.6 : 1 - m.score
    }, band)
    const score = 1 - al.cost
    // Prefer the take as recorded unless the mirror is clearly better.
    if (score > bestProbe + (v.mirrored ? 0.03 : 0)) {
      bestProbe = score
      chosen = v
      chosenDirs = dirs
    }
  }
  const take = chosenDirs as Directions
  const al = bandedDtw(n, n, (i, j) => {
    const m = matchFrames(spec, ref, i, take, j, weights, settings)
    return Number.isNaN(m.score) ? 0.6 : 1 - m.score
  }, band)

  const refEnergyAll = motionEnergy(refClip)
  const takeEnergyRaw = motionEnergy(chosen.clip)
  const frameScores: number[] = []
  const seenShares: number[] = []
  const offsets: number[] = []
  const refEnergy: number[] = []
  const takeEnergy: number[] = []
  const limbNames = Object.keys(spec.limbs)
  const limbSeries: number[][] = limbNames.map(() => [])
  for (let i = 0; i < n; i++) {
    const j = al.match[i]
    const m = matchFrames(spec, ref, i, take, j, weights, settings)
    frameScores.push(Number.isNaN(m.score) ? NaN : m.score * 100)
    seenShares.push(m.seen)
    offsets.push((j - i) / fps)
    refEnergy.push(refEnergyAll[i0 + i] ?? 0)
    const tj = Math.round((takeTimeOf(refTimes[j]) - chosen.clip.start) * fps)
    takeEnergy.push((takeEnergyRaw[tj] ?? 0) / speed)
    limbNames.forEach((name, k) => {
      const bones = spec.limbs[name].filter((b) => spec.compareBones.includes(b))
      let s = 0
      let c = 0
      for (const b of bones) {
        if (Number.isNaN(m.bones[b])) continue
        s += m.bones[b]
        c++
      }
      limbSeries[k].push(c > 0 ? (s / c) * 100 : NaN)
    })
  }

  const finite = frameScores.filter((s) => Number.isFinite(s))
  if (finite.length < fps * 0.5) return null
  const overall = Math.round(finite.reduce((a, b) => a + b, 0) / finite.length)
  const unit: "beats" | "seconds" = input.beatPeriod && input.beatPeriod > 0 ? "beats" : "seconds"
  const toUnit = (sec: number) => (unit === "beats" ? sec / (input.beatPeriod as number) : sec)
  const movingLevel = percentile(refEnergy, 40)
  const movingOffsets = offsets.filter((_, i) => refEnergy[i] >= movingLevel)
  const timing = toUnit(median(movingOffsets.length ? movingOffsets : offsets))
  const energyRatio = (lo: number, hi: number) => {
    const r = percentile(refEnergy.slice(lo, hi), 90)
    const t = percentile(takeEnergy.slice(lo, hi), 90)
    return r > 0.05 ? t / r : null
  }
  const energy = energyRatio(0, n) ?? 1
  const seen = seenShares.reduce((a, b) => a + b, 0) / Math.max(1, n)

  const worstLimb = (lo: number, hi: number) => {
    let worst: string | null = null
    let low = Infinity
    limbNames.forEach((name, k) => {
      if (name === "body") return
      const vals = limbSeries[k].slice(lo, hi).filter((v) => Number.isFinite(v))
      if (vals.length < 2) return
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length
      if (mean < low) {
        low = mean
        worst = name
      }
    })
    return worst
  }

  // Seen in a mirror, the dancer's left arm is the user's right: name limbs as the user's own.
  const ownLimb = (name: string) =>
    chosen.mirrored ? name.replace(/^left/, "\u0000").replace(/^right/, "left").replace(/^\u0000/, "right") : name

  const steps: StepScore[] = []
  input.steps.forEach((s, index) => {
    const start = Math.max(s.start, input.segment.start)
    const end = Math.min(s.end, input.segment.end)
    if (end - start < 0.25) return
    const lo = Math.max(0, Math.round((start - refClip.start) * fps) - i0)
    const hi = Math.min(n, Math.round((end - refClip.start) * fps) - i0)
    if (hi - lo < 2) return
    const vals = frameScores.slice(lo, hi).filter((v) => Number.isFinite(v))
    const score = vals.length >= 2 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
    const offs = offsets.slice(lo, hi).filter((_, k) => refEnergy[lo + k] >= movingLevel)
    const t = offs.length ? toUnit(median(offs)) : null
    const e = energyRatio(lo, hi)
    let note: string | null = null
    if (score === null) note = "out of frame"
    else if (t !== null && Math.abs(t) >= (unit === "beats" ? 0.25 : 0.15)) note = formatTiming(t, unit)
    else if (score < 75) {
      if (e !== null && e < 0.7) note = "softer than the dancer"
      else {
        const limb = worstLimb(lo, hi)
        if (limb) note = `check your ${LIMB_WORDS[ownLimb(limb)]}`
      }
    }
    steps.push({ index, start, end, score, timing: t, energy: e, note })
  })

  const scored = steps.filter((s) => s.score !== null)
  const weakest = scored.length > 1 ? scored.reduce((a, b) => ((b.score as number) < (a.score as number) ? b : a)) : null
  let reason: string
  if (seen < 0.8) reason = "Keep your whole body in frame"
  else if (weakest && (weakest.score as number) < overall - 5 && weakest.note)
    reason = `Step ${weakest.index + 1}: ${weakest.note}`
  else if (Math.abs(timing) >= (unit === "beats" ? 0.25 : 0.15)) reason = `Overall ${formatTiming(timing, unit)}`
  else if (energy < 0.7) reason = "Moves softer than the dancer"
  else if (overall >= 80) reason = "Shapes and timing match well"
  else {
    const limb = worstLimb(0, n)
    reason = limb ? `Work on your ${LIMB_WORDS[ownLimb(limb)]}` : "Keep practising this part"
  }

  // Score line, every half second of the reference.
  const lineStep = 0.5
  const per = Math.max(1, Math.round(fps * lineStep))
  const line: (number | null)[] = []
  for (let a = 0; a < n; a += per) {
    const vals = frameScores.slice(a, a + per).filter((v) => Number.isFinite(v))
    line.push(vals.length ? Math.round(vals.reduce((x, y) => x + y, 0) / vals.length) : null)
  }

  // Steady colours per limb, timed to the take video.
  const hold = Math.max(1, Math.round(fps * 0.25))
  const bands = limbSeries.map((series) =>
    steadyBands(series, hold)
      .map((b) => (b < 0 ? "-" : String(b)))
      .join(""),
  )
  const times = al.match.map((j) => Math.round(takeTimeOf(refTimes[j]) * 100) / 100)

  return {
    version: 1,
    score: overall,
    label: labelFor(overall),
    reason,
    mirrored: chosen.mirrored,
    timing: Math.round(timing * 100) / 100,
    timingUnit: unit,
    energy: Math.round(energy * 100) / 100,
    seen: Math.round(seen * 100) / 100,
    steps,
    weakestStep: weakest ? weakest.index : null,
    line,
    lineStep,
    limbs: { names: limbNames.map(ownLimb), times, bands },
  }
}

/** Take ids best first; ties keep recording order. */
export function rankTakes(takes: { id: string; score: number | null | undefined }[]): string[] {
  return takes
    .map((t, order) => ({ ...t, order }))
    .filter((t) => typeof t.score === "number")
    .sort((a, b) => (b.score as number) - (a.score as number) || a.order - b.order)
    .map((t) => t.id)
}

/** Colour band of each limb at a take time, or null if unknown. */
export function limbBandsAt(limbs: LimbColours, time: number): Record<string, 0 | 1 | 2> | null {
  const { times } = limbs
  if (times.length === 0) return null
  let lo = 0
  let hi = times.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] < time) lo = mid + 1
    else hi = mid
  }
  if (Math.abs(times[lo] - time) > 0.4) return null
  const out: Record<string, 0 | 1 | 2> = {}
  limbs.names.forEach((name, k) => {
    const ch = limbs.bands[k]?.[lo]
    if (ch === "0" || ch === "1" || ch === "2") out[name] = Number(ch) as 0 | 1 | 2
  })
  return out
}
