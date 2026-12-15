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
      const btn = box('find-spot'), hud = box('hud-top');
      const hits = (other) => other.bottom > hud.top && other.left < hud.right && other.right > hud.left;
      return btn.width > 0 && btn.left >= box('chips').right && btn.right <= innerWidth &&
        !hits(box('hud-left')) && !hits(box('hud-right'));
    }), `HUD overlap at ${width}x${height}`);
  }
  await page.evaluate(() => document.querySelector('[data-motion="on"]').click());
  await page.click('#find-spot');
  await page.waitForFunction(() => document.querySelector('#spot-hint circle').getAttribute('opacity') === '0');
  await page.screenshot({ path: '/tmp/blorbit-hint-phone.png' });
  await page.evaluate((id) => window.blorbit.completePatch(id), last);
  await page.waitForSelector('#spot-hint.hidden');
  await page.waitForSelector('#find-spot.hidden');
  assert.deepEqual(errors, []);
  console.log('Last spot, keyboard, button, reduced motion, completion and responsive layout passed');
} finally {
  await browser.close();
}
