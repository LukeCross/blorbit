import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

for (const enabled of [false, true]) {
  test(`production markup and ads.txt with MONETIZED=${enabled}`, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'blorbit-build-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--logLevel', 'error'], {
      env: { ...process.env, MONETIZED: String(enabled), ADS_TXT: 'example.com, test, DIRECT' },
    });
    const page = (name) => readFileSync(join(dir, name + '.html'), 'utf8');
    assert.equal(page('index').includes('buymeacoffee.com'), enabled);
    assert.equal(page('privacy').includes('optional video ads'), enabled);
    assert.equal(page('about').includes('Video rewards'), enabled);
    assert.equal(existsSync(join(dir, 'ads.txt')), enabled);
    for (const name of ['index', 'privacy', 'about']) assert.ok(!page(name).includes('data-monetized'));

    const assets = join(dir, 'assets');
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
