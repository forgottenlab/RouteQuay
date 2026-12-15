# Windows 安装

[English](INSTALL.md) | [简体中文 README](../README.zh-CN.md) | [使用后自检](CHECKLIST.zh-CN.md)

版本 0.2.1 从 GitHub Release 标签 `v0.2.1` 提供精简 Windows 运行包。资产文件名是 `routequay-runtime-win.zip`。解压后运行包内的 `scripts/install.ps1`；不要只下载这一个脚本。也可以从当前仓库的同一路径安装。安装器不会安装 Node.js，不会修改系统级 PATH，也不会删除私有节点状态。

可选的本机助手技能在仓库 `.agents/skills/routequay/`。安装器不把它复制进运行包，也不会把它安装到远端主机。不加载它时，`routequay` 仍然完整可用。

## 环境

- 带 PowerShell 的 Windows
- 已经安装的 Node.js 和 npm
- Node.js 版本以 `package.json` 的 `engines.node` 为准（当前为 `>=22.19.0`）

OpenSSH、已配置的 SSH 主机别名和已知主机密钥，与在仓库目录中运行时相同。

空白的 Windows 用户配置文件可以已经带有 OpenSSH 客户端，同时没有 `.ssh` 目录。2026-12-11，空白机模拟里那台干净的 Windows 11 虚拟机已有 OpenSSH_for_Windows_9.5p2，该用户配置文件下没有 `.ssh` 目录。虚拟机能够连接节点之前，操作员从已经配置好的主机，把 SSH 客户端配置、known_hosts 和所需私钥文件复制到该用户的 `.ssh` 目录。安装器不创建 `.ssh`。RouteQuay 不生成 SSH 密钥，也不写 SSH 配置。记录见[测试说明](TESTING.zh-CN.md)。

## 取得 v0.2.1 运行包

1. 确认本机已经安装 Node.js 和 npm。版本以 `package.json` 的 `engines.node` 为准（当前为 `>=22.19.0`）。安装器只检查这个版本，不会代为安装 Node.js。
2. 从 GitHub Release 标签 `v0.2.1` 下载 `routequay-runtime-win.zip`。那份已发布资产才是这个官方版本的安装包。另外，在选定提交上执行 `npm run pack:runtime`，会在 `dist/` 写出同名压缩包。安装已发布版本请用 Release 下载；只有验收某一提交时，才使用从该提交打出的包。文件名本身不带版本号；已发布版本写在 Release 标签和该 Release 包内 `package.json` 的 `0.2.1`。
3. 解压整个压缩包。PowerShell 安装脚本位于解压目录的 `scripts/install.ps1`，并且要和包内的 `package.json`、程序文件放在一起运行。

## 安装

