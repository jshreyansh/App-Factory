# AI Native (apps/learnai)

Updated 2026-12-25. Learn-AI game, the factory's first game. Each level is one toy you play
(be the autocomplete, turn a creativity dial, chop a word into tokens), then you get the name
for it. Spec: [apps/learnai/SPEC.md](../../../apps/learnai/SPEC.md). Design record: the owner's
"AI Path plan: play it, don't read it" doc and the World 1 prototype page.

## Ids

| | |
| --- | --- |
| Home-screen name | AI Native (owner's pick, Dec 24) |
| App Store name | "AI Native: Learn AI easily", subtitle "Become AI native, by playing" (owner's picks, Dec 24). Listing as code in `store.config.json`, not pushed yet. A search found no app named exactly AI Native, but several use the phrase; App Store Connect confirms when the record is made |
| Bundle id | `com.feynest.appfactory.learnai` |
| App Store Connect Apple ID | `6851990291` ("AI Native : Learn AI easily", SKU `learnai-001`), in `eas.json` > `submit.production.ios.ascAppId`. An earlier number, `6849757696`, was the Feynest app's record and Apple refused build 2 for it |
| Expo project | `@jshreyansh34/learnai`, id `35154aa6-b98b-4539-8934-7a2a55ac4c9c`; update URL `https://u.expo.dev/35154aa6-b98b-4539-8934-7a2a55ac4c9c` (created by CI 2026-12-24) |
| Slug and URL scheme | `learnai` (Supabase redirect `learnai://**` when sign-in is turned on) |
| Paywall mode | `subscription`, entitlement `pro`; hidden in this release (`features.pro: false`) |
| Sentry and PostHog | The factory's shared projects (as in Fotodrop and MirrorStep); every event carries `app=learnai` |
| Privacy and support | `site/learnai/privacy` and `/support`, live at `https://jshreyansh.github.io/App-Factory/learnai/privacy/` once merged to main |

## Built on branch `app/learnai`

- Made from the factory template with `scripts/new-app.mjs`, so sign-in (`@app-factory/auth`), purchases and paywall (`@app-factory/paywall`), crash reports and analytics (`@app-factory/telemetry`) and OTA updates (`@app-factory/updates`) all come from the shared packages. Sign-in and Pro are wired but hidden with `features: { signIn: false, pro: false }` for the play-test builds.
- **Game code** in `app/game/`: `engine.ts` (pure: the tiny next-word model, the creativity dial, token chopping, stars), `levels.tsx` (World 1 levels 1 to 3 as step toys), `ui.tsx` (night sky, 3-layer buttons, Nova's speech line, count bars, dial, feedback sheet), `chars.ts` (Nova and Glitch, original SVG, 5 moods), `sound.ts` (expo-audio, 31 generated tones in `assets/sounds`, each right answer plays the next note of the level's scale), `haptics.ts`, `progress.ts` (stars, sparks, day streak in MMKV, no account).
- **Screens**: `MapScreen` (Home: the winding path, START/NEXT tag, pulsing next node, locked nodes shake, Glitch boss at the end) and `LevelScreen` (steps, feedback sheet with rotating praise, a missed step comes back once at the end, done screen with stars, "your tune" replay, sparks, streak and the Keep line).
- **Events**: screen views, `level_open`, `level_start`, `level_complete` (stars, misses, seconds), `level_quit`.
- Fonts: Fredoka and Nunito from `@expo-google-fonts` (OFL). Icon and characters are our own.
- Checks: typecheck, lint, 28 tests (engine, progress, the map, and a full play-through of all three levels through the real screens) and the iOS bundle check pass.

## Waiting on

**Before App Review (owner):** App Privacy answers, screenshots, age rating check, and the owner's yes to submit.

**Later:** prices and products, Supabase Apple client id and redirect, levels 4, 5 and the Glitch boss (OTA), worlds 2 to 6.

## History

- 2026-12-25: Owner confirmed the record's bundle ID is `com.feynest.appfactory.learnai` (App Information lists it as `jshreyansh34learnai <hash> - com.feynest.appfactory.learnai`). Build 3 (1.0.0) made on the GitHub Mac in about 22 minutes and uploaded to TestFlight; Apple accepted the delivery, with only the iOS 27 SDK warning for April 2027. Not sent for App Review.

- 2026-12-25: Owner sent AI Native's own App Store Connect record (Apple ID `6851990291`, SKU `learnai-001`); `ascAppId` set to it. No build yet.

- 2026-12-25: Apple refused build 2 (ITMS-90055): Apple ID `6849757696` is the Feynest app, whose bundle ID is `com.feynest.mobile`, so the upload never reached TestFlight. `ascAppId` removed until AI Native's own Apple ID arrives. Apple also warned that from April 2027 uploads need the iOS 27 SDK (Xcode 27).

- 2026-12-25: Owner set up iOS credentials (new provisioning profile, shared distribution certificate and App Store Connect API key) and created the App Store Connect app (SKU learnai-001). `ascAppId` added to `eas.json`. Build 2 (1.0.0) made on a GitHub Mac in about 26 minutes and uploaded, but Apple refused it (see above).
- 2026-12-24: Renamed AI Path to AI Native (owner's pick). Slug `learnai` and bundle ID unchanged.
- 2026-12-24: First build tag created the Expo project, then stopped at "Credentials are not set up" (expected, no build minutes used).
- 2026-12-24: Draft v1 quiz spec replaced by the toy design after the owner's play-test of the prototype ("better than before, build it and bring it to TestFlight fast"). App made from the template with World 1 levels 1 to 3.
