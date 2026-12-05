import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArguments, renderHumanResult, runInbound } from '../src/vpncp.ts';
import { AdoptionError, runAdoption, type AdoptionTransport, type Probe } from '../../../packages/core/src/xray-adoption.ts';
import { canonicalDigest } from '../../../packages/core/src/xray-client.ts';
import { buildInboundChange, buildInboundChangeScript, describeInboundChange, readInboundApplyResult } from '../../../packages/core/src/xray-inbound.ts';

const existingId = '11111111-1111-4111-8111-111111111111';
const secondId = '22222222-2222-4222-8222-222222222222';
const otherId = '00000000-0000-4000-8000-000000000002';
const keys = generateKeyPairSync('x25519');
const privateKey = keys.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('base64url');
const shortId = 'abcdef12';
const reality = { privateKey, serverNames: ['www.example.org'], shortIds: [shortId], minClientVer: '26.3.27', target: 'www.example.org:443' };

function baseConfig() {
  return { inbounds: [{ tag: 'vpncp-reality', listen: '0.0.0.0', protocol: 'vless', port: 8443, settings: { decryption: 'none', clients: [
    { id: existingId, email: 'client-1', flow: 'xtls-rprx-vision' },
    { id: secondId, email: 'client-2', flow: 'xtls-rprx-vision' }] },
    streamSettings: { network: 'tcp', security: 'reality', realitySettings: structuredClone(reality) } },
  { tag: 'adopted-reality', listen: '0.0.0.0', protocol: 'vless', port: 9443, settings: { decryption: 'none', clients: [
    { id: otherId, email: 'other', flow: 'xtls-rprx-vision' }] },
    streamSettings: { network: 'tcp', security: 'reality', realitySettings: { privateKey, serverNames: ['other.example.org'], shortIds: [shortId], dest: 'other.example.org:443' } } }] };
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'routequay-inbound-'));
  const probe: Probe = { loadState: 'loaded', service: 'active', user: 'nobody', group: 'nogroup',
    version: 'Xray 26.11.9', configPath: '/usr/local/etc/xray/config.json',
    permissions: { uid: 65534, gid: 65534, mode: '0o640' }, listeners: ['*:8443', '*:9443'],
    diskMatchesRunning: true, layout: 'single-file', config: baseConfig() };
  const calls = { apply: 0, probe: 0 };
  const transport: AdoptionTransport = {
    resolve: alias => ({ alias, host: `${alias}.example.org`, user: 'root', port: 25281 }),
    probe: () => { calls.probe += 1; return structuredClone(probe); },
    applyInbound(_target, payload) {
      calls.apply += 1;
      probe.config = payload.next;
      return { status: 'ROUTEQUAY_INBOUND_APPLIED' };
    }
  };
  return { root, probe, transport, calls };
}

function adopt(f: ReturnType<typeof fixture>) {
  assert.equal(runAdoption({ command: 'setup', nodeId: 'a' }, f.root, f.transport).status, 'adopted');
}

function rejects(action: () => unknown, code: string) {
  let found = '';
  try { action(); } catch (error) { found = error instanceof AdoptionError ? error.code : 'other'; }
  assert.equal(found, code);
}

function capture(action: () => unknown): AdoptionError | undefined {
  try { action(); } catch (error) { if (error instanceof AdoptionError) return error; }
  return undefined;
}

function safe(text: string): boolean {
  return !text.includes(privateKey) && !text.includes(existingId) && !text.includes(secondId) && !text.includes(otherId)
    && !text.includes('vless://') && !text.includes(shortId);
}

const change = { serverName: 'www.example.com', realityTarget: 'www.example.com:443' };

test('inbound parsing accepts plan, apply, SNI and handshake target, and rejects conflicts', () => {
  const parsed = parseArguments(['inbound', 'node-a', '--plan', '--inbound', 'inbound-1', '--server-name', 'www.example.com', '--reality-target', 'www.example.com:443']);
  assert.equal(parsed.command, 'inbound');
  assert.equal(parsed.plan, true);
  assert.equal(parsed.inbound, 'inbound-1');
  assert.equal(parsed.serverName, 'www.example.com');
  assert.equal(parsed.realityTarget, 'www.example.com:443');
  rejects(() => parseArguments(['inbound', 'node-a', '--plan', '--apply', '--server-name', 'www.example.com']), 'CONFLICTING_OPTIONS');
  rejects(() => parseArguments(['inbound', 'node-a', '--plan', '--apply', '--port', '8443']), 'CONFLICTING_OPTIONS');
  rejects(() => parseArguments(['inbound', 'node-a', '--plan']), 'INBOUND_CHANGE_REQUIRED');
  rejects(() => parseArguments(['inbound', 'node-a', '--port', '9443', '--server-name', 'www.example.com']), 'CONFLICTING_OPTIONS');
  rejects(() => parseArguments(['inbound', 'node-a', '--port', '9443', '--reality-target', 'www.example.com:443']), 'CONFLICTING_OPTIONS');
  rejects(() => parseArguments(['inbound', 'node-a', '--port', 'abc']), 'OPTION_VALUE_INVALID');
  rejects(() => parseArguments(['inbound', 'node-a', '--name', 'client-2', '--server-name', 'www.example.com']), 'OPTION_NOT_APPLICABLE');
  rejects(() => parseArguments(['add-client', 'node-a', '--server-name', 'www.example.com']), 'OPTION_NOT_APPLICABLE');
  rejects(() => parseArguments(['add-client', 'node-a', '--port', '8443']), 'OPTION_NOT_APPLICABLE');
  assert.equal(parseArguments(['setup', 'node-a', '--plan', '--server-name', 'www.example.org']).serverName, 'www.example.org');
  assert.equal(parseArguments(['inbound', 'node-a', '--plan', '--port', '8443']).port, 8443);
});

