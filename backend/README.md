# Backend (Supabase)

One Supabase project serves every app in the factory. Each user has one row in `public.profiles`; `signup_app` records which app they joined from.

```
supabase/
  config.toml                         Local dev settings for `supabase start`
  migrations/20261217092228_profiles.sql
  functions/delete-account/index.ts   Deletes the signed-in user (Apple requires in-app account deletion)
```

## What the migration does

- Creates `public.profiles` (id, email, display_name, avatar_url, signup_app, timestamps), linked to `auth.users` and deleted with it.
- Turns on row-level security: a signed-in user can read and update only their own row, and only `display_name`, `avatar_url` and `signup_app`. Nobody can insert or delete rows directly.
- Adds a trigger that creates the profile on sign-up, taking `app` and `full_name` from the sign-up metadata, and one that keeps `updated_at` current.

## The hosted project

The shared project is **App Factory** (ref `kbciabrpjejvnfjajwlf`, Mumbai). Its URL and publishable key live in
`packages/auth/src/factoryBackend.ts`, so every app uses it without any `.env` entry. Both migrations and the
`delete-account` function were applied on 2026-12-17.

To apply a new migration or redeploy, install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from this `backend/` folder:

```sh
supabase login
supabase link --project-ref kbciabrpjejvnfjajwlf
supabase db push                                          # runs new migrations
supabase functions deploy delete-account --no-verify-jwt  # the function checks the session itself
```

Dashboard settings that live outside this repo:

1. **Authentication > URL Configuration > Redirect URLs**: add `<scheme>://**` for every app (for example `carousel://**`). Email sign-in links return to `<scheme>://auth-callback`, and Supabase only redirects to addresses on this list.
2. **Authentication > Sign In / Providers > Email**: keep Email on and **Email OTP Length** at 6, which is what the sign-in screen accepts.
3. **Authentication > Sign In / Providers > Apple**: turn it on. For native iOS sign-in, put every app's bundle id in **Client IDs**, comma-separated (for example `com.feynest.appfactory.carousel,com.feynest.appfactory.dancemirror`). Add each new app's bundle id here before its release. The secret key field is only needed for web sign-in and for revoking Apple tokens.
4. **Authentication > Emails > SMTP Settings**: needed before launch. Supabase's built-in sender only mails members of your Supabase organization, a few emails an hour. It also locks the email templates until you add your own sender.
5. **Authentication > Emails > Templates** (after step 4): add `{{ .Token }}` to the **Confirm sign up** and **Magic link or OTP** templates, so people get a 6-digit code. Until then the emails carry only a link; tapping it on the phone opens the app and signs in (packages/auth/src/emailLink.ts). Both work once codes are on.
6. Never put the secret key in an app.

## Local development (optional)

`supabase start` runs Postgres, Auth and Studio in Docker using `config.toml`. Apple sign-in locally needs `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` in `supabase/.env`.

## Still to do before a public launch

- Apple also asks apps using Sign in with Apple to revoke the user's Apple token when they delete their account. `delete-account` deletes the Supabase user but doesn't call Apple's revoke endpoint yet; that needs an Apple client secret and is a good next addition.
