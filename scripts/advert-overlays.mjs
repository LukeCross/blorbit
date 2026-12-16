// Dev helper: renders scripts/advert/overlay.html scenes to /tmp/ad/ov-<scene>.png (transparent 1080x1920 or 1080x1350 with --linkedin). Needs the dev server.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
const linkedIn = process.argv.includes('--linkedin');
await page.setViewport({ width: 1080, height: linkedIn ? 1350 : 1920, deviceScaleFactor: 1 });
const scenes = linkedIn
  ? ['brand', 'roll', 'wake', 'looks', 'cards', 'biomes', 'cleared', 'friends1', 'friends2', 'friends3', 'friends4', 'finish', 'cover']
  : ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'mark', 'end', 'st1', 'st2', 'st3', 'st4', 'st5', 'st6', 'st7'];
for (const s of scenes) {
  await page.goto(`http://localhost:5173/scripts/advert/overlay.html?s=${s}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.ready);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `/tmp/ad/ov-${s}.png`, omitBackground: true });
}
await browser.close();
console.log('overlays done');
