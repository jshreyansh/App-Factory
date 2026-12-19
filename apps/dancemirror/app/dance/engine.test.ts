import { analyzeSteps, rankTakes } from "@app-factory/movement-engine"

describe("movement engine in the app", () => {
  it("loads and ranks takes best first", () => {
    expect(
      rankTakes([
        { id: "a", score: 60 },
        { id: "b", score: 82 },
        { id: "c", score: null },
      ]),
    ).toEqual(["b", "a"])
  })

  it("says when a video has no body to read", () => {
    const track = { times: [0, 1, 2, 3], frames: [[], [], [], []], width: 9, height: 16 }
    expect(analyzeSteps({ track, duration: 3 }).ok).toBe(false)
  })
})
