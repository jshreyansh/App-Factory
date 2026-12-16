import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Image,
  PixelRatio,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
  StyleSheet,
} from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import {
  Button,
  Icon,
  Input,
  Label,
  PressableScale,
  ProgressBar,
  Screen,
  Segmented,
  Sheet,
  StepDots,
  Text,
  TextField,
  TopBar,
  cn,
  enterFade,
  haptics,
  useToast,
} from "@app-factory/ui"
import Animated, { ZoomIn } from "react-native-reanimated"
import { captureRef } from "react-native-view-shot"

import { CarouselSlide, FONT_FAMILY } from "@/carousel/CarouselSlide"
import { pickPhotos } from "@/carousel/pickPhotos"
import { screenshotMode } from "@/carousel/preview"
import {
  EXPORT_WIDTH,
  exportSize,
  fillSlots,
  newProject,
  replacePhoto,
  shufflePhotos,
  SLIDE_HEIGHT,
  SLIDE_SHAPES,
  type Project,
  type SlideShape,
} from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { openInstagram, saveSlides } from "@/carousel/saveSlides"
import { getTemplate, photoSlots, textElements, type Template } from "@/carousel/templates"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface EditorScreenProps extends AppStackScreenProps<"Editor"> {}

type Tool = "photos" | "shape" | "colour" | "text"

type ExportState =
  | { step: "idle" }
  | { step: "rendering"; done: number }
  | { step: "done"; count: number }
  | { step: "failed"; message: string }

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

const SHAPE_INFO: Record<SlideShape, string> = {
  "4:5": "Portrait",
  "3:4": "Tall",
  "1:1": "Square",
}

