import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, linkSync, mkdirSync, mkdtempDisposableSync, readFileSync,
  symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { build, checkPlugin } from '../scripts/gemini.mjs';
import { checkSkills, root, skills, verifyExport } from '../scripts/skills.mjs';

const { files, version } = checkPlugin();
const reviewed = checkSkills(files);

function fixture() {
  const copy = mkdtempDisposableSync(path.join(tmpdir(), 'gemini-'));
  for (const [name, bytes] of files) {
    const target = path.join(copy.path, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  return copy;
}

test('checks each connection guide disclosure independently', () => {
  using copy = fixture();
  const file = path.join(copy.path, 'README.md');
  const guide = readFileSync(file, 'utf8');
  checkPlugin(copy.path);

  for (const term of [
    'Plus', 'Premium', 'Connections', 'read-only',
    'https://wealthagent.ca/privacy-policy/', 'https://wealthagent.ca/en-ca/contact/',
  ]) {
    writeFileSync(file, guide.replaceAll(term, 'omitted'));
    assert.throws(() => checkPlugin(copy.path), /Missing access or installation information/, term);
  }
});

test('both clients discover the same seven workflows and one tool reference', () => {
  using copy = fixture();
  assert.equal(skills.filter(name => name.endsWith('/SKILL.md')).length, 7);
  assert.equal(skills.length, 8);
  for (const name of skills.filter(name => name.endsWith('/SKILL.md'))) {
    const skill = path.basename(path.dirname(name));
    assert(files.get(name).toString().startsWith('---\nname: ' + skill + '\n'));
  }
  const file = path.join(copy.path, skills[0]);
  appendFileSync(file, 'changed');
  assert.throws(() => checkPlugin(copy.path), /differ/);
  assert.throws(() => verifyExport(copy.path, Buffer.from('{}'), true), /Unreviewed/);
  verifyExport(copy.path, reviewed, true);
  verifyExport(copy.path, reviewed);
  assert.deepEqual(readFileSync(file), files.get(skills[0]));
});

test('refuses extra servers, local execution, unexpected authorization settings and changed endpoints', () => {
  using copy = fixture();
  for (const name of ['mcp_config.json', 'gemini-extension.json']) {
    const file = path.join(copy.path, name);
    const config = JSON.parse(files.get(name));
    const server = config.mcpServers.wealthagent;
    for (const change of [{ type: 'sse' }, { url: 'https://example.invalid' }, { command: 'example' },
      { oauth: {} }, { headers: {} }, { trust: true }, { httpUrl: server.url + '/mcp' }]) {
      config.mcpServers.wealthagent = { ...server, ...change };
      writeFileSync(file, JSON.stringify(config));
      assert.throws(() => checkPlugin(copy.path), /configuration|credentials/);
    }
    config.mcpServers = { wealthagent: server, other: server };
    writeFileSync(file, JSON.stringify(config));
    assert.throws(() => checkPlugin(copy.path), /configuration|credentials/);
    writeFileSync(file, files.get(name));
  }
});

test('only the reviewed public CLI identity, loopback callback and read/refresh scopes are packaged', () => {
  using copy = fixture();
  const file = path.join(copy.path, 'gemini-extension.json');
  const extension = JSON.parse(files.get('gemini-extension.json'));
  const server = extension.mcpServers.wealthagent;
  const original = server.oauth;
  for (const change of [{ clientId: 'other' }, { clientSecret: 'example' }, { enabled: false },
    { redirectUri: 'https://example.invalid/callback' }, { scopes: ['wealthagent:write'] },
    { registrationUrl: 'https://example.invalid' }]) {
    server.oauth = { ...original, ...change };
    writeFileSync(file, JSON.stringify(extension));
    assert.throws(() => checkPlugin(copy.path), /configuration|credentials/);
  }
  delete server.oauth;
  writeFileSync(file, JSON.stringify(extension));
  assert.throws(() => checkPlugin(copy.path), /configuration/);
});

test('matching descriptions must disclose current read-only access within 160 characters', () => {
  using copy = fixture();
  function setDescription(description) {
    for (const name of ['gemini-extension.json', 'plugin.json']) {
      const manifest = JSON.parse(files.get(name));
      writeFileSync(path.join(copy.path, name), JSON.stringify({ ...manifest, description }));
    }
  }

  const limit = 'Read-only access to saved plans. '.padEnd(159, 'x') + '.';
  setDescription(limit);
  checkPlugin(copy.path);
  for (const description of [limit + '.', 'Edit plans', 'Read-only preview', 'Read-only access unavailable']) {
    setDescription(description);
    assert.throws(() => checkPlugin(copy.path), /Missing access disclosure/);
  }
});

test('rejects invalid versions, unexpected components and mismatched manifests', () => {
  using copy = fixture();
  for (const name of ['gemini-extension.json', 'plugin.json']) {
    const file = path.join(copy.path, name);
    const original = JSON.parse(files.get(name));
    for (const change of [{ name: 'other' }, { hooks: [] }, { version: '../1' }, { version: '1.0.1' },
      { description: 'Edit plans' }, { author: {} }, { migratedTo: 'https://example.invalid' }]) {
      writeFileSync(file, JSON.stringify({ ...original, ...change }));
      assert.throws(() => checkPlugin(copy.path));
    }
    writeFileSync(file, '{');
    assert.throws(() => checkPlugin(copy.path), SyntaxError);
    writeFileSync(file, files.get(name));
  }
});

test('blocks unknown files, linked skills and missing components', () => {
  using copy = fixture();
  using other = fixture();
  for (const name of ['.env', 'hooks.json', 'skills/extra.md', 'assets/extra.zip']) {
    const file = path.join(copy.path, name);
    writeFileSync(file, 'extra');
    assert.throws(() => checkPlugin(copy.path), /Unexpected file/);
    unlinkSync(file);
  }
  const file = path.join(copy.path, skills[0]);
  unlinkSync(file);
  assert.throws(() => checkPlugin(copy.path), /Missing plugin/);
  for (const link of [linkSync, symlinkSync]) {
    link(path.join(other.path, skills[0]), file);
    assert.throws(() => verifyExport(copy.path, reviewed, true), /regular file/);
    unlinkSync(file);
  }
});

test('checks disclosures, public links and credentials', () => {
  using copy = fixture();
  const file = path.join(copy.path, 'README.md');
  const original = files.get('README.md').toString();
  for (const extra of ['Bearer example', 'client_secret: example', 'task verify', '[More](https://example.invalid)']) {
    writeFileSync(file, original + extra);
    assert.throws(() => checkPlugin(copy.path));
  }
  writeFileSync(file, original.replace('residents of Canada', ''));
  assert.throws(() => checkPlugin(copy.path), /Missing access/);
});

test('reproduces an installable archive with only the two manifests, connection, assets and skills', () => {
  using output = mkdtempDisposableSync(path.join(tmpdir(), 'gemini-zip-'));
  using copy = fixture();
  const archive = build(root, output.path);
  const bytes = readFileSync(archive);
  assert.equal(path.basename(archive), 'wealthagent-gemini-' + version + '.zip');
  assert.deepEqual(readFileSync(build(copy.path, output.path)), bytes);

  const previous = process.cwd();
  try {
    process.chdir(output.path);
    const relative = build(copy.path, 'dist');
    assert.equal(path.resolve(relative), path.resolve('dist', path.basename(archive)));
    assert.deepEqual(readFileSync(relative), bytes);
  } finally {
    process.chdir(previous);
  }

  const names = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(names, ['README.md', 'assets/wealthagent-icon.png', 'gemini-extension.json',
    'mcp_config.json', 'plugin.json', ...skills]);
  writeFileSync(path.join(copy.path, 'plugin.json'), '{}');
  assert.throws(() => build(copy.path, output.path));
  assert.deepEqual(readFileSync(archive), bytes);
});
