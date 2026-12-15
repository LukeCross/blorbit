# Blorbit

A cosy little 3D browser game about a wobbly alien water blob who rolls around tiny planets, leaving a trail of slime that brings dead worlds back to life.

No timers, no fail states, no rush. Just rolling, restoring and collecting, with plenty of satisfying pings along the way.

Everything runs in the browser: there's no server, no account and no downloads. Progress is saved locally on your device.

---

## How the game works

### Restore the planet
Each planet starts grey and withered. Wherever your blob rolls, it leaves a glistening slime trail. The slime fades into life: grass sprouts, flowers pop up, trees regrow, ponds refill and critters return.

### Galaxies
When you boot the game you **choose your galaxy**. Each galaxy is its own set of biomes, creatures and collectibles:

- **🌸 Wildbloom:** 10 wild biomes, 10 creatures and 80 finds. Open from the start.
- **🌆 Citylight:** 5 city biomes, 5 creatures and 40 finds. Abandoned grey streets light back up: windows glow, awnings unfurl and the traffic returns. It **unlocks once you've woken 8 of the 10 Wildbloom creatures** (80%).
- **☁️ Skyhaven:** 5 sky-island biomes, 5 creatures and 40 finds. Grassy islands drift in a sea of cloud that's grey and stormy until you restore it, then soft and sunlit. It **unlocks once you've woken 4 of the 5 Citylight creatures** (80%).
- **🦒 Sunroam:** 5 biomes (savanna, jungle, river, bamboo and outback), 5 creatures and 40 finds. Dusty, withered ground warms back to gold and green. It **unlocks once you've woken 4 of the 5 Skyhaven creatures** (80%).
- **🐋 Seaglow:** 5 sea-floor biomes (kelp, coral, a wreck, glowing jellies and deep vents), 5 creatures and 40 finds. The water starts murky and dim, then comes alive with caustic light and glow as you restore it. It **unlocks once you've woken 4 of the 5 Sunroam creatures** (80%).
- **🥘 Feastvale:** 5 food biomes (bakery, orchard, noodle night market, veggie farm and spice bazaar), 5 creatures and 40 finds. Cold, dull ground warms to gold and starts to steam as you restore it. It **unlocks once you've woken 4 of the 5 Seaglow creatures** (80%).
- **🏚️ Gloomhollow:** 5 spooky-but-cosy biomes (misty graveyard, haunted mansion, cauldron swamp, pumpkin lane and cobweb crypt), 5 creatures and 40 finds. Grey, bare ground turns moonlit purple and mossy green, with candlelit windows and friendly wisps. It **unlocks once you've woken 4 of the 5 Feastvale creatures** (80%).
- **👣 Stompridge:** 5 prehistoric biomes (fern jungle, fossil canyon, ice age tundra, dodo lagoon and bubbling tar pits), 5 creatures and 40 finds. Dull, bare ground greens up and warms to sunset colours, with hatchlings and pterosaurs moving in. It **unlocks once you've woken 4 of the 5 Gloomhollow creatures** (80%).

Where rewarded videos are available, choose **🎬 Watch a video to unlock** on a locked galaxy card. Watching to the end unlocks that galaxy for good. Skipping leaves it locked.

Travel between unlocked galaxies is **free**. Tap the galaxy icon next to the planet name or press `G`, or go **🏠 Menu** (top left, also on the planet-restored screen) to get back to the galaxy picker. The galaxy picker pauses play. Each galaxy keeps its own half-finished planet, so you can leave one and come back to it later. Your stardust, skins and collection are shared across every galaxy, so a cat can roll around Wildbloom.

### First-time help
A new player gets a three-card guide (screenshots from `public/guide/`, rebuilt with `node scripts/guide-shots.mjs` while the dev server runs) the first time they press play: look for glowing spots, roll over a whole spot, wake the creatures. Until they restore their first three spots the spot rings are bolder and pulse faster with a soft wash inside (the `uGuide` shader uniform fades out), and a "Roll onto a glowing spot" hint shows until the first one is done. Settings has a **Show guide** button to reopen it. Saved as `guideSeen` and `spotsDone`; saves from before this feature count as having seen it.

### Biomes and spots
Every planet is split into **4 biomes**, picked at random from its galaxy:

