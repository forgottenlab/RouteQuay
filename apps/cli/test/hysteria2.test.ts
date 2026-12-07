import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AdoptionError, configDigest, runAdoption, type AdoptionTransport, type Probe, type SshTarget } from '../../../packages/core/src/xray-adoption.ts';
import { generateInstallScript, installPlan, runSetup, type InstallInspection, type InstallTransport } from '../../../packages/core/src/xray-install.ts';
import { runHysteriaAttach } from '../../../packages/core/src/xray-hysteria-attach.ts';
import { hysteria2Inbound, hysteriaCertificateFingerprint } from '../../../packages/core/src/xray-hysteria.ts';
import { renderHumanResult } from '../src/vpncp.ts';

const scriptPath = join(import.meta.dirname, '../../../packages/core/src/xray-hysteria.py');
const pair = generateKeyPairSync('x25519');
const privateKey = pair.privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('base64url');
const clientId = '11111111-1111-4111-8111-111111111111';

function realityInbound() {
  return {
    tag: 'vpncp-reality', listen: '0.0.0.0', port: 8443, protocol: 'vless',
    settings: { decryption: 'none', clients: [{ id: clientId, email: 'client-1', flow: 'xtls-rprx-vision' }] },
    streamSettings: { network: 'tcp', security: 'reality', realitySettings: {
      target: 'www.example.org:443', serverNames: ['www.example.org'], privateKey, shortIds: ['abcdef12'], minClientVer: '26.3.27'
    } }
  };
}

function certificate(dir: string, name: string, extra: string[] = []) {
  const cert = join(dir, `${name}.crt`);
  const key = join(dir, `${name}.key`);
  const result = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
    '-days', '30', '-subj', `/CN=${name}`, '-addext', `subjectAltName=DNS:${name}`, ...extra], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return { cert, key };
}

function blankProbe(): Probe {
  const inspection: InstallInspection = {
    os: 'debian', release: '13', arch: 'x86_64', systemd: true, serviceManager: 'systemd', packageManager: 'apt',
    filesystem: { standardDirectories: true, safePaths: true, writable: true, posixPermissions: true, serviceAccountFiles: true, nologin: true },
    root: true, sudo: true, missingCommands: [], freeMiB: 1024, existing: [], units: [], processes: [],
    loadState: 'not-found', inspectionComplete: true, listeners: [], firewall: 'unknown', baseline: 'a'.repeat(64), sshEndpoint: ['192.0.2.10', '25281']
  };
  return {
    loadState: 'not-found', service: 'inactive', user: 'root', group: null,
    linux: { os: 'debian', release: '13', arch: 'x86_64', serviceManager: 'systemd', packageManager: 'apt' },
    version: null, configPath: null, permissions: null, config: null, listeners: [], diskMatchesRunning: false, install: inspection
  };
}

function target(): SshTarget {
  return { alias: 'blank', host: '192.0.2.10', user: 'root', port: 25281 };
}

async function codeOf(action: () => unknown) {
  try { await action(); return ''; }
  catch (error) { return error instanceof AdoptionError ? error.code : String(error); }
}

function decodedConfig(script: string) {
  const encoded = script.match(/b64decode\('([A-Za-z0-9+/=]+)'\)/);
  assert.ok(encoded?.[1]);
  return JSON.parse(Buffer.from(encoded[1], 'base64').toString()) as { inbounds: Array<Record<string, unknown>> };
}

test('default install stays REALITY on one Xray process', () => {
  const probe = blankProbe();
  const plan = installPlan({ command: 'setup', nodeId: 'blank' }, target(), probe);
  assert.equal(plan.stack, 'reality');
  assert.equal(plan.hysteria2, undefined);
  assert.equal(plan.port, 8443);
  const script = generateInstallScript(plan, 'a'.repeat(32));
  const config = decodedConfig(script);
  assert.equal(config.inbounds.length, 1);
  assert.equal(config.inbounds[0]?.protocol, 'vless');
  assert.equal(JSON.stringify(config).includes('hysteria'), false);
  assert.equal(JSON.stringify(config).includes('minClientVer'), false);
  assert.equal(script.includes("XRAY_PORT='8443'"), true);
  assert.equal(script.includes("HY2_PORT=''"), true);
});

