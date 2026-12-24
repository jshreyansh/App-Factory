/**
 * Game sounds: short tones made for AI Native (assets/sounds, generated, no third-party audio).
 * Each right move plays the next note of the level's scale, so a level plays a little tune.
 * Sounds follow the phone's silent switch. Every call is safe to make before audio is ready.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio"

/* eslint-disable @typescript-eslint/no-require-imports */
const NOTES: Record<number, number[]> = {
  1: [
    require("../../assets/sounds/note_1_0.wav"),
    require("../../assets/sounds/note_1_1.wav"),
    require("../../assets/sounds/note_1_2.wav"),
    require("../../assets/sounds/note_1_3.wav"),
    require("../../assets/sounds/note_1_4.wav"),
    require("../../assets/sounds/note_1_5.wav"),
    require("../../assets/sounds/note_1_6.wav"),
    require("../../assets/sounds/note_1_7.wav"),
  ],
  2: [
    require("../../assets/sounds/note_2_0.wav"),
    require("../../assets/sounds/note_2_1.wav"),
    require("../../assets/sounds/note_2_2.wav"),
    require("../../assets/sounds/note_2_3.wav"),
    require("../../assets/sounds/note_2_4.wav"),
    require("../../assets/sounds/note_2_5.wav"),
    require("../../assets/sounds/note_2_6.wav"),
    require("../../assets/sounds/note_2_7.wav"),
  ],
  3: [
    require("../../assets/sounds/note_3_0.wav"),
    require("../../assets/sounds/note_3_1.wav"),
    require("../../assets/sounds/note_3_2.wav"),
    require("../../assets/sounds/note_3_3.wav"),
    require("../../assets/sounds/note_3_4.wav"),
    require("../../assets/sounds/note_3_5.wav"),
    require("../../assets/sounds/note_3_6.wav"),
    require("../../assets/sounds/note_3_7.wav"),
  ],
}
const FANFARE: Record<number, number> = {
  1: require("../../assets/sounds/fanfare_1.wav"),
  2: require("../../assets/sounds/fanfare_2.wav"),
  3: require("../../assets/sounds/fanfare_3.wav"),
}
const FX = {
  pluck: require("../../assets/sounds/pluck.wav"),
  tick: require("../../assets/sounds/tick.wav"),
  tap: require("../../assets/sounds/tap.wav"),
  write: require("../../assets/sounds/write.wav"),
}
/* eslint-enable @typescript-eslint/no-require-imports */

export type Fx = keyof typeof FX

const players = new Map<number, AudioPlayer>()
let ready = false

function player(source: number): AudioPlayer | null {
  try {
    let p = players.get(source)
    if (!p) {
      p = createAudioPlayer(source)
      players.set(source, p)
    }
    return p
  } catch {
    return null
  }
}

function play(source: number | undefined) {
  if (source == null) return
  const p = player(source)
  if (!p) return
  try {
    p.seekTo(0)
    p.play()
  } catch {
    // A sound that can't play is never worth an error.
  }
}

/** Call once at launch. Loads the common sounds so the first tap isn't silent. */
export function initSound() {
  if (ready) return
  ready = true
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" }).catch(() => {})
  for (const s of Object.values(FX)) player(s)
  for (const s of NOTES[1]) player(s)
}

export function fx(name: Fx) {
  play(FX[name])
}

/** The i-th note of a level's scale (wraps around). */
export function note(level: number, i: number) {
  const scale = NOTES[level] ?? NOTES[1]
  play(scale[((i % scale.length) + scale.length) % scale.length])
}

export function fanfare(level: number) {
  play(FANFARE[level] ?? FANFARE[1])
}

/** Warms up a level's notes before it starts. */
export function preloadLevel(level: number) {
  for (const s of NOTES[level] ?? []) player(s)
  const f = FANFARE[level]
  if (f != null) player(f)
}
