import assert from "node:assert/strict"
import { test } from "node:test"

import type { PurchasesPackage } from "react-native-purchases"

import { filterPackagesForMode, isOneTimePackage, packageLabel } from "./packages"

function pkg(packageType: string, productCategory: string): PurchasesPackage {
  return {
    identifier: `$rc_${packageType.toLowerCase()}`,
    packageType,
    product: { productCategory, title: packageType, priceString: "$1" },
  } as unknown as PurchasesPackage
}

const weekly = pkg("WEEKLY", "SUBSCRIPTION")
const annual = pkg("ANNUAL", "SUBSCRIPTION")
const lifetime = pkg("LIFETIME", "NON_SUBSCRIPTION")
const unlock = pkg("CUSTOM", "NON_SUBSCRIPTION")
const all = [lifetime, annual, unlock, weekly]

test("subscription mode keeps only renewing plans, shortest first", () => {
  assert.deepEqual(filterPackagesForMode(all, "subscription"), [weekly, annual])
})

test("one_time mode keeps lifetime and other non-subscription unlocks", () => {
  assert.deepEqual(filterPackagesForMode(all, "one_time"), [lifetime, unlock])
})

test("both mode keeps everything with lifetime after the plans", () => {
  assert.deepEqual(filterPackagesForMode(all, "both"), [weekly, annual, lifetime, unlock])
})

test("isOneTimePackage and labels", () => {
  assert.equal(isOneTimePackage(lifetime), true)
  assert.equal(isOneTimePackage(weekly), false)
  assert.equal(packageLabel(annual), "Yearly")
})
