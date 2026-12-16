import type { ReactNode } from "react"
import { View } from "react-native"
import { ChevronLeft } from "lucide-react-native"

import { cn } from "./cn"
import { IconButton } from "./IconButton"
import { Text } from "./Text"

/** A compact bar: back button, centred title, and a slot on the right. */
export function TopBar({
  title,
  onBack,
  right,
  className,
}: {
  title?: string
  onBack?: () => void
  right?: ReactNode
  className?: string
}) {
  return (
    <View className={cn("h-14 flex-row items-center justify-between px-4", className)}>
      <View className="min-w-11 flex-row">
        {onBack ? (
          <IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={onBack} />
        ) : null}
      </View>
      {title ? (
        <Text variant="subheading" numberOfLines={1} className="flex-1 text-center">
          {title}
        </Text>
      ) : (
        <View className="flex-1" />
      )}
      <View className="min-w-11 flex-row justify-end">{right}</View>
    </View>
  )
}
