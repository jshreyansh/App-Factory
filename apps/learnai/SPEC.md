# Learn-AI game: v1 spec (draft for the owner to steer)

Working name: **AI Path** (not checked on the App Store yet; slug `learnai`, bundle `com.feynest.appfactory.learnai`). First game of the factory's games track, picked by the owner on Dec 24 from the "Game design playbook" shortlist.

## Who it's for

Adults who want to get good at using AI tools for work and life, mostly non-technical: office workers, students, small business owners. They know ChatGPT exists, use it a little, and feel behind. Demand signals: Coursera GenAI enrollments 5.4M in a year (nearly double), Coursiv about 1.4M Android installs (AppGoblin estimate).

The promise: **"Get good at AI in 5 minutes a day."** The game teaches skills, not trivia: writing prompts that work, spotting wrong answers, picking the right tool, giving AI the right context, checking its work.

## Design, from the playbook

- **First minute:** no sign-up, no tutorial screens. Screen one is a challenge. First correct answer and XP within about 20 seconds; first lesson done in about 2 minutes.
- **Core loop (under 30 s):** one challenge card, answer, instant feedback with a one-line why, next.
- **Progression loop:** a lesson is 6 to 8 challenges. Lessons sit on a path of units; finishing one opens the next node. Stat cards at the end (XP, accuracy, time).
- **Meta loop:** daily streak with up to 2 streak freezes (slack), a daily goal, a shareable "AI level" card, unlockable units. Leagues come later, once there are enough players.
- **Feel:** haptic and motion on every tap, varied praise, green/red/amber for right/wrong/close, combo counter that turns the progress bar gold.
- **Mistakes come back** later in the same lesson, then in a review lesson.
- **Losing feels fixable:** no hearts. A wrong answer shows the right one and the reason; the item returns.

## Challenge types (v1)

1. **Better prompt:** two prompts for the same goal; pick the one that gets the better answer, then see both answers side by side.
2. **Spot the mistake:** an AI answer with one wrong claim; tap the wrong sentence.
3. **Fix the prompt:** a weak prompt; tap tiles to add what's missing (role, context, format, example, limits). Judged by which tiles are needed.
4. **Right tool:** a task; pick the best kind of tool (chat, image, search, spreadsheet, none).
5. **Order the steps:** arrange the steps of a workflow (for example "summarise a long PDF and check it").
6. **True or myth:** quick swipe facts about how AI works ("It remembers every chat forever").
7. **Write it yourself (AI judge, later):** free-text prompt scored by an AI against a rubric. Needs a paid AI API, so it is off until the owner says yes.

## Content (v1)

All content is data (`app/content/*.json`), so new lessons ship as over-the-air updates, like motion-cards' templates.

- Unit 1, Prompting basics (free): 5 lessons.
- Unit 2, Spot AI mistakes (free): 4 lessons.
- Unit 3, AI at work: email, summaries, meetings (Pro).
- Unit 4, Images and video (Pro).
- Unit 5, Agents and automations (Pro).

v1 builds units 1 and 2 fully (about 60 challenges) and outlines 3 to 5.

## Free vs Pro (proposal, owner sets prices)

- Free: units 1 and 2, streak, daily goal, share card.
- Pro: every unit, review lessons of all your mistakes, AI judge (when on), streak repair.
- The paywall shows after the first unit's last lesson (the moment of value) and on tapping a Pro unit. Prices are not set in code.

## Stack

The factory's Expo template, not a game engine: this game is cards, taps and animation, which Reanimated and haptics handle well, and it reuses sign-in, paywall, telemetry and updates as they are. A real-time action game would still go to another engine.

## Owner decisions

- Name and price.
- Whether to turn on the AI judge (a paid AI API per answer; would run through a Supabase edge function so the key never ships in the app).
