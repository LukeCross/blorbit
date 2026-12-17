// Run with npm run test:browser. An isolated Vite server and Chrome profile keep real saves untouched.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { XP, levelFor, levelStardust } from '../src/xp.js';
import { RARITY, RATES, TIERS, TOTAL_FINDS } from '../src/collection.js';
import { isolateAds, runCheck } from './rewarded.mjs';
import { checkPacks } from './adcheck.mjs';
import { checkGalaxyAds } from './galaxyadcheck.mjs';
import { checkConsent } from './consentcheck.mjs';
import { checkOffline } from './offline.mjs';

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
  await isolateAds(page, url);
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
    const odds = document.querySelector('#shop .odds');
    odds.open = true;
    const prices = [...document.querySelectorAll('#shop .buy')];
    const fit = odds.scrollWidth <= odds.clientWidth + 1 &&
      prices.length && prices.every((b) => b.clientWidth && b.scrollWidth <= b.clientWidth + 1);
    window.blorbit.shop.close();
    return fit;
  }), 'Pack prices and odds fit on a narrow phone');
  await page.setViewport({ width: 320, height: 568 });
  await page.evaluate(() => {
    window.blorbit.save.stardust = 75;
    window.blorbit.shop.open();
  });
  const profile = () => page.evaluate(() => ({
    current: window.blorbit.save, saved: localStorage.getItem('blorbit-save-v1'),
  }));
  const beforePreview = await profile();
  for (const type of ['standard', 'premium', 'prism']) {
    const preview = await page.evaluate((type) => {
      const button = document.querySelector(`.buy[data-id="meadow"][data-type="${type}"]`);
      button.click();
      const odds = document.querySelector('.pack-odds');
      const rect = odds.getBoundingClientRect();
      const result = {
        disabled: document.querySelector('.pack-box').disabled,
        rates: [...odds.querySelectorAll('dd')].map((el) => el.textContent),
        guarantee: document.getElementById('pack-guarantee').textContent,
        common: odds.querySelector('details').textContent.includes('Daisy'),
        fits: rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight && odds.scrollWidth <= odds.clientWidth,
      };
      if (result.disabled) document.querySelector('.pack-box').click();
      document.getElementById('pack-shop').click();
      result.returned = document.activeElement.matches(`.buy[data-id="meadow"][data-type="${type}"]`);
      return result;
    }, type);
    const rates = RATES[type];
    assert.deepEqual(preview.rates, TIERS.map((tier) => `${Math.round(rates[tier] * 100)}%`));
    assert.ok(preview.guarantee.includes(RARITY[rates.floor]) && preview.fits, type);
    assert.equal(preview.common, rates.c > 0);
    assert.equal(preview.disabled, type === 'prism');
    assert.ok(preview.returned);
    assert.deepEqual(await profile(), beforePreview);
  }
  await page.evaluate(() => {
    window.blorbit.shop.close();
    window.blorbit.save.stardust = 0;
  });
  await page.setViewport({ width: 568, height: 320 });
  await page.click('#shop-btn');
  assert.ok(await page.evaluate(() => {
    const b = document.getElementById('settings-btn').getBoundingClientRect();
    return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2).closest('#shop');
  }), 'Title controls stay behind the open shop');
  await page.click('#shop-close');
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
  await page.waitForFunction(() => document.querySelector('#skins-btn img')?.naturalWidth > 0);
  assert.ok(await page.evaluate(() => {
    const icon = document.getElementById('skins-btn');
    const button = icon.getBoundingClientRect();
    const compass = document.getElementById('find-spot');
    const hint = compass.getBoundingClientRect();
    return !icon.textContent.trim() && button.width === 44 && button.height === 44 &&
      !compass.textContent.trim() && compass.querySelector('svg') && compass.getAttribute('aria-label') &&
      hint.width === button.width && hint.height === button.height &&
      innerWidth - button.right < 24 && innerHeight - button.bottom < 24 &&
      !document.getElementById('skin-menu').offsetWidth;
  }), 'The compass and skin icons have matching 44px buttons in the bottom right');
  await page.click('#skins-btn');
  assert.equal(await page.$eval('#find-spot', (b) => b.offsetWidth), 0, 'The picker replaces Find spot');
  assert.equal(await page.$$eval('#skin-grid button:enabled', (buttons) => buttons.map((b) => b.dataset.id).join()), 'classic');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.$eval('#skin-tabs [aria-selected="true"]', (b) => b.id), 'companion-tab');
  assert.deepEqual(await page.$$eval('#companion-grid button:enabled', (buttons) => buttons.map((b) => b.dataset.id)), ['']);
  assert.equal(await page.$eval('#companion-grid .active span', (el) => el.textContent), 'None');
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval('#skins-btn', (b) => b.getAttribute('aria-expanded')), 'false');
  for (const [width, height] of [[320, 844], [375, 844], [568, 320], [720, 900], [721, 390], [390, 844]]) {
    await page.setViewport({ width, height });
    assert.ok(await page.evaluate(() => document.getElementById('hud-left').getBoundingClientRect().right <
      document.getElementById('hud-right').getBoundingClientRect().left), `Corner controls fit at ${width}px`);
    assert.ok(await page.evaluate(() => {
      const name = document.getElementById('planet-name');
      const original = name.textContent;
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      name.textContent = 'Riix';
      const card = box('#hud-top');
      const heading = box('.planet-id').width + 10 + box('#new-planet').width;
      const content = Math.max(heading, box('#chips').width, box('#total-bar').width);
      const snug = Math.abs(card.width - content - 28) < 1 && Math.abs(card.left + card.right - innerWidth) < 1;
      name.textContent = 'Bramwumonia Prime';
      const wide = box('#hud-top');
      const clear = wide.top >= box('#hud-right').bottom ||
        (wide.left > box('#hud-left').right && wide.right < box('#hud-right').left);
      name.textContent = original;
      return snug && clear && wide.left >= 10;
    }), `Planet card fits its contents and clears corner controls at ${width}×${height}`);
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
  await page.click('#new-planet');
  await page.click('#visit-keep');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'replace-cancel');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#replace-dialog:not([open])');
  assert.equal(JSON.parse(await home()).seed, seed);
  await page.click('#visit-keep');
  await page.click('#replace-yes');
  await page.waitForFunction(() => !location.search);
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

  const { companion, avatar, unlocked } = await page.evaluate(() => window.blorbit.save);
  const skin = unlocked.find((id) => id !== 'classic' && id !== companion);
  await page.click('#profile-btn');
  assert.deepEqual(await page.$$eval('.profile-choice h3', (headings) => headings.map((h) => h.textContent)), ['Skin', 'Companion', 'Avatar']);
  await page.click('#skin-toggle');
  assert.equal(await page.$$eval('#skin-picker button', (buttons) => buttons.length), unlocked.length);
  await page.click(`#skin-picker [data-id="${skin}"]`);
  assert.equal(await page.$eval('#skin-toggle', (b) => b.getAttribute('aria-expanded')), 'false');
  const equipped = () => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('blorbit-save-v1'));
    return [window.blorbit.blob.skinId, saved.equipped, saved.companion, saved.avatar];
  });
  assert.deepEqual(await equipped(), [skin, skin, companion, avatar]);
  await page.click('#profile-close');
  await play();
  await page.waitForSelector('#skins-btn', { visible: true });
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.blorbit.blob.rollAngle > 0.1);
  await page.click('#skins-btn');
  await page.keyboard.up('w');
  const roll = await page.evaluate(() => window.blorbit.blob.rollAngle);
  const rotation = () => page.evaluate(() => window.blorbit.blob.roller.rotation.toArray().slice(0, 3));
  assert.deepEqual(await rotation(), [roll, 0, 0], 'Opening the skin picker preserves the roll');
  assert.equal(await page.$eval('#skin-grid [aria-pressed="true"]', (b) => b.dataset.id), skin);
  assert.equal(await page.$eval('#world-rings', (el) => el.offsetWidth), 0);
  await page.click('#skin-grid [data-id="classic"] img');
  assert.deepEqual(await equipped(), ['classic', 'classic', companion, avatar]);
  assert.ok(await page.$('#skins-btn img'));
  await page.click(`#skin-grid [data-id="${skin}"]`);
  assert.deepEqual(await equipped(), [skin, skin, companion, avatar]);
  assert.ok(await page.evaluate(() => {
    const selected = document.querySelector('#skin-grid .active');
    return selected === document.activeElement && selected.offsetWidth > 0 &&
      document.getElementById('skins-btn').textContent === selected.querySelector('span').textContent;
  }), 'Trying another skin updates the icon and keeps focus in the grid');
  await page.keyboard.press('-');
  assert.equal(await page.$eval('#skins-btn', (b) => b.getAttribute('aria-expanded')), 'true');
  assert.deepEqual(await rotation(), [roll, 0, 0], 'Changing skins keeps the blob paused in place');
  assert.deepEqual(await equipped(), ['classic', 'classic', companion, avatar]);
  await page.click('#companion-tab');
  assert.equal(await page.$eval('#companion-grid [aria-pressed="true"]', (b) => b.dataset.id), companion);
  const friend = `#companion-grid [data-id="${skin}"]`;
  await page.click(friend);
  assert.deepEqual(await equipped(), ['classic', 'classic', skin, avatar]);
  assert.equal(await page.evaluate(() => window.blorbit.companion()?.id), skin);
  assert.ok(await page.$('#skins-btn img'), 'The HUD icon still shows Classic Goo');
  await page.keyboard.press('-');
  assert.deepEqual(await equipped(), ['classic', 'classic', null, avatar]);
  assert.equal(await page.evaluate(() => window.blorbit.companion()), null);
  await page.keyboard.press(await page.$eval(friend + ' .key', (el) => el.textContent));
  await page.click('#skin-tab');
  assert.equal(await page.$eval('#skin-grid .active', (b) => b.dataset.id), 'classic');
  assert.deepEqual(await equipped(), ['classic', 'classic', skin, avatar]);
  assert.deepEqual(await rotation(), [roll, 0, 0], 'Changing companions keeps the blob paused in place');
  await page.click('#profile-btn');
  assert.equal(await page.$eval('#skin-menu', (el) => el.offsetWidth), 0);
  assert.ok(await page.$eval('#world-rings', (el) => el.offsetWidth));
  assert.equal(await page.$eval('#skin-picker .active', (b) => b.dataset.id), 'classic');
  assert.equal(await page.$eval('#companion-picker .active', (b) => b.dataset.id), skin);
  await page.click('#profile-close');
  for (const [width, height] of [[320, 568], [390, 844], [440, 956], [568, 320], [844, 390]]) {
    await page.setViewport({ width, height });
    assert.ok(await page.evaluate(() => {
      const b = window.blorbit;
      b.rollFind('meadow', b.blob.p);
      b.rollFind('pond', b.blob.p);
      b.addXp(b.save, 150);
      const [latest, older] = [...document.querySelectorAll('#finds .find')].map((el) => el.getBoundingClientRect());
      const skin = document.getElementById('skins-btn').getBoundingClientRect();
      const hint = document.getElementById('find-spot').getBoundingClientRect();
      const xp = document.getElementById('xp-gain').getBoundingClientRect();
      return latest.bottom === skin.bottom && latest.right < skin.left && older.bottom < latest.top &&
        hint.right === skin.right && hint.bottom < skin.top && hint.left > older.right &&
        xp.height <= 32 && xp.left > latest.right && xp.right === skin.right && hint.top - xp.bottom === 8;
    }), `Find cards clear the skin and Find spot buttons with XP above both at ${width}×${height}`);
    if (process.env.SHOTS) await page.screenshot({ path: `/tmp/blorbit-finds-${width}.png` });
    assert.ok(await page.evaluate(() => {
      const toast = document.getElementById('toast');
      toast.innerHTML = "Stargazer's Peak restored!<small>Owl woke up. Tap your skin icon in the bottom right to choose a skin or companion.</small>";
      toast.classList.add('show');
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const message = box('toast');
      const finds = box('finds'), xp = box('xp-gain');
      toast.classList.remove('show');
      toast.replaceChildren();
      return message.top > Math.max(box('hud-top').bottom, box('biome-label').bottom) &&
        (message.bottom < finds.top || message.left > finds.right) &&
        (message.bottom < xp.top || message.right < xp.left) &&
        message.bottom <= innerHeight && message.left >= 0 && message.right <= innerWidth;
    }), `Skin unlock clears the planet, biome, finds and XP at ${width}×${height}`);
  }
  assert.deepEqual(errors, []);
  console.log('HUD tabs and Profile share independent skin and companion choices');

  await page.setViewport({ width: 568, height: 320 });
  const visible = (selector) => page.$eval(selector, (el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight &&
      el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  await page.evaluate(() => {
    const b = window.blorbit;
    b.shop.open();
    if (b.ads.enabled) b.shop.offerFree('meadow');
    else {
      b.save.stardust = 25;
      b.shop.showPack('meadow', 'standard');
    }
  });
  if (await page.$('#ad-offer')) {
    assert.ok(await visible('#ad-watch') && await visible('#ad-no'), 'Both ad choices are visible');
    await page.click('#ad-watch');
    await page.evaluate(() => {
      placements.at(-1).adViewed();
      placements.at(-1).afterAd();
    });
  }
  assert.ok(await visible('.pack-box') && await visible('.pack-odds'), 'Pack and odds fit in landscape');
  await page.keyboard.press('Enter');
  await page.waitForSelector('button.card');
  assert.equal(await page.$('.pack-odds'), null);
  await page.hover('.card');
  assert.equal(await page.$eval('.card-inner', (el) => getComputedStyle(el).transform), 'none');
  for (const key of ['Enter', 'Space', 'Enter']) await page.keyboard.press(key);
  await page.waitForSelector('#pack-done', { timeout: 5000 });
  assert.ok(await visible('#pack-done'), 'Pack actions fit in landscape');
  await page.click('#pack-done');
  await page.click('#book-btn');
  await page.focus('#book-grid button.slot');
  await page.keyboard.press('Enter');
  assert.ok(await page.$eval('#book-detail', (el) => el.textContent.length));
  await page.click('#book-close');
  await page.evaluate(() => {
    const b = window.blorbit;
    for (let i = 0; i < 4; i++) b.completeRegion(i);
  });
  await page.waitForSelector('#finale:not(.hidden)');
  await page.evaluate(() => {
    const option = document.getElementById('finale-galaxy');
    option.textContent = 'Visit Citylight';
    option.classList.remove('hidden');
    document.getElementById('finale-dust').textContent = '1234';
  });
  assert.ok(await visible('#finale-menu') && await visible('#next-planet'), 'All finale actions fit in landscape');
  await page.click('#keep-rolling');
  console.log('Short-screen actions, reduced motion and keyboard card controls passed');

  await page.click('#settings-btn');
  const chooseFile = () => page.evaluate(() => {
    const transfer = new DataTransfer();
    const save = { ...window.blorbit.save, name: 'Imported Blob' };
    transfer.items.add(new File([JSON.stringify({ game: 'blorbit', save })], 'profile.json'));
    const input = document.getElementById('import-file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  });
  const originalName = await page.evaluate(() => window.blorbit.save.name);
  await chooseFile();
  await page.waitForSelector('#replace-dialog[open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#replace-dialog:not([open])');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('blorbit-save-v1')).name), originalName);
  await chooseFile();
  await page.waitForSelector('#replace-dialog[open]');
  await Promise.all([page.waitForNavigation(), page.click('#replace-yes')]);
  await page.waitForFunction(() => window.blorbit?.save.name === 'Imported Blob' && !document.getElementById('loader'));
  assert.deepEqual(errors, []);
  console.log('Profile import defaults to Cancel and only replaces progress on confirmation');
  await page.evaluate(() => {
    window.blorbit.save.stardust = 150;
    window.blorbit.shop.open('wild');
  });
  const beforePurchase = await profile();
  await page.click('.buy[data-id="meadow"][data-type="premium"]');
  assert.deepEqual(await profile(), beforePurchase);
  assert.ok(await visible('#pack-shop') && await visible('.pack-odds'));
  await page.$eval('.pack-box', (box) => { box.click(); box.click(); });
  const opened = JSON.parse((await profile()).saved);
  const count = (save) => Object.values(save.finds).reduce((a, b) => a + b, 0);
  assert.equal(count(opened), count(beforePurchase.current) + 3);
  assert.ok(opened.xp > beforePurchase.current.xp);
  let dust = beforePurchase.current.stardust - 75;
  for (let level = levelFor(beforePurchase.current.xp) + 1; level <= levelFor(opened.xp); level++) dust += levelStardust(level);
  assert.equal(opened.stardust, dust);
  await page.waitForSelector('button.card');
  await page.$$eval('button.card', (cards) => cards.forEach((c) => c.click()));
  await page.waitForSelector('#pack-again');
  await page.click('#pack-again');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#shop:not(.hidden)');
  assert.deepEqual(JSON.parse((await profile()).saved), opened);
  assert.equal(await page.$eval('#shop-dust', (el) => Number(el.textContent)), dust);
  console.log('Pack previews and repeat previews are free, opening charges and saves once');
  await page.setViewport({ width: 1024, height: 768 });
  await page.evaluate(() => {
    localStorage.setItem('blorbit-save-v1', JSON.stringify({
      guideSeen: true, quality: 'smooth', galaxy: 'city', colorblind: true,
      unlocked: ['classic', 'bunny', 'frog', 'fox', 'penguin', 'moth', 'snail', 'turtle', 'lizard'],
      finds: { 'meadow:Daisy': 15, 'park:Pretzel': 2 }, restored: 3, restoredIn: { wild: 2, city: 1 },
    }));
  });
  await load();
  const bookCount = () => page.$eval('#book-count', (el) => el.textContent);
  const bookTotal = () => page.$eval('#book-total', (el) => el.textContent);
  assert.equal(await bookCount(), `2/${TOTAL_FINDS}`);
  await page.click('#book-btn');
  assert.equal(await bookTotal(), `2 of ${TOTAL_FINDS} finds · 1 mastered · ✨ 0 stardust · 3 planets restored`);
  assert.equal(await page.$$eval('#book-grid .slot', (slots) => slots.length), TOTAL_FINDS);
  assert.deepEqual(await page.$$eval('#book-grid button.slot', (slots) => slots.map((s) => s.dataset.key)), ['meadow:Daisy', 'park:Pretzel']);
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/blorbit-collection.png' });
  await page.click('#book-grid [data-id="city"]');
  assert.equal(await bookTotal(), '1 of 40 Citylight finds · 0 mastered · ✨ 0 stardust · 1 planet restored here');
  await page.click('#book-grid [data-id="all"]');
  await page.click('#book-shop');
  assert.equal(await page.$eval('#shop .galaxy-tabs .active', (el) => el.dataset.id), 'city');
  await page.click('#shop-close');
  await page.click('#title-galaxies [data-g="city"]');
  assert.equal(await bookCount(), '1/40');
  await page.keyboard.press('b');
  assert.match(await bookTotal(), /^1 of 40 Citylight finds/);
  await page.keyboard.press('Escape');
  await page.click('#menu-btn');
  assert.equal(await bookCount(), `2/${TOTAL_FINDS}`);
  await page.setViewport({ width: 390, height: 844 });
  await page.keyboard.press('b');
  assert.equal(await page.$eval('#book-grid .active', (el) => el.dataset.id), 'all');
  if (process.env.SHOTS) await page.screenshot({ path: '/tmp/blorbit-collection-phone.png' });
  assert.deepEqual(errors, []);
  console.log('Collection covers all galaxies on the title screen and the current galaxy during play');
  const adsEnabled = await page.evaluate(() => window.blorbit.ads.enabled);
  await page.close();
  if (adsEnabled) {
    for (const check of [checkPacks, checkGalaxyAds, checkConsent]) await runCheck(check, browser, url);
  }
  await checkOffline(browser);
} finally {
  await browser?.close();
  await server.close();
}
