# @app-factory/updates

Over-the-air (OTA) updates for every factory app, built on `expo-updates` and EAS Update.
JavaScript, styling, copy and images can change without a new App Store build.

## What it does

- **At launch** it asks the update server for a newer version, for at most `launchWaitMs`
  (2.5 s by default). If one downloads in that time, the app restarts into it behind the
  splash, so people never see the old version. If not, the app opens as it is and keeps
  downloading.
- **When the app comes back** from the background it applies a downloaded update, or checks
  again if 15 minutes have passed since the last check.
- **Never blocks or crashes on a bad network.** Checks time out (8 s), downloads time out
  (20 s) and retry twice; any failure just means the app keeps the version it has.
- **Settings footer**: `useOtaUpdates().info.label` reads "Update 3f2a1c9 · Dec 16" or
  "Built-in version", so you can tell which version a tester is on.

Ideas borrowed from iDance (appbuild branch): its own check instead of the automatic one,
timeouts, download retries, and falling back to the running version on any error. Changed
here: the launch wait is short and the rest happens in the background, instead of a full
progress screen on every launch.

## Use

```tsx
import { OtaUpdates, useOtaUpdates } from "@app-factory/updates"

;<OtaUpdates config={{ reloadScreen: { backgroundColor: "#0D051C" } }}>
  <App />
</OtaUpdates>

const { info, updateReady, applyUpdate } = useOtaUpdates()
```

Pass `beforeReload` to free native objects (audio players and the like) just before the app restarts into an update. Objects still alive when the old runtime is torn down can crash the app on some Expo versions. AI Native uses it to release its sound players.

`apply: "manual"` turns off the restart on resume, for apps that would rather show their own
"Update ready" prompt and call `applyUpdate()`.

## App config (already set in apps/template, copied by `pnpm new-app`)

`app.json`:

```json
"runtimeVersion": { "policy": "fingerprint" },
"updates": {
  "url": "https://u.expo.dev/<projectId>",
  "checkAutomatically": "NEVER",
  "fallbackToCacheTimeout": 0
}
```

- `checkAutomatically: "NEVER"` hands the checking to this package, so the app and the
  native module don't both download at launch.
- `runtimeVersion` uses the **fingerprint** policy: Expo hashes the native side of the app
  (native packages, plugins, icons). An update only reaches builds with the same hash, so a
  JavaScript update can never land on a build that lacks a native module it needs. When the
  hash changes, `[eas update]` still publishes, but only the next build picks it up.

`eas.json` gives each build profile its own channel: `development`, `development-device`,
`preview` and `production`. An update goes to one channel only.

## Publishing an update

Push a commit whose message contains, for example:

```
[eas update app=carousel profile=production]
```

or run **Actions > EAS build and update** with `action = update`. The workflow runs
`eas update --channel <profile>` for that app. Builds on that channel pick it up on their next
launch or return to the app.

Needs a new build instead of an update: a new native package, a change to `app.json` plugins,
the icon or splash, permissions, or the app version.
