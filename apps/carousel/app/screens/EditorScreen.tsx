import { FC, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  // The hold menu uses the native action sheet on iPhone and an alert on Android.
  // eslint-disable-next-line react-native/split-platform-components
  ActionSheetIOS,
  Alert,
  Image,
  PixelRatio,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
  StyleSheet,
} from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import { captureError, track } from "@app-factory/telemetry"
import {
  BusyOverlay,
  Button,
  DockSheet,
  Icon,
  IconButton,
  PressableScale,
  ProgressBar,
  Screen,
  Segmented,
  Sheet,
  StepDots,
  Text,
  TopBar,
  cn,
  enterFade,
  haptics,
  useToast,
} from "@app-factory/ui"
import Animated, { ZoomIn } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { captureRef } from "react-native-view-shot"

import { CarouselSlide, FONT_FAMILY, type StickerControls } from "@/carousel/CarouselSlide"
import {
  COLLAGE_STYLES,
  DUMP_PICK_LIMIT,
  setSlideLayout,
  setSlidePhotos,
  type CollageStyle,
} from "@/carousel/collage"
import { fontInfo } from "@/carousel/fonts"
import { useHistory } from "@/carousel/history"
import { FRAMES, MAX_SLIDES, slideRange, type FrameStyle } from "@/carousel/layout"
import { isProLook } from "@/carousel/looks"
import { photoLoadsOn } from "@/carousel/photoLoads"
import { PICK_DETAIL, pickPhotos } from "@/carousel/pickPhotos"
import { screenshotMode } from "@/carousel/preview"
import {
  addSticker,
  addText,
  duplicatePlacedText,
  duplicateSticker,
  EXPORT_WIDTH,
  exportSize,
  leftoverPhotos,
  newCollageProject,
  newProject,
  projectLayout,
  removePlacedText,
  removeSticker,
  replaceSlot as replaceSlotIn,
  restyleProject,
  setSlideCount,
  shuffleProject,
  SLIDE_HEIGHT,
  SLIDE_SHAPES,
  styleText,
  swapSlots,
  updateCollage,
  updatePlacedText,
  updateSticker,
  fitLeftovers,
  withPicked,
  type Project,
  type SlideShape,
} from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { openInstagram, saveSlides, shareImage } from "@/carousel/saveSlides"
import { STICKER_KINDS, STICKERS, StickerArt, type StickerKind } from "@/carousel/stickers"
import { STORY, StoryCard } from "@/carousel/StoryCard"
import { getTemplate, photoSlots, textElements, type Template } from "@/carousel/templates"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

import { CollagePanel, LooksPanel, TextPanel } from "./editor/panels"
import { TextEditor, textDraft, type TextDraft } from "./editor/TextEditor"

interface EditorScreenProps extends AppStackScreenProps<"Editor"> {}

type Tool = "photos" | "looks" | "layout" | "text" | "stickers"

type ExportState =
  | { step: "idle" }
  | { step: "rendering"; done: number }
  | { step: "done"; count: number }
  | { step: "failed"; message: string }

/** Space above the slides, and the dots and caption under them. */
const PREVIEW_TOP = 12
const PREVIEW_CHROME = PREVIEW_TOP + 64
/** The tool tray tucked away: its handle and tabs. */
const TRAY_TUCKED = 76
/** The least room the tray keeps when resting, so its tools stay usable. */
const TRAY_RESTING_MIN = 250

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

const SHAPE_INFO: Record<SlideShape, string> = {
  "4:5": "Portrait",
  "3:4": "Tall",
  "1:1": "Square",
}

const TOOLS: { value: Tool; label: string }[] = [
  { value: "photos", label: "Photos" },
  { value: "looks", label: "Looks" },
  { value: "layout", label: "Layout" },
  { value: "text", label: "Text" },
  { value: "stickers", label: "Stickers" },
]

/** What in a project needs Pro to save, in words for the caption under the slides. */
export function proParts(project: Project, template: Template): string[] {
  const parts: string[] = []
  if (project.collage) {
    const style = COLLAGE_STYLES.find((s) => s.value === project.collage?.style)
    if (style?.pro) parts.push(`the ${style.label.toLowerCase()} style`)
  } else if (template.pro) parts.push("this template")
  if (isProLook(project.look.id)) parts.push("this look")
  const fonts = Object.values(project.textStyles).some((t) => t.font && fontInfo(t.font).pro)
  if (fonts) parts.push("a Pro font")
  return parts
}

