import { FC } from "react"
import { Paywall } from "@app-factory/paywall"

import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { useAppTheme } from "@/theme/context"
import { $styles } from "@/theme/styles"

interface PaywallScreenProps extends AppStackScreenProps<"Paywall"> {}

/** The built-in paywall. Change the copy and features per app. */
export const PaywallScreen: FC<PaywallScreenProps> = function PaywallScreen({ navigation }) {
  const { theme } = useAppTheme()

  return (
    <Screen preset="fixed" safeAreaEdges={["top", "bottom"]} contentContainerStyle={$styles.flex1}>
      <Paywall
        title={`${factoryConfig.displayName} Pro`}
        subtitle="Everything, unlocked."
        features={["Every feature", "No limits", "Support an indie developer"]}
        termsUrl={factoryConfig.links.terms}
        privacyUrl={factoryConfig.links.privacy}
        accentColor={theme.colors.tint}
        onClose={() => navigation.goBack()}
        onUnlocked={() => navigation.goBack()}
      />
    </Screen>
  )
}
