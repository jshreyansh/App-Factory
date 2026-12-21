import { FC, useMemo, useState } from "react"
import { useWindowDimensions, View, StyleSheet } from "react-native"
import { useEntitlement } from "@app-factory/paywall"
import {
  Button,
  haptics,
  Icon,
  IconButton,
  Marquee,
  OptionCard,
  ProgressBar,
  Screen,
  Text,
  enterUp,
} from "@app-factory/ui"
import Animated, { FadeInRight, FadeOutLeft } from "react-native-reanimated"

import { CarouselStrip } from "@/carousel/CarouselStrip"
import { markOnboarded, saveVibe } from "@/carousel/onboarding"
import { newProject } from "@/carousel/project"
import { samplePhotos } from "@/carousel/samples"
import { getTemplate } from "@/carousel/templates"
import { VIBES, type Vibe } from "@/carousel/vibes"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface OnboardingScreenProps extends AppStackScreenProps<"Onboarding"> {}

const STEPS = 3

/** First launch: what Fotodrop does, what they post about, how it works, then a soft paywall. */
export const OnboardingScreen: FC<OnboardingScreenProps> = function OnboardingScreen({
  navigation,
}) {
  const { isActive } = useEntitlement()
  const [step, setStep] = useState(0)
  const [vibe, setVibe] = useState<Vibe | null>(null)

  function next() {
    if (step < STEPS - 1) {
      setStep(step + 1)
      return
    }
    if (vibe) saveVibe(vibe)
    markOnboarded()
    haptics.success()
    navigation.reset({
      index: isActive ? 0 : 1,
      routes: isActive
        ? [{ name: "Home" }]
        : [{ name: "Home" }, { name: "Paywall", params: { source: "onboarding" } }],
    })
  }

  const footer = (
    <Button
      testID={step === 0 ? "get-started" : `onboarding-next-${step}`}
      label={step === 0 ? "Get started" : step === 1 ? "Continue" : "Start creating"}
      iconRight="arrow-right"
      isDisabled={step === 1 && !vibe}
      onPress={next}
    />
  )

  return (
    <Screen footer={footer} contentClassName="px-0">
      {step > 0 ? (
        <View className="flex-row items-center gap-4 px-5 pb-2 pt-1">
          <IconButton
            icon="back"
            variant="ghost"
            accessibilityLabel="Back"
            onPress={() => setStep(step - 1)}
          />
          <ProgressBar value={(step + 1) / STEPS} className="flex-1" />
          <Text variant="label" tone="muted" className="w-10 text-right">
            {step + 1}/{STEPS}
          </Text>
        </View>
      ) : null}

      <Animated.View
        key={step}
        entering={FadeInRight.duration(320)}
        exiting={FadeOutLeft.duration(160)}
        className="flex-1"
      >
        {step === 0 ? <Welcome /> : null}
        {step === 1 ? <VibeStep vibe={vibe} onPick={setVibe} /> : null}
        {step === 2 ? <HowItWorks /> : null}
      </Animated.View>
    </Screen>
  )
}

function Welcome() {
  const { width } = useWindowDimensions()
  const template = getTemplate("polaroid")
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const slideWidth = Math.min(width * 0.58, 280)

  return (
    <View className="flex-1 pt-4">
      <Animated.View entering={enterUp(0)} className="flex-row items-center gap-2 px-6">
        <View className="size-2 rounded-full bg-brand" />
        <Text variant="overline" tone="muted">
          Fotodrop
        </Text>
      </Animated.View>

      <View className="flex-1 justify-center py-6">
        <Animated.View entering={enterUp(1)} style={{ transform: [{ rotate: "-3deg" }] }}>
          <Marquee speed={26}>
            <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={3} />
          </Marquee>
        </Animated.View>
      </View>

      <Animated.View entering={enterUp(2)} className="gap-3 px-6 pb-2">
        <Text variant="display">
          Carousels{"\n"}that{" "}
          <Text variant="display" tone="brand">
            flow.
          </Text>
        </Text>
        <Text variant="body" tone="muted" className="text-[17px] leading-[25px]">
          Drop in your photos and get one seamless swipe, sized and ready for Instagram.
        </Text>
      </Animated.View>
    </View>
  )
}

function VibeStep({ vibe, onPick }: { vibe: Vibe | null; onPick: (v: Vibe) => void }) {
  return (
    <Animated.ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.options}
    >
      <View className="mb-3 gap-2">
        <Text variant="title">What do you post?</Text>
        <Text variant="body" tone="muted">
          We&apos;ll put the templates that suit you first.
        </Text>
      </View>
      {VIBES.map((v, i) => (
        <Animated.View key={v.id} entering={enterUp(i)}>
          <OptionCard
            testID={`vibe-${v.id}`}
            icon={v.icon}
            title={v.title}
            description={v.description}
            selected={vibe === v.id}
            onPress={() => onPick(v.id)}
          />
        </Animated.View>
      ))}
    </Animated.ScrollView>
  )
}

const HOW = [
  {
    icon: "carousel" as const,
    title: "Pick a template",
    text: "Nine looks, from polaroids to big type.",
  },
  {
    icon: "photos" as const,
    title: "Add your photos",
    text: "They flow across the slides on their own.",
  },
  {
    icon: "send" as const,
    title: "Post in order",
    text: "We save each slide to Photos, numbered and ready.",
  },
]

function HowItWorks() {
  const { width } = useWindowDimensions()
  const template = getTemplate("arches")
  const project = useMemo(() => newProject(template, samplePhotos), [template])
  const slideWidth = (Math.min(width, 560) - 40 - 2 * (template.slides - 1)) / template.slides

  return (
    <View className="flex-1 gap-7 px-5 pt-5">
      <View className="gap-2">
        <Text variant="title">Three taps to a seamless post</Text>
        <Text variant="body" tone="muted">
          Every slide lines up, so the swipe feels like one picture.
        </Text>
      </View>

      <Animated.View entering={enterUp(0)} className="overflow-hidden rounded-2xl">
        <CarouselStrip template={template} project={project} slideWidth={slideWidth} gap={2} />
      </Animated.View>

      <View className="gap-5">
        {HOW.map((item, i) => (
          <Animated.View key={item.title} entering={enterUp(i + 1)} className="flex-row gap-4">
            <View className="size-12 items-center justify-center rounded-2xl bg-surface">
              <Icon name={item.icon} size={22} />
            </View>
            <View className="flex-1 gap-0.5 pt-0.5">
              <Text variant="subheading">
                {i + 1}. {item.title}
              </Text>
              <Text variant="caption" tone="muted" className="text-[14px] leading-[20px]">
                {item.text}
              </Text>
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  options: { gap: 10, paddingBottom: 24, paddingHorizontal: 20, paddingTop: 20 },
})
