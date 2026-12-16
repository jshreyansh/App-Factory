import type { ReactNode } from "react"
import { ScrollView, View, type ScrollViewProps } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { cn } from "./cn"

/**
 * A full screen on the theme background, clear of the notch and home bar.
 * `scroll` makes the body scroll; `header` and `footer` stay put; `overlay` covers it all.
 */
export function Screen({
  children,
  header,
  footer,
  overlay,
  scroll,
  className,
  contentClassName,
  edges = ["top", "bottom"],
  scrollProps,
}: {
  children?: ReactNode
  header?: ReactNode
  footer?: ReactNode
  /** Drawn over the whole screen, outside the scroll: sheets and dialogs go here. */
  overlay?: ReactNode
  scroll?: boolean
  className?: string
  contentClassName?: string
  edges?: ("top" | "bottom")[]
  scrollProps?: ScrollViewProps
}) {
  const insets = useSafeAreaInsets()
  const top = edges.includes("top") ? insets.top : 0
  const bottom = edges.includes("bottom") ? insets.bottom : 0
  const body = cn("w-full max-w-[560px] self-center px-5", contentClassName)

  return (
    <View className={cn("flex-1 bg-background", className)} style={{ paddingTop: top }}>
      {header}
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          {...scrollProps}
          contentContainerStyle={{ paddingBottom: footer ? 24 : bottom + 32 }}
        >
          <View className={body}>{children}</View>
        </ScrollView>
      ) : (
        <View className={cn("flex-1", body)}>{children}</View>
      )}
      {footer ? (
        <View
          className="w-full max-w-[560px] self-center px-5 pt-3"
          style={{ paddingBottom: bottom + 12 }}
        >
          {footer}
        </View>
      ) : null}
      {overlay}
    </View>
  )
}
