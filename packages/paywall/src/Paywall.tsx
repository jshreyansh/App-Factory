import { useEffect, useRef, useState, type ReactNode } from "react"
import { ActivityIndicator, Alert, Linking, Pressable, View } from "react-native"
import Animated from "react-native-reanimated"
import type { PurchasesPackage } from "react-native-purchases"
import {
  Badge,
  Button,
  Icon,
  IconButton,
  PressableScale,
  Screen,
  Text,
  cn,
  enterUp,
  haptics,
} from "@app-factory/ui"

import {
  featuredPackage,
  freeTrialLabel,
  isOneTimePackage,
  packageLabel,
  savingsPercent,
} from "./packages"
import { usePaywall } from "./PaywallProvider"

export interface PaywallProps {
  title: string
  subtitle?: string
  /** Short lines shown with a check mark, e.g. "Unlimited templates". */
  features?: string[]
  /** Apple requires links to your Terms of Use (EULA) and Privacy Policy on subscription paywalls. */
  termsUrl: string
  privacyUrl: string
  /** Art at the top, such as a strip of the app's best work. */
  hero?: ReactNode
  /**
   * Design review only: plans to show when payments aren't set up, so the layout can be seen.
   * They are labelled as samples and can't be bought.
   */
  previewPackages?: PurchasesPackage[]
  onClose?: () => void
  /** Called after a purchase or restore that unlocked the entitlement. */
  onUnlocked?: () => void
  /**
   * Where the paywall was opened from, such as "onboarding" or "export_locked". Sent with
   * every funnel event so you can see which moment sells.
   */
  source?: string
}

/** The plan facts sent with funnel events: product, period, price and whether it has a trial. */
function planProps(pkg: PurchasesPackage | null | undefined) {
  if (!pkg) return {}
  return {
    product: pkg.product.identifier,
    period: pkg.packageType,
    price: pkg.product.price,
    currency: pkg.product.currencyCode,
    trial: freeTrialLabel(pkg) !== null,
  }
}

/**
 * The factory's code-built paywall, drawn with @app-factory/ui so it takes each app's theme.
 * The best-value plan comes first and is picked for the user; the price and renewal terms
 * sit right under the button. Use presentation "revenuecat" to design it in the RevenueCat
 * dashboard instead.
 */
