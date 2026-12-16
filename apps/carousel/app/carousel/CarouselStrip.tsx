import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"

import { CarouselSlide } from "./CarouselSlide"
import type { Project } from "./project"
import type { Template } from "./templates"

/** All slides of a carousel side by side, for previews. */
export function CarouselStrip({
  template,
  project,
  slideWidth,
  gap = 2,
  watermark,
  style,
}: {
  template: Template
  project: Project
  slideWidth: number
  gap?: number
  watermark?: boolean
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[styles.row, { gap }, style]}>
      {Array.from({ length: template.slides }, (_, i) => (
        <CarouselSlide
          key={i}
          template={template}
          project={project}
          index={i}
          width={slideWidth}
          watermark={watermark}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({ row: { flexDirection: "row" } })
