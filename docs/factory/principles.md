# Growth principles: picking, building, pricing, launching

Added 2026-12-22. Read this before you write an app's `SPEC.md`, and again before launch. These are rules for every app the factory makes, from any agent.

**Where they come from.** Matt Neves (@agenticmatt on Instagram, YouTube and X) makes short videos on how consumer apps grow, and runs two live apps of his own (Prospect Ping and OpenAd). His reels and YouTube feed could not be read by an agent (the sites block it), so these come from the written versions of his playbooks on his site, agenticmatt.co/guides. Each rule is tagged with its guide:

| Tag | Guide |
| --- | --- |
| [channels] | App marketing channels, ranked for a new app with no budget |
| [leak] | Growth is not marketing |
| [borrow] | How to grow your app with no budget |
| [reddit] | How to get app users from Reddit without getting banned |
| [first-users] | Find your first users with AI |
| [unexpected] | Find the users you never built for |
| [referral] | Pick the referral program that fits your app |
| [screens] | Make App Store screenshots with AI, straight from the Simulator |
| [legal] | The app legal checklist, with an AI audit prompt |
| [ai-seo] | Get your app recommended by AI |
| [dashboard] | Build a self-learning content dashboard with AI |
| [projects page] | His Projects page, on his own apps |

Not used: his guides on PHP server bugs and on personal AI agent jobs, which don't bear on making apps. Figures below are his, quoted from public sources he names; treat vendor numbers as rough.

Where a rule matches something the factory already does, it says so, so you don't build it twice.

## 1. Before you pick or build

1. **Pass the "would anyone be upset if it vanished?" test first.** If not, no funnel work or marketing will save it; the problem is the app. [leak]
2. **Name the aha moment in `SPEC.md`.** One sentence: the moment the app proves its value (Fotodrop: the first carousel exported; MirrorStep: the first scored take). Everything below hangs off it. [leak]
3. **Track it from day one.** Every app sends a PostHog event for the aha moment, named `aha_<what>` (for example `aha_export_done`), plus the events for the five steps in section 5. Telemetry is already wired (playbook step 2); this adds the one event that matters most. [leak]
4. **Know where users already talk about the problem before you build.** Write down two or three real places (a subreddit, a Discord, a forum, a creator) in `SPEC.md`, with a quote from someone there describing the problem. No place found is a warning about the idea, not a reason to skip the step. [first-users] [borrow]
5. **Save their words.** The exact phrases people use for the problem go in `SPEC.md` and later into the App Store subtitle, screenshots and posts. [first-users] [referral]

## 2. Build the growth into the app

6. **Make the result itself worth sharing.** A score, a before-and-after, a recap, a finished carousel. Wordle's spoiler-free grid took it from 90 players to 300,000+ in two months. An "invite friends" button is not a reason to share. Already ours: Fotodrop exports, the 2026 recap, MirrorStep's coloured-skeleton exports and the `@app-factory/motion-cards` share videos. Keep doing it for every app. [channels] [borrow]
7. **Put the share ask at the moment of peak value**, right after the aha moment, never on a settings screen or at install. The same moment is where the paywall asks, so design the two together: share first for free users who just got the result, paywall when they try to save or export the paid thing. This matches our "paywall at the moment of value" decision. [channels] [referral]
8. **Sign shared output quietly.** A small app name on exported images and videos does what Hotmail's footer did. Keep it removable with Pro if the app sells Pro. [borrow]
9. **Referral programs only when they fit.** Most of our weekly apps shouldn't have one at launch. When one fits, pick the reward in this order and stop at the first yes [referral]:
   - Not launched yet: a real place in line (never fake scarcity).
   - Users see themselves as a kind of person through the app (fitness, learning, dance): insider rewards like a hidden feature or early access.
   - Otherwise: a ladder made from our own product (Pro days, credits). Never a discount: "nobody shares an app to save 10%".
   - First rung at 3 to 5 friends, progress shown on screen, and the reward must be affordable at 1,000 referrals.
   - Track with a short code the new user enters at sign-up, stored against `profiles`, since the App Store doesn't say who invited whom.
   - Skip it for one-time-unlock apps with nothing to give away.
