import { GALAXIES, GALAXY_IDS, isGalaxyUnlocked } from './galaxies.js';
import { cleanShowcase, estimateXp } from './collection.js';
import { track } from './analytics.js';
import { CREATURE_IDS } from './skins.js';
import { blobName } from './names.js';

export const SAVE_KEY = 'blorbit-save-v1';
export const GUIDE_SPOTS = 3; // spots restored before the bolder rings and the goal hint are gone
// one saved planet per galaxy, so you can leave a half-restored world and come back to it
const OLD_PLANET_KEY = 'blorbit-planet-v1';
export const planetKey = (g) => `${OLD_PLANET_KEY}:${g}`;

export function loadSave(storage) {
  const newPlayer = !storage.getItem(SAVE_KEY);
  if (newPlayer) track('first-play'); // a new player's first visit, for a new-players-per-day chart
  const save = Object.assign(
    { unlocked: ['classic'], equipped: 'classic', restored: 0, autoRoll: false, stardust: 0, finds: {}, v: 3 },
    JSON.parse(storage.getItem(SAVE_KEY) || '{}'),
  );
  if ((save.v || 0) < 3) Object.assign(save, { autoRoll: false, v: 3 }); // auto-roll is off by default (toggle with R)
  save.motion ??= 'system';
  save.quality ??= 'auto';
  // first-time help: the how-to-play guide shows once, and spot rings stay bolder until a few spots are restored
  save.guideSeen ??= !newPlayer;
  save.spotsDone ??= newPlayer ? 0 : GUIDE_SPOTS;
  save.sensitivity ??= 1; // multiplies the blob's turn speed
  save.colorblind ??= false;
  save.volume ??= 1; // master volume, 0-1
  save.touchControls ??= 'tap'; // touch devices: 'tap' = rolls by itself, hold a side to turn; 'stick' = drag joystick
  // galaxies: which one you're in, planets restored in each, and which ones you've seen (for the NEW badge)
  save.restoredIn ??= { wild: save.restored || 0 };
  save.seenGalaxies ??= ['wild'];
  // profile: a random silly name to start with, and no avatar until the player picks one of their skins
  save.name ??= blobName();
  // Older profiles have an unlock order but no companion field. An explicit null means travel solo.
  if (save.companion === undefined) save.companion = save.unlocked.find((id) => CREATURE_IDS.includes(id));
  if (!CREATURE_IDS.includes(save.companion) || !save.unlocked.includes(save.companion)) save.companion = null;
  if (!save.unlocked.includes(save.avatar)) save.avatar = null;
  save.xp ??= estimateXp(save); // saves from before levels get a head start from what they've already done
  save.showcase = cleanShowcase(save); // three favourite finds, as save keys (null = empty slot)
  if (!GALAXIES[save.galaxy] || !isGalaxyUnlocked(save, save.galaxy)) save.galaxy = 'wild';
  // trails were removed from the shop: give back any stardust spent on them
  if (save.trailsOwned) {
    const TRAIL_COSTS = { sparkle: 60, petals: 80, bubbles: 90, hearts: 110, fire: 130, stars: 160, rainbow: 220 };
    save.stardust = (save.stardust || 0) + save.trailsOwned.reduce((n, t) => n + (TRAIL_COSTS[t] || 0), 0);
    delete save.trailsOwned;
    delete save.trail;
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  }
  // before galaxies there was a single planet save: it belongs to Wildbloom
  if (storage.getItem(OLD_PLANET_KEY) && !storage.getItem(planetKey('wild'))) storage.setItem(planetKey('wild'), storage.getItem(OLD_PLANET_KEY));
  storage.removeItem(OLD_PLANET_KEY);
  return save;
}

export function packBits(arr) {
  const bytes = new Uint8Array(Math.ceil(arr.length / 8));
  for (let i = 0; i < arr.length; i++) if (arr[i]) bytes[i >> 3] |= 1 << (i & 7);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
export function unpackBits(str, n) {
  const s = atob(str);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return out;
}

export function exportProfile(save, storage) {
  const planets = {};
  GALAXY_IDS.forEach((g) => {
    const raw = storage.getItem(planetKey(g));
    if (raw) planets[g] = JSON.parse(raw);
  });
  return { game: 'blorbit', version: 1, exported: new Date().toISOString(), save, planets };
}

export function validProfile(data) {
  return data && data.game === 'blorbit' && data.save && typeof data.save === 'object' && Array.isArray(data.save.unlocked);
}

export function importProfile(data, storage) {
  if (!validProfile(data)) throw new Error('Invalid Blorbit profile');
  storage.setItem(SAVE_KEY, JSON.stringify(data.save));
  GALAXY_IDS.forEach((g) => {
    const p = data.planets && data.planets[g];
    if (p && typeof p === 'object') storage.setItem(planetKey(g), JSON.stringify(p));
    else storage.removeItem(planetKey(g));
  });
}
