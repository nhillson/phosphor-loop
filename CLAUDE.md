# Phosphor Loop: notes for Claude

The site is `index.html` (plus `phone.html`, `qrcode.js`, `sw.js`, icons, `nature/`, `presets.json`), served by
GitHub Pages from `main` at https://nhillson.github.io/phosphor-loop/. Pushing to `main` puts it live for everyone in
about a minute and rebuilds the Android app (see `.github/workflows/android.yml`). Changes to `tests/` or this
file don't rebuild the app.

## Testing: Nick's standing rules

1. **Wait by frames, never by seconds.** Every wait in a test (scripts, browser checks, pictures) is "until
   the app has drawn N frames". A time limit is only a ceiling for when the page has stopped drawing, never
   a pause. No `sleep 14` to let a picture build.
2. **Safety check before every push:** `python3 tests/check.py` (about 35 s). It loads the page at low
   resolution, waits by frames, fails on any page error, an on-screen error message or a black picture, and
   presses Surprise, Autopilot, Neutral, the loop tabs and Clear. Never push when it fails. A broken shader
   fails it in about 20 s and names the line.
   It also fails any graphics program that reads more than 16 pictures (textures): Chrome and Edge on Windows
   allow only 16, and such a program won't start there at all, though this workspace's software graphics allow 32.
3. **New or changed effects:** add `--shot "Recipe name"` (optionally `"Recipe|slider=value|..."`) for each
   one, at the default 120 frames. One picture each is enough; Nick judges the look himself.
4. **Use Nick's computer for visual checks whenever it's linked** (the `mcp__remote-devices__Claude_Browser__*`
   tools, the Claude app's built-in browser, nhillson.github.io is allowed). It has real graphics
   (Intel Iris Xe, 24–30 frames a second in that panel) so it shows the true look. Run the text of
   `tests/laptop-check.js` with the javascript tool after setting `FRAMES` and `RECIPE`, then take a screenshot
   if the look matters. That browser can't open Claude's own local server, so the laptop check runs on the
   live site, right after a push. If the panel is hidden the page may pause; the script says so, and Nick can
   show it with Ctrl+Shift+B in the Claude app.
4b. **Clip library** (Video › Clip library…, fed by the Phosphor Clips app on the `clip-app` branch):
   `python3 tests/clips_check.py` uses a stand-in library; `CLIPS_APP=<clip-app folder>` uses the real sharing
   server. Test clips are WebM because the workspace's Chromium can't play H.264. The test reaches into the app
   through `window.__plClips`.
4d. **Loops Autopilot runs** (Autopilot runs some loops, Nick the rest; Take turns / All at once):
   `python3 tests/ap_loops_check.py` (about 3 minutes). It reaches into Autopilot through `window.__plAp`.
4c. **Loops C and D, and Spread out controls' columns:** `python3 tests/loops_check.py` (about 3 minutes). Each
   loop's column is a copy of the hidden sidebar editor; clicks and sliders in a copy are passed to the real one
   (see "a column per loop" in js/app.js), so new editor controls work there without extra code.
4e. **Subject silhouette** (Inputs › Subject silhouette: Shadow / Glow / Cutout on Video, Camera, Screen, Phone; MediaPipe in
   `vendor/mediapipe`, code in `js/subject.js`): `python3 tests/subject_check.py` (about a minute). It feeds
   `tests/media/person.webm` in and reaches into the app through `window.__plSubject`.
4f. **Shapes** (the Shapes section: 2D/3D shapes over everything, with gravity, lens/swallow and an accretion disk;
   code in `js/shapes.js`, glue under "shapes" in js/app.js): `python3 tests/shapes_check.py` (about 3 minutes). It
   takes a picture of every kind, flings, drops, merges and clears, and reaches into the app through `window.__plShapes`.
4g. **3D lighting** (the 3D lighting section over the finished picture, and 3D depth / smoothness / shine under each input's
   Adjust the picture; `reliefShade` in js/shaders.js): `python3 tests/relief_check.py` (about 1.5 minutes). It feeds
   `tests/media/person.webm` in and reaches into the app through `window.__plRelief`.
4h. **Autopilot's mirror changes** (a new mirror level comes in through the loop's Transition over the Fade time,
   from the mirror on screen; `mirrorGlideIn` / `L.mxSecs` in js/app.js): `python3 tests/ap_mirror_check.py`
   (about a minute and a half).
4i. **Pins per loop** (a pin lights only under the loop it holds, on the tabs and in Spread out controls' columns;
   class-wide updates like `syncPins` skip the column copies with `notCopy`): `python3 tests/pins_check.py` (about a minute).
