# Seamly: v1 spec

App Store name "Seamly: Carousel Post Maker" (SKU seamly-001, bundle ID com.feynest.appfactory.carousel). The home screen shows "Seamly".

Week 1 of the app factory. The goal for the week is one paying user, so v1 is the smallest app that makes a good-looking Instagram carousel and asks for money at the right moments.

## Who it's for

Instagram creators, photographers and small businesses who want a curated, "seamless" carousel (photos that flow across slides) without opening a design tool. Reference product: Crsel, a solo-developer app with the same promise.

## Core flow

1. **First launch**: one intro screen showing a seamless carousel, then a soft paywall with a close button.
2. **Home**: a grid of templates. Each card previews every slide side by side. Pro templates carry a PRO badge.
3. **Pick a template**: free templates open the editor straight away, filled with bundled sample photos so the user sees the result before doing anything. Pro templates open the paywall first for free users.
4. **Add your photos**: the iOS photo picker, multi-select, limited to the number of photo slots in the template. No photo-library permission is needed to pick. If they pick fewer photos than slots, the photos repeat.
5. **Edit**: a swipeable preview of all slides, joined so the seamless effect is visible. Tools:
   - Tap a photo slot to replace that one photo
   - Shuffle photo order
   - Background colour (6 swatches per template)
   - Edit headline text (templates that have text)
   - Slide shape: 4:5 (default), 3:4 or 1:1
6. **Export**: renders each slide at 1080 px wide, saves them to Photos in order (slide 1 first), then offers "Open Instagram". Saving asks for add-only Photos access.

## Free vs Pro

| | Free | Pro |
| --- | --- | --- |
| Templates | 3 | All 9 |
| Watermark | Small "Seamly" mark on the last slide | None |
| Slide shapes, editing, export | Yes | Yes |

Pro is one entitlement (`pro`) sold as a subscription through the shared paywall package.

Suggested App Store prices (set in App Store Connect, not in code): **$4.99 a week** and **$29.99 a year with a 3-day free trial**. Crsel charges $5.99 a week, $9.99 a month and $59.99 a year; its reviews complain about trial billing, so the paywall states the renewal price and date plainly.

Product ids: `carousel_pro_weekly`, `carousel_pro_yearly`.

## Paywall placements

1. After the intro on first launch (soft, closable)
2. Tapping a Pro template
3. Tapping "Remove watermark" on the export sheet
4. Settings > Seamly Pro

## Out of scope for v1

Accounts are optional (sign-in lives in Settings and is off until Supabase keys are set), no saved drafts, no video, no AI, no Android release, no per-photo crop or zoom (photos fill their slot from the centre), no direct multi-image posting to Instagram (Instagram's app only accepts one image by URL, so we save to Photos and open Instagram).

## Success this week

- TestFlight build in his hands
- App Store submission with the subscription
- First paying user; we also watch paywall views, trial starts and exports