test('dual-stack plan omits secrets and the script keeps both inbounds', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-'));
  const material = certificate(dir, 'hy2.example.test');
  const probe = blankProbe();
  const options = {
    command: 'setup' as const, nodeId: 'blank', stack: 'reality+hysteria2' as const, hysteria2Port: 2443,
    hysteria2ServerName: 'hy2.example.test', hysteria2Cert: material.cert, hysteria2Key: material.key
  };
  const plan = installPlan(options, target(), probe);
  const printed = JSON.stringify(plan);
  assert.equal(printed.includes('BEGIN CERTIFICATE'), false);
  assert.equal(printed.includes(material.cert), false);
  assert.equal(printed.includes('fixture-auth'), false);
  assert.equal(plan.hysteria2?.listen, 'udp');
  assert.equal(plan.hysteria2?.certificate, 'provided');
  assert.equal(plan.hysteria2?.cloudSecurityGroup, 'add-udp-do-not-delete-tcp');
  assert.equal(plan.port, 8443);
  const script = generateInstallScript(plan, 'b'.repeat(32), {
    certificatePem: readFileSync(material.cert, 'utf8'), keyPem: readFileSync(material.key, 'utf8'),
    certificateSha256: plan.hysteria2!.certificateSha256, keySha256: plan.hysteria2!.keySha256
  });
  const config = decodedConfig(script);
  assert.equal(config.inbounds.length, 2);
  assert.equal(config.inbounds[0]?.protocol, 'vless');
  assert.equal(config.inbounds[1]?.protocol, 'hysteria');
  assert.equal(config.inbounds[1]?.tag, 'vpncp-hysteria2');
  const settings = config.inbounds[1]?.settings as { version?: number; users?: unknown[]; clients?: unknown };
  assert.equal(settings.version, 2);
  assert.equal('clients' in settings, false);
  assert.equal(Array.isArray(settings.users), true);
  assert.equal(JSON.stringify(config.inbounds[0]).includes('minClientVer'), false);
  assert.equal(script.includes("HY2_PORT='2443'"), true);
  assert.equal(printed.includes(String((settings.users?.[0] as { auth?: string } | undefined)?.auth)), false);
});

test('hysteria2-only rejects REALITY flags and a shared port', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-'));
  const material = certificate(dir, 'hy2.example.test');
  const probe = blankProbe();
  const base = {
    command: 'setup' as const, nodeId: 'blank', stack: 'hysteria2' as const, hysteria2Port: 2443,
    hysteria2ServerName: 'hy2.example.test', hysteria2Cert: material.cert, hysteria2Key: material.key
  };
  assert.equal(await codeOf(() => installPlan({ ...base, port: 8443 }, target(), probe)), 'CONFLICTING_OPTIONS');
  assert.equal(await codeOf(() => installPlan({ ...base, stack: 'reality' }, target(), probe)), 'CONFLICTING_OPTIONS');
  assert.equal(await codeOf(() => installPlan({ ...base, stack: 'reality+hysteria2', hysteria2Port: undefined }, target(), probe)), 'HYSTERIA2_PARAMETERS_REQUIRED');
  assert.equal(await codeOf(() => installPlan({ ...base, stack: 'reality+hysteria2', hysteria2Port: 8443 }, target(), probe)), 'HYSTERIA2_PORT_CONFLICT');
  const mismatch = certificate(dir, 'other.example.test');
  assert.equal(await codeOf(() => installPlan({ ...base, hysteria2Cert: mismatch.cert, hysteria2Key: mismatch.key }, target(), probe)), 'HYSTERIA2_CERT_NAME_MISMATCH');
  const plan = installPlan(base, target(), probe);
  assert.equal(plan.stack, 'hysteria2');
  assert.equal(plan.port, 0);
  const script = generateInstallScript(plan, 'c'.repeat(32), {
    certificatePem: readFileSync(material.cert, 'utf8'), keyPem: readFileSync(material.key, 'utf8'),
    certificateSha256: plan.hysteria2!.certificateSha256, keySha256: plan.hysteria2!.keySha256
  });
  assert.equal(script.includes("XRAY_PORT=''"), true);
  assert.equal(decodedConfig(script).inbounds.some(inbound => inbound.protocol === 'vless'), false);
});

