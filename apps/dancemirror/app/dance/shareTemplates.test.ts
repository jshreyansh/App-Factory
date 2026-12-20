import type { Session, Take } from "./sessions"
import {
  availableTemplates,
  bestTake,
  buildShareContent,
  dayLabel,
  defaultPicks,
  journeyTakes,
  progressData,
  progressNote,
  shortTitle,
  stepCard,
} from "./shareTemplates"

const NOW = new Date(2026, 11, 19, 18, 0).getTime()

function take(id: string, score?: number, extra: Partial<Take> = {}): Take {
  return {
    id,
    uri: `file:///takes/${id}.mov`,
    createdAt: NOW - 60_000,
    segmentStart: 2,
    segmentEnd: 10,
    speed: 1,
    ...(score === undefined
      ? {}
      : { score: { score, label: "Good", reason: "", weakestStep: 0, mirrored: true } }),
    ...extra,
  } as Take
}

function session(takes: Take[], extra: Partial<Session> = {}): Session {
  return {
    id: "s1",
    title: "Kill This Love chorus",
    videoUri: "file:///ref.mp4",
    duration: 30,
    boundaries: [2, 4, 6, 8, 10],
    mirrored: true,
    kind: "video",
    takes,
    ...extra,
  } as Session
}

describe("which templates a session gets", () => {
  it("offers one take its own templates", () => {
    const ids = availableTemplates(session([take("a", 60)])).map((t) => t.id)
    expect(ids).toEqual(["step", "best", "sideBySide", "mine"])
  })

  it("adds progress, before and after, and journey as takes pile up", () => {
    const two = availableTemplates(session([take("a", 50), take("b", 70)])).map((t) => t.id)
    expect(two).toContain("progress")
    expect(two).toContain("beforeAfter")
    expect(two).not.toContain("journey")
    const three = availableTemplates(session([take("a", 50), take("b", 70), take("c", 65)])).map(
      (t) => t.id,
    )
    expect(three).toContain("journey")
  })

  it("leaves out the progress picture when fewer than two takes have scores", () => {
    const ids = availableTemplates(session([take("a"), take("b"), take("c", 60)])).map((t) => t.id)
    expect(ids).not.toContain("progress")
  })
})

describe("best take and default picks", () => {
  it("picks the highest score, and the later take on a tie", () => {
    const s = session([take("a", 50), take("b", 80), take("c", 80), take("d", 70)])
    expect(bestTake(s)?.id).toBe("c")
  })

  it("puts the first take before the best one for before and after", () => {
    const s = session([take("a", 50), take("b", 80), take("c", 70)])
    expect(defaultPicks(s, "beforeAfter")).toEqual(["a", "b"])
  })

  it("starts side by side on the take you were looking at", () => {
    const s = session([take("a", 50), take("b", 80), take("c", 70)])
    expect(defaultPicks(s, "sideBySide", "c")).toEqual(["c"])
  })
})

describe("progress card", () => {
  it("goes from the first score to the best", () => {
    const p = progressData(
      session([take("a", 52), take("b", 61), take("c", 89), take("d", 80)]),
      NOW,
    )
    expect(p).not.toBeNull()
    expect(p?.from).toBe(52)
    expect(p?.to).toBe(89)
    expect(p?.bestTake).toBe(3)
    expect(p?.subline).toBe("in 3 takes")
    expect(p?.label).toContain("today")
  })

  it("says so kindly when the first take is still the best", () => {
    expect(
      progressNote([
        { take: 1, score: 80 },
        { take: 2, score: 70 },
      ]),
    ).toMatch(/first take/i)
  })

  it("names the day plainly", () => {
    expect(dayLabel(NOW, NOW)).toBe("today")
    expect(dayLabel(NOW - 86_400_000, NOW)).toBe("yesterday")
    expect(dayLabel(new Date(2026, 11, 2).getTime(), NOW)).toBe("Dec 2")
  })

  it("shortens long titles with an ellipsis", () => {
    expect(shortTitle("Short")).toBe("Short")
    const long = shortTitle("A really very long dance video title from the internet", 20)
    expect(long.length).toBeLessThanOrEqual(20)
    expect(long.endsWith("…")).toBe(true)
  })
})

