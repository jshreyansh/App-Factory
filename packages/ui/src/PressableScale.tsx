import type { ReactNode } from "react"
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated"

import { haptics, type HapticKind } from "./haptics"
import { springs } from "./motion"

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export type PressableScaleProps = Omit<PressableProps, "style" | "children"> & {
  children?: ReactNode
  className?: string
  style?: StyleProp<ViewStyle>
  /** How far it shrinks while pressed. */
  scaleTo?: number
  /** Haptic on press, or false for none. */
  haptic?: HapticKind | false
}

/** A pressable that springs down under the finger, with a light haptic. */
export function PressableScale({
  children,
  scaleTo = 0.97,
  haptic = "tap",
  onPressIn,
  onPressOut,
  onPress,
  style,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      style={[style, animated]}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, springs.press)
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, springs.settle)
        onPressOut?.(e)
      }}
      onPress={(e) => {
        if (haptic) haptics[haptic]()
        onPress?.(e)
      }}
    >
      {children}
    </AnimatedPressable>
  )
}
