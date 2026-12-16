import { FC, useMemo } from "react"
import { ScrollView, StyleSheet, View } from "react-native"
import { Paywall } from "@app-factory/paywall"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { getTemplate } from "@/carousel/templates"
import { ui } from "@/carousel/ui"
import { Screen } from "@/components/Screen"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface PaywallScreenProps extends AppStackScreenProps<"Paywall"> {}

/** Carousel Studio Pro, sold through the shared paywall in subscription mode. */
export const PaywallScreen: FC<PaywallScreenProps> = function PaywallScreen({ navigation }) {
  const template = getTemplate("film")
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))

  return (
    <Screen
      preset="fixed"
      safeAreaEdges={["top", "bottom"]}
      backgroundColor={ui.bg}
      contentContainerStyle={styles.flex}
    >
      <View style={styles.preview}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <CarouselStrip template={template} project={project} slideWidth={120} gap={2} />
        </ScrollView>
      </View>
      <Paywall
        style={styles.flex}
        title={`${factoryConfig.displayName} Pro`}
        subtitle="Make every post look designed."
        features={[
          "All 9 templates, including Film strip, Arches and Moodboard",
          "No watermark on your slides",
          "Every template we add later",
        ]}
        termsUrl={factoryConfig.links.terms}
        privacyUrl={factoryConfig.links.privacy}
        accentColor={ui.ink}
        onClose={close}
        onUnlocked={close}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  preview: { paddingTop: 12 },
})
