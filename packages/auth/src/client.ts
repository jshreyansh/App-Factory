import "react-native-url-polyfill/auto"
import { AppState } from "react-native"
import { createClient, SupabaseClient } from "@supabase/supabase-js"

/** Anything with getItem / setItem / removeItem, sync or async (MMKV, AsyncStorage, SecureStore). */
export interface AuthStorage {
  getItem: (key: string) => string | null | Promise<string | null>
  setItem: (key: string, value: string) => void | Promise<void>
  removeItem: (key: string) => void | Promise<void>
}

export interface SupabaseOptions {
  url?: string
  anonKey?: string
  storage: AuthStorage
}

/**
 * Creates the Supabase client for an app, or returns null when the URL or key is missing
 * so the app still runs (with sign-in turned off) before Supabase is set up.
 */
export function createSupabaseClient({
  url,
  anonKey,
  storage,
}: SupabaseOptions): SupabaseClient | null {
  if (!url || !anonKey) {
    console.warn(
      "[auth] EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY is missing. Sign-in is off.",
    )
    return null
  }

  const client = createClient(url, anonKey, {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  })

  // Only refresh the session while the app is in the foreground (Supabase's advice for React Native).
  AppState.addEventListener("change", (state) => {
    if (state === "active") client.auth.startAutoRefresh()
    else client.auth.stopAutoRefresh()
  })

  return client
}
