import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky, makeAtmosphere, GradeShader } from './look.js';
import { Backdrop } from './skyfx.js';
import { Atmosphere } from './atmosphere.js';
import { quality, TIERS, detectTier, AutoResolution } from './quality.js';
import { Planet, NUM_REGIONS } from './planet.js';
import { Blob } from './blob.js';
import { Creature } from './creature.js';
import { Particles } from './particles.js';
import { Sound } from './audio.js';
import { SKINS, CREATURE_IDS } from './skins.js';
import { BIOMES } from './biomes.js';
import { GALAXIES, GALAXY_IDS, creaturesOf, wokenIn, isGalaxyUnlocked, unlockProgress, unlockHint, checkSkins, galaxyOfBiome } from './galaxies.js';
import { Critters } from './critters.js';
import { Stardust } from './stardust.js';
import { RARITY, RATES, TIERS as RARITY_TIERS, TOTAL_FINDS, drawFind, foundCount, foundIn, totalFindsIn, rarityCounts, cardsCollected, FIND_INDEX, cleanShowcase, rarestFinds, RANKS, RANK_DOTS, rankInfo, rankStops, masteredCount, masteredIn, estimateXp } from './collection.js';
import { XP, addXp, onXp, levelInfo, levelTitle } from './xp.js';
import { Shop, galaxyTabs, renderKeepingTabs } from './shop.js';
import { RewardedAds } from './ads.js';
import { track } from './analytics.js';
import { planetName, timeSeed, blobName } from './names.js';
import { initDebug } from './debug.js';
import { fixEmojiFont } from './emojifont.js';

fixEmojiFont();

// ---------------------------------------------------------------- save data

const SAVE_KEY = 'blorbit-save-v1';
const GUIDE_SPOTS = 3; // spots restored before the bolder rings and the goal hint are gone
const newPlayer = !localStorage.getItem(SAVE_KEY);
if (newPlayer) track('first-play'); // a new player's first visit, for a new-players-per-day chart
const save = Object.assign(
  { unlocked: ['classic'], equipped: 'classic', restored: 0, autoRoll: false, stardust: 0, finds: {}, v: 3 },
  JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'),
);
if ((save.v || 0) < 3) Object.assign(save, { autoRoll: false, v: 3 }); // auto-roll is off by default (toggle with R)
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
if (!save.unlocked.includes(save.avatar)) save.avatar = null;
save.xp ??= estimateXp(save); // saves from before levels get a head start from what they've already done
save.showcase = cleanShowcase(save); // three favourite finds, as save keys (null = empty slot)
if (!GALAXIES[save.galaxy] || !isGalaxyUnlocked(save, save.galaxy)) save.galaxy = 'wild';
document.body.classList.toggle('cb', save.colorblind);
quality.tier = save.quality === 'auto' ? detectTier() : save.quality;
// trails were removed from the shop: give back any stardust spent on them
if (save.trailsOwned) {
  const TRAIL_COSTS = { sparkle: 60, petals: 80, bubbles: 90, hearts: 110, fire: 130, stars: 160, rainbow: 220 };
  save.stardust = (save.stardust || 0) + save.trailsOwned.reduce((n, t) => n + (TRAIL_COSTS[t] || 0), 0);
  delete save.trailsOwned;
  delete save.trail;
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}
let resetting = false; // once a reset starts, nothing may write the old progress back
const persist = () => !resetting && localStorage.setItem(SAVE_KEY, JSON.stringify(save));
// The skin bar shows Classic, this galaxy's creatures (locked ones too), then any skins you've
// unlocked in other galaxies. '-' wears Classic Goo; 1-9 then 0 wear this galaxy's creatures.
const hereCreatures = () => creaturesOf(planet?.galaxy ?? save.galaxy);
const skinOrder = () => ['classic', ...hereCreatures(), ...CREATURE_IDS.filter((c) => !hereCreatures().includes(c) && save.unlocked.includes(c))];
function skinKey(id) {
  if (id === 'classic') return '-';
  const i = hereCreatures().indexOf(id);
  return i >= 0 && i < 10 ? String((i + 1) % 10) : '';
}
const unlockedGalaxies = () => GALAXY_IDS.filter((g) => isGalaxyUnlocked(save, g));

// ---------------------------------------------------------------- renderer & scene

const auto = save.quality === 'auto' ? new AutoResolution() : null;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[quality.tier].pixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
// neutral tone mapping keeps pastels true instead of crushing them like ACES does
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.prepend(renderer.domElement);
initDebug(renderer);

const scene = new THREE.Scene();
const sky = new Sky();
scene.background = sky.texture;
const halo = makeAtmosphere(10.3);
scene.add(halo);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 600);
// soft, low-contrast pastel light: lavender sky fill, peachy bounce, warm gentle sun
const hemi = new THREE.HemisphereLight(0xf0ecff, 0xffd8c8, 1.35);
const sun = new THREE.DirectionalLight(0xfff4e6, 1.9);
scene.add(hemi, sun, sun.target);


// Post-processing (Pretty only). It renders into a multisampled target because the composer
// otherwise throws away MSAA and every edge goes jagged. Smooth renders straight to screen.
let composer = null;
let grade = null;
function buildComposer() {
  const msaaTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, msaaTarget);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.55, 1.2));
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
}
function applyQuality() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[quality.tier].pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (TIERS[quality.tier].post && !composer) buildComposer();
  composer?.setPixelRatio(renderer.getPixelRatio());
  composer?.setSize(window.innerWidth, window.innerHeight);
}
applyQuality();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer?.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- game objects

// touch devices get touch hints and no keyboard badges
const coarse = window.matchMedia('(pointer: coarse)');
const tapSteer = () => coarse.matches && save.touchControls === 'tap';
const syncTouch = () => {
  document.body.classList.toggle('touch', coarse.matches);
  document.body.classList.toggle('tap-steer', tapSteer());
};
syncTouch();
coarse.addEventListener?.('change', syncTouch);
const smallScreen = () => window.innerWidth <= 720 || window.innerHeight <= 500;

const sound = new Sound();
sound.volume = save.volume;
const backdrop = new Backdrop(scene, sound);
const particles = new Particles(scene);
const atmosphere = new Atmosphere({ scene, hemi, sun, halo, backdrop, sound });
const blob = new Blob(scene);
if (!SKINS[save.equipped]) save.equipped = 'classic';
blob.setSkin(save.equipped);
const BASE_TURN_RATE = blob.turnRate;
const applySensitivity = () => { blob.turnRate = BASE_TURN_RATE * save.sensitivity; };
applySensitivity();
const BRUSH = 1.3;

let planet = null;
let critters = null;
let stardust = null;
let creatures = [];
let regions = [];
let completed = 0;
let state = 'title'; // title | play | guide | finale
let gameTime = 0;
let hitstop = 0;
let timeScale = 1;
let fovKick = 0;
let shake = 0;
let currentBiome = -1;

const $ = (id) => document.getElementById(id);
const CIRC = 2 * Math.PI * 16;
const CIRC_W = 2 * Math.PI * 23;

function newPlanet(seed = timeSeed(), galaxy = save.galaxy) {
  planet?.dispose();
  critters?.dispose();
  stardust?.dispose();
  creatures.forEach((c) => c.dispose());
  popups.splice(0).forEach((p) => p.el.remove());
  planet = new Planet(scene, seed, galaxy);
  atmosphere.setGalaxy(galaxy);
  planet.setSlimeColor(SKINS[blob.skinId].slime);
  creatures = planet.creatureOrder.map((id, r) => new Creature(scene, planet, id, planet.centers[r]));
  critters = new Critters(scene, planet, (dir) => {
    sound.splash();
    particles.burst(surfacePoint(dir, 0.1), dir, [new THREE.Color(0xbff4ff), WHITE], 8, 2.5, 0.25, 0.6);
  });
  stardust = new Stardust(scene, planet);
  regions = planet.creatureOrder.map((id, r) => ({ id, biome: planet.defs[r], done: false, patchesDone: 0 }));
  completed = 0;
  currentBiome = -1;

  // start on the edge of the biggest biome, facing in
  let big = 0;
  for (let r = 1; r < NUM_REGIONS; r++) if (planet.regionTotal[r] > planet.regionTotal[big]) big = r;
  const start = planet.centers[big].clone().lerp(planet.centers[(big + 1) % NUM_REGIONS], 0.35).normalize();
  blob.placeAt(start, planet.centers[big].clone().sub(start));

  $('planet-name').textContent = planetName(seed);
  $('planet-name').title = `seed ${seed}`;
  $('galaxy-emoji').textContent = GALAXIES[galaxy].emoji;
  $('galaxy-btn').title = `${GALAXIES[galaxy].name} galaxy: travel to another (G)`;
  buildRegionUI();
  updateBookCount();
}

// ---------------------------------------------------------------- UI

function ringSvg(r, size, cls) {
  return `<svg viewBox="0 0 ${size} ${size}"><circle class="${cls[0]}" cx="${size / 2}" cy="${size / 2}" r="${r}"/>
    <circle class="${cls[1]}" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${2 * Math.PI * r}" stroke-dashoffset="${2 * Math.PI * r}"/></svg>`;
}

function buildRegionUI() {
  $('chips').innerHTML = regions
    .map((r) => `<div class="chip" title="${r.biome.name}">${ringSvg(16, 40, ['ring-bg', 'ring-fg'])}<div class="emoji">${SKINS[r.id].emoji}</div></div>`)
    .join('');
  $('world-rings').innerHTML = regions
    .map((r) => `<div class="world-ring">${ringSvg(23, 56, ['bg', 'fg'])}<div class="emoji">${SKINS[r.id].emoji}</div></div>`)
    .join('');
  regions.forEach((r, i) => {
    r.chip = $('chips').children[i];
    r.ring = $('world-rings').children[i];
  });
}

