import { FC, useMemo } from "react"
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { markOnboarded } from "@/carousel/onboarding"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { getTemplate } from "@/carousel/templates"
import { PillButton, Text, ui } from "@/carousel/ui"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface OnboardingScreenProps extends AppStackScreenProps<"Onboarding"> {}

/** First launch: one screen that shows the seamless effect, then a soft paywall. */
export const OnboardingScreen: FC<OnboardingScreenProps> = function OnboardingScreen({
  navigation,
}) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { isActive } = useEntitlement()
  const template = getTemplate("polaroid")
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const slideWidth = Math.min(width * 0.62, 300)

  function start() {
    markOnboarded()
    navigation.reset({
      index: isActive ? 0 : 1,
      routes: isActive ? [{ name: "Home" }] : [{ name: "Home" }, { name: "Paywall" }],
    })
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.copy}>
        <Text style={styles.title}>Carousels that flow</Text>
        <Text style={styles.subtitle}>
          Drop in your photos and get a seamless Instagram carousel, ready to post.
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.preview}
      >
        <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={3} />
      </ScrollView>
      <View style={styles.copy}>
        <PillButton testID="get-started" label="Get started" onPress={start} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  copy: { alignSelf: "center", gap: 12, maxWidth: 520, paddingHorizontal: 24, width: "100%" },
  preview: { paddingHorizontal: 24 },
  root: { backgroundColor: ui.bg, flex: 1, gap: 28, justifyContent: "space-between" },
  subtitle: { color: ui.muted, fontFamily: ui.sans, fontSize: 17, lineHeight: 24 },
  title: { color: ui.ink, fontFamily: ui.serif, fontSize: 40, lineHeight: 44 },
})
