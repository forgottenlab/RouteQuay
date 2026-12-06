import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { managedXrayListeners, managedXrayPorts } from '../src/host-harden.ts';
import { redactSensitiveText } from '../src/redaction.ts';
import { readLiveInboundIdentity } from '../src/xray-inbound.ts';
import {
  HysteriaConfigError, hysteria2Inbound, hysteriaCertificateFingerprint, managedHysteriaUdpPorts, parseInstallStack,
  readHysteriaMaterial, realityInboundUnchanged
} from '../src/xray-hysteria.ts';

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

test('default stack is reality and unknown stacks are rejected', () => {
  assert.equal(parseInstallStack(undefined), 'reality');
  assert.equal(parseInstallStack('reality+hysteria2'), 'reality+hysteria2');
  assert.throws(() => parseInstallStack('auto'), /OPTION_VALUE_INVALID/);
});

test('managed listeners keep REALITY on TCP and Hysteria2 on UDP', () => {
  const hysteria = hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' });
  const config = { inbounds: [realityInbound(), hysteria] };
  assert.deepEqual(managedXrayPorts(config), [8443]);
  assert.deepEqual(managedHysteriaUdpPorts(config), [2443]);
  assert.deepEqual(managedXrayListeners(config), [
    { port: 8443, transport: 'tcp' },
    { port: 2443, transport: 'udp' }
  ]);
  assert.equal(readLiveInboundIdentity(config, 0)?.inboundRef, 'inbound-1');
  assert.equal(readLiveInboundIdentity(config, 1), undefined);
  const settings = hysteria.settings as { users: unknown[]; clients?: unknown };
  assert.equal('clients' in settings, false);
  assert.equal(Array.isArray(settings.users), true);
});

test('append refuses a REALITY byte change', () => {
  const baseline = { inbounds: [realityInbound()] };
  const changed = { inbounds: [realityInbound(), hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' })] };
  (changed.inbounds[0] as { streamSettings: { realitySettings: { privateKey: string } } }).streamSettings.realitySettings.privateKey = 'm'.repeat(43);
  assert.equal(realityInboundUnchanged(baseline, changed), false);
  const added = { inbounds: [realityInbound(), hysteria2Inbound({ port: 2443, serverName: 'hy2.example.test', user: 'user-1', auth: 'fixture-auth-value-0001' })] };
  assert.equal(realityInboundUnchanged(baseline, added), true);
  assert.equal(JSON.stringify(added.inbounds[0]), JSON.stringify(baseline.inbounds[0]));
});

test('a multi-attribute subject still matches its IP SAN and DNS SAN', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-name-'));
  const cert = join(dir, 'leaf.crt');
  const key = join(dir, 'leaf.key');
  const result = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
    '-days', '30', '-subj', '/CN=192.0.2.10/O=RouteQuay Fixture/C=US',
    '-addext', 'subjectAltName=IP:192.0.2.10,DNS:hy2.example.test'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readHysteriaMaterial(cert, key, '192.0.2.10').certificateSha256.length, 64);
  assert.equal(readHysteriaMaterial(cert, key, 'hy2.example.test').keySha256.length, 64);
  for (const name of ['other.example.test', '192.0.2.1']) {
    assert.throws(() => readHysteriaMaterial(cert, key, name), (error: unknown) => error instanceof HysteriaConfigError && error.code === 'HYSTERIA2_CERT_NAME_MISMATCH');
  }
  const pem = readHysteriaMaterial(cert, key, 'hy2.example.test').certificatePem;
  assert.match(hysteriaCertificateFingerprint(pem), /^[0-9a-f]{64}$/);
  assert.throws(() => hysteriaCertificateFingerprint(readHysteriaMaterial(cert, key, 'hy2.example.test').keyPem), (error: unknown) => error instanceof HysteriaConfigError && error.code === 'HYSTERIA2_CERT_UNAVAILABLE');
});

test('the adoption probe pins the leaf DER and does not open a key or a symlink', () => {
  const source = readFileSync(new URL('../src/xray-adoption-probe.py', import.meta.url), 'utf8');
  const helper = source.slice(0, source.indexOf('def probe('));
  const dir = mkdtempSync(join(tmpdir(), 'rq-hy2-probe-'));
  const cert = join(dir, 'leaf.crt');
  const key = join(dir, 'leaf.key');
  const link = join(dir, 'leaf.link');
  const result = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert,
    '-days', '30', '-subj', '/CN=192.0.2.10/O=RouteQuay Fixture/C=US',
    '-addext', 'subjectAltName=IP:192.0.2.10'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  symlinkSync(cert, link);
  const script = `${helper}
import json, sys
config = {'inbounds': [{'tag': 'vpncp-hysteria2', 'protocol': 'hysteria', 'streamSettings': {'tlsSettings': {'certificates': [{'certificateFile': sys.argv[1]}]}}}]}
print(json.dumps({
  'cert': certificate_fingerprint(open(sys.argv[2], encoding='utf-8').read()),
  'key': certificate_fingerprint(open(sys.argv[3], encoding='utf-8').read()),
  'file': read_hysteria_certificate_fingerprint(config),
  'link': read_hysteria_certificate_fingerprint({'inbounds': [{'tag': 'vpncp-hysteria2', 'protocol': 'hysteria', 'streamSettings': {'tlsSettings': {'certificates': [{'certificateFile': sys.argv[4]}]}}}]})
}))
`;
  const ran = spawnSync('python3', ['-c', script, cert, cert, key, link], { encoding: 'utf8' });
  assert.equal(ran.status, 0, ran.stderr);
  const parsed = JSON.parse(ran.stdout) as { cert: string | null; key: string | null; file: string | null; link: string | null };
  const leaf = hysteriaCertificateFingerprint(readFileSync(cert, 'utf8'));
  assert.equal(parsed.cert, leaf);
  assert.equal(parsed.file, leaf);
  assert.equal(parsed.key, null);
  assert.equal(parsed.link, null);
});

test('redacts hysteria2 URIs and auth fields', () => {
  const input = `link hysteria2://fixture-auth-value-0001@192.0.2.10:2443?sni=hy2.example.test&alpn=h3&pinSHA256=${'ab'.repeat(32)}#node auth: fixture-auth-value-0001`;
  const redacted = redactSensitiveText(input);
  assert.equal(redacted.includes('fixture-auth-value-0001'), false);
  assert.equal(redacted.includes('ab'.repeat(32)), false);
  assert.equal(redacted.includes('hysteria2://'), false);
  assert.match(redacted, /\[REDACTED_HYSTERIA2_URI\]/);
  assert.match(redacted, /\[REDACTED_HYSTERIA2_AUTH\]/);
});
