# App Factory

One monorepo for shipping an iOS app a week. Every app starts from the same template and plugs into the same shared services, so a fix to the paywall or sign-in lands in every app at once.

## What's inside

```
apps/
  template/          Ignite (Expo SDK 55, React Native 0.83) starter that every app is copied from
packages/
  paywall/           RevenueCat paywall: subscriptions, one-time unlocks, or both
  auth/              Supabase sign-in (Apple + email code), user profile, account deletion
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
pnpm ios                                           # builds and opens the dev client on the iOS simulator
```

With no keys the template still runs: sign-in and payments show "not set up yet" instead of crashing. Set `EXPO_PUBLIC_DEV_UNLOCK=true` to build paid features before RevenueCat is ready.

## Start a new app

```sh
pnpm new-app carousel --name "Carousel Studio" --bundle com.yourco.carousel --mode subscription
pnpm install
cp apps/carousel/.env.example apps/carousel/.env
```

`--mode` is `subscription`, `one_time` or `both`. The script sets the app name, slug, scheme, bundle id and paywall mode. Everything else that's app-specific lives in `apps/<slug>/app/factory.config.ts`:

| Setting | What it does |
| --- | --- |
| `appSlug` | Short id saved on each user's profile as `signup_app` |
| `auth.required` | `true` makes users sign in before using the app; `false` offers sign-in from the home screen |
| `paywall.mode` | Which products the built-in paywall shows |
| `paywall.presentation` | `"custom"` for the built-in `<Paywall />` screen, `"revenuecat"` for a paywall designed in the RevenueCat dashboard |
| `links` | Terms and privacy URLs (Apple requires both on subscription paywalls) |

Then build the app's real screens in `apps/<slug>/app/screens`. In any screen:

```tsx
const { isActive } = useEntitlement()            // has this user paid?
const { presentPaywallIfNeeded } = usePaywall()  // show the paywall
const { user, signInWithApple } = useAuth()      // who is signed in
```

## Accounts and keys you set up once

Nothing in this repo creates accounts or holds real keys. Keys go in each app's `.env` (never committed); `.env.example` lists them.

1. **Supabase**: create one project for the whole factory, run the migration and deploy the function. Steps are in [backend/README.md](backend/README.md).
2. **RevenueCat**: create a project, add each iOS app, create an entitlement (default id `pro`), add products to an offering and mark it current. Put the app's public iOS key in `EXPO_PUBLIC_REVENUECAT_IOS_KEY`. See [packages/paywall/README.md](packages/paywall/README.md).
3. **App Store Connect**: create the app with its bundle id, create the subscriptions or non-consumable product, and connect the app to RevenueCat with an In-App Purchase key.
4. **Expo / EAS** (optional): `eas build` for cloud builds; the template's `eas.json` already has dev, preview and production profiles.

## Checks

```sh
pnpm typecheck   # TypeScript in every app and package
pnpm test        # Jest in apps, node:test in packages
pnpm lint        # ESLint in apps
```

## Notes

- `.npmrc` sets `node-linker=hoisted` because React Native and Expo still expect a flat `node_modules`.
- RevenueCat's React Native SDK is pinned to 11.1.1 because 12.x needs React Native 0.88. Move to 12.x when the template moves to a newer Expo SDK.
- The template keeps English only; add languages in `app/i18n`.
