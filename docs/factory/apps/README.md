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

## History
Dated one-liners of builds, renames and big changes.
```

| App | Week | Status |
| --- | --- | --- |
| [Fotodrop](fotodrop.md) (`apps/carousel`) | 1 | TestFlight build 7, listing pushed; owner steps before review |
| [AI Native](learnai.md) (`apps/learnai`) | game 1 | World 1 levels 1 to 3 built; Expo project made; waiting on credentials and the App Store Connect record before TestFlight |
