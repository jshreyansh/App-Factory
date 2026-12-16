import { FC } from "react"
import { Alert, Linking, ScrollView, StyleSheet, View } from "react-native"
import * as Application from "expo-application"
import { useAuth } from "@app-factory/auth"
import { useEntitlement, usePaywall } from "@app-factory/paywall"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { PillButton, Text, ui } from "@/carousel/ui"
import { PressableIcon } from "@/components/Icon"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface SettingsScreenProps extends AppStackScreenProps<"Settings"> {}

export const SettingsScreen: FC<SettingsScreenProps> = function SettingsScreen({ navigation }) {
  const insets = useSafeAreaInsets()
  const { isActive } = useEntitlement()
  const { restore, configured } = usePaywall()
  const { enabled: authEnabled, isSignedIn, user, signOut, deleteAccount } = useAuth()

  async function onRestore() {
    const unlocked = await restore()
    Alert.alert(unlocked ? "Pro restored" : "Nothing to restore")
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
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <PressableIcon
          icon="caretLeft"
          size={24}
          color={ui.ink}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
        />
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isActive ? "You have Pro" : "Carousel Studio Pro"}</Text>
          <Text style={styles.cardText}>
            {isActive
              ? "Every template, no watermark. Manage your plan in the App Store."
              : "Every template and no watermark."}
          </Text>
          {!isActive ? (
            <PillButton label="See Pro plans" onPress={() => navigation.navigate("Paywall")} />
          ) : null}
          <PillButton
            kind="secondary"
            label="Restore purchases"
            onPress={onRestore}
            disabled={!configured}
          />
        </View>

        {authEnabled ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Account</Text>
            {isSignedIn ? (
              <>
                <Text style={styles.cardText}>{user?.email ?? "Signed in"}</Text>
                <PillButton kind="secondary" label="Sign out" onPress={() => signOut()} />
                <PillButton kind="secondary" label="Delete account" onPress={confirmDelete} />
              </>
            ) : (
              <>
                <Text style={styles.cardText}>Sign in to keep Pro across your devices.</Text>
                <PillButton
                  kind="secondary"
                  label="Sign in"
                  onPress={() => navigation.navigate("SignIn")}
                />
              </>
            )}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.link} onPress={() => Linking.openURL(factoryConfig.links.terms)}>
            Terms of use
          </Text>
          <Text style={styles.link} onPress={() => Linking.openURL(factoryConfig.links.privacy)}>
            Privacy policy
          </Text>
          <Text style={styles.cardText}>
            Version {Application.nativeApplicationVersion ?? "1.0.0"}
          </Text>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: ui.card, borderRadius: 18, gap: 10, padding: 18 },
  cardText: { color: ui.muted, fontFamily: ui.sans, fontSize: 15 },
  cardTitle: { color: ui.ink, fontFamily: ui.serif, fontSize: 22 },
  content: { alignSelf: "center", gap: 16, maxWidth: 560, padding: 20, width: "100%" },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerSpacer: { width: 24 },
  headerTitle: { color: ui.ink, fontFamily: ui.serif, fontSize: 22 },
  link: { color: ui.ink, fontFamily: ui.sansMedium, fontSize: 16, textDecorationLine: "underline" },
  root: { backgroundColor: ui.bg, flex: 1 },
})
