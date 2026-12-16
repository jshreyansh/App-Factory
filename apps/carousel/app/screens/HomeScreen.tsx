import { FC, useMemo, useState } from "react"
import { useWindowDimensions, View, StyleSheet } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { useEntitlement } from "@app-factory/paywall"
import {
  Badge,
  BrandGradient,
  Icon,
  IconButton,
  PressableScale,
  Screen,
  Segmented,
  Text,
  enterUp,
} from "@app-factory/ui"
import { ArrowRight, Crown, Lock, Settings2 } from "lucide-react-native"
import Animated from "react-native-reanimated"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { loadVibe } from "@/carousel/onboarding"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { templates, type Template } from "@/carousel/templates"
import { orderForVibe } from "@/carousel/vibes"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface HomeScreenProps extends AppStackScreenProps<"Home"> {}

type Filter = "all" | "free" | "pro"

/** The template gallery. */
export const HomeScreen: FC<HomeScreenProps> = function HomeScreen({ navigation }) {
  const { isActive } = useEntitlement()
  const { width } = useWindowDimensions()
  const [filter, setFilter] = useState<Filter>("all")
  const contentWidth = Math.min(width, 560) - 40

  const shown = useMemo(() => {
    const ordered = orderForVibe(templates, loadVibe())
    if (filter === "free") return ordered.filter((t) => !t.pro)
    if (filter === "pro") return ordered.filter((t) => t.pro)
    return ordered
  }, [filter])

  function open(template: Template) {
    if (template.pro && !isActive) navigation.navigate("Paywall")
    else navigation.navigate("Editor", { templateId: template.id })
  }

  return (
    <Screen scroll contentClassName="gap-5 pt-2">
      <View className="flex-row items-center justify-between">
        <Text variant="title" className="text-[36px] leading-[40px]" testID="home-heading">
          Seamly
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
                  <Icon as={Crown} size={16} tone="brand-foreground" strokeWidth={2.2} />
                  <Text variant="label" tone="onBrand" className="font-sans-semibold">
                    Go Pro
                  </Text>
                </View>
              </BrandGradient>
            </PressableScale>
          ) : null}
          <IconButton
            icon={Settings2}
            accessibilityLabel="Settings"
            testID="open-settings"
            onPress={() => navigation.navigate("Settings")}
          />
        </View>
      </View>

      <Text variant="body" tone="muted" className="-mt-3">
        Pick a look. Your photos flow across every slide.
      </Text>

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
          {locked ? (
            <View className="absolute right-2.5 top-2.5">
              <Badge label="Pro" tone="glass" icon={Lock} />
            </View>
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
            <Badge label="Pro" icon={Crown} />
          ) : (
            <Badge label="Free" tone="neutral" />
          )}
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
      accessibilityLabel="See Seamly Pro"
    >
      <View className="flex-row items-center gap-3.5 rounded-3xl bg-brand-soft p-4">
        <View className="size-11 items-center justify-center overflow-hidden rounded-2xl">
          <BrandGradient style={StyleSheet.absoluteFill} />
          <View>
            <Icon as={Crown} size={20} tone="brand-foreground" strokeWidth={2.2} />
          </View>
        </View>
        <View className="flex-1">
          <Text variant="subheading">Unlock all 9 templates</Text>
          <Text variant="caption" tone="muted">
            No watermark, and every new look we add.
          </Text>
        </View>
        <Icon as={ArrowRight} size={20} tone="brand" />
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  fade: { bottom: 0, position: "absolute", right: 0, top: 0, width: 56 },
})
