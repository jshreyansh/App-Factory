import { FC } from "react"
import { AuthScreen } from "@app-factory/auth"

import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { useAppTheme } from "@/theme/context"
import { $styles } from "@/theme/styles"

interface SignInScreenProps extends AppStackScreenProps<"SignIn"> {}

/**
 * The shared sign-in screen in this app's colours. Give it the app's fonts, and perks that
 * are true for this app (see apps/carousel/app/screens/SignInScreen.tsx for a full example).
 */
export const SignInScreen: FC<SignInScreenProps> = function SignInScreen({ navigation }) {
  const { theme } = useAppTheme()
  const optional = !factoryConfig.auth.required
  const close = () => (navigation.canGoBack() ? navigation.goBack() : undefined)

  return (
    <Screen preset="fixed" safeAreaEdges={["top", "bottom"]} contentContainerStyle={$styles.flex1}>
      <AuthScreen
        emailSignIn={factoryConfig.auth.email}
        title={`Sign in to ${factoryConfig.displayName}`}
        icon={require("../../assets/images/app-icon-ios.png")}
        colors={{
          text: theme.colors.text,
          muted: theme.colors.textDim,
          accent: theme.colors.tint,
          border: theme.colors.border,
          danger: theme.colors.error,
        }}
        termsUrl={factoryConfig.links.terms}
        privacyUrl={factoryConfig.links.privacy}
        onSkip={optional ? close : undefined}
        onSignedIn={close}
      />
    </Screen>
  )
}
