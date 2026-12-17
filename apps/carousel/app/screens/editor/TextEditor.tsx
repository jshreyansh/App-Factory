import { useEffect, useState, type ReactNode } from "react"
/* eslint-disable no-restricted-imports */
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
} from "react-native"
/* eslint-enable no-restricted-imports */
import { Icon, PressableScale, Text, cn, haptics } from "@app-factory/ui"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { FONT_KEYS, fontInfo, TEXT_COLORS, type FontKey } from "@/carousel/fonts"
import type { TextStyleChoice } from "@/carousel/layout"

export interface TextDraft {
  words: string
  font: FontKey
  color: string
  align: "left" | "center" | "right"
}

const ALIGN_NEXT = { left: "center", center: "right", right: "left" } as const
const BACKDROP = "rgba(10,8,14,0.78)"
const WHITE = "#FFFFFF"
const INK = "#111111"
const FAINT = "rgba(255,255,255,0.7)"
const PILL = "rgba(255,255,255,0.12)"
const CLEAR = "transparent"

/**
 * Full-screen text typing, the way Instagram, InShot and PicsArt do it: the slides dim,
 * the words sit big in the middle in their own font, and the font, colour and alignment
 * sit just above the keyboard. Done keeps the words; Cancel leaves everything as it was.
 */
