/**
 * How an app charges.
 * - "subscription": weekly / monthly / yearly plans
 * - "one_time": a single purchase that unlocks the app for good (a non-consumable or "lifetime" product)
 * - "both": show plans and the lifetime unlock side by side
 */
export type PurchaseMode = "subscription" | "one_time" | "both"

/**
 * Which paywall the app shows.
 * - "revenuecat": the paywall you design in the RevenueCat dashboard (no app release needed to change it)
 * - "custom": the built-in <Paywall /> screen from this package, filtered by `mode`
 */
export type PaywallPresentation = "revenuecat" | "custom"

export interface PaywallConfig {
  /** RevenueCat public SDK keys (Project settings > API keys). Safe to ship in the app. */
  apiKeys: { ios?: string; android?: string }
  mode: PurchaseMode
  /** The RevenueCat entitlement that means "this user has paid", e.g. "pro". */
  entitlementId: string
  /** Offering to show. Leave empty to use the offering marked "current" in RevenueCat. */
  offeringId?: string
  presentation?: PaywallPresentation
  /** Turn on RevenueCat debug logs. */
  debugLogs?: boolean
  /**
   * Development only: treat the entitlement as active so you can build paid features
   * before RevenueCat is set up. Ignored in release builds.
   */
  devUnlock?: boolean
  /**
   * Called with every RevenueCat error, with where it happened ("offerings", "purchase", ...).
   * Send it to crash reports here. People never see these raw messages.
   */
  onError?: (error: unknown, where: string) => void
}
