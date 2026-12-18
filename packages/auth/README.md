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

## The sign-in screen

`AuthScreen` is the one sign-in screen for every app. It goes start (icon, title, perks, Apple, Continue with email, Not now, legal links), then email, then code. Pass `emailSignIn={false}` to hide email until the project has its own email sender; email still shows where Apple isn't available. Each app only passes its look:

```tsx
<AuthScreen
  title="Sign in to Fotodrop"
  subtitle="Free, and it only takes a few seconds."
  icon={require("../../assets/images/app-icon-ios.png")}
  perks={["Keep Pro on every phone you sign in on", ...]}   // up to 3, and true
  colors={{ text, muted, accent, onAccent, surface, border, danger }}
  fonts={{ display: "instrumentSerif", body: "manropeRegular", medium: "manropeMedium", semibold: "manropeSemiBold" }}
  termsUrl={...}
  privacyUrl={...}
  codeLength={6}   // must match "Email OTP length" in Supabase
  onSkip={optional ? close : undefined}
  onSignedIn={close}
/>
```

- The email field offers the phone's saved addresses; the code field takes iOS's code from Mail, a pasted code, or typing, and signs in once the last digit is in.
- A user who taps the link in the email instead is signed in by `AuthProvider`, and the screen closes by itself.
- `accentColor` still works for older apps; it sets `colors.accent`.

- `storage` is any getItem/setItem/removeItem store. The template passes MMKV.
- `appSlug` is saved on the profile as `signup_app`.
- `deleteAccount()` calls the `delete-account` edge function in `backend/supabase/functions`.
- Apple sign-in needs `"usesAppleSignIn": true` and the `expo-apple-authentication` plugin in `app.json` (the template has both) and the app's bundle id in Supabase's Apple provider.

The database side (profiles table, row-level security, sign-up trigger) is in `backend/supabase`.
