/**
 * The app navigator holds the app's screens. Home is the main screen; SignIn and Paywall
 * come from the shared auth and paywall packages.
 */
import { useAuth } from "@app-factory/auth"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"

import { CoachLabScreen } from "@/coachlab/CoachLabScreen"
import Config from "@/config"
import { PracticeScreen } from "@/dance/PracticeScreen"
import { ReviewScreen } from "@/dance/ReviewScreen"
import { hasSeenIntro } from "@/dance/sessions"
import { ShareScreen } from "@/dance/ShareScreen"
import { factoryConfig } from "@/factory.config"
import { ErrorBoundary } from "@/screens/ErrorScreen/ErrorBoundary"
import { HomeScreen } from "@/screens/HomeScreen"
import { IntroScreen } from "@/screens/IntroScreen"
import { PaywallScreen } from "@/screens/PaywallScreen"
import { SettingsScreen } from "@/screens/SettingsScreen"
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
  const gateOnSignIn = factoryConfig.auth.required && enabled && !isSignedIn

  const {
    theme: { colors },
  } = useAppTheme()

  return (
    <Stack.Navigator
      initialRouteName={gateOnSignIn ? "SignIn" : hasSeenIntro() ? "Home" : "Intro"}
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
          <Stack.Screen name="Intro" component={IntroScreen} />
          <Stack.Screen name="Home" component={HomeScreen} />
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

      {/* No swipe-back on the player: it fights the timeline handles at the screen edge. */}
      <Stack.Screen
        name="Practice"
        component={PracticeScreen}
        options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
      />
      <Stack.Screen
        name="Review"
        component={ReviewScreen}
        options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="Share"
        component={ShareScreen}
        options={{ presentation: "fullScreenModal", animation: "slide_from_bottom" }}
      />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen
        name="CoachLab"
        component={CoachLabScreen}
        options={{ presentation: "fullScreenModal", gestureEnabled: false }}
      />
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
