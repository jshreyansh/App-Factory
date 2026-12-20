import { forwardRef, memo, useMemo, useRef, useState } from "react"
// Slides set every font and colour themselves, so they use the plain Text, not the themed wrapper.
/* eslint-disable no-restricted-imports */
import {
  ActivityIndicator,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewStyle,
} from "react-native"
/* eslint-enable no-restricted-imports */
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg"

import { fontInfo } from "./fonts"
import { getLook, lookLayers, type LookChoice } from "./looks"
import { photoOnSlide } from "./photoLoads"
import { SLIDE_HEIGHT, type Project } from "./project"
import { STICKERS, StickerArt } from "./stickers"
import type {
  CarouselElement,
  PhotoElement,
  ShapeElement,
  StickerElement,
  Swatch,
  Template,
  TextElement,
} from "./templates"

const GRAIN = require("../../assets/looks/grain.png")
const VIGNETTE = require("../../assets/looks/vignette.png")

export const FONT_FAMILY = {
  serif: fontInfo("serif").family,
  sans: fontInfo("sans").family,
  sansBold: fontInfo("sansBold").family,
} as const

export interface CarouselSlideProps {
  template: Template
  project: Project
  /** Which slide of the canvas to show (0-based) */
  index: number
  /** Slide width in points */
  width: number
  /** Shows a small "Fotodrop" mark on the last slide */
  watermark?: boolean
  onPressPhoto?: (slot: number) => void
  /** A long press on a photo, to start swapping it with another */
  onLongPressPhoto?: (slot: number) => void
  /** The photo slot waiting for a second tap to swap with */
  swapFrom?: number | null
  onImageLoad?: () => void
  /**
   * Lets the user select and drag the stickers and text boxes they placed. Leave out for
   * previews and export.
   */
  stickerControls?: StickerControls
}

const TRANSPARENT = "transparent"
const SELECTED_EDGE = "rgba(255,255,255,0.95)"
const SELECTED_FILL = "rgba(20,10,30,0.12)"
const SWAP_FILL = "rgba(255,255,255,0.28)"
const LOADING_FILL = "rgba(0,0,0,0.38)"
const BADGE_FILL = "#141018"
const BADGE_EDGE = "#FFFFFF"
const PHOTO_EMPTY = "#D9D4CC"

export interface StickerControls {
  selected: string | null
  onSelect: (id: string) => void
  /** dx and dy are in slide units: slide widths and slide heights */
  onMove: (id: string, dx: number, dy: number) => void
  onDragging: (dragging: boolean) => void
  /** The small x on the selected item */
  onRemove?: (id: string) => void
  /** Held still for a moment: offers edit, duplicate and delete */
  onLongPress?: (id: string) => void
  /** Tapped again while already selected, such as to edit a text's words */
  onTapSelected?: (id: string) => void
}

/** Mixes two #rrggbb colours; t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (p: number, s: number) => (p >> s) & 255
  const out = [16, 8, 0].map((s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t))
  return "#" + out.map((v) => v.toString(16).padStart(2, "0")).join("")
}

function resolveColor(color: string | undefined, swatch: Swatch): string {
  if (!color || color === "ink") return swatch.ink
  if (color === "accent") return mix(swatch.bg, swatch.ink, 0.12)
  return color
}

/**
 * One slide of a carousel. The whole canvas is drawn and shifted left, and the slide clips it,
 * so anything that crosses a slide edge continues on the next slide.
 */
