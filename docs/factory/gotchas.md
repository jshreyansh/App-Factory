# Gotchas and fixes

What went wrong while shipping Fotodrop (app 1), and what to do instead. Add yours at the end of the right section, with the date.

## Builds and runtime

- **iOS got Uniwind's web build, so the app showed unstyled text and then crashed on launch** (build 5, 2026-12-16). Ignite's `metro.config.js` set `unstable_conditionNames: ["require", "default", "browser"]` for every platform (an axios workaround). Uniwind lists `browser` before `react-native` in its exports, so iOS bundled the web build: `className` was ignored and Reanimated got undefined colours on the UI thread, which aborts the app (SIGABRT in `worklets::scheduleOnUI`). Fix: `["require", "default"]`; Expo adds `browser` for web and `react-native` for native itself. Guard: the iOS bundle check in [shipping.md](shipping.md).
- **An error boundary can't catch a crash on the UI thread.** Worklet errors kill the app before React sees them. Test what runs in worklets (animations, gestures) with real values.
- **First build fails with "Credentials are not set up"** for a new bundle id. Expected: the owner runs `eas credentials --platform ios` once per app. It fails before upload, so it costs no build minutes; it still creates the Expo project, so commit the printed project id and update URL right away (2026-12-17, Dance Mirror). Ask the owner for the credentials step and the App Store Connect record in the same message, since both block the first TestFlight build.
- **A build stopped mid-compile with no error in the Xcode log** (2026-12-16). It was an Expo worker problem; the same commit built fine on retry. Run `node scripts/eas-build-errors.mjs` first; if it shows nothing, retry once.
- **CI failed on `--frozen-lockfile`** after a package added a dependency without the lockfile (2026-12-17). Commit `pnpm-lock.yaml` with every dependency change.
- **RevenueCat 12.x needs React Native 0.88.** Stay on 11.1.1 until the template moves to a newer Expo SDK.
- **`expo-updates` CLI and `api.expo.dev` may be blocked in an agent sandbox.** For package versions, read `node_modules/expo/bundledNativeModules.json`.
- **Hoisted transitive Expo native modules pass `tsc` and `jest` without being in the app's `package.json`** (2026-12-17). Dance Mirror imported `expo-keep-awake` and `expo-asset`, which resolved from the hoisted root `node_modules` locally but must be listed in `apps/<slug>/package.json` (and `pnpm-lock.yaml`) so EAS autolinking includes their native code. Always verify direct imports against the app's own `package.json`.
- **Corepack cache may not be writable in sandboxed Linux containers** (2026-12-17). If `pnpm` fails with `Failed to create cache directory (/usr/local/share/corepack/v1)`, prefix the command with `COREPACK_HOME=/tmp/corepack`.

## Over-the-air updates

- **New keys reached phones only on the second launch.** Build 7 shipped without the Sentry and PostHog keys; the update with them came later, and apps apply an update on the next launch. So the first sessions sent nothing. Put public keys in `env.ts` before the build, and tell the owner to open the app twice after an update.
- **An icon change moves the fingerprint**, so updates published after an icon commit don't reach the older build. Plan icon changes into a build.
- **The App Store icon can't change over the air.** It's native.
- **A key set only as an EAS environment variable doesn't travel in updates published from elsewhere.** That's why public keys are code defaults in `env.ts`.

- **`eas.json` is part of the fingerprint.** Adding `ascAppId` after build 2 changed MirrorStep's runtime from `d043a4d8…` to `fe80d1c0…`, so updates published from later commits would never reach build 2 (2026-12-17). Put `ascAppId` in `eas.json` before the first build. If a build already went out without it, publish updates from a commit whose `eas.json` matches that build. Before any update, compare `npx expo-updates fingerprint:generate --platform ios` with the build's runtime on expo.dev.

## Payments

