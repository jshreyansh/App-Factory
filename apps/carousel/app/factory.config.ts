/**
 * Everything that makes this app different from the others in the factory.
 * scripts/new-app.mjs fills in the slug and name when you create a new app.
 */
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
    /**
     * Shows "Continue with email". Off until Supabase has a custom email sender, since the
     * built-in one only mails the Supabase team (backend/supabase/email-templates/README.md).
     */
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
    /** Paywall funnel (viewed, plan picked, purchase started/completed/cancelled/failed) to PostHog. */
    onEvent: (event, props) => track(event, props),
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

  /** Apple requires these links on subscription paywalls. Replace before release. */
  links: {
    terms: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    privacy: "https://jshreyansh.github.io/App-Factory/fotodrop/privacy/",
  },
}
