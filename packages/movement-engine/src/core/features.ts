/**
 * What the engine measures in each frame: bone directions (size and position don't matter),
 * body size and centre, how fast the body moves, and the up-and-down bounce.
 */
import { median } from "./signal"
import { STRIDE, type Clip } from "./types"

/** Unit direction of every bone per frame: [dx, dy] pairs, NaN where a bone isn't seen. */
export type Directions = {
  boneCount: number
  frameCount: number
  /** frameCount × boneCount × 2 */
  data: Float32Array
}

export function boneDirections(clip: Clip): Directions {
  const { spec } = clip
  const J = spec.joints.length
  const B = spec.bones.length
  const data = new Float32Array(clip.frameCount * B * 2).fill(NaN)
  for (let i = 0; i < clip.frameCount; i++) {
    for (let b = 0; b < B; b++) {
      const [p, q] = spec.bones[b]
      const op = (i * J + p) * STRIDE
      const oq = (i * J + q) * STRIDE
      if (clip.data[op + 2] <= 0 || clip.data[oq + 2] <= 0) continue
      const dx = clip.data[oq] - clip.data[op]
      const dy = clip.data[oq + 1] - clip.data[op + 1]
      const len = Math.hypot(dx, dy)
      if (!(len > 1e-6)) continue
      const o = (i * B + b) * 2
      data[o] = dx / len
      data[o + 1] = dy / len
    }
  }
  return { boneCount: B, frameCount: clip.frameCount, data }
}

/** Mean of a set of joints in one frame, or null if none were seen. */
export function jointsMean(clip: Clip, frame: number, joints: readonly number[]) {
  const J = clip.spec.joints.length
  let x = 0
  let y = 0
  let n = 0
  for (const j of joints) {
    const o = (frame * J + j) * STRIDE
    if (clip.data[o + 2] <= 0) continue
    x += clip.data[o]
    y += clip.data[o + 1]
    n++
  }
  return n > 0 ? { x: x / n, y: y / n } : null
}

/** Typical torso length over the clip, the yardstick for everything measured in "bodies". */
export function bodyScale(clip: Clip): number {
  const lens: number[] = []
  for (let i = 0; i < clip.frameCount; i++) {
    const top = jointsMean(clip, i, clip.spec.torsoTop)
    const bottom = jointsMean(clip, i, clip.spec.torsoBottom)
    if (top && bottom) lens.push(Math.hypot(top.x - bottom.x, top.y - bottom.y))
  }
  const m = median(lens)
  return m > 1e-4 ? m : 0.25
}

/** Fraction of compared bones seen in each frame. */
export function visibility(clip: Clip, dirs: Directions = boneDirections(clip)): number[] {
  const bones = clip.spec.compareBones
  const out: number[] = []
  for (let i = 0; i < dirs.frameCount; i++) {
    let seen = 0
    for (const b of bones) if (!Number.isNaN(dirs.data[(i * dirs.boneCount + b) * 2])) seen++
    out.push(bones.length ? seen / bones.length : 0)
  }
  return out
}

/**
 * How fast the body moves in each frame, in torso lengths a second, averaged over the joints
 * seen in both this frame and the last. Frame 0 copies frame 1.
 */
export function motionEnergy(clip: Clip, scale = bodyScale(clip)): number[] {
  const J = clip.spec.joints.length
  const out = new Array<number>(clip.frameCount).fill(0)
  for (let i = 1; i < clip.frameCount; i++) {
    let sum = 0
    let n = 0
    for (let j = 0; j < J; j++) {
      const a = ((i - 1) * J + j) * STRIDE
      const b = (i * J + j) * STRIDE
      if (clip.data[a + 2] <= 0 || clip.data[b + 2] <= 0) continue
      sum += Math.hypot(clip.data[b] - clip.data[a], clip.data[b + 1] - clip.data[a + 1])
      n++
    }
    out[i] = n > 0 ? ((sum / n) * clip.fps) / scale : 0
  }
  if (out.length > 1) out[0] = out[1]
  return out
}

/**
 * How fast each bone turns, per frame, in radians a second. NaN where unseen.
 * Used to find which limbs the reference is moving.
 */
export function boneTurnSpeed(dirs: Directions, fps: number): Float32Array {
  const B = dirs.boneCount
  const out = new Float32Array(dirs.frameCount * B).fill(NaN)
  for (let i = 1; i < dirs.frameCount; i++) {
    for (let b = 0; b < B; b++) {
      const a = ((i - 1) * B + b) * 2
      const c = (i * B + b) * 2
      const ax = dirs.data[a]
      const cx = dirs.data[c]
      if (Number.isNaN(ax) || Number.isNaN(cx)) continue
      const dot = Math.max(-1, Math.min(1, ax * cx + dirs.data[a + 1] * dirs.data[c + 1]))
      out[i * B + b] = Math.acos(dot) * fps
    }
  }
  return out
}

/**
 * Vertical position of the body's centre per frame, in torso lengths with the slow drift
 * removed, so knee bounces show as a wave. Positive is down. Unseen frames are 0.
 */
export function bounceSignal(clip: Clip, scale = bodyScale(clip)): number[] {
  const raw: number[] = []
  let last = 0
  for (let i = 0; i < clip.frameCount; i++) {
    const c = jointsMean(clip, i, [...clip.spec.centre, ...clip.spec.torsoTop])
    if (c) last = c.y
    raw.push(last / scale)
  }
  const r = Math.max(1, Math.round(clip.fps * 0.6))
  const out: number[] = []
  for (let i = 0; i < raw.length; i++) {
    let s = 0
    let n = 0
    for (let k = Math.max(0, i - r); k <= Math.min(raw.length - 1, i + r); k++) {
      s += raw[k]
      n++
    }
    out.push(raw[i] - s / n)
  }
  return out
}

/** Angle between two unit directions in radians, or NaN if either is missing. */
export function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  if (Number.isNaN(ax) || Number.isNaN(bx)) return NaN
  return Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by)))
}
