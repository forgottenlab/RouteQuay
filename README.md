<h1 align="center">🧭 RouteQuay</h1>

<p align="center">Simple infrastructure. Clear control.</p>

<p align="center">🌐 <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a></p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/TypeScript-5.9.3%20dev-3178c6?style=flat-square&amp;labelColor=555555&amp;logo=typescript&amp;logoColor=white" alt="TypeScript 5.9.3 development dependency"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.19.0-3e7535?style=flat-square&amp;labelColor=555555" alt="Node.js 22.19.0 minimum in package engines"></a>
  <a href="https://github.com/forgottenlab/RouteQuay/actions/workflows/linux-check.yml"><img src="https://img.shields.io/github/actions/workflow/status/forgottenlab/RouteQuay/linux-check.yml?branch=main&amp;style=flat-square&amp;label=Linux%20check" alt="Linux check workflow status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-456e91?style=flat-square&amp;labelColor=555555" alt="MIT license"></a>
</p>

**Release status:** The current official version is 0.2.0. The first public version was 0.1.0. Windows install uses the slim runtime zip `routequay-runtime-win.zip` from the GitHub Release tag `v0.2.0`. This is not a 1.0 guarantee. Live coverage remains the limited record in the [testing notes](docs/TESTING.zh-CN.md).

RouteQuay is a lightweight network access and server management toolkit. It is a local-first toolkit for explicit, inspectable network-access and server operations. Its **first supported scope is the Xray CLI**, not a full VPN, overlay network, or web administration platform.

## ✨ Why RouteQuay?

Several mature networking and Xray management projects already exist. RouteQuay does not aim to replace them or compete on the number of features. It focuses on a smaller task: deploying or adopting an Xray instance over SSH, checking its state, and exporting a usable client configuration with safety checks and predictable behavior.

**Principles:** real problems first · explain before executing · safe by default · local-first · test before release.

## 🚀 Current CLI scope

