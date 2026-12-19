/**
 * Lines up two movements in time with dynamic time warping, held to a band so a match is never
 * more than `band` frames away from where the clock says it should be.
 */

export type Alignment = {
  /** For each reference frame, the matched frame of the other movement. */
  match: number[]
  /** Mean cost along the path. */
  cost: number
}

/**
 * Banded DTW. `cost(i, j)` is the mismatch between reference frame i and other frame j.
 * Frame j is expected near i × (m / n); the band is measured from there.
 */
export function bandedDtw(
  n: number,
  m: number,
  cost: (i: number, j: number) => number,
  band: number,
): Alignment {
  if (n === 0 || m === 0) return { match: [], cost: 0 }
  const ratio = m / n
  const width = 2 * band + 1
  const INF = Number.POSITIVE_INFINITY
  const acc = new Float64Array(n * width).fill(INF)
  const from = new Int8Array(n * width) // 0 diag, 1 up (i-1), 2 left (j-1)
  const lo = (i: number) => Math.round(i * ratio) - band
  const cell = (i: number, j: number) => {
    const k = j - lo(i)
    return k >= 0 && k < width ? i * width + k : -1
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < width; k++) {
      const j = lo(i) + k
      if (j < 0 || j >= m) continue
      const c = cost(i, j)
      const idx = i * width + k
      // Any frame in the first row's band may start the path, so a late start still matches.
      if (i === 0) {
        acc[idx] = c
        continue
      }
      let best = INF
      let dir = 0
      const d = i > 0 && j > 0 ? cell(i - 1, j - 1) : -1
      if (d >= 0 && acc[d] < best) {
        best = acc[d]
        dir = 0
      }
      const u = i > 0 ? cell(i - 1, j) : -1
      if (u >= 0 && acc[u] < best) {
        best = acc[u]
        dir = 1
      }
      const l = j > 0 ? cell(i, j - 1) : -1
      if (l >= 0 && acc[l] < best) {
        best = acc[l]
        dir = 2
      }
      if (best === INF) continue
      acc[idx] = best + c
      from[idx] = dir
    }
  }
  // End at the best cell in the last row.
  let endK = -1
  let endCost = INF
  for (let k = 0; k < width; k++) {
    const j = lo(n - 1) + k
    if (j < 0 || j >= m) continue
    const v = acc[(n - 1) * width + k]
    if (v < endCost) {
      endCost = v
      endK = k
    }
  }
  if (endK < 0) {
    return { match: Array.from({ length: n }, (_, i) => Math.min(m - 1, Math.round(i * ratio))), cost: 1 }
  }
  const sums = new Float64Array(n)
  const counts = new Int32Array(n)
  let i = n - 1
  let j = lo(n - 1) + endK
  let steps = 0
  while (i >= 0 && j >= 0) {
    sums[i] += j
    counts[i]++
    steps++
    const idx = cell(i, j)
    if (idx < 0 || i === 0) break
    const dir = from[idx]
    if (dir === 0) {
      i--
      j--
    } else if (dir === 1) i--
    else j--
  }
  const match = Array.from({ length: n }, (_, k) =>
    counts[k] > 0 ? Math.round(sums[k] / counts[k]) : Math.min(m - 1, Math.round(k * ratio)),
  )
  return { match, cost: endCost / Math.max(1, steps) }
}
