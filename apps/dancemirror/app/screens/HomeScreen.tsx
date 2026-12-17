import { FC } from "react"
import { Alert, View, ViewStyle } from "react-native"
import { useAuth } from "@app-factory/auth"
import { useEntitlement, usePaywall } from "@app-factory/paywall"

import { Button } from "@/components/Button"
import { Screen } from "@/components/Screen"
import { Text } from "@/components/Text"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { useAppTheme } from "@/theme/context"
import type { ThemedStyle } from "@/theme/types"

interface HomeScreenProps extends AppStackScreenProps<"Home"> {}

/**
 * Starter home screen. It shows how a screen checks the entitlement, opens the paywall
 * and uses sign-in. Replace it with the app's real first screen.
 */
export const HomeScreen: FC<HomeScreenProps> = function HomeScreen({ navigation }) {
  const { themed } = useAppTheme()
  const { isActive } = useEntitlement()
  const { presentPaywallIfNeeded, restore, configured } = usePaywall()
  const { enabled: authEnabled, isSignedIn, user, signOut, deleteAccount } = useAuth()

  async function unlock() {
    if (factoryConfig.paywall.presentation === "revenuecat" && configured) {
      await presentPaywallIfNeeded()
    } else {
      navigation.navigate("Paywall")
    }
  }

  async function onRestore() {
    const unlocked = await restore()
    Alert.alert(unlocked ? "Purchases restored" : "Nothing to restore")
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
    <Screen
      preset="scroll"
      safeAreaEdges={["top", "bottom"]}
      contentContainerStyle={themed($container)}
    >
      <Text testID="home-heading" preset="heading" tx="homeScreen:heading" />
      <Text preset="subheading" tx="homeScreen:subheading" />

      <View style={themed($card)}>
        <Text preset="bold" tx={isActive ? "homeScreen:unlockedTitle" : "homeScreen:lockedTitle"} />
        {!isActive ? <Button preset="reversed" tx="homeScreen:unlock" onPress={unlock} /> : null}
        <Button tx="homeScreen:restore" onPress={onRestore} disabled={!configured} />
      </View>

      {authEnabled ? (
        <View style={themed($card)}>
          {isSignedIn ? (
            <>
              <Text text={user?.email ?? "Signed in"} />
              <Button tx="common:logOut" onPress={() => signOut()} />
              <Button tx="homeScreen:deleteAccount" onPress={confirmDelete} />
            </>
          ) : (
            <Button tx="homeScreen:signIn" onPress={() => navigation.navigate("SignIn")} />
          )}
        </View>
      ) : null}
    </Screen>
  )
}

const $container: ThemedStyle<ViewStyle> = ({ spacing }) => ({
  padding: spacing.lg,
  gap: spacing.md,
})

const $card: ThemedStyle<ViewStyle> = ({ colors, spacing }) => ({
  backgroundColor: colors.palette.neutral200,
  borderRadius: 16,
  padding: spacing.md,
  gap: spacing.sm,
})
