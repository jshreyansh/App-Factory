/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { useMemo, useRef, useState } from "react"
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native"
import { Text } from "@app-factory/ui"

import { MIN_STEP, moveBoundary, type Segment, type Step } from "./steps"

type Drag =
  | { kind: "seek" }
  | { kind: "boundary"; index: number }
  | { kind: "trimStart" }
  | { kind: "trimEnd" }
  | { kind: "abStart" }
  | { kind: "abEnd" }

export type TimelineProps = {
  duration: number
  currentTime: number
  steps: Step[]
  boundaries: number[]
  /** Steps highlighted as the loop selection. */
  selected: { from: number; to: number } | null
  /** Active A–B loop or saved loop segment, highlighted with draggable A/B handles. */
  abLoop?: Segment | null
  /** Trim handles shown and draggable. */
  trimMode: boolean
  trim: Segment
  /** True when a persisted trim narrower than the whole video is active. */
  hasTrim?: boolean
  beats?: number[]
  onSeek: (time: number) => void
  onScrubStart?: () => void
  onScrubEnd?: () => void
  onBoundariesChange: (boundaries: number[]) => void
  onTrimChange: (trim: Segment) => void
  onAbLoopChange?: (ab: Segment) => void
  onBoundaryTap?: (index: number) => void
}

const HANDLE_HIT = 22

/**
 * The practice timeline: tap or drag to seek, drag a step boundary to adjust it,
 * drag A–B loop handles when an A–B loop is active, and drag trim handles in trim mode.
 */
