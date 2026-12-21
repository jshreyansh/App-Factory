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

/** Funnel events the built-in paywall reports through `PaywallConfig.onEvent`. */
export type PaywallEventName =
  | "paywall_viewed"
  | "paywall_plan_selected"
  | "purchase_started"
  | "purchase_completed"
  | "purchase_cancelled"
  | "purchase_failed"
  | "restore_tapped"
  | "restore_done"
  | "paywall_closed"

/** Plain values only, so they can go straight to analytics. */
export type PaywallEventProps = Record<string, string | number | boolean | null | undefined>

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
  /**
   * Called for each step of the paywall funnel (viewed, plan picked, purchase started,
   * completed, cancelled or failed, restore, closed), with the plan and where the paywall
   * opened from. Send it to analytics here.
   */
  onEvent?: (event: PaywallEventName, props: PaywallEventProps) => void
}
