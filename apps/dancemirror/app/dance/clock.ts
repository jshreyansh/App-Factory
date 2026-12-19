/**
 * The player's current time, kept outside React state so only the timeline re-renders as the
 * video plays (20 times a second), not the whole practice screen.
 */
export type Clock = {
  get: () => number
  set: (t: number) => void
  subscribe: (listener: () => void) => () => void
}

export function createClock(initial = 0): Clock {
  let time = initial
  const listeners = new Set<() => void>()
  return {
    get: () => time,
    set: (t: number) => {
      if (t === time) return
      time = t
      listeners.forEach((l) => l())
    },
    subscribe: (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}
