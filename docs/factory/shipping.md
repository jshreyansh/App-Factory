# Shipping: checks, builds, TestFlight, updates, listing

## Checks before every push

From the repo root, after `pnpm install`:

```sh
pnpm typecheck
pnpm test
pnpm lint
```

Or per app, from `apps/<slug>`:

```sh
npx tsc --noEmit -p .
npx eslint app
npx jest
npx prettier --config .prettierrc --write <changed files>    # always pass --config, see gotchas.md
node --import tsx --test packages/<pkg>/src/*.test.ts       # package tests, from the repo root
```

**iOS bundle check.** Web screenshots can look right while the iOS bundle is broken (this crashed Fotodrop build 5). Before a build, export the iOS bundle and check that Uniwind's native build is in it:

```sh
cd apps/<slug>
npx expo export -p ios --output-dir /tmp/iosout --no-bytecode --no-minify --clear
B=$(ls /tmp/iosout/_expo/static/js/ios/*.js)
grep -c "useStyle" "$B"        # must be more than 0 (Fotodrop: 38)
grep -c "getWebStyles" "$B"    # must be 0
```

**Web screenshots.** `npx expo export -p web --output-dir /tmp/webout`, serve the folder, and drive it with Puppeteer at a phone viewport to screenshot every screen for the owner. Native-only parts (SwiftUI pickers, action sheets, StoreKit) don't show on web. Set `EXPO_PUBLIC_SCREENSHOTS=1` for sample paywall prices in the web export.

There is no iOS simulator in a Linux agent box. The owner's TestFlight install is the real device test, so make the most of each build.

## Commit tags start CI

`.github/workflows/eas.yml` runs when a pushed commit's message contains `[eas `. The first tag in the message wins. With no tag, the job is skipped.

| Tag | What it does |
| --- | --- |
| `[eas build app=<slug> profile=production]` | Production iOS build on EAS (add `platform=all` for Android too). The run waits and fails if the build fails. |
| `[eas update app=<slug> profile=production]` | Over-the-air update to the `production` channel. Reaches only builds with the same fingerprint (native code). |
| `[eas submit app=<slug> profile=production build=<build id>]` | Sends a finished build to App Store Connect / TestFlight, using `ascAppId` in the app's `eas.json` and the App Store Connect key on Expo. |
| `[eas watch build=<build id>]` | Follows a build started elsewhere. |
| `[eas metadata app=<slug> profile=production]` | Lints and pushes `store.config.json` to App Store Connect. Fails if Expo reports errors. Never submits for review. |

Also runnable by hand: GitHub > Actions > "EAS build and update" > Run workflow (only once the workflow is on `main`).

Rules:

- Never push an empty commit to trigger CI; tag a commit that carries a real change.
- Don't write a tag in prose in a commit message ("use [eas build ...]" once triggered a broken run).
- If the lockfile changed, commit `pnpm-lock.yaml`; CI installs with `--frozen-lockfile` and fails otherwise.
- Read results with `gh api repos/jshreyansh/App-Factory/actions/runs?branch=<branch>` and the run's jobs and logs. `node scripts/eas-build-errors.mjs` prints the errors of a failed EAS build.
- The Expo connector (if your agent has it) can also list builds, submit to TestFlight and read TestFlight crashes and feedback.

## Build or update?

- **Build** after any native change: a new native package, app.json plugins or settings, icon or splash, permissions, version bump. Each build needs the owner's yes.
- **Update** for JavaScript and assets only. Runtime version is the app's fingerprint, so an update published from a commit whose native side differs from the installed build goes to a different runtime and never reaches it. Check with `npx expo-updates fingerprint:generate --platform ios` in the app folder: the last `"hash"` in its output is the runtime, and it must match the build's runtime on expo.dev.
- Apps check for updates at launch (waiting up to 2.5 s) and when they come back to the foreground, and apply on the next launch. Tell the owner to close and reopen the app twice.
- An icon change alters the fingerprint. Ship icon changes with a build, and publish pending JavaScript fixes before the icon commit if the current build should still get them.

## TestFlight

1. Build with the production profile (build number goes up by itself; version from `app.json`).
2. Submit with the submit tag or the Expo connector. Apple mails the owner when processing finishes.
3. The owner installs, opens twice, and reports. TestFlight crash reports reach the Expo connector and App Store Connect; JavaScript errors and handled errors reach Sentry.

## Store listing

`apps/<slug>/store.config.json` is the listing as code. Push with the metadata tag after the owner's yes. Required before it goes through: a `privacyPolicyUrl`. Screenshots, App Privacy, price and review contact are set by the owner in App Store Connect.
