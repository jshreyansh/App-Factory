# New app playbook: template to App Store

Follow these steps in order for every new app. "Owner" means Shreyansh: those steps need his accounts, his signature or his money, so prepare them and give him an exact list. Everything else an agent does.

Values and where they live are in [accounts-and-keys.md](accounts-and-keys.md). How builds and updates run is in [shipping.md](shipping.md). Read [gotchas.md](gotchas.md) before step 9.

## 0. Before code

1. **Agent:** write `apps/<slug>/SPEC.md`: who it's for, the core flow, free vs paid, price, product ids. Fotodrop's SPEC is the model.
2. **Agent:** check the name on the App Store (search it in the store, India and US). "Fotodump" and "Seamly" were both taken. Keep the home-screen name short and put the descriptive part after a colon in the App Store name (30 characters at most), for example "Fotodrop: Collage & Carousel".
3. **Owner:** confirms the name and the price.

## 1. Create the app from the template

```sh
git checkout main && git pull
git checkout -b app/<slug>
pnpm new-app <slug> --name "<Name>" --bundle com.feynest.appfactory.<slug> --mode subscription   # or one_time / both
pnpm install
```

- The script sets the name, slug, URL scheme, bundle id and paywall mode, and removes the template's Expo project link.
- Add `"owner": "jshreyansh34"` back to `apps/<slug>/app.json` (the script removes it; the Expo project is created under that account).
- Keep the slug, bundle id and scheme stable from day one. The Expo project, the Supabase redirect list and App Store Connect all key off them, so a later rename only changes the display name. Fotodrop still has slug and scheme `carousel`.

## 2. Add telemetry (until the template has it)

`apps/template` does not wire `@app-factory/telemetry` yet; Fotodrop does. Copy these from `apps/carousel`:

- `package.json` dependencies: `@app-factory/telemetry`, `@sentry/react-native`, `posthog-react-native`, `expo-device`, `expo-file-system` (same versions), then `pnpm install`.
- `app/config/env.ts`: `sentryDsn`, `posthogKey`, `posthogHost`.
- `app/factory.config.ts`: the `telemetry` block, and `paywall.onError` that calls `captureError`.
- `app/app.tsx`: `initTelemetry(factoryConfig.telemetry)` at module level and `useTelemetryUser(user?.id)` inside the app.
- `app/navigators/navigationUtilities.ts`: `trackScreen` on route change.
- `app/screens/ErrorScreen/ErrorBoundary.tsx`: `captureError` in `componentDidCatch`.
- Your own `track("...")` calls for the events that matter (Fotodrop: `photos_picked`, `template_opened`, `export_done`, `export_failed`).

Telemetry has native code, so it must be in the app before the first TestFlight build.

## 3. Build the app

- Screens in `apps/<slug>/app/screens`. Use `@app-factory/ui` parts and the app's own theme in `theme.css`; read `packages/ui/NATIVE.md`.
- Paywall: `useEntitlement()` to check, `usePaywall()` to show it. Let people try the paid thing and ask at the moment of value (export, save, the result).
- Sign-in: `useAuth()`. Keep `auth.required: false` unless the app needs an account.
- Sample content: our own art or photos the owner has the rights to. Note the source of each in `assets/samples/SOURCES.md`.
- Run the checks in [shipping.md](shipping.md) and take web screenshots of every screen for the owner before the first build.

## 4. Expo project and signing

1. **Agent:** push a commit tagged `[eas build app=<slug> profile=production]`. CI creates the Expo project (`eas init`) and prints its `projectId`. Commit `extra.eas.projectId` and `updates.url` (`https://u.expo.dev/<projectId>`) into `app.json`. The first build then fails with "Credentials are not set up"; that is expected.
2. **Owner:** in `apps/<slug>` on his laptop, `eas credentials --platform ios`, signing in with the Apple developer account. Let EAS reuse the existing distribution certificate and make a new provisioning profile for the bundle id.
3. **Agent:** push another build tag. That build should finish.