在本仓库或解压后的运行包目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Yes -ConfirmPath
```

`-Yes` 确认复制程序文件。`-ConfirmPath` 确认把程序目录加入**当前用户** PATH。不带 `-ConfirmPath` 时，脚本会先询问。非交互运行如果没有 `-ConfirmPath`，则不修改 PATH。默认程序目录是 `%LOCALAPPDATA%\Programs\RouteQuay`。可以用 `-InstallDir` 指定其他目录。

程序目录里有安装标记 `routequay-install.json` 时，这是已安装副本。它的数据根默认是 `%USERPROFILE%\.routequay\`，不放在程序目录里。`--data-dir` 只覆盖这一次命令，`ROUTEQUAY_DATA_DIR` 次之。用户配置里的 `dataDir` 只对这种已安装副本生效，模板值是 `~/.routequay`。

没有安装标记的检出目录使用仓库根作为数据根，节点状态在仓库的 `local\private`。两处数据根各自保留。安装、更新和卸载都不会把一处迁到另一处。在检出目录里创建的节点状态，已安装的 `routequay` 看不到。要使用那些状态，在安装数据根里安装或接管该节点，或让 `--data-dir` 指向检出目录。`--data-dir` 是包含 `local\private` 的数据根，不是 `local\private` 本身。没有安装标记时，`config.json` 里的 `dataDir` 不会把检出目录的数据根改到用户主目录。

`routequay migrate` 是显式的本机打包和导入。该命令已合入 `main`，尚未进入已发布的 v0.2.1 运行包；使用需要源码检出，或从对应提交构建的候选运行包。安装、更新和卸载不会调用它，它也不连接节点。`migrate pack` 写入私有 `.tar.gz`。归档含本地机密，按私有备份保管，不要放到公开位置。省略 `--out` 时，文件在当前数据根的 `local\private\migrate\routequay-state.tar.gz`。归档已经存在时保持原文件，命令返回 `OUTPUT_EXISTS`。归档包含这条命令正在读取的操作员配置（文件不存在则没有这一项），以及当前数据根里允许的节点文件：`state.local.json`、`clients.local.json`、`groups.local.json`、现行导出、`hysteria2-certificate.sha256` 和 `*.snapshot.local.json`。进行中的客户端、入站、Hysteria2 和安装 journal 不进入归档，锁和临时文件也不进入。`migrate inspect` 只列出相对路径、字节数和种类，不打印文件正文。`migrate import` 把节点文件写入当前数据根，并把操作员配置写回这条命令使用的配置路径。`--plan` 不写文件。非交互或 `--json` 必须带 `--apply`。已有内容不同的文件，包括节点状态，在没有 `--replace` 时整次导入都不写入。内容相同则保留，并重新收紧权限。

SSH 客户端文件默认不在归档里。它们仍是单独的前提：安装器不创建 `.ssh`，RouteQuay 也不生成密钥。只有同时给出 `--include-ssh` 和至少一个 `--ssh-file`，才会把这些普通文件打进包。导入时必须再次给出 `--include-ssh`，才会按文件名写到当前用户的 `.ssh` 目录。命令不打印文件内容。没有这个显式参数时，导入会跳过归档里的 SSH 成员，并且不改写路径。给出之后，操作员配置里的 `identityFile`、`ssh.configPath`、`knownHostsPath`，以及导入的 SSH 配置中 `IdentityFile`、`UserKnownHostsFile`、`CertificateFile` 的取值，只有基本名与已导入文件相同才会改到本次写入的文件。其它内容，包括 `Include`，保持原样。基本名没有被导入的路径保持不变。

`config.json` 里的 `nodes` 只记录 SSH 别名等操作员配置，不能代替 `local\private\cli-nodes\<node>\` 下的节点状态。更新之后，`%USERPROFILE%\.routequay\` 里可能仍然只有 `config.json`，没有节点状态。这时 `routequay pull <node>` 在 SSH 之前失败，代码是 `SETUP_REQUIRED`（退出码 2）。这是预期结果。同一情况下 `status` 仍会尝试 SSH，连不上时可以是 `SSH_UNAVAILABLE`（退出码 4）。这是两条命令的预期差别。标准输出为空且标准错误出现 `Permission denied` 时，代码是 `SSH_AUTH_FAILED`（退出码仍是 4）。当前出口没有被操作员自己的云安全组放行时，常见结果是 `SSH_UNAVAILABLE`。

`routequay pull`，以及成功的首次安装或本地状态有变化的接管，会把五种现行文件写到该数据根下的 `local\private\cli-nodes\<node>\`：`<ref>.vless.txt`、`<ref>.vless.png`、`<ref>.mihomo-provider.yaml`、`<ref>.mihomo-profile.yaml`、`<ref>.sing-box.json`。多于一个客户端时加上 `--client <ref>`。`--out` 必须是已经存在的目录。默认的人类可读输出和 `--json` 只打印目录与路径，不打印 URI、UUID、密钥或 shortId。多个客户端时自动带回不会猜测客户端，并返回 `CLIENT_SELECTION_REQUIRED`。本地状态没有变化的接管不重写这些文件。这些文件留在操作员自己的机器上，不写到服务器，也没有订阅地址。

数据根里已经有该节点的本地状态时，`pull` 仍先通过 SSH 探测服务器，然后再写文件。SSH 无法连接时，正式错误是 `SSH_UNAVAILABLE`（退出码 4）。五个现行文件不会被写入或修改。这种连不上的结果使用 `SSH_UNAVAILABLE`；`SSH_AUTH_FAILED` 是另一条错误。同名现行文件逐字节相同则保留并重新收紧权限，字节不同则覆盖。符号链接直接拒绝。权限收紧失败时命令失败并停止。单次 `export --to` 在内容不同时仍返回 `OUTPUT_EXISTS`。`export --out` 复制出去的文件，之后的 `pull` 不会修改。`endpoint` 不刷新已有现行文件；地址变更后再执行 `pull`。

依赖安装失败时，输出是一行 JSON：`code` 为 `NPM_CI_FAILED`，`reason` 是 spawn 错误或 npm 的简短输出，并会去掉密钥、URI 和私钥块。此时不写入安装标记，也不修改 PATH。程序目录里可能已经有复制出来的文件；再次安装前需要清空该目录，否则会得到 `DEST_NOT_EMPTY`。

## 操作员配置

`routequay init-config` 在文件不存在时，把 `examples/operator-config.example.json` 复制到 `%USERPROFILE%\.routequay\config.json`，并且只打印路径。`init` 是同一命令。已有文件不会被覆盖：命令以退出码 2 结束，标准输出仍然只有该路径。加上 `--json` 时，失败对象的 `code` 是 `OPERATOR_CONFIG_EXISTS`，并带上同一路径，不打印文件内容。数据目录和文件只允许当前用户访问。

模板没有口令字段。`allowCidrs` 与 `ssh`、`dataDir`、`nodes` 同级，形状是 `"allowCidrs": []`。有网段时，每一项是带前缀的 CIDR 字符串，不是对象，也不是裸 IP，并且不能写进 `ssh`。一份列表最多 16 条。节点对象里若另有同名数组，会与根级列表合并；合并后超过 16 条时，代码是 `HARDEN_CIDR_INVALID`。即使运行的是检出目录里的 `.\routequay.cmd`，这个字段仍从正式操作员配置读取。未设置 `ROUTEQUAY_CONFIG` 时，Windows 上是 `%USERPROFILE%\.routequay\config.json`。它不在检出目录的 `local\private`。

这些网段是主机防火墙要放行的来源网络，也就是操作员当前的 SSH 或客户端出口。VPS 的目的地址不写进 `allowCidrs`。两台服务器共用同一个出口时，写这一份根级列表。经过 NAT 或 TUN 之后，服务器看到的是公网出口，不是局域网地址，除非服务器确实看到的就是那个地址。空列表在加固时是 `HARDEN_CIDR_REQUIRED`，命令不会自己编一个网段。`0.0.0.0/0` 和 `::/0` 会被拒绝。写在配置文件里时，不受限网段、无效占位，以及少逗号等 JSON 语法错误，都会让 `status` 和 `harden --plan` 返回 `OPERATOR_CONFIG_INVALID`（退出码 2），并且不会尝试 SSH。命令行 `--cidr` 传入 `0.0.0.0/0` 或 `::/0` 时，代码是 `HARDEN_CIDR_UNRESTRICTED`。文档里的 `203.0.113.0/24` 是保留地址，不是操作员的广域网。云安全组是另一层过滤，由操作员自己维护，习惯上只追加。CLI 不创建、不覆盖、不删除安全组规则。

`sshAlias` 选择 OpenSSH 主机别名。命令没有 `--ssh` 时使用该别名。`host`、`user`、`port`、`knownHostsPath` 和 `authMethod` 仍只作校验和记录，不会变成另一条连接。主机、用户和端口仍来自 `ssh -G`，再由命令行固定。`BatchMode=yes`、`StrictHostKeyChecking=yes`、`ForwardAgent=no` 和 `ClearAllForwardings=yes` 写在命令行上，SSH 配置文件不能把它们改松。`vpn.example.invalid` 和 `example-user` 只是占位符。省略 `ssh`，或写成 `"ssh": {}`，都表示默认 OpenSSH。已经有可用别名时，不要补占位的 `ssh.configPath` 或 `identityFile`。模板里的 `example-node` 不是已接管的真实节点。已接管节点的 SSH 别名来自检出目录或官方数据根里的节点状态。省略 `identityFile` 时，OpenSSH 默认密钥或 ssh-agent 可以完成实机 `status`。

`ssh.configPath` 是要传给 OpenSSH 的配置文件路径。写了这一项时，`ssh -G` 和随后的实际连接都会带上 `ssh -F` 指向该文件。OpenSSH 因此使用这个文件，并且不再读取系统级 `ssh_config`。删掉 `configPath` 则不传 `-F`，仍由 OpenSSH 查找默认配置。`identityFile` 只保存私钥路径，不保存私钥内容。写了这一项时，实际连接追加 `ssh -i` 和 `IdentitiesOnly=yes`，用来设置 IdentityFile，并且不使用 ssh-agent 里的其他密钥。`ssh -G` 不带 `-i`，也不会读取私钥内容。删掉 `identityFile` 则不传 `-i`，密钥仍由 SSH 配置或 ssh-agent 提供。

这两个路径都可以用 `~` 开头。RouteQuay 先展开成绝对路径，再传给 ssh。路径必须是已经存在的普通文件，不能是符号链接。POSIX 上私钥文件不能对组或其他用户可读。空的私钥、超过 32 KiB 的私钥，以及超过 256 KiB 的配置文件，也会被拒绝。不满足时，命令在启动 ssh 之前失败，终端只给出错误码，不打印私钥、口令或文件内容。模板不写 `ssh.configPath`、`knownHostsPath` 或 `identityFile`。`init-config` 复制出来的文件因此不会把示例路径传给 `ssh -F` 或 `ssh -i`。需要指定配置文件或密钥时，由操作员写入自己机器上已经存在的路径；用不到就不要添加这些字段。RouteQuay 不生成密钥，也不写 SSH 配置。需要口令提示的加密私钥会因为 `BatchMode=yes` 无法交互而失败；请先把这把密钥载入 ssh-agent，并省略 `identityFile`。

## 空机首次安装（`setup`）

通过安装器预检的空主机上，`routequay setup <node> --plan` 只读展示计划；非交互安装必须带 `--apply`。下列参数**仅**用于空机第一次安装。主机上已有 Xray 实例、或本机已记录为已接管节点时，这些参数不会改写服务器上的端口、REALITY 服务器名、目标或密钥；之后的 `setup --apply --port …` 也不会重写已接管入站的端口或 SNI。已接管首装入站的监听端口改用下文的 `routequay inbound --port`。

| 参数 | 默认值 | 含义 |
|---|---|---|
| `--port` | `8443` | 新入站监听端口 |
| `--server-name` | `www.cloudflare.com` | REALITY `serverNames` / TLS SNI |
| `--reality-target` | `<server-name>:443` | REALITY 握手目标（`host:port`）；执行前会校验 |
| `--client-name` | `client-1` | 第一个客户端的 email 标签 |
| `--version` | 当前支持的固定版本 | 要安装的 Xray 版本（见 `--help`） |
| `--ready-timeout` | `30` | 安装后等待服务就绪的秒数 |

示例（仅计划；把 `example-node` 换成你的 SSH 别名）：

```powershell
routequay setup example-node --plan --port 8443 --server-name www.cloudflare.com --reality-target www.cloudflare.com:443 --client-name client-1
```

`setup` **不**修改主机防火墙、SSH 配置或云安全组。安装完成后请自行核对主机防火墙与云规则；若要主机加固，另执行 `routequay harden --plan`。完整说明见 `routequay setup --help`。

默认仍只安装 VLESS/REALITY。需要 UDP/Hysteria2 时显式加上 `--stack reality+hysteria2` 或 `--stack hysteria2`，并给出 `--hysteria2-port`、`--hysteria2-server-name`、`--hysteria2-cert`、`--hysteria2-key`。证书和私钥由操作员准备，程序不申请 ACME。已接管节点改用 `routequay hysteria2 --plan`。先在云安全组追加这个 UDP 端口，不要删除已有的 TCP 放行。`setup` 和 `hysteria2` 都不改防火墙或云安全组；主机防火墙只通过之后的 `harden --plan` 查看。`export --to hysteria2|hysteria2-qr|mihomo-dual` 在接管之后可以单独再导出。Mihomo 当前 Hysteria2 出站的私有证书字段是 `fingerprint`（服务器叶子证书 DER 的 SHA-256），不是已经从该出站移除的 `ca` / `ca-str`。`skip-cert-verify` 保持 false。默认 export、pull 和 apply 带回读取探测到的那张服务器证书，不需要 `--hysteria2-ca`。URI 和二维码把同一 SHA-256 写在官方查询参数 `pinSHA256`，不写 `insecure`。拿不到指纹时 `hysteria2`、`hysteria2-qr` 和 `mihomo-dual` 都是 `HYSTERIA2_CERT_UNAVAILABLE`。早先没有该字段的文件与新内容不同，export 返回 `OUTPUT_EXISTS` 且不覆盖；`pull` 或新的 `--out` 才会写出新文件。2026-12-06（Asia/Shanghai），一台新的空测试机记录了隔离 REALITY 自检；在同一 Xray 进程上显式追加 Hysteria2 之后，又记录了隔离 Hysteria2/QUIC 自检。两条都经 HTTP 和 SOCKS 返回最终 HTTP 204。Hysteria2 自检使用本机私有 CA，并且没有跳过证书校验。这次自检才是可用性证据。图形界面延迟只在成功时作为旁证。延迟为 -1 或「跳过测试」不是证明，节点出现在列表里也不是连通证明。同日，v2rayN 导入了带 `pinSHA256`、且没有使用 `--hysteria2-ca` 的默认导出 URI 和二维码。证书指纹栏已填，延迟大约 230 ms，选中该节点时一次 Cloudflare 测速完成。更早没有 `pinSHA256` 的 URI/二维码能导入，但指纹栏为空，延迟为 -1，并出现 `x509: certificate signed by unknown authority`。v2rayN 在已有证书钉时可能自己打开跳过证书验证；分享链接仍然不写 `insecure`，Xray 这条路径使用 `pinnedPeerCertSha256`。Fingerprint 下拉是 uTLS 预设。FlClash 请以文件导入 `mihomo-dual` 或 `mihomo-profile`。桌面扫码在解析 URL 之前以 `MissingPluginException` 失败。把 `mihomo-provider` 当成整份配置时可以没有代理选项。一次测速不是基准：俄勒冈出口、IPv6，大约下行 35 Mb/s、上行 63 Mb/s、延迟 253 ms；几分钟后，商业路径对洛杉矶 Cloudflare 服务器、IPv4，大约下行 39 Mb/s、上行 33 Mb/s、延迟 192 ms。两边的 ICE 丢包测量都超时。下行接近，俄勒冈这条 Hysteria2 路径的上行更高，延迟也更高，与更远的出口相符。这不能写成 Hysteria2 或 UDP 总是更快。主机出口路径和高延迟国际链路上的 Hysteria2/QUIC 都可能有贡献。`--hysteria2-ca` 或 `hysteria2 --ca` 只改这一次所钉的证书。终端只打印路径。记录见[测试说明](TESTING.zh-CN.md)。

## 修改已接管首装入站（`inbound`）

`routequay inbound <node>` 是另一条命令，用于已经接管的节点。它可以更新 RouteQuay 首装入站（标签 `vpncp-reality`）的 `serverNames`（保持恰好一个）和 REALITY 握手目标，或者只改监听端口。配置里如果写的是 `dest`，SNI 路径就改 `dest`。`--port` 不能与 `--server-name` 或 `--reality-target` 同时使用。至少给出其中一个。`--plan` 只读。`--plan` 与 `--apply` 不能同时使用。非交互或 `--json` 必须带 `--apply`。主机名和 `host:port` 沿用空机安装的校验；改 SNI 或握手目标时，应用前还要通过 OpenSSL TLS 1.3、证书主机名和 ALPN h2 检查，失败则不改文件。成功应用后会重启 xray，并带回该入站上的每个客户端。重启失败则恢复刚才的配置，不改写这些本地文件。终端只打印路径。改 SNI 或握手目标时，监听地址、监听端口、密钥、shortId、flow 和 `minClientVer` 保持不变。其它标签会被拒绝。`setup` 和 `add-client` 在已有节点上仍然不改这些字段。这条命令不调用 `harden`，也不创建、覆盖或删除主机防火墙或云安全组规则。期望的身份或监听端口已经在服务器上时，之后的 `--apply` 只刷新本地文件，计划动作是 `finish-inbound`。不要手工删除入站变更 journal。2026-12-04（Asia/Shanghai），操作员助手在单独的沙箱工作区运行本 PR 的 CLI `61187b0`，`--data-dir` 指向已有检出节点状态，经真实 SSH 到达已接管的 Debian 13 与 Ubuntu 24.04 LTS 测试节点。没有使用官方安装路径。相同身份的 `--plan` 为 `unchanged`。授权应用到 `www.microsoft.com:443`，再恢复到 `www.cloudflare.com:443`，两台都返回 `inbound-updated`，服务 `active`，`diskMatchesRunning=true`，自动带回为每个客户端写出五种文件。没有客户端握手。实机没有执行 `finish-inbound`、重启失败回滚或失败的 TLS 预检。记录见[测试说明](TESTING.zh-CN.md)。

`--port` 只改监听端口，校验与空机 `setup --port` 相同。不改监听地址、私钥、shortId、flow、serverNames、握手目标、客户端标识或 `minClientVer`。计划会写明：先在云安全组追加新端口，先不要删除旧放行；主机防火墙只通过 `routequay harden --plan`（`--apply` 需要另一次明确确认；harden 只追加，旧端口规则可以保留）；然后再 `inbound --apply --port`。新端口确认可用之后，旧端口由操作员自己收紧或删除。这条命令不删除那些规则。2026-12-05（Asia/Shanghai），`inbound --apply --port` 在已接管的 Debian 13 与 Ubuntu 24.04 测试节点上把监听端口从 8443 改到 8444，并留在 8444。8444 只是这次核实过的监听端口，不是空机 `setup --port` 的新默认值；默认仍是 8443。`--port` 没有与 `--server-name` 或 `--reality-target` 同时使用。SNI 与握手目标保持 `www.cloudflare.com` / `www.cloudflare.com:443`。自动带回了该入站上的客户端（Debian 2，Ubuntu 1），终端只打印路径。操作员先在云安全组追加 8444，没有删除已有的 8443 放行。`inbound` 不改云安全组或主机防火墙。Ubuntu 应用后，隔离客户端用新导出完成文档中的出口自检，对 `https://www.gstatic.com/generate_204` 经 HTTP 和 SOCKS 都返回 HTTP 204。Debian 应用后新端口尚未可达；另一次授权的 `routequay harden --apply` 只追加 8444（nftables，没有删除已有的 8443 主机防火墙放行，云安全组不变），退出码 0，状态 `hardened`，随后同一自检经 HTTP 和 SOCKS 都返回 HTTP 204。官方安装路径和实机重启失败回滚没有做。这次记录不重测 SNI 或握手目标。上面 2026-12-04 的记录只覆盖 SNI 与握手目标，没有改监听端口。记录见[测试说明](TESTING.zh-CN.md)。