export const CarouselSlide = memo(
  forwardRef<View, CarouselSlideProps>(function CarouselSlide(
    {
      template,
      project,
      index,
      width,
      watermark,
      onPressPhoto,
      onLongPressPhoto,
      swapFrom,
      onImageLoad,
      stickerControls,
    },
    ref,
  ) {
    const height = width * SLIDE_HEIGHT[project.shape]
    const base = template.swatches[project.swatch] ?? template.swatches[0]
    const swatch = project.background ? { ...base, bg: project.background } : base
    const isLast = index === template.slides - 1

    return (
      <View
        ref={ref}
        collapsable={false}
        style={[styles.slide, { width, height, backgroundColor: swatch.bg }]}
      >
        <View
          style={[styles.canvas, { left: -index * width, width: width * template.slides, height }]}
        >
          {template.elements.map((el, i) =>
            // A photo that sits wholly on other slides is skipped, so each photo loads only
            // where it shows. Without this, every slide loaded every photo of the carousel.
            el.type === "photo" && !photoOnSlide(el, index) ? null : (
              <Element
                key={i}
                el={el}
                width={width}
                height={height}
                swatch={swatch}
                project={project}
                onPressPhoto={onPressPhoto}
                onLongPressPhoto={onLongPressPhoto}
                swapFrom={swapFrom}
                onImageLoad={onImageLoad}
                stickerControls={stickerControls}
              />
            ),
          )}
        </View>
        {watermark && isLast ? (
          <Text
            style={[
              styles.watermark,
              {
                right: width * 0.04,
                bottom: width * 0.035,
                fontSize: height * 0.02,
                color: swatch.ink,
              },
            ]}
          >
            Made with Fotodrop
          </Text>
        ) : null}
      </View>
    )
  }),
)

interface ElementProps {
  el: CarouselElement
  width: number
  height: number
  swatch: Swatch
  project: Project
  onPressPhoto?: (slot: number) => void
  onLongPressPhoto?: (slot: number) => void
  swapFrom?: number | null
  onImageLoad?: () => void
  stickerControls?: StickerControls
}

function Element({
  el,
  width,
  height,
  swatch,
  project,
  onPressPhoto,
  onLongPressPhoto,
  swapFrom,
  onImageLoad,
  stickerControls,
}: ElementProps) {
  const transform = el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined

  if (el.type === "sticker") {
    if (el.id && stickerControls) {
      return (
        <DraggableSticker
          el={el}
          width={width}
          height={height}
          swatch={swatch}
          controls={stickerControls}
        />
      )
    }
    return <Sticker el={el} width={width} height={height} swatch={swatch} />
  }

  if (el.type === "shape") {
    if (el.tear !== undefined) return <Tear el={el} width={width} height={height} swatch={swatch} />
    const w = el.w * width
    const h = el.circle ? w : el.h * height
    const style: ViewStyle = {
      position: "absolute",
      left: el.x * width,
      top: el.y * height,
      width: w,
      height: Math.max(h, 1),
      borderRadius: el.circle ? w / 2 : (el.radius ?? 0) * width,
      backgroundColor: resolveColor(el.color, swatch),
      opacity: el.opacity ?? 1,
      transform,
    }
    return <View style={style} />
  }

  if (el.type === "text") {
    const value = project.texts[el.id] ?? el.default
    if (el.placed && stickerControls) {
      return (
        <DraggableText
          el={el}
          value={value}
          width={width}
          height={height}
          swatch={swatch}
          controls={stickerControls}
        />
      )
    }
    return (
      <Text style={textStyle(el, width, height, swatch, true)}>
        {el.upper ? value.toUpperCase() : value}
      </Text>
    )
  }

  return (
    <Photo
      el={el}
      width={width}
      height={height}
      source={project.photos[el.slot]}
      look={project.look}
      onPress={onPressPhoto}
      onLongPress={onLongPressPhoto}
      swapping={swapFrom === el.slot}
      onImageLoad={onImageLoad}
    />
  )
}

function textStyle(
  el: TextElement,
  width: number,
  height: number,
  swatch: Swatch,
  absolute: boolean,
): TextStyle {
  const font = fontInfo(el.font)
  const size = el.size * height
  return {
    ...(absolute
      ? {
          position: "absolute",
          left: el.x * width,
          top: el.y * height,
          width: el.w * width,
          transform: el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined,
        }
      : null),
    fontFamily: font.family,
    fontSize: size,
    lineHeight: size * (font.leading ?? 1.08),
    letterSpacing: el.letterSpacing ? (el.letterSpacing * width) / 360 : 0,
    textAlign: el.align ?? "left",
    color: resolveColor(el.color, swatch),
    opacity: el.opacity ?? 1,
  }
}

