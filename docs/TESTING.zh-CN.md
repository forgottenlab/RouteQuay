# 🧪 RouteQuay 测试说明

[English README](../README.md) | [简体中文 README](../README.zh-CN.md) | [使用后自检](CHECKLIST.zh-CN.md)

本页汇总当前测试证据，并标明后续发布前需要复验的项目。

## 测试范围

- Hysteria2 与双栈的仓库检查仍然只有本地 mock 和临时证书夹具。这些检查不连接真实 SSH，不在已接管节点上改 8444 的 REALITY 入站，也不创建云安全组规则。默认 `setup` 仍然只生成 VLESS/REALITY。本地夹具覆盖 `export --to hysteria2|hysteria2-qr|mihomo-dual` 的再次导出：不带 `--hysteria2-ca` 时，Mihomo YAML 使用探测给出的服务器叶子证书 `fingerprint`，`skip-cert-verify` 保持 false；URI 与二维码使用同一 SHA-256 的官方查询参数 `pinSHA256`，并且没有 `insecure`。拿不到指纹时这三种导出都是 `HYSTERIA2_CERT_UNAVAILABLE`。没有该字段的旧文件再导出时是 `OUTPUT_EXISTS`，不覆盖；`pull` 或新的 `--out` 路径才会写出新文件。本仓库的云环境没有做这次 QUIC 或客户端导入。夹具通过不能写成下文的实机，那次实机也不能写成所有线路都已证明。
- 2026-12-06（Asia/Shanghai）：一台新的空测试机上做了隔离 REALITY 与 Hysteria2/QUIC 出口自检，以及客户端导入和一次测速。同日在 `ee1a07a` 上，REALITY 格式的 `export --out` 到已有新目录失败，默认路径导出成功。原因是单次导出把该目录当成文件去读，原始文件系统错误被包成 `LOCAL_OR_REMOTE_OPERATION_FAILED`。本地夹具已覆盖修复。同日在同一台 Windows 操作员机器上，对同一台当天 Hysteria2 记录里的测试主机，用 `2fa278aa8df82648a60cf6d64ef3b8236d050b19` 复测了 REALITY `export --out`：先建好目录再传入，五种格式首次为 `exported`，同字节再次导出为 `unchanged`，`LOCAL_OR_REMOTE_OPERATION_FAILED` 没有再出现。详见下文。
- 2026-12-14（Asia/Shanghai）：Windows 11 虚拟机模拟空白电脑。虚拟机安装了 Node.js，官方 RouteQuay 0.2.1 安装成功，官方数据根是干净的。PowerShell 执行策略为 Restricted，因此使用 `npm.cmd` 和 `routequay.cmd`。俄勒冈节点上已经有 Xray，这次是把该节点接管进虚拟机的官方数据根，不是空机首装。`status`、`pull`、`export` 和再次 `export` 与预期相符，再次导出为 `unchanged`。约 16:31 复核：`status` 退出码 0，`managed`，SSH 已连接，服务 `active`，Xray 26.11.9，`diskMatchesRunning` 为 `true`；`pull` 退出码 0，`unchanged`，全部输出文件未变；原始 REALITY `mihomo-profile` 与原始双栈 profile 的哈希未变。FlClash 0.9.5 便携版按文件导入原始导出，经客户端自己的本地 HTTP 与 SOCKS 监听做隔离 HEAD，得到最终 HTTP 204。编辑过的副本上的便携 Mihomo 检查是实验室检查，不是这次文件导入。东京的 Ubuntu 与 Debian 没有接管；SSH 超时，云防火墙没有按当前出口配完整。这不是产品失败，也不影响俄勒冈这条主路径。2026-12-11，这台虚拟机已有 OpenSSH 客户端（OpenSSH_for_Windows_9.5p2），该用户配置文件没有 `.ssh`。能够连接节点之前，操作员从已配置主机复制了 SSH 客户端配置、known_hosts 和所需私钥文件。这是连接前提，与 2026-12-14 的客户端检查分开。安装器不创建 `.ssh`。RouteQuay 不生成 SSH 密钥，也不写 SSH 配置。详见下文「2026-12-14 Windows 空白机模拟」。
- `routequay migrate` 已合入 `main`，尚未进入已发布的 v0.2.1 运行包。仓库检查只有合成夹具。`pack`、`inspect` 和 `import` 不连接 SSH，不读取活动节点状态。默认归档包含这条命令正在读取的操作员配置（文件不存在则没有），以及数据根里允许的节点状态、客户端元数据、分组、现行导出、证书指纹和快照。进行中的 journal、安装 journal、锁和临时文件不进入归档。默认不包含 SSH 客户端文件。`--include-ssh` 必须再带 `--ssh-file` 才会把点名的普通文件放进归档；导入这些文件要再次给出 `--include-ssh`，并按文件名写入测试给出的用户 `.ssh` 目录。只有这次导入了这些文件时，基本名相符的路径才会改到目标文件；没有导入时不改路径。终端和 JSON 只列相对路径、字节数和种类，并带 `rawSecretValuesEmitted: false`。路径穿越、符号链接成员和允许名单之外的归档成员会拒绝，并且不在目标外写文件。已有内容不同时，`--apply` 在没有 `--replace` 的情况下整次不写入。内容相同则保留并重新收紧权限。这些夹具不代替真实状态的打包和导入。2026-12-15 在同一台 Windows 主机的隔离目录里，用真实检出目录的节点状态做过打包和导入，并在导入后做了只读 `status`。同日稍后，把这份真实归档搬到 Windows 11 虚拟机，导入到新建的隔离目录，并在导入后做了只读 `status`，见下文。

- 已归档的 Ubuntu 24.04 LTS、Debian 13 实机验收：首次安装、状态校验、客户端导出、v2rayN 实际 HTTPS 请求均通过。
- 2026-11-21（Asia/Shanghai，UTC+8）在这两台已测 VPS 上补充了有限的 Mihomo、FlClash 与 v2rayN 二维码图像导入记录。边界见下文同名小节，不扩大发行版或客户端范围，也不改写更早的安装验收。
- 2026-11-23 复测了 FlClash 0.9.4 对官方 profile 的文件导入（两台验收节点的延迟测试成功）、Shadowrocket 的导入，以及 sing-box 1.14.4 对 Xray 26.11.9 的 REALITY 握手。结果与边界见下文同名小节，不扩大发行版范围，也不改写更早的安装验收。
- 2026-11-28（Asia/Shanghai，13:18–13:19）：检出目录中的 CLI 在一台 Debian 测试节点上执行 `add-client --apply`，退出码 0，结果为 `client-added`。官方路径上的 `add-client` 没有重测，Ubuntu 没有执行，本机分组也没有在真实 SSH 主机上执行。
- 2026-11-30：同一类检出 CLI 在一台 Debian 测试节点上执行一次 `harden --apply`，结果为 `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`。随后 `status` 与 `harden --plan` 通过，已有客户端经出口自检返回 `204`。写这条 2026-11-30 记录时，Ubuntu 的 `harden --apply` 尚未执行；2026-12-07 的记录见下文。步骤见[使用后自检](CHECKLIST.zh-CN.md)。
- 2026-12-04（Asia/Shanghai）：操作员助手用本 PR 的 CLI（`61187b0`），从单独的沙箱工作区运行，`--data-dir` 指向已有检出节点状态，对已接管的 Debian 13 与 Ubuntu 24.04 LTS 测试节点执行了 `inbound` 的只读 `--plan`、授权 `--apply`（先到 `www.microsoft.com:443`，再回到 `www.cloudflare.com:443`）和随后的 `status`。这不是 GitHub Actions 的 Linux check，也不是本地夹具。官方安装路径没有使用。没有客户端握手，也没有改监听端口。详见下文「2026-12-04 `inbound` 实机 SSH」。
- 2026-12-05（Asia/Shanghai）：已接管的 Debian 13 与 Ubuntu 24.04 测试节点上执行了 `routequay inbound --apply --port`，把标签 `vpncp-reality` 的监听端口从 8443 改到 8444，并留在 8444。8444 只是这次核实过的监听端口，空机 `setup --port` 的默认仍是 8443。这不是 GitHub Actions 的 Linux check，也不是本地夹具。官方安装路径没有使用。没有实机重启失败回滚，也没有重测 SNI 或握手目标。详见下文「2026-12-05 `inbound --port` 实机 SSH」。
- `inbound --port` 的本地 mock 和 `python3` 夹具不连接真实 SSH。GitHub Actions 的 Linux check 跑的是同一套夹具，不能代替 2026-12-05 的实机，也不能把那次实机写成已经覆盖官方安装路径或重启失败回滚。详见下文「入站监听端口」。
- Debian 曾出现旧公网 IP 的特定连接路径问题。通过合法更换公网 IP 并进行 SSH 主机身份验证后，完成端到端代理验证。旧 IP 的最终丢包位置及根因未被证明。
- 新增 endpoint 更新、安全 journal 校验、并发 export 与节点锁清理逻辑完成本地测试和针对性独立复审。
- 操作员配置里的 `ssh.configPath`（`ssh -F`）和节点 `identityFile`（`ssh -i` 与 `IdentitiesOnly=yes`）由本地参数测试覆盖。这些测试不启动 ssh，不读取私钥字节，也不连接远程主机。配置文件或密钥路径缺失、是符号链接、为空、过大，或在 POSIX 上对组/其他用户可读时，在启动 ssh 之前失败，输出只有错误码。模板本身不包含这两项路径，避免 `init-config` 把示例路径传给 ssh。另有一次实机 `status` 省略 `identityFile`，由 OpenSSH 默认密钥或 ssh-agent 完成认证并成功。那次是真实 SSH，不能由本项本地参数测试代替。见下文 2026-11-28 至 2026-11-30 的记录。
- `add-client` 在本地 mock 中覆盖：向已有入站追加一个客户端、已有客户端与 REALITY 参数保持不变、`minClientVer` 不被改写、多个客户端时 `pull` / `export` 仍要求显式 ref、`status` 返回 `inbound-N-client-N`。终端和 JSON 只检查路径，不断言 URI、UUID、私钥或 shortId。远程追加脚本在临时文件上检查拒绝轮换和失败回滚。Linux 上另有一项检查不设置 `ROUTEQUAY_CLIENT_LOCAL`：在用户命名空间里把临时文件系统挂到 `/var/backups`，用目录描述符加锁，再走收据、配置写入和假的重启路径。该项里 `open()` 目录得到 `IsADirectoryError`，锁仍然成功。远端回滚失败或无法识别的结果会保留标记、退出码和异常类名；重新探测后配置仍是基线时，删除这次客户端变更日志。非 Linux 上这项目录锁检查直接返回，不记成已经执行。这些测试不连接 SSH，也不在真实节点上重启 Xray。2026-11-28 的 Debian `add-client --apply` 是另一次实机记录，见下文，不把本段 mock 改写成已经覆盖官方路径或 Ubuntu。
- 本机分组在本地 mock 中覆盖：创建、列出、重命名、删除分组，以及添加和移除成员。成员是 `inbound-N-client-N`。分组文件缺失时列出为空；残缺文件失败且不改写。删除分组不改远程客户端。`status` 只显示分组名和 ref。`export` / `pull --group` 为每个成员分别写现行文件。终端和 JSON 只检查路径、分组名和 ref，不断言 URI、UUID、私钥或 shortId。这些测试不连接 SSH。
- 可选本机技能由 `npm run test:skill` 检查，`npm run test:smoke` 也会调用同一检查。技能文件是 `.agents/skills/routequay/SKILL.md`。它点名的命令必须出现在 `routequay --help`。检查脚本把分享链接方案拼接起来，只用来确认禁令写在正文里、示例块里没有它，并且没有带载荷的链接。脚本不写入 UUID 或私钥，只断言技能里没有这两种材料。操作员配置模板仍然没有 `ssh.configPath`、`knownHostsPath` 和 `identityFile`。运行包清单不包含该技能。这项检查不连接 SSH。

