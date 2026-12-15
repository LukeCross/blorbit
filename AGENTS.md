# AGENTS.md

Everything an agent needs to work on **Blorbit** without prior context. Read this first, then `README.md` (player-facing docs).

Blorbit is a cosy 3D browser game: a wobbly slime blob rolls around tiny planets and brings dead worlds back to life. No timers, no fail states. Everything is generated in code (no models, textures or audio files).

---

## 1. Stack and commands

- **Three.js** (r186) for rendering, **Vite** for dev/build, plain HTML/CSS UI (no framework), Web Audio API (all sound is synthesised), `localStorage` saves.
- **Puppeteer** (`puppeteer-core`, dev only) drives browser checks and screenshots. Most manual scripts target macOS Chrome with SwiftShader. The automated suite supports macOS and Linux.

Needs Node 20.19+ (or 22.12+), which is what Vite 8 requires.

```bash
npm install
npm run dev        # http://localhost:5173 (used by the manual browser checks)
npm run build      # production build into dist/ (also a quick syntax/import sanity check)
npm run preview
```

Run `npm test` for game data, progression, seed determinism, profile transfers and both monetisation builds. It also runs before Pages deploys. `npm run test:browser` starts its own Vite server and Chrome for saves, immediate reloads, visits, panels and motion. Set `CHROME_PATH` to override the Chrome executable. See section 7 for visual checks.

