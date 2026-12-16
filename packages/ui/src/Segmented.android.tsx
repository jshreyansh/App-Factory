import { Host, Picker } from "@expo/ui/jetpack-compose"
import { View } from "react-native"

import { useThemeColor } from "./Icon"
import { haptics } from "./haptics"
import type { SegmentedItem } from "./Segmented"

export type { SegmentedItem } from "./Segmented"

/** Android: Material 3's segmented button row (Jetpack Compose), in the app's colours. */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: SegmentedItem<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  const ink = useThemeColor("foreground")
  const paper = useThemeColor("background")
  const muted = useThemeColor("muted")
  return (
    <View className={className}>
      <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <Picker
          variant="segmented"
          options={items.map((i) => i.label)}
          selectedIndex={Math.max(
            0,
            items.findIndex((i) => i.value === value),
          )}
          onOptionSelected={({ nativeEvent }) => {
            haptics.select()
            const next = items[nativeEvent.index]
            if (next) onChange(next.value)
          }}
          elementColors={{
            activeContainerColor: ink,
            activeContentColor: paper,
            activeBorderColor: ink,
            inactiveContainerColor: "transparent",
            inactiveContentColor: muted,
            inactiveBorderColor: muted,
          }}
        />
      </Host>
    </View>
  )
}
