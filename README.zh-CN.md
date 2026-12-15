<h1 align="center">🧭 RouteQuay</h1>

<p align="center">简化基础设施操作，让连接与管理更加清晰。</p>

<p align="center">🌐 <a href="README.md">English</a> · <strong>简体中文</strong></p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/TypeScript-5.9.3%20dev-3178c6?style=flat-square&amp;labelColor=555555&amp;logo=typescript&amp;logoColor=white" alt="TypeScript 5.9.3 开发依赖"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.19.0-3e7535?style=flat-square&amp;labelColor=555555" alt="package engines 声明的 Node.js 最低版本 22.19.0"></a>
  <a href="https://github.com/forgottenlab/RouteQuay/actions/workflows/linux-check.yml"><img src="https://img.shields.io/github/actions/workflow/status/forgottenlab/RouteQuay/linux-check.yml?branch=main&amp;style=flat-square&amp;label=Linux%20check" alt="Linux check 工作流状态"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-456e91?style=flat-square&amp;labelColor=555555" alt="MIT 许可证"></a>
</p>

**当前状态：** 当前官方版本是 0.2.1。首个公开版本是 0.1.0。Windows 安装使用 GitHub Release 标签 `v0.2.1` 的精简运行包 `routequay-runtime-win.zip`。已经合入 `main` 的命令，不一定已经进入这份已发布的运行包；已发布安装以标签资产为准，不以任意检出为准。这不是 1.0；实机范围仍以[测试说明](docs/TESTING.zh-CN.md)里已经记录的有限结果为准。

RouteQuay 是轻量、快捷、安全的网络接入与服务器管理工具，以简洁部署、本地优先、默认安全和明确可控为理念。**首次发布重点是 Xray CLI**，而不是完整的 VPN、内网组网平台或 Web 管理面板。

## ✨ 为什么做 RouteQuay？

市面上已有功能成熟的网络工具和 Xray 管理项目。RouteQuay 不以功能数量为竞争目标，也不试图替代它们，而是专注于一件更小的事：通过 SSH 安全地部署或接管 Xray，检查状态，并导出可以使用的客户端配置。

**项目原则：** 真实问题优先 · 先解释再执行 · 默认更安全 · 本地优先 · 先测试再发布。

## 🚀 当前 CLI 能力

