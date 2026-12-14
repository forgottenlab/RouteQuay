import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { help, main } from '../src/vpncp.ts';

const uuid = '00000000-0000-4000-8000-000000000001';
const share = `vless://${uuid}@203.0.113.10:8443?encryption=none#fixture`;
const pem = ['-----BEGIN OPENSSH PRIVATE KEY-----', 'not-real-test-key', '-----END OPENSSH PRIVATE KEY-----'].join('\n');

function capture(env: NodeJS.ProcessEnv, args: string[]): Promise<{ code: number; logs: string[] }> {
  const logs: string[] = [];
  const original = console.log;
  console.log = (line?: unknown) => { logs.push(String(line)); };
  return main(args, env).then(code => ({ code, logs })).finally(() => { console.log = original; });
}

function state(): string {
  return `${JSON.stringify({
    schemaVersion: 'vpncp-adoption-v1', nodeId: 'example-node',
    target: { alias: 'example-node', host: 'vpn.example.invalid', port: 22, user: 'example-user' },
    hash: 'ab'.repeat(32), probe: { clientId: uuid }
  })}\n`;
}

function seed(root: string): { source: string; dest: string; config: string; home: string; key: string } {
  const source = join(root, 'source');
  const dest = join(root, 'dest');
  const home = join(root, 'home');
  const config = join(root, 'config.json');
  const node = join(source, 'local', 'private', 'cli-nodes', 'example-node');
  mkdirSync(node, { recursive: true });
  mkdirSync(dest, { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(join(node, 'state.local.json'), state());
  writeFileSync(join(node, 'inbound-1-client-1.vless.txt'), `${share}\n`);
  writeFileSync(config, `${JSON.stringify({
    schemaVersion: 'routequay-operator-config-v1', nodes: [{ id: 'example-node', sshAlias: 'example-node' }]
  })}\n`);
  const key = join(root, 'secret-ssh-home', 'fixture-key');
  mkdirSync(join(root, 'secret-ssh-home'), { recursive: true });
  writeFileSync(key, pem, { mode: 0o600 });
  return { source, dest, config, home, key };
}

function envFor(box: { config: string; home: string }): NodeJS.ProcessEnv {
  return { ...process.env, ROUTEQUAY_CONFIG: box.config, HOME: box.home, USERPROFILE: box.home };
}

test('help describes local migration and does not print a share link or a key', () => {
  assert.equal(help.includes('migrate pack'), true);
  assert.equal(help.includes('migrate inspect'), true);
  assert.equal(help.includes('migrate import'), true);
  assert.equal(help.includes('--include-ssh'), true);
  assert.equal(help.includes('基本名'), true);
  assert.equal(help.includes('不改写文件内容'), false);
  assert.equal(help.includes('--replace'), true);
  assert.equal(help.includes('不会自动迁移'), true);
  assert.equal(help.includes('vless://'), false);
  assert.equal(help.includes('BEGIN '), false);
});

test('cli pack inspect and import stay local and refuse to overwrite without replace', async () => {
  const root = mkdtempSync(join(tmpdir(), 'routequay-migrate-cli-'));
  const box = seed(root);
  const env = envFor(box);
  const packed = await capture(env, ['migrate', 'pack', '--data-dir', box.source, '--json']);
  assert.equal(packed.code, 0);
  const packBody = JSON.parse(packed.logs[0] ?? '');
  assert.equal(packBody.status, 'packed');
  assert.equal(packBody.rawSecretValuesEmitted, false);
  assert.equal(packBody.remoteContact, false);
  assert.equal(packBody.sshClientFiles, 'omitted');
  assert.equal(packed.logs.join('\n').includes(uuid), false);
  assert.equal(packed.logs.join('\n').includes('vless://'), false);
  assert.equal(packed.logs.join('\n').includes('not-real-test-key'), false);
  assert.equal(packed.logs.join('\n').includes('secret-ssh-home'), false);
  const inspected = await capture(env, ['migrate', 'inspect', packBody.archive, '--json']);
  assert.equal(inspected.code, 0);
  assert.equal(JSON.parse(inspected.logs[0] ?? '').status, 'inspected');
  assert.equal(inspected.logs.join('\n').includes(share), false);
  const pending = await capture(env, ['migrate', 'import', packBody.archive, '--data-dir', box.dest, '--json']);
  assert.equal(pending.code, 2);
  assert.equal(JSON.parse(pending.logs[0] ?? '').code, 'MIGRATE_APPROVAL_REQUIRED');
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), false);
  const planned = await capture(env, ['migrate', 'import', packBody.archive, '--data-dir', box.dest, '--plan', '--json']);
  assert.equal(planned.code, 0);
  assert.equal(JSON.parse(planned.logs[0] ?? '').status, 'planned');
  assert.equal(existsSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json')), false);
  const applied = await capture(env, ['migrate', 'import', packBody.archive, '--data-dir', box.dest, '--apply', '--json']);
  assert.equal(applied.code, 0);
  assert.equal(JSON.parse(applied.logs[0] ?? '').status, 'imported');
  assert.equal(readFileSync(join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json'), 'utf8'), state());
  assert.equal(existsSync(join(box.home, '.ssh')), false);
  const node = join(box.dest, 'local', 'private', 'cli-nodes', 'example-node', 'state.local.json');
  const kept = state().replace('ab'.repeat(32), 'ef'.repeat(32));
  writeFileSync(node, kept);
  const blocked = await capture(env, ['migrate', 'import', packBody.archive, '--data-dir', box.dest, '--apply', '--json']);
  assert.equal(blocked.code, 3);
  assert.equal(JSON.parse(blocked.logs[0] ?? '').code, 'MIGRATE_REPLACE_REQUIRED');
  assert.equal(readFileSync(node, 'utf8'), kept);
  const replaced = await capture(env, ['migrate', 'import', packBody.archive, '--data-dir', box.dest, '--apply', '--replace', '--json']);
  assert.equal(replaced.code, 0);
  assert.equal(readFileSync(node, 'utf8'), state());
  const withSsh = await capture(env, ['migrate', 'pack', '--data-dir', box.source, '--include-ssh', '--ssh-file', box.key, '--out', join(root, 'with-ssh.tar.gz'), '--json']);
  assert.equal(withSsh.code, 0);
  const sshBody = JSON.parse(withSsh.logs[0] ?? '');
  assert.equal(sshBody.sshClientFiles, 'included');
  assert.equal(withSsh.logs.join('\n').includes('not-real-test-key'), false);
  assert.equal(withSsh.logs.join('\n').includes('secret-ssh-home'), false);
  const sshImport = await capture(env, ['migrate', 'import', sshBody.archive, '--data-dir', box.dest, '--apply', '--include-ssh', '--json']);
  assert.equal(sshImport.code, 0);
  assert.equal(readFileSync(join(box.home, '.ssh', 'fixture-key'), 'utf8'), pem);
  assert.equal(sshImport.logs.join('\n').includes('not-real-test-key'), false);
});

test('the installer does not call migrate', () => {
  const install = readFileSync(new URL('../../../scripts/install.ps1', import.meta.url), 'utf8');
  const runner = readFileSync(new URL('../../../scripts/install-win.mjs', import.meta.url), 'utf8');
  assert.equal(install.includes('migrate'), false);
  assert.equal(runner.includes('migrate'), false);
});
