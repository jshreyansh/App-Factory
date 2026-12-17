import { Tabs } from "heroui-native"

import { cn } from "./cn"
import { haptics } from "./haptics"

export interface SegmentedItem<T extends string> {
  value: T
  label: string
}

/** A segmented control on HeroUI's animated tabs. */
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
    <Tabs
      value={value}
      onValueChange={(v) => {
        haptics.select()
        onChange(v as T)
      }}
      className={className}
    >
      <Tabs.List className="w-full">
        <Tabs.Indicator />
        {items.map((item) => (
          <Tabs.Trigger key={item.value} value={item.value} className="flex-1">
            <Tabs.Label className={cn("font-sans-semibold text-[14px]")}>{item.label}</Tabs.Label>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  )
}
