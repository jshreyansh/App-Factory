import { ComponentProps } from "react"
import { NavigationContainer } from "@react-navigation/native"
import { NativeStackScreenProps } from "@react-navigation/native-stack"

// App Stack Navigator types
export type AppStackParamList = {
  Intro: undefined
  Home: undefined
  SignIn: undefined
  Paywall: undefined
  Practice: {
    sessionId: string
    step?: number
    abStart?: number
    abEnd?: number
    /** Set by Compare's Retake: open the ready card straight away. */
    retake?: number
    /** Set by Compare's Drill this step: practise at this speed. */
    speed?: number
  }
  Review: { sessionId: string; takeId?: string }
  Share: { sessionId: string; takeId?: string }
  Settings: undefined
  /** Lab build only: Apple 3D body pose with a live 3D figure. */
  CoachLab: undefined
}

export type AppStackScreenProps<T extends keyof AppStackParamList> = NativeStackScreenProps<
  AppStackParamList,
  T
>

export interface NavigationProps extends Partial<
  ComponentProps<typeof NavigationContainer<AppStackParamList>>
> {}
