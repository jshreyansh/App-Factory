/**
 * What the player has done, saved on the phone (MMKV). No account needed.
 * Stars per level (best kept), sparks earned, and a day streak.
 */
import { useSyncExternalStore } from "react"

import { load, save } from "@/utils/storage"

export type Progress = {
  /** Best stars per level id, 1 to 3. A level with stars is done. */
  stars: Record<number, number>
  sparks: number
  streak: number
  /** Last day a level was finished, as YYYY-MM-DD in the phone's time. */
  lastDay: string | null
}

const KEY = "aipath.progress.v1"
const EMPTY: Progress = { stars: {}, sparks: 0, streak: 0, lastDay: null }

let current: Progress = { ...EMPTY, ...(load<Progress>(KEY) ?? {}) }
const listeners = new Set<() => void>()

function set(next: Progress) {
  current = next
  save(KEY, next)
  listeners.forEach((l) => l())
}

export function dayKey(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${d.getFullYear()}-${m}-${day}`
}

function daysBetween(a: string, b: string) {
  const [ay, am, ad] = a.split("-").map(Number)
  const [by, bm, bd] = b.split("-").map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000)
}

/** The streak as it stands today: it lapses after a missed day. */
export function liveStreak(p: Progress, today = dayKey()) {
  if (!p.lastDay) return 0
  return daysBetween(p.lastDay, today) <= 1 ? p.streak : 0
}

/** Records a finished level and returns the streak after it. */
export function finishLevel(id: number, stars: number, sparks: number, today = dayKey()) {
  const p = current
  const gap = p.lastDay ? daysBetween(p.lastDay, today) : null
  const streak = gap === 0 ? Math.max(1, p.streak) : gap === 1 ? p.streak + 1 : 1
  set({
    stars: { ...p.stars, [id]: Math.max(stars, p.stars[id] ?? 0) },
    sparks: p.sparks + sparks,
    streak,
    lastDay: today,
  })
  return streak
}

export function getProgress() {
  return current
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

/** For tests and a future "start over" button. */
export function resetProgress() {
  set({ ...EMPTY })
}
