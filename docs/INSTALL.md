# Windows install

[简体中文](INSTALL.zh-CN.md) | [English README](../README.md) | [Self-check](CHECKLIST.md)

Version 0.2.1 distributes a slim Windows runtime from the GitHub Release tag `v0.2.1`. The asset name is `routequay-runtime-win.zip`. After unpacking, run `scripts/install.ps1` from inside that package; do not download the script by itself. The same path in this checkout can be used as well. The installer does not install Node.js, does not change the machine PATH, and does not delete private node state.

The optional local assistant skill lives in this repository at `.agents/skills/routequay/`. The installer does not copy it into the runtime, and it is not installed on the remote host. `routequay` stays complete when that skill is not loaded.

## Requirements

- Windows with PowerShell
- Node.js and npm already installed
- The required Node.js version is `engines.node` in `package.json` (currently `>=22.19.0`)

OpenSSH, a configured SSH host alias, and known host keys are the same prerequisites as a checkout run.

A blank Windows user profile can already include the OpenSSH client and still have no `.ssh` directory. On 2026-12-11, the clean Windows 11 virtual machine in the blank-computer simulation had OpenSSH_for_Windows_9.5p2 and no `.ssh` directory in that user profile. Before the virtual machine could connect to a node, the operator copied the SSH client configuration, known_hosts, and the needed private key files from an already configured host into that user `.ssh` directory. The installer does not create `.ssh`. RouteQuay does not generate an SSH key and does not write an SSH config. The record is in the [testing notes](TESTING.zh-CN.md).

## Obtain the v0.2.1 runtime

1. Confirm that Node.js and npm are already installed. The required version is `engines.node` in `package.json` (currently `>=22.19.0`). The installer checks that version and does not install Node.js.
2. Download `routequay-runtime-win.zip` from the GitHub Release tag `v0.2.1`. That published asset is the install package for this official version. Separately, `npm run pack:runtime` on a chosen commit writes a zip with the same file name under `dist/`. Use a Release download for the published version; use a pack from a fixed commit only when validating that commit. The file name has no version suffix; the published version is the Release tag and `0.2.1` inside that Release package's `package.json`.
3. Unpack the whole zip. The PowerShell installer is `scripts/install.ps1` in that directory, and it has to run next to the package's `package.json` and program files.

## Install

