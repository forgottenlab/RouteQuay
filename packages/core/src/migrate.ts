import { gunzipSync, gzipSync } from 'node:zlib';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { parseClientGroupFile, GroupStoreError } from './client-groups.ts';
import { validateOperatorConfig } from './operator-config.ts';
import { isLocalLabel } from './xray-client.ts';
import {
  AdoptionError, SSH_CONFIG_MAX_BYTES, tightenPrivateFile, withNodeLock, writeNewPrivateFile, writeOwnedPrivateBytes,
  writePrivateBytes, privateDirectory
} from './xray-adoption.ts';

export const MIGRATE_SCHEMA = 'routequay-migrate-v1';
const MANIFEST_PATH = 'routequay-migrate.json';
const ARCHIVE_NAME = 'routequay-state.tar.gz';
const BLOCK = 512;
const MAX_MEMBER_BYTES = 8 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;
const MAX_MEMBERS = 512;
const MAX_SSH_FILES = 32;
const nodeIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const clientFilePattern = /^inbound-[1-9]\d*-client-[1-9]\d*$/;
const userFilePattern = /^hysteria2-[1-9]\d*-user-[1-9]\d*$/;
const snapshotPattern = /^[0-9a-f]{64}\.snapshot\.local\.json$/;
const sshNamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const metadataSchema = 'routequay-client-metadata-v1';
const journalNames = new Set(['client-change.local.json', 'inbound-change.local.json', 'hysteria2-operation.local.json']);

export type MigrateKind =
  | 'manifest'
  | 'operator-config'
  | 'node-state'
  | 'client-metadata'
  | 'groups'
  | 'snapshot'
  | 'certificate-fingerprint'
  | 'client-export'
  | 'ssh-client';

export type MigrateAction = 'create' | 'unchanged' | 'replace' | 'conflict' | 'skip';

export type MigrateMemberView = {
  path: string;
  bytes: number;
  kind: MigrateKind;
  action?: MigrateAction;
  containsPrivateKey?: boolean;
  role?: 'ssh-private-key' | 'ssh-config' | 'known-hosts' | 'ssh-client';
};

export type MigrateView = {
  schemaVersion: 'vpncp-result-v1';
  operation: 'migrate-pack' | 'migrate-inspect' | 'migrate-import';
  nodeId: string;
  status: string;
  changed: boolean;
  checkedAt: string;
  rawSecretValuesEmitted: false;
  remoteContact: false;
  archive?: string;
  includesOperatorConfig: boolean;
  includesSshClientFiles: boolean;
  sshClientFiles: 'omitted' | 'included' | 'skipped' | 'imported' | 'absent';
  nodes: string[];
  members: MigrateMemberView[];
  conflicts: string[];
  nodeStateConflicts: string[];
  sshReferencesRewritten?: number;
  omitted?: { path: string; reason: 'in-progress-journal' | 'lock' | 'temporary' }[];
  omittedUnlisted?: number;
  code?: string;
};

type Payload = {
  path: string;
  body: Buffer;
  kind: Exclude<MigrateKind, 'manifest'>;
  nodeId?: string;
  containsPrivateKey?: boolean;
  role?: MigrateMemberView['role'];
};

type ManifestMember = {
  path: string;
  bytes: number;
  kind: Exclude<MigrateKind, 'manifest'>;
  containsPrivateKey?: boolean;
  role?: MigrateMemberView['role'];
};

type Manifest = {
  schemaVersion: typeof MIGRATE_SCHEMA;
  includesOperatorConfig: boolean;
  includesSshClientFiles: boolean;
  nodes: string[];
  members: ManifestMember[];
};

function missing(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT');
}

function viewBase(operation: MigrateView['operation'], nodes: string[]): MigrateView {
  return {
    schemaVersion: 'vpncp-result-v1', operation, nodeId: nodes.length === 1 ? nodes[0]! : '',
    status: 'checked', changed: false, checkedAt: new Date().toISOString(), rawSecretValuesEmitted: false, remoteContact: false,
    includesOperatorConfig: false, includesSshClientFiles: false, sshClientFiles: 'omitted', nodes, members: [],
    conflicts: [], nodeStateConflicts: []
  };
}

export function safeArchivePath(input: string): string | null {
  if (!input || input.length > 240 || input.includes('\\') || input.includes('\0')) return null;
  if (input.startsWith('/') || input.startsWith('./') || /^[A-Za-z]:/.test(input)) return null;
  const parts = input.split('/');
  if (parts.some(part => part.length === 0 || part === '.' || part === '..')) return null;
  return parts.join('/');
}

function classifyFile(nodeId: string, file: string): Exclude<MigrateKind, 'manifest' | 'operator-config' | 'ssh-client'> | null {
  if (!nodeIdPattern.test(nodeId)) return null;
  if (file === 'state.local.json') return 'node-state';
  if (file === 'clients.local.json') return 'client-metadata';
  if (file === 'groups.local.json') return 'groups';
  if (file === 'hysteria2-certificate.sha256') return 'certificate-fingerprint';
  if (snapshotPattern.test(file)) return 'snapshot';
  if (file === 'dual.tcp-reality+udp-hysteria2.mihomo-profile.yaml') return 'client-export';
  const dot = file.indexOf('.');
  if (dot <= 0) return null;
  const stem = file.slice(0, dot);
  const rest = file.slice(dot);
  if (clientFilePattern.test(stem)) {
    if (['.vless.txt', '.vless.png', '.mihomo-provider.yaml', '.mihomo-profile.yaml', '.sing-box.json'].includes(rest)) return 'client-export';
  }
  if (userFilePattern.test(stem)) {
    if (['.udp-hysteria2.txt', '.udp-hysteria2.png', '.udp-hysteria2.mihomo-profile.yaml'].includes(rest)) return 'client-export';
  }
  return null;
}

