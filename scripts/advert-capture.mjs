// Dev helper: renders the vertical social advert's gameplay clips as PNG frame sequences in /tmp/ad/<clip>/.
// The page clock is virtual (performance.now + requestAnimationFrame are driven by us), so frames are
// deterministic and SwiftShader's slowness doesn't matter. Needs the dev server. scripts/advert.sh stitches it all.
// usage: node scripts/advert-capture.mjs [--linkedin [planet] | clip ...]   (no args = every vertical clip)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const linkedIn = process.argv[2] === '--linkedin';
const W = linkedIn ? 1080 : 540, H = linkedIn ? 1350 : 960;
const SCALE = linkedIn ? 1 : 2, FPS = 30;
const ALL_UNLOCKED = ['classic', 'bunny', 'frog', 'fox', 'penguin', 'moth', 'snail', 'turtle', 'lizard', 'bear', 'hedgehog', 'squirrel', 'cat', 'dog', 'raccoon', 'seagull', 'sheep', 'goat', 'unicorn', 'eagle', 'owl', 'lion', 'parrot', 'hippo', 'panda', 'koala', 'otter', 'pufferfish', 'shark', 'jellyfish', 'squid', 'rooster', 'monkey', 'rat', 'pig', 'camel', 'ghost', 'bat', 'witch', 'zombie', 'spider'];

// each clip: galaxy, a biome to play in, seconds, and a script of timed actions (t in seconds)
const CLIPS = {
  // dead world, blob rolls up and the whole biome blooms
  a: { galaxy: 'wild', biome: 'meadow', secs: 5.5, back: 0.34, hold: [[0.3, 5.5]], region: 2.8 },
  // the whole Wildbloom planet restored, for the app store hero shot (not part of the video); the finale card
  // pops 3.4s after a restore, so stay under that
  hero: { galaxy: 'wild', biome: 'meadow', secs: 1.3, back: 0.2, hold: [], setup: 'blorbit.planet().biomes.forEach((_, i) => blorbit.completeRegion(i))' },
  // a quick Seaglow bloom for the "8 galaxies" beat
  b: { galaxy: 'sea', biome: 'reef', secs: 2.4, back: 0.3, hold: [[0, 2.4]], region: 0.9 },
  // shop, then tap the pack and flip three cards (the draw is hand-picked so the clip always ends on a legendary)
  pack: {
    galaxy: 'sea', biome: 'reef', secs: 4.6, back: 0.3, hold: [], setup: "blorbit.save.stardust = 180; document.head.insertAdjacentHTML('beforeend', '<style>#pack-stage { zoom: 1.12 }</style>')",
    actions: [
      [0.0, 'blorbit.shop.open()'],
      [1.1, "__cards('reef', ['c', 'u', 'l']).then((c) => blorbit.shop.showPack('reef', 'premium', c))"],
      [2.05, "document.querySelector('.pack-box').click()"],
      [3.15, "document.querySelectorAll('#pack-stage .card')[0].click()"],
      [3.55, "document.querySelectorAll('#pack-stage .card')[1].click()"],
      [3.95, "document.querySelectorAll('#pack-stage .card')[2].click()"],
    ],
    cleanup: "document.getElementById('pack').classList.add('hidden'); blorbit.shop.close()",
  },
  // wake a sleeping creature (its skin unlocks), then flick through skins on a closer camera
  skins: {
    galaxy: 'safari', biome: 'savanna', secs: 5.0, back: 0.1, hold: [], region: 0.55, show: ['skins', 'toast'],
    setup: "Object.assign(blorbit.CAM, { up: 5, back: 2 }); blorbit.save.unlocked = blorbit.save.unlocked.filter((x) => x !== 'lion'); blorbit.buildSkinBar()",
    actions: ['parrot', 'hippo', 'panda', 'koala', 'lion'].map((id, i) => [2.1 + i * 0.55, `document.querySelector('#skins .skin[data-id=${id}]').click()`]),
    cleanup: "Object.assign(blorbit.CAM, { up: 11, back: 4 })",
  },
  // the collection book nearly full, then the last find slots in
  book: {
    galaxy: 'sea', biome: 'reef', secs: 2.8, back: 0.3, hold: [],
    setup: "__fillSea().then(() => blorbit.toggleBook('sea'))",
    actions: [
      [1.0, "document.querySelector('#book-grid [data-action=tab][data-id=sea]').click(); __lastFind().then((k) => { blorbit.save.finds[k] = 1; document.querySelector('#book-grid [data-action=tab][data-id=sea]').click(); document.querySelector(`.slot[data-key=\"${k}\"]`).click(); })"],
    ],
    cleanup: "blorbit.toggleBook()",
  },
};

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: SCALE, isMobile: false });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.setDefaultTimeout(300000);
await page.evaluateOnNewDocument(() => {
  let now = 1000, q = [], timers = [], tid = 1e6;
  const born = new WeakMap();
  let virtual = false;
  const realST = window.setTimeout.bind(window), realCT = window.clearTimeout.bind(window);
  performance.now = () => now;
  window.requestAnimationFrame = (cb) => (q.push(cb), q.length);
  // once virtual, timers and CSS animations only move when we step (pack/book UI relies on both)
  window.setTimeout = (fn, ms = 0, ...a) => {
    if (!virtual) return realST(fn, ms, ...a);
    timers.push({ id: ++tid, at: now + ms, fn: () => fn(...a) });
    return tid;
  };
  window.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); realCT(id); };
  window.__virtual = () => { virtual = true; };
  window.__step = (ms) => {
    now += ms;
    for (let guard = 0; guard < 1000; guard++) {
      const due = timers.filter((t) => t.at <= now).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter((t) => t !== due);
      due.fn();
    }
    const run = q; q = []; run.forEach((cb) => cb(now));
    if (virtual) {
      for (const a of document.getAnimations()) {
        if (!born.has(a)) born.set(a, now);
        a.pause();
        a.currentTime = now - born.get(a);
      }
    }
  };
});
const step = (ms) => page.evaluate((ms) => window.__step(ms), ms);
await page.goto('http://localhost:5173/', { waitUntil: 'load' });
await page.evaluate((unlocked, short) => {
  localStorage.clear();
  const profile = { unlocked, guideSeen: true, spotsDone: 5, xp: 900, v: 3 };
  if (short) Object.assign(profile, { quality: 'smooth', companion: null, spotsDone: 0 });
  localStorage.setItem('blorbit-save-v1', JSON.stringify(profile));
}, ALL_UNLOCKED, linkedIn);
await page.reload({ waitUntil: 'load' });
// the loader waits on drawn frames, so keep stepping until the title is up
for (let i = 0; i < 600; i++) {
  if (await page.evaluate(() => document.body.classList.contains('on-title') && !document.getElementById('loader')?.offsetParent)) break;
  await step(33);
  await new Promise((r) => setTimeout(r, 30));
}

