# 🗺️ RouteQuay 路线图与范围说明

[English README](../README.md) | [简体中文 README](../README.zh-CN.md)

RouteQuay 的目标是减少个人服务器连接与管理中的不必要步骤，而不是追求与成熟网络管理面板一样多的功能。

| 阶段 | 方向 | 当前判断 |
|---|---|---|
| Path A：Core-first CLI | Xray CLI 部署、接管、状态检查；为已接管节点按人/设备追加独立 UUID，并把该客户端的文件写回本机；本机分组由操作员自己起名，成员是 `inbound-N-client-N`；VLESS/REALITY 导出为 v2rayN URI、Mihomo YAML 或 sing-box JSON 文件；空机首装可用 `--port`、`--server-name`、`--reality-target`、`--client-name` 等（见 `routequay setup --help`） | 这条路径不需要助手。部署与 v2rayN URI 有实机证据。2026-11-21 在 Ubuntu 24.04 与 Debian 13、Xray 26.11.9 上有 Mihomo 1.19.33 与 FlClash 0.9.4 的有限记录。2026-11-23 复测：FlClash 0.9.4 以文件导入直接导入官方 `mihomo-profile`，两台验收节点延迟测试成功；Shadowrocket 只完成导入（与 v2rayN 粘贴相同的剪贴板 `vless://` URI，以及离线二维码）。sing-box 1.14.4 的官方导出 JSON 通过 `check`，对 Xray 26.11.9 的 REALITY 握手失败（`reality verification failed`），因为官方 1.14.4 从 ClientHello 去掉 `X25519MLKEM768`；同一路径上 Mihomo 1.19.33 使用官方字段时成功。不把削弱 REALITY、修改 `minClientVer` 或非官方字段写成解决办法。边界见测试说明，不覆盖全部版本。本地检查通过。v0.1.0 不扩大这些实机记录。空机端口/SNI/REALITY 目标覆盖与本机分组已于 v0.1.0 交付 |
| Path B：本机助手技能 | 可选技能在仓库 `.agents/skills/routequay/`。操作员在自己的机器上，用会读取该目录的本地助手打开本仓库，或把该目录复制到本机用户技能目录。助手只调用已经存在的 `routequay` 命令，只汇报路径、节点 id、`inbound-N-client-N`、分组名和状态或错误码 | 已随 v0.1.0 以可选技能提供；已不是当前这一步。CLI 不读取该技能。未加载时 Path A 照常使用。技能留在操作员机器上，不安装到 Xray 主机 |
| 首次公开 | 安全隔离、双语 README、可复制的 Windows 安装步骤、许可证及必要测试 | **已发布 v0.1.0**（标签 `v0.1.0`）。精简 Windows 运行包；不是完整 1.0 |
| 已接管节点入站定制 | `routequay inbound` 可在已接管的首装入站（标签 `vpncp-reality`）上修改 REALITY 的 SNI、握手目标，或只改监听端口。`--port` 不能与 SNI 或握手目标同时使用 | 2026-12-04（Asia/Shanghai）：操作员助手用 PR CLI `61187b0`，在单独沙箱工作区里把 `--data-dir` 指向已有检出节点状态，经真实 SSH 在已接管的 Debian 13 与 Ubuntu 24.04 LTS 上完成 SNI 与握手目标的只读计划，以及授权应用到 `www.microsoft.com:443` 再恢复到 `www.cloudflare.com:443`。服务保持 `active`，`diskMatchesRunning=true`。自动带回刷新了该入站每个客户端的五种导出。官方安装路径没有使用。没有客户端握手。那次没有改监听端口。实机没有覆盖 `finish-inbound`、重启失败回滚和 TLS 预检失败。本地夹具仍覆盖 SNI 字段范围和回滚，并覆盖只改监听端口、拒绝与 SNI 或握手目标同时使用、无效端口、重启失败回滚，以及导出里的新端口。端口路径没有实机 SSH、客户端握手、实机防火墙或云安全组跟进，也没有实机回滚。`setup` 与 `add-client` 仍不改已有节点的这些字段。不调用 `harden`，也不创建、覆盖或删除防火墙或云安全组规则。记录见[测试说明](TESTING.zh-CN.md) |
| 协议与其它连接技术 | 例如在 Hysteria2 与其它协议之间选择 | 未承诺的后续探索；不在 v0.1.0 |
| 后续维护 | 实际问题反馈、兼容性修复、可维护的文档 | 按需进行 |
| 主机加固 | `routequay harden`：来源限制的主机防火墙、SSH 仅密钥、Xray systemd 沙箱。云安全组不由 CLI 创建、覆盖或删除 | 2026-11-30：检出目录中的 CLI 在一台 Debian 测试节点上执行过一次 `--apply`，退出码 3，状态 `partial`，代码 `HARDEN_XRAY_PORT_NOT_LISTENING`。随后 `status` 与 `harden --plan` 通过。Ubuntu 的 `--apply` 尚未执行。`setup` 不改防火墙。见[使用后自检](CHECKLIST.zh-CN.md) |
| GitHub Release | 标签 `v0.1.0`，资产 `routequay-runtime-win.zip` | 首个公开版本。安装脚本在压缩包内的 `scripts/install.ps1`。独立 EXE、自动安装 Node.js、WinGet/Scoop 不在此版本 |
| 实验性工作 | 已探索的 Web 管理界面、节点/用户/部署相关页面 | 不属于首发稳定范围 |
| 可能研究 | 更多连接技术、内外网接入、线路性能对照 | 未承诺实施或支持时间 |

