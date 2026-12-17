import { FC } from "react"
import { AuthScreen } from "@app-factory/auth"

import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { useAppTheme } from "@/theme/context"
import { $styles } from "@/theme/styles"

interface SignInScreenProps extends AppStackScreenProps<"SignIn"> {}

export const SignInScreen: FC<SignInScreenProps> = function SignInScreen({ navigation }) {
  const { theme } = useAppTheme()
  const optional = !factoryConfig.auth.required
  const close = () => (navigation.canGoBack() ? navigation.goBack() : undefined)

  return (
    <Screen preset="fixed" safeAreaEdges={["top", "bottom"]} contentContainerStyle={$styles.flex1}>
      <AuthScreen
        title={`Sign in to ${factoryConfig.displayName}`}
        accentColor={theme.colors.tint}
        onSkip={optional ? close : undefined}
        onSignedIn={close}
      />
    </Screen>
  )
}
