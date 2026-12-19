/** Small helpers for laying templates out. */
import type { Anim, Box, Color, Ease, Layer, Span, TextLayer, Weight } from "./spec"
import { FRAME } from "./spec"

export function box(x: Anim, y: Anim, w: Anim, h: Anim): Box {
  return { x, y, w, h }
}

export const fullBox: Box = { x: 0, y: 0, w: FRAME.w, h: FRAME.h }

export function span(
  text: string,
  size: number,
  weight: Weight,
  color: Color,
  extra: Partial<Span> = {},
): Span {
  return { text, size, weight, color, ...extra }
}

/** One line of text in one style. */
export function label(
  text: string,
  x: Anim,
  y: Anim,
  style: { size: number; weight: Weight; color: Color; kern?: number; digits?: boolean },
  extra: Partial<TextLayer> = {},
): TextLayer {
  return { type: "text", x, y, spans: [{ text, ...style }], ...extra }
}

/** "#RRGGBB" with an alpha, 0..1. */
export function alpha(hex: Color, a: number): Color {
  const base = hex.length >= 7 ? hex.slice(0, 7) : hex
  return `${base}${Math.round(Math.max(0, Math.min(1, a)) * 255)
    .toString(16)
    .padStart(2, "0")}`
}

export type ChartPoint = { label: string; value: number }

/**
 * A score-over-time chart: a label under every slot, and a line through the first `shown`
 * points that draws in with `draw`. `highlight` turns one dot into the big coloured one.
 */
export function lineChart(o: {
  points: ChartPoint[]
  shown?: number
  box: { x: number; y: number; w: number; h: number }
  mini: boolean
  draw: Anim
  line: Color
  labelColor: Color
  dotRing: Color
  highlight?: { index: number; at: number; fill: Color; scale: Anim }
}): Layer[] {
  const { points, box: r, mini } = o
  if (!points.length) return []
  const shown = Math.min(points.length, o.shown ?? points.length)
  const values = points.map((p) => p.value)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const top = r.y + (mini ? 10 : r.h * 0.15)
  const bottom = r.y + r.h - (mini ? 26 : r.h * 0.25)
  const x0 = r.x + 14
  const x1 = r.x + r.w - 14
  const pos = (i: number, v: number): [number, number] => {
    const x = points.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (points.length - 1)
    const f = hi - lo < 0.5 ? 0.5 : (hi - v) / (hi - lo)
    return [round(x), round(top + (bottom - top) * f)]
  }
  const all = points.map((p, i) => pos(i, p.value))
  const layers: Layer[] = points.map((p, i) => ({
    type: "text",
    x: all[i][0],
    y: r.y + r.h - (mini ? 4 : 2),
    anchor: [0.5, 1],
    spans: [{ text: p.label, size: mini ? 10 : 12, weight: "semibold", color: o.labelColor }],
  }))
  const h = o.highlight && o.highlight.index < shown ? o.highlight : undefined
  layers.push({
    type: "line",
    points: all.slice(0, shown),
    draw: o.draw,
    color: o.line,
    width: mini ? 3 : 4,
    dot: { radius: mini ? 4 : 5, fill: o.line, ring: o.dotRing, ringWidth: 2 },
    highlight: h
      ? { index: h.index, at: h.at, radius: mini ? 6 : 7, fill: h.fill, scale: h.scale }
      : undefined,
  })
  return layers
}

/** A layer that fades and slides in from `dx`, `dy` over a span. */
export function enter(
  layers: Layer[],
  t0: number,
  t1: number,
  move: { dx?: number; dy?: number; e?: Ease } = {},
): Layer {
  const e = move.e ?? "out"
  return {
    type: "group",
    opacity: [
      { t: t0, v: 0 },
      { t: t1, v: 1, ease: e },
    ],
    dx: move.dx ? [{ t: t0, v: move.dx }, { t: t1, v: 0, ease: e }] : undefined,
    dy: move.dy ? [{ t: t0, v: move.dy }, { t: t1, v: 0, ease: e }] : undefined,
    layers,
  }
}

function round(v: number): number {
  return Math.round(v * 100) / 100
}
