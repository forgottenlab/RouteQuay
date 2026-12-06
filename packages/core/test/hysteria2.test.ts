import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { managedXrayListeners, managedXrayPorts } from '../src/host-harden.ts';
import { redactSensitiveText } from '../src/redaction.ts';
import { readLiveInboundIdentity } from '../src/xray-inbound.ts';
import {
  hysteria2Inbound, managedHysteriaUdpPorts, parseInstallStack, realityInboundUnchanged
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

test('redacts hysteria2 URIs and auth fields', () => {
  const input = 'link hysteria2://fixture-auth-value-0001@192.0.2.10:2443?sni=hy2.example.test&alpn=h3#node auth: fixture-auth-value-0001';
  const redacted = redactSensitiveText(input);
  assert.equal(redacted.includes('fixture-auth-value-0001'), false);
  assert.equal(redacted.includes('hysteria2://'), false);
  assert.match(redacted, /\[REDACTED_HYSTERIA2_URI\]/);
  assert.match(redacted, /\[REDACTED_HYSTERIA2_AUTH\]/);
});