| 能力 | 状态 |
|---|---|
| 在已测试的 Linux 环境中首次安装 Xray | 已完成实机验证 |
| 接管现有 Xray 而不直接替换已有配置 | 已完成实机验证 |
| 部署只读计划与节点状态查看 | 已实现并测试 |
| 导出 v2rayN 可使用的 VLESS/REALITY 节点 | 已完成端到端验证 |
| 导出本地 VLESS 二维码 PNG（`vless-qr`） | 离线单元测试已覆盖；2026-11-21 在两台已记录节点上，v2rayN 图形界面导入官方 PNG 成功。2026-11-23：Shadowrocket 导入了与 v2rayN 粘贴相同的剪贴板 `vless://` URI，并扫码导入离线 VLESS 二维码。只记录导入，没有流量或出口结果 |
| 导出 Mihomo YAML（`mihomo-provider` 或 `mihomo-profile`） | 2026-11-21：Ubuntu 24.04 与 Debian 13、Xray 26.11.9 上，Mihomo 1.19.33 需要未加引号的 `support-x25519mlkem768: true`。2026-11-23：FlClash 0.9.4 以文件导入直接导入官方 `mihomo-profile`，两台验收节点的延迟测试成功。请导入官方导出，不要使用编辑过的测试副本。不覆盖全部版本组合 |
| 导出本地 sing-box JSON（`sing-box`） | 2026-11-23：官方导出 JSON 通过 sing-box 1.14.4 的 `sing-box check -c`。对 Xray 26.11.9 的 REALITY 握手失败（`reality verification failed`）。官方 1.14.4 会从 REALITY ClientHello 去掉 `X25519MLKEM768`。同一路径上 Mihomo 1.19.33 使用官方字段 `reality-opts.support-x25519mlkem768: true` 时成功。不要削弱服务器 REALITY、修改 `minClientVer` 或添加非官方字段 |
| 为一个人或一台设备追加客户端（`add-client`） | 本地测试会在已接管的入站上追加一个客户端 UUID，保留已有客户端和共用的 REALITY 参数，并为这个客户端写下五种文件。不修改 `minClientVer`。终端只打印路径。2026-11-28（Asia/Shanghai，13:18–13:19）：检出目录中的 CLI 在一台 Debian 测试节点上执行 `add-client --apply`，退出码 0，结果为 `client-added`，列出两个客户端 ref，本地文件已写入，遗留 journal 已清除。当天更新了官方安装，但没有用官方路径重测 `add-client`。Ubuntu 没有执行 |
| 修改已接管首装入站的 SNI、握手目标或监听端口（`inbound`） | 只作用于标签 `vpncp-reality`。SNI 路径只改恰好一个 `serverNames`，以及已经存在的 `target` 或 `dest`，不改监听端口。`--port` 是另一次调用，只改监听端口，不能与 `--server-name` 或 `--reality-target` 同时使用，校验与空机 `setup --port` 相同。密钥、shortId、flow、客户端标识和 `minClientVer` 不变。不调用 `harden`，也不删除云安全组或主机防火墙规则。2026-12-04（Asia/Shanghai）：操作员助手在单独的沙箱工作区运行本 PR 的 CLI `61187b0`，`--data-dir` 指向已有检出节点状态，不是官方安装路径。真实 SSH 到达已接管的 Debian 13（x86_64，systemd/apt，2 个客户端）和 Ubuntu 24.04 LTS（1 个客户端）：Xray 26.11.9，`managed`，服务 `active`，`diskMatchesRunning=true`，`inbound-1`，写入键 `target`，当时身份 `www.cloudflare.com` / `www.cloudflare.com:443`。相同身份的 `--plan` 退出码 0，`unchanged` / `action=unchanged`，`realityCheck=not-required`，`autoPull=false`，`changesFirewall=false`。计划改为 `www.microsoft.com:443` 时退出码 0，`planned` / `update-inbound`，`autoPull=true`。授权先应用到 Microsoft，再恢复到 Cloudflare：两台都是退出码 0，`inbound-updated`，`changed=true`，服务 `active`。自动带回为每个客户端写出五种格式（Ubuntu 5 个文件，Debian 10 个）。没有遗留入站变更 journal。随后 `status` 仍是 `managed` / `active`。没有客户端握手。实机没有执行 `finish-inbound`、重启失败回滚或失败的 TLS 预检。这次实机没有改监听端口。2026-12-05（Asia/Shanghai），`routequay inbound --apply --port` 在已接管的 Debian 13 与 Ubuntu 24.04 测试节点上把监听端口从 8443 改到 8444，并留在 8444。8444 只是这次核实过的监听端口，空机 `setup --port` 的默认仍是 8443。`--port` 没有与 SNI 或握手目标同时使用。SNI 与握手目标保持 `www.cloudflare.com` / `www.cloudflare.com:443`。自动带回了该入站上的客户端（Debian 2，Ubuntu 1），终端只打印路径。操作员先在云安全组追加 8444，没有删除已有的 8443 放行。`inbound` 不改云安全组或主机防火墙。Ubuntu 应用后，隔离客户端用新导出完成文档中的出口自检，对 `https://www.gstatic.com/generate_204` 经 HTTP 和 SOCKS 都返回 HTTP 204。Debian 应用后新端口尚未可达；另一次授权的 `harden --apply` 只追加 8444（nftables，没有删除已有的 8443 主机防火墙放行，云安全组不变），退出码 0，状态 `hardened`，随后同一自检经 HTTP 和 SOCKS 都返回 HTTP 204。官方安装路径和实机重启失败回滚没有做。这次记录不重测 SNI 或握手目标。见[测试说明](docs/TESTING.zh-CN.md) |
| 本机客户端分组 | 操作员自己起名，把已签发客户端归到本机分组。成员是 `inbound-N-client-N`。`status` 列出分组；`export` / `pull` 可按分组写出每个成员各自的现行文件。不上传，不限制流量或到期，不启停，不删除远程客户端。没有在真实 SSH 主机上执行 |
| 把客户端文件带回本机（`pull`） | 成功的首次安装，以及本地状态有变化的接管，会自动写到当前数据根；之后也可以再执行 `pull`。五种现行文件是 VLESS URI、二维码 PNG、Mihomo provider、Mihomo profile 和 sing-box JSON。终端只打印路径。带安装标记的安装与未标记的检出使用不同数据根，不会自动迁移。不提供订阅 URL |
| 搬移本机操作员状态（`migrate`） | `migrate pack` 把这条命令正在读取的操作员配置，以及当前数据根里允许的文件，写成私有 `.tar.gz`。`migrate inspect` 列出路径、字节数和种类。`migrate import --apply` 写入当前数据根。已有内容不同的文件，包括节点状态，在给出 `--replace` 之前保持不变。安装、更新和卸载不会迁移。该命令已合入 `main`，尚未进入已发布的 v0.2.1 运行包；使用需要源码检出，或从对应提交构建的候选运行包。归档含本地机密，按私有备份保管，不要放到公开位置；进行中的 journal 不进入归档。默认归档不包含 SSH 客户端文件；需要同时给出 `--include-ssh` 和 `--ssh-file`，导入时也要再次给出 `--include-ssh`。这次导入会把基本名相符的路径改到本次写入的文件；没有导入这些文件时不改路径。这条命令不连接节点，也不打印机密正文。仓库检查是合成夹具。2026-12-15 在同一台 Windows 主机的隔离目录里，用真实检出目录的节点状态做过打包和导入，导入后的只读 `status` 连上了三台现有节点。同日稍后，把这份真实归档搬到 Windows 11 虚拟机，导入到该虚拟机上新建的隔离目录。导入后的只读 `status` 连上了三台现有节点；指定使用导入的 SSH 配置后，三台仍为 managed。这台虚拟机此前已经安装过 RouteQuay。导入目标是新建的隔离目录 |
| 显式更新公网地址并保留 SSH 主机身份 | 已实现并测试 |
| SSH 身份保护、事务恢复和本地状态保护 | 已实现，存在明确使用边界 |
| 主机加固（`harden`） | 显式 `--plan` / `--apply`。来源限制的主机防火墙（nftables；仅当 ufw 或 firewalld 已是活动防火墙时改用它）、SSH 仅密钥，以及 Xray systemd 沙箱。操作员网段只追加。云安全组不修改。`setup` 不调用这条命令。2026-11-30：检出目录中的 CLI 在一台 Debian 测试节点上执行一次 `harden --apply`，退出码 3，`partial` / `HARDEN_XRAY_PORT_NOT_LISTENING`。随后 `status` 与 `harden --plan` 通过。2026-12-07（Asia/Shanghai）Ubuntu 测试节点上一次授权的 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，随后 SSH 与 `status` 仍正常。这不改写上面的 Debian `partial`。更早的超时来自操作机上仍开着的 TUN 与系统代理，不能据此断定 `harden` 失败；临时关闭后，两台测试节点的隔离 HTTP 与 SOCKS 自检都返回 HTTP 204。见[使用后自检](docs/CHECKLIST.zh-CN.md) |
| 可选 Hysteria2（`setup --stack`、`hysteria2`） | 默认仍是 VLESS/REALITY。显式 `reality+hysteria2` 或 `hysteria2` 才在同一个 Xray 26.11.9 进程里增加 UDP/Hysteria2。证书和域名由操作员提供，不申请 ACME。导出是本地文件，终端只打印路径。`harden` 只追加 UDP 放行。`export --to hysteria2`、`hysteria2-qr`、`mihomo-dual` 可再次导出；内容相同则保留，内容不同返回 `OUTPUT_EXISTS`。Mihomo YAML 用 `fingerprint`，URI 和二维码用官方查询参数 `pinSHA256`，都是同一张叶子证书的 SHA-256，并且不设置 `insecure`、不把 `skip-cert-verify` 改成 true。拿不到指纹时这三种导出都是 `HYSTERIA2_CERT_UNAVAILABLE`。没有该字段的旧文件再导出时返回 `OUTPUT_EXISTS`，不覆盖；替换用 `pull` 或新的 `--out`。2026-12-06（Asia/Shanghai），一台新的空测试机完成隔离出口自检：REALITY，以及在同一 Xray 进程上显式追加之后的 Hysteria2/QUIC，经 HTTP 和 SOCKS 都返回最终 HTTP 204。Hysteria2 自检使用本机私有 CA，并且没有跳过证书校验。这次自检才是可用性证据。图形界面延迟只在成功时作为旁证。延迟为 -1 或「跳过测试」不是证明，节点出现在列表里也不是连通证明。FlClash 以文件导入了带探测叶子 `fingerprint` 且 `skip-cert-verify` 为 false 的双栈 YAML，没有安装 Windows 根证书。一次试验里 VLESS 和 Hysteria2 的延迟都在 200 毫秒中段；后来一次 Hysteria2 延迟超时，记成间歇的 UDP/QUIC 不稳定，不是证书钉失败。REALITY 的 VLESS 文本和二维码导入 v2rayN 后延迟测试成功。FlClash 导入 REALITY 的 `mihomo-profile` 后 VLESS 延迟测试成功。官方 sing-box JSON 出现在 sing-box 1.14.3 图形界面里，没有延迟或连通证据。仍然没有官方的 Hysteria2 sing-box 导出，ML-KEM REALITY 限制不变，不要削弱服务器。没有 `pinSHA256` 的 Hysteria2 URI/二维码导入 v2rayN 后，指纹栏为空，延迟为 -1，并出现 `x509: certificate signed by unknown authority`。带上 `pinSHA256` 之后，v2rayN 导入了默认导出（没有 `--hysteria2-ca`）的新 URI 和新二维码。指纹栏已填，延迟大约 230 ms，选中该节点时一次 Cloudflare 测速完成。v2rayN 在已有证书钉时可能自己打开跳过证书验证；Xray 这条路径仍然使用 `pinnedPeerCertSha256`。Fingerprint 下拉是 uTLS 预设，留空是预期。FlClash 桌面扫码在解析 URL 之前以 `MissingPluginException` 失败，请用 YAML 文件。把 `mihomo-provider` 当成整份 FlClash 配置时可以没有代理选项，请用 `mihomo-profile` 或 `mihomo-dual`。同日一次测速不是基准：俄勒冈出口、IPv6，大约下行 35 Mb/s、上行 63 Mb/s、延迟 253 ms；几分钟后，商业路径对洛杉矶 Cloudflare 服务器、IPv4，大约下行 39 Mb/s、上行 33 Mb/s、延迟 192 ms。两边的 ICE 丢包测量都超时。下行接近，俄勒冈这条 Hysteria2 路径的上行更高，延迟也更高，与更远的出口相符。这不能写成 Hysteria2 或 UDP 总是更快。主机出口路径和高延迟国际链路上的 Hysteria2/QUIC 都可能有贡献。见[测试说明](docs/TESTING.zh-CN.md) |
| Web 可视化管理及更广泛的网络功能 | 实验阶段，**不属于首发稳定范围** |

