import { renderQrPng } from "./vless-qr.ts";

/**
 * Local Hysteria2 client material. The auth string is the Xray users[].auth
 * password. It is not a VLESS UUID and is not printed by the CLI.
 */
export type Hysteria2ConnectionSpec = {
  nodeId: string;
  userRef: string;
  server: string;
  port: number;
  password: string;
  serverName: string;
  alpn: "h3";
  protocol: "hysteria2";
  listen: "udp";
  certificateFingerprint?: string;
};

export function hysteria2ConnectionSpec(input: {
  nodeId: string;
  userRef: string;
  server: string;
  port: number;
  password: string;
  serverName: string;
  certificateFingerprint?: string;
}): Hysteria2ConnectionSpec {
  if (input.certificateFingerprint !== undefined && !/^[0-9a-f]{64}$/.test(input.certificateFingerprint)) {
    throw new Error("HYSTERIA2_CERT_UNAVAILABLE");
  }
  return {
    nodeId: input.nodeId,
    userRef: input.userRef,
    server: input.server,
    port: input.port,
    password: input.password,
    serverName: input.serverName,
    alpn: "h3",
    protocol: "hysteria2",
    listen: "udp",
    ...(input.certificateFingerprint ? { certificateFingerprint: input.certificateFingerprint } : {})
  };
}

export function hysteria2ProxyName(spec: Pick<Hysteria2ConnectionSpec, "nodeId" | "userRef">): string {
  return `rq-${spec.nodeId}-udp-hysteria2-${spec.userRef}`;
}

export function endpointHost(server: string): string {
  return server.includes(":") && !server.startsWith("[") ? `[${server}]` : server;
}

export function renderHysteria2Uri(spec: Hysteria2ConnectionSpec): string {
  // Official Hysteria2 URI query. pinSHA256 is the server-certificate SHA-256.
  // insecure is not set. alpn is kept for clients that already read it.
  if (!spec.certificateFingerprint || !/^[0-9a-f]{64}$/.test(spec.certificateFingerprint)) {
    throw new Error("HYSTERIA2_CERT_UNAVAILABLE");
  }
  const user = encodeURIComponent(spec.password);
  const host = endpointHost(spec.server);
  const sni = encodeURIComponent(spec.serverName);
  const pin = encodeURIComponent(spec.certificateFingerprint);
  const label = encodeURIComponent(`${spec.nodeId}-udp-hysteria2`);
  return `hysteria2://${user}@${host}:${spec.port}?sni=${sni}&alpn=h3&pinSHA256=${pin}#${label}`;
}

export function hysteria2UriFileName(userRef: string): string {
  return `${userRef}.udp-hysteria2.txt`;
}

export function hysteria2QrFileName(userRef: string): string {
  return `${userRef}.udp-hysteria2.png`;
}

export function dualMihomoFileName(): string {
  return "dual.tcp-reality+udp-hysteria2.mihomo-profile.yaml";
}

export function renderHysteria2QrPng(spec: Hysteria2ConnectionSpec): Buffer {
  return renderQrPng(renderHysteria2Uri(spec));
}
