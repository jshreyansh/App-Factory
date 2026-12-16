import type { ReactNode } from "react"
import { View } from "react-native"
import { Check } from "lucide-react-native"
import Animated, { ZoomIn, ZoomOut } from "react-native-reanimated"

import { cn } from "./cn"
import { Icon, type IconComponent } from "./Icon"
import { PressableScale } from "./PressableScale"
import { Text } from "./Text"

/**
 * A selectable card for onboarding questions and plan pickers.
 * It springs under the finger and shows a check when chosen.
 */
export function OptionCard({
  title,
  description,
  icon,
  emoji,
  selected,
  onPress,
  trailing,
  className,
  testID,
}: {
  title: string
  description?: string
  icon?: IconComponent
  emoji?: string
  selected: boolean
  onPress: () => void
  trailing?: ReactNode
  className?: string
  testID?: string
}) {
  return (
    <PressableScale
      testID={testID}
      haptic="select"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={title}
    >
      <View
        className={cn(
          "min-h-[64px] flex-row items-center gap-3.5 rounded-3xl border-2 bg-surface px-4 py-3.5",
          selected ? "border-foreground" : "border-transparent",
          className,
        )}
      >
        {emoji ? (
          <View className="size-11 items-center justify-center rounded-2xl bg-default">
            <Text className="text-[22px] leading-[28px]">{emoji}</Text>
          </View>
        ) : null}
        {icon ? (
          <View className="size-11 items-center justify-center rounded-2xl bg-default">
            <Icon as={icon} size={21} />
          </View>
        ) : null}
        <View className="flex-1 gap-0.5">
          <Text variant="subheading">{title}</Text>
          {description ? (
            <Text variant="caption" tone="muted">
              {description}
            </Text>
          ) : null}
        </View>
        {trailing}
        <View
          className={cn(
            "size-6 items-center justify-center rounded-full border-2",
            selected ? "border-foreground bg-foreground" : "border-border",
          )}
        >
          {selected ? (
            <Animated.View
              entering={ZoomIn.springify().damping(12)}
              exiting={ZoomOut.duration(120)}
            >
              <Icon as={Check} size={14} tone="background" strokeWidth={3} />
            </Animated.View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  )
}
