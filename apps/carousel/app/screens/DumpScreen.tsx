import { FC, useEffect, useMemo, useState } from "react"
import { useWindowDimensions, View } from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import { track } from "@app-factory/telemetry"
import {
  Badge,
  BusyOverlay,
  Button,
  Icon,
  PressableScale,
  Screen,
  Text,
  TopBar,
  enterUp,
  haptics,
} from "@app-factory/ui"
import Animated from "react-native-reanimated"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { COLLAGE_STYLES, DUMP_PICK_LIMIT, type CollageStyle } from "@/carousel/collage"
import { PICK_DETAIL, pickPhotos } from "@/carousel/pickPhotos"
import { screenshotMode } from "@/carousel/preview"
import {
  leftoverPhotos,
  newCollageProject,
  projectLayout,
  type PhotoSource,
} from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

const WAY_STAGGER_MS = 350

interface DumpScreenProps extends AppStackScreenProps<"Dump"> {}

/**
 * Photo dump: pick a pile of photos at once and see every way they could be posted, each
 * already laid out with them, then open one in the editor.
 */
export const DumpScreen: FC<DumpScreenProps> = function DumpScreen({ navigation, route }) {
  const { width } = useWindowDimensions()
  const { isActive } = useEntitlement()
  const [photos, setPhotos] = useState<PhotoSource[] | null>(null)
  const [samples, setSamples] = useState(false)
  const [adding, setAdding] = useState(false)
  const contentWidth = Math.min(width, 560) - 40
  // A grid first when they came for a collage.
  const ways = useMemo(() => {
    const first = route.params?.style
    if (!first) return COLLAGE_STYLES
    return [...COLLAGE_STYLES].sort((a, b) => (a.value === first ? -1 : b.value === first ? 1 : 0))
  }, [route.params?.style])

  // The ways appear one after another, so the first fills in quickly instead of every
  // way loading every photo at once behind a blank screen.
  const [shown, setShown] = useState(screenshotMode ? COLLAGE_STYLES.length : 1)
  useEffect(() => {
    if (screenshotMode) return
    setShown(1)
    if (!photos) return
    const timer = setInterval(() => {
      setShown((n) => {
        if (n >= ways.length) clearInterval(timer)
        return Math.min(n + 1, ways.length)
      })
    }, WAY_STAGGER_MS)
    return () => clearInterval(timer)
  }, [photos, ways.length])

  async function pick() {
    // The picker covers the screen, so this only shows once it closes and the photos copy in.
    setAdding(true)
    const picked = await pickPhotos(DUMP_PICK_LIMIT).finally(() => setAdding(false))
    if (picked.length === 0) return
    track("photos_picked", { count: picked.length, flow: "dump" })
    haptics.success()
    setSamples(false)
    setPhotos(picked)
  }

  function trySamples() {
    haptics.tap()
    setSamples(true)
    setPhotos(samplePhotos)
  }

  // Opens the picker straight away, as the reason to be here is the photos.
  useEffect(() => {
    if (screenshotMode) trySamples()
    else pick()
    // Only on first open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function open(style: CollageStyle) {
    if (!photos) return
    track("way_opened", { style, photos: photos.length, samples })
    navigation.navigate("Editor", {
      templateId: "collage",
      collage: style,
      photos: samples ? undefined : photos,
    })
  }

  return (
    <Screen
      scroll
      contentClassName="gap-5 pt-2"
      header={<TopBar title="Photo dump" onBack={() => navigation.goBack()} />}
      overlay={adding ? <BusyOverlay label="Adding your photos" detail={PICK_DETAIL} /> : null}
    >
      {!photos ? (
        <View className="gap-4 pt-4">
          <PressableScale testID="dump-pick" onPress={pick} accessibilityLabel="Pick your photos">
            <View className="items-center gap-3 rounded-3xl border-2 border-dashed border-separator bg-surface px-6 py-10">
              <View className="size-16 items-center justify-center rounded-full bg-brand-soft">
                <Icon name="add-photo" size={30} tone="brand" />
              </View>
              <Text variant="heading" align="center">
                Pick your photos
              </Text>
              <Text variant="body" tone="muted" align="center">
                Choose up to {DUMP_PICK_LIMIT} at once, in the order you like. We&apos;ll show you
                every way to post them.
              </Text>
            </View>
          </PressableScale>
          <Button
            testID="dump-samples"
            label="Try with sample photos"
            variant="ghost"
            onPress={trySamples}
          />
        </View>
      ) : (
        <>
          <View className="gap-1">
            <Text variant="title" className="text-[30px] leading-[34px]" testID="dump-heading">
              {ways.length} ways to post {photos.length === 1 ? "it" : `these ${photos.length}`}
            </Text>
            <Text variant="body" tone="muted">
              {samples
                ? "These are sample photos. Pick yours to see them laid out."
                : shown < ways.length
                  ? `Laying out your photos, ${shown} of ${ways.length} ways so far`
                  : "Tap one to fine-tune it. Every photo stays in your order."}
            </Text>
          </View>

          {ways.slice(0, shown).map((s, i) => (
            <Animated.View key={s.value} entering={enterUp(Math.min(i, 5))}>
              <WayCard
                style={s.value}
                photos={photos}
                width={contentWidth}
                locked={s.pro && !isActive}
                onPress={() => open(s.value)}
              />
            </Animated.View>
          ))}

          <Button
            testID="dump-pick-again"
            label={samples ? "Pick my photos" : "Pick again"}
            variant="secondary"
            icon="photos"
            onPress={pick}
          />
        </>
      )}
    </Screen>
  )
}

function WayCard({
  style,
  photos,
  width,
  locked,
  onPress,
}: {
  style: CollageStyle
  photos: PhotoSource[]
  width: number
  locked: boolean
  onPress: () => void
}) {
  const info = COLLAGE_STYLES.find((s) => s.value === style)!
  const project = useMemo(() => newCollageProject(style, photos), [style, photos])
  const layout = useMemo(() => projectLayout(project), [project])
  const left = leftoverPhotos(project).length
  const inner = width - 20
  const visible = Math.min(layout.slides, 2.4)
  const slideWidth = (inner - 2 * (Math.ceil(visible) - 1)) / visible

  return (
    <PressableScale
      testID={`way-${style}`}
      accessibilityLabel={`${info.label}, ${layout.slides} slides${locked ? ", Pro" : ""}`}
      onPress={onPress}
      scaleTo={0.98}
    >
      <View className="gap-3 rounded-[28px] bg-surface p-2.5 shadow-surface">
        <View className="overflow-hidden rounded-[20px]">
          <CarouselStrip template={layout} project={project} slideWidth={slideWidth} gap={2} />
        </View>
        <View className="flex-row items-center justify-between px-2 pb-1.5">
          <View className="flex-1 gap-0.5">
            <Text variant="heading" className="text-[22px] leading-[26px]">
              {info.label}
            </Text>
            <Text variant="caption" tone="muted">
              {layout.slides} slides · {info.blurb.toLowerCase()}
              {left > 0 ? ` · ${left} left over` : ""}
            </Text>
          </View>
          {info.pro ? <Badge label="Pro" icon="crown" /> : <Badge label="Free" tone="neutral" />}
        </View>
      </View>
    </PressableScale>
  )
}
