/**
 * How each share template looks and moves, as layers. This file is the template: change it and
 * the change ships by live update, in the saved video and the preview alike. The phone's
 * renderer only knows the basic pieces in @app-factory/motion-cards.
 */
import {
  FRAME,
  alpha,
  box,
  fullBox,
  keys,
  label,
  lineChart,
  rise,
  span,
  tween,
  type Anim,
  type Box,
  type Color,
  type Layer,
  type Scene,
  type Span,
  type TextLayer,
} from "@app-factory/motion-cards"

import type { SceneContent } from "./shareTemplates"

const W = FRAME.w
const H = FRAME.h

export const COLORS = {
  red: "#E1002D",
  card: "#111113",
  grey: "#A1A1AA",
  light: "#D4D4D8",
  dot: "#1A1A1D",
  panel: "#141418",
  idle: "#2E2E33",
  white: "#FFFFFF",
  black: "#000000",
} as const

/** Whole videos side by side: each pane portrait, centred on the card. */
export const FIT_PANE = (() => {
  const w = (W - 2) / 2
  const h = (w * 16) / 9
  return { w, h, top: (H - h) / 2 }
})()

// MARK: Pieces

/** A rounded label, sized to its text. `anchor` [1, 0] puts its right edge at x. */
function pill(
  text: string,
  x: TextLayer["x"],
  y: TextLayer["y"],
  fill: Color,
  extra: Partial<TextLayer> = {},
  extraSpans: Span[] = [],
): TextLayer {
  return {
    type: "text",
    x,
    y,
    spans: [span(text, 13, "bold", COLORS.white, { digits: true }), ...extraSpans],
    pill: { fill, padLeft: 12, padRight: 12, padY: 6, radius: 14 },
    ...extra,
  }
}

/** The small MirrorStep mark in a top corner of every video frame. */
function mark(right: number, top: number): TextLayer {
  return {
    type: "text",
    x: W - right,
    y: top,
    anchor: [1, 0],
    spans: [span("MirrorStep", 11, "bold", COLORS.white)],
    pill: {
      fill: alpha(COLORS.black, 0.42),
      padLeft: 4,
      padRight: 9,
      padY: 0,
      height: 30,
      radius: 15,
      icon: { size: 22, radius: 5, gap: 6 },
    },
  }
}

/** Dark fades at the top and bottom of a video, behind the labels. */
function shade(): Layer[] {
  const dark = alpha(COLORS.black, 0.38)
  const clear = alpha(COLORS.black, 0)
  return [
    { type: "gradient", box: box(0, 0, W, 120), colors: [dark, clear], start: [0, 0], end: [0, 1] },
    {
      type: "gradient",
      box: box(0, H - 170, W, 170),
      colors: [clear, dark],
      start: [0, 0],
      end: [0, 1],
    },
  ]
}

/** Fade from black at the start and to black at the end. */
function fades(scene: SceneContent): Layer[] {
  const out: Layer[] = []
  if (scene.intro === "fade") {
    out.push({ type: "rect", box: fullBox, fill: COLORS.black, opacity: keys([0, 1], [0.35, 0]) })
  }
  if (scene.outro) {
    const d = scene.duration
    out.push({
      type: "rect",
      box: fullBox,
      fill: COLORS.black,
      opacity: keys([d - 0.3, 0], [d, 1]),
    })
  }
  return out
}

/** "52 to 89", counting up from the first number to the second between t0 and t1. */
function fromTo(
  from: number,
  to: number,
  size: number,
  small: number,
  count?: { t0: number; t1: number; ease: "out" | "inOut" },
): Span[] {
  if (to <= from) return [span(String(to), size, "heavy", COLORS.red, { digits: true })]
  return [
    span(`${from} `, size, "heavy", COLORS.white, { digits: true }),
    span("to", small, "semibold", COLORS.grey),
    span(" ", size, "heavy", COLORS.white),
    {
      number: count ? tween(count.t0, count.t1, from, to, count.ease) : to,
      size,
      weight: "heavy",
      color: COLORS.red,
      digits: true,
    },
  ]
}

