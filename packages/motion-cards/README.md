# @app-factory/motion-cards

Share videos and pictures (Strava-style cards) described as data, so every template is app code
and changes by live update. Pure TypeScript, no native code.

## How it fits

- **The spec** (`src/spec.ts`, version 3): scenes played one after another, each a list of layers
  on a 360 × 640 design frame, top-left origin. Layers: `video`, `glass`, `rect`, `oval`, `check`,
  `gradient`, `glow`, `text` (spans, counting numbers, the clock, pills, tags, fit to width),
  `image`, `line` (a chart line that draws in, with dots and a highlight) and `group` (move, scale,
  fade together). Any value can be a number or keyframes with an ease.
- **Helpers** (`src/anim.ts`, `src/build.ts`): read a value at a time, build keyframes, lay a
  line chart out, build text spans.
- **An app's templates** turn its own content into layers. MirrorStep's are in
  `apps/dancemirror/app/dance/shareLayouts.ts`.
- **The phone draws it.** MirrorStep's native renderer
  (`apps/dancemirror/modules/mirror-studio/ios/MotionCards.swift` with `ShareTemplates.swift`)
  exports 1080 × 1920 at 30 fps; videos and glass go through Core Image, everything else through
  Core Graphics. The on-screen preview (`apps/dancemirror/app/dance/MotionPreview.tsx`) draws the
  same spec, so the preview and the export match.

## Rules

- A new layer type or field needs a new native build. Everything else (new templates, moved
  pieces, timings, colours, crop and fit) is a live update. Bump `shareVersion()` in the native
  module when the renderer learns something new, and gate the JS on it.
- `anim.ts` and the Swift `MotionAnim`/`drawLine` do the same sums. Change both together.
- Videos and glass must be top-level layers; they are drawn before everything else.

## Next app

The renderer lives in MirrorStep's module for now but depends on nothing else there except the
pose skeleton. When a second app wants share cards, move `MotionCards.swift` and the export part
of `ShareTemplates.swift` into a shared Expo module (`packages/motion-cards-native`).

## Tests

`pnpm --filter @app-factory/motion-cards test`