Deploys: pushing to `main` runs `.github/workflows/deploy.yml` (GitHub Pages, site is https://blorbit.io). Don't push or commit unless the user asks.

---

## 2. Conventions and house rules

- **Monetization flag**: `site.config.js` exports `MONETIZED` (from the `MONETIZED` env var, set in CI by the repo variable of the same name; on unless it is `false`). When false, no Buy Me a Coffee links and no ads anywhere, and `privacy.html` has no ad text. Any new coffee link, ad UI or ad-related policy text must carry a `data-monetized` attribute (elements with it are removed by the `monetized-markup` plugin in `vite.config.js`, which uses `node-html-parser`), and JS must go through `ads.enabled` (which includes the flag). Check both settings with `npm run build`.

- **Match the surrounding code**: same comment density, naming and idioms. Comments explain *why*, are sparse, and are written in plain British-ish English.
- **Galaxy names are ONE word**, a compound, like `Wildbloom`, `Citylight`, `Skyhaven`, `Sunroam`, `Seaglow`, `Feastvale`. Never two words.
- **Every emoji is unique across the whole game.** A given emoji may be used only once among: find emojis, creature skin emojis and galaxy icons. Before choosing any, compute the unused set (section 5). Creature/galaxy emojis must not duplicate a find.
- **Biome ids are globally unique** (find keys are `${biomeId}:${name}` with no galaxy prefix).
- **Never rename or reuse existing ids** (galaxy ids, biome ids, creature/skin ids, find names): they're stored in players' saves. Renaming a find name or biome id orphans saved progress.
- Each biome has exactly **8 finds: 3 common (`c`), 2 uncommon (`u`), 1 rare (`r`), 1 epic (`e`), 1 legendary (`l`)**. A startup check only enforces at least one of each, but docs and the shop assume 8 and this split.
- Each galaxy has **5 biomes, 5 creatures, 40 finds** (Wildbloom is the exception: 10/10/80).
- Commit style (see `git log`): short imperative title, e.g. `Add feastvale galaxy`, `Fix ipad resolution`. End commit messages with the attribution line the harness provides (currently `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`) and PR bodies with the harness's PR line. Only commit/push when asked.
- **After any change, re-check `README.md`, `about.html` and this file (`AGENTS.md`)** for things to add or fix: new or changed features, controls, UI, save fields, files or counts, and anything now out of date. Update them in the same piece of work, even if the change seems small. (Section 6.8 lists the extra places a new galaxy touches.)
- Use they/them for anyone whose pronouns aren't known.
- On macOS use `sed -i ''` (BSD sed); prefer a small Python script or the Edit tool for multi-line edits.
- Scripts that import `puppeteer-core` must live in `scripts/` (so Node resolves it). If you write a throwaway script, put it in `scripts/`, run it, and delete it.

---

## 3. Architecture map

```
vite.config.js / site.config.js  Build: relative paths, robots/sitemap, ads.txt, GoatCounter and `data-monetized` plugins; `MONETIZED` flag
index.html     All CSS (design tokens, HUD, panels, responsive rules), UI markup, SEO/share tags
about.html     About & how-to-play page linked from the title screen and Settings (static HTML, galaxy cards + counts are hand-written)
privacy.html   Privacy policy
src/main.js    Game loop, state, HUD, settings, world changes, saving and celebrations. Exposes window.blorbit for scripts
src/save.js    Save defaults, migrations, bitsets and profile export/import
src/progression.js  Spot, biome and planet rewards, including creature unlocks
src/input.js   Movement keys, joystick and tap steering
src/camera.js  Camera rig, shakes, zoom and orbits
src/motion.js  Live reduced motion preference (System/On/Off)
src/travel.js  Galaxy cards and shared link handling
src/book.js    Collection book, tabs and rank bars
src/profile.js Profile panel, level card, name, collapsible Skin, Companion and Avatar pickers, showcase, stats and sharing
tests/         Node game and production build regression tests
src/spotHint.js  Find spot (F or the HUD compass). Starts at the nearest unpainted spot vertex, then tracks unpainted neighbours of the previous target. The arrow and companion share a smoothed tangent direction for up to ten seconds of play. No saved state.
src/planet.js  Icosphere terrain (terrain() switch), biome layout, patches ("spots"), slime painting, GLSL ground shader, prop layers
src/galaxies.js  GALAXIES definitions, unlock rules, startup sanity checks
src/biomes.js  BIOMES: terrain, colours, props, critters, particles, patches, finds
src/props.js   PROP_KINDS: procedural low-poly prop models (instanced)
src/propLight.js  Baked vertex shading and the wind shader for restored plants
src/skins.js   SKINS (one per creature) and buildAccessories(): the creature's features
src/creature.js  Resident creatures and the shared creature model and sleep sprite
src/companion.js  One optional travelling companion. Follows recent blob positions sampled by distance rolled, or leads along the active Find spot bearing. The trail resets on arrival and isn't saved. No effects on painting, loot or XP.
src/critters.js  Instanced wandering critters (KINDS)
src/buffers.js   Upload the live prefix of a critter or particle attribute
src/atmosphere.js  Per-galaxy look: ATMOSPHERES (space colours, light, signature weather), BIOME_WEATHER overrides, Weather (one cheap particle draw call)
src/audio.js   Synthesised sound: per-biome ambient cases + rolling timbre
src/debug.js   On-screen GPU/shader/emoji font debug panel, only with `?debug` in the URL (see section 8)
src/shop.js    Card pack shop, galaxy tabs (galaxyTabs, renderKeepingTabs)
src/collection.js  Finds, rarities, pack rates (totals are computed, not hard-coded), duplicate ranks (`RANKS`, `rankFor`, `rankInfo`, `rankStops` for the segmented ring/bar colours; the fifth rank, Mastered, is the top), `estimateXp` for old saves. `drawFind`/`drawPack` pay out XP themselves
src/xp.js      XP values (`XP`), the endless level curve (`levelInfo`), titles, level-up stardust, `addXp(save, n)` + `onXp` listener (main.js drives the HUD badge/bar and the level-up toast from it)
src/ads.js     Rewarded video ads (Google Ad Manager)
src/analytics.js  track(name): anonymous GoatCounter events (see section 9); no-op without VITE_GOATCOUNTER_URL
src/{blob,look,skyfx,particles,stardust,names,noise,quality,shadow}.js  Blob, sky, ambient particles, stardust, naming (planet names, the profile's quirky player names), PRNG, quality tiers
src/emoji.css  GENERATED @font-face rules for the self-hosted emoji font (see section 5); public/fonts/emoji/ holds its woff2 files
src/emojifont.js  fixEmojiFont(): on Safari 27+ swaps the emoji faces to the COLRv1 build (its SVG glyphs draw blank in text); used by main.js and about.html
scripts/       Puppeteer helpers (screenshots, regression checks); scripts/og/ builds the share image and icons
               scripts/advert*.{mjs,sh} + scripts/advert/ build the vertical social advert (frame-stepped capture on a virtual clock, overlays, game-engine soundtrack, ffmpeg stitch); see the header of each; output goes to /tmp/ad
public/logo.webp  Jelly logo sprite sheet. The top row holds seven letters and the eyes, the bottom row holds the white borders. Each tile is 144 × 180 at 3× resolution. main.js copies the loader logo into the title heading. CSS in index.html animates the title only and respects Reduce motion. Keep the tile offsets in scripts/og/compose.html in sync with the loader and regenerate public/og-image.png after logo changes.
public/guide/  The three first-time guide screenshots (regenerate with `node scripts/guide-shots.mjs`; the `#guide` overlay is in index.html, logic near `start()` in main.js)
public/favicon.svg  Vector version of the mint “o”. Run `node scripts/og/icons.mjs` to regenerate the 180px Apple touch icon and 192px and 512px manifest icons. Keep the sticker inside the central 80% circle for maskable icons.
public/        Static files: og-image.png (share image, also the About hero), icons, manifest
```

Key facts:
- A **planet** picks **4 biomes** (`NUM_REGIONS = 4` in `planet.js`) from one galaxy. Planets are deterministic from `seed + galaxy`; each planet only shuffles its own galaxy's biome list, so **adding a galaxy never changes existing planets** (but adding/removing a biome inside an existing galaxy does).
- Saves: main save `blorbit-save-v1` (stardust, skins, finds, settings, profile `name`/`avatar`/`showcase` (three find keys), `xp` (total; level and find ranks are derived, never stored), current galaxy, restored counts, `unlocked` creature ids, `seenGalaxies`, `adUnlocked`, `guideSeen`, `spotsDone` (spots restored ever; the first-time guide and bolder spot rings use them, see `GUIDE_SPOTS` in `save.js`)); one planet save per galaxy `blorbit-planet-v1:<galaxy>`.
- `save.companion` is an awakened creature id or null for solo play. The first unlock selects a companion in `progression.js`. For older saves with no field, `save.js` picks the first creature in unlock order. Preserve explicit null across reloads and later unlocks. Profile changes are independent of avatar and equipped skin.
- Shared links use `sessionStorage` key `blorbit-visit-v1` for a temporary planet. Only Keep this planet can replace an unfinished regular save. Profile rewards still persist immediately. Save rewards before scheduling sounds and animations. The profile setting `motion` is `system` (default), `on` or `off`.
- Galaxy unlock: `unlockedBy` (previous galaxy id) + `unlockAt` (0.8 = 80% of that galaxy's creatures woken). The chain today is a straight line. Players can also unlock one by watching a rewarded video (`save.adUnlocked`).
- Unknown galaxy ids fall back to `'wild'` in `save.js` and `book.js` (`save.galaxy`, `bookTab`, planet-save migration). Don't change those.
- `window.blorbit` (bottom of `main.js`) exposes `save, newPlanet, travelTo, enterGalaxy, planet(), companion(), completeRegion(i), completePatch(k), buildSkinBar(), rollFind(biome, dir), addXp(save, n), galaxyOf(biomeId), blob, sound, shop, ...` for scripts.

---

## 4. Current galaxies

| id | Name | Icon | Biome ids (creature) | Unlocked by |
| --- | --- | --- | --- | --- |
| `wild` | Wildbloom | 🌸 | meadow (bunny), pond (frog), desert (fox), snow (penguin), grove (moth), garden (snail), shore (turtle), volcano (lizard), candy (bear), autumn (hedgehog) | open |
| `city` | Citylight | 🌆 | park (squirrel), downtown (cat), suburbs (dog), funfair (raccoon), harbour (seagull) | `wild` 80% |
| `sky` | Skyhaven | ☁️ | pastures (sheep), cliffs (goat), rainbow (unicorn), balloons (eagle), stargazer (owl) | `city` 80% |
| `safari` | Sunroam | 🦒 | savanna (lion), canopy (parrot), riverbank (hippo), bamboo (panda), outback (koala) | `sky` 80% |
| `sea` | Seaglow | 🐋 | kelp (otter), reef (pufferfish), galleon (shark), jellyglow (jellyfish), vents (squid) | `safari` 80% |
| `feast` | Feastvale | 🥘 | bakery (rooster), orchard (monkey), market (rat), veggie (pig), bazaar (camel) | `sea` 80% |
| `gloom` | Gloomhollow | 🏚️ | graveyard (ghost), mansion (bat), cauldron (witch), pumpkins (zombie), crypt (spider) | `feast` 80% |
| `stomp` | Stompridge | 👣 | fernwood (longneck), fossils (trex), iceage (mammoth), dodoisle (dodo), tarpits (sloth) | `gloom` 80% |

**Current totals: 8 galaxies, 45 biomes, 360 cards (80 + 7 × 40).** Update this table and these totals whenever you add a galaxy.

Special per-biome rendering knobs (`style` array in `biomes.js`): `[sand, snow, moon, pave, cloud, sea]`. `style[3]` = paved ground (city, markets), `style[4]` = cloud sea (Skyhaven), `style[5]` = underwater look (Seaglow). Adding a new ground-shader effect means: new vertex attribute `aX`, varying `vX`, a block in the fragment shader, a buffer filled in `planet.js` next to `cloud`/`sea`, and a new `style[n]` slot (follow how `aSea` was added).

---

## 5. Choosing unused emojis

Never guess. Compute what's taken (run from the repo root):

```python
import re
s = open('src/biomes.js').read()
sk = open('src/skins.js').read() + open('src/galaxies.js').read()
used = set(re.findall(r"\['([^'\w#][^']*)', [\"']", s)) | set(re.findall(r"emoji: '([^']+)'", sk))
st = lambda e: e.replace('️', '')          # ignore variation selectors
U = {st(u) for u in used}
want = "🥐 🥖 ...".split()                         # your candidates
print([w for w in want if st(w) in U])           # must print []
```

- Check **finds, skin emojis and galaxy emojis** together (all three are in those two reads).
- Beware filter mistakes when enumerating free emojis: substring filters on Unicode names can accidentally drop valid candidates (e.g. "EAR" drops the globes, "FACE" drops animal faces). Cross-check by hand.
- Recompute availability for each batch. Gloomhollow and Stompridge already use many spooky and prehistoric emojis. Run `npm test` to check uniqueness after editing.
- **Emojis are drawn with a bundled font** (Noto Color Emoji, trimmed to the emojis in the source) so they look the same on every device. After adding or changing any emoji (finds, skins, galaxy icons, UI text), regenerate it and commit `src/emoji.css` and `public/fonts/emoji/` (including `OFL.txt`, the font's licence, which the script refreshes and which must ship with the font):
  ```bash
  python3 -m venv /tmp/fv && /tmp/fv/bin/pip install fonttools brotli lxml   # once
  /tmp/fv/bin/python scripts/emoji-font.py
  ```
  An emoji missing from the subset silently falls back to the device's own emoji font (not broken, just inconsistent). Text symbols (arrows, ticks, ▶) are deliberately excluded. Browsers download COLRv1 (Chrome/Firefox, and Safari 27+ via `src/emojifont.js`) or OpenType-SVG (Safari 26 and older) builds, ~450 KB / ~1 MB for everything. macOS Safari 26.6 was verified (SVG build) via `safaridriver` (needs Safari > Settings > Developer > Allow remote automation). Safari 27 (iOS 27) draws the SVG build blank in page text (canvas still works, so a canvas check can't catch it) but draws COLRv1 while `font-tech(color-COLRv1)` says no; Safari 26 is the reverse. So `src/emojifont.js` detects Safari 27 with `CSS.supports('selector(:heading)')` and replaces the emoji `@font-face` rules with COLRv1 `FontFace`s (Chrome treats `@font-face` rules as read-only from script). Any new page that uses `emoji.css` must call `fixEmojiFont()` too. The `?debug` panel shows which build is in use, with test rows for each build.
- Multi-codepoint emojis (ZWJ sequences like 🏴‍☠️) work but check they render and compare after stripping `️`.

---

## 6. How to add a new galaxy (full checklist)

Use Feastvale (`git show <sha>` for "Add feastvale galaxy") as the template for a no-new-shader galaxy and Seaglow for one that adds a shader effect.

### 6.0 Plan first
Pitch to the user before implementing when asked: one-word name, icon, 5 biomes (each with creature + sample finds), unlock rule (normally the previous galaxy at 80%), and note any emoji constraints. Get approval, then write all 40 finds with rarities.

### 6.1 `src/galaxies.js`
Add an entry to `GALAXIES` after the last one:
```js
feast: {
  name: 'Feastvale', emoji: '🥘',
  blurb: '...short one-liner...',
  art: ['#ffd8a8', '#ffb8c8'],            // gradient of the picker card
  biomes: ['bakery', 'orchard', 'market', 'veggie', 'bazaar'],
  // unlocked by waking 80% of Seaglow's creatures (4 of 5)
  unlockedBy: 'sea', unlockAt: 0.8,
},
```
Startup checks reject unknown biomes, biomes shared across galaxies, unassigned biomes and missing rarities. `checkSkins` warns about missing skins. Run `npm test` to check the exact rarity split and emoji uniqueness.

### 6.2 `src/biomes.js`
Append a `Object.assign(BIOMES, { ... })` block before `export const BIOME_IDS`, with a header comment. Per biome:
```js
id: {
  name, creature: '<skin id>', weight, terrain: '<terrain case in planet.js>',
  dead: 0x..., alive: 0x..., sky: ['#top', '#bottom'], style: [sand, snow, moon, pave, cloud, sea],
  small: [[propKind, densityPerVertex], ...],     // scattered everywhere
  big: [[propKind, density], ...],                // sparse landmarks
  critters: [[kind, count], ...],
  particles: [[colours...], gravity (negative rises), rate/sec],
  patches: [ 6 named spots ],   // { name, shape: 'blob'|'path', ...S|M|L (size), center?: true, rFrac?, water?, emissive?, pave?, dead, alive, props: [[kind, density, 'any'|'rim'|'inner']], critters }
  patchCount: 9-10,
  finds: [[emoji, 'Name', 'c'], ... 8 entries],
}
```
Existing terrains: `rolling gentle basin dunes peaks beach volcano bumps city islands cliffs hillocks` (see `terrain()` in `planet.js`; add a case there for a new one). Reuse existing prop and critter kinds where they fit; list kinds with `grep -oE "^  [a-zA-Z]+: \{$" src/props.js`.

### 6.3 `src/props.js` (new props)
Add kinds to `PROP_KINDS` before the closing `};` (above `NO_DEAD`). Shape: `{ scale: [min, max], parts: () => [{ geo, mat, color? }] }`. Helpers at the top: `lambert`, `unlit` (glowing, blooms), `pick([...])` / `fromGround(lo, hi)` (per-instance tint), `merge`, `box`, `rbox`, `lathe`, `rod`, `radial`, `stripes`. Use `mat: lambert(0xffffff)` plus a `color` function when you want per-instance colour variety. Tiny/plentiful kinds that shouldn't get a withered stand-in go in `NO_DEAD`. `shadeProp` uses each part's normals and the whole model's height map to bake vertex colours. Register flexible plants in `stems` or `trees` in `src/propLight.js` for wind, keeping the root at y=0. The returned sway strength expands the horizon culling bound. `Planet.shadeFoot` bakes contact shadows for larger props into the terrain palettes.

### 6.4 `src/skins.js` (one skin per creature)
1. Add `id: { name: 'X Blob', emoji, body: 0x..., slime: 0x... }` to `SKINS`.
2. Add the id to `CREATURE_IDS`.
3. Add it to `BODY_STYLE` (`fur`, `soft`, `gloss`, `gummy`) so the body material matches.
4. Add an `if (id === '...') { ... }` branch inside `buildAccessories` (before the final `g.userData.animate = ...`). Helpers: `mesh`, `sphere`, `roundedCone`, `taperedTube` + `tubeGroup`, `onSurface`, `surfacePatch`, `gradient`; push per-frame motion with `anims.push((t) => ...)`. Model in unit-sphere space: body radius 1, +y up, +z forward; eyes sit on top of surface patches.
5. Choose a movement style in `src/companion.js` if the creature flies, floats, hops or slides. Other creatures waddle.
6. Gotcha: `mesh.scale.set(...)` returns a Vector3, not the mesh. Create the mesh in a const, set the scale, then `g.add(it)`.

### 6.5 `src/critters.js` (only if you need a new critter)
Add to `KINDS` (`flying`, `speed`, `hover`, `turn`, `build()` returning `{ g, wings?, glow? }`). `fish` is a jumper that leaps out of water; use a flying critter for things that swim around. Flying critters gather briefly on restoration and disperse. Awake creatures watch the blob, greet a matching skin and nod at passing critters. Each species is built once and instanced. Bake rigid transforms into the geometries and use the wings helper for flapping parts. Give the kind a `palette` and use `TINT` for parts that vary in colour per animal.

### 6.6 `src/audio.js`
Add a `case '<biomeId>':` per biome in the ambient switch (above `default:`), and an entry per biome in the `rollTimbre` object in `setBiome` (`[filter centre, Q, low thump]`). Helpers: `this.tone`, `this.noiseBurst`, `this.birdChirp`, `midi`, `pentaStep`.

### 6.6b `src/atmosphere.js`
Add an `ATMOSPHERES[<galaxy id>]` entry (spread `...base`, override star/nebula/planet colours, `sun`/`hemi*` light, `halo`, `weather`). Weather kinds live in `WEATHER`; per-biome overrides go in `BIOME_WEATHER`. A galaxy without an entry falls back to Wildbloom's look. Keep particle counts small (weather is scaled down on the Smooth tier).

### 6.7 `src/planet.js` (only for new terrain or shader effects)
New terrain: a `case` in `terrain()`. New ground effect: follow the `aSea`/`aCloud` pattern (attribute, varying, fragment block, `style[n]` slot, buffer with `smooth()`, `setAttribute`).

### 6.8 Counts, docs and generated images: every place that changes
After adding a galaxy, update ALL of these (numbers are galaxies / biomes / cards = 8 / 45 / 360 at time of writing; new totals = biomes + 5, cards + 40, galaxies + 1):

| File | What to change |
| --- | --- |
| `index.html` | **4 occurrences** of "Bring N biomes back to life ... collect N cards." in `meta description`, `og:description`, `twitter:description` and the JSON-LD `description` (lines ~8, 21, 29, 40). |
| `about.html` | `meta description` and `og:description` ("restore N biomes across N galaxies ... collect N cards"); add a new `<div class="galaxy">` card (emoji + name, one-line blurb, `<ul>` of 5 biomes with creature emojis) after the last one; the "There are **N cards**" sentence in the Collecting section. |
| `README.md` | Galaxies bullet list (add a bullet with name, biome themes, "5 creatures and 40 finds", the unlock sentence); the biome/creature table (add two columns "X biome \| Creature" and fill the first five rows; keep the separator row's column count in step); the Finds sentence ("80 in Wildbloom, 40 each in ..."); the `biomes.js` line in the project structure ("The N biome definitions"). |
| `scripts/og/compose.html` | The chips line: "N galaxies", "N biomes", "N cards to collect". |
| `public/og-image.png` | **Regenerate** after editing compose.html: start `npm run dev`, then `node scripts/og/compose.mjs` (writes `public/og-image.png`; also the About page hero). To also change the planet photo, run `node scripts/og/capture.mjs`, copy a frame to `scripts/og/planet.png`, then compose. |
| `scripts/biome.mjs` | Its test save's `unlocked` array must include every creature of the earlier galaxies so the new galaxy isn't locked when you screenshot it (add the previous galaxy's 5 creature ids) and update its comment. |
| `scripts/regression.mjs` | Update the expected number of title cards and the Collection and Shop tab counts. |
| `AGENTS.md` | Section 4 table and totals. |

Quick finder for stragglers (zsh-safe):
```bash
grep -rnE "[0-9]+ biomes|[0-9]+ galaxies|[0-9]+ cards|biome definitions" index.html about.html README.md scripts/og/compose.html
```
`src/collection.js` totals, the shop/collection tabs, the title picker and the skin picker are computed from `GALAXIES`, so they need no edits.

### 6.9 UI layout that depends on the number of galaxies (check every time)
- **Title galaxy picker** (`index.html`): `#title .galaxy-cards { width: min(1700px, 94vw) }` is sized so all cards fit one row on a wide desktop (title cards are `minmax(200px, 1fr)`; 8 cards need ~1700px). With more galaxies, raise that width and the `@media (min-width: 721px) and (max-width: 1810px) and (min-height: 501px)` upper bound (single swipeable row, `grid-auto-columns: 250px`, `width: 88vw`, scroll-snap) so the swipe row covers every width where they no longer fit. Phones (<=720px) use a stacked list. Verify at 1920, 1440, 1024 and 820 wide.
- **Shop and collection galaxy tabs** (`.galaxy-tabs`): never wrap or truncate; they scroll sideways, and `renderKeepingTabs` (in `shop.js`, used by the shop and `renderBook` in `book.js`) preserves scroll position and reveals the active tab. Keep `position: relative` on `.galaxy-tabs` (the reveal math uses `offsetLeft`).
- **Jelly UI** (`index.html`). Use `--jelly` for primary actions, `--violet` for selected controls and `--progress` for the planet and XP bars. Keep the missing find question mark in `src/book.js` as text so colourblind rarity shapes can use `.slot::before`. Check new animations with `body.reduce-motion`.
- **Skin picker** (`#skins`). The bottom-right button shows only the equipped skin icon. Opening `#skin-menu` pauses play and turns the blob towards the camera with `Blob.previewSkin`. Keep the grid open and update selection in place for repeated taps and keyboard shortcuts. Restore the roll angle on dismissal. The grid shows Classic, the current galaxy's creatures (including locked ones), then skins unlocked elsewhere. Number keys `1-9`, `0` map to the current galaxy's creatures. Profile → Skin lists Classic and all unlocked creatures. Both pickers call `equip` in `main.js` to change `save.equipped` independently of companion and avatar. Both use `skinIcon` from `src/skins.js` for the Classic Goo face. Plain-text shares still use the droplet.
- **Level display** is the profile button itself (`#profile-btn`: avatar, `#lv-badge`, `#lv-fill`, `#lv-text`; tap = profile), so there is no separate level button. From 1300px wide it is a pill with the badge and bar beside the avatar (XP text from 1500px); narrower, and on phones, it stays a round avatar button with a small level tag and a thin bar along the bottom. `#xp-gain` (the floating "+N XP") is its own fixed element: under the right-hand buttons on desktop, 8px above the skin icon on phones in both orientations. The mobile popup uses 14px text and 6px 10px padding to leave room for three-digit gains alongside find cards. On compact screens, keep `#finds` and `#skins` on the same bottom inset in both orientations. Cards are prepended, so `column-reverse` keeps the newest at the bottom left. The right-hand group is the widest thing in the top row, so check it against the centred planet card.
- **Corner buttons** (`#hud-left` has Menu, Shop with the stardust balance, and Collection. `#hud-right` has Profile, Settings and sound.) Only Menu hides on the title screen via `body.on-title`. Keep the others tappable above the title layer until a panel opens.
- **Dialogs and cards**. Use `.dialog-card` and `.dialog-actions` for centred prompts. Check both video choices and the five-action finale at 568 × 320. Profile imports and planet replacements share `#replace-dialog` and default to Cancel. Keep unopened packs, card backs and collected finds keyboard-operable with native buttons. Use `--card-edge` for packs, card backs and galaxy cards, and `--raised` for primary, warning and danger buttons.
- **Top HUD** (`#hud-top`): between 721px and 1100px wide (tablets) the planet card is dropped below the corner buttons (`top: 72px`, with `#biome-label` and `#finds` pushed down). On compact screens the centred card fits its widest row. At 720px wide or less it sits below the corner buttons, even in landscape. On wider landscape phones leave space on both sides for the controls. Check long planet names and the New planet confirmation.