| Capability | Current state |
|---|---|
| First-time Xray installation on tested Linux systems | Verified in integration tests |
| Adopt an existing Xray installation without replacing it | Verified in integration tests |
| Read-only deployment planning and node status | Implemented and tested |
| Export a VLESS/REALITY client link for v2rayN | Verified end-to-end |
| Export a local VLESS QR PNG (`vless-qr`) | Offline decode in unit tests; 2026-11-21 v2rayN GUI image import succeeded on the two recorded nodes. 2026-11-23: Shadowrocket imported the same clipboard `vless://` URI used for v2rayN paste, and scanned the offline VLESS QR. Import only; no traffic or egress result |
| Export Mihomo YAML (`mihomo-provider` or `mihomo-profile`) | 2026-11-21: on Ubuntu 24.04 and Debian 13 with Xray 26.11.9, Mihomo 1.19.33 required unquoted `support-x25519mlkem768: true`. 2026-11-23: FlClash 0.9.4 imported the official `mihomo-profile` YAML by file import, and delay tests succeeded on both acceptance nodes. Import the official export, not an edited test copy. Not every version pair |
| Export a local sing-box JSON profile (`sing-box`) | 2026-11-23: the official exported JSON passed sing-box 1.14.4 `sing-box check -c`. The REALITY handshake to Xray 26.11.9 failed with `reality verification failed`. Official 1.14.4 strips `X25519MLKEM768` from the REALITY ClientHello. On the same path, Mihomo 1.19.33 with official `reality-opts.support-x25519mlkem768: true` succeeded. Do not weaken server REALITY, change `minClientVer`, or add unofficial sing-box JSON fields |
| Add one person or device (`add-client`) | Local tests append one client UUID on an adopted inbound, keep existing client ids and shared REALITY settings, and write the five files for that client. `minClientVer` is left unchanged. The terminal prints paths only. 2026-11-28 (Asia/Shanghai, 13:18–13:19): the checkout CLI ran `add-client --apply` on one Debian test node, exit 0, result `client-added`, two client refs listed, local files written, and the leftover journal cleared. The official install was updated that day; official-path `add-client` was not retested. Ubuntu was not applied |
| Change SNI, handshake target, or listen port on a managed inbound (`inbound`) | Only tag `vpncp-reality`. The SNI path changes one `serverNames` entry and the existing `target` or `dest`, and leaves the listen port unchanged. `--port` is a separate invocation, changes only the listen port, cannot be combined with `--server-name` or `--reality-target`, and uses the same checks as clean-host `setup --port`. Keys, shortIds, flow, client ids, and `minClientVer` stay unchanged. `harden` is not run, and firewall or cloud security-group rules are not deleted. 2026-12-04 (Asia/Shanghai): the operator assistant ran PR CLI `61187b0` from a separate sandbox worktree, with `--data-dir` on the existing checkout node state, not the official install path. Real SSH reached adopted Debian 13 (x86_64, systemd/apt, 2 clients) and Ubuntu 24.04 LTS (1 client): Xray 26.11.9, `managed`, service `active`, `diskMatchesRunning=true`, `inbound-1`, write key `target`, then-current identity `www.cloudflare.com` / `www.cloudflare.com:443`. Same-identity `--plan` exited 0, `unchanged` / `action=unchanged`, `realityCheck=not-required`, `autoPull=false`, `changesFirewall=false`. A plan for `www.microsoft.com:443` exited 0, `planned` / `update-inbound`, `autoPull=true`. Authorized apply to Microsoft, then restore to Cloudflare: both nodes exited 0, `inbound-updated`, `changed=true`, service `active`. Auto-pull wrote five formats per client (Ubuntu 5 files, Debian 10). No leftover inbound-change journal. Follow-up `status` stayed `managed` / `active`. No client handshake. Live `finish-inbound`, restart-failure rollback, and a failing live TLS pre-check were not run. That live run did not change the listen port. On 2026-12-05 (Asia/Shanghai) `routequay inbound --apply --port` changed the listen port on the adopted Debian 13 and Ubuntu 24.04 test nodes from 8443 to 8444 and left both nodes on 8444. 8444 is the verified listen port for that test, not the clean-host `setup --port` default, which stays 8443. `--port` was not combined with SNI or handshake target. SNI and handshake target stayed `www.cloudflare.com` / `www.cloudflare.com:443`. Auto-pull wrote the clients on that inbound (Debian 2, Ubuntu 1); the terminal printed paths only. The operator added 8444 on the cloud security group first and did not delete the existing 8443 allows. `inbound` did not change the security group or the host firewall. After apply, an isolated Ubuntu client using the new export completed the documented outbound self-check to `https://www.gstatic.com/generate_204` with HTTP 204 over HTTP and SOCKS. On Debian the new port was not reachable until a separately authorized `routequay harden --apply` (add-only for 8444, nftables, previous 8443 host-firewall allows kept, cloud security group unchanged) exited 0 with status `hardened`; the same self-check then returned HTTP 204 over HTTP and SOCKS. The official install path and live restart-failure rollback were not run. This record does not re-test SNI or handshake-target changes. See the [testing notes](docs/TESTING.zh-CN.md) |
| Local client groups | Operator-chosen names group already issued clients. Members are `inbound-N-client-N` refs. `status` lists the groups. `export` / `pull` can write each member's own current files. Groups are not uploaded and do not enforce traffic, expiry, enablement, or remote deletion. This was not run against a live SSH host |
| Bring client files back to this machine (`pull`) | A successful first install, and an adoption that changes local state, writes into the active data root. `pull` can be run again later. The five current files are a VLESS URI, a QR PNG, a Mihomo provider, a Mihomo profile, and sing-box JSON. The terminal prints paths only. A marked install and an unmarked checkout use different data roots, with no automatic migration. There is no subscription URL |
| Explicitly update a server endpoint while preserving SSH host identity | Implemented and tested |
| SSH identity checks, transaction recovery, local state protection | Implemented; see limitations |
| Host hardening (`harden`) | Explicit `--plan` / `--apply`. Source-restricted host firewall (nftables, or already-active ufw/firewalld), SSH key-only, and an Xray systemd sandbox. Operator CIDRs are add-only. Cloud security groups are unchanged. `setup` does not call this command. 2026-11-30: one checkout-CLI `harden --apply` on a Debian test node returned exit 3, `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`. The following `status` and `harden --plan` succeeded. Ubuntu `--apply` has not been run. See the [self-check](docs/CHECKLIST.md) |
| Optional Hysteria2 (`setup --stack`, `hysteria2`) | Default setup stays VLESS/REALITY. `reality+hysteria2` or `hysteria2` adds UDP/Hysteria2 on the same Xray 26.11.9 process. The operator supplies the certificate and domain; there is no ACME. Exports are local files and the terminal prints paths only. `harden` only adds the UDP allow. `export --to hysteria2`, `hysteria2-qr`, and `mihomo-dual` can be run again; identical bytes stay, and different bytes return `OUTPUT_EXISTS`. Mihomo YAML uses `fingerprint`. The URI and QR use the official `pinSHA256` query for the same leaf SHA-256. Neither sets `insecure` nor turns `skip-cert-verify` true. If that fingerprint is missing, all three exports return `HYSTERIA2_CERT_UNAVAILABLE`. Older files without the pin are not overwritten; use `pull` or a new `--out`. On 2026-12-06 (Asia/Shanghai), one new empty test host completed the isolated outbound self-check: REALITY, then Hysteria2/QUIC after an explicit attach on the same Xray process, both returned final HTTP 204 over HTTP and SOCKS. The Hysteria2 check used a local private CA and left certificate verification on. That self-check is the usability evidence. A GUI delay counts only when it succeeds. Delay -1 or a skipped test is not proof, and a node appearing in a list is not connectivity proof. FlClash file-imported a dual YAML with the probed leaf `fingerprint` and `skip-cert-verify: false`, without a Windows root CA. One trial showed both VLESS and Hysteria2 delays in the mid-200 ms range; a later Hysteria2 delay timed out and is recorded as intermittent UDP/QUIC instability, not a pin failure. REALITY VLESS text and QR imported in v2rayN with a successful delay test. FlClash imported the REALITY `mihomo-profile` with a successful VLESS delay. Official sing-box JSON appeared in the sing-box 1.14.3 GUI with no latency or connectivity evidence. There is still no official Hysteria2 sing-box export, and the ML-KEM REALITY limitation is unchanged; do not weaken the server. A Hysteria2 URI/QR without `pinSHA256` imported into v2rayN with an empty pin field, delay -1, and `x509: certificate signed by unknown authority`. After `pinSHA256`, v2rayN imported the new URI and the new QR from a default export with no `--hysteria2-ca`. The pin field was filled, delay was about 230 ms, and one Cloudflare speed test completed while that node was selected. v2rayN may turn allow-insecure on by itself when a pin is present; the Xray path still uses `pinnedPeerCertSha256`. The Fingerprint dropdown is a uTLS preset, and leaving it empty is expected. FlClash desktop QR import failed with `MissingPluginException` before URL parse; use a YAML file. Importing `mihomo-provider` as a whole FlClash config can show no proxies; use `mihomo-profile` or `mihomo-dual`. One speed sample the same day is not a benchmark: an Oregon exit over IPv6 was about 35 Mb/s down, 63 Mb/s up, and 253 ms; minutes later a commercial path to a Los Angeles Cloudflare server over IPv4 was about 39 Mb/s down, 33 Mb/s up, and 192 ms. ICE packet-loss measurement timed out on both. Download was similar, upload was higher on the Oregon Hysteria2 path, and latency was higher, which fits a farther exit. This does not mean Hysteria2 or UDP is always faster. Both the host egress path and Hysteria2/QUIC on a high-latency international link may have contributed. See the [testing notes](docs/TESTING.zh-CN.md) |
| Web management UI and broader network management | Experimental; **not part of the first stable scope** |