function classifyPayload(path: string): { kind: Exclude<MigrateKind, 'manifest'>; nodeId?: string } | null {
  const safe = safeArchivePath(path);
  if (!safe) return null;
  if (safe === 'config.json') return { kind: 'operator-config' };
  const ssh = /^ssh-client\/([^/]+)$/.exec(safe);
  if (ssh) return sshNamePattern.test(ssh[1]!) ? { kind: 'ssh-client' } : null;
  const node = /^local\/private\/cli-nodes\/([^/]+)\/([^/]+)$/.exec(safe);
  if (!node) return null;
  const kind = classifyFile(node[1]!, node[2]!);
  return kind ? { kind, nodeId: node[1] } : null;
}

function sshDescription(body: Buffer): { role: NonNullable<MigrateMemberView['role']>; containsPrivateKey: boolean } {
  const text = body.toString('utf8');
  if (text.includes('PRIVATE KEY')) return { role: 'ssh-private-key', containsPrivateKey: true };
  if (/^Host\s+\S+/m.test(text) || /\bHostName\s+\S+/.test(text)) return { role: 'ssh-config', containsPrivateKey: false };
  if (/\bssh-(?:ed25519|rsa|ecdsa)\b/.test(text)) return { role: 'known-hosts', containsPrivateKey: false };
  return { role: 'ssh-client', containsPrivateKey: false };
}