---

## 7. Verifying work

1. `npm run build` must pass (it also catches bad imports). The galaxy data checks in `galaxies.js` run at runtime, so a page load is the real test for data errors.
2. Start the dev server: `npx vite --port 5173 &` (kill it afterwards: `pkill -f "vite --port 5173"`).
3. **Render each new biome**, before and after restoring: `BIOME=<id> node scripts/biome.mjs` writes `/tmp/blorbit-<id>-dead.png` and `-restored.png` (~15s each; run biomes in parallel with `&` + `wait`). Look at them. A `[pageerror]` line means a runtime error. Auto uses Smooth materials and adjusts the 3D pixel ratio from 0.7 to 1.25 during play, capped at device resolution. It can reduce weather and distant critters under sustained load. Set `quality: 'smooth'` in test saves for fixed resolution. The 3D background targets 12 fps in the galaxy picker, skin picker, Shop, Collection, Settings and Profile.
4. Check the **title screen** with all galaxy cards at several widths (see 6.9), and the shop/collection tabs (`#shop .galaxy-tabs`, `#book .galaxy-tabs`).
5. Run `node scripts/companion.mjs` against the dev server to check first unlock, Profile selection, following, reactions, naps and travel. Screenshots go to `/tmp/blorbit-companion-*.png`. With the dev server running, `node scripts/spot-hint.mjs` checks the last spot, reduced motion and HUD layout and writes desktop and phone screenshots to `/tmp/blorbit-hint-*.png`.
6. Other helpers in `scripts/` (many are older, galaxy-specific regression checks): `galaxycheck.mjs`, `shot.mjs`, `mobilecheck.mjs [portrait|landscape]`, `propbooth.mjs` (props restored vs withered), `creaturebooth.mjs` / `skinbooth.mjs` (creature skins up close), `shopcheck.mjs`, `resetcheck.mjs`, `consentcheck.mjs`, `accesscheck.mjs`. Read each file's header comment for usage.
7. Honest reporting: say what you rendered and what you did not (sound, close-up skins, real devices).

