# MirrorStep: Dance Practice (apps/dancemirror)

Updated 2026-12-17. Week 2 app: offline dance practice mirror with on-device beat detection, 8-beat steps, mirror with L/R labels, slow-mo, trim, A–B and saved named loops, front-camera recording (mic off, countdown, auto-stop), and side-by-side review. Spec: [apps/dancemirror/SPEC.md](../../../apps/dancemirror/SPEC.md).

## Ids

| | |
| --- | --- |
| Home-screen name | MirrorStep in the app's own screens (OTA). The iPhone home-screen label is still "Dance Mirror" in build 2; `app.json` `name` and the permission texts change to MirrorStep with the next build, since they move the fingerprint |
| App Store name | MirrorStep: Dance Practice (owner's pick 2026-12-17; "Dance Mirror" and "Mimic Dance" were taken) |
| Bundle id | `com.feynest.appfactory.dancemirror` |
| App Store Connect Apple ID | `6848782791`, SKU `dancemirror-001` (`eas.json` > `submit.production.ios.ascAppId`) |
| Expo project | `@jshreyansh34/dancemirror`, id `4fbf7a96-c6e5-4923-bb8b-b49a6e274ee1`; update URL `https://u.expo.dev/4fbf7a96-c6e5-4923-bb8b-b49a6e274ee1` (created by CI 2026-12-17) |
| Slug and URL scheme | `dancemirror` (Supabase redirect `dancemirror://**`) |
| Paywall mode | `one_time`, entitlement `pro`, current offering |
| Proposed product | Non-consumable `dancemirror_pro_lifetime` mapped to RevenueCat package `$rc_lifetime` |
| Sentry | Not created yet (org `feynest`, project `dancemirror`) |
| PostHog | US cloud, project API key not set yet |
| Runtimes | Build 2: `d043a4d889d36cbdc26b77423c98fcc88dfb6454` (eas.json without `ascAppId`). From the commit that restored `ascAppId`: `fe80d1c0006e4bb7619d1ff5ee763daec0a8aa55`, which only the next build will have |
| Public keys | Defaults in `apps/dancemirror/app/config/env.ts` (all optional; empty until owner creates projects) |
| Privacy and support | `site/dancemirror/privacy` and `/support`, live at `https://jshreyansh.github.io/App-Factory/dancemirror/privacy/` once merged to main (GitHub Pages deploys from main) |

## Built on branch `app/dancemirror`

- **Screens**: `IntroScreen` (first-launch overview), `HomeScreen` (video picker, bundled 32s 120 BPM sample, saved sessions), `PracticeScreen` (reference + front camera in Stacked/Side/PiP/Ghost layouts, mirror with L/R labels, 0.25x/0.5x/0.75x/1x pitch-preserving slow-mo, auto 8-beat step split, quick manual step marking, trim with reset, A–B loop & saved named loops, 3s/5s/10s countdown, mic-off recording with auto-stop), `ReviewScreen` (synced side-by-side/stacked playback including slow-mo takes, mirror with L/R, take switcher, delete, retake, Save to Photos), `PaywallScreen` (`one_time` custom paywall), `SettingsScreen` (countdown preference, intro replay, restore purchase, optional sign-in, privacy/about/telemetry/update status).
- **On-device audio decode & BPM**: local Expo module `apps/dancemirror/modules/audio-pcm` (Swift `AVAssetReader` streaming mono Float32 PCM to temp file on iOS; Web Audio API on web; safe fallback on Android) + pure-TS beat tracker in `app/dance/beats.ts`.
- **On-device storage**: MMKV metadata + copied reference videos and recorded takes under `Paths.document/sessions/<id>`. No backend calls.
- **Events wired for PostHog**: screen views, `sample_opened`, `reference_picked`, `beats_detected`, `beats_not_detected`, `steps_from_beats`, `step_marked`, `loop_saved`, `practice_started`, `recording_done`, `take_saved`, `paywall_shown`.

## Status (2026-12-17)

- Review by Claude: typecheck, lint, 53 tests and the iOS bundle check pass (Uniwind native build in, no web styles). OTA is wired like Fotodrop: `@app-factory/updates`, fingerprint runtime, `checkAutomatically: NEVER`, `production` channel. Sign-in, paywall (`one_time`), Sentry and PostHog are wired and stay off until their keys are set.
- First build tag created the Expo project, then stopped at "Credentials are not set up" (expected, no build minutes used).
- Credentials set up by the owner; first production build, build 2 (EAS `4b41fe37-b7dd-4e69-9045-48ccfe06e2b2`, runtime `d043a4d889d36cbdc26b77423c98fcc88dfb6454`), finished 2026-12-17. App Store Connect record being created (SKU `dancemirror-001`).

- 2026-12-17: Owner asked for the Dance Buddy (iDance, `jshreyansh/iDance` branch `appbuild`) flow. Ported as an update to build 2: full-screen player with loader, right rail (mute, mirror, trim, speed, steps), iDance trim bar, ready card with speed/segment/countdown, PiP / side by side / swap recording, "Compare Your Dance" sheet (synced side by side, scrubber, replay / play / share, retake). Reuse iDance components and logic rather than redesigning.
- 2026-12-17: Owner's scope: one flow Home > Player > Record > Compare; uploads only, all on device, no backend; skeletons on-device (Apple Vision) with a record with or without skeleton option; stitched side-by-side export with a small watermark like Fotodrop. Build 3 holds the native parts. Open: free export with watermark, or Pro only.
- 2026-12-17: `eas.json` on `app/dancemirror` is kept without `ascAppId` so updates reach build 2 (runtime `d043a4d8…`). Put it back (Apple ID 6848782791) in the commit that tags build 3.

## Waiting on

**Before the first TestFlight build (owner):**

1. ~~`eas credentials --platform ios`~~ Done 2026-12-17: distribution certificate reused, new provisioning profile `7W753SSTJW`.
2. ~~App Store Connect app~~ Created 2026-12-17 as "MirrorStep: Dance Practice", SKU `dancemirror-001`. Apple ID `6848782791` is in `eas.json`.
3. ~~Submit build 2 by hand~~ Done 2026-12-17: the owner ran `eas submit`; key `48HY6B9H78` is now assigned to this app on Expo, and build 2 is on TestFlight (group "Team (Expo)"). Export compliance is answered in the build (`ITSAppUsesNonExemptEncryption: false`).

**After (owner, then agent wires keys and ships them by OTA):**

- One-time price.
- Supabase: add `dancemirror://**` to Redirect URLs and `com.feynest.appfactory.dancemirror` to Apple Client IDs.
- App Store Connect: non-consumable `dancemirror_pro_lifetime` (Paid Apps Agreement already needed for Fotodrop) with a 1284 x 2778 review screenshot.
- RevenueCat: add the iOS app, import the product, attach to entitlement `pro`, package `$rc_lifetime` in the current offering; send the `appl_` key.
- Sentry project `dancemirror` in org `feynest` (send the DSN) and a PostHog project (send the `phc_` key).
- Merge PR #4 so the privacy page goes live.
- Device test on TestFlight: `AVAssetReader` audio decode on real camera-roll videos, front-camera mute recording, slow-mo review sync.

## Path to App Review (2026-12-18)

- 2026-12-18: Build 3 (EAS `68eb0858-8611-45e1-b518-2e3da47ecb02`, runtime `592a74adb121f3fdca824768d51c661aaf3207a8`) on TestFlight: songs, on-device skeletons (local module `modules/mirror-studio`), side-by-side export, Liquid Glass, bull icon. Updates from `app/dancemirror` now reach build 3 only.
- 2026-12-18: Shared sign-in screen from `feat/sign-in-screen` merged in, Apple only (`auth.email: false`), dark colours (`appleButton="white"`).
- 2026-12-18: Privacy and support pages updated for songs, skeleton and export. Listing drafted in `apps/dancemirror/store.config.json` (Health & Fitness + Photo & Video, 4+). App Review notes in the project's shared folder (`app-factory/mirrorstep/app-review-notes.txt`), written ahead of Apple's 2.1 questions.
- 2026-12-18: Owner's call: MirrorStep launches free, with no sign-in and no paywall, everything open; Google ads may come later, not in this release. `factoryConfig.features` (`signIn: false`, `pro: false`) hides sign-in, Pro and Restore, unlocks everything, and keeps the side-by-side mark as branding. RevenueCat, the one-time product and the Supabase steps are not needed. Listing, privacy, support pages and review notes rewritten for a free app.
- Owner, in order: test build 3; Sentry DSN and PostHog key (or skip them, then App Privacy is "Data Not Collected"); phone screenshots for framing; yes to merge PR #4 (pages go live); yes to the final build; App Privacy, age rating, price Free, screenshots, notes, Submit.
- 2026-12-18: Owner tested build 3. "Mark step" button no longer shows a number (splitting a step renumbers the rest). Home redesigned: Continue card for the latest dance, Video/Song/Sample tiles, 2-column grid with still frames from each video (paused, muted expo-video players, first 12 only), readable names ("Dance · 18 Dec" instead of raw file names like FWA_…/IMG_…), rename and delete from the ⋯ button or a long press. Free app keeps any number of dances. Shipped by OTA to build 3 (runtime 592a74ad). Ads planned for 1.1.
- 2026-12-18: Owner: crash reports and analytics ON for 1.0; sign-in and payments stay off and hidden (features flags) for a later version. env.ts defaults to the factory's shared Sentry DSN and PostHog key (events tagged app=dancemirror). Privacy page wording trimmed (no upgrade screen). App Privacy answers: Crash Data, Other Diagnostic Data, Product Interaction, Device ID, Coarse Location; not linked, no tracking. Shipped by OTA to build 3.
- 2026-12-18: Owner was confused by "No steps" right after upload. Steps come from on-device beat finding (decode audio, find the beat grid, split every 8 beats) that runs once when a dance first opens. The player now says "Finding the beat…" with a spinner in the step strip while it runs, and says plainly when no steady beat was found. OTA to build 3.
- 2026-12-18: Build 4 started (owner: "complete build 4 with all the things we discussed"; starter videos held for rights). New shared package `packages/movement-engine` (core movement layer + dance layer, on-device, reusable for other sports). OTA to build 3 first: Analyze steps on tap (no auto-split on upload), every take judged in the background with a score, best take and a coloured skeleton in Compare, Drill weakest step at 0.75x. Native in build 4: `MirrorCameraView` (AVCaptureSession + Vision at 15 fps, silent, mirrored front takes) behind a remembered Live score switch on the ready card, with expo-camera as the fallback (switch off, Low Power Mode, hot phone, under 2.8 GB memory, or any camera error); live green/amber/red limbs, framing and light hints, beat pulse while recording; side-by-side export draws the take's coloured bones and a "82 · Great" badge when the skeleton is on.
- 2026-12-18: Owner asked for a learning-flow check. Found: default steps too short (half an 8-count), no rest between loop repeats, speed button only goes down, chaining steps hidden, Retake/Drill forget the step, controls hide while the dancer is away from the phone. Fixes waiting on the owner's yes; all JS, can go to build 4 by OTA.
- 2026-12-18: Build 4 (EAS d96065d3, runtime 26e6c91a) compiled the native camera on the first try. Owner said yes to the learning fixes, so they go into build 5 (same runtime, JS only): Analyze steps aims for one 8-count per step and splits into 4-counts only where moves change fast (relative change against a local baseline; half-time grids handled); a 5-6-7-8 count-in on the song's beat before each repeat of a looping step (drawer chip, remembered, tap play to skip); speed tap goes up 0.25→1, hold shows all four; Next grows a chain of steps and step hold offers "Loop steps 1–N"; Retake/Drill come back to the same Practice (no video reload) and map the stretch back to its steps; Retake goes straight to the countdown once the camera is up; controls stay up while a step loops (lighter dim); label "Step 14/16 · Rep 3"; record button has its own spot at the strip's right edge. Build 4 was not sent to TestFlight; build 5 replaces it.
- 2026-12-18: Owner reviewed the layout: keep the current strip (record button stays in the step row, play/pause row stays roomy) and keep chaining by tapping the next step. Taken back: record button move, Next growing a chain, "Loop steps 1–N" in the hold menu. Added: double tap on the left or right 30% of the video skips 2 s back or forward (more taps on the same side keep adding, with a badge); double tap in the middle still plays or pauses, one tap still shows the controls. Build 5 (record move baked in) is not sent; build 6 carries this. Owner was offered three layout sketches; layout changes wait for his pick.
- 2026-12-18: Bug (owner, build 3): on Compare the take showed as a frozen first frame (iOS Live Text button on it) while the reference played. Cause: the take was re-seeked to match the reference every 50 ms whenever it drifted 0.2 s, including while its file was still loading; with the new background pose reading competing for the phone, it never caught up, so it never started. Fix: Compare waits (up to 1.5 s) for the take to be ready, nudges only a playing take and at most once a second, never past a take's own end, and turns Live Text off on both videos. Sent by live update to runtime 26e6c91a (build 6); build 3 keeps the bug.
- 2026-12-18: Build 6 (EAS 03274534) sent to TestFlight; the Compare fix reaches it as a live update (group 5f87734e). Build 5 not sent.
- 2026-12-18: Practice tray rebuilt to the owner's layout (live update on runtime 26e6c91a): row 1 play, speed chip (tap faster, hold for all, red when not 1×), scrubber with step ticks, time; replay-step/next-step buttons dropped; step number and Rep flash on the video. Row 2: Analyze steps (MirrorStep mark icon, no sparkle) and Mark step on a fresh video; while marking by hand both stay pinned before record; after analysis the chips fill the row, More/fewer and Analyze again stay in the ⋯ drawer. Short videos auto-analyze on open when this phone is expected to finish in ~8 s (timed per device, first guess from device year); marks added during a run are kept.
- 2026-12-18: From the owner's build 6 test (live update on runtime 26e6c91a): his live skeleton never showed while recording because the warm/Low Power guard sent recording to the plain camera; now only heat or a small phone turns it off, Low Power Mode keeps a plain skeleton at 10 poses/s, and the sheet says which. Ready sheet rebuilt as one compact bottom sheet (layout, speed on one row, count-in, Skeleton and Live colours toggles), with side-by-side videos moved above it. Compare score number was clipped by the shared body line height (fixed). Live Text icon turned off on the practice and home videos too.
- 2026-12-18: Owner heard a video playing behind Compare after a take (live update on runtime 26e6c91a). Cause: after the take saved, a late time update or end-of-video event on the practice reference could start the 5-6-7-8 count-in or the loop again after the screen had lost focus, so the reference restarted behind Compare. Fixed three ways: the reference pauses the moment recording stops; loops and count-ins only run while Practice is in front; and any player that starts while its screen isn't in front is paused at once (useStopOnLeave).