4j. **The clip explorer** (Clip library… and the sequencer's + Add clip… open it: folder tree of categories and subfolders,
   search over names and tags, tags, saved effects with Use with its effects / Just the clip, Copy to a drive, New folder,
   moving clips, and in the sequencer Add with its whole look: a block per loop the saved look used, with Show/feed and
   grading as steady automation) **and ✂ Save clip** (under the picture: trim strip, folder, tags, whole look). Phosphor Clips does the storing (sharing
   server: /snip, /clip/<id>, /look/<id>, /folder, /copy; clip-app/src/snip.js and library.js on the clip-app branch;
   each clip's tags and effects live in a <Name>.phosphor.json beside it). Test: `CLIPS_APP=<clip-app folder> python3
   tests/snips_check.py` (about 4 minutes, 77 checks; runs the real sharing server and cutter, so ffmpeg must be installed). Click,
   type and pick from page scripts (`element.click()`, set value + input event), not Playwright's own click or fill: it can wait forever on this page in the workspace
   browser. `tests/clips_check.py`'s last check (the last clip coming back after a reload) fails here when run after the
   rest of that test, also on versions before the explorer; it passes on its own.
4k. **Recorded moves** (✂ Save clip… › Record the settings: the settings over time, saved as a library clip's effects
   `look.moves` with a preview video; Play the recording in the explorer, Add the recording in the sequencer; logic in
   `js/moves.js`, glue under "recorded moves" in js/app.js): `CLIPS_APP=<clip-app folder> python3 tests/moves_check.py`
   (about 4 minutes; the real sharing server, so ffmpeg must be installed). With a video shown, Save clip asks first
   (trim or record); snips_check.py picks Trim. It reaches into the app through `window.__plMoves`.
   Everything Save clip saves goes into the **Look library**: Phosphor Clips 1.9's `looks` category (folder Looks),
   opened with the Look library button under the picture (`openClips('looks')`). The Clip library (Video) and
   Autopilot see only the web clips (`clips.web`); the sequencer's + Add clip sees both (`clipsSetView`). While a
   look records, the picture is drawn at the size picked (1080p/1440p/4K, `MV.size` through `capCfg`), not the
   preview's.
4h2. **Autopilot's black-out watch** (`darkWatch` / `liftLoop` in js/app.js, next to the white-out watch: Trails, Input size and
   brightness up a notch on a loop going black, show the lit loop, next look after 4 s; never while the white-out watch is busy):
   `python3 tests/ap_dark_check.py` (about 2 minutes; it hands the eye copies of a black screen, since this workspace's graphics are too slow).
4h3. **Cue mode** (Autopilot › Cue mode, `apSet.cue` / `apSet.cuePreviews`; `cueTick`, `cueGo`, `cueDeck`, `cueScene` in js/app.js): no timed
   looks, watches or build-ups; a scout runs in loop C's place (only with 2 loops) trying looks, judged by `lookVerdict` + `tasteJudge`;
   up to 5 ready looks with snapshots in `#cueStrip` (a full list is never replaced: the scout stops trying until one is cleared or cut to); the next waits built up on the hidden loop and Next look cuts on the same frame.
   Cue looks never read the other loop (no Other loop input, push, dye or feeds). `python3 tests/cue_check.py` (about 2.5 minutes;
   feeds the eye copies for the scout, leaves out 3D worlds and fractals, which take seconds a frame here). Reaches in via `window.__plCue`.
   **Keys for cueing:** 1 to 5 (top row or number pad, by `e.code`) pick that preview (`cueKey` → `cuePickSlot(i, byKey)`, the same as a
   click); the picked one's number again cuts. In Cue mode Space cuts (blurring whatever has focus, so click-then-Space works) and
   Shift+Space freezes; held keys cut once. A preview's ✕ (`.cue-x`, in a `.cue-slot` beside it) or Shift + its number clears that
   look (`cueDrop(i)`; if it was waiting on the hidden loop the next best takes its place). **Fade between looks** (`apSet.cueFade`,
   `cueFadeSecs` ½–8 s; also `#cueFadeBar` beside Cut): `cueGo` starts `cue.fade` and `cueFadeTick` eases What you see across; no new look is
   loaded (`cueDeck` waits) until it's done; pressing again finishes it and goes on. Checked at the end of `tests/cue_check.py`.
   Previews show Clips (`apSet.cueLive` false: `cueCapture` tiles the scout into `clipSheet` 15 fps from 1.5 s, read back async by
   `readLater`/`cueReads` only when a look passes) or Live (`MINI` loops P0–P4 run at 180 lines inside `withMini`, which swaps
   simW/simH; `miniRun` gives draw3D its own scene targets; `liveSheet` read back every other frame). `extraLoop`/`picOf` let the
   scout and minis use the deck loop's picture and get their final pass. `cuePlay` draws both into the previews.
4h4. **Fix projector shape** (keystone, `ks`, `ksAttach`, `ksMatrix`, `ksMap` in js/app.js; button `#ksBtn` shows while the Output window
   is open): the Output window's canvas gets a CSS `matrix3d` from four corners (parts of the window's size, clockwise from top left,
   kept in `phosphor-keystone`); dots and a CSS test grid in the Output window, a little SVG map with arrow-key nudging in `#ksPanel`.
   Folding shapes are refused (`ksConvex`). `python3 tests/keystone_check.py` (about 50 s; opens the real Output window).
4h5. **Map my boxes** (projection mapping onto boxes, `bm`, `bmAttach`, `bmDraw`, `bmMoveDot` in js/app.js; button `#bmBtn` with the Output
   window): faces are four corners each (parts of the window's size, kept with on/shade/kind in `phosphor-boxmap`); the Output window gets an
   SVG overlay: black with the faces cut out by a mask (one picture across all faces), plus black at `BM_SHADE[kind]` over Front/Side faces
   while Depth shading is on; while tracing, faces lit with the picked one's dots. Corners snap within 14 px (`BM_SNAP_PX`, Alt to stop).
   Faces have 3 to 64 corners (`bmAddDot` / `bmDelDot`, + Corner / − Corner, double-click an edge, right-click a dot); outlines may bend
   in but mustn't cross themselves (`bmSimple`).
   `python3 tests/boxmap_check.py` (about 1.5 minutes; opens the real Output window, measures its pixels).
4l. **Autopilot's Use Type art** (switch under Autopilot, `apSet.type`, `apTypeArt` / `typeTick` in js/app.js):
   `python3 tests/ap_type_check.py` (about a minute and a half).
4m. **The sequencer's playhead with Spotify** (`seqPos` in js/app.js: small differences caught up by speed, skips over
   1.5 s jump; js/spotify.js polls every second while playing and moves the position at once on a seek):
   `python3 tests/seq_playhead_check.py` (about half a minute) and `node --test tests/spotify.test.mjs`.
4n. **The beat, straight from the sound** (`js/audio/hits.js`; the old tempo finder in js/audio/rhythm.js no longer
   starts, `USE_TEMPO_GRID` in js/app.js): `python3 tests/hits_music.py 60 && python3 tests/hits_music.py 30 &&
   node --test tests/hits.test.mjs` (made-up music with known kicks, as Chrome's analyser hears it).
4o. **A sequence and your hand** (a loop whose track has no blocks is yours; picking an input or raising Show on a loop
   the sequence plays stops it; stopping gives back the loops it hid; `seqRun`, `seqTakeOver`, `seqGiveBack`):
   `python3 tests/seq_takeover_check.py` (about a minute; with Play over it switched off).
4o2. **Play over it** (sequencer switch, on by default, `hand` in js/app.js, kept in `phosphor-seq-hand`): while a sequence plays,
   a fader moved on one of its loops adds your amount on top of the sequence's own value (`hand.loop` / `hand.mix`,
   `handSlider`); other things picked on that loop (input, mirror, switches) are held as they are (`hand.set`, caught by
   `handBefore` within 1.5 s of a touch). Each frame `handBefore` gives the sequence its values back, `seqApplyTrack`
   plays, `handAfter` lays yours on top. Let go / double-click a fader / "When I let go: Drifts back" (`handEase`).
   Off during Export video. `python3 tests/seq_hand_check.py` (about a minute and a half).
4p. **Mirror as a change over time** (sequencer key `mirror`, range 0-8 snapped to Off/2/4/6/8 by `mirrorSnap`). Each point
   is one change with its own Transition and time (`[u, v, fx, secs]`, kept by `cleanPts` in js/timeline.js); the
   line holds each mirror until its next point and changes straight to that point's mirror there, its way (`lineValue`,
   `mirrorPoint`: 0 to 6 is one change); click a point to pick it in the block's details (`seq.selPt`). After a jump
   in the song (`seq.jumped`) the mirror is simply what the line says, nothing played out. `python3 tests/seq_mirror_check.py`.
