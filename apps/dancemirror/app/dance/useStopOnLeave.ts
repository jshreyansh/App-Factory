import { useEffect, useRef } from "react"
import { AppState } from "react-native"
import type { VideoPlayer } from "expo-video"
import { useNavigation } from "@react-navigation/native"

/**
 * Pauses a screen's video players when the screen loses focus or the app goes to the background,
 * and pauses and mutes them as the screen is removed. expo-video releases a player on unmount, but
 * on iOS the native player can outlive the screen for a moment (the view still holds it during the
 * close animation) and keep playing its sound, so we stop it ourselves first.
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
}
