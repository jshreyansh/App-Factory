import assert from "node:assert/strict"
import { test } from "node:test"

import { LiveMatcher } from "./dance/liveMatch"
import { synthTrack, type Routine } from "./testing/synthetic"

const ROUTINE: Routine = [
  { move: "armsUp", beats: 4 },
  { move: "kick", beats: 4 },
  { move: "punch", beats: 4 },
  { move: "armsOut", beats: 4 },
]

function run(live: ReturnType<typeof synthTrack>, ref: ReturnType<typeof synthTrack>) {
  const m = new LiveMatcher()
  const tally: Record<string, number[]> = {}
  for (let i = 0; i < Math.min(ref.frames.length, live.frames.length); i++) {
    const bands = m.push(
      { points: ref.frames[i], aspect: 1 },
      { points: live.frames[i], aspect: 1 },
    )
    if (i < 15) continue
    for (const [k, v] of Object.entries(bands)) (tally[k] ??= []).push(v)
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)
  return { m, mean, tally }
}

test("live colours: the same dance stays green", () => {
  const ref = synthTrack(ROUTINE, { fps: 15 })
  const { mean, tally } = run(synthTrack(ROUTINE, { fps: 15, noise: 0.004, seed: 3 }), ref)
  for (const limb of ["leftArm", "rightArm", "leftLeg", "rightLeg"]) assert.ok(mean(tally[limb]) > 1.8, `${limb} ${mean(tally[limb])}`)
})

test("live colours: a different dance turns arms amber or red", () => {
  const ref = synthTrack(ROUTINE, { fps: 15 })
  const other: Routine = [
    { move: "punch", beats: 4 },
    { move: "armsOut", beats: 4 },
    { move: "armsUp", beats: 4 },
    { move: "kick", beats: 4 },
  ]
  const { mean, tally } = run(synthTrack(other, { fps: 15 }), ref)
  assert.ok(mean(tally.leftArm) < 1.6, `left arm ${mean(tally.leftArm)}`)
})

test("live colours: a mirror image is spotted and limbs keep the dancer's own names", () => {
  const ref = synthTrack(ROUTINE, { fps: 15 })
  const { m, mean, tally } = run(synthTrack(ROUTINE, { fps: 15, mirror: true }), ref)
  assert.equal(m.mirrored, true)
  assert.ok(mean(tally.leftArm) > 1.8 && mean(tally.rightArm) > 1.8)
})

test("live colours: a missing body gives no colours", () => {
  const ref = synthTrack(ROUTINE, { fps: 15 })
  const m = new LiveMatcher()
  assert.deepEqual(m.push({ points: ref.frames[0], aspect: 1 }, { points: [], aspect: 1 }), {})
})
