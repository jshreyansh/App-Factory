/**
 * Everything that makes this app different from the others in the factory.
 * scripts/new-app.mjs fills in the slug and name when you create a new app.
 */
import type { AdsConfig } from "@app-factory/ads"
import type { PaywallConfig, PaywallPresentation, PurchaseMode } from "@app-factory/paywall"
import { captureError, track, type TelemetryConfig } from "@app-factory/telemetry"
import type { OtaConfig } from "@app-factory/updates"

import { env } from "./config/env"

export const factoryConfig = {
  /** Short id, saved on each user's profile as signup_app. */
  appSlug: "carousel",
  displayName: "Fotodrop",

  auth: {
    /** true: users must sign in before using the app. false: sign-in is offered, not forced. */
    required: false,
  },

  paywall: {
    apiKeys: { ios: env.revenueCatIosKey, android: env.revenueCatAndroidKey },
    /** "subscription" | "one_time" | "both" */
    mode: "subscription" as PurchaseMode,
    entitlementId: env.revenueCatEntitlementId,
    /** "revenuecat" shows the paywall designed in the RevenueCat dashboard; "custom" shows <Paywall />. */
    presentation: "custom" as PaywallPresentation,
    devUnlock: env.devUnlock,
    /** RevenueCat errors go to crash reports; the paywall shows a plain message instead. */
    onError: (error: unknown, where: string) => captureError(error, { area: "paywall", where }),
  } satisfies PaywallConfig,

  /** Over-the-air updates: see packages/updates/README.md. */
  updates: {
    /** How long launch may wait for a fresh update before opening the app as it is. */
    launchWaitMs: 2500,
    /** Shown for a moment while the app restarts into an update; match the splash. */
    reloadScreen: { backgroundColor: "#0D051C" },
  } satisfies OtaConfig,

  /** Crash reports and analytics: see packages/telemetry/README.md. Off until the keys are set. */
  telemetry: {
    appSlug: "carousel",
    sentryDsn: env.sentryDsn,
    posthogKey: env.posthogKey,
    posthogHost: env.posthogHost,
  } satisfies TelemetryConfig,

  /**
   * Google ads: see packages/ads/README.md. Pro removes ads. Off until real AdMob ids are in, the
   * app's AdMob app id is in app.json, and a new build carrying them is out.
   */
  ads: {
    enabled: env.adsEnabled,
    units: {
      banner: { ios: env.adBannerIos },
      interstitial: { ios: env.adInterstitialIos },
    },
    requestTracking: true,
    maxAdContentRating: "G",
    interstitial: { minSecondsBetween: 180, maxPerSession: 3, skipFirst: 1 },
    onError: (error: unknown, where: string) => captureError(error, { area: "ads", where }),
    onEvent: (event, props) => track(event, props),
  } satisfies AdsConfig,

  /** Apple requires these links on subscription paywalls. Replace before release. */
  links: {
    terms: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    privacy: "https://jshreyansh.github.io/App-Factory/fotodrop/privacy/",
  },
}