function assertAdoptionState(nodeId: string, body: Buffer): void {
  let parsed: unknown;
  try { parsed = JSON.parse(body.toString('utf8')); }
  catch { throw new AdoptionError('LOCAL_STATE_INVALID'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AdoptionError('LOCAL_STATE_INVALID');
  const record = parsed as Record<string, unknown>;
  if (record.schemaVersion !== 'vpncp-adoption-v1' || record.nodeId !== nodeId) throw new AdoptionError('LOCAL_STATE_INVALID');
}

function assertMetadata(nodeId: string, body: Buffer): void {
  let parsed: unknown;
  try { parsed = JSON.parse(body.toString('utf8')); }
  catch { throw new AdoptionError('METADATA_INVALID'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AdoptionError('METADATA_INVALID');
  const input = parsed as Record<string, unknown>;
  if (Object.keys(input).some(key => !['schemaVersion', 'nodeId', 'clients'].includes(key))) throw new AdoptionError('METADATA_INVALID');
  if (input.schemaVersion !== metadataSchema || input.nodeId !== nodeId || !Array.isArray(input.clients)) throw new AdoptionError('METADATA_INVALID');
  for (const item of input.clients) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new AdoptionError('METADATA_INVALID');
    const entry = item as Record<string, unknown>;
    if (Object.keys(entry).some(key => !['ref', 'ownerLabel', 'remark'].includes(key))) throw new AdoptionError('METADATA_INVALID');
    if (typeof entry.ref !== 'string' || !clientFilePattern.test(entry.ref)) throw new AdoptionError('METADATA_INVALID');
    if (entry.ownerLabel !== undefined && (typeof entry.ownerLabel !== 'string' || !isLocalLabel(entry.ownerLabel))) throw new AdoptionError('METADATA_INVALID');
    if (entry.remark !== undefined && (typeof entry.remark !== 'string' || !isLocalLabel(entry.remark))) throw new AdoptionError('METADATA_INVALID');
    if (typeof entry.ownerLabel !== 'string' && typeof entry.remark !== 'string') throw new AdoptionError('METADATA_INVALID');
  }
}

function assertPayload(payload: Payload): void {
  if (payload.body.length < 1 || payload.body.length > MAX_MEMBER_BYTES) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  if (payload.kind === 'operator-config') {
    let parsed: unknown;
    try { parsed = JSON.parse(payload.body.toString('utf8')); }
    catch { throw new AdoptionError('OPERATOR_CONFIG_INVALID'); }
    validateOperatorConfig(parsed);
    return;
  }
  if (payload.kind === 'node-state' || payload.kind === 'snapshot') {
    assertAdoptionState(payload.nodeId ?? '', payload.body);
    return;
  }
  if (payload.kind === 'client-metadata') {
    assertMetadata(payload.nodeId ?? '', payload.body);
    return;
  }
  if (payload.kind === 'groups') {
    let parsed: unknown;
    try { parsed = JSON.parse(payload.body.toString('utf8')); }
    catch { throw new AdoptionError('GROUP_STORE_INVALID'); }
    try { parseClientGroupFile(parsed, payload.nodeId ?? ''); }
    catch (error) {
      if (error instanceof GroupStoreError) throw new AdoptionError(error.code);
      throw new AdoptionError('GROUP_STORE_INVALID');
    }
    return;
  }
  if (payload.kind === 'certificate-fingerprint' && !/^[0-9a-f]{64}\n?$/.test(payload.body.toString('utf8'))) {
    throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  }
}

function requireNodeState(payloads: Payload[]): void {
  const nodes = new Map<string, Payload[]>();
  for (const payload of payloads) {
    if (!payload.nodeId) continue;
    const list = nodes.get(payload.nodeId) ?? [];
    list.push(payload);
    nodes.set(payload.nodeId, list);
  }
  for (const list of nodes.values()) {
    if (!list.some(item => item.kind === 'node-state')) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  }
}

function readRealFile(path: string, limit: number): Buffer {
  let current;
  try { current = lstatSync(path); }
  catch (error) {
    if (missing(error)) throw new AdoptionError('MIGRATE_SOURCE_EMPTY');
    throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
  }
  if (current.isSymbolicLink() || !current.isFile()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
  if (current.size < 1 || current.size > limit) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  return readFileSync(path);
}

function directoryEntries(path: string): string[] {
  let current;
  try { current = lstatSync(path); }
  catch (error) {
    if (missing(error)) return [];
    throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
  }
  if (current.isSymbolicLink() || !current.isDirectory()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
  return readdirSync(path);
}

type Collected = { payloads: Payload[]; omitted: NonNullable<MigrateView['omitted']>; omittedUnlisted: number };

function collectDataRoot(dataRoot: string): Collected {
  const root = resolve(dataRoot);
  const payloads: Payload[] = [];
  const omitted: NonNullable<MigrateView['omitted']> = [];
  let omittedUnlisted = 0;
  const nodesRoot = join(root, 'local', 'private', 'cli-nodes');
  for (const nodeId of directoryEntries(nodesRoot)) {
    if (!nodeIdPattern.test(nodeId)) {
      omittedUnlisted += 1;
      continue;
    }
    const directory = join(nodesRoot, nodeId);
    let dirStat;
    try { dirStat = lstatSync(directory); }
    catch { throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4); }
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
    const nodePayloads: Payload[] = [];
    for (const name of readdirSync(directory)) {
      const relative = `local/private/cli-nodes/${nodeId}/${name}`;
      const absolute = join(directory, name);
      let stat;
      try { stat = lstatSync(absolute); }
      catch { throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4); }
      if (stat.isSymbolicLink()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
      if (name === 'operation.guard' && stat.isDirectory()) {
        omitted.push({ path: relative, reason: 'lock' });
        continue;
      }
      if (!stat.isFile()) {
        omittedUnlisted += 1;
        continue;
      }
      if (name === 'operation.lock') {
        omitted.push({ path: relative, reason: 'lock' });
        continue;
      }
      if (journalNames.has(name)) {
        omitted.push({ path: relative, reason: 'in-progress-journal' });
        continue;
      }
      if (name.endsWith('.tmp') || name.endsWith('.bak')) {
        omitted.push({ path: relative, reason: 'temporary' });
        continue;
      }
      const kind = classifyFile(nodeId, name);
      if (!kind) {
        omittedUnlisted += 1;
        continue;
      }
      const body = readRealFile(absolute, MAX_MEMBER_BYTES);
      nodePayloads.push({ path: relative, body, kind, nodeId });
    }
    if (nodePayloads.length && !nodePayloads.some(item => item.kind === 'node-state')) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
    payloads.push(...nodePayloads);
  }
  const installRoot = join(root, 'local', 'private', 'cli-install');
  for (const nodeId of directoryEntries(installRoot)) {
    const directory = join(installRoot, nodeId);
    let dirStat;
    try { dirStat = lstatSync(directory); }
    catch { throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4); }
    if (dirStat.isSymbolicLink()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
    if (!dirStat.isDirectory() || !nodeIdPattern.test(nodeId)) {
      omittedUnlisted += 1;
      continue;
    }
    for (const name of readdirSync(directory)) {
      const relative = `local/private/cli-install/${nodeId}/${name}`;
      const absolute = join(directory, name);
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
      if (name === 'operation.lock') omitted.push({ path: relative, reason: 'lock' });
      else if (name === 'operation.local.json') omitted.push({ path: relative, reason: 'in-progress-journal' });
      else omittedUnlisted += 1;
    }
  }
  return { payloads, omitted, omittedUnlisted };
}

function readOperatorBytes(path: string): Buffer | null {
  let current;
  try { current = lstatSync(path); }
  catch (error) {
    if (missing(error)) return null;
    throw new AdoptionError('OPERATOR_CONFIG_INVALID');
  }
  if (current.isSymbolicLink() || !current.isFile() || current.size > 64 * 1024 || current.size < 1) throw new AdoptionError('OPERATOR_CONFIG_INVALID');
  const body = readFileSync(path);
  let parsed: unknown;
  try { parsed = JSON.parse(body.toString('utf8')); }
  catch { throw new AdoptionError('OPERATOR_CONFIG_INVALID'); }
  validateOperatorConfig(parsed);
  return body;
}

function readSshFiles(paths: string[]): Payload[] {
  if (paths.length > MAX_SSH_FILES) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  const payloads: Payload[] = [];
  const names = new Set<string>();
  for (const input of paths) {
    if (!input || input !== input.trim() || input.startsWith('-')) throw new AdoptionError('OPTION_VALUE_INVALID');
    const absolute = resolve(input);
    let current;
    try { current = lstatSync(absolute); }
    catch { throw new AdoptionError('MIGRATE_SSH_UNAVAILABLE', 4); }
    if (current.isSymbolicLink() || !current.isFile()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
    if (current.size < 1 || current.size > SSH_CONFIG_MAX_BYTES) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
    const name = basename(absolute);
    if (!sshNamePattern.test(name) || names.has(name)) throw new AdoptionError('MIGRATE_SSH_NAME_INVALID');
    names.add(name);
    const body = readFileSync(absolute);
    const described = sshDescription(body);
    payloads.push({ path: `ssh-client/${name}`, body, kind: 'ssh-client', ...described });
  }
  return payloads;
}

function manifestFor(payloads: Payload[]): Manifest {
  const members: ManifestMember[] = payloads.map(payload => ({
    path: payload.path, bytes: payload.body.length, kind: payload.kind,
    ...(payload.kind === 'ssh-client' ? { containsPrivateKey: payload.containsPrivateKey === true, role: payload.role } : {})
  }));
  const nodes = [...new Set(payloads.flatMap(payload => payload.nodeId ? [payload.nodeId] : []))].sort();
  return {
    schemaVersion: MIGRATE_SCHEMA,
    includesOperatorConfig: payloads.some(payload => payload.kind === 'operator-config'),
    includesSshClientFiles: payloads.some(payload => payload.kind === 'ssh-client'),
    nodes,
    members
  };
}

function headerChecksum(header: Buffer): number {
  let sum = 0;
  for (let index = 0; index < BLOCK; index += 1) sum += index >= 148 && index < 156 ? 32 : header[index]!;
  return sum;
}

function writeOctal(header: Buffer, value: number, offset: number, length: number): void {
  const text = value.toString(8).padStart(length - 1, '0');
  header.write(text, offset, length, 'utf8');
}

function splitTarName(path: string): { name: string; prefix: string } {
  if (Buffer.byteLength(path) <= 100) return { name: path, prefix: '' };
  const slash = path.lastIndexOf('/');
  if (slash <= 0) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
  const prefix = path.slice(0, slash);
  const name = path.slice(slash + 1);
  if (!name || Buffer.byteLength(name) > 100 || Buffer.byteLength(prefix) > 155) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
  return { name, prefix };
}

export function encodeTarGz(files: { path: string; body: Buffer }[]): Buffer {
  const chunks: Buffer[] = [];
  for (const file of files) {
    const header = Buffer.alloc(BLOCK);
    const parts = splitTarName(file.path);
    header.write(parts.name, 0, Buffer.byteLength(parts.name), 'utf8');
    writeOctal(header, 0o644, 100, 8);
    writeOctal(header, 0, 108, 8);
    writeOctal(header, 0, 116, 8);
    writeOctal(header, file.body.length, 124, 12);
    writeOctal(header, 0, 136, 12);
    header.fill(32, 148, 156);
    header[156] = 48;
    header.write('ustar', 257, 5, 'utf8');
    header.write('00', 263, 2, 'utf8');
    if (parts.prefix) header.write(parts.prefix, 345, Buffer.byteLength(parts.prefix), 'utf8');
    const sum = headerChecksum(header);
    header.write(sum.toString(8).padStart(6, '0'), 148, 6, 'utf8');
    header[154] = 0;
    header[155] = 32;
    chunks.push(header, file.body);
    const padding = (BLOCK - (file.body.length % BLOCK)) % BLOCK;
    if (padding) chunks.push(Buffer.alloc(padding));
  }
  chunks.push(Buffer.alloc(BLOCK * 2));
  return gzipSync(Buffer.concat(chunks));
}

function readOctal(header: Buffer, offset: number, length: number): number {
  let text = '';
  for (let index = 0; index < length; index += 1) {
    const byte = header[offset + index]!;
    if (byte === 0 || byte === 32) break;
    text += String.fromCharCode(byte);
  }
  if (!/^[0-7]+$/.test(text)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  const value = Number.parseInt(text, 8);
  if (!Number.isSafeInteger(value) || value < 0) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  return value;
}

function readCString(header: Buffer, offset: number, length: number): string {
  let end = offset;
  while (end < offset + length && header[end] !== 0) end += 1;
  return header.toString('utf8', offset, end);
}

function archiveName(header: Buffer): string {
  const name = readCString(header, 0, 100);
  const magic = header.toString('utf8', 257, 262);
  if (magic !== 'ustar') {
    if (header.subarray(257, 265).some(byte => byte !== 0)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    return name;
  }
  const prefix = readCString(header, 345, 155);
  return prefix ? `${prefix}/${name}` : name;
}

function decodeTar(raw: Buffer): { path: string; body: Buffer }[] {
  if (raw.length > MAX_ARCHIVE_BYTES + (MAX_MEMBERS + 2) * BLOCK) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  const files: { path: string; body: Buffer }[] = [];
  let offset = 0;
  let zeros = 0;
  while (offset + BLOCK <= raw.length) {
    const header = raw.subarray(offset, offset + BLOCK);
    offset += BLOCK;
    if (header.every(byte => byte === 0)) {
      zeros += 1;
      if (zeros === 2) break;
      continue;
    }
    if (zeros) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    if (headerChecksum(header) !== readOctal(header, 148, 8)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    const type = header[156]!;
    const path = archiveName(header);
    if (!safeArchivePath(path)) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
    if (type === 50 || type === 49) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
    if (type !== 48 && type !== 0) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    const size = readOctal(header, 124, 12);
    if (size < 1 || size > MAX_MEMBER_BYTES || offset + size > raw.length) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
    files.push({ path, body: Buffer.from(raw.subarray(offset, offset + size)) });
    offset += size;
    const padding = (BLOCK - (size % BLOCK)) % BLOCK;
    if (offset + padding > raw.length) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    offset += padding;
    if (files.length > MAX_MEMBERS) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  }
  if (zeros < 2) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  if (raw.subarray(offset).some(byte => byte !== 0)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  return files;
}

export function decodeTarGz(bytes: Buffer): { path: string; body: Buffer }[] {
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  if (bytes.length > MAX_ARCHIVE_BYTES) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  let raw: Buffer;
  try { raw = gunzipSync(bytes, { maxOutputLength: MAX_ARCHIVE_BYTES + (MAX_MEMBERS + 2) * BLOCK }); }
  catch { throw new AdoptionError('MIGRATE_ARCHIVE_INVALID'); }
  return decodeTar(raw);
}

function assertManifest(value: unknown, files: { path: string; body: Buffer }[]): { manifest: Manifest; payloads: Payload[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  const input = value as Record<string, unknown>;
  const keys = ['schemaVersion', 'includesOperatorConfig', 'includesSshClientFiles', 'nodes', 'members'];
  if (Object.keys(input).some(key => !keys.includes(key))) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  if (input.schemaVersion !== MIGRATE_SCHEMA || typeof input.includesOperatorConfig !== 'boolean'
      || typeof input.includesSshClientFiles !== 'boolean' || !Array.isArray(input.nodes) || !Array.isArray(input.members)) {
    throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  }
  if (input.nodes.some(node => typeof node !== 'string' || !nodeIdPattern.test(node))) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  const payloads: Payload[] = [];
  const seen = new Set<string>();
  for (const item of input.members) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    const member = item as Record<string, unknown>;
    const allowed = ['path', 'bytes', 'kind', 'containsPrivateKey', 'role'];
    if (Object.keys(member).some(key => !allowed.includes(key))) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    if (typeof member.path !== 'string' || typeof member.bytes !== 'number' || !Number.isInteger(member.bytes) || typeof member.kind !== 'string') {
      throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
    }
    if (!safeArchivePath(member.path)) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
    if (seen.has(member.path)) throw new AdoptionError('MIGRATE_MEMBER_UNEXPECTED');
    seen.add(member.path);
    const classified = classifyPayload(member.path);
    if (!classified || classified.kind !== member.kind) throw new AdoptionError('MIGRATE_MEMBER_UNEXPECTED');
    const file = files.find(entry => entry.path === member.path);
    if (!file) throw new AdoptionError('MIGRATE_MEMBER_MISSING');
    if (file.body.length !== member.bytes) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
    const payload: Payload = { path: member.path, body: file.body, kind: classified.kind, nodeId: classified.nodeId };
    if (classified.kind === 'ssh-client') {
      if (typeof member.containsPrivateKey !== 'boolean' || typeof member.role !== 'string') throw new AdoptionError('MIGRATE_MEMBER_INVALID');
      const described = sshDescription(file.body);
      if (described.containsPrivateKey !== member.containsPrivateKey || described.role !== member.role) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
      if (!['ssh-private-key', 'ssh-config', 'known-hosts', 'ssh-client'].includes(member.role)) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
      payload.containsPrivateKey = described.containsPrivateKey;
      payload.role = described.role;
    } else if (member.containsPrivateKey !== undefined || member.role !== undefined) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
    assertPayload(payload);
    payloads.push(payload);
  }
  for (const file of files) {
    if (file.path === MANIFEST_PATH) continue;
    if (!seen.has(file.path)) throw new AdoptionError('MIGRATE_MEMBER_UNEXPECTED');
  }
  requireNodeState(payloads);
  if (!payloads.length) throw new AdoptionError('MIGRATE_SOURCE_EMPTY');
  const nodes = [...input.nodes];
  const derived = [...new Set(payloads.flatMap(payload => payload.nodeId ? [payload.nodeId] : []))].sort();
  if (nodes.join('\0') !== derived.join('\0')) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  if (input.includesOperatorConfig !== payloads.some(payload => payload.kind === 'operator-config')) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  if (input.includesSshClientFiles !== payloads.some(payload => payload.kind === 'ssh-client')) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  return {
    manifest: {
      schemaVersion: MIGRATE_SCHEMA, includesOperatorConfig: input.includesOperatorConfig, includesSshClientFiles: input.includesSshClientFiles,
      nodes, members: payloads.map(payload => ({
        path: payload.path, bytes: payload.body.length, kind: payload.kind,
        ...(payload.kind === 'ssh-client' ? { containsPrivateKey: payload.containsPrivateKey === true, role: payload.role } : {})
      }))
    },
    payloads
  };
}

function openArchive(archivePath: string): { manifest: Manifest; payloads: Payload[]; manifestBytes: number } {
  let current;
  try { current = lstatSync(archivePath); }
  catch { throw new AdoptionError('MIGRATE_ARCHIVE_INVALID'); }
  if (current.isSymbolicLink() || !current.isFile() || current.size < 1 || current.size > MAX_ARCHIVE_BYTES) {
    throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  }
  const files = decodeTarGz(readFileSync(archivePath));
  if (!files.length || files[0]?.path !== MANIFEST_PATH) throw new AdoptionError('MIGRATE_ARCHIVE_INVALID');
  const paths = new Set<string>();
  for (const file of files) {
    if (paths.has(file.path)) throw new AdoptionError('MIGRATE_MEMBER_UNEXPECTED');
    paths.add(file.path);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(files[0]!.body.toString('utf8')); }
  catch { throw new AdoptionError('MIGRATE_ARCHIVE_INVALID'); }
  const opened = assertManifest(parsed, files.slice(1));
  return { ...opened, manifestBytes: files[0]!.body.length };
}

function memberView(payload: Payload, action?: MigrateAction): MigrateMemberView {
  return {
    path: payload.path, bytes: payload.body.length, kind: payload.kind, ...(action ? { action } : {}),
    ...(payload.kind === 'ssh-client' ? { containsPrivateKey: payload.containsPrivateKey === true, role: payload.role } : {})
  };
}

function inside(root: string, path: string): boolean {
  const base = resolve(root);
  const target = resolve(path);
  return target === base || target.startsWith(base + sep);
}

function archiveOutput(dataRoot: string, operatorConfigPath: string, outputPath?: string): string {
  const root = resolve(dataRoot);
  const requested = outputPath ? resolve(outputPath) : join(root, 'local', 'private', 'migrate', ARCHIVE_NAME);
  if (outputPath && (outputPath !== outputPath.trim() || outputPath.startsWith('-'))) throw new AdoptionError('OPTION_VALUE_INVALID');
  if (resolve(operatorConfigPath) === requested) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
  const nodes = join(root, 'local', 'private', 'cli-nodes');
  const install = join(root, 'local', 'private', 'cli-install');
  if (inside(nodes, requested) || inside(install, requested)) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
  let current;
  try { current = lstatSync(requested); }
  catch (error) {
    if (!missing(error)) throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
    const parent = dirname(requested);
    let parentStat;
    try { parentStat = lstatSync(parent); }
    catch (parentError) {
      if (missing(parentError) && !outputPath) return requested;
      throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
    }
    if (parentStat.isSymbolicLink() || !parentStat.isDirectory()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
    return requested;
  }
  if (current.isSymbolicLink()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
  if (current.isDirectory()) {
    const nested = join(requested, ARCHIVE_NAME);
    if (existsFile(nested)) throw new AdoptionError('OUTPUT_EXISTS');
    return nested;
  }
  throw new AdoptionError('OUTPUT_EXISTS');
}

function existsFile(path: string): boolean {
  try { return lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(); }
  catch (error) {
    if (missing(error)) return false;
    throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
  }
}

function containedDestination(root: string, relative: string): string {
  const safe = safeArchivePath(relative);
  if (!safe) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
  const destination = resolve(root, ...safe.split('/'));
  if (!inside(root, destination) || destination === resolve(root)) throw new AdoptionError('MIGRATE_PATH_UNSAFE');
  return destination;
}

const sshPathKeywords = new Set(['identityfile', 'userknownhostsfile', 'certificatefile']);

function sshPathBasename(value: string): string {
  let text = value.trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) text = text.slice(1, -1);
  text = text.replace(/\\/g, '/');
  while (text.length > 1 && text.endsWith('/')) text = text.slice(0, -1);
  const slash = text.lastIndexOf('/');
  const name = slash >= 0 ? text.slice(slash + 1) : text;
  return sshNamePattern.test(name) ? name : '';
}

function destinationSshPath(sshDirectory: string, name: string): string {
  const destination = join(resolve(sshDirectory), name);
  if (destination.length > 240 || destination.startsWith('-') || /[\u0000-\u001f]/.test(destination) || destination.includes('://')
      || basename(destination) !== name) {
    throw new AdoptionError('MIGRATE_PATH_UNSAFE');
  }
  return destination;
}

function retargetSshReference(value: string, names: Set<string>, sshDirectory: string): string {
  const name = sshPathBasename(value);
  if (!name || !names.has(name)) return value;
  return destinationSshPath(sshDirectory, name);
}

function rewriteOperatorConfig(body: Buffer, names: Set<string>, sshDirectory: string): { body: Buffer; rewrites: number } {
  if (!names.size) return { body, rewrites: 0 };
  const text = body.toString('utf8');
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(text) as Record<string, unknown>; }
  catch { throw new AdoptionError('OPERATOR_CONFIG_INVALID'); }
  validateOperatorConfig(parsed);
  let rewrites = 0;
  const ssh = parsed.ssh;
  if (ssh && typeof ssh === 'object' && !Array.isArray(ssh)) {
    const record = ssh as Record<string, unknown>;
    for (const key of ['configPath', 'knownHostsPath']) {
      if (typeof record[key] !== 'string') continue;
      const next = retargetSshReference(record[key], names, sshDirectory);
      if (next === record[key]) continue;
      record[key] = next;
      rewrites += 1;
    }
  }
  if (Array.isArray(parsed.nodes)) {
    for (const node of parsed.nodes) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) continue;
      const record = node as Record<string, unknown>;
      if (typeof record.identityFile !== 'string') continue;
      const next = retargetSshReference(record.identityFile, names, sshDirectory);
      if (next === record.identityFile) continue;
      record.identityFile = next;
      rewrites += 1;
    }
  }
  if (!rewrites) return { body, rewrites: 0 };
  const rendered = `${JSON.stringify(parsed)}${text.endsWith('\n') ? '\n' : ''}`;
  validateOperatorConfig(JSON.parse(rendered));
  return { body: Buffer.from(rendered), rewrites };
}

function takeSshToken(rest: string): { value: string; suffix: string } | null {
  if (rest.startsWith('"')) {
    let end = 1;
    while (end < rest.length) {
      if (rest[end] === '"' && rest[end - 1] !== '\\') {
        return { value: rest.slice(0, end + 1), suffix: rest.slice(end + 1) };
      }
      end += 1;
    }
    return null;
  }
  let end = 0;
  while (end < rest.length && rest[end] !== ' ' && rest[end] !== '\t' && rest[end] !== '#') end += 1;
  if (!end) return null;
  return { value: rest.slice(0, end), suffix: rest.slice(end) };
}

function quoteSshToken(value: string): string {
  if (/[\s"#]/.test(value)) return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return value;
}

function rewriteSshConfig(body: Buffer, names: Set<string>, sshDirectory: string): { body: Buffer; rewrites: number } {
  if (!names.size) return { body, rewrites: 0 };
  const text = body.toString('utf8');
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  let rewrites = 0;
  const lines = text.split(/\r?\n/).map(line => {
    const match = /^(\s*)([A-Za-z][A-Za-z0-9]*)([ \t]*=[ \t]*|[ \t]+)(.*)$/.exec(line);
    if (!match || !sshPathKeywords.has(match[2]!.toLowerCase())) return line;
    const token = takeSshToken(match[4]!);
    if (!token) return line;
    const name = sshPathBasename(token.value);
    if (!name || !names.has(name)) return line;
    const rendered = quoteSshToken(destinationSshPath(sshDirectory, name));
    if (rendered === token.value) return line;
    rewrites += 1;
    return `${match[1]}${match[2]}${match[3]}${rendered}${token.suffix}`;
  });
  if (!rewrites) return { body, rewrites: 0 };
  return { body: Buffer.from(lines.join(newline)), rewrites };
}

function importedSshNames(payloads: Payload[], includeSsh: boolean): Set<string> {
  if (!includeSsh) return new Set();
  return new Set(payloads.filter(payload => payload.kind === 'ssh-client').map(payload => basename(payload.path)));
}

function bytesForImport(payload: Payload, names: Set<string>, sshDirectory: string): { body: Buffer; rewrites: number } {
  if (payload.kind === 'operator-config') return rewriteOperatorConfig(payload.body, names, sshDirectory);
  if (payload.kind === 'ssh-client' && payload.role === 'ssh-config') return rewriteSshConfig(payload.body, names, sshDirectory);
  return { body: payload.body, rewrites: 0 };
}

type Planned = { payload: Payload; written: Buffer; rewrites: number; action: MigrateAction; destination: string };

function planMembers(payloads: Payload[], input: {
  dataRoot: string; operatorConfigPath: string; sshDirectory: string; includeSsh: boolean;
}): Planned[] {
  const names = importedSshNames(payloads, input.includeSsh);
  return payloads.map(payload => {
    if (payload.kind === 'ssh-client' && !input.includeSsh) {
      return { payload, written: payload.body, rewrites: 0, action: 'skip' as const, destination: '' };
    }
    const prepared = bytesForImport(payload, names, input.sshDirectory);
    const destination = payload.kind === 'operator-config' ? resolve(input.operatorConfigPath)
      : payload.kind === 'ssh-client' ? join(resolve(input.sshDirectory), basename(payload.path))
        : containedDestination(input.dataRoot, payload.path);
    let current;
    try { current = lstatSync(destination); }
    catch (error) {
      if (missing(error)) return { payload, written: prepared.body, rewrites: prepared.rewrites, action: 'create' as const, destination };
      throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
    }
    if (current.isSymbolicLink() || !current.isFile()) throw new AdoptionError('PRIVATE_PATH_UNSAFE');
    if (current.size !== prepared.body.length) {
      return { payload, written: prepared.body, rewrites: prepared.rewrites, action: 'conflict' as const, destination };
    }
    const existing = readFileSync(destination);
    const action = existing.equals(prepared.body) ? 'unchanged' as const : 'conflict' as const;
    return { payload, written: prepared.body, rewrites: prepared.rewrites, action, destination };
  });
}

function sshStatus(payloads: Payload[], includeSsh: boolean, applied: boolean): MigrateView['sshClientFiles'] {
  const present = payloads.some(payload => payload.kind === 'ssh-client');
  if (!present) return includeSsh ? 'absent' : 'omitted';
  if (!includeSsh) return 'skipped';
  return applied ? 'imported' : 'included';
}

function conflictsOf(planned: Planned[]): { conflicts: string[]; nodeStateConflicts: string[] } {
  const conflicts = planned.filter(item => item.action === 'conflict').map(item => item.payload.path);
  const nodeStateConflicts = [...new Set(planned.filter(item => item.action === 'conflict' && item.payload.kind === 'node-state')
    .flatMap(item => item.payload.nodeId ? [item.payload.nodeId] : []))].sort();
  return { conflicts, nodeStateConflicts };
}

export function packMigration(input: {
  dataRoot: string; operatorConfigPath: string; outputPath?: string; includeSsh?: boolean; sshFiles?: string[];
}): MigrateView {
  const includeSsh = input.includeSsh === true;
  const sshFiles = input.sshFiles ?? [];
  if (!includeSsh && sshFiles.length) throw new AdoptionError('MIGRATE_SSH_OPT_IN_REQUIRED');
  if (includeSsh && !sshFiles.length) throw new AdoptionError('MIGRATE_SSH_FILE_REQUIRED');
  const collected = collectDataRoot(input.dataRoot);
  const config = readOperatorBytes(input.operatorConfigPath);
  const payloads = [...collected.payloads];
  if (config) payloads.unshift({ path: 'config.json', body: config, kind: 'operator-config' });
  if (includeSsh) payloads.push(...readSshFiles(sshFiles));
  for (const payload of payloads) assertPayload(payload);
  if (!payloads.length) throw new AdoptionError('MIGRATE_SOURCE_EMPTY');
  payloads.sort((a, b) => a.path.localeCompare(b.path));
  const manifest = manifestFor(payloads);
  const manifestBody = Buffer.from(`${JSON.stringify(manifest)}\n`, 'utf8');
  const archive = archiveOutput(input.dataRoot, input.operatorConfigPath, input.outputPath);
  const bytes = encodeTarGz([{ path: MANIFEST_PATH, body: manifestBody }, ...payloads.map(payload => ({ path: payload.path, body: payload.body }))]);
  if (bytes.length > MAX_ARCHIVE_BYTES) throw new AdoptionError('MIGRATE_MEMBER_INVALID');
  const migrateDirectory = join(resolve(input.dataRoot), 'local', 'private', 'migrate');
  if (inside(migrateDirectory, archive) || dirname(archive) === migrateDirectory) {
    privateDirectory(migrateDirectory);
    writeNewPrivateFile(archive, bytes);
  } else writeNewPrivateFile(archive, bytes);
  const nodes = manifest.nodes;
  return {
    ...viewBase('migrate-pack', nodes), status: 'packed', changed: true, archive, includesOperatorConfig: manifest.includesOperatorConfig,
    includesSshClientFiles: manifest.includesSshClientFiles, sshClientFiles: includeSsh ? 'included' : 'omitted',
    members: [{ path: MANIFEST_PATH, bytes: manifestBody.length, kind: 'manifest' }, ...payloads.map(payload => memberView(payload))],
    omitted: collected.omitted, omittedUnlisted: collected.omittedUnlisted
  };
}

export function inspectMigration(archivePath: string): MigrateView {
  const opened = openArchive(resolve(archivePath));
  const nodes = opened.manifest.nodes;
  return {
    ...viewBase('migrate-inspect', nodes), status: 'inspected', archive: resolve(archivePath),
    includesOperatorConfig: opened.manifest.includesOperatorConfig, includesSshClientFiles: opened.manifest.includesSshClientFiles,
    sshClientFiles: opened.manifest.includesSshClientFiles ? 'included' : 'omitted',
    members: [{ path: MANIFEST_PATH, bytes: opened.manifestBytes, kind: 'manifest' }, ...opened.payloads.map(payload => memberView(payload))]
  };
}

export function importMigration(input: {
  archivePath: string; dataRoot: string; operatorConfigPath: string; sshDirectory: string;
  replace?: boolean; includeSsh?: boolean; apply?: boolean;
}): MigrateView {
  const opened = openArchive(resolve(input.archivePath));
  const includeSsh = input.includeSsh === true;
  const planned = planMembers(opened.payloads, { ...input, includeSsh });
  const { conflicts, nodeStateConflicts } = conflictsOf(planned);
  const nodes = opened.manifest.nodes;
  const applying = input.apply === true && (conflicts.length === 0 || input.replace === true);
  const visible = planned.map(item => item.action === 'conflict' && applying
    ? { ...item, action: 'replace' as const } : item);
  const base: MigrateView = {
    ...viewBase('migrate-import', nodes), archive: resolve(input.archivePath),
    includesOperatorConfig: opened.manifest.includesOperatorConfig, includesSshClientFiles: opened.manifest.includesSshClientFiles,
    sshClientFiles: sshStatus(opened.payloads, includeSsh, false),
    sshReferencesRewritten: planned.reduce((sum, item) => sum + item.rewrites, 0),
    members: [
      { path: MANIFEST_PATH, bytes: opened.manifestBytes, kind: 'manifest' },
      ...visible.map(item => memberView(item.payload, item.action))
    ],
    conflicts: applying ? [] : conflicts, nodeStateConflicts: applying ? [] : nodeStateConflicts
  };
  if (!input.apply) return { ...base, status: 'planned' };
  if (conflicts.length && !input.replace) return { ...base, status: 'refused', code: 'MIGRATE_REPLACE_REQUIRED' };
  const nodeIds = [...new Set(planned.flatMap(item => item.payload.nodeId ? [item.payload.nodeId] : []))].sort();
  for (const nodeId of nodeIds) {
    const directory = join(resolve(input.dataRoot), 'local', 'private', 'cli-nodes', nodeId);
    if (existsFile(join(directory, 'operation.lock')) || existsDirectory(join(directory, 'operation.guard'))) {
      throw new AdoptionError('NODE_BUSY', 3);
    }
  }
  const writes = visible.filter(item => item.action === 'create' || item.action === 'replace' || item.action === 'unchanged');
  let changed = false;
  const configWrite = writes.find(item => item.payload.kind === 'operator-config');
  if (configWrite && configWrite.action !== 'unchanged') {
    writePrivateBytes(configWrite.destination, configWrite.written);
    changed = true;
  } else if (configWrite) tightenPrivateFile(configWrite.destination);
  for (const item of writes.filter(entry => entry.payload.kind === 'ssh-client')) {
    const name = basename(item.payload.path);
    if (item.action === 'unchanged') tightenPrivateFile(item.destination);
    else {
      writeOwnedPrivateBytes(input.sshDirectory, name, item.written);
      changed = true;
    }
  }
  for (const nodeId of nodeIds) {
    const directory = join(resolve(input.dataRoot), 'local', 'private', 'cli-nodes', nodeId);
    privateDirectory(join(resolve(input.dataRoot), 'local'));
    privateDirectory(join(resolve(input.dataRoot), 'local', 'private'));
    privateDirectory(join(resolve(input.dataRoot), 'local', 'private', 'cli-nodes'));
    privateDirectory(directory);
    const result = withNodeLock(directory, () => {
      for (const item of writes.filter(entry => entry.payload.nodeId === nodeId)) {
        if (item.action === 'unchanged') tightenPrivateFile(item.destination);
        else {
          writePrivateBytes(item.destination, item.written);
          changed = true;
        }
      }
      return { schemaVersion: 'vpncp-result-v1', nodeId, operation: 'migrate-import', status: 'imported', changed, checkedAt: base.checkedAt };
    });
    if (result.code === 'NODE_LOCK_CLEANUP_FAILED') {
      return { ...base, status: String(result.status), changed, code: 'NODE_LOCK_CLEANUP_FAILED', sshClientFiles: sshStatus(opened.payloads, includeSsh, true) };
    }
  }
  return {
    ...base, status: changed ? 'imported' : 'unchanged', changed, sshClientFiles: sshStatus(opened.payloads, includeSsh, true)
  };
}

function existsDirectory(path: string): boolean {
  try {
    const current = lstatSync(path);
    return current.isDirectory() && !current.isSymbolicLink();
  } catch (error) {
    if (missing(error)) return false;
    throw new AdoptionError('PRIVATE_STORAGE_UNAVAILABLE', 4);
  }
}
