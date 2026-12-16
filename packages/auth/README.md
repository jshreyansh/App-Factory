# @app-factory/auth

Supabase sign-in for every app: Sign in with Apple, 6-digit email code (password sign-in is there too), the user's profile and account deletion.

## Use

```tsx
const supabase = createSupabaseClient({ url, anonKey, storage })  // null if keys are missing
<AuthProvider client={supabase} appSlug="carousel">...</AuthProvider>

const { user, profile, isSignedIn, signInWithApple, sendEmailCode, verifyEmailCode,
        signOut, deleteAccount, updateProfile } = useAuth()
<AuthScreen onSignedIn={...} onSkip={...} />   // built-in sign-in screen
```

- `storage` is any getItem/setItem/removeItem store. The template passes MMKV.
- `appSlug` is saved on the profile as `signup_app`.
- `deleteAccount()` calls the `delete-account` edge function in `backend/supabase/functions`.
- Apple sign-in needs `"usesAppleSignIn": true` and the `expo-apple-authentication` plugin in `app.json` (the template has both) and the app's bundle id in Supabase's Apple provider.

The database side (profiles table, row-level security, sign-up trigger) is in `backend/supabase`.