## 已报告的本地验证结果

2026-11-17 最终复审记录：专项测试 40/40、单元测试 113/113、安全测试 2/2，类型检查与 `git diff --check` 通过。此处引用的是开发阶段证据，**不是对未来公开快照的测试保证**。

```powershell
npm run typecheck
npm run test:unit
npm run test:safety
```

## 公开前必须重新验证

1. 在隔离、干净的目录中获得公开候选源码，不借用原仓库的未跟踪文件。
2. 根据实际锁文件安装依赖，确认运行时版本和命令入口。
3. 运行上述测试、已确认的专项测试和最小 CLI smoke test。
4. 检查 README 中每一条安装和使用命令能否直接复现。
5. 验证没有真实凭据、测试云服务器地址或私有状态文件进入快照或 Git 历史。
6. 若添加 CI，只运行无需 SSH 密钥、无需真实服务器的安全测试。

## Mihomo YAML 导出

`vpncp export --to v2rayn|vless-qr|mihomo-provider|mihomo-profile|sing-box` 在本地 mock 中覆盖字段映射、IPv6、空 shortId、代理名与组名不冲突、未知 `--to`（含笼统的 `clash`）拒绝、内容不同则 `OUTPUT_EXISTS`、以及 JSON/人类可读输出不包含 URI、UUID、公钥或 shortId。`v2rayn` 仍写 `.vless.txt`；`vless-qr` 写 `.vless.png`，单元测试用合成 fixture 解码二维码并与 URI 逐字节比对。Mihomo YAML 的 `reality-opts` 断言包含 `support-x25519mlkem768: true`。provider 只有 `proxies:`；profile 只有一个节点、一个 select 组和一条 `MATCH`，不写 TUN、DNS、`udp` 或 `packet-encoding`。`sing-box` 写 `.sing-box.json`，断言见下一节。五种 REALITY 格式另有一项：默认路径再次导出为 `unchanged` 时，`--out` 指向一个已经存在的新目录会在该目录内写入同名默认文件，字节与默认路径相同，默认路径文件不被改写；再导出到同一目录为 `unchanged`。目录内字节不同仍是 `OUTPUT_EXISTS`。路径还不存在时仍视为文件路径，缺少父目录时是 `PRIVATE_STORAGE_UNAVAILABLE`，不会把原始文件系统错误包成 `LOCAL_OR_REMOTE_OPERATION_FAILED`。符号链接目录是 `PRIVATE_PATH_UNSAFE`。这项检查不连接真实 SSH。

`routequay pull <node>` 复用上述五种导出，把文件写到临时数据目录的 `local/private/cli-nodes/<node>/`：`<ref>.vless.txt`、`<ref>.vless.png`、`<ref>.mihomo-provider.yaml`、`<ref>.mihomo-profile.yaml`、`<ref>.sing-box.json`。测试断言目录 0700、文件 0600（非 Windows）、默认人类可读输出和 JSON 只有路径、不含 URI、UUID、私钥、公钥或 shortId。同名现行文件的策略是覆盖：内容相同则保留并重新收紧权限；内容不同则替换为新的导出字节。符号链接拒绝，并且不会顺带改写其他文件。权限收紧失败时命令失败。缺少的 `--out` 目录拒绝创建。单次 `export` 仍在内容不同时返回 `OUTPUT_EXISTS`。成功的 `setup --apply` 会写回全部五种文件；状态未变化的再次 setup 不改已有文件；状态变化后的接管会覆盖同名现行文件。多个客户端且没有 `--client` 时，接管本身完成，带回失败并给出 `CLIENT_SELECTION_REQUIRED`。这些测试不连接真实 SSH，也不写入真实用户主目录，因此不覆盖“已有本地状态时 SSH 连不上”。该情况见下文 2026-11-24 Windows 操作员核对：错误是 `SSH_UNAVAILABLE`（退出码 4），现行文件保持不变。

这些检查不连接 SSH，也不与 FlClash 或 Mihomo 握手。Windows ACL 用例在 `process.platform !== 'win32'` 时直接返回，TAP 仍会计为通过；只在 Linux 上跑完测试，不能写成已经执行 Windows ACL。POSIX 文件 0600、目录 0700 只在实际执行该断言的系统上成立。

兼容性口径与 README 相同：FlClash 0.9.0+ 可以解析 `vless://`，但解析成功不是握手成功；不把当前 26.11.9 安装写成必然拒绝 Mihomo；不把 `minClientVer` 改成 1.8.2，也不削弱 REALITY。2026-11-21 的有限实机记录只覆盖下文点名的版本与两台 VPS。2026-11-23 的验收复测另记 FlClash 0.9.4 官方 profile 文件导入、Shadowrocket 导入，以及 sing-box 1.14.4 的握手结果。

### 2026-11-20 本地复测

Linux、Node.js v22.23.4 上执行 `npm ci --ignore-scripts --no-audit --no-fund` 和 `npm run check`：类型检查通过；单元 16、安全 5、SSH 信任 2、CLI 39 全部通过，0 失败。smoke 与候选文件扫描（45 个文件）通过。没有连接 SSH，没有做 FlClash 或 Mihomo 握手。

同一次 CLI 测试中，Windows ACL 用例因平台不是 win32 立即返回，TAP 仍把它计为通过。这次没有执行 Windows ACL。文件 0600 与目录 0700 的断言在这次 Linux 运行里执行并通过。

### 2026-11-24 本地带回检查

Linux、Node.js v22.23.4 上执行 `npm ci --ignore-scripts --no-audit --no-fund` 和 `npm run check`：类型检查通过；单元 28、安全 5、SSH 信任 2、CLI 46、安装器 16 全部通过，0 失败。smoke 通过。候选文件扫描 64 个文件通过。没有连接 SSH，没有写入真实用户主目录，没有做客户端握手。Windows ACL 用例因平台不是 win32 立即返回，这次没有执行 Windows ACL。`pull` 的 0600/0700 断言在这次 Linux 运行里执行并通过。

## 2026-11-24 Windows 操作员核对（Asia/Shanghai）

本节只记录 PR #9 进入 `main`（`81bcb1f`）之后，在操作员 Windows 机器上已经核对过的安装更新和 `pull`。不写主机名、地址或文件哈希，也不把这次核对写成新的客户端握手或发行版范围。

