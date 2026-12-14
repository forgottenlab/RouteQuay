import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync, gzipSync } from 'node:zlib';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AdoptionError } from '../src/xray-adoption.ts';
import { decodeTarGz, encodeTarGz, importMigration, inspectMigration, packMigration } from '../src/migrate.ts';

const uuid = '00000000-0000-4000-8000-000000000001';
const share = `vless://${uuid}@203.0.113.10:8443?encryption=none#fixture`;
const pem = ['-----BEGIN OPENSSH PRIVATE KEY-----', 'not-real-test-key', '-----END OPENSSH PRIVATE KEY-----'].join('\n');
const journalMarker = 'journal-marker-value';
const installMarker = 'install-journal-marker';

function state(nodeId = 'example-node', hash = 'ab'): string {
  return `${JSON.stringify({
    schemaVersion: 'vpncp-adoption-v1', nodeId,
    target: { alias: nodeId, host: 'vpn.example.invalid', port: 22, user: 'example-user' },
    hash: hash.repeat(32),
    probe: { clientId: uuid }
  })}\n`;
}

function operatorConfig(): string {
  return `${JSON.stringify({
    schemaVersion: 'routequay-operator-config-v1',
    dataDir: '~/.routequay',
    allowCidrs: [],
    nodes: [{ id: 'example-node', sshAlias: 'example-node', host: 'vpn.example.invalid', user: 'example-user', port: 22, authMethod: 'ssh-config' }]
  })}\n`;
}

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'routequay-migrate-'));
  const source = join(root, 'source');
  const dest = join(root, 'dest');
  mkdirSync(source);
  mkdirSync(dest);
  return { root, source, dest, config: join(root, 'config.json'), ssh: join(root, 'secret-ssh-home'), home: join(root, 'home') };
}

function seed(source: string): void {
  const node = join(source, 'local', 'private', 'cli-nodes', 'example-node');
  const install = join(source, 'local', 'private', 'cli-install', 'example-node');
  mkdirSync(node, { recursive: true });
  mkdirSync(install, { recursive: true });
  writeFileSync(join(node, 'state.local.json'), state());
  writeFileSync(join(node, 'clients.local.json'), `${JSON.stringify({
    schemaVersion: 'routequay-client-metadata-v1', nodeId: 'example-node',
    clients: [{ ref: 'inbound-1-client-1', ownerLabel: 'self' }]
  })}\n`);
  writeFileSync(join(node, 'groups.local.json'), `${JSON.stringify({
    schemaVersion: 'routequay-client-groups-v1', nodeId: 'example-node',
    groups: [{ name: 'self', members: ['inbound-1-client-1'] }]
  })}\n`);
  writeFileSync(join(node, 'inbound-1-client-1.vless.txt'), `${share}\n`);
  writeFileSync(join(node, `${'ab'.repeat(32)}.snapshot.local.json`), state());
  writeFileSync(join(node, 'hysteria2-certificate.sha256'), `${'cd'.repeat(32)}\n`);
  writeFileSync(join(node, 'client-change.local.json'), `{"marker":"${journalMarker}"}\n`);
  writeFileSync(join(node, 'operation.lock'), 'lock\n');
  writeFileSync(join(install, 'operation.local.json'), `{"marker":"${installMarker}"}\n`);
  writeFileSync(join(node, 'notes.txt'), 'unlisted-marker\n');
}

function assertQuiet(text: string): void {
  assert.equal(text.includes(uuid), false);
  assert.equal(text.includes(share), false);
  assert.equal(text.includes('vless://'), false);
  assert.equal(text.includes('not-real-test-key'), false);
  assert.equal(text.includes('BEGIN '), false);
  assert.equal(text.includes(journalMarker), false);
  assert.equal(text.includes(installMarker), false);
  assert.equal(text.includes('secret-ssh-home'), false);
  assert.equal(text.includes('unlisted-marker'), false);
  const parsed = JSON.parse(text);
  assert.equal(parsed.rawSecretValuesEmitted, false);
  assert.equal(parsed.remoteContact, false);
}

function mode(path: string): number {
  return statSync(path).mode & 0o777;
}

