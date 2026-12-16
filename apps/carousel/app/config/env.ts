/**
 * Values from this app's .env file (copy .env.example to .env).
 * Expo only inlines EXPO_PUBLIC_ variables, and only when written out in full like below.
 * Everything here ends up in the app bundle, so never put a secret key here.
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  revenueCatIosKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  revenueCatAndroidKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  revenueCatEntitlementId: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "pro",
  devUnlock: process.env.EXPO_PUBLIC_DEV_UNLOCK === "true",
}
