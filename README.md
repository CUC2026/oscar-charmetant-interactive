# Oscar Charmetant — personal site

A night-time train ride through a city, built with three.js. Scroll to ride; each stop is something Oscar has done.
At the end: a clifftop at sunset, a hang glider, and a flight through his goals.

## Folders

- `site/` — the finished site, ready to serve (Vercel serves this folder as it is)
- `src/` — the code: `app.js` (scene, ride, cliff, input), `models.js` (stops, train, people), `cliff.js` (the cliff and the view),
  `world.js` (city), `tex.js` (textures drawn in code), `page.html` (text and cards), `content.js` (work items)
- `assets/` — photos, logos, files, and the three landmark models (`assets/models/*.glb`)
- `assets-src/` — original model packs, kept for later
- `tools/pack-night.mjs` — packs a landmark model for the site: geometry only, simplified, compressed
- `tests/` — the browser checks used before each publish (they expect the project at /home/claude/site)

## Build

    npm install
    npm run build      # builds dist/index.html and copies it into site/

Then commit `site/`; Vercel picks it up.

The branch `lowpoly-city` holds a separate low-poly experiment (not used).

Model credits: see CREDITS.md.