function footer(opacity: Layer["opacity"]): Layer {
  return {
    type: "group",
    opacity,
    layers: [
      { type: "image", source: "icon", box: box(26, H - 62, 34, 34), radius: 9 },
      label("MirrorStep", 70, H - 62, { size: 15, weight: "heavy", color: COLORS.white }),
      label("Practised with MirrorStep", 70, H - 43, {
        size: 12,
        weight: "regular",
        color: COLORS.grey,
      }),
    ],
  }
}

/** The labels under a step-by-step clip: each from its start until the next. */
function stepPills(
  steps: { at: number; label: string }[],
  make: (label: string, at: number, until: number | undefined) => Layer,
): Layer[] {
  return steps.map((s, i) => make(s.label, s.at, steps[i + 1]?.at))
}

function chartPoints(points: { take: number; score: number }[]) {
  return points.map((p) => ({ label: `T${p.take}`, value: p.score }))
}

// MARK: Scenes

/** One take, full screen: the move's name, the step you're on, a thin progress line. */
function best(scene: SceneContent): Layer[] {
  const d = scene.duration
  const layers: Layer[] = [
    {
      type: "video",
      clip: 0,
      box: fullBox,
      fit: "dancer",
      zoom: tween(0, 1.1, 1.06, 1),
      backdrop: true,
    },
    ...shade(),
    mark(14, 14),
  ]
  if (scene.title) {
    layers.push(
      pill(scene.title, tween(0.2, 0.65, -30, 14), 18, alpha(COLORS.black, 0.5), {
        opacity: rise(0.2, 0.65),
      }),
    )
  }
  layers.push(
    ...stepPills(scene.steps ?? [], (text, at, until) =>
      pill(text, tween(at, at + 0.35, -10, 14), H - 58, COLORS.red, {
        from: at,
        until,
        opacity: rise(at, at + 0.35),
      }),
    ),
  )
  if (scene.badge) {
    layers.push(
      pill(scene.badge, W - 14, H - 58, alpha(COLORS.black, 0.5), {
        anchor: [1, 0],
        opacity: rise(0.45, 0.9),
      }),
    )
  }
  layers.push(
    {
      type: "rect",
      box: box(14, H - 17, W - 28, 3),
      radius: 1.5,
      fill: alpha(COLORS.white, 0.25),
    },
    {
      type: "rect",
      box: box(14, H - 17, keys([0, 0], [d, W - 28]), 3),
      radius: 1.5,
      fill: COLORS.white,
    },
    ...fades(scene),
  )
  return layers
}