test('an adopted node cannot gain Hysteria2 through setup', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-'));
  const material = certificate(dir, 'hy2.example.test');
  const probe = blankProbe();
  probe.loadState = 'loaded';
  probe.service = 'active';
  probe.layout = 'single-file';
  probe.config = { inbounds: [realityInbound()] };
  probe.version = 'Xray 26.11.9';
  let executions = 0;
  const transport: InstallTransport = {
    resolve: alias => ({ alias, host: '192.0.2.10', user: 'root', port: 25281 }),
    probe: () => structuredClone(probe),
    receipt: () => 'absent',
    execute: () => { executions += 1; return { status: 0, stdout: '' }; }
  };
  const actual = await codeOf(() => runSetup({
    command: 'setup', nodeId: 'blank', hysteria2Port: 2443, hysteria2ServerName: 'hy2.example.test',
    hysteria2Cert: material.cert, hysteria2Key: material.key
  }, dir, transport));
  assert.equal(actual, 'HYSTERIA2_REQUIRES_HYSTERIA2_COMMAND');
  assert.equal(executions, 0);
});

test('attach plan does not change REALITY and apply appends one inbound', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-attach-'));
  const material = certificate(dir, 'hy2.example.test');
  const config = { inbounds: [realityInbound()], outbounds: [{ protocol: 'freedom', tag: 'direct' }] };
  const node = join(dir, 'local/private/cli-nodes/adopted');
  mkdirSync(node, { recursive: true });
  const savedTarget = { alias: 'adopted', host: '192.0.2.20', user: 'root', port: 22 };
  let current = structuredClone(config);
  let listeners = ['0.0.0.0:8443'];
  let applied = 0;
  const probe = (): Probe => ({
    loadState: 'loaded', service: 'active', user: 'vcp', group: 'vcp', version: 'Xray 26.11.9',
    configPath: '/usr/local/etc/xray/config.json', permissions: { uid: 0, gid: 0, mode: '0o640' },
    config: structuredClone(current), listeners: [...listeners], diskMatchesRunning: true, layout: 'single-file', sshListenPort: 22
  });
  writeFileSync(join(node, 'state.local.json'), JSON.stringify({
    schemaVersion: 'vpncp-adoption-v1', nodeId: 'adopted', target: savedTarget, hash: configDigest(config), probe: probe()
  }));
  const transport: AdoptionTransport = {
    resolve: alias => ({ alias, host: savedTarget.host, user: savedTarget.user, port: savedTarget.port }),
    probe,
    applyHysteria: (_target, payload) => {
      applied += 1;
      const before = JSON.stringify(config.inbounds[0]);
      const next = payload.next as { inbounds: unknown[] };
      assert.equal(JSON.stringify(next.inbounds[0]), before);
      current = payload.next as typeof current;
      listeners = ['0.0.0.0:8443', '0.0.0.0:2443'];
      return { status: 'ROUTEQUAY_HYSTERIA_APPLIED' };
    }
  };
  const flags = { command: 'hysteria2' as const, nodeId: 'adopted', port: 2443, serverName: 'hy2.example.test', cert: material.cert, key: material.key };
  const planned = await runHysteriaAttach({ ...flags, plan: true }, dir, transport);
  assert.equal(planned.status, 'planned');
  assert.equal(applied, 0);
  assert.equal(JSON.stringify(planned).includes('BEGIN CERTIFICATE'), false);
  assert.equal(JSON.stringify(current.inbounds[0]), JSON.stringify(config.inbounds[0]));
  const approval = await codeOf(() => runHysteriaAttach(flags, dir, transport));
  assert.equal(approval, 'HYSTERIA2_APPROVAL_REQUIRED');
  const appliedResult = await runHysteriaAttach({ ...flags, apply: true }, dir, transport);
  assert.equal(appliedResult.status, 'hysteria2-added');
  assert.equal(applied, 1);
  assert.equal(JSON.stringify(current.inbounds[0]), JSON.stringify(config.inbounds[0]));
  assert.equal((current.inbounds[0] as { streamSettings: { realitySettings: { minClientVer: string } } }).streamSettings.realitySettings.minClientVer, '26.3.27');
  assert.equal((current.inbounds[1] as { tag: string }).tag, 'vpncp-hysteria2');
  const human = renderHumanResult(appliedResult);
  assert.equal(/hysteria2:\/\//.test(human), false);
  assert.equal(human.includes('BEGIN CERTIFICATE'), false);
  assert.equal(existsSync(join(node, 'hysteria2-operation.local.json')), false);
  const files = appliedResult.outputFiles as Array<{ path: string }>;
  assert.equal(files.length, 3);
  assert.equal(files.every(file => human.includes(file.path)), true);
  const profilePath = files.find(file => file.path.endsWith('.yaml'))?.path;
  assert.ok(profilePath);
  const profile = readFileSync(profilePath, 'utf8');
  const leaf = hysteriaCertificateFingerprint(readFileSync(material.cert, 'utf8'));
  assert.match(profile, new RegExp(`fingerprint: "${leaf}"`));
  assert.match(profile, /skip-cert-verify: false/);
  assert.equal(profile.includes('BEGIN CERTIFICATE'), false);
  assert.equal(human.includes(leaf), false);
});

