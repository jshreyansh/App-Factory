/**
 * Makes AI Native's game sounds (assets/sounds/ding_*.wav). Original sounds, built from sine
 * partials with a short room echo, the same recipe as the levels design page. No samples, no
 * third-party audio. Run from apps/learnai: node scripts/make-dings.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const SR = 32000
const OUT = join(process.cwd(), "assets/sounds")

// ---------- a tiny offline mixer ----------

function voice(len) {
  return new Float32Array(Math.ceil(len * SR))
}

/** bell: f pitch, d ring time, v loudness, w start delay, kind bell | soft | wood */
function bell(buf, f, d = 0.5, v = 0.12, w = 0, kind = "bell") {
  const P =
    kind === "wood"
      ? [
          [1, 1],
          [2.01, 0.18],
          [3.9, 0.05],
        ]
      : kind === "soft"
        ? [
            [1, 1],
            [2, 0.12],
          ]
        : [
            [1, 1],
            [2, 0.28],
            [3, 0.08],
            [4.2, 0.05],
          ]
  const start = Math.floor(w * SR)
  const n = Math.floor((d + 0.05) * SR)
  const att = 0.004
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / SR
    // linear attack, then exponential fall to 0.0005 at d
    let g = t < att ? (v * t) / att : v * Math.pow(0.0005 / v, Math.min(1, (t - att) / (d - att)))
    if (t > d) g *= Math.max(0, 1 - (t - d) / 0.05)
    let s = 0
    P.forEach(([m, amp], k) => {
      let a = amp
      if (k) {
        const dd = d * (kind === "wood" ? 0.3 : 0.45)
        a = amp * Math.pow(0.001 / amp, Math.min(1, t / dd))
      }
      const fr = f * m
      if (fr < SR / 2) s += a * Math.sin(2 * Math.PI * fr * t)
    })
    buf[start + i] += g * s
  }
}

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

function biquad(type, f, q) {
  const w0 = (2 * Math.PI * f) / SR
  const al = Math.sin(w0) / (2 * q)
  const c = Math.cos(w0)
  let b0, b1, b2
  if (type === "bp") {
    b0 = al
    b1 = 0
    b2 = -al
  } else {
    b0 = (1 - c) / 2
    b1 = 1 - c
    b2 = (1 - c) / 2
  }
  const a0 = 1 + al
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * c) / a0, a2: (1 - al) / a0 }
}

/** swoosh: band-passed noise sweeping from f1 to f2 */
function swoosh(buf, f1, f2, d, v = 0.04, w = 0) {
  const start = Math.floor(w * SR)
  const n = Math.floor(d * SR)
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / SR
    const f = f1 * Math.pow(f2 / f1, t / d)
    const k = biquad("bp", f, 1.2)
    const x = rnd()
    const y = k.b0 * x + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    const up = d * 0.4
    const g = t < up ? (v * t) / up : v * Math.pow(0.0005 / v, (t - up) / (d - up))
    buf[start + i] += g * y * 3
  }
}

/** The room: a short echo through a soft low-pass, then a gentle compressor. */
function room(dry) {
  const out = new Float32Array(dry.length + Math.floor(0.35 * SR))
  const dl = Math.floor(0.085 * SR)
  const line = new Float32Array(dl)
  let p = 0
  const k = biquad("lp", 2600, 0.707)
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0
  let env = 0
  const thr = Math.pow(10, -12 / 20)
  for (let i = 0; i < out.length; i++) {
    const x = i < dry.length ? dry[i] : 0
    const delayed = line[p]
    const y = k.b0 * delayed + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2
    x2 = x1
    x1 = delayed
    y2 = y1
    y1 = y
    line[p] = x * 0.22 + y * 0.28
    p = (p + 1) % dl
    let s = x * 0.9 + y
    const a = Math.abs(s)
    env = a > env ? env + (a - env) * 0.3 : env + (a - env) * 0.0002
    if (env > thr) s *= Math.pow(env / thr, 1 / 4 - 1)
    out[i] = s
  }
  // trim trailing silence
  let end = out.length
  while (end > 1 && Math.abs(out[end - 1]) < 0.0004) end--
  return out.subarray(0, Math.min(out.length, end + 200))
}

