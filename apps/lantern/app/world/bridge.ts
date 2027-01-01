/**
 * The bridge between the 3D library (a WebView page) and the app.
 * The page posts small JSON messages; this file checks them before the app acts on them.
 */
import type { EventProps } from "@app-factory/telemetry"

/** What the page keeps between launches: which books are read, and whether the intro is done. */
export interface WorldProgress {
  done: Record<string, true>
  onboarded: boolean
}

export type HapticKind = "light" | "medium" | "success" | "warning"

export type WorldMessage =
  | { t: "save"; prog: WorldProgress }
  | { t: "haptic"; k: HapticKind }
  | { t: "event"; name: string; props: EventProps }
  | { t: "ready" }
  | { t: "error"; what: string }

export const PROGRESS_KEY = "lantern.progress.v1"

const ID = /^[a-z0-9-]{1,40}$/
const EVENT = /^[a-z_]{1,40}$/
const HAPTICS: HapticKind[] = ["light", "medium", "success", "warning"]

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

/** Keeps only well-formed progress: book ids marked true, and the intro flag. */
export function cleanProgress(value: unknown): WorldProgress | null {
  if (!isObject(value) || !isObject(value.done)) return null
  const done: Record<string, true> = {}
  for (const [id, read] of Object.entries(value.done)) {
    if (read === true && ID.test(id)) done[id] = true
  }
  return { done, onboarded: value.onboarded === true }
}

function cleanEventProps(value: unknown): EventProps {
  const out: EventProps = {}
  if (!isObject(value)) return out
  for (const [key, v] of Object.entries(value).slice(0, 8)) {
    if (!EVENT.test(key)) continue
    if (typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))) out[key] = v
    else if (typeof v === "string") out[key] = v.slice(0, 60)
  }
  return out
}

/** Parses one message from the page. Anything unexpected returns null and is ignored. */
export function parseWorldMessage(raw: string): WorldMessage | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObject(data)) return null
  switch (data.t) {
    case "save": {
      const prog = cleanProgress(data.prog)
      return prog ? { t: "save", prog } : null
    }
    case "haptic":
      return HAPTICS.includes(data.k as HapticKind)
        ? { t: "haptic", k: data.k as HapticKind }
        : null
    case "event":
      return typeof data.name === "string" && EVENT.test(data.name)
        ? { t: "event", name: data.name, props: cleanEventProps(data.props) }
        : null
    case "ready":
      return { t: "ready" }
    case "error":
      return {
        t: "error",
        what: typeof data.what === "string" ? data.what.slice(0, 40) : "unknown",
      }
    default:
      return null
  }
}

/** Script that runs before the page loads, so it starts from the saved progress. */
export function bootScript(saved: WorldProgress | null): string {
  return `window.__LANTERN_SAVED=${JSON.stringify(saved)};true;`
}
