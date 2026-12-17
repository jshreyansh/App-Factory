# @app-factory/telemetry

Crash reports with Sentry and product analytics with PostHog, shared by every app.

Each half stays off until its key is set, so an app without keys runs as before:

| Variable | Where to get it |
| --- | --- |
| `EXPO_PUBLIC_SENTRY_DSN` | Sentry > Project settings > Client keys (DSN) |
| `EXPO_PUBLIC_POSTHOG_KEY` | PostHog > Project settings > Project API key |
| `EXPO_PUBLIC_POSTHOG_HOST` | `https://us.i.posthog.com` or `https://eu.i.posthog.com` |

These are public client keys. Set them in the app's `.env` and in its EAS environment
(`eas env:create`), then make a new build: both SDKs have native code.

Nothing is sent from development builds. Sentry gets errors and native crashes only, with no
tracing, screenshots or personal data. Events carry the app slug and the account id when
signed in, never an email or a photo.

```ts
import { initTelemetry, track, captureError, useTelemetryUser } from "@app-factory/telemetry"

initTelemetry({ appSlug: "carousel", sentryDsn, posthogKey, posthogHost })
track("export_done", { slides: 5 })
```

Readable JavaScript stack traces in Sentry need source maps uploaded during the build. That
needs a `SENTRY_AUTH_TOKEN` and the `@sentry/react-native/expo` config plugin; it is left out
until the token exists, because the upload step fails the build without it.