10. **Ask for a rating at a good moment**, after the aha moment, never on first launch. iOS shows the system prompt at most three times a year per user, so don't waste it. [channels]

## 3. Pricing and paywalls

11. **Fix the funnel before buying ads.** RevenueCat's 2026 data across 115,000 apps: median revenue about $0.34 per install in the first 60 days, and about $72 a month a year after launch. Paid ads only after a channel and a funnel already work; Meta needs about 50 results a week per ad set to leave its learning phase. Ads cost money, so they're the owner's call anyway. [channels]
12. **Show price, trial, renewal and how to cancel before purchase**, and make cancelling work. Our paywall and store descriptions carry Apple's subscription terms; check every new paywall still does. [legal]
13. **Ad-funded apps work when the ad is part of the flow.** Matt's OpenAd is free and asks people to watch an ad to unlock a blocked app. Relevant to app 3 (ad revenue). One example, not proof. [projects page]

## 4. The listing and screenshots

14. **Frame 1 sells the main reason to download.** Not a logo, not a welcome screen. [screens]
15. **5 or 6 frames in the order of a sales pitch, one benefit each, strongest first.** Headlines six words or fewer, with at most one short supporting line. [screens]
16. **No prices, no "free" and no pricing words in screenshot headlines.** Put "free" in the description if it matters (MirrorStep). [screens]
17. **Every frame shows the app in use, from the version you submit.** Never redraw or retype the app's UI; place real captures in the frame. Our web-build captures through Puppeteer (gotchas.md) are real renders of the app code, so they count. For native-only screens (SwiftUI pickers, StoreKit, camera) use a capture from TestFlight on the owner's phone, not a recreation. [screens]
18. **One background, one type style, one accent colour across the set**, in the app's own colours and fonts. Keep the render script in the repo, as MirrorStep's `make_screenshots.py` does. [screens]
19. **Judge frames 1 to 3 at search-result size.** Make a side-by-side preview at that size and a contact sheet of the set for the owner before he uploads. If a headline is hard to read small, make it shorter and bigger. [screens]
20. **Name and subtitle are 30 characters each, keywords 100; don't repeat a word across them.** Aim for smaller, less crowded search terms. Promotional text doesn't affect ranking. Already in the playbook (step 10). [channels]
21. **Check what AI assistants recommend.** After launch, ask ChatGPT, Claude, Grok and Perplexity for "the best app for <the user's exact query>" without naming ours, then name ours and ask why it didn't come up and what would change that. Rerun a few weeks later. Ratings, reviews and Reddit threads are what they draw on. [ai-seo]

## 5. Launch and the week after

22. **Pick one main channel per app and work it daily for the launch week.** Cross-posting the same video to Instagram, YouTube, X and LinkedIn through Feynest is cheap and fine, but one channel gets the daily effort. Use his table [channels]:
    - Users who like the app: a share reason at the peak moment.
    - An app you can show in 10 seconds: short-form video, one format daily.
    - A community that discusses the problem: one subreddit, helpful answers.
    - A list of 50 people with the problem: one personal message at a time.
    - People already searching the category: one afternoon on name, subtitle and first screenshot.
