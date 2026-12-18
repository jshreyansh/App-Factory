import { FC } from "react"
import { AuthScreen } from "@app-factory/auth"
import { useCSSVariable } from "uniwind"

import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { $styles } from "@/theme/styles"

interface SignInScreenProps extends AppStackScreenProps<"SignIn"> {}

/** Reads a colour from the theme, so the screen follows light and dark mode. */
function useColor(name: string, fallback: string): string {
  const value = useCSSVariable(`--color-${name}`)
  return typeof value === "string" ? value : fallback
}

export const SignInScreen: FC<SignInScreenProps> = function SignInScreen({ navigation }) {
  const optional = !factoryConfig.auth.required
  const close = () => (navigation.canGoBack() ? navigation.goBack() : undefined)
  const colors = {
    text: useColor("foreground", "#16130f"),
    muted: useColor("muted", "#8a8075"),
    accent: useColor("brand", "#ff5b37"),
    onAccent: useColor("brand-foreground", "#ffffff"),
    surface: useColor("surface", "#fffdf9"),
    border: useColor("border", "#e3d9cb"),
    danger: useColor("danger", "#c2382b"),
  }

  return (
    <Screen preset="fixed" safeAreaEdges={["top", "bottom"]} contentContainerStyle={$styles.flex1}>
      <AuthScreen
        title={`Sign in to ${factoryConfig.displayName}`}
        subtitle="Free, and it only takes a few seconds."
        icon={require("../../assets/images/app-icon-ios.png")}
        perks={[
          "Keep Pro on every phone you sign in on",
          factoryConfig.auth.email
            ? "No password: Apple, or a code by email"
            : "No password, just Sign in with Apple",
          "Delete your account any time in Settings",
        ]}
        colors={colors}
        fonts={{
          display: "instrumentSerif",
          body: "manropeRegular",
          medium: "manropeMedium",
          semibold: "manropeSemiBold",
        }}
        emailSignIn={factoryConfig.auth.email}
        termsUrl={factoryConfig.links.terms}
        privacyUrl={factoryConfig.links.privacy}
        onSkip={optional ? close : undefined}
        onSignedIn={close}
      />
    </Screen>
  )
}