describe("journey", () => {
  it("keeps the first, best and last take when there are many", () => {
    const takes = Array.from({ length: 10 }, (_, i) => take(`t${i}`, i === 4 ? 99 : 40 + i))
    const picked = journeyTakes(session(takes)).map((t) => t.id)
    expect(picked).toHaveLength(6)
    expect(picked[0]).toBe("t0")
    expect(picked).toContain("t4")
    expect(picked[picked.length - 1]).toBe("t9")
  })
})

describe("render specs", () => {
  const s = session([take("a", 52), take("b", 70), take("c", 89)])

  it("keeps My take to the take itself", () => {
    const spec = buildShareContent({
      session: s,
      template: "mine",
      picks: ["b"],
      skeleton: "off",
      now: NOW,
    })
    expect(spec.scenes).toHaveLength(1)
    expect(spec.scenes[0].kind).toBe("plain")
    expect(spec.scenes[0].clips?.[0].uri).toBe("file:///takes/b.mov")
  })

  it("asks for whole videos side by side when fit is on", () => {
    const on = buildShareContent({
      session: s,
      template: "sideBySide",
      picks: ["c"],
      skeleton: "off",
      fit: true,
      now: NOW,
    })
    const off = buildShareContent({
      session: s,
      template: "sideBySide",
      picks: ["c"],
      skeleton: "off",
      now: NOW,
    })
    expect(on.scenes[0].fit).toBe(true)
    expect(off.scenes[0].fit).toBeUndefined()
  })

  it("ends every video with the logo", () => {
    for (const id of ["best", "sideBySide", "beforeAfter", "journey", "step"] as const) {
      const spec = buildShareContent({
        session: s,
        template: id,
        picks: defaultPicks(s, id),
        skeleton: "colors",
        now: NOW,
      })
      expect(spec.scenes.length).toBeGreaterThan(1)
      expect(spec.scenes[spec.scenes.length - 1].kind).toBe("logo")
      for (const scene of spec.scenes) expect(scene.duration).toBeGreaterThan(0)
    }
  })

  it("makes the progress template a single picture card", () => {
    const spec = buildShareContent({
      session: s,
      template: "progress",
      picks: [],
      skeleton: "off",
      now: NOW,
    })
    expect(spec.scenes).toHaveLength(1)
    expect(spec.scenes[0].kind).toBe("progress")
  })

  it("plays the reference mirrored beside the take", () => {
    const spec = buildShareContent({
      session: s,
      template: "sideBySide",
      picks: ["c"],
      skeleton: "plain",
      now: NOW,
    })
    const split = spec.scenes.find((x) => x.kind === "split")
    expect(split?.clips).toHaveLength(2)
    expect(split?.clips?.[0].uri).toBe(s.videoUri)
    expect(split?.clips?.[0].mirrored).toBe(true)
    expect(split?.clips?.[1].uri).toBe("file:///takes/c.mov")
  })

  it("lines up before and after on the same moment", () => {
    const spec = buildShareContent({
      session: s,
      template: "beforeAfter",
      picks: ["a", "c"],
      skeleton: "off",
      now: NOW,
    })
    const split = spec.scenes.find((x) => x.kind === "split")
    expect(split?.leftLabel).toMatch(/first|1/i)
    expect(split?.rightLabel).toMatch(/best|3/i)
    expect(split?.clips?.[0].start).toBeCloseTo(split?.clips?.[1].start ?? -1, 3)
    expect(split?.duration).toBeLessThanOrEqual(9)
  })

  it("trims poses to the part of the take that's shown", () => {
    const times = Array.from({ length: 200 }, (_, i) => i * 0.1)
    const frames = times.map(() => Array.from({ length: 38 }, () => 0.5))
    const spec = buildShareContent({
      session: s,
      template: "best",
      picks: ["c"],
      skeleton: "colors",
      takePoses: { c: { times, frames } },
      now: NOW,
    })
    const poses = spec.scenes[0].clips?.[0].poses
    expect(poses).toBeDefined()
    expect(poses!.times.length).toBeLessThan(times.length)
  })

  it("shows the steps learned on the step card", () => {
    const card = stepCard(s, s.takes[2], NOW)
    expect(card.count).toBeGreaterThan(0)
    expect(card.learned.length).toBeGreaterThan(0)
  })
})