/** A cheap repeatable random number from a seed, so a tear looks the same every time. */
function noise(seed: number, i: number): number {
  const v = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** A strip of torn paper with ragged edges on both sides, laid over the seam of two photos. */
function Tear({
  el,
  width,
  height,
  swatch,
}: {
  el: ShapeElement
  width: number
  height: number
  swatch: Swatch
}) {
  const w = el.w * width
  const h = el.h * height
  if (!(w > 0 && h > 0)) return null
  const steps = 26
  const seed = el.tear ?? 1
  const edge = (side: 0 | 1) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const y = (i / steps) * h
      const jag = noise(seed + side * 7, i) * w * 0.38
      return [side === 0 ? jag : w - jag, y] as const
    })
  const left = edge(0)
  const right = edge(1).reverse()
  const d =
    [...left, ...right]
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ") + " Z"
  return (
    <View
      pointerEvents="none"
      style={[styles.layer, { left: el.x * width, top: el.y * height, width: w, height: h }]}
    >
      <Svg width={w} height={h}>
        <Path d={d} fill={resolveColor(el.color, swatch)} />
        <Path d={d} fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth={0.8} />
      </Svg>
    </View>
  )
}

/** A photo with a look on it, for the looks picker. */
export function LookPreview({
  source,
  look,
  width,
  height,
}: {
  source: Project["photos"][number] | undefined
  look: LookChoice
  width: number
  height: number
}) {
  return (
    <View style={[styles.preview, { width, height }]}>
      {source ? <Image source={source} resizeMode="cover" style={styles.fill} /> : null}
      <LookLayers look={look} width={width} />
    </View>
  )
}

/** The colour layers, grain, dark corners and light leak of a look, laid over one photo. */
function LookLayers({ look, width }: { look: LookChoice; width: number }) {
  const info = getLook(look.id)
  const layers = lookLayers(look)
  const grain = (info.grain ?? 0) * look.intensity
  const vignette = (info.vignette ?? 0) * look.intensity
  const leak = (info.leak ?? 0) * look.intensity
  if (!layers.length && grain < 0.01 && vignette < 0.01 && leak < 0.01) return null
  return (
    <>
      {layers.map((layer, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[
            styles.fill,
            styles.layer,
            { backgroundColor: layer.color, opacity: layer.opacity, mixBlendMode: layer.blend },
          ]}
        />
      ))}
      {leak >= 0.01 ? (
        <View
          pointerEvents="none"
          style={[styles.layer, styles.fill, styles.screen, { opacity: leak }]}
        >
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id="leak" cx="0" cy="0.15" r="0.9">
                <Stop offset="0" stopColor="#FF8A3D" stopOpacity={1} />
                <Stop offset="0.45" stopColor="#FF4F6A" stopOpacity={0.55} />
                <Stop offset="1" stopColor="#FF4F6A" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#leak)" />
          </Svg>
        </View>
      ) : null}
      {vignette >= 0.01 ? (
        <Image
          source={VIGNETTE}
          resizeMode="stretch"
          style={[styles.fill, styles.layer, { opacity: vignette }]}
        />
      ) : null}
      {grain >= 0.01 ? (
        <View
          pointerEvents="none"
          style={[styles.fill, styles.layer, styles.overlay, { opacity: grain }]}
        >
          <Image source={GRAIN} resizeMode="repeat" style={[styles.fill, { minWidth: width }]} />
        </View>
      ) : null}
    </>
  )
}

function stickerColor(el: StickerElement, swatch: Swatch): string {
  return resolveColor(el.color ?? STICKERS[el.kind].color, swatch)
}

function Sticker({
  el,
  width,
  height,
  swatch,
}: {
  el: StickerElement
  width: number
  height: number
  swatch: Swatch
}) {
  const w = el.w * width
  const style: ViewStyle = {
    position: "absolute",
    left: el.x * width,
    top: el.y * height,
    transform: el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined,
  }
  return (
    <View pointerEvents="none" style={style}>
      <StickerArt kind={el.kind} width={w} color={stickerColor(el, swatch)} />
    </View>
  )
}

/**
 * Selects an item on press and follows the finger while it drags; the move is saved when the
 * finger lifts, so only this item redraws while it moves.
 */
const LONG_PRESS_MS = 450
const MOVE_SLOP = 6