/** Two pictures side by side: labels, a caption, then a closing panel. */
function split(scene: SceneContent): Layer[] {
  const fit = !!scene.fit
  const top = fit ? FIT_PANE.top : 0
  const paneH = fit ? FIT_PANE.h : H
  const paneW = (W - 2) / 2
  const right = paneW + 2
  const layers: Layer[] = []

  // The two pictures, opening from the middle or sliding in from the sides.
  const pane = (k: 0 | 1) => {
    const x0 = k === 0 ? 0 : right
    let x: Anim = x0
    let clipBox: Box | undefined
    if (scene.intro === "slide") {
      x = tween(0, 0.7, k === 0 ? -paneW : right + paneW, x0)
    } else if (scene.intro === "open") {
      const w = tween(0.05, 0.75, 0, paneW)
      clipBox = box(k === 0 ? tween(0.05, 0.75, paneW, 0) : right, top, w, paneH)
    }
    layers.push({
      type: "video",
      clip: k,
      box: box(x, top, paneW, paneH),
      clipBox,
      fit: fit ? "whole" : "dancer",
      backdrop: true,
    })
  }
  pane(0)
  pane(1)
  if (!fit) layers.push(...shade())

  // White divider, growing from the middle.
  const grow = scene.intro === "open" ? [0, 0.5] : scene.intro === "slide" ? [0.3, 0.8] : undefined
  layers.push({
    type: "rect",
    box: box(
      W / 2 - 1,
      grow ? tween(grow[0], grow[1], top + paneH / 2, top) : top,
      2,
      grow ? tween(grow[0], grow[1], 0, paneH) : paneH,
    ),
    fill: COLORS.white,
  })
  layers.push(mark(14, 14))

  const labelY = fit ? top - 40 : 60
  if (scene.leftLabel) {
    layers.push(
      pill(scene.leftLabel, tween(0.35, 0.8, -38, 12), labelY, alpha(COLORS.black, 0.5), {
        opacity: rise(0.35, 0.8),
      }),
    )
  }
  if (scene.rightLabel) {
    layers.push(
      pill(scene.rightLabel, tween(0.35, 0.8, W + 38, W - 12), labelY, COLORS.red, {
        anchor: [1, 0],
        opacity: rise(0.35, 0.8),
      }),
    )
  }

  // Caption under both: the step you're on, or the same moment ticking.
  const at = scene.endPanelAt
  const captionOpacity =
    at !== undefined
      ? keys([0.6, 0], [1, 1], [Math.max(1, at - 0.25), 1], [Math.max(1, at), 0])
      : keys([0.6, 0], [1, 1])
  const captionY = fit ? top + paneH + 14 : H - 68
  const caption = (text: string, from?: number, until?: number) =>
    pill(
      text,
      W / 2,
      captionY,
      alpha(COLORS.black, 0.55),
      { anchor: [0.5, 0], from, until, opacity: captionOpacity },
      scene.captionClock
        ? [
            span(" · ", 13, "bold", COLORS.white),
            { clock: true, size: 13, weight: "bold", color: COLORS.white, digits: true },
          ]
        : [],
    )
  const steps = scene.steps ?? []
  if (steps.length) {
    if (scene.caption && steps[0].at > 0)
      layers.push(caption(scene.caption, undefined, steps[0].at))
    layers.push(...stepPills(steps, (text, from, until) => caption(text, from, until)))
  } else if (scene.caption) {
    layers.push(caption(scene.caption))
  }

  // The closing panel.
  const p = scene.progress
  if (at !== undefined && p && scene.endPanel === "count") {
    const cx = W / 2
    const cy = H / 2
    layers.push({
      type: "glass",
      from: at,
      radius: 22,
      box: box(
        tween(at, at + 0.5, cx - 110 * 0.85, cx - 110, "back"),
        tween(at, at + 0.5, cy - 52 * 0.85, cy - 52, "back"),
        tween(at, at + 0.5, 220 * 0.85, 220, "back"),
        tween(at, at + 0.5, 104 * 0.85, 104, "back"),
      ),
    })
    layers.push({
      type: "rect",
      from: at,
      box: fullBox,
      fill: COLORS.black,
      opacity: tween(at, at + 0.5, 0, 0.35),
    })
    layers.push({
      type: "group",
      from: at,
      opacity: rise(at, at + 0.5),
      scale: tween(at, at + 0.5, 0.85, 1, "back"),
      pivot: [cx, cy],
      layers: [
        {
          type: "rect",
          box: box(cx - 110, cy - 52, 220, 104),
          radius: 22,
          fill: alpha(COLORS.card, 0.78),
          stroke: alpha(COLORS.white, 0.2),
          strokeWidth: 1,
        },
        {
          type: "text",
          x: cx,
          y: cy - 52 + 14,
          anchor: [0.5, 0],
          spans: fromTo(p.from, p.to, 40, 22, { t0: at + 0.2, t1: at + 1.3, ease: "out" }),
        },
        {
          ...label(p.subline, cx, cy - 52 + 64, {
            size: 14,
            weight: "semibold",
            color: COLORS.light,
          }),
          anchor: [0.5, 0],
        },
      ],
    })
  } else if (at !== undefined && p && scene.endPanel === "curve") {
    const r = { x: 12, y: H - 148, w: W - 24, h: 132 }
    layers.push({
      type: "glass",
      from: at,
      radius: 18,
      box: box(r.x, tween(at, at + 0.5, r.y + 40, r.y), r.w, r.h),
    })
    const shown = p.points.filter((q) => q.take <= (p.upto ?? Infinity)).length
    const bestIndex = p.points.findIndex((q) => q.take === p.bestTake)
    layers.push({
      type: "group",
      from: at,
      opacity: rise(at, at + 0.5),
      dy: tween(at, at + 0.5, 40, 0),
      layers: [
        {
          type: "rect",
          box: box(r.x, r.y, r.w, r.h),
          radius: 18,
          fill: alpha(COLORS.panel, 0.62),
          stroke: alpha(COLORS.white, 0.16),
          strokeWidth: 1,
        },
        ...(scene.panelTitle
          ? [
              label(scene.panelTitle, r.x + 16, r.y + 10, {
                size: 14,
                weight: "bold",
                color: COLORS.white,
              }),
            ]
          : []),
        ...lineChart({
          points: chartPoints(p.points),
          shown,
          box: { x: r.x + 4, y: r.y + 34, w: r.w - 8, h: r.h - 38 },
          mini: true,
          draw: tween(at + 0.25, at + 1.5, 0, 1, "inOut"),
          line: COLORS.white,
          labelColor: COLORS.grey,
          dotRing: COLORS.dot,
          highlight:
            bestIndex >= 0
              ? {
                  index: bestIndex,
                  at: at + 1.4,
                  fill: COLORS.red,
                  scale: tween(at + 1.4, at + 1.75, 0.4, 1, "back"),
                }
              : undefined,
        }),
      ],
    })
  }
  layers.push(...fades(scene))
  return layers
}

