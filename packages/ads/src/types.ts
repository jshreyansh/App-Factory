/** The ad formats the factory uses. Banners sit on browse screens; interstitials only at natural breaks. */
export type AdFormat = "banner" | "interstitial" | "rewarded"

/** One ad unit id per platform, from AdMob > Apps > (app) > Ad units. */
export interface AdUnitIds {
  ios?: string
  android?: string
}

/** How often a full-screen ad may appear. Users only see one at a natural break, never mid-task. */
export interface InterstitialCaps {
  /** Seconds that must pass between two full-screen ads. Default 180. */
  minSecondsBetween?: number
  /** Most full-screen ads in one app session. Default 3. */
  maxPerSession?: number
  /** Natural breaks to skip at the start of each session before the first ad. Default 1. */
  skipFirst?: number
}

export interface AdsConfig {
  /**
   * The switch. false: the ads SDK is never started, no consent form, no tracking prompt, no ads.
   * Turn it on only in a build whose app.json carries the app's real AdMob app id.
   */
  enabled: boolean
  /** Real ad unit ids. Missing or Google sample ids in a release build keep ads off. */
  units: Partial<Record<AdFormat, AdUnitIds>>
  /** Show the iOS tracking prompt after consent, so ads can be personalised for people who agree. */
  requestTracking?: boolean
  /** Highest ad content rating. Keep "G" for apps rated 4+ on the App Store. */
  maxAdContentRating?: "G" | "PG" | "T" | "MA"
  interstitial?: InterstitialCaps
  /** Development: pretend to be in the EEA to see the consent form, and test devices. */
  debug?: { consentGeography?: "EEA" | "NOT_EEA" | "OTHER"; testDeviceIds?: string[] }
  /** Errors from the SDK; send them to crash reports. Ads never throw into the app. */
  onError?: (error: unknown, where: string) => void
  /** Ad lifecycle, for analytics: "ad_shown", "ad_failed", "consent_done" and so on. */
  onEvent?: (event: string, props?: Record<string, string | number | boolean>) => void
}