function buildSkinBar() {
  $('skins').innerHTML = skinOrder()
    .filter((id) => SKINS[id])
    .map((id) => {
      const unlocked = save.unlocked.includes(id);
      const s = SKINS[id];
      const key = skinKey(id);
      return `<button class="skin ${unlocked ? '' : 'locked'} ${blob.skinId === id ? 'active' : ''}" data-id="${id}"
        title="${unlocked ? `${s.name}${key ? ` (press ${key})` : ''}` : 'Wake this creature to unlock'}">${unlocked ? s.emoji : '🔒'}${key ? `<i class="key">${key}</i>` : ''}</button>`;
    })
    .join('');
  $('skins').querySelectorAll('.skin').forEach((b) => b.addEventListener('click', () => equip(b.dataset.id)));
  $('skins').querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// a vertical mouse wheel scrolls the skin bar sideways
$('skins').addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  $('skins').scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });

function equip(id) {
  if (!id || !save.unlocked.includes(id) || id === blob.skinId) return;
  blob.setSkin(id);
  save.equipped = id;
  track(`skin/${id}`);
  planet.setSlimeColor(SKINS[id].slime);
  persist();
  sound.skinSwap();
  const c = new THREE.Color(SKINS[id].slime);
  particles.burst(blob.position, blob.p, [c, new THREE.Color(0xffffff)], 50, 5, 0.4, 1);
  buildSkinBar();
}

let toastTimer = 0;
function toast(html) {
  const t = $('toast');
  t.innerHTML = html;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

// floating label that rises out of a completed patch
const popups = [];
function popup(dir, text) {
  const el = document.createElement('div');
  el.className = 'popup';
  el.textContent = text;
  $('popups').appendChild(el);
  popups.push({ el, pos: dir.clone().multiplyScalar(planet.heightAt(dir) + 1.2), age: 0 });
}

const proj = new THREE.Vector3();
function project(pos) {
  proj.copy(pos).project(camera);
  return [(proj.x * 0.5 + 0.5) * window.innerWidth, (-proj.y * 0.5 + 0.5) * window.innerHeight, proj.z];
}

// write a style only when it changes: avoids needless layout/paint work every frame
function setStyle(el, prop, value) {
  const cache = (el._styleCache ??= {});
  if (cache[prop] === value) return;
  cache[prop] = value;
  el.style[prop] = value;
}

const camDir = new THREE.Vector3();
function updateUI(dt) {
  camDir.copy(camera.position).normalize();
  regions.forEach((r, i) => {
    const c = planet.regionProgress(i);
    r.chipRing ??= r.chip.querySelector('.ring-fg');
    r.worldRing ??= r.ring.querySelector('.fg');
    setStyle(r.chipRing, 'strokeDashoffset', (CIRC * (1 - c)).toFixed(1));
    setStyle(r.worldRing, 'strokeDashoffset', (CIRC_W * (1 - c)).toFixed(1));
    r.ring.classList.toggle('near', !r.done && c > 0.88);
    const center = planet.centers[i];
    r.ringPos ??= center.clone().multiplyScalar(planet.heightAt(center) + 2.8);
    const [x, y, z] = project(r.ringPos);
    const facing = center.dot(camDir);
    const visible = state !== 'title' && facing > 0.2 && z < 1;
    setStyle(r.ring, 'opacity', visible ? Math.min(1, (facing - 0.2) * 4).toFixed(2) : '0');
    if (visible) setStyle(r.ring, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
  });
  setStyle($('total-fill'), 'width', `${(planet.totalCoverage() * 100).toFixed(1)}%`);

  for (let k = popups.length - 1; k >= 0; k--) {
    const p = popups[k];
    p.age += dt;
    const [x, y, z] = project(p.pos);
    p.el.style.left = `${x}px`;
    p.el.style.top = `${y - p.age * 40}px`;
    p.el.style.opacity = z < 1 ? Math.min(1, 3 - p.age * 1.2) : 0;
    if (p.age > 2.5) {
      p.el.remove();
      popups.splice(k, 1);
    }
  }

  if (currentBiome >= 0) {
    const [done, total] = planet.spots(currentBiome);
    const left = total - done;
    const text = regions[currentBiome].done ? 'restored ✨'
      : left === 0 ? 'all spots cleared!' : left <= 2 ? `${left} spot${left === 1 ? '' : 's'} left!` : `${done}/${total} spots`;
    if ($('biome-progress').textContent !== text) $('biome-progress').textContent = text;
  }
}

function setBiome(r) {
  currentBiome = r;
  const def = planet.defs[r];
  $('biome-name').textContent = def.name;
  $('biome-label').classList.remove('bump');
  void $('biome-label').offsetWidth;
  $('biome-label').classList.add('bump');
  sky.set(...def.sky);
  atmosphere.setBiome(planet.biomes[r]);
  sound.setBiome(planet.biomes[r]);
}

// ---------------------------------------------------------------- input

const keys = { left: false, right: false, up: false, down: false };
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
const stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };

window.addEventListener('keydown', (e) => {
  // on the title, Enter jumps back into the galaxy you were last in; everything else waits for a pick
  if (state === 'title') {
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && titleReady) enterGalaxy(save.galaxy);
    // the shop and collection work from the title too
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'KeyB') toggleBook();
    if (e.code === 'KeyP') shop.toggle();
    if (e.code === 'Escape') { if (state === 'guide') closeGuide(); shop.closeOffer(); shop.close(); $('book').classList.add('hidden'); closeSettings(); closeProfile(); }
    return;
  }
  if (e.target instanceof HTMLInputElement) return; // arrow keys belong to a focused slider, not the blob
  if (KEYMAP[e.code]) {
    keys[KEYMAP[e.code]] = true;
    e.preventDefault();
  }
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR') toggleAutoRoll();
  if (e.code === 'KeyB') toggleBook();
  if (e.code === 'KeyP') shop.toggle();
  if (e.code === 'KeyN') $('new-planet').click();
  if (e.code === 'Escape') { if (state === 'guide') closeGuide(); shop.closeOffer(); shop.close(); $('book').classList.add('hidden'); $('galaxies').classList.add('hidden'); closeSettings(); closeProfile(); }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') equip('classic');
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (digit) equip(hereCreatures()[(Number(digit[1]) + 9) % 10]);
  if (e.code === 'KeyG') toggleGalaxies();
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
});
window.addEventListener('blur', () => {
  Object.keys(keys).forEach((k) => (keys[k] = false));
  held.clear();
});

// tap steering: each finger down holds a side (-1 left, +1 right); sliding across the middle switches side
const held = new Map(); // pointerId -> { side, t0 }
const nudges = []; // quick taps keep turning briefly so they still register
const MIN_TAP = 0.16; // seconds
// holding a side eases from a gentle turn up to full turn speed, so short holds give fine corrections
const RAMP = { start: 0.45, time: 0.5 };
const sideOf = (x) => (x < window.innerWidth / 2 ? -1 : 1);
function showHeldSides() {
  const now = performance.now() / 1000;
  const active = [...held.values(), ...nudges.filter((n) => n.until > now)];
  $('steer-sides').children[0].classList.toggle('on', active.some((h) => h.side < 0));
  $('steer-sides').children[1].classList.toggle('on', active.some((h) => h.side > 0));
}
function tapTurn() {
  const now = performance.now() / 1000;
  while (nudges.length && nudges[0].until <= now) nudges.shift();
  const strength = (side) => {
    const on = [...held.values(), ...nudges].filter((h) => h.side === side);
    if (!on.length) return 0;
    const t = Math.min(1, (now - Math.min(...on.map((h) => h.t0))) / RAMP.time);
    return RAMP.start + (1 - RAMP.start) * t * t * (3 - 2 * t);
  };
  return strength(1) - strength(-1); // both thumbs down = straight on
}

// touch / mouse: drag anywhere for a virtual joystick (or hold a side, in tap steering)
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (tapSteer()) {
    held.set(e.pointerId, { side: sideOf(e.clientX), t0: performance.now() / 1000 });
    showHeldSides();
    return;
  }
  if (stick.id !== null) return;
  Object.assign(stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
  const j = $('joystick');
  j.style.left = `${e.clientX}px`;
  j.style.top = `${e.clientY}px`;
  j.classList.add('on');
});
window.addEventListener('pointermove', (e) => {
  const h = held.get(e.pointerId);
  if (h) {
    const side = sideOf(e.clientX);
    if (side !== h.side) Object.assign(h, { side, t0: performance.now() / 1000 }); // a new direction eases in again
    showHeldSides();
    return;
  }
  if (e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0;
  const len = Math.hypot(dx, dy);
  if (len > 55) { dx *= 55 / len; dy *= 55 / len; }
  stick.dx = dx / 55;
  stick.dy = dy / 55;
  $('knob').style.transform = `translate(${dx}px, ${dy}px)`;
});
const release = (e) => {
  const h = held.get(e.pointerId);
  if (h) {
    held.delete(e.pointerId);
    if (performance.now() / 1000 - h.t0 < MIN_TAP) {
      nudges.push({ side: h.side, t0: h.t0, until: h.t0 + MIN_TAP });
      setTimeout(showHeldSides, MIN_TAP * 1000);
    }
    showHeldSides();
    return;
  }
  if (e.pointerId !== stick.id) return;
  stick.id = null;
  stick.dx = stick.dy = 0;
  $('joystick').classList.remove('on');
  $('knob').style.transform = '';
};
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);

function readInput() {
  let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + stick.dx;
  let throttle = (keys.up ? 1 : 0) - (keys.down ? 1 : 0) - stick.dy;
  if (Math.abs(stick.dx) < 0.15 && stick.id !== null && !keys.left && !keys.right) steer = 0;
  if (tapSteer()) steer += tapTurn();
  // tap steering always rolls forward
  if ((save.autoRoll || tapSteer()) && !keys.down && stick.dy < 0.3) throttle = 1;
  return { steer: Math.max(-1, Math.min(1, steer)), throttle: Math.max(-1, Math.min(1, throttle)) };
}

function toggleMute() {
  sound.setMuted(!sound.muted);
  $('mute').classList.toggle('muted', sound.muted);
}
function toggleAutoRoll() {
  save.autoRoll = !save.autoRoll;
  track(`setting/autoroll/${save.autoRoll ? 'on' : 'off'}`);
  persist();
  $('autoroll').classList.toggle('on', save.autoRoll);
}
$('autoroll').classList.toggle('on', save.autoRoll);
$('mute').addEventListener('click', toggleMute);
$('autoroll').addEventListener('click', toggleAutoRoll);

