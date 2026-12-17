import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isolateAds } from './rewarded.mjs';
import { preview } from 'vite';

// Serve the real build from a subdirectory, then shut down the server entirely.
export async function checkOffline(browser) {
  const dir = mkdtempSync(join(tmpdir(), 'blorbit-offline-'));
  let server;
  let page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  try {
    const build = (monetized) => execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], {
      env: { ...process.env, NODE_ENV: 'production', MONETIZED: String(monetized), VITE_ADSENSE_CLIENT: 'ca-pub-1234567890123456', VITE_GOATCOUNTER_URL: '' },
    });
    build(true);
    server = await preview({
      configFile: false, base: '/game/', build: { outDir: dir },
      preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error',
    });
    const url = server.resolvedUrls.local[0];
    await isolateAds(page, url);
    await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1');
    await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
    await page.evaluateOnNewDocument(() => {
      // Simulate Safari, where the browser doesn't supply a native install prompt.
      window.addEventListener('beforeinstallprompt', (e) => {
        if (e.isTrusted) e.stopImmediatePropagation();
      });
      if (!localStorage.getItem('blorbit-save-v1')) localStorage.setItem('blorbit-save-v1', JSON.stringify({
        v: 3, guideSeen: true, quality: 'smooth', motion: 'on', colorblind: true,
      }));
    });
    const shot = async (name) => {
      if (process.env.SHOTS) await page.screenshot({ path: `/tmp/blorbit-${name}.png` });
    };
    const ready = () => page.waitForFunction(() => window.blorbit && !document.getElementById('loader') &&
      document.getElementById('offline-status').textContent === 'Ready to play offline');
    await page.goto(url);
    await ready();
    assert.doesNotMatch(await page.$eval('#title', (el) => el.innerText), /install/i);
    await shot('install-title');
    await page.click('#settings-btn');
    await shot('install-settings');
    await page.click('#settings-install');
    assert.match(await page.$eval('#install-dialog[open]', (el) => el.innerText), /Add to Home Screen/);
    await shot('install-iphone');
    await page.keyboard.press('Escape');
    assert.ok(await page.$('#settings:not(.hidden)'));
    await page.click('#settings-install');
    await page.setViewport({ width: 568, height: 320, hasTouch: true, isMobile: true });
    assert.ok(await page.$eval('#install-dialog', (el) => el.scrollHeight <= el.clientHeight));
    await shot('install-landscape');
    await page.click('#install-dialog button');
    assert.ok(await page.$('#settings:not(.hidden)'));
    await page.click('#settings-close');
    await page.setViewport({ width: 1024, height: 768 });
    await ready();
    await page.click('#settings-btn');
    await shot('install-desktop');
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = () => {};
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(event);
    });
    await page.click('#settings-install');
    await page.waitForSelector('#settings-install', { hidden: true });
    await page.click('#settings-close');
    await page.waitForSelector('.unlock-video', { visible: true });
    assert.ok(await page.$('script[data-ad-client="ca-pub-1234567890123456"]:not([data-adbreak-test])'));

    // Deploy a visibly different version while this window is still using the first.
    build(false);
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await page.waitForFunction(async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed');
    assert.ok(await page.evaluate(() => window.blorbit.ads.enabled));
    await page.setOfflineMode(true);
    await page.waitForSelector('.unlock-video', { hidden: true });
    await server.close();
    server = null;
    await page.close();
    page = await browser.newPage();
    page.on('pageerror', (err) => errors.push(err.message));
    await page.setOfflineMode(true);
    await page.setCacheEnabled(false);
    await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    const response = await page.goto(url);
    assert.ok(response.fromServiceWorker());
    await ready();
    assert.equal(await page.evaluate(() => window.blorbit.ads.enabled), false, 'Update applied on next launch');
    assert.ok(await page.evaluate(() =>
      document.getElementById('settings-install').classList.contains('hidden') &&
      [...document.querySelectorAll('#guide img')].every((img) => img.naturalWidth) &&
      document.fonts.check('600 16px Fredoka') && document.fonts.check('700 16px Nunito')));
    const saved = await page.evaluate(() => {
      const b = window.blorbit;
      b.enterGalaxy('wild');
      b.completePatch(0);
      return [b.planet().seed, b.save.xp, b.save.finds];
    });
    await page.reload();
    await ready();
    assert.deepEqual(await page.evaluate(() => {
      const b = window.blorbit;
      return [b.planet().seed, b.save.xp, b.save.finds];
    }), saved);
    await page.goto(url + '?seed=12345&galaxy=wild');
    await ready();
    assert.equal(await page.evaluate(() => window.blorbit.planet().seed), 12345);
    for (const name of ['about', 'privacy']) {
      const response = await page.goto(url + name + '.html');
      assert.ok(response.fromServiceWorker());
      assert.match(await page.title(), new RegExp(name, 'i'));
    }
    assert.deepEqual(errors, []);
    console.log('Settings installation, update, offline launch, progress, visits and help pages passed');
  } finally {
    await page.close();
    await server?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
