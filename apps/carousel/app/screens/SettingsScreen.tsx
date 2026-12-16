import { FC } from "react"
import { Alert, Linking, StyleSheet, View } from "react-native"
import * as Application from "expo-application"
import { useAuth } from "@app-factory/auth"
import { useEntitlement, usePaywall } from "@app-factory/paywall"
import {
  BrandGradient,
  Icon,
  ListRow,
  ListSection,
  PressableScale,
  Screen,
  Text,
  TopBar,
  enterUp,
} from "@app-factory/ui"
import {
  ArrowRight,
  BadgeCheck,
  Crown,
  FileText,
  LogIn,
  LogOut,
  RotateCcw,
  Shield,
  Trash2,
} from "lucide-react-native"
import Animated from "react-native-reanimated"

import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface SettingsScreenProps extends AppStackScreenProps<"Settings"> {}

export const SettingsScreen: FC<SettingsScreenProps> = function SettingsScreen({ navigation }) {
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
    <Screen scroll header={<TopBar title="Settings" onBack={() => navigation.goBack()} />}>
      <View className="gap-7 pt-3">
        <Animated.View entering={enterUp(0)}>
          {isActive ? (
            <View className="flex-row items-center gap-4 rounded-[28px] bg-surface p-5">
              <View className="size-12 items-center justify-center rounded-full bg-brand-soft">
                <Icon as={BadgeCheck} size={24} tone="brand" />
              </View>
              <View className="flex-1 gap-0.5">
                <Text variant="subheading">You have Pro</Text>
                <Text variant="caption" tone="muted">
                  Every template, no watermark. Manage your plan in the App Store.
                </Text>
              </View>
            </View>
          ) : (
            <PressableScale onPress={() => navigation.navigate("Paywall")} testID="settings-pro">
              <View className="overflow-hidden rounded-[28px]">
                <BrandGradient angle="diagonal" style={StyleSheet.absoluteFill} />
                <View className="gap-4 p-6">
                  <View className="size-11 items-center justify-center rounded-full bg-white/20">
                    <Icon as={Crown} size={22} tone="brand-foreground" />
                  </View>
                  <View className="gap-1">
                    <Text variant="heading" tone="onBrand">
                      {factoryConfig.displayName} Pro
                    </Text>
                    <Text variant="body" tone="onBrand" className="opacity-90">
                      Every template, no watermark, and every new look we add.
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    <Text variant="label" tone="onBrand">
                      See plans
                    </Text>
                    <Icon as={ArrowRight} size={16} tone="brand-foreground" />
                  </View>
                </View>
              </View>
            </PressableScale>
          )}
        </Animated.View>

        <Animated.View entering={enterUp(1)}>
          <ListSection title="Purchases">
            <ListRow
              title="Restore purchases"
              description={configured ? undefined : "Payments aren't set up in this build"}
              icon={RotateCcw}
              onPress={configured ? onRestore : undefined}
              chevron={false}
              divider={false}
              testID="settings-restore"
            />
          </ListSection>
        </Animated.View>

        {authEnabled ? (
          <Animated.View entering={enterUp(2)}>
            <ListSection title="Account">
              {isSignedIn ? (
                <>
                  <ListRow
                    title="Sign out"
                    description={user?.email ?? undefined}
                    icon={LogOut}
                    onPress={() => signOut()}
                    chevron={false}
                  />
                  <ListRow
                    title="Delete account"
                    icon={Trash2}
                    destructive
                    onPress={confirmDelete}
                    chevron={false}
                    divider={false}
                  />
                </>
              ) : (
                <ListRow
                  title="Sign in"
                  description="Keep Pro across your devices"
                  icon={LogIn}
                  onPress={() => navigation.navigate("SignIn")}
                  divider={false}
                />
              )}
            </ListSection>
          </Animated.View>
        ) : null}

        <Animated.View entering={enterUp(3)}>
          <ListSection title="About">
            <ListRow
              title="Terms of use"
              icon={FileText}
              onPress={() => Linking.openURL(factoryConfig.links.terms)}
            />
            <ListRow
              title="Privacy policy"
              icon={Shield}
              onPress={() => Linking.openURL(factoryConfig.links.privacy)}
              divider={false}
            />
          </ListSection>
        </Animated.View>

        <Text variant="caption" tone="muted" align="center">
          {factoryConfig.displayName} {Application.nativeApplicationVersion ?? "1.0.0"}
        </Text>
      </View>
    </Screen>
  )
}
