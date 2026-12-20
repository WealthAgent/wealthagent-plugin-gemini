import assert from 'node:assert/strict';
import fs, { mkdtempDisposableSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkSkills, readFiles, root, skills, verifyExport } from '../scripts/skills.mjs';

test('sync preserves unchanged workflows and repairs only stale or missing files', () => {
  const reviewed = checkSkills(readFiles(root, skills, 'skills'));
  using copy = mkdtempDisposableSync(path.join(tmpdir(), 'sync-skills-'));
  const sync = () => verifyExport(copy.path, reviewed, true);
  sync();

  const paths = skills.map(name => path.join(copy.path, name));
  const stamp = new Date('2000-01-01T00:00:00Z');
  for (const file of paths) utimesSync(file, stamp, stamp);
  const modified = () => paths.map(file => statSync(file).mtimeMs);
  const before = modified();
  sync();
  assert.deepEqual(modified(), before);

  writeFileSync(paths[0], 'outdated');
  unlinkSync(paths[1]);
  sync();
  verifyExport(copy.path, reviewed);
  assert.deepEqual(modified().slice(2), before.slice(2));
});

for (const fault of ['interruption', 'short write']) {
  test(`sync preserves both previous files on a second-write ${fault}`, t => {
    using copy = mkdtempDisposableSync(path.join(tmpdir(), 'sync-skills-'));
    const reviewed = checkSkills(readFiles(root, skills, 'skills'));
    const sync = () => verifyExport(copy.path, reviewed, true);
    sync();
    const paths = skills.slice(0, 2).map(name => path.join(copy.path, name));
    for (const file of paths) writeFileSync(file, 'previous content');
    fs.chmodSync(paths[0], 0o640);
    const snapshot = () => paths.map(file => fs.readFileSync(file));
    const before = snapshot();

    const write = fs.writeFileSync;
    let writes = 0;
    const intercepted = t.mock.method(fs, 'writeFileSync', (file, bytes, options) => {
      if (++writes !== 2) return write(file, bytes, options);
      write(file, bytes.subarray(0, 1), options);
      if (fault === 'interruption') throw new Error('Interrupted workflow write');
    });
    try {
      syncBuiltinESMExports();
      assert.throws(sync, fault === 'interruption' ? /Interrupted workflow write/ : /staged workflow/);
    } finally {
      intercepted.mock.restore();
      syncBuiltinESMExports();
    }
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(fs.readdirSync(copy.path), ['skills']);

    sync();
    verifyExport(copy.path, reviewed);
    assert.equal(statSync(paths[0]).mode & 0o777, 0o640);
  });
}
