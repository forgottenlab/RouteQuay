# 使用后自检

[English](CHECKLIST.md) | [安装说明](INSTALL.zh-CN.md) | [测试说明](TESTING.zh-CN.md)

装好、追加客户端、执行 `routequay harden`，或追加、使用 Hysteria2 / 双栈之后，用这一页确认连接和加固结果。安装步骤仍以安装说明为准。这里不写防火墙脚本，也不要求手改主机防火墙。

不要把节点链接、UUID 或出口地址贴到聊天或 Issue 里。

## 出口自检

普通 `ping` 不能当作出口是否可用的结论。ICMP 通常不经过 SOCKS 或 HTTP 代理，TUN 客户端也常常丢掉或绕过它，所以通与不通都会误导。

**注意——本机已有 TUN / 系统代理。** 很多人是在现有代理（旧 VPS）仍可用时再搭新机器：先在新节点上装好，确认可用后再停用旧的。对**新节点**做**隔离**可用性自检之前，请先临时关闭操作机上占用默认路由的 TUN；若系统代理也开着，一并临时关掉。测完再打开。这种情况下若出现超时（例如 curl 在 `200 Connection established` 之后 exit 28），**不能**单凭这一点断定新节点或 `routequay harden` 失败：主机仍可能 SSH 正常、端口在听、机器自己访问 `generate_204` 也返回 204。先确认本机路径干净。可用性证据是隔离客户端经 HTTP 和 SOCKS 得到最终 HTTP **204**，不是单看 `status`，也不是节点出现在图形界面列表里。临时关闭只为自检，不是日常使用 RouteQuay 的要求。

按下面两种方式之一核对：

1. 在客户端里选中这个 RouteQuay 节点，使用客户端自己的延迟或真实连接测试。FlClash / Mihomo 和 v2rayN 都有这类测试。客户端已经是当前上网路径时，也可以直接通过该节点浏览。
2. 客户端已经在本机监听时，经那个端口向 `https://www.gstatic.com/generate_204` 发 HEAD 请求。端口是客户端已经在监听的本地 SOCKS 或 HTTP/mixed 端口，不是 RouteQuay 的默认端口。

Windows 自带 curl 使用 schannel。请加上 `--ssl-no-revoke`：

```bash
curl -I --ssl-no-revoke --max-time 10 -x http://127.0.0.1:端口 https://www.gstatic.com/generate_204
```

SOCKS 使用 `socks5h://127.0.0.1:端口`。其他平台的 curl 若不认识 `--ssl-no-revoke`，去掉该参数后再发同一请求。

不加这个参数时，隧道本身可用，仍可能在 `HTTP/1.1 200 Connection established` 之后报 `CRYPT_E_REVOCATION_OFFLINE`（0x80092013）。该吊销检查错误不能说明代理已经断开。加上参数后，成功是目标返回的 `HTTP/1.1 204 No Content`，有时是 `200`。HTTP 代理可能先打印 `200 Connection established`；要看的是目标的 `204` 或 `200`。

2026-11-30（Asia/Shanghai，晚间）：客户端切换到一台 Debian 测试节点后，Windows curl 经本地 HTTP 端口和 SOCKS 端口，在使用 `--ssl-no-revoke` 后都返回 `204 No Content`。记录见[测试说明](TESTING.zh-CN.md)。

## Hysteria2 与双栈

默认 `setup` 仍然只安装 VLESS/REALITY。显式追加之后，Hysteria2/QUIC 另有自己的隔离出口自检：上面的 HEAD 请求，经 HTTP 和 SOCKS，最终得到 HTTP 204。这才是可用性证据。图形界面延迟为 -1 或「跳过测试」，或者节点只是出现在列表里，都不是证明。延迟测试只在成功时作为旁证。

私有 CA 或自签叶子证书的分享链接应带官方查询参数 `pinSHA256`。Mihomo YAML 应带 `fingerprint`，并且 `skip-cert-verify` 保持 false。不要把打开 allowInsecure 或 `skip-cert-verify` 当成产品上的修法。已有证书钉时，v2rayN 可能自己打开界面上的跳过证书验证。那是客户端行为。Xray 这条路径仍然使用证书钉。