### 7.1 The `scripts/` directory

The dev-only tools in `scripts/` include browser checks, asset generators and shell scripts. Read the script header for usage.

Shared conventions (copy them for a new script):
- For manual game checks, use the dev server on `:5173`; launch macOS Chrome from `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` with `headless: 'new'`, and `--use-angle=swiftshader --enable-unsafe-swiftshader` when WebGL is needed (the OG and overlay scripts only render HTML, so they skip it).
- Seed a save through `localStorage.setItem('blorbit-save-v1', JSON.stringify({ unlocked: [...], guideSeen: true, v: 3 }))`, then reload. `unlocked` must list the earlier galaxies' creatures or later galaxies stay locked. `scripts/biome.mjs` has the list to copy. Put `guideSeen: true` in so the first-time guide doesn't cover the screen.
- Wait for `#title-galaxies .galaxy-card`, then drive the game through `window.blorbit` (`newPlanet(seed, galaxy)`, `enterGalaxy`, `completeRegion(i)`, `blob.placeAt(pos, dir)`, `keys.up = true`...). Hold keys by setting `window.blorbit.keys`; `page.keyboard` works too.
- Add `page.on('pageerror', ...)` so a runtime error is visible. Output goes to `/tmp`, never into the repo.
- Scripts must live in `scripts/` so Node resolves `puppeteer-core`. Throwaway scripts: write, run, delete.