// browsers only allow audio after a gesture, so the first tap or key anywhere (title, shop...) starts it
['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => sound.start(), { once: true, capture: true }));

function start() {
  if (state !== 'title') return;
  document.body.classList.remove('on-title');
  sound.start();
  state = 'play';
  $('title').classList.add('hidden');
  ['hud-top', 'skins', 'biome-label', 'autoroll'].forEach((id) => $(id).classList.remove('hidden'));
  buildSkinBar();
  if (!save.guideSeen) openGuide();
  else if (tapSteer()) flashSteerHint();
  updateGoalHint();
}

// ---------------------------------------------------------------- first-time guide
let guideStep = 0;
const GUIDE_STEPS = document.querySelectorAll('#guide .guide-step');
function showGuideStep(i) {
  guideStep = i;
  GUIDE_STEPS.forEach((el, n) => el.classList.toggle('hidden', n !== i));
  document.querySelectorAll('#guide-dots i').forEach((d, n) => d.classList.toggle('on', n === i));
  $('guide-next').textContent = i === GUIDE_STEPS.length - 1 ? "Let's roll!" : 'Next';
  $('guide-skip').classList.toggle('hidden', i === GUIDE_STEPS.length - 1);
}
function openGuide() {
  showGuideStep(0);
  $('guide').classList.remove('hidden');
  if (state === 'play') state = 'guide'; // the blob waits while you read
}
function closeGuide() {
  $('guide').classList.add('hidden');
  if (state === 'guide') state = 'play';
  if (!save.guideSeen) {
    save.guideSeen = true;
    persist();
    if (tapSteer()) flashSteerHint();
  }
  updateGoalHint();
}
$('guide-next').addEventListener('click', () => (guideStep < GUIDE_STEPS.length - 1 ? showGuideStep(guideStep + 1) : closeGuide()));
$('guide-skip').addEventListener('click', closeGuide);
$('guide-open').addEventListener('click', () => { closeSettings(); openGuide(); });
// a short goal line until the first spot is restored
function updateGoalHint() {
  $('goal-hint').classList.toggle('show', state === 'play' && save.guideSeen && save.spotsDone < 1);
}
// show both sides for a moment so it's obvious where to hold
function flashSteerHint() {
  $('steer-sides').classList.add('hint');
  setTimeout(() => $('steer-sides').classList.remove('hint'), 2800);
}

$('next-planet').addEventListener('click', () => {
  $('finale').classList.add('hidden');
  warpToNewPlanet();
});
// ---------------------------------------------------------------- resume

// one saved planet per galaxy, so you can leave a half-restored world and come back to it
const OLD_PLANET_KEY = 'blorbit-planet-v1';
const planetKey = (g) => `${OLD_PLANET_KEY}:${g}`;
// before galaxies there was a single planet save: it belongs to Wildbloom
if (localStorage.getItem(OLD_PLANET_KEY) && !localStorage.getItem(planetKey('wild'))) localStorage.setItem(planetKey('wild'), localStorage.getItem(OLD_PLANET_KEY));
localStorage.removeItem(OLD_PLANET_KEY);
function packBits(arr) {
  const bytes = new Uint8Array(Math.ceil(arr.length / 8));
  for (let i = 0; i < arr.length; i++) if (arr[i]) bytes[i >> 3] |= 1 << (i & 7);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function unpackBits(str, n) {
  const s = atob(str);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (s.charCodeAt(i >> 3) >> (i & 7)) & 1;
  return out;
}

function savePlanet() {
  if (!planet || resetting) return;
  localStorage.setItem(planetKey(planet.galaxy), JSON.stringify({
    galaxy: planet.galaxy,
    seed: planet.seed,
    painted: packBits(planet.painted),
    regions: planet.regionDone.map((d) => d >= 0),
    patches: planet.patches.map((p) => p.done >= 0),
    patchesDone: regions.map((r) => r.patchesDone),
    dust: packBits(stardust.items.map((it) => it.state === 2)),
    blob: [...blob.p.toArray(), ...blob.f.toArray()],
    finished: completed === NUM_REGIONS,
  }));
}

// Rebuild a saved planet in its restored state (no celebrations, it all just pops back in).
function resumePlanet(data, galaxy) {
  newPlanet(data.seed, galaxy);
  const painted = unpackBits(data.painted, planet.count);
  const restore = (i, flag) => {
    planet.markPainted(i);
    planet.paintTime[i] = -10;
    planet.dyn[i * 4 + 1] = 1;
    planet.flags[i] |= flag;
  };
  painted.forEach((v, i) => v && restore(i, 0));
  data.patches.forEach((done, k) => {
    if (!done) return;
    const patch = planet.patches[k];
    planet.completePatch(k, true);
    for (const v of patch.verts) {
      restore(v, 2);
      planet.water[v] = planet.waterTarget[v];
    }
    spawnCritters(patch.def.critters, patch.center, patch.path ? 0.3 : patch.r * 1.5);
  });
  data.regions.forEach((done, r) => {
    if (!done) return;
    planet.completeRegion(r, true);
    for (const v of planet.regionVerts[r]) restore(v, 1);
    regions[r].done = true;
    regions[r].chip.classList.add('done');
    regions[r].ring.classList.add('done');
    creatures[r].setAwake();
    completed++;
    spawnCritters(planet.defs[r].critters, planet.centers[r], planet.biomeRadius[r]);
  });
  data.patchesDone?.forEach((n, r) => (regions[r].patchesDone = n));
  unpackBits(data.dust, stardust.items.length).forEach((v, i) => v && stardust.markCollected(i));
  const [px, py, pz, fx, fy, fz] = data.blob;
  blob.placeAt(new THREE.Vector3(px, py, pz), new THREE.Vector3(fx, fy, fz));
  planet.dynAttr.needsUpdate = true;
  planet.waterAttr.needsUpdate = true;
}

// a galaxy's saved planet if it's unfinished, otherwise a brand-new one
function loadGalaxyPlanet(g) {
  const saved = JSON.parse(localStorage.getItem(planetKey(g)) || 'null');
  if (saved && !saved.finished && (saved.galaxy ?? 'wild') === g) {
    try {
      return resumePlanet(saved, g);
    } catch (err) {
      console.warn('Could not resume planet, starting fresh', err);
    }
  }
  track(`planet-new/${g}`);
  newPlanet(timeSeed(), g);
}
const hasSavedPlanet = (g) => {
  const saved = JSON.parse(localStorage.getItem(planetKey(g)) || 'null');
  return !!saved && !saved.finished;
};

setInterval(() => state !== 'title' && savePlanet(), 4000);
document.addEventListener('visibilitychange', () => document.hidden && savePlanet());
window.addEventListener('pagehide', savePlanet);

// Leave for a brand-new planet: flash out, regenerate, swoop back in.
let warping = false;
function warpToNewPlanet() {
  if (warping) return;
  warping = true;
  sound.warp();
  $('warp').classList.add('on');
  setTimeout(() => {
    track(`planet-new/${save.galaxy}`);
    newPlanet();
    savePlanet();
    state = 'play';
    cam.pos.copy(blob.p).multiplyScalar(40);
    fovKick = 12;
    $('warp').classList.remove('on');
    toast(`Welcome to ${$('planet-name').textContent}<small>A brand-new planet, just for you</small>`);
    warping = false;
  }, 450);
}

// ---------------------------------------------------------------- galaxies

// Free travel: save where you are, load (or make) the other galaxy's planet, swoop in.
function travelTo(g, then, fresh = false) {
  if (warping || !isGalaxyUnlocked(save, g)) return;
  if (g === planet.galaxy && !fresh) return then?.();
  warping = true;
  sound.warp();
  $('warp').classList.add('on');
  setTimeout(() => {
    savePlanet();
    save.galaxy = g;
    track(`galaxy-entered/${g}`);
    if (!save.seenGalaxies.includes(g)) save.seenGalaxies.push(g);
    persist();
    loadGalaxyPlanet(g);
    savePlanet();
    cam.pos.copy(blob.p).multiplyScalar(40);
    fovKick = 12;
    buildSkinBar();
    updateBookCount();
    refreshGalaxyBadge();
    $('warp').classList.remove('on');
    warping = false;
    then?.();
    toast(`${GALAXIES[g].emoji} Welcome to ${GALAXIES[g].name}<small>${$('planet-name').textContent}</small>`);
  }, 450);
}

// from the title screen: pick a galaxy, then start playing there. Picking the galaxy you're
// already in carries on with its planet, or starts a fresh one if you'd just finished it.
function enterGalaxy(g) {
  if (state !== 'title' || !isGalaxyUnlocked(save, g)) return;
  if (!save.seenGalaxies.includes(g)) { save.seenGalaxies.push(g); persist(); }
  if (g === planet.galaxy && completed < NUM_REGIONS) { save.galaxy = g; track(`galaxy-entered/${g}`); persist(); return start(); }
  travelTo(g, start, true);
}

// back to the title screen's galaxy picker (the planet is saved, so nothing is lost)
function backToMenu() {
  if (state === 'title' || warping) return;
  savePlanet();
  shop.close();
  closeSettings();
  closeProfile();
  ['book', 'galaxies', 'finale'].forEach((id) => $(id).classList.add('hidden'));
  ['hud-top', 'skins', 'biome-label', 'autoroll'].forEach((id) => $(id).classList.add('hidden'));
  held.clear();
  Object.keys(keys).forEach((k) => (keys[k] = false));
  state = 'title';
  document.body.classList.add('on-title');
  showTitleGalaxies();
  $('title').classList.remove('hidden');
}
$('menu-btn').addEventListener('click', backToMenu);
$('finale-menu').addEventListener('click', backToMenu);

// a progress ring: floors the percentage so only a truly finished set reads 100%
function ring(icon, label, n, total, mastered) {
  const floor = (a) => (total ? (a >= total ? 100 : Math.floor((a / total) * 100)) : 0);
  const pct = floor(n);
  const m = mastered === undefined ? '' : `;--m:${floor(mastered)}`;
  const tip = mastered === undefined ? '' : ` · ${mastered} mastered`;
  return `<div class="ring ${pct === 100 ? 'done' : ''}${m ? ' has-outer' : ''}" style="--p:${pct}${m}" title="${n}/${total} ${label}${tip}">
    <div class="disc"><span>${pct === 100 ? '★' : `${pct}%`}</span></div><small>${icon} ${n}/${total} ${label}</small>${mastered === undefined ? '' : `<small class="mastered-note"><i></i>${mastered} mastered</small>`}</div>`;
}

function galaxyCards(mode) {
  const here = planet.galaxy;
  return GALAXY_IDS.map((g) => {
    const def = GALAXIES[g];
    const open = isGalaxyUnlocked(save, g);
    const [woke, total] = wokenIn(save, g);
    const isNew = open && !save.seenGalaxies.includes(g);
    const isHere = mode === 'travel' && g === here;
    const complete = open && woke >= total && foundIn(save, g) >= totalFindsIn(g);
    let foot;
    if (!open) {
      const [d, need] = unlockProgress(save, g);
      foot = `<div class="lock">${unlockHint(save, g)} · ${d}/${need}<div class="bar"><i style="width:${Math.min(1, d / need) * 100}%"></i></div></div>`;
    } else {
      const label = isHere ? 'You are here' : mode === 'title' && hasSavedPlanet(g) ? 'Continue' : mode === 'title' ? 'Play' : 'Travel here';
      const found = foundIn(save, g), finds = totalFindsIn(g);
      foot = `<div class="rings">${ring('🐾', 'friends', woke, total)}${ring('📖', 'finds', found, finds, masteredIn(save, def.biomes))}</div><div class="go">${label}</div>`;
    }
    const restored = open ? `<span class="restored" title="Planets restored" aria-label="${save.restoredIn[g] || 0} planets restored">🪐 ${save.restoredIn[g] || 0}</span>` : '';
    const inner = `<div class="art"><span>${def.emoji}</span></div><div class="head"><b>${def.name}</b>${restored}</div><p>${def.blurb}</p>${foot}`;
    const style = `style="--a:${def.art[0]};--b:${def.art[1]}"`;
    if (open) return `<button class="galaxy-card ${isHere ? 'here' : ''} ${complete ? 'complete' : ''}" data-g="${g}" ${style}>${isNew ? '<span class="badge">NEW</span>' : complete ? '<span class="badge done">COMPLETE</span>' : ''}${inner}</button>`;
    // locked: a plain card (it can't be a button, since it holds one) with an optional video unlock
    const video = ads.enabled && ads.supported ? `<button class="unlock-video" data-unlock="${g}">🎬 Watch a video to unlock</button>` : '';
    return `<div class="galaxy-card locked" data-g="${g}" role="group" aria-label="${def.name} (locked)" ${style}>
      <span class="badge locked">LOCKED</span><span class="padlock" aria-hidden="true">🔒</span>${inner}${video}</div>`;
  }).join('');
}
let titleReady = false;
function showTitleGalaxies() {
  $('title-choose').classList.remove('hidden');
  $('title-galaxies').classList.remove('hidden');
  const row = $('title-galaxies');
  const scroll = row.scrollLeft; // refreshing mid-visit (after shop packs) shouldn't jump the swipe row
  row.innerHTML = galaxyCards('title');
  row.scrollLeft = scroll;
}
$('title-galaxies').addEventListener('click', (e) => {
  const unlock = e.target.closest('[data-unlock]')?.dataset.unlock;
  if (unlock) return offerGalaxyUnlock(unlock);
  const g = e.target.closest('.galaxy-card:not(.locked)')?.dataset.g;
  if (g) enterGalaxy(g);
});
function toggleGalaxies() {
  const el = $('galaxies');
  if (!el.classList.contains('hidden')) return el.classList.add('hidden');
  $('galaxy-list').innerHTML = galaxyCards('travel');
  el.classList.remove('hidden');
}
$('galaxy-list').addEventListener('click', (e) => {
  const unlock = e.target.closest('[data-unlock]')?.dataset.unlock;
  if (unlock) return offerGalaxyUnlock(unlock);
  const g = e.target.closest('.galaxy-card:not(.locked)')?.dataset.g;
  if (!g) return;
  $('galaxies').classList.add('hidden');
  if (g !== planet.galaxy) travelTo(g, () => (state = 'play'));
});
$('galaxy-btn').addEventListener('click', toggleGalaxies);
$('galaxies-close').addEventListener('click', toggleGalaxies);
// Watch a rewarded video to unlock a galaxy for good, instead of waking its friends first.
function offerGalaxyUnlock(g) {
  const def = GALAXIES[g];
  const [d, need, total] = unlockProgress(save, g);
  shop.offerVideo({
    title: `Unlock ${def.name}?`,
    body: `<p>Watch a short video to unlock the <b>${def.emoji} ${def.name}</b> galaxy for good: its planets, creatures, finds and packs.</p>
      <p class="offer-odds">Or keep playing: it unlocks for free once you've woken ${need} of the ${total} ${GALAXIES[def.unlockedBy].name} friends (${d}/${need} so far).</p>`,
    starting: `${def.name} unlocks as soon as it finishes.`,
    missed: `${def.name} is still locked`,
    kind: 'galaxy',
    onReward: () => unlockGalaxyByVideo(g),
  });
}
function unlockGalaxyByVideo(g) {
  if (isGalaxyUnlocked(save, g)) return;
  (save.adUnlocked ??= []).push(g);
  track(`galaxy-unlocked/${g}/video`);
  persist();
  announceGalaxy(g);
  // refresh whichever galaxy list is on screen
  if (state === 'title') showTitleGalaxies();
  if (!$('galaxies').classList.contains('hidden')) $('galaxy-list').innerHTML = galaxyCards('travel');
}

// a dot on the galaxy button while there's an unlocked galaxy you haven't visited
function refreshGalaxyBadge() {
  $('galaxy-btn').classList.toggle('new', unlockedGalaxies().some((g) => !save.seenGalaxies.includes(g)));
}

// two taps to confirm, so you never lose a planet by accident
let confirmTimer = 0;
$('new-planet').addEventListener('click', () => {
  const btn = $('new-planet');
  if (completed === 0 && planet.totalCoverage() < 0.02) return warpToNewPlanet();
  if (btn.classList.contains('confirm')) {
    clearTimeout(confirmTimer);
    btn.classList.remove('confirm');
    $('new-planet-label').textContent = 'New planet';
    return warpToNewPlanet();
  }
  btn.classList.add('confirm');
  $('new-planet-label').textContent = 'Leave this planet? Tap again';
  confirmTimer = setTimeout(() => {
    btn.classList.remove('confirm');
    $('new-planet-label').textContent = 'New planet';
  }, 3000);
});

$('keep-rolling').addEventListener('click', () => {
  $('finale').classList.add('hidden');
  state = 'play';
});

// ---------------------------------------------------------------- rewards

const WHITE = new THREE.Color(0xffffff);
const GOLD = new THREE.Color(0xffd84d);
const PINK = new THREE.Color(0xff7eb6);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function surfacePoint(dir, up = 0) {
  return dir.clone().multiplyScalar(planet.heightAt(dir) + up);
}

function completePatch(k, silent = false) {
  const patch = planet.patches[k];
  planet.completePatch(k);
  if (silent) return;
  addXp(save, XP.patch);
  save.spotsDone++;
  updateGoalHint();
  const r = regions[patch.region];
  sound.patchPing(r.patchesDone++);
  blob.jiggle(0.8);
  fovKick = 2.5;
  const col = planet.aliveCols[patch.region];
  const pts = patch.path ? patch.pts.filter((_, i) => i % 3 === 0) : [patch.center];
  for (const d of pts) particles.burst(surfacePoint(d, 0.3), d, [col, WHITE, GOLD], patch.path ? 14 : 50, 6, 0.45, 1.2);
  popup(patch.center, `${patch.name} ✓`);
  spawnCritters(patch.def.critters, patch.center, patch.path ? 0.3 : patch.r * 1.5, 700);
  setTimeout(() => rollFind(planet.biomes[patch.region], patch.center), 350);
  savePlanet();
}

function spawnCritters(list, center, radius, delay = 0) {
  if (!list) return;
  const c = critters;
  setTimeout(() => {
    if (c !== critters) return;
    for (const [kind, n] of list) for (let i = 0; i < n; i++) critters.spawn(kind, center, radius, delay > 0);
  }, delay);
}

// ---------------------------------------------------------------- collection

function rollFind(biomeId, dir) {
  const { emoji, name, rarity, isNew, count, rankUp, mastered } = drawFind(save, biomeId, RATES.patch);
  persist();
  sound.discovery(rarity, isNew);
  findCard(emoji, name, rarity, isNew, count, rankUp, mastered);
  if (isNew) {
    const colors = {
      c: [WHITE],
      u: [new THREE.Color(0x8ff0cc), WHITE],
      r: [new THREE.Color(0x8ad8ff), WHITE],
      e: [new THREE.Color(0xc8a0ff), new THREE.Color(0xffc4e8), WHITE],
      l: [GOLD, WHITE, PINK],
    }[rarity];
    const size = { c: [30, 5], u: [36, 5], r: [50, 6], e: [85, 8], l: [120, 9] }[rarity];
    particles.burst(surfacePoint(dir, 0.6), dir, colors, size[0], size[1], 0.5, 1.4);
    if (rarity === 'l') { hitstop = 0.08; shake = 0.2; }
    if (rarity === 'e') shake = 0.1;
    $('book-btn').classList.remove('bump');
    void $('book-btn').offsetWidth;
    $('book-btn').classList.add('bump');
  }
  updateBookCount();
}

function findCard(emoji, name, rarity, isNew, count, rankUp, mastered) {
  const el = document.createElement('div');
  el.className = `find ${rarity}${isNew ? ' new' : ''}${mastered ? ' mastered' : ''}`;
  const r = rankInfo(rarity, count);
  const note = mastered ? 'Mastered!' : rankUp ? `Rank up: ${r.name}!` : isNew ? RARITY[rarity] : `${RARITY[rarity]} · ×${count}`;
  el.innerHTML = `<span class="find-emoji">${emoji}</span><div><b>${isNew ? 'NEW! ' : ''}${name}</b><small>${note}</small>`
    + `<span class="rank-line"><i class="rank-bar" style="background:linear-gradient(90deg, ${rankStops(rarity, count, 100, 3, '%')})"></i>${r.rank === 5 ? 'Mastered' : `${r.name} · ${r.left} to ${RANKS[r.rank]}`}</span></div>`;
  $('finds').prepend(el);
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3700);
  while ($('finds').children.length > (smallScreen() ? 2 : 4)) $('finds').lastChild.remove();
}

function updateBookCount() {
  const g = planet?.galaxy ?? save.galaxy;
  $('book-count').textContent = `${foundIn(save, g)}/${totalFindsIn(g)}`;
  if (state === 'title' && planet) showTitleGalaxies(); // keep the picker's find rings current
}

function refreshDust() {
  $('dust-count').textContent = save.stardust;
}

// level badge + XP bar in the HUD
function refreshLevel() {
  const { level, into, need, frac } = levelInfo(save.xp);
  $('lv-badge').textContent = level;
  $('lv-fill').style.width = `${(frac * 100).toFixed(1)}%`;
  $('lv-text').textContent = `${into} / ${need} XP`;
  $('profile-btn').title = `${save.name} · Level ${level}, ${levelTitle(level)}`;
}
// a level-up waits for any open panel to close, so it isn't hidden behind it
let pendingLevel = null;
function showLevelUp() {
  if (!pendingLevel || document.querySelector('.overlay:not(.hidden)')) return;
  const { level, dust } = pendingLevel;
  pendingLevel = null;
  sound.levelUp();
  toast(`Level ${level}! ${levelTitle(level)}<small>+✨${dust} stardust</small>`);
  const b = $('profile-btn');
  b.classList.remove('up');
  void b.offsetWidth;
  b.classList.add('up');
}
setInterval(showLevelUp, 500);
let xpShown = 0, xpShownAt = -Infinity, xpHide = 0;
onXp(({ amount, level, levels, dust }) => {
  refreshLevel();
  refreshDust();
  const g = $('xp-gain');
  // gains that land close together (a pack's cards, a patch and its find) add up in one pop-up
  xpShown = performance.now() - xpShownAt < 1500 ? xpShown + amount : amount;
  xpShownAt = performance.now();
  g.textContent = `+${xpShown} XP`;
  g.classList.remove('go', 'out');
  g.classList.add('show');
  void g.offsetWidth;
  g.classList.add('go');
  // leaves like a find card: held for 3.2s, then fades and slides away
  clearTimeout(xpHide);
  xpHide = setTimeout(() => g.classList.add('out'), 3200);
  if (levels) pendingLevel = { level, dust: dust + (pendingLevel?.dust || 0) };
  if (!$('profile').classList.contains('hidden')) renderProfile();
});

// ---------------------------------------------------------------- settings + reset

function openSettings() {
  $('reset-start').classList.remove('hidden');
  $('reset-confirm').classList.add('hidden');
  $('quality-picker').querySelectorAll('button').forEach((b) => {
    b.classList.toggle('active', b.dataset.q === save.quality);
  });
  $('touch-picker').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.c === save.touchControls));
  syncConsentButton();
  $('privacy-note').classList.add('hidden');
  showSensitivity();
  showVolume();
  $('colorblind').classList.toggle('on', save.colorblind);
  $('colorblind').setAttribute('aria-checked', save.colorblind);
  $('settings').classList.remove('hidden');
}
function showSensitivity() {
  const el = $('sensitivity');
  el.value = save.sensitivity;
  el.style.setProperty('--fill', `${((save.sensitivity - el.min) / (el.max - el.min)) * 100}%`);
  $('sensitivity-value').textContent = `${Math.round(save.sensitivity * 100)}%`;
}
function showVolume() {
  const el = $('volume');
  el.value = save.volume;
  el.style.setProperty('--fill', `${save.volume * 100}%`);
  $('volume-value').textContent = `${Math.round(save.volume * 100)}%`;
}
// review Google's consent choices: only offered to visitors covered by European or US state privacy
// rules (Google's consent tool tells us which), and kept in step if that becomes known later
const syncConsentButton = () => {
  $('consent-btn')?.classList.toggle('hidden', !ads.consentApplies);
  $('consent-text')?.classList.toggle('hidden', !ads.consentApplies);
};
$('consent-btn')?.addEventListener('click', async () => {
  const note = $('privacy-note');
  note.classList.add('hidden');
  const ok = await ads.openConsentSettings();
  if (ok) return closeSettings();
  note.textContent = "Couldn't open the privacy settings. An ad blocker or privacy extension may be blocking Google's consent tool. If you're not seeing any ads, there's nothing to change.";
  note.classList.remove('hidden');
});

