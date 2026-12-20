/** Small signal tools: smoothing, scaling, peaks and tempo from repetition. */

export function movingAverage(xs: ArrayLike<number>, radius: number): number[] {
  const n = xs.length
  const out = new Array<number>(n).fill(0)
  if (n === 0) return out
  const r = Math.max(0, Math.floor(radius))
  let sum = 0
  let count = 0
  let lo = 0
  let hi = -1
  for (let i = 0; i < n; i++) {
    while (hi < Math.min(n - 1, i + r)) {
      hi++
      sum += xs[hi]
      count++
    }
    while (lo < i - r) {
      sum -= xs[lo]
      count--
      lo++
    }
    out[i] = count > 0 ? sum / count : 0
  }
  return out
}

export function percentile(xs: ArrayLike<number>, p: number): number {
  const arr = Array.from(xs).filter((v) => Number.isFinite(v))
  if (arr.length === 0) return 0
  arr.sort((a, b) => a - b)
  const idx = Math.min(arr.length - 1, Math.max(0, Math.round((p / 100) * (arr.length - 1))))
  return arr[idx]
}

export function median(xs: ArrayLike<number>): number {
  return percentile(xs, 50)
}

/** Scales so the 95th percentile is 1, clamped to 0..1. */
export function normalizeRobust(xs: ArrayLike<number>): number[] {
  const top = percentile(xs, 95)
  if (!(top > 0)) return Array.from(xs, () => 0)
  return Array.from(xs, (v) => Math.max(0, Math.min(1, v / top)))
}

/** Local peaks at least `minDistance` apart, strongest kept first. */
export function findPeaks(xs: ArrayLike<number>, minDistance: number, minHeight = 0): number[] {
  const candidates: number[] = []
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i]
    if (v < minHeight) continue
    const left = i > 0 ? xs[i - 1] : -Infinity
    const right = i < xs.length - 1 ? xs[i + 1] : -Infinity
    if (v >= left && v > right) candidates.push(i)
  }
  candidates.sort((a, b) => xs[b] - xs[a])
  const kept: number[] = []
  for (const c of candidates) {
    if (kept.every((k) => Math.abs(k - c) >= minDistance)) kept.push(c)
  }
  return kept.sort((a, b) => a - b)
}

/**
 * The strongest repetition period in a signal, in samples, between `minLag` and `maxLag`.
 * Strength is the normalized autocorrelation at that lag (1 is perfectly periodic).
 */
export function dominantPeriod(
  xs: ArrayLike<number>,
  minLag: number,
  maxLag: number,
): { lag: number; strength: number } {
  const n = xs.length
  let mean = 0
  for (let i = 0; i < n; i++) mean += xs[i]
  mean /= Math.max(1, n)
  const d = Array.from(xs, (v) => v - mean)
  let energy = 0
  for (const v of d) energy += v * v
  if (!(energy > 0)) return { lag: 0, strength: 0 }
  let bestLag = 0
  let best = -Infinity
  const lo = Math.max(1, Math.floor(minLag))
  const hi = Math.min(n - 2, Math.ceil(maxLag))
  const scores: number[] = []
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0
    for (let i = 0; i + lag < n; i++) s += d[i] * d[i + lag]
    const r = s / energy
    scores[lag] = r
    if (r > best) {
      best = r
      bestLag = lag
    }
  }
  if (bestLag === 0) return { lag: 0, strength: 0 }
  // Refine to a fraction of a sample with a parabola through the peak.
  const a = scores[bestLag - 1]
  const c = scores[bestLag + 1]
  let lag = bestLag
  if (a !== undefined && c !== undefined) {
    const denom = a - 2 * best + c
    if (denom < 0) lag = bestLag + (0.5 * (a - c)) / denom
  }
  return { lag, strength: Math.max(0, best) }
}

/** Exponential moving average with weight `alpha` on each new value. */
export function ema(xs: ArrayLike<number>, alpha: number): number[] {
  const out: number[] = []
  let prev = NaN
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i]
    if (!Number.isFinite(v)) {
      out.push(prev)
      continue
    }
    prev = Number.isFinite(prev) ? prev + alpha * (v - prev) : v
    out.push(prev)
  }
  return out
}
