/**
 * Body poses found on the phone with Apple's Vision (build 3 and later), saved per session so each
 * video is read once. Points are 0..1 from the top-left of the upright picture.
 */
import { File } from "expo-file-system"

import { getSession, updateSession, writeSessionFile, type Session, type Take } from "./sessions"
import MirrorStudio, { type PoseTrack } from "../../modules/mirror-studio"

/** About 12 looks a second keeps lines smooth and a 3-minute video readable in well under a minute. */
export const POSE_FPS = 12
export const JOINT_COUNT = 19

/** Bones as joint index pairs, in the order the native module returns joints. */
export const BONES: readonly [number, number][] = [
  [5, 6],
  [5, 7],
  [6, 8],
  [8, 10],
  [7, 9],
  [9, 11],
  [5, 12],
  [12, 13],
  [12, 14],
  [13, 15],
  [15, 17],
  [14, 16],
  [16, 18],
  [0, 5],
  [6, 7],
  [13, 14],
]

export type { PoseTrack }

/** True on builds that carry the pose and export module. */
export const studioAvailable = MirrorStudio !== null

/** The frame nearest `time`, or null if none is within a third of a second. */
export function poseAt(track: PoseTrack | null | undefined, time: number): number[] | null {
  if (!track || track.times.length === 0 || track.times.length !== track.frames.length) return null
  let lo = 0
  let hi = track.times.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (track.times[mid] < time) lo = mid + 1
    else hi = mid
  }
  let best = lo
  if (lo > 0 && Math.abs(track.times[lo - 1] - time) < Math.abs(track.times[lo] - time))
    best = lo - 1
  if (Math.abs(track.times[best] - time) > 0.35) return null
  const f = track.frames[best]
  return f && f.length === JOINT_COUNT * 3 ? f : null
}

const cache = new Map<string, PoseTrack>()

export function readPoses(uri: string | undefined): PoseTrack | null {
  if (!uri) return null
  const hit = cache.get(uri)
  if (hit) return hit
  try {
    const f = new File(uri)
    if (!f.exists) return null
    const track = JSON.parse(f.textSync()) as PoseTrack
    if (!Array.isArray(track.times) || !Array.isArray(track.frames)) return null
    cache.set(uri, track)
    return track
  } catch {
    return null
  }
}

function round(track: PoseTrack): PoseTrack {
  const r = (n: number) => Math.round(n * 1000) / 1000
  return {
    times: track.times.map(r),
    frames: track.frames.map((f) => f.map(r)),
    width: track.width,
    height: track.height,
  }
}

const running = new Map<string, Promise<PoseTrack | null>>()

async function detectOnce(key: string, uri: string, save: (t: PoseTrack) => void) {
  const existing = running.get(key)
  if (existing) return existing
  const job = (async () => {
    if (!MirrorStudio) return null
    try {
      const track = round(await MirrorStudio.detectPosesAsync(uri, POSE_FPS))
      save(track)
      return track
    } catch {
      return null
    } finally {
      running.delete(key)
    }
  })()
  running.set(key, job)
  return job
}

/** The reference dancer's poses, read now if they haven't been. Null for music or on old builds. */
export async function ensureReferencePoses(sessionId: string): Promise<PoseTrack | null> {
  const s = getSession(sessionId)
  if (!s || s.kind === "audio") return null
  const saved = readPoses(s.refPosesUri)
  if (saved) return saved
  return detectOnce(`ref:${sessionId}`, s.videoUri, (track) => {
    const uri = writeSessionFile(sessionId, "reference.poses.json", JSON.stringify(track))
    cache.set(uri, track)
    updateSession(sessionId, { refPosesUri: uri })
  })
}

/** A take's poses, read now if they haven't been. */
export async function ensureTakePoses(
  sessionId: string,
  takeId: string,
): Promise<PoseTrack | null> {
  const s = getSession(sessionId)
  const take = s?.takes.find((t) => t.id === takeId)
  if (!s || !take) return null
  const saved = readPoses(take.posesUri)
  if (saved) return saved
  return detectOnce(`take:${takeId}`, take.uri, (track) => {
    const uri = writeSessionFile(sessionId, `take-${takeId}.poses.json`, JSON.stringify(track))
    cache.set(uri, track)
    const now = getSession(sessionId)
    if (!now) return
    updateSession(sessionId, {
      takes: now.takes.map((t: Take) => (t.id === takeId ? { ...t, posesUri: uri } : t)),
    })
  })
}

export function referencePoses(s: Session): PoseTrack | null {
  return readPoses(s.refPosesUri)
}
