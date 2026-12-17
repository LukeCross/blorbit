// node scripts/galaxyadcheck.mjs [mobile] against the dev server.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { runCheck } from './rewarded.mjs';

export async function checkGalaxyAds(page, load) {
  const city = '#title-galaxies [data-unlock="city"]';
  assert.match(await page.$eval(city, (el) => el.textContent), /Or unlock now with an ad/);
  await page.click(city);
  const offer = () => page.$$eval('#ad-offer-body p', (lines) => lines.map((p) => p.textContent));
  const [play, ad] = await offer();
  assert.match(play, /Wake 8 of the 10 Wildbloom friends/);
  assert.match(ad, /skip this step and unlock it now/);
  assert.ok(await page.$eval('#ad-offer', (el) => el.scrollHeight <= el.clientHeight), 'Both choices fit without scrolling');
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/blorbit-galaxy-offer.png' });
  await page.keyboard.press('p');
  assert.ok(await page.$('#shop.hidden'));
  await page.click('#ad-no');
  assert.ok(await page.$(city));
  await page.click(city);
  await page.click('#ad-watch');
  assert.deepEqual(await page.evaluate(() => {
    const ad = placements.at(-1);
    ad.adViewed();
    ad.adViewed();
    return JSON.parse(localStorage.getItem('blorbit-save-v1')).adUnlocked;
  }), ['city']);
  assert.ok(await page.$(city), 'Keep the announcement for after the ad');
  await load(); // Simulate leaving before afterAd.
  assert.ok(await page.$('#title-galaxies button[data-g="city"]'));
  await page.click('#title-galaxies [data-unlock="sky"]');
  assert.match((await offer())[0], /Wake 4 of the 5 Citylight friends/);
  await page.click('#ad-watch');
  await page.evaluate(() => {
    const ad = placements.at(-1);
    ad.adViewed();
    ad.afterAd();
    ad.adBreakDone();
  });
  assert.ok(await page.$('#title-galaxies button[data-g="sky"]'));
  assert.deepEqual(await page.evaluate(() => window.blorbit.save.adUnlocked), ['city', 'sky']);
  console.log('Galaxy decline, reload before close and unlock announcement passed');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCheck(checkGalaxyAds);
