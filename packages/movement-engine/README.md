# @app-factory/movement-engine

The factory's on-device movement engine. Pure TypeScript, no server, no native code: a pose
reader (Apple Vision today) hands it body points, and it judges the movement.

## Layers

- `src/core`: knows bodies and movement, not any activity.
  - `clean.ts`: steady frame rate, low-confidence joints dropped, short gaps filled, One-Euro smoothing, mirror.
  - `features.ts`: bone directions (size and position don't matter), body scale, speed, bounce.
  - `segment.ts`: where moves change (novelty, reversals, hold edges), active range, repeat finder.
  - `align.ts`: banded DTW, so a match is never far from where the clock says.
  - `score.ts`: per-bone direction match, weights for bones the reference is moving, steady colour bands.
- `src/dance`: the dance layer.
  - `beatGrid.ts`: beats from the music, or from the body's bounce; which beats are 1 and 5.
  - `steps.ts`: Analyze steps. Cuts where the move changes, on the count, 2 to 8 beats long; keeps manual marks.
  - `scoreTake.ts`: scores a take against the reference: shape per step, timing as a note, energy, mirror, limb colours.

A judo, sport or gym app adds its own layer next to `dance` and keeps the core.

## Tests

`pnpm --filter @app-factory/movement-engine test` runs the engine against a stick-figure dancer
with known moves (`src/testing/synthetic.ts`). Add a case there before changing a threshold.