- **The paywall said it couldn't load plans** while the **Paid Apps Agreement** was still pending (2026-12-17). StoreKit returns no products until the agreement is Active, whatever RevenueCat shows. Do the agreement first. The paywall now shows "Plans aren't available right now" with Try again, and sends the real error to Sentry through `paywall.onError`.
- **Review screenshot size:** a 1170 x 2532 phone screenshot was refused for the subscription's review screenshot; 1284 x 2778 was accepted. Resize, and use a screenshot from a build that shows the real app name and prices.
- **Don't "Add for Review" the first subscription alone.** It goes in with the app version.
- **The paywall shows nothing on web.** RevenueCat has no web config here, so web screenshots show "Payments aren't set up in this build yet". Use `EXPO_PUBLIC_SCREENSHOTS=1` for sample prices in screenshots.

## Sign-in

- **Native Sign in with Apple needs only the bundle id in Supabase's Apple Client IDs.** No Services ID, no `.p8`.
- **Supabase locks email templates until custom SMTP is set**, and its built-in sender only mails members of the Supabase organization. So for now email sign-in sends a link (`<scheme>://auth-callback`), which needs `<scheme>://**` in Redirect URLs. Set custom SMTP before launch, then add `{{ .Token }}` for 6-digit codes.
- **Apple and email with the same address make one account**, because Supabase links a new sign-in to an existing user with the same verified email. Not when the user picks "Hide My Email" in Apple's sheet: Apple then shares a private relay address, so an email sign-in later makes a second account.
- **`codeLength` on `AuthScreen` must match "Email OTP length" in Supabase** (Authentication > Sign In / Providers > Email). Both are 6.
- **Email field autofill needs `textContentType="emailAddress"`, `autoComplete="email"` and `keyboardType="email-address"`**; the code field needs `textContentType="oneTimeCode"` and `autoComplete="one-time-code"`. `AuthScreen` has all of them.
- **Keep the URL scheme when renaming an app.** The Supabase redirect list uses it.
- **Supabase legacy anon and service-role keys stop working at the end of 2026.** The edge function uses the new secret keys; apps use the `sb_publishable_` key.

## Names and listing

