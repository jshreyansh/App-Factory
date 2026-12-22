# AGENTS.md: start here

This repo is an **app factory**: one monorepo that ships a new iOS app every week on shared, plug-and-play services (sign-in, payments, crash reports, analytics, over-the-air updates, design system). Several AI agents work in it (Claude, Grok, Muse, ChatGPT and others) for one owner, Shreyansh. Read this file first, then the docs it points to, before you change anything.

## Read in this order

1. [docs/factory/README.md](docs/factory/README.md): the goals, and how the factory is meant to work.
2. [docs/factory/decisions.md](docs/factory/decisions.md): what we chose and why. Don't reopen these without a reason.
3. [docs/factory/principles.md](docs/factory/principles.md): growth principles for picking, building, pricing, listing and launching an app. Read before you write an app's `SPEC.md`, and again before launch.
4. [docs/factory/new-app-playbook.md](docs/factory/new-app-playbook.md): the step-by-step path from the template to the App Store. Follow it for every new app.
5. [docs/factory/accounts-and-keys.md](docs/factory/accounts-and-keys.md): every account, id and env var, and where each value lives.
6. [docs/factory/shipping.md](docs/factory/shipping.md): checks, cloud builds, TestFlight and over-the-air updates through commit tags.
7. [docs/factory/gotchas.md](docs/factory/gotchas.md): what broke on app 1 and the fix. Read it before your first build.
8. [docs/factory/apps/](docs/factory/apps/): one status file per app. Fotodrop (app 1) is the worked example.

Package details live next to the code: `packages/*/README.md`, `packages/ui/NATIVE.md`, `backend/README.md`, and each app's `SPEC.md`.

## Branches

`main` holds everything: the template, the shared packages, Fotodrop and these docs (merged 2026-12-17). Start new work from `main` on your own branch, named `app/<slug>` for a new app or `<area>/<topic>` for anything else, and open a pull request. Only the owner merges, or an agent with his yes.

## Rules every agent follows

- **No secrets in the repo.** Public client keys (RevenueCat `appl_`, Sentry DSN, PostHog `phc_`, Supabase publishable key) may ship in app code, because they are made to sit inside the app. Secret keys, service-role keys, tokens, `.p8` files and passwords never go in the repo, in docs or in commit messages. Docs name the variable and where its value lives, never the value.
- **Commit tags drive CI.** A commit whose message contains `[eas ` starts a build, update, submit, watch or metadata push (see [shipping.md](docs/factory/shipping.md)). Don't write `[eas ...]` in prose in a commit message. A commit with no `[eas ` text skips CI, which is right for docs and work in progress.
- **Run the checks before you push** (typecheck, lint, tests, iOS bundle check). The list is in [shipping.md](docs/factory/shipping.md).
- **The owner does the account steps**: creating accounts, App Store Connect settings, agreements, bank and tax, signing, submitting for review, and anything that costs money. Prepare everything, then hand him a short, exact list.
- **No new build without the owner's yes.** Builds use paid cloud minutes and each TestFlight build is something he has to install and test. Over-the-air updates for JavaScript-only changes are fine once he has asked for the change.
- **Copy no other app.** Rival apps are for ideas only. Our own art, wording, layout and icons. Photos and art in an app need a clear right to use them.
- **Shared code goes in `packages/`.** If you fix sign-in, payments, telemetry, updates or a UI part for one app, fix it in the package so every app gets it.

## Keep this updated (required)

These docs are the factory's memory. Every agent that ships or learns something adds it before ending its work:

- A new gotcha and its fix goes in `gotchas.md`.
- A changed or new decision goes in `decisions.md`, with the date and the reason.
- A step that was missing or wrong in the playbook gets fixed in `new-app-playbook.md`.
- A growth lesson that held up (or failed) on a launch goes in `principles.md`, with the app and the numbers.
- Each app keeps `docs/factory/apps/<slug>.md` current: ids, what is live, what is blocked and on whom.
- Date your lines (YYYY-MM-DD). Delete what is no longer true instead of piling on.

The goal is that each app ships faster than the last.
