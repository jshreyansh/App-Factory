import assert from "node:assert/strict"
import { test } from "node:test"

import { bandedDtw } from "./core/align"
import { cleanTrack, mirrorClip } from "./core/clean"
import { boneDirections, bodyScale } from "./core/features"
import { dominantPeriod, findPeaks } from "./core/signal"
import { steadyBands } from "./core/score"
import { VISION_19 } from "./core/skeletons"
import { bodyBeats } from "./dance/beatGrid"
import { analyzeSteps } from "./dance/steps"
import { limbBandsAt, rankTakes, scoreTake } from "./dance/scoreTake"
import { moveStarts, routineLength, synthBeats, synthTrack, type Routine } from "./testing/synthetic"

const ROUTINE: Routine = [
  { move: "armsUp", beats: 4 },
  { move: "armsOut", beats: 4 },
  { move: "kick", beats: 4 },
  { move: "punch", beats: 4 },
  { move: "armsUp", beats: 4 },
  { move: "armsOut", beats: 4 },
]
const BPM = 120
const DURATION = routineLength(ROUTINE, BPM) + 0.5
const STARTS = moveStarts(ROUTINE, BPM).slice(1)
const STEPS = [0, ...STARTS, DURATION].slice(1).map((end, i, arr) => ({ start: i === 0 ? 0 : arr[i - 1], end }))

function nearest(xs: number[], t: number) {
  return xs.reduce((best, x) => (Math.abs(x - t) < Math.abs(best - t) ? x : best), Infinity)
}

test("signal tools find periods and peaks", () => {
  const sine = Array.from({ length: 240 }, (_, i) => Math.sin((2 * Math.PI * i) / 12))
  assert.ok(Math.abs(dominantPeriod(sine, 6, 30).lag - 12) < 0.3)
  assert.deepEqual(findPeaks([0, 1, 0, 0, 3, 0, 2, 0], 3), [1, 4])
})

test("cleaning keeps a steady rate and the mirror is its own inverse", () => {
  const clip = cleanTrack(synthTrack(ROUTINE), VISION_19)
  assert.equal(clip.fps, 12)
  assert.ok(clip.frameCount > 140)
  assert.ok(bodyScale(clip) > 0.15 && bodyScale(clip) < 0.3)
  const twice = mirrorClip(mirrorClip(clip))
  assert.ok(Math.abs(twice.data[300] - clip.data[300]) < 1e-6)
})

test("banded DTW recovers a constant delay", () => {
  const a = Array.from({ length: 60 }, (_, i) => Math.sin(i / 3))
  const b = Array.from({ length: 60 }, (_, i) => Math.sin((i - 3) / 3))
  const al = bandedDtw(60, 60, (i, j) => Math.abs(a[i] - b[j]), 6)
  const shifts = al.match.slice(10, 50).map((j, k) => j - (k + 10))
  const mean = shifts.reduce((x, y) => x + y, 0) / shifts.length
  assert.ok(Math.abs(mean - 3) < 0.6, `mean shift ${mean}`)
})

test("Analyze steps cuts where the move changes, on the beat", () => {
  const r = analyzeSteps({ track: synthTrack(ROUTINE), duration: DURATION, music: synthBeats(ROUTINE, BPM) })
  assert.ok(r.ok)
  if (!r.ok) return
  assert.equal(r.source, "music")
  for (const s of STARTS) {
    const hit = nearest(r.boundaries, s)
    assert.ok(Math.abs(hit - s) <= 0.26, `no cut near ${s}: ${r.boundaries.join(", ")}`)
  }
  assert.ok(r.boundaries.length <= STARTS.length + 2, `too many cuts: ${r.boundaries.join(", ")}`)
})

test("Analyze steps finds repeats of the same move", () => {
  const r = analyzeSteps({ track: synthTrack(ROUTINE), duration: DURATION, music: synthBeats(ROUTINE, BPM) })
  assert.ok(r.ok)
  if (!r.ok) return
  // The fifth and sixth moves repeat the first and second.
  const edges = [0, ...r.boundaries, DURATION]
  const indexAt = (t: number) => edges.findIndex((e, i) => t >= e && t < edges[i + 1])
  const fifth = indexAt(8.5)
  const first = indexAt(0.5)
  assert.equal(r.repeats[fifth], first)
})

test("Analyze steps keeps manual marks and honours fewer or more", () => {
  const music = synthBeats(ROUTINE, BPM)
  const track = synthTrack(ROUTINE)
  const manual = [3.0]
  const normal = analyzeSteps({ track, duration: DURATION, music, manual })
  const more = analyzeSteps({ track, duration: DURATION, music, density: "more" })
  const fewer = analyzeSteps({ track, duration: DURATION, music, density: "fewer" })
  assert.ok(normal.ok && more.ok && fewer.ok)
  if (!normal.ok || !more.ok || !fewer.ok) return
  assert.ok(normal.boundaries.includes(3))
  assert.ok(more.boundaries.length > fewer.boundaries.length)
})

test("without music the body's bounce gives the beat", () => {
  const track = synthTrack(ROUTINE, { noise: 0.001 })
  const clip = cleanTrack(track, VISION_19)
  const beats = bodyBeats(clip)
  assert.ok(beats, "no body beat")
  if (!beats) return
  assert.ok(Math.abs(beats.bpm - BPM) < 6 || Math.abs(beats.bpm - BPM / 2) < 3, `bpm ${beats.bpm}`)
  const r = analyzeSteps({ track, duration: DURATION, music: null })
  assert.ok(r.ok)
  if (!r.ok) return
  assert.notEqual(r.source, "music")
  const hits = STARTS.filter((s) => Math.abs(nearest(r.boundaries, s) - s) <= 0.4)
  assert.ok(hits.length >= STARTS.length - 1, `cuts ${r.boundaries.join(", ")}`)
})

