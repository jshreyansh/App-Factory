# Backend (Supabase)

One Supabase project serves every app in the factory. Each user has one row in `public.profiles`; `signup_app` records which app they joined from.

```
supabase/
  config.toml                         Local dev settings for `supabase start`
  migrations/20261216000000_profiles.sql
  functions/delete-account/index.ts   Deletes the signed-in user (Apple requires in-app account deletion)
```

## What the migration does

- Creates `public.profiles` (id, email, display_name, avatar_url, signup_app, timestamps), linked to `auth.users` and deleted with it.
- Turns on row-level security: a signed-in user can read and update only their own row, and only `display_name`, `avatar_url` and `signup_app`. Nobody can insert or delete rows directly.
- Adds a trigger that creates the profile on sign-up, taking `app` and `full_name` from the sign-up metadata, and one that keeps `updated_at` current.

## Set up the hosted project (once)

Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from this `backend/` folder:

```sh
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase db push                          # runs the migrations
supabase functions deploy delete-account
```

In the Supabase dashboard:

1. **Authentication > Providers > Apple**: turn it on. For native iOS sign-in, put every app's bundle id in **Client IDs**, comma-separated (for example `com.feynest.appfactory.carousel,com.feynest.appfactory.dancemirror`). Add each new app's bundle id here before its release.
2. **Authentication > Providers > Email**: keep it on. The apps sign in with a 6-digit code, so edit **Authentication > Emails > Magic Link** to include `{{ .Token }}` (for example "Your code is {{ .Token }}"). The default template only sends a link.
3. **Authentication > Emails > SMTP**: add your own email provider before launch; Supabase's built-in sender is rate-limited and meant for testing.
4. Copy **Project URL** and the **anon / publishable key** into each app's `.env`. Never put the service role key in an app.

## Local development (optional)

`supabase start` runs Postgres, Auth and Studio in Docker using `config.toml`. Apple sign-in locally needs `SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_APPLE_SECRET` in `supabase/.env`.

## Still to do before a public launch

- Apple also asks apps using Sign in with Apple to revoke the user's Apple token when they delete their account. `delete-account` deletes the Supabase user but doesn't call Apple's revoke endpoint yet; that needs an Apple client secret and is a good next addition.