$('touch-picker').addEventListener('click', (e) => {
  const c = e.target.closest('button')?.dataset.c;
  if (!c || c === save.touchControls) return;
  save.touchControls = c;
  track(`setting/touch/${c}`);
  persist();
  syncTouch();
  held.clear();
  $('touch-picker').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.c === c));
  if (tapSteer()) flashSteerHint();
});
$('sensitivity').addEventListener('input', (e) => {
  save.sensitivity = Number(e.target.value);
  applySensitivity();
  showSensitivity();
});
$('sensitivity').addEventListener('change', persist);
$('volume').addEventListener('input', (e) => {
  save.volume = Number(e.target.value);
  sound.setVolume(save.volume);
  showVolume();
});
$('volume').addEventListener('change', () => {
  persist();
  sound.start();
  sound.blorp(3); // a sample at the new level
});
$('colorblind').addEventListener('click', () => {
  save.colorblind = !save.colorblind;
  track(`setting/colorblind/${save.colorblind ? 'on' : 'off'}`);
  document.body.classList.toggle('cb', save.colorblind);
  $('colorblind').classList.toggle('on', save.colorblind);
  $('colorblind').setAttribute('aria-checked', save.colorblind);
  persist();
});
// switching graphics rebuilds materials, so save everything and reload into the same planet
$('quality-picker').addEventListener('click', (e) => {
  const q = e.target.closest('button')?.dataset.q;
  if (!q || q === save.quality) return;
  save.quality = q;
  track(`setting/quality/${q}`);
  persist();
  savePlanet();
  $('warp').classList.add('on');
  setTimeout(() => location.reload(), 350);
});
function closeSettings() {
  $('settings').classList.add('hidden');
}
$('settings-btn').addEventListener('click', openSettings);
$('settings-close').addEventListener('click', closeSettings);
// export/import: one JSON file holding the main save and every planet save
const transferNote = (msg) => {
  $('transfer-note').textContent = msg;
  $('transfer-note').classList.remove('hidden');
};
$('export-btn').addEventListener('click', () => {
  persist();
  const planets = {};
  GALAXY_IDS.forEach((g) => {
    const raw = localStorage.getItem(planetKey(g));
    if (raw) planets[g] = JSON.parse(raw);
  });
  const data = { game: 'blorbit', version: 1, exported: new Date().toISOString(), save, planets };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new window.Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `blorbit-profile-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  transferNote('Profile saved to a file. Import it on your other device to carry on.');
});
$('import-btn').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  const ok = data && data.game === 'blorbit' && data.save && typeof data.save === 'object' && Array.isArray(data.save.unlocked);
  if (!ok) return transferNote("That doesn't look like a Blorbit profile file.");
  if (!confirm('Import this profile? It replaces all the progress on this device.')) return;
  resetting = true; // stop the running game writing the old progress back over the import
  localStorage.setItem(SAVE_KEY, JSON.stringify(data.save));
  GALAXY_IDS.forEach((g) => {
    const p = data.planets && data.planets[g];
    if (p && typeof p === 'object') localStorage.setItem(planetKey(g), JSON.stringify(p));
    else localStorage.removeItem(planetKey(g));
  });
  $('warp').classList.add('on');
  setTimeout(() => location.replace(location.pathname), 450);
});
$('reset-btn').addEventListener('click', () => {
  $('reset-start').classList.add('hidden');
  $('reset-confirm').classList.remove('hidden');
});
$('reset-cancel').addEventListener('click', () => {
  $('reset-confirm').classList.add('hidden');
  $('reset-start').classList.remove('hidden');
});
$('reset-yes').addEventListener('click', () => {
  resetting = true;
  localStorage.removeItem(SAVE_KEY);
  GALAXY_IDS.forEach((g) => localStorage.removeItem(planetKey(g)));
  $('warp').classList.add('on');
  setTimeout(() => location.replace(location.pathname), 450);
});

// ---------------------------------------------------------------- profile

const avatarHtml = () => (save.avatar ? SKINS[save.avatar].emoji : '');
function showAvatar(el) {
  el.textContent = avatarHtml();
  el.classList.toggle('empty', !save.avatar);
  el.title = save.avatar ? SKINS[save.avatar].name : 'No avatar yet';
}
function refreshProfileBadge() {
  showAvatar($('profile-btn-avatar'));
  refreshLevel();
}
function openProfile() {
  renderProfile();
  $('profile').classList.remove('hidden');
}
function closeProfile() {
  $('profile').classList.add('hidden');
  $('share-box').classList.add('hidden');
  pickSlot = null;
}
function renderProfile() {
  $('profile-name').textContent = save.name;
  const { level, into, need, frac } = levelInfo(save.xp);
  $('profile-level').innerHTML = `<span class="lv-badge">${level}</span><div><b>Level ${level} · ${levelTitle(level)}</b>`
    + `<span class="lv-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i></span><small>${into} / ${need} XP to level ${level + 1} · ${save.xp} XP in total</small></div>`;
  showAvatar($('profile-avatar'));
  renderShowcase();
  // Classic Goo is always yours, so only creature skins count (across every galaxy)
  const mine = CREATURE_IDS.filter((id) => save.unlocked.includes(id));
  const picks = ['classic', ...mine];
  $('avatar-picker').innerHTML = `<button class="none ${save.avatar ? '' : 'active'}" data-id="" role="radio" aria-checked="${!save.avatar}" title="No avatar">None</button>`
    + picks.map((id) => `<button class="${save.avatar === id ? 'active' : ''}" data-id="${id}" role="radio" aria-checked="${save.avatar === id}" title="${SKINS[id].name}">${SKINS[id].emoji}</button>`).join('');
  $('avatar-note').textContent = mine.length < CREATURE_IDS.length
    ? `Wake more creatures to unlock more avatars (${mine.length} of ${CREATURE_IDS.length} so far).`
    : 'You have every avatar!';

  const open = unlockedGalaxies().length;
  $('profile-stats').innerHTML = [
    ['Skins unlocked', `${mine.length}/${CREATURE_IDS.length}`],
    ['Collection', `${foundCount(save)}/${TOTAL_FINDS}`],
    ['Cards collected', cardsCollected(save)],
    ['Mastered finds', `${masteredCount(save)}/${TOTAL_FINDS}`],
    ['Stardust', save.stardust],
    ['Planets restored', save.restored],
    ['Galaxies unlocked', `${open}/${GALAXY_IDS.length}`],
  ].map(([label, value]) => `<div class="stat"><small>${label}</small><b>${value}</b></div>`).join('');
  const rarityPips = (counts) => RARITY_TIERS.map((t) => `<span><span class="tier t-${t}"></span>${RARITY[t]} ${counts[t][0]}/${counts[t][1]}</span>`).join('');
  $('profile-rarity').innerHTML = rarityPips(rarityCounts(save));

  const bar = (label, done, total) => `<div class="g-bar"><small><span>${label}</span><span>${done}/${total}</span></small><i style="--p:${total ? (done / total) * 100 : 0}%"></i></div>`;
  $('profile-galaxies').innerHTML = GALAXY_IDS.map((g) => {
    const def = GALAXIES[g];
    if (!isGalaxyUnlocked(save, g)) return `<div class="g-row locked"><header>🔒 ${def.name}<em>Locked</em></header></div>`;
    const [woken, creatures] = wokenIn(save, g);
    const restored = save.restoredIn[g] || 0;
    return `<div class="g-row"><header>${def.emoji} ${def.name}<em>🪐 ${restored} restored</em></header><div class="g-bars">`
      + bar('Creatures woken', woken, creatures)
      + bar('Finds', foundIn(save, g), totalFindsIn(g))
      + `<div class="g-rarity">${rarityPips(rarityCounts(save, def.biomes))}</div></div></div>`;
  }).join('');
}
// the three showcase slots on the profile card; tapping one opens a picker of the finds you've discovered
let pickSlot = null; // which slot the picker is choosing for
let pickTab = 'wild';
const findTitle = (k) => {
  const f = FIND_INDEX.get(k);
  return `${f.name} (${RARITY[f.rarity]}) · ${BIOMES[f.biomeId].name}, ${GALAXIES[galaxyOfBiome(f.biomeId)].name}`;
};
function renderShowcase() {
  $('showcase').innerHTML = save.showcase.map((k, i) => {
    const sel = i === pickSlot ? ' picking' : '';
    if (!k) return `<button class="slot empty${sel}" data-i="${i}" title="Choose a find to show off" aria-label="Empty showcase slot ${i + 1}">+</button>`;
    const f = FIND_INDEX.get(k);
    return `<button class="slot ${f.rarity}${sel}" data-i="${i}" title="${findTitle(k)}" aria-label="${findTitle(k)}">${f.emoji}</button>`;
  }).join('');
  const any = foundCount(save) > 0;
  const rarest = rarestFinds(save);
  const same = rarest.length === save.showcase.filter(Boolean).length && rarest.every((k) => save.showcase.includes(k));
  $('showcase-note').innerHTML = any
    ? `Tap a slot to show off up to 3 of your favourite finds.${same ? '' : ' <button class="link" id="showcase-rarest">Pick my rarest</button>'}`
    : 'Restore spots and open card packs to find something to show off.';
  renderShowcasePicker();
}
function renderShowcasePicker() {
  const el = $('showcase-picker');
  el.classList.toggle('hidden', pickSlot === null);
  if (pickSlot === null) return;
  renderKeepingTabs(el, () => {
    const cur = save.showcase[pickSlot];
    const rows = GALAXIES[pickTab].biomes.map((b) => {
      const items = BIOMES[b].finds.filter(([, name]) => save.finds[`${b}:${name}`]).map(([emoji, name, rarity]) => {
        const k = `${b}:${name}`;
        return `<button class="slot ${rarity} ${k === cur ? 'chosen' : ''}" data-key="${k}" title="${findTitle(k)}" aria-label="${findTitle(k)}">${emoji}</button>`;
      }).join('');
      return items ? `<div class="book-row"><div class="book-head"><b>${BIOMES[b].name}</b></div><div class="slots">${items}</div></div>` : '';
    }).join('');
    el.innerHTML = `<div class="picker-head">Choose a find for slot ${pickSlot + 1}${cur ? '<button class="btn secondary small" data-action="clear">Remove</button>' : ''}</div>`
      + galaxyTabs(save, pickTab, planet?.galaxy ?? save.galaxy) + (rows || '<p class="none">Nothing found in this galaxy yet.</p>');
  });
}
$('showcase').addEventListener('click', (e) => {
  const i = e.target.closest('.slot')?.dataset.i;
  if (i === undefined) return;
  pickSlot = pickSlot === Number(i) ? null : Number(i);
  const cur = save.showcase[pickSlot];
  pickTab = (cur && galaxyOfBiome(FIND_INDEX.get(cur).biomeId)) || (planet?.galaxy ?? save.galaxy);
  renderShowcase();
});
$('showcase-note').addEventListener('click', (e) => {
  if (!e.target.closest('#showcase-rarest')) return;
  save.showcase = cleanShowcase({ finds: save.finds, showcase: rarestFinds(save) });
  pickSlot = null;
  persist();
  renderShowcase();
});
$('showcase-picker').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-action="tab"]');
  if (tab) { pickTab = tab.dataset.id; return renderShowcasePicker(); }
  if (e.target.closest('[data-action="clear"]')) save.showcase[pickSlot] = null;
  else {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (!key) return;
    // a find can only fill one slot, so picking one that's already showcased swaps the two
    const other = save.showcase.indexOf(key);
    if (other >= 0) save.showcase[other] = save.showcase[pickSlot];
    save.showcase[pickSlot] = key;
  }
  pickSlot = null;
  persist();
  renderShowcase();
});
$('profile-btn').addEventListener('click', openProfile);
$('profile-close').addEventListener('click', closeProfile);
$('name-regen').addEventListener('click', () => {
  let name;
  do name = blobName(); while (name === save.name);
  save.name = name;
  persist();
  $('profile-name').textContent = name;
  refreshProfileBadge();
  const b = $('name-regen');
  b.classList.remove('spin');
  void b.offsetWidth;
  b.classList.add('spin');
});
// "come and play" message with the player's stats, shown in a box they can copy from
const shareText = () => {
  const shown = save.showcase.filter(Boolean).map((k) => FIND_INDEX.get(k).emoji).join(' ');
  return `${save.avatar ? SKINS[save.avatar].emoji + ' ' : ''}${save.name} is playing Blorbit, a cosy game about bringing tiny planets back to life!\n\n`
    + `Level ${levelInfo(save.xp).level} ${levelTitle(levelInfo(save.xp).level)} · 🃏 ${foundCount(save)}/${TOTAL_FINDS} cards · 🌸 ${unlockedGalaxies().length}/${GALAXY_IDS.length} galaxies · 🪐 ${save.restored} planets restored`
    + `${shown ? `\n\nMy favourite finds: ${shown}` : ''}\n\nCome and play: https://blorbit.io`;
};
$('profile-share').addEventListener('click', () => {
  const box = $('share-box');
  box.classList.toggle('hidden');
  if (box.classList.contains('hidden')) return;
  $('share-text').value = shareText();
  $('share-copy').textContent = 'Copy';
});
$('share-copy').addEventListener('click', async () => {
  const ta = $('share-text');
  try { await navigator.clipboard.writeText(ta.value); }
  catch { ta.select(); document.execCommand('copy'); } // older browsers and plain-http pages
  $('share-copy').textContent = 'Copied!';
});
$('avatar-picker').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const id = b.dataset.id || null;
  if (id && !save.unlocked.includes(id)) return;
  save.avatar = id;
  persist();
  renderProfile();
  refreshProfileBadge();
});
refreshProfileBadge();

