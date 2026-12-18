# Accounts, ids and keys

No secret value is written here or anywhere in the repo. This page says which account holds what, the ids agents need, and where each key lives. Ids and public client keys are safe in the repo; secrets are not (see AGENTS.md).

## Accounts (all owned by Shreyansh)

| Service | What we use it for | Notes |
| --- | --- | --- |
| Apple Developer Program | Signing, App Store Connect, TestFlight | Under Feynest. Agreements, bank, tax, App Privacy and Submit for Review are his steps. |
| GitHub `jshreyansh/App-Factory` | Code, PRs, CI, public app pages | Public repo. CI is `.github/workflows/eas.yml`. Privacy and support pages are GitHub Pages from `site/` (`.github/workflows/pages.yml`, source set to GitHub Actions by the owner once). |
| Expo (EAS), account `jshreyansh34` | Cloud builds, TestFlight submits, OTA updates, store listing pushes | Free plan. |
| Supabase, project "App Factory" | Sign-in and `profiles` for every app | Ref `kbciabrpjejvnfjajwlf`, region ap-south-1 (Mumbai). An older paused project ("jshreyansh's Project", Tokyo) is unrelated; leave it. |
| RevenueCat | Purchases and entitlements | One project; one iOS app entry per app. |
| Sentry, org `feynest` | Crash reports | One project per app (Fotodrop: `fotodrop`). |
| PostHog, US cloud | Product analytics | |
| Google AdMob | Ads (`packages/ads`) | Not created yet (2026-12-18). One AdMob app per store app; payments and tax set in AdMob by the owner. `app-ads.txt` must sit at the root of the host in each app's Marketing URL. |

## Where each secret lives (never in the repo)

| Secret | Lives in | Used by |
| --- | --- | --- |
| `EXPO_TOKEN` | GitHub repo secret (Settings > Secrets and variables > Actions) | CI, to run EAS |
| App Store Connect API key (`.p8`) | Stored on Expo for the account | `eas submit` and `eas metadata:push` in CI |
| iOS distribution certificate and provisioning profiles | Managed by EAS (created by the owner's `eas credentials`) | Builds |
| In-App Purchase key (`.p8`) | Uploaded to RevenueCat | RevenueCat checks receipts |
| Supabase secret / service-role keys | Supabase dashboard; the `delete-account` edge function reads `SUPABASE_SECRET_KEYS` (or the service-role key) from its own environment | Edge functions only, never an app |
| `SENTRY_AUTH_TOKEN` | Not created yet | Would upload source maps during builds |
| Apple sign-in secret key | Not needed for native sign-in | Only for web sign-in and Apple token revocation |

## Public client keys (safe in app code)

Each app reads these in `apps/<slug>/app/config/env.ts`. An `EXPO_PUBLIC_` variable overrides the default written in that file. We keep the real public keys as code defaults so that over-the-air updates carry them too.

| Env var | Where the value comes from | Default today |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase > Project settings > API | Shared project, from `packages/auth/src/factoryBackend.ts` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable key (`sb_publishable_...`) | Same file |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat > Project settings > API keys, the app's `appl_` key | Per app, in `env.ts` |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | Same page, `goog_` key | Not set (no Android release yet) |
| `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` | RevenueCat entitlement id | `pro` |
| `EXPO_PUBLIC_SENTRY_DSN` | Sentry > Project settings > Client keys (DSN) | Per app, in `env.ts` |
| `EXPO_PUBLIC_POSTHOG_KEY` | PostHog > Settings > Project, Project API key (`phc_...`) | Per app, in `env.ts` |
| `EXPO_PUBLIC_POSTHOG_HOST` | PostHog region | `https://us.i.posthog.com` |
| `EXPO_PUBLIC_DEV_UNLOCK` | Set by hand in `.env` | `false`; `true` pretends the user paid, development only |
| `EXPO_PUBLIC_SCREENSHOTS` | Set by hand for a web export | Unset; `1` shows sample prices for screenshots |

Local runs read `apps/<slug>/.env` (never committed; copy `.env.example`). EAS cloud builds don't see `.env`; use `eas env:create --environment production ...` or the code default.

## Ids per app

Each app's ids are in its status file under [apps/](apps/). The ones every app has:

- Bundle id `com.feynest.appfactory.<slug>` (`app.json`)
- Expo project id (`app.json` > `extra.eas.projectId`) and update URL
- App Store Connect Apple ID (`eas.json` > `submit.production.ios.ascAppId`)
- Product ids, entitlement and offering (SPEC.md and the status file)
- Sentry project name, PostHog project
| `EXPO_PUBLIC_ADS_ENABLED` | `true` turns ads on (`packages/ads`) | Off |
| `EXPO_PUBLIC_AD_BANNER_IOS` | AdMob > Apps > (app) > Ad units, banner unit id `ca-app-pub-.../...` | Not set |
| `EXPO_PUBLIC_AD_INTERSTITIAL_IOS` | Same page, interstitial unit id | Not set |

The AdMob **app id** (`ca-app-pub-...~...`) is not an env var: it goes in the app's `app.json` plugin entry `["@app-factory/ads", { "iosAppId": ... }]` and needs a new build. Ad unit ids and app ids are public (they ship inside every app with ads).