test('plan is read-only and says the inbound clients will be pulled', () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  const result = runAdoption({ command: 'inbound', nodeId: 'a', plan: true, ...change }, f.root, f.transport);
  assert.equal(result.status, 'planned');
  assert.equal(result.changed, false);
  assert.equal(f.calls.apply, 0);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  const plan = result.plan as { action: string; autoPull: boolean; autoPullNote: string; preservesPrivateKey: boolean; changesFirewall: boolean; realityKey: string; autoPullClients: string[] };
  assert.equal(plan.action, 'update-inbound');
  assert.equal(plan.autoPull, true);
  assert.equal(plan.preservesPrivateKey, true);
  assert.equal(plan.changesFirewall, false);
  assert.equal(plan.realityKey, 'target');
  assert.deepEqual(plan.autoPullClients, ['inbound-1-client-1', 'inbound-1-client-2']);
  const printed = renderHumanResult(result) + JSON.stringify(result);
  assert.equal(printed.includes('自动带回'), true);
  assert.equal(safe(printed), true);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-change.local.json')), false);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), false);
});

test('validation and injection refusals happen before any apply', async () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  await assert.rejects(() => runInbound({ command: 'inbound', nodeId: 'a', to: 'v2rayn', plan: true, serverName: "evil'; touch /oops" }, f.root, f.transport),
    (error: unknown) => error instanceof AdoptionError && error.code === 'REALITY_TARGET_INVALID' && error.exitCode === 3);
  await assert.rejects(() => runInbound({ command: 'inbound', nodeId: 'a', to: 'v2rayn', realityTarget: 'www.example.com:65536' }, f.root, f.transport),
    (error: unknown) => error instanceof AdoptionError && error.code === 'REALITY_TARGET_INVALID');
  await assert.rejects(() => runInbound({ command: 'inbound', nodeId: 'a', to: 'v2rayn', ...change }, f.root, f.transport),
    (error: unknown) => error instanceof AdoptionError && error.code === 'INBOUND_APPROVAL_REQUIRED');
  assert.equal(f.calls.apply, 0);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  const described = describeInboundChange(f.probe.config, { serverName: "evil'; touch /oops" });
  assert.equal(described.ok, false);
  if (!described.ok) assert.equal(described.code, 'REALITY_TARGET_INVALID');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, serverName: 'www.example.com', inbound: 'inbound-2' }, f.root, f.transport), 'INBOUND_NOT_FIRST_INSTALL');
  const ambiguous = structuredClone(f.probe.config);
  ambiguous.inbounds[0].streamSettings.realitySettings.dest = 'www.example.org:443';
  const both = describeInboundChange(ambiguous, change);
  assert.equal(both.ok, false);
  if (!both.ok) assert.equal(both.code, 'REALITY_TARGET_KEY_AMBIGUOUS');
  const many = structuredClone(f.probe.config);
  many.inbounds[0].streamSettings.realitySettings.serverNames = ['www.example.org', 'www.example.com'];
  const names = describeInboundChange(many, change);
  assert.equal(names.ok, false);
  if (!names.ok) assert.equal(names.code, 'REALITY_PARAMETERS_AMBIGUOUS');
  f.probe.config.inbounds.push(structuredClone(f.probe.config.inbounds[0]));
  f.probe.config.inbounds[2].port = 10443;
  f.probe.listeners = ['*:8443', '*:9443', '*:10443'];
  assert.equal(runAdoption({ command: 'setup', nodeId: 'a' }, f.root, f.transport).status, 'adopted');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, serverName: 'www.example.com' }, f.root, f.transport), 'INBOUND_SELECTION_REQUIRED');
  assert.equal(f.calls.apply, 0);
});