// ---------------------------------------------------------------- shop

// rewarded videos for free Card packs (Google Ad Manager); off unless an ad unit is configured
const ads = new RewardedAds({ onPause: () => sound.pauseForAd(true), onResume: () => sound.pauseForAd(false) });
ads.onChange(syncConsentButton); // privacy rules for this visitor can become known after Settings first opens
const shop = new Shop({
  save, persist, sound, ads,
  currentGalaxy: () => planet?.galaxy ?? save.galaxy,
  onCollection: updateBookCount,
  onOpenBook: (g) => toggleBook(g),
  onDust: refreshDust,
  onClose: () => {
    // opened from the "Planet restored" card: come back to it afterwards
    if (shopFromFinale) {
      $('finale-dust').textContent = save.stardust;
      $('finale').classList.remove('hidden');
    }
    shopFromFinale = false;
  },
});
let shopFromFinale = false;
$('finale-shop').addEventListener('click', () => {
  $('finale').classList.add('hidden');
  shopFromFinale = true;
  shop.open();
});
$('shop-btn').addEventListener('click', () => shop.toggle());

// little slime droplets flicking off the back of the blob
function spawnDrips(dt, moving) {
  dripTimer -= dt * Math.min(1, moving);
  if (dripTimer >= 0) return;
  dripTimer = 0.09;
  const p = blob.position.clone().addScaledVector(blob.f, -0.5 * Math.sign(blob.speed || 1)).add(new THREE.Vector3().randomDirection().multiplyScalar(0.35));
  const v = blob.p.clone().multiplyScalar(1 + Math.random() * 1.5).add(new THREE.Vector3().randomDirection().multiplyScalar(0.8));
  particles.spawn(p, v, new THREE.Color(SKINS[blob.skinId].slime).multiplyScalar(0.7), 0.22, 0.5, 9);
}

