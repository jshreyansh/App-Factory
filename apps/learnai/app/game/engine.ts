/**
 * The little machines the levels are built on. Pure functions, no React, so they are tested
 * in engine.test.ts and can be reused by later worlds.
 */

/** Everything World 1's tiny language model has "read". Ten short sentences. */
export const LIBRARY = [
  "i love my cat",
  "i love my dog",
  "i love pizza",
  "my cat is soft",
  "my cat is asleep",
  "my cat is soft",
  "my dog is loud",
  "pizza is hot",
  "i see my cat",
  "the dog is soft",
] as const

/** The end of a sentence, shown as "(end)". */
export const END = "."

export type Counts = Record<string, number>

/** Counts which word came straight after `word` in the library (END when the sentence stopped). */
export function nextCounts(word: string, library: readonly string[] = LIBRARY): Counts {
  const counts: Counts = {}
  for (const sentence of library) {
    const words = sentence.split(" ")
    words.forEach((w, i) => {
      if (w !== word) return
      const next = words[i + 1] ?? END
      counts[next] = (counts[next] ?? 0) + 1
    })
  }
  return counts
}

/** Biggest first; ties keep the order they were first seen. */
export function sortCounts(counts: Counts): [string, number][] {
  return Object.entries(counts).sort((a, b) => b[1] - a[1])
}

export function topWord(counts: Counts): string {
  return sortCounts(counts)[0]?.[0] ?? END
}

/** Every word the machine knows, plus the end mark. */
export const VOCAB: string[] = [...new Set(LIBRARY.join(" ").split(" ")), END]

/**
 * How likely each next word is at a dial setting from 0 (safe) to 1 (surprising).
 * Near 0 it always takes the most common word. Higher settings flatten the odds, and past 0.6
 * words it never saw after `word` get a small chance too. Values are weights, not yet summing to 1.
 */
export function dialWeights(word: string, dial: number): Counts {
  const counts = nextCounts(word)
  if (dial < 0.08) return { [topWord(counts)]: 1 }
  const temperature = 0.15 + dial * 1.6
  const extra = dial > 0.6 ? (dial - 0.6) * 0.5 : 0
  const weights: Counts = {}
  for (const v of VOCAB) {
    const n = (counts[v] ?? 0) + extra
    if (n > 0 && v !== word) weights[v] = Math.pow(n, 1 / temperature)
  }
  return weights
}

/** The same weights as shares of 1, biggest first, top `limit` only. */
export function dialOdds(word: string, dial: number, limit = 4): [string, number][] {
  const weights = dialWeights(word, dial)
  const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1
  return sortCounts(weights)
    .slice(0, limit)
    .map(([w, v]) => [w, v / total])
}

export function sample(weights: Counts, random: () => number = Math.random): string {
  const entries = Object.entries(weights)
  const total = entries.reduce((a, [, v]) => a + v, 0)
  let r = random() * total
  for (const [w, v] of entries) {
    r -= v
    if (r <= 0) return w
  }
  return entries[0]?.[0] ?? END
}

/** Writes one sentence starting with "i", at most 8 words. */
export function writeSentence(dial: number, random: () => number = Math.random): string {
  const out = ["i"]
  for (let k = 0; k < 7; k++) {
    const w = sample(dialWeights(out[out.length - 1], dial), random)
    if (w === END) break
    out.push(w)
  }
  return out.join(" ")
}

/** The sentence you get by always taking the tallest bar from "i". */
export function greedySentence(): string {
  return writeSentence(0)
}

/** A sentence counts as new when it is not in the library and is not the safe one. */
export function isNewSentence(s: string): boolean {
  return !(LIBRARY as readonly string[]).includes(s) && s !== greedySentence()
}

// ---- Tokens (level 3) ----

export const CHOP_WORD = "unhappiness"
export const CHOP_LIST = ["un", "happi", "ness", "hap", "py", "nes"]

/** Cuts are letter positions (1..word.length-1) where a new piece starts. */
export function segments(word: string, cuts: ReadonlySet<number>): [number, number][] {
  const out: [number, number][] = []
  let start = 0
  for (let k = 1; k < word.length; k++) {
    if (cuts.has(k)) {
      out.push([start, k])
      start = k
    }
  }
  out.push([start, word.length])
  return out
}

export function piecesOf(word: string, cuts: ReadonlySet<number>): string[] {
  return segments(word, cuts).map(([a, b]) => word.slice(a, b))
}

export function isValidChop(word: string, cuts: ReadonlySet<number>, list = CHOP_LIST): boolean {
  return piecesOf(word, cuts).every((p) => list.includes(p))
}

// ---- Scoring ----

/** 3 stars with no misses, 2 with up to two, else 1. */
export function starsFor(results: readonly boolean[]): 1 | 2 | 3 {
  const right = results.filter(Boolean).length
  const total = results.length
  if (right === total) return 3
  if (right >= total - 2) return 2
  return 1
}

export const SPARKS_PER_RIGHT = 10
