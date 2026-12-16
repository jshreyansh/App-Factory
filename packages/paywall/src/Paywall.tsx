import { useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native"
import type { PurchasesPackage } from "react-native-purchases"

import { freeTrialLabel, isOneTimePackage, packageLabel } from "./packages"
import { usePaywall } from "./PaywallProvider"

export interface PaywallProps {
  title: string
  subtitle?: string
  /** Short lines shown with a check mark, e.g. "Unlimited templates". */
  features?: string[]
  /** Apple requires links to your Terms of Use (EULA) and Privacy Policy on subscription paywalls. */
  termsUrl: string
  privacyUrl: string
  accentColor?: string
  style?: ViewStyle
  onClose?: () => void
  /** Called after a purchase or restore that unlocked the entitlement. */
  onUnlocked?: () => void
}

/**
 * A plain, code-built paywall. It lists the offering's packages that match the app's
 * purchase mode. Restyle it per app, or use presentation "revenuecat" to design the paywall
 * in the RevenueCat dashboard instead.
 */
export function Paywall({
  title,
  subtitle,
  features = [],
  termsUrl,
  privacyUrl,
  accentColor = "#111111",
  style,
  onClose,
  onUnlocked,
}: PaywallProps) {
  const { ready, configured, packages, purchase, restore, hasEntitlement, error } = usePaywall()
  const [selected, setSelected] = useState<PurchasesPackage | null>(null)
  const [busy, setBusy] = useState(false)
  const chosen = selected ?? packages[0] ?? null

  async function onBuy() {
    if (!chosen) return
    setBusy(true)
    const result = await purchase(chosen)
    setBusy(false)
    if (result === "purchased" && hasEntitlement()) onUnlocked?.()
    if (result === "error") Alert.alert("Purchase failed", "Please try again in a moment.")
  }

  async function onRestore() {
    setBusy(true)
    const unlocked = await restore()
    setBusy(false)
    if (unlocked) onUnlocked?.()
    else Alert.alert("Nothing to restore", "We couldn't find an earlier purchase on this account.")
  }

  return (
    <ScrollView style={style} contentContainerStyle={styles.container}>
      {onClose ? (
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.close} hitSlop={12}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      ) : null}

      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      {features.map((feature) => (
        <Text key={feature} style={styles.feature}>
          ✓ {feature}
        </Text>
      ))}

      <View style={styles.packages}>
        {!ready ? <ActivityIndicator /> : null}
        {ready && !configured ? (
          <Text style={styles.notice}>Payments aren't set up in this build yet.</Text>
        ) : null}
        {ready && configured && packages.length === 0 ? (
          <Text style={styles.notice}>{error ?? "No products are available right now."}</Text>
        ) : null}
        {packages.map((pkg) => {
          const isChosen = chosen?.identifier === pkg.identifier
          return (
            <Pressable
              key={pkg.identifier}
              accessibilityRole="radio"
              accessibilityState={{ selected: isChosen }}
              onPress={() => setSelected(pkg)}
              style={[styles.package, isChosen && { borderColor: accentColor, borderWidth: 2 }]}
            >
              <View>
                <Text style={styles.packageLabel}>{packageLabel(pkg)}</Text>
                {freeTrialLabel(pkg) ? <Text style={styles.trial}>{freeTrialLabel(pkg)}</Text> : null}
              </View>
              <Text style={styles.packagePrice}>
                {pkg.product.priceString}
                {isOneTimePackage(pkg) ? " once" : ""}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={!chosen || busy}
        onPress={onBuy}
        style={[styles.buy, { backgroundColor: accentColor }, (!chosen || busy) && styles.disabled]}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buyText}>
            {chosen && isOneTimePackage(chosen) ? "Unlock forever" : "Continue"}
          </Text>
        )}
      </Pressable>

      {chosen && !isOneTimePackage(chosen) ? (
        <Text style={styles.small}>
          {freeTrialLabel(chosen) ? `${freeTrialLabel(chosen)}. ` : ""}
          Renews automatically until you cancel. Cancel anytime in your App Store settings.
        </Text>
      ) : null}

      <View style={styles.links}>
        <Pressable onPress={onRestore} disabled={busy || !configured}>
          <Text style={styles.link}>Restore purchases</Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL(termsUrl)}>
          <Text style={styles.link}>Terms</Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL(privacyUrl)}>
          <Text style={styles.link}>Privacy</Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { padding: 24, paddingTop: 48, gap: 12 },
  close: { alignSelf: "flex-end" },
  closeText: { fontSize: 16, opacity: 0.6 },
  title: { fontSize: 28, fontWeight: "700" },
  subtitle: { fontSize: 16, opacity: 0.7 },
  feature: { fontSize: 16 },
  packages: { gap: 10, marginVertical: 12 },
  package: {
    borderWidth: 1,
    borderColor: "#d0d0d0",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  packageLabel: { fontSize: 16, fontWeight: "600" },
  packagePrice: { fontSize: 16 },
  trial: { fontSize: 13, opacity: 0.7, marginTop: 2 },
  notice: { fontSize: 14, opacity: 0.7, textAlign: "center" },
  buy: { borderRadius: 12, padding: 16, alignItems: "center" },
  buyText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  small: { fontSize: 12, opacity: 0.6, textAlign: "center" },
  links: { flexDirection: "row", justifyContent: "center", gap: 20, marginTop: 8 },
  link: { fontSize: 13, textDecorationLine: "underline", opacity: 0.7 },
})