let bookTab = 'wild';
function toggleBook(tab) {
  const book = $('book');
  if (!book.classList.contains('hidden')) return book.classList.add('hidden');
  bookTab = typeof tab === 'string' ? tab : planet.galaxy;
  renderBook();
  book.classList.remove('hidden');
}
function renderBook() {
  renderKeepingTabs($('book-grid'), renderBookBody);
}
function renderBookBody() {
  const g = bookTab;
  $('book-grid').innerHTML = galaxyTabs(save, g, planet.galaxy) + GALAXIES[g].biomes.map((b) => {
    const def = BIOMES[b];
    const woke = save.unlocked.includes(def.creature);
    const items = def.finds.map(([emoji, name, rarity]) => {
      const n = save.finds[`${b}:${name}`];
      const r = rankInfo(rarity, n);
      const title = n ? `${name} (${RARITY[rarity]}): ${r.name}, ${r.text}` : `??? (${RARITY[rarity]})`;
      return `<div class="slot ${rarity} ${n ? '' : 'locked'}${r.rank === RANKS.length ? ' mastered' : ''}" data-key="${b}:${name}" title="${title}">${n ? `${emoji}<i class="rank-bar" style="background:linear-gradient(90deg, ${rankStops(rarity, n, 100, 6, '%')})"></i>` : '❔'}</div>`;
    }).join('');
    const found = def.finds.filter(([, name]) => save.finds[`${b}:${name}`]).length;
    return `<div class="book-row"><div class="book-head"><span class="${woke ? '' : 'dim'}">${woke ? SKINS[def.creature].emoji : '❔'}</span><b>${def.name}</b><em>${found}/${def.finds.length}</em></div><div class="slots">${items}</div></div>`;
  }).join('');
  $('book-detail').textContent = '';
  const restored = save.restoredIn[g] || 0;
  $('book-total').textContent = `${foundIn(save, g)} of ${totalFindsIn(g)} ${GALAXIES[g].name} finds · ${masteredIn(save, GALAXIES[g].biomes)} mastered · ✨ ${save.stardust} stardust · ${restored} planet${restored === 1 ? '' : 's'} restored here`;
}
$('book-legend').innerHTML = `Collect duplicates to rank up your finds: ${RANKS.map((r, i) => `<b><i class="dot${i === RANKS.length - 1 ? ' top' : ''}" style="background:${RANK_DOTS[i]}"></i>${r}</b>`).join(' → ')}. The bar under each find fills with these colours as you collect copies; a full bar means Mastered, which shimmers and earns big XP.`;
$('book-grid').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot[data-key]');
  if (slot && !slot.classList.contains('locked')) {
    const f = FIND_INDEX.get(slot.dataset.key), n = save.finds[slot.dataset.key], r = rankInfo(f.rarity, n);
    $('book-detail').textContent = `${f.emoji} ${f.name} · ${RARITY[f.rarity]} · ${r.name} (×${n}) · ${r.text}`;
  }
  const tab = e.target.closest('[data-action="tab"]');
  if (tab) { bookTab = tab.dataset.id; renderBook(); }
});
$('book-btn').addEventListener('click', () => toggleBook());
$('book-close').addEventListener('click', () => toggleBook());
$('book-shop').addEventListener('click', () => { $('book').classList.add('hidden'); shop.open(bookTab); });
updateBookCount();

