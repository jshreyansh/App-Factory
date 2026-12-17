# App Factory

> **Agents: read [AGENTS.md](AGENTS.md) first.** The factory's goals, decisions, new-app playbook and gotchas are in [docs/factory/](docs/factory/README.md).

One monorepo for shipping an iOS app a week. Every app starts from the same template and plugs into the same shared services, so a fix to the paywall or sign-in lands in every app at once.

## What's inside

```
apps/
  template/          Ignite (Expo SDK 55, React Native 0.83) starter that every app is copied from
  carousel/          Week 1: Fotodrop (was Seamly), a photo dump and Instagram carousel maker (App Store name "Fotodrop: Collage & Carousel") (see apps/carousel/SPEC.md)
packages/
  paywall/           RevenueCat paywall: subscriptions, one-time unlocks, or both
  auth/              Supabase sign-in (Apple + email code), user profile, account deletion
  ui/                Design system on HeroUI Native: buttons, sheets, icons, native iOS parts
  updates/           Over-the-air updates: checks at launch and on return, applies them safely
backend/
  supabase/          Database migrations, row-level security and edge functions
scripts/
  new-app.mjs        Copies the template into apps/<slug> and renames it
```

The shared packages are plain TypeScript source. Apps import them as `@app-factory/paywall` and `@app-factory/auth`, and Metro compiles them with the app, so there's no build step.

## Requirements

- Node 22 (see `.nvmrc`) and pnpm 10 (`corepack enable` picks the right version)
- Xcode for iOS builds. The apps use native modules (RevenueCat, Sign in with Apple, MMKV), so they run in a **development build**, not in Expo Go.

## Quick start

```sh
pnpm install
cp apps/template/.env.example apps/template/.env   # fill in keys, or leave blank to run without them
cd apps/template
pnpm ios                                           # on a Mac: builds and opens the dev client on the iOS simulator
```

No Mac? Build in Expo's cloud instead (next section but one).

With no keys the template still runs: sign-in and payments show "not set up yet" instead of crashing. Set `EXPO_PUBLIC_DEV_UNLOCK=true` to build paid features before RevenueCat is ready.

## Start a new app

```sh
pnpm new-app carousel --name "Fotodrop" --bundle com.feynest.appfactory.carousel --mode subscription
pnpm install
cp apps/carousel/.env.example apps/carousel/.env
```

`--mode` is `subscription`, `one_time` or `both`. The script sets the app name, slug, scheme, bundle id and paywall mode. Everything else that's app-specific lives in `apps/<slug>/app/factory.config.ts`:

| Setting                | What it does                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `appSlug`              | Short id saved on each user's profile as `signup_app`                                                               |
| `auth.required`        | `true` makes users sign in before using the app; `false` offers sign-in from the home screen                        |
| `paywall.mode`         | Which products the built-in paywall shows                                                                           |
| `paywall.presentation` | `"custom"` for the built-in `<Paywall />` screen, `"revenuecat"` for a paywall designed in the RevenueCat dashboard |
| `links`                | Terms and privacy URLs (Apple requires both on subscription paywalls)                                               |

Then build the app's real screens in `apps/<slug>/app/screens`. In any screen:

```tsx
const { isActive } = useEntitlement() // has this user paid?
const { presentPaywallIfNeeded } = usePaywall() // show the paywall
const { user, signInWithApple } = useAuth() // who is signed in
```

## Accounts and keys you set up once

Nothing in this repo creates accounts or holds real keys. Keys go in each app's `.env` (never committed); `.env.example` lists them.

1. **Supabase**: create one project for the whole factory, run the migration and deploy the function. Steps are in [backend/README.md](backend/README.md).
2. **RevenueCat**: create a project, add each iOS app, create an entitlement (default id `pro`), add products to an offering and mark it current. Put the app's public iOS key in `EXPO_PUBLIC_REVENUECAT_IOS_KEY`. See [packages/paywall/README.md](packages/paywall/README.md).
3. **App Store Connect**: create the app with its bundle id, create the subscriptions or non-consumable product, and connect the app to RevenueCat with an In-App Purchase key.
4. **Expo (EAS)**: cloud builds and over-the-air updates. See the next section.

## Build in the cloud (no Mac needed)

