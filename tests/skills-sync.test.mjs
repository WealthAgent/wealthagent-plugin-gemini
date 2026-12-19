import assert from 'node:assert/strict';
import { mkdtempDisposableSync, statSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs';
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
