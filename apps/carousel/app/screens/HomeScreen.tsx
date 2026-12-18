import { FC, useMemo, useState } from "react"
import { useWindowDimensions, View, StyleSheet } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { AdBanner, useAds } from "@app-factory/ads"
import { useEntitlement } from "@app-factory/paywall"
import { track } from "@app-factory/telemetry"
import {
  Badge,
  BrandGradient,
  Icon,
  IconButton,
  type IconName,
  PressableScale,
  Screen,
  Segmented,
  Text,
  enterUp,
} from "@app-factory/ui"
import Animated from "react-native-reanimated"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { loadVibe } from "@/carousel/onboarding"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { getTemplate, RECAP_ID, templates, type Template } from "@/carousel/templates"
import { orderForVibe } from "@/carousel/vibes"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface HomeScreenProps extends AppStackScreenProps<"Home"> {}

type Filter = "all" | "free" | "pro"

/** The template gallery. */
export const HomeScreen: FC<HomeScreenProps> = function HomeScreen({ navigation }) {
  const { isActive } = useEntitlement()
  const { adsOn } = useAds()
  const { width } = useWindowDimensions()
  const [filter, setFilter] = useState<Filter>("all")
  const contentWidth = Math.min(width, 560) - 40

  const shown = useMemo(() => {
    const ordered = orderForVibe(
      templates.filter((t) => t.id !== RECAP_ID),
      loadVibe(),
    )
    if (filter === "free") return ordered.filter((t) => !t.pro)
    if (filter === "pro") return ordered.filter((t) => t.pro)
    return ordered
  }, [filter])

  // Every template opens, Pro ones too, so people can try a look with their own photos.
  // Saving a Pro look is what asks for Pro (in the editor's Export).
  function open(template: Template) {
    track("template_opened", { template: template.id, pro: template.pro })
    navigation.navigate("Editor", { templateId: template.id })
  }

  return (
    <Screen
      scroll
      contentClassName="gap-5 pt-2"
      // Free users see one banner pinned under the gallery; Pro has none. Never in the editor.
      footer={adsOn ? <AdBanner placement="home" style={styles.banner} /> : undefined}
    >
      <View className="flex-row items-center justify-between">
        <Text variant="title" className="text-[36px] leading-[40px]" testID="home-heading">
          Fotodrop
        </Text>
        <View className="flex-row items-center gap-2">
          {!isActive ? (
            <PressableScale
              testID="go-pro"
              accessibilityLabel="Go Pro"
              onPress={() => navigation.navigate("Paywall")}
              className="overflow-hidden rounded-full"
            >
              <BrandGradient angle="horizontal">
                <View className="h-11 flex-row items-center gap-1.5 px-4">
                  <Icon name="crown" size={16} tone="brand-foreground" weight="medium" />
                  <Text variant="label" tone="onBrand" className="font-sans-semibold">
                    Go Pro
                  </Text>
                </View>
              </BrandGradient>
            </PressableScale>
          ) : null}
          <IconButton
            icon="settings"
            accessibilityLabel="Settings"
            testID="open-settings"
            onPress={() => navigation.navigate("Settings")}
          />
        </View>
      </View>

      <Text variant="body" tone="muted" className="-mt-3">
        Drop your photos in. Leave with a carousel.
      </Text>

      <View className="flex-row gap-3">
        <StartTile
          testID="start-dump"
          icon="stack"
          title="Photo dump"
          detail="Pick a pile, see every way to post it"
          onPress={() => navigation.navigate("Dump")}
        />
        <StartTile
          testID="start-collage"
          icon="grid"
          title="Collage"
          detail="Grids with spacing, corners and colour"
          onPress={() => navigation.navigate("Dump", { style: "grid" })}
        />
      </View>

      <RecapCard
        width={contentWidth}
        onPress={() => navigation.navigate("Editor", { templateId: RECAP_ID, autoPick: true })}
      />

      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        items={[
          { value: "all", label: "All" },
          { value: "free", label: "Free" },
          { value: "pro", label: "Pro" },
        ]}
      />

      {shown.map((template, i) => (
        <Animated.View key={`${filter}-${template.id}`} entering={enterUp(Math.min(i, 5))}>
          <TemplateCard
            template={template}
            locked={template.pro && !isActive}
            width={contentWidth}
            onPress={() => open(template)}
          />
          {!isActive && filter === "all" && i === 1 ? (
            <ProNudge onPress={() => navigation.navigate("Paywall")} />
          ) : null}
        </Animated.View>
      ))}
    </Screen>
  )
}

