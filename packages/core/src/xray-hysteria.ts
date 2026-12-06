import { createHash, createPrivateKey, randomBytes, X509Certificate } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { setupListenPortCode } from './xray-inbound.ts';

export class HysteriaConfigError extends Error {
  readonly code: string;
  readonly exitCode: number;
  constructor(code: string, exitCode = 3) {
    super(code);
    this.name = 'HysteriaConfigError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

// Xray 26.11.9 (infra/conf/hysteria.go, transport hysteriaSettings):
// protocol "hysteria", settings.version 2, settings.users[].auth is the password
// string. "clients" is only an alias that replaces "users"; RouteQuay writes
// "users" so the field is not a VLESS clients[].id. The QUIC listen port is UDP.
// streamSettings.network is "hysteria", security is "tls", hysteriaSettings.version
// is 2, and tlsSettings carries the operator certificate plus ALPN h3.
export const hysteria2Tag = 'vpncp-hysteria2';
export const hysteria2CertPath = '/usr/local/etc/xray/vpncp-hysteria2.crt';
export const hysteria2KeyPath = '/usr/local/etc/xray/vpncp-hysteria2.key';
export const installStacks = ['reality', 'hysteria2', 'reality+hysteria2'] as const;
export type InstallStack = (typeof installStacks)[number];
export const hysteriaUserRefPattern = /^hysteria2-[1-9]\d*-user-[1-9]\d*$/;
const serverNamePattern = /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?$/;
const emailPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const maxMaterialBytes = 64 * 1024;

export type HysteriaMaterial = {
  certificatePem: string;
  keyPem: string;
  certificateSha256: string;
  keySha256: string;
};

export type HysteriaPlanFields = {
  port: number;
  serverName: string;
  user: string;
  listen: 'udp';
  certificate: 'provided';
  certificateSha256: string;
  keySha256: string;
  cloudSecurityGroup: 'add-udp-do-not-delete-tcp';
  hostFirewall: 'unchanged-until-harden';
};

export type HysteriaUserCandidate = {
  ref: string;
  inboundIndex: number;
  userIndex: number;
  port: number;
  serverName: string;
  auth: string;
  email: string;
};

export function parseInstallStack(value: string | undefined): InstallStack {
  if (value === undefined) return 'reality';
  if ((installStacks as readonly string[]).includes(value)) return value as InstallStack;
  throw new HysteriaConfigError('OPTION_VALUE_INVALID', 2);
}

export function stackIncludesHysteria(stack: InstallStack): boolean {
  return stack !== 'reality';
}

export function stackIncludesReality(stack: InstallStack): boolean {
  return stack !== 'hysteria2';
}

export function generateHysteriaAuth(): string {
  return randomBytes(24).toString('base64url');
}

export function hysteriaUserRef(inboundIndex: number, userIndex: number): string {
  return `hysteria2-${inboundIndex + 1}-user-${userIndex + 1}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function fail(code: string, exitCode = 3): never {
  throw new HysteriaConfigError(code, exitCode);
}

export function hysteriaServerNameCode(serverName: string): string | undefined {
  return serverNamePattern.test(serverName) ? undefined : 'HYSTERIA2_SERVER_NAME_INVALID';
}

export function hysteriaUserNameCode(user: string): string | undefined {
  return emailPattern.test(user) ? undefined : 'HYSTERIA2_USER_INVALID';
}

function readMaterialFile(path: string): string {
  if (typeof path !== 'string' || path.length < 1 || path.length > 240 || path !== path.trim()
      || path.startsWith('-') || /[\u0000-\u001f]/.test(path)) fail('HYSTERIA2_CERT_UNAVAILABLE');
  let stat;
  try { stat = lstatSync(path); }
  catch { fail('HYSTERIA2_CERT_UNAVAILABLE'); }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size < 1 || stat.size > maxMaterialBytes) fail('HYSTERIA2_CERT_UNAVAILABLE');
  return readFileSync(path, 'utf8');
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function certificateNames(certificate: X509Certificate): string[] {
  const names: string[] = [];
  const alt = certificate.subjectAltName ?? '';
  for (const part of alt.split(',')) {
    const dns = /^\s*DNS:(.+?)\s*$/i.exec(part);
    if (dns?.[1] && !/\s/.test(dns[1])) names.push(dns[1]);
    const ip = /^\s*IP Address:(.+?)\s*$/i.exec(part) ?? /^\s*IP:(.+?)\s*$/i.exec(part);
    if (ip?.[1] && !/\s/.test(ip[1])) names.push(ip[1]);
  }
  // Node prints one attribute per line (`CN=name\nO=Org`). A comma-separated
  // subject is accepted too. The value stops at the next attribute.
  for (const line of (certificate.subject ?? '').split(/\r?\n/)) {
    for (const part of line.split(',')) {
      const match = /^\s*CN\s*=\s*(.*?)\s*$/.exec(part);
      if (match?.[1]) names.push(match[1]);
    }
  }
  return names;
}

export const hysteriaCertificateFingerprintName = 'hysteria2-certificate.sha256';

export function readHysteriaCertificateFile(path: string): string {
  const pem = readMaterialFile(path);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pem) || !pem.includes('-----BEGIN CERTIFICATE-----')) fail('HYSTERIA2_CERT_UNAVAILABLE');
  return pem;
}

export function hysteriaCertificateFingerprint(pem: string): string {
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pem) || !pem.includes('-----BEGIN CERTIFICATE-----')) {
    fail('HYSTERIA2_CERT_UNAVAILABLE');
  }
  let certificate: X509Certificate;
  try { certificate = new X509Certificate(pem); }
  catch { fail('HYSTERIA2_CERT_UNAVAILABLE'); }
  return createHash('sha256').update(certificate.raw).digest('hex');
}

export function readHysteriaMaterial(certPath: string, keyPath: string, serverName: string): HysteriaMaterial {
  if (hysteriaServerNameCode(serverName)) fail('HYSTERIA2_SERVER_NAME_INVALID');
  const certificatePem = readMaterialFile(certPath);
  const keyPem = readMaterialFile(keyPath);
  if (!certificatePem.includes('-----BEGIN CERTIFICATE-----') || !/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(keyPem)) {
    fail('HYSTERIA2_CERT_UNAVAILABLE');
  }
  let certificate: X509Certificate;
  try { certificate = new X509Certificate(certificatePem); }
  catch { fail('HYSTERIA2_CERT_UNAVAILABLE'); }
  let key;
  try { key = createPrivateKey(keyPem); }
  catch { fail('HYSTERIA2_CERT_UNAVAILABLE'); }
  if (!certificate.checkPrivateKey(key)) fail('HYSTERIA2_CERT_MISMATCH');
  if (Date.parse(certificate.validTo) <= Date.now()) fail('HYSTERIA2_CERT_EXPIRED');
  if (!certificateNames(certificate).includes(serverName)) fail('HYSTERIA2_CERT_NAME_MISMATCH');
  return { certificatePem, keyPem, certificateSha256: sha256(certificatePem), keySha256: sha256(keyPem) };
}

export function hysteriaPlanFields(port: number, serverName: string, user: string, material: HysteriaMaterial): HysteriaPlanFields {
  return {
    port, serverName, user, listen: 'udp', certificate: 'provided',
    certificateSha256: material.certificateSha256, keySha256: material.keySha256,
    cloudSecurityGroup: 'add-udp-do-not-delete-tcp', hostFirewall: 'unchanged-until-harden'
  };
}

export type HysteriaInboundInput = { port: number; serverName: string; user: string; auth: string };

export function hysteria2Inbound(input: HysteriaInboundInput): Record<string, unknown> {
  if (!Number.isInteger(input.port) || input.port < 1024 || input.port > 65535) fail('INSTALL_PORT_INVALID');
  if (hysteriaServerNameCode(input.serverName)) fail('HYSTERIA2_SERVER_NAME_INVALID');
  if (hysteriaUserNameCode(input.user)) fail('HYSTERIA2_USER_INVALID');
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(input.auth)) fail('HYSTERIA2_AUTH_INVALID');
  return {
    tag: hysteria2Tag,
    listen: '0.0.0.0',
    port: input.port,
    protocol: 'hysteria',
    settings: { version: 2, users: [{ auth: input.auth, email: input.user }] },
    streamSettings: {
      network: 'hysteria',
      security: 'tls',
      hysteriaSettings: { version: 2 },
      tlsSettings: {
        serverName: input.serverName,
        alpn: ['h3'],
        certificates: [{ certificateFile: hysteria2CertPath, keyFile: hysteria2KeyPath }]
      }
    }
  };
}

function userRecords(settings: Record<string, unknown>): unknown[] {
  if (Array.isArray(settings.users)) return settings.users;
  if (Array.isArray(settings.clients)) return settings.clients;
  return [];
}

function managedHysteriaInbound(inbound: unknown): inbound is Record<string, unknown> {
  if (!isRecord(inbound) || inbound.tag !== hysteria2Tag || inbound.protocol !== 'hysteria') return false;
  if (typeof inbound.listen === 'string' && ['127.0.0.1', '::1', 'localhost'].includes(inbound.listen)) return false;
  if (!Number.isInteger(inbound.port) || Number(inbound.port) < 1 || Number(inbound.port) > 65535) return false;
  if (!isRecord(inbound.settings) || inbound.settings.version !== 2) return false;
  if (!isRecord(inbound.streamSettings) || inbound.streamSettings.network !== 'hysteria' || inbound.streamSettings.security !== 'tls') return false;
  if (!isRecord(inbound.streamSettings.hysteriaSettings) || inbound.streamSettings.hysteriaSettings.version !== 2) return false;
  const tls = inbound.streamSettings.tlsSettings;
  if (!isRecord(tls) || typeof tls.serverName !== 'string' || !Array.isArray(tls.alpn) || !tls.alpn.includes('h3')) return false;
  return true;
}

export function hysteriaUserCandidates(config: unknown): HysteriaUserCandidate[] {
  if (!isRecord(config) || !Array.isArray(config.inbounds)) return [];
  const found: HysteriaUserCandidate[] = [];
  config.inbounds.forEach((inbound, inboundIndex) => {
    if (!managedHysteriaInbound(inbound) || !isRecord(inbound.settings)) return;
    const serverName = (inbound.streamSettings as Record<string, unknown>).tlsSettings;
    const name = isRecord(serverName) && typeof serverName.serverName === 'string' ? serverName.serverName : '';
    userRecords(inbound.settings).forEach((user, userIndex) => {
      if (!isRecord(user) || typeof user.auth !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(user.auth)) return;
      const email = typeof user.email === 'string' ? user.email : `user-${userIndex + 1}`;
      if (!emailPattern.test(email)) return;
      found.push({
        ref: hysteriaUserRef(inboundIndex, userIndex),
        inboundIndex, userIndex, port: Number(inbound.port), serverName: name, auth: user.auth, email
      });
    });
  });
  return found;
}

export type ManagedListen = { port: number; transport: 'tcp' | 'udp' };

export function managedHysteriaUdpPorts(config: unknown): number[] {
  return hysteriaUserCandidates(config).reduce<number[]>((ports, user) => {
    if (!ports.includes(user.port)) ports.push(user.port);
    return ports;
  }, []);
}

export function validateHysteriaListenPort(port: number, sshPort: number, listeners: readonly string[], realityPort?: number, sshEndpointPort?: number): void {
  const code = setupListenPortCode(port, sshPort, listeners, sshEndpointPort);
  if (code) fail(code);
  if (realityPort !== undefined && port === realityPort) fail('HYSTERIA2_PORT_CONFLICT');
}

export function realityInboundUnchanged(baseline: unknown, next: unknown): boolean {
  if (!isRecord(baseline) || !isRecord(next) || !Array.isArray(baseline.inbounds) || !Array.isArray(next.inbounds)) return false;
  if (next.inbounds.length !== baseline.inbounds.length + 1) return false;
  for (let index = 0; index < baseline.inbounds.length; index += 1) {
    if (JSON.stringify(baseline.inbounds[index]) !== JSON.stringify(next.inbounds[index])) return false;
  }
  const added = next.inbounds[next.inbounds.length - 1];
  return managedHysteriaInbound(added);
}

export const hysteriaUdpCloudNote = '先在云安全组追加这个 UDP 端口，不要删除已有的 TCP 放行。主机防火墙只通过 routequay harden --plan 查看；harden --apply 需要另一次明确确认，并且只追加。这条命令不创建、不覆盖、不删除云安全组规则，setup 也不改防火墙或 SSH。';

export type HysteriaAttachPayload = {
  jobId: string;
  port: number;
  configPath: string;
  baseline: unknown;
  next: unknown;
  certificatePem: string;
  keyPem: string;
  certificatePath: string;
  keyPath: string;
  receiptDir?: string;
};
export type HysteriaApplyStatus = 'ROUTEQUAY_HYSTERIA_APPLIED' | 'ROUTEQUAY_HYSTERIA_RESTORED' | 'ROUTEQUAY_HYSTERIA_REFUSED'
  | 'ROUTEQUAY_HYSTERIA_ROLLBACK_FAILED';
export type HysteriaApplyResult = { status: HysteriaApplyStatus | 'UNRECOGNIZED'; remoteExit?: number | null; errorType?: string };

export function buildHysteriaAttachScript(payload: HysteriaAttachPayload): string {
  if (!/^[a-f0-9]{32}$/.test(payload.jobId)) return '';
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
  const python = readFileSync(new URL('./xray-hysteria.py', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  return `#!/bin/bash
set -euo pipefail
umask 077
export ROUTEQUAY_HYSTERIA_PAYLOAD='${encoded}'
python3 - <<'PY'
${python}
PY
`;
}

const remoteErrorPattern = /^ROUTEQUAY_HYSTERIA_ERROR ([A-Za-z_][A-Za-z0-9_]{0,63})$/;

export function readHysteriaApplyResult(output: { stdout?: string | null; stderr?: string | null; status?: number | null }): HysteriaApplyResult {
  const marker = (output.stdout ?? '').trim();
  const allowed: HysteriaApplyStatus[] = ['ROUTEQUAY_HYSTERIA_APPLIED', 'ROUTEQUAY_HYSTERIA_RESTORED', 'ROUTEQUAY_HYSTERIA_REFUSED', 'ROUTEQUAY_HYSTERIA_ROLLBACK_FAILED'];
  let errorType: string | undefined;
  for (const line of (output.stderr ?? '').split(/\r?\n/)) {
    const match = remoteErrorPattern.exec(line.trim());
    if (match?.[1]) { errorType = match[1]; break; }
  }
  return {
    status: allowed.includes(marker as HysteriaApplyStatus) ? marker as HysteriaApplyStatus : 'UNRECOGNIZED',
    remoteExit: output.status ?? null,
    ...(errorType ? { errorType } : {})
  };
}
