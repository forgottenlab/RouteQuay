import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  AdoptionError, configDigest, privateWrite, rememberHysteriaCertificate, withNodeLock, writeHysteriaBringBack,
  type AdoptionResult, type AdoptionTransport, type Probe, type SshTarget
} from './xray-adoption.ts';
import {
  generateHysteriaAuth, hysteria2CertPath, hysteria2Inbound, hysteria2KeyPath, hysteria2Tag, hysteriaUdpCloudNote,
  hysteriaCertificateFingerprint, hysteriaUserCandidates, hysteriaUserNameCode, HysteriaConfigError, readHysteriaCertificateFile, readHysteriaMaterial, realityInboundUnchanged,
  validateHysteriaListenPort, type HysteriaMaterial
} from './xray-hysteria.ts';

export type HysteriaAttachCommand = {
  command: 'hysteria2';
  nodeId: string;
  ssh?: string;
  plan?: boolean;
  apply?: boolean;
  json?: boolean;
  dataDir?: string;
  port?: number;
  serverName?: string;
  cert?: string;
  key?: string;
  user?: string;
  ca?: string;
};

const journalSchema = 'routequay-hysteria2-attach-v1';
type Journal = {
  schemaVersion: typeof journalSchema;
  id: string;
  nodeId: string;
  configPath: string;
  port: number;
  serverName: string;
  user: string;
  auth: string;
  certificateSha256: string;
  keySha256: string;
  baselineCanonical: string;
};

function adoptionError(error: unknown): never {
  if (error instanceof HysteriaConfigError) throw new AdoptionError(error.code, error.exitCode);
  throw error;
}

function readJournal(path: string, nodeId: string): Journal | undefined {
  if (!existsSync(path)) return undefined;
  let parsed: unknown;
  try { parsed = JSON.parse(readFileSync(path, 'utf8')); }
  catch { throw new AdoptionError('HYSTERIA2_CHANGE_RECOVERY_REQUIRED', 3); }
  if (!parsed || typeof parsed !== 'object') throw new AdoptionError('HYSTERIA2_CHANGE_RECOVERY_REQUIRED', 3);
  const journal = parsed as Journal;
  if (journal.schemaVersion !== journalSchema || journal.nodeId !== nodeId || !/^[a-f0-9]{32}$/.test(journal.id ?? '')
      || !/^[a-f0-9]{64}$/.test(journal.baselineCanonical ?? '') || !/^[A-Za-z0-9_-]{16,128}$/.test(journal.auth ?? '')) {
    throw new AdoptionError('HYSTERIA2_CHANGE_RECOVERY_REQUIRED', 3);
  }
  return journal;
}