test("an intro of standing still becomes its own step", () => {
  const track = synthTrack(ROUTINE, { intro: 3 })
  const r = analyzeSteps({ track, duration: DURATION + 3, music: synthBeats(ROUTINE, BPM, 3) })
  assert.ok(r.ok)
  if (!r.ok) return
  assert.ok(Math.abs(nearest(r.boundaries, 3) - 3) <= 0.26, r.boundaries.join(", "))
})

const segment = { start: 0, end: DURATION - 0.5 }

test("a matching take scores high and an off take scores low", () => {
  const ref = synthTrack(ROUTINE)
  const same = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { seed: 3 }), segment, recordedSpeed: 1, steps: STEPS, beatPeriod: 0.5 })
  assert.ok(same)
  assert.ok((same?.score ?? 0) >= 90, `same ${same?.score}`)
  assert.equal(same?.label, "Great")
  const wrong: Routine = ROUTINE.map((r, i) => ({ ...r, move: (["kick", "punch", "armsUp", "armsOut"] as const)[i % 4] }))
  const off = scoreTake({ reference: ref, take: synthTrack(wrong), segment, recordedSpeed: 1, steps: STEPS, beatPeriod: 0.5 })
  assert.ok((off?.score ?? 100) < (same?.score ?? 0) - 25, `off ${off?.score}`)
})

test("being late is a timing note, not a wrecked score", () => {
  const ref = synthTrack(ROUTINE)
  const late = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { delay: 0.25, seed: 5 }), segment, recordedSpeed: 1, steps: STEPS, beatPeriod: 0.5 })
  assert.ok(late)
  if (!late) return
  assert.ok(late.score >= 80, `late score ${late.score}`)
  assert.equal(late.timingUnit, "beats")
  assert.ok(late.timing > 0.3 && late.timing < 0.75, `timing ${late.timing}`)
})

test("a take danced as a mirror image is detected and scored fairly", () => {
  const ref = synthTrack(ROUTINE)
  const m = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { mirror: true }), segment, recordedSpeed: 1, steps: STEPS })
  assert.ok(m)
  assert.equal(m?.mirrored, true)
  assert.ok((m?.score ?? 0) >= 88, `mirror ${m?.score}`)
  assert.equal(m?.limbs.names[0], "rightArm", "limbs are named as the user's own in a mirror")
})

test("half-speed takes line up with the reference", () => {
  const ref = synthTrack(ROUTINE)
  const slow = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { bpm: BPM / 2 }), segment, recordedSpeed: 0.5, steps: STEPS })
  assert.ok((slow?.score ?? 0) >= 85, `slow ${slow?.score}`)
})

test("out of frame gives a hint instead of a low score", () => {
  const ref = synthTrack(ROUTINE)
  const r = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { hide: [15, 16, 17, 18] }), segment, recordedSpeed: 1, steps: STEPS })
  assert.ok(r)
  assert.ok((r?.score ?? 0) >= 85, `score ${r?.score}`)
  assert.match(r?.reason ?? "", /frame/)
})

test("soft moves get an energy note", () => {
  const ref = synthTrack(ROUTINE)
  const r = scoreTake({ reference: ref, take: synthTrack(ROUTINE, { energy: 0.35 }), segment, recordedSpeed: 1, steps: STEPS })
  assert.ok(r)
  assert.ok((r?.energy ?? 1) < 0.7, `energy ${r?.energy}`)
})

test("limb colours and ranking", () => {
  const ref = synthTrack(ROUTINE)
  const r = scoreTake({ reference: ref, take: synthTrack(ROUTINE), segment, recordedSpeed: 1, steps: STEPS })
  assert.ok(r)
  if (!r) return
  const at = limbBandsAt(r.limbs, 5)
  assert.equal(at?.leftArm, 2)
  assert.deepEqual(rankTakes([{ id: "a", score: 60 }, { id: "b", score: 80 }, { id: "c", score: null }]), ["b", "a"])
  assert.deepEqual(steadyBands([90, 90, 40, 90, 40, 40, 40], 2), [2, 2, 2, 2, 2, 0, 0])
})

test("bone directions ignore size and position", () => {
  const a = cleanTrack(synthTrack(ROUTINE), VISION_19)
  const d = boneDirections(a)
  const len = Math.hypot(d.data[4], d.data[5])
  assert.ok(Math.abs(len - 1) < 1e-4)
})

test("a steady routine keeps one 8-count per step; a busy one is split into 4-counts", () => {
  const steady: Routine = [
    { move: "armsUp", beats: 8 },
    { move: "kick", beats: 8 },
    { move: "punch", beats: 8 },
  ]
  const len = routineLength(steady, BPM) + 0.5
  const r = analyzeSteps({ track: synthTrack(steady), duration: len, music: synthBeats(steady, BPM) })
  assert.ok(r.ok)
  if (!r.ok) return
  for (const s of moveStarts(steady, BPM).slice(1)) {
    assert.ok(Math.abs(nearest(r.boundaries, s) - s) <= 0.26, `no cut near ${s}: ${r.boundaries.join(", ")}`)
  }
  // No cut in the middle of an 8-count when the move doesn't change there.
  assert.ok(r.boundaries.length <= 3, `too many cuts: ${r.boundaries.join(", ")}`)
  const busy = analyzeSteps({ track: synthTrack(ROUTINE), duration: DURATION, music: synthBeats(ROUTINE, BPM) })
  assert.ok(busy.ok && busy.boundaries.length >= STARTS.length - 1)
})
