import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  accessSync, chmodSync, constants, lstatSync, mkdirSync, mkdtempDisposableSync,
  readFileSync, readdirSync, renameSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const reviewed = '7faffccf54773e6c1f916d9d9e7c3ce9c3ad94950dbee944bccda974750137f2';
export const skills = [
  ...['retirement-plans', 'scenario-comparison', 'cash-flow-analysis', 'tax-analysis',
    'withdrawal-analysis', 'stress-test-review', 'estate-analysis']
    .map(name => 'skills/wealthagent-' + name + '/SKILL.md'),
  'skills/wealthagent-retirement-plans/references/tools.md',
].sort();

// Only descend into known, real directories. Check the whole tree before any writes.
export function readFiles(directory, allowed, prefix = '') {
  const files = new Map();
  function visit(relative) {
    const absolute = path.join(directory, relative);
    assert(lstatSync(absolute).isDirectory(), 'Expected a directory: ' + relative);
    for (const entry of readdirSync(absolute, { withFileTypes: true })) {
      const name = path.posix.join(relative, entry.name);
      if (directory === root && ['.git', '.task', 'artifacts'].includes(name)) continue;
      if (entry.isDirectory()) {
        assert(allowed.some(file => file.startsWith(name + '/')), 'Unexpected directory: ' + name);
        visit(name);
      } else {
        const file = path.join(directory, name);
        assert(allowed.includes(name), 'Unexpected file: ' + name);
        assert(entry.isFile() && lstatSync(file).nlink === 1, 'Expected a regular file: ' + name);
        files.set(name, readFileSync(file));
      }
    }
  }
  assert(lstatSync(directory).isDirectory(), 'Expected a real plugin directory');
  if (!prefix || lstatSync(path.join(directory, prefix), { throwIfNoEntry: false })) visit(prefix);
  return files;
}

export function checkSkills(files) {
  const contents = {};
  for (const name of skills) {
    const bytes = files.get(name);
    assert(bytes, 'Missing skill file: ' + name);
    contents[name] = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  }
  // Same sorted keys, UTF-8 and final newline as the MCP skills export.
  const serialized = JSON.stringify(contents, null, 2) + '\n';
  assert.equal(sha256(serialized), reviewed, 'Skills differ from the reviewed export');
  return Buffer.from(serialized);
}

function repairSkills(directory, files, contents) {
  const changes = [];
  for (const name of skills) {
    const expected = Buffer.from(contents[name], 'utf8');
    if (files.get(name)?.equals(expected)) continue;
    const file = path.join(directory, name);
    if (files.has(name)) accessSync(file, constants.W_OK);
    changes.push({ file, expected, mode: files.has(name) ? lstatSync(file).mode & 0o777 : undefined });
  }
  if (!changes.length) return;

  // Verify every candidate before replacing any workflow. Each rename is
  // atomic for one file. Rerun sync if a stop occurs between replacements.
  using staging = mkdtempDisposableSync(path.join(directory, '.skills-sync-'));
  const candidates = changes.map(({ file, expected, mode }, index) => {
    const candidate = path.join(staging.path, String(index));
    writeFileSync(candidate, expected, { flag: 'wx' });
    assert(readFileSync(candidate).equals(expected), 'Incomplete staged workflow');
    if (mode !== undefined) chmodSync(candidate, mode);
    mkdirSync(path.dirname(file), { recursive: true });
    return { candidate, file };
  });
  for (const { candidate, file } of candidates) renameSync(candidate, file);
}

export function verifyExport(directory, bytes, sync = false) {
  if (bytes) assert.equal(sha256(bytes), reviewed, 'Unreviewed skills export');
  let files = readFiles(directory, skills, 'skills');
  if (sync) {
    assert(bytes, 'An export is required for sync');
    const contents = JSON.parse(bytes);
    assert.deepEqual(Object.keys(contents).sort(), skills, 'Unexpected skill inventory');
    repairSkills(directory, files, contents);
    files = readFiles(directory, skills, 'skills');
  }
  const actual = checkSkills(files);
  if (bytes) assert(actual.equals(bytes), 'Packaged skills differ from the export');
}

if (import.meta.main) {
  const [mode, file, ...extra] = process.argv.slice(2);
  assert(!extra.length && (mode === 'check' || (mode === 'sync' && file)), 'Use check [export] or sync <export>');
  verifyExport(root, file && readFileSync(path.resolve(file)), mode === 'sync');
  console.log('Verified seven workflows and their tool reference.');
}
