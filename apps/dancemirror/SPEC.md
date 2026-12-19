# Dance Mirror: v1 spec

App Store name: **Dance Mirror** (verify availability on India & US App Store before listing; subtitle/descriptive name can be added after a colon, up to 30 characters). Bundle id: `com.feynest.appfactory.dancemirror`. Slug and URL scheme: `dancemirror`.

Week 2 of the app factory. An offline-only dance practice mirror built as the clean, zero-backend evolution of the owner's iDance app. Everything—beat detection, step splitting, mirror playback, slow-mo, named A–B loops, camera recording, and side-by-side review—runs entirely on the phone.

## Who it's for

Dancers and learners who save choreography clips from Instagram, TikTok, or YouTube to their camera roll and want a fast, private studio mirror on their phone—no sign-up wall, no cloud uploads, no subscription.

## Core flow

1. **Intro (first launch)**: one crisp screen explaining mirror/slow-mo/named loops, automatic 8-beat steps, and side-by-side front camera recording, with "Get started" leading straight to Home.
2. **Home**: pick any video from Photos (using the iOS system picker, no photo-library permission needed) or try the bundled 32-second 120 BPM sample clip. Lists saved on-device sessions with duration, step count, BPM, saved loops, and take count.
3. **Practice**:
   - **On-device beat detection & 8-beat steps**: decodes the video's audio track to mono Float32 PCM on-device via the local Expo module `modules/audio-pcm` (AVFoundation `AVAssetReader` on iOS, Web Audio API on web), runs spectral-flux onset detection + autocorrelation tempo + dynamic-programming beat tracking (`app/dance/beats.ts`), and automatically splits the video into steps every 8 beats. Users can switch between 4/8 beats, shift the first beat (`◀`/`▶`), halve/double tempo (`½×`/`2×`), and toggle beat marks on the timeline.
   - **Fast manual step marking**: when a video has no audio or no steady beat (or anytime the user wants custom counts), an inline "＋ Mark step" action drops a step boundary at the playhead in one tap. Drag yellow boundaries on the timeline to adjust, tap a boundary to delete. Tap step numbers to loop one step or a contiguous range of steps.
   - **Mirror with L/R labels**: horizontally flips the reference video with bold `L` / `R` mirror guides.
   - **Slow-mo with pitch preservation**: `0.25×`, `0.5×`, `0.75×`, and `1×`.
   - **Trim & A–B loop & saved named loops**: drag blue trim handles to trim intro/outro (with Reset trim); set A and B points (or drag A/B handles on the timeline) to loop any move; save the current A–B loop or step range with a preset (`Intro`, `Chorus`, `Drop`, `Hook`, `Bridge`) or custom name; tap saved loop chips anytime to jump straight back to that section.
   - **Front camera beside reference**: Stacked, Side by side (auto in landscape), Small you (PiP), Ghost overlay, or Camera off.
   - **Record take**: configurable `3s` / `5s` / `10s` countdown with large room-readable overlay, mic off (`mute` on `CameraView`, `microphonePermission: false`), and automatic stop at the end of the active segment (driven by reference playback time + wall-clock safety net).
4. **Review**: plays the recorded take next to the reference video (stacked or side by side), looped together and synchronized even for slow-mo takes (defaulting review speed to the take's recorded speed so the dancer plays at natural `1×`, and scaling playback rate and drift correction for other review speeds). Supports Mirror with `L`/`R` labels, switching between takes, deleting takes, one-tap **Retake** (returning straight to the same segment), and **Save to Photos**.
5. **Settings**: one-time unlock card / status, Restore purchase, default recording countdown (`3s`/`5s`/`10s`), View intro again, optional Supabase sign-in + delete account, on-device privacy note, Terms & Privacy links, version/update/telemetry status.

## Free vs Pro (one-time unlock)

| | Free | Pro (one-time) |
| --- | --- | --- |
| Mirror, L/R labels, slow-mo (0.25×–1×) | Yes | Yes |
| On-device BPM detection & 8-beat / manual steps | Yes | Yes |
| Trim, A–B loops, saved named loops | Yes | Yes |
| Front-camera recording & side-by-side review | Yes | Yes |
| Saved sessions on device | 1 session (can replace oldest) | Unlimited |
| Save recorded takes to Photos | Locked | Yes |

- **Paywall mode**: `one_time` (non-subscription)
- **Entitlement**: `pro`
- **Proposed App Store product id (non-consumable)**: `dancemirror_pro_lifetime`
- **RevenueCat package**: `$rc_lifetime` in the current offering

## Out of scope for v1

No backend or server calls (no server BPM, no server pose/scoring, no remote video URL import, no cloud video export). Android audio decoding returns `hasAudio: false` cleanly so Android falls back to manual step marking; iOS is the launch platform.
