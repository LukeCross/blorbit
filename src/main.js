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
import { Companion } from './companion.js';
import { Creature } from './creature.js';
import { Particles } from './particles.js';
import { Sound } from './audio.js';
import { SKINS, CREATURE_IDS, skinIcon } from './skins.js';
import { GALAXIES, GALAXY_IDS, creaturesOf, isGalaxyUnlocked, unlockProgress, checkSkins, galaxyOfBiome } from './galaxies.js';
import { Critters } from './critters.js';
import { Stardust } from './stardust.js';
import { RARITY, RATES, drawFind, foundIn, totalFindsIn, RANKS, rankInfo, rankStops } from './collection.js';
import { addXp, onXp, levelInfo, levelTitle } from './xp.js';
import { Shop } from './shop.js';
import { RewardedAds } from './ads.js';
import { track } from './analytics.js';
import { planetName, timeSeed } from './names.js';
import { initDebug } from './debug.js';
import { fixEmojiFont } from './emojifont.js';
import { initInstall } from './install.js';

import { initMotion, reducedMotion } from './motion.js';
import { initBook } from './book.js';
import { createCameraRig } from './camera.js';
import { createSpotHint } from './spotHint.js';
import { initInput } from './input.js';
import { initProfile } from './profile.js';
import { rewardSpot, rewardRegion } from './progression.js';
import { galaxyCards, linkedPlanet, clearVisit, VISIT_KEY } from './travel.js';
import { SAVE_KEY, GUIDE_SPOTS, planetKey, loadSave, packBits, unpackBits, exportProfile, validProfile, importProfile } from './save.js';

fixEmojiFont();

// ---------------------------------------------------------------- save data