4q. **Many change lines in a block**: one line is in front (`seqLineAct`: its points, clickable; picked with the buttons in
   the block's details or by clicking its faint line), the others drawn faintly behind; the selected block's track
   grows taller (`.seq-h-lane.tall`). Double-clicking a block is counted by the app (two presses within 0.5 s and 8 px,
   `seq.lastPress`), not the browser's dblclick, which doesn't come when the block is redrawn between the clicks;
   right-click › Add a point here too (`seqAddPointAt`). `python3 tests/seq_lines_check.py` (real mouse clicks).
4r. **Type art over time** (sequencer keys `tAmt`, `tSize`, `tShimmer`, `SEQ_TYPE`; whole-picture, so blocks on several tracks
   mix by Show, `seqTypeApply`; what Nick set is kept in `seq.typeBase` and comes back when no block sets it):
   `python3 tests/seq_type_check.py`. **Play when following a paused Spotify song** starts it (`spotify.play()`: on its
   device, or the one it was last on / first open when Spotify has gone idle, from the same spot; Premium only):
   `node --test tests/spotify.test.mjs`.
4s. **Each loop's own video** (`vids` in js/app.js: a player per loop; `vid` is the edited loop's, which the Video
   controls, Save clip and `inMedia.vid` / `clips.cur` work on; `vidFor(k)` is what loop k shows: its own, or else the
   first loop's that has one). The sequencer loads a track's next video into its loop's player ahead
   (`seqPreloadVid`, `seq.preloadSecs`): when the player is showing the block before (two video blocks back to back),
   into its spare player (`to.spare`, `vidUseSpare` swaps it in, `vidDropSpare` lets it go). A loop waiting for its
   video shows black (`seqVidWait`), never the one before: `python3 tests/two_videos_check.py` (about 4 minutes; the
   stand-in clip library).
4t. **Export video…** (sequencer: plays the sequence once from the top by itself while the picture is drawn at 4K / 1440p /
   1080p through `MV.size` and recorded with this computer's sound, then offers an MP4; the song starts in Spotify from
   the top with `spotify.play(0, uri)` and is paused at the end, `spotify.pause()`; `EX`, `exGo`, `exTick` in js/app.js):
   `python3 tests/seq_export_check.py` (about 2 minutes; own clock, no sound) and `node --test tests/spotify.test.mjs`.
   **Quality** (export panel, `EX_QUALITY`, `exBps`, `phosphor-ex-quality`, Very clean to start with): the same three rates as Phosphor
   Stream's recordings (stream-app/src/record.js `REC_QUALITY`), times 1.5 for 60 frames a second, 300 Mbps at most; keep the two tables alike.
   Recordings hold their sound back by **Sound timing** (export panel, `recSync`, `phosphor-rec-sync`, ½ s to start with;
   `blendSounds(tracks, delay)`), because in a recording the picture comes after its sound; Record and Save clip use it too.
4u. **A block's start, and its grading** (a block starting by itself has its settings and Show from its first frame, its mirror
   Cut unless its details pick a Transition, `bl.mxIn`; an Autopilot Type art glide stops; `startFresh` in seqApplyTrack):
   `python3 tests/seq_block_start_check.py`. A block keeps the Color grading it was added with (`bl.grade`, `seqGradeNow`,
   `seqBlockGrade`); while graded blocks play each loop is graded on its own and yours isn't laid over the whole picture
   (`seqGradeRest`, `seq.gradeOwned`). **From the start** (`seqFromStart`, Home key): `python3 tests/seq_grade_check.py`.
   After the end's Autopilot, going back into the sequence puts things back as they were at the end (`seqApSnap`,
   `seqApBack`): `python3 tests/seq_ap_end_check.py`. Type art in this workspace takes seconds a frame: long ceilings.
4v. **Edit this look** (right-click a block, or the button in its details: the sequence stops, the block's look and grading go
   onto its loop and the Color grading faders; Save to block / Cancel in the bar under the picture; `seqEditStart`,
   `seqEditEnd`, `seq.editing`): `python3 tests/seq_edit_check.py`.
4w. **Snapping** (a dragged block or its end snaps to other blocks' ends on any track, the playhead, markers and 0:00 within
   10 px, a dashed line shows where, Alt drags freely; `seqSnapTo`, `seqSnapLine`; a block changes track only once the
   pointer has moved up or down 16 px): `python3 tests/seq_snap_check.py` (real mouse drags).