- 在检出目录执行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action update -Yes`。它更新现有目标目录中的程序文件，不删除用户配置。当时没有同时使用 `-ConfirmPath`。当前用户 PATH 已经包含程序目录，安装器输出 `pathUpdated` 为 `false`。
- 带安装标记 `routequay-install.json` 的安装使用 `%USERPROFILE%\.routequay\`，也可以用 `--data-dir` 或 `ROUTEQUAY_DATA_DIR`。没有安装标记的检出使用仓库里的 `local/private`。两处数据根不会自动迁移。安装、更新和卸载也不迁移。检出目录里的节点状态，已安装的 `routequay` 看不到。要把它带进另一个数据根，使用显式的 `routequay migrate`。见下文「本机配置迁移」。
- 更新之后，`%USERPROFILE%\.routequay\` 里可以只有 `config.json`，没有节点状态。此时 `routequay pull <node>` 在 SSH 之前返回 `SETUP_REQUIRED`。`config.json` 里的 `nodes` 不能代替节点状态。
- 检出目录里已经有节点状态时，`pull` 仍先通过 SSH 探测。SSH 无法连接时，正式错误是 `SSH_UNAVAILABLE`（退出码 4），五个现行文件不写入、也不改动。`SSH_AUTH_FAILED` 是另一条错误。

## sing-box JSON 导出

`--to sing-box` 生成一份可本地导入的官方 sing-box JSON：一个 `vless` 出站、一个 `selector`、`route.final` 指向该 selector。标签与 Mihomo 相同，为 `rq-<节点 id>-<客户端 ref>` 和带 `-select` 的 selector。不写入站、TUN、DNS 或 `insecure`。终端和 `--json` 只给出路径与格式名。

目标版本是官方稳定版 **sing-box 1.14.4**（2026-10-24 发布；截至 2026-11-23，GitHub Releases 上没有更新的稳定版）。字段对照该标签的 `VLESSOutboundOptions`、`OutboundTLSOptions`、`OutboundUTLSOptions`、`OutboundRealityOptions`，以及当时的在线文档 [VLESS](https://sing-box.sagernet.org/configuration/outbound/vless/) 与 [TLS](https://sing-box.sagernet.org/configuration/shared/tls/)。`testing` 分支在 2026-11-19 的 REALITY 客户端结构体仍然只有 `enabled`、`public_key`、`short_id`。

写入的出站字段：`server`、`server_port`、`uuid`、仅当 flow 为 `xtls-rprx-vision` 时的 `flow`、`network: "tcp"`、`packet_encoding: ""`、`tls.enabled`、`tls.server_name`、`tls.utls.enabled: true`、`tls.utls.fingerprint: "chrome"`、`tls.reality.enabled`、`tls.reality.public_key`、`tls.reality.short_id`。空 shortId 写成 `""`。IPv6 不加方括号。uTLS 是 1.14.4 `common/tls/reality_client.go` 的启动条件（未启用时返回 `uTLS is required by reality client`）。`packet_encoding` 使用空字符串，因为同一版本的 `protocol/vless/outbound.go` 在字段缺失时把编码设为 xudp；`network` 为 `tcp` 时不启用 UDP。

官方 schema 里没有 Mihomo 的 `support-x25519mlkem768`。`curve_preferences` 自 1.13.0 起包含 `X25519MLKEM768`，但是 Go TLS 的密钥交换列表，文档写明顺序会被忽略；REALITY 走 uTLS，导出文件不写这个字段。1.14.4 在 REALITY 客户端代码中从 ClientHello 去掉 `X25519MLKEM768`。`testing` 提交 `39501357a5`（2026-11-14）停止去掉该 key share，且没有新增 JSON 字段；它不在 1.14.4 或 1.15.0-alpha.13（2026-10-24）里。因此当前没有一个官方配置项可以单独打开或关闭这一行为。

本地 mock 覆盖上述字段、权限 0600/0700、内容不同则 `OUTPUT_EXISTS`、以及输出不含 URI、UUID、公钥或 shortId。这些检查不连接 SSH，也不与 sing-box 或 Xray 握手。导入方式是保存该 JSON 后在本机执行 `sing-box check -c <文件>` 或由客户端从本地文件导入；`sing-box run -c <文件>` 不会因为这份文件打开监听端口。

**2026-11-23 本地 `sing-box check`。** 官方发布包 sing-box 1.14.4（linux/amd64，revision `c005f35300ce76427dc285481ec5695f5b179cd2`）对三份合成 JSON 执行 `sing-box check -c`：带 `xtls-rprx-vision` 与 short ID、空 short ID 且省略 `flow`、IPv6 服务器。三份都退出 0。同一二进制把抄入的 `support-x25519mlkem768` 报为 unknown field，并在去掉 `utls` 时返回 `uTLS is required by reality client`。公钥是本机临时生成的 X25519 公钥，配置留在临时目录，不进入仓库。这次检查没有连接网络。

**本地检查的边界：** 上述 `check` 使用合成 JSON，只说明 1.14.4 能加载这些文件。这次检查没有连接网络，也没有操作图形客户端。不能把上游 issue 或第三方记录单独写成 RouteQuay 的实机验收。同一天的验收复测另行使用官方导出 JSON：`sing-box check -c` 通过，对 Xray 26.11.9 的 REALITY 握手失败，见下文「2026-11-23 客户端验收复测」。

## 2026-11-21 客户端有限验收（Asia/Shanghai，UTC+8）

本节只记录 PR #3 合并进 `main`（`f918246`）之后、2026-11-21 当天实际做过的检查。环境是 Ubuntu 24.04 与 Debian 13 两台 VPS，Xray 26.11.9，TCP 8443，REALITY target/SNI 为 `www.cloudflare.com:443`。结论停在这两台主机和下面点名的客户端版本。

官方导出在 `mihomo-provider` 与 `mihomo-profile` 的 `reality-opts` 中写入未加引号的布尔值 `support-x25519mlkem768: true` 之后，记录如下。

**隔离 Mihomo 1.19.33 的 HTTPS 对照。** 两台 VPS 都做了对照。没有该字段时 REALITY 认证失败；只加上该字段后，发往测试目标的 HTTPS 返回 HTTP 200，TLS 校验通过，出口地址等于对应 VPS 的公网地址。这一结果先在临时测试 YAML 副本上得到。合并后重新导出的两份官方 profile，与这些已经过图形界面测试的副本 SHA-256 相同：Ubuntu `dde28473d951af5c24f25d9d8152230358913943b6c563d7ed456034de9fc6cf`，Debian `c6a8ff2dfd0b16a4234fcecbff1d20677f721e2afb9e2294986ad10626cb8d92`。

**FlClash 0.9.4（内嵌 Mihomo 1.19.34）。** 图形界面以文件方式导入上述带 ML-KEM 字段的测试 profile。Ubuntu 节点延迟 121 ms，面板出口地址等于该 VPS 公网地址（具体地址不写入公开文档），服务检查为绿色；Debian 节点延迟 125 ms。测试机上 mixed 入站 7890 的绑定冲突仍然存在，与这次导入相互独立，本次没有修复。本次未把 FlClash 记成日常应用代理，也未把 mixed 端口记成可用。最后一次会话没有改用合并后的官方文件重新导入 FlClash；当时的依据是官方 profile 与已测副本的哈希一致。这一句只描述 2026-11-21。2026-11-23 已用官方 `mihomo-profile` 做文件导入，见下一节。

**合并后的官方 CLI 导出。** 2026-11-21 在 `main` `f918246` 之后重新生成。四份官方 Mihomo YAML 为两台 VPS 各自的 `mihomo-provider` 与 `mihomo-profile`，都含未加引号的 `support-x25519mlkem768: true`。Mihomo 1.19.33 的 `-t` 在这四份文件上都成功。两台节点的官方 `vless-qr` PNG 按仓库测试的做法用 jsqr 离线解码；去掉同一次 `v2rayn` 文本文件末尾换行后，与该 URI 一致。

**v2rayN 二维码图像导入。** 2026-11-21 用图形界面导入上述官方 PNG，两台节点都成功：Debian 延迟 120 ms，Ubuntu 延迟 131 ms。更早一次 Ubuntu v2rayN 的 URI/图形界面测试记录为 124 ms、13.8 MB/s，与本次 2026-11-21 的二维码图像导入分开保留。

**本次未覆盖：**

- 合并之后没有再对官方文件重跑隔离 HTTPS。已有证据是临时副本上的对照、FlClash 图形界面导入，以及官方 profile 与已测副本哈希相同。FlClash 直接导入官方 profile 的结果记在 2026-11-23 复测，不回写成 2026-11-21 当天的结果。
- 扫描 VLESS URI 二维码不会带上 Mihomo YAML 里的 ML-KEM 字段。FlClash 继续使用 YAML。
- 已审阅 URL 订阅托管，本次没有引入。CLI 保持本地优先，凭据留在私有本地文件。
- REALITY 与 `minClientVer` 保持原样。
- 不覆盖全部 Mihomo 与 Xray 版本组合。
- 测试当时的临时本机 /32 路由和安全组 /32 放行是环境条件，不是产品功能。本文不记录测试机广域网地址或安全组网段。

## 2026-11-23 客户端验收复测

本节只记录 2026-11-23 客户端验收复测中已经核实的结果。FlClash 0.9.4 的延迟测试覆盖两台已记录的验收节点。本节不把这一节点范围套到 Shadowrocket 或 sing-box。客户端版本只写下面点名的版本。不扩大发行版范围，也不改写更早的安装验收和 2026-11-21 当天的记录。本文不写测试机广域网地址、安全组、云实例标识、节点公网地址、凭据、UUID、私钥或 URI。

**FlClash 0.9.4。** 官方 RouteQuay `mihomo-profile` YAML 可以通过文件导入直接导入。两台验收节点的延迟测试都成功。请导入官方导出文件，不要改用编辑过的测试副本。

**Shadowrocket。** 导入成功。与 v2rayN 粘贴所用的同一条剪贴板 `vless://` URI 可以导入，离线 VLESS 二维码也可以扫码导入。这次只记录导入，没有 Shadowrocket 的流量或出口结果。

**sing-box 1.14.4。** 官方导出的 JSON 通过 `sing-box check -c`。对 Xray 26.11.9 的 REALITY 握手失败，错误为 `reality verification failed`。这是已知的上游限制：官方 sing-box 1.14.4 会从 REALITY ClientHello 中去掉 `X25519MLKEM768`。同一路径上，Mihomo 1.19.33 使用官方字段 `reality-opts.support-x25519mlkem768: true` 时成功。不要为此削弱服务器 REALITY，不要修改 `minClientVer`，也不要向 sing-box JSON 添加非官方字段。

## 入站 SNI 与握手目标

`routequay inbound <node>` 的本地 mock 传输和 `python3` 夹具不连接真实 SSH，也不在验收用的 Ubuntu / Debian VPS 上执行。`--plan` 不写远端配置，也不重启服务。非交互且没有 `--apply` 时返回 `INBOUND_APPROVAL_REQUIRED`。`--plan` 与 `--apply` 同时出现时返回 `CONFLICTING_OPTIONS`。主机名和 `host:port` 沿用空机安装的校验。OpenSSL TLS 1.3、证书主机名和 ALPN h2 检查失败时不写入配置。应用只改 `serverNames`（保持恰好一个）以及已经存在的 `target` 或 `dest`。标签不是 `vpncp-reality` 的入站会被拒绝。重启失败时恢复原配置。成功应用后的导出文件使用新的 SNI。终端和 JSON 不包含 UUID、私钥或 `vless://`。这些夹具不代替下文 2026-12-04 的实机 SSH。重启失败回滚和预检失败在实机里没有做，仍只由这些夹具覆盖。

## 入站监听端口

`routequay inbound <node> --port` 与上一节共用同一条命令，但不能在同一次调用里同时给出 `--port` 和 `--server-name` 或 `--reality-target`。同时给出时返回 `CONFLICTING_OPTIONS`（退出码 2）。一个都不给时仍是 `INBOUND_CHANGE_REQUIRED`（退出码 2）。

这条路径只接受标签 `vpncp-reality`。端口校验与空机 `setup --port` 相同：1024–65535，不能是 SSH 端口，也不能是当前已经在监听的其他端口。只改该入站的监听端口。监听地址、私钥、shortId、flow、serverNames、`target` 或 `dest`、客户端 UUID 和 `minClientVer` 不变。不接受原始 JSON。

`--plan` 只读，不写远端配置，也不重启服务。说明里会要求：先在云安全组追加新端口，先不要删除旧放行；主机防火墙只通过已有的 `routequay harden --plan`（`--apply` 需要另一次明确确认；harden 只追加，旧端口规则可以保留）；然后再 `inbound --apply --port`。新端口确认可用之后，旧端口由操作员自己收紧或删除。命令不调用 `harden`，也不创建、覆盖或删除云安全组或主机防火墙规则。

非交互且没有 `--apply` 时返回 `INBOUND_APPROVAL_REQUIRED`。成功应用后重启 xray；重启失败时恢复原配置，并且不留下导出文件。成功后的导出使用新端口。终端和 JSON 不包含 UUID、私钥或 `vless://`。期望的监听端口已经在服务器上时，之后的 `--apply` 只刷新本地文件，计划动作是 `finish-inbound`。不要手工删除入站变更 journal。

这些是本地 mock 传输和 `python3` 夹具。它们不连接真实 SSH。GitHub Actions 的 Linux check 执行的是仓库里的同一套检查，不能把夹具通过写成实机已经改过端口。2026-12-04 的实机 SSH 只覆盖 SNI 与握手目标。2026-12-05 的监听端口实机见下文「2026-12-05 `inbound --port` 实机 SSH」。重启失败回滚在实机里没有做，仍只由这些夹具覆盖。

## 2026-12-04 `inbound` 实机 SSH