**Tested deployment targets:** Ubuntu 24.04 LTS and Debian 13, with Xray v26.11.9 used in the recorded real-machine tests. This is **not** a claim of support for every Linux distribution, hosting provider, transport, or client.

The primary command is `routequay`. `vpncp` remains a compatibility entry for the same program. Source files may still use the earlier name.

## Optional local assistant (Path B)

Path A is the `routequay` command. Setup, status, export, pull, add-client, and local groups need no assistant.

Path B is an optional local skill at `.agents/skills/routequay/SKILL.md`. The CLI never reads it. A local assistant sees it only when the operator opens this repository in an assistant that loads `.agents/skills/`, or copies that directory into the user skill directory on this machine. Until it is loaded, Path A is unchanged. The assistant may run only existing `routequay` commands, and it reports paths, node ids, `inbound-N-client-N` refs, group names, and status or error codes. Do not install, copy, or run this skill on the Xray host.

Host firewall changes are the explicit `routequay harden` command. The skill may run that command and does not invent another path. It does not create, change, or delete cloud security groups. The Windows slim runtime zip does not include this skill. Do not install this skill on the Xray host.

## 📦 Installation and prerequisites

Node.js 22.19.0 or newer and npm must already be installed. The installer does not install Node.js.

The Windows package for the current official version, 0.2.0, is `routequay-runtime-win.zip` on the GitHub Release tag `v0.2.0`. The first public package remains tag `v0.1.0`. Unpack the current zip and run this from that directory:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Yes -ConfirmPath
```

The PowerShell script is `scripts/install.ps1` inside the zip and has to run with the rest of that package. `-ConfirmPath` confirms a current-user PATH change. Omitting it asks first; a non-interactive run that does not confirm leaves PATH unchanged. `-InstallDir` chooses the program directory. `routequay` is the command, and `vpncp` is the compatibility entry for the same program. Program files stay separate from `%USERPROFILE%\.routequay\`. Update and uninstall leave that user configuration in place by default. See [Windows install](docs/INSTALL.md).

From this checkout, Node runs TypeScript directly; `build` performs type checking and creates no bundle:

```powershell
npm ci
npm run build
npm run check
.\routequay.cmd --help
```

`.\vpncp.cmd` remains available and runs the same program. Update an existing install from the newly unpacked runtime or from the checkout:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action update -Yes
```

That command updates program files in the existing destination. It does not delete user configuration, and it does not move node state out of the checkout. Without `-ConfirmPath`, a non-interactive run leaves PATH unchanged and the installer reports `pathUpdated` as `false`; an interactive run still asks. When the current-user PATH already contains the program directory and this run does not confirm PATH, the update leaves PATH unchanged. `routequay init-config` creates the operator config when it is missing and prints only that path. `npm run pack:runtime` writes the same slim package to `dist/routequay-runtime-win.zip` and does not create a GitHub Release.

For the validated Windows-based operator workflow, prerequisites include an available OpenSSH client, a configured SSH host alias, working key-based access and known host-key verification. The remote Linux host must meet the tool's supported environment and privilege checks.

`ssh.configPath` in the operator config is passed as `ssh -F` to both `ssh -G` and the connection. A node's `identityFile` is a key path; the connection receives it as `ssh -i` together with `IdentitiesOnly=yes`. Omit either field to keep OpenSSH's default config lookup and key selection. The example template omits both paths, so `init-config` does not point ssh at a placeholder. Add a path that already exists on the operator machine, or leave the field out. `BatchMode=yes` and `StrictHostKeyChecking=yes` stay on the command line. See the [install notes](docs/INSTALL.md).

The validated management environment is Windows with PowerShell and OpenSSH. Remote first-install targets are Debian 13 and Ubuntu 24.04 on x86_64; aarch64 selection has local coverage only. A remote clean host needs systemd, root or non-interactive sudo, Python 3, curl, OpenSSL and the existing tools checked by the installer. Missing tools stop the operation; packages are not auto-installed.

## 🖥️ CLI quick reference

Run commands from the project checkout using PowerShell, or from any new terminal after the Windows install adds `routequay` to the current-user PATH. `example-node` is an SSH host alias configured by the operator; it is not a default server. `vpncp` accepts the same arguments.

