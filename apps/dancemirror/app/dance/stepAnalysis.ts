/**
 * Analyze steps: reads the music's beat and the dancer's moves together, on the phone, and splits
 * the dance where the moves change, landing each cut on a beat. Marks placed by hand are kept.
 *
 * Uploading only finds the beat, quietly; nothing is split until the dancer taps Analyze steps.
 */
import { analyzeSteps, type StepDensity } from "@app-factory/movement-engine"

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

  if (poses) {
    const result = analyzeSteps({ track: poses, duration, music: beat, density, manual })
    if (result.ok) {
      const next = updateSession(sessionId, {
        boundaries: result.boundaries,
        stepsFrom: "analyzed",
        stepDensity: density,
        stepRepeats: result.repeats,
        manualMarks: manual,
      })
      if (next)
        return { ok: true, session: next, from: "moves", count: result.boundaries.length + 1 }
    }
  }

  if (beat && beat.beats.length > 1) {
    const anchor = nearestBeatIndex(beat.beats, 0)
    const auto = beatBoundaries(beat.beats, anchor, BEATS_PER_STEP[density], duration)
    const kept = auto.filter((b) => manual.every((m) => Math.abs(m - b) >= (60 / beat.bpm) * 0.5))
    const boundaries = cleanBoundaries([...manual, ...kept], duration)
    const next = updateSession(sessionId, {
      boundaries,
      stepsFrom: "analyzed",
      stepDensity: density,
      stepRepeats: undefined,
      manualMarks: manual,
    })
    if (next) return { ok: true, session: next, from: "beat", count: boundaries.length + 1 }
  }
  return { ok: false, reason: "nothing-found" }
}