function wav(samples, gain) {
  const n = samples.length
  const b = Buffer.alloc(44 + n * 2)
  b.write("RIFF", 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write("WAVE", 8)
  b.write("fmt ", 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(SR, 24)
  b.writeUInt32LE(SR * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write("data", 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const fade = i > n - 160 ? (n - i) / 160 : 1
    const s = Math.max(-1, Math.min(1, samples[i] * gain * fade))
    b.writeInt16LE(Math.round(s * 32767), 44 + i * 2)
  }
  return b
}

// ---------- the sounds ----------

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093]
const S = {}
const make = (name, len, fn) => {
  const b = voice(len)
  fn(b)
  S[name] = room(b)
}

make("tap", 0.15, (b) => bell(b, 1200, 0.08, 0.09, 0, "wood"))
make("select", 0.2, (b) => {
  bell(b, 1046.5, 0.14, 0.1, 0, "wood")
  bell(b, 1568, 0.1, 0.03, 0.02, "soft")
})
for (let n = 0; n <= 6; n++) {
  make(`good_${n}`, 0.9, (b) => {
    const r = PENTA[n] * 1.5
    bell(b, r, 0.45, 0.11)
    bell(b, r * 1.26, 0.7, 0.11, 0.075)
    if (n >= 2) bell(b, r * 2, 0.6, 0.035, 0.15, "soft")
  })
}
make("bad", 0.6, (b) => {
  bell(b, 330, 0.32, 0.09, 0, "soft")
  bell(b, 262, 0.42, 0.08, 0.11, "soft")
})
PENTA.forEach((f, n) => make(`note_${n}`, 0.5, (b) => bell(b, f, 0.4, 0.12, 0, "wood")))
make("tick", 0.08, (b) => bell(b, 2400, 0.04, 0.035, 0, "wood"))
make("whoosh", 0.32, (b) => swoosh(b, 500, 2200, 0.28, 0.06))
make("pop", 0.18, (b) => {
  bell(b, 880, 0.1, 0.1, 0, "wood")
  bell(b, 1320, 0.1, 0.05, 0.03, "wood")
})
make("stamp", 0.35, (b) => {
  bell(b, 196, 0.25, 0.12, 0, "wood")
  swoosh(b, 1200, 300, 0.12, 0.03)
})
make("coin", 0.6, (b) => {
  bell(b, 1975, 0.25, 0.05)
  bell(b, 2637, 0.45, 0.05, 0.07)
})
make("fanfare", 2.0, (b) => {
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(b, f, 0.6, 0.1, i * 0.1))
  ;[1046.5, 1318.5, 1568].forEach((f) => bell(b, f, 1.4, 0.06, 0.45))
  bell(b, 2093, 1.2, 0.035, 0.6, "soft")
})
make("streak", 0.7, (b) => {
  ;[783.99, 987.77, 1174.7, 1568].forEach((f, i) => bell(b, f, 0.4, 0.07, i * 0.06))
})
make("sad", 0.7, (b) => {
  bell(b, 392, 0.4, 0.07, 0, "soft")
  bell(b, 330, 0.5, 0.06, 0.16, "soft")
})
make("glitch", 0.3, (b) => {
  ;[0, 1, 2].forEach((i) => bell(b, 600 + i * 90, 0.08, 0.03, i * 0.05, "wood"))
})

// One gain for every file, so their loudness stays relative to each other.
let peak = 0
for (const s of Object.values(S)) for (const x of s) peak = Math.max(peak, Math.abs(x))
const gain = 0.89 / peak

mkdirSync(OUT, { recursive: true })
let bytes = 0
for (const [name, s] of Object.entries(S)) {
  const b = wav(s, gain)
  bytes += b.length
  writeFileSync(join(OUT, `ding_${name}.wav`), b)
}
console.log(`${Object.keys(S).length} sounds, ${(bytes / 1024).toFixed(0)} KB`)
