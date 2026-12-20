import { COLLAGE_STYLES } from "./collage"
import { photoLoadsOn, photoOnSlide } from "./photoLoads"
import { newCollageProject, newProject, projectLayout, type Project } from "./project"
import { templates, type PhotoElement, type Template } from "./templates"

const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ uri: `file:///p${i}.jpg` }))
const slides = (t: Template) => Array.from({ length: t.slides }, (_, i) => i)

function cases(n: number): { name: string; project: Project; layout: Template }[] {
  const fromTemplates = templates.map((t) => {
    const project = newProject(t, photos(n))
    return { name: t.id, project, layout: projectLayout(project) }
  })
  const fromCollages = COLLAGE_STYLES.map((s) => {
    const project = newCollageProject(s.value, photos(n))
    return { name: `collage ${s.value}`, project, layout: projectLayout(project) }
  })
  return [...fromTemplates, ...fromCollages]
}

describe("which photos each slide loads", () => {
  it.each(cases(5).map((c) => [c.name, c] as const))(
    "%s: every photo still shows on a slide it reaches",
    (_name, { layout }) => {
      for (const el of layout.elements) {
        if (el.type !== "photo") continue
        for (const i of slides(layout)) {
          // A slide the box overlaps must draw it, or the photo would be cut at the edge.
          const overlaps = el.x + el.w > i && el.x < i + 1
          if (overlaps) expect(photoOnSlide(el as PhotoElement, i)).toBe(true)
        }
      }
    },
  )

  it("loads far fewer photos than drawing every photo on every slide", () => {
    for (const { project, layout } of cases(20)) {
      const photosIn = layout.elements.filter((e) => e.type === "photo" && project.photos[e.slot])
      const before = photosIn.length * layout.slides
      const after = photoLoadsOn(layout, project, slides(layout))
      expect(after).toBeLessThanOrEqual(before)
      if (layout.slides >= 4 && photosIn.length >= 8) expect(after).toBeLessThan(before / 2)
    }
  })
})