/** One take of the journey: story bars, which take this is, and the curve growing. */
function journey(scene: SceneContent): Layer[] {
  const d = scene.duration
  const layers: Layer[] = [
    {
      type: "video",
      clip: 0,
      box: fullBox,
      fit: "dancer",
      zoom: tween(0, 0.45, 1.08, 1),
      backdrop: true,
    },
    ...shade(),
    // A quick white flash on each cut.
    { type: "rect", box: fullBox, fill: COLORS.white, opacity: keys([0, 0.22], [0.18, 0]) },
  ]
  const count = Math.max(1, scene.storyCount ?? 1)
  const index = scene.storyIndex ?? 0
  const bw = (W - 24 - 4 * (count - 1)) / count
  for (let i = 0; i < count; i++) {
    const x = 12 + i * (bw + 4)
    layers.push({
      type: "rect",
      box: box(x, 12, bw, 3),
      radius: 1.5,
      fill: alpha(COLORS.white, 0.3),
    })
    if (i <= index) {
      layers.push({
        type: "rect",
        box: box(x, 12, i < index ? bw : keys([0, 0], [d, bw]), 3),
        radius: 1.5,
        fill: COLORS.white,
      })
    }
  }
  layers.push(mark(14, 28))
  if (scene.heading) {
    layers.push({
      type: "group",
      opacity: rise(0.05, 0.4),
      dy: tween(0.05, 0.4, 10, 0),
      layers: [
        {
          type: "text",
          x: 14,
          y: 30,
          spans: [
            span(scene.heading, 26, "heavy", COLORS.white),
            span(` ${scene.headingSub ?? ""}`, 15, "semibold", COLORS.light),
          ],
          tags: scene.best
            ? [
                {
                  text: "Best",
                  size: 13,
                  weight: "bold",
                  color: COLORS.white,
                  fill: COLORS.red,
                  padX: 8,
                  padY: 3,
                  radius: 10,
                  gap: 8,
                },
              ]
            : undefined,
        },
      ],
    })
  }
  const p = scene.progress
  if (p) {
    const r = { x: 12, y: H - 120, w: W - 24, h: 104 }
    const shown = p.points.filter((q) => q.take <= (p.upto ?? Infinity)).length
    const bestIndex = p.points.findIndex((q) => q.take === p.bestTake)
    layers.push(
      { type: "glass", box: box(r.x, r.y, r.w, r.h), radius: 18 },
      {
        type: "rect",
        box: box(r.x, r.y, r.w, r.h),
        radius: 18,
        fill: alpha(COLORS.panel, 0.5),
        stroke: alpha(COLORS.white, 0.16),
        strokeWidth: 1,
      },
      ...lineChart({
        points: chartPoints(p.points),
        shown,
        box: { x: r.x + 4, y: r.y + 8, w: r.w - 8, h: r.h - 10 },
        mini: true,
        // The takes before are already drawn; the newest one draws in.
        draw: tween(0.15, 0.7, shown <= 1 ? 0 : (shown - 2) / (shown - 1), 1, "inOut"),
        line: COLORS.white,
        labelColor: COLORS.grey,
        dotRing: COLORS.dot,
        highlight:
          bestIndex >= 0
            ? {
                index: bestIndex,
                at: scene.best ? 0.6 : 0,
                fill: COLORS.red,
                scale: scene.best ? tween(0.6, 0.95, 0.4, 1, "back") : 1,
              }
            : undefined,
      }),
    )
  }
  layers.push(...fades(scene))
  return layers
}