function completeRegion(i) {
  const r = regions[i];
  r.done = true;
  completed++;
  track(`biome-restored/${planet.biomes[i]}`);
  track(`creature-woken/${r.id}`);
  addXp(save, XP.biome);
  planet.completeRegion(i);
  planet.patches.forEach((p, k) => { if (p.region === i && p.done < 0) completePatch(k, true); });
  sound.ping(completed - 1);
  hitstop = 0.11;
  fovKick = 7;
  shake = 0.3;
  blob.jiggle(1.6);
  r.chip.classList.add('done');
  r.ring.classList.add('done');

  const center = planet.centers[i];
  particles.burst(surfacePoint(center, 0.5), center, [planet.aliveCols[i], WHITE, GOLD], 160, 10, 0.7, 2);
  spawnCritters(planet.defs[i].critters, center, planet.biomeRadius[i], 1200);
  particles.burst(blob.position, blob.p, [new THREE.Color(SKINS[blob.skinId].slime), WHITE], 40, 5, 0.4, 1);

  const creature = creatures[i];
  setTimeout(() => {
    creature.wake();
    sound.wake();
  }, 500);
  setTimeout(() => particles.burst(creature.worldTop(), center, [PINK, WHITE], 30, 3.5, 0.45, 1.2), 1000);
  setTimeout(() => {
    const skin = SKINS[r.id];
    if (!save.unlocked.includes(r.id)) {
      const before = unlockedGalaxies();
      save.unlocked.push(r.id);
      const opened = unlockedGalaxies().filter((g) => !before.includes(g));
      if (opened.length) {
        track(`galaxy-unlocked/${opened[0]}/creatures`);
        setTimeout(() => announceGalaxy(opened[0]), 3200);
      }
      persist();
      sound.unlock();
      buildSkinBar();
      $('skins').querySelector(`[data-id="${r.id}"]`)?.classList.add('fresh');
      toast(`${skin.emoji} ${r.biome.name} restored!<small>${cap(r.id)} woke up. New skin unlocked: press ${skinKey(r.id)} to wear it</small>`);
    } else {
      toast(`${skin.emoji} ${r.biome.name} restored!<small>${completed} of ${NUM_REGIONS} friends woken</small>`);
    }
  }, 1400);

  savePlanet();
  const p = planet;
  if (completed === NUM_REGIONS) setTimeout(() => p === planet && finale(), 3400);
}

// a newly unlocked galaxy: celebrate, badge the galaxy button, offer it on the finale card
let galaxyToVisit = null;
function announceGalaxy(g) {
  galaxyToVisit = g;
  sound.fanfare();
  refreshGalaxyBadge();
  if (state === 'finale') refreshFinaleGalaxy();
  const how = state === 'title' ? 'Pick it below to play' : `Tap ${GALAXIES[planet.galaxy].emoji} next to the planet name to travel there`;
  toast(`${GALAXIES[g].emoji} New galaxy unlocked: ${GALAXIES[g].name}!<small>${how}</small>`);
}
$('finale-galaxy').addEventListener('click', () => {
  $('finale').classList.add('hidden');
  const g = galaxyToVisit;
  galaxyToVisit = null;
  travelTo(g, () => (state = 'play'));
});

function finale() {
  state = 'finale';
  save.restored++;
  track(`planet-restored/${planet.galaxy}`);
  save.restoredIn[planet.galaxy] = (save.restoredIn[planet.galaxy] || 0) + 1;
  addXp(save, XP.planet);
  persist();
  sound.fanfare();
  const colors = [...planet.aliveCols, WHITE, GOLD];
  for (let k = 0; k < 6; k++) {
    setTimeout(() => {
      const d = new THREE.Vector3().randomDirection();
      particles.burst(surfacePoint(d, 0.5), d, colors, 120, 12, 0.8, 2.2);
    }, k * 220);
  }
  $('finale-creatures').textContent = regions.map((r) => SKINS[r.id].emoji).join('');
  $('finale-dust').textContent = save.stardust;
  setTimeout(() => {
    refreshFinaleGalaxy();
    $('finale').classList.remove('hidden');
  }, 1800);
}

// the unlock is announced a little after the last biome wakes, which can be after the finale starts
function refreshFinaleGalaxy() {
  const g = galaxyToVisit && galaxyToVisit !== planet.galaxy ? galaxyToVisit : null;
  $('finale-galaxy').classList.toggle('hidden', !g);
  if (g) $('finale-galaxy').textContent = `${GALAXIES[g].emoji} Visit ${GALAXIES[g].name}`;
}

// ---------------------------------------------------------------- per-frame play logic

let stepAccum = 0;
let freshSinceStep = 0;
let streak = 0;
let dripTimer = 0;
let lifeTimer = 0;
let prevSteer = 0;
let dustCombo = 0;
let lastDust = -10;
let dustSaveTimer = 0;
let moteAccum = 0;

