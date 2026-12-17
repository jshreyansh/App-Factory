import { useEffect, useRef, type ReactNode } from "react"
import { View } from "react-native"
import { TrueSheet } from "@lodev09/react-native-true-sheet"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { cn } from "./cn"
import { useThemeColor } from "./Icon"

/**
 * The system sheet on iPhone and Android (UISheetPresentationController and Material's
 * bottom sheet, through TrueSheet). It sizes itself to its content. The web preview draws
 * the same sheet in JS (Sheet.tsx).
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
  /** When false, the sheet can't be swiped or tapped away (for work in progress). */
  dismissible?: boolean
  children: ReactNode
  className?: string
}) {
  const sheet = useRef<TrueSheet>(null)
  const insets = useSafeAreaInsets()
  const surface = useThemeColor("background")

  useEffect(() => {
    if (visible) sheet.current?.present().catch(() => undefined)
    else sheet.current?.dismiss().catch(() => undefined)
  }, [visible])

  return (
    <TrueSheet
      ref={sheet}
      detents={["auto"]}
      cornerRadius={32}
      grabber
      dismissible={dismissible}
      draggable={dismissible}
      backgroundColor={surface}
      onDidDismiss={() => {
        if (visible) onClose?.()
      }}
    >
      <View
        className={cn("w-full max-w-[560px] self-center gap-4 px-6 pt-7", className)}
        style={{ paddingBottom: insets.bottom + 16 }}
      >
        {children}
      </View>
    </TrueSheet>
  )
}