本节记录 2026-12-04（Asia/Shanghai）操作员助手用本 PR 的 CLI（`61187b0`）做过的真实 SSH 计划、应用和恢复。程序从单独的沙箱工作区运行，`--data-dir` 指向已有检出目录里的节点状态，不是官方安装路径，也不是官方 `routequay` 数据目录。这不是 GitHub Actions 的 Linux check（run `47328765192`，同日 19:50:19–19:50:42 Asia/Shanghai，提交 `61187b0`，结论为成功），也不是上一节的本地 mock / `python3` 夹具。夹具仍然不连接 SSH。本文不写广域网地址、节点别名、操作员机器路径、UUID、私钥或 `vless://`。

两台已接管的测试节点都经真实 SSH 到达：

- Debian 13，x86_64，systemd/apt，Xray 26.11.9，`status=managed`，服务 `active`，`diskMatchesRunning=true`。入站标签 `vpncp-reality` / `inbound-1`，写入键已经是 `target`。当时身份是 `www.cloudflare.com` / `www.cloudflare.com:443`，2 个客户端。
- Ubuntu 24.04 LTS，Xray 与入站身份相同，1 个客户端。

只读 `--plan`：

- 保持当时的 Cloudflare 身份：退出码 0，`status=unchanged`，`action=unchanged`，`realityCheck=not-required`，`autoPull=false`，`changesFirewall=false`。客户端、shortId、flow、监听地址、监听端口和 `minClientVer` 保持不变。说明里写了不会重启 xray，也不会重写导出文件。
- 计划改为 `www.microsoft.com` / `www.microsoft.com:443`：退出码 0，`status=planned`，`action=update-inbound`，`realityCheck=openssl-tls1.3-hostname-alpn-h2`，`autoPull=true`（Debian 2 个客户端，Ubuntu 1 个）。防火墙和端口不变。
- 拒绝且 `changed=false`：缺少变更参数为 `INBOUND_CHANGE_REQUIRED`，退出码 2；`--plan` 与 `--apply` 同时出现为 `CONFLICTING_OPTIONS`，退出码 2；无效目标或 SNI 为 `REALITY_TARGET_INVALID`，退出码 3；入站不存在为 `INBOUND_NOT_FOUND`，退出码 2。

操作员明确选择两台节点，授权先应用到 Microsoft，确认后再改回 Cloudflare：

- 先 Ubuntu、后 Debian，应用到 `www.microsoft.com:443`：两台都是退出码 0，`status=inbound-updated`，`changed=true`，服务 `active`，`diskMatchesRunning=true`。自动带回为该入站上的每个客户端写出全部五种格式（Ubuntu 5 个文件，Debian 10 个）。没有遗留 `inbound-change` journal。当时的状态和当时的导出 YAML/JSON 使用 Microsoft。更早的快照里仍有之前的 Cloudflare 身份，这是预期的历史记录。
- 两台再应用到 `www.cloudflare.com:443`：都是退出码 0，`inbound-updated`，`changed=true`，服务 `active`，`diskMatchesRunning=true`。当时的状态和当时的导出文件回到 Cloudflare，没有遗留 journal。
- 随后两台 `status`：`managed`，`active`，Xray 26.11.9，`diskMatchesRunning=true`。
- 随后对恢复后的 Cloudflare 身份做 `--plan`：两台都是 `unchanged` / `action=unchanged`。

这次没有覆盖：

- 官方安装路径和官方 `routequay` 数据目录。
- 客户端代理握手，以及经本机客户端端口的 curl。操作员的系统代理保持原样。
- 实机 `finish-inbound`（服务器已经是目标身份、只需要刷新本地文件时的 `--apply`）。恢复之后，对当前身份的 `--plan` 是 `unchanged`。
- 重启失败回滚，以及实机 TLS 预检失败。这两项只有夹具。
- 监听端口变更。这次实机没有执行 `inbound --port`。端口变更的实机记录见下文「2026-12-05 `inbound --port` 实机 SSH」。`setup` 和 `add-client` 在已接管节点上仍然不改 SNI、握手目标或监听端口。这条命令也不调用 `harden`。

## 2026-12-05 `inbound --port` 实机 SSH

本节记录 2026-12-05（Asia/Shanghai）在已接管测试节点上做过的 `routequay inbound --apply --port`。`--plan` 与 `--apply` 的确认方式与 `setup`、`add-client` 和 `harden` 相同。`--port` 没有与 `--server-name` 或 `--reality-target` 同时使用。这不是 GitHub Actions 的 Linux check（提交 `faa4395f4898ea38d49429de9ac52531677d3f4d` 上的 job `check`，run `47486690616`，结论为成功，只重复仓库夹具），也不是「入站监听端口」一节的本地 mock / `python3` 夹具。夹具仍然不连接 SSH。本文不写广域网地址、节点别名、操作员机器路径、来源网段、UUID、私钥或 `vless://`。

两台已接管的测试节点都经真实 SSH 到达。入站标签都是 `vpncp-reality`。两台都是 `managed`，服务 `active`，Xray 26.11.9：

- Debian 13，该入站上 2 个客户端。
- Ubuntu 24.04，该入站上 1 个客户端。

`inbound --apply --port` 把监听端口从 8443 改到 8444。8444 只是这次核实过的监听端口，不是空机 `setup --port` 的新默认值；默认仍是 8443。SNI 与握手目标保持不变，仍是 `www.cloudflare.com` / `www.cloudflare.com:443`。

应用之后，该入站上的客户端被自动带回（Debian 2，Ubuntu 1）。终端只打印路径。

操作员先在云安全组追加 8444，没有删除已有的 8443 放行。`inbound` 不创建、不覆盖、不删除云安全组或主机防火墙规则。

- Ubuntu：监听端口应用之后，隔离客户端使用新的导出，完成文档中的出口自检。目标是 `https://www.gstatic.com/generate_204`，经 HTTP 和 SOCKS 都返回 HTTP 204。
- Debian：监听端口应用之后，新端口当时还不可达。另一次明确授权的 `routequay harden --apply` 只追加 8444，后端是 nftables，没有删除已有的 8443 主机防火墙放行，云安全组不变。该次应用退出码 0，状态 `hardened`。随后同一出口自检经 HTTP 和 SOCKS 都返回 HTTP 204。

两台节点都留在 8444，没有改回 8443。

这次没有覆盖：

- 官方安装路径。
- 实机重启失败回滚。这项仍只有夹具。
- SNI 或握手目标变更。这次没有重测；2026-12-04 的记录仍然只覆盖那条路径。

## 主机加固

`routequay harden <node>` 在本地 mock 和 `python3` 夹具里覆盖，不连接真实 SSH，也不在验收用的 Ubuntu / Debian VPS 上执行。`--plan` 只调用只读检查。非交互且没有 `--apply` 时返回 `HARDEN_APPROVAL_REQUIRED`，测试不会把确认词管道进提示。`--plan` 与 `--apply` 同时出现时返回 `CONFLICTING_OPTIONS`。

夹具里的网段只用文档保留范围：`203.0.113.0/24`、`198.51.100.0/24`、`192.0.2.0/24`，以及 `2001:db8::/32`。`0.0.0.0/0` 和 `::/0` 被拒绝。当前 SSH 来源不在已有放行或本次网段内时，应用在改默认策略之前停止，夹具里的规则保持原样。已有放行在追加新网段后仍然存在，动作里没有删除或清空。ufw 或 firewalld 只有在夹具标明它已经活动时才被选用；两者同时活动时拒绝。nftables 不可用且没有活动防火墙时停止，不安装软件包。

Xray 端口来自夹具配置里的托管入站。回环地址上的入站不计入。测试使用 `9443`，用来确认命令不会另写一份固定端口清单。云安全组字段保持 `unchanged`，脚本里没有云 API 调用。SSH 若不能确认公钥登录，不会重载 ssh。沙箱未能让 xray 保持活动时，只回滚这次写入的 drop-in，不删除已经追加的放行。终端和 JSON 不断言 UUID、私钥或 `vless://`。`setup` 的安装脚本不调用 `harden`，外部不通时的 `CHECK_FIREWALL_AND_CLOUD_RULES` 仍写明本次未修改规则。

应用回归使用 Python 夹具和 CLI 假 SSH 传输。用例覆盖应用后服务异常、探测失败、仍有待执行动作、部分变更及沙箱恢复故障。应用失败时保留受信任的错误码和 blocker，`changed: true` 表示已确认有变更，`false` 表示已确认没有剩余变更，`null` 表示无法确认是否发生变更。失败状态 `unknown` 也可与 `changed: true` 同时出现，表示已知有变更、最终状态仍待核对。`rollback: verified` 指本次配置恢复已经验证，先前追加的防火墙变更仍可能保留。终端和 JSON 使用相同的状态、错误码和退出码。

这些检查使用仓库测试里的 `python3` 命令名。它们不覆盖真实 nftables、ufw、firewalld 或 systemd 的语法差异。本地夹具不代表已经在 VPS 上执行过这套默认。2026-11-30 的 Debian 检出 CLI 记录见下文；那一次 `--apply` 的结果是 `partial`。2026-12-05 的 Debian 监听端口记录里另有一次授权的 `harden --apply`，只追加当时的新端口，退出码 0，状态 `hardened`。那次不改写 2026-11-30 的 `partial`。见「2026-12-05 `inbound --port` 实机 SSH」。2026-12-07 的 Ubuntu 测试节点另有一次授权的 `harden --apply`，见下文；它不改写上面两次 Debian 记录。

### 2026-11-28 主机加固本地检查

Linux、Node.js v22.23.4 上执行 `npm ci --ignore-scripts --no-audit --no-fund` 和 `npm run check`：类型检查通过；单元 29、安全 5、SSH 信任 3、CLI 72、安装器 16 全部通过，0 失败。smoke、技能检查和候选文件扫描（75 个文件）通过。没有连接 SSH，没有在验收 VPS 上执行 `harden --apply`。

## 2026-11-28 至 2026-11-30 操作员实机核对

本节只记录检出目录中的 CLI 在一台 Debian 测试节点上已经核对过的结果，以及同一时期操作员可见的恢复代码。不写主机名、地址、安全组网段、实例标识、UUID、密钥或节点链接，也不把这些结果写成 Ubuntu 已执行，或官方安装路径上的 `add-client` 已重测。本机分组仍然没有在真实 SSH 主机上执行。

**2026-11-28（Asia/Shanghai，13:18–13:19）`add-client --apply`。** 退出码 0，结果为 `client-added`，列出两个客户端 ref，本地文件已写入，遗留 journal 已清除。当天更新了官方 Windows 安装。没有再用官方路径上的 `routequay` 重测 `add-client`。Ubuntu 没有执行。

**默认密钥的实机 `status`。** 省略节点 `identityFile`，由 OpenSSH 默认密钥选择或 ssh-agent 完成认证，`status` 成功。这是一次真实 SSH 检查。上文的本地参数测试不启动 ssh，不能代替它。`"ssh": {}` 与省略 `ssh` 都表示这套默认 OpenSSH。已经有可用别名时，不需要为模板补占位的 `ssh.configPath` 或 `identityFile`。模板里的 `example-node` 不代表已接管节点；SSH 别名来自检出目录或官方数据根里的节点状态。