| Wildbloom biome | Creature | | Citylight biome | Creature | | Skyhaven biome | Creature | | Sunroam biome | Creature | | Seaglow biome | Creature | | Feastvale biome | Creature | | Gloomhollow biome | Creature | | Stompridge biome | Creature |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bunny Meadow | 🐰 Bunny | | Plaza Park | 🐿️ Squirrel | | Cloud Pastures | 🐑 Sheep | | Golden Savanna | 🦁 Lion | | Kelp Forest | 🦦 Otter | | Bakery Village | 🐓 Rooster | | Misty Graveyard | 👻 Ghost | | Fern Jungle | 🦕 Longneck |
| Sleepy Pond | 🐸 Frog | | Neon Downtown | 🐱 Cat | | Windmill Cliffs | 🐐 Goat | | Parrot Canopy | 🦜 Parrot | | Coral Reef | 🐡 Pufferfish | | Orchard Lane | 🐒 Monkey | | Haunted Mansion | 🦇 Bat | | Fossil Canyon | 🦖 T-Rex |
| Dusty Dunes | 🦊 Fox | | Sleepy Suburbs | 🐶 Dog | | Rainbow Falls | 🦄 Unicorn | | Hippo River | 🦛 Hippo | | Sunken Galleon | 🦈 Shark | | Noodle Night Market | 🐀 Rat | | Cauldron Swamp | 🧙 Witch | | Ice Age Tundra | 🦣 Mammoth |
| Frosty Peaks | 🐧 Penguin | | Funfair Pier | 🦝 Raccoon | | Balloon Meadow | 🦅 Eagle | | Bamboo Highlands | 🐼 Panda | | Jellyglow Gardens | 🪼 Jellyfish | | Veggie Valley | 🐖 Pig | | Pumpkin Lane | 🧟 Zombie | | Dodo Lagoon | 🦤 Dodo |
| Moonlit Grove | 🦋 Moth | | Dockside Harbour | 🐦 Seagull | | Stargazer's Peak | 🦉 Owl | | Red Outback | 🐨 Koala | | Abyssal Vents | 🦑 Squid | | Spice Bazaar | 🐫 Camel | | Cobweb Crypt | 🕷️ Spider | | Bubbling Tar Pits | 🦥 Sloth |
| Snail Garden | 🐌 Snail | | | | | | | | | | | | | | | | | | | | | |
| Sunny Shore | 🐢 Turtle | | | | | | | | | | | | | | | | | | | | | |
| Ember Crags | 🦎 Lizard | | | | | | | | | | | | | | | | | | | | | |
| Sugar Hills | 🐻 Bear | | | | | | | | | | | | | | | | | | | | | |
| Maple Hollow | 🦔 Hedgehog | | | | | | | | | | | | | | | | | | | | | |

Each biome has its own terrain, colours, sky tint, props, critters, ambient particles and soundscape. It's also scattered with smaller named **spots**, like a flower bed, an old dirt road, an oasis or a frozen lake. Cover 93% of a spot to clear it. You'll hear a chime, see a burst of nature and earn a collectible card plus XP.

**Looking for the last spot?** Tap **Find spot** (the compass next to the creature rings) or press **F**. A ring of light spreads from your blob and a trail of sparkles points towards the nearest unfinished spot, even on the other side of the planet. As you paint, the arrow follows the edge of your trail towards the parts you missed. The hint lasts up to ten seconds. You can ask again at any time. With Reduce motion on, the ring and drifting animation are skipped.

Clear every spot or paint 97% of the biome to restore it. At 97%, any remaining spots fill in automatically without individual spot rewards. Its sleeping creature wakes up, and you unlock that creature as a **skin** for your blob. Stop nearby to see them tilt their head, or come back wearing their skin for a little double bounce. Watch for flying critters circling a freshly restored spot before they spread out.

Restore all 4 biomes to finish the planet. Then warp to a brand new one or keep rolling around the one you just saved.

### Planets
A planet's seed and galaxy determine its name and layout. Choose **New planet** to start fresh. Once you've painted at least 2% of the planet or restored a biome, tap again within three seconds to confirm. While visiting a shared planet, the button changes to **Visiting** and opens your travel options.