test('export pins the server leaf without --hysteria2-ca and does not overwrite different bytes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-export-'));
  const material = certificate(dir, 'hy2.example.test');
  const other = certificate(dir, 'ca.example.test');
  const leaf = hysteriaCertificateFingerprint(readFileSync(material.cert, 'utf8'));
  const override = hysteriaCertificateFingerprint(readFileSync(other.cert, 'utf8'));
  assert.notEqual(leaf, override);
  const hysteria = hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' });
  const config = { inbounds: [realityInbound(), hysteria], outbounds: [{ protocol: 'freedom', tag: 'direct' }] };
  const node = join(dir, 'local/private/cli-nodes/adopted');
  mkdirSync(node, { recursive: true });
  const savedTarget = { alias: 'adopted', host: '192.0.2.20', user: 'root', port: 22 };
  let liveFingerprint: string | undefined = leaf;
  const probe = (): Probe => ({
    loadState: 'loaded', service: 'active', user: 'vcp', group: 'vcp', version: 'Xray 26.11.9',
    configPath: '/usr/local/etc/xray/config.json', permissions: { uid: 0, gid: 0, mode: '0o640' },
    config: structuredClone(config), listeners: ['0.0.0.0:8443', '0.0.0.0:2443'], diskMatchesRunning: true,
    layout: 'single-file', sshListenPort: 22,
    ...(liveFingerprint ? { hysteria2CertificateFingerprint: liveFingerprint } : {})
  });
  writeFileSync(join(node, 'state.local.json'), JSON.stringify({
    schemaVersion: 'vpncp-adoption-v1', nodeId: 'adopted', target: savedTarget, hash: configDigest(config), probe: probe()
  }));
  const transport: AdoptionTransport = {
    resolve: alias => ({ alias, host: savedTarget.host, user: savedTarget.user, port: savedTarget.port }),
    probe
  };
  const uriPath = join(node, 'hysteria2-2-user-1.udp-hysteria2.txt');
  const pinOf = (path: string): string => {
    const query = new URL(readFileSync(path, 'utf8').trim()).searchParams;
    assert.equal(query.get('sni'), 'hy2.example.test');
    assert.equal(query.get('insecure'), null);
    assert.equal(query.has('pinSHA256'), true);
    return query.get('pinSHA256') ?? '';
  };
  const exported = runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2' }, dir, transport);
  assert.equal(exported.status, 'exported');
  assert.equal(pinOf(uriPath), leaf);
  assert.equal(renderHumanResult(exported).includes(leaf), false);
  assert.equal(/hysteria2:\/\//.test(renderHumanResult(exported)), false);
  assert.equal(runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2' }, dir, transport).status, 'unchanged');
  const qr = runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2-qr' }, dir, transport);
  assert.equal(qr.status, 'exported');
  assert.equal(runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2-qr' }, dir, transport).status, 'unchanged');
  const dual = runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual' }, dir, transport);
  assert.equal(dual.status, 'exported');
  const dualPath = (dual.outputFiles as Array<{ path: string }>).find(file => file.path.endsWith('.yaml'))?.path;
  assert.ok(dualPath);
  const pinned = readFileSync(dualPath, 'utf8');
  assert.match(pinned, new RegExp(`fingerprint: "${leaf}"`));
  assert.match(pinned, /skip-cert-verify: false/);
  assert.equal(pinned.includes('skip-cert-verify: true'), false);
  assert.equal(pinned.includes('ca-str:'), false);
  assert.equal(pinned.includes('BEGIN CERTIFICATE'), false);
  assert.equal(readFileSync(join(node, 'hysteria2-certificate.sha256'), 'utf8').trim(), leaf);
  assert.equal(runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual' }, dir, transport).status, 'unchanged');
  const human = renderHumanResult(dual);
  assert.equal(/hysteria2:\/\//.test(human), false);
  assert.equal(human.includes('BEGIN CERTIFICATE'), false);
  assert.equal(human.includes(leaf), false);
  writeFileSync(join(node, 'hysteria2-2-user-1.udp-hysteria2.txt'), 'different\n');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2' }, dir, transport)), 'OUTPUT_EXISTS');
  const stale = pinned.replace(`    fingerprint: "${leaf}"\n`, '');
  writeFileSync(dualPath, stale);
  assert.equal(/^\s+fingerprint:/m.test(readFileSync(dualPath, 'utf8')), false);
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual' }, dir, transport)), 'OUTPUT_EXISTS');
  assert.equal(/^\s+fingerprint:/m.test(readFileSync(dualPath, 'utf8')), false);
  const pulled = runAdoption({ command: 'pull', nodeId: 'adopted' }, dir, transport);
  assert.equal(pinOf(uriPath), leaf);
  assert.match(readFileSync(dualPath, 'utf8'), new RegExp(`fingerprint: "${leaf}"`));
  assert.equal(/hysteria2:\/\//.test(renderHumanResult(pulled)), false);
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual', hysteria2Ca: material.key }, dir, transport)), 'HYSTERIA2_CERT_UNAVAILABLE');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual', hysteria2Ca: other.cert }, dir, transport)), 'OUTPUT_EXISTS');
  assert.match(readFileSync(dualPath, 'utf8'), new RegExp(`fingerprint: "${leaf}"`));
  const overridden = runAdoption({ command: 'pull', nodeId: 'adopted', hysteria2Ca: other.cert }, dir, transport);
  assert.match(readFileSync(dualPath, 'utf8'), new RegExp(`fingerprint: "${override}"`));
  assert.match(readFileSync(dualPath, 'utf8'), /skip-cert-verify: false/);
  assert.equal(readFileSync(join(node, 'hysteria2-certificate.sha256'), 'utf8').trim(), leaf);
  assert.equal(/hysteria2:\/\//.test(renderHumanResult(overridden)), false);
  assert.equal(renderHumanResult(overridden).includes(override), false);
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual' }, dir, transport)), 'OUTPUT_EXISTS');
  assert.match(readFileSync(dualPath, 'utf8'), new RegExp(`fingerprint: "${override}"`));
  assert.equal(pinOf(uriPath), override);
  liveFingerprint = undefined;
  const { unlinkSync } = await import('node:fs');
  unlinkSync(join(node, 'hysteria2-certificate.sha256'));
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'mihomo-dual' }, dir, transport)), 'HYSTERIA2_CERT_UNAVAILABLE');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2' }, dir, transport)), 'HYSTERIA2_CERT_UNAVAILABLE');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2-qr' }, dir, transport)), 'HYSTERIA2_CERT_UNAVAILABLE');
  assert.equal(pinOf(uriPath), override);
});