const riseIn = rise(0, 0.6)
const riseBy = tween(0, 0.6, 16, 0)

/** The progress card: "52 to 89 in 6 takes" with the curve drawing in. */
function progressCard(scene: SceneContent): Layer[] {
  const p = scene.progress
  if (!p) return []
  const bestIndex = p.points.findIndex((q) => q.take === p.bestTake)
  return [
    {
      type: "group",
      opacity: riseIn,
      dy: riseBy,
      layers: [
        label(p.label.toUpperCase(), 26, 64, {
          size: 12,
          weight: "bold",
          color: COLORS.grey,
          kern: 0.72,
        }),
        {
          type: "text",
          x: 24,
          y: 92,
          spans: fromTo(p.from, p.to, 64, 64 * 0.62, { t0: 0.35, t1: 1.9, ease: "inOut" }),
        },
        label(p.subline, 26, 172, { size: 22, weight: "bold", color: COLORS.white }),
      ],
    },
    ...lineChart({
      points: chartPoints(p.points),
      box: { x: 26, y: 232, w: 308, h: 210 },
      mini: false,
      draw: tween(0.35, 1.9, 0, 1, "inOut"),
      line: COLORS.white,
      labelColor: COLORS.grey,
      dotRing: COLORS.dot,
      highlight:
        bestIndex >= 0
          ? {
              index: bestIndex,
              at: 1.8,
              fill: COLORS.red,
              scale: tween(1.8, 2.15, 0.4, 1, "back"),
            }
          : undefined,
    }),
    label(
      p.note,
      26,
      458,
      { size: 14, weight: "regular", color: COLORS.grey },
      { width: 308, lineSpacing: 3, opacity: keys([1.9, 0], [2.4, 1]) },
    ),
    footer(riseIn),
  ]
}

