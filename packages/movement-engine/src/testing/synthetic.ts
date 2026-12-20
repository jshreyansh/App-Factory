/**
 * A stick-figure dancer for tests: known moves on a known beat, so tests can check that steps,
 * timing and scores come out where they should.
 */
import type { PoseTrack } from "../core/types"

export type Move = (phase: number) => {
  /** Angles in radians, 0 pointing down, positive towards the picture's right. */
  lUpper: number
  lFore: number
  rUpper: number
  rFore: number
  lThigh: number
  lShin: number
  rThigh: number
  rShin: number
}

const TAU = Math.PI * 2

/** A few clearly different moves; phase runs 0..1 over one beat. */
export const MOVES: Record<string, Move> = {
  armsUp: (p) => ({
    lUpper: Math.PI * 0.9 + 0.2 * Math.sin(TAU * p),
    lFore: Math.PI,
    rUpper: -Math.PI * 0.9 - 0.2 * Math.sin(TAU * p),
    rFore: -Math.PI,
    lThigh: 0.1,
    lShin: 0.1,
    rThigh: -0.1,
    rShin: -0.1,
  }),
  armsOut: (p) => ({
    lUpper: Math.PI / 2,
    lFore: Math.PI / 2 + 0.6 * Math.sin(TAU * p),
    rUpper: -Math.PI / 2,
    rFore: -Math.PI / 2 - 0.6 * Math.sin(TAU * p),
    lThigh: 0.15,
    lShin: 0.15,
    rThigh: -0.15,
    rShin: -0.15,
  }),
  kick: (p) => ({
    lUpper: 0.3,
    lFore: 0.3,
    rUpper: -0.3,
    rFore: -0.3,
    lThigh: 0.1 + Math.max(0, Math.sin(TAU * p)) * 1.2,
    lShin: 0.1 + Math.max(0, Math.sin(TAU * p)) * 0.6,
    rThigh: -0.1,
    rShin: -0.1,
  }),
  punch: (p) => ({
    lUpper: Math.PI / 2 + 0.8 * Math.sin(TAU * p),
    lFore: Math.PI / 2 + 0.8 * Math.sin(TAU * p),
    rUpper: -0.4,
    rFore: -1.6,
    lThigh: 0.3,
    lShin: -0.1,
    rThigh: -0.3,
    rShin: 0.1,
  }),
}

export type Routine = { move: keyof typeof MOVES; beats: number }[]

export type SynthOptions = {
  bpm?: number
  fps?: number
  /** Seconds the dancer is late compared with the routine. */
  delay?: number
  /** Mirror the figure (left and right swapped and flipped), as when dancing facing the coach. */
  mirror?: boolean
  /** Joints hidden (confidence 0), for out-of-frame tests. */
  hide?: number[]
  /** Movement size: 1 normal, 0.5 half-hearted. */
  energy?: number
  /** Seconds of standing still before the routine starts. */
  intro?: number
  /** Random jitter added to points. */
  noise?: number
  seed?: number
}

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32 - 0.5
  }
}

export function routineLength(routine: Routine, bpm: number): number {
  return (routine.reduce((a, r) => a + r.beats, 0) * 60) / bpm
}

/** Times, in seconds, where each move in the routine starts (after any intro). */
export function moveStarts(routine: Routine, bpm: number, intro = 0): number[] {
  const out: number[] = []
  let t = intro
  for (const r of routine) {
    out.push(t)
    t += (r.beats * 60) / bpm
  }
  return out
}