const save = loadSave(localStorage);
let visiting = linkedPlanet(save, new URLSearchParams(location.search));
document.body.classList.toggle('cb', save.colorblind);
quality.tier = save.quality === 'auto' ? detectTier() : save.quality;
let resetting = false; // once a reset starts, nothing may write the old progress back
const persist = () => !resetting && localStorage.setItem(SAVE_KEY, JSON.stringify(save));
initMotion(save, persist);
// Both tabs start with this galaxy's creatures (locked ones too), then friends from other galaxies.
const hereCreatures = () => creaturesOf(planet?.galaxy ?? save.galaxy);
function skinKey(id) {
  if (!id || id === 'classic') return '-';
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
let companion = null;
function updateCompanion(dt) {
  if (!save.companion) return;
  companion ??= new Companion(scene, save.companion);
  companion.update(dt, planet, blob, spotHint.direction);
}

function selectCompanion(id) {
  if (id !== null && (!CREATURE_IDS.includes(id) || !save.unlocked.includes(id))) return;
  if (id === save.companion) return;
  companion?.dispose();
  companion = null;
  save.companion = id;
  persist();
  updatePickerSelection('companion');
  if (state === 'play') updateCompanion(0); // Preview the new friend while play is paused.
}

let regions = [];
let completed = 0;
let state = 'title'; // title | play | guide | finale
let gameTime = 0;
let hitstop = 0;
let timeScale = 1;
let currentBiome = -1;

const $ = (id) => document.getElementById(id);
initInstall($);
const CIRC = 2 * Math.PI * 16;
const CIRC_W = 2 * Math.PI * 23;

function newPlanet(seed = timeSeed(), galaxy = save.galaxy) {
  spotHint.clear();
  if (companion) companion.group.visible = companion.shadow.visible = false;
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

const skinTabs = ['skin', 'companion'];
let skinTab = 'skin';
const currentChoice = (kind) => kind === 'skin' ? blob.skinId : save.companion;
function choiceName(kind, id) {
  if (!id) return 'None';
  return kind === 'skin' ? SKINS[id].name : SKINS[id].name.replace(/ Blob$/, '');
}

function updatePickerSelection(kind) {
  const id = currentChoice(kind);
  if (kind === 'skin') {
    $('skins-btn').innerHTML = skinIcon(id);
    $('skins-btn').setAttribute('aria-label', `Change skin or companion, wearing ${SKINS[id].name}`);
  }
  if (kind === skinTab) $('skin-name').textContent = choiceName(kind, id);
  for (const button of $(`${kind}-grid`).children) {
    const active = button.dataset.id === (id || '');
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  }
}

function buildSkinBar() {
  const here = hereCreatures();
  const others = CREATURE_IDS.filter((id) => !here.includes(id) && save.unlocked.includes(id));
  for (const kind of skinTabs) {
    const choices = [kind === 'skin' ? 'classic' : '', ...here, ...others];
    $(`${kind}-grid`).innerHTML = choices.map((id) => {
      const unlocked = !id || save.unlocked.includes(id);
      const key = skinKey(id);
      const title = unlocked ? choiceName(kind, id) + (key ? ` (press ${key})` : '') : `Wake ${choiceName('companion', id)} to unlock`;
      return `<button class="skin ${id ? '' : 'none'} ${unlocked ? '' : 'locked'}" data-id="${id}" ${unlocked ? '' : 'disabled'}
        title="${title}" aria-label="${title}"><span>${id ? skinIcon(id) : 'None'}</span>${unlocked && key ? `<i class="key">${key}</i>` : ''}</button>`;
    }).join('');
    updatePickerSelection(kind);
  }
}

function showSkinTab(kind) {
  skinTab = kind;
  for (const name of skinTabs) {
    const tab = $(`${name}-tab`);
    const selected = name === kind;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', selected);
    tab.tabIndex = selected ? 0 : -1;
    $(`${name}-grid`).classList.toggle('hidden', !selected);
  }
  $('skin-name').textContent = choiceName(kind, currentChoice(kind));
  $(`${kind}-tab`).focus();
  $(`${kind}-grid`).querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

function showSkins(open, restoreFocus = true) {
  $('world-rings').classList.toggle('hidden', open);
  $('skin-menu').classList.toggle('hidden', !open);
  $('skins-btn').setAttribute('aria-expanded', open);
  if (open) {
    $('skins-btn').classList.remove('fresh');
    showSkinTab('skin');
  } else if (restoreFocus) {
    $('skins-btn').focus({ preventScroll: true });
  }
}
$('skins-btn').addEventListener('click', () => showSkins($('skin-menu').classList.contains('hidden')));
for (const kind of skinTabs) {
  $(`${kind}-tab`).addEventListener('click', () => showSkinTab(kind));
  $(`${kind}-grid`).addEventListener('click', (e) => {
    const button = e.target.closest('button:enabled');
    if (!button) return;
    if (kind === 'skin') equip(button.dataset.id);
    else selectCompanion(button.dataset.id || null);
  });
}
$('skin-tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  e.stopPropagation();
  showSkinTab(skinTab === 'skin' ? 'companion' : 'skin');
});
for (const event of ['pointerdown', 'focusin']) {
  document.addEventListener(event, (e) => {
    if (!$('skin-menu').classList.contains('hidden') && !$('skins').contains(e.target)) showSkins(false, false);
  });
}

let pendingSkinBurst = false;
function equip(id) {
  if (!id || !save.unlocked.includes(id) || id === blob.skinId) return;
  blob.setSkin(id);
  save.equipped = id;
  track(`skin/${id}`);
  planet.setSlimeColor(SKINS[id].slime);
  persist();
  sound.skinSwap();
  pendingSkinBurst = true;
  updatePickerSelection('skin');
  if (!$('profile').classList.contains('hidden')) renderSkin();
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

const spotHint = createSpotHint($('spot-hint'), $('find-spot'), blob, camera);
$('find-spot').addEventListener('click', () => {
  if (state === 'play' && !warping && !isPaused()) spotHint.show(planet);
});

const { keys, held, readInput, KEYMAP } = initInput({ $, renderer, tapSteer, save });

window.addEventListener('keydown', (e) => {
  if ($('replace-dialog').open || $('install-dialog').open) return; // leave Escape and Enter to the dialog
  // on the title, Enter jumps back into the galaxy you were last in; everything else waits for a pick
  if (state === 'title') {
    if (e.code === 'Enter' && e.target === document.body && titleReady && !isPaused()) enterGalaxy(visiting?.galaxy ?? save.galaxy);
    // the shop and collection work from the title too
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'KeyB') toggleBook();
    if (e.code === 'KeyP') shop.toggle();
    if (e.code === 'Escape') { if (state === 'guide') closeGuide(); shop.closeOffer(); shop.close(); $('book').classList.add('hidden'); closeSettings(); closeProfile(); }
    return;
  }
  if (e.target instanceof HTMLInputElement) return; // arrow keys belong to a focused slider, not the blob
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  const classic = e.code === 'Minus' || e.code === 'NumpadSubtract';
  if (!$('skin-menu').classList.contains('hidden') &&
      (KEYMAP[e.code] || ['Escape', 'KeyB', 'KeyP', 'KeyG', 'KeyN', 'KeyF'].includes(e.code))) {
    showSkins(false);
    if (e.code === 'Escape') return;
  }
  if (KEYMAP[e.code]) {
    keys[KEYMAP[e.code]] = true;
    e.preventDefault();
  }
  if (e.code === 'KeyF' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) $('find-spot').click();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR') toggleAutoRoll();
  if (e.code === 'KeyB') toggleBook();
  if (e.code === 'KeyP') shop.toggle();
  if (e.code === 'KeyN') $('new-planet').click();
  if (e.code === 'Escape') { if (state === 'guide') closeGuide(); shop.closeOffer(); shop.close(); $('book').classList.add('hidden'); $('galaxies').classList.add('hidden'); closeSettings(); closeProfile(); }
  if (classic || digit) {
    const open = !$('skin-menu').classList.contains('hidden');
    const id = classic ? 'classic' : hereCreatures()[(Number(digit[1]) + 9) % 10];
    if (open && skinTab === 'companion') selectCompanion(classic ? null : id);
    else equip(id);
    if (open) $(`${skinTab}-grid`).querySelector('.active')?.focus();
  }
  if (e.code === 'KeyG') toggleGalaxies();
});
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
  if (visiting) return returnHome();
  warpToNewPlanet();
});
// ---------------------------------------------------------------- resume

