# AI Native (apps/learnai)

Updated 2026-12-26. Learn-AI game, the factory's first game. Each level is one toy you play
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
- **Game code** in `app/game/`: `engine.ts` (pure: the tiny next-word model, the creativity dial, token chopping, stars), `stage/` (the new level screen used by levels 1 to 3: `Stage.tsx` shell with talking header, pinned main button and answer sheet; `parts.tsx` shared toys; `kit.tsx` parts; `wheel.tsx` word wheel and temperature dial; `level1.tsx`, `level2.tsx`, `level3.tsx`), `levels.tsx` (the map's World 1 titles, and the older classic screen's levels, no longer played for levels 1 to 3), `ui.tsx` (night sky, 3-layer buttons, count bars, dial, feedback sheet), `cast/` (Professor Bramble the badger, Mo, Glitch the fox and Coach Tusk the walrus: original SVG rigs that breathe, blink, talk and react; `chars.ts` maps old names to them), `sound.ts` (expo-audio, 30 bell-style dings made by `scripts/make-dings.mjs` into `assets/sounds`; right answers climb with the combo; no voices), `haptics.ts`, `progress.ts` (stars, sparks, day streak in MMKV, no account).
- **Screens**: `Home` is a bottom tab bar (the game's own `TabBar`: Learn, Road, Profile). `MapScreen` (Learn: the winding path, START/NEXT tag, pulsing next node, locked nodes shake, Glitch boss at the end, and a link to the road), `RoadScreen` (the six worlds as ranks Curious, Prompter, Fact-checker, Trainer, Maker, Builder, with "you understand AI", "you're proficient" and "you're building" steps and the AI Native goal; data in `app/game/road.ts`), `ProfileScreen` (rank, % to AI Native, streak, sparks, stars, levels, and the Keep line of each finished level) and `LevelScreen` over the tabs (steps with answers pinned to the bottom, feedback sheet with rotating praise, a missed step comes back once at the end, done screen with stars, "your tune" replay, sparks, streak and the Keep line). Practice and Quests tabs aren't built yet.
- **Events**: screen views, `level_open`, `level_start`, `level_complete` (stars, misses, seconds), `level_quit`.
- Fonts: Fredoka and Nunito from `@expo-google-fonts` (OFL). Icon and characters are our own.
- **How a stage level is built**: each level starts with a learn card ("You'll learn" and "By the end, you can" on the Start screen), ends with a Teach it step (a cast member asks for help; the player puts 3 idea tiles in order, 2 tiles are myths, right earns a badge), then Try it today and Done. Talking is paced: each line holds for `readMs` (1.1 s plus 0.26 s a word, up to 4.2 s) with dots while more is waiting, a tap moves on, and a new screen drops anything still queued. Every new level is checked against the [level checklist](../games/level-checklist.md).
- **Level 3, The word chopper** (13 steps): count the r's in strawberry, see it through the machine's eyes (str, aw, berry turn into numbers), chop words from the bag, Tusk's quick fire, type your own word, guess the pieces for stars, Glitch's banana trick, name card (Tokens), beat Glitch (easy or tricky jobs, 3 hearts), Teach it, Try it today, Done. Its Done button goes to level 4.
- **Level 4, Look back further** (12 steps, `stage/level4.tsx`): tell the chatbot your name, watch it slide out of the window, the 1 to 3 word window slider, Window watch for stars with a twist, Glitch's lost-rule trick, name card (Context window), Fresh start (pack 3 facts into a new chat), beat Glitch (keep going or fresh chat, 3 hearts), Teach it, Try it today, Done.
- **Level 5, You are what you read** (12 steps, `stage/level5.tsx`): ask two chatbots, feed the shelf toward 3 goals, write your page, outvote the pirates, fill the gap (last answer: no book), Glitch's fake book, name card (Training data), beat Glitch (3 hearts), Teach it, Try it today, Done goes on to the boss.
- **World 1 boss, Glitch's word machine** (node 6, 11 steps, `stage/boss.tsx`): one fight across the level. Start (FACE IT); Power it up (dark stage, warning stripes, press POWER ON, the five parts slam in, the 16-point health bar fills, BOSS card); Phase 1 next word, Phase 2 heat dial, Phase 3 pieces (3 rounds each, a hit per right answer, one light on the machine goes out per phase); Reboot (red stage, angry face for the rest of the fight, heals 3 as a red shield, cages one heart, one question wins it back); Phase 4 window, Phase 5 books; Final overload (rainbow frame, 7-second fuse for a FAST bonus, a two-fixes-at-once last round, K.O.); Collapse (tap the sparking machine, it blows apart, a small sad Glitch); World complete (Curious badge, the five ideas light up, sticker, World 2 unlocked teaser, BACK TO THE MAP). Damage numbers with CRIT/FAST/K.O., sparks, cracks and a combo tag on the machine. Three hearts last the whole fight; out of hearts, only the current phase starts again. Finishing it gives level 6 stars, which the road reads as World 1 done (World 2 shows as next). Art is drawn with Views and SVG, and motion is skipped when Reduce Motion is on.
- **Talking:** one line at a time. A line after an unread line waits for a tap on the bubble, NEXT, the main button or a touch in the play area; the play area dims and NEXT replaces the main button meanwhile. A back arrow shows the last 8 lines. A disabled main button shows the step's task. No speech bubbles in the play area.
- Checks: typecheck, lint, 44 tests (engine, progress, the map, the road, the profile, the tabs, a full play-through of levels 1 to 3 through the real screens, and play-throughs of level 4, level 5 and the boss, the boss including a lost-hearts retry) and the iOS bundle check pass.

## Waiting on

**Before App Review (owner):** App Privacy answers, screenshots, age rating check, and the owner's yes to submit.

**Later:** prices and products, Supabase Apple client id and redirect, worlds 2 to 6.

## History

- 2026-12-26: Crash report from Sentry (build 3, iPhone, iOS 27.3.1): a null pointer in Expo's shared object teardown (`SharedObject.appContext` setter in `.cxx_destruct`). It came before the boss update, so the boss is not the cause. Likely cause: the about 30 sound players that `game/sound.ts` keeps alive are torn down after the app context when the app restarts into an update (`Updates.reloadAsync`). Fix on the branch, not shipped yet: `releaseSounds()` frees every player, and `@app-factory/updates` gained a `beforeReload` hook that the app uses to call it. JS only, fingerprint unchanged. The first restart into the fix still runs the old code, so one more crash on that restart is possible. A full fix in the native layer needs `expo-modules-core` 55.0.18 or later (it lists a fix for a crash on bundle reload) and so a new native build, which waits for the owner's yes.
- 2026-12-26: Owner said "Build it in" for the World 1 boss page. Glitch's word machine is node 6 on the map (`stage/boss.tsx`), level 5's Done goes on to it, and beating it completes World 1. JS only, no new native packages, fingerprint unchanged, over-the-air update to build 3.
- 2026-12-26: Owner said yes to the reworked levels page: talking is now one line at a time with a NEXT gate (no timed holds), task lines on every toy step, level 2's trick lost its second bubble, and levels 4 and 5 are on the stage screen and playable on the map. JS only, fingerprint unchanged, over-the-air update to build 3.
- 2026-12-25: Owner's review of levels 1 and 2 (lines flipped by too fast, wanted the goal up front and a teach-a-kid ending, more game). Talking lines now hold for their reading time with dots, Start screens have a learn card, levels 1 and 2 end with Teach it, and level 3 moved to the stage screen with a guess-for-stars round, a Glitch boss and Teach it. Map titles: level 2 "The word wheel", level 3 "The word chopper". JS only, fingerprint still `5c7122e2…`, so it ships by over-the-air update to build 3.

- 2026-12-25: Owner said "Build it in" for the designed levels page. Levels 1 and 2 rebuilt on a new stage screen (`app/game/stage/`) from that page: new cast (Professor Bramble, Mo, Glitch the fox, Coach Tusk), talking header, type-it box on Try it today, word wheel and temperature dial for level 2, main button pinned at the bottom, missed steps come back before the end. The 31 old tones were replaced by 30 dings, and character babble was dropped. JS only, fingerprint still `5c7122e2…`, so it ships by over-the-air update to build 3. The home-screen icon still shows the old robot until a new build. Level 3 still uses the older screen.

- 2026-12-25: Owner played build 3. By over-the-air update (same fingerprint `5c7122e2…` as build 3): no bright border on top of the answer sheet; answer buttons pinned to the bottom and full width, lifting above the sheet; new bottom tabs (Learn, Road, Profile); the road to AI Native and a profile. The tab bar was never built in build 3, not removed.

- 2026-12-25: Owner confirmed the record's bundle ID is `com.feynest.appfactory.learnai` (App Information lists it as `jshreyansh34learnai <hash> - com.feynest.appfactory.learnai`). Build 3 (1.0.0) made on the GitHub Mac in about 22 minutes and uploaded to TestFlight; Apple accepted the delivery, with only the iOS 27 SDK warning for April 2027. Not sent for App Review.

- 2026-12-25: Owner sent AI Native's own App Store Connect record (Apple ID `6851990291`, SKU `learnai-001`); `ascAppId` set to it. No build yet.

- 2026-12-25: Apple refused build 2 (ITMS-90055): Apple ID `6849757696` is the Feynest app, whose bundle ID is `com.feynest.mobile`, so the upload never reached TestFlight. `ascAppId` removed until AI Native's own Apple ID arrives. Apple also warned that from April 2027 uploads need the iOS 27 SDK (Xcode 27).

- 2026-12-25: Owner set up iOS credentials (new provisioning profile, shared distribution certificate and App Store Connect API key) and created the App Store Connect app (SKU learnai-001). `ascAppId` added to `eas.json`. Build 2 (1.0.0) made on a GitHub Mac in about 26 minutes and uploaded, but Apple refused it (see above).
- 2026-12-24: Renamed AI Path to AI Native (owner's pick). Slug `learnai` and bundle ID unchanged.
- 2026-12-24: First build tag created the Expo project, then stopped at "Credentials are not set up" (expected, no build minutes used).
- 2026-12-24: Draft v1 quiz spec replaced by the toy design after the owner's play-test of the prototype ("better than before, build it and bring it to TestFlight fast"). App made from the template with World 1 levels 1 to 3.
