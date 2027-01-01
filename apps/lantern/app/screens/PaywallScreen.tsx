import { FC } from "react"
import { Paywall } from "@app-factory/paywall"

import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface PaywallScreenProps extends AppStackScreenProps<"Paywall"> {}

/**
 * The built-in paywall from @app-factory/paywall. Change the copy and features per app, and
 * pass `hero` to show the app's own artwork at the top.
 */
export const PaywallScreen: FC<PaywallScreenProps> = function PaywallScreen({ navigation }) {
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))

  return (
    <Paywall
      title={`${factoryConfig.displayName} Pro`}
      subtitle="Everything, unlocked."
      features={["Every feature", "No limits", "Support an indie developer"]}
      termsUrl={factoryConfig.links.terms}
      privacyUrl={factoryConfig.links.privacy}
      onClose={close}
      onUnlocked={close}
    />
  )
}