```powershell
# Inspect the intended setup operation without making changes.
.\routequay.cmd setup example-node --plan
.\routequay.cmd harden example-node --plan

# Inspect an already configured node.
.\routequay.cmd status example-node

# Plan one new client on that node. Apply writes five private files and prints paths only.
.\routequay.cmd add-client example-node --plan

# Group already issued clients on this machine. The operator chooses the name. Output is the name, ref, and path only.
.\routequay.cmd group example-node create self
.\routequay.cmd group example-node add-member self --client inbound-1-client-1

# Export a client URI to a protected local file; do not paste it into an issue.
.\routequay.cmd export example-node --to v2rayn
.\routequay.cmd export example-node --to vless-qr

# Mihomo / Clash Meta: a proxies list, or a minimal profile file.
.\routequay.cmd export example-node --to mihomo-provider
.\routequay.cmd export example-node --to mihomo-profile

# sing-box: one local JSON file. Import that file; there is no subscription URL.
.\routequay.cmd export example-node --to sing-box

# Write all five current files into the active data root. The terminal prints paths only.
.\routequay.cmd pull example-node
```

After reviewing a clean-host plan, `routequay setup example-node --apply` explicitly approves installation. On a **clean host only**, you may override first-install parameters before `--plan` or `--apply`: `--port` (default `8443`), `--server-name` (default `www.cloudflare.com`), `--reality-target` (default `${serverName}:443`), and `--client-name` (default `client-1`), plus `--version` and `--ready-timeout` as in `routequay setup --help`. These flags do not apply to adoption or to a node that is already managed; a later `setup --apply --port …` does not change an adopted inbound's port or SNI. Change the listen port of a managed first-install inbound with `routequay inbound --port`. `setup` does not change the host firewall or cloud security groups; after install, check host firewall and cloud rules as needed. An existing host may instead be adopted. Read the planned operation and backup/restore information before approving changes.

```powershell
# Clean-host first install only (ignored when adopting or when the node is already managed):
.\routequay.cmd setup example-node --plan --port 8443 --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
```

When an existing server's public address legitimately changes, the CLI also provides an explicitly authorized operation:

```powershell
# Documentation-only address from the RFC 5737 example range.
.\routequay.cmd endpoint example-node --host 203.0.113.10
```

This does **not** authorize a new SSH server identity. Strict host-key validation must continue to succeed. Do not use the example IP as a real destination.

## Client export

`routequay export <node> --to <format>` writes one private file and prints the path only. It does not print the URI, YAML, JSON, UUID, keys, or shortId. `--out` chooses another file path. When that path is already a directory, the default file name for the format is written inside it, and the directory is tightened to the current user. RouteQuay does not create that directory. A path that does not exist yet stays a file path, and its parent directory must already exist. The same bytes are left in place; different bytes are refused with `OUTPUT_EXISTS`.

`routequay add-client <node>` appends one person or device on an adopted node. The inbound keeps its port and REALITY settings. The new client is one new entry, selected later as `inbound-N-client-N`. Existing client ids stay as they are. The command does not rotate the private key, shortId, server name, or port, and it does not change `minClientVer`. `--plan` is read-only. A non-interactive run needs `--apply`. `--name` is the remote client email and defaults to `client-N`. `--owner` and `--remark` are local labels only; they are not uploaded and are not printed. After apply, xray is restarted and the five files for that new client are written under the private data directory. Human output and `--json` print paths only. A remote rollback that does not finish is `CLIENT_CHANGE_ROLLBACK_FAILED`. When the intended config is already on the server, a later `--apply` only finishes local files. The plan action is `finish-client`, and it does not append another UUID. Do not delete the client-change journal by hand.

`routequay inbound <node>` changes the REALITY SNI and handshake target on an inbound that RouteQuay created at first install (`tag` `vpncp-reality`). `--server-name` replaces the single `serverNames` entry. `--reality-target` writes the key that config already uses, `target` on a RouteQuay first install and `dest` when an adopted file still has `dest`. At least one of those flags is required. `--port` is a separate invocation, changes only the listen port, and cannot be combined with those two flags. It uses the same port checks as clean-host `setup --port`. `--plan` is read-only. `--plan` and `--apply` cannot be combined. A non-interactive or `--json` run needs `--apply`. The same hostname and `host:port` checks used by clean-host setup run first. Apply then runs the OpenSSL TLS 1.3, certificate hostname, and ALPN h2 check, and leaves the file untouched when that check fails. A successful apply restarts xray and pulls every client on that inbound so the local exports match the new SNI. If that restart fails, the previous file is restored and the local exports stay as they were. The preview says that pull will happen. The terminal prints paths only. An SNI or handshake-target change leaves the listen address, listen port, private key, shortIds, flow, client ids, and `minClientVer` as they are. A port change leaves those fields as they are and changes only the listen port. Other inbound tags are refused. `setup` and `add-client` still leave these fields unchanged on an existing node. `harden` is not run, and this command does not create, replace, or delete host-firewall or cloud security-group rules. A port preview says to add the new port on the cloud security group first and leave the old allow rule in place; host firewall changes go only through `routequay harden --plan` (`--apply` needs a separate explicit approval, and harden is add-only, so old port rules may remain); then run `inbound --apply --port`. After the new port is confirmed working, the operator may tighten or remove the old port. When the intended config is already on the server, a later `--apply` only refreshes local files. The plan action is `finish-inbound`. Do not delete the inbound-change journal by hand. On 2026-12-04 (Asia/Shanghai) the operator assistant ran the PR CLI at `61187b0` from a separate sandbox worktree. `--data-dir` pointed at the existing checkout node state, not the official install path. Real SSH reached the adopted Debian 13 and Ubuntu 24.04 LTS test nodes (Xray 26.11.9, tag `vpncp-reality`, write key `target`, then-current identity `www.cloudflare.com` / `www.cloudflare.com:443`). A same-identity `--plan` was `unchanged`. An authorized apply to `www.microsoft.com:443`, then a restore to `www.cloudflare.com:443`, both returned `inbound-updated` with the service `active` and `diskMatchesRunning=true`. Auto-pull refreshed the five export formats for each client on that inbound. There was no client-side proxy handshake. Live `finish-inbound` was not exercised; after restore, `--plan` for the current identity was `unchanged`. Restart-failure rollback and a failing live TLS pre-check remain fixture-only. On 2026-12-05 (Asia/Shanghai) a separate `inbound --apply --port` on the adopted Debian 13 and Ubuntu 24.04 test nodes changed the listen port from 8443 to 8444 and left both nodes on 8444. 8444 is that test's verified listen port, not a new clean-host default. The record is in the [testing notes](docs/TESTING.zh-CN.md).

