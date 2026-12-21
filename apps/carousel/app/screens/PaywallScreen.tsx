import { FC, useMemo } from "react"
import { useWindowDimensions } from "react-native"
import { Paywall } from "@app-factory/paywall"
import { Marquee } from "@app-factory/ui"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { samplePlans, screenshotMode } from "@/carousel/preview"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { getTemplate, templates } from "@/carousel/templates"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface PaywallScreenProps extends AppStackScreenProps<"Paywall"> {}

/** Fotodrop Pro, sold through the shared paywall in subscription mode. */
export const PaywallScreen: FC<PaywallScreenProps> = function PaywallScreen({ navigation, route }) {
  const template = getTemplate("film")
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const { width } = useWindowDimensions()
  const slideWidth = Math.min(width * 0.34, 150)
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("Home"))

  return (
    <Paywall
      title={`${factoryConfig.displayName} Pro`}
      subtitle="Make every post look designed."
      features={[
        "Torn paper and editorial photo dumps",
        `All ${templates.length} templates, every look and font`,
        "No watermark on your slides",
      ]}
      hero={
        <Marquee speed={22}>
          <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={3} />
        </Marquee>
      }
      previewPackages={screenshotMode ? samplePlans() : undefined}
      termsUrl={factoryConfig.links.terms}
      privacyUrl={factoryConfig.links.privacy}
      source={route.params?.source}
      onClose={close}
      onUnlocked={close}
    />
  )
}
