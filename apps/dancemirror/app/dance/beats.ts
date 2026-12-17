/** Beat detection on mono PCM. Pure TypeScript, no native calls, unit tested. */

export type BeatAnalysis =
  | {
      detected: true
      /** Beats per minute of the tracked beat grid. */
      bpm: number
      /** Seconds between beats. */
      period: number
      /** Time of the first tracked beat, in seconds. */
      firstBeat: number
      /** Every tracked beat time, in seconds. */
      beats: number[]
      /** 0..1. How clearly the audio follows one steady beat. */
      confidence: number
    }
  | { detected: false; reason: "silent" | "too_short" | "no_steady_beat"; confidence: number }

export type BeatOptions = {
  minBpm?: number
  maxBpm?: number
}

const HOP = 256
const WIN = 1024
const LOG_BANDS = 40

/** Onset strength per analysis frame (spectral flux on log-spaced bands), plus the frame rate. */
export function onsetEnvelope(pcm: Float32Array, sampleRate: number) {
  const fps = sampleRate / HOP
  const frames = Math.max(0, Math.floor((pcm.length - WIN) / HOP))
  const window = new Float32Array(WIN)
  for (let i = 0; i < WIN; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN)

  // Log-spaced band edges from ~40 Hz to ~8 kHz, in FFT bins.
  const binHz = sampleRate / WIN
  const edges: number[] = []
  const lo = 40
  const hi = Math.min(8000, sampleRate / 2)
  for (let b = 0; b <= LOG_BANDS; b++) {
    edges.push(Math.max(1, Math.round((lo * Math.pow(hi / lo, b / LOG_BANDS)) / binHz)))
  }

  const re = new Float32Array(WIN)
  const im = new Float32Array(WIN)
  const bands = new Float32Array(LOG_BANDS)
  let prev = new Float32Array(LOG_BANDS)
  const env = new Float32Array(frames)
  let energy = 0

  for (let f = 0; f < frames; f++) {
    const off = f * HOP
    for (let i = 0; i < WIN; i++) {
      const v = pcm[off + i]
      re[i] = v * window[i]
      im[i] = 0
      energy += v * v
    }
    fft(re, im)
    for (let b = 0; b < LOG_BANDS; b++) {
      let sum = 0
      const start = edges[b]
      const end = Math.max(start + 1, edges[b + 1])
      for (let k = start; k < end && k < WIN / 2; k++)
        sum += Math.sqrt(re[k] * re[k] + im[k] * im[k])
      bands[b] = Math.log1p(sum)
    }
    if (f > 0) {
      let flux = 0
      for (let b = 0; b < LOG_BANDS; b++) {
        const d = bands[b] - prev[b]
        if (d > 0) flux += d
      }
      env[f] = flux
    }
    prev = bands.slice()
  }
  const rms = pcm.length ? Math.sqrt(energy / Math.max(1, frames * WIN)) : 0
  return { env: normalizeEnvelope(env, fps), fps, rms }
}

/** Subtract a moving average and half-wave rectify, so slow loudness changes don't count as onsets. */
function normalizeEnvelope(env: Float32Array, fps: number) {
  const w = Math.max(1, Math.round(fps * 0.5))
  const out = new Float32Array(env.length)
  const prefix = new Float64Array(env.length + 1)
  for (let i = 0; i < env.length; i++) prefix[i + 1] = prefix[i] + env[i]
  let max = 0
  for (let i = 0; i < env.length; i++) {
    const a = Math.max(0, i - w)
    const b = Math.min(env.length, i + w + 1)
    const mean = (prefix[b] - prefix[a]) / (b - a)
    out[i] = Math.max(0, env[i] - mean)
    if (out[i] > max) max = out[i]
  }
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] /= max
  return out
}

type Acf = (lag: number) => number