await page.evaluate(() => {
  window.__virtual();
  document.head.insertAdjacentHTML('beforeend', '<style>.buy.free, .pack-odds { display: none !important }</style>'); // keep the advert focused on the pack
  // pick finds of the wanted rarities from a biome, as pack cards
  window.__cards = async (biome, rarities) => {
    const { BIOMES } = await import('/src/biomes.js');
    return rarities.map((r) => {
      const [emoji, name, rarity] = BIOMES[biome].finds.find(([, , t]) => t === r);
      return { emoji, name, rarity, isNew: true, count: 1, rankUp: false, mastered: false };
    });
  };
  // nearly-full Seaglow: every find but the last biome's legendary, with a spread of duplicate counts
  window.__lastFind = async () => {
    const { BIOMES } = await import('/src/biomes.js');
    const b = BIOMES.kelp;
    return `kelp:${b.finds.find(([, , t]) => t === 'l')[1]}`;
  };
  window.__fillSea = async () => {
    const { BIOMES } = await import('/src/biomes.js');
    const last = await window.__lastFind();
    let i = 0;
    for (const id of ['kelp', 'reef', 'galleon', 'jellyglow', 'vents']) {
      for (const [, name, t] of BIOMES[id].finds) {
        const k = `${id}:${name}`;
        if (k === last) continue;
        const counts = { c: [3, 6, 11, 2, 25], u: [2, 5, 9, 14], r: [1, 3, 6], e: [1, 2, 5], l: [1, 2] }[t];
        window.blorbit.save.finds[k] = counts[i++ % counts.length];
      }
    }
  };
});
if (linkedIn) {
  if (process.argv[3] !== 'planet') await captureLinkedIn();
  await capturePlanet();
}
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(CLIPS);
for (const name of linkedIn ? [] : names) {
  const c = CLIPS[name];
  const dir = `/tmp/ad/${name}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await page.evaluate((c) => {
    const b = window.blorbit;
    const g = c.galaxy;
    b.save.galaxy = g;
    for (let s = 3; s < 300 && !(b.newPlanet(s, g), b.planet().biomes.includes(c.biome)); s++);
    b.enterGalaxy(g);
    const p = b.planet(), r = p.biomes.indexOf(c.biome), ctr = p.centers[r];
    const side = ctr.clone().cross({ x: 0.3, y: 1, z: 0.2 }).normalize();
    const start = ctr.clone().applyAxisAngle(side, c.back).normalize();
    b.blob.placeAt(start, ctr.clone().sub(start));
    ['goal-hint', 'steer-sides', 'autoroll', 'skins', 'hud-left', 'hud-right', 'xp-gain', 'hud-top', 'toast', 'popups', 'finds', 'biome-label'].forEach((id) => { const el = document.getElementById(id); if (el) el.style.display = (c.show ?? []).includes(id) ? '' : 'none'; });
  }, c);
  if (c.setup) await page.evaluate(c.setup);
  // settle: a couple of seconds so the title fade, planet intro and camera ease are done
  for (let i = 0; i < 60; i++) await step(1000 / FPS);
  const n = Math.round(c.secs * FPS);
  let region = false;
  const todo = [...(c.actions ?? [])];
  for (let f = 0; f < n; f++) {
    const t = f / FPS;
    while (todo.length && t >= todo[0][0]) await page.evaluate(todo.shift()[1]);
    await page.evaluate((hold, t, doRegion) => {
      window.blorbit.keys.up = hold.some(([a, b]) => t >= a && t < b);
    }, c.hold, t, false);
    if (!region && c.region !== undefined && t >= c.region) {
      region = true;
      await page.evaluate((biome) => { const b = window.blorbit; b.completeRegion(b.planet().biomes.indexOf(biome)); }, c.biome);
    }
    if (!region && c.restore !== undefined && t >= c.restore) {
      region = true;
      await page.evaluate((biome) => { const b = window.blorbit, p = b.planet(), r = p.biomes.indexOf(biome); const k = p.patches.findIndex((q) => q.region === r && q.done < 0); b.completePatch(k); }, c.biome);
    }
    await step(1000 / FPS);
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.png`, type: 'png' });
  }
  if (c.cleanup) await page.evaluate(c.cleanup);
  console.log('clip', name, n, 'frames');
}
await browser.close();