test('apply changes only SNI and target, preserves secrets and port, and refreshes that inbound', () => {
  const f = fixture();
  adopt(f);
  const beforeClients = canonicalDigest(f.probe.config.inbounds[0].settings.clients);
  const beforeOther = canonicalDigest(f.probe.config.inbounds[1]);
  const keptFlow = f.probe.config.inbounds[0].settings.clients[0].flow;
  const result = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, ...change }, f.root, f.transport);
  assert.equal(result.status, 'inbound-updated');
  assert.equal(f.calls.apply, 1);
  const inbound = f.probe.config.inbounds[0];
  const settings = inbound.streamSettings.realitySettings;
  assert.deepEqual(settings.serverNames, ['www.example.com']);
  assert.equal(settings.target, 'www.example.com:443');
  assert.equal('dest' in settings, false);
  assert.equal(settings.privateKey, privateKey);
  assert.deepEqual(settings.shortIds, [shortId]);
  assert.equal(settings.minClientVer, '26.3.27');
  assert.equal(inbound.port, 8443);
  assert.equal(inbound.listen, '0.0.0.0');
  assert.equal(inbound.settings.clients[0].flow, keptFlow);
  assert.equal(inbound.settings.clients[0].id, existingId);
  assert.equal(inbound.settings.clients[1].id, secondId);
  assert.equal(canonicalDigest(inbound.settings.clients) === beforeClients, true);
  assert.equal(canonicalDigest(f.probe.config.inbounds[1]) === beforeOther, true);
  const directory = join(f.root, 'local/private/cli-nodes/a');
  for (const ref of ['inbound-1-client-1', 'inbound-1-client-2']) {
    const vless = readFileSync(join(directory, `${ref}.vless.txt`), 'utf8');
    const mihomo = readFileSync(join(directory, `${ref}.mihomo-profile.yaml`), 'utf8');
    const sing = readFileSync(join(directory, `${ref}.sing-box.json`), 'utf8');
    assert.equal(vless.includes('sni=www.example.com'), true);
    assert.equal(vless.includes('www.example.org'), false);
    assert.equal(mihomo.includes('www.example.com'), true);
    assert.equal(mihomo.includes('www.example.org'), false);
    assert.equal(sing.includes('www.example.com'), true);
    assert.equal(sing.includes('www.example.org'), false);
  }
  assert.equal(existsSync(join(directory, 'inbound-2-client-1.vless.txt')), false);
  assert.equal(existsSync(join(directory, 'inbound-change.local.json')), false);
  const printed = JSON.stringify(result) + renderHumanResult(result);
  assert.equal(safe(printed), true);
  assert.equal(printed.includes('inbound-1-client-1.vless.txt'), true);
  assert.equal(printed.includes('inbound-1-client-2.sing-box.json'), true);
});

test('adopted dest is updated in place and target is not invented', () => {
  const f = fixture();
  const settings = f.probe.config.inbounds[0].streamSettings.realitySettings as { target?: string; dest?: string; serverNames: string[] };
  delete settings.target;
  settings.dest = 'www.example.org:443';
  adopt(f);
  const described = describeInboundChange(f.probe.config, { serverName: 'www.example.com' });
  assert.equal(described.ok, true);
  if (!described.ok) return;
  assert.equal(described.selection.realityKey, 'dest');
  assert.equal(described.selection.realityTarget, 'www.example.org:443');
  const result = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, serverName: 'www.example.com', realityTarget: 'www.example.com:443' }, f.root, f.transport);
  assert.equal(result.status, 'inbound-updated');
  const reality = f.probe.config.inbounds[0].streamSettings.realitySettings;
  assert.equal(reality.dest, 'www.example.com:443');
  assert.equal('target' in reality, false);
  assert.deepEqual(reality.serverNames, ['www.example.com']);
  assert.equal(reality.privateKey, privateKey);
  assert.equal(f.probe.config.inbounds[0].port, 8443);
  const same = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, serverName: 'www.example.com', realityTarget: 'www.example.com:443' }, f.root, f.transport);
  assert.equal(same.status, 'unchanged');
  assert.equal(f.calls.apply, 1);
});

test('restart failure rolls back and does not leave export files', () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  f.transport.applyInbound = () => ({ status: 'ROUTEQUAY_INBOUND_RESTORED', remoteExit: 1 });
  const restored = capture(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, ...change }, f.root, f.transport));
  assert.equal(restored?.code, 'INBOUND_CHANGE_RESTORED');
  assert.equal(restored?.exitCode, 4);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-change.local.json')), false);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), false);
  assert.equal(safe(JSON.stringify(restored)), true);
});

