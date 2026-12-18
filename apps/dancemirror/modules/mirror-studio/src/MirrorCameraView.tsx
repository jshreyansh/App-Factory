import { forwardRef, useImperativeHandle, useRef, type ComponentType, type Ref } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import { requireNativeView } from "expo"

import MirrorStudio, { type LiveScoreAdvice } from "./MirrorStudioModule"

export type LivePoseEvent = {
  /** 19 joints × (x, y, confidence), 0..1 from the top-left of the upright, already-mirrored picture; empty when no one is seen. */
  frame: number[]
  width: number
  height: number
  /** Average brightness of the picture, 0 (black) to 1. */
  light: number
  /** Seconds since the recording started, or -1 when not recording. */
  recordingTime: number
}

export type MirrorCameraProps = {
  style?: StyleProp<ViewStyle>
  facing: "front" | "back"
  livePose?: boolean
  poseFps?: number
  onCameraReady?: () => void
  onPose?: (event: LivePoseEvent) => void
  onCameraError?: (message: string) => void
}

export type MirrorCameraHandle = {
  /** Resolves when the recording stops (stopRecording, maxDuration or unmount) with the saved file. */
  startRecording: (maxDuration: number) => Promise<{ uri: string }>
  stopRecording: () => void
}

type NativeProps = Omit<MirrorCameraProps, "onCameraReady" | "onPose" | "onCameraError"> & {
  ref?: Ref<NativeHandle>
  onCameraReady?: () => void
  onPose?: (event: { nativeEvent: LivePoseEvent }) => void
  onCameraError?: (event: { nativeEvent: { message: string } }) => void
}

type NativeHandle = {
  startRecording: (maxDuration: number) => Promise<{ uri: string }>
  stopRecording: () => Promise<void>
}

/** True on builds that have the live-pose camera (build 4 and later, iOS). */
export const hasMirrorCamera = typeof MirrorStudio?.liveScoreAdvice === "function"

let NativeView: ComponentType<NativeProps> | null = null
function nativeView(): ComponentType<NativeProps> | null {
  if (!hasMirrorCamera) return null
  if (!NativeView) {
    try {
      NativeView = requireNativeView<NativeProps>("MirrorStudio")
    } catch {
      return null
    }
  }
  return NativeView
}

/** Live pose and colours can run now: not in Low Power Mode, not hot, and enough memory. */
export function liveScoreReady(): boolean {
  if (!hasMirrorCamera) return false
  try {
    return MirrorStudio?.liveScoreAdvice?.().ok ?? false
  } catch {
    return false
  }
}

/** What the phone can take right now (Low Power Mode, heat, memory), or null when unknown. */
export function liveAdvice(): LiveScoreAdvice | null {
  if (!hasMirrorCamera) return null
  try {
    return MirrorStudio?.liveScoreAdvice?.() ?? null
  } catch {
    return null
  }
}

/** The record camera with live body pose. Render only when `hasMirrorCamera` is true. */
export const MirrorCameraView = forwardRef<MirrorCameraHandle, MirrorCameraProps>(
  function MirrorCameraView({ onCameraReady, onPose, onCameraError, ...rest }, ref) {
    const inner = useRef<NativeHandle>(null)
    useImperativeHandle(ref, () => ({
      startRecording: (maxDuration: number) => {
        if (!inner.current) return Promise.reject(new Error("The camera isn't ready."))
        return inner.current.startRecording(maxDuration)
      },
      stopRecording: () => {
        void inner.current?.stopRecording()
      },
    }))
    const View = nativeView()
    if (!View) return null
    return (
      <View
        {...rest}
        ref={inner}
        onCameraReady={() => onCameraReady?.()}
        onPose={onPose ? (e) => onPose(e.nativeEvent) : undefined}
        onCameraError={(e) => onCameraError?.(e.nativeEvent.message)}
      />
    )
  },
)
