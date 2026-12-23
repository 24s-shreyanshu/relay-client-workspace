> These films belong to the earlier front page and are no longer shown on the site.

# WorkManaGVi — From many directions to one flow

An original 7.4-second identity film, authored as deterministic Canvas motion graphics. The creative direction takes broad cues from cinematic technology launch films: quiet dark space, optical light trails, measured pacing, and a clean brand reveal. No footage, logo, soundtrack, or claim of affiliation from another brand is used.

## Sequence

- 0–1.8 s: many continuous light filaments move independently; “Work, in a thousand directions.”
- 1.8–3.7 s: the paths draw together; “Bring it into flow.”
- 3.7–4.8 s: the paths resolve into a warm metallic W route with two connection points.
- 4.8–7.4 s: WorkManaGVi and “Your work. In flow.” settle into a readable final frame.

The browser plays a muted video automatically once per tab on the public homepage. Sound is optional and enabled only on user interaction. A persistent skip button and Escape close it. Users who request reduced motion skip automatic playback, and can explicitly choose Watch introduction in the footer. Slow or failed media loading never blocks access indefinitely. No account, cookie, workspace, Firebase project, storage key, database name, or public domain is renamed by this change; the new name is a product identity.

## Render

Requirements: Node 24, Playwright, Chromium and FFmpeg. The standard production build does not need these rendering dependencies; the final MP4s are committed assets.

```sh
# Install Playwright locally if needed, then:
npm run render:intro
python3 motion/soundtrack.py
# Add the original soundtrack to each rendered MP4:
ffmpeg -i public/workmanagvi-intro.mp4 -i work/rebrand/intro-score.wav -c:v copy -c:a aac -b:a 128k -shortest -movflags +faststart work/rebrand/intro-with-audio.mp4
```

Replace the corresponding public MP4 with the muxed result; repeat for the portrait version. Set PLAYWRIGHT_MODULE to a local module path if Playwright is installed in a separate tools directory. CHROME_PATH overrides /usr/bin/chromium.

Outputs: 1600×900 and 960×1280, H.264 yuv420p, 60 fps, 7.4 seconds, AAC stereo. The W SVG and ICO favicon use the same continuous route drawn in the film. The poster is extracted from the final brand frame.

## Homepage workflow film

The old static workstation illustration is replaced by a 12-second, four-chapter product tour (1000×820, H.264, 30 fps, no audio). It uses only synthetic sample records. Chapters demonstrate import previews, scoped mediator editing, developer approval and assigned follow-ups. The visuals are an illustrative workflow, not a recording of a real account.

Render with `npm run render:workflow` (the same Playwright and Chromium requirements apply). The interactive wrapper in public/workflow-showcase.js provides pause/play, chapter selection, viewport/background pausing, startup-intro coordination, a static reduced-motion default and a poster fallback on media failure.

## Top feature-photo strip

A compact horizontal photo strip is positioned directly below the top navigation, above the existing video hero. The ten SVG previews under public/features illustrate five features in Day and Dark themes using synthetic examples. Run `node scripts/render-feature-previews.mjs` to regenerate them. Main text is 16–20 px at desktop card size, and vector artwork stays sharp when enlarged. Earlier full-page WebP screenshots are retained as reference assets. The capture helper scripts/capture-feature-gallery.mjs uses the local test identity provider and never reads production projects. The strip uses a continuous 18-second CSS transform loop, pauses out of view, during the startup intro, on hover or keyboard focus, and stays still for reduced motion. The strip has no visible controls; its dark ink gradient changes from midnight blue in Day mode to near-black with warm borders in Dark mode.

The reel mixes five distinct image frames: 268×168, 216×256, 248×184, 232×232, and 224×280 px. Mobile scales each frame to 82%. Portrait, square, and landscape cards align at the top with captions underneath. Preview artwork matches each frame exactly, without cropping or stretching, and the loop distance is measured from the complete mixed-size group so the repeat stays seamless.
