/**
 * The app navigator holds the app's screens. Home is the path map, Level plays one level;
 * SignIn and Paywall come from the shared auth and paywall packages.
 */
import { useAuth } from "@app-factory/auth"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"

import Config from "@/config"
import { factoryConfig } from "@/factory.config"
import { ErrorBoundary } from "@/screens/ErrorScreen/ErrorBoundary"
import { LevelScreen } from "@/screens/LevelScreen"
import { MapScreen } from "@/screens/MapScreen"
import { PaywallScreen } from "@/screens/PaywallScreen"
import { SignInScreen } from "@/screens/SignInScreen"
import { useAppTheme } from "@/theme/context"

import type { AppStackParamList, NavigationProps } from "./navigationTypes"
import { navigationRef, useBackButtonHandler } from "./navigationUtilities"

/**
 * This is a list of all the route names that will exit the app if the back button
 * is pressed while in that screen. Only affects Android.
 */
const exitRoutes = Config.exitRoutes

// Documentation: https://reactnavigation.org/docs/stack-navigator/
const Stack = createNativeStackNavigator<AppStackParamList>()

const AppStack = () => {
  const { isSignedIn, enabled } = useAuth()
  // When sign-in is required (and set up), signed-out users only see the sign-in screen.
  const gateOnSignIn =
    factoryConfig.features.signIn && factoryConfig.auth.required && enabled && !isSignedIn

  const {
    theme: { colors },
  } = useAppTheme()

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        navigationBarColor: colors.background,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      {gateOnSignIn ? (
        <Stack.Screen name="SignIn" component={SignInScreen} />
      ) : (
        <>
          <Stack.Screen name="Home" component={MapScreen} />
          <Stack.Screen
            name="Level"
            component={LevelScreen}
            options={{ animation: "slide_from_bottom", gestureEnabled: false }}
          />
          <Stack.Screen
            name="SignIn"
            component={SignInScreen}
            options={{ presentation: "modal" }}
          />
          <Stack.Screen
            name="Paywall"
            component={PaywallScreen}
            options={{ presentation: "modal" }}
          />
        </>
      )}

      {/** 🔥 Your screens go here */}
      {/* IGNITE_GENERATOR_ANCHOR_APP_STACK_SCREENS */}
    </Stack.Navigator>
  )
}

export const AppNavigator = (props: NavigationProps) => {
  const { navigationTheme } = useAppTheme()

  useBackButtonHandler((routeName) => exitRoutes.includes(routeName))

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme} {...props}>
      <ErrorBoundary catchErrors={Config.catchErrors}>
        <AppStack />
      </ErrorBoundary>
    </NavigationContainer>
  )
}
