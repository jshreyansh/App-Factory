import { ErrorInfo } from "react"
// The crash screen uses plain React Native text on purpose: it must still draw when the theme,
// fonts or styling are what broke.
// eslint-disable-next-line no-restricted-imports
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

export interface ErrorDetailsProps {
  error: Error
  errorInfo: ErrorInfo | null
  onReset(): void
}

// Plain React Native only: this screen must still draw when fonts, the theme or the
// design system are what failed, so it uses no providers, no className and no custom fonts.
const PAPER = "#f4efe7"
const INK = "#16130f"
const MUTED = "#8a8075"
const CARD = "#ede6db"
const ON_INK = "#fbf7f1"

/** What people see instead of a crash when something in the app throws. */
export function ErrorDetails(props: ErrorDetailsProps) {
  const message = `${props.error?.message ?? props.error}`.trim()
  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          Fotodrop hit a problem and stopped this screen. Your saved posts are safe. Tap below to
          start again.
        </Text>
      </View>

      <ScrollView style={styles.details} contentContainerStyle={styles.detailsContent}>
        <Text selectable style={styles.message}>
          {message}
        </Text>
        <Text selectable style={styles.stack}>
          {`${props.errorInfo?.componentStack ?? ""}`.trim()}
        </Text>
      </ScrollView>

      <Pressable accessibilityRole="button" onPress={props.onReset} style={styles.button}>
        <Text style={styles.buttonLabel}>Start again</Text>
      </Pressable>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  body: { color: MUTED, fontSize: 16, lineHeight: 22, textAlign: "center" },
  button: {
    alignItems: "center",
    backgroundColor: INK,
    borderRadius: 999,
    marginHorizontal: 24,
    marginTop: 16,
    paddingVertical: 16,
  },
  buttonLabel: { color: ON_INK, fontSize: 16, fontWeight: "600" },
  details: {
    backgroundColor: CARD,
    borderRadius: 16,
    flex: 1,
    marginHorizontal: 24,
    marginTop: 24,
  },
  detailsContent: { gap: 8, padding: 16 },
  message: { color: INK, fontSize: 14, fontWeight: "600" },
  root: { backgroundColor: PAPER, flex: 1, paddingBottom: 16 },
  stack: { color: MUTED, fontSize: 11 },
  title: { color: INK, fontSize: 26, fontWeight: "700", textAlign: "center" },
  top: { alignItems: "center", gap: 10, paddingHorizontal: 32, paddingTop: 48 },
})
