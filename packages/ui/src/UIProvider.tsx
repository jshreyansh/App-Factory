import { useEffect, type ReactNode } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { HeroUINativeProvider } from "heroui-native/provider"
import { Uniwind } from "uniwind"

/**
 * Put this once around the app, inside SafeAreaProvider. `appearance` locks the theme;
 * "system" follows the phone's light or dark setting.
 */
export function UIProvider({
  children,
  appearance = "system",
}: {
  children: ReactNode
  appearance?: "light" | "dark" | "system"
}) {
  useEffect(() => {
    Uniwind.setTheme(appearance)
  }, [appearance])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider config={{ textProps: { maxFontSizeMultiplier: 1.4 } }}>
        {children}
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  )
}
