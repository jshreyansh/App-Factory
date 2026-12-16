import { Host, Picker, Text } from "@expo/ui/swift-ui";
import { pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { View } from "react-native";

import { haptics } from "./haptics";
import type { SegmentedItem } from "./Segmented";

export type { SegmentedItem } from "./Segmented";

/** Room for the system control at every text size we use (iOS 26 draws it about 36pt tall). */
const SEGMENTED_HEIGHT = 40;

/** iPhone: the system segmented control (SwiftUI Picker, segmented style). */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  className,
}: {
  items: SegmentedItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View className={className}>
      {/* A fixed height, and no safe-area insets: inside a scroll view the hosting view otherwise
          measured short and pushed the control down over whatever came next. */}
      <Host
        ignoreSafeArea="all"
        style={{ width: "100%", height: SEGMENTED_HEIGHT }}
      >
        <Picker
          selection={value}
          onSelectionChange={(next: string) => {
            haptics.select();
            onChange(next as T);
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
  );
}
