import { createSupabaseClient } from "@app-factory/auth"

import { env } from "@/config/env"
import { storage } from "@/utils/storage"

/** Null until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set. */
export const supabase = createSupabaseClient({
  url: env.supabaseUrl,
  anonKey: env.supabaseAnonKey,
  // Sessions are kept in MMKV, which the template already uses for storage.
  storage: {
    getItem: (key) => storage.getString(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
})