export const EditorScreen: FC<EditorScreenProps> = function EditorScreen({ navigation, route }) {
  const template = getTemplate(route.params.templateId)
  const slots = photoSlots(template)
  const texts = textElements(template)
  const { isActive } = useEntitlement()
  const { width } = useWindowDimensions()
  const { toast } = useToast()

  const [project, setProject] = useState<Project>(() => newProject(template, samplePhotos))
  const [usingSamples, setUsingSamples] = useState(true)
  const [tool, setTool] = useState<Tool>("photos")
  const [page, setPage] = useState(0)
  const [exportState, setExportState] = useState<ExportState>({ step: "idle" })

  const previewWidth = Math.min(width * 0.8, 400)
  const sidePad = (Math.min(width, 640) - previewWidth) / 2
  const watermark = !isActive

  const update = useCallback(
    (change: Partial<Project>) => setProject((p) => ({ ...p, ...change })),
    [],
  )

  async function addPhotos() {
    const picked = await pickPhotos(slots)
    if (picked.length === 0) return
    haptics.success()
    update({ photos: fillSlots(picked, slots) })
    setUsingSamples(false)
  }

  const replaceSlot = useCallback(async (slot: number) => {
    const [photo] = await pickPhotos(1)
    if (!photo) return
    haptics.tap()
    setProject((p) => ({ ...p, photos: replacePhoto(p.photos, slot, photo) }))
    setUsingSamples(false)
  }, [])

  function startExport() {
    if (template.pro && !isActive) {
      navigation.navigate("Paywall")
      return
    }
    if (Platform.OS === "web" && !screenshotMode) {
      toast.show({
        label: "Export works in the iPhone app",
        description: "The web preview can't save to Photos.",
      })
      return
    }
    setExportState({ step: "rendering", done: 0 })
  }

  const tools = [
    { value: "photos" as const, label: "Photos" },
    { value: "shape" as const, label: "Shape" },
    { value: "colour" as const, label: "Colour" },
    ...(texts.length > 0 ? [{ value: "text" as const, label: "Text" }] : []),
  ]

  return (
    <Screen
      scroll
      contentClassName="max-w-[640px] px-0"
      overlay={
        <>
          {exportState.step === "rendering" && !screenshotMode ? (
            <ExportStage
              project={project}
              templateId={template.id}
              watermark={watermark}
              onProgress={(done) => setExportState({ step: "rendering", done })}
              onDone={(count) => {
                haptics.success()
                setExportState({ step: "done", count })
              }}
              onFail={(message) => {
                haptics.error()
                setExportState({ step: "failed", message })
              }}
            />
          ) : null}
          {exportState.step === "rendering" && screenshotMode ? (
            <PreviewExport
              slides={template.slides}
              onProgress={(done) => setExportState({ step: "rendering", done })}
              onDone={(count) => setExportState({ step: "done", count })}
            />
          ) : null}

          <ExportSheet
            state={exportState}
            slides={template.slides}
            watermark={watermark}
            onClose={() => setExportState({ step: "idle" })}
            onRetry={() => setExportState({ step: "rendering", done: 0 })}
            onRemoveWatermark={() => {
              setExportState({ step: "idle" })
              // Let the system sheet finish closing before the paywall opens over it.
              setTimeout(() => navigation.navigate("Paywall"), Platform.OS === "web" ? 0 : 350)
            }}
          />
        </>
      }
      header={
        <TopBar
          title={template.name}
          onBack={() => navigation.goBack()}
          right={
            <Button
              testID="export-button"
              label="Export"
              size="sm"
              icon="download"
              onPress={startExport}
            />
          }
        />
      }
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={previewWidth + 3}
        contentContainerStyle={[styles.previewRow, { paddingHorizontal: sidePad }]}
        scrollEventThrottle={32}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (previewWidth + 3)))}
      >
        {Array.from({ length: template.slides }, (_, i) => (
          <View
            key={i}
            className={cn(
              "overflow-hidden bg-surface shadow-overlay",
              i === 0 && "rounded-l-[18px]",
              i === template.slides - 1 && "rounded-r-[18px]",
            )}
          >
            <CarouselSlide
              template={template}
              project={project}
              index={i}
              width={previewWidth}
              watermark={watermark}
              onPressPhoto={replaceSlot}
            />
          </View>
        ))}
      </ScrollView>

      <View className="items-center gap-2 px-5">
        <StepDots count={template.slides} index={Math.min(page, template.slides - 1)} />
        <Text variant="caption" tone="muted">
          Swipe to preview. Tap a photo to swap it.
        </Text>
      </View>

      <View className="mt-6 gap-5 px-5">
        <Segmented<Tool> value={tool} onChange={setTool} items={tools} />

        <Animated.View key={tool} entering={enterFade}>
          {tool === "photos" ? (
            <PhotosPanel
              slots={slots}
              photos={project.photos}
              usingSamples={usingSamples}
              onAdd={addPhotos}
              onReplace={replaceSlot}
              onShuffle={() => {
                haptics.tap()
                setProject((p) => ({ ...p, photos: shufflePhotos(p.photos) }))
              }}
            />
          ) : null}
          {tool === "shape" ? (
            <ShapePanel shape={project.shape} onPick={(shape) => update({ shape })} />
          ) : null}
          {tool === "colour" ? (
            <ColourPanel
              template={template}
              swatch={project.swatch}
              onPick={(swatch) => update({ swatch })}
            />
          ) : null}
          {tool === "text" ? (
            <View className="gap-4">
              {texts.map((t) => (
                <TextField key={t.id}>
                  <Label>{t.id.charAt(0).toUpperCase() + t.id.slice(1)}</Label>
                  <Input
                    value={project.texts[t.id] ?? ""}
                    onChangeText={(value) =>
                      setProject((p) => ({ ...p, texts: { ...p.texts, [t.id]: value } }))
                    }
                    multiline={t.default.includes("\n")}
                    placeholder={t.default}
                  />
                </TextField>
              ))}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Screen>
  )
}

