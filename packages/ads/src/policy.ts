import type { AdFormat, AdsConfig, InterstitialCaps } from "./types"

/** Google's sample publisher. Ids under it only ever serve test ads. */
export const GOOGLE_SAMPLE_PUBLISHER = "3940256099942544"

/** Google's official test ad units (https://developers.google.com/admob/ios/test-ads). */
export const TEST_UNIT_IDS: Record<"ios" | "android", Record<AdFormat, string>> = {
  ios: {
    banner: "ca-app-pub-3940256099942544/2435281174",
    interstitial: "ca-app-pub-3940256099942544/4411468910",
    rewarded: "ca-app-pub-3940256099942544/1712485313",
  },
  android: {
    banner: "ca-app-pub-3940256099942544/9214589741",
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded: "ca-app-pub-3940256099942544/5224354917",
  },
}

/** True for a real AdMob ad unit id: ca-app-pub-<16 digits>/<digits>, not Google's sample publisher. */
export function isRealUnitId(id: string | undefined | null): id is string {
  if (!id) return false
  const match = /^ca-app-pub-(\d{16})\/\d{6,}$/.exec(id.trim())
  return !!match && match[1] !== GOOGLE_SAMPLE_PUBLISHER
}

/**
 * Which unit id to load. Development builds always get Google's test ads, so nobody clicks a real
 * ad by accident (AdMob suspends accounts for that). Release builds get the real id or nothing.
 */
export function resolveUnitId(
  config: Pick<AdsConfig, "units">,
  format: AdFormat,
  platform: string,
  isDev: boolean,
): string | null {
  if (platform !== "ios" && platform !== "android") return null
  if (isDev) return TEST_UNIT_IDS[platform][format]
  const id = config.units[format]?.[platform]
  return isRealUnitId(id) ? id.trim() : null
}

/** Whether any ad could show in a release build: the switch is on and at least one real unit id is set. */
export function hasAnyRealUnit(config: Pick<AdsConfig, "units">, platform: string): boolean {
  if (platform !== "ios" && platform !== "android") return false
  return Object.values(config.units).some((ids) => isRealUnitId(ids?.[platform]))
}

export interface InterstitialState {
  /** Natural breaks seen this session, shown or not. */
  breaks: number
  /** Full-screen ads shown this session. */
  shown: number
  /** When the last one was shown, ms since epoch; 0 if never. */
  lastShownAt: number
}

export const freshInterstitialState = (): InterstitialState => ({
  breaks: 0,
  shown: 0,
  lastShownAt: 0,
})

const DEFAULT_CAPS: Required<InterstitialCaps> = {
  minSecondsBetween: 180,
  maxPerSession: 3,
  skipFirst: 1,
}

export function resolveCaps(caps?: InterstitialCaps): Required<InterstitialCaps> {
  return { ...DEFAULT_CAPS, ...stripUndefined(caps ?? {}) }
}

/**
 * Called at a natural break (after an export, after saving a take). Counts the break and says whether
 * a full-screen ad may show now. Pure: returns the next state instead of changing it.
 */
export function onNaturalBreak(
  state: InterstitialState,
  now: number,
  caps?: InterstitialCaps,
): { show: boolean; next: InterstitialState } {
  const c = resolveCaps(caps)
  const next = { ...state, breaks: state.breaks + 1 }
  const tooEarlyInSession = next.breaks <= c.skipFirst
  const sessionFull = state.shown >= c.maxPerSession
  const tooSoon = state.lastShownAt > 0 && now - state.lastShownAt < c.minSecondsBetween * 1000
  return { show: !tooEarlyInSession && !sessionFull && !tooSoon, next }
}

/** Records that a full-screen ad was actually shown. */
export function markShown(state: InterstitialState, now: number): InterstitialState {
  return { ...state, shown: state.shown + 1, lastShownAt: now }
}

function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>
}
