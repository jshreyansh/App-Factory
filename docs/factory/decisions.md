# Decisions and why

Each line has the date it was decided. Change a decision only with a reason, and add the new date.

## Stack

- **React Native with Expo (SDK 55, RN 0.83, New Architecture), from the Ignite 11.5 boilerplate** (2026-12-16). One codebase for iOS and Android, cloud builds without a Mac, over-the-air updates. The owner already knew Ignite from his iDance app. Games would use another engine.
- **pnpm monorepo** (2026-12-16): `apps/` (one folder per app plus `template`), `packages/` (shared services), `backend/` (Supabase). `node-linker=hoisted`, because React Native and Expo still expect a flat `node_modules`. Shared packages are plain TypeScript source that Metro compiles with each app, so there is no package build step.
- **New apps are copies of `apps/template`** made by `pnpm new-app` (2026-12-16), not a generator or a fork. Each app can drift where it needs to; shared behaviour stays in `packages/`.
- **Static `app.json`, no `app.config.ts`** (2026-12-16), so `eas init` and `eas update:configure` can write into it.

## Shared services

- **Sign-in: Supabase, one project for the whole factory** (2026-12-16; project "App Factory" in Mumbai, ap-south-1, made 2026-12-17). Free tier, one user table across apps, and `profiles.signup_app` records which app a user joined from. Mumbai because the owner and early users are in India. Sign in with Apple (native) plus email (link now, 6-digit code once custom SMTP is set). Sign-in is optional per app (`auth.required`). An in-app delete-account function exists because Apple requires it.
- **Payments: RevenueCat** (2026-12-16). One SDK for subscriptions and one-time unlocks, receipt checking, and a dashboard that shows the first paying user. Entitlement `pro`, the current offering. The SDK is pinned to 11.1.1 because 12.x needs RN 0.88.
- **Crash reports: Sentry** (2026-12-17; org `feynest`, one project per app). Errors and native crashes only; no tracing, screenshots or personal data. Source-map upload is off until a `SENTRY_AUTH_TOKEN` exists, because the upload step fails the build without it.
- **Analytics: PostHog, US cloud** (2026-12-17). Product events and screen views, tagged with the app slug and the account id when signed in, never an email or a photo. Nothing is sent from development builds.
- **Over-the-air updates: EAS Update with the `fingerprint` runtime policy** (2026-12-16). An update reaches only builds with the same native code, so JavaScript can never land on a binary missing a module it needs. Apps check on launch (waiting up to 2.5 s) and on return to the foreground. Free plan: 1,000 monthly active users, no cap found on the number of updates.
- **Builds: EAS Build in Expo's cloud, started from GitHub by commit tags** (2026-12-16). No Mac needed; results show on the commit. The App Store Connect API key is stored on Expo, so TestFlight submits and listing pushes run from CI too.
- **Public client keys live in each app's `app/config/env.ts` as defaults** (2026-12-17). An `EXPO_PUBLIC_` env var overrides them. Reason: a key set only in the EAS environment reaches only new builds, while a code default also travels by over-the-air update. Only public keys go there.

## Design system

- **HeroUI Native 1.1.2 on Uniwind 1.14 (Tailwind v4), wrapped by `packages/ui`** (2026-12-16). Compared with React Native Reusables (shadcn style, copy-in), gluestack-ui v5 (Expo 55 support in beta) and Tamagui (heavy compiler). HeroUI won on polish out of the box, Expo 55 support, CSS-variable themes per app, and being installable and wrappable. Each app sets its own theme in `theme.css`.
- **Native parts where they matter** (2026-12-16): SF Symbols / Material Symbols through `expo-symbols`, native segmented controls (SwiftUI and Compose), native bottom sheets. Google Fonts through `@expo-google-fonts`, not emoji. See `packages/ui/NATIVE.md`.
- **Editor UX follows Instagram, InShot and PicsArt** (2026-12-17): a bottom tray with tucked, half and full heights; full-screen text editor with font, colour and alignment above the keyboard; an x on the selected item and press-and-hold for Edit, Duplicate, Delete; a loader whenever photos load. Users already know these patterns.

## Product

- **Paywall gates at the moment of value** (2026-12-16): Pro templates open and can be edited for free; saving or exporting asks for Pro.
- **Week 1 tests a weekly plan only** (2026-12-17): yearly with a trial comes later.
- **App names are checked on the App Store first** (2026-12-17). "Fotodump" and "Seamly" were already used by other apps. The App Store name can add a descriptive part after a colon ("Fotodrop: Collage & Carousel", 30 characters at most); the home-screen name stays short.

## Share cards are data (2026-12-19)

Share videos are described by `@app-factory/motion-cards` specs: the phone only knows basic pieces
(video with fit and crop, glass, shapes, gradient, glow, text, image, chart line, group) and each
template is a layout in app code. Why: the first renderer hard-coded each template's layout in
Swift, so every look change needed a new build. Now adding, changing or removing a template ships
as a live update, and the preview draws the same spec as the export. See
[packages/motion-cards/README.md](../../packages/motion-cards/README.md).

## AI Native levels on a stage screen (2026-12-25)

Levels 1 and 2 run on one shared stage shell (`apps/learnai/app/game/stage/`): a character header that talks, a scrolling middle, one pinned main button, an answer sheet, combo and confetti. Each level is a list of small step components. Why: the owner wanted Duolingo-level polish and every screen to fit with the button pinned; one shell gives every level that for free. Level 3 stays on the older screen until it is redesigned. Sounds are bell-style dings generated offline by a script, so there is no audio licence or paid voice service.
