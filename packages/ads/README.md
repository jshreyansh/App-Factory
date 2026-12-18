# @app-factory/ads

Google ads (AdMob) for every app: the consent form Google requires in the EEA, UK and Switzerland
(UMP), the iOS tracking prompt (ATT), a bottom banner, and full-screen ads at natural breaks with
app-wide caps. Off by default. Nothing starts, no form or prompt shows, until an app turns it on.

Library: `react-native-google-mobile-ads` **pinned to 17.0.0**, the last version that supports our
React Native 0.83. 17.1 and later need React Native 0.86 (Expo SDK 56). Move the pin when the
factory moves to SDK 56.

## Add ads to an app

1. **Dependencies** (`apps/<slug>/package.json`): `@app-factory/ads`, `react-native-google-mobile-ads@17.0.0`,
   `expo-tracking-transparency ~55.0.18`. The template already has them.
2. **Native config** (`app.json` plugins): `["@app-factory/ads", { "iosAppId": "ca-app-pub-...~...", "trackingText": "..." }]`.
   The plugin adds the AdMob app id, Google's 50 SKAdNetwork ids (`skadnetwork.js`), the tracking
   prompt text and delayed measurement. Without `iosAppId` it uses Google's sample app id, which only
   ever serves test ads. This is native: **changing it needs a new build.**
3. **Config** (`app/factory.config.ts`): an `ads` block (`AdsConfig`), switch and unit ids read from `env.ts`.
4. **Provider** (`app/app.tsx`): inside `PaywallProvider`, wrap the navigator in
   `<AdsProvider config={factoryConfig.ads} adsFree={isActive || loading}>`, so paying users never see ads.
   An app with no paywall passes `adsFree={false}`.
5. **Placements:** `<AdBanner placement="home" />` as a browse screen's footer, and
   `const ad = useInterstitial("export_done"); await ad.atNaturalBreak()` right after a finished task.
6. **Settings:** when `useAds().privacyOptionsRequired` is true, show an "Ad privacy choices" row that
   calls `openPrivacyOptions()`. Google requires it where the consent form applies.

## Where ads go

- Banner: one, pinned at the bottom of a browse screen (home, library). Never in an editor, a camera
  or recording view, a player, or over something the user is working on.
- Full-screen: only at a natural break, after the work is saved (an export, a saved take). Never
  before or during a task. Defaults: the first break of each session is skipped, then at least 180 s
  apart, at most 3 a session (`interstitial` in `AdsConfig`).
- Rewarded ads are supported by the library but not wired yet.
- `maxAdContentRating: "G"` keeps ads suitable for a 4+ App Store rating.

## The switch and test ads

- `enabled: false` (default, `EXPO_PUBLIC_ADS_ENABLED`): ads code is in the app but never runs.
- Development builds always load Google's test units, whatever the config, so nobody taps a real ad
  by accident (AdMob suspends accounts for invalid clicks).
- Release builds load only real unit ids (`ca-app-pub-<16 digits>/<digits>`, not Google's sample
  publisher). With the switch on but no real ids, ads stay off.
- Unit ids and the switch are JavaScript, so they can go out by over-the-air update, but only to a
  build that already has the ads SDK and the app's real AdMob app id.

## Order at launch

`AdsProvider` runs Google's required order once per launch: consent form if needed
(`AdsConsent.gatherConsent`), then the tracking prompt if `requestTracking` and nobody answered it,
then `setRequestConfiguration` and `initialize`. Errors go to `onError` (crash reports) and never
reach the app. Ad events go to `onEvent` (analytics): `ads_consent_done`, `ads_tracking_answer`,
`ad_shown`, `ad_failed`.

`pnpm test` runs the unit tests for unit-id choice and the caps (`src/policy.test.ts`).
