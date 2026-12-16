import type { ReactNode } from "react"
import { View } from "react-native"
import { ChevronRight } from "lucide-react-native"

import { cn } from "./cn"
import { Icon, type IconComponent } from "./Icon"
import { PressableScale } from "./PressableScale"
import { Text } from "./Text"

/** A titled group of rows on one rounded surface, like iOS Settings. */
export function ListSection({
  title,
  children,
  className,
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <View className={cn("gap-2", className)}>
      {title ? (
        <Text variant="overline" tone="muted" className="px-1">
          {title}
        </Text>
      ) : null}
      <View className="overflow-hidden rounded-3xl bg-surface">{children}</View>
    </View>
  )
}

export function ListRow({
  title,
  description,
  icon,
  value,
  trailing,
  onPress,
  destructive,
  chevron = true,
  divider = true,
  testID,
}: {
  title: string
  description?: string
  icon?: IconComponent
  value?: string
  trailing?: ReactNode
  onPress?: () => void
  destructive?: boolean
  chevron?: boolean
  divider?: boolean
  testID?: string
}) {
  const row = (
    <View className="flex-row items-center gap-3.5 px-4 py-3.5">
      {icon ? (
        <View
          className={cn(
            "size-9 items-center justify-center rounded-xl",
            destructive ? "bg-danger/10" : "bg-default",
          )}
        >
          <Icon as={icon} size={18} tone={destructive ? "danger" : "foreground"} />
        </View>
      ) : null}
      <View className="flex-1 gap-0.5">
        <Text variant="body" tone={destructive ? "danger" : "default"} className="font-sans-medium">
          {title}
        </Text>
        {description ? (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="label" tone="muted">
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && chevron ? <Icon as={ChevronRight} size={18} tone="muted" /> : null}
    </View>
  )
  return (
    <View>
      {onPress ? (
        <PressableScale
          testID={testID}
          scaleTo={0.985}
          onPress={onPress}
          accessibilityLabel={title}
        >
          {row}
        </PressableScale>
      ) : (
        row
      )}
      {divider ? (
        <View className={cn("h-hairline bg-separator/50", icon ? "ml-[66px]" : "ml-4")} />
      ) : null}
    </View>
  )
}
