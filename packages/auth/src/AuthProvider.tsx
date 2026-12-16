import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import { Platform } from "react-native"
import type { Session, SupabaseClient, User } from "@supabase/supabase-js"

import { getAppleCredential, isAppleSignInAvailable } from "./apple"
import type { Profile, ProfileUpdate } from "./types"

export interface AuthContextValue {
  /** False when Supabase keys are missing. Every sign-in method then throws. */
  enabled: boolean
  /** True until the saved session has been read from storage. */
  loading: boolean
  session: Session | null
  user: User | null
  profile: Profile | null
  isSignedIn: boolean
  isAppleAvailable: boolean
  /** Returns false if the user closed the Apple sheet. */
  signInWithApple: () => Promise<boolean>
  /** Emails a 6-digit code. New emails get an account automatically. */
  sendEmailCode: (email: string) => Promise<void>
  verifyEmailCode: (email: string, code: string) => Promise<void>
  signInWithPassword: (email: string, password: string) => Promise<void>
  signUpWithPassword: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  /** Permanently deletes the account (Apple requires this for apps with sign-up). */
  deleteAccount: () => Promise<void>
  updateProfile: (changes: ProfileUpdate) => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export interface AuthProviderProps {
  /** From createSupabaseClient. Null keeps the app running with sign-in off. */
  client: SupabaseClient | null
  /** Short id of this app, e.g. "carousel". Saved on the profile as signup_app. */
  appSlug: string
}

function requireClient(client: SupabaseClient | null): SupabaseClient {
  if (!client) throw new Error("Sign-in isn't set up in this build (Supabase keys are missing).")
  return client
}

export function AuthProvider({ client, appSlug, children }: PropsWithChildren<AuthProviderProps>) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(Boolean(client))
  const [isAppleAvailable, setAppleAvailable] = useState(false)
  const user = session?.user ?? null

  useEffect(() => {
    if (Platform.OS !== "ios") return
    isAppleSignInAvailable()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false))
  }, [])

  useEffect(() => {
    if (!client) return
    client.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [client])

  const refreshProfile = useCallback(async () => {
    if (!client || !user) {
      setProfile(null)
      return
    }
    const { data, error } = await client
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle()
    if (error) {
      console.warn("[auth] Could not load profile:", error.message)
      return
    }
    setProfile((data as Profile | null) ?? null)
  }, [client, user])

  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  const signInWithApple = useCallback(async () => {
    const supabase = requireClient(client)
    const credential = await getAppleCredential()
    if (!credential) return false
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.idToken,
      nonce: credential.nonce,
    })
    if (error) throw error
    if (data.user) {
      const id = data.user.id
      // Apple sign-ups can't carry the app name like email sign-ups do, so record it here.
      await supabase
        .from("profiles")
        .update({ signup_app: appSlug })
        .eq("id", id)
        .is("signup_app", null)
      // Apple gives the name only once, so save it now if we got it.
      if (credential.fullName) {
        await supabase.auth.updateUser({ data: { full_name: credential.fullName } })
        await supabase
          .from("profiles")
          .update({ display_name: credential.fullName })
          .eq("id", id)
          .is("display_name", null)
      }
      const { data: row } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle()
      setProfile((row as Profile | null) ?? null)
    }
    return true
  }, [client, appSlug])

  const sendEmailCode = useCallback(
    async (email: string) => {
      const { error } = await requireClient(client).auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true, data: { app: appSlug } },
      })
      if (error) throw error
    },
    [client, appSlug],
  )

  const verifyEmailCode = useCallback(
    async (email: string, code: string) => {
      const { error } = await requireClient(client).auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      })
      if (error) throw error
    },
    [client],
  )

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      const { error } = await requireClient(client).auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) throw error
    },
    [client],
  )

  const signUpWithPassword = useCallback(
    async (email: string, password: string) => {
      const { error } = await requireClient(client).auth.signUp({
        email: email.trim(),
        password,
        options: { data: { app: appSlug } },
      })
      if (error) throw error
    },
    [client, appSlug],
  )

  const signOut = useCallback(async () => {
    if (!client) return
    const { error } = await client.auth.signOut()
    if (error) throw error
    setProfile(null)
  }, [client])

  const deleteAccount = useCallback(async () => {
    const supabase = requireClient(client)
    // The delete-account edge function deletes the auth user; the profile row goes with it.
    const { error } = await supabase.functions.invoke("delete-account", { method: "POST" })
    if (error) throw error
    await supabase.auth.signOut({ scope: "local" })
    setProfile(null)
  }, [client])

  const updateProfile = useCallback(
    async (changes: ProfileUpdate) => {
      const supabase = requireClient(client)
      if (!user) throw new Error("Not signed in.")
      const { error } = await supabase.from("profiles").update(changes).eq("id", user.id)
      if (error) throw error
      await refreshProfile()
    },
    [client, user, refreshProfile],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      enabled: Boolean(client),
      loading,
      session,
      user,
      profile,
      isSignedIn: Boolean(user),
      isAppleAvailable,
      signInWithApple,
      sendEmailCode,
      verifyEmailCode,
      signInWithPassword,
      signUpWithPassword,
      signOut,
      deleteAccount,
      updateProfile,
      refreshProfile,
    }),
    [
      client,
      loading,
      session,
      user,
      profile,
      isAppleAvailable,
      signInWithApple,
      sendEmailCode,
      verifyEmailCode,
      signInWithPassword,
      signUpWithPassword,
      signOut,
      deleteAccount,
      updateProfile,
      refreshProfile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>")
  return ctx
}
