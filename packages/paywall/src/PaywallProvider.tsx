import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Platform } from "react-native"
import Purchases, {
  CustomerInfo,
  LOG_LEVEL,
  PurchasesOffering,
  PurchasesPackage,
} from "react-native-purchases"
import RevenueCatUI, { PAYWALL_RESULT } from "react-native-purchases-ui"

import { filterPackagesForMode } from "./packages"
import type { PaywallConfig, PaywallEventName, PaywallEventProps } from "./types"

export type PurchaseResult = "purchased" | "cancelled" | "error"

export interface PaywallContextValue {
  config: PaywallConfig
  /** True once we've tried to load the customer and offering (even if keys are missing). */
  ready: boolean
  /** False when no RevenueCat key is set for this platform. Purchases are disabled. */
  configured: boolean
  customerInfo: CustomerInfo | null
  offering: PurchasesOffering | null
  /** Packages in the offering that match `config.mode`. */
  packages: PurchasesPackage[]
  /** The last error from RevenueCat, if any. For logs only: show people a plain message instead. */
  error: string | null
  /** True while plans are loading again after `refresh()`. */
  refreshing: boolean
  hasEntitlement: (entitlementId?: string) => boolean
  purchase: (pkg: PurchasesPackage) => Promise<PurchaseResult>
  restore: () => Promise<boolean>
  /** Shows the RevenueCat dashboard paywall. Resolves true if the user bought or restored. */
  presentPaywall: () => Promise<boolean>
  /** Same as presentPaywall, but skips it (and resolves true) when the user already has access. */
  presentPaywallIfNeeded: () => Promise<boolean>
  /** Ties purchases to your own user id (the Supabase user id), so they follow the user across devices. */
  identify: (appUserId: string) => Promise<void>
  /** Call on sign-out so the next user starts as a fresh anonymous customer. */
  reset: () => Promise<void>
  refresh: () => Promise<void>
  /** Sends one funnel event to `config.onEvent`. Never throws. */
  trackEvent: (event: PaywallEventName, props?: PaywallEventProps) => void
}

const PaywallContext = createContext<PaywallContextValue | null>(null)

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function isUserCancelled(e: unknown): boolean {
  return (
    typeof e === "object" && e !== null && (e as { userCancelled?: boolean }).userCancelled === true
  )
}

