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
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  revenueCatEntitlementId: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "pro",
  devUnlock: process.env.EXPO_PUBLIC_DEV_UNLOCK === "true",
  // Google ads (AdMob): off until the app has its own AdMob app and ad units. packages/ads/README.md.
  adsEnabled: process.env.EXPO_PUBLIC_ADS_ENABLED === "true",
  adBannerIos: process.env.EXPO_PUBLIC_AD_BANNER_IOS || "",
  adInterstitialIos: process.env.EXPO_PUBLIC_AD_INTERSTITIAL_IOS || "",
}