test('tls and rollback markers stay distinct and do not leak the remote transcript', () => {
  const secret = 'openssl-transcript-secret';
  const parsed = readInboundApplyResult({ stdout: 'ROUTEQUAY_INBOUND_UNVERIFIED\n', stderr: `ROUTEQUAY_INBOUND_ERROR TimeoutExpired\n${secret}\n`, status: 1 });
  assert.equal(parsed.status, 'ROUTEQUAY_INBOUND_UNVERIFIED');
  assert.equal(parsed.errorType, 'TimeoutExpired');
  assert.equal(JSON.stringify(parsed).includes(secret), false);
  const f = fixture();
  adopt(f);
  f.transport.applyInbound = () => ({ status: 'ROUTEQUAY_INBOUND_UNVERIFIED', remoteExit: 1 });
  const unverified = capture(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, ...change }, f.root, f.transport));
  assert.equal(unverified?.code, 'REALITY_TARGET_UNVERIFIED');
  assert.equal(unverified?.exitCode, 3);
  assert.equal(f.probe.config.inbounds[0].streamSettings.realitySettings.target, 'www.example.org:443');
  f.transport.applyInbound = () => ({ status: 'ROUTEQUAY_INBOUND_ROLLBACK_FAILED', remoteExit: 1, errorType: 'OSError' });
  const rollback = capture(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, ...change }, f.root, f.transport));
  assert.equal(rollback?.code, 'INBOUND_CHANGE_ROLLBACK_FAILED');
  assert.equal(rollback?.details?.stage, 'apply-inbound');
  assert.equal(safe(JSON.stringify(rollback?.details)), true);
});

test('a pending client journal blocks inbound, and a landed inbound journal only refreshes files', () => {
  const blocked = fixture();
  adopt(blocked);
  writeFileSync(join(blocked.root, 'local/private/cli-nodes/a/client-change.local.json'), '{}\n', { mode: 0o600 });
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, ...change }, blocked.root, blocked.transport), 'CLIENT_CHANGE_RECOVERY_REQUIRED');
  assert.equal(blocked.calls.apply, 0);
  const landed = fixture();
  adopt(landed);
  const baseline = canonicalDigest(landed.probe.config);
  const built = buildInboundChange(landed.probe.config, change);
  assert.equal(built.ok, true);
  if (!built.ok) return;
  landed.probe.config = built.plan.next as typeof landed.probe.config;
  const journal = { schemaVersion: 'routequay-inbound-change-v1', id: 'ab'.repeat(16), nodeId: 'a', baselineCanonical: baseline,
    expectedCanonical: built.plan.canonicalHash, inboundIndex: 0, configPath: '/usr/local/etc/xray/config.json', port: 8443,
    serverName: 'www.example.com', realityTarget: 'www.example.com:443', realityKey: 'target' };
  writeFileSync(join(landed.root, 'local/private/cli-nodes/a/inbound-change.local.json'), JSON.stringify(journal), { mode: 0o600 });
  const preview = runAdoption({ command: 'inbound', nodeId: 'a', plan: true, serverName: 'www.example.org' }, landed.root, landed.transport);
  assert.equal((preview.plan as { action: string; autoPull: boolean }).action, 'finish-inbound');
  assert.equal((preview.plan as { autoPull: boolean }).autoPull, true);
  assert.equal(renderHumanResult(preview).includes('自动带回'), true);
  const result = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, serverName: 'www.example.org' }, landed.root, landed.transport);
  assert.equal(result.status, 'inbound-updated');
  assert.equal(landed.calls.apply, 0);
  assert.equal(landed.probe.config.inbounds[0].streamSettings.realitySettings.serverNames[0], 'www.example.com');
  assert.equal(existsSync(join(landed.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), true);
  assert.equal(existsSync(join(landed.root, 'local/private/cli-nodes/a/inbound-change.local.json')), false);
  const waiting = fixture();
  adopt(waiting);
  writeFileSync(join(waiting.root, 'local/private/cli-nodes/a/inbound-change.local.json'), '{}\n', { mode: 0o600 });
  rejects(() => runAdoption({ command: 'add-client', nodeId: 'a', plan: true }, waiting.root, waiting.transport), 'INBOUND_CHANGE_RECOVERY_REQUIRED');
});