**已测试系统：** Ubuntu 24.04 LTS、Debian 13。已归档的实机验证使用 Xray v26.11.9。上述事实**不代表**支持所有 Linux 发行版、云平台、协议或客户端。

正式命令是 `routequay`。`vpncp` 仍是同一程序的兼容入口。源码文件名可以继续沿用早期名称。

## 可选的本机助手（Path B）

Path A 是 `routequay` 命令。安装、状态、导出、`pull`、`add-client` 和本机分组都不需要助手。

Path B 是仓库里的可选技能，文件是 `.agents/skills/routequay/SKILL.md`。CLI 不读取它。操作员在本机使用会加载 `.agents/skills/` 的助手打开本仓库，或把该目录复制到本机的用户技能目录时，助手才会看到它。未加载时，Path A 照常使用。助手只能运行已经存在的 `routequay` 命令，并且只汇报路径、节点 id、`inbound-N-client-N`、分组名和状态或错误码。不要把这个技能安装、复制或运行到 Xray 主机上。

主机防火墙是显式的 `routequay harden` 命令。技能只运行这条命令，不另造路径，也不创建、修改或删除云安全组。Windows 精简运行包不包含这个技能。不要把这个技能安装到 Xray 主机上。

## 📦 安装与环境要求

需要已经安装的 Node.js 22.19.0 或更新版本及 npm。安装器不会安装 Node.js。

当前官方版本 0.2.1 的 Windows 安装包是 GitHub Release 标签 `v0.2.1` 上的 `routequay-runtime-win.zip`。首个公开版本仍是标签 `v0.1.0`。解压当前这份压缩包后，在该目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Yes -ConfirmPath
```

PowerShell 脚本在压缩包内的 `scripts/install.ps1`，需要和包内其他文件一起使用。`-ConfirmPath` 确认修改当前用户 PATH；省略时会先询问，非交互且未确认则不改 PATH。`-InstallDir` 选择程序目录。`routequay` 是正式命令，`vpncp` 是同一程序的兼容入口。程序文件和 `%USERPROFILE%\.routequay\` 分开。更新与卸载默认不删除这份用户配置。步骤见 [Windows 安装](docs/INSTALL.zh-CN.md)。

在本仓库目录开发或检查时，Node 直接运行 TypeScript；`build` 执行类型检查，不生成 bundle：

```powershell
npm ci
npm run build
npm run check
.\routequay.cmd --help
```

`.\vpncp.cmd` 仍然可用，并且运行同一程序。已有安装的更新，在新解压的运行包或检出目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action update -Yes
```

这条命令更新现有目标目录里的程序文件，不删除用户配置，也不把检出目录里的节点状态迁走。不带 `-ConfirmPath` 时，非交互运行不修改 PATH，安装器输出的 `pathUpdated` 为 `false`；交互运行仍会询问。当前用户 PATH 已经包含程序目录、且这次没有确认 PATH 时，更新不改写 PATH。`routequay init-config` 会在操作员配置不存在时创建它，并且只打印路径。`npm run pack:runtime` 把同一份精简包写到 `dist/routequay-runtime-win.zip`，不会创建 GitHub Release。

当前已验证的 Windows 管理端流程依赖可用的 OpenSSH 客户端、配置好的 SSH Host 别名、密钥认证及可信主机密钥记录；远端 Linux 还需通过工具的环境与权限检查。

操作员配置里的 `ssh.configPath` 会作为 `ssh -F` 传给 `ssh -G` 和实际连接。节点的 `identityFile` 只写密钥路径，连接时作为 `ssh -i` 传入，并带上 `IdentitiesOnly=yes`。省略这两项时，仍使用 OpenSSH 的默认配置查找和密钥选择。示例模板不写这两项路径，因此 `init-config` 不会把占位路径传给 ssh。需要时再写入操作员机器上已经存在的路径；用不到就不要加。`BatchMode=yes` 与 `StrictHostKeyChecking=yes` 始终由命令行固定。写法见[安装说明](docs/INSTALL.zh-CN.md)。

已验证的管理端为 Windows / PowerShell / OpenSSH。远端首装实机范围是 Debian 13、Ubuntu 24.04 的 x86_64；aarch64 仅有本地选型测试。远端需要 systemd、root 或非交互 sudo、Python 3、curl、OpenSSL 及安装器检查的既有工具；缺失时停止，不自动安装软件包。

