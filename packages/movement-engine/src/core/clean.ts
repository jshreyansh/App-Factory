/**
 * Turns raw poses into a clean clip: a steady frame rate, low-confidence joints dropped,
 * short gaps filled and jitter smoothed (One-Euro filter, as the iDance backend used).
 */
import { STRIDE, type Clip, type PoseTrack, type SkeletonSpec } from "./types"

export type CleanOptions = {
  /** Joints below this confidence count as not seen. */
  minConfidence?: number
  /** Frames a second for the clip; defaults to the track's own rate. */
  fps?: number
  /** Longest gap, in seconds, filled by drawing a straight line. */
  maxGap?: number
  /** One-Euro settings; set `smooth: false` to skip. */
  smooth?: boolean
  minCutoff?: number
  beta?: number
}

/** The track's typical frame rate, from the median gap between frames. */
export function trackFps(track: PoseTrack): number {
  const gaps: number[] = []
  for (let i = 1; i < track.times.length; i++) {
    const g = track.times[i] - track.times[i - 1]
    if (g > 0) gaps.push(g)
  }
  if (gaps.length === 0) return 12
  gaps.sort((a, b) => a - b)
  const g = gaps[gaps.length >> 1]
  return Math.max(1, Math.min(60, Math.round(1 / g)))
}

/** Raw track to an evenly sampled clip, before gap filling and smoothing. */
export function resample(track: PoseTrack, spec: SkeletonSpec, opts: CleanOptions = {}): Clip {
  const J = spec.joints.length
  const minConf = opts.minConfidence ?? 0.2
  const fps = opts.fps ?? trackFps(track)
  const aspect = track.width > 0 && track.height > 0 ? track.width / track.height : 1
  const times = track.times
  const n0 = times.length
  if (n0 === 0) return { spec, fps, start: 0, frameCount: 0, data: new Float32Array(0) }
  const start = times[0]
  const end = times[n0 - 1]
  const frameCount = Math.max(1, Math.floor((end - start) * fps + 1e-6) + 1)
  const data = new Float32Array(frameCount * J * STRIDE)
  const jointAt = (fi: number, j: number): [number, number, number] | null => {
    const f = track.frames[fi]
    if (!f || f.length < J * STRIDE) return null
    const c = f[j * STRIDE + 2]
    if (!(c >= minConf)) return null
    return [f[j * STRIDE] * aspect, f[j * STRIDE + 1], c]
  }
  const maxReach = 1.5 / fps
  let k = 0
  for (let i = 0; i < frameCount; i++) {
    const t = start + i / fps
    while (k + 1 < n0 && times[k + 1] <= t) k++
    const k2 = Math.min(n0 - 1, k + 1)
    const span = times[k2] - times[k]
    const w = span > 0 ? Math.max(0, Math.min(1, (t - times[k]) / span)) : 0
    for (let j = 0; j < J; j++) {
      const a = jointAt(k, j)
      const b = jointAt(k2, j)
      let p: [number, number, number] | null = null
      if (a && b) {
        p = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, Math.min(a[2], b[2])]
      } else if (a && Math.abs(t - times[k]) <= maxReach) p = a
      else if (b && Math.abs(times[k2] - t) <= maxReach) p = b
      if (!p) continue
      const o = (i * J + j) * STRIDE
      data[o] = p[0]
      data[o + 1] = p[1]
      data[o + 2] = p[2]
    }
  }
  return { spec, fps, start, frameCount, data }
}

/** Fills each joint's missing runs no longer than `maxGap` seconds with a straight line. */
export function fillGaps(clip: Clip, maxGap = 0.5): Clip {
  const J = clip.spec.joints.length
  const data = clip.data.slice()
  const maxFrames = Math.max(1, Math.round(maxGap * clip.fps))
  for (let j = 0; j < J; j++) {
    let last = -1
    for (let i = 0; i < clip.frameCount; i++) {
      const o = (i * J + j) * STRIDE
      if (data[o + 2] <= 0) continue
      const gap = i - last - 1
      if (last >= 0 && gap > 0 && gap <= maxFrames) {
        const a = (last * J + j) * STRIDE
        for (let g = 1; g <= gap; g++) {
          const w = g / (gap + 1)
          const q = ((last + g) * J + j) * STRIDE
          data[q] = data[a] + (data[o] - data[a]) * w
          data[q + 1] = data[a + 1] + (data[o + 1] - data[a + 1]) * w
          data[q + 2] = Math.min(data[a + 2], data[o + 2]) * 0.8
        }
      }
      last = i
    }
  }
  return { ...clip, data }
}

/** One-Euro filter on every joint: steady when still, quick when moving. */
export function smoothOneEuro(clip: Clip, minCutoff = 1.2, beta = 0.4, dCutoff = 1): Clip {
  const J = clip.spec.joints.length
  const data = clip.data.slice()
  const dt = 1 / clip.fps
  const alpha = (cutoff: number) => {
    const tau = 1 / (2 * Math.PI * cutoff)
    return 1 / (1 + tau / dt)
  }
  for (let j = 0; j < J; j++) {
    for (let axis = 0; axis < 2; axis++) {
      let prevX = NaN
      let prevDx = 0
      for (let i = 0; i < clip.frameCount; i++) {
        const o = (i * J + j) * STRIDE
        if (data[o + 2] <= 0) {
          prevX = NaN
          prevDx = 0
          continue
        }
        const x = data[o + axis]
        if (!Number.isFinite(prevX)) {
          prevX = x
          continue
        }
        const dx = (x - prevX) / dt
        const ad = alpha(dCutoff)
        const edx = prevDx + ad * (dx - prevDx)
        const a = alpha(minCutoff + beta * Math.abs(edx))
        const fx = prevX + a * (x - prevX)
        data[o + axis] = fx
        prevX = fx
        prevDx = edx
      }
    }
  }
  return { ...clip, data }
}

/** Raw track to a clean, evenly sampled clip. */
export function cleanTrack(track: PoseTrack, spec: SkeletonSpec, opts: CleanOptions = {}): Clip {
  let clip = resample(track, spec, opts)
  clip = fillGaps(clip, opts.maxGap ?? 0.5)
  if (opts.smooth !== false) clip = smoothOneEuro(clip, opts.minCutoff, opts.beta)
  return clip
}

/** Frame index nearest a time in the source video, or -1 if outside the clip. */
export function frameAt(clip: Clip, time: number): number {
  const i = Math.round((time - clip.start) * clip.fps)
  return i >= 0 && i < clip.frameCount ? i : -1
}

/** The clip seen in a mirror: left and right swapped and the picture flipped. */
export function mirrorClip(clip: Clip, opts: { flip?: boolean; swap?: boolean } = {}): Clip {
  const flip = opts.flip ?? true
  const swap = opts.swap ?? true
  const J = clip.spec.joints.length
  const data = new Float32Array(clip.data.length)
  const map = Array.from({ length: J }, (_, j) => j)
  if (swap) {
    for (const [a, b] of clip.spec.mirrorPairs) {
      map[a] = b
      map[b] = a
    }
  }
  for (let i = 0; i < clip.frameCount; i++) {
    for (let j = 0; j < J; j++) {
      const src = (i * J + map[j]) * STRIDE
      const dst = (i * J + j) * STRIDE
      data[dst] = flip ? -clip.data[src] : clip.data[src]
      data[dst + 1] = clip.data[src + 1]
      data[dst + 2] = clip.data[src + 2]
    }
  }
  return { ...clip, data }
}
