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
  // RevenueCat's public iOS SDK key for Fotodrop. Public keys are made to ship inside the app;
  // keeping it here means builds and over-the-air updates both carry it.
  revenueCatIosKey:
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || "appl_nFuIKFTjOLEiYLgRvOLKYmVFlSK",
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  revenueCatEntitlementId: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "pro",
  devUnlock: process.env.EXPO_PUBLIC_DEV_UNLOCK === "true",
  // Sentry's DSN and PostHog's project key are public too: they only allow sending events in.
  sentryDsn:
    process.env.EXPO_PUBLIC_SENTRY_DSN ||
    "https://1289a6a926cdeeff19c6c2a79f786020@o4512617084420096.ingest.us.sentry.io/4512617102442496",
  posthogKey:
    process.env.EXPO_PUBLIC_POSTHOG_KEY || "phc_mnnw497pRWVvhid3H2DFnp6osp39RYoLD3PLC9ZVXiVC",
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
  // Google ads (AdMob). Off until the owner has an AdMob app for Fotodrop and says to turn it on.
  // Ad unit ids are public (they ship inside every ad-supported app), so they may live here too.
  adsEnabled: process.env.EXPO_PUBLIC_ADS_ENABLED === "true",
  adBannerIos: process.env.EXPO_PUBLIC_AD_BANNER_IOS || "",
  adInterstitialIos: process.env.EXPO_PUBLIC_AD_INTERSTITIAL_IOS || "",
}
