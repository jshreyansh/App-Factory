import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { Platform } from "react-native"

import { loadAdsModule, loadTrackingModule } from "./native"
import { freshInterstitialState, hasAnyRealUnit, type InterstitialState } from "./policy"
import type { AdsConfig } from "./types"

export type AdsStatus = "off" | "starting" | "ready" | "failed"

interface AdsContextValue {
  config: AdsConfig
  status: AdsStatus
  /** True when ads may load right now: switched on, not ad-free, consent allows, SDK started. */
  adsOn: boolean
  /** True when the user must be able to change their ad privacy choices (EEA, UK and some US states). */
  privacyOptionsRequired: boolean
  openPrivacyOptions: () => Promise<void>
  /** Shared across every interstitial in the app, so the caps hold app-wide. */
  interstitialState: React.MutableRefObject<InterstitialState>
}

const AdsContext = createContext<AdsContextValue | null>(null)

interface AdsProviderProps {
  config: AdsConfig
  /** True for people who should never see ads, for example Pro subscribers. */
  adsFree?: boolean
  children: ReactNode
}

/**
 * Starts Google ads once, in Google's required order: consent form (UMP) where the law needs one,
 * then the iOS tracking prompt if the app asks for it, then the SDK. Does nothing while
 * `config.enabled` is false, for ad-free users, on web, or in a build without the native SDK.
 */
export function AdsProvider({ config, adsFree = false, children }: AdsProviderProps) {
  const [status, setStatus] = useState<AdsStatus>("off")
  const [canRequestAds, setCanRequestAds] = useState(false)
  const [privacyOptionsRequired, setPrivacyOptionsRequired] = useState(false)
  const interstitialState = useRef<InterstitialState>(freshInterstitialState())
  const started = useRef(false)

  const report = useCallback(
    (error: unknown, where: string) => {
      try {
        config.onError?.(error, where)
      } catch {
        // Reporting must never break the app.
      }
    },
    [config],
  )

  const wanted = config.enabled && !adsFree && (__DEV__ || hasAnyRealUnit(config, Platform.OS))

  useEffect(() => {
    if (!wanted || started.current) return
    const mod = loadAdsModule()
    if (!mod) return
    started.current = true
    setStatus("starting")
    let cancelled = false

    ;(async () => {
      // 1. Consent. Google requires a certified consent form for the EEA, UK and Switzerland.
      let consent: { canRequestAds: boolean; privacyOptionsRequirementStatus?: string } = {
        canRequestAds: false,
      }
      try {
        const debugGeography =
          __DEV__ && config.debug?.consentGeography
            ? mod.AdsConsentDebugGeography[config.debug.consentGeography]
            : undefined
        consent = await mod.AdsConsent.gatherConsent({
          debugGeography,
          testDeviceIdentifiers: __DEV__ ? config.debug?.testDeviceIds : undefined,
        })
      } catch (error) {
        report(error, "consent")
        // A failed form still leaves any earlier answer in place.
        try {
          consent = await mod.AdsConsent.getConsentInfo()
        } catch (inner) {
          report(inner, "consent_info")
        }
      }
      if (cancelled) return
      setPrivacyOptionsRequired(
        consent.privacyOptionsRequirementStatus ===
          mod.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
      )
      config.onEvent?.("ads_consent_done", { can_request_ads: consent.canRequestAds })
      if (!consent.canRequestAds) {
        setStatus("ready")
        return
      }

      // 2. iOS tracking prompt, only if this app asks for it and nobody has answered it yet.
      if (Platform.OS === "ios" && config.requestTracking) {
        const att = loadTrackingModule()
        try {
          const current = await att?.getTrackingPermissionsAsync()
          if (att && current?.status === "undetermined" && current.canAskAgain) {
            const answer = await att.requestTrackingPermissionsAsync()
            config.onEvent?.("ads_tracking_answer", { granted: answer.granted })
          }
        } catch (error) {
          report(error, "tracking")
        }
      }

      // 3. Start the SDK.
      try {
        await mod.default().setRequestConfiguration({
          maxAdContentRating: mod.MaxAdContentRating[config.maxAdContentRating ?? "G"],
          tagForChildDirectedTreatment: false,
          tagForUnderAgeOfConsent: false,
          testDeviceIdentifiers: __DEV__ ? config.debug?.testDeviceIds : undefined,
        })
        await mod.default().initialize()
        if (cancelled) return
        setCanRequestAds(true)
        setStatus("ready")
      } catch (error) {
        report(error, "initialize")
        if (!cancelled) setStatus("failed")
      }
    })()

    return () => {
      cancelled = true
      started.current = false
    }
  }, [wanted, config, report])

  const openPrivacyOptions = useCallback(async () => {
    const mod = loadAdsModule()
    if (!mod) return
    try {
      const info = await mod.AdsConsent.showPrivacyOptionsForm()
      setCanRequestAds(info.canRequestAds)
    } catch (error) {
      report(error, "privacy_options")
    }
  }, [report])

  const value = useMemo<AdsContextValue>(
    () => ({
      config,
      status,
      adsOn: wanted && status === "ready" && canRequestAds,
      privacyOptionsRequired,
      openPrivacyOptions,
      interstitialState,
    }),
    [config, status, wanted, canRequestAds, privacyOptionsRequired, openPrivacyOptions],
  )

  return <AdsContext.Provider value={value}>{children}</AdsContext.Provider>
}

export function useAdsContext(): AdsContextValue | null {
  return useContext(AdsContext)
}

/** Ads state for a screen: whether ads are on, and the privacy choices link for Settings. */
export function useAds() {
  const ctx = useAdsContext()
  return {
    adsOn: ctx?.adsOn ?? false,
    status: ctx?.status ?? ("off" as AdsStatus),
    /** Show a "Privacy choices" row in Settings when this is true; Google requires it. */
    privacyOptionsRequired: ctx?.privacyOptionsRequired ?? false,
    openPrivacyOptions: ctx?.openPrivacyOptions ?? (async () => {}),
  }
}
