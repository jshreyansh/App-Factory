# Dance Mirror (apps/dancemirror)

Updated 2026-12-17. Week 2 app: offline dance practice mirror with on-device beat detection, 8-beat steps, mirror with L/R labels, slow-mo, trim, A–B and saved named loops, front-camera recording (mic off, countdown, auto-stop), and side-by-side review. Spec: [apps/dancemirror/SPEC.md](../../../apps/dancemirror/SPEC.md).

## Ids

| | |
| --- | --- |
| Home-screen name | Dance Mirror |
| App Store name | Dance Mirror (owner to verify availability on India & US App Store) |
| Bundle id | `com.feynest.appfactory.dancemirror` |
| App Store Connect Apple ID | Not created yet (`eas.json` > `submit.production.ios.ascAppId`) |
| Expo project | `@jshreyansh34/dancemirror`, not initialized yet (`app.json` > `extra.eas.projectId`) |
| Slug and URL scheme | `dancemirror` (Supabase redirect `dancemirror://**`) |
| Paywall mode | `one_time`, entitlement `pro`, current offering |
| Proposed product | Non-consumable `dancemirror_pro_lifetime` mapped to RevenueCat package `$rc_lifetime` |
| Sentry | Not created yet (org `feynest`, project `dancemirror`) |
| PostHog | US cloud, project API key not set yet |
| Public keys | Defaults in `apps/dancemirror/app/config/env.ts` (all optional; empty until owner creates projects) |

## Built on branch `app/dancemirror`

- **Screens**: `IntroScreen` (first-launch overview), `HomeScreen` (video picker, bundled 32s 120 BPM sample, saved sessions), `PracticeScreen` (reference + front camera in Stacked/Side/PiP/Ghost layouts, mirror with L/R labels, 0.25x/0.5x/0.75x/1x pitch-preserving slow-mo, auto 8-beat step split, quick manual step marking, trim with reset, A–B loop & saved named loops, 3s/5s/10s countdown, mic-off recording with auto-stop), `ReviewScreen` (synced side-by-side/stacked playback including slow-mo takes, mirror with L/R, take switcher, delete, retake, Save to Photos), `PaywallScreen` (`one_time` custom paywall), `SettingsScreen` (countdown preference, intro replay, restore purchase, optional sign-in, privacy/about/telemetry/update status).
- **On-device audio decode & BPM**: local Expo module `apps/dancemirror/modules/audio-pcm` (Swift `AVAssetReader` streaming mono Float32 PCM to temp file on iOS; Web Audio API on web; safe fallback on Android) + pure-TS beat tracker in `app/dance/beats.ts`.
- **On-device storage**: MMKV metadata + copied reference videos and recorded takes under `Paths.document/sessions/<id>`. No backend calls.
- **Events wired for PostHog**: screen views, `sample_opened`, `reference_picked`, `beats_detected`, `beats_not_detected`, `steps_from_beats`, `step_marked`, `loop_saved`, `practice_started`, `recording_done`, `take_saved`, `paywall_shown`.

## Waiting on (owner steps before first TestFlight build & launch)

- **Owner**: verify "Dance Mirror" name availability on App Store (India & US) and confirm one-time price.
- **Owner**: merge PR (or approve triggering the first cloud build to initialize the Expo project), then run `eas credentials --platform ios` once for `com.feynest.appfactory.dancemirror`.
- **Owner**: create the App Store Connect app and share its Apple ID (`ascAppId` for `apps/dancemirror/eas.json`).
- **Owner**: create non-consumable IAP `dancemirror_pro_lifetime` in App Store Connect (requires Paid Apps Agreement Active) and attach it to entitlement `pro` / package `$rc_lifetime` in RevenueCat; share the public iOS SDK key (`EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `appl_...`).
- **Owner**: add `dancemirror://**` to Supabase Redirect URLs and `com.feynest.appfactory.dancemirror` to Supabase Apple Client IDs (optional sign-in).
- **Owner**: create Sentry project (share `EXPO_PUBLIC_SENTRY_DSN`) and PostHog project/key (share `EXPO_PUBLIC_POSTHOG_KEY`).
- **Owner**: host privacy policy URL and update `factoryConfig.links.privacy` + draft `store.config.json`.
- **Device test**: on-device iOS testing via TestFlight (no iOS simulator in Linux agent environment)—specifically verify `AVAssetReader` PCM decode on real iPhone camera-roll videos, front-camera mic-off recording, and slow-mo review sync.
