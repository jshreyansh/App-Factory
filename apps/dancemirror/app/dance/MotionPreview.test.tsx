import { View } from "react-native"
import { render } from "@testing-library/react-native"

import { MotionScene } from "./MotionPreview"
import type { Session, Take } from "./sessions"
import { buildShareSpec, defaultPicks, type TemplateId } from "./shareTemplates"

// The shared test setup swaps Image for a plain object; the preview needs the real component.
jest.mock("react-native", () => jest.requireActual("react-native"))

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

const IDS: TemplateId[] = [
  "progress",
  "beforeAfter",
  "best",
  "sideBySide",
  "journey",
  "step",
  "mine",
]

describe("preview", () => {
  for (const id of IDS) {
    for (const fit of [true, false]) {
      it(`draws ${id} ${fit ? "whole" : "zoomed"} at every moment`, () => {
        const spec = buildShareSpec({
          session: s,
          template: id,
          picks: defaultPicks(s, id),
          skeleton: "off",
          fit,
          now: NOW,
        })
        for (const scene of spec.scenes) {
          for (let t = 0; t <= scene.duration + 0.5; t += 0.25) {
            render(<MotionScene scene={scene} t={t} width={300} icon={1} video={() => <View />} />)
          }
        }
      })
    }
  }
})