/** Normalized autocorrelation of the onset envelope, with linear interpolation between lags. */
function makeAcf(env: Float32Array): Acf {
  const n = env.length
  const cache = new Map<number, number>()
  const at = (lag: number) => {
    let v = cache.get(lag)
    if (v === undefined) {
      let s = 0
      for (let i = lag; i < n; i++) s += env[i] * env[i - lag]
      v = n > lag ? s / (n - lag) : 0
      cache.set(lag, v)
    }
    return v
  }
  const zero = at(0) || 1
  return (lag: number) => {
    if (lag < 0 || lag >= n / 2) return 0
    const l0 = Math.floor(lag)
    const fr = lag - l0
    return (at(l0) * (1 - fr) + at(l0 + 1) * fr) / zero
  }
}

/**
 * Tempo from the onset envelope's autocorrelation.
 * Local maxima are scored by how well their subdivisions (half period) and multiples (2 and 4
 * periods, the bar) agree, which picks the beat rather than the bar or the half-beat.
 */
function estimatePeriod(env: Float32Array, fps: number, minBpm: number, maxBpm: number) {
  const acf = makeAcf(env)
  const lo = Math.max(2, Math.floor((60 / (maxBpm * 1.05)) * fps))
  const hi = Math.ceil((60 / (minBpm * 0.8)) * fps)
  const peaks: { lag: number; bpm: number }[] = []
  for (let l = lo; l <= hi; l++) {
    const v = acf(l)
    if (v > acf(l - 1) && v >= acf(l + 1)) {
      const d = acf(l - 1) - 2 * v + acf(l + 1)
      const lag = d !== 0 ? l + (0.5 * (acf(l - 1) - acf(l + 1))) / d : l
      peaks.push({ lag, bpm: (60 * fps) / lag })
    }
  }
  let best: { period: number; support: number } | null = null
  for (const c of peaks) {
    if (c.bpm < minBpm || c.bpm > maxBpm) continue
    const support =
      Math.min(acf(c.lag / 2), acf(c.lag)) + 0.5 * acf(c.lag * 2) + 0.25 * acf(c.lag * 4)
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(c.bpm / 120) / 1.0, 2))
    const score = support * prior
    if (!best || score > best.support) best = { period: c.lag / fps, support: score }
  }
  if (!best) return null

  // How much the best peak stands out from the typical correlation in the tempo range.
  const vals: number[] = []
  for (let l = Math.floor((60 / maxBpm) * fps); l <= Math.ceil((60 / minBpm) * fps); l++)
    vals.push(acf(l))
  vals.sort((a, b) => a - b)
  const median = vals[Math.floor(vals.length / 2)] ?? 0
  const peak = acf(best.period * fps)
  const prominence = peak / Math.max(median, 0.02)
  return { ...best, prominence }
}

/** Ellis-style dynamic programming beat tracker with the given beat period (in frames). */
function trackBeats(env: Float32Array, period: number, tightness = 100) {
  const n = env.length
  const score = new Float64Array(n)
  const back = new Int32Array(n).fill(-1)
  const lo = Math.max(1, Math.round(period * 0.5))
  const hi = Math.max(lo + 1, Math.round(period * 2))
  for (let t = 0; t < n; t++) {
    let bestScore = -Infinity
    let bestPrev = -1
    for (let d = lo; d <= hi; d++) {
      const p = t - d
      if (p < 0) break
      const s = score[p] - tightness * Math.pow(Math.log(d / period), 2)
      if (s > bestScore) {
        bestScore = s
        bestPrev = p
      }
    }
    score[t] = env[t] + (bestPrev >= 0 ? bestScore : 0)
    back[t] = bestPrev
  }
  // Start backtracking from the best score in the last stretch.
  let end = n - 1
  let endScore = -Infinity
  for (let t = Math.max(0, n - Math.round(period * 2)); t < n; t++) {
    if (score[t] > endScore) {
      endScore = score[t]
      end = t
    }
  }
  const beats: number[] = []
  for (let t = end; t >= 0; t = back[t]) {
    beats.push(t)
    if (back[t] < 0) break
  }
  return beats.reverse()
}

