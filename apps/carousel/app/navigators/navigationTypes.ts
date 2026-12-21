import { ComponentProps } from "react"
import { NavigationContainer } from "@react-navigation/native"
import { NativeStackScreenProps } from "@react-navigation/native-stack"

import type { CollageStyle } from "@/carousel/collage"
import type { PhotoSource } from "@/carousel/project"

// App Stack Navigator types

/** Where the paywall was opened from. Sent with every paywall and purchase event. */
export type PaywallSource =
  "onboarding" | "home_button" | "feed_card" | "export_locked" | "remove_watermark" | "settings"

export type AppStackParamList = {
  Onboarding: undefined
  Home: undefined
  /**
   * autoPick opens the photo picker as soon as the editor opens. collage and photos open a
   * collage or photo dump of those photos instead of a template.
   */
  Editor: {
    templateId: string
    autoPick?: boolean
    collage?: CollageStyle
    photos?: PhotoSource[]
  }
  /** Picks many photos and shows the ways they can be posted */
  Dump: { style?: CollageStyle } | undefined
  Settings: undefined
  SignIn: undefined
  /** source says what opened the paywall, for the funnel in analytics. */
  Paywall: { source?: PaywallSource } | undefined
  // IGNITE_GENERATOR_ANCHOR_APP_STACK_PARAM_LIST
}

export type AppStackScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>

export interface NavigationProps extends Partial<
  ComponentProps<typeof NavigationContainer<AppStackParamList>>
> {}