export function synthTrack(routine: Routine, opts: SynthOptions = {}): PoseTrack {
  const bpm = opts.bpm ?? 120
  const fps = opts.fps ?? 12
  const period = 60 / bpm
  const intro = opts.intro ?? 0
  const energy = opts.energy ?? 1
  const noise = opts.noise ?? 0.002
  const rand = rng(opts.seed ?? 7)
  const total = intro + routineLength(routine, bpm) + (opts.delay ?? 0) + 0.5
  const starts = moveStarts(routine, bpm, intro)
  const times: number[] = []
  const frames: number[][] = []
  const width = 720
  const height = 1280
  const aspect = width / height
  const rest = MOVES.kick(0)
  for (let i = 0; i * (1 / fps) <= total; i++) {
    const t = i / fps
    const local = t - (opts.delay ?? 0)
    let k = -1
    for (let s = 0; s < starts.length; s++) if (local >= starts[s]) k = s
    const dancing = k >= 0 && local < starts[starts.length - 1] + (routine[routine.length - 1].beats * 60) / bpm
    const phase = (((local - intro) / period) % 1 + 1) % 1
    const raw = dancing ? MOVES[routine[k].move](phase) : rest
    const a = Object.fromEntries(
      Object.entries(raw).map(([key, v]) => [key, (rest as Record<string, number>)[key] + (v - (rest as Record<string, number>)[key]) * energy]),
    ) as ReturnType<Move>
    const bounce = dancing ? 0.012 * Math.cos(TAU * phase) * -1 : 0
    // Points in "true" units (x already times aspect), y down.
    const cx = 0.5 * aspect
    const neck = [cx, 0.32 + bounce]
    const root = [cx, 0.55 + bounce]
    const pts: number[][] = new Array(19)
    const at = (p: number[], ang: number, len: number) => [p[0] + Math.sin(ang) * len, p[1] + Math.cos(ang) * len]
    pts[5] = neck
    pts[12] = root
    pts[0] = [cx, neck[1] - 0.07]
    pts[1] = [cx - 0.015, neck[1] - 0.08]
    pts[2] = [cx + 0.015, neck[1] - 0.08]
    pts[3] = [cx - 0.03, neck[1] - 0.075]
    pts[4] = [cx + 0.03, neck[1] - 0.075]
    // Person facing the camera: their left is the picture's right.
    pts[6] = [cx + 0.06, neck[1]]
    pts[7] = [cx - 0.06, neck[1]]
    pts[8] = at(pts[6], a.lUpper, 0.1)
    pts[10] = at(pts[8], a.lFore, 0.09)
    pts[9] = at(pts[7], a.rUpper, 0.1)
    pts[11] = at(pts[9], a.rFore, 0.09)
    pts[13] = [cx + 0.04, root[1]]
    pts[14] = [cx - 0.04, root[1]]
    pts[15] = at(pts[13], a.lThigh, 0.12)
    pts[17] = at(pts[15], a.lShin, 0.12)
    pts[16] = at(pts[14], a.rThigh, 0.12)
    pts[18] = at(pts[16], a.rShin, 0.12)
    const frame: number[] = []
    for (let j = 0; j < 19; j++) {
      let p = pts[j]
      if (opts.mirror) {
        const pairs: Record<number, number> = { 1: 2, 2: 1, 3: 4, 4: 3, 6: 7, 7: 6, 8: 9, 9: 8, 10: 11, 11: 10, 13: 14, 14: 13, 15: 16, 16: 15, 17: 18, 18: 17 }
        // A mirror image: the figure flipped; the person's labels stay anatomical.
        const src = pts[pairs[j] ?? j]
        p = [2 * cx - src[0], src[1]]
      }
      const hidden = opts.hide?.includes(j)
      frame.push(
        hidden ? 0 : (p[0] + rand() * noise) / aspect,
        hidden ? 0 : p[1] + rand() * noise,
        hidden ? 0 : 0.9,
      )
    }
    times.push(Math.round(t * 1000) / 1000)
    frames.push(frame)
  }
  return { times, frames, width, height }
}

/** Beats of the routine's music, starting at the routine's start. */
export function synthBeats(routine: Routine, bpm = 120, intro = 0) {
  const n = routine.reduce((a, r) => a + r.beats, 0)
  return { bpm, confidence: 0.9, beats: Array.from({ length: n + 1 }, (_, i) => intro + (i * 60) / bpm) }
}
