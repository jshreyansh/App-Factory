import * as Sentry from "@sentry/react-native"
import PostHog from "posthog-react-native"

import { cleanProps, hasKey, type EventProps } from "./props"

export interface TelemetryConfig {
  /** The app's slug, sent with every event so one PostHog project can hold several apps. */
  appSlug: string
  /** Sentry DSN. Crash reports stay off without it. */
  sentryDsn?: string
  /** PostHog project API key. Analytics stay off without it. */
  posthogKey?: string
  /** PostHog host, for example https://us.i.posthog.com or https://eu.i.posthog.com. */
  posthogHost?: string
  /** "development" in dev builds, "production" otherwise. */
  environment?: string
}

let posthog: PostHog | null = null
let crashesOn = false
let appSlug = ""

/**
 * Starts crash reports and analytics. Call once, before the first render. Each half turns on
 * only when its key is set, so an app without keys runs exactly as before.
 */
export function initTelemetry(config: TelemetryConfig): void {
  appSlug = config.appSlug
  const environment = config.environment ?? (__DEV__ ? "development" : "production")

  if (hasKey(config.sentryDsn) && !crashesOn) {
    try {
      Sentry.init({
        dsn: config.sentryDsn,
        environment,
        // Crashes and errors only: no performance tracing, no screenshots, no personal data.
        tracesSampleRate: 0,
        sendDefaultPii: false,
        enabled: !__DEV__,
      })
      Sentry.setTag("app", appSlug)
      crashesOn = true
    } catch (error) {
      console.warn("[telemetry] Sentry did not start", error)
    }
  }

  if (hasKey(config.posthogKey) && !posthog) {
    try {
      posthog = new PostHog(config.posthogKey, {
        host: config.posthogHost || "https://us.i.posthog.com",
        captureAppLifecycleEvents: true,
        disabled: __DEV__,
      })
      posthog.register({ app: appSlug })
    } catch (error) {
      console.warn("[telemetry] PostHog did not start", error)
      posthog = null
    }
  }
}

/** Which halves are on, for Settings or a debug screen. */
export function telemetryStatus(): { crashes: boolean; analytics: boolean } {
  return { crashes: crashesOn, analytics: posthog !== null }
}

/** Records one product event, such as "export_done". Does nothing while analytics are off. */
export function track(event: string, props?: EventProps): void {
  try {
    posthog?.capture(event, cleanProps(props))
  } catch {
    // Analytics must never break the app.
  }
}

/** Records a screen view. */
export function trackScreen(name: string): void {
  try {
    posthog?.screen(name)
  } catch {
    // Analytics must never break the app.
  }
}

/**
 * Ties reports to the signed-in account by its id only (never an email), or clears it on
 * sign-out, so a person's events and crashes join up across devices.
 */
export function identifyUser(userId: string | null | undefined): void {
  try {
    if (userId) {
      posthog?.identify(userId)
      if (crashesOn) Sentry.setUser({ id: userId })
    } else {
      posthog?.reset()
      if (crashesOn) Sentry.setUser(null)
    }
  } catch {
    // Reporting must never break the app.
  }
}

/** Sends an error that the app caught, with a little context. */
export function captureError(error: unknown, context?: EventProps): void {
  try {
    if (crashesOn) Sentry.captureException(error, { extra: cleanProps(context) })
  } catch {
    // Reporting must never break the app.
  }
}