## 🖥️ 命令示例

以下示例在项目目录的 PowerShell 中执行。完成 Windows 安装并写入当前用户 PATH 后，也可以在新终端直接运行 `routequay`。`example-node` 是使用者自行配置的 SSH 主机别名，不是预设服务器。`vpncp` 接受相同参数。

```powershell
# 只读查看准备执行的部署操作。
.\routequay.cmd setup example-node --plan
.\routequay.cmd harden example-node --plan

# 查看已配置节点的状态。
.\routequay.cmd status example-node

# 在已接管节点上只读查看追加一个客户端的计划。确认执行后写五种私有文件，终端只打印路径。
.\routequay.cmd add-client example-node --plan

# 把已经签发的客户端归到本机分组。名字自己定。终端只打印分组名、ref 和路径。
.\routequay.cmd group example-node create self
.\routequay.cmd group example-node add-member self --client inbound-1-client-1

# 导出到受保护的本地文件，不要公开完整 VLESS URI。
.\routequay.cmd export example-node --to v2rayn
.\routequay.cmd export example-node --to vless-qr

# Mihomo / Clash Meta：已有配置用节点列表，首次导入用最小配置文件。
.\routequay.cmd export example-node --to mihomo-provider
.\routequay.cmd export example-node --to mihomo-profile

# sing-box：一份本地 JSON。导入该文件，不提供订阅 URL。
.\routequay.cmd export example-node --to sing-box

# 一次把五种现行文件写回当前数据根。终端只打印路径。
.\routequay.cmd pull example-node
```

空机计划审核后使用 `routequay setup example-node --apply` 显式确认安装。**仅空机首装**时，可在 `--plan` 或 `--apply` 前覆盖：`--port`（默认 `8443`）、`--server-name`（默认 `www.cloudflare.com`）、`--reality-target`（默认 `${serverName}:443`）、`--client-name`（默认 `client-1`），以及 `--help` 中的 `--version`、`--ready-timeout`。接管已有实例或节点已接管时，这些参数不改写服务器端口或 REALITY 身份；之后的 `setup --apply --port …` 也不会改已接管入站的端口或 SNI。已接管首装入站的监听端口改用 `routequay inbound --port`。`setup` 不修改主机防火墙或云安全组；安装后请按需核对主机防火墙与云规则。已有 Xray 实例可能进入接管流程。在应用任何更改前，应先确认计划、备份和恢复方式。

```powershell
# 仅空机首装（接管或已接管节点会忽略这些参数）：
.\routequay.cmd setup example-node --plan --port 8443 --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
```

当同一台服务器的公网地址合法变化时，可显式授权更新：

```powershell
# 203.0.113.10 为文档示例保留地址，不能作为真实服务器使用。
.\routequay.cmd endpoint example-node --host 203.0.113.10
```

这不是信任陌生服务器的操作。必须继续通过严格 SSH 主机密钥验证。

## 客户端导出

`routequay export <node> --to <格式>` 只把一种文件写到私有目录，终端只打印路径，不打印 URI、YAML、JSON、UUID、密钥或 shortId。`--out` 可指定其他文件路径。该路径如果已经是目录，就在目录里写入这种格式的默认文件名，并把目录收紧为仅当前用户可访问；命令不会为了这条路径新建目录。路径还不存在时仍视为文件路径，其父目录必须已经存在。内容相同则保留原文件；内容不同则拒绝并返回 `OUTPUT_EXISTS`。

`routequay add-client <node>` 在已经接管的节点上为一个人或一台设备追加客户端。入站继续共用端口和 REALITY 参数。新客户端是一条新记录，之后用 `inbound-N-client-N` 选择。已有客户端的标识保持不变。这条命令不轮换私钥、shortId、服务器名或端口，也不修改 `minClientVer`。`--plan` 只读。非交互执行必须带 `--apply`。`--name` 是写到服务器上的 email，省略时为 `client-N`。`--owner` 和 `--remark` 只作为本地标注，不上传，也不出现在终端输出里。确认执行后会重启 xray，并把这个新客户端的五种文件写到私有数据目录。人类可读输出和 `--json` 只打印路径。远端回滚没有完成时，代码是 `CLIENT_CHANGE_ROLLBACK_FAILED`。期望的配置已经在服务器上时，之后的 `--apply` 只补写本地文件，计划动作是 `finish-client`，不会再追加一个 UUID。不要手工删除客户端变更 journal。

`routequay inbound <node>` 在 RouteQuay 首装入站（标签 `vpncp-reality`）上修改 REALITY 的 SNI 和握手目标。`--server-name` 替换唯一的 `serverNames`。`--reality-target` 写入该配置已经使用的键：首装写入 `target`，接管文件里如果仍是 `dest` 就写 `dest`。这两个参数至少给出一个。`--port` 是另一次调用，只改监听端口，不能与这两个参数同时使用；端口校验与空机 `setup --port` 相同。`--plan` 只读。`--plan` 与 `--apply` 不能同时使用。非交互或 `--json` 必须带 `--apply`。主机名和 `host:port` 沿用空机安装的校验。应用时还会做 OpenSSL TLS 1.3、证书主机名和 ALPN h2 检查，失败则不改文件。成功应用会重启 xray，并带回该入站上的每个客户端，使本机导出与新的 SNI 一致。重启失败则恢复刚才的配置，不改写这些本地文件。计划里会写明这次自动带回。终端只打印路径。改 SNI 或握手目标时，监听地址、监听端口、私钥、shortId、flow、客户端标识和 `minClientVer` 保持不变。改端口时只改监听端口，这些字段保持不变。其它标签的入站会被拒绝。`setup` 和 `add-client` 在已有节点上仍然不改这些字段。这条命令不调用 `harden`，也不创建、覆盖或删除主机防火墙或云安全组规则。改端口的计划会写明：先在云安全组追加新端口，先不要删除旧放行；主机防火墙只通过 `routequay harden --plan`（`--apply` 需要另一次明确确认；harden 只追加，旧端口规则可以保留）；然后再 `inbound --apply --port`。新端口确认可用之后，旧端口由操作员自己收紧或删除。期望的配置已经在服务器上时，之后的 `--apply` 只刷新本地文件，计划动作是 `finish-inbound`。不要手工删除入站变更 journal。2026-12-04（Asia/Shanghai），操作员助手在单独的沙箱工作区运行本 PR 的 CLI（`61187b0`），`--data-dir` 指向已有检出目录的节点状态，不是官方安装路径。真实 SSH 到达已接管的 Debian 13 与 Ubuntu 24.04 LTS 测试节点（Xray 26.11.9，标签 `vpncp-reality`，写入键 `target`，当时身份 `www.cloudflare.com` / `www.cloudflare.com:443`）。相同身份的 `--plan` 为 `unchanged`。授权应用到 `www.microsoft.com:443`，再恢复到 `www.cloudflare.com:443`，两台都返回 `inbound-updated`，服务 `active`，`diskMatchesRunning=true`。自动带回刷新了该入站上每个客户端的五种导出。没有做客户端代理握手。实机没有执行 `finish-inbound`；恢复之后，对当前身份的 `--plan` 是 `unchanged`。重启失败回滚和实机 TLS 预检失败仍只有夹具。2026-12-05（Asia/Shanghai），已接管的 Debian 13 与 Ubuntu 24.04 测试节点另有一次 `inbound --apply --port`，把监听端口从 8443 改到 8444，并留在 8444。8444 是这次核实过的监听端口，不是空机首装的新默认值。记录见[测试说明](docs/TESTING.zh-CN.md)。

