import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sellers = 'example.com, test, DIRECT; \n example.org, test, RESELLER ';
for (const [enabled, adsTxt] of [[false, sellers], [true, sellers], [false, ''], [true, ' ;\n ']]) {
  test(`production build with MONETIZED=${enabled} and ${adsTxt === sellers ? 'with' : 'without'} sellers`, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'blorbit-build-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--logLevel', 'error'], {
      env: { ...process.env, MONETIZED: String(enabled), ADS_TXT: adsTxt, VITE_ADSENSE_CLIENT: adsTxt === sellers ? 'ca-pub-1234567890123456' : '' },
    });
    const page = (name) => readFileSync(join(dir, name + '.html'), 'utf8');
    assert.equal(page('index').includes('buymeacoffee.com'), enabled);
    assert.equal(page('index').includes('id="ad-offer"'), enabled);
    assert.equal(page('index').includes('id="consent-btn"'), enabled);
    assert.equal(page('privacy').includes('optional rewarded ads'), enabled);
    assert.equal(page('about').includes('Ad rewards'), enabled);
    const file = join(dir, 'ads.txt');
    if (adsTxt === sellers) {
      assert.equal(readFileSync(file, 'utf8'), 'example.com, test, DIRECT\nexample.org, test, RESELLER\n');
    } else {
      assert.ok(!existsSync(file));
    }
    for (const name of ['index', 'privacy', 'about']) assert.ok(!page(name).includes('data-monetized'));

    const assets = join(dir, 'assets');
    const game = readFileSync(join(assets, readdirSync(assets).find((f) => /^main-.*\.js$/.test(f))), 'utf8');
    assert.doesNotMatch(game, /gpt\.js|rewarded_web_example|adbreakTest|ca-pub-123456789[^0-9]/);
    assert.equal(game.includes('ca-pub-1234567890123456'), enabled && adsTxt === sellers);
    const worker = readFileSync(join(dir, 'sw.js'), 'utf8');
    for (const file of ['index.html', 'about.html', 'privacy.html', 'site.webmanifest', 'apple-touch-icon.png',
      'logo.webp', 'guide/1.jpg', 'fonts/fredoka/latin.woff2', 'fonts/nunito/latin.woff2',
      ...readdirSync(assets).map((name) => 'assets/' + name)]) {
      assert.ok(worker.includes(file), `Offline build includes ${file}`);
    }
    assert.doesNotMatch(worker, /ads\.txt|https?:\/\//);
    assert.doesNotMatch(page('index'), /fonts\.googleapis\.com|fonts\.gstatic\.com/);

    // Safari advertises both sbix and SVG, but iOS 27 leaves SVG glyphs blank.
    const css = readdirSync(assets).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(assets, f), 'utf8')).join('\n');
    const faces = css.match(/@font-face\s*\{[^}]*Blorbit Emoji[^}]*\}/gi) || [];
    assert.ok(faces.length, 'Bundled emoji faces');
    for (const face of faces) {
      const sources = [...face.matchAll(/url\(["']?([^"')]+)["']?\)[^,;]+?tech\(color-([\w]+)\)/gi)];
      assert.deepEqual(sources.map((m) => m[2].toLowerCase()), ['colrv1', 'sbix', 'svg']);
      for (const [, file] of sources) {
        assert.ok(existsSync(join(assets, file)), file);
        assert.ok(worker.includes(file.replace(/^\.\.\//, '')), file);
      }
    }
  });
}
