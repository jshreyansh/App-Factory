import { Text as RNText, type TextProps as RNTextProps } from "react-native"

import { cn, tv, type VariantProps } from "./cn"

const text = tv({
  base: "text-foreground",
  variants: {
    variant: {
      /** Big editorial headline, for onboarding and paywalls. */
      display: "font-display text-[46px] leading-[48px] tracking-[-0.5px]",
      /** Screen titles. */
      title: "font-display text-[36px] leading-[40px] tracking-[-0.3px]",
      /** Card and sheet titles. */
      heading: "font-display text-[27px] leading-[31px]",
      subheading: "font-sans-semibold text-[17px] leading-[22px]",
      body: "font-sans text-[16px] leading-[23px]",
      label: "font-sans-medium text-[14px] leading-[19px]",
      caption: "font-sans text-[13px] leading-[18px]",
      overline: "font-sans-semibold text-[11px] leading-[14px] uppercase tracking-[1.4px]",
    },
    tone: {
      default: "",
      muted: "text-muted",
      brand: "text-brand",
      inverse: "text-background",
      danger: "text-danger",
      onBrand: "text-brand-foreground",
    },
    align: { left: "text-left", center: "text-center", right: "text-right" },
  },
  defaultVariants: { variant: "body", tone: "default" },
})

export type TextProps = RNTextProps & VariantProps<typeof text> & { className?: string }

/** The factory's type scale. Fonts and colours come from the app's theme. */
export function Text({ variant, tone, align, className, ...rest }: TextProps) {
  return <RNText className={cn(text({ variant, tone, align }), className)} {...rest} />
}
