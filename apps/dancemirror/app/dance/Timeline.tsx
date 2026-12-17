/* eslint-disable react-native/no-color-literals, react-native/no-inline-styles -- video screens draw their own dark palette with StyleSheet */
import { useMemo, useRef, useState, useSyncExternalStore } from "react"
import { LayoutChangeEvent, PanResponder, StyleSheet, View } from "react-native"
import { Text } from "@app-factory/ui"

import type { Clock } from "./clock"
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
  /** The player's time; only the timeline subscribes to it, so the screen stays still. */
  clock: Clock
  steps: Step[]
  boundaries: number[]
  /** Steps highlighted as the loop selection. */
  selected: { from: number; to: number } | null
  /** Active loop segment, with draggable start and end handles to size it. */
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
  /** Bar only, for the glass scrubber: no time badges and no numbered pins, step marks as thin ticks. */
  compact?: boolean
}

const HANDLE_HIT = 26
const PIN_HIT = 16
const SEEK_EVERY_MS = 70
const BADGE_ROW = 26
const PIN_ROW = 20

/**
 * The practice timeline, like a video editor's: tap or drag to seek, drag a step marker to move
 * it (tap it to edit), drag the loop's ends to size it, and drag IN and OUT in trim mode.
 * While a finger is down everything moves locally and the video seeks a few times a second, so
 * dragging stays smooth; the change is saved when the finger lifts.
 */
