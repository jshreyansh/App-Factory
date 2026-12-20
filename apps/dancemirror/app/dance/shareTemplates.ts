/**
 * Share templates: what each one shows and the spec the phone renders it from. Pure, so it can be
 * tested; the poses, bands and icon are gathered by share.ts.
 */
import type { Clip, MotionSpec } from "@app-factory/motion-cards"

import type { Session, Take } from "./sessions"
import { layoutScene } from "./shareLayouts"
import { stepsFromBoundaries } from "./steps"

/** Keeps long video titles to one line on the video. */
export function shortTitle(title: string, max = 26): string {
  const t = title.trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

export type TemplateId =
  "progress" | "beforeAfter" | "best" | "sideBySide" | "journey" | "step" | "mine"
export type SkeletonMode = "off" | "plain" | "colors"

export type TemplateInfo = {
  id: TemplateId
  name: string
  kind: "image" | "video"
  /** How many takes the template asks you to pick. */
  picks: 0 | 1 | 2
  blurb: string
  /** Shows the skeleton switch. */
  skeleton: boolean
  /** Two videos side by side: offers full videos or zoomed in. */
  layouts: boolean
}

const INFO: Record<TemplateId, TemplateInfo> = {
  progress: {
    id: "progress",
    name: "Progress",
    kind: "image",
    picks: 0,
    blurb: "Your score from first take to best, as a picture",
    skeleton: false,
    layouts: false,
  },
  beforeAfter: {
    id: "beforeAfter",
    name: "Before and after",
    kind: "video",
    picks: 2,
    blurb: "Your first and best take at the same moment",
    skeleton: true,
    layouts: true,
  },
  best: {
    id: "best",
    name: "Best take",
    kind: "video",
    picks: 1,
    blurb: "One take with the steps, then your progress",
    skeleton: true,
    layouts: false,
  },
  sideBySide: {
    id: "sideBySide",
    name: "Side by side",
    kind: "video",
    picks: 1,
    blurb: "The video and your take together",
    skeleton: true,
    layouts: true,
  },
  journey: {
    id: "journey",
    name: "Journey",
    kind: "video",
    picks: 0,
    blurb: "A few seconds of every take, getting better",
    skeleton: true,
    layouts: false,
  },
  step: {
    id: "step",
    name: "Step learned",
    kind: "video",
    picks: 1,
    blurb: "Your take, then the step you learned",
    skeleton: true,
    layouts: false,
  },
  mine: {
    id: "mine",
    name: "My take",
    kind: "video",
    picks: 1,
    blurb: "Just your take, as you recorded it",
    skeleton: false,
    layouts: false,
  },
}

export function templateInfo(id: TemplateId): TemplateInfo {
  return INFO[id]
}

/** Takes with a score, in the order they were danced. */
export function scoredTakes(session: Session): Take[] {
  return session.takes.filter((t) => typeof t.score?.score === "number")
}

/**
 * Which templates a session can make. One take: Step learned, Best take, Side by side.
 * Progress needs two scored takes, Before and after two takes, Journey three.
 */
export function availableTemplates(session: Session): TemplateInfo[] {
  const n = session.takes.length
  if (n === 0) return []
  if (n === 1) return [INFO.step, INFO.best, INFO.sideBySide, INFO.mine]
  const list: TemplateInfo[] = []
  if (scoredTakes(session).length >= 2) list.push(INFO.progress)
  list.push(INFO.beforeAfter, INFO.best, INFO.sideBySide)
  if (n >= 3) list.push(INFO.journey)
  list.push(INFO.mine)
  return list
}

/** Number of a take in the session, from 1. */
export function takeNumber(session: Session, take: Take): number {
  return session.takes.findIndex((t) => t.id === take.id) + 1
}

/** "Take 3 · best · 89": the take, whether it's the best, and its score when it has one. */
export function takeBadge(n: number, take: Take, isBest: boolean): string {
  const parts = [`Take ${n}`]
  if (isBest) parts.push("best")
  if (typeof take.score?.score === "number") parts.push(String(Math.round(take.score.score)))
  return parts.join(" · ")
}

/** The best take: highest score, the later one on a tie; the last take when none are scored. */
export function bestTake(session: Session): Take | undefined {
  let best: Take | undefined
  for (const t of session.takes) {
    const s = t.score?.score
    if (typeof s !== "number") continue
    if (!best || s >= (best.score?.score ?? -1)) best = t
  }
  return best ?? session.takes[session.takes.length - 1]
}

/** The takes a template starts with picked. */
export function defaultPicks(session: Session, id: TemplateId, current?: string): string[] {
  const takes = session.takes
  if (takes.length === 0) return []
  const best = bestTake(session)
  if (id === "beforeAfter") {
    const first = takes[0]
    const after = best && best.id !== first.id ? best : takes[takes.length - 1]
    return after.id === first.id ? [first.id] : [first.id, after.id]
  }
  if (id === "sideBySide" || id === "step" || id === "mine") {
    const pick = takes.find((t) => t.id === current) ?? best
    return pick ? [pick.id] : []
  }
  if (id === "best") return best ? [best.id] : []
  return []
}

const WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
]
function word(n: number): string {
  return WORDS[n] ?? String(n)
}
function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export type Point = { take: number; score: number }

