/**
 * The road to AI Native: six worlds, each one a rank and a thing you can do once it's done,
 * and the goal at the end. The map shows World 1's levels; this is the whole journey.
 */
import { WORLD_1 } from "./levels"
import type { Progress } from "./progress"

export type Stage = {
  /** World number, 1 to 6. */
  n: number
  world: string
  /** The rank you hold while you play this world. */
  rank: string
  /** What you can do once the world is done. */
  can: string
  /** A big step on the way, shown as a banner after this world. */
  milestone?: string
  color: string
}

export const LEVELS_PER_WORLD = WORLD_1.nodes.length

export const ROAD: Stage[] = [
  {
    n: 1,
    world: WORLD_1.title,
    rank: "Curious",
    can: "You start to understand AI: how a chatbot picks its words, and why it can sound sure and still be wrong.",
    milestone: "YOU UNDERSTAND AI",
    color: "#C8F560",
  },
  {
    n: 2,
    world: "Talk to it well",
    rank: "Prompter",
    can: "You get good answers on the first try, because you know how to ask.",
    color: "#4FD8FF",
  },
  {
    n: 3,
    world: "Glitch’s tricks",
    rank: "Fact-checker",
    can: "You catch AI making things up, so you can use it every day without being fooled.",
    milestone: "YOU’RE PROFICIENT",
    color: "#FF5CA8",
  },
  {
    n: 4,
    world: "Teach the robot",
    rank: "Trainer",
    can: "You know how AI learns from examples, and where its blind spots come from.",
    color: "#FFD23F",
  },
  {
    n: 5,
    world: "Make with it",
    rank: "Maker",
    can: "You make real things with AI: writing, pictures and small tools of your own.",
    milestone: "YOU’RE BUILDING",
    color: "#FF7A45",
  },
  {
    n: 6,
    world: "Build a helper",
    rank: "Builder",
    can: "You build your own AI helper that does a real job for you.",
    color: "#8B5CF6",
  },
]

export const GOAL = {
  rank: "AI Native",
  can: "You think with AI every day, without fear. You can build with it and teach it to others.",
}

export const TOTAL_LEVELS = ROAD.length * LEVELS_PER_WORLD

/** Only World 1 has levels so far; its boss is the last node. */
function worldDone(p: Progress, n: number) {
  if (n !== 1) return false
  const boss = WORLD_1.nodes[WORLD_1.nodes.length - 1]
  return (p.stars[boss.id] ?? 0) > 0
}

export function levelsDone(p: Progress) {
  return Object.values(p.stars).filter((s) => s > 0).length
}

/** Levels done in one world. */
export function worldLevelsDone(p: Progress, n: number) {
  if (n !== 1) return 0
  return WORLD_1.nodes.filter((node) => (p.stars[node.id] ?? 0) > 0).length
}

/** The world you're on now, 1 to 6, or 7 once every world is done (the goal). */
export function currentStage(p: Progress) {
  const next = ROAD.find((s) => !worldDone(p, s.n))
  return next ? next.n : ROAD.length + 1
}

/** Your rank: the rank of the world you're on, or AI Native at the end. */
export function rankOf(p: Progress) {
  const n = currentStage(p)
  return n > ROAD.length ? GOAL.rank : ROAD[n - 1].rank
}
