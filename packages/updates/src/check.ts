/**
 * The update check itself, kept free of React and of expo-updates so it can be tested.
 * `api` is expo-updates (or a fake in tests).
 */

export interface UpdatesApi {
  isEnabled: boolean
  checkForUpdateAsync(): Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean }>
  fetchUpdateAsync(): Promise<{ isNew: boolean; isRollBackToEmbedded?: boolean }>
}

/** What a check came to. `ready` means an update is downloaded and applies on reload. */
export type CheckOutcome = "disabled" | "none" | "ready" | "failed"

export interface CheckOptions {
  /** How long to wait for the server's answer. */
  checkTimeoutMs?: number
  /** How long to wait for each download try. */
  fetchTimeoutMs?: number
  /** Extra download tries after the first fails. */
  retries?: number
  /** Pause between download tries. */
  retryDelayMs?: number
}

export const DEFAULT_CHECK_OPTIONS: Required<CheckOptions> = {
  checkTimeoutMs: 8_000,
  fetchTimeoutMs: 20_000,
  retries: 2,
  retryDelayMs: 1_500,
}

export class TimeoutError extends Error {
  constructor(what: string, ms: number) {
    super(`${what} took longer than ${ms} ms`)
    this.name = "TimeoutError"
  }
}

/** Resolves with the promise, or rejects with a TimeoutError after `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, what = "Update"): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(what, ms)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Asks the server for a newer update and downloads it. Never throws: a failed or slow check
 * just means the app keeps running what it has, and the next check tries again.
 */
export async function checkAndDownload(
  api: UpdatesApi,
  options: CheckOptions = {},
): Promise<CheckOutcome> {
  const o = { ...DEFAULT_CHECK_OPTIONS, ...options }
  if (!api.isEnabled) return "disabled"

  let available: boolean
  try {
    const result = await withTimeout(api.checkForUpdateAsync(), o.checkTimeoutMs, "Update check")
    available = result.isAvailable || result.isRollBackToEmbedded === true
  } catch {
    return "failed"
  }
  if (!available) return "none"

  for (let attempt = 0; attempt <= o.retries; attempt++) {
    try {
      const fetched = await withTimeout(api.fetchUpdateAsync(), o.fetchTimeoutMs, "Update download")
      return fetched.isNew || fetched.isRollBackToEmbedded === true ? "ready" : "none"
    } catch {
      if (attempt < o.retries) await wait(o.retryDelayMs)
    }
  }
  return "failed"
}

/** True when enough time has passed since the last check to ask the server again. */
export function isCheckDue(lastCheckedAt: number | null, now: number, minIntervalMs: number) {
  return lastCheckedAt === null || now - lastCheckedAt >= minIntervalMs
}
