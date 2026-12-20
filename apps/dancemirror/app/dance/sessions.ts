/**
 * Practice sessions, kept on the phone only.
 * Metadata lives in MMKV; videos and takes are files in the app's documents folder.
 */
import { Directory, File, Paths } from "expo-file-system"

import { load, save } from "@/utils/storage"

import { isLeftoverUri } from "./leftovers"

export type Take = {
  id: string
  uri: string
  createdAt: number
  /**
   * Reference time at the take's first frame (measured while recording, so it can sit a little
   * after the marked start), and where the segment ended.
   */
  segmentStart: number
  segmentEnd: number
  /** The start the dancer picked, when it differs from `segmentStart`; a retake loops from here. */
  markedStart?: number
  speed: number
  /** JSON file of this take's body poses, once found. */
  posesUri?: string
  /** Short score summary, once the take has been judged. The full result is in `scoreUri`. */
  score?: TakeSummary
  scoreUri?: string
  /** Judging was tried and couldn't finish (no body seen, too short, old build). */
  scoreFailed?: boolean
}

export type TakeSummary = {
  score: number
  label: "Great" | "Good" | "Needs work"
  reason: string
  /** Index of the weakest step, among the session's steps when the take was judged. */
  weakestStep: number | null
  mirrored: boolean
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
  /** "analyzed" when Analyze steps read the moves and the beat together. */
  stepsFrom: "none" | "beats" | "manual" | "analyzed"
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
  /** Marks placed by hand; Analyze steps keeps them. */
  manualMarks?: number[]
  /** How finely Analyze steps last split the dance. */
  stepDensity?: "fewer" | "normal" | "more"
  /** Per step, the index of an earlier step it repeats, from Analyze steps. */
  stepRepeats?: (number | null)[]
  /** Analyze steps already started by itself once for this dance (never again on its own). */
  autoAnalyzed?: boolean
}

const KEY = "dancemirror.sessions.v1"
const INTRO_KEY = "dancemirror.intro_seen.v1"
const COUNTDOWN_KEY = "dancemirror.countdown_seconds.v1"
const SKELETON_KEY = "dancemirror.show_skeleton.v1"
const LIVE_SCORE_KEY = "dancemirror.live_score.v1"
const LOOP_REST_KEY = "dancemirror.loop_rest.v1"

/** A 5-6-7-8 count-in before each repeat of a looping step. On by default, remembered. */
export function getLoopRest(): boolean {
  return load<boolean>(LOOP_REST_KEY) !== false
}

export function setLoopRest(on: boolean): void {
  save(LOOP_REST_KEY, on)
}

const COMPARE_SKELETON_KEY = "dancemirror.compare_skeleton.v1"

/** Coloured skeleton lines in Compare: on unless turned off there. */
export function getCompareSkeleton(): boolean {
  return load<boolean>(COMPARE_SKELETON_KEY) !== false
}

export function setCompareSkeleton(on: boolean): void {
  save(COMPARE_SKELETON_KEY, on)
}

/** The Score switch on the record screen: live colours while recording. On by default, remembered. */
export function getLiveScore(): boolean {
  return load<boolean>(LIVE_SCORE_KEY) !== false
}

export function setLiveScore(on: boolean): void {
  save(LIVE_SCORE_KEY, on)
}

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
    dropSource(sourceUri)
    return dest.uri
  }
  const dest = new File(dir, `${name}.mp4`)
  if (dest.exists) dest.delete()
  new File(sourceUri).copy(dest)
  dropSource(sourceUri)
  return dest.uri
}

/** A fresh recording or picked video is copied into the practice; its temporary copy can go. */
function dropSource(sourceUri: string) {
  if (!isLeftoverUri(sourceUri)) return
  try {
    const f = new File(sourceUri)
    if (f.exists) f.delete()
  } catch {
    // Leftovers are also cleared at launch and from Settings.
  }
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
      for (const uri of [take.uri, take.posesUri, take.scoreUri]) {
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

/**
 * True for names a phone or app gives a file, like "FWA_89CD7C52-6AFE-44…", "IMG_4821",
 * "RPReplay_Final1702" or a long hex id. Those read badly as a dance's title.
 */
export function looksLikeFileName(title: string): boolean {
  const t = title.trim()
  if (!t) return true
  if (/^(img|vid|fwa|mov|rpreplay|trim|screen ?recording|pxl|dsc|video)[\s_\-.]*[\w-]*$/i.test(t))
    return true
  if (/[0-9a-f]{8}-?[0-9a-f]{4}/i.test(t)) return true
  if (/[0-9a-f]{12,}/i.test(t)) return true
  // Mostly digits and separators, like "20251217_184501".
  const letters = t.replace(/[^a-z]/gi, "").length
  return t.length >= 8 && letters / t.length < 0.25
}

/** "18 Dec" in the phone's own date style. */
export function shortDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short" })
  } catch {
    const d = new Date(ms)
    const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")
    return `${d.getDate()} ${months[d.getMonth()]}`
  }
}

/** A readable title for a new session: the file's own name when it reads well, else "Dance · 18 Dec". */
export function defaultTitle(
  fileName: string | undefined,
  kind: "video" | "audio",
  now: number,
  takenTitles: string[],
): string {
  const name = fileName?.replace(/\.[a-z0-9]+$/i, "").trim()
  if (name && !looksLikeFileName(name)) return name
  const base = `${kind === "audio" ? "Song" : "Dance"} · ${shortDate(now)}`
  if (!takenTitles.includes(base)) return base
  let n = 2
  while (takenTitles.includes(`${base} (${n})`)) n++
  return `${base} (${n})`
}

/** The name shown for a session; older sessions saved under a raw file name get a dated one. */
export function displayTitle(
  s: Pick<Session, "title" | "isSample" | "kind" | "createdAt">,
): string {
  if (s.isSample) return "Sample dance"
  if (!looksLikeFileName(s.title)) return s.title
  return `${s.kind === "audio" ? "Song" : "Dance"} · ${shortDate(s.createdAt)}`
}

export function renameSession(id: string, title: string): Session | undefined {
  const clean = title.trim().slice(0, 60)
  if (!clean) return getSession(id)
  return updateSession(id, { title: clean })
}

/** Names for a list of sessions; two that would read the same get (2), (3) in the order they were added. */
export function displayTitles(list: Session[]): Record<string, string> {
  const out: Record<string, string> = {}
  const seen: Record<string, number> = {}
  for (const s of [...list].sort((a, b) => a.createdAt - b.createdAt)) {
    const name = displayTitle(s)
    seen[name] = (seen[name] ?? 0) + 1
    out[s.id] = seen[name] > 1 ? `${name} (${seen[name]})` : name
  }
  return out
}
