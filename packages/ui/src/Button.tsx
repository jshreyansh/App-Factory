import { ActivityIndicator } from "react-native"
import { Button as HeroButton } from "heroui-native"

import { cn } from "./cn"
import { haptics, type HapticKind } from "./haptics"
import { Icon, useThemeColor, type IconComponent, type IconTone } from "./Icon"

type Variant = "primary" | "secondary" | "tertiary" | "outline" | "ghost" | "danger" | "brand"

export type ButtonProps = {
  label: string
  onPress?: () => void
  size?: "sm" | "md" | "lg"
  isDisabled?: boolean
  className?: string
  testID?: string
  accessibilityLabel?: string
  variant?: Variant
  icon?: IconComponent
  iconRight?: IconComponent
  isLoading?: boolean
  haptic?: HapticKind | false
  labelClassName?: string
}

const toneFor: Record<Variant, IconTone> = {
  primary: "accent-foreground",
  brand: "brand-foreground",
  danger: "brand-foreground",
  secondary: "foreground",
  tertiary: "foreground",
  outline: "foreground",
  ghost: "foreground",
}

/**
 * HeroUI's button with the factory's fonts, icons, loading state and haptics.
 * `brand` fills it with the app's signature colour.
 */
export function Button({
  label,
  variant = "primary",
  size = "lg",
  icon,
  iconRight,
  isLoading,
  isDisabled,
  haptic,
  onPress,
  className,
  labelClassName,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const tone = toneFor[variant]
  const spinnerColor = useThemeColor(tone)
  const iconSize = size === "sm" ? 16 : 19
  const feel = haptic ?? (variant === "primary" || variant === "brand" ? "press" : "tap")

  return (
    <HeroButton
      variant={variant === "brand" ? "primary" : variant}
      size={size}
      isDisabled={isDisabled || isLoading}
      className={cn(variant === "brand" && "bg-brand", className)}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        if (feel) haptics[feel]()
        onPress?.()
      }}
    >
      {isLoading ? (
        <ActivityIndicator color={spinnerColor} />
      ) : (
        <>
          {icon ? <Icon as={icon} size={iconSize} tone={tone} strokeWidth={2} /> : null}
          <HeroButton.Label
            className={cn(
              "font-sans-semibold",
              variant === "brand" && "text-brand-foreground",
              labelClassName,
            )}
          >
            {label}
          </HeroButton.Label>
          {iconRight ? <Icon as={iconRight} size={iconSize} tone={tone} strokeWidth={2} /> : null}
        </>
      )}
    </HeroButton>
  )
}