From this checkout, or from an unpacked runtime zip:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Yes -ConfirmPath
```

`-Yes` confirms copying program files. `-ConfirmPath` confirms adding the program directory to the **current-user** PATH. Without `-ConfirmPath`, the script asks before it changes PATH. A non-interactive run that omits `-ConfirmPath` leaves PATH unchanged. The default program directory is `%LOCALAPPDATA%\Programs\RouteQuay`. Pass `-InstallDir` to choose another directory.

A program directory that contains the install marker `routequay-install.json` is a marked install. Its data root defaults to `%USERPROFILE%\.routequay\` and is not stored under the program directory. `--data-dir` overrides that root for one command, and `ROUTEQUAY_DATA_DIR` is next. `dataDir` in the operator config applies only to that marked install; the template value is `~/.routequay`.

An unmarked checkout uses the repository root as its data root, so node state stays in the repository's `local\private`. The two roots stay separate. Install, update, and uninstall do not migrate either root. Node state created in the checkout is not visible to the installed `routequay`. To use that state, install or adopt the node in the install data root, or point `--data-dir` at the checkout. `--data-dir` is the data root that contains `local\private`, not the `local\private` directory itself. On an unmarked checkout, `dataDir` in `config.json` does not move the data root to the user profile.

`routequay migrate` is an explicit local pack and import. It is on `main` and is not in the published v0.2.1 runtime. Use a source checkout, or a candidate runtime built from the matching commit. It does not run during install, update, or uninstall, and it does not contact a node. `migrate pack` writes a private `.tar.gz`. Treat that archive as a private backup that holds local secrets; keep it out of public places. With no `--out`, the file is `local\private\migrate\routequay-state.tar.gz` under the current data root. An existing archive is left in place and the command returns `OUTPUT_EXISTS`. The archive contains the operator config this command reads, when that file exists, plus the allowlisted node files in the current data root: `state.local.json`, `clients.local.json`, `groups.local.json`, the current export files, `hysteria2-certificate.sha256`, and `*.snapshot.local.json`. In-progress client, inbound, Hysteria2, and install journals are omitted, as are locks and temporary files. `migrate inspect` lists relative paths, sizes, and kinds. It does not print file bodies. `migrate import` writes node files into the current data root and writes the operator config back to the path this command reads. `--plan` writes nothing. Non-interactive or `--json` use needs `--apply`. Different existing bytes, including node state, refuse the whole import until `--replace`. Identical bytes stay and their permissions are tightened again.

SSH client files stay outside the default archive. They remain a separate prerequisite: the installer does not create `.ssh`, and RouteQuay does not generate a key. `--include-ssh` together with one or more `--ssh-file` values packs those regular files. Import writes them only when `--include-ssh` is given again, using each file's base name in the current user's `.ssh` directory. The command does not print file contents. Without that opt-in, import skips SSH members and does not rewrite paths. With that opt-in, `identityFile`, `ssh.configPath`, and `knownHostsPath` in the operator config, and `IdentityFile`, `UserKnownHostsFile`, and `CertificateFile` values in an imported SSH config, are pointed at the destination file when the path's base name is one of the imported files. Other contents, including `Include`, stay as they were. A path whose base name was not imported stays unchanged.

The `nodes` list in `config.json` records operator settings such as the SSH alias. It does not replace node state under `local\private\cli-nodes\<node>\`. After an update, `%USERPROFILE%\.routequay\` may still contain only `config.json` and no node state. `routequay pull <node>` then fails with `SETUP_REQUIRED` (exit 2) before SSH. That result is expected. In the same situation `status` still attempts SSH and may return `SSH_UNAVAILABLE` (exit 4). Those are the two commands' expected results. Empty stdout with `Permission denied` on stderr is `SSH_AUTH_FAILED` (exit 4 as well). When the operator's cloud security group does not allow the current egress, the common result is `SSH_UNAVAILABLE`.

`routequay pull`, a successful first install, and an adoption whose local state changed write five canonical files to `local\private\cli-nodes\<node>\` under that data root: `<ref>.vless.txt`, `<ref>.vless.png`, `<ref>.mihomo-provider.yaml`, `<ref>.mihomo-profile.yaml`, and `<ref>.sing-box.json`. When more than one client exists, pass `--client <ref>`. `--out` must be an already-existing directory. Default human output and `--json` print the directory and paths only. They do not print the URI, UUID, keys, or shortId. Automatic bring-back does not choose among several clients and returns `CLIENT_SELECTION_REQUIRED`. An unchanged adoption does not rewrite these files. The files stay on the operator machine. Nothing is written to the server for this, and there is no subscription URL.

When that node's local state already exists in the data root, `pull` still probes the server over SSH before it writes files. If SSH cannot connect, the official error is `SSH_UNAVAILABLE` (exit 4). The five canonical files are not written or changed. A failure to connect uses `SSH_UNAVAILABLE`. `SSH_AUTH_FAILED` is a different error. Canonical files with the same bytes are kept and their permissions are tightened again; different bytes are overwritten. Symbolic links are refused. If permission tightening fails, the command fails closed. A single-format `export --to` still returns `OUTPUT_EXISTS` when the bytes differ. Copies made with `export --out` are not modified by a later `pull`. `endpoint` does not refresh existing artifact files; run `pull` again after a new address.

If dependency installation fails, the command prints one JSON object. `code` is `NPM_CI_FAILED` and `reason` is the spawn error or a short npm transcript, with secrets, import URIs, and private-key blocks removed. The install marker is not written and PATH is not changed. Program files may already have been copied; clear that directory before installing again, or the next run reports `DEST_NOT_EMPTY`.

## Operator config

`routequay init-config` copies `examples/operator-config.example.json` to `%USERPROFILE%\.routequay\config.json` when that file is missing, and prints that path only. `init` is the same command. An existing file is left unchanged: the command exits 2 and still prints only that path. With `--json`, the failure object uses code `OPERATOR_CONFIG_EXISTS` and includes that same path; it does not print the file. The data directory and file are private to the current user.

The template has no password field. `allowCidrs` is a sibling of `ssh`, `dataDir`, and `nodes`. The shape is `"allowCidrs": []`. Each entry is a CIDR string with a prefix. It is not an object, not a bare IP, and not a field inside `ssh`. One list holds at most 16 entries. A same-named array on a node is merged with the root list. More than 16 entries after the merge is `HARDEN_CIDR_INVALID`. The checkout `.\routequay.cmd` still reads this field from the official operator config. When `ROUTEQUAY_CONFIG` is unset, that file is `%USERPROFILE%\.routequay\config.json` on Windows. It is not under the checkout `local\private`.

The entries are source networks the host firewall should allow: the operator's current SSH or client egress. The VPS address does not go in `allowCidrs`. Two servers that share one egress use that one root list. After NAT or TUN, the server sees the public egress, unless a LAN address is truly what reaches the server. An empty list is `HARDEN_CIDR_REQUIRED` during harden, and the command does not invent a network. `0.0.0.0/0` and `::/0` are rejected. In the config file, an unrestricted CIDR, an invalid placeholder, or a JSON syntax error such as a missing comma makes both `status` and `harden --plan` return `OPERATOR_CONFIG_INVALID` (exit 2), with no SSH attempt. `--cidr 0.0.0.0/0` or `--cidr ::/0` on the command line is `HARDEN_CIDR_UNRESTRICTED`. `203.0.113.0/24` in the docs is a documentation range, not an operator WAN. A cloud security group is a separate filter. The operator maintains it, and adding an entry is the safe habit. The CLI does not create, replace, or delete security-group rules.

`sshAlias` selects an OpenSSH host alias. A command that omits `--ssh` uses that alias. `host`, `user`, `port`, `knownHostsPath`, and `authMethod` are still validated and recorded only. They do not open a second connection. Host, user, and port still come from `ssh -G` and are then pinned on the command line. `BatchMode=yes`, `StrictHostKeyChecking=yes`, `ForwardAgent=no`, and `ClearAllForwardings=yes` stay on the command line, so the SSH config file cannot relax them. `vpn.example.invalid` and `example-user` are placeholders. Omitting `ssh`, or writing `"ssh": {}`, selects default OpenSSH. Leave placeholder `ssh.configPath` and `identityFile` unset when an alias already works. `example-node` in the template is not an adopted node. An adopted node's SSH alias comes from node state in the checkout or in the official data root. With `identityFile` omitted, OpenSSH's default key or ssh-agent can complete a live `status`.

`ssh.configPath` is the SSH config file passed to OpenSSH. When it is set, both `ssh -G` and the later connection receive `ssh -F` pointed at that file. OpenSSH then uses that file and does not read the system `ssh_config`. Omit `configPath` to leave `-F` unset and keep OpenSSH's default lookup. `identityFile` stores a private-key path, not the key itself. When it is set, the connection adds `ssh -i` and `IdentitiesOnly=yes`, which sets IdentityFile and does not use other keys from ssh-agent. `ssh -G` does not receive `-i` and does not read the key. Omit `identityFile` to leave `-i` unset; OpenSSH then uses the key from the SSH config or from ssh-agent.

Either path may start with `~`. RouteQuay expands it to an absolute path before ssh sees it. The path must be an existing regular file and must not be a symbolic link. On POSIX, the private key must not be readable by group or other users. An empty private key, a private key larger than 32 KiB, or a config file larger than 256 KiB is refused as well. If any of these checks fail, the command stops before it starts ssh, and the terminal shows only the error code. It does not print the key, a password, or the file contents. The template omits `ssh.configPath`, `knownHostsPath`, and `identityFile`. A file created by `init-config` therefore does not pass an example path to `ssh -F` or `ssh -i`. When an operator needs a config file or a key, they add a path that already exists on their machine. Leave the field out when it is not used. RouteQuay does not generate a key and does not write an SSH config. An encrypted key that needs a passphrase prompt fails under `BatchMode=yes`. Load that key into ssh-agent and omit `identityFile`.

## Clean-host first install (`setup`)

On an empty host that passes the installer preflight, `routequay setup <node> --plan` shows the intended install. Non-interactive installs require `--apply`. These flags apply **only** to that first install on a clean host. They are ignored when the tool adopts an existing Xray instance or when local state already records a managed node: the server keeps its port, REALITY server name, target, and keys. A later `setup --apply --port …` does not rewrite an adopted inbound's port or SNI. Change the listen port of a managed first-install inbound with `routequay inbound --port`, described below.

| Flag | Default | Role |
|---|---|---|
| `--port` | `8443` | Listening port for the new inbound |
| `--server-name` | `www.cloudflare.com` | REALITY `serverNames` / TLS SNI |
| `--reality-target` | `<server-name>:443` | REALITY handshake target (`host:port`); validated before apply |
| `--client-name` | `client-1` | Email label for the first client |
| `--version` | pinned supported release | Xray version to install (see `--help`) |
| `--ready-timeout` | `30` | Seconds to wait for the service after install |

Example (plan only; replace `example-node` with your SSH alias):

```powershell
routequay setup example-node --plan --port 8443 --server-name www.cloudflare.com --reality-target www.cloudflare.com:443 --client-name client-1
```

`setup` does **not** change the host firewall, SSH configuration, or cloud security groups. After install, check the host firewall and your cloud rules, or run `routequay harden --plan` when host hardening is intended. Full behavior is in `routequay setup --help`.

The default install is still VLESS/REALITY only. UDP/Hysteria2 is explicit: `--stack reality+hysteria2` or `--stack hysteria2`, plus `--hysteria2-port`, `--hysteria2-server-name`, `--hysteria2-cert`, and `--hysteria2-key`. The operator supplies the certificate and key. RouteQuay does not request an ACME certificate. On a node that is already managed, use `routequay hysteria2 --plan`. Add the UDP port on the cloud security group first, and do not delete the existing TCP allows. `setup` and `hysteria2` do not change the firewall or the cloud security group. Host firewall changes stay on a later `harden --plan`. After the node is managed, `export --to hysteria2`, `hysteria2-qr`, or `mihomo-dual` can write that one file again. Current Mihomo pins a Hysteria2 certificate with `fingerprint` (SHA-256 of the server leaf certificate DER). `ca` and `ca-str` are no longer fields on that outbound. `skip-cert-verify` stays false. Default export, pull, and the apply bring-back use the server certificate the probe reads, without `--hysteria2-ca`. The URI and QR put that same SHA-256 in the official `pinSHA256` query and do not set `insecure`. If the fingerprint is missing, `hysteria2`, `hysteria2-qr`, and `mihomo-dual` all return `HYSTERIA2_CERT_UNAVAILABLE`. An older file that lacks the field differs, so export returns `OUTPUT_EXISTS` and does not overwrite; `pull` or a new `--out` does. On 2026-12-06 (Asia/Shanghai), one new empty test host recorded an isolated REALITY self-check and, after explicit Hysteria2 was attached on the same Xray process, an isolated Hysteria2/QUIC self-check. Both returned final HTTP 204 over HTTP and SOCKS. The Hysteria2 check used a local private CA and did not skip certificate verification. That self-check is the usability evidence. A GUI delay counts only when it succeeds. Delay -1 or a skipped test is not proof, and a node appearing in a list is not connectivity proof. The same day, v2rayN imported a URI and a QR from a default export that includes `pinSHA256` and does not use `--hysteria2-ca`. The certificate-pin field was filled, delay was about 230 ms, and one Cloudflare speed test completed on that node. An earlier URI/QR without `pinSHA256` imported with an empty pin field, delay -1, and `x509: certificate signed by unknown authority`. v2rayN may turn allow-insecure on by itself when a pin is present; the share link still does not set `insecure`, and the Xray path uses `pinnedPeerCertSha256`. The Fingerprint dropdown is a uTLS preset. FlClash should import `mihomo-dual` or `mihomo-profile` as a file. Desktop QR import failed with `MissingPluginException` before URL parse. Using `mihomo-provider` as a whole FlClash config can show no proxies. One speed sample is not a benchmark: an Oregon exit over IPv6 was about 35 Mb/s down, 63 Mb/s up, and 253 ms; minutes later a commercial path to a Los Angeles Cloudflare server over IPv4 was about 39 Mb/s down, 33 Mb/s up, and 192 ms. ICE packet-loss measurement timed out on both. Download was similar, upload was higher on the Oregon Hysteria2 path, and latency was higher, which fits a farther exit. This does not mean Hysteria2 or UDP is always faster. Both the host egress path and Hysteria2/QUIC on a high-latency international link may have contributed. `--hysteria2-ca` or `hysteria2 --ca` changes only that command's pin. The terminal prints paths only. The record is in the [testing notes](TESTING.zh-CN.md).

## Change a managed first-install inbound (`inbound`)

`routequay inbound <node>` is a separate command for a node that is already managed. It updates `serverNames` (exactly one) and the REALITY handshake target on the inbound RouteQuay created at first install (`tag` `vpncp-reality`), or it changes only the listen port. A config that still stores that target as `dest` is updated on `dest` by the SNI path. `--port` cannot be combined with `--server-name` or `--reality-target`. At least one of the three is required. `--plan` is read-only. `--plan` and `--apply` cannot be combined. Non-interactive or `--json` use needs `--apply`. The clean-host hostname and `host:port` checks run again, and an SNI or handshake-target apply also requires the OpenSSL TLS 1.3, certificate hostname, and ALPN h2 check. A failed check leaves the file untouched. After a successful apply, xray restarts and every client on that inbound is pulled. If that restart fails, the previous file is restored and the local exports stay as they were. The terminal prints paths only. An SNI or handshake-target change leaves the listen address, listen port, keys, shortIds, flow, and `minClientVer` as they are. Other tags are refused. `setup` and `add-client` still do not change these fields on an existing node. `harden` is not invoked, and this command does not create, replace, or delete host-firewall or cloud security-group rules. When the intended identity or listen port is already on the server, a later `--apply` only refreshes local files. The plan action is `finish-inbound`. Do not delete the inbound-change journal by hand. On 2026-12-04 (Asia/Shanghai) the operator assistant ran PR CLI `61187b0` from a separate sandbox worktree, with `--data-dir` on the existing checkout node state, over real SSH to the adopted Debian 13 and Ubuntu 24.04 LTS test nodes. The official install path was not used. Same-identity `--plan` was `unchanged`. Authorized apply to `www.microsoft.com:443`, then restore to `www.cloudflare.com:443`, both returned `inbound-updated` with the service `active` and `diskMatchesRunning=true`, and auto-pull wrote the five formats for each client. There was no client handshake. Live `finish-inbound`, restart-failure rollback, and a failing live TLS pre-check were not run. The record is in the [testing notes](TESTING.zh-CN.md).

`--port` changes only the listen port and uses the same checks as clean-host `setup --port`. It does not change the listen address, private key, shortIds, flow, serverNames, handshake target, client ids, or `minClientVer`. The preview says to add the new port on the cloud security group first and leave the old allow rule in place; host firewall changes go only through `routequay harden --plan` (`--apply` needs a separate explicit approval, and harden is add-only, so old port rules may remain); then run `inbound --apply --port`. After the new port is confirmed working, the operator may tighten or remove the old port. This command never removes those rules. On 2026-12-05 (Asia/Shanghai) `inbound --apply --port` changed the listen port from 8443 to 8444 on the adopted Debian 13 and Ubuntu 24.04 test nodes and left both nodes on 8444. 8444 is the verified listen port for that test, not a new clean-host default; `setup --port` still defaults to 8443. `--port` was not combined with `--server-name` or `--reality-target`. SNI and handshake target stayed `www.cloudflare.com` / `www.cloudflare.com:443`. Auto-pull ran for the clients on that inbound (Debian 2, Ubuntu 1), and the terminal printed paths only. The operator added 8444 on the cloud security group first and did not delete the existing 8443 allow rules. The `inbound` command did not change the cloud security group or the host firewall. After apply, an isolated Ubuntu client using the new export completed the documented outbound self-check to `https://www.gstatic.com/generate_204` with HTTP 204 over HTTP and SOCKS. On Debian the new port was not reachable until a separately authorized `routequay harden --apply` (add-only for 8444, nftables, previous 8443 host-firewall allows kept, cloud security group unchanged) exited 0 with status `hardened`; the same self-check then returned HTTP 204 over HTTP and SOCKS. The official install path and live restart-failure rollback were not run. This record does not re-test SNI or handshake-target changes. The 2026-12-04 record above covers SNI and handshake target only. It did not change the listen port. The record is in the [testing notes](TESTING.zh-CN.md).

