---
name: routequay
description: >-
  用本机的 routequay 命令查看节点、把官方客户端文件带回本地路径、追加一个人或一台设备、导出一种文件、整理本机分组、查看/执行主机加固计划、修改已接管首装入站的 REALITY SNI、握手目标或监听端口，或按显式参数安装或追加 Hysteria2。
  Use when the operator asks to check a node, bring official client files back as local paths, append one person or device, export one file, organize local groups, plan/apply the host hardening pack, change REALITY SNI, handshake target, or listen port on a managed first-install inbound, or install or attach Hysteria2 only when the operator names that stack.
  Drive only the existing CLI. Do not print secret material, and do not install anything on the remote host.
---

# RouteQuay 本机 CLI

Path A 是产品。不加载本技能时，`routequay` 仍然完整可用。本技能可选，只在操作员自己的机器上生效。助手只运行官方 CLI，不建立第二套控制面。

先运行 `routequay --help`。帮助里没有的命令不要发明。不要直接调用 `ssh`，不要手改远端配置。

检出目录用 `node apps/cli/src/vpncp.ts`。`routequay.cmd` 和 `routequay.ps1` 调用同一程序。已经安装并位于 PATH 时直接运行 `routequay`。`vpncp` 是兼容入口。

## 何时使用

操作员用自己的话提出这些事时使用：

- 查看一台节点
- 把官方客户端文件带回本机，只要路径
- 追加一个人或一台设备
- 整理本机分组
- 导出一种现行文件，或执行帮助里已经列出的其他命令
- 查看或执行主机加固计划
- 修改已接管首装入站的 REALITY SNI、握手目标或监听端口
- 只有操作员明确要求 Hysteria2 或双栈时，才使用 `--stack` 或 `hysteria2`

## 只汇报这些

- 路径
- 节点 id
- 稳定引用 `inbound-N-client-N` 或 `hysteria2-N-user-N`
- 分组名
- 状态、错误码、退出码

退出码：0 完成，2 参数或不支持，3 基线或目标冲突，4 连接或本地读写失败。

需要解析结果时加上 `--json`，并且只摘出上面这些字段。不要把整份 JSON 贴进对话。监听地址、权限、服务账号、远程配置路径和其他字段都不要复述。

## 绝不

- 绝不在对话、示例、日志、Issue 或 PR 文本里粘贴、打印、引用，或要求回显 UUID、私钥、密码、证书 PEM、vless:// 或 hysteria2 链接文本。CLI 只是提到这些种类时，只转述错误码和路径。
- 绝不在远端 Xray 主机上安装、复制或运行技能、助手或额外守护进程。控制面留在操作员机器上。Xray 留在服务器上。
- 绝不发明托管订阅 URL、第二套配置 API 或远程管理器。
- 不读取、不引用活动的 `config.json`，也不读取私有数据文件。使用 CLI。这包括用户数据目录里的 `config.json`，以及 `local/private/cli-nodes/<node>/` 下的 `state.local.json`、`clients.local.json`、`groups.local.json` 和现行导出文件。不要打开 CLI 打印出的文件。
- 会改状态的动作必须走 CLI 自己的确认、`--plan` 和 `--apply`。不要绕过，也不要另做一条静默应用路径。不要把确认词管道进提示。不要同时传入 `--plan` 和 `--apply`。
- 不削弱 REALITY，不修改 `minClientVer`，不轮换私钥或 shortId。服务器名、REALITY 握手目标和监听端口只通过 `inbound` 修改，并且只作用于标签 `vpncp-reality` 的首装入站。`--port` 不能与 `--server-name` 或 `--reality-target` 同时使用。`setup` 和 `add-client` 仍不修改这些字段。

不要把密钥路径或 SSH 配置文件路径传给 `ssh`。`--ssh` 只接受操作员已经配好的 Host 别名。用不到的路径不要加，也不要写占位路径。

`setup`、`add-client`、`inbound` 和 `harden` 在非交互，或带了 `--json` 时，没有 `--apply` 不会自己执行。返回 `INSTALL_APPROVAL_REQUIRED`、`CLIENT_APPROVAL_REQUIRED`、`INBOUND_APPROVAL_REQUIRED` 或 `HARDEN_APPROVAL_REQUIRED` 就停下来汇报代码。不要改用管道，不要手改配置，不要发明另一个开关。操作员没有明确要求执行时，只用 `--plan`。交互终端不带这两个参数时，由 CLI 自己询问一次，不要替操作员回答。