function savePlanet() {
  if (!planet || resetting) return;
  const storage = visiting ? sessionStorage : localStorage;
  storage.setItem(visiting ? VISIT_KEY : planetKey(planet.galaxy), JSON.stringify({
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
function flushProgress() {
  if (dustSaveTimer > 0) persist();
  savePlanet();
}
document.addEventListener('visibilitychange', () => document.hidden && flushProgress());
window.addEventListener('pagehide', flushProgress);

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
    rig.arrive();
    $('warp').classList.remove('on');
    toast(`Welcome to ${$('planet-name').textContent}<small>A brand-new planet, just for you</small>`);
    warping = false;
  }, reducedMotion ? 0 : 450);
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
    if (visiting) endVisit();
    save.galaxy = g;
    track(`galaxy-entered/${g}`);
    if (!save.seenGalaxies.includes(g)) save.seenGalaxies.push(g);
    persist();
    loadGalaxyPlanet(g);
    savePlanet();
    rig.arrive();
    buildSkinBar();
    updateBookCount();
    refreshGalaxyBadge();
    $('warp').classList.remove('on');
    warping = false;
    then?.();
    toast(`${GALAXIES[g].emoji} Welcome to ${GALAXIES[g].name}<small>${$('planet-name').textContent}</small>`);
  }, reducedMotion ? 0 : 450);
}

// from the title screen: pick a galaxy, then start playing there. Picking the galaxy you're
// already in carries on with its planet, or starts a fresh one if you'd just finished it.
function enterGalaxy(g) {
  if (state !== 'title' || !isGalaxyUnlocked(save, g)) return;
  if (!save.seenGalaxies.includes(g)) { save.seenGalaxies.push(g); persist(); }
  if (g === planet.galaxy && (visiting || completed < NUM_REGIONS)) {
    save.galaxy = g;
    track(`galaxy-entered/${g}`);
    persist();
    return start();
  }
  travelTo(g, start, true);
}

// back to the title screen's galaxy picker (the planet is saved, so nothing is lost)
function backToMenu() {
  if (state === 'title' || warping) return;
  savePlanet();
  showSkins(false, false);
  shop.close();
  closeSettings();
  closeProfile();
  ['book', 'galaxies', 'finale'].forEach((id) => $(id).classList.add('hidden'));
  ['hud-top', 'skins', 'biome-label', 'autoroll'].forEach((id) => $(id).classList.add('hidden'));
  held.clear();
  Object.keys(keys).forEach((k) => (keys[k] = false));
  spotHint.clear();
  companion?.dispose();
  companion = null;
  state = 'title';
  document.body.classList.add('on-title');
  showTitleGalaxies();
  $('title').classList.remove('hidden');
}
$('menu-btn').addEventListener('click', backToMenu);
$('finale-menu').addEventListener('click', backToMenu);

