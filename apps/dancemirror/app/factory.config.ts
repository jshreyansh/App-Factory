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
  appSlug: "dancemirror",
  displayName: "MirrorStep",

  /**
   * MirrorStep launches free (owner, 2026-12-18): no sign-in, no paywall, everything open.
   * The code for both stays, so either can come back by flipping these.
   */
  features: { signIn: false, pro: false },

  auth: {
    /** true: users must sign in before using the app. false: sign-in is offered, not forced. */
    required: false,
    /**
     * Shows "Continue with email". Off until Supabase has a custom email sender, since the
     * built-in one only mails the Supabase team (backend/supabase/email-templates/README.md).
     */
    email: false,
  },

  paywall: {
    apiKeys: { ios: env.revenueCatIosKey, android: env.revenueCatAndroidKey },
    /** "subscription" | "one_time" | "both" */
    mode: "one_time" as PurchaseMode,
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
    reloadScreen: { backgroundColor: "#000000" },
  } satisfies OtaConfig,

  /** Crash reports and analytics: see packages/telemetry/README.md. Off until the keys are set. */
  telemetry: {
    appSlug: "dancemirror",
    sentryDsn: env.sentryDsn,
    posthogKey: env.posthogKey,
    posthogHost: env.posthogHost,
  } satisfies TelemetryConfig,

  /**
   * Google ads: a small banner on Home only, never during practice, recording or review
   * (owner, 2026-12-18). Off until EXPO_PUBLIC_ADS_ENABLED and a real banner unit id are set;
   * dev builds show Google's test banner. See packages/ads/README.md.
   */
  ads: {
    enabled: env.adsEnabled,
    units: { banner: { ios: env.adBannerIos } },
    requestTracking: true,
    maxAdContentRating: "G",
    onError: (error: unknown, where: string) => captureError(error, { area: "ads", where }),
    onEvent: (event, props) => track(event, props),
  } satisfies AdsConfig,

  /** Apple requires these links on paywalls. The privacy page is site/dancemirror, served by GitHub Pages from main. */
  links: {
    terms: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    privacy: "https://jshreyansh.github.io/App-Factory/dancemirror/privacy/",
  },
}
