# Working on Blorbit

Read [README.md](README.md) next. It covers gameplay, controls, the [file map](README.md#project-structure) and [development scripts](README.md#development-scripts).

Blorbit is a cosy browser game with no timers or fail states. Generate 3D models, textures and sound in code with Three.js and Web Audio. Keep the UI in plain HTML and CSS.

## Working agreements

- Match nearby code. Comment sparingly to explain why. Use plain British English and they/them for unknown pronouns.
- After every change, check `README.md`, `about.html` and `AGENTS.md`. Update affected instructions, controls, save details and counts in the same change.
- Commit or push only when asked. Use a short imperative commit title and append any attribution lines supplied by the harness to commits and PRs. Pushing to `main` deploys to [blorbit.io](https://blorbit.io) via GitHub Pages.

## Run and verify

Use Node 22.12+ for the full toolchain. Run `npm install` from the repo root.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite at http://localhost:5173 for manual checks |
| `npm test` | Game data, seeded layouts, progression, saves, companions, hints and production builds with monetisation on and off |
| `npm run build` | Required production build into `dist/` |
| `npm run test:browser` | Isolated Vite and Chrome on macOS or Linux for reloads, visits, rewards, panels, motion, layout, installation and offline play |

- Set `CHROME_PATH` to override Chrome for the browser suite, ad and consent checks, `node scripts/companion.mjs` and `node scripts/spot-hint.mjs`. Run these manual scripts against the dev server. Most other manual scripts expect macOS Chrome. Stop servers you start.
- Keep Puppeteer scripts in `scripts/` for module resolution. Follow `scripts/regression.mjs` for SwiftShader, page errors and startup. Seed `localStorage` before reload with `guideSeen: true`, creatures from earlier galaxies in `unlocked` and `quality: 'smooth'` for fixed resolution. Drive the game through `window.blorbit` in `src/main.js`.
- Put test screenshots in `/tmp` and remove throwaway scripts. Inspect the images and report what you checked, including any gaps in sound, close-ups or real-device coverage.

## Protect player progress

- **Never rename or reuse galaxy, biome or creature/skin IDs or find names.** Biome IDs are globally unique. Find keys are `biomeId:name`.
- A seed picks four biomes from one galaxy. Changing that galaxy's biome list or order changes saved worlds and skin shortcuts. Keep generation deterministic and append new galaxies separately.
- Preserve the `localStorage` profile (`blorbit-save-v1`) and per-galaxy planets (`blorbit-planet-v1:<galaxy>`). Keep the `wild` defaults in `src/save.js` and `src/book.js`, including migration of the legacy planet.
- Shared visits use `sessionStorage` (`blorbit-visit-v1`) and stay out of exports. Only **Keep this planet** may replace an unfinished home planet during a visit, after confirmation. Save profile rewards immediately, before sounds and animations.
- Handle restoration rewards in `src/progression.js`. `drawFind` and `drawPack` already award XP. Derive level from total XP and ranks from find counts.
- Keep skin, avatar and companion independent. The first creature joins automatically. Migrate a missing companion to the first awakened creature in unlock order. Preserve explicit `null` (solo) across reloads and later unlocks.
- Companions never paint, collect or earn XP. Reset their trail on arrival. Share the smoothed Find spot direction with the arrow for up to ten seconds of play. Keep trails and hints out of saves.

## Monetisation and privacy

- `MONETIZED` in `site.config.js` defaults on. Mark coffee links, ad UI and ad policy text with `data-monetized` so Vite strips them when disabled. Gate ad logic through `ads.enabled`. Only request AdSense H5 `reward` placements. Keep development in test mode, save once on `adViewed` and reveal after playback. Publish `ads.txt` whenever `ADS_TXT` contains seller lines, independently of `MONETIZED`. Check the builds with `npm test`.
- Use `track(name)` in `src/analytics.js`. GoatCounter counts paths only in builds with `VITE_GOATCOUNTER_URL`. Keep events anonymous and cookie-free. Update `privacy.html` and [README analytics](README.md#analytics-goatcounter) when changing what is sent.

## UI and rendering

- In `index.html`, use `--jelly` for primary actions, `--violet` for selection, `--progress` for bars, `--card-edge` for cards and packs, and `--raised` for primary, warning and danger buttons. Test `body.reduce-motion` and colourblind mode.
- Use native buttons for packs, card backs and collected finds. Keep the missing-find question mark as text so `.slot::before` can show rarity shapes. Use `.dialog-card` and `.dialog-actions` for prompts. Profile imports and planet replacements share `#replace-dialog` and default to Cancel.
- On the title screen, hide Menu and keep the other corner buttons tappable until a panel opens. Check long planet names, New planet confirmation and the Profile level display for overlap. Keep the compass above the skin icon, both in 44px buttons. On phones, align newest finds with the skin icon and fit three-digit XP gains above both buttons in both orientations. Test ad offers and the finale at 568 × 320.
- Keep the 60 fps render target when menus pause gameplay.
- Keep **Install Blorbit** in Settings only, hidden when running as an app. Test offline play against a production build over HTTPS or localhost. Include new game assets in the Workbox patterns in `vite.config.js` and keep updates waiting until all game windows close.
- The HUD and Profile share `equip`, `selectCompanion` and `skinIcon`. The HUD tabs show Classic for Skins or None for Companions, all creatures in the current galaxy (even locked ones), then other unlocked creatures. Profile only shows unlocked choices. Keep the HUD open for repeated taps and shortcuts without rotating the blob. Number keys and `-` change companions only while their tab is open.
- **iPad ground shader** — keep `smoothstep` edges ascending and clamp potentially negative `pow` bases. Removing `uDebug` or the `s1..s9` snapshots in `src/planet.js` has caused black terrain. Keep them unless tested on iPad. Use `npx vite --host` and `?debug` for on-device GPU, shader and emoji diagnostics.

## Adding a galaxy

Before implementation, get approval for a one-word compound name, icon, five biomes with a creature and sample finds each, unlock rule and any emoji constraints. Use Feastvale as a template and Seaglow for shader changes.

1. Append to `GALAXIES` in `src/galaxies.js`. Set `unlockedBy` to the previous galaxy and `unlockAt` to 0.8. Preserve ad unlocks (`save.adUnlocked`).
2. Add a block before `BIOME_IDS` in `src/biomes.js`. Each galaxy has 5 biomes, 5 creatures and 40 finds (Wildbloom has 10, 10 and 80). Each biome needs **3 common, 2 uncommon, 1 rare, 1 epic and 1 legendary** (`c c c u u r e l`). Follow the existing six named spot templates and `patchCount` of 9–10. Avoid `water` patches underwater.
3. Register each creature in `SKINS`, `CREATURE_IDS`, `BODY_STYLE` and `buildAccessories` in `src/skins.js`. Model on a unit sphere with +Y up and +Z forward. Set movement in `src/companion.js` for creatures that don't waddle.
4. Reuse props and critters where possible. Add new kinds to `PROP_KINDS` in `src/props.js` and `KINDS` in `src/critters.js`. Use `NO_DEAD` to omit withered stand-ins. Register swaying plants in `src/propLight.js` with roots at y=0. Bake rigid critter transforms for instancing. Use flying movement for swimmers (`fish` jumps).
5. Add ambient cases and `rollTimbre` per biome in `src/audio.js`, plus galaxy lighting and weather in `ATMOSPHERES` in `src/atmosphere.js`. Keep particle counts low.
6. If needed, add new terrain to `terrain()` in `src/planet.js`. For ground effects extend `style` (`sand, snow, moon, pave, cloud, sea`) and follow `aSea` through the smoothed buffer, attribute, varying and fragment shader.

### Check counts and layout

- Update all four descriptions in `index.html`. In `about.html`, update both descriptions, the spelled-out galaxy heading, galaxy cards and Collecting total. In `README.md`, add a row to [Galaxies](README.md#galaxies) with the link ID, biomes and creatures. Update galaxy, biome and find totals.
- Update the counts in `scripts/og/compose.html` and rebuild the share image. Check both advert and store captions in `scripts/advert/overlay.html`.
- Add previous creatures to the unlock list in `scripts/biome.mjs`. Update title card and Shop/Collection tab counts in `scripts/regression.mjs`. Run `npm test` and `npm run test:browser`. With Vite running, use `BIOME=meadow node scripts/biome.mjs` with each new biome ID. Inspect both dead and restored views.
- Adjust the title grid width and swipe breakpoint together. Check 1920, 1440, 1024 and 820 px and the stacked phone layout. Keep galaxy tabs scrollable without wrapping or truncation. `renderKeepingTabs` needs `position: relative` on `.galaxy-tabs` to reveal the active tab.

## Emoji and generated assets

Finds, skins (including Classic) and galaxy icons must all use distinct emoji. Before choosing each batch, replace the sample arguments below with candidates. The command prints **conflicts** including repeats within the batch. Expect `[]` before editing, then run `npm test`.

```bash
node --input-type=module - '🪇' '🪈' <<'JS'
import { BIOMES } from './src/biomes.js'
import { SKINS } from './src/skins.js'
import { GALAXIES } from './src/galaxies.js'
const icons = [...Object.values(SKINS), ...Object.values(GALAXIES)].map(x => x.emoji)
const finds = Object.values(BIOMES).flatMap(b => b.finds.map(([emoji]) => emoji))
const key = s => s.replaceAll('\uFE0F', '')
const used = new Set([...icons, ...finds].map(key))
console.log(process.argv.slice(2).filter(s => {
  if (used.has(key(s))) return true
  used.add(key(s))
  return false
}))
JS
```

- **Font** — after any emoji change, including UI text, run `scripts/emoji-font.py` using the setup in its header. Include `src/emoji.css` and `public/fonts/emoji/` with `OFL.txt`. Pages using the CSS must call `fixEmojiFont()` from `src/emojifont.js` and use `var(--system-fonts, …)` for system fallbacks. On iPhone Safari 27, check that **A page** matches **E sbix** in `?debug`. SVG glyphs can appear blank in text and forcing COLRv1 draws blocks.
- **Artwork** — keep `public/logo.webp` tile offsets aligned between the loader and `scripts/og/compose.html`. With Vite running, use `node scripts/og/compose.mjs` for `public/og-image.png` and `node scripts/guide-shots.mjs` for guide images. After editing `public/favicon.svg`, run `node scripts/og/icons.mjs`. Keep the sticker inside the central 80% circle.
- **[Social advert](README.md#making-the-social-advert)** — keep virtual-clock actions in `scripts/advert-capture.mjs`, cuts and fades in `scripts/advert.sh`, and cues in `scripts/advert-audio.mjs` in sync. Edit captions in `scripts/advert/overlay.html`. Hide ad offers and find pop-ups. Keep intermediates in `/tmp/ad`. Copy the finished video to `scripts/advert/` and the output of `scripts/store-shots.sh` to `scripts/advert/screenshots/`.