function useDrag(id: string, controls: StickerControls, width: number, height: number) {
  const [offset, setOffset] = useState({ dx: 0, dy: 0 })
  const latest = useRef({ controls, width, height })
  latest.current = { controls, width, height }

  const responder = useMemo(() => {
    let wasSelected = false
    let moved = false
    let held = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const stopTimer = () => {
      if (timer) clearTimeout(timer)
      timer = null
    }
    const finish = (dx: number, dy: number) => {
      stopTimer()
      const { controls: c, width: w, height: h } = latest.current
      if (!held && moved && (dx !== 0 || dy !== 0)) c.onMove(id, dx / w, dy / h)
      else if (!held && !moved && wasSelected) c.onTapSelected?.(id)
      setOffset({ dx: 0, dy: 0 })
      c.onDragging(false)
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const c = latest.current.controls
        wasSelected = c.selected === id
        moved = false
        held = false
        c.onSelect(id)
        c.onDragging(true)
        stopTimer()
        if (c.onLongPress) {
          timer = setTimeout(() => {
            timer = null
            if (moved) return
            held = true
            latest.current.controls.onLongPress?.(id)
          }, LONG_PRESS_MS)
        }
      },
      onPanResponderMove: (_, g) => {
        if (held) return
        if (!moved && Math.abs(g.dx) + Math.abs(g.dy) > MOVE_SLOP) {
          moved = true
          stopTimer()
        }
        if (moved) setOffset({ dx: g.dx, dy: g.dy })
      },
      onPanResponderRelease: (_, g) => finish(g.dx, g.dy),
      onPanResponderTerminate: (_, g) => finish(g.dx, g.dy),
    })
  }, [id])

  return { offset, handlers: responder.panHandlers }
}

/** The small x on a selected text or sticker that deletes it. */
function RemoveBadge({
  id,
  controls,
  label,
}: {
  id: string
  controls: StickerControls
  label: string
}) {
  if (!controls.onRemove || controls.selected !== id) return null
  return (
    <Pressable
      testID={`remove-${id}`}
      accessibilityRole="button"
      accessibilityLabel={`Delete ${label}`}
      hitSlop={10}
      onPress={() => controls.onRemove?.(id)}
      style={styles.removeBadge}
    >
      <Svg width={10} height={10} viewBox="0 0 10 10">
        <Path
          d="M1.5 1.5 L8.5 8.5 M8.5 1.5 L1.5 8.5"
          stroke="#FFFFFF"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  )
}

/** A text box the user added: press to select it, drag to move it. */
function DraggableText({
  el,
  value,
  width,
  height,
  swatch,
  controls,
}: {
  el: TextElement
  value: string
  width: number
  height: number
  swatch: Swatch
  controls: StickerControls
}) {
  const { offset, handlers } = useDrag(el.id, controls, width, height)
  const pad = 6
  const selected = controls.selected === el.id
  const style: ViewStyle = {
    left: el.x * width + offset.dx - pad,
    top: el.y * height + offset.dy - pad,
    width: el.w * width + pad * 2,
    padding: pad - 1.5,
    transform: el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined,
  }
  return (
    <View
      {...handlers}
      accessibilityRole="button"
      accessibilityLabel={`Text ${value}, drag to move, hold for more`}
      style={[styles.sticker, selected && styles.stickerSelected, style]}
    >
      <Text style={textStyle(el, width, height, swatch, false)}>
        {el.upper ? value.toUpperCase() : value}
      </Text>
      <RemoveBadge id={el.id} controls={controls} label="this text" />
    </View>
  )
}

/** A sticker the user placed: press to select it, drag to move it. */
function DraggableSticker({
  el,
  width,
  height,
  swatch,
  controls,
}: {
  el: StickerElement
  width: number
  height: number
  swatch: Swatch
  controls: StickerControls
}) {
  const id = el.id ?? ""
  const { offset, handlers } = useDrag(id, controls, width, height)

  const w = el.w * width
  const h = w * STICKERS[el.kind].aspect
  const selected = controls.selected === id
  const pad = 8
  const style: ViewStyle = {
    left: el.x * width + offset.dx - pad,
    top: el.y * height + offset.dy - pad,
    width: w + pad * 2,
    height: h + pad * 2,
    padding: pad - 1.5,
    transform: el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined,
  }

  return (
    <View
      {...handlers}
      accessibilityRole="button"
      accessibilityLabel={`${STICKERS[el.kind].label} sticker, drag to move, hold for more`}
      style={[styles.sticker, selected && styles.stickerSelected, style]}
    >
      <StickerArt kind={el.kind} width={w} color={stickerColor(el, swatch)} />
      <RemoveBadge id={id} controls={controls} label="this sticker" />
    </View>
  )
}

