/** Synthetic audio for beat detection tests: a deterministic drum groove. */
export const SR = 22050

function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

export function groove(opts: {
  bpm: number
  seconds?: number
  offset?: number
  drums?: boolean
}): Float32Array {
  const { bpm, seconds = 30, offset = 0.37, drums = true } = opts
  const n = Math.floor(seconds * SR)
  const x = new Float32Array(n)
  const rand = rng(7)
  const hit = (t: number, f: number, decay: number, amp: number, noise: boolean) => {
    const s = Math.floor(t * SR)
    for (let i = 0; i < decay * SR * 4 && s + i < n; i++) {
      const tt = i / SR
      const v = noise ? rand() * 2 - 1 : Math.sin(2 * Math.PI * f * tt)
      x[s + i] += amp * Math.exp(-tt / decay) * v
    }
  }
  const beat = 60 / bpm
  let k = 0
  for (let t = offset; t < seconds; t += beat, k++) {
    if (drums) {
      hit(t, 60, 0.08, 0.9, false)
      if (k % 2 === 1) hit(t, 200, 0.05, 0.5, true)
      hit(t + beat / 2, 110, 0.12, 0.3, false)
      hit(t + beat / 2, 0, 0.02, 0.2, true)
    } else {
      // Soft plucked chords on each beat, no percussion.
      hit(t, 261.6, 0.15, 0.3, false)
      hit(t, 329.6, 0.15, 0.3, false)
    }
  }
  for (let i = 0; i < n; i++) x[i] += 0.02 * (rand() * 2 - 1)
  return x
}

export function whiteNoise(seconds: number): Float32Array {
  const rand = rng(3)
  const x = new Float32Array(Math.floor(seconds * SR))
  for (let i = 0; i < x.length; i++) x[i] = 0.3 * (rand() * 2 - 1)
  return x
}

export function speechLike(seconds: number): Float32Array {
  const rand = rng(3)
  const x = whiteNoise(seconds)
  for (let i = 0; i < x.length; i++) x[i] *= 0.03
  let t = 0.2
  while (t < seconds) {
    const s = Math.floor(t * SR)
    const len = 0.1 + rand() * 0.2
    for (let i = 0; i < len * SR && s + i < x.length; i++) {
      x[s + i] +=
        0.3 * Math.sin((2 * Math.PI * 170 * i) / SR) * Math.sin((Math.PI * i) / (len * SR))
    }
    t += 0.15 + rand() * 0.6
  }
  return x
}
