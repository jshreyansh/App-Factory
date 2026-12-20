/* eslint-disable react-native/no-color-literals -- the live skeleton keeps fixed colours over any picture */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react"
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import {
  LiveMatcher,
  limbOfBone,
  VISION_19,
  type LiveBands,
  type LiveFrame,
} from "@app-factory/movement-engine"
import Svg, { Circle, Line } from "react-native-svg"

import { BONES, JOINT_COUNT } from "./skeleton"
import { BAND_COLORS } from "./SkeletonOverlay"
import {
  MirrorCameraView,
  type LivePoseEvent,
  type LiveScoreAdvice,
  type MirrorCameraHandle,
} from "../../modules/mirror-studio"

const LIMB_OF_BONE = limbOfBone(VISION_19)
const PLAIN = "#5AF2D9"
const MIN_CONF = 0.2

/** What the dancer should fix before starting, or null when the picture is fine. */
export type FramingHint = "no-one" | "step-back" | "low-light" | null

export function framingHintText(hint: FramingHint): string | null {
  switch (hint) {
    case "no-one":
      return "Step into the frame so the camera can see you"
    case "step-back":
      return "Step back so your whole body is in frame"
    case "low-light":
      return "Find more light so the camera can follow you"
    default:
      return null
  }
}

/** Works out the framing hint from one live frame. */
export function framingHint(frame: number[], light: number): FramingHint {
  if (light < 0.16) return "low-light"
  if (frame.length < JOINT_COUNT * 3) return "no-one"
  const seen = (i: number) => frame[i * 3 + 2] >= MIN_CONF
  const body = [5, 6, 7, 12, 13, 14].filter(seen).length
  if (body < 3) return "no-one"
  const head = seen(0) || seen(1) || seen(2)
  const feet = seen(17) || seen(18)
  if (!head || !feet) return "step-back"
  return null
}

export type LiveCameraMode = {
  /** Record with the live-pose camera, so the dancer's own skeleton shows while dancing. */
  camera: boolean
  /** Draw it plain, without live colours, at a lower rate. */
  plain: boolean
  /** Why live colours or the skeleton are off, for the ready sheet; null when nothing is off. */
  note: string | null
}

/**
 * How to record this take. Live colours need a cool phone out of Low Power Mode. When only
 * colours can't run, the dancer's skeleton still shows, plain and at a lower rate, so their side
 * of the screen never looks dead. Only heat or a small phone turns the skeleton off.
 */
export function liveCameraMode(
  advice: LiveScoreAdvice | null,
  colours: boolean,
  skeleton: boolean,
): LiveCameraMode {
  if (!advice || (!colours && !skeleton)) return { camera: false, plain: false, note: null }
  if (colours && advice.ok) return { camera: true, plain: false, note: null }
  const after = "Your take is still scored after."
  if (advice.thermal === "serious" || advice.thermal === "critical")
    return {
      camera: false,
      plain: false,
      note: `Your live skeleton is off while the phone is hot. ${after}`,
    }
  if (advice.memoryGB < 2.8)
    return {
      camera: false,
      plain: false,
      note: colours ? `This phone can't show your skeleton live. ${after}` : null,
    }
  return {
    camera: true,
    plain: true,
    note:
      colours && advice.lowPower
        ? `Low Power Mode is on, so your skeleton shows without live colours. ${after}`
        : null,
  }
}

export type LiveCameraHandle = MirrorCameraHandle

type Props = {
  style?: StyleProp<ViewStyle>
  facing: "front" | "back"
  /** Compare with the reference and colour the limbs; off shows a plain skeleton. */
  colour: boolean
  /** Body poses read per second; fewer spares a busy phone. */
  poseFps?: number
  /** The reference pose showing now, or null when not known. */
  getReference: () => LiveFrame | null
  onCameraReady: () => void
  onCameraError: (message: string) => void
  /** Called when the framing hint changes. */
  onHint?: (hint: FramingHint) => void
  /** While recording: how far into the take each pose was taken, in seconds. */
  onRecordingTime?: (seconds: number) => void
}

/**
 * The record camera with the dancer's own skeleton drawn live. While `colour` is on, each limb
 * turns green, amber or red as it matches the reference playing at that moment.
 */