export function PaywallProvider({
  config,
  children,
}: PropsWithChildren<{ config: PaywallConfig }>) {
  const [ready, setReady] = useState(false)
  const [configured, setConfigured] = useState(false)
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null)
  const [offering, setOffering] = useState<PurchasesOffering | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const configuredRef = useRef(false)
  const onErrorRef = useRef(config.onError)
  onErrorRef.current = config.onError
  const onEventRef = useRef(config.onEvent)
  onEventRef.current = config.onEvent

  const trackEvent = useCallback((event: PaywallEventName, props: PaywallEventProps = {}) => {
    try {
      onEventRef.current?.(event, props)
    } catch {
      // Analytics must never break purchases.
    }
  }, [])

  const report = useCallback((e: unknown, where: string) => {
    setError(message(e))
    try {
      onErrorRef.current?.(e, where)
    } catch {
      // Reporting must never break purchases.
    }
  }, [])

  const apiKey = Platform.OS === "ios" ? config.apiKeys.ios : config.apiKeys.android

  const loadOffering = useCallback(async () => {
    const offerings = await Purchases.getOfferings()
    const chosen = config.offeringId ? offerings.all[config.offeringId] : offerings.current
    setOffering(chosen ?? null)
    if (chosen) setError(null)
    else {
      report(
        new Error(
          config.offeringId
            ? `RevenueCat offering "${config.offeringId}" was not found.`
            : "No current offering is set in RevenueCat.",
        ),
        "offerings",
      )
    }
  }, [config.offeringId, report])

  const refresh = useCallback(async () => {
    if (!configuredRef.current) return
    setRefreshing(true)
    try {
      setCustomerInfo(await Purchases.getCustomerInfo())
      await loadOffering()
    } catch (e) {
      report(e, "offerings")
    } finally {
      setRefreshing(false)
    }
  }, [loadOffering, report])

  useEffect(() => {
    if (!apiKey) {
      console.warn(
        `[paywall] No RevenueCat key for ${Platform.OS}. Set EXPO_PUBLIC_REVENUECAT_${Platform.OS.toUpperCase()}_KEY in the app's .env. Purchases are off.`,
      )
      setReady(true)
      return
    }

    const listener = (info: CustomerInfo) => setCustomerInfo(info)
    let cancelled = false

    ;(async () => {
      try {
        if (config.debugLogs) Purchases.setLogLevel(LOG_LEVEL.DEBUG)
        if (!configuredRef.current) {
          Purchases.configure({ apiKey })
          configuredRef.current = true
        }
        Purchases.addCustomerInfoUpdateListener(listener)
        if (cancelled) return
        setConfigured(true)
        setCustomerInfo(await Purchases.getCustomerInfo())
        await loadOffering()
      } catch (e) {
        report(e, "setup")
      } finally {
        if (!cancelled) setReady(true)
      }
    })()

    return () => {
      cancelled = true
      Purchases.removeCustomerInfoUpdateListener(listener)
    }
  }, [apiKey, config.debugLogs, loadOffering, report])

  const hasEntitlement = useCallback(
    (entitlementId = config.entitlementId) => {
      if (__DEV__ && config.devUnlock) return true
      return Boolean(customerInfo?.entitlements.active[entitlementId])
    },
    [customerInfo, config.entitlementId, config.devUnlock],
  )

  const purchase = useCallback(
    async (pkg: PurchasesPackage): Promise<PurchaseResult> => {
      try {
        const { customerInfo: info } = await Purchases.purchasePackage(pkg)
        setCustomerInfo(info)
        return "purchased"
      } catch (e) {
        if (isUserCancelled(e)) return "cancelled"
        report(e, "purchase")
        return "error"
      }
    },
    [report],
  )

  const restore = useCallback(async () => {
    if (!configuredRef.current) return false
    try {
      const info = await Purchases.restorePurchases()
      setCustomerInfo(info)
      return Boolean(info.entitlements.active[config.entitlementId])
    } catch (e) {
      report(e, "restore")
      return false
    }
  }, [config.entitlementId, report])

  const presentPaywall = useCallback(async () => {
    if (!configuredRef.current) return false
    const result = await RevenueCatUI.presentPaywall({
      offering: offering ?? undefined,
      displayCloseButton: true,
    })
    await refresh()
    return result === PAYWALL_RESULT.PURCHASED || result === PAYWALL_RESULT.RESTORED
  }, [offering, refresh])

  const presentPaywallIfNeeded = useCallback(async () => {
    if (hasEntitlement()) return true
    if (!configuredRef.current) return false
    const result = await RevenueCatUI.presentPaywallIfNeeded({
      requiredEntitlementIdentifier: config.entitlementId,
      offering: offering ?? undefined,
      displayCloseButton: true,
    })
    await refresh()
    return (
      result === PAYWALL_RESULT.NOT_PRESENTED ||
      result === PAYWALL_RESULT.PURCHASED ||
      result === PAYWALL_RESULT.RESTORED
    )
  }, [config.entitlementId, hasEntitlement, offering, refresh])

  const identify = useCallback(
    async (appUserId: string) => {
      if (!configuredRef.current) return
      try {
        const { customerInfo: info } = await Purchases.logIn(appUserId)
        setCustomerInfo(info)
      } catch (e) {
        report(e, "identify")
      }
    },
    [report],
  )

  const reset = useCallback(async () => {
    if (!configuredRef.current) return
    try {
      if (await Purchases.isAnonymous()) return
      setCustomerInfo(await Purchases.logOut())
    } catch (e) {
      report(e, "reset")
    }
  }, [report])

  const value = useMemo<PaywallContextValue>(
    () => ({
      config,
      ready,
      configured,
      customerInfo,
      offering,
      packages: offering ? filterPackagesForMode(offering.availablePackages, config.mode) : [],
      error,
      refreshing,
      hasEntitlement,
      purchase,
      restore,
      presentPaywall,
      presentPaywallIfNeeded,
      identify,
      reset,
      refresh,
      trackEvent,
    }),
    [
      config,
      ready,
      configured,
      customerInfo,
      offering,
      error,
      refreshing,
      hasEntitlement,
      purchase,
      restore,
      presentPaywall,
      presentPaywallIfNeeded,
      identify,
      reset,
      refresh,
      trackEvent,
    ],
  )

  return <PaywallContext.Provider value={value}>{children}</PaywallContext.Provider>
}

export function usePaywall(): PaywallContextValue {
  const ctx = useContext(PaywallContext)
  if (!ctx) throw new Error("usePaywall must be used inside <PaywallProvider>")
  return ctx
}

/**
 * The one hook most screens need: is this feature unlocked?
 *
 *   const { isActive } = useEntitlement()
 */
export function useEntitlement(entitlementId?: string) {
  const { hasEntitlement, ready } = usePaywall()
  return { isActive: hasEntitlement(entitlementId), loading: !ready }
}

/**
 * Keeps RevenueCat's customer in step with your signed-in user.
 * Pass the Supabase user id (or null when signed out).
 */
export function usePurchasesUser(userId: string | null | undefined) {
  const { identify, reset, configured } = usePaywall()
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (!configured) return
    if (userId && userId !== last.current) {
      last.current = userId
      identify(userId)
    } else if (!userId && last.current) {
      last.current = null
      reset()
    }
  }, [userId, configured, identify, reset])
}