export async function runHysteriaAttach(options: HysteriaAttachCommand, root = '.', transport: AdoptionTransport,
  confirm?: (plan: AdoptionResult) => Promise<boolean>): Promise<AdoptionResult> {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(options.nodeId)) throw new AdoptionError('NODE_ID_INVALID');
  if (options.port === undefined || !options.serverName || !options.cert || !options.key) throw new AdoptionError('HYSTERIA2_PARAMETERS_REQUIRED');
  const user = options.user ?? 'user-1';
  if (hysteriaUserNameCode(user)) throw new AdoptionError('HYSTERIA2_USER_INVALID');
  const directory = resolve(root, 'local/private/cli-nodes', options.nodeId);
  const statePath = join(directory, 'state.local.json');
  if (!existsSync(statePath)) throw new AdoptionError('SETUP_REQUIRED');
  const saved = JSON.parse(readFileSync(statePath, 'utf8')) as { schemaVersion?: string; nodeId?: string; target?: SshTarget; hash?: string };
  if (saved.schemaVersion !== 'vpncp-adoption-v1' || saved.nodeId !== options.nodeId || !saved.target) throw new AdoptionError('LOCAL_STATE_INVALID');
  const target = transport.resolve(options.ssh ?? saved.target.alias);
  if (target.alias !== saved.target.alias || target.host !== saved.target.host || target.user !== saved.target.user || target.port !== saved.target.port) {
    throw new AdoptionError('SSH_TARGET_CHANGED', 3);
  }
  const probe = transport.probe(target);
  if (probe.layout !== 'single-file' || !probe.config) return base(options.nodeId, 'unsupported', 'LAYOUT_UNSUPPORTED');
  if (probe.service !== 'active' || probe.diskMatchesRunning !== true) throw new AdoptionError('RUNNING_CONFIG_UNVERIFIED', 3);
  if (saved.hash !== configDigest(probe.config)) throw new AdoptionError('REMOTE_BASELINE_CHANGED', 3);
  const configPath = typeof probe.configPath === 'string' ? probe.configPath : '';
  if (!configPath.startsWith('/')) throw new AdoptionError('LAYOUT_UNSUPPORTED');
  let material: HysteriaMaterial;
  try {
    const realityPorts = realityListenPorts(probe.config);
    for (const realityPort of realityPorts) validateHysteriaListenPort(options.port, target.port, probe.listeners, realityPort, probe.sshListenPort);
    if (!realityPorts.length) validateHysteriaListenPort(options.port, target.port, probe.listeners, undefined, probe.sshListenPort);
    material = readHysteriaMaterial(options.cert, options.key, options.serverName);
    if (options.ca) readHysteriaCertificateFile(options.ca);
  } catch (error) { adoptionError(error); }
  const journalPath = join(directory, 'hysteria2-operation.local.json');
  const journal = readJournal(journalPath, options.nodeId);
  if (journal && (journal.port !== options.port || journal.serverName !== options.serverName || journal.user !== user
      || journal.certificateSha256 !== material.certificateSha256 || journal.keySha256 !== material.keySha256)) {
    throw new AdoptionError('HYSTERIA2_CHANGE_RECOVERY_REQUIRED', 3);
  }
  const existing = hysteriaUserCandidates(probe.config);
  if (existing.length) {
    const same = existing.length === 1 && existing[0]!.port === options.port && existing[0]!.serverName === options.serverName && existing[0]!.email === user;
    if (!same) throw new AdoptionError('HYSTERIA2_ALREADY_PRESENT', 3);
    const unchanged = planned(options, probe, user, material, 'unchanged');
    if (options.plan || !options.apply) return unchanged;
    const leaf = rememberHysteriaCertificate(directory, material.certificatePem);
    const pin = options.ca ? hysteriaCertificateFingerprint(readHysteriaCertificateFile(options.ca)) : leaf;
    const wrote = writeHysteriaBringBack(directory, options.nodeId, target.host, probe, pin);
    return { ...unchanged, outputFiles: wrote.outputFiles, outputDirectory: wrote.outputDirectory, formats: wrote.formats, hysteria2User: wrote.userRef };
  }
  const auth = journal?.auth ?? generateHysteriaAuth();
  const next = structuredClone(probe.config);
  next.inbounds.push(hysteria2Inbound({ port: options.port, serverName: options.serverName, user, auth }));
  if (!realityInboundUnchanged(probe.config, next)) throw new AdoptionError('HYSTERIA2_REALITY_UNCHANGED_REQUIRED', 3);
  const view = planned(options, probe, user, material, existing.length ? 'unchanged' : 'add-hysteria2');
  if (options.plan) return view;
  if (!options.apply && (!confirm || !await confirm(view))) throw new AdoptionError('HYSTERIA2_APPROVAL_REQUIRED');
  return withNodeLock(directory, () => {
    const fresh = transport.probe(target);
    if (fresh.layout !== 'single-file' || !fresh.config || fresh.service !== 'active' || fresh.diskMatchesRunning !== true) {
      throw new AdoptionError('RUNNING_CONFIG_UNVERIFIED', 3);
    }
    if (configDigest(fresh.config) !== configDigest(probe.config) && JSON.stringify(fresh.config) !== JSON.stringify(next)) {
      throw new AdoptionError('REMOTE_BASELINE_CHANGED', 3);
    }
    const record: Journal = {
      schemaVersion: journalSchema, id: journal?.id ?? randomUUID().replaceAll('-', ''), nodeId: options.nodeId,
      configPath, port: options.port!, serverName: options.serverName!, user, auth,
      certificateSha256: material.certificateSha256, keySha256: material.keySha256,
      baselineCanonical: configDigest(probe.config)
    };
    if (!journal) privateWrite(journalPath, JSON.stringify(record), false);
    if (JSON.stringify(fresh.config) !== JSON.stringify(next)) {
      if (!transport.applyHysteria) throw new AdoptionError('HYSTERIA2_APPLY_UNAVAILABLE', 2);
      const applied = transport.applyHysteria(target, {
        jobId: record.id, port: options.port!, configPath, baseline: probe.config, next,
        certificatePem: material.certificatePem, keyPem: material.keyPem,
        certificatePath: hysteria2CertPath, keyPath: hysteria2KeyPath
      });
      if (applied.status !== 'ROUTEQUAY_HYSTERIA_APPLIED') {
        const code = applied.status === 'ROUTEQUAY_HYSTERIA_RESTORED' ? 'HYSTERIA2_CHANGE_RESTORED'
          : applied.status === 'ROUTEQUAY_HYSTERIA_REFUSED' ? 'HYSTERIA2_CHANGE_REFUSED'
            : applied.status === 'ROUTEQUAY_HYSTERIA_ROLLBACK_FAILED' ? 'HYSTERIA2_CHANGE_ROLLBACK_FAILED'
              : 'HYSTERIA2_CHANGE_UNKNOWN';
        throw new AdoptionError(code, code === 'HYSTERIA2_CHANGE_REFUSED' ? 3 : 4);
      }
    }
    const after = transport.probe(target);
    if (!after.config || JSON.stringify(hysteriaRealitySlice(probe.config)) !== JSON.stringify(hysteriaRealitySlice(after.config))) {
      throw new AdoptionError('HYSTERIA2_REALITY_UNCHANGED_REQUIRED', 3);
    }
    const data = JSON.stringify({ schemaVersion: 'vpncp-adoption-v1', nodeId: options.nodeId, target: saved.target, hash: configDigest(after.config), probe: after });
    const snapshot = join(directory, `${configDigest(after.config)}.snapshot.local.json`);
    if (!existsSync(snapshot)) privateWrite(snapshot, data);
    privateWrite(statePath, data, true);
    let wrote;
    try {
      const leaf = rememberHysteriaCertificate(directory, material.certificatePem);
      const pin = options.ca ? hysteriaCertificateFingerprint(readHysteriaCertificateFile(options.ca)) : leaf;
      wrote = writeHysteriaBringBack(directory, options.nodeId, target.host, after, pin);
    }
    catch (error) {
      return { ...view, status: 'hysteria2-added-local-handoff-failed', changed: true, code: 'HYSTERIA2_LOCAL_HANDOFF_FAILED',
        localHandoffCode: error instanceof AdoptionError ? error.code : 'LOCAL_OPERATION_FAILED' };
    }
    if (existsSync(journalPath)) unlinkSync(journalPath);
    return { ...view, status: 'hysteria2-added', changed: true, outputFiles: wrote.outputFiles, outputDirectory: wrote.outputDirectory,
      formats: wrote.formats, hysteria2User: wrote.userRef, service: after.service, version: after.version };
  });
}

