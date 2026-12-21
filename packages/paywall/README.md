# @app-factory/paywall

RevenueCat purchases for every app: subscriptions, a one-time unlock, or both.

## Use

```tsx
<PaywallProvider config={factoryConfig.paywall}>...</PaywallProvider>

const { isActive } = useEntitlement()              // true once the user has paid
const { presentPaywallIfNeeded, restore } = usePaywall()
<Paywall title="Pro" termsUrl={...} privacyUrl={...} />   // built-in screen
usePurchasesUser(user?.id)                         // follow the signed-in user across devices
```

## Config (`PaywallConfig`)

- `apiKeys.ios` / `apiKeys.android`: RevenueCat public SDK keys. Missing keys turn purchases off instead of crashing.
- `mode`: `"subscription"` shows renewing plans, `"one_time"` shows lifetime and other non-subscription products, `"both"` shows all of them with lifetime last.
- `entitlementId`: the RevenueCat entitlement that unlocks the app (default `pro`).
- `offeringId`: a specific offering; empty uses the offering marked current.
- `presentation`: `"custom"` for `<Paywall />`, `"revenuecat"` for the dashboard-designed paywall (`presentPaywall` / `presentPaywallIfNeeded`). `mode` filters only the custom screen; for the RevenueCat paywall, put the products you want in the offering.
- `devUnlock`: development builds act as if the user paid.
- `onEvent`: called for each funnel step (`paywall_viewed`, `paywall_plan_selected`, `purchase_started`, `purchase_completed`, `purchase_cancelled`, `purchase_failed`, `restore_tapped`, `restore_done`, `paywall_closed`) with the plan and `<Paywall source>`. Wire it to `track` from `@app-factory/telemetry`.

## RevenueCat setup per app

1. Add the iOS app (bundle id) and its In-App Purchase key from App Store Connect.
2. Create the entitlement (`pro`) and attach the products to it.
3. Create an offering with packages: Weekly / Monthly / Annual for subscriptions, Lifetime for a one-time unlock. Mark it current.
4. Copy the app's public SDK key into `EXPO_PUBLIC_REVENUECAT_IOS_KEY`.

`pnpm test` runs unit tests for the package filtering.
