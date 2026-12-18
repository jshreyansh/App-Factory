/**
 * Loads the native ads SDK only when an app has turned ads on, so apps and tests that never use ads
 * never touch it. Returns null when the native module is missing from this build (an over-the-air
 * update can't add it; only a new build can).
 */
import type * as GoogleMobileAds from "react-native-google-mobile-ads"
import type * as TrackingTransparency from "expo-tracking-transparency"

export type AdsModule = typeof GoogleMobileAds
export type TrackingModule = typeof TrackingTransparency

let ads: AdsModule | null | undefined
let tracking: TrackingModule | null | undefined

export function loadAdsModule(): AdsModule | null {
  if (ads === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      ads = require("react-native-google-mobile-ads") as AdsModule
    } catch {
      ads = null
    }
  }
  return ads
}

export function loadTrackingModule(): TrackingModule | null {
  if (tracking === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      tracking = require("expo-tracking-transparency") as TrackingModule
    } catch {
      tracking = null
    }
  }
  return tracking
}
