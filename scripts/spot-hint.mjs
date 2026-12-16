// Check the last-spot hint on a running dev server with node scripts/spot-hint.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => { console.error(err); errors.push(err.message); });
  await page.evaluateOnNewDocument(() => {
    if (window === top) localStorage.setItem('blorbit-save-v1', JSON.stringify({ guideSeen: true, v: 3, motion: 'off' }));
  });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto('http://localhost:5173/?seed=12345', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.blorbit && !document.getElementById('loader'));
  // Roll straight across a wide spot with unpainted ground on both sides.
  // Use a separate paint mask so the last-spot check still starts fresh.
  const turns = await page.evaluate(async () => {
    const { createSpotHint } = await import('/src/spotHint.js');
    const b = window.blorbit, planet = Object.create(b.planet());
    const pond = planet.patches.find((p) => p.name === 'The pond');
    planet.patches = planet.patches.map((p) => p === pond ? p : { ...p, done: 0 });
    planet.painted = new Uint8Array(planet.count);
    const axis = pond.center.clone().cross(b.blob.f).normalize();
    const blob = { ...b.blob, p: pond.center.clone(), position: pond.center.clone() };
    const svg = document.querySelector('#spot-hint').cloneNode(true);
    const hint = createSpotHint(svg, document.createElement('button'), blob, b.camera);
    const dir = pond.center.clone(), brush = Math.cos(1.3 / planet.R);
    let previous, peak = 0, total = 0;
    for (let frame = 0; frame < 180; frame++) {
      blob.p.copy(pond.center).applyAxisAngle(axis, (frame * blob.maxSpeed / 60 - 5) / planet.R);
      blob.position.copy(blob.p).multiplyScalar(planet.R + blob.radius);
      for (const i of pond.verts) if (blob.p.dot(planet.dirOf(i, dir)) >= brush) planet.painted[i] = 1;
      if (!frame) hint.show(planet);
      hint.update(planet, 1 / 60);
      const turn = previous ? previous.angleTo(hint.direction) : 0;
      peak = Math.max(peak, turn);
      total += turn;
      previous = hint.direction.clone();
    }
    return { peak, total };
  });
  assert.ok(turns.peak < 0.12, 'arrow snapped between frames');
  assert.ok(turns.total > 1 && turns.total < 2 * Math.PI, 'arrow should turn back towards missed ground without oscillating');
  const last = await page.evaluate(() => {
    const b = window.blorbit, p = b.planet();
    b.enterGalaxy('wild');
    const far = p.patches.reduce((a, c) => c.center.dot(b.blob.p) < a.center.dot(b.blob.p) ? c : a);
    for (const patch of p.patches) if (patch !== far) b.completePatch(patch.id, true);
    return far.id;
  });
  await page.waitForFunction(() => window.blorbit.planet().time > 1.5, { timeout: 90000 });
  await page.keyboard.press('f');
  await page.waitForSelector('#spot-hint:not(.hidden)');
  await page.screenshot({ path: '/tmp/blorbit-hint-desktop.png' });
  for (const [width, height] of [[1101, 740], [820, 900], [844, 390], [320, 640], [390, 844]]) {
    await page.setViewport({ width, height });
    assert.ok(await page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const btn = box('find-spot'), skin = box('skins-btn'), hud = box('hud-top');
      const hits = (other) => other.bottom > hud.top && other.left < hud.right && other.right > hud.left;
      return btn.width === skin.width && btn.height === skin.height && btn.right === skin.right && btn.bottom < skin.top &&
        document.elementFromPoint(btn.x + btn.width / 2, btn.y + btn.height / 2)?.closest('#find-spot') &&
        !hits(box('hud-left')) && !hits(box('hud-right'));
    }), `HUD overlap at ${width}x${height}`);
  }
  await page.evaluate(() => {
    document.querySelector('[data-motion="on"]').click();
    document.getElementById('colorblind').click();
  });
  await page.click('#find-spot');
  await page.waitForFunction(() => document.querySelector('#spot-hint circle').getAttribute('opacity') === '0');
  await page.screenshot({ path: '/tmp/blorbit-hint-phone.png' });
  await page.evaluate((id) => window.blorbit.completePatch(id), last);
  await page.waitForSelector('#spot-hint.hidden');
  await page.waitForSelector('#find-spot.hidden');
  assert.deepEqual(errors, []);
  console.log('Close approach, last spot, keyboard, button, reduced motion, completion and responsive layout passed');
} finally {
  await browser.close();
}