// A continuous meadow bloom, a front view for the skins, then the cards.
async function captureLinkedIn() {
  const dir = '/tmp/ad/linkedin';
  fs.mkdirSync(dir, { recursive: true });
  await page.addStyleTag({ content: `
    body > *:not(canvas, #pack), .world-ring, .popup, #pack-actions, .pack-hint { display: none !important }
    #pack-stage { zoom: ${W / 620} }
    .card { outline: none !important }
  ` });
  await page.evaluate(() => {
    const b = window.blorbit;
    b.newPlanet(204, 'wild');
    b.enterGalaxy('wild');
    const p = b.planet(), centre = p.centers[p.biomes.indexOf('meadow')];
    const axis = centre.clone().cross({ x: 0, y: 1, z: 0 }).normalize();
    const start = centre.clone().applyAxisAngle(axis, 1.24).applyAxisAngle(centre, 1.45);
    b.blob.placeAt(start, centre.clone().sub(start));
    Object.assign(b.CAM, { up: 5.9, back: 3, ahead: 1, drop: 0.5 });
  });
  const settle = async (n) => { for (let i = 0; i < n; i++) await step(1000 / FPS); };
  const shoot = async (f) => {
    await step(1000 / FPS);
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.png` });
    if (f % 30 === 0) console.log('frame', f);
  };
  await settle(45);
  await page.evaluate(() => { blorbit.keys.up = true; blorbit.blob.rollAngle = 2.05; });
  await settle(20);
  for (let f = 0; f < 120; f++) {
    await page.evaluate((f) => {
      const b = window.blorbit;
      if (f === 43) b.keys.up = false;
      if (f === 51) b.completeRegion(b.planet().biomes.indexOf('meadow'));
      const k = Math.min(1, Math.max(0, (f - 45) / 24));
      Object.assign(b.CAM, { up: 5.9 - 3.2 * k, back: 3 - 1.8 * k, ahead: 1 + 1.25 * k, drop: 0.5 - 0.7 * k });
    }, f);
    await shoot(f);
  }
  await page.evaluate(() => {
    const b = window.blorbit, p = b.planet();
    const ctr = p.centers[p.biomes.indexOf('meadow')];
    const start = b.blob.p.clone().applyAxisAngle(ctr, -1.45);
    b.blob.placeAt(start, start.clone().sub(ctr));
    Object.assign(b.CAM, { up: 1.15, back: -3.05, ahead: 0, drop: -0.36 });
    document.querySelector('#skin-grid [data-id=bunny]').click();
  });
  await settle(42);
  const skins = { 135: 'fox', 150: 'panda', 165: 'lion' };
  for (let f = 120; f < 180; f++) {
    if (skins[f]) await page.evaluate((id) => document.querySelector(`#skin-grid [data-id="${id}"]`).click(), skins[f]);
    await shoot(f);
  }
  await page.evaluate(async () => {
    const b = window.blorbit;
    b.shop.showPack('meadow', 'premium', await window.__cards('meadow', ['c', 'u', 'l']));
    document.querySelector('.pack-box').click();
  });
  await settle(26);
  for (let f = 180; f < 240; f++) {
    if ([188, 198, 208].includes(f)) await page.evaluate((i) => document.querySelectorAll('#pack-stage .card')[i].click(), (f - 188) / 10);
    await shoot(f);
  }
}