## 5. App Store Connect app (owner)

1. Apps > New App: platform iOS, the App Store name, primary language, the bundle id (register it under Certificates, Identifiers & Profiles first if it isn't listed; EAS usually registers it), a SKU.
2. Send the agent the app's Apple ID (the number in the App Store Connect URL). The agent puts it in `apps/<slug>/eas.json` as `submit.production.ios.ascAppId`.
3. Turn on the **Sign in with Apple** capability for the bundle id if the app uses sign-in (EAS usually does this from `usesAppleSignIn` in app.json).

## 6. Sign-in (Supabase, owner in the dashboard)

The app uses the shared "App Factory" project automatically through `packages/auth/src/factoryBackend.ts`; no new project and no env var.

1. Authentication > URL Configuration > Redirect URLs: add `<scheme>://**`.
2. Authentication > Sign In / Providers > Apple: add the new bundle id to **Client IDs** (comma-separated). Native Apple sign-in needs nothing else: no Services ID and no `.p8`.
3. Email OTP length stays 6.
4. Before launch (once for the factory): custom SMTP, then `{{ .Token }}` in the Confirm sign up and Magic link templates. Until then email sign-in sends a link that opens the app.

Full details: [backend/README.md](../../backend/README.md).

## 7. Payments

**Owner, App Store Connect:**

1. Business: the **Paid Apps Agreement** must show **Active**, with bank and tax details. Until then StoreKit returns no products and the paywall can't show prices (Fotodrop hit this). Do it first; Apple can take a while to process the bank.
2. App > Subscriptions: one subscription group (for example "<Name> Pro") with the plans from SPEC.md. Product ids follow `<slug>_pro_weekly`, `<slug>_pro_yearly`; a one-time unlock is a non-consumable `<slug>_pro_lifetime`. Each needs a duration, price, display name, description and a **review screenshot** of the paywall at an accepted size (1284 x 2778 works; a 1170 x 2532 phone screenshot was refused).
3. Don't press "Add for Review" on a first subscription by itself: it goes in with the app version (pick it under In-App Purchases and Subscriptions on the version page).
4. Users and Access > Sandbox: add a sandbox tester to test purchases on TestFlight.

**Owner, RevenueCat:**

1. Add the iOS app (bundle id) to the factory's RevenueCat project, and upload the **In-App Purchase key** (`.p8` from App Store Connect > Users and Access > Integrations) to RevenueCat. It stays in RevenueCat.
2. Products: import the App Store products. Entitlement `pro` with every product attached.
3. Offering: one offering (for example `default`) marked **current**, with packages `$rc_weekly`, `$rc_annual` and/or `$rc_lifetime` mapped to the products. The custom paywall reads the current offering and filters packages by the app's mode.
4. Send the agent the app's public iOS SDK key (`appl_...`, Project settings > API keys).

**Agent:** put the key as the default for `revenueCatIosKey` in `app/config/env.ts`.

## 8. Crash reports and analytics (owner makes the projects, agent wires keys)

1. **Sentry:** in org `feynest`, a new React Native project named after the app. Skip the setup wizard and install steps; the package is already in the repo. Send the agent the **DSN** (Project settings > Client keys).
2. **PostHog:** the factory uses PostHog on the US cloud. A separate project per app is suggested so each app's data stays apart (ask the owner which he wants). Choose "Understand how users behave", React Native, skip install steps, and send the agent the **Project API key** (`phc_...`, Settings > Project).
3. **Agent:** set both as defaults in `app/config/env.ts`, with `posthogHost` `https://us.i.posthog.com`.

## 9. First TestFlight build

1. **Agent:** checks, then (with the owner's yes) `[eas build app=<slug> profile=production]`. When it finishes, send it to App Store Connect with `[eas submit app=<slug> profile=production build=<build id>]` on a commit that carries a real change (never an empty commit), or with the Expo connector's submit tool.
2. Apple processes it (about 10 to 30 minutes) and mails the owner. Warnings like ITMS-90725 (newer SDK needed from a future date) don't block TestFlight.
3. **Owner:** installs from TestFlight, then closes and reopens the app twice so it picks up any update published after the build.
4. Fix what he finds. JavaScript-only fixes go out as `[eas update app=<slug> profile=production]`; anything native (new native package, icon, app.json plugins) needs a new build.

## 10. Listing (agent drafts, owner approves)

1. **Agent:** draft `apps/<slug>/store.config.json` (Fotodrop's is the model): title, subtitle, categories, age rating answers, keywords (100 characters, comma-separated, no words already in the title), promo text, description (with Apple's subscription terms and the standard EULA link for subscription apps), copyright, **privacyPolicyUrl** and support URL.
2. **Owner:** says yes to the draft. **Agent:** push it with `[eas metadata app=<slug> profile=production]`. It fills the listing; it never submits for review. Set `apple.version` to the App Store Connect version name (usually "1.0") or the version info and age rating fail (see gotchas). Screenshots don't go through Expo: the agent makes the 6.9 inch set and the owner uploads it.
3. The push is refused without a privacy policy URL. Each app's privacy policy and support page live in `site/<slug>/privacy/index.html` and `site/<slug>/support/index.html`, published by `.github/workflows/pages.yml` to `https://jshreyansh.github.io/App-Factory/<slug>/privacy/` and `/support/` when they reach `main`. Copy Fotodrop's two pages and rewrite them from what the new app really collects: check `packages/telemetry`, the paywall, sign-in, and any network call or upload in the app. Never claim something the code doesn't do (for example "photos stay on your device" only if no photo is uploaded). Add the app to `site/index.html`.
5. **Agent: App Store screenshots** with `scripts/store-screenshots` (see its README). Capture the app's best real screens from the web build at 440 x 897 with deviceScaleFactor 3 (the screen below the status bar), save them as JPEGs in `apps/<slug>/store/screens/`, write `apps/<slug>/store/screenshots.json` (copy Fotodrop's: a bold two-line headline per frame with one *accent* word, a strong background, the screen in an iPhone frame, a few floating layers such as photo prints, a seamless strip, chips), run `node scripts/store-screenshots/render.cjs apps/<slug>/store/screenshots.json`, look at every frame, and put the PNGs in the project's shared folder for the owner to upload. Frame 1 sells the finished result; the first three carry the listing.
4. Put both URLs in `store.config.json` (`privacyPolicyUrl`, `supportUrl`) and the privacy URL in `app/factory.config.ts` `links.privacy`, which the paywall and Settings open. The contact email on the pages is the owner's choice (2026-12-17: jshreyansh34@gmail.com).

## 11. Owner's last steps before review

- App Privacy answers in App Store Connect, matching what the app collects (for Fotodrop, all linked to the user and none used for tracking: Email Address and Name for sign-in; User ID and Device ID for app functionality and analytics; Purchase History; Coarse Location from PostHog's IP lookup; Product Interaction for analytics; Crash Data and Other Diagnostic Data from Sentry, which adds the account id when signed in. Photos are not collected because they never leave the phone).
- Screenshots at 1206 x 2622 for the "iPhone with Dynamic Island (medium display)" slot (the maker's default; it also takes 1179 x 2556), and, if the app supports iPad, 13".
- Price and availability, review contact and notes (a demo account if sign-in is required).
- Pick the build and the subscriptions on the version page, then **Submit for Review**. Agents never submit.

## 12. After launch

- Launch posts on Instagram, YouTube, X and LinkedIn through the owner's Feynest pipeline.
- Watch RevenueCat for the first paying user (the weekly win), Sentry for crashes, PostHog for the funnel.
- Update `docs/factory/apps/<slug>.md` and add what you learned to [gotchas.md](gotchas.md) and this playbook.