const cards = (mode) => galaxyCards(mode, { save, here: planet.galaxy, ads, hasSavedPlanet, visiting });
let titleReady = false;
function showTitleGalaxies() {
  $('title-choose').classList.remove('hidden');
  $('title-galaxies').classList.remove('hidden');
  const row = $('title-galaxies');
  const scroll = row.scrollLeft; // refreshing mid-visit (after shop packs) shouldn't jump the swipe row
  row.innerHTML = cards('title');
  row.scrollLeft = scroll;
  if (visiting && !titleReady) row.querySelector(`[data-g="${visiting.galaxy}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
$('title-galaxies').addEventListener('click', (e) => {
  const unlock = e.target.closest('[data-unlock]')?.dataset.unlock;
  if (unlock) return offerGalaxyUnlock(unlock);
  const g = e.target.closest('.galaxy-card:not(.locked)')?.dataset.g;
  if (g) enterGalaxy(g);
});
function syncVisit() {
  $('visit-options').classList.toggle('hidden', !visiting);
  $('new-planet-label').textContent = visiting ? 'Visiting' : 'New planet';
  $('new-planet').title = visiting ? 'Manage this visit (N)' : 'Leave for a brand-new planet (N)';
  $('next-planet').textContent = visiting ? 'Return to my planet' : 'Next Planet';
}

function endVisit() {
  clearVisit();
  visiting = null;
  syncVisit();
}

function returnHome() {
  $('galaxies').classList.add('hidden');
  travelTo(planet.galaxy, () => (state = 'play'), true);
}

// Handle the choice immediately. A queued close event can arrive after the next prompt opens.
function confirmReplacement(title, note, action) {
  const dialog = $('replace-dialog');
  if (dialog.open) return false;
  $('replace-title').textContent = title;
  $('replace-note').textContent = note;
  $('replace-yes').textContent = action;
  return new Promise((resolve) => {
    function finish(confirmed) {
      dialog.onsubmit = dialog.oncancel = null;
      resolve(confirmed);
    }
    dialog.oncancel = () => finish(false);
    dialog.onsubmit = (event) => finish(event.submitter === $('replace-yes'));
    dialog.showModal();
  });
}

$('visit-return').addEventListener('click', returnHome);
$('visit-keep').addEventListener('click', async () => {
  if (!visiting || warping || completed === NUM_REGIONS) return;
  if (hasSavedPlanet(planet.galaxy) && !await confirmReplacement(
    'Replace your saved planet?', 'Keeping this planet will erase your unfinished progress in this galaxy.', 'Replace planet',
  )) return;
  endVisit();
  savePlanet();
  $('galaxies').classList.add('hidden');
  toast('This planet is now yours!');
});

function toggleGalaxies() {
  $('visit-keep').classList.toggle('hidden', completed === NUM_REGIONS);
  const el = $('galaxies');
  if (!el.classList.contains('hidden')) return el.classList.add('hidden');
  $('galaxy-list').innerHTML = cards('travel');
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
  if (!$('galaxies').classList.contains('hidden')) $('galaxy-list').innerHTML = cards('travel');
}

// a dot on the galaxy button while there's an unlocked galaxy you haven't visited
function refreshGalaxyBadge() {
  $('galaxy-btn').classList.toggle('new', unlockedGalaxies().some((g) => !save.seenGalaxies.includes(g)));
}

// two taps to confirm, so you never lose a planet by accident
let confirmTimer = 0;
$('new-planet').addEventListener('click', () => {
  if (visiting) return toggleGalaxies();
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
  if (patch.done >= 0) return;
  planet.completePatch(k);
  if (silent) return;
  const find = rewardSpot(save, planet.biomes[patch.region]);
  const ping = regions[patch.region].patchesDone++;
  persist();
  savePlanet();
  updateBookCount();
  updateGoalHint();
  companion?.celebrate();
  sound.patchPing(ping);
  blob.jiggle(0.8);
  rig.kick(2.5);
  const col = planet.aliveCols[patch.region];
  const pts = patch.path ? patch.pts.filter((_, i) => i % 3 === 0) : [patch.center];
  for (const d of pts) particles.burst(surfacePoint(d, 0.3), d, [col, WHITE, GOLD], patch.path ? 14 : 50, 6, 0.45, 1.2);
  popup(patch.center, `${patch.name} ✓`);
  spawnCritters(patch.def.critters, patch.center, patch.path ? 0.3 : patch.r * 1.5, 700);
  const world = planet;
  setTimeout(() => world === planet && showFind(find, patch.center), 350);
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
  const find = drawFind(save, biomeId, RATES.patch);
  persist();
  updateBookCount();
  showFind(find, dir);
}

function showFind({ emoji, name, rarity, isNew, count, rankUp, mastered }, dir) {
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
    if (rarity === 'l') { hitstop = 0.08; rig.shake(0.2); }
    if (rarity === 'e') rig.shake(0.1);
    $('book-btn').classList.remove('bump');
    void $('book-btn').offsetWidth;
    $('book-btn').classList.add('bump');
  }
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
  savePlanet();
  const data = exportProfile(save, localStorage);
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
  if (!validProfile(data)) return transferNote("That doesn't look like a Blorbit profile file.");
  if (!await confirmReplacement(
    'Import this profile?', 'This will replace all your progress, saved planets and settings on this device.', 'Import profile',
  )) return;
  clearVisit();
  resetting = true; // stop the running game writing the old progress back over the import
  importProfile(data, localStorage);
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
  clearVisit();
  resetting = true;
  localStorage.removeItem(SAVE_KEY);
  GALAXY_IDS.forEach((g) => localStorage.removeItem(planetKey(g)));
  $('warp').classList.add('on');
  setTimeout(() => location.replace(location.pathname), 450);
});

// ---------------------------------------------------------------- profile

const currentGalaxy = () => planet?.galaxy ?? save.galaxy;
const { closeProfile, renderProfile, renderSkin } = initProfile({ $, save, persist, currentGalaxy, unlockedGalaxies, refreshLevel, equip, selectCompanion });

// ---------------------------------------------------------------- shop

// rewarded videos for free Card packs (Google Ad Manager); off unless an ad unit is configured
const ads = new RewardedAds({ onPause: () => sound.pauseForAd(true), onResume: () => sound.pauseForAd(false) });
ads.onChange(syncConsentButton); // privacy rules for this visitor can become known after Settings first opens
const shop = new Shop({
  save, persist, sound, ads,
  currentGalaxy,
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

const toggleBook = initBook({ $, save, currentGalaxy, shop });
updateBookCount();

function completeRegion(i, delay = 0) {
  const r = regions[i];
  if (r.done) return;
  r.done = true;
  completed++;
  planet.completeRegion(i);
  planet.patches.forEach((p, k) => { if (p.region === i && p.done < 0) completePatch(k, true); });
  const finished = completed === NUM_REGIONS;
  const { unlocked, opened } = rewardRegion(save, planet.biomes[i], r.id, planet.galaxy, finished);
  const firstCompanion = unlocked && save.companion === r.id;
  persist();
  savePlanet();
  if (unlocked) buildSkinBar();
  if (opened) refreshGalaxyBadge();

  // A reload or travel during the celebration must never cost the player a reward.
  const world = planet;
  const later = (ms, fn) => setTimeout(() => world === planet && fn(), ms + delay);
  const ping = completed - 1;
  later(0, () => celebrateRegion(i, ping));
  later(500, () => {
    creatures[i].wake();
    sound.wake();
  });
  later(1000, () => particles.burst(creatures[i].worldTop(), planet.centers[i], [PINK, WHITE], 30, 3.5, 0.45, 1.2));
  later(1400, () => {
    const skin = SKINS[r.id];
    if (unlocked) {
      sound.unlock();
      $('skins-btn').classList.remove('fresh');
      void $('skins-btn').offsetWidth;
      $('skins-btn').classList.add('fresh');
      $('skins').querySelectorAll(`[data-id="${r.id}"]`).forEach((button) => button.classList.add('fresh'));
      const note = firstCompanion ? 'Your first companion! Tap your skin icon to change friends.'
        : coarse.matches ? 'Tap your skin icon in the bottom right to choose a skin or companion.'
        : `Press ${skinKey(r.id)} to wear this skin or click your skin icon to choose a companion.`;
      toast(`${skin.emoji} ${r.biome.name} restored!<small>${cap(r.id)} woke up. ${note}</small>`);
    } else {
      toast(`${skin.emoji} ${r.biome.name} restored!<small>${completed} of ${NUM_REGIONS} friends woken</small>`);
    }
  });
  if (opened) later(4600, () => announceGalaxy(opened));
  if (finished) later(3400, () => state === 'play' && finale());
}

function celebrateRegion(i, ping) {
  const r = regions[i];
  sound.ping(ping);
  hitstop = 0.11;
  rig.kick(7);
  rig.shake(0.3);
  blob.jiggle(1.6);
  r.chip.classList.add('done');
  r.ring.classList.add('done');

  const center = planet.centers[i];
  particles.burst(surfacePoint(center, 0.5), center, [planet.aliveCols[i], WHITE, GOLD], 160, 10, 0.7, 2);
  spawnCritters(planet.defs[i].critters, center, planet.biomeRadius[i], 1200);
  particles.burst(blob.position, blob.p, [new THREE.Color(SKINS[blob.skinId].slime), WHITE], 40, 5, 0.4, 1);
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
  const world = planet;
  sound.fanfare();
  const colors = [...planet.aliveCols, WHITE, GOLD];
  for (let k = 0; k < (reducedMotion ? 1 : 6); k++) {
    setTimeout(() => {
      if (world !== planet || state !== 'finale') return;
      const d = new THREE.Vector3().randomDirection();
      particles.burst(surfacePoint(d, 0.5), d, colors, 120, 12, 0.8, 2.2);
    }, k * 220);
  }
  $('finale-creatures').textContent = regions.map((r) => SKINS[r.id].emoji).join('');
  $('finale-dust').textContent = save.stardust;
  setTimeout(() => {
    if (world !== planet || state !== 'finale') return;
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
  // Several changes while paused should give just one burst when play resumes.
  if (pendingSkinBurst) {
    particles.burst(blob.position, blob.p, [new THREE.Color(SKINS[blob.skinId].slime), WHITE], 50, 5, 0.4, 1);
    pendingSkinBurst = false;
  }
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
    if (!r.done && planet.regionComplete(i)) completeRegion(i, 700);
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

const rig = createCameraRig(camera, blob, sun, sky);

// ---------------------------------------------------------------- loop

// ?seed=123 visits a specific planet; otherwise resume the last unfinished one, or make a new one
{
  syncVisit();
  if (visiting) {
    const { seed, galaxy } = visiting;
    const visit = JSON.parse(sessionStorage.getItem(VISIT_KEY) || 'null');
    if (visit?.seed === seed && visit.galaxy === galaxy) resumePlanet(visit, galaxy);
    else newPlanet(seed, galaxy);
  } else {
    if (new URLSearchParams(location.search).has('seed')) clearVisit();
    else sessionStorage.removeItem(VISIT_KEY);
    loadGalaxyPlanet(save.galaxy);
  }
}
const frameInterval = 1000 / 60;
let last = performance.now();
let nextFrame = last;
let wasPaused = false;
const pausePanels = ['galaxies', 'book', 'settings', 'profile', 'skin-menu'].map($);

const isPaused = () => shop.isOpen() || pausePanels.some((el) => !el.classList.contains('hidden'));

function frame(nowMs) {
  requestAnimationFrame(frame);
  const paused = isPaused();
  const changed = wasPaused !== paused;
  if (!changed && nowMs + 0.5 < nextFrame) return;
  // Carry the fractional refresh over on 90/144 Hz screens. Drop missed
  // deadlines after a stall and resume immediately when a panel closes.
  if (changed || nowMs - nextFrame >= frameInterval) nextFrame = nowMs;
  nextFrame += frameInterval;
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
  if (reducedMotion) {
    hitstop = 0;
    timeScale = 1;
  } else if (hitstop > 0) {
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
  rig.updateCamera(realDt, state, planet, grade);
  planet.cullProps(camera.position);
  if (!paused) critters.update(dt, auto?.reduced);
  backdrop.update(realDt, camera);
  atmosphere.weather.reducedDetail = auto?.reduced;
  atmosphere.pixelRatio = renderer.getPixelRatio();
  atmosphere.update(dt, blob.position);
  $('find-spot').classList.toggle('hidden', completed === NUM_REGIONS);
  if (state === 'play' && !paused) {
    spotHint.update(planet, dt);
    updateCompanion(dt);
  }
  updateUI(realDt);
  if (TIERS[quality.tier].post) composer.render();
  else renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// everything's loaded: show the galaxy picker, then swap the loading screen for it
checkSkins();
document.querySelector('#title .logo-row').append(document.querySelector('#loader .logo').cloneNode(true));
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
window.blorbit = { atmosphere, shop, ads, save, newPlanet, travelTo, enterGalaxy, planetKey, galaxyOf: galaxyOfBiome, CAM: rig.CAM, camera, backdrop, planet: () => planet, companion: () => companion, rollFind, addXp, toggleBook, completeRegion, completePatch, buildSkinBar, blob, sound, keys };