`routequay group <node>` 把已经签发的客户端归到本机分组。分组名由操作员自己决定，例如 self 或 friend-a；程序不内置家人、同学或朋友这类分类。成员只写 `inbound-N-client-N`。文件是当前数据根下的 `local/private/cli-nodes/<node>/groups.local.json`，形状见 [examples/client-groups.example.json](examples/client-groups.example.json)。它和 `clients.local.json` 一样只留在本机：不上传，不出现在服务器配置里，也不执行流量、到期、启停或远程删除。`remove` 只删除这条本地分组。文件不存在表示还没有分组；文件残缺时命令失败，代码是 `GROUP_STORE_INVALID`，并且不改写该文件、也不改远程客户端。`status` 列出分组名和成员 ref。`export` 与 `pull` 可以加 `--group <name>`，为每个成员分别写入现行文件，仍然只打印路径。这不是分组订阅地址，也不会把多个客户端合成一个公开文件。`--owner` 和 `--remark` 继续只写在 `clients.local.json`，终端不打印。

`routequay pull <node>` 复用上述导出器，把五种现行文件写进当前数据根下的 `local/private/cli-nodes/<node>/`：`<ref>.vless.txt`、`<ref>.vless.png`、`<ref>.mihomo-provider.yaml`、`<ref>.mihomo-profile.yaml`、`<ref>.sing-box.json`。多于一个客户端时加上 `--client <ref>`。`--out` 必须是已经存在的目录。成功的首次安装，以及接管时本地状态发生变化，会自动写下同样的五个文件。多个客户端时自动带回不会猜测客户端：接管可以完成，带回失败并返回 `CLIENT_SELECTION_REQUIRED`，此时再执行 `pull --client <ref>`。本地状态没有变化的接管不重写这五个文件。默认的人类可读输出和 `--json` 只打印目标目录和路径，不打印 URI、UUID、密钥或 shortId。`status`、`export` 和 `pull` 使用同一套 `inbound-N-client-N` 引用。

数据根有两处，各自保留，没有自动迁移。程序目录带有安装标记 `routequay-install.json` 时，数据根是 `%USERPROFILE%\.routequay\`。`--data-dir` 只覆盖这一次命令，`ROUTEQUAY_DATA_DIR` 次之。用户配置 `config.json` 里的 `dataDir` 只对这种已安装副本生效，模板值是 `~/.routequay`。没有安装标记的检出目录使用仓库根，节点状态在仓库的 `local/private`；此时 `config.json` 里的 `dataDir` 不会把数据根改到用户主目录。在检出目录里创建的节点状态，已安装的 `routequay` 看不到。要使用那些状态，在安装数据根里安装或接管该节点，或用 `--data-dir` 指向检出目录。`--data-dir` 是包含 `local/private` 的数据根，不是 `local/private` 目录本身。`config.json` 的 `nodes` 只记录 SSH 别名等操作员配置，不能代替 `local/private/cli-nodes/<node>/` 下的节点状态。更新已有安装之后，`%USERPROFILE%\.routequay\` 里可能仍然只有 `config.json`，没有节点状态。这时 `routequay pull <node>` 在 SSH 之前失败，代码是 `SETUP_REQUIRED`（退出码 2）。这是预期结果。同一情况下 `status` 仍会尝试 SSH，连不上时可以是 `SSH_UNAVAILABLE`（退出码 4）。这是两条命令的预期差别。

当前数据根里已经有该节点的本地状态时，`pull` 仍会先通过 SSH 探测服务器，然后再写文件。SSH 无法连接时，正式错误是 `SSH_UNAVAILABLE`（退出码 4）。五个现行文件不会被写入或修改。标准输出为空、标准错误里出现 `Permission denied` 时，代码是 `SSH_AUTH_FAILED`（退出码仍是 4）。当前出口没有被操作员自己的云安全组放行时，常见结果是 `SSH_UNAVAILABLE`。云安全组由操作员维护；CLI 不创建、不覆盖、不删除这些规则。习惯上只追加。

`pull` 对这个目录里的同名现行文件：逐字节相同则保留并重新收紧权限；字节不同则覆盖。符号链接直接拒绝。权限收紧失败时命令失败并停止，不把凭据留在更宽松的文件里。`pull --out` 指向的已有目录也会被收紧为仅当前用户可访问。`export --out` 复制出去的文件，之后的 `pull` 不会修改。`endpoint` 不刷新已有现行文件；地址变更后再执行 `pull`。

| `--to` | 默认文件 | 适用情况 |
|---|---|---|
| `v2rayn` | `<ref>.vless.txt` | 客户端导入 VLESS URI。省略 `--to` 时仍使用此格式。 |
| `vless-qr` | `<ref>.vless.png` | 离线生成与 `v2rayn` 同一条 VLESS URI 的 PNG 二维码；不调网络 API。扫码导入不会自动带上 Mihomo YAML 字段。 |
| `mihomo-provider` | `<ref>.mihomo-provider.yaml` | 已经有 Mihomo / Clash Meta 配置。文件只有 `proxies:` 列表，不含 URI 或 base64。2026-12-06：把它当作 FlClash 的整份配置导入时可以看不到代理选项。FlClash 的配置文件用 `mihomo-profile` 或 `mihomo-dual`。 |
| `mihomo-profile` | `<ref>.mihomo-profile.yaml` | FlClash 或 Mihomo 需要第一份文件：一个节点、一个 `select` 组、一条末尾 `MATCH` 规则。 |
| `sing-box` | `<ref>.sing-box.json` | 本地 sing-box 配置：一个 VLESS 出站、一个 `selector`、`route.final` 指向该 selector。不写入站，不开启 TUN，不改 DNS。 |

代理名是 `rq-<节点 id>-<客户端 ref>`，策略组名在其后加 `-select`，同一文件里不会重名。服务器 `network: raw` 导出为 `tcp`，与 URI 一致。只有客户端带 `xtls-rprx-vision` 时才写 `flow`。入站 `decryption` 省略或为 `none` 时才写 `encryption: none`，这也是 URI 里的 `encryption=none`；Mihomo 把这个值当作没有额外的 VLESS 加密。`reality-opts` 另写 `support-x25519mlkem768: true`（布尔、不引号），供 Xray 26.11.9 的 ML-KEM。2026-11-21 的记录里，两台已测 VPS 上的隔离 Mihomo 1.19.33 在 REALITY HTTPS 成功前需要该字段。FlClash 0.9.4（内嵌 Mihomo 1.19.34）在那天导入的是已经带有该字段的测试 profile。2026-11-23 复测中，FlClash 0.9.4 以文件导入直接导入官方 `mihomo-profile`，两台验收节点的延迟测试成功。请导入官方导出，不要使用编辑过的测试副本。不保证所有 Mihomo/Xray 组合。不写 `udp` 和 `packet-encoding`：安装器没有配置数据包编码，而 Mihomo 在省略 `udp` 时默认为 false。profile 不开启 TUN，不改系统 DNS，也不是一套完整路由规则。

FlClash 0.9.0 及更新版本可以解析分享链接，包括 `vless://`。其核心调用 Mihomo 的 `ConvertsV2Ray`，上游有 VLESS REALITY 往返测试。链接解析成功不等于已经和 RouteQuay 固定的 Xray 26.11.9 完成握手，分享链接里也没有策略组或规则。因此仍建议 FlClash 使用 YAML。

