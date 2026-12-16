import { Host, Picker, Text } from "@expo/ui/swift-ui"
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers"
import { View } from "react-native"

import { haptics } from "./haptics"
import type { SegmentedItem } from "./Segmented"

export type { SegmentedItem } from "./Segmented"

/** iPhone: the system segmented control (SwiftUI Picker, segmented style). */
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
  return (
    <View className={className}>
      <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <Picker
          selection={value}
          onSelectionChange={(next: string) => {
            haptics.select()
            onChange(next as T)
          }}
          modifiers={[pickerStyle("segmented")]}
        >
          {items.map((item) => (
            <Text key={item.value} modifiers={[tag(item.value)]}>
              {item.label}
            </Text>
          ))}
        </Picker>
      </Host>
    </View>
  )
}
