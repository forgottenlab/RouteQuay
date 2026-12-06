import {
  mihomoGroupName,
  mihomoProxyName,
  renderVlessRealityUri,
  type ClientConnectionSpec,
  type ExportFormat
} from "./client-connection.ts";
import { hysteria2ProxyName, type Hysteria2ConnectionSpec } from "./hysteria2-client.ts";
import { renderSingBoxProfile } from "./sing-box-json.ts";

function quoteYaml(value: string): string {
  return `"${value
    .replaceAll("\\", "\\\\")
    .replaceAll("\"", "\\\"")
    .replaceAll("\n", "\\n")
    .replaceAll("\r", "\\r")
    .replaceAll("\t", "\\t")}"`;
}

function proxyLines(spec: ClientConnectionSpec): string[] {
  const lines = [
    `    name: ${quoteYaml(mihomoProxyName(spec))}`,
    `    type: "vless"`,
    `    server: ${quoteYaml(spec.server)}`,
    `    port: ${spec.port}`,
    `    uuid: ${quoteYaml(spec.uuid)}`,
    `    network: "tcp"`,
    `    tls: true`
  ];
  if (spec.flow) lines.push(`    flow: ${quoteYaml(spec.flow)}`);
  lines.push(
    `    servername: ${quoteYaml(spec.serverName)}`,
    `    client-fingerprint: "chrome"`,
    `    encryption: "none"`,
    `    reality-opts:`,
    `      public-key: ${quoteYaml(spec.publicKey)}`,
    `      short-id: ${quoteYaml(spec.shortId)}`,
    `      support-x25519mlkem768: true`
  );
  const [first, ...rest] = lines;
  return [`  - ${first.trimStart()}`, ...rest];
}

/**
 * udp and packet-encoding are omitted. Mihomo's omitted udp value is false.
 * The installer inbound is VLESS + REALITY + Vision over TCP and does not set
 * packetEncoding, so this file does not claim UDP and does not write xudp.
 */
export function renderMihomoProvider(spec: ClientConnectionSpec): string {
  return [
    "# RouteQuay mihomo-provider：仅包含 proxies 列表，不含 URI。未声明 UDP。",
    "proxies:",
    ...proxyLines(spec),
    ""
  ].join("\n");
}

export function renderMihomoProfile(spec: ClientConnectionSpec): string {
  const proxy = mihomoProxyName(spec);
  const group = mihomoGroupName(spec);
  return [
    "# RouteQuay mihomo-profile：一个节点、一个 select 组、一条 MATCH。不开启 TUN，不改系统 DNS。",
    "mode: \"rule\"",
    "proxies:",
    ...proxyLines(spec),
    "proxy-groups:",
    `  - name: ${quoteYaml(group)}`,
    "    type: \"select\"",
    "    proxies:",
    `      - ${quoteYaml(proxy)}`,
    "rules:",
    `  - ${quoteYaml(`MATCH,${group}`)}`,
    ""
  ].join("\n");
}

function hysteriaProxyLines(spec: Hysteria2ConnectionSpec): string[] {
  const lines = [
    `    name: ${quoteYaml(hysteria2ProxyName(spec))}`,
    `    type: "hysteria2"`,
    `    server: ${quoteYaml(spec.server)}`,
    `    port: ${spec.port}`,
    `    password: ${quoteYaml(spec.password)}`,
    `    sni: ${quoteYaml(spec.serverName)}`,
    `    skip-cert-verify: false`,
    ...(spec.certificateFingerprint ? [`    fingerprint: ${quoteYaml(spec.certificateFingerprint)}`] : []),
    `    alpn:`,
    `      - "h3"`
  ];
  const [first, ...rest] = lines;
  return [`  - ${first.trimStart()}`, ...rest];
}

export function renderMihomoHysteriaProfile(spec: Hysteria2ConnectionSpec): string {
  const proxy = hysteria2ProxyName(spec);
  const group = `${proxy}-select`;
  return [
    "# RouteQuay mihomo-profile：UDP/Hysteria2。一个节点、一个 select 组、一条 MATCH。不开启 TUN，不改系统 DNS。",
    "mode: \"rule\"",
    "proxies:",
    ...hysteriaProxyLines(spec),
    "proxy-groups:",
    `  - name: ${quoteYaml(group)}`,
    "    type: \"select\"",
    "    proxies:",
    `      - ${quoteYaml(proxy)}`,
    "rules:",
    `  - ${quoteYaml(`MATCH,${group}`)}`,
    ""
  ].join("\n");
}

export function renderMihomoDualProfile(reality: ClientConnectionSpec, hysteria: Hysteria2ConnectionSpec): string {
  const realityName = mihomoProxyName(reality);
  const hysteriaName = hysteria2ProxyName(hysteria);
  const group = `rq-${reality.nodeId}-dual-select`;
  return [
    "# RouteQuay mihomo-profile：TCP/REALITY 与 UDP/Hysteria2。一个 select 组，客户端可以切换。不开启 TUN，不改系统 DNS。",
    "# TCP/REALITY",
    "# UDP/Hysteria2",
    "mode: \"rule\"",
    "proxies:",
    ...proxyLines(reality),
    ...hysteriaProxyLines(hysteria),
    "proxy-groups:",
    `  - name: ${quoteYaml(group)}`,
    "    type: \"select\"",
    "    proxies:",
    `      - ${quoteYaml(realityName)}`,
    `      - ${quoteYaml(hysteriaName)}`,
    "rules:",
    `  - ${quoteYaml(`MATCH,${group}`)}`,
    ""
  ].join("\n");
}

export function renderClientExport(format: ExportFormat, spec: ClientConnectionSpec): string {
  if (format === "v2rayn") return `${renderVlessRealityUri(spec)}\n`;
  if (format === "mihomo-provider") return renderMihomoProvider(spec);
  if (format === "mihomo-profile") return renderMihomoProfile(spec);
  if (format === "sing-box") return renderSingBoxProfile(spec);
  throw new Error("EXPORT_FORMAT_UNSUPPORTED");
}