4x. **Moving pictures** (a dropped or picked GIF, or moving WebP/PNG, goes into the Video input as a looping WebM made in the page:
   `movingToVideo` / `webmFile` / `asVideoFile` in js/app.js, ImageDecoder + VideoEncoder VP8, played through to at least 6 s; a still one
   stays a Picture; a drop that brings only an address is fetched, `dropFetch`; the sequencer remakes the video from your GIF).
   **Stickers** (see-through parts, as GIPHY's): Chrome can't encode alpha, so the video is twice as tall, picture over a white-on-black
   see-through map (`file.sticker`, `videoURL` → `stickerURLs`); `stickerUnpack` rebuilds each frame with alpha in LiveSource.update
   and the loop takes it as a cutout (`uVidCut`, the Subject silhouette path in `live()`). **Drop into a loop**: dragging over the picture
   shows a target per loop that's on (`dropZones`, `dropLoopAt`); the loop tabs take drops too; `loadFile(file, handle, k)`.
   **Save clip of a sticker** keeps the packed video and always adds the tag `sticker` (`STICKER_TAG`, `clipIsSticker`); a library
   clip with that tag is unpacked when picked (`clipPick`), and its thumbnail shows only the top half (`.sticker-thumb`).
   **Each loop has its own picture** (`pics`, `pic` = the edited loop's, like `vids` / `vid`; `inMedia.pic` is `pic.media`;
   `natPick(i, quiet, to)`, `picUseCard(to)`, `seqLoadPic(pm, K)`, `picPanelSync` on tab change; recordings keep `media.pics`
   per loop, older ones' single `pic` goes to every loop; each loop's last nature picture is kept, `natLastKey(k)`).
   **A clip dragged out of Phosphor Clips** (1.12, `lib:drag`) arrives as its file; `dropLibraryClip` knows it by name and length
   (only when the clip library has been used here, `CLIP_ON_KEY`) and loads it as that library clip with `clipPick`.
   `python3 tests/gif_check.py` (about a minute).
4z7. **Frame rate limit and Resolution limit** (Screen, under Picture sharpness; `lim`, `limFps`, `limLines`, `setFpsLim`, `setResLim`,
   kept in `phosphor-fps-limit` / `phosphor-res-limit`, No limit to start with). The frame limit skips the screen's frames that come too
   soon at the top of `frame()` (with Phosphor Stream's own fps, `captureNextAt`); fader 10–144 snapping to common rates, top 145 = No
   limit. The resolution limit (240 to 2160 lines) caps `wantLines` (may go below Standard) and the screen's and Output window's canvas
   in `fit`. Both rest while `capCfg()` is set (Stream, Save clip recording, Export video). Auto sharpness judges smooth against
   `limTarget()`. Skipped calls still count in the tests' `__plFrames`; drawn frames are `__plLimits.drawnFrames`.
   `python3 tests/limits_check.py` (about a minute).
4z8. **Chromatic aberration** (Effects, under Halftone; loop keys `aberr`, `aberrShape` 0 Lens / 1 Sideways / 2 Turning, `aberrFinal`,
   true to start with; `LENS` group in js/app.js, `aberrUniforms`, `ABERR_ONCE` / `ABERR_K`; `aberrOff` in js/shaders.js). Final Pass /
   On the way out: `aberrSpread`, five tinted looks along the split (smooth rainbow fringes). Within the loop: red and blue read apart
   every frame in the loop's pass (next to Color chase's `c0`), so they drift apart echo after echo. Lens spreads from the middle
   (follows Off-center's `offAt`). Stack kind `aberr` (zones out, in). Autopilot, Surprise, taste, pins, limits and the sequencer
   include it. Check with `--shot "Prism lens"` and `--shot "Rainbow tunnel"`.
4z15. **Brushes** (js/brushes.js = `window.PhosphorBrushes`, inspired by Math Chaos Patterns; glue under "brushes" in js/app.js: settings `brush`
   (`phosphor-brush-v1`, in presets as `brush`), the **Brushes input** (`src 'brush'`, read through the 3D world slot as the Point cloud is,
   `SRC_ID.brush = 37`; `brushOf` self / loop / picture / video / camera / none, `drawBrush`), **Whole picture as strokes** (`bAmt`, `brushFinal`
   after the Point cloud, stack kind `brush`), Autopilot's Use Brushes (`apSet.brush`, `apBrush`). Brushes are ping-ponged pixels (pos: xy, age,
   life; col: rgb, heading); strokes are 6-corner bands from the last place to this one; the canvas dries to black (input) or back to the
   picture (effect). Shapes `bShape` (Currents, Cells, Burst, Spiral, Rings, Formula), `bSense` (slime-mould sensing of the canvas: + Gather,
   − Avoid), two-tone palettes by age (colors 6–9). Music: `brushTick` works out `brushMus.lvl` (loudness against its loudest lately) and hits;
   **Only music** (`bOnly`) makes the music the brushes' clock (silence: no movement, no ageing, no strokes). Check with `--shot "Brush garden"`
   (add `|click=#brushRecipes button:nth-child(N)` for other recipes), `--shot "Brush storm"`, `--shot "Brushed picture"`.
4z16. **Fractal wrap** (js/fractalwrap.js = `window.PhosphorFractalWrap`, after Ivan Freyman's FractalWrapper (bryceguy72, FreymanArt.com;
   public domain, credit asked; his julia.frag is the model): |z|² > 400 escape, angle of the escaped z across the tile (quarter-tile phase up
   to 3:1, the iterate before for wider tiles), (log 400 − log|z|)/(log 400 / 2) down it, tile top at each band's outer edge; Min layers
   (`fwMin`, his minIterations: nearer escapes black, or the picture in the effect), the cap tile on the band at exactly Min layers, Glow
   (`fwGlow`, mix to a color from Min layers in by `fwGlowIn`), Outline (`fwEdge`, his DEM: |z| ln|z| / |dz| under a threshold times the half
   width), Smooth edges (`fwSmooth`, 2×2 samples). His view is "zoom 3" = half width 3 (Zoom 0), imaginary axis upside down. Shapes: his
   Darth (c = i), ET (0.3321), Terminator (−2.3733) plus Spine, Spiral ring, Rabbit, Spirals, Wandering. **Tile pictures**: 2:1 (or 4:1) tiles
   made for wrapping (subject right, stem narrowing down on the left) plus an optional "…cap" partner, loaded with `#fwTileFile` (pairs by
   name, `fwCapKey`), kept in IndexedDB `phosphor-fwtiles` › `tiles` {name, main, cap}, picked by `fwrap.fwTile` ('Phosphor bulb' =
   `defaultTiles()` drawn in a canvas); uploaded unflipped, at most 2400 across. Any other source is made into a tile in the shader
   (`autoTile`: the middle as the subject, the bottom edge stretched into the stem, cut out by the border color with `fwCut`). The input
   (`src 'fwrap'`, 3D world slot, `SRC_ID.fwrap = 37`; per-loop `fwOf` tiles / picture / video / camera / self / loop, `drawFw`) and **Wrap the
   whole picture** (`fwAmt`, `fwFinal` after Brushes, stack kind `fwrap`, `fwEffOf` 0 the picture / 1 the tile). Settings `fwrap`
   (`phosphor-fwrap-v1`, in presets) live in `#fwGroup` (the stack card). Picking a picture or video for a loop whose Point cloud, Brushes or
   Fractal wrap is made from it doesn't switch the loop to the plain input (`feedsVia` in `feedInto`). Check with `--shot "Fractal wrap"`,
   `--shot "Wrapped feedback"`; tile loading by setting `#fwTileFile`'s files from a page script and waiting for `__plFw.tileName()`.
4z18. **Chaos game** (input `chaos`, js/chaos.js = `window.PhosphorChaos`, read through the 3D world slot as the Brushes are, `SRC_ID.chaos = 37`;
   glue under "chaos game" in js/app.js: `drawChaos`, `chaosTick`, `chaosSt`, `syncChaosUI`; controls in `#row-chaos`). Loop keys (part of the
   look, like `ferroStyle`): `chaosSides` 3-12, `chaosMix` (corners averaged, K = 1 + 5·(mix/100)^1.3; each dot uses a whole number, floor or one more by the part
   past it, so it's two sharp pictures mixed; a pick repeats the one before 3 times in 10, `SAME`, which spreads the dots to the rim), `chaosJump` (Hop: what's left of the dot's own place is 0.5 / touch(N) / K^1.6 at 50, touch = the
   polygon's kissing sum), `chaosDeep` (little polygons on each corner, size 0.16·deep / K, and smaller ones on theirs from 30 up),
   `chaosMove` (Morph), `chaosColor` = index into `PCH.PALETTES` (12: eight-color ramps `c`, `mode` 1 Corners, 2 Rainbow as the Point cloud's; strips in `#chaosColor` built from `PCH.preview(i)`); **Drift the faders** (`chaosDrift`, `chaosSpeed`; `chaosDriftTick` in js/app.js walks
   `tgt.chaosMix` / `chaosJump` (30-75) / `chaosDeep` / `chaosMove` (15-85) to random spots, and `chaosSides` too (25 times slower, a whole number; switch `chaosDriftSides`, on to start with; Morph's drifting has its own switch `chaosDriftMove`, on to start with; both are small `drift-mini` buttons in their fader's title line, between name and number; the engine changes corners over a second or two by sharing the dots between two polygons, `uNmix` / `uVb`), 0.4·60^(speed/100) fader steps a second, skipping a fader being held, `chaosHeld`); Autopilot's looks always have it on, at the loop's own speed (`apFinish`); **3D** (`chaosDim` 1, `#chaosDim`; `chaosView` 0 Turning / 1 Slices / 2 Fly-through, `#chaosViewRow`): `chaosSides` 3-12 picks one of `PCH.SHAPES`
   (10 solids, 4 to 20 corners, each with `base` = what's left at which its copies touch), drawn by `VS_DOT3` (`uView` turn or camera, `uSlice`
   slab of `THICK`, near dots bigger in Fly-through and every dot's total kept the same by `FS_DOT3`); brightness evened by `C3_SLICE` / `C3_FLY`;
   `PCH.look()` picks 3D 4 times in 10. **Keep it crisp** (`chaosCrisp`, on to start with, `#chaosCrisp`; from a scored sweep of 180 still
   patterns): `kCap` (10+ corners: 3, 8+: 4), `kSnap` (whole numbers, quick between), `hopFloor(k)`, `deepCap(k, corners)` (1 averaged: 0, 8+ corners: 15, else 30), no K breathing; `PCH.effective`
   for the readouts, drift ranges narrowed to match, `look(crisp)`. Crisp also: the high sounds brighten (uGain) instead of adding to K, the bass
   pulses the hop a third as much, with a sharper show pass (`uCw` 8). **No build-up anywhere** (Nick: no dots slowly fading, flat or 3D; it
   smeared a halo behind anything moving): every frame is drawn from nothing (`keep` 0) from the same dots (fixed seed `st.seed3`, unless the **Shimmer** switch `chaosShimmer`,
   `#chaosShimmer`, off to start with, takes a fresh seed every frame; Autopilot keeps the loop's choice; fixed count:
   flat 360k / 240k, 3D 300k / 200k, Slices 500k / 320k, solid 350k / 240k; more made tests/check.py time out here). Flat patterns are added
   up unturned and turned only in `FS_SHOW` (`uRot`), so Morph's turning and music shoves never smear them (acc pictures read LINEAR). 3D glow (`steady` in run; Slices with 1.6 times the slice): soft dots at least 2 px (`uMinPs`); crisp: turning/sweeping/flying 0.6 as fast. **Mandala** switch (`chaosMandala`, on to start with, `#chaosMandala` in `#chaosMandalaRow`; `look()` 7 in 10):
   the view looks straight down a symmetry axis of the solid (`symAxes` / `axesOf`: candidates from corners, pair middles and 3-corner plane normals,
   kept with the most turns n ≥ 3 that map the corners onto themselves), turning only round it (`m3.axis([0,0,1], yaw)` after the quaternion
   `st.man.q` taking the axis to the viewer); every 14-26 s (quicker with Morph) or on a new shape it glides 3 s (`qt.slerp`) to another axis,
   preferring another n; the little solids turn round that axis too (`uR1` / `uR2`), keeping the symmetry; Slices cut across it, Fly-through rides
   along it looking in. **Solid** switch (`chaosSolid`, off to start with, `#chaosSolid` in `#chaosSolidRow`,
   3D Turning and Fly-through only): depth test on the acc picture's own depth buffer, cleared every frame, nearest dot wins (`uSolid`), shaded
   in `FS_SHOW` by nearness with pinholes filled and dark outlines; Autopilot keeps the loop's choice. The pattern fits a tall screen's width (`fit`). Check with `--shot "Dot sculpture"` (add `|click=#chaosView [data-v='1']` or `'2'`).
   `PCH.look(crisp, dim)` = New random (`#chaosRoll`), New flat (`#chaosRollFlat`, dim 0), New 3D (`#chaosRoll3D`, dim 1), Surprise and Autopilot. Every dot is
   worked out afresh in the vertex shader (no state): 9 million a second, 60-240 thousand a frame, drawn into an RGBA16F picture afresh each frame; the color is by log density (`FS_SHOW`). Music: `ferroMus.bass` shortens what's left (knots), `.high` adds to K,
   `brushMus.hit` shoves the turning. Very slow in this workspace (about 2 frames a second). Check with `--shot "Dot mandala"`
   (add `|chaosSides=12|chaosMix=70|click=#chaosColor [data-v='1']` or `|click=#chaosRoll` for others).
4z19. **Machinery** (input `machine`, js/machinery.js = `window.PhosphorMachinery`, read through the 3D world slot as the Chaos game is,
   `SRC_ID.machine = 37`; glue under "machinery" in js/app.js: `drawMach`, `machTick`, `machSt`, `syncMachUI`; controls in `#row-machine`).
   Loop keys (part of the look): `machColor` = index into `PMA.PALETTES` (12, strips in `#machColor`), `machSpeed` 0-100 (`speedOf`: 0 still,
   50 normal, 100 three times), `machSeed` (which machine; New machine, Surprise and Autopilot roll it with `PMA.look()`). An isometric
   machine of boxes drawn with a depth buffer of its own (4x smoothed where it works, copied into a plain picture): about 7 modules ride
   to new places and dock, back out and roll over a quarter turn, arms push out on rams, pistons / rods / shuttles / flaps / cages work on
   them. **Nothing may pass through anything else** (Nick's rule): every part books its cells and its path on a quarter-unit grid
   (`Sim`: `feasible`, `reserve`, `settle`, `tryTurn`); the simulation remembers (it isn't worked out afresh from the time).
   `node tests/machinery_check.cjs 3,5,8 12000` runs machines without a picture and fails on any overlap. Music: `ferroMus.bass` speeds it
   up for a loop that reacts. Check with `--shot "Clockwork"` (add `|click=#machColor [data-v='2']` or `|click=#machRoll` for others).
4z22. **Blocks** (js/blocks.js = `window.PhosphorBlocks`; glue under "blocks" in js/app.js: settings `blocks` (`phosphor-blocks-v1`, in presets
   as `blocks`), `blkFinal` after Fractal wrap and before Type art, stack kind `blocks` (Whole picture only, card `#blkGroup`)). The finished
   picture as stone blocks at different heights: `prep` averages it into squares a quarter of a big block, `cells` (ping-ponged, so a block
   keeps its size a little longer and doesn't flicker) picks big / half / quarter by the brightness spread (`blkDetail`), `render` walks each
   pixel's line of sight (tilt + lean from the middle, `blkView`) to the first stone face, shades it from the top left with shadows
   (`blkShadow`). **Natural stone** (Nick: not uniform or perfect; all scaled by `blkRough`, 70 to start with): the grid is bent (`bend`) so joints
   wander, some stones are split at random (`uRand` in cells), each stone (`ids`) is a rounded box smaller by a different amount per side, nudged,
   turned, with chipped edges, its own thickness, tilt, dome, lumps and pits, and its own shade, warm/cool tint, grain, flecks and veins. Switches: Grey stone, Dark parts stick out, Music moves them (`brushMus`: level
   lifts, hits jolt). Neutral turns it off. Check with `--shot "Stone blocks"` and `--shot "Block city"`.
5. **Only test what the change touches.** A wording change needs only the safety check.
6. **Don't wait for the site to go live.** Say "live in about a minute". If confirmation is really needed,
   make one check of the deploy run (the workspace can't fetch github.io itself):
   `curl -s "https://api.github.com/repos/nhillson/phosphor-loop/actions/runs?per_page=1"`.
7. **Fail fast:** single clicks and lookups give up after 5 s, not 30.
8. **Thorough routine only before a show or when Nick asks:** a longer Autopilot run, saving and loading a
   preset, the Output window, and longer picture checks on his computer.

The workspace browser has no graphics chip (software drawing, about 5–9 frames a second at the test size), so
its pictures show fewer, more separate echoes than Nick sees at 60 frames a second.

## Working with Nick

- Before starting a task, give a rough ETA. Send short progress updates with a fresh ETA at milestones, as
  long as they cost next to nothing. Progress updates don't wait for an answer.
- He isn't technical: explain things plainly, step by step, with pictures where they help.
4y. **Sound on lines** (React to sound › What the music moves › Sound on lines, `snd.map.lines`, on to start with; Line detail
   `snd.detail`, shown only while it's on): once a frame `sndLinesTick` reads the raw sound (`getFloatTimeDomainData`, also on the fast
   analyser), smooths it (Smooth ≈150 Hz to Fuzzy ≈9 kHz), starts at a rising zero crossing so it holds still, evens out its level
   and packs 96 steps into `uSnd` (vec4[24]); `sndLineAmp(k)` → `uSndAmp`. Wave (per-stretch thirds pushed along the curve's
   normals, `reach` grows its boxes), Shape (one wave all the way round), Bars (a wave through the bar, sharp core) and Topo map
   (`topoHum`, the land ripples). Input size swells half as much meanwhile. `python3 tests/sound_lines_check.py` (about 2 minutes).
4y2. **Sound pictures** (React to sound › What the music moves › Ripple tank / Build and drop / Scan-line hills, `snd.map.ripple` /
   `build` / `hills`, off to start with, read straight from `snd.map` so they work in the effect stack and Classic alike; "sound
   pictures" in js/app.js: `sfx`, `sfxTick`, `sfxPull`, `sfxPass`; FS_SNDWARP and FS_SNDHILLS in js/shaders.js, compiled on first use).
   `sfxPass(k)` runs after each reacting loop's final pass and gives the mix `L.sfxTex` (two pictures of its own, `L.sfx`).
   Ripples: one per hit (`snd.hit.finder.last`), at most 10, bass hits big and slow, high hits small and quick. Build and drop
   (`sfx.bd`): wind / float / rel from `snd.raw` (bass against its fullest lately `ref`, 30 s of mids and highs twice a second, hits a
   second); `sfxPull` adds to Zoom and Spin in runLoop, the pass twists, sways and punches. Hills use Sound on lines' wave (`sndLine`;
   `sndLinesTick` also runs for them) and Line detail. `python3 tests/sound_pictures_check.py` (about 3 minutes; this workspace
   draws too slowly to hear most hits, so the test drops ripples and fakes the bass leaving by hand; reaches in through `window.__plSfx`).
4y3. **Preset library** (My presets › Preset library…, `#lib`; logic in `js/library.js` = `window.PhosphorLibrary`, glue under "my presets"
   and "preset library" in js/app.js). A preset is `{ id, name, thumb, data, saved, mod, folder, tags }`; notes `libMeta` =
   `{ folders, goneFolders, gone }` (times, so two devices' notes merge by the later time). Kept in IndexedDB (`phosphor-library` › `kv` ›
   `library`: stamp, presets, meta, state), with a copy in the old `phosphor-presets-v1` while it fits; at start whichever has the later
   stamp is believed (`libReady`). Up to 1000 (`LIB.MAX`); the sidebar lists the newest 12. `savePreset(name, { folder | id })`,
   `presetDelete(id)` (remembers the deletion), `libRender`, `libFolderMove`. Library file: `libImport` (adds, never removes).
   **Sync** (admin key only, switch `phosphor-lib-sync`): one file per look, `library/<id>.json` plus `library/_meta.json`, on the
   `preset-library` branch (never `main`: no Pages or app rebuild). `libSyncRun` lists the folder, `LIB.planSync` compares each file's
   sha and each look's `mod` with what the last sync saw (`libState`), later change wins (`LIB.settle`), a deleted look that was changed
   afterwards elsewhere comes back. `node --test tests/library.test.mjs` and `python3 tests/library_check.py` (about 4 minutes: two
   browser profiles and a stand-in GitHub; service workers blocked so its reload gets the test page). Reaches in through `window.__plLib`.
   js/library.js is listed in index.html, sw.js and android/tools/bundle_site.py.
4z. **Lopsided effects** (Effects › Lopsided, `ASYM` = offc / wind in js/app.js; `asymTick`): **Off-center** moves Zoom/Spin's
   point (`uCenter`, added to Chase's) and draws the inputs there too (`uInOff`, 0.8 of it); only it follows the music (React to sound ›
   Off-center, `snd.map.asym`: hits shove it, `L.offKick`; the bass widens its wander). **Wind** (`uWind`, `windDir` 0-7 eighths from →
   anticlockwise, 8 Turning; compass buttons `#windDir`) doesn't react to sound. Glitch slide was tried and removed at Nick's request.
   Check with `--shot "Leaning tunnel"` and `--shot "Smoke on the wind"`.
4z2. **Slit-scan** (Effects › Slit-scan, `SLIT` = scan / corr in js/app.js; `scanStep`, FS_SLIT + FS_SCAN in js/shaders.js): each frame a
   slit (brightest of 5 spots across it) of the loop's picture after Time warp (`warpedTex`) goes into the newest columns of a round strip
   (`L.sc.buf`, `SC_W` columns, `SC_SPEED[scanSpeed]` a second); `shownTex` then gives `L.sc.out`. **Photo finish** (`scan`): slit fixed at
   `SC_SLIT`, its past spread to the left. **Corridor** (`corr`, `corrShape` 0 Tunnel / 1 Floor & ceiling / 2 Two walls): the strip on a
   corridor's surfaces, newest at the far point (which follows Off-center's `offAt`), slit drifting across. Autopilot brings them in less
   often (`apFx`). Time warp's shapes (`TIME_SHAPES` = 7): + Diagonal, Rings, Sweep (needs `uTime`), By brightness. Check with
   `--shot "Light corridor"`, `--shot "Photo finish"`, `--shot "Prism|time=90|click=#timeShape [data-tshape='4']"`.
4z3. **Generative art** (Inputs › Generative art: moving pieces made with jdxyw/generativeart's `genart` tool, in `genart/` as
   `<f>.webm` 1024 square seamless loops, `<f>-t.jpg` still and `<f>-p.webm` 240 px gallery preview, listed in `genart/pictures.json`,
   how each was made in `genart/CREDITS.txt`; `gen`, `gens` (a LiveSource video player per loop), `genPick`, `genTick` in js/app.js).
   It has no picture slot of its own (16-texture limit): its frames go through the Picture's slot (`loopUsesGen`, `SRC_ID.genart = 4`).
   The service worker leaves the .webm files to the network (Range requests). `python3 tests/genart_check.py` (about 2.5 minutes).
4z4. **Patch's layers** (the Patch input was removed; its effects and colors live on as effect stack items `p:<kind>`; its patterns (Stripes, Moiré, Spiral...) were removed from the stack at Nick's request, as they only painted over the picture: `K.g !== 'pattern'` in js/stack.js, old looks drop them):
   `js/patch.js` holds the layer kinds `KINDS` (patterns ids 0-14, effects 100-110, colors 200-204), movers (`value`: slow/fast wave,
   music, bass, beat; `speed` faders run a per-layer clock, `speedRate`) and the one-pass-per-layer shader `FS`; js/app.js keeps only
   `patchEnv`, `patchClock`, `patchUP` for the stack. Old looks whose input was Patch fall back to Wave (`patchLoop`). js/patch.js is
   listed in sw.js and android/tools/bundle_site.py.
4z5. **Point cloud** (js/pointcloud.js: one engine, a state per use, `create(gl)` → `state/run/release/burst/rebuild`; glue under
   "point cloud" in js/app.js: settings `cloud` (`phosphor-cloud-v1`, kept in presets as `cloud`), the **Point cloud input**
   (`src 'cloud'`, read through the 3D world slot as Patch is, `SRC_ID.cloud = 37`; per-loop `cloudOf` picture/video/camera/loop,
   `drawCloud`), **Whole picture as dots** (`cAmt`, `cloudFinal` after Shapes, before Type art), dragging (`cloudPress`/`cloudMove` in
   startDraw/moveDraw, `cMode` off = drawing), double-click / Explode (`cloudBoomAt`), music hits (`cloudTick`), Autopilot's
   Use Point cloud (`apSet.cloud`, `apCloud`). `python3 tests/cloud_check.py` (about 2.5 minutes). Check with `--shot "Dust portrait"`
   and `--shot "Dot galaxy"`. js/pointcloud.js is listed in sw.js and android/tools/bundle_site.py.
   tests/check.py presses its buttons from a page script (Playwright's own click times out on this page in the workspace).
   In the Effect stack the Point cloud is a Whole picture card holding the whole `cloudGroup` panel (`WHOLE_KINDS.cloud.group`;
   the section itself is Classic only); the card shows while `cAmt` > 0 or any loop uses the input (`wholeActive('cloud')`).
   Music hits only shove (bursts under 2.5 never tear dots loose; at most one every 0.6 s, `cloudHitAt`).
   **The stack list holds still** while the mouse is over it, a button is held on it or the add menu is open (`stkBusy`,
   `stkPending`, `stackLater`): unforced redraws wait, so cards don't jump or lose clicks. **A loop's Neutral** also zeroes every
   stack kind's faders (`effectsOff`) and turns the whole-picture effects off (grading, 3D lighting, Type art, Point cloud, `stackAll`).
4z6. **Effect stack** (Effects › Effect stack / Classic layout, `stackMode`, kept in `phosphor-fx-mode`, on to start with;
   kinds in `js/stack.js`, glue under "effect stack" in js/app.js). Each loop's list is `tgt.stack` (never changed in place; `loopStack(k)`
   makes one from the settings with `stackFromClassic` when missing), the whole-picture list `stackAll` (`phosphor-stack-all-v1`, in presets
   as `stackAll`). Zones: `in` (the loop's own pass, put together in the stack's order by `feedbackFS(order)` / `feedbackParts` in
   js/shaders.js: movements, colors before the input (A) and after it (B) trade places only among their own slots, so Classic order is the
   old program exactly; one program per order in `fbCache`), `out` (`stackOut`: one pass per effect, the loop's own through `finalProg`
   with only that effect up, Posterize remembering its steps in `so.mem`; Time warp / Photo finish / Corridor always first, `first`),
   `all` (`stackWhole`: Point cloud dots, Type art, and Color grading / 3D lighting as passes of their own, `stackWholeProg`; the display
   pass leaves those two out while the stack is on). Patch's effects/colors/patterns (`p:<kind>`) work in any zone through
   `stackPatchProg` (Patch's pass plus `uMix`; inside a loop, Amount goes part of the way each frame). `runLoopAny` swaps `L.cur` for
   `stackEff(k)` (out-of-stack or switched-off effects at 0, movers added) and sets `stackRunK` so `fxIn` / `setLoopGradeUniforms` read the
   stack. `stackSync` (every 300 ms): an effect whose fader comes up joins its loop's stack (`auto`, old place and zone); an auto one leaves
   once its fader is back to 0 and has faded (`kindActive(..., still)`), unless its card is open or was touched in the last 5 s. Taking an
   effect out puts its faders to 0 (`stackStop`); adding starts it gently (`stackStart`). Cards hold the real control rows (moved in
   with `homeOf` / `sendHome`, so pins, tooltips and Spread out columns keep working; `mirrorForward` picks the column's loop before finding
   the control, since the cards are drawn afresh for it). React to sound's list is replaced by movers (`sndMapNow`: only Sound on lines).
   **Autopilot's stacks** (`apStackFor`, called from `apFinish`, so Surprise and Cue looks get them too): the look's strongest few effects
   (2 at How wild 0 to 5 at 100, besides Zoom & spin, Color shift, Mirror, Posterize, Halftone and anything pinned; the rest set to 0) in their
   places and zones, some swapped inside the loop and now and then one moved across (more with How wild; Posterize/Halftone stay put),
   sometimes a Patch effect or faint pattern (`AP_PATCH_FX` / `AP_PATCH_PAT`, `fadeIn`), movers (React to sound's old choices plus a
   random one); a liked look's stack comes back nearly as it was. Effects still fading stay until gone; Patch effects a new look drops
   fade out (`stackCarry` marks them `bye`, `stackAmt` eases amounts, `stackSync` removes them). New orders compile alongside drawing
   (`stackProg` through `sceneReady`; the loop keeps `L.fbLast` meanwhile). **Taste**: profiles and sessions carry `mode: 'stack'` and
   are shown/followed only in their layout (`tasteMode`, `tpMode`; switching layout waits for a session to finish); looks keep their
   stack in votes (`tasteLook`), words `sk:` (effect@zone), `so:` (order), `sl:` (with the input), `sm:` (movers), `sa:` (whole picture).
   Add menu: Movement / Color and texture / Time / Whole picture, A to Z (`STK.MENU`; some Patch kinds renamed, `PATCH_NAME`).
   `python3 tests/stack_check.py` (about 9 minutes; reaches in through `window.__plStack`). Cue mode's scout and live previews stay Classic.
4z9. **Phones: a steady picture size while scrolling** (`viewH`, `touchUI`, `lvhProbe` before `fit()` in js/app.js): on touch screens the
   narrow layout's picture height comes from the tallest the window gets at this width (100lvh, the address bar hidden), so the
   address bar sliding while the page scrolls doesn't resize the canvas and rebuild the loops (`resim`). Computers still follow
   innerHeight. Checked by setting a phone-sized page's height back and forth (`is_mobile`, `has_touch`) and counting canvas sizes.
4z10. **Taps on phones** (styles/base.css: `touch-action: manipulation` on buttons, summaries, selects, `[data-act]`, chips,
   section headings and labels): two quick taps in one place were double-tap-to-zoom, so the second was lost (opening an effect
   card and closing it again). New looks keep the cards' ids of the effects still there (`stackKeepIds` in `apStackFor`), so an
   open card stays open. Checked by opening and closing every card twice with `touchscreen.tap` on an `is_mobile` page and with
   the mouse, Autopilot on and off.
4z11. **Point cloud loops** (js/pointcloud.js): everything self-moving repeats every `cLoop` seconds: `uPh` = (state clock / loop) % 1 drives
   the curl noise (read along a circle, `cyc`), gusts, rainbow, the camera sway (one turn in a whole number of loops, about 12 s) and
   **Dissolve's wave** (each dot's order `r` from `cSide` 0 Patches / 1-4 Right Left Top Bottom / 5 Middle, plus static noise; the dots
   with r < cDissolve are loose from q*.4 to .5+q*.3 of the loop, q = r/cDissolve). Coming back: spring at least 30; a dot out of sight
   (more than 2.3 away, or 1.2 when coming back) goes home and fades in (`vel.w`). Pulse (`cPulse`): a burst under 2.5 as each loop
   starts. Whirl (`cVortex`). The state's clock follows real time; on slow frames the dots move in up to 6 steps a frame so they're home
   in time. Come back (`cHeal`) was removed. Checked by pictures at the same point of two loops in a row (identical).
4z12. **Click lag: readbacks at the start of a frame** (`readsEarly` at the top of `frame()`): picking up a pixel copy
   (`getBufferSubData`) waits for the browser's graphics process to work through everything drawn before it; mid-frame that was up to
   33 ms, about 30 times a second with Autopilot (Nick's laptop: 35 freezes of 50-110 ms in 20 s, clicks lagging). Autopilot's eye
   (`eyeCollect`, now asking every 90 ms) and the Chase/Breathe/Crystal maps (`probeCollect`, every 50 ms) are picked up there;
   `eyeTick` reads `eye.got`, `probeTick` only asks (`probeAsk`). Measure on Nick's computer by wrapping WebGL2RenderingContext.prototype
   methods and a longtask PerformanceObserver.
4z13. **Each point cloud loop differs** (`uSeed` = the loop's number, 0 with **Same every loop** `cSame`; `hs(seed, k)` in FS_UPDATE):
   Dissolve's noise and patches, the wave's slant (up to about 25 degrees off the side) and Middle's centre, the amount (0.85-1.15 of it),
   the curl noise's place and the gusts' timing; the air blends into the next loop's from 82% of the loop (`nb`), so no jolt. Pulse shoves
   from near the middle (`hj` in run). Checked: the same point in two loops differs (4.6) with cSame off, identical with it on.
4z14. **Spread out columns and clicks** (`mirrorCopy(r, m, hold)`, `mirrorRefresh`, `mirrorForward`): a copy is only left alone while a
   text box, slider or menu in it has the focus (a clicked button keeps the focus, and counting that kept clicked effect cards from ever
   opening in a column: 0/10 clicks showed); the column under the mouse (`mirrorHoverK`) keeps its make-up unless the change is its own
   click (`mirrorForceK`); copies at most every 120 ms; a click inside an effect card is passed to the real card found by `data-id`, not by
   place. tests/loops_check.py now presses from a page script. Checked with a churn test: 10/10 column card clicks showing next frame.
4z17. **Ferrofluid** (input `ferro`, `SRC_ID.ferro = 36`, `seedFerro` in js/shaders.js, drawn in the loop's own pass like Doppler radar; loop key
   `ferroStyle` 0 Spiky ball / 1 Spike pool / 2 Flat blobs, buttons `#ferroStyle` in `#row-ferro`). Ball and pool: the ray is walked in 44 even
   steps through the shell the spikes live in, then 5 halvings (`ferroF` = height above the liquid; spikes on a six-sided grid, `ferroHex`,
   the ball's laid out round the point facing the camera, seam at the back faded out). Blobs: seven metaballs. `ferroEnv` = six colored lamps
   it mirrors, turning with `uFerro.w`. Music: `ferroTick` eases `ferroMus.bass` (snd.env.low) and `.high` (mostly snd.env.high) into `uFerro.yz`,
   0 for a loop that doesn't react; the bass swells, the highs raise the spikes. It lies over the trails (`gSpecA`). Check with
   `--shot "Magnet song"` (add `|click=#ferroStyle [data-v='1']` or `'2'` for the other styles).
4z21. **Zebra** (input `zebra`, `SRC_ID.zebra = 38`, `seedZebra` / `zbInk` / `zbBlob` in js/shaders.js, drawn in the loop's own pass like
   Ferrofluid; loop key `zebraStyle` 0 One blob / 1 Grid / 2 Fill, buttons `#zebraStyle` in `#row-zebra`; Autopilot picks with `zebraPick`).
   Wavy stripes as bands of a field (a slowly turning direction plus a drifting swirl, `straight` deciding which wins), each band's
   thickness wandering, rough stamped edges, a few black specks; the blob is a wobbly circle. Color `uZebra2.x` drifts round the rainbow,
   `uZebra2.y` is the loop's seed. Music (`uZebra`): Ferrofluid's eased bass swells it, its highs buzz the stripes along their length,
   each hit (`snd.hit.finder.last`) jumps them across (`zebraTick`, `zebraMus.step`), and it's in `LINE_INPUTS` so Sound on lines runs
   the sound wave through the stripes. Check with `--shot "Zebra blob"` (add `|click=#zebraStyle [data-v='1']` or `'2'`); it's in
   tests/sound_lines_check.py.
4z20. **Model** (3D world `model`, `SRC_ID.model = 31`, Mount Ribbit's old slot; Mount Ribbit and its walker were removed at Nick's
   request, old looks with `ribbit` fall back to Wave). js/model.js = `window.PhosphorModel`: a .glb (Blender: File › Export › glTF 2.0,
   glTF Binary) drawn by three.js r170 (`vendor/three/three-gltf.js`, `window.PhosphorThree`, loaded on first use; rebuild steps in
   vendor/three/README.md) on its own canvas, copied in by `drawExt`. Each loop's camera wanders (`placeWander`, Input size is the lens),
   Still (`setCam('still')`: `step` stops moving the loops' cameras on), or the file's own camera (`setCam('blender')`, button `#modelCamOwn` shown only when the file has one). All animations loop (`tick` once a frame).
   Models kept in IndexedDB `phosphor-models` (meta / data); picked one and camera in `phosphor-model`; a Sample with none. UI `#modelRow`
   (glue "the Model input" in js/app.js: `modelRowSync`, `modelAdd`); a dropped .glb goes through `loadFile`. Draco-compressed files are
   turned away with a message. `python3 tests/model_check.py` (about 2 minutes; `tests/make_test_glb.py` makes the test cube).
