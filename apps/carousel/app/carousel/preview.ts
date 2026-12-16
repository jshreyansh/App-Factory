import { Platform } from "react-native"
import type { PurchasesPackage } from "react-native-purchases"

/**
 * Screenshot mode, for design reviews of the web preview only. It is on when the web build is
 * made with EXPO_PUBLIC_SCREENSHOTS=1: export then shows its progress and success sheets
 * without saving anything, and the paywall shows sample plans. The iPhone app never uses it.
 */
export const screenshotMode = Platform.OS === "web" && process.env.EXPO_PUBLIC_SCREENSHOTS === "1"

/**
 * Plans the paywall shows in screenshot mode, at the prices in SPEC.md. They exist only so the
 * layout can be reviewed; the paywall labels them as samples and won't sell them.
 */
export function samplePlans(): PurchasesPackage[] {
  const plan = (type: string, price: number, priceString: string, perWeek: string, trialDays = 0) =>
    ({
      identifier: `$rc_${type.toLowerCase()}`,
      packageType: type,
      product: {
        title: type,
        price,
        priceString,
        pricePerWeekString: perWeek,
        productCategory: "SUBSCRIPTION",
        introPrice: trialDays
          ? { price: 0, periodUnit: "DAY", periodNumberOfUnits: trialDays, cycles: 1 }
          : null,
      },
    }) as unknown as PurchasesPackage
  return [plan("WEEKLY", 4.99, "$4.99", "$4.99"), plan("ANNUAL", 29.99, "$29.99", "$0.58", 3)]
}