test('the remote writer refuses other fields, restores on restart failure, and hides the TLS transcript', () => {
  const scriptPath = fileURLToPath(new URL('../../../packages/core/src/xray-inbound.py', import.meta.url));
  const directory = mkdtempSync(join(tmpdir(), 'routequay-inbound-py-'));
  const config = baseConfig();
  const path = join(directory, 'config.json');
  writeFileSync(path, `${JSON.stringify(config)}\n`, { mode: 0o600 });
  const built = buildInboundChange(config, change);
  assert.equal(built.ok, true);
  if (!built.ok) return;
  let receiptCount = 0;
  const run = (next: unknown, env: Record<string, string>, serverName = change.serverName, realityTarget = change.realityTarget, realityKey = 'target') => {
    const receipt = join(directory, `receipt-${receiptCount += 1}`);
    const payload = { jobId: 'cd'.repeat(16), inboundIndex: 0, port: 8443, configPath: path, baseline: config, next,
      serverName, realityTarget, realityKey, receiptDir: receipt };
    return spawnSync('python3', [scriptPath], { encoding: 'utf8', env: { ...process.env, ROUTEQUAY_INBOUND_LOCAL: '1',
      ROUTEQUAY_INBOUND_SKIP_TLS: '1', ROUTEQUAY_INBOUND_PAYLOAD: Buffer.from(JSON.stringify(payload)).toString('base64'), ...env } });
  };
  const original = createHash('sha256').update(readFileSync(path)).digest('hex');
  const rotated = structuredClone(built.plan.next) as { inbounds: Array<{ port: number; settings: { clients: Array<{ flow: string }> }; streamSettings: { realitySettings: { privateKey: string; minClientVer: string; serverNames: string[] } } }> };
  rotated.inbounds[0].streamSettings.realitySettings.privateKey = 'm'.repeat(43);
  const refusedKey = run(rotated, {});
  assert.equal(refusedKey.stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  assert.equal(refusedKey.stderr, '');
  rotated.inbounds[0].streamSettings.realitySettings.privateKey = privateKey;
  rotated.inbounds[0].port = 9443;
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].port = 8443;
  rotated.inbounds[0].settings.clients[0].flow = 'xtls-rprx-vision-extra';
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].settings.clients[0].flow = 'xtls-rprx-vision';
  rotated.inbounds[0].streamSettings.realitySettings.minClientVer = '0';
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].streamSettings.realitySettings.minClientVer = '26.3.27';
  rotated.inbounds[0].streamSettings.realitySettings.serverNames = ['www.example.com', 'extra.example.org'];
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  const switched = structuredClone(built.plan.next) as { inbounds: Array<{ streamSettings: { realitySettings: { target?: string; dest?: string } } }> };
  switched.inbounds[0].streamSettings.realitySettings.dest = change.realityTarget;
  delete switched.inbounds[0].streamSettings.realitySettings.target;
  assert.equal(run(switched, {}, change.serverName, change.realityTarget, 'dest').stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  const restored = run(built.plan.next, { ROUTEQUAY_INBOUND_RESTART_FAIL: '1' });
  assert.equal(restored.stdout, 'ROUTEQUAY_INBOUND_RESTORED\n');
  assert.equal(restored.stderr, '');
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  const openssl = join(bin, 'openssl');
  writeFileSync(openssl, '#!/bin/sh\necho secret-openssl-transcript\nexit 1\n', { mode: 0o700 });
  chmodSync(openssl, 0o700);
  const unverified = run(built.plan.next, { ROUTEQUAY_INBOUND_SKIP_TLS: '', PATH: `${bin}:${process.env.PATH ?? ''}` });
  assert.equal(unverified.stdout, 'ROUTEQUAY_INBOUND_UNVERIFIED\n');
  assert.equal(`${unverified.stdout}${unverified.stderr}`.includes('secret-openssl-transcript'), false);
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  writeFileSync(openssl, '#!/bin/sh\necho secret-openssl-transcript\nexit 0\n', { mode: 0o700 });
  const missingH2 = run(built.plan.next, { ROUTEQUAY_INBOUND_SKIP_TLS: '', PATH: `${bin}:${process.env.PATH ?? ''}` });
  assert.equal(missingH2.stdout, 'ROUTEQUAY_INBOUND_H2_UNVERIFIED\n');
  assert.equal(`${missingH2.stdout}${missingH2.stderr}`.includes('secret-openssl-transcript'), false);
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  writeFileSync(openssl, '#!/bin/sh\necho secret-openssl-transcript\necho "ALPN protocol: h2"\nexit 0\n', { mode: 0o700 });
  const applied = run(built.plan.next, { ROUTEQUAY_INBOUND_SKIP_TLS: '', PATH: `${bin}:${process.env.PATH ?? ''}` });
  assert.equal(applied.stdout, 'ROUTEQUAY_INBOUND_APPLIED\n');
  assert.equal(applied.stderr, '');
  assert.equal(`${applied.stdout}${applied.stderr}`.includes('secret-openssl-transcript'), false);
  assert.equal(`${applied.stdout}${applied.stderr}`.includes(privateKey), false);
  const after = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(after.inbounds[0].streamSettings.realitySettings.serverNames, ['www.example.com']);
  assert.equal(after.inbounds[0].streamSettings.realitySettings.target, 'www.example.com:443');
  assert.equal(after.inbounds[0].streamSettings.realitySettings.privateKey, privateKey);
  assert.equal(after.inbounds[0].settings.clients[0].id, existingId);
  assert.equal(after.inbounds[0].port, 8443);
  assert.equal(after.inbounds[1].streamSettings.realitySettings.dest, 'other.example.org:443');
  const embedded = buildInboundChangeScript({ jobId: 'ef'.repeat(16), inboundIndex: 0, port: 8443, configPath: path,
    baseline: config, next: built.plan.next, serverName: change.serverName, realityTarget: change.realityTarget, realityKey: 'target' });
  assert.equal(embedded.includes(privateKey), false);
  assert.equal(embedded.includes('vless://'), false);
  assert.equal(embedded.includes('-tls1_3'), true);
  assert.equal(embedded.includes('ALPN protocol: h2'), true);
  assert.equal(embedded.includes('-verify_hostname'), true);
});

