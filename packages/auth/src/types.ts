/** A row of public.profiles (see backend/supabase/migrations). */
export interface Profile {
  id: string
  email: string | null
  display_name: string | null
  avatar_url: string | null
  /** The app this user first signed up in, e.g. "carousel". */
  signup_app: string | null
  created_at: string
  updated_at: string
}

/** The columns a signed-in user may change on their own profile. */
export type ProfileUpdate = Partial<Pick<Profile, "display_name" | "avatar_url">>