**只有操作员配置、没有节点状态。** 官方数据根里可以只有 `%USERPROFILE%\.routequay\config.json`。此时 `pull` 在 SSH 之前返回 `SETUP_REQUIRED`（退出码 2）。`status` 仍会尝试 SSH，连不上时可以是 `SSH_UNAVAILABLE`（退出码 4）。这是两条命令的预期差别。

**`SSH_AUTH_FAILED`。** 标准输出为空、标准错误里出现 `Permission denied` 时，代码是 `SSH_AUTH_FAILED`（退出码 4）。当前出口没有被操作员自己的云安全组放行时，常见结果是 `SSH_UNAVAILABLE`，两条错误不要混用。CLI 不创建、不覆盖、不删除安全组规则。

**`TRANSACTION_RECOVERY_REQUIRED`（退出码 3）。** 本地安装 journal 还在，且远端收据不是 `installed` 或 `recovered` 时，`setup` 返回这个代码。SSH 中断可以让收据检查得到 `unknown`。保留本地安装 journal 和远端备份收据。

**`CLIENT_CHANGE_ROLLBACK_FAILED`。** 追加客户端时远端回滚没有完成，会看到这个代码。期望的配置已经在服务器上时，之后的 `--apply` 只补写本地文件，计划动作是 `finish-client`，不会再追加一个 UUID。不要手工删除客户端变更 journal。命令在确认配置已回到追加前的基线时会自己清除它；期望配置已经在服务器上时，journal 要留下来。上文的 Linux 目录锁检查覆盖回滚失败的报告方式；它不连接 SSH。

**`allowCidrs`。** 即使调用检出目录中的 CLI，该字段也从正式操作员配置读取：未设置 `ROUTEQUAY_CONFIG` 时为 `%USERPROFILE%\.routequay\config.json`，不在 `local/private`。它与 `ssh`、`dataDir`、`nodes` 同级，是带前缀的 CIDR 字符串数组，最多 16 条。空列表为 `HARDEN_CIDR_REQUIRED`。`0.0.0.0/0` 和 `::/0` 会被拒绝。配置文件里的无效占位或 JSON 语法错误使 `status` 和 `harden --plan` 返回 `OPERATOR_CONFIG_INVALID`（退出码 2），并且不会尝试 SSH。这些网段是来源网络，不是 VPS 目的地址。云安全组是另一层过滤。

**2026-11-30 `harden`。** 来源网段有效且 SSH 可达之后，`harden --plan` 可以是干净的：nftables 后端、没有阻塞、动作只追加。主机需要已经有发行版的 nftables，后端才会被看见。`harden` 不安装防火墙软件包。非 root 的交互式 `nft` 找不到，不能单独当成产品故障，因为加固以 root 或 `sudo -n` 运行，常见路径是 `/usr/sbin/nft`。

同日一次授权的 `harden --apply --json` 返回退出码 3，`status` 为 `partial`，`changed` 为 `true`，代码为 `HARDEN_XRAY_PORT_NOT_LISTENING`，结果里没有 `rollback`。紧接着的 `status` 退出码为 0，节点为 `managed`，SSH 可达，Xray 为 `active`，`diskMatchesRunning` 为 `true`，已有客户端 ref 仍在。随后的 `harden --plan` 退出码为 0，没有阻塞，也没有剩余动作；nftables 策略为 `drop`，来源限制已经完成，`sshKeyOnly` 和 `sandbox` 为 `unchanged`。操作员确认交互 SSH 仍然可用。

一种尚未单独证明的解释是：与沙箱有关的 Xray 重启有一个短窗口，事后检查当时没有看到监听，服务随后恢复。看到 `partial` 时，用 `status`、`harden --plan`、SSH 和出口自检重新核对。不要立刻再次 `--apply`，也不要手改主机防火墙。写到这里时 Ubuntu 的 `harden --apply` 尚未执行。2026-12-07 的记录见「2026-12-07（Asia/Shanghai）Ubuntu `harden --apply` 与操作机 TUN / 系统代理」。

**2026-11-30（Asia/Shanghai，晚间）出口自检。** 普通 `ping` 不作为结论。客户端切换到这台 Debian 测试节点后，Windows curl 经客户端已经在监听的本地 HTTP 端口和 SOCKS 端口，向 `https://www.gstatic.com/generate_204` 发 HEAD 请求。Windows 自带 curl 使用 schannel。未加 `--ssl-no-revoke` 时，可用隧道仍可能在 `HTTP/1.1 200 Connection established` 之后报 `CRYPT_E_REVOCATION_OFFLINE`（0x80092013）。加上该参数后，两条端口都返回 `HTTP/1.1 204 No Content`。SOCKS 使用 `socks5h://`。这不是 RouteQuay 的默认端口。步骤见[使用后自检](CHECKLIST.zh-CN.md)。

## 2026-12-06 Hysteria2 客户端导入

本节只记录操作员在一台新的空测试机上已经看到的结果。不写广域网地址、主机名、凭据、证书指纹或完整分享链接。可用性以隔离出口自检为准：临时隔离客户端，经 HTTP 和 SOCKS 向 `https://www.gstatic.com/generate_204` 得到最终 HTTP 204。图形界面的延迟测试只在成功时作为旁证。延迟为 -1 或显示「跳过测试」不是可用性证明。节点出现在列表里也不是连通证明。默认 `setup` 仍然只安装 VLESS/REALITY。双栈必须显式选择。

