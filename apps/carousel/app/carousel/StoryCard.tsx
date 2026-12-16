import { forwardRef } from "react"
// The story image sets its own fonts and colours, so it uses the plain Text, like the slides.
// eslint-disable-next-line no-restricted-imports
import { StyleSheet, Text, View } from "react-native"

import { CarouselSlide, FONT_FAMILY } from "./CarouselSlide"
import { SLIDE_HEIGHT, type Project } from "./project"
import type { Template } from "./templates"

/** Instagram story size, in pixels. */
export const STORY = { width: 1080, height: 1920 }

/**
 * A 9:16 story that points people to the carousel: the first slide large, the next one
 * peeking in from the right so they can tell there's more, and a "new post" line above.
 */
export const StoryCard = forwardRef<
  View,
  {
    project: Project
    layout: Template
    /** Width in points; the height follows at 9:16 */
    width: number
    watermark?: boolean
    onImageLoad?: () => void
  }
>(function StoryCard({ project, layout, width: w, watermark, onImageLoad }, ref) {
  const h = (w * STORY.height) / STORY.width
  const slideW = w * 0.74
  const slideH = slideW * SLIDE_HEIGHT[project.shape]
  const swatch = layout.swatches[project.swatch] ?? layout.swatches[0]
  const radius = w * 0.03

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.story, { width: w, height: h, backgroundColor: swatch.bg }]}
    >
      <Text
        style={[
          styles.title,
          { top: h * 0.09, color: swatch.ink, fontSize: w * 0.09, lineHeight: w * 0.1 },
        ]}
      >
        new post
      </Text>
      <View
        style={[
          styles.row,
          { top: (h - slideH) / 2 + h * 0.015, left: (w - slideW) / 2, gap: w * 0.014 },
        ]}
      >
        {[0, 1].slice(0, layout.slides).map((i) => (
          <View key={i} style={[styles.card, { borderRadius: radius, shadowRadius: w * 0.04 }]}>
            <View style={[styles.clip, { borderRadius: radius }]}>
              <CarouselSlide
                template={layout}
                project={project}
                index={i}
                width={slideW}
                watermark={watermark}
                onImageLoad={onImageLoad}
              />
            </View>
          </View>
        ))}
      </View>
      <Text
        style={[
          styles.footer,
          {
            bottom: h * 0.1,
            color: swatch.ink,
            fontSize: w * 0.034,
            letterSpacing: w * 0.004,
          },
        ]}
      >
        {layout.slides} SLIDES · SWIPE THROUGH ON MY PAGE
      </Text>
    </View>
  )
})

const SHADOW = "#000000"

const styles = StyleSheet.create({
  card: {
    shadowColor: SHADOW,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
  },
  clip: { overflow: "hidden" },
  footer: {
    fontFamily: FONT_FAMILY.sans,
    left: 0,
    opacity: 0.75,
    position: "absolute",
    right: 0,
    textAlign: "center",
  },
  row: { flexDirection: "row", position: "absolute" },
  story: { overflow: "hidden" },
  title: {
    fontFamily: FONT_FAMILY.serif,
    left: 0,
    position: "absolute",
    right: 0,
    textAlign: "center",
  },
})