export function Paywall({
  title,
  subtitle,
  features = [],
  termsUrl,
  privacyUrl,
  hero,
  previewPackages,
  onClose,
  onUnlocked,
  source = "unknown",
}: PaywallProps) {
  const {
    ready,
    configured,
    packages,
    purchase,
    restore,
    hasEntitlement,
    refresh,
    refreshing,
    trackEvent,
  } = usePaywall()
  const isPreview = packages.length === 0 && !!previewPackages?.length
  const shown = isPreview ? (previewPackages ?? []) : packages
  const ordered = orderFeaturedFirst(shown)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const chosen = ordered.find((p) => p.identifier === selectedId) ?? featuredPackage(ordered)
  const trial = chosen ? freeTrialLabel(chosen) : null

  // One view per opening, sent once plans have loaded so it says which plans were on offer.
  const viewed = useRef(false)
  useEffect(() => {
    if (viewed.current || !ready || isPreview) return
    viewed.current = true
    trackEvent("paywall_viewed", {
      source,
      plans: ordered.map((p) => p.product.identifier).join(","),
      plan_count: ordered.length,
      loaded: ordered.length > 0,
      ...planProps(chosen),
    })
  }, [ready, isPreview, ordered, chosen, source, trackEvent])

  function close() {
    trackEvent("paywall_closed", { source, ...planProps(chosen) })
    onClose?.()
  }

  async function onBuy() {
    if (!chosen) return
    if (isPreview) {
      Alert.alert("Sample prices", "Payments aren't set up in this build.")
      return
    }
    haptics.press()
    setBusy(true)
    trackEvent("purchase_started", { source, ...planProps(chosen) })
    const result = await purchase(chosen)
    setBusy(false)
    if (result === "purchased") {
      trackEvent("purchase_completed", { source, ...planProps(chosen) })
      if (hasEntitlement()) {
        haptics.success()
        onUnlocked?.()
      }
    }
    if (result === "cancelled") trackEvent("purchase_cancelled", { source, ...planProps(chosen) })
    if (result === "error") {
      trackEvent("purchase_failed", { source, ...planProps(chosen) })
      haptics.error()
      Alert.alert("Purchase failed", "Please try again in a moment.")
    }
  }

  async function onRestore() {
    trackEvent("restore_tapped", { source })
    setBusy(true)
    const unlocked = await restore()
    setBusy(false)
    trackEvent("restore_done", { source, unlocked })
    if (unlocked) onUnlocked?.()
    else Alert.alert("Nothing to restore", "We couldn't find an earlier purchase on this account.")
  }

  const cta = !chosen
    ? "Continue"
    : isOneTimePackage(chosen)
      ? "Unlock forever"
      : trial
        ? "Start free trial"
        : "Continue"

  let terms = " "
  if (chosen && isOneTimePackage(chosen))
    terms = `${chosen.product.priceString} once. No subscription.`
  else if (chosen) {
    const lead = trial ?? `${chosen.product.priceString} ${perLabel(chosen)}`
    terms = `${lead}. Renews automatically. Cancel anytime in Settings.`
  }

  return (
    <Screen
      scroll
      contentClassName="px-0"
      overlay={
        onClose ? (
          <View className="absolute right-4" style={{ top: 56 }}>
            <IconButton
              icon="close"
              variant="glass"
              size="sm"
              onPress={close}
              accessibilityLabel="Close"
              testID="paywall-close"
            />
          </View>
        ) : null
      }
      footer={
        <View className="gap-3">
          <Button
            label={cta}
            variant="brand"
            onPress={onBuy}
            isDisabled={!chosen || busy}
            isLoading={busy}
            testID="paywall-buy"
          />
          <Text variant="caption" tone="muted" align="center" testID="paywall-terms">
            {terms}
          </Text>
          <View className="flex-row justify-center gap-5">
            <FooterLink label="Restore" onPress={onRestore} disabled={busy || !configured} />
            <FooterLink label="Terms" onPress={() => Linking.openURL(termsUrl)} />
            <FooterLink label="Privacy" onPress={() => Linking.openURL(privacyUrl)} />
          </View>
        </View>
      }
    >
      {hero ? <View className="pb-2 pt-10">{hero}</View> : <View className="h-14" />}

      <View className="gap-6 px-5 pt-4">
        <Animated.View entering={enterUp(0)} className="gap-3">
          <View className="flex-row">
            <Badge label="Pro" tone="brand" icon="crown" />
          </View>
          <Text variant="title">{title}</Text>
          {subtitle ? (
            <Text variant="body" tone="muted">
              {subtitle}
            </Text>
          ) : null}
        </Animated.View>

        {features.length ? (
          <Animated.View entering={enterUp(1)} className="gap-3">
            {features.map((feature) => (
              <View key={feature} className="flex-row items-center gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-brand-soft">
                  <Icon name="check" size={14} tone="brand" weight="semibold" />
                </View>
                <Text variant="body" className="flex-1">
                  {feature}
                </Text>
              </View>
            ))}
          </Animated.View>
        ) : null}

        <Animated.View entering={enterUp(2)} className="gap-3">
          {isPreview ? (
            <Text variant="overline" tone="muted" testID="paywall-sample-note">
              Sample prices for design review
            </Text>
          ) : null}
          {!ready && !isPreview ? <ActivityIndicator /> : null}
          {ready && !configured && !isPreview ? (
            <Notice text="Payments aren't set up in this build yet." />
          ) : null}
          {ready && configured && shown.length === 0 ? (
            <Unavailable
              loading={refreshing}
              onRetry={() => {
                haptics.press()
                refresh()
              }}
            />
          ) : null}
          {ordered.map((pkg) => (
            <PlanCard
              key={pkg.identifier}
              pkg={pkg}
              all={ordered}
              selected={chosen?.identifier === pkg.identifier}
              onPress={() => {
                haptics.select()
                setSelectedId(pkg.identifier)
                if (pkg.identifier !== chosen?.identifier)
                  trackEvent("paywall_plan_selected", {
                    source,
                    ...planProps(pkg),
                  })
              }}
            />
          ))}
        </Animated.View>
      </View>
    </Screen>
  )
}

