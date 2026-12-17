# Fotodrop: v1 spec

App Store name "Fotodrop: Collage & Carousel" (the owner's pick on Dec 17; the name is Fotodrop because another App Store app already uses Fotodump; the SKU stays seamly-001 and the bundle ID stays com.feynest.appfactory.carousel). The home screen shows "Fotodrop". The Expo slug and the link scheme stay `carousel`, because the EAS project and the Supabase sign-in redirect (carousel://**) use them.

Week 1 of the app factory. The goal for the week is one paying user, so v1 is the smallest app that makes a good-looking Instagram carousel and asks for money at the right moments.

## Who it's for

Instagram creators, photographers and small businesses who want a curated, "seamless" carousel (photos that flow across slides) without opening a design tool. Reference product: Crsel, a solo-developer app with the same promise.

## Core flow

1. **First launch**: one intro screen showing a seamless carousel, then a soft paywall with a close button.
2. **Home**: a "Your 2026 recap" card on top, then a list of 19 templates. Each card previews every slide side by side. Pro templates carry a PRO badge. The recap card opens the photo picker straight away (up to 14 photos: a cover, one a month and a closing photo).
3. **Pick a template**: free templates open the editor straight away, filled with bundled sample photos so the user sees the result before doing anything. Pro templates open the paywall first for free users.
4. **Add your photos**: the iOS photo picker, multi-select, limited to the number of photo slots in the template. No photo-library permission is needed to pick. If they pick fewer photos than slots, the photos repeat.
5. **Edit**: a swipeable preview of all slides, joined so the seamless effect is visible. Tools:
   - Tap a photo slot to replace that one photo
   - Shuffle photo order
   - Background colour (6 swatches per template)
   - Edit headline text (templates that have text)
   - Stickers: 11 drawn stickers (bow, heart, star, tape and more). Tap to add to the slide in view, drag anywhere (even across slides), make bigger or smaller, turn, remove
   - Photo frames for any template: original, border, polaroid, rounded
   - Layout: slide count from the template's own up to 10 (extra slides repeat the layout with more photos), and slide shape 4:5 (default), 3:4 or 1:1
6. **Export**: renders each slide at 1080 px wide, saves them to Photos in order (slide 1 first), then offers "Open Instagram" and "Share to your story". Saving asks for add-only Photos access. The story is a 1080 by 1920 image (slide 1 large, slide 2 peeking in, "new post") shared through the share sheet, where Instagram offers Stories.

## Added for build 7 (Fotodrop)

- **Photo dump**: Home's first tile picks up to 60 photos at once and shows every way to post them: clean grid, seamless panorama, torn paper, film prints and editorial. Each way shows its slides, the slide count and any photos left over. Home's second tile goes straight to the grid.
- **Collages**: a clean grid with 1 to 6 photos per slide and a layout picker per slide, plus spacing, padding, corners and a background colour. Leftover photos can become extra slides.
- **Looks**: 15 photo filters in four groups (Everyday, Film, Mono, Mood) with a strength slider, made of colour layers, grain, vignette and light leaks drawn on the device.
- **Text**: 17 Google fonts in five groups, 10 colours, size and alignment, and text boxes that can be added and dragged anywhere.
- **Photos**: hold one photo, then tap another to swap them, in the slides or in the photo strip.
- **Undo and redo** for every change, with quick changes such as slider drags joined into one step.
- **Stickers**: 20, adding cherries, a daisy, a butterfly, a strawberry, a disco ball, a moon and the word stickers "xoxo", "good times" and "lately".
- **New year** template (Pro) for the coming year.
- Pro covers the torn paper and editorial styles, some looks and some fonts. Free users can try any of them; saving asks for Pro.

## Free vs Pro

| | Free | Pro |
| --- | --- | --- |
| Templates | 6, plus the 2026 recap | All 20 |
| Stickers, frames, up to 10 slides, story share | Yes | Yes |
| Watermark | Small "Fotodrop" mark on the last slide | None |
| Slide shapes, editing, export | Yes | Yes |

Pro is one entitlement (`pro`) sold as a subscription through the shared paywall package.

Suggested App Store prices (set in App Store Connect, not in code): **$4.99 a week** and **$29.99 a year with a 3-day free trial**. Crsel charges $5.99 a week, $9.99 a month and $59.99 a year; its reviews complain about trial billing, so the paywall states the renewal price and date plainly.

Product ids: `carousel_pro_weekly`, `carousel_pro_yearly`.

## Paywall placements

1. After the intro on first launch (soft, closable)
2. Tapping a Pro template
3. Tapping "Remove watermark" on the export sheet
4. Settings > Fotodrop Pro

## Out of scope for v1

Accounts are optional (sign-in lives in Settings and is off until Supabase keys are set), no saved drafts, no video, no AI, no Android release, no per-photo crop or zoom (photos fill their slot from the centre), no direct multi-image posting to Instagram (Instagram's app only accepts one image by URL, so we save to Photos and open Instagram), no one-tap Stories share (that needs a Meta developer app id; the share sheet works without one).

## Success this week

- TestFlight build in his hands
- App Store submission with the subscription
- First paying user; we also watch paywall views, trial starts and exports

## Build log

- 1.0.0 (5): launched unstyled and closed within a second on iPhone. Metro resolved Uniwind's web build into the iPhone bundle, so styles were missing and theme colours came back empty, which the animation library rejects on the UI thread.
- 1.0.0 (6): Metro no longer uses the browser condition on native, and a plain error screen wraps the whole app so a JS error shows "Something went wrong" instead of closing it.
