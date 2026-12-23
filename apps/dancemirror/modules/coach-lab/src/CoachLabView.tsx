import { forwardRef, useImperativeHandle, useRef, type ComponentType, type Ref } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import { requireNativeView, requireOptionalNativeModule } from "expo"

export type Pose3DEvent = {
  /** Metres from the hips, in Vision's skeleton space (y up). Empty when no one is seen. */
  joints: Record<string, [number, number, number]>
  /** 0..1 from the top-left of the upright, already-mirrored picture. */
  image: Record<string, [number, number]>
  width: number
  height: number
  /** Vision's guess of your height in metres. */
  bodyHeight: number
  /** True when Vision measured the height (with depth), false when it assumed one. */
  measuredHeight: boolean
  /** How long Vision took on this frame. */
  ms: number
  /** Camera clock, in seconds. */
  time: number
  /** Where the phone is, in metres from the hips. */
  camera?: [number, number, number]
}

export type CoachLabProps = {
  style?: StyleProp<ViewStyle>
  facing: "front" | "back"
  /** Stop the figure moving so you can turn and zoom one pose. */
  frozen?: boolean
  /** Camera big and figure small, instead of the other way round. */
  swapped?: boolean
  /** Where the small picture starts from the top, in points. */
  pipTop?: number
  /** 0 = raw, 0.9 = very smooth. */
  smoothing?: number
  onCameraReady?: () => void
  onPose3D?: (event: Pose3DEvent) => void
  onCameraError?: (message: string) => void
}

export type CoachLabHandle = {
  resetView: () => void
  turnView: (degrees: number) => void
}

type NativeProps = Omit<CoachLabProps, "onCameraReady" | "onPose3D" | "onCameraError"> & {
  ref?: Ref<NativeHandle>
  onCameraReady?: () => void
  onPose3D?: (event: { nativeEvent: Pose3DEvent }) => void
  onCameraError?: (event: { nativeEvent: { message: string } }) => void
}

type NativeHandle = {
  resetView: () => Promise<void>
  turnView: (degrees: number) => Promise<void>
}

type CoachLabModule = { isSupported?: () => boolean }
const CoachLab = requireOptionalNativeModule<CoachLabModule>("CoachLab")

/** True on a real iPhone with iOS 17 or later and the lab build. */
export function coachLabSupported(): boolean {
  try {
    return CoachLab?.isSupported?.() ?? false
  } catch {
    return false
  }
}

let NativeView: ComponentType<NativeProps> | null = null
function nativeView(): ComponentType<NativeProps> | null {
  if (!CoachLab) return null
  if (!NativeView) {
    try {
      NativeView = requireNativeView<NativeProps>("CoachLab")
    } catch {
      return null
    }
  }
  return NativeView
}

/** Camera + 3D figure. Render only when `coachLabSupported()` is true. */
export const CoachLabView = forwardRef<CoachLabHandle, CoachLabProps>(function CoachLabView(
  { onCameraReady, onPose3D, onCameraError, ...rest },
  ref,
) {
  const inner = useRef<NativeHandle>(null)
  useImperativeHandle(ref, () => ({
    resetView: () => {
      void inner.current?.resetView()
    },
    turnView: (degrees: number) => {
      void inner.current?.turnView(degrees)
    },
  }))
  const View = nativeView()
  if (!View) return null
  return (
    <View
      {...rest}
      ref={inner}
      onCameraReady={() => onCameraReady?.()}
      onPose3D={onPose3D ? (e) => onPose3D(e.nativeEvent) : undefined}
      onCameraError={(e) => onCameraError?.(e.nativeEvent.message)}
    />
  )
})