function TemplateCard({
  template,
  locked,
  width,
  onPress,
}: {
  template: Template
  locked: boolean
  width: number
  onPress: () => void
}) {
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const inner = width - 20
  // Show about two and a half slides, so the card hints that the carousel keeps going.
  const visible = Math.min(template.slides, 2.6)
  const slideWidth = (inner - 2 * (Math.ceil(visible) - 1)) / visible

  return (
    <PressableScale
      testID={`template-${template.id}`}
      accessibilityLabel={`${template.name} template${locked ? ", Pro" : ""}`}
      onPress={onPress}
      scaleTo={0.98}
    >
      <View className="gap-3 rounded-[28px] bg-surface p-2.5 shadow-surface">
        <View className="overflow-hidden rounded-[20px]">
          <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={2} />
          {template.slides > visible ? (
            <LinearGradient
              colors={["rgba(255,253,249,0)", "rgba(255,253,249,0.95)"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.fade}
            />
          ) : null}
        </View>
        <View className="flex-row items-center justify-between px-2 pb-1.5">
          <View className="gap-0.5">
            <Text variant="heading" className="text-[22px] leading-[26px]">
              {template.name}
            </Text>
            <Text variant="caption" tone="muted">
              {template.slides} slides · seamless
            </Text>
          </View>
          {template.pro ? (
            <Badge label="Pro" icon="crown" />
          ) : (
            <Badge label="Free" tone="neutral" />
          )}
        </View>
      </View>
    </PressableScale>
  )
}

/** The seasonal entry: pick your photos and get your year as a finished carousel. */
function RecapCard({ width, onPress }: { width: number; onPress: () => void }) {
  const template = getTemplate(RECAP_ID)
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const slideWidth = (width - 32) / 3.4

  return (
    <PressableScale
      testID="recap-card"
      accessibilityLabel="Make your 2026 recap"
      onPress={onPress}
      scaleTo={0.98}
    >
      <View className="overflow-hidden rounded-[28px] bg-[#16121C] p-4">
        <BrandGradient style={[StyleSheet.absoluteFill, styles.glow]} />
        <View className="flex-row items-start justify-between">
          <View className="flex-1 gap-1">
            <Text variant="overline" className="text-white/70">
              New for December
            </Text>
            <Text variant="title" className="text-[28px] leading-[32px] text-white">
              Your 2026 recap
            </Text>
            <Text variant="caption" className="text-white/75">
              Pick up to 14 photos. Fotodrop lays out your year across 5 slides.
            </Text>
          </View>
          <View className="size-10 items-center justify-center rounded-full bg-white">
            <Icon name="arrow-right" size={18} tone="brand" weight="semibold" />
          </View>
        </View>
        <View className="mt-4 overflow-hidden rounded-2xl">
          <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={2} />
        </View>
      </View>
    </PressableScale>
  )
}

function StartTile({
  icon,
  title,
  detail,
  onPress,
  testID,
}: {
  icon: IconName
  title: string
  detail: string
  onPress: () => void
  testID: string
}) {
  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={title}
      onPress={onPress}
      scaleTo={0.97}
      className="flex-1"
    >
      <View className="h-[132px] justify-between rounded-[24px] bg-surface p-4 shadow-surface">
        <View className="size-10 items-center justify-center rounded-2xl bg-brand-soft">
          <Icon name={icon} size={20} tone="brand" weight="medium" />
        </View>
        <View className="gap-0.5">
          <Text variant="subheading">{title}</Text>
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        </View>
      </View>
    </PressableScale>
  )
}

function ProNudge({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale
      testID="pro-nudge"
      onPress={onPress}
      className="mt-5"
      accessibilityLabel="See Fotodrop Pro"
    >
      <View className="flex-row items-center gap-3.5 rounded-3xl bg-brand-soft p-4">
        <View className="size-11 items-center justify-center overflow-hidden rounded-2xl">
          <BrandGradient style={StyleSheet.absoluteFill} />
          <View>
            <Icon name="crown" size={20} tone="brand-foreground" weight="medium" />
          </View>
        </View>
        <View className="flex-1">
          <Text variant="subheading">Unlock all {templates.length} templates</Text>
          <Text variant="caption" tone="muted">
            No watermark, and every new look we add.
          </Text>
        </View>
        <Icon name="arrow-right" size={20} tone="brand" />
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  // The footer pads 20 on each side; the banner runs edge to edge.
  banner: { marginHorizontal: -20 },
  fade: { bottom: 0, position: "absolute", right: 0, top: 0, width: 56 },
  glow: { opacity: 0.35 },
})