Mihomo 的 TLS/REALITY 文档写明不考虑与 xray-core v26.7.11 及更新版本的兼容。RouteQuay 只安装 26.11.9，并且不设置 `minClientVer`。该 Xray 版本里，默认的 `minClientVer=26.3.27` 赋值已被注释；捆绑的 REALITY 库在 `MinClientVer` 为 nil 时跳过版本检查。本次导出不会修改 `minClientVer`，也不会为了兼容而削弱 REALITY。2026-11-21（Asia/Shanghai）在两台已测 VPS 上对 Mihomo 1.19.33 与 FlClash 0.9.4 的有限检查，以及 2026-11-23 的客户端验收复测，都写在测试说明里。复测确认 FlClash 0.9.4 可以文件导入官方 `mihomo-profile`。同一天，Shadowrocket 可以导入与 v2rayN 粘贴相同的剪贴板 `vless://` URI，也可以扫码导入离线 VLESS 二维码；这次对 Shadowrocket 只记录导入成功。这些记录不延伸到全部 Mihomo/Xray 组合，也不把扫描 VLESS 二维码当成携带 Mihomo YAML ML-KEM 字段的方式。2026-11-21 没有把官方文件的隔离 HTTPS 重写成新的状态码与出口矩阵。

### sing-box

`--to sing-box` 写入 `<ref>.sing-box.json`。把这个文件当作本地配置导入：`sing-box check -c <文件>`、`sing-box run -c <文件>`，或图形客户端的“从本地文件导入”。命令只打印路径。没有托管订阅 URL。