`routequay group <node>` groups clients that are already issued. The operator chooses the name, for example self or friend-a. RouteQuay does not ship a fixed family, classmate, or friend taxonomy. Members are `inbound-N-client-N` refs. The file is `local/private/cli-nodes/<node>/groups.local.json` under the active data root; the shape is in [examples/client-groups.example.json](examples/client-groups.example.json). Like `clients.local.json`, it stays on this machine: it is not uploaded, it is not part of the server config, and it does not enforce traffic, expiry, enablement, or remote deletion. `remove` deletes that local group record only. A missing file means there are no groups yet. A partial file fails with `GROUP_STORE_INVALID` and is not rewritten, and remote clients are left as they are. `status` lists group names and member refs. `export` and `pull` accept `--group <name>` and write each member's own current files. Output remains paths only. There is no group subscription URL and no single public file for the whole group. `--owner` and `--remark` stay in `clients.local.json` and are still not printed.

`routequay pull <node>` reuses those exporters and writes five canonical files into `local/private/cli-nodes/<node>/` of the active data root: `<ref>.vless.txt`, `<ref>.vless.png`, `<ref>.mihomo-provider.yaml`, `<ref>.mihomo-profile.yaml`, and `<ref>.sing-box.json`. When more than one client exists, pass `--client <ref>`. `--out` must be an already-existing directory. A successful first install, and an adoption that changes local state, write the same five files. Automatic bring-back does not choose among several clients: adoption can finish, bring-back fails with `CLIENT_SELECTION_REQUIRED`, and the operator then runs `pull --client <ref>`. An unchanged adoption does not rewrite the five files. Default human output and `--json` print destinations and paths only. They do not print the URI, UUID, keys, or shortId. `status`, `export`, and `pull` use the same `inbound-N-client-N` refs.

There are two data roots, and nothing is migrated from one to the other. A program directory that contains the install marker `routequay-install.json` uses `%USERPROFILE%\.routequay\`. `--data-dir` overrides that root for one command, and `ROUTEQUAY_DATA_DIR` is next. `dataDir` in `config.json` applies only to that marked install; the template value is `~/.routequay`. An unmarked checkout uses the repository root, so node state stays in the repository's `local/private`. On an unmarked checkout, `dataDir` in `config.json` does not move the data root to the user profile. Node state created in the checkout is not visible to the installed `routequay` until the operator installs or adopts that node in the install data root, or points `--data-dir` at the checkout. `--data-dir` is the data root that contains `local/private`, not the `local/private` directory itself. The `nodes` list in `config.json` records operator settings such as the SSH alias. It does not replace node state under `local/private/cli-nodes/<node>/`. After an update, `%USERPROFILE%\.routequay\` may still contain only `config.json` and no node state. `routequay pull <node>` then fails with `SETUP_REQUIRED` (exit 2) before SSH. That result is expected. In the same situation `status` still attempts SSH and may return `SSH_UNAVAILABLE` (exit 4). Those are the two commands' expected results.

When local node state for that node already exists in the active data root, including a checkout, `pull` still probes the server over SSH before writing artifacts. If SSH cannot connect, the official error is `SSH_UNAVAILABLE` (exit 4). No canonical files are written or changed. Empty stdout with `Permission denied` on stderr is `SSH_AUTH_FAILED` (exit 4 as well). When the operator's cloud security group does not allow the current egress, the common result is `SSH_UNAVAILABLE`. The operator maintains that group. The CLI does not create, replace, or delete those rules. Adding an entry is the safe habit.

`pull` keeps canonical files whose bytes are identical and tightens their permissions again. Different bytes are overwritten. Symbolic links are refused. If permission tightening fails, the command fails closed and does not leave credentials in a looser file. The existing directory given to `pull --out` is tightened to the current user as well. Copies made with `export --out` are not modified by a later `pull`. `endpoint` does not refresh existing artifact files; run `pull` again after a new address.

| `--to` | Default file | When to use it |
|---|---|---|
| `v2rayn` | `<ref>.vless.txt` | A client imports a VLESS URI. This remains the default when `--to` is omitted. |
| `vless-qr` | `<ref>.vless.png` | Offline PNG QR for the same VLESS URI as `v2rayn`. No network API; scan import does not add Mihomo YAML fields. |
| `mihomo-provider` | `<ref>.mihomo-provider.yaml` | A Mihomo / Clash Meta profile already exists. The file is only a `proxies:` list, not a URI or base64 document. On 2026-12-06, using this file as a whole FlClash config could show no proxy options. Use `mihomo-profile` or `mihomo-dual` for a FlClash config. |
| `mihomo-profile` | `<ref>.mihomo-profile.yaml` | FlClash or Mihomo needs a first file: one proxy, one `select` group, and a final `MATCH` rule. |
| `sing-box` | `<ref>.sing-box.json` | A local sing-box configuration: one VLESS outbound, one `selector`, and `route.final`. No inbound, TUN, or DNS. |

Proxy and group names are `rq-<nodeId>-<clientRef>` and `rq-<nodeId>-<clientRef>-select`, so they do not collide in one file. Server `network: raw` is exported as `tcp`, matching the URI. `flow` is written only for `xtls-rprx-vision`. `encryption: none` is written only when the inbound decryption is omitted or `none`, which is also the URI's `encryption=none`. Mihomo treats that value as no extra VLESS encryption. `reality-opts` also sets `support-x25519mlkem768: true` (boolean, unquoted) for Xray 26.11.9 ML-KEM. In the 2026-11-21 record, isolated Mihomo 1.19.33 on both tested VPS hosts required this field before REALITY HTTPS succeeded. FlClash 0.9.4 (embedded Mihomo 1.19.34) imported test profiles that already contained the field that day. On 2026-11-23, FlClash 0.9.4 imported the official `mihomo-profile` by file import, and delay tests succeeded on both acceptance nodes. Import the official export, not an edited test copy. Not every Mihomo/Xray pairing is guaranteed. `udp` and `packet-encoding` are omitted: the installer does not set packet encoding, and omitted `udp` is Mihomo's false default. The profile does not enable TUN, does not change system DNS, and is not a full routing ruleset.

FlClash 0.9.0 and later can parse share links, including `vless://`. Its core calls Mihomo `ConvertsV2Ray`, and upstream has a VLESS REALITY round-trip test. Parsing a link is not a completed handshake with RouteQuay's pinned Xray 26.11.9, and a link has no groups or rules. YAML is the recommended FlClash path for that reason.

