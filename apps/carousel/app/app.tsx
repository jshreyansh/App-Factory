/* eslint-disable import/first */
/**
 * Welcome to the main entry point of the app. In this file, we'll
 * be kicking off our app.
 *
 * Most of this file is boilerplate and you shouldn't need to modify
 * it very often. But take some time to look through and understand
 * what is going on here.
 *
 * The app navigation resides in ./app/navigators, so head over there
 * if you're interested in adding screens and navigators.
 */
if (__DEV__) {
  // Load Reactotron in development only.
  // Note that you must be using metro's `inlineRequires` for this to work.
  // If you turn it off in metro.config.js, you'll have to manually import it.
  require("./devtools/ReactotronConfig.ts")
}
import "./utils/gestureHandler"
import "../global.css"

import { ReactNode, useEffect, useState } from "react"
import { useFonts } from "expo-font"
import * as Linking from "expo-linking"
import { AdsProvider } from "@app-factory/ads"
import { AuthProvider, useAuth } from "@app-factory/auth"
import { PaywallProvider, useEntitlement, usePurchasesUser } from "@app-factory/paywall"
import { initTelemetry, useTelemetryUser } from "@app-factory/telemetry"
import { UIProvider } from "@app-factory/ui"
import { OtaUpdates } from "@app-factory/updates"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context"

import Config from "./config"
import { factoryConfig } from "./factory.config"
import { initI18n } from "./i18n"
import { AppNavigator } from "./navigators/AppNavigator"
import { useNavigationPersistence } from "./navigators/navigationUtilities"
import { ErrorBoundary } from "./screens/ErrorScreen/ErrorBoundary"
import { supabase } from "./services/supabase"
import { ThemeProvider } from "./theme/context"
import { customFontsToLoad } from "./theme/typography"
import { loadDateFnsLocale } from "./utils/formatDate"
import * as storage from "./utils/storage"

export const NAVIGATION_PERSISTENCE_KEY = "NAVIGATION_STATE"

// Crash reports and analytics start before the first render, so a launch crash is caught too.
initTelemetry(factoryConfig.telemetry)

// Web linking configuration
const prefix = Linking.createURL("/")
const config = {
  screens: {
    Onboarding: "welcome",
    Home: "",
    Editor: "edit/:templateId",
    Dump: "dump",
    Settings: "settings",
    SignIn: "sign-in",
    Paywall: "pro",
  },
}

/** Ties RevenueCat purchases, crash reports and analytics to the signed-in Supabase user. */
function PurchasesIdentity() {
  const { user } = useAuth()
  usePurchasesUser(user?.id)
  useTelemetryUser(user?.id)
  return null
}

/** Google ads for free users only: Pro removes them. Waits for purchases to load first. */
function FactoryAds({ children }: { children: ReactNode }) {
  const { isActive, loading } = useEntitlement()
  return (
    <AdsProvider config={factoryConfig.ads} adsFree={isActive || loading}>
      {children}
    </AdsProvider>
  )
}

/**
 * This is the root component of our app.
 * @param {AppProps} props - The props for the `App` component.
 * @returns {JSX.Element} The rendered `App` component.
 */
export function App() {
  const {
    initialNavigationState,
    onNavigationStateChange,
    isRestored: isNavigationStateRestored,
  } = useNavigationPersistence(storage, NAVIGATION_PERSISTENCE_KEY)

  const [areFontsLoaded, fontLoadError] = useFonts(customFontsToLoad)
  const [isI18nInitialized, setIsI18nInitialized] = useState(false)

  useEffect(() => {
    initI18n()
      .then(() => setIsI18nInitialized(true))
      .then(() => loadDateFnsLocale())
  }, [])

  // Before we show the app, we have to wait for our state to be ready.
  // In the meantime, don't render anything. This will be the background
  // color set in native by rootView's background color.
  // In iOS: application:didFinishLaunchingWithOptions:
  // In Android: https://stackoverflow.com/a/45838109/204044
  // You can replace with your own loading component if you wish.
  if (!isNavigationStateRestored || !isI18nInitialized || (!areFontsLoaded && !fontLoadError)) {
    return null
  }

  const linking = {
    prefixes: [prefix],
    config,
    // Email sign-in links (<scheme>://auth-callback) are handled by AuthProvider, not navigation.
    filter: (url: string) => !url.includes("auth-callback"),
  }

  // otherwise, we're ready to render the app. The outer ErrorBoundary catches errors in the
  // providers themselves, so one bad render shows the error screen instead of closing the app.
  return (
    <ErrorBoundary catchErrors={Config.catchErrors}>
      <OtaUpdates config={factoryConfig.updates}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <UIProvider appearance="light">
            <KeyboardProvider>
              <AuthProvider client={supabase} appSlug={factoryConfig.appSlug}>
                <PaywallProvider config={factoryConfig.paywall}>
                  <PurchasesIdentity />
                  <FactoryAds>
                    <ThemeProvider>
                      <AppNavigator
                        linking={linking}
                        initialState={initialNavigationState}
                        onStateChange={onNavigationStateChange}
                      />
                    </ThemeProvider>
                  </FactoryAds>
                </PaywallProvider>
              </AuthProvider>
            </KeyboardProvider>
          </UIProvider>
        </SafeAreaProvider>
      </OtaUpdates>
    </ErrorBoundary>
  )
}
