/**
 * Judging a take: after recording, the take's moves are read on the phone and compared with the
 * reference dancer's, step by step. The summary is saved on the take; the full result (per-step
 * scores, score line, limb colours) is a JSON file next to it.
 */
import { File } from "expo-file-system"
import { rankTakes, scoreTake, type TakeScore } from "@app-factory/movement-engine"
import { track } from "@app-factory/telemetry"

import {
  getSession,
  updateSession,
  writeSessionFile,
  type Take,
  type TakeSummary,
} from "./sessions"
import { ensureReferencePoses, ensureTakePoses, studioAvailable } from "./skeleton"
import { stepsFromBoundaries } from "./steps"

export type { TakeScore }

const listeners = new Set<(sessionId: string, takeId: string) => void>()

/** Called when a take's score is saved, so open screens can show it. */
export function onTakeScored(fn: (sessionId: string, takeId: string) => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

const cache = new Map<string, TakeScore>()

/** The full result for a take, if it has been judged. */
export function readTakeScore(take: Take | undefined): TakeScore | null {
  if (!take?.scoreUri) return null
  const hit = cache.get(take.scoreUri)
  if (hit) return hit
  try {
    const f = new File(take.scoreUri)
    if (!f.exists) return null
    const parsed = JSON.parse(f.textSync()) as TakeScore
    if (parsed.version !== 1) return null
    cache.set(take.scoreUri, parsed)
    return parsed
  } catch {
    return null
  }
}

/** Take ids, best score first. */
export function rankedTakeIds(takes: Take[]): string[] {
  return rankTakes(takes.map((t) => ({ id: t.id, score: t.score?.score })))
}

/** The best take's id, once at least two takes have scores. */
export function bestTakeId(takes: Take[]): string | null {
  const ranked = rankedTakeIds(takes)
  return ranked.length >= 2 ? ranked[0] : null
}

const running = new Map<string, Promise<TakeSummary | null>>()

/** Judges a take in the background (reads poses first if needed). Safe to call more than once. */
export function scoreTakeInBackground(
  sessionId: string,
  takeId: string,
): Promise<TakeSummary | null> {
  if (!studioAvailable) return Promise.resolve(null)
  const existing = running.get(takeId)
  if (existing) return existing
  const job = (async () => {
    const s = getSession(sessionId)
    const take = s?.takes.find((t) => t.id === takeId)
    if (!s || !take || s.kind === "audio") return null
    if (take.score && readTakeScore(take)) return take.score
    const [ref, mine] = await Promise.all([
      ensureReferencePoses(sessionId),
      ensureTakePoses(sessionId, takeId),
    ])
    // Yield once so the screen can draw before the comparison runs.
    await new Promise((resolve) => setTimeout(resolve, 16))
    const now = getSession(sessionId)
    if (!now || !now.takes.some((t) => t.id === takeId)) return null
    const result =
      ref && mine
        ? scoreTake({
            reference: ref,
            take: mine,
            segment: { start: take.segmentStart, end: take.segmentEnd },
            recordedSpeed: take.speed || 1,
            steps: judgingSteps(now.boundaries, now.duration, take),
            beatPeriod: now.beat && now.beat.bpm > 0 ? 60 / now.beat.bpm : null,
          })
        : null
    if (!result) {
      patchTake(sessionId, takeId, { scoreFailed: true })
      track("take_score_failed", { reason: ref && mine ? "no_match" : "no_poses" })
      return null
    }
    const uri = writeSessionFile(sessionId, `take-${takeId}.score.json`, JSON.stringify(result))
    cache.set(uri, result)
    const summary: TakeSummary = {
      score: result.score,
      label: result.label,
      reason: result.reason,
      weakestStep: result.weakestStep,
      mirrored: result.mirrored,
    }
    patchTake(sessionId, takeId, { score: summary, scoreUri: uri, scoreFailed: false })
    track("take_scored", {
      score: result.score,
      label: result.label,
      mirrored: result.mirrored,
      seen: result.seen,
      steps: result.steps.length,
    })
    listeners.forEach((fn) => fn(sessionId, takeId))
    return summary
  })()
    .catch(() => null)
    .finally(() => running.delete(takeId))
  running.set(takeId, job)
  return job
}

/** True while a take is being judged. */
export function isScoring(takeId: string): boolean {
  return running.has(takeId)
}

/**
 * The steps a take is judged by: the session's own steps, or, when it has none, pieces of about
 * two seconds across the recorded part so the take still gets per-part feedback.
 */
function judgingSteps(boundaries: number[], duration: number, take: Take) {
  if (boundaries.length > 0 && duration > 0) return stepsFromBoundaries(boundaries, duration)
  const len = take.segmentEnd - take.segmentStart
  const count = Math.max(1, Math.round(len / 2))
  const piece = len / count
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    start: take.segmentStart + i * piece,
    end: take.segmentStart + (i + 1) * piece,
  }))
}

function patchTake(sessionId: string, takeId: string, patch: Partial<Take>) {
  const s = getSession(sessionId)
  if (!s) return
  updateSession(sessionId, {
    takes: s.takes.map((t) => (t.id === takeId ? { ...t, ...patch } : t)),
  })
}
