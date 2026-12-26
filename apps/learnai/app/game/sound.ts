/**
 * Game sounds: clean bell dings made for AI Native by scripts/make-dings.mjs (sine partials and
 * a short echo, no third-party audio, no character voices). Right answers climb in pitch with
 * the combo. Sounds follow the phone's silent switch. Every call is safe before audio is ready.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio"

/* eslint-disable @typescript-eslint/no-require-imports */
const SFX = {
  tap: require("../../assets/sounds/ding_tap.wav"),
  select: require("../../assets/sounds/ding_select.wav"),
  bad: require("../../assets/sounds/ding_bad.wav"),
  tick: require("../../assets/sounds/ding_tick.wav"),
  whoosh: require("../../assets/sounds/ding_whoosh.wav"),
  pop: require("../../assets/sounds/ding_pop.wav"),
  stamp: require("../../assets/sounds/ding_stamp.wav"),
  coin: require("../../assets/sounds/ding_coin.wav"),
  fanfare: require("../../assets/sounds/ding_fanfare.wav"),
  streak: require("../../assets/sounds/ding_streak.wav"),
  sad: require("../../assets/sounds/ding_sad.wav"),
  glitch: require("../../assets/sounds/ding_glitch.wav"),
}
/** A right answer. Index = combo, so a streak climbs. */
const GOOD: number[] = [
  require("../../assets/sounds/ding_good_0.wav"),
  require("../../assets/sounds/ding_good_1.wav"),
  require("../../assets/sounds/ding_good_2.wav"),
  require("../../assets/sounds/ding_good_3.wav"),
  require("../../assets/sounds/ding_good_4.wav"),
  require("../../assets/sounds/ding_good_5.wav"),
  require("../../assets/sounds/ding_good_6.wav"),
]
/** A wooden scale, low to high: counting, writing a word, sorting a card. */
const NOTES: number[] = [
  require("../../assets/sounds/ding_note_0.wav"),
  require("../../assets/sounds/ding_note_1.wav"),
  require("../../assets/sounds/ding_note_2.wav"),
  require("../../assets/sounds/ding_note_3.wav"),
  require("../../assets/sounds/ding_note_4.wav"),
  require("../../assets/sounds/ding_note_5.wav"),
  require("../../assets/sounds/ding_note_6.wav"),
  require("../../assets/sounds/ding_note_7.wav"),
  require("../../assets/sounds/ding_note_8.wav"),
  require("../../assets/sounds/ding_note_9.wav"),
  require("../../assets/sounds/ding_note_10.wav"),
]
/* eslint-enable @typescript-eslint/no-require-imports */

export type Sfx = keyof typeof SFX
/** The older names some steps still use. */
export type Fx = "pluck" | "tick" | "tap" | "write"
const FX_MAP: Record<Fx, Sfx> = { pluck: "bad", tick: "tick", tap: "tap", write: "select" }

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
  for (const s of Object.values(SFX)) player(s)
  for (const s of GOOD) player(s)
}

export function sfx(name: Sfx) {
  play(SFX[name])
}

/** The right-answer ding. Pass the combo count: it climbs, and gets a sparkle from 2 in a row. */
export function good(combo: number) {
  play(GOOD[Math.max(0, Math.min(combo, GOOD.length - 1))])
}

/** The n-th note of the wooden scale (stays on the top note past the end). */
export function pent(n: number) {
  play(NOTES[Math.max(0, Math.min(n, NOTES.length - 1))])
}

export function fx(name: Fx) {
  sfx(FX_MAP[name])
}

/** The i-th note of a level's tune, for levels that play a tune. */
export function note(_level: number, i: number) {
  play(NOTES[((i % 8) + 8) % 8])
}

export function fanfare(_level?: number) {
  sfx("fanfare")
}

/**
 * Frees every audio player. Called just before the app restarts into an update: players that
 * are still alive when the old JavaScript runtime is torn down can crash the app (Expo's shared
 * object teardown in build 3's native code). Sounds load again on first use after this.
 */
export function releaseSounds() {
  for (const p of players.values()) {
    try {
      p.remove()
    } catch {
      // Already gone.
    }
  }
  players.clear()
  ready = false
}

/** Warms up the scale before a level starts. */
export function preloadLevel(_level?: number) {
  for (const s of NOTES) player(s)
}