const nextPort = 10443;

test('port plan is read-only and tells the operator to add the security group before apply', () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  const result = runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: nextPort }, f.root, f.transport);
  assert.equal(result.status, 'planned');
  assert.equal(result.changed, false);
  assert.equal(f.calls.apply, 0);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  const plan = result.plan as {
    action: string; change: string; listenPort: number; autoPull: boolean; preservesPort: boolean; preservesListen: boolean;
    preservesPrivateKey: boolean; preservesMinClientVer: boolean; changesFirewall: boolean; changesSecurityGroup: boolean;
    callsHarden: boolean; realityCheck: string; autoPullNote: string; autoPullClients: string[]
  };
  assert.equal(plan.action, 'update-inbound');
  assert.equal(plan.change, 'port');
  assert.equal(plan.listenPort, nextPort);
  assert.equal(plan.autoPull, true);
  assert.equal(plan.preservesPort, false);
  assert.equal(plan.preservesListen, true);
  assert.equal(plan.preservesPrivateKey, true);
  assert.equal(plan.preservesMinClientVer, true);
  assert.equal(plan.changesFirewall, false);
  assert.equal(plan.changesSecurityGroup, false);
  assert.equal(plan.callsHarden, false);
  assert.equal(plan.realityCheck, 'not-required');
  assert.deepEqual(plan.autoPullClients, ['inbound-1-client-1', 'inbound-1-client-2']);
  for (const line of ['云安全组', '先不要删除', 'routequay harden --plan', '只追加', 'inbound --apply --port', '自动带回', '不调用 harden']) {
    assert.equal(plan.autoPullNote.includes(line), true, line);
  }
  const printed = renderHumanResult(result) + JSON.stringify(result);
  assert.equal(printed.includes('自动带回'), true);
  assert.equal(safe(printed), true);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), false);
});

test('invalid, busy, and combined port changes are refused before apply', async () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  await assert.rejects(() => runInbound({ command: 'inbound', nodeId: 'a', to: 'v2rayn', port: nextPort }, f.root, f.transport),
    (error: unknown) => error instanceof AdoptionError && error.code === 'INBOUND_APPROVAL_REQUIRED' && error.exitCode === 2);
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: 443 }, f.root, f.transport), 'INSTALL_PORT_INVALID');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: 65536 }, f.root, f.transport), 'INSTALL_PORT_INVALID');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: 25281 }, f.root, f.transport), 'INSTALL_PORT_INVALID');
  f.probe.sshListenPort = nextPort;
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: nextPort }, f.root, f.transport), 'INSTALL_PORT_INVALID');
  delete f.probe.sshListenPort;
  const busy = capture(() => runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: 9443 }, f.root, f.transport));
  assert.equal(busy?.code, 'INSTALL_PORT_IN_USE');
  assert.equal(busy?.exitCode, 3);
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort, serverName: 'www.example.com' }, f.root, f.transport), 'CONFLICTING_OPTIONS');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort, realityTarget: 'www.example.com:443' }, f.root, f.transport), 'CONFLICTING_OPTIONS');
  rejects(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort, inbound: 'inbound-2' }, f.root, f.transport), 'INBOUND_NOT_FIRST_INSTALL');
  const described = describeInboundChange(f.probe.config, { port: 80 });
  assert.equal(described.ok, false);
  if (!described.ok) assert.equal(described.code, 'INSTALL_PORT_INVALID');
  assert.equal(f.calls.apply, 0);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  const same = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: 8443 }, f.root, f.transport);
  assert.equal(same.status, 'unchanged');
  assert.equal(f.calls.apply, 0);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), false);
});

