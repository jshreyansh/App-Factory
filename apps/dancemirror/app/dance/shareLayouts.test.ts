import type { Layer } from "@app-factory/motion-cards"

import type { Session, Take } from "./sessions"
import { FIT_PANE } from "./shareLayouts"
import { buildShareSpec, defaultPicks, takeBadge, type TemplateId } from "./shareTemplates"

const NOW = new Date(2026, 11, 19, 18, 0).getTime()

function take(id: string, score: number): Take {
  return {
    id,
    uri: `file:///takes/${id}.mov`,
    createdAt: NOW - 60_000,
    segmentStart: 2,
    segmentEnd: 10,
    speed: 1,
    score: { score, label: "Good", reason: "", weakestStep: 0, mirrored: true },
  } as Take
}

const s = {
  id: "s1",
  title: "Kill This Love chorus",
  videoUri: "file:///ref.mp4",
  duration: 30,
  boundaries: [2, 4, 6, 8, 10],
  mirrored: true,
  kind: "video",
  takes: [take("a", 52), take("b", 70), take("c", 89)],
} as Session

function flat(layers: Layer[]): Layer[] {
  return layers.flatMap((l) => (l.type === "group" ? [l, ...flat(l.layers)] : [l]))
}

const IDS: TemplateId[] = ["progress", "beforeAfter", "best", "sideBySide", "journey", "step"]

/** Fields the phone's renderer reads (MotionLayer in modules/mirror-studio/ios/MotionCards.swift). */
const NATIVE_LAYER_FIELDS = new Set(
  (
    "type from until opacity clip box clipBox fit zoom backdrop skeleton radius blur fill stroke " +
    "strokeWidth color width colors start end x y anchor spans tags pill lineSpacing lineHeight " +
    "fitWidth minSize source points draw dot highlight dx dy scale pivot layers"
  ).split(" "),
)
const NATIVE_TYPES = new Set(
  "video glass rect oval check gradient glow text image line group".split(" "),
)

describe("template layouts", () => {
  it("only uses pieces and fields the phone knows", () => {
    for (const id of IDS) {
      const spec = buildShareSpec({
        session: s,
        template: id,
        picks: defaultPicks(s, id),
        skeleton: "colors",
        now: NOW,
      })
      for (const scene of spec.scenes) {
        for (const layer of flat(scene.layers)) {
          expect(NATIVE_TYPES.has(layer.type)).toBe(true)
          for (const key of Object.keys(layer)) {
            expect(NATIVE_LAYER_FIELDS.has(key) ? key : `unknown ${key}`).toBe(key)
          }
        }
        // Videos are drawn before everything else, so they live at the top level.
        for (const layer of scene.layers) {
          if (layer.type === "group")
            expect(flat(layer.layers).some((l) => l.type === "video")).toBe(false)
        }
      }
    }
  })

  it("lays every scene of every template out as layers", () => {
    for (const id of IDS) {
      const spec = buildShareSpec({
        session: s,
        template: id,
        picks: defaultPicks(s, id),
        skeleton: "colors",
        now: NOW,
      })
      expect(spec.version).toBe(3)
      expect(spec.scenes.length).toBeGreaterThan(0)
      for (const scene of spec.scenes) {
        expect(scene.layers.length).toBeGreaterThan(0)
        const videos = flat(scene.layers).filter((l) => l.type === "video")
        for (const v of videos) {
          if (v.type === "video") expect(v.clip).toBeLessThan(scene.clips?.length ?? 0)
        }
      }
      // The renderer reads plain JSON.
      expect(JSON.parse(JSON.stringify(spec))).toEqual(spec)
    }
  })

  it("keeps glass at the top level, where the renderer looks for it", () => {
    for (const id of IDS) {
      const spec = buildShareSpec({
        session: s,
        template: id,
        picks: defaultPicks(s, id),
        skeleton: "off",
        now: NOW,
      })
      for (const scene of spec.scenes) {
        const nested = scene.layers
          .filter((l) => l.type === "group")
          .flatMap((g) => (g.type === "group" ? flat(g.layers) : []))
        expect(nested.some((l) => l.type === "glass")).toBe(false)
      }
    }
  })

  it("shows both videos whole, in portrait panes, when fit is on", () => {
    const spec = buildShareSpec({
      session: s,
      template: "sideBySide",
      picks: ["c"],
      skeleton: "off",
      fit: true,
      now: NOW,
    })
    const videos = spec.scenes[0].layers.filter((l) => l.type === "video")
    expect(videos).toHaveLength(2)
    for (const v of videos) {
      if (v.type !== "video") continue
      expect(v.fit).toBe("whole")
      expect(v.box.y).toBeCloseTo(FIT_PANE.top)
    }
    const zoomed = buildShareSpec({
      session: s,
      template: "sideBySide",
      picks: ["c"],
      skeleton: "off",
      now: NOW,
    })
    const z = zoomed.scenes[0].layers.find((l) => l.type === "video")
    expect(z?.type === "video" && z.fit).toBe("dancer")
  })

  it("counts the progress card up to the best score", () => {
    const spec = buildShareSpec({
      session: s,
      template: "progress",
      picks: [],
      skeleton: "off",
      now: NOW,
    })
    const text = flat(spec.scenes[0].layers).find(
      (l) => l.type === "text" && l.spans.some((sp) => sp.number !== undefined),
    )
    expect(text?.type).toBe("text")
    if (text?.type !== "text") return
    const n = text.spans.find((sp) => sp.number !== undefined)?.number
    expect(Array.isArray(n) && n[n.length - 1].v).toBe(89)
  })

  it("puts the score on the best take's badge", () => {
    expect(takeBadge(3, take("c", 89.4), true)).toBe("Take 3 · best · 89")
    expect(takeBadge(1, { ...take("a", 0), score: undefined } as Take, false)).toBe("Take 1")
  })
})
