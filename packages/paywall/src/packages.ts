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
