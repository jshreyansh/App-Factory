import { Platform } from "react-native"
import { Easing, FadeIn, FadeInDown, FadeOut } from "react-native-reanimated"

/** Shared springs, so every app moves the same way. */
export const springs = {
  /** Press feedback: quick and tight. */
  press: { damping: 18, stiffness: 420, mass: 0.6 },
  /** Things settling into place. */
  settle: { damping: 20, stiffness: 220, mass: 0.9 },
  /** A little bounce, for success moments. */
  pop: { damping: 11, stiffness: 260, mass: 0.8 },
} as const

export const durations = { fast: 160, base: 260, slow: 420 } as const

export const easing = Easing.bezier(0.22, 1, 0.36, 1)

/**
 * Entering animation for a list item or section; pass its index to stagger.
 * Off on web, where a screen that mounts hidden (under a modal) can keep its half-run layout.
 */
export function enterUp(index = 0) {
  if (Platform.OS === "web") return undefined
  return FadeInDown.delay(60 * index)
    .duration(durations.slow)
    .easing(easing)
    .withInitialValues({ transform: [{ translateY: 14 }] })
}

export const enterFade = FadeIn.duration(durations.base)
export const exitFade = FadeOut.duration(durations.fast)
