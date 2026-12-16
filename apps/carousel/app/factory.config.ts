/**
 * Everything that makes this app different from the others in the factory.
 * scripts/new-app.mjs fills in the slug and name when you create a new app.
 */
import type { PaywallConfig, PaywallPresentation, PurchaseMode } from "@app-factory/paywall"

import { env } from "./config/env"

export const factoryConfig = {
  /** Short id, saved on each user's profile as signup_app. */
  appSlug: "carousel",
  displayName: "Carousel Studio",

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
  } satisfies PaywallConfig,

  /** Apple requires these links on subscription paywalls. Replace before release. */
  links: {
    terms: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
    privacy: "https://example.com/privacy",
  },
}
