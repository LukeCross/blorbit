import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// the live site's address, used for robots.txt and the sitemap (the pages' canonical tags say the same)
const SITE = 'https://blorbit.io';
const PAGES = ['/', '/about.html', '/privacy.html'];
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseHtml } from 'node-html-parser';
import { MONETIZED } from './site.config.js';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // Relative asset paths so the build works from any sub-path,
    // e.g. GitHub Pages project sites served at https://<user>.github.io/<repo>/, or a custom domain
    base: './',
    // src/ads.js reads this, so a build with MONETIZED off never loads any ad code
    define: { __MONETIZED__: JSON.stringify(MONETIZED) },
    build: {
      // the game, plus the privacy policy as its own page
      rollupOptions: {
        input: { main: resolve(__dirname, 'index.html'), about: resolve(__dirname, 'about.html'), privacy: resolve(__dirname, 'privacy.html') },
      },
    },
    plugins: [
      VitePWA({
        manifest: false, // keep public/site.webmanifest and its relative start URL
        injectRegister: false,
        workbox: {
          globPatterns: ['**/*.{html,js,css,webmanifest,svg,png,jpg,webp,woff2}', 'fonts/**/OFL.txt'],
          navigateFallback: null,
          ignoreURLParametersMatching: [/^(seed|galaxy|debug|fbclid)$/, /^utm_/],
          clientsClaim: true, // control the first page once cached, then let updates wait for all tabs to close
        },
      }),
      {
        // Ad Manager wants an ads.txt at the site root listing who may sell its ad space.
        // Set ADS_TXT to the line(s) Ad Manager gives you; each line separated by a newline or ';'.
        name: 'ads-txt',
        generateBundle() {
          if (!MONETIZED || !env.ADS_TXT) return;
          const source = env.ADS_TXT.split(/\n|;/).map((l) => l.trim()).filter(Boolean).join('\n') + '\n';
          this.emitFile({ type: 'asset', fileName: 'ads.txt', source });
        },
      },
      {
        // MONETIZED (site.config.js): when off, remove every element marked data-monetized (Buy Me a Coffee
        // links, ad prompts, the privacy policy's advertising text); when on, just drop the marker
        name: 'monetized-markup',
        transformIndexHtml: { order: 'pre', handler(html) {
          const root = parseHtml(html, { comment: true });
          for (const el of root.querySelectorAll('[data-monetized]')) {
            if (MONETIZED) el.removeAttribute('data-monetized');
            else el.remove();
          }
          return root.toString();
        } },
      },
      {
        // robots.txt + sitemap.xml so search engines find every page (lastmod = the day it was built)
        name: 'seo-files',
        generateBundle() {
          const today = new Date().toISOString().slice(0, 10);
          this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` });
          const urls = PAGES.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n');
          this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
        },
      },
      {
        // GoatCounter's script on every page, for page views (and it's what track() sends events through).
        // Set VITE_GOATCOUNTER_URL to your counter's address; without it, and in dev, nothing is added.
        name: 'goatcounter',
        transformIndexHtml(html, ctx) {
          const url = env.VITE_GOATCOUNTER_URL;
          if (!url || ctx.server) return html;
          const tag = `<script data-goatcounter="${url.replace(/\/$/, '')}/count" async src="https://gc.zgo.at/count.js"></script>`;
          return html.replace('</head>', `    ${tag}\n  </head>`);
        },
      },
      {
        // don't let the privacy policy ship with its contact placeholders unnoticed
        name: 'privacy-placeholders',
        buildStart() {
          const left = readFileSync(resolve(__dirname, 'privacy.html'), 'utf8').match(/\[YOUR [A-Z ]+\]/g);
          if (left) this.warn(`privacy.html still has placeholders to fill in: ${[...new Set(left)].join(', ')}`);
        },
      },
    ],
  };
});
