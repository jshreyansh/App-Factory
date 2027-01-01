import { FC, useCallback, useMemo, useRef } from "react"
import { StyleSheet, View } from "react-native"
import * as Haptics from "expo-haptics"
import { captureError, track } from "@app-factory/telemetry"
import { WebView, type WebViewMessageEvent } from "react-native-webview"

import type { AppStackScreenProps } from "@/navigators/navigationTypes"
import { load, save } from "@/utils/storage"
import {
  bootScript,
  cleanProgress,
  parseWorldMessage,
  PROGRESS_KEY,
  type HapticKind,
} from "@/world/bridge"
import { WORLD_HTML } from "@/world/worldHtml"

interface HomeScreenProps extends AppStackScreenProps<"Home"> {}

const INK = "#07090f"

const safe = (p: Promise<void>) => p.catch(() => {})
const HAPTIC: Record<HapticKind, () => void> = {
  light: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  medium: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
}

/**
 * Lantern's one screen: the walkable 3D library, drawn with three.js inside a WebView.
 * The page runs fully offline; progress is saved in MMKV through the bridge.
 */
export const HomeScreen: FC<HomeScreenProps> = function HomeScreen() {
  const ref = useRef<WebView>(null)
  // Read once on mount: the page keeps its own copy while it runs.
  const injected = useMemo(() => bootScript(cleanProgress(load(PROGRESS_KEY))), [])

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    const msg = parseWorldMessage(e.nativeEvent.data)
    if (!msg) return
    switch (msg.t) {
      case "save":
        save(PROGRESS_KEY, msg.prog)
        break
      case "haptic":
        HAPTIC[msg.k]()
        break
      case "event":
        track(msg.name, msg.props)
        break
      case "ready":
        track("world_ready")
        break
      case "error":
        captureError(new Error(`World failed to start: ${msg.what}`))
        break
    }
  }, [])

  const onTerminate = useCallback(() => {
    // iOS can drop the WebView's process under memory pressure; reload keeps the library alive.
    track("world_reload")
    ref.current?.reload()
  }, [])

  return (
    <View style={styles.root}>
      <WebView
        ref={ref}
        style={styles.web}
        source={{ html: WORLD_HTML, baseUrl: "https://lantern.local/" }}
        originWhitelist={["*"]}
        injectedJavaScriptBeforeContentLoaded={injected}
        onMessage={onMessage}
        onContentProcessDidTerminate={onTerminate}
        onShouldStartLoadWithRequest={(req) =>
          req.url.startsWith("https://lantern.local/") || req.url === "about:blank"
        }
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        allowsLinkPreview={false}
        textInteractionEnabled={false}
        setSupportMultipleWindows={false}
        javaScriptEnabled
        domStorageEnabled
        hideKeyboardAccessoryView
        keyboardDisplayRequiresUserAction={false}
        webviewDebuggingEnabled={__DEV__}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { backgroundColor: INK, flex: 1 },
  web: { backgroundColor: INK, flex: 1 },
})