/** One take only: the step it covers, ticked off among the routine's steps. */
function stepCard(scene: SceneContent): Layer[] {
  const c = scene.stepCard
  if (!c) return []
  const layers: Layer[] = [
    {
      type: "group",
      opacity: riseIn,
      dy: riseBy,
      layers: [
        label(c.label.toUpperCase(), 26, 64, {
          size: 12,
          weight: "bold",
          color: COLORS.grey,
          kern: 0.72,
        }),
        {
          type: "text",
          x: 24,
          y: 92,
          spans: [
            span(c.title, 60, "heavy", COLORS.white, { kern: -1 }),
            span("\n", 60, "heavy", COLORS.white),
            span(c.accent, 60, "heavy", COLORS.red, { kern: -1 }),
          ],
          lineHeight: 1.2,
          fitWidth: 312,
          minSize: 28,
        },
      ],
    },
  ]
  const count = Math.min(8, Math.max(0, c.count))
  if (count > 0) {
    const size = count > 6 ? 34 : 42
    const gap = 10
    const x0 = (W - (count * size + (count - 1) * gap)) / 2
    const cy = 300
    for (let i = 0; i < count; i++) {
      const cx = x0 + i * (size + gap) + size / 2
      const t0 = 0.45 + i * 0.08
      const dot = box(cx - size / 2, cy - size / 2, size, size)
      const learned = c.learned.includes(i)
      const number = (color: Color, until?: number): Layer => ({
        type: "text",
        x: cx,
        y: cy,
        anchor: [0.5, 0.5],
        until,
        spans: [span(String(i + 1), 15, "bold", color)],
      })
      const inner: Layer[] = learned
        ? [
            { type: "oval", box: dot, fill: COLORS.idle, until: 1.2 },
            number(COLORS.white, 1.2),
            { type: "oval", box: dot, fill: COLORS.red, from: 1.2 },
            { type: "check", box: dot, color: COLORS.white, width: 3.5 * (size / 42), from: 1.2 },
          ]
        : [{ type: "oval", box: dot, fill: COLORS.idle }, number(COLORS.grey)]
      layers.push({
        type: "group",
        from: t0,
        scale: tween(t0, t0 + 0.35, 0, 1, "back"),
        pivot: [cx, cy],
        layers: inner,
      })
    }
  }
  layers.push(
    label(
      c.note,
      26,
      350,
      { size: 15, weight: "medium", color: COLORS.grey },
      { width: 308, opacity: keys([1.4, 0], [1.9, 1]) },
    ),
    footer(riseIn),
  )
  return layers
}

/** The last second: the app icon with a red glow. */
function logoCard(): Layer[] {
  const cy = H / 2 - 40
  return [
    {
      type: "glow",
      x: W / 2,
      y: cy,
      radius: 210,
      color: alpha(COLORS.red, 0.5),
      opacity: rise(0.05, 0.7),
    },
    {
      type: "group",
      opacity: keys([0, 0], [0.2, 1]),
      scale: tween(0, 0.55, 0.6, 1, "back"),
      pivot: [W / 2, cy],
      layers: [
        { type: "image", source: "icon", box: box(W / 2 - 75, cy - 75, 150, 150), radius: 34 },
      ],
    },
    {
      ...label("MirrorStep", W / 2, tween(0.25, 0.65, cy + 101, cy + 91), {
        size: 32,
        weight: "heavy",
        color: COLORS.white,
        kern: -0.3,
      }),
      anchor: [0.5, 0],
      opacity: rise(0.25, 0.65),
    },
    {
      ...label("Dance Practice", W / 2, tween(0.25, 0.65, cy + 141, cy + 131), {
        size: 16,
        weight: "medium",
        color: COLORS.grey,
      }),
      anchor: [0.5, 0],
      opacity: rise(0.25, 0.65),
    },
  ]
}

/** My take: the take on its own, whole, on black. */
function plain(): Layer[] {
  return [{ type: "video", clip: 0, box: fullBox, fit: "whole", skeleton: false }]
}

/** Turns a scene's content into the layers the phone draws. */
export function layoutScene(scene: SceneContent): Scene {
  const base = {
    duration: scene.duration,
    clips: scene.clips,
    audioStart: scene.audioStart,
    audioRate: scene.audioRate,
  }
  switch (scene.kind) {
    case "best":
      return { ...base, layers: best(scene) }
    case "split":
      return { ...base, background: scene.fit ? COLORS.card : COLORS.black, layers: split(scene) }
    case "journey":
      return { ...base, layers: journey(scene) }
    case "progress":
      return { ...base, cover: true, background: COLORS.card, layers: progressCard(scene) }
    case "step":
      return { ...base, background: COLORS.card, layers: stepCard(scene) }
    case "plain":
      return { ...base, background: COLORS.black, layers: plain() }
    default:
      return { ...base, background: COLORS.black, layers: logoCard() }
  }
}