export const EditorScreen: FC<EditorScreenProps> = function EditorScreen({ navigation, route }) {
  const template = getTemplate(route.params.templateId)
  const { isActive } = useEntitlement()
  const { width } = useWindowDimensions()
  const { toast } = useToast()

  const history = useHistory<Project>(() =>
    route.params.collage
      ? newCollageProject(route.params.collage, route.params.photos ?? samplePhotos)
      : newProject(template, route.params.photos ?? samplePhotos),
  )
  const project = history.value
  const setProject = history.set
  const [usingSamples, setUsingSamples] = useState(!route.params.photos)
  const [tool, setTool] = useState<Tool>("photos")
  const [page, setPage] = useState(0)
  const [exportState, setExportState] = useState<ExportState>({ step: "idle" })
  const [selectedSticker, setSelectedSticker] = useState<string | null>(null)
  const [selectedText, setSelectedText] = useState<string | null>(null)
  const [swapFrom, setSwapFrom] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [sharingStory, setSharingStory] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  /** The text being typed in the full-screen editor: an id, or "new" for a new text box. */
  const [typing, setTyping] = useState<string | null>(null)

  // What the slides draw: the template or collage at the chosen slide count, framed, with
  // stickers and text boxes. Photos, words and colours don't change it.
  const layout = useMemo(
    () => projectLayout(project),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      project.templateId,
      project.slides,
      project.frame,
      project.stickers,
      project.collage,
      project.shape,
      project.placedTexts,
      project.textStyles,
      project.picked.length,
    ],
  )
  const slots = photoSlots(layout)
  const texts = useMemo(() => textElements(layout).filter((t) => t.editable !== false), [layout])
  const isCollage = !!project.collage
  const title = isCollage ? layout.name : template.name
  const leftover = leftoverPhotos(project).length

  const insets = useSafeAreaInsets()
  const [bodyHeight, setBodyHeight] = useState(0)
  const [trayIndex, setTrayIndex] = useState<0 | 1 | 2>(1)

  // The slides take what's left above the tool tray when it rests, with the tray keeping at
  // least RESTING_MIN of room, so tools and slides share the screen like an editing app.
  const slideRatio = SLIDE_HEIGHT[project.shape]
  const fitWidth =
    bodyHeight > 0 ? (bodyHeight - TRAY_RESTING_MIN - PREVIEW_CHROME) / slideRatio : 400
  const previewWidth = Math.max(Math.min(width * 0.8, 400, fitWidth), 200)
  const sidePad = (Math.min(width, 640) - previewWidth) / 2
  const previewBlock = previewWidth * slideRatio + PREVIEW_CHROME
  const trayHeights: [number, number, number] = [
    TRAY_TUCKED + insets.bottom,
    Math.max(bodyHeight - previewBlock, TRAY_RESTING_MIN),
    Math.max(bodyHeight - 16, TRAY_RESTING_MIN),
  ]
  const watermark = !isActive
  const proNeeded = proParts(project, template)
  const proLocked = proNeeded.length > 0 && !isActive

  async function addPhotos() {
    // The picker covers the screen, so this only shows once it closes and the photos copy in.
    setBusy("Adding your photos")
    const picked = await pickPhotos(isCollage ? DUMP_PICK_LIMIT : slots).finally(() =>
      setBusy(null),
    )
    if (picked.length === 0) return
    haptics.success()
    setProject((p) => withPicked(p, picked))
    setUsingSamples(false)
  }

  // The 2026 recap opens the photo picker straight away.
  useEffect(() => {
    if (route.params.autoPick && !screenshotMode) addPhotos()
    // Only when the editor first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selected = selectedSticker ?? selectedText
  const stickerControls = useMemo<StickerControls>(
    () => ({
      selected,
      onSelect: (id) => {
        if (project.stickers.some((s) => s.id === id)) {
          setSelectedSticker(id)
          setSelectedText(null)
          setTool("stickers")
        } else {
          setSelectedText(id)
          setSelectedSticker(null)
          setTool("text")
        }
      },
      onMove: (id, dx, dy) =>
        setProject((p) =>
          p.stickers.some((s) => s.id === id)
            ? updateSticker(p, id, (s) => ({
                x: Math.min(Math.max(s.x + dx, -s.w / 2), p.slides - s.w / 2),
                y: Math.min(Math.max(s.y + dy, -0.1), 0.95),
              }))
            : updatePlacedText(p, id, (t) => ({
                x: Math.min(Math.max(t.x + dx, -t.w / 2), p.slides - t.w / 2),
                y: Math.min(Math.max(t.y + dy, -0.05), 0.95),
              })),
        ),
      onDragging: setDragging,
      onRemove: (id) => removeItem(id),
      onLongPress: (id) => itemMenu(id),
      onTapSelected: (id) => {
        if (!project.stickers.some((s) => s.id === id)) setTyping(id)
      },
    }),
    // removeItem and itemMenu read the project through setProject, so they stay current.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, project.stickers, setProject],
  )

  /** Deletes a placed sticker or text box. */
  function removeItem(id: string) {
    haptics.tap()
    setProject((p) =>
      p.stickers.some((s) => s.id === id) ? removeSticker(p, id) : removePlacedText(p, id),
    )
    setSelectedSticker((s) => (s === id ? null : s))
    setSelectedText((t) => (t === id ? null : t))
  }

  function duplicateItem(id: string) {
    haptics.success()
    setProject((p) =>
      p.stickers.some((s) => s.id === id) ? duplicateSticker(p, id) : duplicatePlacedText(p, id),
    )
  }

  /** A held sticker or text: the native action sheet with edit, duplicate and delete. */
  function itemMenu(id: string) {
    haptics.select()
    const isText = !project.stickers.some((s) => s.id === id)
    const actions: { label: string; run: () => void; destructive?: boolean }[] = [
      ...(isText ? [{ label: "Edit text", run: () => setTyping(id) }] : []),
      { label: "Duplicate", run: () => duplicateItem(id) },
      { label: "Delete", run: () => removeItem(id), destructive: true },
    ]
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...actions.map((a) => a.label), "Cancel"],
          destructiveButtonIndex: actions.length - 1,
          cancelButtonIndex: actions.length,
        },
        (i) => actions[i]?.run(),
      )
    } else if (Platform.OS === "android") {
      Alert.alert(
        isText ? "Text" : "Sticker",
        undefined,
        [
          ...actions.map((a) => ({
            text: a.label,
            style: a.destructive ? ("destructive" as const) : ("default" as const),
            onPress: a.run,
          })),
          { text: "Cancel", style: "cancel" as const },
        ],
        { cancelable: true },
      )
    }
  }

  /** What the full-screen text editor starts from. */
  const typingDraft = useMemo<TextDraft>(() => {
    if (!typing || typing === "new") return textDraft("", undefined, { align: "center" })
    const el = texts.find((t) => t.id === typing)
    return textDraft(project.texts[typing] ?? el?.default ?? "", project.textStyles[typing], {
      font: el?.font,
      align: el?.align,
    })
    // Only when it opens; typing changes then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typing])

  function finishTyping(draft: TextDraft) {
    const id = typing
    setTyping(null)
    if (!id) return
    const words = draft.words.replace(/\s+$/, "")
    const style = { font: draft.font, color: draft.color, align: draft.align }
    if (id === "new") {
      if (!words.trim()) return
      const added = addText(project, page, words)
      const newId = added.placedTexts[added.placedTexts.length - 1].id
      setProject(() => styleText(added, newId, style))
      setSelectedText(newId)
      setSelectedSticker(null)
      setTool("text")
      return
    }
    const placed = project.placedTexts.some((t) => t.id === id)
    if (!words.trim() && placed) {
      removeItem(id)
      return
    }
    setProject((p) => styleText({ ...p, texts: { ...p.texts, [id]: words } }, id, style))
  }

  function placeSticker(kind: StickerKind) {
    haptics.tap()
    const next = addSticker(project, kind, page)
    setProject(() => next)
    setSelectedSticker(next.stickers[next.stickers.length - 1].id)
    setSelectedText(null)
  }

  /** Add text opens the full-screen editor; the box goes on the slide once they press Done. */
  function placeText() {
    haptics.tap()
    setSelectedSticker(null)
    setTyping("new")
  }

  async function shareStory() {
    if (Platform.OS === "web") {
      toast.show({
        label: "Stories share from the iPhone app",
        description: "It opens the share sheet, where you pick Instagram, then Stories.",
      })
      return
    }
    setExportState({ step: "idle" })
    // Let the export sheet close before the share sheet opens.
    await new Promise((resolve) => setTimeout(resolve, 400))
    setSharingStory(true)
  }

  const replaceSlot = useCallback(
    async (slot: number) => {
      setBusy("Adding your photo")
      const [photo] = await pickPhotos(1).finally(() => setBusy(null))
      if (!photo) return
      haptics.tap()
      setProject((p) => replaceSlotIn(p, slot, photo))
      setUsingSamples(false)
    },
    [setProject],
  )

  /** A tap on a photo: swaps it with the held one, or picks a new photo for it. */
  const pressPhoto = useCallback(
    (slot: number) => {
      if (swapFrom === null) {
        replaceSlot(slot)
        return
      }
      if (slot !== swapFrom) {
        haptics.success()
        setProject((p) => swapSlots(p, swapFrom, slot))
      }
      setSwapFrom(null)
    },
    [swapFrom, replaceSlot, setProject],
  )

  const holdPhoto = useCallback((slot: number) => {
    haptics.select()
    setSwapFrom(slot)
  }, [])

  function startExport() {
    if (proLocked) {
      navigation.navigate("Paywall", { source: "export_locked" })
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

  const caption =
    swapFrom !== null
      ? "Now tap the photo to swap it with. Tap it again to cancel."
      : proLocked
        ? `Try it free: ${proNeeded.join(", ")} needs Pro to save.`
        : tool === "stickers" || tool === "text"
          ? "Drag stickers and text anywhere, even across slides."
          : "Tap a photo to change it, or hold one to swap."

  return (
    <Screen
      contentClassName="max-w-[640px] px-0"
      overlay={
        <>
          {busy ? (
            <BusyOverlay
              label={busy}
              detail={busy.startsWith("Adding your photo") ? PICK_DETAIL : undefined}
            />
          ) : null}
          <TextEditor
            visible={typing !== null}
            title={typing === "new" ? "Add text" : "Edit text"}
            initial={typingDraft}
            onCancel={() => setTyping(null)}
            onDone={finishTyping}
          />
          {exportState.step === "rendering" && !screenshotMode ? (
            <ExportStage
              project={project}
              layout={layout}
              watermark={watermark}
              onProgress={(done) => setExportState({ step: "rendering", done })}
              onDone={(count) => {
                haptics.success()
                track("export_done", {
                  slides: count,
                  kind: project.collage?.style ?? project.templateId,
                  look: project.look.id,
                  pro: isActive,
                  watermark,
                })
                setExportState({ step: "done", count })
              }}
              onFail={(message) => {
                track("export_failed", { kind: project.collage?.style ?? project.templateId })
                captureError(new Error(`Export failed: ${message}`))
                haptics.error()
                setExportState({ step: "failed", message })
              }}
            />
          ) : null}
          {exportState.step === "rendering" && screenshotMode ? (
            <PreviewExport
              slides={layout.slides}
              onProgress={(done) => setExportState({ step: "rendering", done })}
              onDone={(count) => setExportState({ step: "done", count })}
            />
          ) : null}

          {sharingStory ? (
            <StoryStage
              project={project}
              layout={layout}
              watermark={watermark}
              onDone={async (uri) => {
                setSharingStory(false)
                if (uri) await shareImage(uri, "Share to your story")
                else
                  toast.show({
                    label: "Couldn't make the story image",
                    description: "Try again in a moment.",
                  })
              }}
            />
          ) : null}

          <ExportSheet
            state={exportState}
            slides={layout.slides}
            watermark={watermark}
            onShareStory={shareStory}
            onClose={() => setExportState({ step: "idle" })}
            onRetry={() => setExportState({ step: "rendering", done: 0 })}
            onRemoveWatermark={() => {
              setExportState({ step: "idle" })
              // Let the system sheet finish closing before the paywall opens over it.
              setTimeout(
                () => navigation.navigate("Paywall", { source: "remove_watermark" }),
                Platform.OS === "web" ? 0 : 350,
              )
            }}
          />
        </>
      }
      header={
        <TopBar
          title={title}
          onBack={() => navigation.goBack()}
          right={
            <View className="flex-row items-center gap-1.5">
              <IconButton
                icon="undo"
                size="sm"
                variant="ghost"
                testID="undo"
                accessibilityLabel="Undo"
                disabled={!history.canUndo}
                className={cn(!history.canUndo && "opacity-30")}
                onPress={() => {
                  haptics.tap()
                  history.undo()
                }}
              />
              <IconButton
                icon="redo"
                size="sm"
                variant="ghost"
                testID="redo"
                accessibilityLabel="Redo"
                disabled={!history.canRedo}
                className={cn(!history.canRedo && "opacity-30")}
                onPress={() => {
                  haptics.tap()
                  history.redo()
                }}
              />
              <Button
                testID="export-button"
                label="Export"
                size="sm"
                icon={proLocked ? "crown" : "download"}
                onPress={startExport}
              />
            </View>
          }
        />
      }
    >
      <View
        className="flex-1"
        onLayout={(e) => setBodyHeight(Math.round(e.nativeEvent.layout.height))}
      >
        <View style={{ paddingTop: PREVIEW_TOP }}>
          <ScrollView
            horizontal
            scrollEnabled={!dragging}
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={previewWidth + 3}
            contentContainerStyle={[styles.previewRow, { paddingHorizontal: sidePad }]}
            scrollEventThrottle={32}
            onScroll={(e) =>
              setPage(Math.round(e.nativeEvent.contentOffset.x / (previewWidth + 3)))
            }
          >
            {Array.from({ length: layout.slides }, (_, i) => (
              <View
                key={i}
                className={cn(
                  "overflow-hidden bg-surface shadow-overlay",
                  i === 0 && "rounded-l-[18px]",
                  i === layout.slides - 1 && "rounded-r-[18px]",
                )}
              >
                <CarouselSlide
                  template={layout}
                  project={project}
                  index={i}
                  width={previewWidth}
                  watermark={watermark}
                  onPressPhoto={pressPhoto}
                  onLongPressPhoto={holdPhoto}
                  swapFrom={swapFrom}
                  stickerControls={stickerControls}
                />
              </View>
            ))}
          </ScrollView>

          <View className="items-center gap-2 px-5">
            <StepDots count={layout.slides} index={Math.min(page, layout.slides - 1)} />
            <Text
              variant="caption"
              tone="muted"
              className="text-center"
              numberOfLines={1}
              testID="editor-caption"
            >
              {caption}
            </Text>
          </View>
        </View>

        {bodyHeight > 0 ? (
          <DockSheet
            testID="tool-tray"
            heights={trayHeights}
            index={trayIndex}
            onIndexChange={setTrayIndex}
            bottomInset={insets.bottom}
            header={<Segmented<Tool> value={tool} onChange={setTool} items={TOOLS} />}
          >
            <Animated.View key={tool} entering={enterFade}>
              {tool === "photos" ? (
                <PhotosPanel
                  slots={isCollage ? project.picked.length : slots}
                  photos={isCollage ? project.picked : project.photos}
                  usingSamples={usingSamples}
                  collage={isCollage}
                  swapFrom={swapFrom}
                  onAdd={addPhotos}
                  onPress={pressPhoto}
                  onHold={holdPhoto}
                  onShuffle={() => {
                    haptics.tap()
                    setProject(shuffleProject)
                  }}
                />
              ) : null}
              {tool === "looks" ? (
                <LooksPanel
                  look={project.look}
                  photo={project.photos[0]}
                  onPick={(id) => setProject((p) => ({ ...p, look: { id, intensity: 1 } }))}
                  onIntensity={(intensity) =>
                    setProject((p) => ({ ...p, look: { ...p.look, intensity } }), "look-strength")
                  }
                />
              ) : null}
              {tool === "stickers" ? (
                <StickersPanel
                  frame={project.frame}
                  onFrame={(frame) => setProject((p) => ({ ...p, frame }))}
                  selected={project.stickers.find((s) => s.id === selectedSticker) ?? null}
                  onAdd={placeSticker}
                  onResize={(factor) =>
                    selectedSticker &&
                    setProject((p) =>
                      updateSticker(p, selectedSticker, (s) => ({
                        w: Math.min(Math.max(s.w * factor, 0.06), 0.9),
                      })),
                    )
                  }
                  onTurn={() =>
                    selectedSticker &&
                    setProject((p) =>
                      updateSticker(p, selectedSticker, (s) => ({ rotate: (s.rotate + 15) % 360 })),
                    )
                  }
                  onRemove={() => {
                    if (!selectedSticker) return
                    haptics.tap()
                    setProject((p) => removeSticker(p, selectedSticker))
                    setSelectedSticker(null)
                  }}
                  onDeselect={() => setSelectedSticker(null)}
                />
              ) : null}
              {tool === "layout" && project.collage ? (
                <View className="gap-6">
                  <CollagePanel
                    spec={project.collage}
                    page={page}
                    photoCount={project.picked.length}
                    leftover={leftover}
                    swatch={project.swatch}
                    onStyle={(style: CollageStyle) => setProject((p) => restyleProject(p, style))}
                    onSlidePhotos={(slide, n) =>
                      setProject((p) => updateCollage(p, (c) => setSlidePhotos(c, slide, n)))
                    }
                    onSlideLayout={(slide, id) =>
                      setProject((p) => updateCollage(p, (c) => setSlideLayout(c, slide, id)))
                    }
                    onSlides={(n) => {
                      haptics.select()
                      setProject((p) => setSlideCount(p, n))
                    }}
                    onAdjust={(change) =>
                      setProject(
                        (p) =>
                          updateCollage(p, (c) => ({ ...c, adjust: { ...c.adjust, ...change } })),
                        `adjust-${Object.keys(change)[0]}`,
                      )
                    }
                    onSwatch={(swatch) => setProject((p) => ({ ...p, swatch }))}
                    onUseLeftovers={() => {
                      haptics.success()
                      setProject(fitLeftovers)
                    }}
                  />
                  <ShapePanel
                    shape={project.shape}
                    onPick={(shape) => setProject((p) => ({ ...p, shape }))}
                  />
                </View>
              ) : null}
              {tool === "layout" && !project.collage ? (
                <View className="gap-6">
                  <SlideCountRow
                    value={project.slides}
                    min={slideRange(template).min}
                    max={slideRange(template).max}
                    onChange={(n) => {
                      haptics.select()
                      setProject((p) => setSlideCount(p, n))
                    }}
                  />
                  <ColourPanel
                    template={template}
                    swatch={project.swatch}
                    onPick={(swatch) => setProject((p) => ({ ...p, swatch }))}
                  />
                  <ShapePanel
                    shape={project.shape}
                    onPick={(shape) => setProject((p) => ({ ...p, shape }))}
                  />
                </View>
              ) : null}
              {tool === "text" ? (
                <TextPanel
                  texts={texts}
                  values={project.texts}
                  styles={project.textStyles}
                  selected={selectedText}
                  onSelect={setSelectedText}
                  onStyle={(id, change) => setProject((p) => styleText(p, id, change))}
                  onAdd={placeText}
                  onRemove={removeItem}
                  onEdit={(id) => setTyping(id)}
                />
              ) : null}
            </Animated.View>
          </DockSheet>
        ) : null}
      </View>
    </Screen>
  )
}

function PhotosPanel({
  slots,
  photos,
  usingSamples,
  collage,
  swapFrom,
  onAdd,
  onPress,
  onHold,
  onShuffle,
}: {
  slots: number
  photos: Project["photos"]
  usingSamples: boolean
  collage: boolean
  swapFrom: number | null
  onAdd: () => void
  onPress: (slot: number) => void
  onHold: (slot: number) => void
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
              {collage
                ? `Pick up to ${DUMP_PICK_LIMIT}. The slides make room for them in the order you choose.`
                : `Pick up to ${slots}. They flow across the slides in the order you choose them.`}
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
            accessibilityLabel={`Photo ${i + 1}, tap to change, hold to swap`}
            onPress={() => onPress(i)}
            onLongPress={() => onHold(i)}
            delayLongPress={350}
          >
            <View
              className={cn(
                "h-[88px] w-[70px] overflow-hidden rounded-2xl border-2 bg-default",
                swapFrom === i ? "border-foreground" : "border-transparent",
              )}
            >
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

function SlideCountRow({
  value,
  min,
  max,
  onChange,
}: {
  value: number
  min: number
  max: number
  onChange: (n: number) => void
}) {
  return (
    <View className="flex-row items-center gap-4 rounded-3xl bg-surface p-4">
      <View className="flex-1 gap-0.5">
        <Text variant="subheading">Slides</Text>
        <Text variant="caption" tone="muted">
          Up to {MAX_SLIDES}. New slides carry the look on with more of your photos.
        </Text>
      </View>
      <View className="flex-row items-center gap-2">
        <IconButton
          icon="minus"
          size="sm"
          variant="soft"
          testID="slides-fewer"
          accessibilityLabel="Fewer slides"
          disabled={value <= min}
          className={cn(value <= min && "opacity-40")}
          onPress={() => onChange(value - 1)}
        />
        <Text variant="heading" className="w-8 text-center" testID="slide-count">
          {value}
        </Text>
        <IconButton
          icon="plus"
          size="sm"
          variant="soft"
          testID="slides-more"
          accessibilityLabel="More slides"
          disabled={value >= max}
          className={cn(value >= max && "opacity-40")}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  )
}

/** A small drawing of each frame style, for the frame picker. */
function FrameSample({ frame }: { frame: FrameStyle }) {
  const photo = "h-full w-full bg-brand/40"
  if (frame === "border")
    return (
      <View className="h-12 w-10 bg-white p-1 shadow-surface">
        <View className={photo} />
      </View>
    )
  if (frame === "polaroid")
    return (
      <View className="h-12 w-10 bg-white p-1 pb-3 shadow-surface">
        <View className={photo} />
      </View>
    )
  if (frame === "rounded")
    return (
      <View className="h-12 w-10 overflow-hidden rounded-xl">
        <View className={photo} />
      </View>
    )
  return (
    <View className="h-12 w-10 overflow-hidden rounded-t-full">
      <View className={photo} />
    </View>
  )
}

function StickersPanel({
  frame,
  onFrame,
  selected,
  onAdd,
  onResize,
  onTurn,
  onRemove,
  onDeselect,
}: {
  frame: FrameStyle
  onFrame: (frame: FrameStyle) => void
  selected: Project["stickers"][number] | null
  onAdd: (kind: StickerKind) => void
  onResize: (factor: number) => void
  onTurn: () => void
  onRemove: () => void
  onDeselect: () => void
}) {
  return (
    <View className="gap-5">
      {selected ? (
        <View className="gap-3 rounded-3xl bg-surface p-4" testID="sticker-tools">
          <View className="flex-row items-center justify-between">
            <Text variant="subheading">{STICKERS[selected.kind].label}</Text>
            <Button label="Done" size="sm" variant="ghost" onPress={onDeselect} />
          </View>
          <View className="flex-row gap-2">
            {(
              [
                { icon: "zoom-out", label: "Smaller", run: () => onResize(1 / 1.2) },
                { icon: "zoom-in", label: "Bigger", run: () => onResize(1.2) },
                { icon: "rotate", label: "Turn", run: onTurn },
                { icon: "trash", label: "Remove", run: onRemove },
              ] as const
            ).map((a) => (
              <PressableScale
                key={a.label}
                accessibilityLabel={a.label}
                onPress={a.run}
                className="flex-1"
              >
                <View className="items-center gap-1.5 rounded-2xl bg-default py-3">
                  <Icon name={a.icon} size={20} tone="foreground" />
                  <Text variant="caption" className="text-[12px]">
                    {a.label}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </View>
        </View>
      ) : null}

      <View className="gap-3">
        <Text variant="overline" tone="muted">
          Photo frames
        </Text>
        <View className="flex-row gap-2.5">
          {FRAMES.map((f) => {
            const isOn = f.value === frame
            return (
              <PressableScale
                key={f.value}
                testID={`frame-${f.value}`}
                haptic="select"
                accessibilityLabel={`${f.label} frame`}
                accessibilityState={{ selected: isOn }}
                onPress={() => onFrame(f.value)}
                className="flex-1"
              >
                <View
                  className={cn(
                    "items-center gap-2 rounded-3xl border-2 bg-surface py-3",
                    isOn ? "border-foreground" : "border-transparent",
                  )}
                >
                  <FrameSample frame={f.value} />
                  <Text variant="caption" className="text-[12px] font-sans-semibold">
                    {f.label}
                  </Text>
                </View>
              </PressableScale>
            )
          })}
        </View>
      </View>

      <View className="gap-3">
        <Text variant="overline" tone="muted">
          Stickers
        </Text>
        <View className="flex-row flex-wrap gap-2.5">
          {STICKER_KINDS.map((kind) => (
            <PressableScale
              key={kind}
              testID={`sticker-${kind}`}
              accessibilityLabel={`Add a ${STICKERS[kind].label.toLowerCase()} sticker`}
              onPress={() => onAdd(kind)}
            >
              <View className="size-[62px] items-center justify-center rounded-2xl bg-surface">
                <StickerArt
                  kind={kind}
                  width={kind === "tape" || kind === "squiggle" || kind === "arrow" ? 44 : 34}
                  color={STICKERS[kind].color === "ink" ? "#2B2622" : STICKERS[kind].color}
                />
              </View>
            </PressableScale>
          ))}
        </View>
        {!selected ? (
          <Text variant="caption" tone="muted">
            Tap one to add it to the slide you&apos;re on.
          </Text>
        ) : null}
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
  onShareStory,
  onClose,
  onRetry,
  onRemoveWatermark,
}: {
  state: ExportState
  slides: number
  watermark: boolean
  onShareStory: () => void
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
            <Button
              testID="share-story"
              label="Share to your story"
              variant="secondary"
              icon="share"
              onPress={onShareStory}
            />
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
  layout: template,
  watermark,
  onProgress,
  onDone,
  onFail,
}: {
  project: Project
  layout: Template
  watermark: boolean
  onProgress: (done: number) => void
  onDone: (count: number) => void
  onFail: (message: string) => void
}) {
  const refs = useRef<(View | null)[]>([])
  const loaded = useRef(0)
  const slideWidth = EXPORT_WIDTH / PixelRatio.get()
  const expected = useMemo(
    () =>
      photoLoadsOn(
        template,
        project,
        Array.from({ length: template.slides }, (_, i) => i),
      ),
    [template, project],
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
        onFail("Fotodrop needs permission to add photos. You can allow it in Settings.")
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

/** Draws the story image behind the screen, captures it at 1080 by 1920 and hands back the file. */
function StoryStage({
  project,
  layout,
  watermark,
  onDone,
}: {
  project: Project
  layout: Template
  watermark: boolean
  onDone: (uri: string | null) => void
}) {
  const ref = useRef<View>(null)
  const loaded = useRef(0)
  const expected = photoLoadsOn(layout, project, [0, 1].slice(0, layout.slides))

  useEffect(() => {
    let cancelled = false
    async function run() {
      const started = Date.now()
      while (loaded.current < expected && Date.now() - started < 4000) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      await nextFrame()
      await nextFrame()
      if (!ref.current) throw new Error("not ready")
      const uri = await captureRef(ref.current, {
        format: "jpg",
        quality: 0.92,
        result: "tmpfile",
        ...STORY,
      })
      if (!cancelled) onDone(uri)
    }
    run().catch(() => !cancelled && onDone(null))
    return () => {
      cancelled = true
    }
    // Runs once per share.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <View pointerEvents="none" style={styles.offscreen}>
      <StoryCard
        ref={ref}
        project={project}
        layout={layout}
        width={STORY.width / PixelRatio.get()}
        watermark={watermark}
        onImageLoad={() => {
          loaded.current += 1
        }}
      />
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