function realityListenPorts(config: { inbounds?: Array<Record<string, unknown>> }): number[] {
  const ports: number[] = [];
  for (const inbound of config.inbounds ?? []) {
    if (inbound.protocol === 'vless' && inbound.streamSettings && (inbound.streamSettings as { security?: string }).security === 'reality'
        && Number.isInteger(inbound.port)) ports.push(Number(inbound.port));
  }
  return ports;
}

function hysteriaRealitySlice(config: { inbounds?: unknown[] }): unknown[] {
  return (config.inbounds ?? []).filter(inbound => !inbound || typeof inbound !== 'object' || (inbound as { tag?: string }).tag !== hysteria2Tag);
}

function planned(options: HysteriaAttachCommand, probe: Probe, user: string, material: HysteriaMaterial, action: 'add-hysteria2' | 'unchanged'): AdoptionResult {
  return {
    schemaVersion: 'vpncp-result-v1', nodeId: options.nodeId, operation: 'hysteria2', status: action === 'unchanged' ? 'unchanged' : 'planned',
    changed: false, checkedAt: new Date().toISOString(), ssh: 'connected', service: probe.service, version: probe.version,
    clients: [], unverified: ['hysteria2-udp', 'hysteria2-handshake', 'cloud-security-group'],
    plan: {
      action, tag: hysteria2Tag, listen: 'udp', port: options.port, serverName: options.serverName, user,
      certificate: 'provided', certificateSha256: material.certificateSha256, preservesReality: true,
      preservesMinClientVer: true, changesFirewall: false, changesSecurityGroup: false, callsHarden: false,
      autoPullNote: hysteriaUdpCloudNote
    }
  };
}

function base(nodeId: string, status: string, code: string): AdoptionResult {
  return { schemaVersion: 'vpncp-result-v1', nodeId, operation: 'hysteria2', status, changed: false,
    checkedAt: new Date().toISOString(), ssh: 'connected', clients: [], unverified: ['hysteria2-udp'], code };
}
