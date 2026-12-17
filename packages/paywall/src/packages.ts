import type { PurchasesPackage } from "react-native-purchases"

import type { PurchaseMode } from "./types"

/** A package the user buys once (non-consumable or "lifetime"). */
// RevenueCat's enums are string enums; compare their string values so this file has no
// runtime import of the native SDK (which keeps it unit-testable in plain Node).
const typeOf = (pkg: PurchasesPackage): string => pkg.packageType as string

export function isOneTimePackage(pkg: PurchasesPackage): boolean {
  return (
    typeOf(pkg) === "LIFETIME" ||
    (pkg.product.productCategory as string | null) === "NON_SUBSCRIPTION"
  )
}

/** A package that renews (weekly, monthly, yearly and so on). */
export function isSubscriptionPackage(pkg: PurchasesPackage): boolean {
  return !isOneTimePackage(pkg)
}

const ORDER: Record<string, number> = {
  WEEKLY: 0,
  MONTHLY: 1,
  TWO_MONTH: 2,
  THREE_MONTH: 3,
  SIX_MONTH: 4,
  ANNUAL: 5,
  LIFETIME: 6,
  CUSTOM: 7,
  UNKNOWN: 8,
}

/** Keeps only the packages that fit the app's purchase mode, shortest plan first, lifetime last. */
export function filterPackagesForMode(
  packages: PurchasesPackage[],
  mode: PurchaseMode,
): PurchasesPackage[] {
  const kept = packages.filter((pkg) => {
    if (mode === "both") return true
    if (mode === "one_time") return isOneTimePackage(pkg)
    return isSubscriptionPackage(pkg)
  })
  return [...kept].sort((a, b) => (ORDER[typeOf(a)] ?? 99) - (ORDER[typeOf(b)] ?? 99))
}

/** A short label like "Weekly", "Yearly" or "Lifetime" for a package. */
export function packageLabel(pkg: PurchasesPackage): string {
  switch (typeOf(pkg)) {
    case "WEEKLY":
      return "Weekly"
    case "MONTHLY":
      return "Monthly"
    case "TWO_MONTH":
      return "2 months"
    case "THREE_MONTH":
      return "3 months"
    case "SIX_MONTH":
      return "6 months"
    case "ANNUAL":
      return "Yearly"
    case "LIFETIME":
      return "Lifetime"
    default:
      return pkg.product.title
  }
}

const UNIT: Record<string, string> = {
  DAY: "day",
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
}

/**
 * Spells out a free trial, e.g. "3-day free trial, then $29.99 a year", so the price after the
 * trial is never a surprise. Returns null when the package has no free trial.
 */
export function freeTrialLabel(pkg: PurchasesPackage): string | null {
  const intro = pkg.product.introPrice
  if (!intro || intro.price !== 0) return null
  const unit = UNIT[intro.periodUnit] ?? intro.periodUnit.toLowerCase()
  const length = intro.periodNumberOfUnits * Math.max(intro.cycles, 1)
  const renews: Record<string, string> = {
    WEEKLY: " a week",
    MONTHLY: " a month",
    ANNUAL: " a year",
  }
  return `${length}-${unit} free trial, then ${pkg.product.priceString}${renews[typeOf(pkg)] ?? ""}`
}

const WEEKS: Record<string, number> = {
  WEEKLY: 1,
  MONTHLY: 52 / 12,
  TWO_MONTH: 52 / 6,
  THREE_MONTH: 13,
  SIX_MONTH: 26,
  ANNUAL: 52,
}

/**
 * How much cheaper `pkg` is per week than the shortest plan in `all`, as a whole percent,
 * e.g. 88 for a yearly plan against a weekly one. Null when there's nothing to compare.
 */
export function savingsPercent(pkg: PurchasesPackage, all: PurchasesPackage[]): number | null {
  const weeks = WEEKS[typeOf(pkg)]
  const subs = all.filter((p) => WEEKS[typeOf(p)] !== undefined)
  const shortest = subs.sort((a, b) => WEEKS[typeOf(a)] - WEEKS[typeOf(b)])[0]
  if (!weeks || !shortest || shortest === pkg) return null
  const base = shortest.product.price / WEEKS[typeOf(shortest)]
  const mine = pkg.product.price / weeks
  if (!(base > 0) || mine >= base) return null
  return Math.round((1 - mine / base) * 100)
}

/** Best plan to show first and pre-select: yearly if there is one, else the first. */
export function featuredPackage(all: PurchasesPackage[]): PurchasesPackage | null {
  return all.find((p) => typeOf(p) === "ANNUAL") ?? all[0] ?? null
}
