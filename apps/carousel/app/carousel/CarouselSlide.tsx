import { forwardRef, memo } from "react"
// Slides set every font and colour themselves, so they use the plain Text, not the themed wrapper.
/* eslint-disable no-restricted-imports */
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewStyle,
} from "react-native"
/* eslint-enable no-restricted-imports */

import { SLIDE_HEIGHT, type Project } from "./project"
import type { CarouselElement, PhotoElement, Swatch, Template } from "./templates"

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
  /** Shows a small "Carousel Studio" mark on the last slide */
  watermark?: boolean
  onPressPhoto?: (slot: number) => void
  onImageLoad?: () => void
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
    { template, project, index, width, watermark, onPressPhoto, onImageLoad },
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
            Made with Carousel Studio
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
}

function Element({ el, width, height, swatch, project, onPressPhoto, onImageLoad }: ElementProps) {
  const transform = el.rotate ? [{ rotate: `${el.rotate}deg` }] : undefined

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
  watermark: { fontFamily: FONT_FAMILY.sansBold, opacity: 0.55, position: "absolute" },
})
