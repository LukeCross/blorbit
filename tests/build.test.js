import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
    assert.equal(existsSync(join(dir, 'ads.txt')), enabled);
    for (const name of ['index', 'privacy', 'about']) assert.ok(!page(name).includes('data-monetized'));
  });
}