test('Hysteria2 single-format export --out matches REALITY file-or-directory semantics', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-out-'));
  const material = certificate(dir, 'hy2.example.test');
  const leaf = hysteriaCertificateFingerprint(readFileSync(material.cert, 'utf8'));
  const hysteria = hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' });
  const config = { inbounds: [realityInbound(), hysteria], outbounds: [{ protocol: 'freedom', tag: 'direct' }] };
  const node = join(dir, 'local/private/cli-nodes/adopted');
  mkdirSync(node, { recursive: true });
  const savedTarget = { alias: 'adopted', host: '192.0.2.20', user: 'root', port: 22 };
  const probe = (): Probe => ({
    loadState: 'loaded', service: 'active', user: 'vcp', group: 'vcp', version: 'Xray 26.11.9',
    configPath: '/usr/local/etc/xray/config.json', permissions: { uid: 0, gid: 0, mode: '0o640' },
    config: structuredClone(config), listeners: ['0.0.0.0:8443', '0.0.0.0:2443'], diskMatchesRunning: true,
    layout: 'single-file', sshListenPort: 22, hysteria2CertificateFingerprint: leaf
  });
  writeFileSync(join(node, 'state.local.json'), JSON.stringify({
    schemaVersion: 'vpncp-adoption-v1', nodeId: 'adopted', target: savedTarget, hash: configDigest(config), probe: probe()
  }));
  const transport: AdoptionTransport = {
    resolve: alias => ({ alias, host: savedTarget.host, user: savedTarget.user, port: savedTarget.port }),
    probe
  };
  const uriName = 'hysteria2-2-user-1.udp-hysteria2.txt';
  const defaultUri = join(node, uriName);
  assert.equal(runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2' }, dir, transport).status, 'exported');
  const defaultBytes = readFileSync(defaultUri);
  const handoff = join(dir, 'h2-out');
  mkdirSync(handoff);
  const dirExport = runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2', out: handoff }, dir, transport);
  assert.equal(dirExport.status, 'exported');
  assert.equal(dirExport.outputFile, join(handoff, uriName));
  assert.equal(Buffer.compare(readFileSync(join(handoff, uriName)), defaultBytes), 0);
  assert.equal(Buffer.compare(readFileSync(defaultUri), defaultBytes), 0);
  assert.equal(runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2', out: handoff }, dir, transport).status, 'unchanged');
  const fileOut = join(dir, 'custom-h2.uri.txt');
  const fileExport = runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2', out: fileOut }, dir, transport);
  assert.equal(fileExport.status, 'exported');
  assert.equal(fileExport.outputFile, fileOut);
  assert.equal(Buffer.compare(readFileSync(fileOut), defaultBytes), 0);
  assert.equal(existsSync(fileOut), true);
  const missingParent = join(dir, 'no-such-dir', 'file.txt');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2', out: missingParent }, dir, transport)), 'PRIVATE_STORAGE_UNAVAILABLE');
  assert.equal(existsSync(join(dir, 'no-such-dir')), false);
  writeFileSync(join(handoff, uriName), 'different-bytes\n');
  assert.equal(await codeOf(() => runAdoption({ command: 'export', nodeId: 'adopted', to: 'hysteria2', out: handoff }, dir, transport)), 'OUTPUT_EXISTS');
  assert.equal(readFileSync(join(handoff, uriName), 'utf8'), 'different-bytes\n');
  // pull --out still requires an existing directory
  assert.equal(await codeOf(() => runAdoption({ command: 'pull', nodeId: 'adopted', out: join(dir, 'missing-pull-dir') }, dir, transport)), 'OUTPUT_DIRECTORY_MISSING');
});
test('remote append refuses a REALITY mutation and accepts an append', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-py-'));
  const material = certificate(dir, 'hy2.example.test');
  const configPath = join(dir, 'config.json');
  const baseline = { inbounds: [realityInbound()], outbounds: [{ protocol: 'freedom', tag: 'direct' }] };
  writeFileSync(configPath, JSON.stringify(baseline));
  const added = hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' });
  const mutated = structuredClone(baseline) as { inbounds: Array<{ streamSettings?: { realitySettings?: { privateKey?: string } } }> };
  mutated.inbounds[0]!.streamSettings!.realitySettings!.privateKey = 'm'.repeat(43);
  mutated.inbounds.push(added as never);
  const refused = runPython({
    jobId: 'a'.repeat(32), port: 2443, configPath, baseline, next: mutated,
    certificatePem: readFileSync(material.cert, 'utf8'), keyPem: readFileSync(material.key, 'utf8'),
    certificatePath: join(dir, 'vpncp-hysteria2.crt'), keyPath: join(dir, 'vpncp-hysteria2.key'), receiptDir: join(dir, 'receipt-refused')
  });
  assert.equal(refused.stdout.trim(), 'ROUTEQUAY_HYSTERIA_REFUSED');
  assert.equal(readFileSync(configPath, 'utf8'), JSON.stringify(baseline));
  const next = structuredClone(baseline) as { inbounds: unknown[] };
  next.inbounds.push(added);
  const applied = runPython({
    jobId: 'b'.repeat(32), port: 2443, configPath, baseline, next,
    certificatePem: readFileSync(material.cert, 'utf8'), keyPem: readFileSync(material.key, 'utf8'),
    certificatePath: join(dir, 'vpncp-hysteria2.crt'), keyPath: join(dir, 'vpncp-hysteria2.key'), receiptDir: join(dir, 'receipt-applied')
  });
  assert.equal(applied.stdout.trim(), 'ROUTEQUAY_HYSTERIA_APPLIED');
  const written = JSON.parse(readFileSync(configPath, 'utf8')) as { inbounds: unknown[] };
  assert.equal(JSON.stringify(written.inbounds[0]), JSON.stringify(baseline.inbounds[0]));
  assert.equal((written.inbounds[1] as { tag: string }).tag, 'vpncp-hysteria2');
});