### Stardust, finds and the shop
- **Stardust** ✨ is scattered in little trails across every planet. Roll over it to collect it. Levelling up pays out stardust too (see [Levels and mastery](#levels-and-mastery)).
- **Finds** are collectibles: 8 per biome (80 in Wildbloom, 40 each in Citylight, Skyhaven, Sunroam, Seaglow, Feastvale, Gloomhollow and Stompridge). Each biome has 3 *common*, 2 *uncommon*, 1 *rare*, 1 *epic* and 1 *legendary* find. You roll one every time you clear a spot, and they all live in your **Collection** book, which has a tab per galaxy.
- The **Shop** sells three card packs for each biome. It opens on your current galaxy, with a tab for every galaxy: unlocked ones let you buy their packs without travelling, and locked ones show greyed out with their unlock progress. Every pack holds 3 cards from that biome's collection, and promises at least one card of a certain rarity:

| | Common | Uncommon | Rare | Epic | Legendary | Guarantee |
| --- | --- | --- | --- | --- | --- | --- |
| Clearing a spot | 52% | 27% | 13% | 6% | 2% | – |
| 🃏 Card pack (✨25) | 52% | 27% | 13% | 6% | 2% | 1 uncommon or better |
| 💎 Shiny pack (✨75) | 15% | 30% | 30% | 18% | 7% | 1 rare or better |
| 🔮 Prism pack (✨150) | – | 14% | 38% | 32% | 16% | 1 epic or better |

These are the base odds per card. If neither of the first two cards reaches the guaranteed rarity, the third is drawn from that rarity or higher. That gives you a **6.5%** chance of at least one legendary in a Card pack, **20.7%** in a Shiny pack and **45.4%** in a Prism pack. On average, getting your first legendary costs about ✨387, ✨362 or ✨330 respectively.

### Levels and mastery
Earn **XP** by clearing spots, restoring biomes and planets, opening packs and collecting cards. There's no level cap. The Profile button in the top right shows your avatar, level and XP bar. Tap it to open your Profile.

| Action | XP |
| --- | --- |
| Clear a spot | 5 |
| Restore a biome | 40 |
| Restore a planet | 150 |
| Open a pack | 10 (Card), 20 (Shiny) or 35 (Prism) |
| New find | 10 / 15 / 25 / 40 / 80 (common to legendary) |
| Duplicate find | One third of the new find XP, rounded to the nearest whole number |
| Duplicate that ranks a find up | +20 |
| Mastering a find (top rank) | +150 |

Each level costs a little more than the last (level *n* to *n+1* takes `100 + 25n` XP) and pays out stardust (`10 + 2 × level`, at most ✨50). Your level has a title that changes as you climb, from *Puddle Blob* up to *Eternal Blorb*.

Duplicates count too: every find climbs five ranks as you collect copies: *Found → Familiar → Cherished → Treasured → Mastered* (a common find needs 1, 3, 6, 10 and 15 copies, rarer finds need fewer). In the Collection book each find has a bar along its bottom split into five coloured segments, one per rank (bronze, silver, gold, rose and a prismatic top). Finished ranks are full, the next one fills as copies arrive, so you can see both the next rank and how far Mastered is; the header lists the ranks and colours in order. Tap a find to see its rank, copy count and how many copies the next rank needs; pack cards and find pop-ups show the same colours as a segmented bar. A **Mastered** find has a full bar and a shimmering glow (it keeps its rarity colours). On the galaxy cards (title screen and travel picker) the finds ring has a thin rainbow outer ring showing how many of that galaxy's finds are Mastered. Saves from before levels existed start with XP worked out from their existing finds and restored planets.

### Free packs (and galaxies) from videos
Where rewarded videos are available, each biome row in the shop has a **🎬 Free** button. Tapping it asks *"Free Card pack?"*, shows what you'll get and the odds, and plays a short rewarded video only if you choose **Watch video**. If you watch to the end, you get a free Card pack for that biome. If you skip, nothing happens and you can try again. Videos come from Google Ad Manager (see [Rewarded video ads](#rewarded-video-ads-google-ad-manager) below).

### Creature companions
The first creature you wake joins you automatically. If you've already woken creatures, your first one comes along. In **Profile → Companion**, tap their name to pick any awakened friend or **None** to travel solo. Your choice follows you across galaxies and is saved independently of your skin and avatar.

Your companion follows your trail around bends, even when you roll backwards. Bunnies hop, moths flutter and ghosts float. Stop for a moment and your companion may investigate something growing nearby. Stay still longer and they'll curl up for a nap. They celebrate when you clear a spot or put on their matching skin. Tap **Find spot** to have them lead the way beside the arrow. They never need feeding and leave the painting and collecting to you.

### Skins
You start as **Classic Goo**. Each creature you wake unlocks a skin with its own body colour and features like ears, shells, spines or antennae. They tumble with your blob as it rolls.

Tap your current skin’s icon in the bottom right to pause. Your blob turns to face you while you try on as many unlocked skins as you like. Pick the mint blob face to switch back to Classic Goo. Tap the icon again, tap outside the picker or press `Esc` to resume wearing your last choice. You can also change skins in **Profile → Skin**, even from the title screen. Your companion and avatar stay the same.

---

## Controls

### Keyboard (desktop)
| Key | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Roll forward/back and steer |
| `R` | Toggle auto-roll (blob keeps rolling forward; you just steer) |
| `B` | Open/close the Collection book |
| `P` | Open/close the Shop |
| `N` | Start a new planet or open visit options on a shared planet |
| `G` | Open the galaxy picker |
| `F` | Point towards the nearest unfinished spot |
| `M` | Mute/unmute |
| `-` | Equip the classic blob skin |
| `1`–`9`, `0` | Equip this galaxy's creature skins, in order (if unlocked) |
| `Tab` then `Enter` or `Space` | Open a pack, flip a card or inspect a collected find |
| `Esc` | Cancel a replacement or close the guide, an offer, the Shop, Collection, galaxy picker, skin picker, Profile or Settings |

Pick a galaxy on the title screen to start, or press `Enter` to jump back into the galaxy you were last in or start the offered shared visit. Your stardust, the Collection and the Shop (`B` / `P`) are also available from the title screen, so you can spend stardust before loading a planet.

### Touch (phones and tablets)
- **Tap sides** (default): your blob rolls forward by itself. **Hold the left or right half** of the screen to turn; the turn starts gentle and builds up the longer you hold. Quick taps give a small nudge, and both thumbs down goes straight.
- **Joystick** (optional, in Settings → Touch controls): **drag anywhere** to use a virtual joystick. Push up to roll forward and left/right to steer.
- Tap the icons in the top bar for the Collection, Shop, Profile, Settings and sound. The auto-roll toggle appears when using the joystick. Profile has your level and XP, your quirky name (re-roll it as often as you like), separate **Skin**, **Companion** and **Avatar** sections, three showcase slots for your favourite finds, and your stats overall and per galaxy. **Share** opens a ready-made "come and play" message with your name, progress, favourite finds and the game's link, with a Copy button.
- Tap your skin icon in the bottom right to try on skins. Tap it again to resume playing.

### Settings
- **Reduce motion** follows your device by default (*System*). Choose *On* or *Off* to override it. It stops camera shake, zoom kicks, brief slowdowns, flashes, swaying plants and UI animations, and reduces particle bursts. The letters on the title screen stay still and the blob in the “o” stops blinking. Galaxy cards no longer tilt on hover, buttons stay still and progress bars update instantly.
- **Graphics:** *Auto* (default), *Smooth* or *Pretty*. See [Performance](#performance) below.
- **Touch controls** (touch devices only): *Tap sides* or *Joystick*.
- **How to play:** Choose *Show guide* to replay the first-time guide or *About Blorbit* to open the full instructions in a new tab.
- **Turning sensitivity:** a slider from 40% to 160% that scales how fast the blob turns.
- **Master volume:** a slider from 0% to 100% for all sound (the speaker button, or M, still mutes). Saved as `volume`.
- **Colorblind mode:** swaps meaningful colours to a blue/orange palette that stays distinct for protanopia, deuteranopia and tritanopia. It adds ✓ badges on finished biomes, a pulse on nearly-finished ones and ●/◆/▲/★ markers on uncommon/rare/epic/legendary finds, so nothing relies on colour alone. It also raises secondary text contrast above the WCAG AA guideline of 4.5:1.
- **Buy me a coffee** (when monetisation is enabled) includes a short note and a big button linking to the Buy Me a Coffee page (also linked at the bottom of the title screen). Set the URL in `index.html` (search for `buymeacoffee.com`).
- **Export / Import profile** transfers your collection, stardust, skins, companion, XP, settings and regular planets in one JSON file. Temporary visits stay in the original tab. The game asks before replacing progress on the destination device. Cancel is selected by default.
- **Reset all progress** asks for confirmation, then clears your profile, unlocks, collection, settings, saved planets in every galaxy and the current visit.

---

## Running it locally

You'll need [Node.js](https://nodejs.org/) 20.19+ (or 22.12+, which is what Vite 8 requires).

```bash
npm install      # install dependencies
npm run dev      # start the Vite dev server (http://localhost:5173)
npm test         # game rules, save transfer and both monetisation builds
npm run test:browser  # isolated Vite server and Chrome for reloads, visits, panels and rewards
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

The browser tests use installed Chrome on macOS or Linux. Set `CHROME_PATH` to use a different executable. Set `SHOTS=1` to save visit and settings screenshots in `/tmp`.

Handy URL parameters (dev or live):
- `?seed=12345` opens a temporary visit in your current galaxy. Add `&galaxy=<id>` to pick an unlocked galaxy (`wild`, `city`, `sky`, `safari`, `sea`, `feast`, `gloom` or `stomp`).
  Choose **Visit shared planet** on the title screen. Tap **Visiting** or press **N** to return to your own planet or keep the shared one. Replacing an unfinished planet requires confirmation. Visits survive a reload in the same tab. Returning home or travelling elsewhere ends the visit. Your rewards stay on your profile. Exports include your regular planets and rewards, and exclude temporary visits.
- `?debug` shows an on-screen panel with the GPU, its limits, any shader or console errors and which emoji font build is in use (with test rows for each build), for devices with no console. Run `npx vite --host` to reach the dev server from a phone or tablet on your network.

The `dist/` folder is fully static. Drop it on any static host (GitHub Pages, Netlify, Vercel, S3, etc.).

### Deploying to GitHub Pages
`.github/workflows/deploy.yml` runs `npm test`, builds the game and publishes `dist/` to GitHub Pages on every push to `main`. You can also run it by hand from the **Actions** tab.

To turn it on, open the repo's **Settings → Pages** and set **Source** to **GitHub Actions**. The game will be live at `https://<user>.github.io/<repo>/`. `vite.config.js` uses relative asset paths, so it works under any repo name.

---

## Search & sharing (SEO)

The site lives at **https://blorbit.io**, and the build is set up for search engines and link previews:

- **Page details:** every page (`index.html`, `about.html`, `privacy.html`) has a descriptive title, a meta description and a canonical link to its blorbit.io address. The canonical link stops `?seed=` links and the old github.io address counting as duplicates.
- **Link previews:** Open Graph and Twitter card tags use `public/og-image.png` (1200×630), so links shared on Discord, Reddit, X, iMessage and WhatsApp show a picture.
- **Icons:** The favicon and home-screen icons use the smiling mint blob from the “o” in Blorbit. The Apple touch icon is 180px and `public/site.webmanifest` lists 192px and 512px maskable PNGs.
- **Structured data:** a JSON-LD block marks the game page as a free, single-player web-browser video game.
- **`robots.txt` and `sitemap.xml`:** generated at build time, listing every page with the build date. The `SITE` and `PAGES` values in `vite.config.js` control them.
- **About & how to play page:** `about.html` gives search engines real text to rank, and is linked from the title screen and Settings.

**Regenerating the share image**

With the dev server running, use `node scripts/og/compose.mjs` to rebuild the share image and About page hero from `public/logo.webp` and `scripts/og/planet.png`. The layout is in `scripts/og/compose.html`. For a new planet photo, first run `node scripts/og/capture.mjs` and copy your favourite frame to `scripts/og/planet.png`.

To rebuild the three home-screen icons after editing `public/favicon.svg`, run `node scripts/og/icons.mjs`. The script adds the lilac background and sparkles.

**After the first deploy to blorbit.io:**
1. **Google Search Console** ([search.google.com/search-console](https://search.google.com/search-console)):
   - Add a **Domain** property for `blorbit.io`.
   - Google gives you a **TXT** record. Add it in Porkbun's DNS records (host blank) and click Verify.
   - Under **Sitemaps**, submit `https://blorbit.io/sitemap.xml`.
2. **Bing Webmaster Tools** ([bing.com/webmasters](https://www.bing.com/webmasters)): you can import the site straight from Search Console.
3. **Check the link preview:** paste `https://blorbit.io` into a Discord or Slack message, or into [opengraph.xyz](https://www.opengraph.xyz).

## Analytics (GoatCounter)

Anonymous, cookie-free usage counts through [GoatCounter](https://www.goatcounter.com), with no server of your own. Create a free site there, then set the repository variable `GOATCOUNTER_URL` (Settings → Secrets and variables → Actions → Variables) to its address, e.g. `https://blorbit.goatcounter.com`. Without it, builds contain no analytics, and the dev server never sends any.

Page views come from GoatCounter's script; game events go through `track()` in `src/analytics.js` and show up in the dashboard's paths list (filter by prefix, sort by count): `find/<biome>/<name>`, `first-play`, `skin/<id>`, `galaxy-unlocked/<id>/<creatures|video>`, `planet-restored/<galaxy>`, `planet-new/<galaxy>`, `galaxy-entered/<id>`, `level-up/<n>`, `find-mastered/<biome>/<name>`, `biome-restored/<biome>`, `creature-woken/<creature>`, `pack/<type>`, `pack/free-video`, `ad-offer/<pack|galaxy>`, `ad-watched/<pack|galaxy>`, `setting/<quality|colorblind|touch|autoroll>/<value>` and `coffee-click`. Test locally with `VITE_GOATCOUNTER_URL=https://x.goatcounter.com npm run build`.

## Monetization switch

`site.config.js` has one flag, `MONETIZED`, on by default. On GitHub, add a repository variable `MONETIZED` with the value `false` (Settings → Secrets and variables → Actions → Variables) and re-run the deploy; locally use `MONETIZED=false npm run dev` or `MONETIZED=false npm run build`. Turned off, the build has no Buy Me a Coffee links, no ads (even if `GAM_REWARDED_UNIT` / `ADS_TXT` are set; no `ads.txt` is published and the ad code never runs), no Privacy & cookie settings button, and the privacy policy loses its advertising sections. In the HTML pages, any element with a `data-monetized` attribute is removed by a build step in `vite.config.js` (the attribute is just dropped when the flag is on). Mark any new coffee link or ad text the same way; for a phrase inside a sentence, wrap it in `<span data-monetized>`.

## Rewarded video ads (Google Ad Manager)

Free packs and early galaxy unlocks use **Google Ad Manager rewarded ads** through the Google Publisher Tag (GPT) in `src/ads.js`.

- **Local dev** (`npm run dev`) uses `VITE_GAM_REWARDED_UNIT` when configured. With monetisation enabled and no unit set, it uses Google's public demo unit.
- **Production builds** require monetisation and a configured ad unit. Video offers appear only in supported browsers.

### Turning it on
1. **Ad Manager:** in [Google Ad Manager](https://admanager.google.com), create a rewarded ad unit for the site (Inventory → Ad units) and set up demand for it, e.g. Google AdSense/Ad Exchange or your own line items. Copy the ad unit's path, which looks like `/1234567/blorbit_rewarded`.
2. **ads.txt:** Ad Manager shows you the `ads.txt` line(s) to publish for your network.
3. **GitHub:** in the repo, add two **repository variables** (Settings → Secrets and variables → Actions → Variables):
   - `GAM_REWARDED_UNIT`: the ad unit path from step 1.
   - `ADS_TXT`: the `ads.txt` line(s) from step 2. Separate several lines with `;`. The build publishes them as `/ads.txt` at the site root.
4. **Deploy:** push to `main`, or run the workflow by hand. The build picks the variables up automatically.

You can also build locally with them set, e.g. `VITE_GAM_REWARDED_UNIT=/1234567/blorbit_rewarded ADS_TXT="google.com, pub-…, DIRECT, f08c47fec0942fa0" npm run build`.

### Things Google requires
- **Opt-in and disclosure:** players must choose to watch, and must be told the reward first. The *"Free Card pack?"* prompt does this, including the pack odds (needed because the reward is random) and a clear **No thanks**. See the [policies for ad units that offer rewards](https://support.google.com/admanager/answer/7496282).
- **Consent banner:** for visitors in the EEA, UK and Switzerland, Google requires a *Google-certified* consent tool (a CMP using the IAB's consent framework). A homemade banner doesn't qualify. The game is set up for Ad Manager's own certified tool, **Privacy & messaging**, which runs through the ad tag the game already loads:
  1. In Ad Manager, go to **Privacy & messaging** and create a **European regulations** (GDPR) message for your site. Optionally add a **US states** message for "opt out of sale/sharing".
  2. Publish them. Google then shows the right message to the right visitors, and the ad tag waits for their choice automatically.
  3. **Settings → Privacy & cookie settings** lets players change their choices, which Google requires. It only appears for visitors covered by privacy rules, as reported by Google's tool:
     - European visitors get the consent message again;
     - visitors in US states with privacy laws get Google's "Do not sell or share" dialog;
     - everyone else, or anyone whose ad blocker stops Google's tool, doesn't see the button, because there's nothing for them to change.

     To test on your live site, add `?fc=alwaysshow&fctype=gdpr` (or `&fctype=ccpa`) to the address. To test the button logic locally, run `node scripts/consentcheck.mjs`.
- **Privacy policy:** `privacy.html` is published at `/privacy.html` and linked from the title screen and Settings. The contact name and email are filled in; the build warns if a `[YOUR …]` placeholder ever reappears. It's a plain-language starting point covering the save data, hosting, Google Fonts and Google's ads, not legal advice, so have it checked if you're unsure.
- **Supported pages:** Google only serves rewarded ads on supported, mobile-friendly pages. If a page or device isn't supported, or no video is available, the prompt says so and the player can try again later.

## How it was built

### Tech stack
- **[Three.js](https://threejs.org/)** (r186) for all 3D rendering, using the WebGL renderer, ES module imports and `three/addons` for post-processing.
- **[Vite](https://vitejs.dev/)** for the dev server and production bundling.
- **Web Audio API** for all sound. There are **no audio files**: every blorp, chime, bell and ambient soundscape is synthesised live.
- **Plain HTML and CSS** for the UI, with no framework. It's a pastel glass design system built on CSS variables, `backdrop-filter`, the Fredoka and Nunito fonts, and inline SVG icons.
- **localStorage** for your profile and regular planets, and **sessionStorage** for shared visits in the current tab.
- **Puppeteer** (dev only) for automated headless screenshot checks of the game on desktop and mobile viewports, and for rendering the social advert (which also uses `ffmpeg`).

The game generates its 3D models, textures and sounds in code. The interface also uses bundled fonts, icons, guide screenshots and a sprite sheet for the Blorbit logo.

### The planet
- The planet is a finely subdivided **icosphere** (about 32k vertices). Hills, dunes, basins, peaks and volcanoes come from layered, seeded **3D value noise**.
- Biomes are laid out with a **noise-warped, weighted Voronoi** partition over the sphere, so regions differ in size and have organic, softly blended borders.
- A custom **GLSL shader** drives the ground. Each vertex carries attributes for its dead colour, alive colour, biome style (sand sparkle, snow, moon dust, emissive lava), water, and dynamic state (slime, life, flash, glow). The shader blends between them, so slime visibly spreads, glistens and blooms into life.
- **Painting** uses a spatial hash grid so only nearby vertices are touched each frame. Changed vertices go on an *active list*, and only the dirty ranges of each attribute buffer are uploaded to the GPU.

### Props and critters
- About 170 procedurally modelled prop types (trees, flowers, cacti, crystals, lanterns, lollipops and more) are rendered with **InstancedMesh**, so thousands of objects cost only a handful of draw calls.
- Props grow in with an elastic "pop" when their patch of ground comes alive. Withered grey stand-ins mark where they'll appear. Prop shading is baked into vertex colours, including the shade from nearby surfaces above each vertex. Trees and landmarks cast soft contact shadows baked into the terrain colours. A vertex shader sways plants in the wind or current, with the roots held still. The sway stops while Reduce motion is active.
- Butterflies, bees, fireflies, birds, crabs, fish and other critters wander each biome. Ambient particles like pollen, snow and embers drift around too.

### The blob
- The blob is a sphere with a **custom vertex shader** for jelly wobble and a squished, flattened base. It uses a translucent material with a bright rim, curved highlights and shading that follows the wobble. Picking up stardust sends a ripple across the surface.
- Spring physics drive the squash, stretch and jiggle. The eyes, accessories and suspended bubbles live in a "roller" group that genuinely tumbles as the blob rolls, then rocks back upright when it stops.

### Space backdrop
- Every galaxy has its own atmosphere: the colours of space, the light, and a signature weather (petals, rain, drifting clouds, dust, bubbles, sprinkles, fog, ash). A few biomes override it, so the snowy ones snow and the volcano throws embers. The weather is a single cheap particle draw call and has its own soft soundscape (rain hiss, bubbles, crackling embers, distant thunder in Gloomhollow).
- A gradient sky, twinkling star field (custom point shader), drifting pastel nebula sprites and distant ringed planets.
- Shooting stars streak across the open sky around the planet every few seconds, now and then as a little shower.

### Determinism and saving
- Every planet is generated from a single seed using a seeded PRNG (**mulberry32**) and seeded noise. Given the seed and its galaxy, the terrain, biomes, spots, props and stardust are identical every time. Each planet only shuffles its own galaxy's biome list, so adding a galaxy never changes existing planets.
- That keeps saves tiny. The save stores the seed plus compact **bitsets** (base64) of painted vertices and collected stardust, the blob's position, and which spots and biomes are done. Progress is saved every four seconds during play, when the tab is hidden or left, and after completions.
- **Saves and galaxies:** one main save (`blorbit-save-v1`) holds everything shared across galaxies: stardust, skins, companion, finds, guide progress (`guideSeen`, `spotsDone`), settings including reduced motion (`motion`), profile (`name`, `avatar`, `showcase`), `xp` (the level is derived from it; find ranks are derived from the find counts), which galaxy you're in and planets restored per galaxy. Each galaxy has its own planet save (`blorbit-planet-v1:<galaxy>`). Temporary visits use `blorbit-visit-v1` in session storage. Finds are keyed `biomeId:name`, and biome ids are unique across galaxies, so they don't need a galaxy prefix. Saves from before galaxies existed migrate to Wildbloom automatically.

### Performance
The game is tuned to run on low-end laptops and phones:
- **Quality tiers:** *Smooth* renders at up to one canvas pixel per CSS pixel with Lambert/Phong materials and no post-processing. *Pretty* adds 1.5× resolution, MSAA, a subtle bloom and a colour-grade pass, with PBR materials.
- **Auto mode** starts with Smooth materials and adjusts the resolution of the 3D scene as you play. It steps down after sustained slow frames and recovers more gradually. The scale ranges from 0.7× to 1.25×, capped at the device pixel ratio. At the lowest setting it can also thin out weather and hide distant wildlife. Menus and text stay sharp. Choose Smooth or Pretty for a fixed scale.
- The game targets 60 fps, including on high-refresh displays. Opening the galaxy picker, skin picker, Shop, Collection, Profile or Settings pauses play and lowers the background target to 12 fps.
- Props start updating when paint or a restoration wave reaches them. Props behind the horizon are packed out of the visible batch. Critters share instanced meshes by species, and particles only upload the live part of their buffers.

### Responsive UI
On small screens the HUD switches to a compact layout:
- The centred planet panel fits its widest row, with room for the four creature rings. On very narrow or short screens, **Find spot** shows just the compass.
- Find cards stack upwards from the bottom left, with the newest card level with the skin icon. A compact XP popup sits just above the icon.
- The skin grid scrolls vertically when it needs more room.
- Menus open as bottom sheets. The planet finale and short prompts stay centred, with side-by-side actions in landscape and scrolling when needed.
- The HUD leaves room for the notch and home indicator.

Touch devices also get touch-specific hints instead of keyboard shortcuts.

---

## Project structure

```
index.html          UI markup and all CSS (design tokens, HUD, panels, responsive layout), plus SEO/share tags
about.html          About & how to play page
vite.config.js      Build config: relative paths, robots.txt/sitemap, ads.txt, GoatCounter and the monetization switch
site.config.js      The `MONETIZED` flag
privacy.html        The privacy policy page
src/
  main.js           Game loop, state, HUD, settings and orchestration
  save.js           Save defaults, migrations, bitsets and profile transfers
  progression.js    Immediate rewards for spots, biomes and planets
  input.js          Movement keys, joystick and tap steering
  camera.js         Follow camera, orbit and camera effects
  motion.js         System preference and reduced motion overrides
  book.js           Collection book and rank legend
  profile.js        Profile, skin, companion and avatar pickers, showcase and sharing
  travel.js         Galaxy cards and shared planet links
  spotHint.js       Unfinished spot selection and the directional sparkle trail
  planet.js         Icosphere terrain, biome layout, spots, slime painting, prop layers
  galaxies.js       Galaxy definitions (which biomes belong to which galaxy) and unlock rules
  biomes.js         The 45 biome definitions (terrain, colours, props, critters, finds)
  props.js          Procedural prop models
  propLight.js      Baked prop shading and plant sway
  blob.js           The player blob: movement, rolling, jelly shader, squash and stretch
  skins.js          Creature skins: accessories, body materials, eyes
  creature.js       Resident creatures and the shared creature model
  companion.js      Companion movement, curiosity, guidance, reactions and naps
  critters.js       Wandering ambient critters
  particles.js      Ambient particle systems
  buffers.js        Partial GPU uploads for critters and particles
  analytics.js      Anonymous GoatCounter event counts
  ads.js            Rewarded video ads (Google Ad Manager / GPT) for free Card packs, and re-opening consent choices
  stardust.js       Collectible stardust trails
  collection.js     Finds, rarities, pack draw rates, duplicate ranks and the profile's find stats
  xp.js             XP values, the endless level curve, level titles and level-up stardust
  shop.js           Card pack shop and pack-opening animation
  audio.js          Synthesised Web Audio sound effects and soundscapes
  look.js           Sky gradient, atmosphere glow, colour-grade shader
  skyfx.js          Stars, nebula, distant planets, shooting stars
  atmosphere.js     Per-galaxy space colours, lighting and weather
  quality.js        Quality tiers, adaptive resolution, material helpers
  names.js          Planet and player name generators, and time-based seeds
  noise.js          Seeded noise and PRNG
  shadow.js         Soft contact shadows
  debug.js          The `?debug` on-screen GPU/shader/emoji font panel
  emoji.css         Generated @font-face rules for the self-hosted emoji font
  emojifont.js      Points Safari 27+ at the emoji font build it can draw
public/             Share image, logo.webp, icons, manifest, guide screenshots and bundled emoji fonts
tests/              Node tests for game rules, saves and production builds
scripts/            Browser checks, screenshots, emoji font tooling, share image and social advert
```

## Development scripts

Run `npm test` for the Node tests and `npm run test:browser` for the browser regression suite, which starts its own Vite server. The manual checks below use an existing dev server (`npm run dev`, port 5173). Most expect macOS Chrome. The companion and spot hint checks also accept `CHROME_PATH`.

| Script | What it does |
| --- | --- |
| `node scripts/companion.mjs` | Check companion selection and behaviour |
| `node scripts/spot-hint.mjs` | Check Find spot guidance |
| `BIOME=<id> node scripts/biome.mjs` | Screenshots one biome dead and restored into `/tmp` |
| `node scripts/shot.mjs [outDir]` | General screenshots of the game |
| `node scripts/galaxycheck.mjs [mobile] [travel]` | Galaxy picker, saves, unlocking and travel |
| `node scripts/mobilecheck.mjs [portrait\|landscape]` | Phone layouts |
| `node scripts/guide-shots.mjs` | Rebuilds the three first-time guide images in `public/guide/` |
| `node scripts/og/compose.mjs` | Rebuilds the share image (see [Search & sharing](#search--sharing-seo)) |

There are about thirty more, mostly older regression checks for one feature each (shop, saves, consent, ads, accessibility, quality tiers...). They are run by hand, so one may drift out of date as the UI changes.

### Making the social advert
`scripts/advert*` builds a 20-second vertical (1080×1920) video: the dead meadow blooming, a pack opening, the collection book, a creature waking and the skins, then an end card with the logo and blorbit.io. It needs [ffmpeg](https://ffmpeg.org) and a connection (the captions load Google Fonts). With the dev server running:

```bash
node scripts/advert-capture.mjs   # renders each gameplay clip to PNG frames in /tmp/ad (about 7 minutes)
node scripts/advert-overlays.mjs  # captions, logo pill and end card
node scripts/advert-audio.mjs     # soundtrack, built with the game's own sound engine
./scripts/advert.sh               # stitches it all into /tmp/ad/blorbit-advert.mp4
```

The game runs on a virtual clock while recording, so the frames are smooth no matter how slow your machine is. The frames and soundtrack in `/tmp/ad` aren't committed; the latest finished video is kept at `scripts/advert/blorbit-advert.mp4`, and eight 1080×1920 app store screenshots made from the same frames (`scripts/store-shots.sh`) are in `scripts/advert/screenshots/`. The copy, clip order and timings live in `scripts/advert/overlay.html`, `scripts/advert.sh`, `scripts/advert-capture.mjs` and `scripts/advert-audio.mjs`; `AGENTS.md` explains how they fit together.

## Credits

- Emoji are drawn with [Noto Color Emoji](https://github.com/googlefonts/noto-emoji), © Google, under the [SIL Open Font License 1.1](public/fonts/emoji/OFL.txt). A trimmed copy is self-hosted in `public/fonts/emoji/` (regenerate it with `scripts/emoji-font.py`).
- Fredoka and Nunito are loaded from Google Fonts (SIL Open Font License).
