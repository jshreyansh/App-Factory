/* eslint-disable react-native/no-color-literals -- the skeleton keeps one fixed colour over any video */
import { memo, useEffect, useRef, useState } from "react"
import { StyleSheet, View, type LayoutChangeEvent } from "react-native"
import { limbBandsAt, limbOfBone, VISION_19, type LimbColours } from "@app-factory/movement-engine"
import Svg, { Circle, Line } from "react-native-svg"

import { BONES, JOINT_COUNT, poseAt, type PoseTrack } from "./skeleton"

/** Off, close, matching: red, amber, green, like a dance game. */
export const BAND_COLORS = ["#F87171", "#FBBF24", "#34D399"] as const
const LIMB_OF_BONE = limbOfBone(VISION_19)

type Props = {
  track: PoseTrack | null
  /** Seconds into the video now; read about 20 times a second. */
  getTime: () => number
  /** Width over height of the upright video, if known; else the pose track's own size is used. */
  aspect?: number | null
  /** How the video fills its box, so the lines land on the dancer. */
  fit?: "contain" | "cover"
  color?: string
  /** Per-limb match colours for this video (a judged take); bones without one use `color`. */
  limbs?: LimbColours | null
}

/**
 * Lines over the dancer's body, drawn from poses found on the phone. Sits on top of a VideoView of
 * the same size; mirror it with the same transform as the video.
 */
export const SkeletonOverlay = memo(function SkeletonOverlay({
  track,
  getTime,
  aspect,
  fit = "contain",
  color = "#5AF2D9",
  limbs,
}: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [time, setTime] = useState(0)
  // Callers often pass a new getTime on every render; keep the timer running across them.
  // Restarting it each render (the share preview redraws 30 times a second) froze the lines.
  const timeRef = useRef(getTime)
  timeRef.current = getTime

  useEffect(() => {
    if (!track) return undefined
    const tick = () => {
      // A player that was just released throws when read. An error thrown from a timer closes
      // the whole app, so a bad read only skips this frame.
      let t = Number.NaN
      try {
        t = timeRef.current()
      } catch {
        return
      }
      if (Number.isFinite(t)) setTime((prev) => (Math.abs(prev - t) > 0.02 ? t : prev))
    }
    tick()
    const id = setInterval(tick, 50)
    return () => clearInterval(id)
  }, [track])

  function onLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    setBox((b) => (b.width === width && b.height === height ? b : { width, height }))
  }

  const ratio =
    aspect && aspect > 0
      ? aspect
      : track?.width && track?.height
        ? track.width / track.height
        : null
  const pose = poseAt(track, time)
  if (!pose || !ratio || box.width === 0) {
    return <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout} />
  }

  // The video's own rectangle inside the box.
  const boxRatio = box.width / box.height
  const wide = ratio > boxRatio
  const useWidth = fit === "contain" ? wide : !wide
  const w = useWidth ? box.width : box.height * ratio
  const h = useWidth ? box.width / ratio : box.height
  const x0 = (box.width - w) / 2
  const y0 = (box.height - h) / 2
  const pt = (i: number) =>
    pose[i * 3 + 2] > 0.1 ? { x: x0 + pose[i * 3] * w, y: y0 + pose[i * 3 + 1] * h } : null
  const stroke = Math.max(2.5, Math.min(w, h) / 110)
  const bands = limbs ? limbBandsAt(limbs, time) : null
  const boneColor = (i: number) => {
    const band = bands?.[LIMB_OF_BONE[i]]
    return band === undefined ? color : BAND_COLORS[band]
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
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
          return p ? <Circle key={i} cx={p.x} cy={p.y} r={stroke * 0.95} fill="#FFFFFF" /> : null
        })}
      </Svg>
    </View>
  )
})
