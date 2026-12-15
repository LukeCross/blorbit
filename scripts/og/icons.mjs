// Dev helper: render public/favicon.svg into the PNG app icons (Apple touch icon + web app manifest).
// Keep the whole sticker inside the central 80% circle for maskable icons.
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/favicon.svg', 'utf8');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:radial-gradient(circle at 50% 40%, #f4ecff, #d6c6ff 70%, #b39bee)">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="display:block">
      <g style="filter:drop-shadow(0 2px 2px rgba(78,43,159,0.32))">
        ${svg.replace('<svg ', '<svg x="11" y="11" width="78" height="78" ')}
      </g>
      <path fill="white" d="M17.5 14 Q18 20.5 23.5 21 Q18 21.5 17.5 28 Q17 21.5 11.5 21 Q17 20.5 17.5 14"/>
      <path fill="#9278ed" d="M25.5 9 Q25.8 12.7 29 13 Q25.8 13.3 25.5 17 Q25.2 13.3 22 13 Q25.2 12.7 25.5 9"/>
    </svg></body></html>`);
  await page.screenshot({ path: `public/${file}` });
  console.log('wrote', file);
}
await browser.close();