function PlanCard({
  pkg,
  all,
  selected,
  onPress,
}: {
  pkg: PurchasesPackage
  all: PurchasesPackage[]
  selected: boolean
  onPress: () => void
}) {
  const save = savingsPercent(pkg, all)
  const trial = freeTrialLabel(pkg)
  const weekly = pkg.product.pricePerWeekString
  let detail = "Cancel anytime"
  if (isOneTimePackage(pkg)) detail = "Pay once, keep it forever"
  else if (trial) detail = trial.split(",")[0]
  if (!isOneTimePackage(pkg) && weekly && perLabel(pkg) !== "a week") {
    detail = `${detail} · ${weekly} a week`
  }

  return (
    <PressableScale
      onPress={onPress}
      haptic={false}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      testID={`plan-${String(pkg.packageType).toLowerCase()}`}
    >
      <View
        className={cn(
          "flex-row items-center gap-4 rounded-3xl border-2 bg-surface px-5 py-4",
          selected ? "border-brand" : "border-border",
        )}
      >
        <View
          className={cn(
            "h-6 w-6 items-center justify-center rounded-full border-2",
            selected ? "border-brand bg-brand" : "border-border",
          )}
        >
          {selected ? (
            <Icon name="check" size={14} tone="brand-foreground" weight="semibold" />
          ) : null}
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text variant="subheading">{packageLabel(pkg)}</Text>
            {save ? <Badge label={`Save ${save}%`} tone="brand" /> : null}
          </View>
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        </View>
        <View className="items-end">
          <Text variant="subheading">{pkg.product.priceString}</Text>
          <Text variant="caption" tone="muted">
            {isOneTimePackage(pkg) ? "once" : perLabel(pkg)}
          </Text>
        </View>
      </View>
    </PressableScale>
  )
}

function FooterLink({
  label,
  onPress,
  disabled,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="link">
      <Text variant="caption" tone="muted" className={cn("underline", disabled && "opacity-50")}>
        {label}
      </Text>
    </Pressable>
  )
}

/** Shown when the store sends no plans. The real error goes to crash reports, never on screen. */
function Unavailable({ loading, onRetry }: { loading: boolean; onRetry: () => void }) {
  return (
    <View
      className="items-center gap-3 rounded-3xl bg-surface-secondary px-5 py-5"
      testID="paywall-unavailable"
    >
      <Text variant="subheading" align="center">
        Plans aren't available right now
      </Text>
      <Text variant="label" tone="muted" align="center">
        The App Store didn't send the prices. Check your connection and try again soon.
      </Text>
      <Button
        label="Try again"
        variant="secondary"
        size="md"
        onPress={onRetry}
        isLoading={loading}
        isDisabled={loading}
        testID="paywall-retry"
      />
    </View>
  )
}

function Notice({ text }: { text: string }) {
  return (
    <View className="rounded-3xl bg-surface-secondary px-5 py-4">
      <Text variant="label" tone="muted" align="center">
        {text}
      </Text>
    </View>
  )
}

const PER: Record<string, string> = {
  WEEKLY: "a week",
  MONTHLY: "a month",
  TWO_MONTH: "every 2 months",
  THREE_MONTH: "every 3 months",
  SIX_MONTH: "every 6 months",
  ANNUAL: "a year",
}

function perLabel(pkg: PurchasesPackage): string {
  return PER[String(pkg.packageType)] ?? ""
}

function orderFeaturedFirst(all: PurchasesPackage[]): PurchasesPackage[] {
  const top = featuredPackage(all)
  return top ? [top, ...all.filter((p) => p !== top)] : all
}