分组命令没有 `--plan` 和 `--apply`。不要给它们加上这两个参数。只有操作员点名要创建、改名、删除或调整成员时才运行对应子命令。`remove` 只删除这条本地分组，不删除远程客户端。

`endpoint` 没有单独的 `--apply`。只有操作员给出新地址时才运行。不要自己编一个地址，也不要改用文档里的保留地址。

应用加固后，只有退出码 0 且状态为 `hardened` 或 `unchanged` 才表示检查通过。其他结果立即停止后续变更，不自动重试。只汇报退出码、错误码、阻塞码、状态和回滚结果。即使回滚已验证，先前追加的规则仍可能保留。

## 命令

`example-node` 是操作员自己的 SSH 主机别名，不是预设服务器。省略 `--out` 时，文件写到当前私有数据目录；CLI 会打印路径。操作员没有指定目录时，不要另选一个目录。带 `--out` 时，不要新建目录。路径已经是目录时，在里面写入默认文件名。单次 `export`（含 `hysteria2`、`hysteria2-qr`、`mihomo-dual`）的路径还不存在时，把它当作文件路径，父目录必须已经存在。`pull` 与带 `--group` 的 `export` 的 `--out` 仍必须是已经存在的目录。

```text
allowed-commands: setup status endpoint export pull add-client group init-config harden inbound hysteria2 migrate
routequay status example-node
routequay pull example-node --client inbound-1-client-1
routequay pull example-node --group self
routequay export example-node --to v2rayn --client inbound-1-client-1
routequay export example-node --to vless-qr --client inbound-1-client-1
routequay export example-node --to mihomo-provider --group self
routequay export example-node --to mihomo-profile --group self
routequay export example-node --to sing-box --client inbound-1-client-1
routequay add-client example-node --plan
routequay add-client example-node --apply
routequay group example-node list
routequay group example-node create self
routequay group example-node rename self friend-a
routequay group example-node add-member self --client inbound-1-client-1
routequay group example-node remove-member self --client inbound-1-client-1
routequay group example-node remove self
routequay setup example-node --plan
routequay setup example-node --apply
routequay harden example-node --plan
routequay harden example-node --apply
routequay inbound example-node --plan --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
routequay inbound example-node --apply --server-name www.cloudflare.com --reality-target www.cloudflare.com:443
routequay inbound example-node --plan --port 8443
routequay inbound example-node --apply --port 8443
routequay setup example-node --plan --stack reality+hysteria2 --hysteria2-port 2443 --hysteria2-server-name hy2.example.test --hysteria2-cert <操作员给出的证书> --hysteria2-key <操作员给出的私钥>
routequay hysteria2 example-node --plan --port 2443 --server-name hy2.example.test --cert <操作员给出的证书> --key <操作员给出的私钥>
routequay export example-node --to hysteria2 --hysteria2-user hysteria2-1-user-1
routequay export example-node --to hysteria2-qr --hysteria2-user hysteria2-1-user-1
routequay export example-node --to mihomo-dual --client inbound-1-client-1
routequay init-config
```

`endpoint` 的形状是 `routequay endpoint <node> --host`，后面只接操作员这次给出的地址。不要把示例词当成主机名，也不要使用文档里的保留地址。

`pull` 写五种现行文件，只打印目录和路径。`export` 只写一种。`--to` 只能是 `v2rayn`、`vless-qr`、`mihomo-provider`、`mihomo-profile`、`sing-box`。多于一个客户端时必须带 `--client` 或 `--group`，不要猜测。两者不能同时使用。带 `--group` 时，`export` 的 `--out` 必须是已经存在的目录。不带 `--group` 时，REALITY 的 `--out` 如果已经是目录，也会在里面写入该格式的默认文件名，并且不会新建这个目录。内容不同时 `export` 返回 `OUTPUT_EXISTS`，不要删掉已有文件再重试。多个客户端却没选择时，带回失败的代码是 `CLIENT_SELECTION_REQUIRED`，再按操作员给出的 ref 或分组名执行。

`add-client` 在已经接管的节点上追加一个人或一台设备。只有一个受支持的入站时可以省略 `--inbound`。多个入站时使用 `inbound-N`。`--name` 是服务器上的 email。`--owner` 和 `--remark` 只留在本机，CLI 不打印它们，不要从磁盘读回来。`add-client` 不修改 SNI、握手目标、私钥、shortId、端口或 `minClientVer`。

