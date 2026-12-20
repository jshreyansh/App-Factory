import { FC, useCallback, useRef, useState } from "react"
import { Alert, Linking, StyleSheet, View } from "react-native"
import * as Application from "expo-application"
import { useAuth } from "@app-factory/auth"
import { usePaywall } from "@app-factory/paywall"
import { telemetryStatus } from "@app-factory/telemetry"
import {
  BrandGradient,
  Icon,
  ListRow,
  ListSection,
  PressableScale,
  Screen,
  Text,
  TopBar,
} from "@app-factory/ui"
import { useOtaUpdates } from "@app-factory/updates"

import { getCountdownSeconds, setCountdownSeconds, type CountdownSeconds } from "@/dance/sessions"
import { clearLeftovers, formatBytes, measureStorage, type StorageReport } from "@/dance/storage"
import { setTesterPro, testerProAvailable, useUnlocked } from "@/dance/testerPro"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

const COUNTDOWNS: readonly CountdownSeconds[] = [3, 5, 10]

interface Props extends AppStackScreenProps<"Settings"> {}

export const SettingsScreen: FC<Props> = function SettingsScreen({ navigation }) {
  const { isActive, tester } = useUnlocked()
  const versionTaps = useRef({ count: 0, at: 0 })
  const { restore, configured } = usePaywall()
  const updates = useOtaUpdates()
  const telemetry = telemetryStatus()
  const { enabled: authEnabled, isSignedIn, user, signOut, deleteAccount } = useAuth()
  const [countdown, setCountdown] = useState<CountdownSeconds>(() => getCountdownSeconds())
  const [storage, setStorage] = useState<StorageReport | null>(() => safeMeasure())
  const refreshStorage = useCallback(() => setStorage(safeMeasure()), [])

  function onStorage() {
    const s = safeMeasure()
    setStorage(s)
    if (!s) return
    const lines = [
      `Practices: ${formatBytes(s.kept)} (${s.practices} ${s.practices === 1 ? "practice" : "practices"}, ${s.takes} ${s.takes === 1 ? "take" : "takes"})`,
      `Leftover files: ${formatBytes(s.leftovers)}`,
      s.free !== null ? `Free on this phone: ${formatBytes(s.free)}` : null,
      "",
      "Leftovers are share videos already saved to Photos and copies of recordings. Clearing them loses nothing. To free more, delete old takes or practices.",
    ].filter((x) => x !== null)
    Alert.alert("Storage", lines.join("\n"), [
      { text: "Done", style: "cancel" },
      ...(s.leftovers > 0
        ? [
            {
              text: `Clear leftovers (${formatBytes(s.leftovers)})`,
              onPress: () => {
                const freed = clearLeftovers()
                refreshStorage()
                Alert.alert("Cleared", `${formatBytes(freed)} freed.`)
              },
            },
          ]
        : []),
    ])
  }

  function cycleCountdown() {
    const next = COUNTDOWNS[(COUNTDOWNS.indexOf(countdown) + 1) % COUNTDOWNS.length]
    setCountdown(next)
    setCountdownSeconds(next)
  }

  /** Seven quick taps on the version line turn the tester Pro switch on or off (tester builds only). */
  function onVersionTap() {
    if (!testerProAvailable()) return
    const now = Date.now()
    const taps = versionTaps.current
    taps.count = now - taps.at < 1500 ? taps.count + 1 : 1
    taps.at = now
    if (taps.count < 7) return
    taps.count = 0
    const next = !tester
    setTesterPro(next)
    Alert.alert(
      next ? "Tester Pro on" : "Tester Pro off",
      next
        ? "Everything is unlocked on this phone for testing. Tap the version 7 times again to turn it off."
        : "Back to the free version.",
    )
  }

  async function onRestore() {
    const unlocked = await restore()
    Alert.alert(unlocked ? "Unlocked" : "Nothing to restore")
  }

  function confirmDelete() {
    Alert.alert("Delete account?", "This permanently deletes your account and profile.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          deleteAccount().catch((e: Error) => Alert.alert("Couldn't delete account", e.message)),
      },
    ])
  }

  return (
    <Screen scroll header={<TopBar title="Settings" onBack={() => navigation.goBack()} />}>
      <View className="gap-7 pt-3">
        {!factoryConfig.features.pro ? null : isActive ? (
          <View className="flex-row items-center gap-4 rounded-[28px] bg-surface p-5">
            <View className="size-12 items-center justify-center rounded-full bg-brand-soft">
              <Icon name="verified" size={24} tone="brand" />
            </View>
            <View className="flex-1 gap-0.5">
              <Text variant="subheading">{tester ? "Unlocked (tester)" : "Unlocked"}</Text>
              <Text variant="caption" tone="muted">
                Every session and saving takes to Photos. Yours forever.
              </Text>
            </View>
          </View>
        ) : (
          <PressableScale onPress={() => navigation.navigate("Paywall")} testID="settings-pro">
            <View className="overflow-hidden rounded-[28px]">
              <BrandGradient angle="diagonal" style={StyleSheet.absoluteFill} />
              <View className="gap-4 p-6">
                <View className="size-11 items-center justify-center rounded-full bg-white/20">
                  <Icon name="crown" size={22} tone="brand-foreground" />
                </View>
                <View className="gap-1">
                  <Text variant="heading" tone="onBrand">
                    Unlock {factoryConfig.displayName}
                  </Text>
                  <Text variant="body" tone="onBrand" className="opacity-90">
                    Pay once, keep it forever. Unlimited sessions, export your take on its own, and
                    no mark on side-by-side videos.
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  <Text variant="label" tone="onBrand">
                    See the price
                  </Text>
                  <Icon name="arrow-right" size={16} tone="brand-foreground" />
                </View>
              </View>
            </View>
          </PressableScale>
        )}

        <ListSection title="Practice">
          <ListRow
            title="Recording countdown"
            description={`${countdown} seconds before recording starts (tap to change)`}
            icon="camera"
            onPress={cycleCountdown}
            chevron={false}
            testID="settings-countdown"
          />
          <ListRow
            title="How MirrorStep works"
            description="View the quick intro again"
            icon="document"
            onPress={() => navigation.navigate("Intro")}
            divider={false}
            testID="settings-intro"
          />
        </ListSection>

        {factoryConfig.features.pro ? (
          <ListSection title="Purchases">
            <ListRow
              title="Restore purchase"
              description={configured ? undefined : "Payments aren't set up in this build"}
              icon="restore"
              onPress={configured ? onRestore : undefined}
              chevron={false}
              divider={false}
              testID="settings-restore"
            />
          </ListSection>
        ) : null}

        {authEnabled && factoryConfig.features.signIn ? (
          <ListSection title="Account (optional)">
            {isSignedIn ? (
              <>
                <ListRow
                  title="Sign out"
                  description={user?.email ?? undefined}
                  icon="sign-out"
                  onPress={() => signOut()}
                  chevron={false}
                />
                <ListRow
                  title="Delete account"
                  icon="trash"
                  destructive
                  onPress={confirmDelete}
                  chevron={false}
                  divider={false}
                />
              </>
            ) : (
              <ListRow
                title="Sign in"
                description="Optional. Keep your unlock across your devices"
                icon="sign-in"
                onPress={() => navigation.navigate("SignIn")}
                divider={false}
              />
            )}
          </ListSection>
        ) : null}

        <ListSection title="Storage">
          <ListRow
            title={storage ? `MirrorStep uses ${formatBytes(storage.total)}` : "Storage"}
            description={
              storage
                ? `${storage.practices} ${storage.practices === 1 ? "practice" : "practices"}, ${storage.takes} ${storage.takes === 1 ? "take" : "takes"}${storage.leftovers > 0 ? ` · ${formatBytes(storage.leftovers)} can be cleared` : ""}`
                : "Couldn't read the space used"
            }
            icon="stack"
            onPress={onStorage}
            divider={false}
            testID="settings-storage"
          />
        </ListSection>

        <ListSection title="Privacy">
          <ListRow
            title="Your videos stay on this phone"
            description="Reference videos, steps and takes are never uploaded."
            icon="privacy"
            chevron={false}
            divider={false}
          />
        </ListSection>

        <ListSection title="About">
          <ListRow
            title="Terms of use"
            icon="document"
            onPress={() => Linking.openURL(factoryConfig.links.terms)}
          />
          <ListRow
            title="Privacy policy"
            icon="privacy"
            onPress={() => Linking.openURL(factoryConfig.links.privacy)}
            divider={false}
          />
        </ListSection>

        <Text
          variant="caption"
          tone="muted"
          align="center"
          onPress={onVersionTap}
          suppressHighlighting
          testID="settings-version"
        >
          {factoryConfig.displayName} {Application.nativeApplicationVersion ?? "1.0.0"}
          {Application.nativeBuildVersion ? ` (${Application.nativeBuildVersion})` : ""}
        </Text>
        <Text variant="caption" tone="muted" align="center" className="-mt-6">
          {updates.info.label}
        </Text>
        <Text
          variant="caption"
          tone="muted"
          align="center"
          className="-mt-6"
          testID="settings-telemetry"
        >
          Crash reports {telemetry.crashes ? "on" : "off"} · Analytics{" "}
          {telemetry.analytics ? "on" : "off"}
        </Text>
      </View>
    </Screen>
  )
}

function safeMeasure(): StorageReport | null {
  try {
    return measureStorage()
  } catch {
    return null
  }
}
