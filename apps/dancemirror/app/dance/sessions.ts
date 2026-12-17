/**
 * Practice sessions, kept on the phone only.
 * Metadata lives in MMKV; videos and takes are files in the app's documents folder.
 */
import { Directory, File, Paths } from "expo-file-system"

import { load, save } from "@/utils/storage"

export type Take = {
  id: string
  uri: string
  createdAt: number
  /** Reference segment the take was recorded against. */
  segmentStart: number
  segmentEnd: number
  speed: number
  /** JSON file of this take's body poses, once found. */
  posesUri?: string
}

export type BeatInfo = {
  bpm: number
  beats: number[]
  confidence: number
}

export type SavedLoop = {
  id: string
  name: string
  start: number
  end: number
}

export type Session = {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  /** Local copy of the reference video. */
  videoUri: string
  duration: number
  /** Inner step boundaries, seconds. */
  boundaries: number[]
  stepsFrom: "none" | "beats" | "manual"
  beat: BeatInfo | null
  /** Beat analysis finished (found or not). */
  beatChecked: boolean
  mirrored: boolean
  speed: number
  trim: { start: number; end: number } | null
  loops: SavedLoop[]
  takes: Take[]
  isSample?: boolean
  /** "audio" when the reference is a music file: a poster shows where the video would be. */
  kind?: "video" | "audio"
  /** Cover art from the music file, copied into the session folder. */
  posterUri?: string
  artist?: string
  /** JSON file of the reference dancer's body poses, once found. */
  refPosesUri?: string
}

const KEY = "dancemirror.sessions.v1"
const INTRO_KEY = "dancemirror.intro_seen.v1"
const COUNTDOWN_KEY = "dancemirror.countdown_seconds.v1"
const SKELETON_KEY = "dancemirror.show_skeleton.v1"

/** Skeleton lines over the dancers, while practising, recording and comparing. Off by default. */
export function getShowSkeleton(): boolean {
  return load<boolean>(SKELETON_KEY) === true
}

export function setShowSkeleton(on: boolean): void {
  save(SKELETON_KEY, on)
}

/**
 * How the dancer is counted in before recording: 0 is a dance count-in, "5, 6, 7, 8";
 * 1 to 10 is a countdown in seconds, like 6, 5, 4, 3, 2, 1.
 */
export type CountdownSeconds = number
export const COUNT_IN = 0
export const MAX_COUNTDOWN = 10

export function hasSeenIntro(): boolean {
  return load<boolean>(INTRO_KEY) === true
}

export function markIntroSeen(): void {
  save(INTRO_KEY, true)
}

export function getCountdownSeconds(): CountdownSeconds {
  const v = load<number>(COUNTDOWN_KEY)
  if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_COUNTDOWN) return v
  return COUNT_IN
}

export function setCountdownSeconds(seconds: CountdownSeconds): void {
  save(COUNTDOWN_KEY, Math.max(0, Math.min(MAX_COUNTDOWN, Math.round(seconds))))
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

export function listSessions(): Session[] {
  const all = load<Session[]>(KEY) ?? []
  return all
    .map((s) => ({ ...s, loops: Array.isArray(s.loops) ? s.loops : [] }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export function getSession(id: string): Session | undefined {
  return listSessions().find((s) => s.id === id)
}

export function saveSession(session: Session): void {
  const all = listSessions().filter((s) => s.id !== session.id)
  save(KEY, [{ ...session, updatedAt: Date.now() }, ...all])
}

export function updateSession(id: string, patch: Partial<Session>): Session | undefined {
  const current = getSession(id)
  if (!current) return undefined
  const next = { ...current, ...patch }
  saveSession(next)
  return next
}

function sessionDir(id: string): Directory {
  return new Directory(Paths.document, "sessions", id)
}

function ensureDir(dir: Directory) {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
}

/** Copies a picked video into the session's own folder so it survives the picker cache being cleared. */
export function storeReferenceVideo(sessionId: string, sourceUri: string): string {
  try {
    return copyInto(sessionId, sourceUri, "reference")
  } catch {
    // Web preview has no documents folder: keep the picked URI.
    return sourceUri
  }
}

function copyInto(sessionId: string, sourceUri: string, name: string): string {
  const root = new Directory(Paths.document, "sessions")
  ensureDir(root)
  const dir = sessionDir(sessionId)
  ensureDir(dir)
  if (name === "reference") {
    const ext = sourceUri.split("?")[0].split(".").pop()?.toLowerCase()
    const safeExt = ext && /^[a-z0-9]{2,4}$/.test(ext) ? ext : "mp4"
    const dest = new File(dir, `reference.${safeExt}`)
    if (dest.exists) dest.delete()
    new File(sourceUri).copy(dest)
    return dest.uri
  }
  const dest = new File(dir, `${name}.mp4`)
  if (dest.exists) dest.delete()
  new File(sourceUri).copy(dest)
  return dest.uri
}

/** Copies a file (cover art, pose data) into the session folder under `name`. */
export function storeSessionFile(sessionId: string, sourceUri: string, name: string): string {
  const dir = sessionDir(sessionId)
  ensureDir(dir)
  const dest = new File(dir, name)
  if (dest.exists) dest.delete()
  new File(sourceUri).copy(dest)
  return dest.uri
}

/** Writes text into the session folder under `name` and returns its URI. */
export function writeSessionFile(sessionId: string, name: string, text: string): string {
  const dir = sessionDir(sessionId)
  ensureDir(dir)
  const dest = new File(dir, name)
  if (dest.exists) dest.delete()
  dest.create()
  dest.write(text)
  return dest.uri
}

export function storeTake(sessionId: string, takeId: string, sourceUri: string): string {
  try {
    return copyInto(sessionId, sourceUri, `take-${takeId}`)
  } catch {
    return sourceUri
  }
}

export function deleteSession(id: string): void {
  save(
    KEY,
    listSessions().filter((s) => s.id !== id),
  )
  try {
    const dir = sessionDir(id)
    if (dir.exists) dir.delete()
  } catch {
    // The files may already be gone.
  }
}

export function deleteTake(sessionId: string, takeId: string): void {
  const s = getSession(sessionId)
  if (!s) return
  const take = s.takes.find((t) => t.id === takeId)
  updateSession(sessionId, { takes: s.takes.filter((t) => t.id !== takeId) })
  try {
    if (take) {
      for (const uri of [take.uri, take.posesUri]) {
        if (!uri) continue
        const f = new File(uri)
        if (f.exists) f.delete()
      }
    }
  } catch {
    // ignore
  }
}

export function makeSession(input: {
  id: string
  title: string
  videoUri: string
  duration: number
  isSample?: boolean
  kind?: "video" | "audio"
  posterUri?: string
  artist?: string
}): Session {
  const now = Date.now()
  return {
    id: input.id,
    title: input.title,
    createdAt: now,
    updatedAt: now,
    videoUri: input.videoUri,
    duration: input.duration,
    boundaries: [],
    stepsFrom: "none",
    beat: null,
    beatChecked: false,
    mirrored: false,
    speed: 1,
    trim: null,
    loops: [],
    takes: [],
    isSample: input.isSample,
    kind: input.kind ?? "video",
    posterUri: input.posterUri,
    artist: input.artist,
  }
}
