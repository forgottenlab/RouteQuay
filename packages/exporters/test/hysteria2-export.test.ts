import test from 'node:test';
import assert from 'node:assert/strict';
import jsQRImport from 'jsqr';
import { PNG } from 'pngjs';
import { clientConnectionSpec, validateClientExportFields } from '../src/client-connection.ts';
import { hysteria2ConnectionSpec, renderHysteria2QrPng, renderHysteria2Uri } from '../src/hysteria2-client.ts';
import { renderMihomoDualProfile } from '../src/mihomo-yaml.ts';

type JsQr = (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null;
const jsQR = jsQRImport as unknown as JsQr;

function decodeQrPng(buffer: Buffer): string {
  const png = PNG.sync.read(buffer);
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  assert.ok(decoded, 'QR decode failed');
  return decoded.data;
}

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

test('hysteria2 URI and QR carry pinSHA256 and do not disable certificate checks', () => {
  const fingerprint = 'ab'.repeat(32);
  const pinned = hysteria2ConnectionSpec({ ...hysteria(), certificateFingerprint: fingerprint });
  const uri = renderHysteria2Uri(pinned);
  const query = new URL(uri).searchParams;
  assert.equal(query.get('sni'), 'hy2.example.test');
  assert.equal(query.get('alpn'), 'h3');
  assert.equal(query.get('pinSHA256'), fingerprint);
  assert.equal(query.get('insecure'), null);
  assert.equal(uri.includes('insecure'), false);
  const png = renderHysteria2QrPng(pinned);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(decodeQrPng(png), uri);
  assert.throws(() => renderHysteria2Uri(hysteria()), (error: unknown) => error instanceof Error && error.message === 'HYSTERIA2_CERT_UNAVAILABLE');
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