`inbound` 只修改已经接管的首装入站，标签必须是 `vpncp-reality`。`--server-name` 改唯一的 serverNames，`--reality-target` 改该配置里已经存在的 `target` 或 `dest`。`--port` 只改监听端口，校验与空机 `setup --port` 相同。`--port` 不能和 `--server-name` 或 `--reality-target` 出现在同一次调用里；同时给出时是 `CONFLICTING_OPTIONS`（退出码 2），停下来汇报，不要改成一条组合命令重试。这三个参数至少给出一个，否则是 `INBOUND_CHANGE_REQUIRED`（退出码 2）。`--plan` 只读。非交互或 `--json` 必须带 `--apply`。检查失败或操作员没有确认时不要改用其它办法写入。成功应用后命令会重启 xray，并自动带回该入站上每个客户端的现行文件；终端只打印路径。不要手改那些文件，也不要打开它们。这条命令不调用 `harden`，也不创建、覆盖或删除防火墙或云安全组规则。

改端口时，计划会要求按这个顺序：先在云安全组追加新端口的放行，先不要删除旧放行；主机防火墙只通过已有的 `routequay harden --plan` 查看，`harden --apply` 需要操作员另一次明确要求，并且 harden 只追加，旧端口规则可以保留；然后再执行 `inbound --apply --port`。新端口确认可用之后，旧端口由操作员自己收紧或删除。不要替操作员删除安全组或主机防火墙规则，也不要自动执行 `harden`。

成功的 `inbound --apply`（例如状态 `inbound-updated`）不能证明新的监听端口已经可用。监听端口改过之后，按 `docs/TESTING.zh-CN.md` 已经写明的隔离出口自检核对：临时隔离客户端使用新导出，探测 `https://www.gstatic.com/generate_204`。成功是经 HTTP 和 SOCKS 都得到最终的 HTTP 204。单独连上 TCP 不算成功。不要另做一套连通性测试。新端口不可达时停下来汇报。之后的 `harden --apply` 需要操作员另一次明确要求，并且只追加，不删除已有放行。这条命令不调用 `harden`，也不创建、覆盖或删除防火墙或云安全组规则。

期望的配置或监听端口已经在服务器上时，之后的 `--apply` 只补写本地文件，计划动作是 `finish-inbound`。不要手工删除入站变更 journal。

`group` 不连接服务器。成员是 `inbound-N-client-N`，只写在本机，不执行流量、配额、到期或远程启停。分组名由操作员决定。文件残缺时代码是 `GROUP_STORE_INVALID`，不要手改那个文件。

`setup --plan` 只读。已有实例走接管，不为了重装而替换配置。`setup` 不调整防火墙或 SSH 配置。若结果里出现 `CHECK_FIREWALL_AND_CLOUD_RULES` 或 `CHECK_HYSTERIA2_UDP_CLOUD_RULE`，只汇报这个代码。不要在 `setup` 里改规则，也不要因此自动执行 `harden --apply`。

省略 `--stack` 等于 `reality`，仍然只安装 VLESS/REALITY。不要根据网络探测改成 Hysteria2。只有操作员明确要求时才传 `--stack hysteria2` 或 `--stack reality+hysteria2`，并且四个 Hysteria2 参数都要来自操作员：端口、域名、证书文件、私钥文件。不要发明域名，不要申请 ACME，不要把证书或私钥内容贴进对话。`hysteria2` 只用于已经接管的节点，`--plan` 只读，非交互必须 `--apply`。它不改已有 REALITY 入站，不调用 `harden`。先让操作员在云安全组追加 UDP 端口，不要删除已有 TCP 放行。自签证书需要客户端信任；不要把 `skip-cert-verify` 改成 true。2026-12-06 一台空测试机的隔离自检里，REALITY 和随后追加的 Hysteria2/QUIC 都得到最终 HTTP 204。成功的本地计划仍然不能当成每一条 UDP 都已经可达。延迟为 -1 或「跳过测试」不是可用性证明。节点出现在列表里也不是。

`--to` 还可以是 `hysteria2`、`hysteria2-qr`、`mihomo-dual`。这三种和其它导出一样可以单独再执行。内容相同则保留；内容不同是 `OUTPUT_EXISTS`，不要删掉已有文件再重试。`pull` 才会覆盖同名现行文件。Hysteria2 用户引用是 `hysteria2-N-user-N`，用 `--hysteria2-user` 选择。分组仍然只用 `inbound-N-client-N`。不要打开这些导出文件。

