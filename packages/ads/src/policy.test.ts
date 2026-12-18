import assert from "node:assert/strict"
import { test } from "node:test"

import {
  freshInterstitialState,
  hasAnyRealUnit,
  isRealUnitId,
  markShown,
  onNaturalBreak,
  resolveUnitId,
  TEST_UNIT_IDS,
} from "./policy"

const REAL = "ca-app-pub-1234567890123456/9876543210"

test("isRealUnitId accepts AdMob unit ids and rejects samples, app ids and junk", () => {
  assert.equal(isRealUnitId(REAL), true)
  assert.equal(isRealUnitId(` ${REAL} `), true)
  assert.equal(isRealUnitId(TEST_UNIT_IDS.ios.banner), false)
  assert.equal(isRealUnitId("ca-app-pub-1234567890123456~1234567890"), false) // an app id, not a unit
  assert.equal(isRealUnitId("ca-app-pub-xxxxxxxxxxxxxxxx/yyyyyyyyyy"), false)
  assert.equal(isRealUnitId(""), false)
  assert.equal(isRealUnitId(undefined), false)
})

test("development builds always use Google's test units", () => {
  const config = { units: { banner: { ios: REAL } } }
  assert.equal(resolveUnitId(config, "banner", "ios", true), TEST_UNIT_IDS.ios.banner)
  assert.equal(
    resolveUnitId(config, "interstitial", "android", true),
    TEST_UNIT_IDS.android.interstitial,
  )
})

test("release builds use the real unit or nothing", () => {
  const config = { units: { banner: { ios: REAL, android: TEST_UNIT_IDS.android.banner } } }
  assert.equal(resolveUnitId(config, "banner", "ios", false), REAL)
  assert.equal(resolveUnitId(config, "banner", "android", false), null)
  assert.equal(resolveUnitId(config, "interstitial", "ios", false), null)
  assert.equal(resolveUnitId(config, "banner", "web", false), null)
})

test("hasAnyRealUnit", () => {
  assert.equal(hasAnyRealUnit({ units: {} }, "ios"), false)
  assert.equal(
    hasAnyRealUnit({ units: { banner: { ios: TEST_UNIT_IDS.ios.banner } } }, "ios"),
    false,
  )
  assert.equal(hasAnyRealUnit({ units: { interstitial: { ios: REAL } } }, "ios"), true)
  assert.equal(hasAnyRealUnit({ units: { interstitial: { ios: REAL } } }, "android"), false)
})

test("the first natural break of a session is ad free by default", () => {
  const first = onNaturalBreak(freshInterstitialState(), 1_000)
  assert.equal(first.show, false)
  const second = onNaturalBreak(first.next, 2_000)
  assert.equal(second.show, true)
})

test("full-screen ads respect the gap and the per-session cap", () => {
  const caps = { minSecondsBetween: 60, maxPerSession: 2, skipFirst: 0 }
  let state = freshInterstitialState()
  let r = onNaturalBreak(state, 0, caps)
  assert.equal(r.show, true)
  state = markShown(r.next, 1)

  r = onNaturalBreak(state, 30_000, caps) // 30 s later: too soon
  assert.equal(r.show, false)
  state = r.next

  r = onNaturalBreak(state, 61_002, caps)
  assert.equal(r.show, true)
  state = markShown(r.next, 61_002)

  r = onNaturalBreak(state, 10 * 60_000, caps) // session cap of 2 reached
  assert.equal(r.show, false)
})

test("undefined caps fall back to defaults", () => {
  const r = onNaturalBreak(freshInterstitialState(), 0, { skipFirst: undefined })
  assert.equal(r.show, false) // default skipFirst is 1
})