**2026-12-07（Asia/Shanghai）Ubuntu `harden --apply` 与操作机 TUN / 系统代理。** 同日一次授权的 Ubuntu 测试节点 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`。随后 SSH 与 `status` 仍正常。这不是官方安装路径上的重测，也不改写 2026-11-30 那次 Debian `partial`。在仍开着占用默认路由的 TUN、以及系统代理时，对已执行 `harden --apply` 的 Ubuntu 测试节点与作为对照的 Debian 节点做隔离自检，HTTP/SOCKS 均超时（curl exit 28，先出现 `200 Connection established`）。主机自身访问 `generate_204` 返回 204；主机防火墙仅为 input 默认丢弃，不是 OUTPUT/FORWARD；监听端口的 TCP 仍可达；SSH 正常。临时关闭 TUN 与系统代理后，两台节点隔离自检均得到最终 HTTP 204（HTTP 与 SOCKS）。系统代理已恢复；TUN 需在客户端界面自行重新打开。结论：该超时是操作机本机路径干扰，不能据此断定新节点或 `harden` 失败。搭建新 VPS 时常叠在现有代理之上，隔离自检前应先临时关闭 TUN / 系统代理，测完再打开。详见[使用后自检](CHECKLIST.zh-CN.md)。

**隔离自检。** 空机安装之后，隔离 REALITY 自检经 HTTP 和 SOCKS 都返回最终 HTTP 204。在同一个 Xray 进程上追加 Hysteria2 之后，隔离 Hysteria2/QUIC 自检使用本机私有 CA，并且 `allowInsecure=false`，经 HTTP 和 SOCKS 也返回最终 HTTP 204。

**失败。**

1. 没有 `pinSHA256` 的 Hysteria2 分享链接和二维码可以导入 v2rayN。节点会出现，延迟停在 -1 / 「跳过测试」。实际使用失败，核心日志是 `x509: certificate signed by unknown authority`。「固定证书」和「证书指纹 (SHA-256) 仅 Xray」都是空的。原因是当时的导出只写了 `sni` 和 `alpn`，即使规格里已经有叶子证书的 SHA-256。后来的导出把同一份 64 位十六进制写进官方查询参数 `pinSHA256`。这份值和 Mihomo 的 `fingerprint` 相同，都是叶子证书 DER 的 SHA-256。RouteQuay 不在链接里写 `insecure`。YAML 的 `skip-cert-verify` 保持 false。
2. FlClash 桌面端扫描二维码失败，错误是 `MissingPluginException`，桌面扫描插件没有 `analyzeImage`，失败发生在解析 URL 之前。同一张 Hysteria2 二维码可以在 v2rayN 导入。FlClash 请用文件或 YAML 导入，不要用二维码。
3. 把 `mihomo-provider` 当作 FlClash 的整份配置导入时，可以看不到代理选项。该格式只是节点列表，没有策略组和规则。FlClash 的配置文件用 `mihomo-profile` 或 `mihomo-dual`。
4. 较早 apply 写成的、没有叶子 `fingerprint` 的双栈 YAML，以及没有 `pinSHA256` 的 URI 和二维码，之后对同一路径再 `export` 不会覆盖，返回 `OUTPUT_EXISTS`。要替换它们，执行 `pull`，或用 `--out` 写到新路径。

**成功。**

1. 上面的隔离自检是这次可用性的证据。最终 HTTP 204 同时覆盖 REALITY，以及同一进程上显式追加之后的 Hysteria2/QUIC。
2. FlClash 以文件导入了钉住探测到的服务器叶子证书的双栈 YAML：有 `fingerprint`，`skip-cert-verify` 为 false，没有把私有 CA 装进 Windows 根证书存储。一次试验里 VLESS 和 Hysteria2 的延迟都在 200 毫秒中段。后来一次 Hysteria2 延迟测试超时。这次超时记成间歇的 UDP/QUIC 不稳定，不是证书钉失败，也不是这条链路已经不可用。叶子证书探测修复之后，不带 `--hysteria2-ca` 的默认 `mihomo-dual` 由本地夹具覆盖。这次成功导入用的是带叶子钉的 YAML。探测修复之后，没有再对一份全新的默认 `mihomo-dual` 文件做单独的实机重新导入。这句话停在 2026-12-06。2026-12-14 的空白机记录导入的是当时已经导出的原始文件，不是这份全新默认文件；见「2026-12-14 Windows 空白机模拟」。
3. REALITY 的 VLESS 文本和二维码导入 v2rayN 后，延迟测试成功。FlClash 导入 REALITY 的 `mihomo-profile` 后，VLESS 延迟测试成功。官方 sing-box JSON 出现在 sing-box 1.14.3 的图形界面里。这次没有延迟或连通证据，也仍然没有官方的 Hysteria2 sing-box 导出。sing-box 1.14.3 仍有已知的 ML-KEM REALITY 限制。不要为了让它握手而削弱服务器 REALITY 或修改 `minClientVer`。这次界面观察不改写 2026-11-23 对 sing-box 1.14.4 的 `reality verification failed` 记录。
4. 导出带上 `pinSHA256` 之后，v2rayN 导入了新的 URI 和新的二维码。「证书指纹 (SHA-256) 仅 Xray」已填上，「固定证书」显示已经设置证书。延迟测试大约 230 ms，不再是 -1。实际使用可用：选中这个 Hysteria2 节点时，一次 Cloudflare 测速完成。这些文件来自默认导出，没有用 `--hysteria2-ca` 改钉；当时 CLI 已经能探测到服务器上的叶子证书。
5. v2rayN 在已有证书钉时，可能自己打开「跳过证书验证」/ allowInsecure。这是客户端互操作行为。Xray 这条路径仍然使用 `pinnedPeerCertSha256`，并不靠跳过校验。RouteQuay 仍然不在分享链接里写 `insecure`。界面上的 Fingerprint 下拉是 uTLS Client Hello 预设，不是证书哈希。留空是预期。

**一次实际使用测速，不是基准。** 同一天，选中上述新的 Hysteria2 节点做了一次 Cloudflare 测速。出口在俄勒冈，使用 IPv6，大约下行 35 Mb/s、上行 63 Mb/s、延迟 253 ms。几分钟后，操作员已有的商业三网加速路径对洛杉矶的 Cloudflare 服务器、使用 IPv4，大约下行 39 Mb/s、上行 33 Mb/s、延迟 192 ms。两边的 ICE 丢包测量都超时。测试服务器和 IP 版本不同。下行接近；俄勒冈这条 Hysteria2 路径的上行更高，延迟也更高，与更远的出口相符。这不能写成 Hysteria2 或 UDP 总是更快。主机自身的出口路径，以及高延迟国际链路上的 Hysteria2/QUIC，都可能有贡献。

**REALITY `export --out`（`ee1a07a`）。** 同日复测时，当时的提交是 `ee1a07a`。对 REALITY 格式单独执行 `export --to`（`v2rayn`、`vless-qr`、`mihomo-provider`、`mihomo-profile`、`sing-box`），`--out` 指向一个已有的新目录，返回 `LOCAL_OR_REMOTE_OPERATION_FAILED`（退出码 4）。同几种格式导出到该节点的默认导出路径时成功，结果是 `unchanged`。当时的导入包因此使用 apply 已经写成的 REALITY 文件的字节副本；那些源文件没有被修改。它不推翻默认路径上的 REALITY 导出。后来在 `e609e41`，`hysteria2` 与 `hysteria2-qr` 的默认导出用 `--out` 写到新目录成功。不要把这两次写成同一次。

原因不在 SSH、防火墙或 Hysteria2。单次 REALITY `export` 把 `--out` 当成一个文件路径。目录已经存在时，写入前对这个目录调用了读文件。读目录抛出的是原始文件系统错误，不是 `AdoptionError`，CLI 因此把它包成 `LOCAL_OR_REMOTE_OPERATION_FAILED`（退出码 4）。默认路径使用规范文件名；内容相同，所以是 `unchanged`。Hysteria2、`pull` 和带 `--group` 的 `export` 已经把已有目录当成目录，在里面写规范文件名，所以那次 Hysteria2 的 `--out` 可以成功。路径还不存在时，旧代码会尝试在该路径创建文件；父目录也不存在时，正式错误是 `PRIVATE_STORAGE_UNAVAILABLE`，不是这次记录的代码。

修复：`--out` 已经是目录时，在该目录内写入这种格式的默认文件名，并先把目录收紧为仅当前用户可访问。命令仍然不会为了 `--out` 新建目录。路径还不存在时仍视为文件路径。写入目标如果不是普通文件，返回 `PRIVATE_PATH_UNSAFE`，不再把原始文件系统错误包成 `LOCAL_OR_REMOTE_OPERATION_FAILED`。本地夹具覆盖上述五种 REALITY 格式：默认路径可以是 `unchanged`，同时 `--out` 到新目录写出相同字节；再导出到该目录仍是 `unchanged`；默认路径文件不被改写。夹具通过不能代替下面的实机复测。

**实机复测（`2fa278a`）。** 2026-12-06（Asia/Shanghai），同一台 Windows 操作员机器对同一台当天 Hysteria2 记录里的测试主机，使用分支 `2fa278aa8df82648a60cf6d64ef3b8236d050b19`。操作员先建好目标目录，再把这个已有目录传给 `--out`。`v2rayn`、`vless-qr`、`mihomo-provider`、`mihomo-profile`、`sing-box` 各自第一次退出码 0，状态 `exported`；同字节再导出一次，退出码 0，状态 `unchanged`。`LOCAL_OR_REMOTE_OPERATION_FAILED`（退出码 4）没有再出现。`PRIVATE_ACL_UNAVAILABLE` 没有出现。默认路径上的 `v2rayn` 与 `sing-box` 退出码 0，状态 `unchanged`，这两份默认文件的哈希没有变化，`--out` 没有覆盖它们。另一次内容不同的探测返回 `OUTPUT_EXISTS`，退出码 2，`changed=false`，没有覆盖占位内容。这次只覆盖上述五种 REALITY 格式和这台 Windows 操作员机器。没有改测其他客户端或其他平台，也没有把 Hysteria2 的 `--out` 再测一遍。路径还不存在时的文件路径行为没有纳入这次实机。

**单格式 Hysteria2 `export --out` 对齐（PR #29 合并前）。** 对齐合并前，操作员机器上做了一次仅导出的实机复测，没有 `--apply`。已存在目录为 `exported`；尚不存在的路径写成文件，状态 `exported`；父目录不存在时为 `PRIVATE_STORAGE_UNAVAILABLE`；同字节再次导出为 `unchanged`。这次不另开客户端矩阵，也不把 2026-12-06 那次五种 REALITY 格式的已有目录复测改写成已经覆盖「路径还不存在」。这次对齐在 **v0.2.1**，不在 v0.2.0 Release 里。

## 2026-12-14 Windows 空白机模拟（Asia/Shanghai）

本节记录操作员用一台 Windows 11 虚拟机模拟真实用户在空白电脑上安装并使用 RouteQuay 的结果。虚拟机安装了 Node.js 和官方 RouteQuay 0.2.1。俄勒冈节点上已经有 Xray，所以这条虚拟机路径是接管已有节点，不是空机首装。本文不写广域网地址、局域网地址、网段、清单、UUID、密钥、指纹、分享链接载荷、SSH 错误里的主机地址，也不写操作员机器上的私有路径。SSH 别名略去。下文的本地监听是客户端自己的 HTTP 或 SOCKS 监听，不是 RouteQuay 的默认端口。

**2026-12-11，用户 `.ssh`。** 这台干净的 Windows 11 虚拟机当时已经有 OpenSSH 客户端（OpenSSH_for_Windows_9.5p2），但该用户配置文件下没有 `.ssh` 目录。虚拟机能够连接节点之前，操作员从已经配置好的主机，把 SSH 客户端配置、known_hosts 和所需私钥文件复制到这个用户的 `.ssh` 目录。这是连接节点的前提。这一观察发生在 2026-12-11，与 2026-12-14 的客户端检查分开。安装器不创建 `.ssh`。RouteQuay 不生成 SSH 密钥，也不写 SSH 配置。

**官方安装。** 虚拟机上的官方 RouteQuay 0.2.1 安装成功。官方数据根是干净的。PowerShell 执行策略是 Restricted，因此使用了 `npm.cmd` 和 `routequay.cmd`。

**接管俄勒冈节点。** 俄勒冈节点被接管进这台虚拟机的官方数据根。`status`、`pull`、`export` 和再次 `export` 与预期相符。再次 `export` 为 `unchanged`。

**2026-12-14 约 16:31（Asia/Shanghai）复核。** `status` 退出码 0，节点为 `managed`，SSH 已连接，服务 `active`，Xray 26.11.9，`diskMatchesRunning` 为 `true`。`pull` 退出码 0，结果为 `unchanged`，全部输出文件没有变化。原始 REALITY `mihomo-profile` 和原始双栈 profile 的哈希都没有变化。

**基于副本的实验室检查。** 同一次模拟里，更早在编辑过的副本上做的便携 Mihomo 检查是基于副本的实验室检查，包括给临时副本加上 mixed 端口的做法。那些检查不是下面的 FlClash 文件导入结果。这次真实用户路径是按文件导入原始导出的 YAML。

**2026-12-14 约 16:12（Asia/Shanghai），FlClash 0.9.5 便携版。** 以文件方式导入原始 REALITY `mihomo-profile`。隔离的 HTTP HEAD 和 SOCKS HEAD 发往 `https://www.gstatic.com/generate_204`，经过 FlClash 自己的本地 HTTP 监听和 SOCKS 监听。Windows curl 需要 `--ssl-no-revoke`。HTTP HEAD 约 1.57 秒返回最终 HTTP 204，SOCKS 约 1.29 秒返回最终 HTTP 204。

**原始双栈 profile。** FlClash 以文件方式导入原始双栈文件 `dual.tcp-reality+udp-hysteria2.mihomo-profile.yaml`。选中 VLESS/REALITY 时，约 16:18（Asia/Shanghai），HTTP 约 1.46 秒返回最终 HTTP 204，SOCKS 约 1.16 秒返回最终 HTTP 204。选中 Hysteria2 时，约 16:19（Asia/Shanghai），HTTP 约 0.49 秒返回最终 HTTP 204，SOCKS 约 0.48 秒返回最终 HTTP 204。

Hysteria2 这一选择的证据是操作员的手动切换、代理页上的勾选，以及上面两条最终 HTTP 204。请求列表里只出现截断后的 select 组名，没有叶子节点。这份列表既不能证明切换已经生效，也不能证明没有生效。不要把请求列表写成已经认出出站。

FlClash 桌面端扫码仍然是已知失败。文件导入 `mihomo-profile` 或 `mihomo-dual` 仍是[使用后自检](CHECKLIST.zh-CN.md)里的路径。

**东京的 Ubuntu 与 Debian。** 这两台没有在这台虚拟机上接管。SSH 超时，云防火墙也没有按当前出口配完整。记成未接管。这不是产品行为失败。完成俄勒冈这条空白机主路径不需要它们。Ubuntu 上的接管大体会重复这次俄勒冈接管和 REALITY 客户端成功。东京的 Debian 有两个客户端，以后单独核对 `CLIENT_SELECTION_REQUIRED` 是另一项，这次没有做。

校园出口会变化，静态的云防火墙放行可能不再对上当前出口。RouteQuay 不更新云防火墙规则。操作员追加新的来源网段，不要先删掉已有放行。本文不写具体地址或网段。

**这次没有做，留作以后的细节：** 虚拟机路径上的空机首装；`harden`、`add-client`、`inbound`、`hysteria2` 的 apply；更新与卸载；本机分组；在这台虚拟机上导入 v2rayN 或 sing-box；Debian 多客户端选择。不要把这些写成已经测过。

## 不能从当前结果推断的事项

