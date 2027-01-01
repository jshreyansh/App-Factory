# Lantern

A very aesthetic iPhone app for learning philosophy and psychology, for curious beginners and
people looking for meaning. You walk a candlelit first-person library: a hexagonal Atrium under a
starry dome, with six wings (Thinkers, Schools, Nations, Myths, Faiths, The Mind). Tap a doorway
to walk in, a shelf to go to it, a book to pull it out and read it. Free; ads come later, not in
the first builds.

Design record: the owner's "Lantern: philosophy and psychology app plan" doc, design board 2 and
the "Lantern: walk the 3D library" prototype (all Jan 1, 2027).

## What's in this build

- **The library in 3D** (`world/index.html`, three.js r128): 78 books on 24 shelves. Walking is a
  tap-to-go camera with eased steps and a light bob; books spring out and back. Look: walnut
  wood with grain in the roughness and bump maps, polished parquet floor that reflects the lamps,
  brass that reflects a small warm environment map, gold-foil titles on the covers, a coffered
  night-blue dome with painted stars and a moonlit oculus, wall washes and floor pools under every
  sconce, flickering sconces, soft contact shadows under shelves, walls and pillars, drifting dust,
  film grain and a vignette.
- **Two ways to move**: Explore (walk anywhere) and Journey (Unit 1 "How should I live?", seven
  books; each rung walks you to its book; three questions, two right turns the key).
- **Index**: every book in one list grouped by wing and shelf, a search box that matches title,
  author, idea, shelf and wing (accents ignored), wing filters, lit dots for books you've read and
  an "On your path" tag. Tapping a row walks you there and opens the book.
- **Onboarding**: hold to light the lantern, the lights come up, pick Guide me or Let me wander.
- **Music**: an original slow piano piece made in code with Web Audio (no files). It follows the
  silent switch.
- **Full pages** for the seven Unit 1 books (three cards, who they were, three questions). The
  other 71 books show their one-line idea and "its full pages arrive in an update". Faith books
  wait for reviewers from each faith.

## How it's built

- The 3D world runs in a `react-native-webview` as one offline HTML page. `world/build.mjs`
  inlines three.js and the OFL fonts (Cormorant Garamond, Inter) into `app/world/worldHtml.ts`.
  Edit `world/index.html`, then run `node world/build.mjs` and commit both.
- Bridge (`app/world/bridge.ts`): the page posts `save` (progress, kept in MMKV and handed back
  before the page loads), `haptic` (expo-haptics), `event` (PostHog via `@app-factory/telemetry`),
  `ready` and `error` (Sentry). Every message is checked before the app acts on it.
- Sign-in and Pro are off (`features: { signIn: false, pro: false }`); the shared code stays wired.

## Next

Full pages for more shelves (written and checked), faith rooms with reviewers, Unit 2, a Chopin
score from Musopen (CC0) once the files can be downloaded, ads (AdMob) after the owner's yes.
