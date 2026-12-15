# Post-use self-check

[简体中文](CHECKLIST.zh-CN.md) | [Install](INSTALL.md) | [Testing notes](TESTING.zh-CN.md)

Use this page after setup, `add-client`, `routequay harden`, or when attaching or using Hysteria2 / dual-stack. Installation steps stay in the install notes. The Chinese page is the full handbook; this page keeps the same checks.

Do not paste node links, UUIDs, or egress addresses into a chat or an issue.

## Outbound check

Ordinary `ping` is not a verdict. ICMP usually does not traverse a SOCKS or HTTP proxy, and TUN clients often drop or bypass it.

**Caution — existing TUN / system proxy.** Many operators bring up a new VPS while they are still using another proxy (build the new node on top of the current path, then retire the old one). Before an **isolated** usability self-check on that new node, temporarily turn off TUN on the operator machine when it owns the default route, and turn off the OS system proxy if it is enabled. Run the check, then turn them back on. A timeout (for example curl exit 28 after `200 Connection established`) in that situation does **not** by itself mean the new node or `routequay harden` failed: the host may still answer SSH, listen on the expected port, and reach `generate_204` itself. Confirm the operator path is clean first. Final HTTP **204** through the isolated client (HTTP and SOCKS) is the usability evidence — not `status` alone, and not a GUI list entry. This temporary off step is only for the self-check; it is not a day-to-day requirement for using RouteQuay.

Use either of these:

1. Select the RouteQuay node in the client and run that client's own latency or real-connection test. FlClash / Mihomo and v2rayN include such a test. When the client is already the active path, browse through that node.
2. When the client is already listening locally, send a HEAD request through that port to `https://www.gstatic.com/generate_204`. The port is the local SOCKS or HTTP/mixed port the client is already listening on. It is not a RouteQuay default. In the command below, replace `端口` with that port.

Windows curl uses schannel. Add `--ssl-no-revoke`:

```bash
curl -I --ssl-no-revoke --max-time 10 -x http://127.0.0.1:端口 https://www.gstatic.com/generate_204
```

For SOCKS, use `socks5h://127.0.0.1:端口`. If another platform's curl rejects `--ssl-no-revoke`, drop that flag and repeat the same request.

Without the flag, a working tunnel can still fail with `CRYPT_E_REVOCATION_OFFLINE` (0x80092013) after `HTTP/1.1 200 Connection established`. That revocation error does not show that the proxy is down. With the flag, success is `HTTP/1.1 204 No Content` from the target, sometimes `200`. An HTTP proxy may print `200 Connection established` first. Read the `204` or `200` from the target.

On the evening of 2026-11-30 (Asia/Shanghai), after the client was switched to a Debian test node, Windows curl through the local HTTP port and the local SOCKS port both returned `204 No Content` once `--ssl-no-revoke` was used. The record is in the [testing notes](TESTING.zh-CN.md).

## Hysteria2 and dual-stack

Default setup remains VLESS/REALITY only. After an explicit attach, Hysteria2/QUIC has its own isolated outbound self-check: the HEAD request above, over both HTTP and SOCKS, with a final HTTP 204. That result is the usability evidence. A skipped GUI delay (-1 / 「跳过测试」), or a node that only appears in a list, is not proof. A GUI delay counts only when it succeeds.

For a private-CA or self-signed leaf, the share link should carry the official `pinSHA256` query, and Mihomo YAML should carry `fingerprint` with `skip-cert-verify` left false. Do not treat turning on allowInsecure or `skip-cert-verify` as the product fix. When a pin is present, v2rayN may turn that GUI toggle on by itself. That is client behavior. The Xray path still uses the pin.

FlClash desktop QR import is a known failure: the desktop scanner plugin does not implement image analysis, and the failure happens before URL parse. Import a YAML file. `mihomo-provider` is a node list, not a full FlClash profile. Use `mihomo-profile` or `mihomo-dual`.

The 2026-12-06 record is in the [testing notes](TESTING.zh-CN.md). This page does not repeat the speed sample. The 2026-12-14 (Asia/Shanghai) Windows blank-computer record, including FlClash 0.9.5 portable file import and the isolated HTTP/SOCKS 204 checks, is in the [testing notes](TESTING.zh-CN.md).

## allowCidrs

The checkout CLI reads `allowCidrs` from the official operator config. When `ROUTEQUAY_CONFIG` is unset, that file is `%USERPROFILE%\.routequay\config.json` on Windows and `~/.routequay/config.json` elsewhere. It is not under the checkout `local/private`.

The two data roots still do not migrate during install, update, or uninstall. `routequay migrate` is the explicit local pack and import. It is on `main` and is not in the published v0.2.1 runtime. The archive holds local secrets and omits in-progress journals. Its default archive does not include SSH client files. Those files stay a separate prerequisite unless `--include-ssh` and `--ssh-file` are used on pack, and `--include-ssh` is used again on import. That import writes the named files into the user `.ssh` directory and does not print their contents. Matching path references are pointed at those destination files only when the files are imported. RouteQuay still does not generate an SSH key.

