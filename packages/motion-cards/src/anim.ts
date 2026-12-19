/** Reads a spec's moving values at a scene second. The native renderer does the same sums. */
import type { Anim, Box, Ease, Key, Layer, LineLayer } from "./spec"

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(hi, Math.max(lo, v))
}

export function ease(name: Ease | undefined, x: number): number {
  switch (name) {
    case "out":
      return 1 - Math.pow(1 - x, 3)
    case "inOut":
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
    case "back": {
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
    }
    default:
      return x
  }
}

export function valueAt(a: Anim | undefined, t: number, fallback = 0): number {
  if (a === undefined) return fallback
  if (typeof a === "number") return a
  if (a.length === 0) return fallback
  if (t <= a[0].t) return a[0].v
  for (let i = 1; i < a.length; i++) {
    const k = a[i]
    if (t < k.t) {
      const p = a[i - 1]
      const x = (t - p.t) / Math.max(0.0001, k.t - p.t)
      return p.v + (k.v - p.v) * ease(k.ease, clamp(x))
    }
  }
  return a[a.length - 1].v
}

export function boxAt(b: Box, t: number): { x: number; y: number; w: number; h: number } {
  return { x: valueAt(b.x, t), y: valueAt(b.y, t), w: valueAt(b.w, t), h: valueAt(b.h, t) }
}

export function visibleAt(layer: Layer, t: number): boolean {
  if (layer.from !== undefined && t < layer.from) return false
  if (layer.until !== undefined && t >= layer.until) return false
  return true
}

/** "0:04" for the scene clock. */
export function clockText(t: number): string {
  return `0:${String(Math.floor(Math.max(0, t)) % 60).padStart(2, "0")}`
}

// MARK: Building keyframes

/** From `a` to `b` between scene seconds `t0` and `t1`. */
export function tween(t0: number, t1: number, a: number, b: number, e: Ease = "out"): Key[] {
  return [
    { t: t0, v: a },
    { t: t1, v: b, ease: e },
  ]
}

/** 0 to 1 over a span, like a fade in. */
export function rise(t0: number, t1: number, e: Ease = "out"): Key[] {
  return tween(t0, t1, 0, 1, e)
}

/** Any keyframes, given as [t, v, ease?] triples. */
export function keys(...list: [number, number, Ease?][]): Key[] {
  return list.map(([t, v, e]) => (e ? { t, v, ease: e } : { t, v }))
}

/** `v`, offset by keyframes that move it: handy for sliding a whole box. */
export function shift(v: number, by: Anim): Anim {
  if (typeof by === "number") return v + by
  return by.map((k) => ({ ...k, v: v + k.v }))
}

/** Scales keyframes or a number. */
export function times(a: Anim, f: number): Anim {
  if (typeof a === "number") return a * f
  return a.map((k) => ({ ...k, v: k.v * f }))
}

/**
 * What a line layer shows at `t`: the drawn part of the line, and its dots. The native renderer
 * does the same.
 */
export function lineAt(
  layer: LineLayer,
  t: number,
): { path: [number, number][]; dots: { x: number; y: number; r: number; fill: string; ring?: string }[] } {
  const pts = layer.points
  const draw = clamp(valueAt(layer.draw, t))
  const along = pts.length > 1 ? draw * (pts.length - 1) : 0
  const path: [number, number][] = []
  if (pts.length > 1 && along > 0) {
    path.push(pts[0])
    for (let i = 1; i < pts.length; i++) {
      const f = Math.min(1, along - (i - 1))
      if (f <= 0) break
      const [ax, ay] = pts[i - 1]
      const [bx, by] = pts[i]
      path.push([ax + (bx - ax) * f, ay + (by - ay) * f])
      if (f < 1) break
    }
  }
  const dots: { x: number; y: number; r: number; fill: string; ring?: string }[] = []
  const h = layer.highlight
  pts.forEach(([x, y], i) => {
    const reached = pts.length > 1 ? i <= along + 0.001 : draw > 0
    if (!reached) return
    if (h && h.index === i && t >= h.at) {
      const r = h.radius * Math.max(0.4, valueAt(h.scale, t, 1))
      dots.push({ x, y, r, fill: h.fill, ring: layer.dot?.ring })
    } else if (layer.dot) {
      dots.push({ x, y, r: layer.dot.radius, fill: layer.dot.fill, ring: layer.dot.ring })
    }
  })
  return { path, dots }
}