// Orbit the same planet from the restored meadow, passing each remaining biome as it blooms.
async function capturePlanet() {
  const dir = '/tmp/ad/planet';
  fs.mkdirSync(dir, { recursive: true });
  await page.addStyleTag({ content: 'body > *:not(canvas), .world-ring, .popup { display: none !important }' });
  await page.evaluate(() => {
    document.getElementById('pack').classList.add('hidden');
    const b = window.blorbit;
    b.newPlanet(204, 'wild');
    b.enterGalaxy('wild');
    const p = b.planet();
    const centre = (id) => p.centers[p.biomes.indexOf(id)];
    const pole = centre('pond').clone().add(centre('candy')).normalize();
    const start = centre('meadow').clone().projectOnPlane(pole).normalize().negate();
    b.blob.placeAt(pole, start);
    document.querySelector('#skin-grid [data-id=lion]').click();
    b.completeRegion(p.biomes.indexOf('meadow'));
    const height = p.heightAt(pole) + b.blob.radius * 0.8;
    window.__orbit = (t) => {
      const sweep = Math.min(5, t);
      const angle = 0.14 + 0.94 * sweep + 0.2 * (t - sweep) + 0.74 * (1 - Math.exp(sweep - t));
      b.blob.f.copy(start).applyAxisAngle(pole, angle);
      // Back away from the meadow, leaving room for the finale fireworks.
      const distance = 30 - 11 * Math.exp(-2.4 * t) + 2.8 * Math.max(0, Math.min(1, t - 5));
      const zoom = 1.05 / b.camera.aspect;
      Object.assign(b.CAM, { up: (3 - height) / zoom, back: distance / zoom, ahead: 0, drop: height });
    };
    window.__orbit(0);
  });
  for (let i = 0; i < 66; i++) await step(50);
  const restore = { 30: 'pond', 75: 'autumn', 120: 'candy' };
  for (let f = 0; f < 270; f++) {
    await page.evaluate((time, id) => {
      window.__orbit(time);
      if (id) blorbit.completeRegion(blorbit.planet().biomes.indexOf(id));
    }, f / FPS, restore[f]);
    await step(45);
    await page.screenshot({ path: `${dir}/${String(f).padStart(4, '0')}.png` });
    if (f % FPS === 0) console.log('planet frame', f);
  }
}
