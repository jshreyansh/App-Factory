# App status files

One file per app: `<slug>.md`, named after the app's folder in `apps/`. Keep it short and current. Copy this outline:

```md
# <Name> (apps/<slug>)

Updated YYYY-MM-DD.

## Ids
Bundle id, App Store name, ASC Apple ID, SKU, Expo project id, URL scheme, product ids, entitlement, offering, Sentry project, PostHog project.

## Live now
Latest build (number, EAS id, runtime), latest update, what's on TestFlight or the App Store.

## Waiting on
Each open item, and who it waits on (owner or agent).

## Funnel (principles.md, rules 29 and 30)
Launch date, main channel, the 7-day keep and drop numbers set before launch, then one rough number each for find, aha, come back, share and pay, and the day-7 call.

## History
Dated one-liners of builds, renames and big changes.
```

| App | Week | Status |
| --- | --- | --- |
| [Fotodrop](fotodrop.md) (`apps/carousel`) | 1 | TestFlight build 7, listing pushed; owner steps before review |