export const LiveCamera = forwardRef<LiveCameraHandle, Props>(function LiveCamera(
  {
    style,
    facing,
    colour,
    poseFps = 15,
    getReference,
    onCameraReady,
    onCameraError,
    onHint,
    onRecordingTime,
  },
  ref,
) {
  const camera = useRef<MirrorCameraHandle>(null)
  const matcher = useRef(new LiveMatcher())
  const [pose, setPose] = useState<{ frame: number[]; aspect: number } | null>(null)
  const [bands, setBands] = useState<LiveBands>({})
  const [box, setBox] = useState({ width: 0, height: 0 })
  const hintRef = useRef<FramingHint>(null)
  const pendingHint = useRef<{ hint: FramingHint; since: number } | null>(null)

  useImperativeHandle(ref, () => ({
    startRecording: (maxDuration: number) => {
      if (!camera.current) return Promise.reject(new Error("The camera isn't ready."))
      return camera.current.startRecording(maxDuration)
    },
    stopRecording: () => camera.current?.stopRecording(),
  }))

  // A fresh comparison for each take.
  useEffect(() => {
    matcher.current.reset()
    setBands({})
  }, [colour])

  const onPose = useCallback(
    (e: LivePoseEvent) => {
      const aspect = e.width > 0 && e.height > 0 ? e.width / e.height : 9 / 16
      const frame = e.frame.length === JOINT_COUNT * 3 ? e.frame : []
      if (typeof e.recordingTime === "number" && e.recordingTime >= 0) {
        onRecordingTime?.(e.recordingTime)
      }
      setPose(frame.length ? { frame, aspect } : null)

      if (colour && frame.length) {
        setBands({ ...matcher.current.push(getReference(), { points: frame, aspect }) })
      }

      // A hint changes only after it has held for about half a second, so it doesn't flicker.
      const next = framingHint(frame, e.light)
      const now = Date.now()
      if (next === hintRef.current) {
        pendingHint.current = null
      } else if (!pendingHint.current || pendingHint.current.hint !== next) {
        pendingHint.current = { hint: next, since: now }
      } else if (now - pendingHint.current.since > 500) {
        hintRef.current = next
        pendingHint.current = null
        onHint?.(next)
      }
    },
    [colour, getReference, onHint, onRecordingTime],
  )

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    setBox((b) => (b.width === width && b.height === height ? b : { width, height }))
  }

  // The camera fills its box (aspect fill), so the picture's rectangle may spill past the edges.
  let overlay = null
  if (pose && box.width > 0 && box.height > 0) {
    const boxRatio = box.width / box.height
    const wide = pose.aspect > boxRatio
    const w = wide ? box.height * pose.aspect : box.width
    const h = wide ? box.height : box.width / pose.aspect
    const x0 = (box.width - w) / 2
    const y0 = (box.height - h) / 2
    const f = pose.frame
    const pt = (i: number) =>
      f[i * 3 + 2] >= MIN_CONF ? { x: x0 + f[i * 3] * w, y: y0 + f[i * 3 + 1] * h } : null
    const stroke = Math.max(2, Math.min(box.width, box.height) / 110)
    const boneColor = (i: number) => {
      const band = colour ? bands[LIMB_OF_BONE[i]] : undefined
      return band === undefined ? PLAIN : BAND_COLORS[band]
    }
    overlay = (
      <Svg width={box.width} height={box.height}>
        {BONES.map(([a, b], i) => {
          const p = pt(a)
          const q = pt(b)
          if (!p || !q) return null
          return (
            <Line
              key={`${a}-${b}`}
              x1={p.x}
              y1={p.y}
              x2={q.x}
              y2={q.y}
              stroke={boneColor(i)}
              strokeWidth={stroke}
              strokeLinecap="round"
              opacity={0.95}
            />
          )
        })}
        {Array.from({ length: JOINT_COUNT }, (_, i) => {
          const p = pt(i)
          return p ? <Circle key={i} cx={p.x} cy={p.y} r={stroke * 0.9} fill="#FFFFFF" /> : null
        })}
      </Svg>
    )
  }

  return (
    <View style={[styles.fill, style]} onLayout={onLayout}>
      <MirrorCameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing={facing}
        livePose
        poseFps={poseFps}
        onCameraReady={onCameraReady}
        onCameraError={onCameraError}
        onPose={onPose}
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {overlay}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden" },
})