Mihomo's TLS/REALITY documentation says it will not consider compatibility with xray-core v26.7.11 or newer. RouteQuay installs only 26.11.9 and does not set `minClientVer`. In that Xray version the default `minClientVer=26.3.27` assignment is commented out, and the bundled REALITY library skips the version check when `MinClientVer` is nil. This export does not change `minClientVer` and does not weaken REALITY. A limited check on 2026-11-21 (Asia/Shanghai) for Mihomo 1.19.33 and FlClash 0.9.4 on the two tested VPS hosts, and the 2026-11-23 client acceptance retest, are recorded in the testing notes. The retest showed that FlClash 0.9.4 can import the official `mihomo-profile` by file import. The same day, Shadowrocket imported the same clipboard `vless://` URI used for v2rayN paste and scanned the offline VLESS QR; Shadowrocket is import-only in that record. These records do not extend to every Mihomo/Xray pair and do not treat a scanned VLESS QR as a carrier of the Mihomo YAML ML-KEM field. The 2026-11-21 notes do not turn the official files' isolated HTTPS run into a new status-code and egress matrix.

### sing-box

`--to sing-box` writes `<ref>.sing-box.json`. Import that file locally: `sing-box check -c <file>`, `sing-box run -c <file>`, or a client's import-from-file action. The command prints the path only. There is no hosted subscription URL.

