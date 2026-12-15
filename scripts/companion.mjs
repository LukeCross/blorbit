// With Vite running, use node scripts/companion.mjs to check companions in an isolated Chrome profile.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => { console.error(e); errors.push(e.message); });
  page.setDefaultTimeout(90000);
  await page.setViewport({ width: 1000, height: 760 });
  await page.evaluateOnNewDocument(() => {
    if (top === window && location.search === '?seed=77') {
      localStorage.setItem('blorbit-save-v1', JSON.stringify({ guideSeen: true, v: 3 }));
    } else if (top === window && !localStorage.getItem('blorbit-save-v1')) {
      localStorage.setItem('blorbit-save-v1', JSON.stringify({ v: 3, guideSeen: true, motion: 'off',
        unlocked: ['classic', 'bunny', 'moth', 'fox', 'frog', 'snail', 'turtle', 'lizard', 'bear', 'ghost'] }));
    }
  });
  const ready = () => page.waitForFunction(() => window.blorbit && !document.getElementById('loader'));
  const click = (id) => page.evaluate((key) => document.getElementById(key).click(), id);
  const pick = async (id) => {
    await click('profile-btn');
    await click('companion-toggle');
    await page.click(`#companion-picker [data-id="${id}"]`);
    await click('profile-close');
  };
  const shot = (name) => page.screenshot({ path: `/tmp/blorbit-companion-${name}.png` });
  await page.goto('http://localhost:5173/?seed=12345', { waitUntil: 'domcontentloaded' });
  await ready();
  assert.equal(await page.evaluate(() => window.blorbit.save.companion), 'bunny');
  await pick('fox');
  await pick('bunny');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready();
  await page.evaluate(() => window.blorbit.enterGalaxy('wild'));
  await page.waitForFunction(() => window.blorbit.companion()?.time > 0.8);
  await shot('bunny');
  assert.ok(await page.evaluate(() => {
    const b = window.blorbit, c = b.companion(), p = b.planet();
    // A restored prop just beyond the companion. Advance the companion alone to avoid timing on slow GPUs.
    const pos = c.dir.clone().multiplyScalar(1.55).addScaledVector(b.blob.p, -0.55).normalize().multiplyScalar(p.R);
    const world = { R: p.R, heightAt: (d) => p.heightAt(d), layers: [{ aliveAt: [0], items: [{ pos }] }] };
    c.idle = 0;
    const before = c.dir.angleTo(pos);
    for (let i = 0; i < 140; i++) c.update(1 / 60, world, b.blob, null);
    return c.interest === pos && c.dir.angleTo(pos) < before;
  }));
  assert.deepEqual(await page.evaluate(() => {
    const b = window.blorbit, c = b.companion();
    for (let i = 0; i < 450; i++) c.update(1 / 60, b.planet(), b.blob, null);
    return [c.id, c.z.visible, b.save.equipped, b.save.avatar];
  }), ['bunny', true, 'classic', null]);
  await shot('nap');
  await page.evaluate(() => window.blorbit.completePatch(0));
  assert.ok(await page.evaluate(() => window.blorbit.companion().joy > 0));
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.blorbit.companion().matching);
  console.log('Selection, reload, nap, spot celebration and matching skin passed');
  await page.setViewport({ width: 390, height: 844 });
  await click('profile-btn');
  await click('companion-toggle');
  await page.evaluate(() => document.getElementById('companion-picker').scrollIntoView({ block: 'center' }));
  await shot('profile');
  await page.click('#companion-picker [data-id="moth"]');
  await click('profile-close');
  await click('find-spot');
  await page.waitForFunction(() => window.blorbit.companion()?.time > 0.65);
  await shot('hint');
  assert.equal(await page.evaluate(() => window.blorbit.companion().id), 'moth');
  await page.evaluate(() => window.blorbit.travelTo('city'));
  await page.waitForFunction(() => window.blorbit.planet().galaxy === 'city' && window.blorbit.companion()?.group.visible);
  await pick('ghost');
  await page.waitForFunction(() => window.blorbit.companion()?.id === 'ghost');
  await shot('ghost');
  await pick('');
  assert.equal(await page.evaluate(() => window.blorbit.companion() || JSON.parse(localStorage.getItem('blorbit-save-v1')).companion), null);
  await page.evaluate(() => {
    const b = window.blorbit;
    b.completeRegion(0);
    if (b.save.companion !== null) throw Error('None was lost after a new unlock');
  });
  console.log('Testing a fresh profile');
  await page.goto('http://localhost:5173/?seed=77', { waitUntil: 'domcontentloaded' });
  await ready();
  await page.evaluate(() => {
    const b = window.blorbit;
    b.enterGalaxy('wild');
    if (b.companion() || b.save.companion) throw Error('Companion before first unlock');
    b.completeRegion(0);
    if (!b.save.companion) throw Error('First companion was not selected: ' + JSON.stringify(b.save.unlocked));
  });
  await page.waitForFunction(() => window.blorbit.companion()?.group.visible);
  assert.ok(await page.evaluate(() => {
    const b = window.blorbit, first = b.planet().creatureOrder[0];
    return b.companion().id === first && JSON.parse(localStorage.getItem('blorbit-save-v1')).companion === first;
  }));
  console.log('First companion joined');
  await page.evaluate(() => { window.blorbit.keys.up = true; });
  await page.waitForFunction(() => window.blorbit.blob.distance > 3);
  await shot('following');
  await page.evaluate(() => { window.blorbit.keys.right = true; });
  await page.waitForFunction(() => window.blorbit.blob.turnVel > 2);
  await page.evaluate(() => { window.blorbit.keys.up = window.blorbit.keys.right = false; });
  assert.ok(await page.evaluate(() => {
    const b = window.blorbit;
    const distance = b.companion().dir.angleTo(b.blob.p) * b.planet().R;
    return distance > 1.39 && distance < 4;
  }));
  await page.evaluate(() => {
    const b = window.blorbit, c = b.companion(), planet = b.planet(), blob = b.blob;
    // At steady speed we know exactly which earlier frame the companion should reach.
    for (const [speed, fps] of [[3.6, 60], [-2, 30]]) {
      const history = [], delay = Math.round(1.8 * fps / Math.abs(speed));
      blob.speed = speed;
      blob.turnVel = 0;
      for (let i = 0; i < 6 * fps; i++) {
        const steer = i < 2 * fps || i >= 4 * fps ? 0 : i < 3 * fps ? 0.6 : -0.6;
        blob.update(1 / fps, steer, speed / (blob.maxSpeed * (speed < 0 ? 0.6 : 1)), i / fps, planet, []);
        history.push(blob.p.clone());
        c.update(1 / fps, planet, blob, null);
        if (!(c.dir.angleTo(blob.p) * planet.R >= 1.39)) throw Error('Companion crossed the blob');
        if (i < 2 * fps) continue;
        const error = history[i - delay].angleTo(c.dir) * planet.R;
        if (!(error < 0.01)) throw Error(`Off the trail by ${error} at speed ${speed}, frame ${i}`);
      }
    }
  });
  console.log('Companion followed both bends and doubled back safely');
  assert.deepEqual(errors, []);
  console.log('Phone picker, Find spot, travel, switching and None passed');
} finally {
  await browser.close();
}
