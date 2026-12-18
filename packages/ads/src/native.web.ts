/** No AdMob on web: every app's web export (used for screenshots) runs with ads off. */
import type { AdsModule, TrackingModule } from "./native"

export type { AdsModule, TrackingModule }

export function loadAdsModule(): AdsModule | null {
  return null
}

export function loadTrackingModule(): TrackingModule | null {
  return null
}
