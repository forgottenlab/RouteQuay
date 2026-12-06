import test from 'node:test';
import assert from 'node:assert/strict';
import { clientConnectionSpec, validateClientExportFields } from '../src/client-connection.ts';
import { hysteria2ConnectionSpec, renderHysteria2QrPng, renderHysteria2Uri } from '../src/hysteria2-client.ts';
import { renderMihomoDualProfile } from '../src/mihomo-yaml.ts';

const password = 'fixture-auth-value-0001';

function reality() {
  const validated = validateClientExportFields({
    network: 'raw', flow: 'xtls-rprx-vision', serverNames: ['www.example.org'], shortIds: ['abcdef12'], decryption: 'none'
  });
  assert.equal(validated.ok, true);
  if (!validated.ok) throw new Error('fixture');
  return clientConnectionSpec({
    nodeId: 'node-a', clientRef: 'inbound-1-client-1', server: '192.0.2.10', port: 8443,
    uuid: '11111111-1111-4111-8111-111111111111', publicKey: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN12', ...validated
  });
}

function hysteria() {
  return hysteria2ConnectionSpec({
    nodeId: 'node-a', userRef: 'hysteria2-2-user-1', server: '192.0.2.10', port: 2443,
    password, serverName: 'hy2.example.test'
  });
}

test('hysteria2 URI is labeled and does not disable certificate checks', () => {
  const uri = renderHysteria2Uri(hysteria());
  assert.match(uri, /^hysteria2:\/\//);
  assert.match(uri, /@192\.0\.2\.10:2443\?/);
  assert.match(uri, /sni=hy2\.example\.test/);
  assert.match(uri, /alpn=h3/);
  assert.equal(uri.includes('insecure=1'), false);
  const png = renderHysteria2QrPng(hysteria());
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('Mihomo pins a supplied certificate fingerprint without skipping verification', () => {
  const fingerprint = 'ab'.repeat(32);
  const yaml = renderMihomoDualProfile(reality(), hysteria2ConnectionSpec({
    ...hysteria(), certificateFingerprint: fingerprint
  }));
  assert.match(yaml, new RegExp(`fingerprint: "${fingerprint}"`));
  assert.match(yaml, /skip-cert-verify: false/);
  assert.equal(yaml.includes('skip-cert-verify: true'), false);
  assert.equal(yaml.includes('ca-str:'), false);
  assert.equal(yaml.includes('BEGIN CERTIFICATE'), false);
  assert.equal(yaml.includes(fingerprint), true);
});

test('dual Mihomo profile keeps REALITY ML-KEM and omits fingerprint unless the caller supplies one', () => {
  const yaml = renderMihomoDualProfile(reality(), hysteria());
  assert.match(yaml, /TCP\/REALITY/);
  assert.match(yaml, /UDP\/Hysteria2/);
  assert.match(yaml, /type: "hysteria2"/);
  assert.match(yaml, /type: "vless"/);
  assert.match(yaml, /rq-node-a-dual-select/);
  assert.match(yaml, /support-x25519mlkem768: true/);
  assert.match(yaml, /skip-cert-verify: false/);
  assert.equal(yaml.includes('skip-cert-verify: true'), false);
  assert.equal(/^\s+fingerprint:/m.test(yaml), false);
  assert.equal(yaml.includes('ca-str:'), false);
  assert.equal(yaml.includes('BEGIN CERTIFICATE'), false);
  assert.equal(yaml.includes('minClientVer'), false);
  assert.match(yaml, /MATCH,rq-node-a-dual-select/);
});
