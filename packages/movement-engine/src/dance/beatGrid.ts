/**
 * The dance layer's sense of time: beats from the music when there are some, otherwise from the
 * body's own bounce, plus which beats are the 1 and 5 of an eight-count.
 */
import { bounceSignal } from "../core/features"
import { dominantPeriod } from "../core/signal"
import type { Clip } from "../core/types"

export type MusicBeats = { bpm: number; beats: number[]; confidence: number }

export type BeatGrid = {
  beats: number[]
  /** Seconds between beats. */
  period: number
  bpm: number
  source: "music" | "body"
  /** Index into `beats` of a beat that counts as 1 (or 5). */
  downbeat: number
  confidence: number
}

/** Beats from the up-and-down bounce of the hips and shoulders, for clips with no usable music. */
export function bodyBeats(clip: Clip, minBpm = 70, maxBpm = 170): MusicBeats | null {
  if (clip.frameCount < clip.fps * 4) return null
  const sig = bounceSignal(clip)
  const minLag = (60 / maxBpm) * clip.fps
  const maxLag = (60 / minBpm) * clip.fps
  const { lag, strength } = dominantPeriod(sig, minLag, maxLag)
  if (!(lag > 0) || strength < 0.25) return null
  // Phase: beats fall where the body is lowest (largest y), on average.
  let bestPhase = 0
  let best = -Infinity
  const steps = Math.max(1, Math.round(lag))
  for (let p = 0; p < steps; p++) {
    let s = 0
    let n = 0
    for (let t = p; t < sig.length; t += lag) {
      s += sig[Math.round(t)] ?? 0
      n++
    }
    if (n && s / n > best) {
      best = s / n
      bestPhase = p
    }
  }
  const beats: number[] = []
  for (let t = bestPhase; t < clip.frameCount; t += lag) beats.push(clip.start + t / clip.fps)
  const period = lag / clip.fps
  return { bpm: 60 / period, beats, confidence: Math.min(1, strength) }
}

/** Strongest move change within half a beat of `time`, fading with distance. */
export function changeNear(
  changes: number[],
  fps: number,
  start: number,
  time: number,
  period: number,
): number {
  const centre = (time - start) * fps
  const reach = Math.max(1, (period / 2) * fps)
  let best = 0
  for (let i = Math.max(0, Math.floor(centre - reach)); i <= Math.min(changes.length - 1, Math.ceil(centre + reach)); i++) {
    const fade = 1 - (0.5 * Math.abs(i - centre)) / reach
    best = Math.max(best, changes[i] * fade)
  }
  return best
}

/**
 * The beat grid for a clip: music beats if given, else the body's bounce. The downbeat is the
 * phase of a four-beat cycle where moves change most, since steps tend to start on 1 and 5.
 */
export function buildBeatGrid(
  clip: Clip,
  changes: number[],
  music: MusicBeats | null | undefined,
): BeatGrid | null {
  let source: BeatGrid["source"] = "music"
  let base = music && music.beats.length >= 8 ? music : null
  if (!base) {
    base = bodyBeats(clip)
    source = "body"
  }
  if (!base || base.beats.length < 4) return null
  const beats = base.beats
  const period = 60 / base.bpm
  let downbeat = 0
  let best = -Infinity
  for (let p = 0; p < 4; p++) {
    let s = 0
    let n = 0
    for (let i = p; i < beats.length; i += 4) {
      s += changeNear(changes, clip.fps, clip.start, beats[i], period)
      n++
    }
    if (n && s / n > best) {
      best = s / n
      downbeat = p
    }
  }
  return { beats, period, bpm: base.bpm, source, downbeat, confidence: base.confidence }
}

/** Where a beat falls in the eight-count: 1 to 8. */
export function countOf(grid: BeatGrid, beatIndex: number): number {
  return ((((beatIndex - grid.downbeat) % 8) + 8) % 8) + 1
}