/** One line about how the takes went, like "Take 3 dipped, then three better takes in a row." */
export function progressNote(points: Point[]): string {
  if (points.length < 2) return ""
  const first = points[0]
  let best = points[0]
  for (const p of points) if (p.score >= best.score) best = p
  if (best === first) return "Your first take is still your best. Plenty to build on."
  const last = points[points.length - 1]
  if (best === last) {
    let streak = 0
    for (let i = points.length - 1; i > 0 && points[i].score > points[i - 1].score; i--) streak++
    if (streak >= 2) {
      const start = points.length - 1 - streak
      const dipped = start > 0 && points[start].score < points[start - 1].score
      return dipped
        ? `Take ${points[start].take} dipped, then ${word(streak)} better takes in a row.`
        : `${capital(word(streak))} better takes in a row.`
    }
    return `Best on the last take, ${Math.round(best.score - first.score)} points up from the first.`
  }
  return `Best on take ${best.take}, ${Math.round(best.score - first.score)} points up from the first.`
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "today", "yesterday" or a date like "Dec 18". */
export function dayLabel(ms: number, now: number = Date.now()): string {
  const a = new Date(ms)
  const b = new Date(now)
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((day(b) - day(a)) / 86400000)
  if (diff === 0) return "today"
  if (diff === 1) return "yesterday"
  return `${MONTHS[a.getMonth()]} ${a.getDate()}`
}

export type Progress = {
  label: string
  from: number
  to: number
  points: Point[]
  bestTake: number
  subline: string
  note: string
  upto?: number
}

/** Score from the first scored take to the best, or null with fewer than two scored takes. */
export function progressData(session: Session, now: number = Date.now()): Progress | null {
  const points: Point[] = []
  session.takes.forEach((t, i) => {
    const s = t.score?.score
    if (typeof s === "number") points.push({ take: i + 1, score: Math.round(s) })
  })
  if (points.length < 2) return null
  let best = points[0]
  for (const p of points) if (p.score >= best.score) best = p
  const from = points[0].score
  const to = best.score
  const lastTake = session.takes[session.takes.length - 1]
  return {
    label: `${shortTitle(session.title, 22)} · ${dayLabel(lastTake?.createdAt ?? now, now)}`,
    from,
    to,
    points,
    bestTake: best.take,
    subline: to > from ? `in ${best.take} takes` : `best of ${session.takes.length} takes`,
    note: progressNote(points),
  }
}

// MARK: - Render spec

export type ClipSpec = Clip

/** What a scene shows. shareLayouts.ts turns it into layers. */
export type SceneContent = {
  /** "plain" is a take on its own, shown in the preview only; "My take" saves the file itself. */
  kind: "best" | "split" | "journey" | "progress" | "step" | "logo" | "plain"
  /** Split scenes: both videos whole, side by side, instead of filling the frame (build 8). */
  fit?: boolean
  duration: number
  clips?: ClipSpec[]
  audioStart?: number
  audioRate?: number
  title?: string
  leftLabel?: string
  rightLabel?: string
  badge?: string
  steps?: { at: number; label: string }[]
  caption?: string
  captionClock?: boolean
  intro?: "fade" | "open" | "slide" | "story"
  outro?: boolean
  storyCount?: number
  storyIndex?: number
  heading?: string
  headingSub?: string
  best?: boolean
  progress?: Progress
  endPanel?: "count" | "curve"
  endPanelAt?: number
  panelTitle?: string
  stepCard?: {
    label: string
    title: string
    accent: string
    count: number
    learned: number[]
    note: string
  }
}

export type ShareContent = {
  iconUri?: string
  audioUri?: string
  skeleton: SkeletonMode
  scenes: SceneContent[]
}

type Track = { times: number[]; frames: number[][] }
type Bands = { times: number[]; bands: string[] }

export type SpecInput = {
  session: Session
  template: TemplateId
  /** Take ids, as picked. */
  picks: string[]
  skeleton: SkeletonMode
  iconUri?: string
  referencePoses?: Track | null
  takePoses?: Record<string, Track | null | undefined>
  takeBands?: Record<string, Bands | null | undefined>
  /** Side by side and before and after: whole videos (true) or zoomed in to fill. */
  fit?: boolean
  now?: number
}

const CLIP_MAX = 10
const PROGRESS_CARD = 3.2
const LOGO_CARD = 1.3
const STEP_CARD = 2.8
const JOURNEY_SHOT = 2.4

/** Seconds of reference a take covers, and how long the take itself runs. */
function takeLength(t: Take): number {
  return Math.max(0, (t.segmentEnd - t.segmentStart) / (t.speed || 1))
}

/** Keeps the pose frames a clip needs, so the spec stays small. */
function trim(track: Track | null | undefined, from: number, to: number): Track | undefined {
  if (!track || track.times.length === 0) return undefined
  const times: number[] = []
  const frames: number[][] = []
  track.times.forEach((t, i) => {
    if (t >= from - 0.5 && t <= to + 0.5) {
      times.push(Math.round(t * 1000) / 1000)
      frames.push((track.frames[i] ?? []).map((v) => Math.round(v * 1000) / 1000))
    }
  })
  return times.length ? { times, frames } : undefined
}

function trimBands(b: Bands | null | undefined, from: number, to: number): Bands | undefined {
  if (!b || b.times.length === 0) return undefined
  const keep: number[] = []
  b.times.forEach((t, i) => {
    if (t >= from - 0.5 && t <= to + 0.5) keep.push(i)
  })
  if (!keep.length) return undefined
  return {
    times: keep.map((i) => b.times[i]),
    bands: b.bands.map((row) => keep.map((i) => row[i] ?? "-").join("")),
  }
}

/**
 * Step labels for a clip: `refAt(u)` gives the reference second shown at clip second `u`.
 * The first label sits at 0 for the step already under way.
 */
export function stepMarks(
  session: Session,
  refAt: (u: number) => number,
  duration: number,
): { at: number; label: string }[] {
  const steps = stepsFromBoundaries(session.boundaries ?? [], session.duration)
  if (steps.length < 2) return []
  const r0 = refAt(0)
  const r1 = refAt(duration)
  const perSecond = duration > 0 ? (r1 - r0) / duration : 1
  const marks: { at: number; label: string }[] = []
  for (const s of steps) {
    if (s.end <= r0 || s.start >= r1) continue
    const at = s.start <= r0 ? 0 : (s.start - r0) / (perSecond || 1)
    if (duration - at < 0.6) continue
    marks.push({ at: Math.round(at * 100) / 100, label: `Step ${s.index + 1} of ${steps.length}` })
  }
  return marks
}

function takeClip(
  input: SpecInput,
  t: Take,
  start: number,
  rate: number,
  length: number,
): ClipSpec {
  return {
    uri: t.uri,
    start,
    rate,
    poses: trim(input.takePoses?.[t.id], start, start + length * rate),
    bands:
      input.skeleton === "colors"
        ? trimBands(input.takeBands?.[t.id], start, start + length * rate)
        : undefined,
  }
}

function logo(audioStart: number | undefined): SceneContent {
  return { kind: "logo", duration: LOGO_CARD, audioStart, audioRate: 1 }
}

/**
 * Lines the takes up on the reference: one common stretch of the routine, the same moment in
 * each. Null when the takes don't share enough of it.
 */
export function commonWindow(takes: Take[], length: number): { start: number; end: number } | null {
  if (!takes.length) return null
  const start = Math.max(...takes.map((t) => t.segmentStart))
  const end = Math.min(...takes.map((t) => t.segmentEnd))
  if (end - start < Math.min(length, 1.5)) return null
  return { start, end }
}

/** Up to `max` takes for the journey: always the first, the best and the last. */
export function journeyTakes(session: Session, max = 6): Take[] {
  const takes = session.takes
  if (takes.length <= max) return takes
  const best = bestTake(session)
  const keep = new Set<number>([0, takes.length - 1])
  if (best) keep.add(takes.indexOf(best))
  const free = max - keep.size
  for (let k = 1; k <= free; k++) keep.add(Math.round((k * (takes.length - 1)) / (free + 1)))
  let i = 1
  while (keep.size < max && i < takes.length) keep.add(i++)
  return [...keep].sort((a, b) => a - b).map((idx) => takes[idx])
}

export function buildShareContent(input: SpecInput): ShareContent {
  const { session, template } = input
  const now = input.now ?? Date.now()
  const takes = session.takes
  const byId = (id: string | undefined) => takes.find((t) => t.id === id)
  const progress = progressData(session, now)
  const best = bestTake(session)
  const isMusic = session.kind === "audio"
  const base: ShareContent = {
    iconUri: input.iconUri,
    audioUri: session.videoUri,
    skeleton: input.skeleton,
    scenes: [],
  }
  const scenes = base.scenes

  if (template === "progress") {
    if (progress) scenes.push({ kind: "progress", duration: PROGRESS_CARD, progress })
    return base
  }

  if (template === "mine") {
    const t = byId(input.picks[0]) ?? takes[takes.length - 1]
    if (!t) return base
    scenes.push({
      kind: "plain",
      duration: takeLength(t),
      clips: [{ uri: t.uri, start: 0, rate: 1 }],
    })
    return base
  }

  if (template === "best" || template === "step") {
    const t = byId(input.picks[0]) ?? best
    if (!t) return base
    const n = takeNumber(session, t)
    const len = Math.min(CLIP_MAX, takeLength(t))
    const speed = t.speed || 1
    scenes.push({
      kind: "best",
      duration: len,
      clips: [takeClip(input, t, 0, 1, len)],
      audioStart: t.segmentStart,
      audioRate: speed,
      title: shortTitle(session.title),
      badge: takeBadge(n, t, !!best && t.id === best.id && takes.length > 1),
      steps: stepMarks(session, (u) => t.segmentStart + u * speed, len),
      intro: "fade",
      outro: true,
    })
    let audio = t.segmentStart + len * speed
    if (template === "step") {
      scenes.push({
        kind: "step",
        duration: STEP_CARD,
        audioStart: audio,
        audioRate: 1,
        stepCard: stepCard(session, t, now),
      })
      audio += STEP_CARD
    } else if (progress) {
      scenes.push({
        kind: "progress",
        duration: PROGRESS_CARD,
        progress,
        audioStart: audio,
        audioRate: 1,
      })
      audio += PROGRESS_CARD
    }
    scenes.push(logo(audio))
    return base
  }

  if (template === "sideBySide") {
    const t = byId(input.picks[0]) ?? best
    if (!t) return base
    const n = takeNumber(session, t)
    const speed = t.speed || 1
    const len = Math.min(CLIP_MAX, takeLength(t))
    const reference: ClipSpec = {
      uri: session.videoUri,
      start: t.segmentStart,
      rate: speed,
      mirrored: session.mirrored,
      poses: isMusic
        ? undefined
        : trim(input.referencePoses, t.segmentStart, t.segmentStart + len * speed),
      posterUri: isMusic ? session.posterUri : undefined,
      posterTitle: isMusic ? session.title : undefined,
    }
    const day = progress ? dayLabel(takes[takes.length - 1]?.createdAt ?? now, now) : ""
    const withCurve = progress && progress.points.some((p) => p.take <= n)
    scenes.push({
      kind: "split",
      fit: input.fit || undefined,
      duration: len,
      clips: [reference, takeClip(input, t, 0, 1, len)],
      audioStart: t.segmentStart,
      audioRate: speed,
      leftLabel: isMusic ? "The song" : "The video",
      rightLabel: `Take ${n}`,
      steps: stepMarks(session, (u) => t.segmentStart + u * speed, len),
      intro: "slide",
      outro: true,
      endPanel: withCurve && len >= 4 ? "curve" : undefined,
      endPanelAt: withCurve && len >= 4 ? Math.max(1.5, len - 2.8) : undefined,
      panelTitle: `Take ${n} of ${takes.length}${day === "today" ? " today" : ""}`,
      progress: withCurve && progress ? { ...progress, upto: n } : undefined,
    })
    scenes.push(logo(t.segmentStart + len * speed))
    return base
  }

  if (template === "beforeAfter") {
    const a = byId(input.picks[0]) ?? takes[0]
    const b = byId(input.picks[1]) ?? best
    if (!a || !b) return base
    const [first, second] = takes.indexOf(a) <= takes.indexOf(b) ? [a, b] : [b, a]
    const na = takeNumber(session, first)
    const nb = takeNumber(session, second)
    const win = commonWindow([first, second], 3)
    let clips: ClipSpec[]
    let len: number
    let audioStart: number
    let audioRate = 1
    if (win) {
      len = Math.min(9, win.end - win.start)
      const at = (t: Take) => (win.start - t.segmentStart) / (t.speed || 1)
      clips = [first, second].map((t) => takeClip(input, t, at(t), 1 / (t.speed || 1), len))
      audioStart = win.start
    } else {
      len = Math.min(9, takeLength(first), takeLength(second))
      clips = [first, second].map((t) => takeClip(input, t, 0, 1, len))
      audioStart = first.segmentStart
      audioRate = first.speed || 1
    }
    const sa = first.score?.score
    const sb = second.score?.score
    const counts = typeof sa === "number" && typeof sb === "number" && sb > sa && len >= 4
    const isBest = best && second.id === best.id && takes.length > 1
    scenes.push({
      kind: "split",
      fit: input.fit || undefined,
      duration: len,
      clips,
      audioStart,
      audioRate,
      leftLabel: na === 1 ? "First take" : `Take ${na}`,
      rightLabel: isBest ? `Best take · take ${nb}` : `Take ${nb}`,
      caption: win ? "Same moment" : undefined,
      captionClock: !!win,
      intro: "open",
      outro: true,
      endPanel: counts ? "count" : undefined,
      endPanelAt: counts ? Math.max(1.5, len - 2.6) : undefined,
      progress: counts
        ? {
            label: shortTitle(session.title),
            from: Math.round(sa as number),
            to: Math.round(sb as number),
            points: [],
            bestTake: nb,
            subline: na === 1 ? `in ${nb} takes` : `take ${na} to take ${nb}`,
            note: "",
          }
        : undefined,
    })
    scenes.push(logo(audioStart + len * audioRate))
    return base
  }

  // Journey.
  const chosen = journeyTakes(session)
  const win = commonWindow(chosen, JOURNEY_SHOT)
  let start = 0
  if (win) start = win.start + Math.max(0, Math.min(1, (win.end - win.start - JOURNEY_SHOT) / 2))
  chosen.forEach((t, i) => {
    const n = takeNumber(session, t)
    const speed = t.speed || 1
    const len = win ? JOURNEY_SHOT : Math.min(JOURNEY_SHOT, takeLength(t))
    const clipStart = win
      ? (start - t.segmentStart) / speed
      : Math.min(0.5, Math.max(0, takeLength(t) - len))
    scenes.push({
      kind: "journey",
      duration: len,
      clips: [takeClip(input, t, clipStart, win ? 1 / speed : 1, len)],
      audioStart: win ? start : t.segmentStart + clipStart * speed,
      audioRate: win ? 1 : speed,
      heading: `Take ${n}`,
      headingSub: `of ${takes.length}`,
      best: !!best && t.id === best.id,
      storyCount: chosen.length,
      storyIndex: i,
      intro: "story",
      outro: i === chosen.length - 1,
      progress: progress ? { ...progress, upto: n } : undefined,
    })
  })
  let audio = (win ? start : (chosen[chosen.length - 1]?.segmentStart ?? 0)) + JOURNEY_SHOT
  if (progress) {
    scenes.push({
      kind: "progress",
      duration: PROGRESS_CARD,
      progress,
      audioStart: audio,
      audioRate: 1,
    })
    audio += PROGRESS_CARD
  }
  scenes.push(logo(audio))
  return base
}

/** The spec the phone renders: each scene's content laid out by shareLayouts.ts. */
export function buildShareSpec(input: SpecInput): MotionSpec {
  const content = buildShareContent(input)
  return {
    version: 3,
    iconUri: content.iconUri,
    audioUri: content.audioUri,
    skeleton: content.skeleton,
    scenes: content.scenes.map(layoutScene),
  }
}

/** What "Step learned" says about a take: which steps it covers. */
export function stepCard(session: Session, t: Take, now: number = Date.now()) {
  const steps = stepsFromBoundaries(session.boundaries ?? [], session.duration)
  const label = `${shortTitle(session.title, 22)} · ${dayLabel(t.createdAt ?? now, now)}`
  if (steps.length < 2) {
    return {
      label,
      title: "First take",
      accent: "done",
      count: 0,
      learned: [],
      note: "Practised with MirrorStep.",
    }
  }
  const learned = steps
    .filter((s) => {
      const overlap = Math.min(s.end, t.segmentEnd) - Math.max(s.start, t.segmentStart)
      return overlap > 0.5 * (s.end - s.start)
    })
    .map((s) => s.index)
  const count = steps.length
  if (learned.length === 0 || learned.length === count) {
    return {
      label,
      title: "Whole routine",
      accent: "in one take",
      count,
      learned: steps.map((s) => s.index),
      note: `All ${word(count)} steps, start to finish.`,
    }
  }
  if (learned.length === 1) {
    return {
      label,
      title: `Step ${learned[0] + 1}`,
      accent: "learned",
      count,
      learned,
      note: `One step of ${word(count)}, in one take.`,
    }
  }
  return {
    label,
    title: `Steps ${learned[0] + 1} to ${learned[learned.length - 1] + 1}`,
    accent: "learned",
    count,
    learned,
    note: `${capital(word(learned.length))} of ${word(count)} steps, in one take.`,
  }
}