test('apply changes only the listen port, pulls clients, and prints no secrets', () => {
  const f = fixture();
  adopt(f);
  const before = structuredClone(f.probe.config);
  f.transport.applyInbound = (_target, payload) => {
    f.calls.apply += 1;
    f.probe.config = payload.next as typeof f.probe.config;
    f.probe.listeners = [`*:${nextPort}`, '*:9443'];
    return { status: 'ROUTEQUAY_INBOUND_APPLIED' };
  };
  const result = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort }, f.root, f.transport);
  assert.equal(result.status, 'inbound-updated');
  assert.equal(f.calls.apply, 1);
  const inbound = f.probe.config.inbounds[0];
  assert.equal(inbound.port, nextPort);
  assert.equal(inbound.listen, '0.0.0.0');
  const restored = structuredClone(f.probe.config);
  restored.inbounds[0].port = 8443;
  assert.equal(canonicalDigest(restored) === canonicalDigest(before), true);
  assert.equal(inbound.streamSettings.realitySettings.privateKey, privateKey);
  assert.equal(inbound.streamSettings.realitySettings.minClientVer, '26.3.27');
  assert.deepEqual(inbound.streamSettings.realitySettings.serverNames, ['www.example.org']);
  assert.equal(inbound.streamSettings.realitySettings.target, 'www.example.org:443');
  assert.equal(inbound.settings.clients[0].id, existingId);
  assert.equal(f.probe.config.inbounds[1].port, 9443);
  const directory = join(f.root, 'local/private/cli-nodes/a');
  for (const ref of ['inbound-1-client-1', 'inbound-1-client-2']) {
    const vless = readFileSync(join(directory, `${ref}.vless.txt`), 'utf8');
    const mihomo = readFileSync(join(directory, `${ref}.mihomo-profile.yaml`), 'utf8');
    const sing = readFileSync(join(directory, `${ref}.sing-box.json`), 'utf8');
    assert.match(vless, /@a\.example\.org:10443\?/);
    assert.doesNotMatch(vless, /@a\.example\.org:8443\?/);
    assert.match(mihomo, /\n\s*port: 10443\n/);
    assert.doesNotMatch(mihomo, /\n\s*port: 8443\n/);
    assert.match(sing, /"server_port": 10443/);
    assert.doesNotMatch(sing, /"server_port": 8443/);
  }
  assert.equal(existsSync(join(directory, 'inbound-2-client-1.vless.txt')), false);
  assert.equal(existsSync(join(directory, 'inbound-change.local.json')), false);
  const printed = JSON.stringify(result) + renderHumanResult(result);
  assert.equal(safe(printed), true);
  assert.equal(printed.includes('inbound-1-client-1.vless.txt'), true);
  assert.equal(printed.includes('vless://'), false);
});

