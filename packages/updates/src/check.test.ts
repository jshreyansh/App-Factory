import assert from "node:assert/strict"
import { test } from "node:test"

import { checkAndDownload, isCheckDue, withTimeout, type UpdatesApi } from "./check"

const fast = { checkTimeoutMs: 50, fetchTimeoutMs: 50, retries: 2, retryDelayMs: 1 }

function fakeApi(over: Partial<UpdatesApi> & { fetchFailures?: number } = {}) {
  let fetches = 0
  const api: UpdatesApi & { fetches: () => number } = {
    isEnabled: true,
    checkForUpdateAsync: async () => ({ isAvailable: true }),
    fetchUpdateAsync: async () => {
      fetches++
      if (fetches <= (over.fetchFailures ?? 0)) throw new Error("network")
      return { isNew: true }
    },
    ...over,
    fetches: () => fetches,
  }
  return api
}

test("does nothing when updates are off (dev builds, web)", async () => {
  assert.equal(await checkAndDownload(fakeApi({ isEnabled: false }), fast), "disabled")
})

test("reports none when the server has nothing newer", async () => {
  const api = fakeApi({ checkForUpdateAsync: async () => ({ isAvailable: false }) })
  assert.equal(await checkAndDownload(api, fast), "none")
  assert.equal(api.fetches(), 0)
})

test("downloads a newer update and reports it ready", async () => {
  assert.equal(await checkAndDownload(fakeApi(), fast), "ready")
})

test("treats a roll back to the built-in version as an update", async () => {
  const api = fakeApi({
    checkForUpdateAsync: async () => ({ isAvailable: false, isRollBackToEmbedded: true }),
    fetchUpdateAsync: async () => ({ isNew: false, isRollBackToEmbedded: true }),
  })
  assert.equal(await checkAndDownload(api, fast), "ready")
})

test("retries a failed download", async () => {
  const api = fakeApi({ fetchFailures: 2 })
  assert.equal(await checkAndDownload(api, fast), "ready")
  assert.equal(api.fetches(), 3)
})

test("gives up after the retries", async () => {
  const api = fakeApi({ fetchFailures: 5 })
  assert.equal(await checkAndDownload(api, fast), "failed")
  assert.equal(api.fetches(), 3)
})

test("a slow server counts as a failed check, not a crash", async () => {
  const api = fakeApi({ checkForUpdateAsync: () => new Promise(() => {}) })
  assert.equal(await checkAndDownload(api, fast), "failed")
})

test("withTimeout passes a quick answer through", async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 50), 7)
})

test("checks again only after the interval", () => {
  assert.equal(isCheckDue(null, 1000, 500), true)
  assert.equal(isCheckDue(800, 1000, 500), false)
  assert.equal(isCheckDue(400, 1000, 500), true)
})