字段对齐官方出站文档（[VLESS](https://sing-box.sagernet.org/configuration/outbound/vless/)、[TLS](https://sing-box.sagernet.org/configuration/shared/tls/)），并对照 **sing-box 1.14.4**（2026-10-24 发布，截至 2026-11-23 的最新稳定版）源码里的 `VLESSOutboundOptions`、`OutboundTLSOptions`、`OutboundUTLSOptions`、`OutboundRealityOptions`。`testing` 分支截至 2026-11-19，REALITY 客户端仍然只有同样的三个字段。文件里有：

- 一个标签为 `rq-<节点 id>-<客户端 ref>` 的 `vless` 出站
- 一个标签为 `rq-<节点 id>-<客户端 ref>-select` 的 `selector`，唯一成员和 `default` 都是该出站
- `route.final` 指向这个 selector

`server` 与 `server_port` 来自已保存的端点和入站端口。IPv6 地址写成普通字符串，不加方括号。`uuid` 是客户端 id。只有 `xtls-rprx-vision` 才写 `flow`。入站 `network` 为 `tcp` 或 `raw` 时，导出的 `network` 为 `tcp`。`packet_encoding` 写空字符串，因为 sing-box 1.14.4 在省略该字段时会启用 `xudp`（`protocol/vless/outbound.go`）。`tls.enabled` 为 true。`tls.server_name` 是唯一的 REALITY server name。`tls.utls.enabled` 为 true，`tls.utls.fingerprint` 为 `chrome`：1.14.4 的 REALITY 客户端在未启用 uTLS 时会直接拒绝启动。`tls.reality` 只有 `enabled`、`public_key`、`short_id`。空 short ID 保持为 `""`。

`curve_preferences` 是 sing-box 1.13.0 加入的 Go TLS 选项，允许的取值包含 `X25519MLKEM768`，文档写明列表顺序会被忽略。sing-box 的 REALITY 走 uTLS，因此这里不写 `curve_preferences`，也不把 Mihomo 的 `support-x25519mlkem768` 抄进 JSON。1.14.4 的 `common/tls/reality_client.go` 会从 REALITY ClientHello 中去掉 `X25519MLKEM768`。`testing` 分支提交 `39501357a5`（2026-11-14，说明为 “Stop removing X25519MLKEM768 from reality ClientHello”）改为保留指纹自带的 key share，没有新增 JSON 字段。该提交不在 1.14.4，也不在 1.15.0-alpha.13（2026-10-24）。

文件不写入站，所以不会打开本地代理端口。不写 TUN 和 DNS，也不写 `insecure`。服务器上的 `minClientVer` 保持原样。2026-11-23 用官方 sing-box 1.14.4 对三份合成文件执行 `sing-box check -c`：带 vision flow 和 short ID、空 short ID 且没有 flow、以及 IPv6 服务器，均被接受。同一二进制把抄进去的 `support-x25519mlkem768` 判为未知字段，并在去掉 `utls` 后拒绝该 REALITY 出站。这次合成文件检查只加载 JSON，不建立连接。同一天的验收复测使用官方导出 JSON：`sing-box check -c` 通过，但对 Xray 26.11.9 的 REALITY 握手失败，错误为 `reality verification failed`。原因是官方 1.14.4 从 REALITY ClientHello 去掉 `X25519MLKEM768`。同一路径上，Mihomo 1.19.33 使用官方字段 `reality-opts.support-x25519mlkem768: true` 时成功。不要把削弱服务器 REALITY、修改 `minClientVer` 或向 JSON 添加非官方字段当作解决办法。selector 目前只能通过 Clash API 切换；只有一个出站时，`default` 已经选中它。

## 主机加固

`routequay harden <node> --plan` 读取已接管节点并打印加固计划，不改主机。这套默认只包含三件事：按来源限制的主机防火墙、SSH 仅密钥，以及 Xray 的 systemd 沙箱。出口是否可用，按[使用后自检](docs/CHECKLIST.zh-CN.md)核对，不用普通 `ping` 下结论。

优先使用 nftables。只有 ufw 或 firewalld 已经是活动防火墙时才改用它。这条命令不安装软件包。发行版需要已经有 nftables，后端才会被看见；非 root 的交互式 `nft` 找不到，不能单独当成故障，因为加固以 root 或 `sudo -n` 运行，常见路径是 `/usr/sbin/nft`。也不启用 unattended-upgrades、logrotate、Lynis、vnStat、sysstat、mtr、iperf3 或 Fail2ban。SSH 已按来源限制时不启用 Fail2ban。CrowdSec、AppArmor、AIDE、auditd、Netdata、Prometheus 和 Grafana 不属于这套默认。

新的网段只来自可重复的 `--cidr`，或操作员配置里的 `allowCidrs`。即使命令来自检出目录，这份列表也从正式操作员配置读取：Windows 上通常是 `%USERPROFILE%\.routequay\config.json`，设置了 `ROUTEQUAY_CONFIG` 时用该文件。它不在检出目录的 `local/private`。`allowCidrs` 与 `ssh`、`dataDir`、`nodes` 同级，是带前缀的 CIDR 字符串数组，一份列表最多 16 条，不能写进 `ssh`。节点上的同名数组合并后超过 16 条时，代码是 `HARDEN_CIDR_INVALID`。空列表得到 `HARDEN_CIDR_REQUIRED`。`0.0.0.0/0` 和 `::/0` 会被拒绝。配置文件里的无效占位或 JSON 语法错误会让 `status` 和 `harden --plan` 返回 `OPERATOR_CONFIG_INVALID`（退出码 2），并且不会尝试 SSH。这些网段是要放行的来源网络，也就是操作员当前的 SSH 或客户端出口，不是 VPS 的目的地址。两台服务器共用一个出口时，使用同一份根级列表。经过 NAT 或 TUN 后，服务器看到的是公网出口。广域网地址变化时只追加。已有放行不删除。SSH 端口是当前这条 SSH 连接的端口。Xray 端口来自已接管配置里的托管入站。`203.0.113.0/24`、`198.51.100.0/24`、`192.0.2.0/24` 和 `2001:db8::/32` 是文档保留范围。

非交互或带 `--json` 时，只有 `--apply` 才会改主机。`--plan` 和 `--apply` 不能同时使用。当前 SSH 来源没有被已有放行或本次网段覆盖时，命令会在改默认策略之前停止。云安全组不创建、不替换、不删除。`setup --apply` 仍然不改防火墙。`CHECK_FIREWALL_AND_CLOUD_RULES` 仍只是提醒，需要时另执行 `harden --plan` 或 `harden --apply`。

已安装副本的操作员配置在 `%USERPROFILE%\.routequay\`。检出目录的节点状态在 `local/private`。省略 `ssh` 或写成 `"ssh": {}` 都使用默认 OpenSSH。省略 `identityFile` 时，OpenSSH 默认密钥或 ssh-agent 可以完成实机 `status`。模板里的示例节点不能代替已经保存的节点状态。

应用退出码为 0 且状态为 `hardened` 或 `unchanged` 时，才表示这次应用已经核对通过。2026-11-30，检出目录中的 CLI 在一台 Debian 测试节点上执行 `harden --apply --json`，退出码为 3，`status` 为 `partial`，`changed` 为 `true`，代码为 `HARDEN_XRAY_PORT_NOT_LISTENING`，结果里没有 `rollback`。请按 `partial` 记录。紧接着的 `status` 退出码为 0，节点为 `managed`，SSH 可达，Xray 为 `active`，`diskMatchesRunning` 为 `true`，已有客户端 ref 仍在。随后的 `harden --plan` 退出码为 0，没有阻塞，也没有剩余动作。操作员确认交互 SSH 仍可用，已有客户端通过了出口自检。2026-12-07（Asia/Shanghai）Ubuntu 测试节点上一次授权的 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，随后 SSH 与 `status` 仍正常。这不改写 2026-11-30 的 Debian `partial`。更早的超时来自操作机上仍开着的 TUN 与系统代理，不能据此断定 `harden` 失败。

看到 `partial` 时，先用 `status`、`harden --plan`、SSH 和[出口自检](docs/CHECKLIST.zh-CN.md)重新核对。不要立刻再次 `--apply`，也不要手改主机防火墙。一种尚未单独证明的解释是：沙箱相关的 Xray 重启有一个短窗口，事后检查当时没有看到监听，服务随后恢复。即使回滚已验证，先前追加的防火墙规则仍可能保留。记录见 [测试说明](docs/TESTING.zh-CN.md)。

## 🧪 测试

本独立候选目录提供的测试命令包括：

```powershell
npm run typecheck
npm run test:unit
npm run test:safety
```

`npm run check` 汇总文件白名单、路径与敏感模式检查及本候选选取的核心、导出器、SSH、CLI 及 smoke 检查，不等于原完整应用测试集。Ubuntu 24.04 / Debian 13 的公网 HTTPS 实机验收另有记录。测试说明包含 2026-11-21 的客户端检查、2026-11-23 的客户端验收复测、2026-11-28 的 Debian `add-client`、2026-11-30 的主机加固与出口自检，2026-12-04 的 Debian 与 Ubuntu `inbound` SSH 计划、应用和恢复，2026-12-05 在已接管的 Debian 13 与 Ubuntu 24.04 测试节点上的监听端口应用，以及 2026-12-06 的 Hysteria2 记录和同日对已有目录的 REALITY `export --out` 复测。本地 mock 测试通过不等于新环境一定部署成功。

测试依据与限制见 [测试说明](docs/TESTING.zh-CN.md)。使用之后的核对见 [使用后自检](docs/CHECKLIST.zh-CN.md)。若在现有代理仍开启时搭新节点，隔离自检前请临时关闭占用默认路由的 TUN 与系统代理；此时超时不能单凭这一点断定新节点或 `harden` 失败。

## 🔐 安全提醒与限制

- **严禁提交** SSH 私钥、令牌、真实 VLESS 链接、本地私有节点状态、可能包含敏感字段的安装 journal 和导出产物。
- 执行变更前先检查 `setup --plan`。`setup` 不修改主机防火墙或 SSH 配置。不要假定工具会自动设置云安全组或随意替换已有服务。
- `routequay harden` 是单独的命令。`--plan` 只读。只有操作员通过 `--cidr` 或 `allowCidrs` 给出网段，并用 `--apply` 确认后才会改主机。新网段只追加，不删除已有放行。文档网段 `203.0.113.0/24` 不是操作员的网络。`partial` / `HARDEN_XRAY_PORT_NOT_LISTENING` 先按[使用后自检](docs/CHECKLIST.zh-CN.md)重新核对。
- SSH 中断可以让安装收据停留在 `unknown`，随后 `setup` 返回 `TRANSACTION_RECOVERY_REQUIRED`（退出码 3）。保留本地安装 journal 和远端备份收据。
- 必须保留严格 SSH 主机密钥校验；连接地址变化与服务器身份变化不是一回事。
- 不支持旧版写者与新版节点锁协议混用。遗留 guard/锁需要先确认相关操作全部静默，再人工核查恢复。
- 当前 CLI **并非**通用内外网虚拟组网方案，也不是已达到生产成熟度的多用户 Web 面板。
- 请遵守所在地法律法规及服务商条款。

## 🗺️ 后续方向

**v0.2.1** 是当前官方版本（GitHub 标签 `v0.2.1`，2026-12-10 Asia/Shanghai 发布）。**v0.2.0** 于 2026-12-07 Asia/Shanghai 发布，提交 `6a94a7d990925b2af8a8714d99771448df255d0f`（标签 `v0.2.0`）。**v0.1.0** 仍是首个公开版本（标签 `v0.1.0`，提交 `43c5991988da06af080cf3b37a1de40ab72016d7`）。v0.2.0 是 v0.1.0 之后的功能版本。默认安装仍是仅 REALITY。可选 Hysteria2 在显式请求时与已经安装的 Xray 进程共用；已接管节点使用 `routequay hysteria2`。单格式 REALITY `export --out` 在目标已经是目录时写入该格式的规范文件名，命令仍不创建这个目录。Path B 技能已同步这些命令，不进入 Windows 精简运行包，也不安装到 Xray 主机。没有官方的 Hysteria2 sing-box JSON 导出。Hysteria2 URI 仍保留非官方 `alpn=h3`。这不是 1.0，也不是完整支持矩阵。v0.1.0 范围内已交付：Xray CLI 核心能力、本机客户端分组、可选 Path B 本机助手技能，以及空机 `setup` 的 `--port`、`--server-name`、`--reality-target` 等首装参数。稳定范围仍是 Xray CLI。`routequay inbound` 修改标签为 `vpncp-reality` 的首装入站。SNI 与握手目标不改监听端口、密钥、shortId、flow 或 `minClientVer`。`--port` 只改监听端口，不能与 SNI 或握手目标同时使用，也不调用 `harden`，不删除防火墙或云安全组规则。2026-12-04（Asia/Shanghai）已在已接管的 Debian 13 与 Ubuntu 24.04 LTS 测试节点上完成 SNI 与握手目标的真实 SSH 计划、应用和恢复；数据根是已有检出节点状态，不是官方安装路径，也没有客户端握手。那次没有改监听端口。2026-12-05（Asia/Shanghai）在同样已接管的两台测试节点上，`inbound --apply --port` 把监听端口从 8443 改到 8444，并留在 8444。8444 只是这次核实过的监听端口，空机 `setup --port` 的默认仍是 8443。官方安装路径和实机重启失败回滚仍未覆盖，这次记录也不重测 SNI 或握手目标。v0.2.0 的可选 Hysteria2 已有本地夹具，并在 2026-12-06 有一台新的空测试机记录（隔离 HTTP 204 自检、客户端导入和一次测速）。那次记录不是普遍部署保证，一次测速也不是基准。2026-12-06 的 REALITY 实机没有覆盖路径还不存在时的 `export --out`。PR #29 合并前，单格式 Hysteria2 `--out` 有一次仅导出的实机复测：已存在目录为 `exported`，尚不存在的路径写成文件且为 `exported`，缺父目录为 `PRIVATE_STORAGE_UNAVAILABLE`，同字节再次导出为 `unchanged`。没有 `--apply`，也不另开客户端矩阵。这次对齐在 **v0.2.1**，不在 v0.2.0 Release 里。SSH 监听不止一个端口时，`harden` 仍可能返回 `HARDEN_SSH_PORT_MISMATCH`。官方安装路径上的 `add-client`、`inbound` 与 `harden` 实机重测仍未做。2026-12-07（Asia/Shanghai）Ubuntu 测试节点上一次授权的 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，随后 SSH 与 `status` 仍正常。这不改写 2026-11-30 的 Debian `partial`。更早的超时来自操作机上仍开着的 TUN 与系统代理，不能据此断定 `harden` 失败；临时关闭后，两台测试节点的隔离 HTTP 与 SOCKS 自检都返回 HTTP 204。Web 管理、Hysteria2 以外的协议和线路评测仍**不构成功能承诺**。

详见 [路线图](docs/ROADMAP.zh-CN.md)。

## 🤝 反馈与贡献

现在可以通过 GitHub Issue 反馈问题、需求或维护任务。ForgottenLab 的账户级 `.github` 仓库已经提供默认 Issue 表单与 PR 模板，项目没有自定义覆盖时会直接复用。英文或简体中文均可，无须重复写两份。

## 📜 许可证

RouteQuay 采用 [MIT License](LICENSE)，Copyright (c) 2026 ForgottenLab。本仓库公开源码。版本 0.2.1 以 GitHub Release 标签 `v0.2.1` 分发精简 Windows 运行包，不提供独立 EXE。Xray 本体是采用独立 MPL-2.0 许可证的软件，不受本项目 MIT 许可替代。详见[许可证审阅](docs/LICENSE-REVIEW.md)。