FlClash 桌面端扫码是已知失败：桌面扫描插件没有实现图像分析，失败发生在解析 URL 之前。请用 YAML 文件导入。`mihomo-provider` 是节点列表，不是完整的 FlClash 配置。配置文件用 `mihomo-profile` 或 `mihomo-dual`。

2026-12-06 的记录在[测试说明](TESTING.zh-CN.md)。这一页不重复那次测速样本。2026-12-14（Asia/Shanghai）的 Windows 空白机记录，包括 FlClash 0.9.5 便携版的文件导入和隔离 HTTP/SOCKS 的 204，也在[测试说明](TESTING.zh-CN.md)。

## allowCidrs

即使运行的是检出目录里的 CLI，`allowCidrs` 也从正式操作员配置读取。未设置 `ROUTEQUAY_CONFIG` 时，Windows 上是 `%USERPROFILE%\.routequay\config.json`，其他系统是 `~/.routequay/config.json`。它不在检出目录的 `local/private`。

两处数据根在安装、更新和卸载时仍然不会迁移。显式的本机打包和导入是 `routequay migrate`。该命令已合入 `main`，尚未进入已发布的 v0.2.1 运行包。归档含本地机密，进行中的 journal 不进入归档。默认归档不包含 SSH 客户端文件。这些文件仍是单独前提，除非打包时同时给出 `--include-ssh` 和 `--ssh-file`，并且导入时再次给出 `--include-ssh`。导入会把点名的文件写进用户的 `.ssh` 目录，并且不打印内容。只有这些文件被导入时，基本名相符的路径才会改到本次写入的文件。RouteQuay 仍然不生成 SSH 密钥。

该字段与 `ssh`、`dataDir`、`nodes` 同级，形状是 `"allowCidrs": []`。有网段时，每一项是带前缀的 CIDR 字符串。它不是对象，也不是裸 IP，并且不能写进 `ssh`。一份列表最多 16 条。节点对象里若另有同名数组，会与根级列表合并；合并后超过 16 条时，代码是 `HARDEN_CIDR_INVALID`。两台服务器共用同一个操作员出口时，写这一份根级列表。

列表里的地址是主机防火墙要放行的来源网络，也就是操作员当前的 SSH 或客户端出口。VPS 的目的地址写在端点里，不写进 `allowCidrs`。经过 NAT 或 TUN 之后，服务器看到的是公网出口，不是局域网地址，除非服务器确实看到的就是那个地址。多条 CIDR 用来覆盖 TUN 与直连，或不止一个出口。

空列表在加固时得到 `HARDEN_CIDR_REQUIRED`。`0.0.0.0/0` 和 `::/0` 会被拒绝。写在配置文件里时，不受限网段、无效占位，以及少逗号等 JSON 语法错误，都会让 `status` 和 `harden --plan` 返回 `OPERATOR_CONFIG_INVALID`（退出码 2），并且不会尝试 SSH。命令行 `--cidr` 传入 `0.0.0.0/0` 或 `::/0` 时，代码是 `HARDEN_CIDR_UNRESTRICTED`。文档保留范围 `203.0.113.0/24` 不是操作员的网络。

省略 `ssh`，或写成 `"ssh": {}`，都表示默认 OpenSSH：用户 SSH 配置、agent 和 known_hosts。已经有可用别名时，不要补占位的 `ssh.configPath` 或 `identityFile`。模板里的 `example-node` 只是占位。已接管节点的 SSH 别名来自检出目录或官方数据根里的节点状态。

## 云安全组

云安全组是另一层过滤。`allowCidrs` 只影响 `routequay harden` 对主机防火墙的追加。CLI 不创建、不覆盖、不删除安全组规则。安全组由操作员自己维护，习惯上只追加。

当前出口没有被这层过滤放行时，命令常见的失败是 `SSH_UNAVAILABLE`（退出码 4）。那不是 `SSH_AUTH_FAILED`。