export function Timeline(props: TimelineProps) {
  const { duration } = props
  const [width, setWidth] = useState(0)
  const latest = useRef(props)
  latest.current = props
  const widthRef = useRef(0)
  const drag = useRef<Drag | null>(null)
  const startX = useRef(0)
  const moved = useRef(false)

  const toTime = (x: number) => {
    const w = widthRef.current || 1
    return Math.max(0, Math.min(duration, (x / w) * duration))
  }
  const toX = (t: number) => (duration > 0 ? (t / duration) * width : 0)

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const p = latest.current
          const x = e.nativeEvent.locationX
          startX.current = x
          moved.current = false
          const w = widthRef.current || 1
          const px = (t: number) => (p.duration > 0 ? (t / p.duration) * w : 0)
          if (p.trimMode) {
            const ds = Math.abs(px(p.trim.start) - x)
            const de = Math.abs(px(p.trim.end) - x)
            if (Math.min(ds, de) <= HANDLE_HIT) {
              drag.current = { kind: ds <= de ? "trimStart" : "trimEnd" }
              p.onScrubStart?.()
              return
            }
          }
          if (p.abLoop && !p.trimMode && p.onAbLoopChange) {
            const da = Math.abs(px(p.abLoop.start) - x)
            const db = Math.abs(px(p.abLoop.end) - x)
            if (Math.min(da, db) <= HANDLE_HIT) {
              drag.current = { kind: da <= db ? "abStart" : "abEnd" }
              p.onScrubStart?.()
              return
            }
          }
          let best = -1
          let bestD = HANDLE_HIT
          p.boundaries.forEach((b, i) => {
            const d = Math.abs(px(b) - x)
            if (d < bestD) {
              bestD = d
              best = i
            }
          })
          if (best >= 0) {
            drag.current = { kind: "boundary", index: best }
            return
          }
          drag.current = { kind: "seek" }
          p.onScrubStart?.()
          p.onSeek(toTime(x))
        },
        onPanResponderMove: (e) => {
          const p = latest.current
          const x = e.nativeEvent.locationX
          if (Math.abs(x - startX.current) > 3) moved.current = true
          const d = drag.current
          if (!d) return
          const t = toTime(x)
          if (d.kind === "seek") p.onSeek(t)
          else if (d.kind === "boundary") {
            if (moved.current)
              p.onBoundariesChange(moveBoundary(p.boundaries, d.index, t, p.duration))
          } else if (d.kind === "trimStart") {
            const start = Math.min(t, p.trim.end - MIN_STEP)
            p.onTrimChange({ start, end: p.trim.end })
            p.onSeek(start)
          } else if (d.kind === "trimEnd") {
            const end = Math.max(t, p.trim.start + MIN_STEP)
            p.onTrimChange({ start: p.trim.start, end })
            p.onSeek(end)
          } else if (d.kind === "abStart" && p.abLoop && p.onAbLoopChange) {
            const start = Math.min(t, p.abLoop.end - MIN_STEP)
            p.onAbLoopChange({ start, end: p.abLoop.end })
            p.onSeek(start)
          } else if (d.kind === "abEnd" && p.abLoop && p.onAbLoopChange) {
            const end = Math.max(t, p.abLoop.start + MIN_STEP)
            p.onAbLoopChange({ start: p.abLoop.start, end })
            p.onSeek(end)
          }
        },
        onPanResponderRelease: () => {
          const p = latest.current
          const d = drag.current
          if (d?.kind === "boundary" && !moved.current) p.onBoundaryTap?.(d.index)
          if (d?.kind !== "boundary" || moved.current) p.onScrubEnd?.()
          drag.current = null
        },
        onPanResponderTerminate: () => {
          latest.current.onScrubEnd?.()
          drag.current = null
        },
      }),
    // The responder reads everything through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [duration],
  )

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width
    setWidth(e.nativeEvent.layout.width)
  }

  const sel = props.selected
  const selSeg =
    sel && props.steps.length
      ? {
          start: props.steps[Math.min(sel.from, props.steps.length - 1)].start,
          end: props.steps[Math.min(sel.to, props.steps.length - 1)].end,
        }
      : null
  const highlightSeg = !props.trimMode ? (props.abLoop ?? selSeg) : null
  const showTrimDim = (props.trimMode || props.hasTrim) && width > 0

  return (
    <View style={styles.wrap} onLayout={onLayout} {...responder.panHandlers} testID="timeline">
      <View style={styles.track}>
        {props.beats?.map((b, i) => (
          <View key={`beat-${i}`} style={[styles.beat, { left: toX(b) }]} />
        ))}
        {showTrimDim ? (
          <>
            <View style={[styles.dim, { left: 0, width: toX(props.trim.start) }]} />
            <View
              style={[
                styles.dim,
                { left: toX(props.trim.end), width: Math.max(0, width - toX(props.trim.end)) },
              ]}
            />
          </>
        ) : null}
        {highlightSeg ? (
          <View
            style={[
              styles.selected,
              {
                left: toX(highlightSeg.start),
                width: Math.max(0, toX(highlightSeg.end) - toX(highlightSeg.start)),
              },
            ]}
          />
        ) : null}
        <View style={[styles.played, { width: toX(props.currentTime) }]} />
      </View>
      {props.boundaries.map((b, i) => (
        <View key={`b-${i}`} style={[styles.boundary, { left: toX(b) - 5 }]}>
          <View style={styles.boundaryKnob} />
        </View>
      ))}
      {props.abLoop && !props.trimMode ? (
        <>
          <View
            style={[styles.abHandle, { left: Math.max(0, toX(props.abLoop.start) - 9) }]}
            pointerEvents="none"
          >
            <Text style={styles.abHandleText}>A</Text>
          </View>
          <View
            style={[
              styles.abHandle,
              { left: Math.min(Math.max(0, width - 18), toX(props.abLoop.end) - 9) },
            ]}
            pointerEvents="none"
          >
            <Text style={styles.abHandleText}>B</Text>
          </View>
        </>
      ) : null}
      {props.trimMode ? (
        <>
          <View style={[styles.trimHandle, { left: toX(props.trim.start) - 7 }]} />
          <View style={[styles.trimHandle, { left: toX(props.trim.end) - 7 }]} />
        </>
      ) : null}
      <View style={[styles.playhead, { left: toX(props.currentTime) - 1.5 }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  abHandle: {
    alignItems: "center",
    backgroundColor: "#FF4FA3",
    borderColor: "#FFFFFF",
    borderRadius: 6,
    borderWidth: 1,
    bottom: 6,
    justifyContent: "center",
    position: "absolute",
    top: 6,
    width: 18,
  },
  abHandleText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  beat: {
    backgroundColor: "rgba(255,255,255,0.35)",
    bottom: 0,
    height: 6,
    position: "absolute",
    width: 1,
  },
  boundary: {
    alignItems: "center",
    bottom: 4,
    position: "absolute",
    top: 4,
    width: 10,
  },
  boundaryKnob: {
    backgroundColor: "#FFD166",
    borderRadius: 2,
    flex: 1,
    width: 3,
  },
  dim: {
    backgroundColor: "rgba(0,0,0,0.55)",
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  played: {
    backgroundColor: "rgba(255,255,255,0.10)",
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  playhead: {
    backgroundColor: "#FFFFFF",
    borderRadius: 2,
    bottom: 2,
    position: "absolute",
    top: 2,
    width: 3,
  },
  selected: {
    backgroundColor: "rgba(255, 79, 163, 0.45)",
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  track: {
    backgroundColor: "rgba(255,255,255,0.10)",
    borderRadius: 8,
    height: 28,
    overflow: "hidden",
  },
  trimHandle: {
    backgroundColor: "#4FD1FF",
    borderRadius: 4,
    bottom: 6,
    position: "absolute",
    top: 6,
    width: 14,
  },
  wrap: { height: 48, justifyContent: "center" },
})