test('harden adds the UDP allow and keeps the TCP allow', () => {
  const driver = `
import importlib.util, json, sys, copy
path = sys.argv[1]
spec = importlib.util.spec_from_file_location('host_harden', path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
state = {
  "nftPresent": True, "chains": [], "ufwPresent": True, "ufwActive": False, "ufwDefault": "allow", "ufwRules": [],
  "firewalldPresent": True, "firewalldActive": False, "firewalldServices": [], "firewalldPorts": [], "firewalldRich": [],
  "sshConnection": "203.0.113.10 50000 192.0.2.20 22", "currentAuth": "publickey", "authorizedKeys": True,
  "sshd": {"port":"22","passwordauthentication":"yes","kbdinteractiveauthentication":"yes","challengeresponseauthentication":"yes","pubkeyauthentication":"yes"},
  "listeners": ["0.0.0.0:22", "0.0.0.0:8443"], "udpListeners": ["0.0.0.0:2443"], "xrayActive": True, "sshUnit": "ssh", "files": {}, "calls": []
}
request = {"mode":"plan","cidrs":["203.0.113.10/32"],"sshPort":22,"xrayPorts":[8443],"xrayUdpPorts":[2443]}
host = mod.FixtureHost(copy.deepcopy(state))
planned = mod.plan_host(host, request)
applied_host = mod.FixtureHost(copy.deepcopy(state))
applied = mod.apply_host(applied_host, {**request, "mode":"apply", "expectedFirewallHash": planned["firewallHash"]})
rules = [rule for chain in applied_host.state["chains"] for rule in chain["rules"]]
print(json.dumps({
  "blockers": planned["blockers"],
  "udp": planned["xrayUdpPorts"],
  "tcp": planned["xrayPorts"],
  "ok": applied["ok"],
  "ports": sorted([[rule.get("port"), rule.get("transport") or "tcp"] for rule in rules if rule.get("port")]),
  "deleted": any(call[1] in ("delete", "flush") for call in applied_host.state["calls"] if call and call[0] == "nft")
}))
`;
  const result = spawnSync('python3', ['-c', driver, join(import.meta.dirname, '../../../packages/core/src/host-harden.py')], {
    encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }
  });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout) as { blockers: string[]; udp: number[]; tcp: number[]; ok: boolean; ports: Array<[number, string]>; deleted: boolean };
  assert.deepEqual(report.blockers, []);
  assert.deepEqual(report.tcp, [8443]);
  assert.deepEqual(report.udp, [2443]);
  assert.equal(report.ok, true);
  assert.equal(report.deleted, false);
  assert.deepEqual(report.ports.filter(item => item[0] === 8443 || item[0] === 2443).sort(), [[2443, 'udp'], [8443, 'tcp']]);
});

function runPython(payload: unknown) {
  return spawnSync('python3', [scriptPath], {
    encoding: 'utf8',
    env: {
      ...process.env, PYTHONDONTWRITEBYTECODE: '1', ROUTEQUAY_HYSTERIA_LOCAL: '1',
      ROUTEQUAY_HYSTERIA_PAYLOAD: Buffer.from(JSON.stringify(payload)).toString('base64')
    }
  });
}
