import { FC } from "react"
import { AuthScreen } from "@app-factory/auth"

import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { $styles } from "@/theme/styles"

interface SignInScreenProps extends AppStackScreenProps<"SignIn"> {}

/** MirrorStep is dark everywhere, so the sign-in screen is too. */
const COLORS = {
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.62)",
  accent: "#E1002D",
  onAccent: "#FFFFFF",
  surface: "#17151F",
  border: "rgba(255,255,255,0.16)",
  danger: "#FF6B6B",
}

export const SignInScreen: FC<SignInScreenProps> = function SignInScreen({ navigation }) {
  const optional = !factoryConfig.auth.required
  const close = () => (navigation.canGoBack() ? navigation.goBack() : undefined)

  return (
    <Screen
      preset="fixed"
      safeAreaEdges={["top", "bottom"]}
      backgroundColor="#0B0A12"
      contentContainerStyle={$styles.flex1}
    >
      <AuthScreen
        title={`Sign in to ${factoryConfig.displayName}`}
        subtitle="Optional. Everything else works without an account."
        icon={require("../../assets/images/app-icon-ios.png")}
        perks={[
          "Keep Pro on every phone you sign in on",
          factoryConfig.auth.email
            ? "No password: Apple, or a code by email"
            : "No password, just Sign in with Apple",
          "Your videos never leave your phone",
        ]}
        colors={COLORS}
        fonts={{
          display: "spaceGroteskBold",
          body: "spaceGroteskRegular",
          medium: "spaceGroteskMedium",
          semibold: "spaceGroteskSemiBold",
        }}
        appleButton="white"
        emailSignIn={factoryConfig.auth.email}
        termsUrl={factoryConfig.links.terms}
        privacyUrl={factoryConfig.links.privacy}
        onSkip={optional ? close : undefined}
        onSignedIn={close}
      />
    </Screen>
  )
}