function Photo({
  el,
  width,
  height,
  source,
  look,
  onPress,
  onLongPress,
  swapping,
  onImageLoad,
}: {
  el: PhotoElement
  width: number
  height: number
  source: Project["photos"][number] | undefined
  look: LookChoice | undefined
  onPress?: (slot: number) => void
  onLongPress?: (slot: number) => void
  swapping?: boolean
  onImageLoad?: () => void
}) {
  const w = el.w * width
  const h = el.h * height
  const frame = el.frame ? el.frame.width * width : 0
  const frameBottom = el.frame ? (el.frame.width + (el.frame.bottom ?? 0)) * width : 0
  const radius = el.arch ? w / 2 : (el.radius ?? 0) * width

  const outer: ViewStyle = {
    position: "absolute",
    left: el.x * width,
    top: el.y * height,
    width: w,
    height: h + (frameBottom - frame),
    padding: frame,
    paddingBottom: frameBottom,
    backgroundColor: el.frame ? (el.frame.color ?? "#FFFFFF") : "transparent",
    transform: el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined,
    ...(el.shadow
      ? {
          shadowColor: "#000",
          shadowOpacity: 0.18,
          shadowRadius: width * 0.02,
          shadowOffset: { width: 0, height: width * 0.01 },
        }
      : null),
  }
  const inner: ViewStyle = {
    flex: 1,
    overflow: "hidden",
    backgroundColor: PHOTO_EMPTY,
    borderRadius: radius,
    // Keeps the look's blend layers blending with this photo only.
    isolation: "isolate",
    ...(el.arch ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : null),
  }

  // In the editor, a spinner sits on each photo until it has loaded. Exports never show it.
  const sourceKey = typeof source === "object" && source ? (source.uri ?? null) : (source ?? null)
  const [loadedKey, setLoadedKey] = useState<unknown>(undefined)
  const loading = !!onPress && source != null && loadedKey !== sourceKey

  const content = (
    <View style={inner}>
      {source ? (
        <Image
          source={source}
          resizeMode="cover"
          style={styles.fill}
          onLoadEnd={() => {
            setLoadedKey(sourceKey)
            onImageLoad?.()
          }}
        />
      ) : null}
      {loading ? (
        <View pointerEvents="none" style={[styles.fill, styles.layer, styles.loading]}>
          <View style={styles.loadingBadge}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        </View>
      ) : null}
      {source && look ? <LookLayers look={look} width={w} /> : null}
      {swapping ? (
        <View pointerEvents="none" style={[styles.fill, styles.layer, styles.swap]} />
      ) : null}
    </View>
  )

  if (!onPress) return <View style={outer}>{content}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Photo ${el.slot + 1}, tap to replace, hold to swap`}
      style={outer}
      onPress={() => onPress(el.slot)}
      onLongPress={onLongPress ? () => onLongPress(el.slot) : undefined}
      delayLongPress={350}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  canvas: { position: "absolute", top: 0 },
  fill: { height: "100%", width: "100%" },
  layer: { left: 0, position: "absolute", top: 0 },
  loading: { alignItems: "center", justifyContent: "center" },
  loadingBadge: {
    alignItems: "center",
    backgroundColor: LOADING_FILL,
    borderRadius: 999,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  overlay: { mixBlendMode: "overlay" },
  preview: { backgroundColor: PHOTO_EMPTY, isolation: "isolate", overflow: "hidden" },
  removeBadge: {
    alignItems: "center",
    backgroundColor: BADGE_FILL,
    borderColor: BADGE_EDGE,
    borderRadius: 999,
    borderWidth: 1.5,
    height: 24,
    justifyContent: "center",
    left: -11,
    position: "absolute",
    top: -11,
    width: 24,
  },
  screen: { mixBlendMode: "screen" },
  slide: { overflow: "hidden" },
  sticker: {
    borderColor: TRANSPARENT,
    borderRadius: 12,
    borderStyle: "dashed",
    borderWidth: 1.5,
    position: "absolute",
  },
  stickerSelected: { backgroundColor: SELECTED_FILL, borderColor: SELECTED_EDGE },
  swap: { backgroundColor: SWAP_FILL, borderColor: SELECTED_EDGE, borderWidth: 3 },
  watermark: { fontFamily: FONT_FAMILY.sansBold, opacity: 0.55, position: "absolute" },
})