test('pack, inspect, and import move allowlisted state without secret output or ssh files', () => {
  const box = workspace();
  writeFileSync(box.config, operatorConfig());
  seed(box.source);
  mkdirSync(box.ssh, { recursive: true });
  writeFileSync(join(box.ssh, 'fixture-key'), pem, { mode: 0o600 });
  const packed = packMigration({ dataRoot: box.source, operatorConfigPath: box.config });
  const packedText = JSON.stringify(packed);
  assertQuiet(packedText);
  assert.equal(packed.status, 'packed');
  assert.equal(packed.includesOperatorConfig, true);
  assert.equal(packed.includesSshClientFiles, false);
  assert.equal(packed.sshClientFiles, 'omitted');
  assert.deepEqual(packed.nodes, ['example-node']);
  assert.equal(packed.archive, join(box.source, 'local', 'private', 'migrate', 'routequay-state.tar.gz'));
  const paths = packed.members.map(member => member.path);
  for (const path of ['config.json', 'local/private/cli-nodes/example-node/state.local.json',
    'local/private/cli-nodes/example-node/clients.local.json', 'local/private/cli-nodes/example-node/groups.local.json',
    'local/private/cli-nodes/example-node/inbound-1-client-1.vless.txt',
    'local/private/cli-nodes/example-node/hysteria2-certificate.sha256']) {
    assert.equal(paths.includes(path), true, path);
  }
  assert.equal(paths.some(path => path.endsWith('.snapshot.local.json')), true);
  assert.equal(paths.some(path => path.includes('client-change') || path.includes('cli-install') || path.includes('ssh-client')), false);
  assert.equal(packed.omitted?.some(item => item.path.endsWith('client-change.local.json') && item.reason === 'in-progress-journal'), true);
  assert.equal(packed.omitted?.some(item => item.path.endsWith('operation.local.json') && item.reason === 'in-progress-journal'), true);
  assert.equal(packed.omittedUnlisted, 1);
  assert.equal(existsSync(join(box.source, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), true);
  const raw = gunzipSync(readFileSync(packed.archive!));
  assert.equal(raw.includes(journalMarker), false);
  assert.equal(raw.includes(installMarker), false);
  assert.equal(raw.includes('not-real-test-key'), false);
  if (process.platform !== 'win32') {
    assert.equal(mode(packed.archive!), 0o600);
    assert.equal(mode(join(box.source, 'local', 'private', 'migrate')), 0o700);
  }
  const inspected = inspectMigration(packed.archive!);
  assertQuiet(JSON.stringify(inspected));
  assert.equal(inspected.status, 'inspected');
  assert.equal(inspected.members.some(member => member.kind === 'client-export' && member.path.endsWith('.vless.txt')), true);
  const planned = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: join(box.home, '.ssh'), apply: false
  });
  assert.equal(planned.status, 'planned');
  assert.equal(planned.changed, false);
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), false);
  const imported = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: join(box.home, '.ssh'), apply: true
  });
  assert.equal(imported.status, 'imported');
  assert.equal(imported.changed, true);
  assert.equal(imported.sshClientFiles, 'omitted');
  assert.equal(readFileSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json'), 'utf8'), state());
  assert.equal(readFileSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'inbound-1-client-1.vless.txt'), 'utf8'), `${share}\n`);
  assert.equal(readFileSync(box.config, 'utf8'), operatorConfig());
  assert.equal(existsSync(join(box.dest, 'config.json')), false);
  assert.equal(existsSync(join(box.home, '.ssh')), false);
  assertQuiet(JSON.stringify(imported));
  if (process.platform !== 'win32') {
    assert.equal(mode(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), 0o600);
    assert.equal(mode(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node')), 0o700);
    assert.equal(mode(join(box.dest, 'local', 'private')), 0o700);
  }
  const again = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: join(box.home, '.ssh'), apply: true
  });
  assert.equal(again.status, 'unchanged');
  assert.equal(again.changed, false);
});