```powershell
routequay inbound example-node --plan --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
routequay inbound example-node --plan --port 8443
```

## 使用命令

修改 PATH 后请打开新的终端：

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

`harden --plan` 不修改远端主机。安装器不会执行它。`example-node` 是操作员自己的 SSH 主机别名。用户数据根里还没有该节点的本地状态时，`pull` 在 SSH 之前返回 `SETUP_REQUIRED`。`vpncp` 是同一程序的兼容命令。不会安装 `rq`。未使用安装器时，仍可在仓库目录运行 `.\routequay.cmd` 或 `.\vpncp.cmd`。

`harden --apply` 退出码为 0 且状态为 `hardened` 或 `unchanged` 时，才表示这次应用已经核对通过。返回 `partial` / `HARDEN_XRAY_PORT_NOT_LISTENING` 时，先用 `status`、`harden --plan`、SSH 和下面的出口自检重新核对。不要立刻再次 `--apply`，也不要手改主机防火墙。2026-11-30 在一台 Debian 测试节点上的一次应用就是这个结果。2026-12-07（Asia/Shanghai）Ubuntu 测试节点上一次授权的 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，随后 SSH 与 `status` 仍正常。这不改写上面的 Debian `partial`。隔离自检前若本机 TUN 占用默认路由或开着系统代理，应先临时关掉再测；超时本身不能证明 `harden` 失败。证据仍是隔离 HTTP 与 SOCKS 对 `generate_204` 返回 HTTP 204。`setup` 不修改防火墙或 SSH。