The field is a sibling of `ssh`, `dataDir`, and `nodes`. The shape is `"allowCidrs": []`. Each entry is a CIDR string with a prefix. It is not an object, not a bare IP, and not a field inside `ssh`. One list holds at most 16 entries. A same-named array on a node is merged with the root list. More than 16 entries after the merge is `HARDEN_CIDR_INVALID`. Two servers that share one operator egress use that one root list.

The entries are source networks the host firewall should allow: the operator's current SSH or client egress. The VPS address belongs on the endpoint. After NAT or TUN, the server sees the public egress, unless a LAN address is truly what reaches the server. Several CIDRs cover TUN and direct paths, or more than one egress.

An empty list yields `HARDEN_CIDR_REQUIRED`. `0.0.0.0/0` and `::/0` are rejected. In the config file, an unrestricted CIDR, an invalid placeholder, or a JSON syntax error such as a missing comma makes both `status` and `harden --plan` return `OPERATOR_CONFIG_INVALID` (exit 2), with no SSH attempt. `--cidr 0.0.0.0/0` or `--cidr ::/0` on the command line is `HARDEN_CIDR_UNRESTRICTED`. The documentation range `203.0.113.0/24` is not an operator network.

Omitting `ssh`, or writing `"ssh": {}`, selects default OpenSSH: the user SSH config, the agent, and known_hosts. Leave placeholder `ssh.configPath` and `identityFile` unset when an alias already works. `example-node` in the template is a placeholder. An adopted node's SSH alias comes from node state in the checkout or in the official data root.

## Cloud security groups

A cloud security group is a separate filter. `allowCidrs` only feeds the host-firewall additions made by `routequay harden`. The CLI does not create, replace, or delete security-group rules. The operator maintains those rules, and adding entries is the safe habit.

When the current egress is not allowed there, commands commonly fail with `SSH_UNAVAILABLE` (exit 4). `SSH_AUTH_FAILED` is the authentication failure in the next section.

## SSH_UNAVAILABLE and SSH_AUTH_FAILED

Both codes use exit 4.

- `SSH_UNAVAILABLE`: SSH cannot connect. That includes a timeout, a refused connection, and a cloud security group that does not allow the current egress.
- `SSH_AUTH_FAILED`: stdout is empty and stderr contains `Permission denied`.

On an official data root that has `%USERPROFILE%\.routequay\config.json` and no adopted node state, `pull` returns `SETUP_REQUIRED` (exit 2) before SSH. `status` still attempts SSH and may return `SSH_UNAVAILABLE`. Those are the two commands' expected results.

A live `status` can succeed with `identityFile` omitted, using OpenSSH's default key selection or ssh-agent. A local argument test does not start ssh and does not replace that result.

## Interrupted install and add-client

`TRANSACTION_RECOVERY_REQUIRED` (exit 3) means a local install journal is still present and the remote receipt is not `installed` or `recovered`. An interrupted SSH session can leave that receipt `unknown`. Keep the local install journal and the remote backup receipt for a later check.

`CLIENT_CHANGE_ROLLBACK_FAILED` means the remote rollback of an added client did not finish. When the intended config is already on the server, a later `--apply` only finishes local files. The plan action is `finish-client`, and it does not append another UUID. Do not delete the client-change journal by hand. The command removes it after it has confirmed the config is back at the pre-append baseline. When the intended config is already on the server, the journal has to stay so the next `--apply` can take the `finish-client` path.

## When harden returns partial

`routequay harden --apply` is verified when the exit code is 0 and the status is `hardened` or `unchanged`.

On 2026-11-30 the checkout CLI ran one `harden --apply --json` on a Debian test node. It returned exit 3, `status` `partial`, `changed` `true`, and code `HARDEN_XRAY_PORT_NOT_LISTENING`, with no `rollback` field. Record that result as `partial`. The following `status` exited 0: the node was `managed`, SSH was reachable, Xray was `active`, `diskMatchesRunning` was `true`, and the existing client refs were still listed. The following `harden --plan` exited 0 with no blockers and no remaining actions. nftables policy was `drop`, source restriction was complete, and `sshKeyOnly` and `sandbox` were `unchanged`. Interactive SSH still worked, and the existing clients passed the outbound check above.

One explanation, not a proven sole cause: a short window during the sandbox-related Xray restart made the post-check miss listeners, and the service then recovered. That fits the current conservative report when a listener is not seen. After `partial`, re-check with `status`, `harden --plan`, SSH, and the outbound check on this page. Do not immediately run `--apply` again, and do not hand-edit the host firewall.

With valid CIDRs and a reachable SSH path, `harden --plan` can be clean: nftables backend, no blockers, and add-only actions. The distro nftables package has to be present before that backend is visible. `harden` does not install firewall packages. A non-root interactive `nft` miss is expected, because harden runs as root or `sudo -n`, often `/usr/sbin/nft`.

On 2026-12-07 (Asia/Shanghai) an authorized `harden --apply` on the Ubuntu test node exited 0 with status `hardened`, `changed` true, and policy `drop`; SSH and `status` stayed ok. That does not rewrite the 2026-11-30 Debian `partial`. Before an isolated self-check, temporarily turn off a local TUN that owns the default route and the OS system proxy, then turn them back on. A timeout in that situation does not by itself show that `harden` failed. `setup` does not change the firewall or SSH. Run `harden --plan` or `harden --apply` when that change is intended.
