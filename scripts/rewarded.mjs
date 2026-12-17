// Intercept the AdSense tag so automated checks never request advertising inventory.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

function fakeAdSense() {
  window.placements = [];
  function push(options) {
    if (options.sound) window.adSound = options.sound;
    options.onReady?.();
    if (!options.type) return;
    if (options.type !== 'reward') throw Error('Unexpected ad type');
    window.placements.push(options);
    if (window.noFill) return options.adBreakDone({ breakStatus: 'noAdPreloaded' });
    options.beforeReward(() => {
      options.beforeAd();
      if (window.failStart) throw Error('Playback failed');
    });
  }
  const queue = window.adsbygoogle;
  window.adsbygoogle = { push };
  queue.forEach(push);
}

export async function isolateAds(page, url) {
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().startsWith(url) || /^(data|blob):/.test(r.url())) return r.continue();
    if (!page.url().includes('block-ads') && r.url().startsWith('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=')) {
      return r.respond({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: `(${fakeAdSense})();` });
    }
    return r.abort();
  });
}

export async function runCheck(check, browser, url = 'http://localhost:5173/') {
  const standalone = !browser;
  browser ??= await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome'),
    headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await isolateAds(page, url);
    await page.setViewport(process.argv.includes('mobile') ? { width: 390, height: 844, hasTouch: true, isMobile: true } : { width: 568, height: 320 });
    await page.evaluateOnNewDocument(() => {
      if (!localStorage.getItem('blorbit-save-v1')) localStorage.setItem('blorbit-save-v1', JSON.stringify({
        v: 3, guideSeen: true, quality: 'smooth', motion: 'on', colorblind: true, stardust: 25,
      }));
    });
    const load = async (query = '') => {
      await page.goto(url + query, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => window.blorbit && !document.getElementById('loader'));
    };
    await load();
    assert.ok(await page.$('script[data-adbreak-test="on"]'), 'Use the monetised dev server in test mode');
    assert.equal(await page.evaluate(() => placements.length), 0);
    await check(page, load);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    if (standalone) await browser.close();
  }
}
