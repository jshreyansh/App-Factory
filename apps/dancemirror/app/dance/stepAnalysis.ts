/**
 * Analyze steps: reads the music's beat and the dancer's moves together, on the phone, and splits
 * the dance where the moves change, landing each cut on a beat. Marks placed by hand are kept.
 *
 * Uploading only finds the beat, quietly; nothing is split until the dancer taps Analyze steps.
 */
import { analyzeSteps, type StepDensity } from "@app-factory/movement-engine"

import { load, save } from "@/utils/storage"

import { analyzeVideoBeats } from "./analyze"
import { getSession, updateSession, type BeatInfo, type Session } from "./sessions"
import { ensureReferencePoses } from "./skeleton"
import { beatBoundaries, cleanBoundaries, nearestBeatIndex } from "./steps"

export type { StepDensity }

const beatJobs = new Map<string, Promise<BeatInfo | null>>()

/**
 * The session's beat grid, found once and saved. Safe to call from several places at once.
 * Returns null when the video has no steady beat (or no sound).
 */
export function sessionBeats(sessionId: string): Promise<BeatInfo | null> {
  const s = getSession(sessionId)
  if (!s) return Promise.resolve(null)
  if (s.beatChecked) return Promise.resolve(s.beat)
  const running = beatJobs.get(sessionId)
  if (running) return running
  const job = analyzeVideoBeats(s.videoUri)
    .then((r) => {
      const now = getSession(sessionId)
      if (!now) return null
      if (r.detected) {
        const beat = { bpm: r.bpm, beats: r.beats, confidence: r.confidence }
        const dur = r.duration || 0
        updateSession(sessionId, {
          beatChecked: true,
          beat,
          ...(dur > 0 && !now.duration ? { duration: dur } : {}),
        })
        return beat
      }
      updateSession(sessionId, { beatChecked: true, beat: null })
      return null
    })
    .catch(() => null)
    .finally(() => beatJobs.delete(sessionId))
  beatJobs.set(sessionId, job)
  return job
}

// ---------- how long Analyze steps takes on this phone ----------
// Reading the moves is most of the work and grows with the video's length, so the phone's speed
// is kept as seconds of work per second of video, measured on every full run.
const RATE_KEY = "dancemirror.analyze_rate.v1"
/** Start Analyze steps by itself only when it should be done within about this many seconds. */
export const AUTO_ANALYZE_SECONDS = 8

/** A first guess before this phone has been timed: newer phones read video faster. */
export function defaultAnalyzeRate(yearClass: number | null | undefined): number {
  if (!yearClass) return 0.16
  if (yearClass >= 2022) return 0.12
  if (yearClass >= 2019) return 0.18
  return 0.3
}

export function analyzeRate(yearClass?: number | null): number {
  const r = load<number>(RATE_KEY)
  return typeof r === "number" && r > 0 && r < 5 ? r : defaultAnalyzeRate(yearClass)
}

/** Remember a timed run (a running average, so one slow run doesn't decide everything). */
export function recordAnalyzeRun(seconds: number, videoSeconds: number): void {
  if (!(videoSeconds > 3) || !(seconds > 0)) return
  const measured = seconds / videoSeconds
  const prev = load<number>(RATE_KEY)
  save(RATE_KEY, typeof prev === "number" && prev > 0 ? prev * 0.6 + measured * 0.4 : measured)
}

/** Whether a dance of this length should be analyzed by itself as soon as it opens. */
export function shouldAutoAnalyze(videoSeconds: number, rate: number): boolean {
  return videoSeconds > 0 && videoSeconds * rate <= AUTO_ANALYZE_SECONDS
}

/**
 * Marks placed by hand while Analyze steps was running: each one is kept, and an analyzed cut
 * within half a second of it gives way.
 */
export function mergeLateMarks(boundaries: number[], late: number[], duration: number): number[] {
  if (!late.length) return boundaries
  const kept = boundaries.filter((b) => late.every((m) => Math.abs(m - b) >= 0.5))
  return cleanBoundaries([...kept, ...late], duration)
}

export type AnalyzeOutcome =
  | {
      ok: true
      session: Session
      /** "moves" when the dancer's body was read; "beat" when only the music was used. */
      from: "moves" | "beat"
      count: number
    }
  | { ok: false; reason: "no-video" | "nothing-found" }

/** Beats per step when only the music can be used. */
const BEATS_PER_STEP: Record<StepDensity, number> = { more: 4, normal: 8, fewer: 16 }

/** Marks the dancer placed by hand in this session, kept through every re-analysis. */
export function handMarks(s: Session): number[] {
  if (s.manualMarks) return s.manualMarks
  return s.stepsFrom === "manual" ? s.boundaries : []
}

export async function analyzeSessionSteps(
  sessionId: string,
  density: StepDensity = "normal",
): Promise<AnalyzeOutcome> {
  const start = getSession(sessionId)
  if (!start) return { ok: false, reason: "no-video" }
  const manual = handMarks(start)
  const [beat, poses] = await Promise.all([
    sessionBeats(sessionId),
    start.kind === "audio" ? Promise.resolve(null) : ensureReferencePoses(sessionId),
  ])
  const s = getSession(sessionId)
  if (!s) return { ok: false, reason: "no-video" }
  const duration = s.duration || poses?.times[poses.times.length - 1] || 0
  if (!(duration > 0)) return { ok: false, reason: "nothing-found" }

  // Let the screen show "Reading the moves…" before the work runs on this thread.
  await new Promise((resolve) => setTimeout(resolve, 16))

  // Marks the dancer added while this ran are kept too.
  const late = () => {
    const now = getSession(sessionId)
    return now ? handMarks(now).filter((m) => !manual.includes(m)) : []
  }

  if (poses) {
    const result = analyzeSteps({ track: poses, duration, music: beat, density, manual })
    if (result.ok) {
      const added = late()
      const boundaries = mergeLateMarks(result.boundaries, added, duration)
      const next = updateSession(sessionId, {
        boundaries,
        stepsFrom: "analyzed",
        stepDensity: density,
        stepRepeats: added.length ? undefined : result.repeats,
        manualMarks: [...manual, ...added],
      })
      if (next) return { ok: true, session: next, from: "moves", count: boundaries.length + 1 }
    }
  }

  if (beat && beat.beats.length > 1) {
    const anchor = nearestBeatIndex(beat.beats, 0)
    const auto = beatBoundaries(beat.beats, anchor, BEATS_PER_STEP[density], duration)
    const added = late()
    const hand = [...manual, ...added]
    const kept = auto.filter((b) => hand.every((m) => Math.abs(m - b) >= (60 / beat.bpm) * 0.5))
    const boundaries = cleanBoundaries([...hand, ...kept], duration)
    const next = updateSession(sessionId, {
      boundaries,
      stepsFrom: "analyzed",
      stepDensity: density,
      stepRepeats: undefined,
      manualMarks: hand,
    })
    if (next) return { ok: true, session: next, from: "beat", count: boundaries.length + 1 }
  }
  return { ok: false, reason: "nothing-found" }
}
