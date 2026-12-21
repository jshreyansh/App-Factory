# Fotodrop (apps/carousel)

Updated 2026-12-17. Week 1 app: photo dumps, collages and seamless Instagram carousels. Spec: [apps/carousel/SPEC.md](../../../apps/carousel/SPEC.md).

## Ids

| | |
| --- | --- |
| Home-screen name | Fotodrop |
| App Store name | Fotodrop: Collage & Carousel |
| Bundle id | `com.feynest.appfactory.carousel` |
| App Store Connect Apple ID | 6848051275 (`eas.json` > `submit.production.ios.ascAppId`) |
| SKU | seamly-001 (from its first name; can't change) |
| Expo project | `@jshreyansh34/carousel`, id 82794184-501a-41ac-af3e-9df59e004844 |
| Slug and URL scheme | `carousel` (kept through both renames; Supabase redirect `carousel://**`) |
| Paywall mode | `subscription`, entitlement `pro`, current offering |
| Products | Pro Weekly `carousel_pro_weekly` (set up). Pro Yearly `carousel_pro_yearly` with a 3-day trial is planned, not live. |
| Sentry | org `feynest`, project `fotodrop` |
| PostHog | US cloud |
| Public keys | Defaults in `apps/carousel/app/config/env.ts` |
| Privacy policy | https://jshreyansh.github.io/App-Factory/fotodrop/privacy/ (`site/fotodrop/privacy/`) |
| Support page | https://jshreyansh.github.io/App-Factory/fotodrop/support/ |

## Live now

- **Build 7** (1.0.0 (7), EAS build 643777dc..., runtime `7f07fbe7e5a6b4accab8ee129295ec6b4ed7ae99`) on TestFlight since 2026-12-17. Has sign-in, the weekly paywall, Sentry and PostHog.
- **Update** 2026-12-17 (group 9dfec393-bc39-42f6-8bd8-f317bb4808bb): Instagram-style text editor, x to delete and press-and-hold menu, half-height tools tray, loaders, friendly paywall error sent to Sentry, Settings line showing update and telemetry state.
- **Update** 2026-12-21 (group 49d4ead6-5ec6-4016-b910-05c65ca5df99, from `fotodrop/paywall-funnel` e15f78d): paywall funnel events with the `source` that opened the paywall. Also carried the shared-package changes merged with MirrorStep (OTA no longer restarts the app on Control Center or a system prompt, white Apple button option, new icons).
- **Listing** in `apps/carousel/store.config.json` (subtitle "Photo dumps & seamless posts", Photo & Video + Graphics & Design, 4+), pushed 2026-12-17: name, subtitle, description, keywords, categories, privacy and support URLs. The age rating and copyright didn't go through (see gotchas); the owner sets them in App Store Connect.

Events sent to PostHog: screen views, `photos_picked`, `way_opened`, `template_opened`, `export_done`, `export_failed`.

Paywall funnel events (2026-12-21, sent by OTA to build 7 on the production channel from branch `fotodrop/paywall-funnel` on the owner's ask; not on `main` yet, so merge before the next Fotodrop OTA from `main` or the events drop out): `paywall_viewed`, `paywall_plan_selected`, `purchase_started`, `purchase_completed`, `purchase_cancelled`, `purchase_failed`, `restore_tapped`, `restore_done`, `paywall_closed`. Each carries `source` (`onboarding`, `home_button`, `feed_card`, `export_locked`, `remove_watermark`, `settings`) and the plan (`product`, `period`, `price`, `currency`, `trial`). They come from `PaywallConfig.onEvent` in the shared paywall, so every app gets them by setting `onEvent`.

## Waiting on

- **Owner:** switch on GitHub Pages (Settings > Pages > Source: GitHub Actions) so the privacy and support pages go live.
- **Owner:** Paid Apps Agreement Active; Pro Weekly fully set up with a build 7 paywall screenshot (1284 x 2778); sandbox tester to test the purchase.
- Copyright "2026 Feynest" and the age rating (all None/No) pushed 2026-12-17 once `apple.version` was set. Owner checks it shows 4+.
- App Store screenshots (6, 1290 x 2796) made 2026-12-17 from the web build with `/home/claude/shot`-style Puppeteer scripts; in the project's shared folder under carousel/fotodrop/appstore-screenshots. Owner uploads them.
- **Owner:** App Privacy answers (email, purchases, crash data, product interaction; no tracking), support URL, screenshots, review contact, then Submit for Review with Pro Weekly attached.
- **Owner, before launch:** custom SMTP in Supabase, then the code templates from `backend/supabase/email-templates` in Confirm sign up and Magic link. Until then only members of the Supabase organization get sign-in emails at all, so email sign-in is hidden (`auth.email: false`, shipped by OTA Dec 18); flip it to `true` once the sender works.
- **Agent, later:** Pro Yearly in the paywall once the product exists. Sentry source maps once a `SENTRY_AUTH_TOKEN` exists.

## History

- 2026-12-16: built as "Carousel Studio", renamed Seamly; first builds on TestFlight. Redesign on HeroUI Native. Builds 5 crashed (Uniwind web build on iOS, see gotchas); build 6 fixed it.
- 2026-12-16: first over-the-air updates; Pro templates open freely and gate at export; tools tray.
- 2026-12-17: renamed Fotodrop (Seamly and Fotodump were taken). Photo dump screen, collage styles, looks, fonts, stickers, undo/redo, new icon. Shared Supabase sign-in, telemetry package.
- 2026-12-17: build 7 with RevenueCat, Sentry and PostHog; listing drafted; first test feedback fixed by update.