iOS builds run on Expo's servers (EAS Build), and JavaScript-only changes reach installed apps as over-the-air updates (EAS Update). You start both from GitHub: **Actions > EAS build and update > Run workflow**, then pick the app, `build` or `update`, the profile and the platform.

You can also start one by pushing a commit, on any branch, with a tag in its message:

| Tag in the commit message | What it does |
| --- | --- |
| `[eas build]` | Builds `template` with the `preview` profile for iOS |
| `[eas build profile=production]` | Production iOS build of `template` |
| `[eas build app=carousel profile=preview platform=all]` | Any app, profile and platform |
| `[eas update profile=preview]` | Over-the-air update to the `preview` channel |
| `[eas watch build=<build id>]` | Follows a build started elsewhere and shows its result on the commit |
| `[eas submit app=carousel profile=production build=<build id>]` | Sends a finished iOS build to TestFlight, using `submit.production.ios.ascAppId` in the app's `eas.json` and the App Store Connect key stored on Expo |

A build started this way waits for Expo and the run fails if the build fails, so the result shows on the commit. The **Run workflow** button only appears once the workflow file is on `main`; the commit tag works on any branch.

| Profile              | What you get                                                 | Update channel |
| -------------------- | ------------------------------------------------------------ | -------------- |
| `development`        | Dev client for the iOS simulator                             | `development`  |
| `development:device` | Dev client for your registered iPhone                        | `development-device` |
| `preview`            | Release-like build for registered iPhones                    | `preview`      |
| `production`         | App Store / TestFlight build, build number goes up by itself | `production`   |

A `build` is needed after native changes (new native package, app.json plugins, icon, version bump). Anything else can go out as an `update` to builds on the same channel.

Every app gets over-the-air updates from the start through `@app-factory/updates`, which the template already wires into `app.tsx`. Apps use the `fingerprint` runtime version, so an update only reaches builds with the same native code, and a JavaScript change can never land on a binary that lacks a module it needs. To ship one, push a commit with `[eas update app=<slug> profile=production]`. How the checks work, and when you need a new build instead, is in [packages/updates/README.md](packages/updates/README.md).

### One-time setup on your laptop (per app)

You need Node 22, pnpm and your Apple Developer account. Run these in the app's folder, for example `apps/template`:

1. Create a free account at [expo.dev](https://expo.dev), then install the CLI and sign in:
   ```sh
   npm install -g eas-cli
   eas login
   ```
2. From the repo root run `pnpm install`, then `cd apps/<slug>`.
3. `eas init` creates the Expo project and writes its id into `app.json`.
4. `eas update:configure` adds the update URL to `app.json`. Commit both `app.json` changes.
5. `eas credentials --platform ios`: sign in with your own Apple account when asked and let EAS create the distribution certificate and provisioning profile. To install `preview` or `development:device` builds on your iPhone, also run `eas device:create` and open the link on the phone.
6. Add the app's keys for cloud builds. `.env` is never uploaded, so put each `EXPO_PUBLIC_` value from `.env.example` into EAS, once per environment (`development`, `preview`, `production`):
   ```sh
   eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://..." --visibility plaintext
   ```
   The expo.dev dashboard (Project > Environment variables) does the same.
7. Make an access token at expo.dev > Account settings > Access tokens, and add it to this GitHub repo as a secret named `EXPO_TOKEN` (Settings > Secrets and variables > Actions > New repository secret). Paste it only there.

Steps 1 and 7 are once for the whole factory; steps 3 to 6 are once per app. After that, every build and update starts from GitHub.

To get a `production` build onto TestFlight, run `eas submit --platform ios --latest` from the app folder (it asks for your App Store Connect details the first time).

## Checks

```sh
pnpm typecheck   # TypeScript in every app and package
pnpm test        # Jest in apps, node:test in packages
pnpm lint        # ESLint in apps
```

## Notes

- The template uses a static `app.json` (no `app.config.ts`) so `eas init` and `eas update:configure` can write to it.
- `.npmrc` sets `node-linker=hoisted` because React Native and Expo still expect a flat `node_modules`.
- RevenueCat's React Native SDK is pinned to 11.1.1 because 12.x needs React Native 0.88. Move to 12.x when the template moves to a newer Expo SDK.
- The template keeps English only; add languages in `app/i18n`.
