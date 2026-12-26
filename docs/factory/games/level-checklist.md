# AI Native: level checklist

What we learned building World 1 levels 1 to 3, from Shreyansh's play-tests and reviews (Dec 24 to 25). Every new level is checked against this list before it is shown to him.

## The shape of a level

- [ ] **One idea per level, one idea per screen.** Each screen does one thing: one toy, one question, one reveal.
- [ ] **Puzzle first, name last.** The player meets the mystery, plays with it, feels the answer, and only then gets the proper word on a name card ("Tokens", "A language model").
- [ ] **Open on a real person's problem.** Mo's phone guessing "cat", Mo's chatbot getting strawberry wrong. A story hook, not a definition.
- [ ] **Face the wrong idea.** Show the myth people believe ("it spies", "it's moody", "it can count letters") and let the toy break it.
- [ ] **Start card says what you'll learn and what you'll be able to do.** "You'll learn" plus "By the end, you can", and the payoff varies by level (explain to your mum, settle an argument with friends, teach a kid). Never the same line twice.
- [ ] **End with Teach it.** Someone in the cast asks for help explaining. The player builds a 3-step explanation from tiles in order; two tiles are myths; right earns a badge. This proves the "By the end, you can" promise.
- [ ] **Then Try it today**, a real thing to do on a real chatbot or phone, then Done with a sticker of something the player made and a Glitch teaser for the next level.
- [ ] **About 10 to 13 screens.** A longer level is fine if every screen plays. Don't overload one screen to save screens.

## Play, not read

- [ ] **Every answer is a move.** Tap letters, cut words, spin a wheel, drag a dial, swipe a card, type in a box. No plain text quizzes. A multiple choice is allowed only as the honest question after a reveal.
- [ ] **Toys are real.** The toy actually computes what it shows (the 10-text machine really counts, the chopper really chops your name). A player who goes off script still gets a true answer.
- [ ] **One line of words at a time.** Character lines are short (under about 14 words). Detail goes in the toy or in the answer sheet, never in a paragraph.
- [ ] **Teach like 3Blue1Brown:** show the thing moving, then say what it was.
- [ ] **Let them type something of their own** at least once a level (their name, a text, a question). The sticker at the end comes from it.

## Gamification

- [ ] **A combo**: right answers in a row climb in pitch and fill the combo bar; a streak ding at 3 and 5.
- [ ] **Stars by closeness, not right or wrong**, when a guess has a size (Guess the pieces: exact 3 stars, one off 2, else 1).
- [ ] **A boss moment** in levels that earn it: Glitch with a health bar and 3 hearts for the player. Miss three and Glitch wins a rematch; you never lose progress.
- [ ] **Mistakes come back.** A wrong quick-fire question returns once at the end ("ONE MORE TRY").
- [ ] **Badges and stickers** for proof of skill and things you made, with a stamp sound and confetti.
- [ ] **Losing feels fixable.** No lives that end the level, no timers, no paid anything. Healthy limits stay: no gems, energy or spins to buy.
- [ ] **Vary the payoff each level** (stars one level, a boss the next, a badge always).

## Talking and the cast

- [ ] **Lines hold long enough to read.** Each line stays up for its reading time (about 1.1 s plus 0.26 s a word, up to 4.2 s) before the next one replaces it. Dots show more is waiting; a tap moves on. Never two or three lines flipping past on one action.
- [ ] **A new screen drops anything still queued** from the last one.
- [ ] **Answers mid-screen, main button pinned at the bottom.** Every screen fits a 375 by 667 phone with the button pinned, or scrolls only a little with the button still pinned.
- [ ] **The cast keeps its roles.** Professor Bramble guides and explains. Coach Tusk runs drills and game shows (quick fire, guess rounds). Glitch the fox tricks you and is the boss. Mo is the kid with the real-life problem. Each line uses a mood that fits (ask, happy, oops, stern, smug, wow, think).
- [ ] **Stern stare from the teachers on a wrong answer**, never a mean line. Wrong-answer lines say what to try next.
- [ ] **Dings, not babble.** No character voices for now: mouths move silently and clean bell sounds mark taps, picks, right, wrong, stars, streaks, name cards and level done.
- [ ] **Every tap answers in about 100 ms** with a sound and a motion; right, wrong and near-miss look different; praise words rotate.

## Craft

- [ ] **Art is ours.** Duolingo is studied for technique only; no copied characters, art or sounds.
- [ ] **Relate the question to the answer.** Every exchange makes sense as a real conversation (Level 1's opener was fixed because the reply didn't fit the question).
- [ ] **Reduce motion is respected**, and every control has an accessibility label.
- [ ] **Play it through end to end** on a phone-size screen before showing it, including the wrong paths.

## Talking, one line at a time (Dec 25 evening, from his review)
31. One speaker, one line at a time, all in the header. No second speech bubble in the play area; other characters act, they don't speak there.
32. No timers on lines. A line that follows an unread line waits until the player taps the bubble or NEXT, or acts in the play area. While it waits, the play area dims and the main button becomes NEXT.
33. At most 2 story lines before the toy is live. Mid-move lines only as a direct reaction to that move. Idle nudges skip the wait.
34. Every toy screen shows its task on the disabled main button, verb first, under ~38 characters.
35. Keep a way back: the arrow by the speaker shows earlier lines.
