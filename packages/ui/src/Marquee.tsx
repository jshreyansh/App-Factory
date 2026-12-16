import { useEffect, useState, type ReactNode } from "react"
import { View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"

/** Scrolls its children sideways forever, for showcase heroes. */
export function Marquee({
  children,
  speed = 28,
  gap = 0,
}: {
  children: ReactNode
  /** Points per second. */
  speed?: number
  gap?: number
}) {
  const [width, setWidth] = useState(0)
  const x = useSharedValue(0)

  useEffect(() => {
    if (!width) return
    x.value = 0
    x.value = withRepeat(
      withTiming(-(width + gap), {
        duration: ((width + gap) / speed) * 1000,
        easing: Easing.linear,
      }),
      -1,
      false,
    )
    return () => cancelAnimation(x)
  }, [width, speed, gap, x])

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }))

  return (
    <View
      style={{ overflow: "hidden" }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[{ flexDirection: "row", gap }, style]}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>{children}</View>
        <View>{children}</View>
      </Animated.View>
    </View>
  )
}