- 不代表对所有 Linux 版本或云服务商提供兼容保证。
- 不代表已经验证长期稳定性、全部网络运营商或高负载吞吐。
- 不代表实验性的 Web 管理功能达到可发布质量。
- 本地模拟通过不等于远端实机测试重新执行。v0.1.0 不新增实机记录。2026-11-28 的 Debian `add-client --apply` 不覆盖官方安装路径或 Ubuntu；Ubuntu 也没有这次的 `add-client --apply`。2026-11-30 的 Debian `harden --apply` 结果是 `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`，不写成 `hardened`。沙箱重启窗口仍是尚未单独证明的解释。2026-12-07 的 Ubuntu 测试节点 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，SSH 与 `status` 仍正常；它不把 2026-11-30 的 Debian 结果改写成 `hardened`。本机分组没有真实 SSH 记录。普通 `ping` 不是出口自检的结论。文档里的本地端口写成 `端口`，不是官方默认。
- 2026-12-04 的 `inbound` 实机 SSH 只覆盖检出数据根上的 SNI 与握手目标计划、应用和恢复。它不覆盖官方安装路径、客户端握手、实机 `finish-inbound`、重启失败回滚或实机 TLS 预检失败。它也没有改监听端口，也不调用 `harden`。GitHub Actions 的 Linux check 不能代替这次 SSH。
- 2026-12-05 的 `inbound --apply --port` 把已接管的 Debian 13 与 Ubuntu 24.04 测试节点上标签 `vpncp-reality` 的监听端口从 8443 改到 8444，并留在 8444。8444 不是空机 `setup --port` 的默认值，默认仍是 8443。这次不覆盖官方安装路径，也不覆盖重启失败回滚，也不重测 SNI 或握手目标。`inbound` 没有改云安全组或主机防火墙。Debian 上另一次授权的 `harden --apply` 只追加了这次新端口的主机防火墙放行，退出码 0，状态 `hardened`，没有删除已有的 8443 主机防火墙放行，云安全组不变。2026-11-30 那次 Debian `harden --apply` 仍是 `partial`，不要把两次写成同一次。Ubuntu 的 `harden --apply` 在这次记录里没有执行。本地夹具不能代替这次实机，这次实机也不能代替尚未发生的重启失败回滚。
- 2026-12-06 的 Hysteria2 记录只覆盖一台新的空测试机、一次隔离自检和一次测速。它不证明所有线路、所有客户端版本或长期稳定。图形界面延迟成功只是旁证；-1 / 「跳过测试」和列表里出现节点都不是连通证明。FlClash 后来的 Hysteria2 延迟超时记成间歇 UDP/QUIC 不稳定，不记成证书钉失败，也不记成这条链路已经不可用。一次测速不是基准，也不证明 Hysteria2 或 UDP 总是更快。本仓库的云环境没有做这次 SSH、QUIC 或客户端导入。同日在 `ee1a07a` 上，REALITY 五种格式的 `export --out` 到已有新目录返回 `LOCAL_OR_REMOTE_OPERATION_FAILED`（退出码 4），默认路径导出是 `unchanged`。导入包用的是 apply 已写文件的字节副本，源文件未改。原因是单次导出把该目录当成文件去读。本地夹具已覆盖修复。同日稍后，同一台 Windows 操作员机器对同一台测试主机，用 `2fa278aa8df82648a60cf6d64ef3b8236d050b19` 复测：先建好目录再作为 `--out`。五种 REALITY 格式首次退出码 0、`exported`，同字节再次导出退出码 0、`unchanged`。`LOCAL_OR_REMOTE_OPERATION_FAILED` 没有再出现，`PRIVATE_ACL_UNAVAILABLE` 也没有出现。默认路径的 `v2rayn` 与 `sing-box` 仍是退出码 0、`unchanged`，哈希未变。内容不同的探测是 `OUTPUT_EXISTS`，退出码 2，`changed=false`。这次实机不覆盖其他客户端、其他平台，也不把 Hysteria2 的 `--out` 再测一遍。这句话只描述 2026-12-06 的这次复测。PR #29 合并前另有一次仅导出的单格式 Hysteria2 `--out` 对齐复测，见上文。这不推翻默认路径的 REALITY 导出，也不推翻 `e609e41` 上 `hysteria2` 与 `hysteria2-qr` 写到新目录的成功。默认 `mihomo-dual` 在探测修复后由夹具覆盖；FlClash 导入过带叶子钉的 YAML。修复之后没有再单独实机导入一份全新的默认 `mihomo-dual`。这句话停在 2026-12-06；2026-12-14 导入的是原始导出文件，见上文。
- 已知范围，这次不另开工作：SSH 监听不止一个端口时，`harden` 可以返回 `HARDEN_SSH_PORT_MISMATCH`。仍然没有官方的 Hysteria2 sing-box 导出。Hysteria2 URI 仍保留非官方的 `alpn=h3`，供已经读取该参数的客户端使用；证书钉是官方的 `pinSHA256`。
- 2026-11-21 仍未把官方文件的隔离 HTTPS 写成新的状态码与出口矩阵，也不覆盖全部 Mihomo 与 Xray 版本组合。FlClash 0.9.4 对官方 `mihomo-profile` 的文件导入以 2026-11-23 复测为准。
- sing-box JSON 通过 `sing-box check -c` 只说明 1.14.4 能加载该文件。2026-11-23 复测中，官方导出 JSON 对 Xray 26.11.9 的 REALITY 握手失败，错误为 `reality verification failed`。官方 sing-box 1.14.4 会从 REALITY ClientHello 去掉 `X25519MLKEM768`。同一路径上，Mihomo 1.19.33 使用官方字段 `reality-opts.support-x25519mlkem768: true` 时成功。这不构成削弱服务器 REALITY、修改 `minClientVer` 或添加非官方 sing-box JSON 字段的依据。
- 2026-12-14 的 Windows 空白机模拟只覆盖官方 RouteQuay 0.2.1 在干净官方数据根上的安装，把已有 Xray 的俄勒冈节点接管进该数据根之后的 `status`、`pull`、`export` 与再次 `export`，以及 FlClash 0.9.5 便携版对原始导出文件的文件导入和隔离 HEAD。它不覆盖虚拟机路径上的空机首装，也不覆盖 `harden`、`add-client`、`inbound`、`hysteria2` 的 apply，更新、卸载、本机分组，或在这台虚拟机上导入 v2rayN 或 sing-box。东京的 Ubuntu 与 Debian 没有接管，不能写成产品失败，也不能写成已经核对 `CLIENT_SELECTION_REQUIRED`。校园出口变化使静态云防火墙放行可能不再匹配；RouteQuay 不更新这些规则，操作员追加来源网段，不要先删除已有放行。编辑过的副本上的便携 Mihomo 检查不能写成这次 FlClash 文件导入。请求列表里的截断 select 组名不能写成已经认出 Hysteria2 出站。2026-12-11 的用户 `.ssh` 观察是连接前提：该用户配置文件没有 `.ssh`，操作员在连接前复制了 SSH 客户端配置、known_hosts 和所需私钥。它与 2026-12-14 的客户端检查分开。安装器不创建 `.ssh`。RouteQuay 不生成 SSH 密钥，也不写 SSH 配置。

## 本机配置迁移

该命令已合入 `main`，尚未进入已发布的 v0.2.1 运行包。归档含本地机密，按私有备份保管；进行中的 journal、安装 journal、锁和临时文件不进入归档。`routequay migrate pack`、`migrate inspect` 和 `migrate import` 由合成夹具覆盖。夹具使用临时目录，不连接 SSH，不读取仓库里的 `local/private`，也不写入真实用户主目录。POSIX 上，归档、导入后的私有文件是 0600，新建的私有目录是 0700。这项断言只在执行它的系统上成立。Windows ACL 仍走既有的私有文件保护。只在 Linux 上跑完自动测试时，不能把那次自动测试写成已经执行 Windows ACL。2026-12-15 的 Windows 合成复测另行记录了归档、导入后的操作员配置、导入的合成密钥和导入后的节点状态的 ACL，见下文。

默认打包不读取 SSH 客户端目录。点名 `--include-ssh` 与 `--ssh-file` 之后，检查输出不含私钥正文、UUID 或分享链接载荷。未再次给出 `--include-ssh` 的导入不写这些文件，也不改路径。给出之后，文件按基本名写入测试里的 `.ssh` 目录。操作员配置里的 `identityFile`、`ssh.configPath`、`knownHostsPath`，以及导入的 SSH 配置中 `IdentityFile`、`UserKnownHostsFile`、`CertificateFile` 的取值，只有基本名与已导入文件相同才会改到本次写入的文件。其它内容，包括 `Include`，保持原样。基本名没有被导入的路径保持不变。JSON 不包含这些路径的旧绝对位置，也不包含文件正文。

来源里的符号链接会使打包返回 `PRIVATE_PATH_UNSAFE`，并且不写归档。这项断言只在当前进程能够创建符号链接时执行。创建失败且错误是 `EPERM` 或 `EACCES` 时，测试继续检查空数据根和缺少节点状态的拒绝，不把符号链接拒绝记成已经在该进程上执行。能创建符号链接的平台仍执行这项拒绝。

`--plan` 不写目标。非交互且没有 `--apply` 时，CLI 返回 `MIGRATE_APPROVAL_REQUIRED`（退出码 2）。内容冲突且没有 `--replace` 时，退出码 3，代码 `MIGRATE_REPLACE_REQUIRED`，目标字节保持不变。安装器脚本不调用 `migrate`。

2026-12-15 在同一台 Windows 主机的隔离目录里导入了真实节点状态，并在之后做了只读 `status`。同日稍后，把这份真实归档搬到 Windows 11 虚拟机，导入到新建的隔离目录，并在之后做了只读 `status`，见下文。2026-12-11 的空白机记录仍然是：安装器不创建 `.ssh`，RouteQuay 不生成 SSH 密钥，也不在未使用上述显式参数时写 SSH 客户端文件。

**2026-12-14 Windows 合成检查，提交 `819ec0a`。** 使用隔离的临时用户配置和夹具。没有使用活动节点，没有使用真实密钥，没有触碰官方安装，也没有触碰真实用户数据根。`pack`、`inspect`、`--plan`、非交互且不带 `--apply` 的导入，以及带 `--include-ssh` 的 apply，行为与当时的文档一致。`--plan` 不写文件。不带 `--apply` 的导入退出码 2，代码 `MIGRATE_APPROVAL_REQUIRED`。随后对已有不同节点状态字节的 `--apply` 退出码 3，代码 `MIGRATE_REPLACE_REQUIRED`，已改过的本地字节保持原样。归档、导入后的操作员配置、导入后的节点状态和导入的 SSH 夹具，其 Windows ACL 只给当前用户。那次导入把 SSH 夹具按基本名写进了目标配置的 `.ssh`，操作员配置里的绝对路径仍指向来源配置，SSH 配置正文也没有改写。`819ec0a` 在路径改写之前。后来的 Windows 路径改写复测是下面的 2026-12-15 记录，不要把 `819ec0a` 写成已经复核过改写后的路径。

