import type { ReactNode } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { cn } from "./cn"
import { useThemeColor } from "./Icon"

/**
 * A sheet that slides up over the current screen. Render it last in the screen and
 * control it with `visible`. For long or draggable sheets, use HeroUI's BottomSheet.
 */
export function Sheet({
  visible,
  onClose,
  dismissible = true,
  children,
  className,
}: {
  visible: boolean
  onClose?: () => void
  /** When false, tapping outside does nothing (for work in progress). */
  dismissible?: boolean
  children: ReactNode
  className?: string
}) {
  const insets = useSafeAreaInsets()
  const backdrop = useThemeColor("foreground")
  const surface = useThemeColor("background")
  if (!visible) return null

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(180)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable
          accessibilityLabel="Close"
          disabled={!dismissible}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: backdrop, opacity: 0.32 }]}
        />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.springify().damping(22).stiffness(200)}
        exiting={SlideOutDown.duration(220)}
        style={[styles.panel, { backgroundColor: surface, paddingBottom: insets.bottom + 16 }]}
      >
        <View className="mb-3 h-1.5 w-10 self-center rounded-full bg-foreground/15" />
        <View className={cn("w-full max-w-[560px] self-center gap-4 px-6", className)}>
          {children}
        </View>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    bottom: 0,
    left: 0,
    paddingTop: 10,
    position: "absolute",
    right: 0,
  },
})
