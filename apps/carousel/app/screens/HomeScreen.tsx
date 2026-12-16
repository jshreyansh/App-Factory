import { FC, useMemo } from "react"
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { templates, type Template } from "@/carousel/templates"
import { Badge, Text, ui } from "@/carousel/ui"
import { PressableIcon } from "@/components/Icon"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface HomeScreenProps extends AppStackScreenProps<"Home"> {}

/** The template gallery. */
export const HomeScreen: FC<HomeScreenProps> = function HomeScreen({ navigation }) {
  const { isActive } = useEntitlement()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const contentWidth = Math.min(width, 560) - 40

  function open(template: Template) {
    if (template.pro && !isActive) navigation.navigate("Paywall")
    else navigation.navigate("Editor", { templateId: template.id })
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.header}>
          <Text style={styles.title} testID="home-heading">
            Carousel Studio
          </Text>
          <PressableIcon
            icon="settings"
            size={24}
            color={ui.ink}
            accessibilityLabel="Settings"
            onPress={() => navigation.navigate("Settings")}
          />
        </View>
        <Text style={styles.subtitle}>
          Pick a template. Your photos flow from one slide to the next.
        </Text>

        {!isActive ? (
          <Pressable
            accessibilityRole="button"
            style={styles.banner}
            onPress={() => navigation.navigate("Paywall")}
          >
            <Text style={styles.bannerTitle}>Unlock every template</Text>
            <Text style={styles.bannerText}>
              Pro adds 6 more templates and removes the watermark.
            </Text>
          </Pressable>
        ) : null}

        {templates.map((template) => (
          <TemplateCard
            key={template.id}
            template={template}
            locked={template.pro && !isActive}
            width={contentWidth}
            onPress={() => open(template)}
          />
        ))}
      </ScrollView>
    </View>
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
  const gap = 2
  const slideWidth = (width - 24 - gap * (template.slides - 1)) / template.slides

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${template.name} template${locked ? ", Pro" : ""}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={gap} />
      <View style={styles.cardRow}>
        <View>
          <Text style={styles.cardTitle}>{template.name}</Text>
          <Text style={styles.cardMeta}>{template.slides} slides</Text>
        </View>
        {template.pro ? <Badge label="PRO" /> : <Text style={styles.free}>Free</Text>}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: ui.ink,
    borderRadius: 18,
    gap: 4,
    padding: 18,
  },
  bannerText: { color: ui.bg, fontFamily: ui.sans, fontSize: 14, opacity: 0.8 },
  bannerTitle: { color: ui.bg, fontFamily: ui.serif, fontSize: 22 },
  card: {
    backgroundColor: ui.card,
    borderRadius: 18,
    gap: 12,
    padding: 12,
  },
  cardMeta: { color: ui.muted, fontFamily: ui.sans, fontSize: 13 },
  cardRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  cardTitle: { color: ui.ink, fontFamily: ui.serif, fontSize: 20 },
  content: { alignSelf: "center", gap: 16, maxWidth: 560, padding: 20, width: "100%" },
  free: { color: ui.muted, fontFamily: ui.sansMedium, fontSize: 13 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  pressed: { opacity: 0.85 },
  root: { backgroundColor: ui.bg, flex: 1 },
  subtitle: { color: ui.muted, fontFamily: ui.sans, fontSize: 16, marginTop: -8 },
  title: { color: ui.ink, fontFamily: ui.serif, fontSize: 34 },
})
