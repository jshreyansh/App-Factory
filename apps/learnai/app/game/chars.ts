/**
 * Still pictures of the cast for places that don't move (map, road, profile, old steps).
 * The art lives in cast/cast.ts. "nova" is the old name for the guide and now draws
 * Professor Bramble, so older screens keep working.
 */
import { castSvg, type Mood as CastMood, type Who as CastWho } from "./cast/cast"

export type Who = CastWho | "nova"
export type Mood = CastMood

export function charSvg(who: Who, mood: Mood = "idle"): string {
  return castSvg(who === "nova" ? "bramble" : who, mood)
}
