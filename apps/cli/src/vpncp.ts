#!/usr/bin/env node
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importMigration, inspectMigration, packMigration, type MigrateView } from '../../../packages/core/src/migrate.ts';
import { AdoptionError, createOpenSshTransport, runAdoption, runClientGroups, type AdoptionOptions, type AdoptionResult, type AdoptionTransport, type ClientGroupCommand } from '../../../packages/core/src/xray-adoption.ts';
import { isGroupName } from '../../../packages/core/src/client-groups.ts';
import { isLocalLabel } from '../../../packages/core/src/xray-client.ts';
import { InstallLayoutError, resolveStateRoot } from '../../../packages/core/src/install-layout.ts';
import { applyOperatorSshAlias, initOperatorConfig, operatorConfigPath, operatorSshFiles, readOperatorConfig } from '../../../packages/core/src/operator-config.ts';
import { isCliExportFormat } from '../../../packages/exporters/src/client-connection.ts';
import { createInstallTransport, runSetup, type SetupOptions } from '../../../packages/core/src/xray-install.ts';
import { realityServerNameCode, realityTargetCode } from '../../../packages/core/src/xray-inbound.ts';
import { canonicalCidr, HardenApplyError, mergeCidrs, runHarden, type HardenCommand } from '../../../packages/core/src/host-harden.ts';
import { operatorAllowCidrs } from '../../../packages/core/src/operator-config.ts';
import { hysteriaUdpCloudNote, hysteriaUserRefPattern, parseInstallStack, HysteriaConfigError } from '../../../packages/core/src/xray-hysteria.ts';
import { runHysteriaAttach, type HysteriaAttachCommand } from '../../../packages/core/src/xray-hysteria-attach.ts';
import { createInterface } from 'node:readline/promises';