同一提交上的 Windows `npm run check` 停在单元测试。五个更早的测试在 `symlinkSync` 得到 `EPERM`，因为该 Windows 账户不能创建符号链接。当时的迁移符号链接测试也在创建夹具时得到同一个 `EPERM`，还没有执行到拒绝断言。两项 Hysteria2 测试因为 OpenSSL 找不到 `openssl.cnf` 失败。迁移 CLI 测试 10 项里通过 9 项。这些失败不是 Linux CI 的结果。这次没有把真实检出目录的机密打进包，也没有在导入之后对节点做 SSH 连接。

**2026-12-15（Asia/Shanghai）Windows 路径改写复测，提交 `1e98370`。** 在 Windows 主机上用直接安装的 Node.js v22.19.0 运行。只用隔离的合成用户配置和夹具。没有打包真实检出目录的机密，没有触碰官方安装，也没有触碰真实用户数据根。没有连接节点，也没有在导入之后做 SSH 连接。

- `pack` 退出码 0，状态 `packed`，SSH 客户端文件已包含，`rawSecretValuesEmitted` 为 `false`，`remoteContact` 为 `false`。
- `inspect` 退出码 0，状态 `inspected`。
- 带 `--include-ssh` 的 `--plan` 退出码 0，状态 `planned`，`sshReferencesRewritten` 为 3。没有写入目标操作员配置，也没有写入目标 `.ssh`。
- `--json` 且不带 `--apply` 的导入退出码 2，代码 `MIGRATE_APPROVAL_REQUIRED`，没有写入。
- `--apply` 且不带 `--include-ssh` 的导入退出码 0，状态 `imported`，SSH 已跳过，`sshReferencesRewritten` 为 0。操作员配置里的路径保持不变，SSH 文件没有写入。
- `--apply --include-ssh` 的导入退出码 0，状态 `imported`，SSH 已导入，`sshReferencesRewritten` 为 3。导入后的 `identityFile` 和 `ssh.configPath` 指向目标 `.ssh`。没有打进包的 known_hosts 路径仍是来源绝对路径。目标密钥和目标 SSH 配置都已存在。导入后的 SSH 配置里，`IdentityFile` 指向目标密钥，不再包含来源密钥路径。`rawSecretValuesEmitted` 为 `false`，`remoteContact` 为 `false`。命令输出不含合成来源配置的名称。
- 再次以相同参数导入，退出码 0，状态 `unchanged`。
- 在本地改过目标节点状态之后，`--apply --include-ssh` 的导入退出码 3，代码 `MIGRATE_REPLACE_REQUIRED`，已改过的本地字节保持原样。
- 归档、导入后的操作员配置、导入的合成密钥和导入后的节点状态，其 Windows ACL 只给当前用户，权限是完全控制。

这次复测不代替把真实检出目录迁到一台空白 Windows 电脑，也不代替导入之后对节点的 SSH 连接。上面的 Linux 自动测试仍然没有执行 Windows ACL。

**2026-12-15（Asia/Shanghai）Windows 真实状态验证。** 在同一台 Windows 主机的隔离目录中，用 PR #30 的代码打包了检出目录里的三个节点状态，以及正式用户目录里的操作员配置，并带上指定的 SSH 文件：SSH 配置、`known_hosts` 和这些节点用到的密钥。没有写入正式数据根，也没有改官方安装。当时的官方安装仍是 0.2.0。

- `pack` 退出码 0，状态 `packed`，包含操作员配置和 SSH 客户端文件，`remoteContact` 为 `false`，`rawSecretValuesEmitted` 为 `false`。三个节点各自还有一份进行中的安装记录，按设计没有打进归档。
- `inspect` 退出码 0。
- 带 `--include-ssh` 的 `--plan` 退出码 0，状态 `planned`，`sshReferencesRewritten` 为 4，没有写入。
- `--json` 且不带 `--apply` 的导入退出码 2，代码 `MIGRATE_APPROVAL_REQUIRED`，没有写入。
- `--apply --include-ssh` 导入到隔离目录，退出码 0，状态 `imported`。37 个节点文件与源文件一致。导入的密钥和 `known_hosts` 与源文件一致。导入后的 SSH 配置与源文件不同，因为 RouteQuay 相关的 `IdentityFile` 已改到目标 `.ssh`；未打包密钥的路径仍是 `~`。
- 打包读到的操作员配置是正式用户目录里的模板，里面只有示例节点。三个真实节点来自节点状态，不是这份操作员配置。
- 源节点状态、源 SSH 文件和正式用户数据根没有被改动。正式数据根仍然只有 `config.json`。
- 从导入后的状态对三台现有节点做只读 `status`，退出码 0，均为 `managed`，服务 `active`，本地状态没有变化。默认这次连接时，这台 Windows 的 OpenSSH 仍读取当前账户原来的 SSH 配置，所以这一步不能单独证明用的是导入的 SSH 文件。
- 随后用一份把 `ssh.configPath` 指到导入后 SSH 配置的操作员配置再查这三台，结果仍是 `managed`，服务 `active`。
- 再次导入退出码 0，状态 `unchanged`，文件没有变化。

这次验证是在同一台 Windows 主机的隔离目录完成的，不是搬到另一台 Windows。

**2026-12-15（Asia/Shanghai）Windows 11 虚拟机真实状态导入。** 把同一份真实归档拖到 Windows 11 虚拟机，使用当前 `main` 的源码导入。导入目标是该虚拟机上新建的隔离目录，并同时导入归档里的 SSH 客户端文件。这台虚拟机此前已经安装过 RouteQuay，并且已有用户 `.ssh`。命令把数据根和用户目录都指向这个新建的隔离目录。

- `inspect` 退出码 0，状态 `inspected`，包含操作员配置和 SSH 客户端文件，三个节点都在归档里，没有冲突。`remoteContact` 为 `false`，`rawSecretValuesEmitted` 为 `false`。
- 带 `--include-ssh` 的 `--plan` 退出码 0，状态 `planned`，`sshReferencesRewritten` 为 4，各项动作为 `create`，没有冲突。
- `--apply --include-ssh` 导入到隔离目录，退出码 0，状态 `imported`，`changed` 为 `true`，SSH 客户端文件已导入，`sshReferencesRewritten` 为 4。
- 从导入后的状态对三台现有节点做只读 `status`，退出码 0，均为 `managed`，SSH 已连接，服务 `active`，本地状态没有变化。默认这次连接不能单独证明用的是导入的 SSH 文件，因为这台虚拟机原来已有 `.ssh`，Windows 的 OpenSSH 仍可能读取当前账户原来的 SSH 配置。
- 隔离目录里已有导入的 SSH 配置、`known_hosts` 和密钥。导入后的 SSH 配置是 1727 字节，归档里原来是 1516 字节，符合导入时改写了路径。`known_hosts` 仍是 14089 字节。
- 随后用一份把 `ssh.configPath` 指到导入后 SSH 配置的操作员配置再查这三台，退出码 0，结果仍是 `managed`，服务 `active`。RouteQuay 会把 `ssh.configPath` 通过 `ssh -F` 交给 OpenSSH。

这次导入发生在另一台 Windows 上的新建隔离目录。虚拟机本身此前不是空白系统。

## Windows 安装器

`npm run test:installer` 在临时目录检查精简运行包的安装、当前用户 PATH 垫片解析、更新和卸载。更新与卸载不得改动单独的用户数据目录。发布用的压缩包是 `npm run pack:runtime` 写出的 `dist/routequay-runtime-win.zip`。这些测试检查的是仓库里的安装逻辑，不是从 GitHub Release 下载后再装一次。测试不连接 SSH，不写注册表，也不安装 Node.js。PowerShell 入口由同一套 Node 安装逻辑执行；脚本本身在 Linux 检查里只做文本约束（确认后才改当前用户 PATH、不改系统级 PATH、不删除用户配置）。Windows ACL 仍由既有的私有路径助手负责，本项测试不把它记成已经在 Windows 上执行。2026-11-24 的 Windows 操作员核对另记正式更新命令在未加 `-ConfirmPath`、且当前用户 PATH 已含程序目录时输出 `pathUpdated` 为 `false`，并保留用户配置。那次核对不是本项 Linux 安装器测试。2026-12-14 的 Windows 11 虚拟机另行完成了官方 RouteQuay 0.2.1 安装，见上文「2026-12-14 Windows 空白机模拟」。那次也不是本项 Linux 安装器测试，并且没有在该虚拟机上执行更新或卸载。

`npm ci` 在 Windows 上不能直接 `spawn` / `spawnSync` 一个 `.cmd` 或 `.bat`。Node.js 在没有 `shell` 时会返回 `EINVAL`；Volta 这类 `npm.cmd` 会走到这条路径。安装器改为通过 `cmd.exe /d /s /c` 运行 `npm.cmd` 和固定的 `ci` 参数。失败结果除 `NPM_CI_FAILED` 外还带删减后的 `reason`。测试断言这条调用形状，并用临时目录里的假 `npm` 走一遍不带 `--skip-npm` 的安装。Linux 检查不执行 PowerShell，也不执行真实 `.cmd`，也不碰真实用户配置目录。

## 测试安全

不得使用真实 SSH 密钥和客户端凭据作为 CI fixtures。使用测试用合成节点、临时路径和 mock transport。远端 `setup`、服务重启和云资源清理必须获得单独授权。

## 本独立候选验证（2026-11-17）

在本候选目录实际运行 npm run check：类型检查通过，核心/导出器10项、安全5项、SSH信任边界2项、接管/安装/endpoint/export回归36项全部通过，无失败或跳过，CLI help及无网络参数拒绝smoke通过。原开发仓库的113项广泛应用测试未复制，避免引入Web/Server耦合，不能混用数量。

受测环境为Windows、Node.js22.19.0、npm10.9.3；测试使用合成凭据，不连接SSH。新增check:candidate使用显式文件白名单与非示例地址/非fixture UUID/凭据模式/路径/相对链接检查；它减少发布快照混入私有文件的风险，不替代人工复核。

### 独立干净安装复测

仅将41个候选文件复制到不含node_modules和私有状态的新目录，实际执行 npm ci --ignore-scripts --no-audit --no-fund 和 npm run check，结果相同：10+5+2+36=53项通过，0失败/跳过；CLI smoke和候选文件扫描通过。主候选目录npm ci、npm run build及Windows vpncp.cmd --help退出0。这里不是Git克隆（尚未允许首次commit），而是只含明确文件集合的干净源码复制验证；未重新连接实机。