const sleeping = [];
function updatePlay(dt) {
  const { steer, throttle } = state === 'play' ? readInput() : { steer: 0, throttle: 0 };
  if (steer !== 0 && prevSteer === 0) {
    sound.turnSquelch();
    blob.jiggle(0.35);
  }
  prevSteer = steer;

  sleeping.length = 0;
  for (const c of creatures) if (c.state === 'sleeping') sleeping.push(c.dir);
  blob.update(dt, steer, throttle, gameTime, planet, sleeping);
  if (state === 'title') return;

  const fresh = planet.paint(blob.p, BRUSH);
  freshSinceStep += fresh;
  const moving = Math.abs(blob.speed);

  // a bloop every ~blob-length; the pitch climbs while you're slime-ing new ground
  stepAccum += moving * dt;
  if (stepAccum > 0.9) {
    stepAccum = 0;
    if (freshSinceStep > 4) {
      streak = Math.min(streak + 1, 11);
      sound.blorp(streak);
    } else {
      streak = Math.max(0, streak - 3);
      sound.squish();
    }
    freshSinceStep = 0;
  }
  sound.updateRoll(blob.rollAngle, Math.min(1, moving / 2));

  spawnDrips(dt, moving);

  const here = planet.regionAt(blob.p);
  if (here !== currentBiome) setBiome(here);

  const got = stardust.update(dt, gameTime, blob.position);
  for (const pos of got) {
    dustCombo = gameTime - lastDust < 1.2 ? dustCombo + 1 : 0;
    lastDust = gameTime;
    sound.pickup(dustCombo);
    save.stardust++;
    particles.burst(pos, blob.p, [GOLD, WHITE], 8, 3, 0.3, 0.6);
    $('shop-btn').classList.remove('bump');
    void $('shop-btn').offsetWidth;
    $('shop-btn').classList.add('bump');
  }
  if (got.length) {
    blob.ripple();
    refreshDust();
    dustSaveTimer = 1;
  }
  if (dustSaveTimer > 0 && (dustSaveTimer -= dt) <= 0) persist();

  // ambient motes for the biome you're in; busier once it's restored
  const [pcols, grav, rate] = planet.defs[here].particles;
  moteAccum += dt * rate * (0.35 + 0.65 * planet.coverage(here));
  while (moteAccum > 1) {
    moteAccum -= 1;
    const off = new THREE.Vector3().randomDirection().projectOnPlane(blob.p).normalize().multiplyScalar(1 + Math.random() * 8);
    const d = blob.position.clone().add(off).normalize();
    const pos = d.clone().multiplyScalar(planet.heightAt(d) + (grav > 0 ? 3 + Math.random() * 2 : 0.3 + Math.random()));
    const vel = new THREE.Vector3().randomDirection().multiplyScalar(0.4);
    const col = new THREE.Color(pcols[Math.floor(Math.random() * pcols.length)]);
    particles.spawn(pos, vel, col, 0.16 + Math.random() * 0.1, 3 + Math.random() * 2, grav);
  }

  planet.patches.forEach((p, k) => {
    if (p.done < 0 && planet.patchCoverage(k) >= 0.93) completePatch(k);
  });
  for (let i = 0; i < NUM_REGIONS; i++) {
    const r = regions[i];
    if (!r.done && !r.pending && planet.regionComplete(i)) {
      // let the last spot's ping land before the big biome celebration
      r.pending = true;
      const p = planet;
      setTimeout(() => p === planet && !r.done && completeRegion(i), 700);
    }
  }

  lifeTimer -= dt;
  if (lifeTimer < 0) {
    lifeTimer = 0.5;
    sound.setLife(planet.totalCoverage());
  }
}

const BIG_PROPS = new Set(['tree', 'bigOak', 'pine', 'palm', 'cactus', 'snowman', 'bush', 'glowShroom', 'lantern', 'crystal']);
function onPop(item, kind) {
  if (item.patch >= 0 || BIG_PROPS.has(kind)) {
    sound.bloomTinkle();
    if (Math.random() < 0.6) {
      const up = item.pos.clone().normalize();
      particles.burst(item.pos.clone().addScaledVector(up, 0.5), up, [item.alive, WHITE], 4, 2.5, 0.35, 0.8);
    }
  } else if (kind === 'flower' || kind === 'snowdrop') sound.bloomTinkle();
}

// ---------------------------------------------------------------- camera

const cam = { pos: new THREE.Vector3(0, 10, 28), up: new THREE.Vector3(0, 1, 0), target: new THREE.Vector3() };
const desiredPos = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();
// follow camera: height above / distance behind the blob, and where it looks
const CAM = { up: 11, back: 4, ahead: 1.8, drop: 0.5 };
let orbit = 0;
let snapCamera = true; // jump straight to the first framing instead of gliding through the planet

const right = new THREE.Vector3();
const side = new THREE.Vector3();
const camRight = new THREE.Vector3();
const sunDir = new THREE.Vector3();
function updateCamera(dt) {
  right.crossVectors(blob.p, blob.f);
  // portrait screens are narrow, so back the camera off until the planet fits side to side
  const zoom = THREE.MathUtils.clamp(1.05 / camera.aspect, 1, 1.8);
  if (state === 'title') {
    orbit += dt * 0.12;
    side.copy(blob.f).multiplyScalar(Math.cos(orbit)).addScaledVector(right, Math.sin(orbit));
    desiredPos.copy(blob.p).multiplyScalar(0.8).addScaledVector(side, 0.6).normalize().multiplyScalar(24 * zoom);
    desiredTarget.set(0, 0, 0);
  } else if (state === 'finale') {
    desiredPos.copy(cam.pos).normalize().multiplyScalar(25 * zoom).applyAxisAngle(blob.p, dt * 0.15);
    desiredTarget.set(0, 0, 0);
  } else {
    desiredPos.copy(blob.position).addScaledVector(blob.p, CAM.up * zoom).addScaledVector(blob.f, -CAM.back * zoom);
    desiredTarget.copy(blob.position).addScaledVector(blob.f, CAM.ahead).addScaledVector(blob.p, -CAM.drop);
  }
  if (snapCamera) {
    cam.pos.copy(desiredPos);
    cam.target.copy(desiredTarget);
    cam.up.copy(blob.p);
    snapCamera = false;
  }
  const k = 1 - Math.exp(-dt * (state === 'play' ? 4 : 1.6));
  cam.pos.lerp(desiredPos, k);
  cam.target.lerp(desiredTarget, k);
  cam.up.lerp(blob.p, k).normalize();

  camera.position.copy(cam.pos);
  if (shake > 0) {
    camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * 0.25));
    shake = Math.max(0, shake - dt * 1.5);
  }
  camera.up.copy(cam.up);
  camera.lookAt(cam.target);
  fovKick *= Math.exp(-dt * 5);
  camera.fov = 55 + fovKick;
  camera.updateProjectionMatrix();

  // keep the sun over our shoulder so the visible side is always lit
  camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  sunDir.copy(cam.pos).normalize().multiplyScalar(0.7).addScaledVector(cam.up, 0.6).addScaledVector(camRight, 0.45).normalize();
  planet.uniforms.uSunDir.value.copy(sunDir);
  sun.position.copy(sunDir).multiplyScalar(50);
  sky.update(dt);
  if (grade) grade.uniforms.uTime.value = (grade.uniforms.uTime.value + dt) % 10;
}

// ---------------------------------------------------------------- loop

// ?seed=123 visits a specific planet; otherwise resume the last unfinished one, or make a new one
{
  const params = new URLSearchParams(location.search);
  const urlSeed = Number(params.get('seed'));
  const urlGalaxy = GALAXIES[params.get('galaxy')] ? params.get('galaxy') : save.galaxy;
  if (urlSeed) newPlanet(urlSeed, urlGalaxy);
  else loadGalaxyPlanet(save.galaxy);
}
let last = performance.now();
let nextFrame = last;
let wasPaused = false;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const paused = shop.isOpen() || !$('book').classList.contains('hidden') || !$('settings').classList.contains('hidden') || !$('profile').classList.contains('hidden');
  const changed = wasPaused !== paused;
  if (!changed && nowMs + 0.5 < nextFrame) return;
  // Carry the fractional refresh over on 90/144 Hz screens. Drop missed
  // deadlines after a stall and resume immediately when a panel closes.
  const interval = 1000 / (paused ? 12 : 60);
  if (changed || nowMs - nextFrame >= interval) nextFrame = nowMs;
  nextFrame += interval;
  const elapsed = nowMs - last;
  const realDt = Math.min(elapsed / 1000, changed ? 1 / 60 : 1 / 20);
  last = nowMs;
  wasPaused = paused;
  if (auto) {
    if (paused || changed || state !== 'play' || document.hidden || elapsed > 1000) auto.reset();
    else if (auto.sample(elapsed, window.devicePixelRatio)) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, auto.scale));
      const scale = renderer.getPixelRatio() / Math.min(1, window.devicePixelRatio);
      particles.points.material.uniforms.uScale.value = scale;
      backdrop.starUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2) * scale;
    }
  }
  if (hitstop > 0) {
    hitstop -= realDt;
    timeScale = 0.06;
  } else {
    timeScale += (1 - timeScale) * Math.min(1, realDt * 9);
  }
  const dt = paused ? 0 : realDt * timeScale;
  gameTime += dt;

  if (!paused) updatePlay(dt);
  updateGoalHint();
  planet.uniforms.uGuide.value = Math.max(0, 1 - save.spotsDone / GUIDE_SPOTS);
  if (!paused) planet.update(dt, state === 'title' ? null : onPop);
  creatures.forEach((c) => c.update(dt, gameTime, blob, critters.list));
  if (!paused) particles.update(dt);
  updateCamera(realDt);
  planet.cullProps(camera.position);
  if (!paused) critters.update(dt, auto?.reduced);
  backdrop.update(realDt, camera);
  atmosphere.weather.reducedDetail = auto?.reduced;
  atmosphere.pixelRatio = renderer.getPixelRatio();
  atmosphere.update(dt, blob.position);
  updateUI(realDt);
  if (TIERS[quality.tier].post) composer.render();
  else renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// everything's loaded: show the galaxy picker, then swap the loading screen for it
checkSkins();
document.body.classList.add('on-title');
showTitleGalaxies();
titleReady = true;
refreshGalaxyBadge();
reveal();

// Hide the rolling-blob loader and show the game. Waits for the web fonts (so the title doesn't
// jump in size as they swap in) and for a couple of drawn frames, and keeps the blob up for at
// least a moment so a fast load doesn't just flash it.
async function reveal() {
  const MIN_SHOWN = 700; // ms since the page started
  const fonts = document.fonts?.ready ?? Promise.resolve();
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 2000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const wait = MIN_SHOWN - performance.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  document.body.classList.remove('booting');
  document.body.classList.add('revealing');
  $('loader').classList.add('out');
  setTimeout(() => {
    $('loader').remove();
    document.body.classList.remove('revealing');
  }, 700);
}

document.addEventListener('click', (e) => e.target.closest?.('a[href*="buymeacoffee"]') && track('coffee-click'));

// handy for debugging from the console
refreshDust();
refreshLevel();
window.blorbit = { atmosphere, shop, ads, save, newPlanet, travelTo, enterGalaxy, planetKey, galaxyOf: galaxyOfBiome, CAM, camera, backdrop, planet: () => planet, rollFind, addXp, toggleBook, completeRegion, completePatch, buildSkinBar, blob, sound, keys };