The schema is the official outbound VLESS and TLS documents ([VLESS](https://sing-box.sagernet.org/configuration/outbound/vless/), [TLS](https://sing-box.sagernet.org/configuration/shared/tls/)) as implemented by sing-box **1.14.4** (published 2026-10-24, the newest stable release as of 2026-11-23). The same three REALITY client fields are still the whole `OutboundRealityOptions` struct on the `testing` branch as of 2026-11-19. The file contains:

- one `vless` outbound tagged `rq-<nodeId>-<clientRef>`
- one `selector` tagged `rq-<nodeId>-<clientRef>-select`, with that outbound as its only choice and its `default`
- `route.final` set to the selector

`server` and `server_port` come from the saved endpoint and inbound port. An IPv6 server is a plain address string, without brackets. `uuid` is the client id. `flow` is written only for `xtls-rprx-vision`. `network` is `tcp` when the inbound network is `tcp` or `raw`. `packet_encoding` is `""` because sing-box 1.14.4 treats a missing value as `xudp` (`protocol/vless/outbound.go`). `tls.enabled` is true. `tls.server_name` is the single REALITY server name. `tls.utls.enabled` is true and `tls.utls.fingerprint` is `chrome`, because the 1.14.4 REALITY client refuses to start unless uTLS is enabled. `tls.reality` is `enabled`, `public_key`, and `short_id` only. An empty short ID stays `""`.

`curve_preferences` is a Go TLS option added in sing-box 1.13.0. Its allowed values include `X25519MLKEM768`, and the documented order is ignored. REALITY in sing-box goes through uTLS, so this export does not write `curve_preferences` and does not copy Mihomo's `support-x25519mlkem768` into the JSON. In the 1.14.4 source, `common/tls/reality_client.go` removes `X25519MLKEM768` from the REALITY ClientHello. Commit `39501357a5` on `testing` (2026-11-14, “Stop removing X25519MLKEM768 from reality ClientHello”) keeps the fingerprint's key shares and adds no JSON field. That commit is not in the 1.14.4 release or in 1.15.0-alpha.13 (2026-10-24).

No inbound is written, so the file does not open a local proxy port. TUN and DNS are omitted, and `insecure` is not set. `minClientVer` on the server is unchanged. On 2026-11-23 the official sing-box 1.14.4 binary accepted three synthetic files with `sing-box check -c`: vision flow with a short ID, an empty short ID and no flow, and an IPv6 server. The same binary rejected a copied `support-x25519mlkem768` field as an unknown field, and rejected a REALITY outbound after `utls` was removed. That synthetic check loads JSON only and does not open a connection. The acceptance retest the same day used the official exported JSON: `sing-box check -c` passed, and the REALITY handshake to Xray 26.11.9 failed with `reality verification failed`. Official 1.14.4 strips `X25519MLKEM768` from the REALITY ClientHello. On the same path, Mihomo 1.19.33 with the official field `reality-opts.support-x25519mlkem768: true` succeeded. Do not treat weakening server REALITY, changing `minClientVer`, or adding unofficial JSON fields as a workaround. The selector can be changed through the Clash API; with one outbound, `default` already selects it.

## Host hardening

`routequay harden <node> --plan` reads an adopted node and prints the pack. It does not change the host. The pack is a source-restricted host firewall, SSH key-only, and an Xray systemd sandbox. Check the egress with the [self-check](docs/CHECKLIST.md). Ordinary `ping` is not the verdict.

nftables is preferred. ufw or firewalld is used only when that firewall is already active. The command does not install packages. The distro nftables package has to be present before that backend is visible. A non-root interactive `nft` miss is expected, because harden runs as root or `sudo -n`, often `/usr/sbin/nft`. It does not enable unattended-upgrades, logrotate, Lynis, vnStat, sysstat, mtr, iperf3, or Fail2ban. Fail2ban stays off when SSH is source-restricted. CrowdSec, AppArmor, AIDE, auditd, Netdata, Prometheus, and Grafana are not part of the pack.

Repeatable `--cidr` and `allowCidrs` in the operator config are the only sources of new networks. The checkout CLI still reads that list from the official operator config, usually `%USERPROFILE%\.routequay\config.json` on Windows, or the file named by `ROUTEQUAY_CONFIG`. It is not under the checkout `local/private`. `allowCidrs` is a sibling of `ssh`, `dataDir`, and `nodes`: a JSON array of CIDR strings with prefixes, at most 16 entries in one list, and never a field inside `ssh`. A same-named array on a node is merged with that list; more than 16 entries after the merge is `HARDEN_CIDR_INVALID`. An empty list is `HARDEN_CIDR_REQUIRED`. `0.0.0.0/0` and `::/0` are rejected. An invalid placeholder or a JSON syntax error makes `status` and `harden --plan` return `OPERATOR_CONFIG_INVALID` (exit 2), with no SSH attempt. The entries are source networks for the operator's current SSH or client egress, not the VPS address. Two servers that share one egress use one root list. After NAT or TUN, the server sees the public egress. A later WAN address is added. Existing allow rules are not deleted. The SSH port is the current SSH connection. Xray ports come from the adopted inbound configuration. `203.0.113.0/24`, `198.51.100.0/24`, `192.0.2.0/24`, and `2001:db8::/32` are documentation ranges.

A non-interactive or `--json` run changes the host only with `--apply`. `--plan` and `--apply` cannot be combined. If the current SSH source is not covered, apply stops before the default policy changes. Cloud security groups are not created, replaced, or deleted. `setup --apply` still does not change the firewall. `CHECK_FIREWALL_AND_CLOUD_RULES` remains a reminder; run `harden --plan` or `harden --apply` when that change is intended.

An installed copy stores operator config under `%USERPROFILE%\.routequay\`. A checkout stores node state under `local/private`. Omitting `ssh`, or writing `"ssh": {}`, keeps default OpenSSH. With `identityFile` omitted, OpenSSH's default key or ssh-agent can complete a live `status`. The template's example node does not replace saved node state.

An apply is verified when it exits with code 0 and reports `hardened` or `unchanged`. On 2026-11-30 the checkout CLI ran `harden --apply --json` on one Debian test node. It returned exit 3, `status` `partial`, `changed` `true`, and code `HARDEN_XRAY_PORT_NOT_LISTENING`, with no `rollback` field. Record that run as `partial`. The following `status` exited 0: the node was `managed`, SSH was reachable, Xray was `active`, `diskMatchesRunning` was `true`, and the existing client refs were still listed. The following `harden --plan` exited 0 with no blockers and no remaining actions. Interactive SSH still worked, and the existing clients passed the outbound self-check. Ubuntu `harden --apply` has not been run.

After `partial`, re-check with `status`, `harden --plan`, SSH, and the [outbound self-check](docs/CHECKLIST.md). Do not immediately run `--apply` again, and do not hand-edit the host firewall. One explanation, not a proven sole cause, is a short window during the sandbox-related Xray restart in which the post-check missed listeners before the service recovered. A verified rollback can leave earlier firewall additions in place. The record is in the [testing notes](docs/TESTING.zh-CN.md).

## 🧪 Testing

Local checks in this independent snapshot:

```powershell
npm run typecheck
npm run test:unit
npm run test:safety
```

Run `npm run check` for allowlist and privacy-pattern checks plus all selected core, exporter, SSH, CLI and smoke tests. This is a scoped suite, not the old full application suite. Real-machine acceptance for Ubuntu 24.04 and Debian 13 was separately performed and recorded. The testing notes include the 2026-11-21 client check, the 2026-11-23 client acceptance retest, the 2026-11-28 Debian `add-client` run, the 2026-11-30 host-hardening and outbound self-check, the 2026-12-04 Debian and Ubuntu `inbound` SSH plan, apply, and restore, the 2026-12-05 listen-port apply on the adopted Debian 13 and Ubuntu 24.04 test nodes, the 2026-12-06 Hysteria2 record, and the same-day REALITY `export --out` retest on an existing directory. Passing mocked tests does not itself prove a new deployment.

See [Testing notes](docs/TESTING.zh-CN.md) for the evidence boundary. The post-use procedure is the [self-check](docs/CHECKLIST.md). If you bring up a new node while another proxy is still active, temporarily turn off TUN (when it owns the default route) and the OS system proxy before an isolated self-check; a timeout there does not by itself mean the new node or `harden` failed.

## 🔐 Safety and limitations

- **Never commit** private SSH keys, credentials, real VLESS URIs, local node state, installation journals containing sensitive information, or generated exports.
- Review a `setup --plan` result before applying changes. `setup` does not change the host firewall or SSH configuration. Do not assume the tool configures cloud security groups or replaces existing services automatically.
- `routequay harden` is a separate command. `--plan` is read-only. Apply only with `--apply` after the operator supplies a CIDR via `--cidr` or `allowCidrs`. New CIDRs are added; existing allow rules are not deleted. The documentation range `203.0.113.0/24` is not an operator network. After `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`, follow the [self-check](docs/CHECKLIST.md) before another change.
- An interrupted SSH session can leave an install receipt `unknown`. `setup` then returns `TRANSACTION_RECOVERY_REQUIRED` (exit 3). Keep the local install journal and the remote backup receipt.
- Keep SSH strict host-key verification enabled; address changes and identity changes are different events.
- Do not mix older writers that ignore the newer node-lock coordination protocol. A leftover guard/lock requires manual investigation after confirming operations are idle.
- Do not treat the current CLI as a general-purpose LAN/WAN overlay networking solution or a production-ready multi-user web panel.
- Respect local laws and your provider's terms.

## 🗺️ Roadmap

**v0.2.0** is the current official release (GitHub tag `v0.2.0`, published 2026-12-07 Asia/Shanghai from `6a94a7d990925b2af8a8714d99771448df255d0f`). **v0.1.0** remains the first public release (tag `v0.1.0`, commit `43c5991988da06af080cf3b37a1de40ab72016d7`). v0.2.0 is a feature release after v0.1.0. Default setup stays REALITY-only. Optional Hysteria2 shares the already-installed Xray process when requested explicitly; adopted nodes use `routequay hysteria2`. Single-format REALITY `export --out` writes the canonical filename inside an existing directory and still does not create that directory. The Path B skill is synced with these commands. It is not in the Windows slim runtime zip and is not installed on the Xray host. There is no official Hysteria2 sing-box JSON export. The Hysteria2 URI still keeps the unofficial `alpn=h3` parameter. This is not 1.0 and is not a full support matrix. Already shipped in the v0.1.0 scope: the core Xray CLI, local client groups, optional Path B local assistant skill, and clean-host `setup` overrides for `--port`, `--server-name`, `--reality-target`, and related first-install flags. The stable scope remains the Xray CLI. `routequay inbound` changes a managed first-install inbound tagged `vpncp-reality`. SNI and handshake-target changes leave the listen port, keys, shortIds, flow, and `minClientVer` unchanged. `--port` changes only the listen port, cannot be combined with SNI or handshake target, does not call `harden`, and does not delete firewall or cloud security-group rules. On 2026-12-04 (Asia/Shanghai) the PR CLI had a real SSH plan, apply, and restore for SNI and handshake target on the adopted Debian 13 and Ubuntu 24.04 LTS test nodes. The data root was the existing checkout node state, not the official install path, and there was no client handshake. That run did not change the listen port. On 2026-12-05 (Asia/Shanghai) `inbound --apply --port` changed the listen port from 8443 to 8444 on those adopted nodes and left both nodes on 8444. 8444 is the verified listen port for that test; the clean-host `setup --port` default stays 8443. The official install path and live restart-failure rollback remain untested, and that record does not re-test SNI or handshake-target changes. Optional Hysteria2 in v0.2.0 has local fixtures and one 2026-12-06 record on a new empty test host: an isolated HTTP 204 self-check, client import, and one speed sample. That record is not a general deployment guarantee, and the speed sample is not a benchmark. Live `export --out` has not been retested for a path that does not exist yet, or for Hysteria2 `--out` again. On a host whose SSH listens on more than one port, `harden` can still return `HARDEN_SSH_PORT_MISMATCH`. Official-install-path live retests of `add-client`, `inbound`, and `harden` remain undone, as does `harden --apply` on the older adopted Ubuntu node. Web management, further connection technologies, and route benchmarking remain research directions, **not promised features**.

See [Roadmap (简体中文)](docs/ROADMAP.zh-CN.md).

## 🤝 Feedback and contribution

Bug reports, feature ideas, and maintenance tasks can be reported through GitHub Issues. ForgottenLab's account-level `.github` repository provides default Issue forms and a pull-request template to repositories that do not override them. English and Simplified Chinese are both welcome; submitting both is not required.

## 📜 License

RouteQuay is licensed under the [MIT License](LICENSE), Copyright (c) 2026 ForgottenLab. This repository is public. Version 0.2.0 distributes a slim Windows runtime on the GitHub Release tag `v0.2.0` and does not provide a standalone executable. Xray is separate software under its own MPL-2.0 license and is not relicensed by this project. See [license review](docs/LICENSE-REVIEW.md).