export const help = `routequay — 通过 OpenSSH 接管现有 Xray

正式命令是 routequay。vpncp 调用同一程序，保留为兼容入口。

  routequay setup <node> [--ssh <Host>] [--plan | --apply] [--port 8443] [--json]
  routequay setup <node> [--stack reality|hysteria2|reality+hysteria2] [--hysteria2-port <n>] [--hysteria2-server-name <域名>] [--hysteria2-cert <文件>] [--hysteria2-key <文件>] [--hysteria2-name <email>]
  routequay hysteria2 <node> [--plan | --apply] --port <n> --server-name <域名> --cert <文件> --key <文件> [--user <email>] [--ca <证书>]
  routequay harden <node> [--ssh <Host>] [--cidr <网段>] [--plan | --apply] [--json]
  routequay status <node> [--ssh <Host>] [--json]
  routequay endpoint <node> --host <new-host> [--json]
  routequay export <node> --to v2rayn|vless-qr|mihomo-provider|mihomo-profile|sing-box|hysteria2|hysteria2-qr|mihomo-dual [--client <ref> | --hysteria2-user hysteria2-N-user-N | --group <name>] [--hysteria2-ca <证书>] [--out <path>] [--json]
  routequay pull <node> [--ssh <Host>] [--client <ref> | --group <name>] [--out <目录>] [--json]
  routequay add-client <node> [--ssh <Host>] [--inbound inbound-N] [--name <email>] [--owner <标签>] [--remark <备注>] [--plan | --apply] [--json]
  routequay inbound <node> [--ssh <Host>] [--inbound inbound-N] [--port <n>] [--server-name <SNI>] [--reality-target <host:port>] [--plan | --apply] [--json]
  routequay group <node> list [--json]
  routequay group <node> create <name> [--json]
  routequay group <node> rename <name> <new-name> [--json]
  routequay group <node> remove <name> [--json]
  routequay group <node> add-member <name> --client <ref> [--json]
  routequay group <node> remove-member <name> --client <ref> [--json]
  routequay init-config
  routequay migrate pack [--out <文件>] [--include-ssh --ssh-file <文件>] [--data-dir <path>] [--json]
  routequay migrate inspect <归档> [--json]
  routequay migrate import <归档> [--plan | --apply] [--replace] [--include-ssh] [--data-dir <path>] [--json]

默认 SSH Host 与 node 同名；接管后复用已保存的 Host。
若用户配置里的节点写了 sshAlias，且命令没有 --ssh，则用该别名。
ssh.configPath 会作为 ssh -F 传给 ssh -G 和随后的连接。指定 -F 后，OpenSSH 使用该文件，不再读取系统级 ssh_config。省略 configPath 则不传 -F。
节点 identityFile 只写密钥路径。实际连接追加 ssh -i 和 IdentitiesOnly=yes，从而设置 IdentityFile；ssh -G 不带 -i，也不读取密钥内容。省略 identityFile 则不传 -i。
host、user、port、knownHostsPath、authMethod 仍只作校验和记录。主机、用户和端口以 ssh -G 为准，并由命令行固定。
BatchMode=yes、StrictHostKeyChecking=yes、ForwardAgent=no、ClearAllForwardings=yes 固定在命令行上，配置文件不能改松。
这两个路径必须是已存在的普通文件，不能是符号链接。POSIX 上密钥文件不能对组或其他用户可读。空的或过大的密钥和配置文件也会被拒绝。上述情况都在启动 ssh 之前失败，终端只给出错误码。
init-config 在用户数据目录创建 config.json。文件已存在时拒绝覆盖，退出码 2，并且只打印路径。init 是同一命令。
模板不包含 ssh.configPath 和 identityFile。需要时再写自己机器上已经存在的路径；用不到就不要加。占位路径不会被传给 ssh。
migrate 只在本机打包、查看或导入已有本地状态。不连接节点，不修改远端 Xray、防火墙或云安全组，不上传归档，也不生成订阅地址。安装、更新和卸载不会调用它，两处数据根也不会自动迁移。
pack 写入私有 .tar.gz。省略 --out 时，文件是当前数据根下的 local/private/migrate/routequay-state.tar.gz。该文件已存在时拒绝覆盖。--out 若已是目录，则在该目录写入同名文件，且不新建这个目录。
归档包含这条命令正在读取的操作员配置（文件不存在则没有这一项），以及当前数据根里允许的节点状态、客户端元数据、分组、现行导出、证书指纹和快照。进行中的客户端、入站、Hysteria2 和安装 journal，以及锁、临时文件，都不打进包。
默认不包含 SSH 客户端文件。SSH 客户端配置、known_hosts 和私钥仍要单独准备，除非同时使用 --include-ssh 和 --ssh-file。--ssh-file 可重复，只接受普通文件，不接受符号链接。导入这些文件必须再次给出 --include-ssh，并且按文件名写入当前用户的 .ssh 目录。不生成密钥，不打印文件内容。未再次给出 --include-ssh 时不改写路径，并跳过这些成员。给出之后，操作员配置里的 identityFile、ssh.configPath、knownHostsPath，以及导入的 SSH 配置中 IdentityFile、UserKnownHostsFile、CertificateFile 的取值，只有基本名与已导入文件相同才会改到本次写入的文件。其它内容，包括 Include，保持原样。
inspect 只列出相对路径、字节数和种类。
import 把节点文件写入当前数据根，把操作员配置写回这条命令使用的配置路径。--plan 不写文件。--plan 与 --apply 不能同时使用。非交互或 --json 必须带 --apply。已有内容不同的文件，包括节点状态，默认整次导入都不写入；确认替换时加 --replace。内容相同则保留并重新收紧权限。
setup 接管已有实例；干净 Debian 13 / Ubuntu 24.04 LTS 可安装固定 Xray 26.11.9。
自动识别架构、systemd、包管理器及文件权限能力；缺依赖时停止，不自动安装包。
空机交互模式展示计划并确认一次；非交互安装必须指定 --apply。
--plan 严格只读。端口默认 8443，客户端名 client-1，可覆盖以下参数。
--client-name <name> --server-name <SNI> --reality-target <host:port>
--version <受支持版本> --ready-timeout <秒>，默认就绪等待 30 秒。
安装参数仅用于空机，已有实例保留原配置与身份。
REALITY 默认 www.cloudflare.com:443，执行前验证 TLS1.3 与证书，失败则停止。
默认 setup 仍只安装 Xray VLESS/REALITY（TCP）。省略 --stack 等于 reality。只有显式 --stack hysteria2 或 --stack reality+hysteria2 才会在同一个 Xray 26.11.9 进程里增加 Hysteria2（UDP）。不安装单独的 Hysteria 或 sing-box 守护进程。不改固定版本，不改 minClientVer，不削弱 REALITY。
Hysteria2 需要操作员提供的证书文件和域名。不申请 ACME，也不根据网络探测自动选择协议。证书路径和私钥不进入计划文本。终端只打印路径。
已接管节点上追加 Hysteria2 使用 routequay hysteria2，不要用 setup。--plan 只读。非交互或 --json 必须带 --apply。这条命令不改已有 REALITY 入站，不调用 harden，也不创建、覆盖或删除云安全组。先在云安全组追加 UDP 端口，不要删除已有 TCP 放行。主机防火墙仍只通过 harden --plan；harden --apply 需要另一次确认，并且只追加。
--to hysteria2 写本地 URI 文件。--to hysteria2-qr 写同一条链接的离线二维码 PNG。链接查询参数含 sni、alpn 和官方 pinSHA256（叶子证书 SHA-256）。不写 insecure。--to mihomo-dual 写一份同时包含 TCP/REALITY 与 UDP/Hysteria2 的 Mihomo profile，组类型是 select。引用是 hysteria2-N-user-N，用 --hysteria2-user 选择。分组仍然只用 inbound-N-client-N。拿不到叶子证书指纹时，这三种导出都是 HYSTERIA2_CERT_UNAVAILABLE，不会写出不带钉的文件。
这三种导出与其它 --to 一样：内容相同则保留，内容不同则返回 OUTPUT_EXISTS，不覆盖。pull 会覆盖同名现行文件。已有文件不会再被报成 EXPORT_FORMAT_UNSUPPORTED。
Mihomo 当前的 Hysteria2 出站用 fingerprint 做证书固定，ca 和 ca-str 已从该出站去掉。skip-cert-verify 保持 false。默认的 export、pull，以及安装或 hysteria2 --apply 的带回，使用探测读到的服务器证书（Xray 正在使用的叶子证书）的 SHA-256，不需要 --hysteria2-ca。早先写成、没有 fingerprint 或 pinSHA256 的文件与新内容不同：export 返回 OUTPUT_EXISTS，不覆盖；要换成带指纹的文件再执行 pull，或用 --out 写到新路径。2026-12-06（Asia/Shanghai）v2rayN 已导入带 pinSHA256 的默认导出 URI 和二维码，证书指纹栏有值，延迟大约 230 ms，并完成一次 Cloudflare 测速。更早没有 pinSHA256 的链接能导入，但指纹栏为空，延迟为 -1，实际使用报 x509: certificate signed by unknown authority。v2rayN 可能在已有证书钉时自己打开跳过证书验证；链接仍然不写 insecure，Xray 路径使用 pinnedPeerCertSha256。Fingerprint 下拉是 uTLS 预设，不是证书哈希，留空即可。FlClash 请文件导入 mihomo-dual 或 mihomo-profile；桌面扫码会在解析前以 MissingPluginException 失败，把 mihomo-provider 当成整份配置时可能没有代理选项。同日一次测速不是基准，不能写成 Hysteria2 或 UDP 总是更快。详见测试说明。--hysteria2-ca 或 hysteria2 --ca 只改这一次所钉的证书。终端仍然只打印路径。
endpoint 仅显式更新已接管节点的连接地址；使用原地址的可信 SSH 主机密钥，要求配置及运行状态一致。
endpoint 不改已有本地文件，也不改 SSH 配置和历史安装日志。
需要新地址的现行文件时再执行 pull。pull 会覆盖节点目录里的同名现行文件。
若要留下旧地址副本，请先把文件复制出去，或使用 export --out 写到其他路径；pull 不改那些路径。
export 写入一种私有文件，不在终端显示 URI、YAML、JSON、UUID、公钥或 shortId。
pull 一次写回五种现行文件：VLESS URI、VLESS 二维码 PNG、Mihomo provider、Mihomo profile、sing-box JSON。终端只打印目录和路径。
成功的空机安装，以及接管已有实例且本地状态发生变化时，会自动做同样的带回。状态未变化时不改这些文件。
pull 的同名现行文件：内容相同则保留并重新收紧权限；内容不同则覆盖。符号链接直接拒绝。
单次 export 在内容不同时仍拒绝并返回 OUTPUT_EXISTS。export 本身不会覆盖已有文件。
单次 export（含 hysteria2、hysteria2-qr、mihomo-dual）的 --out 如果已经是目录，就在该目录里写入这种格式的默认文件名，并把目录收紧为仅当前用户可访问。命令不会为了这条路径新建目录。路径还不存在时，--out 仍是文件路径，它的父目录必须已经存在。pull 与 --group 的 --out 仍必须是已存在的目录。
多客户端时 pull 与 export 都要用 status 返回的 ref 选择，或用 --group 选择一个本机分组。自动带回也不会猜测客户端；此时请再执行 pull --client <ref>。
add-client 在已经接管的节点上追加一个人或一台设备。同一个入站继续共用端口和 REALITY 参数；新的 UUID 只作为 clients[] 的新条目。已有客户端的 UUID 保持不变，不会顺带轮换私钥、shortId、SNI、端口或 minClientVer。
只有一个受支持的入站时可以省略 --inbound。有多个入站时必须写 status 同一套编号里的 inbound-N。--name 是写入服务器的 email，省略时使用 client-N。--owner 和 --remark 只写在本地元数据里，不上传，也不出现在终端输出。
--plan 只读，不重启服务，也不写文件。非交互执行必须带 --apply；交互执行会确认一次。确认后重启 xray，并在私有目录写下这个新客户端的五种现行文件。终端只打印路径。
追加之后节点上会有多个客户端。之后的 pull 和 export 必须显式带上 --client inbound-N-client-N，或带上 --group。status 仍列出这些 ref，并列出本机分组。
inbound 在已经接管的首装入站上修改 REALITY 的 SNI、握手目标，或监听端口。只接受标签 vpncp-reality；其它入站会拒绝。只有一个这样的入站时可以省略 --inbound。--server-name 写入唯一的 serverNames。--reality-target 写入该入站已经使用的 target 或 dest；首装配置使用 target。--port 只改监听端口，校验与空机 setup --port 相同。--port 不能与 --server-name 或 --reality-target 同时使用。至少给出这三个参数中的一个。不接受原始 JSON。改 SNI 或握手目标时，不改监听地址、监听端口、私钥、shortId、flow、客户端 UUID 或 minClientVer。改端口时，不改监听地址、私钥、shortId、flow、serverNames、target 或 dest、客户端 UUID 或 minClientVer。
--plan 只读。--plan 与 --apply 不能同时使用。交互终端确认一次；非交互或 --json 必须带 --apply。
改 SNI 或握手目标时，执行前用与空机安装相同的主机名和 host:port 规则校验，并在写入前用 OpenSSL 检查 TLS 1.3、证书主机名和 ALPN h2。检查失败则不写入。改端口时不做这项 TLS 预检，因为握手目标不变。
确认后的应用会重启 xray；若重启失败则回滚配置。成功后自动带回该入站上每个客户端的现行文件，终端只打印路径。
不调用 harden，也不修改防火墙或云安全组。setup 和 add-client 仍然不会在已有节点上修改这些字段。改端口的计划会说明：先在云安全组追加新端口，先不要删除旧放行；主机防火墙只通过 harden --plan（--apply 需要另一次明确确认；harden 只追加，旧端口规则可以保留）；然后再 inbound --apply --port。新端口确认可用之后，旧端口由操作员自己收紧或删除。这条命令不删除那些规则。
期望的配置已经在服务器上时，之后的 --apply 只补写本地文件，计划动作是 finish-inbound。不要手工删除入站变更 journal。
group 只在本机维护分组，文件是私有数据目录下的 local/private/cli-nodes/<node>/groups.local.json。分组名由操作员自己决定，例如 self 或 friend-a。程序不内置家人、同学或朋友这类分类。成员只写 status 使用的 inbound-N-client-N。添加成员时对照本机已接管状态里的 ref，不连接服务器。分组不上传，也不执行流量、到期、启停或远程删除。remove 只删除这条本地分组，不删除远程客户端，也不改 UUID。文件不存在表示还没有分组。文件残缺、字段多余或无法解析时命令失败，代码是 GROUP_STORE_INVALID，并且不改写该文件。终端和 --json 只打印分组名、ref 和文件路径。
status 列出每个分组的名字和成员 ref。export 与 pull 加上 --group <name> 时，为该分组里的每个成员分别写入现行文件，仍然只打印路径。这不会生成分组订阅地址，也不会把多个客户端合成一个公开文件。--group 与 --client 不能同时使用。带 --group 时，export 的 --out 必须是已经存在的目录。
--to v2rayn 写 VLESS URI（.vless.txt）。--to vless-qr 离线生成同一条 URI 的 PNG 二维码（.vless.png）。
--to mihomo-provider 只写 proxies 列表。--to mihomo-profile 写最小配置：一个节点、一个 select 组、一条 MATCH；不开启 TUN，不改系统 DNS。
mihomo YAML 的 reality-opts 写入 support-x25519mlkem768；已在 Mihomo 1.19.33/1.19.34 对接 Xray 26.11.9 REALITY 的实测中验证为必需，不保证所有客户端组合。
--to sing-box 写官方 sing-box JSON（.sing-box.json）：一个 VLESS 出站、一个 selector、route.final 指向该 selector。不写入站，不开启 TUN，不改 DNS。
sing-box 的 reality 只写官方字段 enabled、public_key、short_id，并启用 utls 指纹 chrome。network 为 tcp。packet_encoding 写空字符串，因为 sing-box 1.14.4 省略该字段时会启用 xudp。
sing-box 没有与 support-x25519mlkem768 对应的官方字段，也不写 curve_preferences。官方稳定版 1.14.4 在 REALITY 客户端代码里去掉 X25519MLKEM768；这不是配置项。未做 sing-box 握手验证。
默认 chrome 指纹。服务器 network 为 raw 时仍导出 tcp。Mihomo 不写 udp 与 packet-encoding。
setup、status、endpoint、pull、add-client 与 inbound 不修改防火墙或 SSH 配置。
harden 是单独的主机加固命令。--plan 只读。非交互或 --json 必须带 --apply 才会改主机。不能同时使用 --plan 和 --apply。
默认只做三件事：按来源限制的主机防火墙（优先 nftables；仅当 ufw 或 firewalld 已经是活动防火墙时才改用它）、SSH 仅密钥，以及 Xray 的 systemd 沙箱。
不安装、不启用 unattended-upgrades、logrotate、Lynis、vnStat、sysstat、mtr、iperf3 或 Fail2ban。SSH 已按来源限制时不启用 Fail2ban。
不配置 CrowdSec、AppArmor、AIDE、auditd、Netdata、Prometheus 或 Grafana，也不创建、覆盖或删除云安全组规则。
--cidr 可重复，也可写在本机配置的 allowCidrs。网段必须由操作员给出。只追加放行，不删除已有放行。
当前 SSH 来源不在已有放行或本次网段内时拒绝执行。Xray 端口来自已接管配置里的托管入站，不另写端口清单。
这些文件默认写在私有数据目录下的 local/private/cli-nodes/<node>/。
pull 的 --out 必须是已经存在的目录，命令会把它收紧为仅当前用户可访问。
--data-dir <path> 只覆盖这一次命令的私有数据目录。开发目录默认仍使用仓库内的 local/private。
已安装副本的私有数据默认在用户主目录的 .routequay，不放在程序目录，更新和卸载也不会删除它。
退出码 0 完成，2 参数或不支持，3 基线/目标冲突，4 连接或本地 I/O 失败。
`;
export function parseArguments(args: string[]): SetupOptions {
  const [command, nodeId, ...flags] = args;
  if (!['setup', 'status', 'export', 'endpoint', 'pull', 'add-client', 'inbound'].includes(command) || !nodeId || nodeId.startsWith('-')) throw new AdoptionError('USAGE');
  const options: SetupOptions = { command: command as AdoptionOptions['command'], nodeId, to: 'v2rayn' };
  const seen = new Set<string>();
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (seen.has(flag)) throw new AdoptionError('DUPLICATE_OPTION');
    seen.add(flag);
    if (flag === '--json') options.json = true;
    else if (flag === '--data-dir') {
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      options.dataDir = value;
    }
    else if (flag === '--plan' && (command === 'setup' || command === 'add-client' || command === 'inbound')) options.plan = true;
    else if (flag === '--apply' && (command === 'setup' || command === 'add-client' || command === 'inbound')) options.apply = true;
    else if (flag === '--host' && command === 'endpoint') {
      const value = flags[++i];
      if (!value || !/^[a-zA-Z0-9][a-zA-Z0-9.:_-]*$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      options.expectedHost = value;
    }
    else if (['--port', '--client-name', '--version', '--ready-timeout'].includes(flag)) {
      if (command !== 'setup' && !(command === 'inbound' && flag === '--port')) throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--port' || flag === '--ready-timeout') {
        if (!/^\d+$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
        if (flag === '--port') options.port = Number(value);
        else options.readyTimeout = Number(value);
      }
      if (flag === '--client-name') options.clientName = value;
      if (flag === '--version') options.version = value;
    }
    else if (flag === '--server-name' || flag === '--reality-target') {
      if (command !== 'setup' && command !== 'inbound') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--server-name') options.serverName = value;
      if (flag === '--reality-target') options.realityTarget = value;
    }
    else if (flag === '--inbound') {
      if (command !== 'add-client' && command !== 'inbound') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (!/^inbound-[1-9]\d*$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      options.inbound = value;
    }
    else if (['--name', '--owner', '--remark'].includes(flag)) {
      if (command !== 'add-client') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--name' && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      if ((flag === '--owner' || flag === '--remark') && !isLocalLabel(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      if (flag === '--name') options.name = value;
      if (flag === '--owner') options.ownerLabel = value;
      if (flag === '--remark') options.remark = value;
    }
    else if (flag === '--stack') {
      if (command !== 'setup') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      try { options.stack = parseInstallStack(value); }
      catch (error) {
        if (error instanceof HysteriaConfigError) throw new AdoptionError('OPTION_VALUE_INVALID');
        throw error;
      }
    }
    else if (flag === '--hysteria2-port') {
      if (command !== 'setup') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || !/^\d+$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      options.hysteria2Port = Number(value);
    }
    else if (['--hysteria2-server-name', '--hysteria2-cert', '--hysteria2-key', '--hysteria2-name'].includes(flag)) {
      if (command !== 'setup') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--hysteria2-name' && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      if (flag === '--hysteria2-server-name') options.hysteria2ServerName = value;
      if (flag === '--hysteria2-cert') options.hysteria2Cert = value;
      if (flag === '--hysteria2-key') options.hysteria2Key = value;
      if (flag === '--hysteria2-name') options.hysteria2Name = value;
    }
    else if (flag === '--hysteria2-user') {
      if (command !== 'export' && command !== 'pull') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || !hysteriaUserRefPattern.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      options.hysteria2User = value;
    }
    else if (flag === '--hysteria2-ca') {
      if (command !== 'setup' && command !== 'export' && command !== 'pull') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      options.hysteria2Ca = value;
    }
    else if (['--ssh', '--out', '--client', '--to', '--group'].includes(flag)) {
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      const artifactCommand = command === 'export' || command === 'pull';
      if (flag === '--to' && command !== 'export') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      if ((flag === '--out' || flag === '--client' || flag === '--group') && !artifactCommand) throw new AdoptionError('OPTION_NOT_APPLICABLE');
      if (flag === '--group' && !isGroupName(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
      if (flag === '--ssh') options.ssh = value;
      if (flag === '--out') options.out = value;
      if (flag === '--client') options.client = value;
      if (flag === '--to') options.to = value;
      if (flag === '--group') options.group = value;
    } else throw new AdoptionError('UNKNOWN_OPTION');
  }
  if (command === 'endpoint' && !options.expectedHost) throw new AdoptionError('ENDPOINT_CONFIRMATION_REQUIRED', 3);
  if (command === 'export' ? !isCliExportFormat(options.to) : options.to !== 'v2rayn') throw new AdoptionError('EXPORT_FORMAT_UNSUPPORTED');
  if (options.plan && options.apply) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (options.client && options.group) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (command === 'inbound' && options.port !== undefined && (options.serverName || options.realityTarget)) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (command === 'inbound' && options.port === undefined && !options.serverName && !options.realityTarget) throw new AdoptionError('INBOUND_CHANGE_REQUIRED');
  return options;
}
export function parseHardenArguments(args: string[]): HardenCommand {
  const [command, nodeId, ...flags] = args;
  if (command !== 'harden' || !nodeId || nodeId.startsWith('-')) throw new AdoptionError('USAGE');
  const options: HardenCommand = { command: 'harden', nodeId, cidrs: [] };
  const seen = new Set<string>();
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (flag !== '--cidr' && seen.has(flag)) throw new AdoptionError('DUPLICATE_OPTION');
    if (flag !== '--cidr') seen.add(flag);
    if (flag === '--json') options.json = true;
    else if (flag === '--plan') options.plan = true;
    else if (flag === '--apply') options.apply = true;
    else if (flag === '--data-dir' || flag === '--ssh' || flag === '--cidr') {
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--data-dir') options.dataDir = value;
      if (flag === '--ssh') options.ssh = value;
      if (flag === '--cidr') {
        try { options.cidrs.push(canonicalCidr(value)); }
        catch (error) {
          if (error instanceof AdoptionError && error.code === 'HARDEN_CIDR_UNRESTRICTED') throw error;
          throw new AdoptionError('OPTION_VALUE_INVALID');
        }
      }
    } else throw new AdoptionError('UNKNOWN_OPTION');
  }
  if (options.plan && options.apply) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (options.cidrs.length > 16) throw new AdoptionError('OPTION_VALUE_INVALID');
  options.cidrs = mergeCidrs([], options.cidrs);
  return options;
}
export function parseHysteriaArguments(args: string[]): HysteriaAttachCommand {
  const [command, nodeId, ...flags] = args;
  if (command !== 'hysteria2' || !nodeId || nodeId.startsWith('-')) throw new AdoptionError('USAGE');
  const options: HysteriaAttachCommand = { command: 'hysteria2', nodeId };
  const seen = new Set<string>();
  for (let i = 0; i < flags.length; i++) {
    const flag = flags[i];
    if (seen.has(flag)) throw new AdoptionError('DUPLICATE_OPTION');
    seen.add(flag);
    if (flag === '--json') options.json = true;
    else if (flag === '--plan') options.plan = true;
    else if (flag === '--apply') options.apply = true;
    else if (['--data-dir', '--ssh', '--port', '--server-name', '--cert', '--key', '--user', '--ca'].includes(flag)) {
      const value = flags[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--port') {
        if (!/^\d+$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
        options.port = Number(value);
      }
      if (flag === '--data-dir') options.dataDir = value;
      if (flag === '--ssh') options.ssh = value;
      if (flag === '--server-name') options.serverName = value;
      if (flag === '--cert') options.cert = value;
      if (flag === '--key') options.key = value;
      if (flag === '--user') {
        if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
        options.user = value;
      }
      if (flag === '--ca') options.ca = value;
    } else throw new AdoptionError('UNKNOWN_OPTION');
  }
  if (options.plan && options.apply) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (options.port === undefined || !options.serverName || !options.cert || !options.key) throw new AdoptionError('HYSTERIA2_PARAMETERS_REQUIRED');
  return options;
}
export function renderHardenResult(result: AdoptionResult): string {
  const cidrs = Array.isArray(result.cidrs) ? result.cidrs.filter((item): item is string => typeof item === 'string') : [];
  const ports = Array.isArray(result.xrayPorts) ? result.xrayPorts.filter((item): item is number => Number.isInteger(item)) : [];
  const udpPorts = Array.isArray(result.xrayUdpPorts) ? result.xrayUdpPorts.filter((item): item is number => Number.isInteger(item)) : [];
  const blockers = Array.isArray(result.blockers) ? result.blockers.filter((item): item is string => typeof item === 'string') : [];
  const lines = [
    `${result.nodeId} · ${result.status}`,
    `防火墙 ${result.backend ?? '未知'} · 策略 ${result.policy ?? '未知'}`,
    `SSH 端口 ${result.sshPort ?? '未知'} · 仅密钥 ${result.sshKeyOnly ?? '未知'}`,
    udpPorts.length
      ? `Xray TCP ${ports.join(', ') || '无'} · UDP ${udpPorts.join(', ')} · 沙箱 ${result.sandbox ?? '未知'}`
      : `Xray 端口 ${ports.join(', ') || '未知'} · 沙箱 ${result.sandbox ?? '未知'}`,
    `放行网段 ${cidrs.join(', ') || '未给出'}`,
    `当前会话已被覆盖 ${result.sshSourceCovered === true ? '是' : '否'} · 来源已收紧 ${result.sshSourceRestricted === true ? '是' : '否'}`,
    '云安全组 不修改 · Fail2ban 不启用'
  ];
  if (blockers.length) lines.push(`未执行 ${blockers.join(', ')}`);
  if (result.code) lines.push(`原因 ${result.code}`);
  return lines.join('\n');
}
const groupActions = ['list', 'create', 'rename', 'remove', 'add-member', 'remove-member'] as const;
export function parseGroupArguments(args: string[]): ClientGroupCommand & { dataDir?: string } {
  const [command, nodeId, action, ...rest] = args;
  if (command !== 'group' || !nodeId || nodeId.startsWith('-') || !groupActions.includes(action as typeof groupActions[number])) throw new AdoptionError('USAGE');
  const parsed: ClientGroupCommand & { dataDir?: string } = { nodeId, action: action as ClientGroupCommand['action'] };
  const positionals: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i]!;
    if (!flag.startsWith('-')) { positionals.push(flag); continue; }
    if (seen.has(flag)) throw new AdoptionError('DUPLICATE_OPTION');
    seen.add(flag);
    if (flag === '--json') continue;
    if (flag === '--data-dir' || flag === '--client') {
      const value = rest[++i];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--data-dir') parsed.dataDir = value;
      else {
        if (action !== 'add-member' && action !== 'remove-member') throw new AdoptionError('OPTION_NOT_APPLICABLE');
        if (!/^inbound-[1-9]\d*-client-[1-9]\d*$/.test(value)) throw new AdoptionError('OPTION_VALUE_INVALID');
        parsed.client = value;
      }
    } else throw new AdoptionError('UNKNOWN_OPTION');
  }
  const named = action === 'list' ? 0 : action === 'rename' ? 2 : 1;
  if (positionals.length !== named) throw new AdoptionError('USAGE');
  if (named >= 1 && !isGroupName(positionals[0]!)) throw new AdoptionError('OPTION_VALUE_INVALID');
  if (named === 2 && !isGroupName(positionals[1]!)) throw new AdoptionError('OPTION_VALUE_INVALID');
  if (named >= 1) parsed.name = positionals[0];
  if (named === 2) parsed.newName = positionals[1];
  if ((action === 'add-member' || action === 'remove-member') && !parsed.client) throw new AdoptionError('OPTION_VALUE_REQUIRED');
  return parsed;
}
export async function runAddClient(options: SetupOptions, root: string, transport: AdoptionTransport,
  confirm?: (preview: AdoptionResult) => Promise<boolean>): Promise<AdoptionResult> {
  if (options.plan) return runAdoption(options, root, transport);
  if (!options.apply) {
    const preview = runAdoption({ ...options, plan: true }, root, transport);
    if (preview.status !== 'planned') return preview;
    if (!confirm || !await confirm(preview)) throw new AdoptionError('CLIENT_APPROVAL_REQUIRED');
  }
  return runAdoption({ ...options, apply: true, plan: false }, root, transport);
}
export async function runInbound(options: SetupOptions, root: string, transport: AdoptionTransport,
  confirm?: (preview: AdoptionResult) => Promise<boolean>): Promise<AdoptionResult> {
  if (options.serverName && realityServerNameCode(options.serverName)) throw new AdoptionError('REALITY_TARGET_INVALID', 3);
  if (options.realityTarget && realityTargetCode(options.realityTarget)) throw new AdoptionError('REALITY_TARGET_INVALID', 3);
  if (options.plan) return runAdoption({ ...options, command: 'inbound', apply: false }, root, transport);
  if (!options.apply) {
    const preview = runAdoption({ ...options, command: 'inbound', plan: true, apply: false }, root, transport);
    if (preview.status !== 'planned') return preview;
    if (!confirm || !await confirm(preview)) throw new AdoptionError('INBOUND_APPROVAL_REQUIRED');
  }
  return runAdoption({ ...options, command: 'inbound', apply: true, plan: false }, root, transport);
}
export function renderHumanResult(result: AdoptionResult): string {
  const lines = [
    `${result.nodeId} · ${result.status}`,
    `SSH ${result.ssh} · Xray ${result.version ?? '未知'} · 服务 ${result.service}`,
    `检查时间 ${result.checkedAt}`,
    `客户端 ${(Array.isArray(result.clients) ? result.clients : []).join(', ') || '无'}`
  ];
  if (Array.isArray(result.hysteria2Users)) lines.push(`Hysteria2 ${result.hysteria2Users.filter((item): item is string => typeof item === 'string').join(', ') || '无'}`);
  appendGroupLines(lines, result);
  if (result.plan && typeof result.plan === 'object' && 'autoPullNote' in result.plan
      && typeof (result.plan as { autoPullNote?: unknown }).autoPullNote === 'string') {
    lines.push((result.plan as { autoPullNote: string }).autoPullNote);
  }
  if ('plan' in result) lines.push(JSON.stringify(result.plan, null, 2));
  if ('networkStatus' in result) lines.push(`网络验证 ${result.networkStatus}`);
  const outputFiles = Array.isArray(result.outputFiles) ? result.outputFiles : [];
  if (outputFiles.length) {
    if (typeof result.outputDirectory === 'string') lines.push(`私有目录 ${result.outputDirectory}`);
    for (const file of outputFiles) {
      if (file && typeof file === 'object' && 'path' in file && typeof file.path === 'string') lines.push(`私有导出 ${file.path}`);
    }
  } else if (result.outputFile) lines.push(`私有导出 ${result.outputFile}`);
  if (typeof result.metadataFile === 'string') lines.push(`本地标注 ${result.metadataFile}`);
  if (typeof result.format === 'string') lines.push(`导出格式 ${result.format}`);
  else if (Array.isArray(result.formats)) lines.push(`带回格式 ${result.formats.join(', ')}`);
  if (result.code) lines.push(`原因 ${result.code}`);
  lines.push(`未验证 ${(Array.isArray(result.unverified) ? result.unverified : []).join(', ')}`);
  return lines.join('\n');
}
function groupLabel(group: unknown): string | undefined {
  if (!group || typeof group !== 'object') return undefined;
  const record = group as { name?: unknown; members?: unknown };
  if (typeof record.name !== 'string' || !Array.isArray(record.members)) return undefined;
  const members = record.members.filter((member): member is string => typeof member === 'string');
  return `分组 ${record.name}${members.length ? ' · ' + members.join(', ') : ''}`;
}
function appendGroupLines(lines: string[], result: AdoptionResult): void {
  if (typeof result.group === 'string' && !Array.isArray(result.groups)) {
    const members = Array.isArray(result.members) ? result.members.filter((member): member is string => typeof member === 'string') : [];
    lines.push(`分组 ${result.group}${members.length ? ' · ' + members.join(', ') : ''}`);
  }
  if (!Array.isArray(result.groups)) return;
  if (!result.groups.length) lines.push('分组 无');
  for (const group of result.groups) {
    const line = groupLabel(group);
    if (line) lines.push(line);
  }
}
function renderMigrate(result: MigrateView): string {
  const sshText = { omitted: '未包含', included: '包含', skipped: '已跳过', imported: '已导入', absent: '归档中没有' }[result.sshClientFiles];
  const lines = [`迁移 ${result.status}`];
  if (result.archive) lines.push(`归档 ${result.archive}`);
  lines.push(`操作员配置 ${result.includesOperatorConfig ? '包含' : '不含'}`);
  lines.push(`SSH 客户端文件 ${sshText}`);
  lines.push(result.nodes.length ? `节点 ${result.nodes.join(', ')}` : '节点 无');
  for (const member of result.members) {
    if (member.kind === 'manifest') continue;
    const action = member.action ? ` · ${member.action}` : '';
    const key = member.containsPrivateKey ? ' · 含私钥材料' : '';
    lines.push(`${member.path} · ${member.kind} · ${member.bytes}${action}${key}`);
  }
  if (typeof result.sshReferencesRewritten === 'number' && result.sshReferencesRewritten > 0) {
    lines.push(`SSH 路径改写 ${result.sshReferencesRewritten}`);
  }
  if (result.conflicts.length) lines.push(`冲突 ${result.conflicts.join(', ')}`);
  if (result.nodeStateConflicts.length) lines.push(`节点状态冲突 ${result.nodeStateConflicts.join(', ')}`);
  if (result.omitted?.length) lines.push(`未打包 ${result.omitted.map(item => item.path).join(', ')}`);
  if (result.omittedUnlisted) lines.push(`未列出的文件 ${result.omittedUnlisted}`);
  lines.push('未输出机密原文');
  lines.push('未连接节点');
  if (result.code) lines.push(`原因 ${result.code}`);
  return lines.join('\n');
}
function migrateExit(result: MigrateView): number {
  if (result.code === 'MIGRATE_REPLACE_REQUIRED' || result.code === 'NODE_BUSY') return 3;
  if (result.code === 'NODE_LOCK_CLEANUP_FAILED') return 4;
  return result.code ? 2 : 0;
}
function parseMigrateArguments(args: string[]) {
  if (args[0] !== 'migrate') throw new AdoptionError('USAGE');
  const action = args[1];
  if (action !== 'pack' && action !== 'inspect' && action !== 'import') throw new AdoptionError('USAGE');
  const parsed = { action, json: false, plan: false, apply: false, replace: false, includeSsh: false, sshFiles: [] as string[], out: undefined as string | undefined, dataDir: undefined as string | undefined, archive: undefined as string | undefined };
  const seen = new Set<string>();
  for (let index = 2; index < args.length; index += 1) {
    const flag = args[index]!;
    if (!flag.startsWith('-')) {
      if (parsed.archive || action === 'pack') throw new AdoptionError('USAGE');
      parsed.archive = flag;
      continue;
    }
    if (flag !== '--ssh-file' && seen.has(flag)) throw new AdoptionError('DUPLICATE_OPTION');
    if (flag !== '--ssh-file') seen.add(flag);
    if (flag === '--json') parsed.json = true;
    else if (flag === '--plan' || flag === '--apply' || flag === '--replace') {
      if (action !== 'import') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      if (flag === '--plan') parsed.plan = true;
      if (flag === '--apply') parsed.apply = true;
      if (flag === '--replace') parsed.replace = true;
    } else if (flag === '--include-ssh') {
      if (action === 'inspect') throw new AdoptionError('OPTION_NOT_APPLICABLE');
      parsed.includeSsh = true;
    } else if (flag === '--ssh-file' || flag === '--out' || flag === '--data-dir') {
      const value = args[++index];
      if (!value || value.startsWith('-')) throw new AdoptionError('OPTION_VALUE_REQUIRED');
      if (flag === '--ssh-file') {
        if (action !== 'pack') throw new AdoptionError('OPTION_NOT_APPLICABLE');
        parsed.sshFiles.push(value);
      }
      if (flag === '--out') {
        if (action !== 'pack') throw new AdoptionError('OPTION_NOT_APPLICABLE');
        parsed.out = value;
      }
      if (flag === '--data-dir') {
        if (action === 'inspect') throw new AdoptionError('OPTION_NOT_APPLICABLE');
        parsed.dataDir = value;
      }
    } else throw new AdoptionError('UNKNOWN_OPTION');
  }
  if (parsed.plan && parsed.apply) throw new AdoptionError('CONFLICTING_OPTIONS');
  if (parsed.sshFiles.length && !parsed.includeSsh) throw new AdoptionError('MIGRATE_SSH_OPT_IN_REQUIRED');
  if (parsed.includeSsh && action === 'pack' && parsed.sshFiles.length === 0) throw new AdoptionError('MIGRATE_SSH_FILE_REQUIRED');
  if (action !== 'pack' && !parsed.archive) throw new AdoptionError('USAGE');
  return parsed;
}
function sshClientDirectory(env: NodeJS.ProcessEnv): string {
  const home = env.HOME?.trim() || env.USERPROFILE?.trim();
  return join(home ? resolve(home) : homedir(), '.ssh');
}
export function renderGroupResult(result: AdoptionResult): string {
  const lines = [`${result.nodeId} · ${result.status}`, `检查时间 ${result.checkedAt}`];
  if (typeof result.groupFile === 'string') lines.push(`本地分组 ${result.groupFile}`);
  appendGroupLines(lines, result);
  if (result.code) lines.push(`原因 ${result.code}`);
  return lines.join('\n');
}
export async function main(args = process.argv.slice(2), env: NodeJS.ProcessEnv = process.env): Promise<number> {
  if (args.includes('--help') || args.length === 0) { console.log(help); return 0; }
  try {
    const programRoot = fileURLToPath(new URL('../../../', import.meta.url));
    if (args[0] === 'group') {
      const groupCommand = parseGroupArguments(args);
      const config = readOperatorConfig(operatorConfigPath(env));
      const root = resolveStateRoot(programRoot, { dataDir: groupCommand.dataDir, configuredDataDir: config?.dataDir, env });
      const result = runClientGroups(groupCommand, root);
      console.log(args.includes('--json') ? JSON.stringify(result) : renderGroupResult(result));
      return result.code ? (['completed-cleanup-failed', 'cleanup-failed'].includes(String(result.status)) ? 4 : 2) : 0;
    }
    if (args[0] === 'harden') {
      const hardenCommand = parseHardenArguments(args);
      const config = readOperatorConfig(operatorConfigPath(env));
      const command = applyOperatorSshAlias(hardenCommand, config);
      command.cidrs = mergeCidrs(operatorAllowCidrs(config, command.nodeId), hardenCommand.cidrs);
      const root = resolveStateRoot(programRoot, { dataDir: command.dataDir, configuredDataDir: config?.dataDir, env });
      const confirm = process.stdin.isTTY && !command.json && !command.plan && !command.apply ? async (plan: AdoptionResult) => {
        console.log(renderHardenResult(plan));
        console.log('将只追加防火墙放行，不删除已有放行，也不修改云安全组。');
        console.log('SSH 仅在当前会话已是公钥登录时改为仅密钥。Xray 沙箱若未能恢复会回滚。');
        const prompt = createInterface({ input: process.stdin, output: process.stdout });
        try { return /^y(?:es)?$/i.test((await prompt.question('执行此加固计划？[y/N] ')).trim()); }
        finally { prompt.close(); }
      } : undefined;
      const result = await runHarden(command, root, undefined, confirm);
      console.log(command.json ? JSON.stringify(result) : renderHardenResult(result));
      return result.code ? (result.status === 'unsupported' ? 2 : 4) : 0;
    }
    if (args[0] === 'hysteria2') {
      const hysteriaCommand = parseHysteriaArguments(args);
      const config = readOperatorConfig(operatorConfigPath(env));
      const command = applyOperatorSshAlias(hysteriaCommand, config);
      const root = resolveStateRoot(programRoot, { dataDir: command.dataDir, configuredDataDir: config?.dataDir, env });
      const confirm = process.stdin.isTTY && !command.json && !command.plan && !command.apply ? async (plan: AdoptionResult) => {
        console.log(`将在已接管节点追加 UDP ${plan.plan && typeof plan.plan === 'object' ? (plan.plan as { port?: number }).port ?? '' : ''} Hysteria2。`);
        console.log('已有 REALITY 入站保持不变。不修改防火墙或 SSH，也不创建、覆盖或删除云安全组。');
        console.log(hysteriaUdpCloudNote);
        const prompt = createInterface({ input: process.stdin, output: process.stdout });
        try { return /^y(?:es)?$/i.test((await prompt.question('执行此 Hysteria2 计划？[y/N] ')).trim()); }
        finally { prompt.close(); }
      } : undefined;
      const result = await runHysteriaAttach(command, root, createOpenSshTransport(operatorSshFiles(config, command.nodeId)), confirm);
      console.log(command.json ? JSON.stringify(result) : renderHumanResult(result));
      return result.code ? (['hysteria2-added-local-handoff-failed'].includes(String(result.status)) ? 4 : 2) : 0;
    }
    if (args[0] === 'migrate') {
      const command = parseMigrateArguments(args);
      const configPath = operatorConfigPath(env);
      const config = readOperatorConfig(configPath);
      const root = resolveStateRoot(programRoot, { dataDir: command.dataDir, configuredDataDir: config?.dataDir, env });
      const sshDirectory = sshClientDirectory(env);
      const print = (result: MigrateView) => {
        console.log(command.json ? JSON.stringify(result) : renderMigrate(result));
        return migrateExit(result);
      };
      if (command.action === 'pack') {
        return print(packMigration({
          dataRoot: root, operatorConfigPath: configPath, outputPath: command.out, includeSsh: command.includeSsh, sshFiles: command.sshFiles
        }));
      }
      if (command.action === 'inspect') return print(inspectMigration(command.archive!));
      const preview = importMigration({
        archivePath: command.archive!, dataRoot: root, operatorConfigPath: configPath, sshDirectory,
        replace: command.replace, includeSsh: command.includeSsh, apply: false
      });
      if (command.plan) return print(preview);
      if (preview.conflicts.length && !command.replace) {
        return print(importMigration({
          archivePath: command.archive!, dataRoot: root, operatorConfigPath: configPath, sshDirectory,
          replace: false, includeSsh: command.includeSsh, apply: true
        }));
      }
      let apply = command.apply;
      if (!apply) {
        if (process.stdin.isTTY && !command.json) {
          console.log(renderMigrate(preview));
          console.log('将只写入本机。不连接节点，不修改远端 Xray、防火墙或云安全组。');
          const prompt = createInterface({ input: process.stdin, output: process.stdout });
          try { apply = /^y(?:es)?$/i.test((await prompt.question('执行此导入？[y/N] ')).trim()); }
          finally { prompt.close(); }
        }
        if (!apply) {
          const refused: MigrateView = { ...preview, status: 'refused', changed: false, code: 'MIGRATE_APPROVAL_REQUIRED' };
          console.log(command.json ? JSON.stringify(refused) : renderMigrate(refused));
          return 2;
        }
      }
      return print(importMigration({
        archivePath: command.archive!, dataRoot: root, operatorConfigPath: configPath, sshDirectory,
        replace: command.replace, includeSsh: command.includeSsh, apply: true
      }));
    }
    if (args[0] === 'init-config' || args[0] === 'init') {
      if (args.slice(1).some(arg => arg !== '--json')) throw new AdoptionError('UNKNOWN_OPTION');
      const configPath = initOperatorConfig(programRoot, operatorConfigPath(env));
      console.log(args.includes('--json') ? JSON.stringify({ path: configPath }) : configPath);
      return 0;
    }
    const options = parseArguments(args);
    const config = readOperatorConfig(operatorConfigPath(env));
    const command = applyOperatorSshAlias(options, config);
    const sshFiles = operatorSshFiles(config, command.nodeId);
    const root = resolveStateRoot(programRoot, { dataDir: command.dataDir, configuredDataDir: config?.dataDir, env });
    const transport = createOpenSshTransport(sshFiles);
    const confirmInbound = process.stdin.isTTY && !options.json && !options.plan && !options.apply ? async (preview: AdoptionResult) => {
      const plan = preview.plan && typeof preview.plan === 'object' ? preview.plan as {
        action?: string; change?: string; inbound?: string; listenPort?: number; autoPullNote?: string
      } : {};
      if (plan.change === 'port' && plan.action === 'update-inbound') {
        console.log(`将把 ${plan.inbound ?? ''} 的监听端口改为 ${plan.listenPort ?? ''}。`);
        console.log('监听地址、私钥、shortId、flow、serverNames、握手目标、客户端 UUID 和 minClientVer 保持不变。');
      } else if (plan.change === 'port' && plan.action === 'finish-inbound') {
        console.log(`入站 ${plan.inbound ?? ''} 的监听端口已在服务器上。确认后只补写本地文件，不再次改端口。不要手工删除入站变更 journal。`);
      } else {
        console.log(`将更新 ${plan.inbound ?? ''} 的 REALITY SNI 与握手目标。`);
        console.log('私钥、shortId、客户端 UUID、flow、监听地址和监听端口保持不变，不修改 minClientVer。');
      }
      if (plan.autoPullNote) console.log(plan.autoPullNote);
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      try { return /^y(?:es)?$/i.test((await prompt.question('执行此入站计划？[y/N] ')).trim()); }
      finally { prompt.close(); }
    } : undefined;
    const confirmAddClient = process.stdin.isTTY && !options.json && !options.plan && !options.apply ? async (preview: AdoptionResult) => {
      const plan = preview.plan && typeof preview.plan === 'object' ? preview.plan as { action?: string; inbound?: string; client?: string } : {};
      if (plan.action === 'finish-client') console.log(`上次追加的客户端 ${plan.client ?? ''} 已在服务器上。确认后只补写本地文件，不再新增 UUID。`);
      else {
        console.log(`将在 ${plan.inbound ?? ''} 追加客户端 ${plan.client ?? ''}。`);
        console.log('已有客户端 UUID、端口和 REALITY 参数保持不变，不修改 minClientVer。');
        console.log('确认后会重启 xray，并把这个客户端的五个文件写到私有目录。终端只打印路径。');
      }
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      try { return /^y(?:es)?$/i.test((await prompt.question('执行此客户端计划？[y/N] ')).trim()); }
      finally { prompt.close(); }
    } : undefined;
    const result = command.command === 'setup' ? await runSetup(command, root, createInstallTransport(sshFiles),
      process.stdin.isTTY && !options.json ? async plan => {
        if (plan.stack === 'hysteria2' && plan.hysteria2) {
          console.log(`安装 Xray ${plan.version} · 节点 ${plan.nodeId} · 仅 UDP ${plan.hysteria2.port} · Hysteria2 ${plan.hysteria2.serverName}`);
          console.log(hysteriaUdpCloudNote);
        } else if (plan.stack === 'reality+hysteria2' && plan.hysteria2) {
          console.log(`安装 Xray ${plan.version} · 节点 ${plan.nodeId} · TCP ${plan.port} · REALITY ${plan.realityTarget} · UDP ${plan.hysteria2.port} · Hysteria2 ${plan.hysteria2.serverName}`);
          console.log(hysteriaUdpCloudNote);
        } else {
          console.log(`安装 Xray ${plan.version} · 节点 ${plan.nodeId} · TCP ${plan.port} · REALITY ${plan.realityTarget}`);
        }
        console.log('将创建服务账号、配置和 systemd unit，保存恢复记录；防火墙规则需自行核对。');
        const prompt = createInterface({ input: process.stdin, output: process.stdout });
        try { return /^y(?:es)?$/i.test((await prompt.question('执行此安装计划？[y/N] ')).trim()); }
        finally { prompt.close(); }
      }       : undefined) : command.command === 'add-client' ? await runAddClient(command, root, transport, confirmAddClient)
      : command.command === 'inbound' ? await runInbound(command, root, transport, confirmInbound)
      : runAdoption(command, root, transport);
    if (command.json) console.log(JSON.stringify(result));
    else console.log(renderHumanResult(result));
    return result.code ? (['unknown', 'failed-restored', 'rollback-failed', 'installed-local-state-incomplete',
      'adopted-local-handoff-failed', 'client-added-local-handoff-failed', 'inbound-updated-local-handoff-failed',
      'hysteria2-added-local-handoff-failed',
      'completed-cleanup-failed', 'cleanup-failed'].includes(result.status) ? 4 : 2) : 0;
  } catch (error) {
    if (error instanceof HardenApplyError) {
      const { status, changed, code, blockers, rollback } = error;
      const body = { schemaVersion: 'vpncp-result-v1', operation: 'harden', status, changed, code,
        checkedAt: new Date().toISOString(), blockers, ...(rollback ? { rollback } : {}) };
      const lines = [`加固未完成 ${code} · 状态 ${status} · 变更 ${changed === null ? '未知' : changed ? '有' : '无'}`];
      if (blockers.length) lines.push(`阻塞 ${blockers.join(', ')}`);
      if (rollback) lines.push(`回滚 ${rollback}`);
      console.log(args.includes('--json') ? JSON.stringify(body) : lines.join('\n'));
      return error.exitCode;
    }
    const failure = error instanceof InstallLayoutError ? new AdoptionError(error.code, 2)
      : error instanceof AdoptionError ? error : new AdoptionError('LOCAL_OR_REMOTE_OPERATION_FAILED', 4);
    if (!args.includes('--json') && failure.code === 'OPERATOR_CONFIG_EXISTS' && failure.details?.reason) {
      console.log(failure.details.reason);
      return failure.exitCode;
    }
    const body = { schemaVersion: 'vpncp-result-v1', operation: args[0], status: 'failed', code: failure.code,
      changed: false, checkedAt: new Date().toISOString(), details: failure.details,
      ...(args[0] === 'migrate' ? { rawSecretValuesEmitted: false, remoteContact: false } : {}) };
    console.log(args.includes('--json') ? JSON.stringify(body) : `操作失败 ${failure.code}${failure.details?.reason ? '\n' + failure.details.reason : ''}`);
    if (!args.includes('--json') && failure.details?.missingCommands?.length) {
      console.log(`缺少工具 ${failure.details.missingCommands.join(', ')}`);
    }
    return failure.exitCode;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
