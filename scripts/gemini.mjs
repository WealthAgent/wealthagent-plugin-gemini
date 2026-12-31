import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempDisposableSync, readFileSync, renameSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkSkills, readFiles, root, sha256, skills } from './skills.mjs';

const icon = 'assets/wealthagent-icon.png';
const inventory = ['gemini-extension.json', 'plugin.json', 'mcp_config.json', 'README.md', icon, ...skills].sort();
const source = ['.github/workflows/validate.yml', '.gitignore', '.node-version', 'LICENSE', 'Taskfile.yml',
  'scripts/gemini.mjs', 'scripts/skills.mjs', 'tests/gemini.test.mjs', 'tests/skills-sync.test.mjs'];
const url = 'https://mcp.wealthagent.ca';
const oauth = {
  enabled: true, clientId: 'OrbjZeC8EiydLfOu', redirectUri: 'http://127.0.0.1:53721/oauth/callback',
  scopes: ['wealthagent:read', 'offline_access'],
};
const secret = /-----BEGIN .*PRIVATE KEY-----|\bBearer\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\b(?:client[_-]?(?:id|secret)|password|api_key|access_token|refresh_token)["']?\s*[:=]\s*\S+/i;

export function checkPlugin(directory = root) {
  const tree = readFiles(directory, directory === root ? [...source, ...inventory] : inventory);
  const files = new Map();
  for (const name of inventory) {
    const bytes = tree.get(name);
    assert(bytes?.length, 'Missing plugin file: ' + name);
    files.set(name, bytes);
    if (name === icon) continue;
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Only the production public ID in the CLI manifest may pass the raw credential scan.
    const scanned = name === 'gemini-extension.json'
      ? text.replace(/"clientId"\s*:\s*"([^"]*)"/, (field, id) => id === oauth.clientId ? '' : field)
      : text;
    assert(!secret.test(scanned), 'Possible credentials in ' + name);
  }
  assert.equal(sha256(files.get(icon)), '7adbe267ce7f08a03bdb1b0d6d60029d9071ab0f4bfddb8e80a8bb3ac5893a35', 'Unexpected icon');
  checkSkills(files);

  const extension = JSON.parse(files.get('gemini-extension.json'));
  const { version, description } = extension;
  assert(typeof version === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version), 'Invalid version');
  assert(typeof description === 'string' && description.length <= 160 && /read-only/i.test(description)
    && !/preview|unavailable/i.test(description), 'Missing access disclosure');
  assert.deepEqual(extension, {
    name: 'wealthagent', version, description, mcpServers: { wealthagent: { type: 'http', url, oauth } },
  }, 'Unexpected Gemini CLI configuration');
  assert.deepEqual(JSON.parse(files.get('mcp_config.json')), {
    mcpServers: { wealthagent: { url } },
  }, 'Unexpected Antigravity configuration');

  const { suggestedPrompts, keywords, ...manifest } = JSON.parse(files.get('plugin.json'));
  assert.deepEqual(manifest, {
    $schema: 'https://antigravity.google/schemas/v1/plugin.json',
    name: 'wealthagent', displayName: 'WealthAgent', version, description, logo: icon,
    author: { name: 'WealthAgent Inc.', url: 'https://wealthagent.ca/en-ca/' },
    homepage: 'https://wealthagent.ca/en-ca/', repository: 'https://github.com/WealthAgent/wealthagent-plugin-gemini',
    license: 'Proprietary',
  }, 'Unexpected plugin metadata');
  for (const values of [suggestedPrompts, keywords]) {
    assert(Array.isArray(values) && values.length && values.every(s => typeof s === 'string' && s.trim()));
  }
  assert(suggestedPrompts.length <= 3);

  const guide = files.get('README.md').toString().replace(/\s+/g, ' ');
  assert(!/\b(?:developer\s+tool\w*|publisher|reviewer|submission|task\s+verify|sha-?256)\b|file:\/\/|\/(?:Users|home|private|tmp)\//i.test(guide),
    'Check public guide content');
  assert(!/preview|currently unavailable/i.test(guide), 'Outdated access information');
  assert([url, 'Plus', 'Premium', 'residents of Canada who have', 'Connections', 'read-only',
    '/mcp auth wealthagent', '/plugin', 'Sign in', 'https://policies.google.com/privacy', 'https://wealthagent.ca/en-ca/contact/',
    'https://wealthagent.ca/privacy-policy/', 'https://wealthagent.ca/terms-of-service/',
    'gemini extensions install ' + manifest.repository, 'agy plugin install ' + manifest.repository]
    .every(value => guide.includes(value)), 'Missing access or installation information');
  const allowed = new Set([url, manifest.repository, manifest.homepage, 'https://policies.google.com/privacy',
    'https://wealthagent.ca/en-ca/contact/', 'https://wealthagent.ca/privacy-policy/', 'https://wealthagent.ca/terms-of-service/']);
  for (const [, href] of guide.matchAll(/\]\(([^)]+)\)/g)) {
    assert(allowed.has(href) || files.has(href), 'Unexpected guide link');
  }
  return { version, files };
}

export function build(directory = root, output = path.resolve(import.meta.dirname, '../artifacts')) {
  const { version, files } = checkPlugin(directory);
  mkdirSync(output, { recursive: true });
  using staging = mkdtempDisposableSync(path.join(output, 'gemini-'));
  const cwd = staging.path;
  const timestamp = new Date('2000-01-01T00:00:00Z');
  for (const [name, bytes] of files) {
    const file = path.join(cwd, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes);
    chmodSync(file, 0o644);
    utimesSync(file, timestamp, timestamp);
  }
  // Store files in sorted order without machine-specific extras or compression differences.
  const env = { PATH: process.env.PATH, TZ: 'UTC', LC_ALL: 'C' };
  // zip and unzip run inside staging, even when the caller supplied a relative output path.
  const archive = path.resolve(cwd, 'plugin.zip');
  execFileSync('zip', ['-0Xq', archive, ...inventory], { cwd, env });
  const unzip = (...args) => execFileSync('unzip', args, { cwd, env });
  assert.deepEqual(unzip('-Z1', archive).toString().trim().split('\n'), inventory);
  for (const [name, bytes] of files) {
    assert(unzip('-p', archive, name).equals(bytes), 'Archive mismatch: ' + name);
  }
  const destination = path.join(output, 'wealthagent-gemini-' + version + '.zip');
  renameSync(archive, destination);
  return destination;
}

if (import.meta.main) {
  const [mode, ...extra] = process.argv.slice(2);
  assert(!extra.length && ['check', 'package'].includes(mode), 'Use check or package');
  if (mode === 'package') {
    const archive = build();
    console.log('Verified archive:', archive);
    console.log('SHA-256:', sha256(readFileSync(archive)));
  } else {
    const { version, files } = checkPlugin();
    console.log('Validated WealthAgent for Gemini', version, 'with', files.size, 'files.');
  }
}
