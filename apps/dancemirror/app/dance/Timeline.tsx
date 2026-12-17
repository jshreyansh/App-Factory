/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { useMemo, useRef, useState } from "react"
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native"
import { Text } from "@app-factory/ui"

import { formatTime, MIN_STEP, moveBoundary, type Segment, type Step } from "./steps"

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

const HANDLE_HIT = 26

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
  const range = props.trimMode || props.hasTrim ? props.trim : null
  const badgeLeft = (x: number) => Math.max(0, Math.min(x - BADGE_W / 2, width - BADGE_W))

  return (
    <View
      style={[styles.wrap, props.trimMode && styles.wrapTrim]}
      onLayout={onLayout}
      {...responder.panHandlers}
      testID="timeline"
    >
      {/* Time badges above the bar, as in Dance Buddy: the playhead's time and the total. */}
      <View style={styles.badgeRow} pointerEvents="none">
        {props.trimMode && width > 0 ? (
          <>
            <View
              style={[styles.badge, styles.badgeTrim, { left: badgeLeft(toX(props.trim.start)) }]}
            >
              <Text style={styles.badgeText}>{secs(props.trim.start)}</Text>
            </View>
            <View
              style={[styles.badge, styles.badgeTrim, { left: badgeLeft(toX(props.trim.end)) }]}
            >
              <Text style={styles.badgeText}>{secs(props.trim.end)}</Text>
            </View>
          </>
        ) : width > 0 ? (
          <>
            <View style={[styles.badge, { left: badgeLeft(toX(props.currentTime)) }]}>
              <Text style={styles.badgeText}>{formatTime(props.currentTime, true)}</Text>
            </View>
            <View style={[styles.badge, styles.badgeTotal]}>
              <Text style={styles.badgeTextDim}>{formatTime(duration)}</Text>
            </View>
          </>
        ) : null}
      </View>

      {props.trimMode ? (
        <View style={styles.trimTrack} pointerEvents="none">
          <View style={styles.trimBase} />
          {props.beats?.map((b, i) => (
            <View key={`beat-${i}`} style={[styles.beatTall, { left: toX(b) }]} />
          ))}
          <View style={[styles.trimOutside, { left: 0, width: toX(props.trim.start) }]} />
          <View
            style={[
              styles.trimOutside,
              { left: toX(props.trim.end), width: Math.max(0, width - toX(props.trim.end)) },
            ]}
          />
          <View
            style={[
              styles.trimRange,
              {
                left: toX(props.trim.start),
                width: Math.max(0, toX(props.trim.end) - toX(props.trim.start)),
              },
            ]}
          />
          <View style={[styles.trimPlayhead, { left: toX(props.currentTime) - 1.5 }]} />
          <TrimHandle label="IN" left={toX(props.trim.start)} />
          <TrimHandle label="OUT" left={toX(props.trim.end)} />
        </View>
      ) : (
        <View style={styles.bar} pointerEvents="none">
          <View style={styles.rail}>
            {range ? (
              <>
                <View style={[styles.dim, { left: 0, width: toX(range.start) }]} />
                <View
                  style={[
                    styles.dim,
                    { left: toX(range.end), width: Math.max(0, width - toX(range.end)) },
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
          {props.beats?.map((b, i) => (
            <View key={`beat-${i}`} style={[styles.beat, { left: toX(b) }]} />
          ))}
          {props.boundaries.map((b, i) => (
            <View key={`b-${i}`} style={[styles.boundary, { left: toX(b) - 1.5 }]} />
          ))}
          {props.abLoop ? (
            <>
              <View style={[styles.abHandle, { left: Math.max(0, toX(props.abLoop.start) - 9) }]}>
                <Text style={styles.abHandleText}>A</Text>
              </View>
              <View
                style={[
                  styles.abHandle,
                  { left: Math.min(Math.max(0, width - 18), toX(props.abLoop.end) - 9) },
                ]}
              >
                <Text style={styles.abHandleText}>B</Text>
              </View>
            </>
          ) : null}
          <View style={[styles.thumb, { left: toX(props.currentTime) - THUMB / 2 }]} />
        </View>
      )}
    </View>
  )
}

/** A white trim handle with a dark grip and its IN or OUT label, as in Dance Buddy. */
function TrimHandle({ label, left }: { label: string; left: number }) {
  return (
    <View style={[styles.trimHandle, { left: left - 12 }]}>
      <View style={styles.trimGrip} />
      <Text style={styles.trimLabel}>{label}</Text>
    </View>
  )
}

/** Seconds with two decimals, like "10.25s", for trim points. */
function secs(t: number) {
  return `${(Math.round(t * 100) / 100).toString()}s`
}

const RED = "#E1002D"
const THUMB = 16
const BADGE_W = 64

const styles = StyleSheet.create({
  abHandle: {
    alignItems: "center",
    backgroundColor: RED,
    borderColor: "#FFFFFF",
    borderRadius: 6,
    borderWidth: 1,
    height: 22,
    justifyContent: "center",
    position: "absolute",
    top: 3,
    width: 18,
  },
  abHandleText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  badge: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.85)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    position: "absolute",
    top: 0,
    width: BADGE_W,
  },
  badgeRow: { height: 26 },
  badgeText: { color: "#FFFFFF", fontSize: 12, fontVariant: ["tabular-nums"], fontWeight: "700" },
  badgeTextDim: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
  badgeTotal: { backgroundColor: "rgba(0,0,0,0.75)", right: 0 },
  badgeTrim: { backgroundColor: "rgba(0,0,0,0.9)" },
  bar: { height: 28, justifyContent: "center" },
  beat: {
    backgroundColor: "rgba(255,255,255,0.45)",
    height: 8,
    position: "absolute",
    top: 18,
    width: 1,
  },
  beatTall: {
    backgroundColor: "rgba(255,255,255,0.35)",
    bottom: 5,
    position: "absolute",
    top: 5,
    width: 1,
  },
  boundary: {
    backgroundColor: "#FFD166",
    borderRadius: 2,
    height: 16,
    position: "absolute",
    top: 6,
    width: 3,
  },
  dim: { backgroundColor: "rgba(0,0,0,0.6)", bottom: 0, position: "absolute", top: 0 },
  played: { backgroundColor: RED, bottom: 0, left: 0, position: "absolute", top: 0 },
  rail: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 2,
    height: 4,
    overflow: "hidden",
  },
  selected: {
    backgroundColor: "rgba(255,255,255,0.55)",
    bottom: 0,
    position: "absolute",
    top: 0,
  },
  thumb: {
    backgroundColor: "#FFFFFF",
    borderRadius: THUMB / 2,
    height: THUMB,
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 3,
    top: 6,
    width: THUMB,
  },
  trimBase: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 4,
    bottom: 5,
    left: 0,
    position: "absolute",
    right: 0,
    top: 5,
  },
  trimGrip: { backgroundColor: "#000000", borderRadius: 1, height: 12, width: 6 },
  trimHandle: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    top: 13,
    width: 24,
  },
  trimLabel: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
    position: "absolute",
    top: -16,
  },
  trimOutside: {
    backgroundColor: "rgba(0,0,0,0.55)",
    bottom: 5,
    position: "absolute",
    top: 5,
  },
  trimPlayhead: {
    backgroundColor: "#FFFFFF",
    borderRadius: 1.5,
    bottom: 5,
    position: "absolute",
    top: 5,
    width: 3,
  },
  trimRange: {
    backgroundColor: "rgba(0,0,0,0.38)",
    borderBottomWidth: 1,
    borderColor: "#FFFFFF",
    borderLeftWidth: 3,
    borderRadius: 4,
    borderRightWidth: 3,
    borderTopWidth: 1,
    bottom: 5,
    position: "absolute",
    top: 5,
  },
  trimTrack: { height: 50 },
  wrap: { paddingTop: 2 },
  wrapTrim: { paddingTop: 2 },
})
