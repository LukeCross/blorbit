// Run with npm run test:browser. An isolated Vite server and Chrome profile keep real saves untouched.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { XP } from '../src/xp.js';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome'),
    headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => { errors.push(err.message); console.error(err); });
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /THREE|GLSL|shader/i.test(msg.text())) errors.push(msg.text());
  });
  await page.setRequestInterception(true);
  page.on('request', (r) => r.url().startsWith(url) || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort());
  await page.setViewport({ width: 820, height: 640 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(() => {
    if (!localStorage.getItem('blorbit-save-v1')) localStorage.setItem('blorbit-save-v1', JSON.stringify({ guideSeen: true, v: 3 }));
  });
  async function load(target) {
    if (target) await page.goto(target);
    else await page.reload();
    await page.waitForFunction(() => window.blorbit && !document.getElementById('loader'));
    assert.deepEqual(errors, []);
  }
  const play = () => page.evaluate(() => window.blorbit.enterGalaxy('wild'));
  const home = () => page.evaluate(() => localStorage.getItem('blorbit-planet-v1:wild'));
  await load(url);
  const logoMotion = () => page.evaluate(() => {
    const logo = document.querySelector('#title .logo');
    return [...new Set(logo.getAnimations({ subtree: true }).map((a) => a.animationName))].sort();
  });
  assert.deepEqual(await logoMotion(), []);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.waitForFunction(() => !document.body.classList.contains('reduce-motion'));
  assert.deepEqual(await logoMotion(), ['logo-blink', 'logo-wobble']);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.waitForFunction(() => document.body.classList.contains('reduce-motion'));
  assert.deepEqual(await logoMotion(), []);
  console.log('Title wobble and blink follow live motion preferences');
  for (const width of [1920, 1440, 1024, 820, 390, 320]) {
    await page.setViewport({ width, height: 900 });
    assert.ok(await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#title-galaxies .galaxy-card')];
      return cards.length === 8 && cards.every((c) => c.offsetWidth && c.scrollWidth <= c.clientWidth + 1 &&
        (innerWidth <= 720 || c.offsetTop === cards[0].offsetTop));
    }), `Galaxy cards at ${width}px`);
  }
  assert.ok(await page.evaluate(() => {
    document.getElementById('shop-btn').click();
    const prices = [...document.querySelectorAll('#shop .buy')];
    const fit = prices.length && prices.every((b) => b.clientWidth && b.scrollWidth <= b.clientWidth + 1);
    window.blorbit.shop.close();
    return fit;
  }), 'Pack prices fit on a narrow phone');
  await page.setViewport({ width: 1440, height: 650 });
  assert.ok(await page.evaluate(() => {
    const panel = document.querySelector('.title-card');
    panel.scrollTop = panel.scrollHeight;
    const reachable = document.querySelector('.title-links').getBoundingClientRect().bottom <= innerHeight;
    panel.scrollTop = 0;
    return reachable;
  }), 'Title links reachable in a short desktop window');
  await page.setViewport({ width: 721, height: 580 });
  assert.ok(await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    return box('#title .logo').top >= box('#hud-left').bottom &&
      box('#title-galaxies .go').bottom <= box('#title-galaxies').bottom;
  }), 'Short tablet keeps the logo below the buttons and the Play button inside its card');
  await page.setViewport({ width: 390, height: 900 });
  console.log('Title cards fit desktop, tablet and phone widths');
  await play();
  await page.waitForFunction(() => document.querySelector('#skins [data-id="classic"] img')?.naturalWidth > 0);
  for (const width of [320, 375, 390]) {
    await page.setViewport({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.getElementById('hud-left').getBoundingClientRect().right <
      document.getElementById('hud-right').getBoundingClientRect().left), `Corner controls fit at ${width}px`);
  }
  const spot = await page.evaluate(() => {
    const b = window.blorbit;
    b.completePatch(0);
    b.completePatch(0);
    return JSON.parse(localStorage.getItem('blorbit-save-v1'));
  });
  assert.equal(Object.keys(spot.finds).length, 1);
  assert.equal(Object.values(spot.finds)[0], 1);
  assert.ok(spot.xp > XP.patch);
  const seed = JSON.parse(await home()).seed;
  await load();
  assert.deepEqual(await page.evaluate(() => {
    const b = window.blorbit;
    return [b.planet().seed, b.planet().patches[0].done >= 0, b.save.finds, b.save.xp];
  }), [seed, true, spot.finds, spot.xp]);
  console.log('Spot, card, XP and planet resumed');
  await load(url + '?seed=12345&galaxy=wild&test=1');
  const before = await home();
  await play();
  assert.equal(await page.evaluate(() => {
    const b = window.blorbit;
    b.completePatch(1);
    document.getElementById('galaxy-btn').click();
    b.keys.up = true;
    return b.planet().seed;
  }), 12345);
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/blorbit-visit.png' });
  const pos = () => page.evaluate(() => window.blorbit.blob.p.toArray());
  const start = await pos();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
  assert.deepEqual(await pos(), start);
  assert.equal(await home(), before);
  await load();
  await play();
  assert.equal(await page.evaluate(() => window.blorbit.planet().patches[1].done >= 0), true);
  await page.evaluate(() => {
    document.getElementById('new-planet').click();
    document.getElementById('visit-return').click();
  });
  await page.waitForFunction((s) => window.blorbit.planet().seed === s, {}, seed);
  assert.equal(new URL(page.url()).search, '?test=1');
  assert.equal(await page.evaluate(() => window.blorbit.planet().patches[0].done >= 0), true);
  console.log('Visit paused, resumed and returned safely');
  await page.setViewport({ width: 1024, height: 768 });
  await load(url + '?seed=99');
  await play();
  page.once('dialog', (dialog) => dialog.dismiss());
  const keep = () => page.evaluate(() => document.getElementById('visit-keep').click());
  await page.evaluate(() => document.getElementById('new-planet').click());
  await keep();
  assert.equal(JSON.parse(await home()).seed, seed);
  page.once('dialog', (dialog) => dialog.accept());
  await keep();
  assert.equal(JSON.parse(await home()).seed, 99);
  assert.equal(new URL(page.url()).search, '');
  assert.deepEqual(await page.evaluate(() => {
    const click = (id) => document.getElementById(id).click();
    const reduced = () => document.body.classList.contains('reduce-motion');
    click('profile-btn');
    document.querySelector('#showcase button').click();
    click('profile-close');
    click('book-btn');
    const book = document.querySelectorAll('#book .galaxy-tabs button').length;
    document.body.classList.add('cb');
    const missing = document.querySelector('#book .slot.locked.l');
    const marked = missing.textContent === '?' && getComputedStyle(missing, '::before').content.includes('★');
    document.body.classList.remove('cb');
    click('book-close');
    click('shop-btn');
    const shop = document.querySelectorAll('#shop .galaxy-tabs button').length;
    window.blorbit.shop.close();
    click('settings-btn');
    const initial = reduced();
    document.querySelector('[data-motion="off"]').click();
    const off = reduced();
    document.querySelector('[data-motion="on"]').click();
    click('settings-close');
    return [initial, off, reduced(), book, shop, marked];
  }), [true, false, true, 8, 8, true]);
  if (process.env.SHOTS) {
    await page.evaluate(() => document.getElementById('settings-btn').click());
    await page.screenshot({ path: '/tmp/blorbit-motion.png' });
    await page.evaluate(() => document.getElementById('settings-close').click());
  }
  const result = await page.evaluate(() => {
    const b = window.blorbit;
    const baseline = b.save.xp;
    for (let i = 0; i < 4; i++) { b.completeRegion(i); b.completeRegion(i); }
    const saved = JSON.parse(localStorage.getItem('blorbit-save-v1'));
    return [saved.restored, saved.restoredIn.wild, saved.xp - baseline, b.planet().creatureOrder.every((id) => saved.unlocked.includes(id))];
  });
  assert.deepEqual(result, [1, 1, XP.biome * 4 + XP.planet, true]);
  assert.equal(JSON.parse(await home()).finished, true);
  await load();
  assert.deepEqual(await page.evaluate(() => [window.blorbit.save.restored, window.blorbit.save.motion, window.blorbit.save.unlocked.length]), [1, 'on', 5]);
  console.log('Confirmed replacement, panels, motion, immediate unlocks and finale rewards passed');
} finally {
  await browser?.close();
  await server.close();
}
