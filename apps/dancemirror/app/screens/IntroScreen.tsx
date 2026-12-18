import { FC } from "react"
import { StyleSheet, View } from "react-native"
import { BrandGradient, Button, enterUp, haptics, Icon, Screen, Text } from "@app-factory/ui"
import Animated from "react-native-reanimated"

import { markIntroSeen } from "@/dance/sessions"
import { factoryConfig } from "@/factory.config"
import type { AppStackScreenProps } from "@/navigators/navigationTypes"

interface IntroScreenProps extends AppStackScreenProps<"Intro"> {}

const HIGHLIGHTS = [
  {
    icon: "swap" as const,
    title: "Mirror, slow-mo & named loops",
    body: "Flip left and right with L/R labels, slow down to 0.25×, trim, and save A–B loops.",
  },
  {
    icon: "steps" as const,
    title: "Steps found for you",
    body: "Reads the moves and the beat on your phone and splits the dance into steps, or mark them yourself as it plays.",
  },
  {
    icon: "camera" as const,
    title: "Film beside the reference",
    body: "Front camera next to the video with countdown, auto-stop, mic off, and side-by-side review.",
  },
]

/** First-launch intro explaining how MirrorStep works offline, before landing on Home. */
export const IntroScreen: FC<IntroScreenProps> = function IntroScreen({ navigation }) {
  function onStart() {
    markIntroSeen()
    haptics.success()
    navigation.reset({ index: 0, routes: [{ name: "Home" }] })
  }

  return (
    <Screen
      scroll
      footer={
        <View className="gap-2.5">
          <Button
            label="Get started"
            variant="brand"
            iconRight="arrow-right"
            onPress={onStart}
            testID="intro-start"
          />
          <Text variant="caption" tone="muted" align="center">
            100% on-device. No uploads, no subscription.
          </Text>
        </View>
      }
    >
      <View className="gap-7 pt-6">
        <Animated.View entering={enterUp(0)} className="gap-3">
          <View className="flex-row items-center gap-2">
            <View className="size-2 rounded-full bg-brand" />
            <Text variant="overline" tone="muted">
              {factoryConfig.displayName}
            </Text>
          </View>
          <Text variant="display">
            Your pocket{"\n"}
            <Text variant="display" tone="brand">
              dance mirror.
            </Text>
          </Text>
          <Text variant="body" tone="muted" className="text-[17px] leading-[25px]">
            Pick any dance video from your library and practise it offline, step by step.
          </Text>
        </Animated.View>

        <Animated.View entering={enterUp(1)} className="overflow-hidden rounded-[24px]">
          <BrandGradient angle="diagonal" style={StyleSheet.absoluteFill} />
          <View className="flex-row items-center justify-between px-5 py-4">
            <View className="flex-1 gap-0.5">
              <Text variant="label" tone="onBrand">
                Mirror · 0.25×–1× · 8-beat steps
              </Text>
              <Text variant="caption" tone="onBrand" className="opacity-90">
                Everything runs privately on your iPhone
              </Text>
            </View>
            <View className="size-11 items-center justify-center rounded-full bg-white/20">
              <Icon name="camera" size={22} tone="brand-foreground" />
            </View>
          </View>
        </Animated.View>

        <View className="gap-5">
          {HIGHLIGHTS.map((item, i) => (
            <Animated.View
              key={item.title}
              entering={enterUp(i + 2)}
              className="flex-row items-start gap-4"
            >
              <View className="size-12 items-center justify-center rounded-2xl bg-surface">
                <Icon name={item.icon} size={22} tone="brand" />
              </View>
              <View className="flex-1 gap-0.5 pt-0.5">
                <Text variant="subheading">{item.title}</Text>
                <Text variant="caption" tone="muted" className="text-[14px] leading-[20px]">
                  {item.body}
                </Text>
              </View>
            </Animated.View>
          ))}
        </View>
      </View>
    </Screen>
  )
}
