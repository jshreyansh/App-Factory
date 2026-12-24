# AI Native: spec (v2, play it, don't read it)

Name **AI Native** (his pick Dec 24), tagline "Become AI native". Suggested App Store name "AI Native: Learn AI" with subtitle "Become AI native, by playing"; only App Store Connect confirms the name is free (slug `learnai`, bundle
`com.feynest.appfactory.learnai`). The factory's first game, picked by the owner on 2026-12-24.
This replaces the v1 quiz draft after the owner's review: too much text, too quiz-like.

## Who it's for

People aged 13 and over who are curious about AI or a little scared of it. They don't want a
course. They want to see how it really works, by playing.

## How it teaches

Like 3Blue1Brown or Veritasium: a puzzle first, the name last.

- Each level is **one toy** you play with: be the autocomplete, turn a creativity dial, chop a
  word into tokens.
- A level has four beats: **Wonder** (a question you can't quite answer), **Play** (the toy),
  **Challenges** (moves with the toy, each graded), **Name it** (the real term, plus "Try it today"
  on a real chatbot).
- One short line of words at a time, from Nova. Every answer is a move, not a paragraph to read.
- Face the wrong idea head on ("Did the machine understand cats?").

## Structure

6 worlds of 5 levels plus a Glitch boss each.

1. Inside the machine (how a language model works) — free
2. Talk to it well — free
3. Glitch's tricks (when AI is wrong) — free
4. Teach the robot
5. Make with it
6. Build a helper

About 12 toys get reused across worlds (bars, dial, chopper, sorter, and so on).

## First release (TestFlight)

- Path map with World 1, levels 1 to 3 playable: **Be the autocomplete**, **The creativity dial**,
  **It sees pieces**. Levels 4, 5 and the boss show as coming soon and arrive by OTA update.
- Feel: every tap has sound and motion; each right answer plays the next note of the level's scale,
  and the done screen plays your tune back. Haptics on picks, misses, the dial and the finish.
- A missed step comes back once at the end of the level. Stars: 3 with no misses, 2 with up to two,
  else 1. +10 sparks per right answer. Day streak.
- No sign-in, no paywall, no hearts, no timers. Progress stays on the phone.
- Crash reports and analytics on the factory's shared Sentry and PostHog (`app=learnai`).

## Open (owner)

App Store name, prices and what is free, a paid AI judge for free-text answers, worlds 2 to 6.
