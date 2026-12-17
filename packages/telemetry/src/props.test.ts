import assert from "node:assert/strict"
import { test } from "node:test"

import { cleanProps, hasKey } from "./props"

test("cleanProps drops undefined and trims long strings", () => {
  const long = "a".repeat(200)
  assert.deepEqual(cleanProps({ a: 1, b: undefined, c: null, d: long }), {
    a: 1,
    c: null,
    d: "a".repeat(120),
  })
})

test("hasKey treats empty values and placeholders as missing", () => {
  assert.equal(hasKey(undefined), false)
  assert.equal(hasKey("  "), false)
  assert.equal(hasKey("phc_xxxxxxxxxxxx"), false)
  assert.equal(hasKey("https://YOUR-KEY@sentry.io/1"), false)
  assert.equal(hasKey("phc_9fA2kq"), true)
})