```powershell
routequay inbound example-node --plan --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
routequay inbound example-node --plan --port 8443
```

## Use the command

Open a new terminal after PATH is changed:

```powershell
routequay --help
routequay setup example-node --plan
routequay harden example-node --plan
routequay status example-node
routequay add-client example-node --plan
routequay inbound example-node --plan --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
routequay inbound example-node --plan --port 8443
routequay group example-node create self
routequay group example-node add-member self --client inbound-1-client-1
routequay pull example-node
```

`harden --plan` does not change the remote host. The installer does not run it. `example-node` is an SSH host alias configured by the operator. When the user data root has no local state for that node, `pull` returns `SETUP_REQUIRED` before SSH. `vpncp` is the compatibility command for the same program. `rq` is not installed. Running `.\routequay.cmd` or `.\vpncp.cmd` from a checkout still works when the installer has not been used.

`harden --apply` is verified when the exit code is 0 and the status is `hardened` or `unchanged`. After `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`, re-check with `status`, `harden --plan`, SSH, and the outbound check below. Do not immediately run `--apply` again, and do not hand-edit the host firewall. One apply on a Debian test node on 2026-11-30 returned that result. On 2026-12-07 (Asia/Shanghai) an authorized `harden --apply` on the Ubuntu test node exited 0 with status `hardened`, `changed` true, and policy `drop`; SSH and `status` stayed ok. That does not rewrite the Debian `partial`. Before an isolated self-check, temporarily turn off a local TUN that owns the default route and the OS system proxy; a timeout is not by itself proof that `harden` failed. Evidence is isolated HTTP and SOCKS `generate_204` returning HTTP 204. `setup` does not change the firewall or SSH.

