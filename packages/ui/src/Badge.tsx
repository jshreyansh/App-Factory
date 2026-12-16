import { View } from "react-native"

import { BrandGradient } from "./BrandGradient"
import { cn } from "./cn"
import { Icon, type IconComponent, type IconTone } from "./Icon"
import { Text } from "./Text"

type Tone = "brand" | "neutral" | "inverse" | "soft" | "glass"

const box: Record<Tone, string> = {
  brand: "",
  neutral: "bg-default",
  inverse: "bg-foreground",
  soft: "bg-brand-soft",
  glass: "bg-black/45",
}
const textTone: Record<Tone, "onBrand" | "default" | "inverse" | "brand"> = {
  brand: "onBrand",
  neutral: "default",
  inverse: "inverse",
  soft: "brand",
  glass: "onBrand",
}
const iconTone: Record<Tone, IconTone> = {
  brand: "brand-foreground",
  neutral: "foreground",
  inverse: "background",
  soft: "brand",
  glass: "brand-foreground",
}

/** A small pill label, like PRO or NEW. */
export function Badge({
  label,
  tone = "brand",
  icon,
  className,
}: {
  label: string
  tone?: Tone
  icon?: IconComponent
  className?: string
}) {
  const content = (
    <>
      {icon ? <Icon as={icon} size={11} tone={iconTone[tone]} strokeWidth={2.5} /> : null}
      <Text variant="overline" tone={textTone[tone]} className="text-[10px] tracking-[1.2px]">
        {label}
      </Text>
    </>
  )
  const layout = "flex-row items-center gap-1 rounded-full px-2.5 py-1 overflow-hidden"
  if (tone === "brand") {
    return (
      <View className={cn("self-start overflow-hidden rounded-full", className)}>
        <BrandGradient angle="horizontal">
          <View className={layout}>{content}</View>
        </BrandGradient>
      </View>
    )
  }
  return <View className={cn("self-start", layout, box[tone], className)}>{content}</View>
}
