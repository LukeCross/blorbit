// node scripts/consentcheck.mjs against the dev server.
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { runCheck } from './rewarded.mjs';

export async function checkConsent(page) {
  await page.click('#settings-btn');
  assert.ok(await page.$('#consent-btn.hidden'));
  await page.evaluate(() => {
    const q = window.googlefc.callbackQueue;
    window.__tcfapi = (cmd, version, cb) => { window.updateConsent = cb; };
    window.googlefc.showRevocationMessage = () => { window.revoked = true; };
    q.forEach((entry) => entry.CONSENT_API_READY?.());
    q.push = (fn) => fn();
    updateConsent({ gdprApplies: true }, true);
  });
  await page.$eval('#consent-btn', (el) => el.click());
  assert.ok(await page.evaluate(() => window.revoked));
  await page.evaluate(() => updateConsent({ gdprApplies: false }, true));
  assert.ok(await page.$('#consent-btn.hidden'));
  assert.ok(await page.evaluate(() => !window.googlefc.usstatesoptout?.overrideDnsLink));
  console.log('European consent review and native US opt-out configuration passed');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runCheck(checkConsent);