v0.1.0 does not add live coverage. An earlier Debian `add-client --apply` succeeded. Official-path `add-client` was not retested after later changes. Ubuntu has no `add-client --apply` in this campaign. The 2026-12-07 Ubuntu `harden --apply` is in the previous paragraph and does not rewrite this Debian `partial` as `hardened`. Local client groups have no live SSH record. The Debian `harden --apply` above stays `partial`, not `hardened`. A sandbox restart is only an unproven explanation. `端口` in the self-check command is a placeholder, not an official default port.

An interrupted SSH session can leave an install receipt `unknown`. `setup` then returns `TRANSACTION_RECOVERY_REQUIRED` (exit 3). Keep the local install journal and the remote backup receipt. A remote rollback that does not finish while adding a client is `CLIENT_CHANGE_ROLLBACK_FAILED`. When the intended config is already on the server, a later `--apply` only finishes local files. The plan action is `finish-client`, and it does not append another UUID. Do not delete the client-change journal by hand. It has to stay when the intended config is already on the server, so the next `--apply` can take the `finish-client` path.

## Post-use self-check

Ordinary `ping` is not a verdict for the egress. Select the node in the client and use that client's own latency or real-connection test, or send a HEAD request to `https://www.gstatic.com/generate_204` through the local SOCKS or HTTP/mixed port the client is already listening on. Windows curl uses schannel; add `--ssl-no-revoke`, or a working tunnel can still report `CRYPT_E_REVOCATION_OFFLINE` (0x80092013). If you are bringing up a new node while another proxy is still active, temporarily turn off TUN (when it owns the default route) and the OS system proxy before an isolated self-check, then turn them back on; a timeout there does not by itself mean the new node or `harden` failed. The full procedure, that TUN / system-proxy caution, `allowCidrs` placement, and the `harden` `partial` result are in the [self-check](CHECKLIST.md).