## SSH_UNAVAILABLE 与 SSH_AUTH_FAILED

两条错误的退出码都是 4。

- `SSH_UNAVAILABLE`：SSH 连不上，包括超时、拒绝连接，以及当前出口被云安全组挡住。
- `SSH_AUTH_FAILED`：标准输出为空，标准错误里出现 `Permission denied`。这是认证失败。

官方数据根里已经有 `%USERPROFILE%\.routequay\config.json`、还没有已接管节点状态时，`pull` 在 SSH 之前返回 `SETUP_REQUIRED`（退出码 2）。同一情况下 `status` 仍会尝试 SSH，因此可能得到 `SSH_UNAVAILABLE`。这是两条命令的预期差别。

省略 `identityFile`、使用 OpenSSH 默认密钥或 ssh-agent 时，实机 `status` 可以成功。本地参数测试不启动 ssh，不能代替这次结果。

## 安装中断与追加客户端

`TRANSACTION_RECOVERY_REQUIRED`（退出码 3）表示本地安装 journal 还在，远端收据不能确认为 `installed` 或 `recovered`。SSH 中断时，收据检查可以得到 `unknown`。保留本地安装 journal 和远端备份收据，由后续命令按收据继续核对。

`CLIENT_CHANGE_ROLLBACK_FAILED` 表示追加客户端时远端回滚没有完成。期望的配置已经在服务器上时，之后的 `--apply` 只补写本地文件，计划动作是 `finish-client`，不会再追加一个 UUID。不要手工删除客户端变更 journal。命令在确认配置已回到追加前的基线时会自己清除它；期望配置已经在服务器上时，journal 要留下来，下次 `--apply` 才能走 `finish-client`。

## harden 返回 partial

`routequay harden --apply` 在退出码为 0 且状态为 `hardened` 或 `unchanged` 时，才表示这次应用已经核对通过。

2026-11-30，检出目录中的 CLI 在一台 Debian 测试节点上执行一次 `harden --apply --json`，返回退出码 3，`status` 为 `partial`，`changed` 为 `true`，代码为 `HARDEN_XRAY_PORT_NOT_LISTENING`，结果里没有 `rollback`。请按这个结果记录。随后的 `status` 退出码为 0，节点为 `managed`，SSH 可达，Xray 为 `active`，`diskMatchesRunning` 为 `true`，已有客户端 ref 仍在。再执行的 `harden --plan` 退出码为 0，没有阻塞，也没有剩余动作；nftables 策略为 `drop`，来源限制已经完成，`sshKeyOnly` 和 `sandbox` 为 `unchanged`。交互 SSH 随后仍然可用，已有客户端通过了上面的出口自检。

一种尚未单独证明的解释是：与沙箱有关的 Xray 重启有一个短窗口，事后检查当时没有看到监听，服务随后恢复。这与当前版本保守报告未监听端口的行为相符。看到 `partial` 时，先用 `status`、`harden --plan`、SSH 和本节的出口自检重新核对。不要立刻再次执行 `--apply`，也不要手改主机防火墙。

`harden --plan` 在网段有效且 SSH 可达时，可以是干净的：nftables 后端、没有阻塞、动作只追加。主机上需要已经有发行版的 nftables，后端才会被看见。`harden` 不安装防火墙软件包。非 root 的交互式 `nft` 找不到，不能单独当成产品故障，因为加固以 root 或 `sudo -n` 运行，常见路径是 `/usr/sbin/nft`。

2026-12-07（Asia/Shanghai）Ubuntu 测试节点上一次授权的 `harden --apply` 退出码 0，状态 `hardened`，`changed` 为 `true`，策略 `drop`，随后 SSH 与 `status` 仍正常。这不改写 2026-11-30 的 Debian `partial`。隔离自检前先临时关闭占用默认路由的 TUN 和系统代理，测完再打开。这种超时不能据此断定 `harden` 失败。`setup` 不修改防火墙或 SSH。需要时另执行 `harden --plan` 或 `harden --apply`。
