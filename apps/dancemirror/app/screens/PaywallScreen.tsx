import { FC } from "react"
import { Platform } from "react-native"
import { Paywall } from "@app-factory/paywall"
import type { PurchasesPackage } from "react-native-purchases"

import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface PaywallScreenProps extends AppStackScreenProps<"Paywall"> {}

const screenshotMode = Platform.OS === "web" && process.env.EXPO_PUBLIC_SCREENSHOTS === "1"

/** Sample price for web screenshots only. The price itself is still the owner's call. */
function samplePlans(): PurchasesPackage[] {
  return [
    {
      identifier: "$rc_lifetime",
      packageType: "LIFETIME",
      product: {
        title: "Lifetime",
        price: 9.99,
        priceString: "$9.99",
        pricePerWeekString: null,
        productCategory: "NON_SUBSCRIPTION",
        introPrice: null,
      },
    } as unknown as PurchasesPackage,
  ]
}

/** Dance Mirror's one-time unlock, through the shared paywall in one_time mode. */
export const PaywallScreen: FC<PaywallScreenProps> = function PaywallScreen({ navigation }) {
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))

  return (
    <Paywall
      title={`Unlock ${factoryConfig.displayName}`}
      subtitle="Pay once, keep it forever."
      features={[
        "Keep every practice session",
        "Save your takes to Photos",
        "Mirror, slow-mo, loops and steps, all on your phone",
      ]}
      previewPackages={screenshotMode ? samplePlans() : undefined}
      termsUrl={factoryConfig.links.terms}
      privacyUrl={factoryConfig.links.privacy}
      onClose={close}
      onUnlocked={close}
    />
  )
}