function PhotosPanel({
  slots,
  photos,
  usingSamples,
  onAdd,
  onReplace,
  onShuffle,
}: {
  slots: number
  photos: Project["photos"]
  usingSamples: boolean
  onAdd: () => void
  onReplace: (slot: number) => void
  onShuffle: () => void
}) {
  if (usingSamples) {
    return (
      <PressableScale testID="add-photos" onPress={onAdd} accessibilityLabel="Add your photos">
        <View className="items-center gap-3 rounded-3xl border-2 border-dashed border-separator bg-surface px-6 py-7">
          <View className="size-14 items-center justify-center rounded-full bg-brand-soft">
            <Icon name="add-photo" size={26} tone="brand" />
          </View>
          <View className="items-center gap-1">
            <Text variant="subheading">Add your photos</Text>
            <Text variant="caption" tone="muted" align="center">
              Pick up to {slots}. They flow across the slides in the order you choose them.
            </Text>
          </View>
          <Text variant="overline" tone="muted" className="text-[10px]">
            Showing sample photos
          </Text>
        </View>
      </PressableScale>
    )
  }
  return (
    <View className="gap-4">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.gap10}
      >
        {photos.slice(0, slots).map((photo, i) => (
          <PressableScale
            key={i}
            testID={`photo-slot-${i}`}
            accessibilityLabel={`Replace photo ${i + 1}`}
            onPress={() => onReplace(i)}
          >
            <View className="h-[88px] w-[70px] overflow-hidden rounded-2xl bg-default">
              <Image source={photo} style={styles.fill} resizeMode="cover" />
              <View className="absolute bottom-1.5 left-1.5 size-5 items-center justify-center rounded-full bg-black/55">
                <Text
                  variant="caption"
                  tone="onBrand"
                  className="text-[11px] leading-[13px] font-sans-semibold"
                >
                  {i + 1}
                </Text>
              </View>
            </View>
          </PressableScale>
        ))}
      </ScrollView>
      <View className="flex-row gap-3">
        <Button
          label="Choose again"
          variant="secondary"
          size="md"
          icon="photos"
          onPress={onAdd}
          className="flex-1"
        />
        <Button
          label="Shuffle"
          variant="secondary"
          size="md"
          icon="shuffle"
          onPress={onShuffle}
          className="flex-1"
        />
      </View>
    </View>
  )
}

function ShapePanel({ shape, onPick }: { shape: SlideShape; onPick: (s: SlideShape) => void }) {
  return (
    <View className="flex-row gap-3">
      {SLIDE_SHAPES.map((s) => {
        const selected = s === shape
        return (
          <PressableScale
            key={s}
            testID={`shape-${s}`}
            haptic="select"
            accessibilityLabel={`${s} ${SHAPE_INFO[s]}`}
            accessibilityState={{ selected }}
            onPress={() => onPick(s)}
            className="flex-1"
          >
            <View
              className={cn(
                "h-[132px] items-center justify-end gap-3 rounded-3xl border-2 bg-surface pb-3.5",
                selected ? "border-foreground" : "border-transparent",
              )}
            >
              <View
                className={cn(
                  "w-11 rounded-md border-2",
                  selected ? "border-foreground bg-brand-soft" : "border-separator",
                )}
                style={{ height: 44 * SLIDE_HEIGHT[s] }}
              />
              <View className="items-center">
                <Text variant="label" className="font-sans-semibold">
                  {s}
                </Text>
                <Text variant="caption" tone="muted" className="text-[12px]">
                  {SHAPE_INFO[s]}
                </Text>
              </View>
            </View>
          </PressableScale>
        )
      })}
    </View>
  )
}

function ColourPanel({
  template,
  swatch,
  onPick,
}: {
  template: Template
  swatch: number
  onPick: (i: number) => void
}) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {template.swatches.map((s, i) => {
        const selected = swatch === i
        return (
          <PressableScale
            key={s.bg}
            testID={`swatch-${i}`}
            haptic="select"
            accessibilityLabel={`Colour ${i + 1}`}
            accessibilityState={{ selected }}
            onPress={() => onPick(i)}
          >
            <View
              className={cn(
                "rounded-[22px] border-2 p-1",
                selected ? "border-foreground" : "border-transparent",
              )}
            >
              <View
                className="size-16 items-center justify-center rounded-[16px] border border-black/5"
                style={{ backgroundColor: s.bg }}
              >
                <Text style={[styles.swatchText, { color: s.ink }]}>Aa</Text>
              </View>
            </View>
          </PressableScale>
        )
      })}
    </View>
  )
}

