# Oscar Charmetant — personal site

A public, night-time 3D train ride built with three.js. Visitors scroll to ride; each stop is something Oscar has done. At the end: a clifftop at sunset, a French-flag hang glider and a flight through his goals, then a black screen with an overview and contact.

Live site: https://oscar-charmetant-interactive.vercel.app (Vercel deploys `main` of this repo automatically on every push).

## Oscar's rules — always follow these

- **Facts:** use only facts Oscar has given or that can be linked. Never invent a number, a client, a title, a date or a quote. If something is missing, ask him.
- **Every word has a purpose.** Don't add text just because the information exists. No filler, no typical AI phrasing, no cramming.
- **Public and self-contained.** A stranger who isn't signed in to anything must be able to use all of it: no calls to AI services, no connected apps, no saved data apart from the sound preference (`localStorage` key `oc-sound`), nothing private. Fonts, three.js, the landmark models and photos are all served from the site itself, never from another company's server.
- **Privacy:** never put Oscar's phone number anywhere: not in the site, code, comments, commits or this file. Before every push, search the built files for an Australian mobile number (`grep -En '04[0-9]{2} ?[0-9]{3} ?[0-9]{3}' dist/*.html dist/*.txt dist/assets/*.js`) and make sure nothing matches. His email and Instagram (`@oct_visuals`) are already public on the site.
- Leave out Joel's words about Oscar. Naming Joel Anich and his award is fine.
- Strip metadata from any new photo.
- Oscar has permission from every company whose name or logo appears.
- No school work before it's marked (collusion).
- Model credits must stay visible on the site (see CREDITS.md). The Eiffel Tower model was made by a friend of Oscar's and used with permission.
- Reply to Oscar in plain English, concisely. He likes precise step-by-step instructions when he has to do something himself.

## Look and feel

- Night city, warm lights, a sunset at the cliff. A consistent style matters more than realism: when something looks off, fix that one thing rather than piling on detail.
- Fonts: the inlined "Heros" family. No generic AI-looking fonts, no cramped layouts.
- Line colours: Sport `#00933C` (S), Business `#FF6319` (B), Camera `#0039A6` (C).
- It must be smooth and satisfying to scroll on phones and laptops.

## How the project is laid out

- `src/app.js` — the scene, ride camera, opening, stops, cliff, glider flight, black screen, input. Large; search before editing.
- `src/models.js` — stop models, the train, people (`buildPerson`), the first station (flags, sign, city clocks, suitcase, forecourt).
- `src/cliff.js` — the cliff, sea, New York, Paris (Haussmann blocks, Arc de Triomphe), landmarks, glider, flight path and rings.
- `src/world.js` — the city along the ride. `src/tex.js` — textures drawn in code. `src/audio.js` — sound.
- `src/page.html` — all text, cards, styles. `src/about.html` — the About page. `src/content.js` — work items. `src/viewer.js` — the Work page and viewer. `src/pages.css` — the header and panels shared by the Work, About and 404 pages: change them there, not page by page.
- `build.py` — builds `dist/`: the page, the script, fonts and landmark models in `dist/assets/` (names change with their contents, so browsers keep them for good; see `vercel.json`), plus photos, logos, files and everything in `assets/web/`.
- `assets/web/` — favicon, home-screen icon and `share.jpg`, the picture shown when the link is shared. `src/404.html` — the page for wrong addresses.
- `build_ai.py` — writes the About page, the "Ask AI about me" block, `robots.txt`, `llms.txt` and `sitemap.xml`. `SITE_URL` is at the top.
- `assets/models/*.glb` — the Eiffel Tower, Statue of Liberty and stadium, packed by `tools/pack-night.mjs`. They are **quantized, not meshopt-compressed**, so they need no decoder.
- `site/` — the finished files that Vercel serves (`vercel.json` points to it).
- `assets-src/` — original model packs (Kenney, CC0, plus the landmarks), kept for later.
- The branch `lowpoly-city` holds an abandoned low-poly experiment. Oscar preferred this night version.

## Build, preview, check, publish

1. `npm install` (first time only), then `npm run preview` and open http://localhost:5173. Check changes in a real browser on laptop and phone sizes.
   The preview builds once when it starts; restart it to see a change in `src/`.
2. Checks live in `tests/` and use Playwright (`pip install playwright && playwright install chromium`). On a Mac with Chrome they run on the graphics card; pictures go to `shots/`. Run them one at a time. The important ones:
   - `tests/cliff_live.py` (add `phone` for the phone version): boarding, cliff, run, jump, flight and the black screen
   - `tests/board_live.py`, `tests/ui.py`, `tests/modes2.py`: the ride, the interface, the Work page
   - `tests/check_csp.py`: loads the site under strict security rules (no WebAssembly). The landmarks must still load.
   - `tests/check_overlap.py`, `tests/check_blk2.py`, `tests/check_dead.py`: nothing overlaps (buttons, text, the black screen) at many screen sizes
3. Run the privacy search above.
4. `npm run build` (copies the build into `site/`), commit, push `main`. Vercel deploys automatically. After a push, check https://oscar-charmetant-interactive.vercel.app/llms.txt loads and the change is live (hard refresh).

## Known gotchas

- **The next step is always on screen.** One white button (`#nudge`, driven by `nextStep` in app.js) says what to do and does it when pressed: board, next stop, walk to the glider, put it on. If you add a state where the site waits for the visitor, add its step there. Someone who never scrolls must be able to reach the black screen.
- **Lamps:** three.js rebuilds every lit material when the number of lights in view changes, which froze the ride for up to two seconds. Point lights added to a model are swapped for a fixed set (`lampPool` in app.js). Add them while the scene is being built, and don't add or remove lights later.
- **Warm-up:** `warm()` in app.js prepares all shaders and shapes before the first frame. Anything added to the scene afterwards needs `warm(thatObject)` or it will stutter when first seen.
- **Train windows are real openings**: `cutWindows` in models.js skips the same rounded rectangles in the shell, the black band and the inner walls. Change the window list in `car()` and they all follow.
- **Stops** go studies first, then work, then sport (Oscar's choice: employers care about study most). The order in `src/page.html`, `MODELS` in app.js and `STOPS` in route.js must match.
- Oscar asked for no coloured rings around the models at the stops.
- **Edge smoothing** is set on the composer's buffers (`SAMPLES`), not on the canvas.
- After moving things in the 3D scene, check they don't hide behind the intro card or other text, and that nothing overlaps (roads through rails, boats through the train, captions over rings).
- Oscar asked for no trip ticket or stamps, and no light streaks on the water by the cities.
- Some minified colour numbers can look like phone digits to a naive search. If the privacy search matches, look at what matched before changing anything.
