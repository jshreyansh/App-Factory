import { factoryBackend } from "@app-factory/auth"

/**
 * Values from this app's .env file (copy .env.example to .env).
 * Expo only inlines EXPO_PUBLIC_ variables, and only when written out in full like below.
 * Everything here ends up in the app bundle, so never put a secret key here.
 * Supabase falls back to the shared App Factory project, so sign-in works with no .env.
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || factoryBackend.url,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || factoryBackend.publishableKey,
  // RevenueCat's public iOS SDK key (appl_...) for MirrorStep: empty until the owner sends it.
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || "",
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  revenueCatEntitlementId: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "pro",
  devUnlock: process.env.EXPO_PUBLIC_DEV_UNLOCK === "true",
  // Sentry's DSN and PostHog's project key are public client keys, but MirrorStep has none yet.
  // Both stay empty (telemetry off) until the owner creates the projects and sends the values.
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN || "",
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY || "",
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
  // Google ads (packages/ads). Off until the owner sends MirrorStep's AdMob banner unit id.
  adsEnabled: process.env.EXPO_PUBLIC_ADS_ENABLED === "true",
  adBannerIos: process.env.EXPO_PUBLIC_AD_BANNER_IOS || "",
}
