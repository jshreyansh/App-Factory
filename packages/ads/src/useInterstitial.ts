import { useCallback, useEffect, useRef } from "react"
import { Platform } from "react-native"

import { useAdsContext } from "./AdsProvider"
import { loadAdsModule } from "./native"
import { markShown, onNaturalBreak, resolveUnitId } from "./policy"

type Interstitial = ReturnType<
  NonNullable<ReturnType<typeof loadAdsModule>>["InterstitialAd"]["createForAdRequest"]
>

/**
 * A full-screen ad for natural breaks, such as right after an export finishes. Preloads while ads are
 * on. `atNaturalBreak()` shows one only when the app-wide caps allow it, and resolves once the ad is
 * closed (or at once when none shows), so the caller can carry on, for example to the share sheet.
 */
export function useInterstitial(placement: string) {
  const ctx = useAdsContext()
  const adsOn = ctx?.adsOn ?? false
  const adRef = useRef<Interstitial | null>(null)
  const loadedRef = useRef(false)

  useEffect(() => {
    if (!adsOn || !ctx) return
    const mod = loadAdsModule()
    const unitId = resolveUnitId(ctx.config, "interstitial", Platform.OS, __DEV__)
    if (!mod || !unitId) return
    let ad: Interstitial
    try {
      ad = mod.InterstitialAd.createForAdRequest(unitId)
    } catch (error) {
      ctx.config.onError?.(error, "interstitial_create")
      return
    }
    adRef.current = ad
    const offLoaded = ad.addAdEventListener(mod.AdEventType.LOADED, () => {
      loadedRef.current = true
    })
    const offError = ad.addAdEventListener(mod.AdEventType.ERROR, (error) => {
      loadedRef.current = false
      ctx.config.onEvent?.("ad_failed", {
        format: "interstitial",
        placement,
        code: String(error?.code ?? ""),
      })
    })
    const offClosed = ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
      loadedRef.current = false
      try {
        ad.load() // get the next one ready
      } catch {
        // ignore
      }
    })
    try {
      ad.load()
    } catch (error) {
      ctx.config.onError?.(error, "interstitial_load")
    }
    return () => {
      offLoaded()
      offError()
      offClosed()
      try {
        ad.removeAllListeners()
      } catch {
        // ignore
      }
      adRef.current = null
      loadedRef.current = false
    }
  }, [adsOn, ctx, placement])

  const atNaturalBreak = useCallback(async (): Promise<void> => {
    if (!ctx || !adsOn) return
    const decision = onNaturalBreak(
      ctx.interstitialState.current,
      Date.now(),
      ctx.config.interstitial,
    )
    ctx.interstitialState.current = decision.next
    const ad = adRef.current
    const mod = loadAdsModule()
    if (!decision.show || !ad || !loadedRef.current || !mod) return
    await new Promise<void>((resolve) => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        offClosed()
        offError()
        resolve()
      }
      const offClosed = ad.addAdEventListener(mod.AdEventType.CLOSED, finish)
      const offError = ad.addAdEventListener(mod.AdEventType.ERROR, finish)
      // show() can throw at once (not loaded, already shown), so run it inside the promise chain.
      Promise.resolve()
        .then(() => ad.show())
        .then(() => {
          ctx.interstitialState.current = markShown(ctx.interstitialState.current, Date.now())
          ctx.config.onEvent?.("ad_shown", { format: "interstitial", placement })
        })
        .catch((error: unknown) => {
          ctx.config.onError?.(error, "interstitial_show")
          finish()
        })
    })
  }, [ctx, adsOn, placement])

  return { atNaturalBreak }
}