- **Check the name on the App Store before you build branding.** "Seamly" and "Fotodump" were taken; we renamed twice. "Dance Mirror" and "Mimic Dance" were taken too (found 2026-12-17, after the app was built; it became "MirrorStep: Dance Practice"): search `apps.apple.com` before writing SPEC.md. Renaming after a build: change in-app text over the air first; `app.json` `name` and permission texts move the fingerprint, so they wait for the next build. The App Store name may differ from the home-screen name and is limited to 30 characters.
- **The App Store Connect API key on Expo is set per app (bundle id), not per account.** A new app's first CI submit stops with "App Store Connect API Keys cannot be set up in --non-interactive mode", and the Expo connector's submit says no key is configured (2026-12-17, MirrorStep). Fix once per app: the owner runs `eas submit --platform ios --id <build id>` in `apps/<slug>` and picks the existing key when asked (or `eas credentials --platform ios` > App Store Connect: Manage your API Key > use an existing key). Ask for it in the same message as `eas credentials`.
- **`eas submit` in CI needs `ascAppId` in `eas.json`.** Without it the run stops with "Set ascAppId in the submit profile" (2026-12-17). Get the Apple ID from the owner as soon as he creates the App Store Connect app.
- **Check that the Apple ID belongs to the new app.** AI Native's first upload went to `6849757696`, the Feynest app, and Apple refused it with ITMS-90055 ("The bundle identifier cannot be changed from the current value, 'com.feynest.mobile'"). `eas submit` still reports success, and the refusal only comes by mail a few minutes later (2026-12-25). Before the first build, compare the number with the other apps' `ascAppId` values and ask the owner to read it from that app's App Information page, where the bundle ID sits next to it.
- **`eas metadata:push` refuses a listing without `privacyPolicyUrl`**, and it used to exit with success anyway. The workflow now fails when the output reports errors.
- **`eas metadata:push` needs `apple.version` in `store.config.json`** (2026-12-17). Without it, eas-cli picks the version itself and Apple refuses the version info with "must provide a value for the attribute 'versionString'", and the age rating fails with it. Set `"version": "1.0"` (the version name shown in App Store Connect, not the build's 1.0.0) and the copyright and age rating go through too.
- **Expo can't upload App Store screenshots.** `store.config.json` has no field for them, so the owner drags them into the version page. Make them at 1290 x 2796 (6.9 inch) from the web build: Puppeteer at 430 x 932 with deviceScaleFactor 3 gives exactly that size; then frame each with a caption. Load fonts and images into the frame page as data URLs, since `setContent` pages can't read `file://`.
- **GitHub Pages must be switched on once by the owner** (Settings > Pages > Source: GitHub Actions). The agent's GitHub access can't read or change Pages settings, and the workflow's own token can't turn Pages on. Until then the pages workflow fails; rerun it after he switches it on.
- **The App Store Connect key must be on Expo** for submits and metadata pushes from CI. If a run says "No App Store Connect API Key found", the owner runs `eas metadata:push` (or `eas submit`) once in a terminal.

## Telemetry

- **The Sentry setup wizard isn't needed.** `@sentry/react-native` is already in the repo; the owner only creates the project and sends the DSN.
- **Sentry stays empty unless something breaks.** Errors shown on screen but handled (like the paywall error) were never sent until we added `captureError`. Report handled errors that matter.
- **Source maps aren't uploaded yet**, so JavaScript stack traces in Sentry are minified. Adding the `@sentry/react-native/expo` plugin needs a `SENTRY_AUTH_TOKEN`, or the build fails.
- **PostHog region matters.** The host must match the project's region (`us.i.posthog.com` for us).

## UI and code

- **HeroUI Native styles must be imported by the app's own `global.css`** (`heroui-native/styles`); Uniwind's `@variant` only works from the app's CSS chain.
- **Entrance animations half-run on web when a screen mounts under a modal**, so `enterUp()` is off on web.
- **Prettier without `--config .prettierrc` reformats `packages/*` with semicolons** when run from an app folder. Always pass the config.
- **A drag handler that grabs scroll gestures fights the tray's scroll.** The DockSheet tray used to jump to full height on scroll; now it only changes height from its handle.
- **Users expected Instagram-style editing**: a full-screen text editor, an x on the selected item, press-and-hold for options, a half-height tools tray, and a spinner whenever photos load. Build these from the start; the parts are in `packages/ui` (`DockSheet`, `BusyOverlay`) and `apps/carousel/app/screens/editor/`.
- **Negative sizes crash SVG on some platforms.** Return nothing when a computed width is 0 or less.

- 2026-12-24 (learnai): a game draws its own look, so `app/game/` and the game screens use React Native's `Text` and inline per-press styles, with one `eslint-disable` header naming the reason, instead of `@app-factory/ui` presets (fixed line heights clip display fonts like Fredoka).
- 2026-12-24 (learnai): the agent machine's ImageMagick has no SVG renderer and no Chrome. To turn an SVG (icon, character) into PNG, install `@resvg/resvg-js` in `/tmp` and render there; flatten iOS icons with `convert -alpha remove -alpha off`, since App Store icons can't have transparency.
- 2026-12-24 (learnai): with no simulator here, check a game's flow with a jest test that plays it through the real screens (`@testing-library/react-native`, fake timers, sounds and haptics mocked); see `apps/learnai/app/screens/LevelScreen.test.tsx`.

## Content and review risk

- **Photos need a clear right to use them.** Stock or Instagram photos of real people are a copyright risk. Lingerie, swimwear, smoking or shirtless shots in sample art or store screenshots risk rejection or a 17+ rating. Note each sample's source in `assets/samples/SOURCES.md`.
- **Rival apps are for ideas only.** Apple rejects look-alikes; use our own art, wording and layout.
- **JS can't tell TestFlight from the App Store on iOS.** Both run the same binary with no `embedded.mobileprovision`, so `expo-application`'s release type says `APP_STORE` for both (2026-12-17). A tester-only switch must be pinned to TestFlight-only build numbers, or use a native check of `Bundle.main.appStoreReceiptURL` ending in `sandboxReceipt`. MirrorStep pins its tester Pro switch to build 2 and gets the native check in build 3.
- **Frosted glass works over the air; real iOS Liquid Glass doesn't.** `expo-blur` (`BlurView`, tint `systemUltraThinMaterialDark`) is in the Expo template's binary, so glass buttons and a Photos-style scrubber ship by OTA. Apple's Liquid Glass needs `expo-glass-effect`, a native module, so it waits for the next build (2026-12-17, MirrorStep player). Keep blur views few: one glass strip for a row of chips, not one per chip.
- **Photos picks can fail with PHPhotosErrorDomain 3164 when the video sits in iCloud.** Pass `shouldDownloadFromNetwork: true` to `launchImageLibraryAsync` and show a loading screen while it downloads (2026-12-17, MirrorStep).
- 2026-12-17 (dancemirror): expo-video's useVideoPlayer releases the player on unmount, but on iOS a playing video's sound can carry on after its screen closes. Pause (and mute) every player yourself on blur, on beforeRemove and when the app goes to the background; see apps/dancemirror/app/dance/useStopOnLeave.ts.
- 2026-12-17 (dancemirror): a review screen that needs room for two videos works better as a fullScreenModal with an X than as a transparentModal half sheet; presentation changes are JS-only and ship over the air.
- 2026-12-17 (dancemirror): `@app-factory/ui`'s `Text` presets set a fixed line height (body is 23px), so a huge number in it (fontSize 120+) is clipped to nothing on iOS. Use React Native's own `Text` with an explicit `lineHeight` for countdowns and other display numbers.
- 2026-12-17 (dancemirror build 3): on-phone work that JS can't do (Vision poses, AVFoundation stitching, cover art, TestFlight receipt check) lives in a local Expo module under apps/<app>/modules/. Load it with requireOptionalNativeModule so the same JS still runs on builds made before the module existed.
- 2026-12-17: adding a native package or local module changes the fingerprint, so once it is pushed, OTAs from that branch no longer reach the older build. Ship any last fixes for the old build before pushing native changes.
- 2026-12-17: expo-glass-effect: check isLiquidGlassAvailable() and isGlassEffectAPIAvailable() before rendering GlassView (some iOS 26 betas crash without it); fall back to expo-blur.
- 2026-12-18 (dancemirror build 4): an ExpoView is main-actor isolated (UIView). Don't make it the AVCaptureVideoDataOutput delegate: put the capture session, writer and Vision in a plain NSObject class and hop to the main thread only to send events. The local module's podspec pins `swift_version = '5.9'` so strict Swift 6 checks don't fail the EAS build.
- 2026-12-25 (learnai): tests for screens that type out speech lines need fake timers plus `await act` in small steps (see `run()` and `go()` in `LevelScreen.test.tsx`), and `jest.setTimeout(60000)` so the root `pnpm test` doesn't hit the 5 s default. `react-native-keyboard-controller` needs `jest.mock(..., () => require("react-native-keyboard-controller/jest"))`.
- 2026-12-25 (learnai): on the web export, `accessibilityLabel` on a plain `Text` inside a `Pressable` list is not exposed as aria-label, so browser test scripts must click those words by their text.
- 2026-12-25 (learnai): once talking lines hold for their reading time, fixed waits in tests break. Wait for the thing itself: `go()` waits for a live button, `see()` for a text, and a loop that taps until a step ends must also stop when its button goes away (`spin()` in `LevelScreen.test.tsx`).
