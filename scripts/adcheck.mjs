// node scripts/adcheck.mjs [mobile] against the dev server, using simulated AdSense events.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { runCheck } from './rewarded.mjs';

export async function checkPacks(page, load) {
  const open = () => page.click('.buy.free[data-id="meadow"]');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('blorbit-save-v1')));
  await page.click('#mute');
  assert.equal(await page.evaluate(() => window.adSound), 'off');
  await page.click('#shop-btn');
  await open();
  assert.match(await page.$eval('#ad-offer', (d) => d.textContent), /Base odds per card/);
  assert.match(await page.$eval('#ad-offer details', (d) => d.textContent), /Sunflower/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ad-no');
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/blorbit-pack-offer.png' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('#ad-offer:not([open])');
  await open();
  await page.evaluate(() => {
    placements[0].adViewed();
    placements[0].adBreakDone();
  });
  const before = await saved();
  await page.click('#ad-watch');
  await page.keyboard.press('p');
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(() => window.blorbit.ads.showing && window.blorbit.sound.adPause && window.blorbit.shop.isOpen()));
  await page.evaluate(() => {
    const ad = placements.at(-1);
    ad.adDismissed();
    ad.afterAd();
    ad.adBreakDone();
  });
  assert.equal(await page.$eval('#ad-offer-title', (el) => el.textContent), 'Ad closed');
  assert.deepEqual(await saved(), before);
  await page.click('#ad-no');

  await page.evaluate(() => { window.noFill = true; });
  await open();
  assert.equal(await page.$eval('#ad-offer-title', (el) => el.textContent), 'No ads available');
  await page.click('#ad-no');
  await page.evaluate(() => { window.noFill = false; window.failStart = true; });
  await open();
  await page.click('#ad-watch');
  assert.ok(await page.evaluate(() => !window.blorbit.ads.showing && !window.blorbit.sound.adPause));
  assert.deepEqual(await saved(), before);
  await page.click('#ad-no');
  await page.evaluate(() => { window.failStart = false; });
  await open();
  await page.click('#ad-watch');
  await page.evaluate(() => {
    const ad = placements.at(-1);
    ad.adViewed();
    ad.adViewed();
  });
  const earned = await saved();
  assert.equal(Object.values(earned.finds).reduce((n, v) => n + v, 0), 3);
  assert.ok(earned.xp > 0 && earned.stardust >= 25);
  assert.ok(await page.$('#pack.hidden'));
  await page.evaluate(() => {
    const ad = placements.at(-1);
    ad.afterAd();
    ad.adBreakDone();
    ad.adViewed();
  });
  assert.ok(await page.$('#pack:not(.hidden) .pack-box'));
  assert.ok(await page.evaluate(() => !window.blorbit.sound.adPause && window.blorbit.sound.muted));
  await page.click('.pack-box');
  await page.waitForSelector('button.card');
  assert.deepEqual(await saved(), earned);
  await load();
  assert.deepEqual((await saved()).finds, earned.finds);
  await load('?block-ads');
  await page.click('#shop-btn');
  assert.ok(await page.evaluate(() => !document.querySelector('.buy.free').offsetWidth && !document.body.classList.contains('ads-ready')));
  assert.ok(await page.$('.buy[data-action="pack"]:enabled'));
  console.log('Pack opt-in, dismissal, no fill, failed start, duplicate callbacks, reload and blocked ads passed');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCheck(checkPacks);