test('port restart failure rolls back and a landed port only refreshes local files', () => {
  const f = fixture();
  adopt(f);
  const before = canonicalDigest(f.probe.config);
  f.transport.applyInbound = () => ({ status: 'ROUTEQUAY_INBOUND_RESTORED', remoteExit: 1 });
  const restored = capture(() => runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort }, f.root, f.transport));
  assert.equal(restored?.code, 'INBOUND_CHANGE_RESTORED');
  assert.equal(restored?.exitCode, 4);
  assert.equal(canonicalDigest(f.probe.config) === before, true);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-change.local.json')), false);
  assert.equal(existsSync(join(f.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt')), false);
  assert.equal(safe(JSON.stringify(restored)), true);
  const landed = fixture();
  adopt(landed);
  const baseline = canonicalDigest(landed.probe.config);
  const built = buildInboundChange(landed.probe.config, { port: nextPort });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  landed.probe.config = built.plan.next as typeof landed.probe.config;
  landed.probe.listeners = [`*:${nextPort}`, '*:9443'];
  const journal = { schemaVersion: 'routequay-inbound-change-v1', id: 'ab'.repeat(16), nodeId: 'a', baselineCanonical: baseline,
    expectedCanonical: built.plan.canonicalHash, inboundIndex: 0, configPath: '/usr/local/etc/xray/config.json', port: nextPort,
    serverName: 'www.example.org', realityTarget: 'www.example.org:443', realityKey: 'target', change: 'port' };
  writeFileSync(join(landed.root, 'local/private/cli-nodes/a/inbound-change.local.json'), JSON.stringify(journal), { mode: 0o600 });
  const preview = runAdoption({ command: 'inbound', nodeId: 'a', plan: true, port: 8443 }, landed.root, landed.transport);
  assert.equal((preview.plan as { action: string; change: string; autoPull: boolean }).action, 'finish-inbound');
  assert.equal((preview.plan as { change: string }).change, 'port');
  assert.equal((preview.plan as { autoPull: boolean }).autoPull, true);
  assert.equal(renderHumanResult(preview).includes('配置已在服务器上'), true);
  assert.equal(renderHumanResult(preview).includes('手工删除'), false);
  const result = runAdoption({ command: 'inbound', nodeId: 'a', apply: true, port: nextPort }, landed.root, landed.transport);
  assert.equal(result.status, 'inbound-updated');
  assert.equal(landed.calls.apply, 0);
  assert.equal(landed.probe.config.inbounds[0].port, nextPort);
  const vless = readFileSync(join(landed.root, 'local/private/cli-nodes/a/inbound-1-client-1.vless.txt'), 'utf8');
  assert.match(vless, /@a\.example\.org:10443\?/);
  assert.equal(existsSync(join(landed.root, 'local/private/cli-nodes/a/inbound-change.local.json')), false);
  assert.equal(safe(JSON.stringify(result) + renderHumanResult(result)), true);
});

test('the remote writer accepts a port-only change and still refuses every other field', () => {
  const scriptPath = fileURLToPath(new URL('../../../packages/core/src/xray-inbound.py', import.meta.url));
  const directory = mkdtempSync(join(tmpdir(), 'routequay-inbound-port-'));
  const config = baseConfig();
  const path = join(directory, 'config.json');
  writeFileSync(path, `${JSON.stringify(config)}\n`, { mode: 0o600 });
  const built = buildInboundChange(config, { port: nextPort });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  let receiptCount = 0;
  const run = (next: unknown, env: Record<string, string>, port = nextPort, sshPort?: number) => {
    const receipt = join(directory, `receipt-${receiptCount += 1}`);
    const payload = { jobId: 'cd'.repeat(16), inboundIndex: 0, port, configPath: path, baseline: config, next,
      serverName: 'www.example.org', realityTarget: 'www.example.org:443', realityKey: 'target', receiptDir: receipt,
      ...(sshPort === undefined ? {} : { sshPort }) };
    return spawnSync('python3', [scriptPath], { encoding: 'utf8', env: { ...process.env, ROUTEQUAY_INBOUND_LOCAL: '1',
      ROUTEQUAY_INBOUND_SKIP_TLS: '1', ROUTEQUAY_INBOUND_PAYLOAD: Buffer.from(JSON.stringify(payload)).toString('base64'), ...env } });
  };
  const original = createHash('sha256').update(readFileSync(path)).digest('hex');
  const low = structuredClone(built.plan.next) as { inbounds: Array<{ port: number }> };
  low.inbounds[0].port = 443;
  assert.equal(run(low, {}, 443).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  assert.equal(run(built.plan.next, {}, nextPort, 10443).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  const rotated = structuredClone(built.plan.next) as { inbounds: Array<{ listen: string; settings: { clients: Array<{ id: string; flow: string }> }; streamSettings: { realitySettings: { privateKey: string; minClientVer: string; serverNames: string[] } } }> };
  rotated.inbounds[0].streamSettings.realitySettings.privateKey = 'm'.repeat(43);
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].streamSettings.realitySettings.privateKey = privateKey;
  rotated.inbounds[0].streamSettings.realitySettings.minClientVer = '0';
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].streamSettings.realitySettings.minClientVer = '26.3.27';
  rotated.inbounds[0].listen = '127.0.0.1';
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].listen = '0.0.0.0';
  rotated.inbounds[0].settings.clients[0].id = otherId;
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  rotated.inbounds[0].settings.clients[0].id = existingId;
  rotated.inbounds[0].streamSettings.realitySettings.serverNames = ['www.example.com'];
  assert.equal(run(rotated, {}).stdout, 'ROUTEQUAY_INBOUND_REFUSED\n');
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  const restored = run(built.plan.next, { ROUTEQUAY_INBOUND_RESTART_FAIL: '1' });
  assert.equal(restored.stdout, 'ROUTEQUAY_INBOUND_RESTORED\n');
  assert.equal(restored.stderr, '');
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex') === original, true);
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  const openssl = join(bin, 'openssl');
  writeFileSync(openssl, '#!/bin/sh\necho secret-openssl-transcript\nexit 1\n', { mode: 0o700 });
  const applied = run(built.plan.next, { ROUTEQUAY_INBOUND_SKIP_TLS: '', PATH: `${bin}:${process.env.PATH ?? ''}` });
  assert.equal(applied.stdout, 'ROUTEQUAY_INBOUND_APPLIED\n');
  assert.equal(`${applied.stdout}${applied.stderr}`.includes('secret-openssl-transcript'), false);
  assert.equal(`${applied.stdout}${applied.stderr}`.includes(privateKey), false);
  assert.equal(`${applied.stdout}${applied.stderr}`.includes(existingId), false);
  const after = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(after.inbounds[0].port, nextPort);
  assert.equal(after.inbounds[0].listen, '0.0.0.0');
  assert.equal(after.inbounds[0].streamSettings.realitySettings.privateKey, privateKey);
  assert.equal(after.inbounds[0].streamSettings.realitySettings.minClientVer, '26.3.27');
  assert.deepEqual(after.inbounds[0].streamSettings.realitySettings.serverNames, ['www.example.org']);
  assert.equal(after.inbounds[0].streamSettings.realitySettings.target, 'www.example.org:443');
  assert.equal(after.inbounds[0].settings.clients[0].id, existingId);
  assert.equal(after.inbounds[0].settings.clients[0].flow, 'xtls-rprx-vision');
  assert.equal(after.inbounds[1].port, 9443);
});