Mihomo 的 Hysteria2 出站用 `fingerprint` 固定证书。`skip-cert-verify` 必须保持 false。不要改成 true，也不要写已经从该出站移除的 ca 或 ca-str。`hysteria2` 与 `hysteria2-qr` 使用同一张叶子证书的 SHA-256，写在官方查询参数 `pinSHA256` 里。不要设置 `insecure`。默认的 `export`、`pull` 和 apply 带回使用探测到的服务器叶子证书，不要为了默认指纹去加 `--hysteria2-ca`。拿不到这张指纹时是 `HYSTERIA2_CERT_UNAVAILABLE`，不要改成跳过校验。没有 `fingerprint` 或 `pinSHA256` 的旧文件与新导出不同：`export` 返回 `OUTPUT_EXISTS`，不要删掉旧文件再重试；要覆盖成带指纹的文件再执行 `pull`。操作员要改钉另一张证书时，才在 export 或 pull 上加 `--hysteria2-ca`，或在 `hysteria2` 上加 `--ca`，路径由操作员给出。不要把证书内容贴进对话。FlClash 请文件导入 `mihomo-dual` 或 `mihomo-profile`。桌面扫码会在解析 URL 之前失败（`MissingPluginException`）。不要把 `mihomo-provider` 当成整份配置。2026-12-06，v2rayN 导入了带 `pinSHA256` 的默认导出 URI 和二维码，证书指纹栏已填，延迟大约 230 ms，并完成一次 Cloudflare 测速。更早没有 `pinSHA256` 的链接能导入，但指纹栏为空，延迟为 -1，实际使用失败。v2rayN 可能自己打开跳过证书验证；不要据此改导出，链接仍然不写 `insecure`。Fingerprint 下拉是 uTLS 预设，留空即可。同日一次测速只是单次实际使用，不是基准，不能写成 Hysteria2 或 UDP 总是更快。转述时只使用测试说明里的那一次样本。不要把证书内容或完整分享链接贴进对话。

`harden` 只做三件事：按来源限制的主机防火墙、SSH 仅密钥，以及 Xray 的 systemd 沙箱。防火墙优先 nftables；只有 ufw 或 firewalld 已经是活动防火墙时才改用它。只追加操作员给出的网段，不删除已有放行。网段来自操作员这次给出的 `--cidr`，或本机配置里已经写好的 `allowCidrs`。不要编造网段，也不要使用文档里的保留地址。当前 SSH 来源没有被覆盖时，命令会拒绝，不要改用别的办法继续。云安全组不创建、不覆盖、不删除。`harden` 不安装 Fail2ban，也不配置 CrowdSec、AppArmor、AIDE、auditd、Netdata、Prometheus 或 Grafana。

`init-config` 只打印路径。文件已存在时退出码 2，输出仍然只有路径。不要打开该文件。

## 本地迁移

`migrate` 只处理本机文件。`migrate pack` 把当前数据根里允许的节点状态、客户端元数据、分组和现行导出打成私有归档，并带上这条命令正在读取的操作员配置；那个文件不存在时，归档里就没有它。`migrate inspect` 只列出相对路径、字节数和种类。`migrate import` 写入当前数据根。

不连接节点，不改远端，不上传归档，不生成订阅地址。安装、更新和卸载不会自动迁移。

默认打包不包含 SSH 客户端文件。需要时同时给出 `--include-ssh` 和 `--ssh-file`。导入这些文件还要再次给出 `--include-ssh`。终端不打印文件内容。没有再次给出这个参数时，不改写已有路径。给出之后，只有基本名与已导入文件相同的路径会改到本次写入的文件，其它内容保持原样。

`migrate import --plan` 不写文件。非交互或 `--json` 没有 `--apply` 时返回 `MIGRATE_APPROVAL_REQUIRED`。已有不同内容默认不覆盖，整次导入不会写入；替换要显式 `--replace`。不要同时传入 `--plan` 和 `--apply`。

```text
routequay migrate pack
routequay migrate inspect <归档>
routequay migrate import <归档> --plan
routequay migrate import <归档> --apply
```

## 还没有的命令

没有单独的云安全组命令。不要创建、覆盖或删除安全组规则，也不要假装 `harden` 或 `inbound` 会做这件事。改监听端口时，先让操作员在云安全组追加新端口，再按计划里的顺序查看 `harden --plan`；不要自动执行 `harden --apply`，也不要删除旧端口规则。

不要从本技能创建 GitHub Release、关闭 Issue、新增 CI，或做 Web 管理界面。不要另做一套连通性测试。操作员要求的那一条 CLI 命令就是全部动作。
