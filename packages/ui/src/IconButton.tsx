import { StyleSheet, View } from "react-native"
import { BlurView } from "expo-blur"

import { cn, tv, type VariantProps } from "./cn"
import { Icon, type IconComponent, type IconTone } from "./Icon"
import { PressableScale, type PressableScaleProps } from "./PressableScale"

const button = tv({
  base: "items-center justify-center rounded-full overflow-hidden",
  variants: {
    variant: {
      surface: "bg-surface border border-border",
      soft: "bg-default",
      ghost: "",
      inverse: "bg-foreground",
      glass: "bg-white/40 border border-white/50",
    },
    size: { sm: "size-9", md: "size-11", lg: "size-14" },
  },
  defaultVariants: { variant: "surface", size: "md" },
})

const toneFor: Record<string, IconTone> = {
  surface: "foreground",
  soft: "foreground",
  ghost: "foreground",
  inverse: "background",
  glass: "foreground",
}

export type IconButtonProps = Omit<PressableScaleProps, "children"> &
  VariantProps<typeof button> & {
    icon: IconComponent
    /** Read by screen readers, since the button has no text. */
    accessibilityLabel: string
  }

/** A round button holding one icon. */
export function IconButton({ icon, variant, size, className, ...rest }: IconButtonProps) {
  const v = variant ?? "surface"
  const iconSize = size === "sm" ? 17 : size === "lg" ? 24 : 20
  return (
    <PressableScale scaleTo={0.9} hitSlop={8} {...rest}>
      <View className={cn(button({ variant: v, size }), className)}>
        {v === "glass" ? (
          <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
        ) : null}
        {/* Its own view keeps the icon above the blur on web. */}
        <View>
          <Icon as={icon} size={iconSize} tone={toneFor[v]} strokeWidth={2} />
        </View>
      </View>
    </PressableScale>
  )
}