test('a different node state blocks the whole import until replace', () => {
  const box = workspace();
  writeFileSync(box.config, operatorConfig());
  seed(box.source);
  const packed = packMigration({ dataRoot: box.source, operatorConfigPath: box.config, outputPath: join(box.root, 'state.tar.gz') });
  const node = join(box.dest, 'local', 'private', 'cli-nodes', 'example-node');
  mkdirSync(node, { recursive: true });
  const kept = state('example-node', 'cd');
  writeFileSync(join(node, 'state.local.json'), kept);
  const planned = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: box.ssh, apply: false
  });
  assert.equal(planned.status, 'planned');
  assert.equal(planned.conflicts.includes('local/private/cli-nodes/example-node/state.local.json'), true);
  assert.deepEqual(planned.nodeStateConflicts, ['example-node']);
  assert.equal(planned.members.find(member => member.kind === 'node-state')?.action, 'conflict');
  const refused = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: box.ssh, apply: true
  });
  assert.equal(refused.status, 'refused');
  assert.equal(refused.code, 'MIGRATE_REPLACE_REQUIRED');
  assert.equal(refused.changed, false);
  assert.equal(readFileSync(join(node, 'state.local.json'), 'utf8'), kept);
  assert.equal(existsSync(join(node, 'inbound-1-client-1.vless.txt')), false);
  const replaced = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: box.ssh, apply: true, replace: true
  });
  assert.equal(replaced.status, 'imported');
  assert.equal(replaced.conflicts.length, 0);
  assert.equal(readFileSync(join(node, 'state.local.json'), 'utf8'), state());
  assert.equal(existsSync(join(node, 'inbound-1-client-1.vless.txt')), true);
});

test('ssh files are packed and imported only with the explicit option', () => {
  const box = workspace();
  writeFileSync(box.config, operatorConfig());
  seed(box.source);
  mkdirSync(box.ssh, { recursive: true });
  const key = join(box.ssh, 'fixture-key');
  writeFileSync(key, pem, { mode: 0o600 });
  const configFile = join(box.ssh, 'fixture-ssh-config');
  writeFileSync(configFile, 'Host example-node\n  HostName vpn.example.invalid\n');
  assert.throws(() => packMigration({
    dataRoot: box.source, operatorConfigPath: box.config, includeSsh: true, outputPath: join(box.root, 'missing.tar.gz')
  }), (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_SSH_FILE_REQUIRED');
  const packed = packMigration({
    dataRoot: box.source, operatorConfigPath: box.config, includeSsh: true, sshFiles: [key, configFile], outputPath: join(box.root, 'with-ssh.tar.gz')
  });
  const text = JSON.stringify(inspectMigration(packed.archive!));
  assertQuiet(text);
  assert.equal(text.includes('ssh-client/fixture-key'), true);
  assert.equal(text.includes('secret-ssh-home'), false);
  const inspected = inspectMigration(packed.archive!);
  assert.equal(inspected.sshClientFiles, 'included');
  assert.equal(inspected.members.find(member => member.path === 'ssh-client/fixture-key')?.containsPrivateKey, true);
  assert.equal(inspected.members.find(member => member.path === 'ssh-client/fixture-ssh-config')?.role, 'ssh-config');
  const sshDir = join(box.home, '.ssh');
  const skipped = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: sshDir, apply: true
  });
  assert.equal(skipped.sshClientFiles, 'skipped');
  assert.equal(existsSync(sshDir), false);
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), true);
  const imported = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: sshDir, includeSsh: true, apply: true
  });
  assert.equal(imported.sshClientFiles, 'imported');
  assert.equal(readFileSync(join(sshDir, 'fixture-key'), 'utf8'), pem);
  assert.equal(JSON.stringify(imported).includes('not-real-test-key'), false);
  if (process.platform !== 'win32') {
    assert.equal(mode(join(sshDir, 'fixture-key')), 0o600);
    assert.equal(mode(sshDir), 0o700);
  }
});

