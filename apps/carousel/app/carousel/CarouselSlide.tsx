import { forwardRef, memo, useMemo, useRef, useState } from "react"
// Slides set every font and colour themselves, so they use the plain Text, not the themed wrapper.
/* eslint-disable no-restricted-imports */
import {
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

import { SLIDE_HEIGHT, type Project } from "./project"
import { STICKERS, StickerArt } from "./stickers"
import type { CarouselElement, PhotoElement, StickerElement, Swatch, Template } from "./templates"

export const FONT_FAMILY = {
  serif: "dmSerifDisplay",
  sans: "spaceGroteskMedium",
  sansBold: "spaceGroteskBold",
} as const

export interface CarouselSlideProps {
  template: Template
  project: Project
  /** Which slide of the canvas to show (0-based) */
  index: number
  /** Slide width in points */
  width: number
  /** Shows a small "Seamly" mark on the last slide */
  watermark?: boolean
  onPressPhoto?: (slot: number) => void
  onImageLoad?: () => void
  /** Lets the user select and drag the stickers they placed. Leave out for previews and export. */
  stickerControls?: StickerControls
}

const TRANSPARENT = "transparent"
const SELECTED_EDGE = "rgba(255,255,255,0.95)"
const SELECTED_FILL = "rgba(20,10,30,0.12)"

export interface StickerControls {
  selected: string | null
  onSelect: (id: string) => void
  /** dx and dy are in slide units: slide widths and slide heights */
  onMove: (id: string, dx: number, dy: number) => void
  onDragging: (dragging: boolean) => void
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
    { template, project, index, width, watermark, onPressPhoto, onImageLoad, stickerControls },
    ref,
  ) {
    const height = width * SLIDE_HEIGHT[project.shape]
    const swatch = template.swatches[project.swatch] ?? template.swatches[0]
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
          {template.elements.map((el, i) => (
            <Element
              key={i}
              el={el}
              width={width}
              height={height}
              swatch={swatch}
              project={project}
              onPressPhoto={onPressPhoto}
              onImageLoad={onImageLoad}
              stickerControls={stickerControls}
            />
          ))}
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
            Made with Seamly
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
    const style: TextStyle = {
      position: "absolute",
      left: el.x * width,
      top: el.y * height,
      width: el.w * width,
      fontFamily: FONT_FAMILY[el.font],
      fontSize: el.size * height,
      lineHeight: el.size * height * 1.08,
      letterSpacing: el.letterSpacing ? (el.letterSpacing * width) / 360 : 0,
      textAlign: el.align ?? "left",
      color: resolveColor(el.color, swatch),
      opacity: el.opacity ?? 1,
      transform,
    }
    return <Text style={style}>{el.upper ? value.toUpperCase() : value}</Text>
  }

  return (
    <Photo
      el={el}
      width={width}
      height={height}
      source={project.photos[el.slot]}
      onPress={onPressPhoto}
      onImageLoad={onImageLoad}
    />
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
 * A sticker the user placed. A press selects it and a drag moves it; the move is saved when
 * the finger lifts, so only this sticker redraws while it follows the finger.
 */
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
  const [offset, setOffset] = useState({ dx: 0, dy: 0 })
  const latest = useRef({ controls, el, width, height })
  latest.current = { controls, el, width, height }
  const id = el.id ?? ""

  const responder = useMemo(() => {
    const finish = (dx: number, dy: number) => {
      const { controls: c, width: w, height: h } = latest.current
      if (dx !== 0 || dy !== 0) c.onMove(id, dx / w, dy / h)
      setOffset({ dx: 0, dy: 0 })
      c.onDragging(false)
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        latest.current.controls.onSelect(id)
        latest.current.controls.onDragging(true)
      },
      onPanResponderMove: (_, g) => setOffset({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_, g) => finish(g.dx, g.dy),
      onPanResponderTerminate: (_, g) => finish(g.dx, g.dy),
    })
  }, [id])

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
      {...responder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel={`${STICKERS[el.kind].label} sticker, drag to move`}
      style={[styles.sticker, selected && styles.stickerSelected, style]}
    >
      <StickerArt kind={el.kind} width={w} color={stickerColor(el, swatch)} />
    </View>
  )
}

function Photo({
  el,
  width,
  height,
  source,
  onPress,
  onImageLoad,
}: {
  el: PhotoElement
  width: number
  height: number
  source: Project["photos"][number] | undefined
  onPress?: (slot: number) => void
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
    backgroundColor: "#D9D4CC",
    borderRadius: radius,
    ...(el.arch ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : null),
  }

  const content = (
    <View style={inner}>
      {source ? (
        <Image source={source} resizeMode="cover" style={styles.fill} onLoadEnd={onImageLoad} />
      ) : null}
    </View>
  )

  if (!onPress) return <View style={outer}>{content}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Photo ${el.slot + 1}, tap to replace`}
      style={outer}
      onPress={() => onPress(el.slot)}
    >
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  canvas: { position: "absolute", top: 0 },
  fill: { height: "100%", width: "100%" },
  slide: { overflow: "hidden" },
  sticker: {
    borderColor: TRANSPARENT,
    borderRadius: 12,
    borderStyle: "dashed",
    borderWidth: 1.5,
    position: "absolute",
  },
  stickerSelected: { backgroundColor: SELECTED_FILL, borderColor: SELECTED_EDGE },
  watermark: { fontFamily: FONT_FAMILY.sansBold, opacity: 0.55, position: "absolute" },
})
