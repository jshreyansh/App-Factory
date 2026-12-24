/**
 * Everything that makes this app different from the others in the factory.
 * scripts/new-app.mjs fills in the slug and name when you create a new app.
 */
import type { PaywallConfig, PaywallPresentation, PurchaseMode } from "@app-factory/paywall"
import { captureError, type TelemetryConfig } from "@app-factory/telemetry"
import type { OtaConfig } from "@app-factory/updates"

import { env } from "./config/env"

export const factoryConfig = {
  /** Short id, saved on each user's profile as signup_app. */
  appSlug: "learnai",
  displayName: "AI Native",

  /**
   * The first TestFlight builds are for play-testing World 1, so sign-in and Pro are hidden.
   * The shared code for both stays wired; flip these once the Supabase Apple client id and
   * the RevenueCat products for AI Native exist and the owner picks prices.
   */
  features: { signIn: false, pro: false },

  auth: {
    /** true: users must sign in before using the app. false: sign-in is offered, not forced. */
    required: false,
    /** Shows "Continue with email". Off until Supabase has a custom email sender. */
    email: false,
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
    reloadScreen: { backgroundColor: "#15122E" },
  } satisfies OtaConfig,

  /** Crash reports and analytics, on the factory's shared projects with app=learnai on every event. */
  telemetry: {
    appSlug: "learnai",
    sentryDsn: env.sentryDsn,
    posthogKey: env.posthogKey,
    posthogHost: env.posthogHost,
  } satisfies TelemetryConfig,

  /** Apple requires these links on paywalls. The privacy page is site/learnai, served by GitHub Pages from main. */
  links: {
    terms: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    privacy: "https://jshreyansh.github.io/App-Factory/learnai/privacy/",
  },
}