Groups:
- **Browser regression suite** — `npm run test:browser` runs `regression.mjs` with its own Vite server. Run `node scripts/companion.mjs` and `node scripts/spot-hint.mjs` separately against the dev server. All three accept `CHROME_PATH`.
- **Screenshots of one thing**: `biome.mjs`, `shot.mjs`, `propbooth.mjs`, `creaturebooth.mjs`, `skinbooth.mjs`, `guide-shots.mjs` (the only one that writes into the repo, `public/guide/`).
- **Regression checks** (older, each tied to a feature): `galaxycheck`, `shopcheck`, `finaleshopcheck`, `resetcheck`, `resumecheck`, `consentcheck`, `adcheck`, `galaxyadcheck`, `privacycheck`, `accesscheck`, `mobilecheck`, `tapsteercheck`, `menucheck`, `loadercheck`, `qualitycheck`, `raritycheck`, `rollcheck`, `spotcheck`, `warpcheck`, `skycheck`/`skycheck2`, `camcheck`, `polishcheck`, `tipcheck`, `titletimeline`. They need no output beyond their own logging, but they are not run automatically, so they can drift; treat a failure as "check whether the script is stale" before assuming the game broke. A static check of the element ids they use found none missing at the time of writing.
- **Share image and icons**: `og/` (see README, "Regenerating the share image").
- **Build tooling**: `emoji-font.py` (section 5).
- **Social advert** (vertical 20s video): `advert-capture.mjs`, `advert-overlays.mjs`, `advert-audio.mjs`, `advert.sh`, `advert/overlay.html`. See below.

