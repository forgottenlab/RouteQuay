import { readFileSync } from 'node:fs';
import { canonicalDigest } from './xray-client.ts';

// Same hostname and host:port checks as clean-host installPlan.
const serverNamePattern = /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?$/;
const realityTargetPattern = /^[a-zA-Z0-9][a-zA-Z0-9.-]*:(?:[1-9][0-9]{0,4})$/;
const firstInstallTag = 'vpncp-reality';

export type RealityKey = 'target' | 'dest';
export type InboundChangeKind = 'identity' | 'port';
export type InboundChangeInput = { inbound?: string; serverName?: string; realityTarget?: string; port?: number };
export type InboundIdentitySelection = {
  inboundRef: string;
  inboundIndex: number;
  serverName: string;
  realityTarget: string;
  realityKey: RealityKey;
  change: InboundChangeKind;
  listenPort: number;
  unchanged: boolean;
  autoPullClients: string[];
};
export type InboundIdentityPlan = InboundIdentitySelection & { next: unknown; canonicalHash: string };
export type InboundChangePayload = {
  jobId: string;
  inboundIndex: number;
  port: number;
  configPath: string;
  baseline: unknown;
  next: unknown;
  serverName: string;
  realityTarget: string;
  realityKey: RealityKey;
  sshPort?: number;
  receiptDir?: string;
};
export type InboundApplyStatus = 'ROUTEQUAY_INBOUND_APPLIED' | 'ROUTEQUAY_INBOUND_RESTORED' | 'ROUTEQUAY_INBOUND_REFUSED'
  | 'ROUTEQUAY_INBOUND_UNVERIFIED' | 'ROUTEQUAY_INBOUND_H2_UNVERIFIED' | 'ROUTEQUAY_INBOUND_ROLLBACK_FAILED';
export type InboundApplyResult = {
  status: InboundApplyStatus | 'UNRECOGNIZED';
  remoteExit?: number | null;
  errorType?: string;
};

type PlanFailure = { ok: false; code: string };
type DescribeSuccess = { ok: true; selection: InboundIdentitySelection };
type BuildSuccess = { ok: true; plan: InboundIdentityPlan };

function failure(code: string): PlanFailure {
  return { ok: false, code };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function realityServerNameCode(serverName: string): string | undefined {
  return serverNamePattern.test(serverName) ? undefined : 'REALITY_TARGET_INVALID';
}

export function realityTargetCode(realityTarget: string): string | undefined {
  if (!realityTargetPattern.test(realityTarget)) return 'REALITY_TARGET_INVALID';
  const port = Number(realityTarget.slice(realityTarget.lastIndexOf(':') + 1));
  if (!Number.isInteger(port) || port < 1 || port > 65535) return 'REALITY_TARGET_INVALID';
  return undefined;
}

export function realityIdentityCode(serverName: string, realityTarget: string): string | undefined {
  return realityServerNameCode(serverName) ?? realityTargetCode(realityTarget);
}

// Same listen-port rule as clean-host installPlan: 1024–65535, not an SSH port, not already listening.
export function setupListenPortCode(port: number, sshPort: number, listeners: readonly string[], sshEndpointPort?: number): string | undefined {
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === sshPort || sshEndpointPort === port) return 'INSTALL_PORT_INVALID';
  if (listeners.some(line => new RegExp(`:${port}(?:\\s|$)`).test(line))) return 'INSTALL_PORT_IN_USE';
  return undefined;
}

export function inboundPreviewNote(action: 'update-inbound' | 'finish-inbound' | 'unchanged', change: InboundChangeKind = 'identity'): string {
  if (action === 'finish-inbound') {
    return '配置已在服务器上。确认后只自动带回该入站上的每个客户端，不再次改写入站。终端只打印路径。';
  }
  if (action === 'unchanged') {
    if (change === 'port') return '监听端口没有变化，不会重启 xray，也不会改写现行文件。';
    return 'SNI 与握手目标没有变化，不会重启 xray，也不会改写现行文件。';
  }
  if (change === 'port') {
    return '先在云安全组追加新端口的放行，先不要删除旧的放行。主机防火墙只通过已有的 routequay harden --plan 查看；harden --apply 需要另一次明确的操作员确认。harden 只追加放行，旧端口规则可以保留。然后再执行 inbound --apply --port。新端口确认可用之后，旧端口由操作员自己收紧或删除。这条命令不删除云安全组或主机防火墙规则，也不调用 harden。确认后重启 xray；重启失败则回滚配置。成功后自动带回该入站上的每个客户端。终端只打印路径。';
  }
  return '应用前会检查 TLS 1.3、证书主机名和 ALPN h2，失败则不写入。通过后重启 xray，并自动带回该入站上的每个客户端。终端只打印路径。不修改监听端口，也不修改防火墙或云安全组。';
}

