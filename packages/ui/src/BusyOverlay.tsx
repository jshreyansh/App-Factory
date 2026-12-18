import { ActivityIndicator, View } from "react-native"
import Animated from "react-native-reanimated"

import { useThemeColor } from "./Icon"
import { enterFade, exitFade } from "./motion"
import { Text } from "./Text"

/**
 * A dimmed cover with a spinner and a short line, for work the user waits on
 * (photos being added, a template opening). It blocks taps until the work ends.
 * Put it in a Screen's `overlay` and render it only while busy. `detail` is an optional
 * second line that says why it can take a while.
 */
export function BusyOverlay({ label, detail }: { label: string; detail?: string }) {
  const color = useThemeColor("foreground")
  return (
    <Animated.View
      entering={enterFade}
      exiting={exitFade}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.32)",
        zIndex: 50,
      }}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      testID="busy-overlay"
    >
      <View className="min-w-[160px] items-center gap-3 rounded-3xl bg-background px-7 py-6 shadow-overlay">
        <ActivityIndicator size="large" color={color} />
        <Text variant="label">{label}</Text>
        {detail ? (
          <Text variant="caption" tone="muted" align="center" className="max-w-[220px]">
            {detail}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  )
}