23. **Short-form video: problem first, then the app solving it.** Hook in the first 3 seconds, vertical, full screen, no watermark, under 3 minutes. Screen recordings and photo carousels with text both count. Sends matter more than likes for reaching non-followers on Instagram. Volume matters: accounts posting 20 to 39 TikToks a month hit a 100k-view video far more often than those posting 1 to 4. [channels]
24. **Let the content system learn from our own numbers, not rules of thumb.** For the Feynest content workdesk: pull each post's views, saves, shares and watch time, compare it with the account's own median after about two days, write one "try next" line, keep a "what works" document of rules tied to numbers, and never reuse the last five hooks. Drafts leave `[FILL: ...]` where a fact is missing instead of inventing one. [dashboard]
25. **Borrow attention before buying it.** Give free Pro to about 10 small creators whose followers match the users; 5,000 engaged on-topic followers beat a million unrelated ones. Paying creators means disclosing it in the video, and that's the owner's money and call. [borrow] [channels]
26. **Reddit and forums: help first, say you built it, one community at a time.** Read the rules and sidebar, spend about two weeks commenting helpfully before posting, ask for testers and feedback rather than downloads, one screenshot of the main job, offer free Pro to testers, reply to every comment. Never paste the same comment in many places, never pose as a neutral user, never use link shorteners. One link only, to our own page that lists the store links. A new account posting one app five times in a week across four subreddits got suspended. These posts and messages go out in the owner's name, so agents draft them and he sends. [reddit] [first-users]
27. **Personal outreach: 50 named people, not 5,000.** Open with their problem in their words, ask a question before asking for a download, follow up once, then stop. Instagram allows one text-only message to a non-follower until they accept; X bans identical DMs. Drafts only; the owner sends. [channels] [reddit]
28. **Directories last.** Product Hunt featured under 4% of launches in 2026; an afternoon on three free directories at most, AlternativeTo first for consumer apps, never paid listings. [channels]
29. **Run each launch as a 7-day test with numbers set in advance.** Before posting, write in the app's status file the numbers that mean real interest and the numbers that mean none (for example installs, aha rate, first paying user). Read them on day 7 and say keep, fix or drop. Poparazzi hit No. 1 on the App Store and shut down two years later: spikes without retention don't count. [unexpected] [channels]
30. **Find the biggest leak, then fix only that.** Write one rough number per step in `docs/factory/apps/<slug>.md`: find (downloads), aha (share who hit the aha event), come back (active a week later), share (how many shared), pay (share who paid). Fix the step with the biggest drop, one change at a time. Raising the aha rate from 20% to 40% does what doubling marketing does, and keeps working. [leak]
31. **Look for users we didn't build for.** Read 5-star reviews and support mail for unplanned uses, and competitors' 1-star reviews from people outside their market. Test a new group with a headline in their words, posted in one place, for 7 days, without changing the app. [unexpected]

## 6. Rules that keep us out of trouble

32. **No fake reviews, bought followers or invented testimonials, ever.** Disclose any reward given for a review. [legal]
33. **Claims describe what the app does today**, tested, never the roadmap. Especially AI claims ("judges your dance like a coach"). [legal]
34. **The privacy policy, the App Privacy answers and the SDK list must agree.** Already a playbook rule (step 10.3, step 11); re-check them whenever an SDK is added. [legal]
35. **Body, face and voice data stay on the device unless the owner decides otherwise.** MirrorStep's pose detection runs on device; keep it that way. Face scans or voiceprints that leave the phone need written consent and a deletion policy, and Illinois, Texas and Washington have their own laws. [legal]
36. **Kids apps need COPPA work before the build starts.** The queue has kids learning and parenting apps; if an app serves under-13s, plan verifiable parental consent and check every SDK, or keep it for parents only. [legal]
37. **Marketing email and texts need consent and a working opt-out.** A sign-in email or phone number is not consent to market. [legal]
38. **Before launch, run a read-only audit of the app's code** for these risks plus account deletion, secrets in client code and Supabase row-level security. It produces a to-do list, not a verdict, and fixes go on a branch. Anything legal goes to the owner. [legal]

## Where this changes how the factory works

- **The aha event and the five numbers are new.** Up to now each app tracked a few events and the weekly win was the first paying user. The first paying user stays the weekly win; the aha rate is the number that tells us why it did or didn't happen. Added to the playbook and the app status outline.
- **One main channel per launch instead of four equal ones.** The factory's goal lists Instagram, YouTube, X and LinkedIn. Cross-posting stays, because Feynest makes it nearly free, but the daily effort goes to one channel per app, picked in `SPEC.md`. LinkedIn suits apps for working people more than consumer apps.
- **Screenshots: no "free" or price in headlines, and frames 1 to 3 checked at search size.** Our screenshots were made from the web build; that stays, since the captures are real renders, with phone captures for native-only screens.
- **A 7-day keep, fix or drop call after each launch.** Shipping weekly means each app gets a short window. Writing the thresholds down first keeps the call honest.
