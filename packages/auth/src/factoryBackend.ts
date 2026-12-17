/**
 * The shared App Factory Supabase project (Mumbai, ap-south-1), used by every app.
 * Both values are public: they ship inside every app bundle. Never put the secret key here.
 * An app can still point somewhere else with EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_ANON_KEY in its .env or EAS environment.
 */
export const factoryBackend = {
  url: "https://kbciabrpjejvnfjajwlf.supabase.co",
  publishableKey: "sb_publishable_5IFUZ03XiwLyBwtEBCp5sg_CsHqrcyi",
} as const