function firstInstallInbound(inbound: unknown): inbound is Record<string, unknown> {
  if (!isRecord(inbound) || inbound.tag !== firstInstallTag || inbound.protocol !== 'vless' || !isRecord(inbound.streamSettings)) return false;
  if (inbound.streamSettings.security !== 'reality') return false;
  if (typeof inbound.listen === 'string' && ['127.0.0.1', '::1', 'localhost'].includes(inbound.listen)) return false;
  const network = inbound.streamSettings.network ?? 'tcp';
  if (network !== 'tcp' && network !== 'raw') return false;
  return Number.isInteger(inbound.port) && Number(inbound.port) >= 1 && Number(inbound.port) <= 65535;
}

function selectInbound(config: Record<string, unknown>, inbound: string | undefined): { index: number } | PlanFailure {
  if (!Array.isArray(config.inbounds)) return failure('INBOUND_NOT_FIRST_INSTALL');
  const eligible = config.inbounds.flatMap((item, index) => firstInstallInbound(item) ? [index] : []);
  if (!inbound) {
    if (eligible.length === 1) return { index: eligible[0]! };
    return failure(eligible.length === 0 ? 'INBOUND_NOT_FIRST_INSTALL' : 'INBOUND_SELECTION_REQUIRED');
  }
  const match = /^inbound-([1-9]\d*)$/.exec(inbound);
  if (!match) return failure('INBOUND_NOT_FOUND');
  const index = Number(match[1]) - 1;
  if (index < 0 || index >= config.inbounds.length || !isRecord(config.inbounds[index])) return failure('INBOUND_NOT_FOUND');
  if (!firstInstallInbound(config.inbounds[index])) return failure('INBOUND_NOT_FIRST_INSTALL');
  return { index };
}

function realitySettings(inbound: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!isRecord(inbound.streamSettings) || !isRecord(inbound.streamSettings.realitySettings)) return undefined;
  return inbound.streamSettings.realitySettings;
}

function realityKey(reality: Record<string, unknown>): RealityKey | undefined {
  const target = Object.hasOwn(reality, 'target');
  const dest = Object.hasOwn(reality, 'dest');
  if (target === dest) return undefined;
  const key: RealityKey = target ? 'target' : 'dest';
  return typeof reality[key] === 'string' && reality[key].length > 0 ? key : undefined;
}

function clientRefs(config: Record<string, unknown>, inboundIndex: number): string[] {
  const inbound = (config.inbounds as unknown[])[inboundIndex];
  if (!isRecord(inbound) || !isRecord(inbound.settings) || !Array.isArray(inbound.settings.clients)) return [];
  const refs: string[] = [];
  inbound.settings.clients.forEach((client, index) => {
    if (isRecord(client) && typeof client.id === 'string' && /^[0-9a-f-]{36}$/i.test(client.id)) {
      refs.push(`inbound-${inboundIndex + 1}-client-${index + 1}`);
    }
  });
  return refs;
}

export function describeInboundChange(config: unknown, input: InboundChangeInput = {}): DescribeSuccess | PlanFailure {
  const portRequested = input.port !== undefined;
  const identityRequested = Boolean(input.serverName || input.realityTarget);
  if (portRequested && identityRequested) return failure('CONFLICTING_OPTIONS');
  if (!portRequested && !identityRequested) return failure('INBOUND_CHANGE_REQUIRED');
  if (portRequested && (!Number.isInteger(input.port) || Number(input.port) < 1024 || Number(input.port) > 65535)) return failure('INSTALL_PORT_INVALID');
  if (input.serverName && realityServerNameCode(input.serverName)) return failure('REALITY_TARGET_INVALID');
  if (input.realityTarget && realityTargetCode(input.realityTarget)) return failure('REALITY_TARGET_INVALID');
  if (!isRecord(config)) return failure('INBOUND_NOT_FIRST_INSTALL');
  const selected = selectInbound(config, input.inbound);
  if (!('index' in selected)) return selected;
  const inbound = (config.inbounds as unknown[])[selected.index];
  if (!isRecord(inbound)) return failure('INBOUND_NOT_FIRST_INSTALL');
  const reality = realitySettings(inbound);
  if (!reality) return failure('REALITY_PARAMETERS_AMBIGUOUS');
  const names = reality.serverNames;
  if (!Array.isArray(names) || names.length !== 1 || typeof names[0] !== 'string') return failure('REALITY_PARAMETERS_AMBIGUOUS');
  const key = realityKey(reality);
  if (!key) return failure('REALITY_TARGET_KEY_AMBIGUOUS');
  const currentTarget = reality[key];
  if (typeof currentTarget !== 'string') return failure('REALITY_TARGET_KEY_AMBIGUOUS');
  const currentPort = Number(inbound.port);
  if (portRequested) {
    const listenPort = Number(input.port);
    return {
      ok: true,
      selection: {
        inboundRef: `inbound-${selected.index + 1}`,
        inboundIndex: selected.index,
        serverName: names[0],
        realityTarget: currentTarget,
        realityKey: key,
        change: 'port',
        listenPort,
        unchanged: listenPort === currentPort,
        autoPullClients: clientRefs(config, selected.index)
      }
    };
  }
  const serverName = input.serverName ?? names[0];
  const realityTarget = input.realityTarget ?? currentTarget;
  if (realityIdentityCode(serverName, realityTarget)) return failure('REALITY_TARGET_INVALID');
  return {
    ok: true,
    selection: {
      inboundRef: `inbound-${selected.index + 1}`,
      inboundIndex: selected.index,
      serverName,
      realityTarget,
      realityKey: key,
      change: 'identity',
      listenPort: currentPort,
      unchanged: serverName === names[0] && realityTarget === currentTarget,
      autoPullClients: clientRefs(config, selected.index)
    }
  };
}