test('path traversal, links, and unexpected members are rejected before any write', () => {
  const box = workspace();
  const outside = join(box.root, 'escape.txt');
  const hostile = join(box.root, 'hostile.tar.gz');
  writeFileSync(hostile, encodeTarGz([
    { path: 'routequay-migrate.json', body: Buffer.from('{}\n') },
    { path: '../escape.txt', body: Buffer.from('nope') }
  ]));
  assert.throws(() => importMigration({
    archivePath: hostile, dataRoot: box.dest, operatorConfigPath: box.config, sshDirectory: box.ssh, apply: true, replace: true
  }), (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_PATH_UNSAFE');
  assert.equal(existsSync(outside), false);
  assert.equal(existsSync(join(box.dest, 'local')), false);
  writeFileSync(box.config, operatorConfig());
  seed(box.source);
  const packed = packMigration({ dataRoot: box.source, operatorConfigPath: box.config, outputPath: join(box.root, 'good.tar.gz') });
  const files = decodeTarGz(readFileSync(packed.archive!));
  files.push({ path: 'local/private/cli-nodes/example-node/notes.txt', body: Buffer.from('extra') });
  const extra = join(box.root, 'extra.tar.gz');
  writeFileSync(extra, encodeTarGz(files));
  assert.throws(() => inspectMigration(extra), (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_MEMBER_UNEXPECTED');
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'notes.txt')), false);
  const raw = gunzipSync(readFileSync(packed.archive!));
  const size = Number.parseInt(raw.subarray(124, 136).toString('utf8').replace(/\0.*/, ''), 8);
  const next = 512 + size + (512 - (size % 512)) % 512;
  raw[next + 156] = 50;
  for (let index = 148; index < 156; index += 1) raw[next + index] = 32;
  let sum = 0;
  for (let index = 0; index < 512; index += 1) sum += raw[next + index]!;
  raw.write(sum.toString(8).padStart(6, '0'), next + 148, 6, 'utf8');
  raw[next + 154] = 0;
  raw[next + 155] = 32;
  const linked = join(box.root, 'link.tar.gz');
  writeFileSync(linked, gzipSync(raw));
  assert.throws(() => inspectMigration(linked), (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_PATH_UNSAFE');
  writeFileSync(join(box.root, 'zip.bin'), Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  assert.throws(() => inspectMigration(join(box.root, 'zip.bin')), (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_ARCHIVE_INVALID');
});

test('imported ssh paths point at the destination only when those files are imported', () => {
  const box = workspace();
  const oldDir = join(box.root, 'old-profile-marker');
  mkdirSync(oldDir, { recursive: true });
  const stored = `${JSON.stringify({
    schemaVersion: 'routequay-operator-config-v1',
    dataDir: '~/.routequay',
    ssh: { configPath: join(oldDir, 'fixture-ssh-config'), knownHostsPath: join(oldDir, 'fixture-known-hosts') },
    nodes: [
      { id: 'example-node', sshAlias: 'example-node', host: 'vpn.example.invalid', user: 'example-user', port: 22,
        identityFile: join(oldDir, 'fixture-key'), authMethod: 'ssh-key' },
      { id: 'other-node', identityFile: join(oldDir, 'unpacked-key'), authMethod: 'ssh-key' }
    ]
  })}\n`;
  writeFileSync(box.config, stored);
  seed(box.source);
  const sshConfig = [
    'Host example-node',
    '  HostName vpn.example.invalid',
    '  IdentityFile /old-profile-marker/fixture-key',
    '  IdentityFile "C:/old-profile-marker/fixture-key"',
    '  IdentityFile ~/old-profile-marker/fixture-key',
    '  IdentityFile unpacked-key',
    '  UserKnownHostsFile /old-profile-marker/fixture-known-hosts',
    '  CertificateFile /old-profile-marker/fixture-cert',
    '  Include /old-profile-marker/fixture-ssh-config',
    '# IdentityFile /old-profile-marker/fixture-key'
  ].join('\n') + '\n';
  const knownHosts = 'vpn.example.invalid ssh-ed25519 AAAA-fixture\n';
  const cert = 'fixture-cert-marker\n';
  writeFileSync(join(oldDir, 'fixture-key'), pem, { mode: 0o600 });
  writeFileSync(join(oldDir, 'fixture-ssh-config'), sshConfig);
  writeFileSync(join(oldDir, 'fixture-known-hosts'), knownHosts);
  writeFileSync(join(oldDir, 'fixture-cert'), cert);
  const packed = packMigration({
    dataRoot: box.source, operatorConfigPath: box.config, includeSsh: true,
    sshFiles: ['fixture-key', 'fixture-ssh-config', 'fixture-known-hosts', 'fixture-cert'].map(name => join(oldDir, name)),
    outputPath: join(box.root, 'with-paths.tar.gz')
  });
  const sshDir = join(box.home, '.ssh');
  const kept = join(box.root, 'kept-config.json');
  const plain = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: kept, sshDirectory: sshDir, apply: true
  });
  assert.equal(plain.sshReferencesRewritten, 0);
  assert.equal(plain.sshClientFiles, 'skipped');
  assert.equal(readFileSync(kept, 'utf8'), stored);
  assert.equal(existsSync(sshDir), false);
  const plannedRoot = join(box.root, 'planned');
  mkdirSync(plannedRoot);
  const plannedConfig = join(box.root, 'planned-config.json');
  const planned = importMigration({
    archivePath: packed.archive!, dataRoot: plannedRoot, operatorConfigPath: plannedConfig, sshDirectory: sshDir,
    includeSsh: true, apply: false
  });
  assert.equal(planned.status, 'planned');
  assert.equal(planned.sshReferencesRewritten, 8);
  assert.equal(existsSync(plannedConfig), false);
  assert.equal(existsSync(sshDir), false);
  const blockedRoot = join(box.root, 'blocked');
  const blockedNode = join(blockedRoot, 'local', 'private', 'cli-nodes', 'example-node');
  mkdirSync(blockedNode, { recursive: true });
  writeFileSync(join(blockedNode, 'state.local.json'), state('example-node', 'cd'));
  const blockedConfig = join(box.root, 'blocked-config.json');
  const blocked = importMigration({
    archivePath: packed.archive!, dataRoot: blockedRoot, operatorConfigPath: blockedConfig, sshDirectory: sshDir,
    includeSsh: true, apply: true
  });
  assert.equal(blocked.status, 'refused');
  assert.equal(blocked.code, 'MIGRATE_REPLACE_REQUIRED');
  assert.equal(existsSync(blockedConfig), false);
  assert.equal(existsSync(join(sshDir, 'fixture-key')), false);
  const created = join(box.root, 'created-config.json');
  const imported = importMigration({
    archivePath: packed.archive!, dataRoot: plannedRoot, operatorConfigPath: created, sshDirectory: sshDir,
    includeSsh: true, apply: true
  });
  assert.equal(imported.status, 'imported');
  assert.equal(imported.sshReferencesRewritten, 8);
  assert.equal(imported.sshClientFiles, 'imported');
  const quiet = JSON.stringify(imported);
  assert.equal(quiet.includes('old-profile-marker'), false);
  assert.equal(quiet.includes('not-real-test-key'), false);
  assert.equal(quiet.includes('AAAA-fixture'), false);
  assert.equal(quiet.includes('fixture-cert-marker'), false);
  assert.equal(imported.rawSecretValuesEmitted, false);
  assert.equal(imported.remoteContact, false);
  const config = JSON.parse(readFileSync(created, 'utf8')) as {
    dataDir: string; ssh: { configPath: string; knownHostsPath: string };
    nodes: { identityFile: string; host?: string }[];
  };
  assert.equal(config.dataDir, '~/.routequay');
  assert.equal(config.nodes[0]?.host, 'vpn.example.invalid');
  assert.equal(config.ssh.configPath, join(sshDir, 'fixture-ssh-config'));
  assert.equal(config.ssh.knownHostsPath, join(sshDir, 'fixture-known-hosts'));
  assert.equal(config.nodes[0]?.identityFile, join(sshDir, 'fixture-key'));
  assert.equal(config.nodes[1]?.identityFile, join(oldDir, 'unpacked-key'));
  assert.equal(readFileSync(join(sshDir, 'fixture-key'), 'utf8'), pem);
  assert.equal(readFileSync(join(sshDir, 'fixture-known-hosts'), 'utf8'), knownHosts);
  assert.equal(readFileSync(join(sshDir, 'fixture-cert'), 'utf8'), cert);
  const rewritten = readFileSync(join(sshDir, 'fixture-ssh-config'), 'utf8');
  assert.equal(rewritten.includes('Host example-node'), true);
  assert.equal(rewritten.includes('IdentityFile unpacked-key'), true);
  assert.equal(rewritten.includes('Include /old-profile-marker/fixture-ssh-config'), true);
  assert.equal(rewritten.includes('# IdentityFile /old-profile-marker/fixture-key'), true);
  for (const line of rewritten.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('Include ')) continue;
    assert.equal(line.includes('old-profile-marker'), false, line);
  }
  assert.equal(rewritten.includes(`IdentityFile ${join(sshDir, 'fixture-key')}`), true);
  assert.equal(rewritten.includes(`UserKnownHostsFile ${join(sshDir, 'fixture-known-hosts')}`), true);
  assert.equal(rewritten.includes(`CertificateFile ${join(sshDir, 'fixture-cert')}`), true);
  const createdText = readFileSync(created, 'utf8');
  const again = importMigration({
    archivePath: packed.archive!, dataRoot: plannedRoot, operatorConfigPath: created, sshDirectory: sshDir,
    includeSsh: true, apply: true
  });
  assert.equal(again.status, 'unchanged');
  assert.equal(again.changed, false);
  assert.equal(readFileSync(created, 'utf8'), createdText);
  assert.equal(readFileSync(join(sshDir, 'fixture-ssh-config'), 'utf8'), rewritten);
});

test('a symlink in the source is refused and an empty root writes no archive', () => {
  const box = workspace();
  writeFileSync(box.config, operatorConfig());
  const node = join(box.source, 'local', 'private', 'cli-nodes', 'example-node');
  mkdirSync(node, { recursive: true });
  writeFileSync(join(box.root, 'elsewhere.json'), state());
  let linked = false;
  try {
    symlinkSync(join(box.root, 'elsewhere.json'), join(node, 'state.local.json'));
    linked = true;
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (code !== 'EPERM' && code !== 'EACCES') throw error;
  }
  if (linked) {
    assert.throws(() => packMigration({ dataRoot: box.source, operatorConfigPath: box.config }),
      (error: unknown) => error instanceof AdoptionError && error.code === 'PRIVATE_PATH_UNSAFE');
    assert.equal(existsSync(join(box.source, 'local', 'private', 'migrate', 'routequay-state.tar.gz')), false);
  }
  const empty = join(box.root, 'empty');
  mkdirSync(empty);
  assert.throws(() => packMigration({ dataRoot: empty, operatorConfigPath: join(box.root, 'missing-config.json') }),
    (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_SOURCE_EMPTY');
  const exportOnly = join(box.root, 'export-only');
  mkdirSync(join(exportOnly, 'local', 'private', 'cli-nodes', 'example-node'), { recursive: true });
  writeFileSync(join(exportOnly, 'local', 'private', 'cli-nodes', 'example-node', 'inbound-1-client-1.vless.txt'), `${share}\n`);
  assert.throws(() => packMigration({ dataRoot: exportOnly, operatorConfigPath: join(box.root, 'missing-config.json') }),
    (error: unknown) => error instanceof AdoptionError && error.code === 'MIGRATE_MEMBER_INVALID');
});

test('import creates a missing operator config without leaving it in the data root', () => {
  const box = workspace();
  writeFileSync(box.config, operatorConfig());
  seed(box.source);
  const packed = packMigration({ dataRoot: box.source, operatorConfigPath: box.config, outputPath: join(box.root, 'carry.tar.gz') });
  const created = join(box.home, '.routequay', 'config.json');
  const imported = importMigration({
    archivePath: packed.archive!, dataRoot: box.dest, operatorConfigPath: created, sshDirectory: box.ssh, apply: true
  });
  assert.equal(imported.status, 'imported');
  assert.equal(readFileSync(created, 'utf8'), operatorConfig());
  assert.equal(existsSync(join(box.dest, 'config.json')), false);
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), true);
  if (process.platform !== 'win32') assert.equal(mode(created), 0o600);
});

test('migration source does not open a remote transport', () => {
  const source = readFileSync(new URL('../src/migrate.ts', import.meta.url), 'utf8');
  assert.equal(source.includes('createOpenSshTransport'), false);
  assert.equal(source.includes('node:child_process'), false);
  assert.equal(source.includes('spawn'), false);
});
