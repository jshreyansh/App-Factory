import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  PixelRatio,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { captureRef } from "react-native-view-shot"

import { CarouselSlide } from "@/carousel/CarouselSlide"
import { pickPhotos } from "@/carousel/pickPhotos"
import {
  exportSize,
  fillSlots,
  newProject,
  replacePhoto,
  shufflePhotos,
  SLIDE_SHAPES,
  EXPORT_WIDTH,
  type Project,
} from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { openInstagram, saveSlides } from "@/carousel/saveSlides"
import { getTemplate, photoSlots, textElements } from "@/carousel/templates"
import { Chip, PillButton, Text, TextInput, ui } from "@/carousel/ui"
import { PressableIcon } from "@/components/Icon"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface EditorScreenProps extends AppStackScreenProps<"Editor"> {}

type ExportState =
  | { step: "idle" }
  | { step: "rendering" }
  | { step: "done"; count: number }
  | { step: "failed"; message: string }

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

export const EditorScreen: FC<EditorScreenProps> = function EditorScreen({ navigation, route }) {
  const template = getTemplate(route.params.templateId)
  const slots = photoSlots(template)
  const texts = textElements(template)
  const { isActive } = useEntitlement()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()

  const [project, setProject] = useState<Project>(() => newProject(template, samplePhotos))
  const [usingSamples, setUsingSamples] = useState(true)
  const [exportState, setExportState] = useState<ExportState>({ step: "idle" })

  const previewWidth = Math.min(width * 0.78, 380)
  const watermark = !isActive

  const update = useCallback(
    (change: Partial<Project>) => setProject((p) => ({ ...p, ...change })),
    [],
  )

  async function addPhotos() {
    const picked = await pickPhotos(slots)
    if (picked.length === 0) return
    update({ photos: fillSlots(picked, slots) })
    setUsingSamples(false)
  }

  const onPressPhoto = useCallback(async (slot: number) => {
    const [photo] = await pickPhotos(1)
    if (photo) setProject((p) => ({ ...p, photos: replacePhoto(p.photos, slot, photo) }))
  }, [])

  function startExport() {
    if (template.pro && !isActive) {
      navigation.navigate("Paywall")
      return
    }
    if (Platform.OS === "web") {
      Alert.alert("Export works in the iPhone app", "The web preview can't save to Photos.")
      return
    }
    setExportState({ step: "rendering" })
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <PressableIcon
          icon="caretLeft"
          size={24}
          color={ui.ink}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
        />
        <Text style={styles.headerTitle}>{template.name}</Text>
        <PillButton
          testID="export-button"
          label="Export"
          onPress={startExport}
          style={styles.exportButton}
        />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.preview}
          decelerationRate="fast"
          snapToInterval={previewWidth + 4}
        >
          {Array.from({ length: template.slides }, (_, i) => (
            <View key={i} style={styles.slideWrap}>
              <CarouselSlide
                template={template}
                project={project}
                index={i}
                width={previewWidth}
                watermark={watermark}
                onPressPhoto={onPressPhoto}
              />
              <Text style={styles.slideNumber}>
                {i + 1} / {template.slides}
              </Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.tools}>
          {usingSamples ? (
            <PillButton
              testID="add-photos"
              label={`Add your photos (${slots})`}
              onPress={addPhotos}
            />
          ) : (
            <View style={styles.row}>
              <PillButton
                kind="secondary"
                label="Choose photos again"
                onPress={addPhotos}
                style={styles.flex}
              />
              <PillButton
                kind="secondary"
                label="Shuffle"
                onPress={() => setProject((p) => ({ ...p, photos: shufflePhotos(p.photos) }))}
              />
            </View>
          )}
          <Text style={styles.hint}>Tap any photo to replace it.</Text>

          <Text style={styles.label}>Slide shape</Text>
          <View style={styles.row}>
            {SLIDE_SHAPES.map((shape) => (
              <Chip
                key={shape}
                label={shape}
                selected={project.shape === shape}
                onPress={() => update({ shape })}
              />
            ))}
          </View>

          <Text style={styles.label}>Colour</Text>
          <View style={styles.row}>
            {template.swatches.map((s, i) => (
              <Pressable
                key={s.bg}
                accessibilityRole="button"
                accessibilityLabel={`Colour ${i + 1}`}
                accessibilityState={{ selected: project.swatch === i }}
                onPress={() => update({ swatch: i })}
                style={[
                  styles.swatch,
                  { backgroundColor: s.bg },
                  project.swatch === i && styles.swatchSelected,
                ]}
              >
                <View style={[styles.swatchInk, { backgroundColor: s.ink }]} />
              </Pressable>
            ))}
          </View>

          {texts.length > 0 ? <Text style={styles.label}>Text</Text> : null}
          {texts.map((t) => (
            <TextInput
              key={t.id}
              value={project.texts[t.id] ?? ""}
              onChangeText={(value) =>
                setProject((p) => ({ ...p, texts: { ...p.texts, [t.id]: value } }))
              }
              multiline={t.default.includes("\n")}
              placeholder={t.default}
              placeholderTextColor={ui.muted}
              style={styles.input}
            />
          ))}
        </View>
      </ScrollView>

      {exportState.step === "rendering" ? (
        <ExportStage
          project={project}
          templateId={template.id}
          watermark={watermark}
          onDone={(count) => setExportState({ step: "done", count })}
          onFail={(message) => setExportState({ step: "failed", message })}
        />
      ) : null}

      {exportState.step !== "idle" ? (
        <View style={styles.overlay}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            {exportState.step === "rendering" ? (
              <Text style={styles.sheetTitle}>Making your slides…</Text>
            ) : null}
            {exportState.step === "done" ? (
              <>
                <Text style={styles.sheetTitle}>Saved {exportState.count} slides to Photos</Text>
                <Text style={styles.sheetText}>
                  In Instagram, tap +, choose Post, tap the stack icon and pick the slides from 1 to{" "}
                  {exportState.count}.
                </Text>
                <PillButton label="Open Instagram" onPress={openInstagram} />
                {watermark ? (
                  <PillButton
                    kind="secondary"
                    label="Remove watermark"
                    onPress={() => {
                      setExportState({ step: "idle" })
                      navigation.navigate("Paywall")
                    }}
                  />
                ) : null}
              </>
            ) : null}
            {exportState.step === "failed" ? (
              <>
                <Text style={styles.sheetTitle}>Couldn&apos;t save your slides</Text>
                <Text style={styles.sheetText}>{exportState.message}</Text>
              </>
            ) : null}
            {exportState.step !== "rendering" ? (
              <PillButton
                kind="ghost"
                label="Done"
                onPress={() => setExportState({ step: "idle" })}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  )
}

/**
 * Draws every slide at export size behind the progress sheet, waits for the photos to load,
 * captures each slide as a 1080 px wide JPEG and saves them to Photos.
 */
function ExportStage({
  project,
  templateId,
  watermark,
  onDone,
  onFail,
}: {
  project: Project
  templateId: string
  watermark: boolean
  onDone: (count: number) => void
  onFail: (message: string) => void
}) {
  const template = getTemplate(templateId)
  const refs = useRef<(View | null)[]>([])
  const loaded = useRef(0)
  const slideWidth = EXPORT_WIDTH / PixelRatio.get()
  const expected = useMemo(
    () => template.elements.filter((e) => e.type === "photo").length * template.slides,
    [template],
  )

  useEffect(() => {
    let cancelled = false
    async function run() {
      const started = Date.now()
      while (loaded.current < expected && Date.now() - started < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      await nextFrame()
      await nextFrame()
      const size = exportSize(project.shape)
      const uris: string[] = []
      for (const ref of refs.current.slice(0, template.slides)) {
        if (!ref) throw new Error("A slide wasn't ready to capture.")
        uris.push(
          await captureRef(ref, { format: "jpg", quality: 0.92, result: "tmpfile", ...size }),
        )
      }
      const result = await saveSlides(uris)
      if (cancelled) return
      if (result === "saved") onDone(uris.length)
      else if (result === "denied")
        onFail("Carousel Studio needs permission to add photos. You can allow it in Settings.")
      else onFail("Saving to Photos isn't available here.")
    }
    run().catch((e: Error) => !cancelled && onFail(e.message))
    return () => {
      cancelled = true
    }
    // Runs once per export.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <View pointerEvents="none" style={styles.stage}>
      {Array.from({ length: template.slides }, (_, i) => (
        <View key={i} style={styles.stageSlide}>
          <CarouselSlide
            ref={(r) => {
              refs.current[i] = r
            }}
            template={template}
            project={project}
            index={i}
            width={slideWidth}
            watermark={watermark}
            onImageLoad={() => {
              loaded.current += 1
            }}
          />
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  exportButton: { minHeight: 40, paddingHorizontal: 18 },
  flex: { flex: 1 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerTitle: { color: ui.ink, fontFamily: ui.serif, fontSize: 22 },
  hint: { color: ui.muted, fontFamily: ui.sans, fontSize: 13, textAlign: "center" },
  input: {
    backgroundColor: ui.card,
    borderColor: ui.line,
    borderRadius: 12,
    borderWidth: 1,
    color: ui.ink,
    fontFamily: ui.sans,
    fontSize: 16,
    padding: 14,
  },
  label: { color: ui.ink, fontFamily: ui.sansBold, fontSize: 14, marginTop: 8 },
  overlay: {
    backgroundColor: ui.scrim,
    bottom: 0,
    justifyContent: "flex-end",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  preview: { gap: 4, paddingHorizontal: 20, paddingVertical: 12 },
  root: { backgroundColor: ui.bg, flex: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  sheet: {
    backgroundColor: ui.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 12,
    padding: 24,
  },
  sheetText: { color: ui.muted, fontFamily: ui.sans, fontSize: 15, lineHeight: 21 },
  sheetTitle: { color: ui.ink, fontFamily: ui.serif, fontSize: 24 },
  slideNumber: { color: ui.muted, fontFamily: ui.sans, fontSize: 12, textAlign: "center" },
  slideWrap: { gap: 6 },
  // Behind the progress sheet: drawn on screen so it can be captured, but covered.
  stage: { left: 0, position: "absolute", top: 0, zIndex: -1 },
  stageSlide: { left: 0, position: "absolute", top: 0 },
  swatch: {
    alignItems: "center",
    borderColor: ui.line,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  swatchInk: { borderRadius: 6, height: 12, width: 12 },
  swatchSelected: { borderColor: ui.ink, borderWidth: 3 },
  tools: { alignSelf: "center", gap: 12, maxWidth: 560, paddingHorizontal: 20, width: "100%" },
})
