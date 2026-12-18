import { useEffect, useRef } from "react"
import { AppState } from "react-native"
import type { VideoPlayer } from "expo-video"
import { useNavigation } from "@react-navigation/native"

/**
 * Pauses a screen's video players when the screen loses focus or the app goes to the background,
 * and pauses and mutes them as the screen is removed. expo-video releases a player on unmount, but
 * on iOS the native player can outlive the screen for a moment (the view still holds it during the
 * close animation) and keep playing its sound, so we stop it ourselves first.
 *
 * It also guards against anything starting a player later, such as a loop or count-in that fires
 * just after the screen was left: a player that starts while its screen isn't in front is paused
 * straight away, so only the screen in front ever makes sound.
 */
export function useStopOnLeave(players: (VideoPlayer | null | undefined)[]) {
  const navigation = useNavigation()
  const ref = useRef(players)
  ref.current = players

  useEffect(() => {
    const each = (fn: (p: VideoPlayer) => void) => {
      for (const p of ref.current) {
        if (!p) continue
        try {
          fn(p)
        } catch {
          // Already released.
        }
      }
    }
    const pause = () => each((p) => p.pause())
    const silence = () =>
      each((p) => {
        p.pause()
        p.muted = true
      })
    const offBlur = navigation.addListener("blur", pause)
    const offRemove = navigation.addListener("beforeRemove", silence)
    const app = AppState.addEventListener("change", (s) => {
      if (s === "background") pause()
    })
    return () => {
      offBlur()
      offRemove()
      app.remove()
      silence()
    }
  }, [navigation])

  const key = players.map((p) => (p ? "1" : "0")).join("")
  useEffect(() => {
    const subs = ref.current
      .filter((p): p is VideoPlayer => Boolean(p))
      .map((p) =>
        p.addListener("playingChange", ({ isPlaying }) => {
          if (!isPlaying) return
          const away = !navigation.isFocused() || AppState.currentState === "background"
          if (!away) return
          try {
            p.pause()
          } catch {
            // Already released.
          }
        }),
      )
    return () => subs.forEach((s) => s.remove())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-subscribe when a player appears
  }, [navigation, key, ...players])
}
