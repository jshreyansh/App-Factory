/* eslint-disable react-native/no-color-literals -- the skeleton keeps one fixed colour over any video */
import { memo, useEffect, useState } from "react"
import { StyleSheet, View, type LayoutChangeEvent } from "react-native"
import Svg, { Circle, Line } from "react-native-svg"

import { BONES, JOINT_COUNT, poseAt, type PoseTrack } from "./skeleton"

type Props = {
  track: PoseTrack | null
  /** Seconds into the video now; read about 20 times a second. */
  getTime: () => number
  /** Width over height of the upright video, if known; else the pose track's own size is used. */
  aspect?: number | null
  /** How the video fills its box, so the lines land on the dancer. */
  fit?: "contain" | "cover"
  color?: string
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
}: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [time, setTime] = useState(0)

  useEffect(() => {
    if (!track) return undefined
    const id = setInterval(() => {
      const t = getTime()
      setTime((prev) => (Math.abs(prev - t) > 0.02 ? t : prev))
    }, 50)
    return () => clearInterval(id)
  }, [track, getTime])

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

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
      <Svg width={box.width} height={box.height}>
        {BONES.map(([a, b]) => {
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
              stroke={color}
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