export function TextEditor({
  visible,
  initial,
  title,
  onCancel,
  onDone,
}: {
  visible: boolean
  initial: TextDraft
  /** "Add text" or "Edit text", read out to screen readers */
  title: string
  onCancel: () => void
  onDone: (draft: TextDraft) => void
}) {
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState(initial)
  const [strip, setStrip] = useState<"fonts" | "colours">("fonts")

  // Starts from the text being edited each time it opens.
  useEffect(() => {
    if (visible) {
      setDraft(initial)
      setStrip("fonts")
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  const info = fontInfo(draft.font)
  const shown = draft.color === "ink" ? WHITE : draft.color
  const set = (change: Partial<TextDraft>) => setDraft((d) => ({ ...d, ...change }))

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={[styles.backdrop, { paddingTop: insets.top + 8 }]} testID="text-editor">
        <View style={styles.bar}>
          <Pressable
            testID="text-editor-cancel"
            accessibilityRole="button"
            onPress={onCancel}
            hitSlop={10}
          >
            <RNText style={styles.barText}>Cancel</RNText>
          </Pressable>
          <RNText accessibilityRole="header" style={styles.barTitle}>
            {title}
          </RNText>
          <Pressable
            testID="text-editor-done"
            accessibilityRole="button"
            onPress={() => {
              haptics.tap()
              onDone(draft)
            }}
            hitSlop={10}
            style={styles.done}
          >
            <RNText style={styles.doneText}>Done</RNText>
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={styles.typing} onPress={() => undefined} accessible={false}>
            <TextInput
              testID="text-editor-input"
              value={draft.words}
              onChangeText={(words) => set({ words })}
              autoFocus
              multiline
              placeholder="Type something"
              placeholderTextColor="rgba(255,255,255,0.45)"
              selectionColor={WHITE}
              accessibilityLabel="Words"
              style={[
                styles.input,
                {
                  fontFamily: info.family,
                  lineHeight: 34 * (info.leading ?? 1.2),
                  color: shown,
                  textAlign: draft.align,
                },
              ]}
            />
          </Pressable>

          <View style={styles.tools}>
            <View style={styles.toolRow}>
              <ToolButton
                testID="text-editor-align"
                label={`Align ${draft.align}, tap to change`}
                onPress={() => set({ align: ALIGN_NEXT[draft.align] })}
              >
                <Icon name={`align-${draft.align}`} size={20} color={WHITE} />
              </ToolButton>
              <ToolButton
                testID="text-editor-fonts"
                label="Fonts"
                on={strip === "fonts"}
                onPress={() => setStrip("fonts")}
              >
                <RNText style={[styles.aa, { fontFamily: info.family }]}>Aa</RNText>
              </ToolButton>
              <ToolButton
                testID="text-editor-colours"
                label="Colours"
                on={strip === "colours"}
                onPress={() => setStrip("colours")}
              >
                <View style={[styles.dot, { backgroundColor: shown }]} />
              </ToolButton>
            </View>

            <ScrollView
              horizontal
              keyboardShouldPersistTaps="always"
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
            >
              {strip === "fonts"
                ? FONT_KEYS.map((k) => {
                    const f = fontInfo(k)
                    const on = draft.font === k
                    return (
                      <PressableScale
                        key={k}
                        testID={`text-editor-font-${k}`}
                        haptic="select"
                        accessibilityLabel={f.pro ? `${f.label} font, Pro` : `${f.label} font`}
                        accessibilityState={{ selected: on }}
                        onPress={() => set({ font: k })}
                      >
                        <View style={[styles.fontPill, on && styles.fontPillOn]}>
                          <RNText
                            numberOfLines={1}
                            style={[
                              styles.fontPillText,
                              on ? styles.fontPillTextOn : null,
                              { fontFamily: f.family },
                            ]}
                          >
                            {f.label}
                          </RNText>
                        </View>
                      </PressableScale>
                    )
                  })
                : TEXT_COLORS.map((c) => {
                    const on = draft.color === c
                    return (
                      <PressableScale
                        key={c}
                        testID={`text-editor-colour-${c}`}
                        haptic="select"
                        accessibilityLabel={c === "ink" ? "Slide's own colour" : `Colour ${c}`}
                        accessibilityState={{ selected: on }}
                        onPress={() => set({ color: c })}
                      >
                        <View style={[styles.swatchRing, on && styles.swatchRingOn]}>
                          <View
                            style={[styles.swatch, { backgroundColor: c === "ink" ? WHITE : c }]}
                          >
                            {c === "ink" ? (
                              <Text variant="caption" className="text-[10px] text-black">
                                Auto
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      </PressableScale>
                    )
                  })}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

function ToolButton({
  children,
  label,
  on,
  onPress,
  testID,
}: {
  children: ReactNode
  label: string
  on?: boolean
  onPress: () => void
  testID?: string
}) {
  return (
    <PressableScale
      testID={testID}
      haptic="select"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={onPress}
    >
      <View
        className={cn(
          "size-10 items-center justify-center rounded-full",
          on ? "bg-white/25" : "bg-white/10",
        )}
      >
        {children}
      </View>
    </PressableScale>
  )
}

/** The draft for a text, from what the project holds now. */
export function textDraft(
  words: string,
  style: TextStyleChoice | undefined,
  fallback: { font?: FontKey; align?: "left" | "center" | "right" },
): TextDraft {
  return {
    words,
    font: style?.font ?? fallback.font ?? "sans",
    color: style?.color ?? "ink",
    align: style?.align ?? fallback.align ?? "center",
  }
}

const styles = StyleSheet.create({
  aa: { color: WHITE, fontSize: 17 },
  backdrop: { backgroundColor: BACKDROP, flex: 1 },
  bar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  barText: { color: WHITE, fontSize: 17 },
  barTitle: { color: FAINT, fontSize: 15 },
  done: { backgroundColor: WHITE, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7 },
  doneText: { color: INK, fontSize: 16, fontWeight: "600" },
  dot: { borderColor: WHITE, borderRadius: 999, borderWidth: 2, height: 20, width: 20 },
  flex: { flex: 1 },
  fontPill: {
    backgroundColor: PILL,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fontPillOn: { backgroundColor: WHITE },
  fontPillText: { color: WHITE, fontSize: 15 },
  fontPillTextOn: { color: INK },
  input: { fontSize: 34, maxHeight: "100%", minWidth: "60%", paddingHorizontal: 24 },
  strip: { alignItems: "center", gap: 8, paddingHorizontal: 16 },
  swatch: {
    alignItems: "center",
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  swatchRing: { borderColor: CLEAR, borderRadius: 999, borderWidth: 2, padding: 2 },
  swatchRingOn: { borderColor: WHITE },
  toolRow: { flexDirection: "row", gap: 10, justifyContent: "center" },
  tools: { gap: 12, paddingBottom: Platform.OS === "ios" ? 10 : 14 },
  typing: { flex: 1, justifyContent: "center" },
})