#### The advert pipeline
Needs `ffmpeg` (`brew install ffmpeg`) and network access (the overlays load Google Fonts). With the dev server up:
```bash
node scripts/advert-capture.mjs [clip ...]   # a pack book skins b; no args = all (~7 min). Frames: /tmp/ad/<clip>/%04d.png
node scripts/advert-overlays.mjs             # captions, logo pill, end card -> /tmp/ad/ov-*.png (transparent 1080x1920)
node scripts/advert-audio.mjs                # soundtrack -> /tmp/ad/advert.wav
./scripts/advert.sh                          # stitches everything -> /tmp/ad/blorbit-advert.mp4
```
How it works, and the traps:
- **Virtual clock.** `advert-capture.mjs` replaces `performance.now`, `requestAnimationFrame`, `setTimeout` and CSS animations with a clock that only moves when the script calls `__step(ms)`, then screenshots. Output is deterministic and independent of how slow SwiftShader is. The virtual `setTimeout`/animation part only turns on after the title is up (`__virtual()`), so the loader isn't affected. Anything that depends on real time (audio, video elements, `Date.now`) is not covered.
- **Clips** are entries in `CLIPS`: `galaxy`/`biome` (a planet is searched by seed until it has that biome), `back` (how far behind the biome centre the blob starts), `hold` (seconds the up key is held), `region` (when `completeRegion` fires), `setup`/`actions`/`cleanup` (JS strings run in the page at given times) and `show` (HUD ids to keep visible; the rest of the HUD is hidden so captions have room). The pack and book clips use the real shop and collection UI; the pack's three cards are hand-picked via `__cards`, and the book is pre-filled via `__fillSea`.
- **Timing is duplicated on purpose in three places**: clip start offsets and caption fades in `advert.sh`, in-clip action/restore times in `advert-capture.mjs`, and cue times in `advert-audio.mjs` (which runs the game's own `Sound` class from `src/audio.js` on an `OfflineAudioContext`, with `sound.now` overridden so each sound can be scheduled). Change a clip length or offset and update all three. Beat-grid cues sit on `2.8 + 0.5k` seconds.
- **Captions** sit in the sky above the planet (`top: 240px`); the book clip needs the `.cap.top` pill because its sheet fills the screen.
- **Hide anything that isn't ours to advertise**: the "🎬 Free" video buttons are hidden in the capture, and find pop-ups (`#finds`) are hidden because they clutter the corner. `window.blorbit.buildSkinBar` is exposed only for this.
- The clips are not byte-for-byte reproducible when re-rendered (the game uses `Math.random` for particles and critters).
- Only the scripts, the latest finished video (`scripts/advert/blorbit-advert.mp4`) and the eight app store screenshots (`scripts/advert/screenshots/`, built by `scripts/store-shots.sh`, which writes to `/tmp/ad/store`) are committed; copy new renders over them when the advert changes. Frames, overlays and audio in `/tmp/ad` are not.

---

## 8. Gotchas collected so far

- Locked galaxies can't be entered by `enterGalaxy`; test saves must list earlier creatures in `unlocked` (see `scripts/biome.mjs`).
- Water patches (`water:`) lower terrain and fill with water on restore; don't use them in underwater biomes.
- `emissive` patches glow when restored; `pave` makes slab-patterned ground; both are per-patch knobs.
- `NUM_REGIONS` is 4 and the player's progress counts 4 biomes per planet; the "N of the M friends" unlock text is generated from data.
- The README and about page are hand-maintained marketing/docs: counts there do not update themselves.
- Shader hygiene for iOS/iPad GPUs (a black ground was reported there): keep `smoothstep` edges in ascending order and never pass `pow` a possibly negative base (clamp it).
- The ground fragment shader (`planet.js`) deliberately keeps its `uDebug` branch and `s1..s9` snapshots: with them removed the planet rendered black on an iPad, with identical maths. Don't strip them without testing on an iPad.
- Debugging on a device with no console: open the game with `?debug` (e.g. `http://<lan-ip>:5173/?debug`) for an on-screen panel (`src/debug.js`) showing the GPU, its limits, any console/shader errors, a button that cycles the ground shader through single inputs, and the emoji font's state (which build loaded, plus page-text test rows for the bundled, system, SVG and COLRv1 fonts). Run the dev server with `npx vite --host` to reach it from another device.
- Don't commit generated screenshots from `/tmp`; the committed generated assets are `public/og-image.png`, `scripts/og/planet.png`, the advert video `scripts/advert/blorbit-advert.mp4` and the store screenshots in `scripts/advert/screenshots/`.

---

## 9. Analytics (GoatCounter)

- `src/analytics.js` exports `track(name)`. GoatCounter has no event properties, so detail lives in the name (counted in its dashboard as paths). The `goatcounter` plugin in `vite.config.js` injects its script into every page (page views) only in builds with `VITE_GOATCOUNTER_URL` set (repo variable `GOATCOUNTER_URL`); dev and puppeteer runs send nothing.
- Events: `find/<biome>/<name>` (every draw, in `drawFind`), `first-play`, `skin/<id>`, `galaxy-unlocked/<id>/<creatures|video>`, `planet-restored/<galaxy>`, `planet-new/<galaxy>`, `galaxy-entered/<id>`, `level-up/<n>`, `find-mastered/<biome>/<name>`, `biome-restored/<biome>`, `creature-woken/<creature>`, `pack/<type>` and `pack/free-video`, `ad-offer/<pack|galaxy>`, `ad-watched/<pack|galaxy>`, `setting/<quality|colorblind|touch|autoroll>/<value>`, `coffee-click`.
- No cookies, no ids. If you add events or change what's sent, update `privacy.html` and README's Analytics section. Renaming a find or id splits its counts.
