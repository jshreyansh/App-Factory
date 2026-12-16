import type { IconName } from "@app-factory/ui"

import type { Template } from "./templates"

export type Vibe = "travel" | "fashion" | "food" | "everyday" | "creator" | "art"

/** The onboarding question: what do you post about? Each answer brings some templates first. */
export const VIBES: {
  id: Vibe
  icon: IconName
  title: string
  description: string
  picks: string[]
}[] = [
  {
    id: "travel",
    icon: "plane",
    title: "Travel",
    description: "Trips, views, city walks",
    picks: ["panorama", "film", "arches", "polaroid"],
  },
  {
    id: "fashion",
    icon: "sparkles",
    title: "Fashion and beauty",
    description: "Outfits, looks, GRWM",
    picks: ["editorial", "arches", "moodboard", "bigtype"],
  },
  {
    id: "food",
    icon: "coffee",
    title: "Food and cafés",
    description: "Brunch, recipes, finds",
    picks: ["polaroid", "grid", "scrapbook", "film"],
  },
  {
    id: "everyday",
    icon: "leaf",
    title: "Everyday life",
    description: "Photo dumps, friends, moments",
    picks: ["polaroid", "scrapbook", "panorama", "moodboard"],
  },
  {
    id: "creator",
    icon: "briefcase",
    title: "Creator or business",
    description: "Tips, launches, products",
    picks: ["bigtype", "editorial", "grid", "moodboard"],
  },
  {
    id: "art",
    icon: "camera",
    title: "Art and photography",
    description: "Series, film, portfolios",
    picks: ["film", "arches", "panorama", "editorial"],
  },
]

/** Puts the templates that suit a vibe first, keeping the rest in their usual order. */
export function orderForVibe<T extends Pick<Template, "id">>(
  templates: T[],
  vibe: Vibe | null,
): T[] {
  const picks = VIBES.find((v) => v.id === vibe)?.picks ?? []
  const rank = (t: T) => {
    const i = picks.indexOf(t.id)
    return i === -1 ? picks.length : i
  }
  return templates
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map(({ t }) => t)
}
