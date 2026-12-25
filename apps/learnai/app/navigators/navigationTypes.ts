import { ComponentProps } from "react"
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs"
import {
  CompositeScreenProps,
  NavigationContainer,
  NavigatorScreenParams,
} from "@react-navigation/native"
import { NativeStackScreenProps } from "@react-navigation/native-stack"

// The tabs at the bottom of Home
export type TabParamList = {
  /** The path map. */
  Learn: undefined
  /** The road to AI Native: every world and what it makes you able to do. */
  Road: undefined
  /** Your rank, stats and what you know now. */
  Profile: undefined
}

// App Stack Navigator types
export type AppStackParamList = {
  /** The bottom tabs: Learn (the path map), Road and Profile. */
  Home: NavigatorScreenParams<TabParamList> | undefined
  /** One level of the path, by id. */
  Level: { id: number }
  SignIn: undefined
  Paywall: undefined
  // 🔥 Your screens go here
  // IGNITE_GENERATOR_ANCHOR_APP_STACK_PARAM_LIST
}

export type AppStackScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>

export interface NavigationProps extends Partial<
  ComponentProps<typeof NavigationContainer<AppStackParamList>>
> {}

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<AppStackParamList>
>
