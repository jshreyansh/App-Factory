import { useEffect, useState } from "react"
import { View } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated"

import { BrandGradient } from "./BrandGradient"
import { cn } from "./cn"
import { useThemeColor } from "./Icon"
import { springs } from "./motion"

/** A thin bar that springs to `value` (0 to 1), filled with the brand gradient. */
export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const [width, setWidth] = useState(0)
  const progress = useSharedValue(0)

  useEffect(() => {
    progress.value = withSpring(Math.max(0, Math.min(1, value)), springs.settle)
  }, [value, progress])

  const fill = useAnimatedStyle(() => ({ width: progress.value * width }))

  return (
    <View
      className={cn("h-1.5 overflow-hidden rounded-full bg-default", className)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    >
      <Animated.View style={[{ height: "100%", borderRadius: 999, overflow: "hidden" }, fill]}>
        <BrandGradient angle="horizontal" style={{ flex: 1 }} />
      </Animated.View>
    </View>
  )
}

/** Dots for steps or pages; the current one stretches into a pill. */
export function StepDots({
  count,
  index,
  className,
}: {
  count: number
  index: number
  className?: string
}) {
  return (
    <View className={cn("flex-row items-center justify-center gap-1.5", className)}>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} active={i === index} />
      ))}
    </View>
  )
}

function Dot({ active }: { active: boolean }) {
  const w = useSharedValue(active ? 18 : 6)
  useEffect(() => {
    w.value = withSpring(active ? 18 : 6, springs.settle)
  }, [active, w])
  const color = useThemeColor("foreground")
  const style = useAnimatedStyle(() => ({ width: w.value }))
  return (
    <Animated.View
      style={[
        {
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
          opacity: active ? 1 : 0.2,
        },
        style,
      ]}
    />
  )
}
