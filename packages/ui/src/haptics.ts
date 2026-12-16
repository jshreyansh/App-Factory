import { Platform } from "react-native"
import * as Haptics from "expo-haptics"

const supported = Platform.OS === "ios" || Platform.OS === "android"

function run(fn: () => Promise<void>) {
  if (supported) fn().catch(() => undefined)
}

/** Small, consistent haptics. They do nothing on web. */
export const haptics = {
  /** A light tap, for buttons and cards. */
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A firmer tap, for the main action on a screen. */
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A tick, for picking an option. */
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
}

export type HapticKind = keyof typeof haptics