export function buildInboundChange(config: unknown, input: InboundChangeInput = {}): BuildSuccess | PlanFailure {
  const described = describeInboundChange(config, input);
  if (!described.ok) return described;
  if (described.selection.unchanged) return failure('INBOUND_UNCHANGED');
  const next = structuredClone(config) as Record<string, unknown>;
  const inbound = (next.inbounds as Record<string, unknown>[])[described.selection.inboundIndex];
  if (!isRecord(inbound)) return failure('INBOUND_NOT_FIRST_INSTALL');
  if (described.selection.change === 'port') {
    inbound.port = described.selection.listenPort;
    return { ok: true, plan: { ...described.selection, next, canonicalHash: canonicalDigest(next) } };
  }
  const reality = (inbound.streamSettings as Record<string, unknown>)?.realitySettings as Record<string, unknown>;
  reality.serverNames = [described.selection.serverName];
  reality[described.selection.realityKey] = described.selection.realityTarget;
  return { ok: true, plan: { ...described.selection, next, canonicalHash: canonicalDigest(next) } };
}

export function readLiveInboundIdentity(config: unknown, inboundIndex: number): InboundIdentitySelection | undefined {
  if (!isRecord(config) || !Array.isArray(config.inbounds) || !firstInstallInbound(config.inbounds[inboundIndex])) return undefined;
  const inbound = config.inbounds[inboundIndex];
  const reality = realitySettings(inbound);
  if (!reality || !Array.isArray(reality.serverNames) || reality.serverNames.length !== 1 || typeof reality.serverNames[0] !== 'string') return undefined;
  const key = realityKey(reality);
  if (!key || typeof reality[key] !== 'string') return undefined;
  const serverName = reality.serverNames[0];
  const realityTarget = reality[key];
  return {
    inboundRef: `inbound-${inboundIndex + 1}`,
    inboundIndex,
    serverName,
    realityTarget,
    realityKey: key,
    change: 'identity',
    listenPort: Number(inbound.port),
    unchanged: false,
    autoPullClients: clientRefs(config, inboundIndex)
  };
}

export function buildInboundChangeScript(payload: InboundChangePayload): string {
  if (!/^[a-f0-9]{32}$/.test(payload.jobId)) return '';
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
  const python = readFileSync(new URL('./xray-inbound.py', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  return `#!/bin/bash
set -euo pipefail
umask 077
export ROUTEQUAY_INBOUND_PAYLOAD='${encoded}'
python3 - <<'PY'
${python}
PY
`;
}

const remoteErrorPattern = /^ROUTEQUAY_INBOUND_ERROR ([A-Za-z_][A-Za-z0-9_]{0,63})$/;

export function readInboundApplyResult(output: { stdout?: string | null; stderr?: string | null; status?: number | null }): InboundApplyResult {
  const marker = (output.stdout ?? '').trim();
  const allowed: InboundApplyStatus[] = ['ROUTEQUAY_INBOUND_APPLIED', 'ROUTEQUAY_INBOUND_RESTORED', 'ROUTEQUAY_INBOUND_REFUSED',
    'ROUTEQUAY_INBOUND_UNVERIFIED', 'ROUTEQUAY_INBOUND_H2_UNVERIFIED', 'ROUTEQUAY_INBOUND_ROLLBACK_FAILED'];
  let errorType: string | undefined;
  for (const line of (output.stderr ?? '').split(/\r?\n/)) {
    const match = remoteErrorPattern.exec(line.trim());
    if (match?.[1]) { errorType = match[1]; break; }
  }
  return {
    status: allowed.includes(marker as InboundApplyStatus) ? marker as InboundApplyStatus : 'UNRECOGNIZED',
    remoteExit: output.status ?? null,
    ...(errorType ? { errorType } : {})
  };
}