v0.1.0 不扩大这些实机记录。Debian 上较早的 `add-client --apply` 已成功；官方安装路径上的 `add-client` 在后续改动后没有重测。Ubuntu 没有这次的 `add-client --apply`。2026-12-07 的 Ubuntu `harden --apply` 见上一段，不把这里的 Debian `partial` 改写成 `hardened`。本机分组没有真实 SSH 记录。上面的 Debian `harden --apply` 保持为 `partial`，不是 `hardened`。沙箱重启只是尚未单独证明的一种解释。自检命令里的 `端口` 是占位，不是官方默认端口。

SSH 中断可以让安装收据停留在 `unknown`，随后 `setup` 返回 `TRANSACTION_RECOVERY_REQUIRED`（退出码 3）。保留本地安装 journal 和远端备份收据。追加客户端时若远端回滚没有完成，代码是 `CLIENT_CHANGE_ROLLBACK_FAILED`。期望的配置已经在服务器上时，之后的 `--apply` 只补写本地文件，计划动作是 `finish-client`，不会再追加一个 UUID。不要手工删除客户端变更 journal。期望配置已经在服务器上时，journal 要留下来，下次 `--apply` 才能走 `finish-client`。

## 使用后自检

普通 `ping` 不能当作出口是否可用的结论。在客户端里选中该节点，使用客户端自己的延迟或真实连接测试；或者在客户端已经监听的本地 SOCKS 或 HTTP/mixed 端口上，向 `https://www.gstatic.com/generate_204` 发 HEAD 请求。Windows 自带 curl 使用 schannel，请加上 `--ssl-no-revoke`，否则可用的隧道仍可能报 `CRYPT_E_REVOCATION_OFFLINE`（0x80092013）。若你是在现有代理仍开启时搭新节点，隔离自检前请临时关闭占用默认路由的 TUN，以及已开启的系统代理，测完再打开；此时超时不能单凭这一点断定新节点或 `harden` 失败。完整步骤、TUN / 系统代理注意、`allowCidrs` 写法和 `harden` 的 `partial` 结果见[使用后自检](CHECKLIST.zh-CN.md)。

