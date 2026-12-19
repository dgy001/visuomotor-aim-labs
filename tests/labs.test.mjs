import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const index = readFileSync('index.html', 'utf8');
const links = [...index.matchAll(/href="([^"]+\/index\.html)"/g)].map(m => m[1]);
test('directory covers all ten distinct labs', () => {
  assert.equal(links.length, 10);
  assert.equal(new Set(links).size, 10);
});
for (const link of links) {
  test(link, () => {
    const html = readFileSync(link, 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]);
    assert.ok(refs.some(ref => ref.endsWith('app.js')));
    for (const ref of refs.filter(x => !/^(?:data:|https?:|#)/.test(x))) {
      const local = join(dirname(link), ref.split(/[?#]/)[0]);
      assert.ok(existsSync(local), local);
      if (local.endsWith('.js')) execFileSync(process.execPath, ['--check', local]);
    }
  });
}