export function Timeline(props: TimelineProps) {
  const { duration } = props
  const clockTime = useSyncExternalStore(props.clock.subscribe, props.clock.get, props.clock.get)
  const [width, setWidth] = useState(0)
  const [scrubT, setScrubT] = useState<number | null>(null)
  const [liveTrim, setLiveTrim] = useState<Segment | null>(null)
  const [liveAb, setLiveAb] = useState<Segment | null>(null)
  const [liveBounds, setLiveBounds] = useState<number[] | null>(null)
  const latest = useRef(props)
  latest.current = props
  const widthRef = useRef(0)
  const drag = useRef<Drag | null>(null)
  const startX = useRef(0)
  const moved = useRef(false)
  const lastSeek = useRef(0)
  const live = useRef<{ trim?: Segment; ab?: Segment; bounds?: number[]; t?: number }>({})

  const toTime = (x: number) => {
    const w = widthRef.current || 1
    return Math.max(0, Math.min(duration, (x / w) * duration))
  }
  const toX = (t: number) => (duration > 0 ? (t / duration) * width : 0)

  const responder = useMemo(() => {
    const seekSoon = (t: number, force = false) => {
      live.current.t = t
      setScrubT(t)
      const now = Date.now()
      if (force || now - lastSeek.current >= SEEK_EVERY_MS) {
        lastSeek.current = now
        latest.current.onSeek(t)
      }
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        const p = latest.current
        const x = e.nativeEvent.locationX
        const y = e.nativeEvent.locationY
        startX.current = x
        moved.current = false
        lastSeek.current = 0
        live.current = {}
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
        // In the compact player bar only the scrubber responds; step ticks and loop edges are
        // just for show there.
        if (p.abLoop && !p.trimMode && !p.compact && p.onAbLoopChange) {
          const da = Math.abs(px(p.abLoop.start) - x)
          const db = Math.abs(px(p.abLoop.end) - x)
          if (Math.min(da, db) <= HANDLE_HIT) {
            drag.current = { kind: da <= db ? "abStart" : "abEnd" }
            p.onScrubStart?.()
            return
          }
        }
        // Step markers grab from their pin row, or right on the marker.
        const onPins = !p.compact && y >= BADGE_ROW - 4 && y <= BADGE_ROW + PIN_ROW + 6
        let best = -1
        let bestD = onPins ? HANDLE_HIT : PIN_HIT / 2
        ;(p.compact ? [] : p.boundaries).forEach((b, i) => {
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
        seekSoon(toTime(x), true)
      },
      onPanResponderMove: (e) => {
        const p = latest.current
        const x = e.nativeEvent.locationX
        if (Math.abs(x - startX.current) > 3) moved.current = true
        const d = drag.current
        if (!d) return
        const t = toTime(x)
        if (d.kind === "seek") seekSoon(t)
        else if (d.kind === "boundary") {
          if (!moved.current) return
          const next = moveBoundary(p.boundaries, d.index, t, p.duration)
          live.current.bounds = next
          setLiveBounds(next)
        } else if (d.kind === "trimStart" || d.kind === "trimEnd") {
          const cur = live.current.trim ?? p.trim
          const next =
            d.kind === "trimStart"
              ? { start: Math.min(t, cur.end - MIN_STEP), end: cur.end }
              : { start: cur.start, end: Math.max(t, cur.start + MIN_STEP) }
          live.current.trim = next
          setLiveTrim(next)
          seekSoon(d.kind === "trimStart" ? next.start : next.end)
        } else if ((d.kind === "abStart" || d.kind === "abEnd") && p.abLoop) {
          const cur = live.current.ab ?? p.abLoop
          const next =
            d.kind === "abStart"
              ? { start: Math.min(t, cur.end - MIN_STEP), end: cur.end }
              : { start: cur.start, end: Math.max(t, cur.start + MIN_STEP) }
          live.current.ab = next
          setLiveAb(next)
          seekSoon(d.kind === "abStart" ? next.start : next.end)
        }
      },
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
    })

    function finish(released: boolean) {
      const p = latest.current
      const d = drag.current
      const l = live.current
      if (d?.kind === "boundary") {
        if (!moved.current && released) p.onBoundaryTap?.(d.index)
        else if (l.bounds) p.onBoundariesChange(l.bounds)
      } else {
        if (l.trim) p.onTrimChange(l.trim)
        if (l.ab) p.onAbLoopChange?.(l.ab)
        if (l.t !== undefined) p.onSeek(l.t)
        p.onScrubEnd?.()
      }
      drag.current = null
      live.current = {}
      setScrubT(null)
      setLiveTrim(null)
      setLiveAb(null)
      setLiveBounds(null)
    }
    // The responder reads everything through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration])

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width
    setWidth(e.nativeEvent.layout.width)
  }

  const now = scrubT ?? clockTime
  const trim = liveTrim ?? props.trim
  const abLoop = liveAb ?? props.abLoop ?? null
  const boundaries = liveBounds ?? props.boundaries
  const sel = props.selected
  const selSeg =
    sel && props.steps.length
      ? {
          start: props.steps[Math.min(sel.from, props.steps.length - 1)].start,
          end: props.steps[Math.min(sel.to, props.steps.length - 1)].end,
        }
      : null
  const highlightSeg = !props.trimMode ? (abLoop ?? selSeg) : null
  const range = props.trimMode || props.hasTrim ? trim : null
  const badgeLeft = (x: number) => Math.max(0, Math.min(x - BADGE_W / 2, width - BADGE_W))
  const compact = Boolean(props.compact)
  const showPins = !compact && !props.trimMode && boundaries.length > 0

  return (
    <View
      style={compact ? styles.wrapCompact : styles.wrap}
      onLayout={onLayout}
      {...responder.panHandlers}
      testID="timeline"
    >
      {/* Time badges above the bar, as in Dance Buddy: the playhead's time and the total. */}
      <View style={compact && !props.trimMode ? null : styles.badgeRow} pointerEvents="none">
        {compact && !props.trimMode ? null : props.trimMode && width > 0 ? (
          <>
            <View style={[styles.badge, styles.badgeTrim, { left: badgeLeft(toX(trim.start)) }]}>
              <Text style={styles.badgeText}>{secs(trim.start)}</Text>
            </View>
            <View style={[styles.badge, styles.badgeTrim, { left: badgeLeft(toX(trim.end)) }]}>
              <Text style={styles.badgeText}>{secs(trim.end)}</Text>
            </View>
          </>
        ) : width > 0 ? (
          <>
            <View style={[styles.badge, { left: badgeLeft(toX(now)) }]}>
              <Text style={styles.badgeText}>{formatTime(now, true)}</Text>
            </View>
            {abLoop ? (
              <View style={[styles.badge, styles.badgeLoop]}>
                <Text style={styles.badgeText}>{secs(abLoop.end - abLoop.start)}</Text>
              </View>
            ) : (
              <View style={[styles.badge, styles.badgeTotal]}>
                <Text style={styles.badgeTextDim}>{formatTime(duration)}</Text>
              </View>
            )}
          </>
        ) : null}
      </View>

      {showPins ? (
        <View style={styles.pinRow} pointerEvents="none">
          {boundaries.map((b, i) => (
            <View key={`pin-${i}`} style={[styles.pin, { left: toX(b) - PIN_W / 2 }]}>
              <Text style={styles.pinText}>{i + 2}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {props.trimMode ? (
        <View style={styles.trimTrack} pointerEvents="none">
          <View style={styles.trimBase} />
          {props.beats?.map((b, i) => (
            <View key={`beat-${i}`} style={[styles.beatTall, { left: toX(b) }]} />
          ))}
          <View style={[styles.trimOutside, { left: 0, width: toX(trim.start) }]} />
          <View
            style={[
              styles.trimOutside,
              { left: toX(trim.end), width: Math.max(0, width - toX(trim.end)) },
            ]}
          />
          <View
            style={[
              styles.trimRange,
              {
                left: toX(trim.start),
                width: Math.max(0, toX(trim.end) - toX(trim.start)),
              },
            ]}
          />
          <View style={[styles.trimPlayhead, { left: toX(now) - 1.5 }]} />
          <TrimHandle label="IN" left={toX(trim.start)} />
          <TrimHandle label="OUT" left={toX(trim.end)} />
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
            <View style={[styles.played, { width: toX(now) }]} />
          </View>
          {props.beats?.map((b, i) => (
            <View key={`beat-${i}`} style={[styles.beat, { left: toX(b) }]} />
          ))}
          {boundaries.map((b, i) => (
            <View
              key={`b-${i}`}
              style={
                compact
                  ? [styles.tick, { left: toX(b) - 1 }]
                  : [styles.boundary, { left: toX(b) - 1.5 }]
              }
            />
          ))}
          {abLoop ? (
            <>
              <View style={[styles.loopEdge, { left: toX(abLoop.start) - 7 }]}>
                <View style={styles.loopGrip} />
              </View>
              <View style={[styles.loopEdge, { left: toX(abLoop.end) - 7 }]}>
                <View style={styles.loopGrip} />
              </View>
            </>
          ) : null}
          <View style={[styles.thumb, { left: toX(now) - THUMB / 2 }]} />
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
const PIN_W = 20
const BADGE_W = 64

const styles = StyleSheet.create({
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
  badgeLoop: { backgroundColor: RED, right: 0 },
  badgeRow: { height: BADGE_ROW },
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
  loopEdge: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    height: 24,
    justifyContent: "center",
    position: "absolute",
    shadowColor: "#000",
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 3,
    top: 2,
    width: 14,
  },
  loopGrip: { backgroundColor: RED, borderRadius: 1, height: 10, width: 3 },
  pin: {
    alignItems: "center",
    backgroundColor: "#FFD166",
    borderRadius: 6,
    height: 16,
    justifyContent: "center",
    position: "absolute",
    top: 2,
    width: PIN_W,
  },
  pinRow: { height: PIN_ROW },
  pinText: { color: "#000000", fontSize: 10, fontWeight: "800" },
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
  tick: {
    backgroundColor: "rgba(255,255,255,0.85)",
    borderRadius: 1,
    height: 12,
    position: "absolute",
    top: 8,
    width: 2,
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
  // Inset from the screen edges so handles never sit where iOS starts its back swipe.
  wrap: { marginHorizontal: 14, paddingTop: 2 },
  wrapCompact: { flex: 1, marginHorizontal: 4 },
})
