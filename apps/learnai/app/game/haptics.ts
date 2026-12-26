/** Touch feedback. Every call is safe on phones without haptics. */
import * as Haptics from "expo-haptics"

const safe = (p: Promise<void>) => p.catch(() => {})

export const haptic = {
  /** A tap on a toy part: chips, bars, cuts. */
  tick: () => safe(Haptics.selectionAsync()),
  light: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  right: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  wrong: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  /** Pressing a big button down. */
  press: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** End of a level: three quick beats. */
  celebrate: () => {
    safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
    setTimeout(() => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 220)
    setTimeout(() => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)), 420)
  },
}