```bash
curl -I --ssl-no-revoke --max-time 10 -x http://127.0.0.1:端口 https://www.gstatic.com/generate_204
```

For SOCKS, use `socks5h://127.0.0.1:端口`. Replace `端口` with the port the client is already listening on. With `--ssl-no-revoke`, success is `HTTP/1.1 204 No Content` from the target, sometimes `200`.

## Update and uninstall

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action update -Yes
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action uninstall -Yes
```

The update of an existing Windows install is the first command above, run from the newly unpacked v0.2.1 runtime or from a checkout of that version. It replaces program files in the existing destination. It does not delete user configuration in `%USERPROFILE%\.routequay\`, and it does not migrate node state out of the checkout. That command does not pass `-ConfirmPath`. An interactive run still asks before it changes the current-user PATH. A non-interactive run leaves PATH unchanged and the installer reports `pathUpdated` as `false`. When the current-user PATH already contains the program directory, an update that does not confirm PATH leaves PATH unchanged. Passing `-ConfirmPath` writes the current-user PATH, and then `pathUpdated` is `true`. The machine PATH stays unchanged. When `-InstallDir` is omitted, the destination remains the default program directory `%LOCALAPPDATA%\Programs\RouteQuay`. An install that used another directory needs that same `-InstallDir` on update.

Uninstall removes the program files, the program directory's `node_modules`, and the current-user PATH entry created for that directory. Neither update nor uninstall deletes `%USERPROFILE%\.routequay\` or a checkout `local\` directory.

## Pack a runtime zip

From the checkout:

```powershell
npm run pack:runtime
```

The zip is written to `dist/routequay-runtime-win.zip`. That file name has no version suffix. A zip built on the intended release commit and uploaded with the GitHub Release tag is the published asset. A zip built from another commit on `main` is a candidate package for that commit; it is not the published `v0.2.1` asset even when the package `package.json` still reads `0.2.1`. Building the zip does not create a tag or a GitHub Release. The skill directory `.agents/skills/routequay/` is not in this zip.