```bash
curl -I --ssl-no-revoke --max-time 10 -x http://127.0.0.1:端口 https://www.gstatic.com/generate_204
```

SOCKS 使用 `socks5h://127.0.0.1:端口`。这里的端口是客户端已经在监听的端口。加上 `--ssl-no-revoke` 后，成功是目标返回的 `HTTP/1.1 204 No Content`，有时是 `200`。

## 更新与卸载

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action update -Yes
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install.ps1 -Action uninstall -Yes
```

已有 Windows 安装的更新，在新解压的 v0.2.1 运行包目录，或该版本的检出目录，执行上面的第一条命令。它替换现有目标目录中的程序文件，不删除 `%USERPROFILE%\.routequay\` 里的用户配置，也不迁移检出目录里的节点状态。这条命令不带 `-ConfirmPath`。交互运行会先询问是否把程序目录加入当前用户 PATH；非交互运行不修改 PATH，安装器输出的 `pathUpdated` 为 `false`。当前用户 PATH 已经包含程序目录时，只要这次没有确认 PATH，更新也不改写 PATH。传入 `-ConfirmPath` 会写入当前用户 PATH，那时 `pathUpdated` 为 `true`。系统级 PATH 仍然不改。省略 `-InstallDir` 时，目标仍是默认程序目录 `%LOCALAPPDATA%\Programs\RouteQuay`；安装时如果用了其他目录，更新时传入同一个 `-InstallDir`。

卸载会删除程序文件、程序目录中的 `node_modules`，以及该目录对应的当前用户 PATH 项。更新和卸载都不会删除 `%USERPROFILE%\.routequay\`，也不会删除仓库里的 `local\`。

## 打包运行包

在仓库目录执行：

```powershell
npm run pack:runtime
```

压缩包写到 `dist/routequay-runtime-win.zip`。文件名本身不带版本号。在拟发布提交上打包、并随 GitHub Release 标签上传的那份，才是正式资产。在 `main` 其他提交上打出的压缩包是该提交的候选包；即使包内 `package.json` 仍写着 `0.2.1`，也不能称为已发布的 `v0.2.1` 资产。打包不会创建 tag，也不会创建 GitHub Release。技能目录 `.agents/skills/routequay/` 不在这份压缩包里。