function ExportSheet({
  state,
  slides,
  watermark,
  onClose,
  onRetry,
  onRemoveWatermark,
}: {
  state: ExportState
  slides: number
  watermark: boolean
  onClose: () => void
  onRetry: () => void
  onRemoveWatermark: () => void
}) {
  return (
    <Sheet
      visible={state.step !== "idle"}
      onClose={onClose}
      dismissible={state.step !== "rendering"}
    >
      {state.step === "rendering" ? (
        <View className="gap-5 pb-2" testID="export-progress">
          <View className="gap-1">
            <Text variant="heading">Making your slides</Text>
            <Text variant="body" tone="muted">
              Slide {Math.min(state.done + 1, slides)} of {slides}, at full Instagram size.
            </Text>
          </View>
          <ProgressBar value={state.done / slides} />
          <View className="flex-row gap-2">
            {Array.from({ length: slides }, (_, i) => (
              <View
                key={i}
                className={cn(
                  "h-12 flex-1 items-center justify-center rounded-xl",
                  i < state.done ? "bg-foreground" : "bg-default",
                )}
              >
                {i < state.done ? (
                  <Animated.View entering={ZoomIn.springify().damping(12)}>
                    <Icon name="check" size={18} tone="background" weight="semibold" />
                  </Animated.View>
                ) : (
                  <Text variant="label" tone="muted">
                    {i + 1}
                  </Text>
                )}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {state.step === "done" ? (
        <View className="gap-5" testID="export-done">
          <View className="items-center gap-3 pt-2">
            <Animated.View entering={ZoomIn.springify().damping(10)}>
              <View className="size-16 items-center justify-center rounded-full bg-success">
                <Icon name="check" size={32} tone="brand-foreground" weight="semibold" />
              </View>
            </Animated.View>
            <Text variant="heading" align="center">
              {state.count} slides saved to Photos
            </Text>
          </View>
          <View className="gap-3 rounded-3xl bg-surface p-4">
            {[
              "Open Instagram and tap +, then Post.",
              "Tap the stack icon to pick several photos.",
              `Pick slides 1 to ${state.count} in order, then post.`,
            ].map((line, i) => (
              <View key={line} className="flex-row items-center gap-3">
                <View className="size-7 items-center justify-center rounded-full bg-default">
                  <Text variant="label" className="font-sans-semibold">
                    {i + 1}
                  </Text>
                </View>
                <Text variant="label" className="flex-1">
                  {line}
                </Text>
              </View>
            ))}
          </View>
          <View className="gap-2.5">
            <Button label="Open Instagram" iconRight="arrow-up-right" onPress={openInstagram} />
            {watermark ? (
              <Button
                label="Remove the watermark"
                variant="secondary"
                icon="crown"
                onPress={onRemoveWatermark}
              />
            ) : null}
            <Button label="Done" variant="ghost" onPress={onClose} />
          </View>
        </View>
      ) : null}

      {state.step === "failed" ? (
        <View className="gap-5" testID="export-failed">
          <View className="items-center gap-3 pt-2">
            <View className="size-16 items-center justify-center rounded-full bg-danger/10">
              <Icon name="alert" size={30} tone="danger" />
            </View>
            <Text variant="heading" align="center">
              Couldn&apos;t save your slides
            </Text>
            <Text variant="body" tone="muted" align="center">
              {state.message}
            </Text>
          </View>
          <View className="gap-2.5">
            <Button label="Try again" onPress={onRetry} />
            <Button label="Done" variant="ghost" onPress={onClose} />
          </View>
        </View>
      ) : null}
    </Sheet>
  )
}

/** Screenshot mode only: walks through the progress sheet without saving anything. */
function PreviewExport({
  slides,
  onProgress,
  onDone,
}: {
  slides: number
  onProgress: (done: number) => void
  onDone: (count: number) => void
}) {
  useEffect(() => {
    let done = 0
    const timer = setInterval(() => {
      done += 1
      if (done > slides) {
        clearInterval(timer)
        onDone(slides)
      } else onProgress(done)
    }, 700)
    return () => clearInterval(timer)
    // Runs once per export.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

/**
 * Draws every slide at export size behind the progress sheet, waits for the photos to load,
 * captures each slide as a 1080 px wide JPEG and saves them to Photos.
 */
function ExportStage({
  project,
  templateId,
  watermark,
  onProgress,
  onDone,
  onFail,
}: {
  project: Project
  templateId: string
  watermark: boolean
  onProgress: (done: number) => void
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
        if (!cancelled) onProgress(uris.length)
      }
      const result = await saveSlides(uris)
      if (cancelled) return
      if (result === "saved") onDone(uris.length)
      else if (result === "denied")
        onFail("Seamly needs permission to add photos. You can allow it in Settings.")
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
    <View pointerEvents="none" style={styles.offscreen}>
      {Array.from({ length: template.slides }, (_, i) => (
        <View key={i} style={styles.pinned}>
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
  fill: { height: "100%", width: "100%" },
  gap10: { gap: 10 },
  offscreen: { left: 0, position: "absolute", top: 0, zIndex: -1 },
  pinned: { left: 0, position: "absolute", top: 0 },
  previewRow: { gap: 3, paddingVertical: 14 },
  swatchText: { fontFamily: FONT_FAMILY.serif, fontSize: 22 },
})
