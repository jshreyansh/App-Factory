import { useState } from "react"
import { Platform, StyleSheet, View, type ViewStyle } from "react-native"

import { useAdsContext } from "./AdsProvider"
import { loadAdsModule } from "./native"
import { resolveUnitId } from "./policy"

interface AdBannerProps {
  /** Short name of the screen, sent with ad events (for example "home"). */
  placement: string
  style?: ViewStyle
}

/**
 * An anchored adaptive banner, full width. Renders nothing while ads are off, and collapses if no ad
 * fills, so layouts never keep an empty box. Put it at the bottom of browse screens only: never in an
 * editor, a camera view or over content people are working on.
 */
export function AdBanner({ placement, style }: AdBannerProps) {
  const ctx = useAdsContext()
  const [failed, setFailed] = useState(false)
  if (!ctx?.adsOn || failed) return null
  const mod = loadAdsModule()
  const unitId = resolveUnitId(ctx.config, "banner", Platform.OS, __DEV__)
  if (!mod || !unitId) return null
  const { BannerAd, BannerAdSize } = mod
  return (
    <View style={[styles.wrap, style]}>
      <BannerAd
        unitId={unitId}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdLoaded={() => ctx.config.onEvent?.("ad_shown", { format: "banner", placement })}
        onAdFailedToLoad={(error) => {
          setFailed(true)
          ctx.config.onEvent?.("ad_failed", {
            format: "banner",
            placement,
            code: String(error?.code ?? ""),
          })
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", width: "100%" },
})