export function analyzeBeats(
  pcm: Float32Array,
  sampleRate: number,
  options: BeatOptions = {},
): BeatAnalysis {
  const minBpm = options.minBpm ?? 60
  const maxBpm = options.maxBpm ?? 200
  const seconds = pcm.length / sampleRate
  if (seconds < 6) return { detected: false, reason: "too_short", confidence: 0 }
  const { env, fps, rms } = onsetEnvelope(pcm, sampleRate)
  if (rms < 1e-4) return { detected: false, reason: "silent", confidence: 0 }
  const tempo = estimatePeriod(env, fps, minBpm, maxBpm)
  if (!tempo) return { detected: false, reason: "no_steady_beat", confidence: 0 }

  const frames = trackBeats(env, tempo.period * fps)
  if (frames.length < 8) return { detected: false, reason: "no_steady_beat", confidence: 0 }

  // Fit a straight line through the tracked beats: a steady tempo gives a tight fit.
  const k = frames.map((_, i) => i)
  const fit = linearFit(k, frames)
  const period = fit.slope / fps
  const bpm = 60 / period
  let sq = 0
  for (let i = 0; i < frames.length; i++)
    sq += Math.pow(frames[i] - (fit.intercept + fit.slope * i), 2)
  const jitter = Math.sqrt(sq / frames.length) / fit.slope

  // Beat strength: onset at beats versus the average onset.
  let atBeats = 0
  for (const b of frames) {
    let m = 0
    for (let d = -1; d <= 1; d++) if (b + d >= 0 && b + d < env.length) m = Math.max(m, env[b + d])
    atBeats += m
  }
  atBeats /= frames.length
  let mean = 0
  for (let i = 0; i < env.length; i++) mean += env[i]
  mean /= env.length
  const contrast = mean > 0 ? atBeats / mean : 0

  const steady = Math.max(0, 1 - jitter / 0.12)
  const clear = Math.max(0, Math.min(1, (contrast - 1.3) / 2))
  // Steady noise and drones correlate at every lag; a real beat stands out from the median.
  const periodic = Math.max(0, Math.min(1, (tempo.prominence - 4) / 12))
  // The periodicity gate multiplies: onsets that repeat at no lag can't be a beat, however
  // neatly the tracker threads a line through them.
  const confidence = steady * periodic * (0.5 + 0.5 * clear)

  if (confidence < 0.35 || bpm < minBpm * 0.95 || bpm > maxBpm * 1.05) {
    return { detected: false, reason: "no_steady_beat", confidence }
  }

  // Frame f is centred near (f * HOP + WIN / 2) / sampleRate.
  const toSec = (f: number) => (f * HOP + WIN / 2) / sampleRate
  let first = toSec(fit.intercept)
  while (first - period >= 0) first -= period
  while (first < 0) first += period
  const beats: number[] = []
  for (let t = first; t < seconds; t += period) if (t >= 0) beats.push(round3(t))
  return {
    detected: true,
    bpm: Math.round(bpm * 10) / 10,
    period,
    firstBeat: round3(first),
    beats,
    confidence: Math.round(confidence * 100) / 100,
  }
}

function linearFit(x: number[], y: number[]) {
  const n = x.length
  let sx = 0
  let sy = 0
  let sxx = 0
  let sxy = 0
  for (let i = 0; i < n; i++) {
    sx += x[i]
    sy += y[i]
    sxx += x[i] * x[i]
    sxy += x[i] * y[i]
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx)
  return { slope, intercept: (sy - slope * sx) / n }
}

function round3(x: number) {
  return Math.round(x * 1000) / 1000
}

/** In-place iterative radix-2 FFT. */
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const tr = re[i]
      re[i] = re[j]
      re[j] = tr
      const ti = im[i]
      im[i] = im[j]
      im[j] = ti
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
        const ncr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = ncr
      }
    }
  }
}