首个公开版本 **v0.1.0** 已发布（GitHub Release 标签 `v0.1.0`，精简 Windows 运行包）。Path A 已包含本机客户端分组，以及空机首装时的 `--port`（默认 8443）、`--server-name`（默认 `www.cloudflare.com`）、`--reality-target`（默认 `${serverName}:443`）和 `--client-name` 等参数；这些只在空机第一次安装时生效，已存在或已接管的实例保留原有端口与 REALITY 身份，之后的 `setup --apply` 不会重写它们。Path B 是可选本机技能，已不是当前这一步。Xray 主机上不安装技能、助手或额外守护进程。`setup` 不修改主机防火墙或云安全组；需要时由操作员检查主机防火墙与云规则，或显式执行 `routequay harden`。一次 Debian `harden --apply` 曾返回 `partial`，核对步骤见[使用后自检](CHECKLIST.zh-CN.md)。那次应用不是 `hardened`。Ubuntu 没有这次的 `add-client --apply` 或 `harden --apply`。官方安装路径上的 `add-client` 在后续改动后没有重测。本机分组没有真实 SSH 记录。`routequay inbound` 可改标签为 `vpncp-reality` 的首装入站的 REALITY SNI、握手目标，或只改监听端口。`--port` 不能与 SNI 或握手目标同时使用。2026-12-04 已有 Debian 13 与 Ubuntu 24.04 LTS 的 SNI 与握手目标真实 SSH 计划、应用和恢复记录；数据根是检出节点状态而不是官方安装路径，没有客户端握手，也没有改监听端口。`--port` 只有本地夹具。计划要求先在云安全组追加新端口，主机防火墙只走 `harden --plan`；命令不调用 `harden`，也不删除安全组或主机防火墙规则。实机没有覆盖端口变更、`finish-inbound`、重启失败回滚和 TLS 预检失败。协议选择与 Hysteria2 仍属未承诺探索。

项目品牌刻意不绑定单一 VPN 协议，但**未来方向不能冒充已完成能力**。是否继续扩展由实际问题、维护成本和测试能力决定。公开快照应包含真正需要的 Core 依赖，而不是为了精简表面文件数量而删除必需模块。
