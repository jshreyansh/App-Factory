# The app factory

Last updated 2026-12-17, after app 1 (Fotodrop) reached TestFlight with sign-in, payments, crash reports and analytics.

## Goals

- **One iOS app a week**, each built from `apps/template` on the shared packages, so the slow parts (sign-in, payments, crash reports, analytics, updates, design system) are already done.
- **The weekly win is the first paying user** for that week's app. Not downloads, not features.
- **A mix of app types:** simple utilities (editors, makers, trackers) and AI-powered apps.
- **Test pricing:** some apps sell a subscription, some a one-time unlock, some both. The paywall package supports all three (`mode: "subscription" | "one_time" | "both"`).
- **Launch channels:** Instagram, YouTube, X and LinkedIn. The owner runs a distribution pipeline in Feynest for launch posts.
- **iOS first.** Android builds from the same code, but nothing has been shipped there yet.

## Lineup (decided 2026-12-16)

| Week | App | Pricing | Status |
| --- | --- | --- | --- |
| 1 | Fotodrop, photo dump and Instagram carousel maker (`apps/carousel`) | Weekly subscription | Submitted for App Review 2026-12-17 (build 7). See [apps/fotodrop.md](apps/fotodrop.md) |
| 2 | MirrorStep: Dance Practice: mirror, slow down, beat steps and loop any dance video (`apps/dancemirror`) | One-time unlock | Feature-complete on branch `app/dancemirror` (PR #4); build 2 ready; first TestFlight submit needs the App Store Connect key assigned on Expo. See [apps/dancemirror.md](apps/dancemirror.md) |
| 3 | Sapio Nights: debate and puzzle game for couples with an AI judge | To decide | Not started; needs a shared AI backend with per-user cost limits |

Next candidates after week 3: a Kundli (astrology) report app, and a "learn any move from any video" app built on the week 2 video code. The owner decides the order; ask before you start an app that isn't next on this list.

## How a week goes

1. Pick the app and write `apps/<slug>/SPEC.md`: who it's for, the core flow, the aha moment, where its users already talk, what is free and what is paid, the price, and the main launch channel ([principles.md](principles.md)).
2. Create it from the template and set up its accounts ([new-app-playbook.md](new-app-playbook.md)).
3. Build the screens. Test on web and in the iOS bundle check here, then one TestFlight build for the owner to try on his phone.
4. Fix what he finds, by over-the-air update where the change is JavaScript only.
5. Listing, privacy policy, App Review, launch posts.
6. Run the launch as a 7-day test with numbers set in advance, then call keep, fix or drop ([principles.md](principles.md), section 5).
7. Write down what you learned (see "Keep this updated" in [AGENTS.md](../../AGENTS.md)).

## Pages

- [decisions.md](decisions.md): the stack and services, and why.
- [principles.md](principles.md): growth principles for picking, building, pricing, listing and launching.
- [new-app-playbook.md](new-app-playbook.md): template to App Store, step by step.
- [accounts-and-keys.md](accounts-and-keys.md): accounts, ids, env vars and where each value lives.
- [shipping.md](shipping.md): checks, builds, TestFlight, updates, listing.
- [gotchas.md](gotchas.md): problems we hit and how we fixed them.
- [apps/](apps/): per-app status.
