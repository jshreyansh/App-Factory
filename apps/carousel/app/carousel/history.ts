import { useCallback, useState } from "react"

/**
 * Undo and redo for the editor. Each change is kept as a step, except changes made in a quick
 * run with the same key (typing, dragging a slider), which count as one step.
 */
export interface History<T> {
  past: T[]
  present: T
  future: T[]
  /** The key of the last change and when it was made, to join quick runs of changes */
  key: string | null
  at: number
}

/** How many steps back undo can go. */
export const HISTORY_LIMIT = 60
/** Changes with the same key this close together join into one step. */
export const JOIN_WINDOW_MS = 1500

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], key: null, at: 0 }
}

export function record<T>(
  h: History<T>,
  next: T,
  key: string | null = null,
  now = Date.now(),
): History<T> {
  if (next === h.present) return h
  const join = key !== null && h.key === key && now - h.at < JOIN_WINDOW_MS
  return {
    past: join ? h.past : [...h.past, h.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    key,
    at: now,
  }
}

export function undo<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h
  return {
    past: h.past.slice(0, -1),
    present: h.past[h.past.length - 1],
    future: [h.present, ...h.future],
    key: null,
    at: 0,
  }
}

export function redo<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h
  return {
    past: [...h.past, h.present],
    present: h.future[0],
    future: h.future.slice(1),
    key: null,
    at: 0,
  }
}

/** State with undo and redo. `set` takes a change and, for quick runs, a key to join them. */
export function useHistory<T>(initial: () => T) {
  const [history, setHistory] = useState(() => startHistory(initial()))
  const set = useCallback(
    (change: (value: T) => T, key?: string) =>
      setHistory((h) => record(h, change(h.present), key ?? null)),
    [],
  )
  return {
    value: history.present,
    set,
    undo: useCallback(() => setHistory(undo), []),
    redo: useCallback(() => setHistory(redo), []),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
