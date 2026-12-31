# 补充：`umber-finch` macOS / Linux 分支逐条映射、隐藏探针定性与 CLI / Android 边界

- 日期：2026-12-27
- 只读来源：GitHub `LiteLoaderCC/LiteloaderCC`（main HEAD `7bff0e48a3`，2026-12-27）与本仓库已公开的 `evidence/umber-finch/20.3155.1/` 等离线静态素材
- 证据标签：**【实证】**＝本轮离线实验或代码原文直接验证；**【推断】**＝由实证与结构合理外推，未找到反例但无直接证据；**【受限未解】**＝缺材料（合法 grant / 真机 / 二进制）无法静态定论
- 红线：纯静态 / 离线只读分析，不含任何绕过、伪造或规避检测代码；全文已脱敏（不含真实 grant、challenge、账号/机器标识、本机用户名与个人路径）

---

## 0. 一页结论（先看这个）

1. **macOS / Linux 两端的“56 / 51 条 ask 没对上字段”已经破案。** 作者文档里的 56 / 51 条是用**宿主 Windows 的原生 addon** 回答出来的（`USE_NATIVE_ASK=1`），流程会跟着宿主机真实答案走；改用统一的 `buf:16` 基线后，**macOS（system=3）是 61 条 ask → 51 个 v 字段 + 1 个 e 字段；Linux（system=5）是 50 条 ask → 43 个 v 字段 + 10 个 e 字段**，几乎每条 ask 都找到了对应字段 ID（剩下的用正值/形状实验补齐，详见 §3、§4）。作者原报告说“macOS 56 条 / Linux 51 条”，本轮说明它们是 native 路径的子集/变体，不是完整目录。【实证】
2. **三平台都没触发的“隐藏探针”已有定性：不是死代码，是“服务端/平台配发才走到的深层分支”。** 它们和已用探针同处一个 T_STRING 常量池，还带成组的标签表（如 Secure Boot 标签表、cloudConfig 标签表、VideoToolbox 标签表、CheckTokenMembership 标签表），说明是编译进同一份 VM 程序的完整探测表；但本地可调的旋钮全扫了一遍（MODE、given 键、notice、pid、d223、challenge、系统版本/硬件真实值、直接枚举 VM 入口 1–24）都没触发过它们。更关键的是：外层包装只采集**服务端响应 `v` 列表里点名的 `dNNN` 键**，本轮抓到的这份 Windows 响应只点了 26 个码（不含 d223 / d176 / d177），说明“查哪些项”由服务端配发，本地伪造不了。【实证】+【推断】→ 触发条件部分列【受限未解】。
3. **Claude Code CLI 端**：对照作者 `docs/claude-code-risk-control.md` 的未确认项，基于本地桌面包 `19.39161.4` 的 build 做了静态核对——桌面端拉起 CLI 时的环境变量构造器、清洗规则、`CLAUDE_LAUNCHER_CONTRACT` 的环境变量策略表（`stricter` / `own_value` / `no` / `off`）、`anthropic-client-platform: claude-desktop` 头、以及“`DISABLE_TELEMETRY` 等只在 3p 模式透传”等，都找到了代码位置；CLI 自己的 `device_id` 与桌面设备标识是两套东西。**2.1.354 只做过字符串比对**这条边界维持作者原判（本地没有 2.1.354 二进制）；服务端处置仍未知。【实证】+【受限未解】
4. **Android 端**：`tables.bin`（59,851 B，AES/GCM，key 由服务端 grant 派生）在**无真机 grant** 的条件下纯静态解不开；而且本次只读目录里没有 APK 样本，本轮只能做到“基于仓库文档 + 公开说明归纳结构与可做边界”，不硬编明文。可做/不可做的清单见 §7。【受限未解】

### 四端未解清单全景表

| 端 | 作者明确未解项（出处） | 能否纯静态+离线攻克 | 本轮实际攻关结果 |
|---|---|---|---|
| macOS（system=3） | macOS / Linux 分支从未实跑；56 条 ask 没对应字段 ID/标签（`docs/device-check-umber-finch-conclusions.md` §0、§10） | ✅ 能 | 61 条 ask 全部跑通并逐条映射：51 个字段进 v、1 个（`b77bc7b5` 进程路径）进 e；9 条用正值/形状补全。见 §3 |
| macOS | DeviceCheck / App Attest（`d223`、`umber-finch-2` 的用途；`lab/reports/umber-finch-re/README.md` L83） | ◐ 部分 | 确认 Windows 包装没有 `d223` 的取值函数（`y` 表不含 d223、`S(e)` 按服务端 `v` 过滤）；给 `given.d223` 喂 5 种类型（字符串/布尔/数字/空串/对象）ask 数恒为 61、无 DeviceCheck 询问；DeviceCheck 探针模板存在但不可达。见 §5【推断】 |
| macOS | Touch ID、证书、虚拟机、代理、调试、Rosetta 等“是否真的验证”（作者未逐项点） | ✅ 能 | Touch ID→`2d647c9f`；根证书→`7b00de5c`；hv→`5971dbec` / `66be07c5`；Rosetta→`31e20a92`；调试器→`05b20732`；DNS/代理→`b0b3de8d`。见 §3 |
| macOS | 隐藏探针（AX 辅助权限、录屏、HID、VideoToolbox、Secure Boot、MDM、FindMy、csops 等） | ✗ 受限 | 找到模板与标签表；本地输入空间穷举不可达；定性为“平台/服务端配发分支”【推断】。见 §5 |
| Linux（system=5） | Linux 51 条 ask 没对应字段 ID/标签（同上 §0、§10） | ✅ 能 | 50 条 ask 逐条映射：43 个字段进 v、10 个进 e；25 条“敲除无变化”的用正值/形状实验补上；仅 3 条（#4 `d`、#12 `/proc/cpuinfo`、#27 systemd session）未观察到独立字段。见 §4 |
| Linux | `/dev/kvm`、容器、代理、hosts、systemd 会话、cpuinfo 等未验证 | ✅ 能（容器探针除外） | `/dev/kvm` 存在→`5971dbec`；`/proc/self/mounts` 的 overlay+真实根分区→解锁 `C|/dev|/dev/sda1`（50→55 条）；`c|1` ECX 虚拟化位→解锁 `c|1073741824/25/27`（50→52）；hosts→`8fa6928a`；resolv.conf→`b0b3de8d`；systemd 会话/cpuinfo 无独立字段；容器探针（`.dockerenv` 等）不可达。见 §4、§5 |
| Linux | 隐藏探针（`.dockerenv`、`/run/.containerenv`、`.flatpak-info`、`/run/systemd/container`、arp/route、tainted、localtime、nvidia gpus） | ✗ 受限 | 同 §5 |
| Claude Code CLI | 2.1.354 只做字符串比对；环境变量传递、遥测开关、Desktop↔CLI 设备关联、服务端处置（`docs/claude-code-risk-control.md` §0.1、§9） | ◐ 部分 | 基于桌面 `19.39161.4` build 静态核对 env 构造/清洗、launcher contract 环境变量策略、平台头、遥测透传条件、`device_id` 来源；2.1.354 二进制缺位 + 无抓包，边界仍在。见 §6 |
| Android | `tables.bin` 没解出明文；没抓包；VM host functions 未知；是否与桌面同源未知（`android/REPORT-1.261218.19.md`、上游说明） | ✗ 受限 | 无 APK 样本 + 无 grant → 纯静态只能到结构层；给出“无 grant 能做什么/不能做什么”清单，不硬编。见 §7 |

（✅＝基本攻克；◐＝部分攻克；✗＝受限未解）

---

## 1. 数据来源、版本与只读/脱敏说明

**仓库文档（只读）**：`docs/claude-code-risk-control.md`、`docs/claude-desktop-risk-control.md`、`docs/device-check-umber-finch-conclusions.md`、`docs/field-reference.zh-CN.md`、`docs/desktop-privacy-guide.md`、`android/REPORT-1.261218.19.md`、`android/PRIVACY-GUIDE.md`、`android/README.md`、`lab/exp/umber-finch/technical/{vm-analysis.md,wrapper-analysis.md,review-notes.md,capture-notes.md}`、`lab/reports/umber-finch-re/README.md`。

**本地只读素材（未改动）**：

| 材料 | 说明 |
|---|---|
| `evidence/umber-finch/20.3155.1/program.wat` | v20 wasm 反汇编文本 |
| `evidence/umber-finch/20.3155.1/{descriptor.json,program.wasm,umber-finch.bin}` | 已公开的 v20 容器与 descriptor（`n.enter="vl"`, `receive="Le"`, `attempt="q"`, `unpack="xp"`） |
| v20 运行后的 VM 线性内存转储（4,128,768 B） | 离线运行 `program.wasm` 后导出，供隐藏探针常量池扫描 |
| macOS 56 条 / Linux 51 条 ask 记录 | 离线 native 回答路径基线 |
| `app_asar_extracted/`（`package.json` = `@ant/desktop` `19.39161.4`） | 桌面端代码，用于 CLI 环境变量与 spawn 核查 |
| `docs/umber-finch-windows-deep-dive.md` | Windows 138 字段 ID 对照（字段 ID 是跨平台复用的哈希，同名表在 macOS/Linux 上语义对应、取值来源不同） |

**只读与复现**：本轮所有离线实验均基于公开的 `program.wasm` / `worker-extract.txt` 构造的只读离线 harness 完成，仅记录 `ask` 与明文报告差异，不联网、不改写任何程序状态。

**脱敏**：本报告与脚本不含 grant、challenge、账号 UUID、组织 UUID、设备 UUID、本机用户名、个人路径、原生报告 JSON。表格里出现机器值时均为实验中使用的**占位/虚构值**（如 `MacBookPro18,3`、`8.8.8.8`）。

---

## 2. 先说清楚：离线 harness 到底在测什么

离线 harness 复用了真实 worker 的容器解密器 + VM host 桥（`Yde`），把 VM 的两个外部调用 `wrap` / `ask` 换成记录器，于是能看到：

- VM 一共发了哪些 `ask`（每条都是 `(模板字符串, 参数)`，例如 `s|hw.model`、`r|/etc/resolv.conf`）；
- 我们给每个 `ask` 喂的“回答”是什么（默认 `buf:16` = 16 字节全零 Buffer；也可以按序号用 `ASK_AT` 指定 `hex:` / `str:` / `true` / `json:` 等）；
- 最终明文报告：`v`（成功取值、按字段 ID 哈希索引的 JSON）与 `e`（取不到值/出错的字段 ID 列表）。报告用 `pad_1.bin` 对 `result.bin[83:83+8192]` 做 XOR 解出来【实证】。

`EXTRA_APP={"system":N}` 决定 VM 走哪套平台探测：**3 = macOS、4 = Windows、5 = Linux**；`0/1/2/6/7/8` 会让 VM 直接抛异常（作者文档与本轮 `knob_sweep` 一致）【实证】。

> 为什么不用作者原来的 `USE_NATIVE_ASK=1` 结果做主映射：它拿**本机 Windows 原生 addon** 去回答 macOS/Linux 的询问，答案本身带宿主机色彩，流程会随答案变化（见 §3.2、§4.1 的差异清单），只能当参考。

---

## 3. macOS 端（system=3）逐条破案

### 3.1 结论数字

- `buf:16` 基线：**61 条 ask → 51 个 v 字段、1 个 e 字段（`b77bc7b5`）**【实证】
- 逐条“敲除该 ask 后报告里哪个字段消失/变化”的扫描结果已通过离线敲除实验完成；对敲除不敏感的用 `ASK_AT` 正值/形状实验补齐【实证】
- 61 条里：**50 条**在 buf:16 敲除法里直接对上；**11 条**穿空（`#11、#22、#30、#31、#34、#37、#38、#47、#53、#54、#55`），但这 11 条用 `hex:`/`str:`/`json:`/`true` 正值实验都能看到对应字段的动静：`#22/#30/#34/#55` 的 hex 值让新字段进 v，`#37` 的 DNS 文本改变 `b0b3de8d`，`#38` 的 str 值让 `b77bc7b5` 从 e 进 v，`#47` 的 hex 值翻转 `da45651c`，`#53/#54` 的 str 值让 `ec32c31b` 出现 `desktop`/`ssh`，`#11` 的 `str:1` 把 `31e20a92` 从 false 翻成 true（不增删字段），`#31` 在 `true` 输入时把 `9137d05d` 从 v 转 e【实证】

### 3.2 作者的 56 条 vs 本轮 61 条

拿 `base_s3_native`（Windows addon 回答 + 真实 pid）和 `base_s3`（buf:16）做集合差【实证】：

- **只有 native 有**（5 条）：`s|hw.target`、`s|hw.physicalcpu`，以及 pid 参数不同的 `p`、`h|proc_pidpath|…`、`A|basic|ntdll|NtQueryInformationProcess|…`（native 用的是真实 pid，此处不写数值）。
- **只有 buf:16 有**（10 条）：`p`(12345)、`p`(0)、`h|proc_pidpath|…`(12345)、`A|basic|…`(12345)、`r|/etc/resolv.conf`、`J|AGXAccelerator|vendor-id`、`i|AppleSmartBattery|AppleRawMaxCapacity`、`n|Security/SecTrustSettingsCopyCertificates|1,b0`、`s|hw.perflevel1.physicalcpu`、`s|kern.boottime`。

说明：**61 条才是 macOS 分支在“全零回答”下的完整询问目录**；56 条是宿主机答案走出来的子集/变体。字段 ID 映射表以 61 条为准。

### 3.3 macOS 61 条逐条映射表

说明：第 5 列“字段 ID 与大白话”里的“大白话”沿用 138 字段表的命名（Windows 版说法）；macOS 下的实际语义以第 6 列“macOS 判读”为准。

| # | ask 模板 | 参数 | 敲除后变化 | 对应字段 ID 与大白话 | macOS 判读（本轮） |
|---|---|---|---|---|---|
| 1 | `str:a\|` | `str:<Claude数据目录>` | v消失:02f7efb5; e新增:02f7efb5 | `02f7efb5` Claude 数据目录创建至今多少小时 | 目录年龄（小时） |
| 2 | `str:p` | `str:12345` | v消失:05b20732,22972ea1; e新增:05b20732,22972ea1 | `05b20732` 有没有调试器挂在当前进程上；`22972ea1` 父进程名（script） | 调试器 + 父进程名（pid 12345） |
| 3 | `str:s\|hw.memsize` | `str:` | v消失:07216db7; e新增:07216db7 | `07216db7` 系统识别的内存大小（MB） | 内存大小 |
| 4 | `str:d\|/System/Volumes/Data\|Device Characteristics\|Product Name` | `str:` | e新增:0ac409d4 | `0ac409d4` 硬盘型号 | 硬盘型号 |
| 5 | `str:E\|XDG_SESSION_ID,XDG_SESSION_TYPE,XDG_CURRENT_DESKTOP,USER,USERNAME,LANG,LC_ALL,LC_TIME,LC_MESSAGES` | `str:` | v消失:0ffc4a72,70bad6a0; e新增:0ffc4a72,70bad6a0 | `0ffc4a72` 环境变量里被关注的项（如 NODE_OPTIONS）；`70bad6a0` 环境变量里的会话类型（other） | XDG 环境变量 |
| 6 | `str:p` | `str:0` | v消失:22972ea1; e新增:22972ea1 | `22972ea1` 父进程名（script） | 父进程名（pid 0 分支） |
| 7 | `str:m` | `str:` | v消失:275f79c4; e新增:275f79c4 | `275f79c4` 显示设备的型号编号（厂商:产品，推断） | 显示器 厂商:产品 |
| 8 | `str:a\|` | `str:~` | v消失:2c12cf90; e新增:2c12cf90 | `2c12cf90` 用户主目录创建至今多少小时 | 主目录年龄（小时） |
| 9 | `str:d\|/System/Volumes/Data\|Device Characteristics\|Serial Number` | `str:` | e新增:2c4ff32f | `2c4ff32f` sha256("app-report-id/v1:disk_id:" + 硬盘型号 + 硬盘序列号)（硬盘型号 + 硬盘序列号小写直接拼接） | 硬盘序列号哈希 |
| 10 | `str:q\|LocalAuthentication/LAContext\|new\|canEvaluatePolicy:error:\|1` | `str:` | v消失:2d647c9f; e新增:2d647c9f | `2d647c9f` o 查询 = 1 字节，取反后变成 false | Touch ID 是否可用 |
| 11 | `str:s\|sysctl.proc_translated` | `str:` | 无变化 | — | Rosetta 转译（str 值把 31e20a92 翻成 true） |
| 12 | `str:c\|1` | `str:` | v值变:385a8c30 | `385a8c30` CPU 架构 | CPU 架构 |
| 13 | `str:s\|machdep.cpu.brand_string` | `str:` | e新增:4c296129 | `4c296129` CPU 型号 | CPU 品牌串 |
| 14 | `str:s\|hw.model` | `str:` | e新增:567aff19 | `567aff19` 主板 / 整机型号 | 机型 hw.model |
| 15 | `str:s\|kern.hv_support` | `str:` | v消失:5971dbec; e新增:5971dbec | `5971dbec` CPU 是否报告「有虚拟化监视器」（CPUID 1 号叶 ECX 第 31 位） | 硬件虚拟化支持 |
| 16 | `str:I` | `str:` | v消失:5d54908e,5e833d80,6bb10416,b82b010d; e新增:5d54908e,5e833d80,6bb10416,b82b010d | `5d54908e` 网卡 IP 段类型（内网 / 链路本地）；`5e833d80` 网卡类型（桥接 / 以太网 / 隧道）；`6bb10416` 网卡 ID 的哈希；`b82b010d` 网卡类型（其他） | 网卡 4 字段 |
| 17 | `str:e\|CoreGraphics/CGSessionCopyCurrentDictionary\|CGSSessionScreenIsLocked` | `str:` | v消失:62f1c5de; e新增:62f1c5de | `62f1c5de` 当前会话是不是远程（WTS 查询） | 屏幕是否锁定 |
| 18 | `str:s\|kern.osproductversion` | `str:` | v消失:639c0510; e新增:639c0510 | `639c0510` Windows 版本号 | 系统版本号 |
| 19 | `str:s\|hw.cpufamily` | `str:` | v消失:65ae4620; e新增:65ae4620 | `65ae4620` CPU 型号签名编号（CPUID 1 号叶 EAX） | CPU 家族号 |
| 20 | `str:s\|kern.hv_vmm_present` | `str:` | v消失:66be07c5; e新增:66be07c5 | `66be07c5` CPU 是否报告「有虚拟化监视器」（CPUID 1 号叶 ECX 第 31 位） | 是否在虚拟机 |
| 21 | `str:i\|IOPlatformExpertDevice\|IOPlatformUUID` | `str:` | e新增:703e0296 | `703e0296` sha256("app-report-id/v1:machine_id:" + MachineGuid) | 平台 UUID 哈希 |
| 22 | `str:i\|IOPlatformExpertDevice\|mlb-serial-number` | `str:` | 无变化 | — | 主板序列号哈希（hex 实测） |
| 23 | `str:n\|Security/SecTrustSettingsCopyCertificates\|0,b0` | `str:` | v消失:7b00de5c; e新增:7b00de5c | `7b00de5c` r 查询 = 4 字节整数，本机 16，原样填入 | 根证书（组 0） |
| 24 | `str:n\|Security/SecTrustSettingsCopyCertificates\|1,b0` | `str:` | v消失:7b00de5c; e新增:7b00de5c | `7b00de5c` r 查询 = 4 字节整数，本机 16，原样填入 | 根证书（组 1） |
| 25 | `str:s\|hw.logicalcpu` | `str:` | v消失:7de68095; e新增:7de68095 | `7de68095` 可用处理器核心数 | 逻辑 CPU 数 |
| 26 | `str:e\|CoreGraphics/CGSessionCopyCurrentDictionary\|kCGSSessionOnConsoleKey` | `str:` | v消失:7ea8b77a; e新增:7ea8b77a | `7ea8b77a` 是不是远程桌面会话 | 是否控制台会话 |
| 27 | `str:r\|/System/Library/CoreServices/SystemVersion.plist` | `str:` | e新增:7ed5d8bf | `7ed5d8bf` Windows 详细构建号 | 系统版本 plist |
| 28 | `str:b` | `str:~` | v消失:8e391068; e新增:8e391068 | `8e391068` 系统盘（C:）总容量，单位十亿字节（b 查询 = 卷容量字节 ÷ 1e9） | 磁盘容量 |
| 29 | `str:K\|/private/etc/hosts\|claude.ai,claude.com,anthropic.com,hcaptcha.com,challenges.cloudflare.com,sentry.io,datadoghq,statsig,stripe.com` | `str:` | v消失:8fa6928a; e新增:8fa6928a | `8fa6928a` hosts 文件有没有改写 Claude 系域名 | hosts 改写 |
| 30 | `str:i\|IOPlatformExpertDevice\|board-id` | `str:` | 无变化 | — | board-id（hex 实测原样进 v） |
| 31 | `str:i\|AppleSmartBattery\|ExternalConnected` | `str:` | 无变化 | — | 电池外接电源 |
| 32 | `str:a\|/private/var/db/.AppleSetupDone` | `str:` | v消失:932830b3; e新增:932830b3 | `932830b3` Windows 安装至今多少小时（系统时间 − 安装日期） | 系统初始化时长 |
| 33 | `str:j` | `str:` | v消失:a41716b4; e新增:a41716b4 | `a41716b4` 上报时的 Unix 时间戳（秒，每轮都变） | 上报时间戳 |
| 34 | `str:i\|AppleSmartBattery\|Serial` | `str:` | 无变化 | — | 电池序列号哈希（hex 实测） |
| 35 | `str:v\|/System/Volumes/Data` | `str:` | e新增:ac03ec89 | `ac03ec89` sha256("app-report-id/v1:volume_id:" + MachineGuid + C 盘卷序列号内存字节序 hex)（无分隔符拼接） | 卷 ID 哈希 |
| 36 | `str:s\|kern.hostname` | `str:` | v消失:b0b3de8d,e1187106; e新增:b0b3de8d,e1187106 | `b0b3de8d` DNS 服务器特征（Cloudflare、内网）；`e1187106` 网络配置名（desktop_default） | 主机名 / 网络配置名 |
| 37 | `str:r\|/etc/resolv.conf` | `str:` | 无变化 | — | DNS 厂商标签（hex 实测） |
| 38 | `str:h\|proc_pidpath\|g,b0,4096\|4096` | `str:12345` | 无变化 | — | 进程可执行路径（e→v） |
| 39 | `str:l\|/Library/Preferences/com.apple.loginwindow.plist\|autoLoginUser` | `str:` | v消失:b7bce29e; e新增:b7bce29e | `b7bce29e` Winlogon 是否开了自动管理员登录（AutoAdminLogon=1） | 自动登录用户 |
| 40 | `str:i\|AppleSmartBattery\|DesignCapacity` | `str:` | v消失:baaacdcb | `baaacdcb` 设备接口列表（两个编号） | 电池设计容量 |
| 41 | `str:i\|AppleSmartBattery\|AppleRawMaxCapacity` | `str:` | v消失:baaacdcb; e新增:baaacdcb | `baaacdcb` 设备接口列表（两个编号） | 电池最大容量 |
| 42 | `str:f\|time\|0\|0` | `str:` | v消失:ca48d4d6; e新增:ca48d4d6 | `ca48d4d6` 开机至今多少分钟 | 开机时间（f|time） |
| 43 | `str:s\|kern.boottime` | `str:` | v消失:ca48d4d6; e新增:ca48d4d6 | `ca48d4d6` 开机至今多少分钟 | 内核 boottime |
| 44 | `str:M\|_dyld_get_image_name` | `str:` | v消失:d0c98dcf; e新增:d0c98dcf | `d0c98dcf` 进程模块里的注入工具标签（空 = 没有） | 注入库标签 |
| 45 | `str:u\|/System/Volumes/Data\|NSURLVolumeIsEncryptedKey` | `str:` | v消失:d1da266b; e新增:d1da266b | `d1da266b` BitLocker 启动状态（BitlockerStatus\BootStatus 注册表值） | 卷是否加密 |
| 46 | `str:d\|/System/Volumes/Data\|Protocol Characteristics\|Physical Interconnect` | `str:` | v消失:d41c150b; e新增:d41c150b | `d41c150b` 磁盘类型（磁盘类型） | 磁盘类型（物理互联） |
| 47 | `str:i\|AppleSmartBattery\|BatteryInstalled` | `str:` | 无变化 | — | 电池是否安装（hex 实测翻转） |
| 48 | `str:f\|mbr_uid_to_uuid\|g,b0\|16` | `str:` | e新增:de6219b6 | `de6219b6` sha256("app-report-id/v1:user_id:" + 用户 SID 原始字节小写 hex) | 用户 UUID 哈希 |
| 49 | `str:i\|IOPlatformExpertDevice\|IOPlatformSerialNumber` | `str:` | e新增:e1367d21 | `e1367d21` sha256("app-report-id/v1:serial_id:" + SMBIOS Type 1 系统序列号小写) | 设备序列号哈希 |
| 50 | `str:s\|kern.bootsessionuuid` | `str:` | e新增:e498bca9 | `e498bca9` sha256("app-report-id/v1:boot_id:" + MachineGuid + ":" + 开机时刻秒数)（开机时刻秒数） | 开机会话 UUID 哈希 |
| 51 | `str:f\|getuid\|\|0` | `str:` | v消失:e895e027; e新增:e895e027 | `e895e027` 当前令牌是否提权（管理员） | 是否提权（getuid） |
| 52 | `str:A\|basic\|ntdll\|NtQueryInformationProcess\|g,60,b0,65536,0` | `str:12345` | v消失:e9a9114d; e新增:e9a9114d | `e9a9114d` 启动参数标签（no_sandbox 等） | 进程参数 → 启动参数标签 |
| 53 | `str:l\|/private/var/db/com.apple.xpc.launchd/disabled.plist\|com.apple.screensharing` | `str:` | 无变化 | — | 屏幕共享是否禁用（str/hex 实测） |
| 54 | `str:l\|/private/var/db/com.apple.xpc.launchd/disabled.plist\|com.openssh.sshd` | `str:` | 无变化 | — | SSH 是否禁用（str/hex 实测） |
| 55 | `str:o\|IODeviceTree:/chosen\|system-firmware-version` | `str:` | 无变化 | — | 固件版本（hex 实测） |
| 56 | `str:i\|AppleSmartBattery\|CycleCount` | `str:` | v消失:f81067fd | `f81067fd` 设备接口数量 | 电池循环次数 |
| 57 | `str:J\|IOPCIDevice\|class-code,vendor-id,device-id` | `str:` | v消失:f8bec57a; e新增:f8bec57a | `f8bec57a` 显卡硬件编号（显卡 PCI 编号） | PCI 设备（显卡） |
| 58 | `str:J\|AGXAccelerator\|vendor-id` | `str:` | v消失:f8bec57a; e新增:f8bec57a | `f8bec57a` 显卡硬件编号（显卡 PCI 编号） | AGX 加速器（显卡） |
| 59 | `str:P` | `str:` | v消失:fa8592e5; e新增:fa8592e5 | `fa8592e5` 进程名单里的工具标签（代理/隧道等工具标签） | 进程名单工具标签 |
| 60 | `str:s\|hw.perflevel0.physicalcpu` | `str:` | v值变:fc150904 | `fc150904` CPU 核心拓扑 | 性能核物理核数 |
| 61 | `str:s\|hw.perflevel1.physicalcpu` | `str:` | v值变:fc150904 | `fc150904` CPU 核心拓扑 | 能效核物理核数 |

### 3.4 重点节点解读（大白话版）

- **#10 Touch ID / 生物识别**：`q|LocalAuthentication/LAContext|new|canEvaluatePolicy:error:|1` → `2d647c9f`（bool）。作者文档把它列为“未验证”的 macOS 检查项之一；本轮确认它走 `q` 原生查询，回答为 0/1 字节，结果取反后落成布尔（buf:16 全零 → false）。【实证】
- **#11 Rosetta**：`s|sysctl.proc_translated` → `31e20a92`（bool）。敲除它不会删字段，但给它 `str:1` 时字段从 false 变 true。也就是说“进程是否被 Rosetta 转译”有独立字段，只是 buf:16 正好与 false 同值。【实证】
- **#15 / #20 虚拟化**：`kern.hv_support` → `5971dbec`；`kern.hv_vmm_present` → `66be07c5`。前者是“本机支持硬件虚拟化吗”，后者是“现在是不是跑在虚拟机里”。【实证】
- **#12 / #13 / #19 / #25 / #60 / #61 CPU**：`c|1` → 架构 `385a8c30`、CPUID 家族号 `65ae4620`；`machdep.cpu.brand_string` → `4c296129`；`hw.logicalcpu` → `7de68095`；`hw.perflevel0/1.physicalcpu` → `fc150904`（CPU 核心拓扑，v 值会变）。【实证】
- **#17 / #26 屏幕与会话**：`CGSSessionScreenIsLocked` → `62f1c5de`（屏幕是否锁定）；`kCGSSessionOnConsoleKey` → `7ea8b77a`（是否当前控制台会话）。【实证】
- **#23 / #24 根证书**：两条 `n|Security/SecTrustSettingsCopyCertificates|…` 都落到 `7b00de5c`（数量/摘要），用来判断系统里有没有被塞自签根证书。【实证】
- **#29 hosts、#37 resolv.conf**：hosts 里 Claude 系域名是否被改写 → `8fa6928a`；DNS 服务器厂商特征 → `b0b3de8d`（实测 `nameserver 8.8.8.8 / 1.1.1.1` → `["cloudflare","google"]`）。【实证】
- **#53 / #54 屏幕共享 / SSH**：两条 launchd disabled.plist 查询 → `ec32c31b`；实测都答 `"0"` 时得到 `["desktop","ssh"]`。【实证】
- **#55 固件版本**：`IODeviceTree:/chosen|system-firmware-version` → `ed1a7db2`（实测 `str:13.5` 直接进 v）。【实证】
- **#21 / #22 / #30 / #34 / #49 硬件身份（都是哈希后上报）**：`IOPlatformUUID`→`703e0296`；`mlb-serial-number`→`71c9a5ba`（实测 `C021234567890ABCD` 产生 `081579ef…` 这类哈希，不是原值）；`board-id`→`90eaa483`（实测 `Mac-1234567890ABCDEF` **原样**进 v）；电池 `Serial`→`a5bf6a7c`（哈希）；`IOPlatformSerialNumber`→`e1367d21`（哈希）。【实证】
- **#32 / #39 / #45 / #48 系统与账号**：`.AppleSetupDone` → `932830b3`（系统初始化至今时长）；`autoLoginUser` → `b7bce29e`（是否自动登录）；卷是否加密（FileVault）→ `d1da266b`；`mbr_uid_to_uuid` 的 16 字节 → `de6219b6`（用户 ID 哈希）。【实证】
- **#40 / #41 / #47 / #56 电池**：`DesignCapacity` 与 `AppleRawMaxCapacity` 合并成 `baaacdcb`；`BatteryInstalled` → `da45651c`（shape `true` 时从 v 转 e，hex `31` 时实测 false→true）；`CycleCount` → `f81067fd`；`ExternalConnected` → `9137d05d`。【实证】
- **#4 / #9 / #46 磁盘**：`Product Name`→`0ac409d4`（硬盘型号）；`Serial Number`→`2c4ff32f`（disk_id 哈希）；`Physical Interconnect`→`d41c150b`（磁盘类型）。【实证】
- **#2 / #6 / #51 进程与权限**：pid 12345 的 `p` 查询 → `05b20732`（有没有调试器挂在进程上）+ `22972ea1`（父进程名）；`getuid` → `e895e027`（是否 root/提权，实测 `str:501` 时从 true 变 false）。【实证】
- **#44 / #52 / #59 注入与调试标签**：`M|_dyld_get_image_name` → `d0c98dcf`（已加载动态库里的注入工具标签）；`A|basic|...`（进程参数）→ `e9a9114d`（启动参数标签）；`P`（进程名单）→ `fa8592e5`（adb/tunnel 工具标签）。【实证】
- **#16 网卡**：`I` 一条问出 4 个字段：`5d54908e` IP 段类型、`5e833d80` 网卡类型、`6bb10416` 网卡 ID 哈希、`b82b010d` 网卡类型（其他）。【实证】
- **#42 / #43 开机时间**：`f|time` 与 `kern.boottime` 都汇到 `ca48d4d6`（开机至今分钟）。`#33 j` → `a41716b4` 上报时间戳。【实证】

### 3.5 macOS 端点仍未解 / 留给后续的

- 表里 `#31`（`ExternalConnected`）在 buf:16 敲除里“无变化”，但 shape `true` 时 `9137d05d` 从 v 转 e —— 说明它对应电池/供电状态字段 `9137d05d`，具体取值编码本轮没再深挖【推断】。
- 更深的 macOS 探针（DeviceCheck、AX 辅助权限、录屏权限、HID 空闲、VideoToolbox、Secure Boot、MDM/cloudConfig、Active Directory、FindMyMac、csops、csr、bootargs、hw.tbfrequency 等）在这一轮 **61 条里一条都没出现**，原因见 §5。【受限未解】

---

## 4. Linux 端（system=5）逐条破案

### 4.1 结论数字与 51 vs 50

- `buf:16` 基线：**50 条 ask → 43 个 v 字段、10 个 e 字段**（`05b20732, 07216db7, 0ac409d4, 22972ea1, 2b7b59d6, 639c0510, 7ea8b77a, ca48d4d6, d41c150b, e895e027`）【实证】
- 作者的 51 条是 native（Windows addon 回答 + 真实 pid）结果，差集【实证】：
  - 只有 native 有：`c|1073741824`、`c|1073741825`、`c|1073741827`（由 `c|1` 返回的 ECX bit31=1“虚拟化位”解锁）、以及 pid 不同的 `M`、`r|/proc/{}/status`、`A|basic|…`；
  - 只有 buf:16 有：`O|/proc/net/tcp6|:0000 0a`、`R|/sys|…/tpm_version_major` 以及 pid 不同的三条。
- 50 条里：敲除法直接对上 **24 条**；**23 条**靠 `hex:`/正值/形状实验补上；**3 条**（#4 `d`、#12 `/proc/cpuinfo`、#27 `/run/systemd/sessions/{}`）在报告里没观察到独立字段【推断：冗余/启发式分支】。

### 4.2 Linux 50 条逐条映射表

| # | ask 模板 | 参数 | 敲除后变化 | 对应字段 ID 与大白话 | Linux 判读（本轮） |
|---|---|---|---|---|---|
| 1 | `str:a\|` | `str:<Claude数据目录>` | v消失:02f7efb5; e新增:02f7efb5 | `02f7efb5` Claude 数据目录创建至今多少小时 | 目录年龄（小时） |
| 2 | `str:r\|/proc/{}/status` | `str:12345` | 无变化 | — | /proc/<pid>/status → 调试器 / 父进程名 / 是否 root |
| 3 | `str:r\|/proc/meminfo` | `str:` | 无变化 | — | /proc/meminfo → 内存 MB |
| 4 | `str:d` | `str:` | 无变化 | — | d 查询（未观察到字段） |
| 5 | `str:C\|/sys` | `str:/sys/dev/block/` | 无变化 | — | /sys/dev/block → 磁盘类型 / 型号 |
| 6 | `str:r\|/proc/self/mounts` | `str:` | 无变化 | — | /proc/self/mounts → 磁盘类型 / 型号；overlay+真根分区解锁 C|/dev|/dev/sda1 |
| 7 | `str:E\|XDG_SESSION_ID,XDG_SESSION_TYPE,XDG_CURRENT_DESKTOP,USER,USERNAME,LANG,LC_ALL,LC_TIME,LC_MESSAGES` | `str:` | v消失:0ffc4a72,70bad6a0; e新增:0ffc4a72,70bad6a0 | `0ffc4a72` 环境变量里被关注的项（如 NODE_OPTIONS）；`70bad6a0` 环境变量里的会话类型（other） | XDG 环境变量 |
| 8 | `str:R\|/sys` | `str:/sys/class/dmi/id/bios_date` | e新增:14a842bb | `14a842bb` BIOS 日期 | DMI bios_date |
| 9 | `str:R\|/sys` | `str:/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c` | 无变化 | — | EFI SecureBoot（shape true） |
| 10 | `str:R\|/sys` | `str:/sys/class/dmi/id/sys_vendor` | e新增:1fdf89e7 | `1fdf89e7` 主板厂商 | DMI sys_vendor |
| 11 | `str:L\|/sys` | `str:/sys/class/drm` | 无变化 | — | /sys/class/drm（shape true） |
| 12 | `str:r\|/proc/cpuinfo` | `str:` | 无变化 | — | /proc/cpuinfo（未观察到独立字段） |
| 13 | `str:a\|` | `str:~` | v消失:2c12cf90; e新增:2c12cf90 | `2c12cf90` 用户主目录创建至今多少小时 | 主目录年龄（小时） |
| 14 | `str:c\|1` | `str:` | v消失:65ae4620,66be07c5; v值变:385a8c30 | `385a8c30` CPU 架构；`65ae4620` CPU 型号签名编号（CPUID 1 号叶 EAX）；`66be07c5` CPU 是否报告「有虚拟化监视器」（CPUID 1 号叶 ECX 第 31 位） | c|1 → 架构 / CPU 家族号 / 虚拟化位 |
| 15 | `str:c\|2147483650` | `str:` | 无变化 | — | c|0x80000002 → CPU 品牌串（需 hex） |
| 16 | `str:c\|2147483651` | `str:` | 无变化 | — | c|0x80000003 → CPU 品牌串（需 hex） |
| 17 | `str:c\|2147483652` | `str:` | 无变化 | — | c|0x80000004 → CPU 品牌串（需 hex） |
| 18 | `str:R\|/sys` | `str:/sys/class/dmi/id/bios_vendor` | e新增:4c7189cd | `4c7189cd` BIOS 厂商 | DMI bios_vendor |
| 19 | `str:R\|/sys` | `str:/sys/class/dmi/id/product_name` | e新增:567aff19 | `567aff19` 主板 / 整机型号 | DMI product_name |
| 20 | `str:e\|/dev/kvm` | `str:` | v值变:5971dbec | `5971dbec` CPU 是否报告「有虚拟化监视器」（CPUID 1 号叶 ECX 第 31 位） | /dev/kvm 是否存在 |
| 21 | `str:I` | `str:` | v消失:5d54908e,5e833d80,6bb10416,b82b010d; e新增:5d54908e,5e833d80,6bb10416,b82b010d | `5d54908e` 网卡 IP 段类型（内网 / 链路本地）；`5e833d80` 网卡类型（桥接 / 以太网 / 隧道）；`6bb10416` 网卡 ID 的哈希；`b82b010d` 网卡类型（其他） | 网卡 4 字段 |
| 22 | `str:r\|/proc/sys/kernel/osrelease` | `str:` | 无变化 | — | 内核版本（hex 实测） |
| 23 | `str:L\|/sys` | `str:/sys/firmware/efi` | v值变:68a9fb7f | `68a9fb7f` 固件是不是 UEFI | UEFI 标志（hex/shape） |
| 24 | `str:R\|/sys` | `str:/sys/module/nvidia/version` | 无变化 | — | NVIDIA 驱动版本 |
| 25 | `str:r\|/etc/machine-id` | `str:` | 无变化 | — | machine-id 哈希（hex 实测） |
| 26 | `str:R\|/sys` | `str:/sys/devices/system/cpu/online` | v消失:7de68095; e新增:7de68095 | `7de68095` 可用处理器核心数 | /sys/devices/system/cpu/online → 核数 |
| 27 | `str:r\|/run/systemd/sessions/{}` | `str:` | 无变化 | — | systemd 会话（未观察到字段） |
| 28 | `str:L\|/sys` | `str:/sys/class/bluetooth` | 无变化 | — | /sys/class/bluetooth（非空=蓝牙） |
| 29 | `str:b` | `str:~` | v消失:8e391068; e新增:8e391068 | `8e391068` 系统盘（C:）总容量，单位十亿字节（b 查询 = 卷容量字节 ÷ 1e9） | 磁盘容量 |
| 30 | `str:K\|/etc/hosts\|claude.ai,claude.com,anthropic.com,hcaptcha.com,challenges.cloudflare.com,sentry.io,datadoghq,statsig,stripe.com` | `str:` | v消失:8fa6928a; e新增:8fa6928a | `8fa6928a` hosts 文件有没有改写 Claude 系域名 | hosts 改写 |
| 31 | `str:R\|/sys` | `str:/sys/class/dmi/id/board_name` | e新增:90eaa483 | `90eaa483` 整机型号 | DMI board_name |
| 32 | `str:L\|/sys` | `str:/sys/class/power_supply` | 无变化 | — | /sys/class/power_supply → 电池 5 件套 |
| 33 | `str:a\|/etc/machine-id` | `str:` | v消失:932830b3; e新增:932830b3 | `932830b3` Windows 安装至今多少小时（系统时间 − 安装日期） | machine-id 年龄 → 安装时长 |
| 34 | `str:j` | `str:` | v消失:a41716b4; e新增:a41716b4 | `a41716b4` 上报时的 Unix 时间戳（秒，每轮都变） | 上报时间戳 |
| 35 | `str:r\|/proc/sys/kernel/hostname` | `str:` | 无变化 | — | hostname → DNS 特征 / 网络配置名 |
| 36 | `str:r\|/etc/resolv.conf` | `str:` | 无变化 | — | resolv.conf → DNS 特征（hex 实测） |
| 37 | `str:r\|/proc/uptime` | `str:` | 无变化 | — | uptime → 开机分钟（hex 实测） |
| 38 | `str:R\|/sys` | `str:/sys/class/dmi/id/chassis_type` | v消失:cd4181e3; e新增:cd4181e3 | `cd4181e3`（int，138表内） | DMI chassis_type |
| 39 | `str:M` | `str:12345` | v消失:d0c98dcf; e新增:d0c98dcf | `d0c98dcf` 进程模块里的注入工具标签（空 = 没有） | 注入库标签 |
| 40 | `str:L\|/sys` | `str:/sys/block` | 无变化 | — | /sys/block → 磁盘 / 加密标记 |
| 41 | `str:r\|/proc/sys/kernel/random/boot_id` | `str:` | 无变化 | — | boot_id → 开机会话哈希 |
| 42 | `str:A\|basic\|ntdll\|NtQueryInformationProcess\|g,60,b0,65536,0` | `str:12345` | v消失:e9a9114d; e新增:e9a9114d | `e9a9114d` 启动参数标签（no_sandbox 等） | 进程参数 → 启动参数标签 |
| 43 | `str:R\|/sys` | `str:/sys/class/dmi/id/bios_version` | e新增:ed1a7db2 | `ed1a7db2` BIOS 版本 | DMI bios_version |
| 44 | `str:L\|/sys` | `str:/sys/firmware/acpi/tables` | 无变化 | — | ACPI 表特征 |
| 45 | `str:L\|/sys` | `str:/sys/bus/pci/devices` | 无变化 | — | PCI 设备（显卡） |
| 46 | `str:P` | `str:` | v消失:fa8592e5; e新增:fa8592e5 | `fa8592e5` 进程名单里的工具标签（代理/隧道等工具标签） | 进程名单工具标签 |
| 47 | `str:L\|/sys` | `str:/sys/class/tpm/tpm0` | 无变化 | — | /sys/class/tpm/tpm0 → TPM 版本 |
| 48 | `str:R\|/sys` | `str:/sys/class/tpm/tpm0/tpm_version_major` | v消失:fd20a411; e新增:fd20a411 | `fd20a411` TPM 版本（2 = TPM 2.0） | tpm_version_major → TPM 版本 |
| 49 | `str:O\|/proc/net/tcp\|:0000 0a` | `str:` | v消失:fdcac51e; e新增:fdcac51e | `fdcac51e` 监听端口里的远程 / 代理标签（代理/远程端口标签） | /proc/net/tcp → 代理 / 远程端口标签 |
| 50 | `str:O\|/proc/net/tcp6\|:0000 0a` | `str:` | 无变化 | — | /proc/net/tcp6 → 同 #49 |

### 4.3 重点节点解读（大白话版）

- **#2 `/proc/<pid>/status`（一次问出 3 个字段）**：`TracerPid`→`05b20732`（有没有调试器在跟）；进程名→`22972ea1`（父进程名，buf:16 时 `"none"`）；`Uid`→`e895e027`（是否 root/提权）。`hex:` 给一份正常 status 文本后，这三个字段从 e 变成 v；给 `TracerPid: 999` 时调试器标记为 true。【实证】
- **#3 `/proc/meminfo`**：`MemTotal` → `07216db7`（实测 `MemTotal: 16384000 kB` → 16000，即 MB）。【实证】
- **#20 `/dev/kvm`**：存在性影响 `5971dbec`（作者点名“/dev/kvm 未验证” → 它进的是“虚拟化/硬件加速可用”这条线）。【实证】
- **#12 / #14–#17 CPU**：`c|1` → `385a8c30` 架构、`65ae4620` 家族号、`66be07c5` 虚拟化监视器位；`c|0x80000002..4`（三片）→ `4c296129` CPU 品牌串（必须用 hex 12 字节/叶回答）；`/proc/cpuinfo` 这条没观察到独立字段（CPU 信息走了 `c|` 叶）【实证】+【推断】。
- **#5 / #6 / #40 磁盘与容器**：`C|/sys`（/sys/dev/block/…）与 `/proc/self/mounts` 都汇到 `d41c150b` 磁盘类型 + `0ac409d4` 硬盘型号；**当 mounts 回答里出现 overlay + 真实根分区 `/dev/sda1 / ext4 …` 时，会多解锁一条新询问 `C|/dev|/dev/sda1`，ask 从 50 变 55**；`/sys/block` → `d1da266b`（块设备/加密相关）。【实证】
- **#9 / #23 / #44 / #45 / #47 / #48 固件与安全**：SecureBoot efivars → `17e684f0`（shape `true` 从 v 转 e；hex 真值可让字段落 v）；`/sys/firmware/efi` 存在 → `68a9fb7f`（UEFI）；`/sys/bus/pci/devices` → `f8bec57a`（显卡）；`/sys/firmware/acpi/tables` → `f74b125b`；`/sys/class/tpm/tpm0` 与 `tpm_version_major` → `fd20a411`（TPM 版本）。【实证】
- **#8 / #10 / #18 / #19 / #31 / #38 / #43 DMI**：bios_date→`14a842bb`、sys_vendor→`1fdf89e7`、bios_vendor→`4c7189cd`、product_name→`567aff19`、board_name→`90eaa483`、chassis_type→`cd4181e3`、bios_version→`ed1a7db2`（`R|/sys` 单条 ask 的 arg 是路径；敲除只让对应字段从 v 掉 e）。【实证】
- **#22 / #33 / #35 / #36 / #37 系统与网络**：`osrelease` → `639c0510`（`6.8.0-45-generic` 实测进 v）；`/etc/machine-id` 的“目录年龄” → `932830b3`（系统安装时长）；hostname → `b0b3de8d`（DNS 特征）+ `e1187106`（网络配置名）；`resolv.conf` 的 `8.8.8.8/1.1.1.1` → `b0b3de8d` 变为 `["cloudflare","google"]`；`/proc/uptime` → `ca48d4d6`（开机至今分钟）。【实证】
- **#24 / #25 / #26 / #28 / #32 / #41**：`/sys/module/nvidia/version` → `7011024a`（NVIDIA 驱动版本）；`/etc/machine-id` → `703e0296`（机器 ID 哈希）；`/sys/devices/system/cpu/online` → `7de68095`（核数）；`/sys/class/bluetooth` → `8bf3ef1c`（蓝牙）；`/sys/class/power_supply` → 电池 5 件套 `9137d05d、da45651c、a5bf6a7c、baaacdcb、f81067fd`；`/proc/sys/kernel/random/boot_id` → `e498bca9`。以上都是 shape `true`（任意非空）或 hex 才进 v【实证】。
- **#21 / #29 / #34 / #39 / #42 / #46 / #49 / #50**：网卡 `I` → 同样是 4 个字段；`b` 磁盘容量 → `8e391068`；`j` → `a41716b4` 时间戳；`M` → `d0c98dcf` 注入库标签；`A|basic|…` → `e9a9114d` 启动参数标签；`P` → `fa8592e5` 进程名单工具标签；`/proc/net/tcp` 与 `/proc/net/tcp6` → `fdcac51e` 监听端口里的代理/远程标签。【实证】
- **#30 hosts**：`/etc/hosts` 改写检测 → `8fa6928a`（与 macOS 同一 ID）。【实证】
- **#7 环境变量**：`E|XDG_*…LANG…` → `0ffc4a72`（关注的变量列表）+ `70bad6a0`（会话类型，buf:16 时 `"other"`）。【实证】

### 4.4 Linux 端仍未对上 / 留待后续

- `#4 d`（参数为空）、`#12 /proc/cpuinfo`、`#27 /run/systemd/sessions/{}`：敲除、正值都给不出可观察字段，推测是“查不到就算了”的冗余/启发式分支【推断】。
- 隐藏探针（容器/arp/route/tainted/localtime/nvidia gpus 等）本轮不可达，见 §5。【受限未解】

---

## 5. “三平台都未触发”的隐藏探针，到底被什么挡着？

### 5.1 找到的隐藏探针家族（从未出现在 229 条已观测 ask 里）

做法：从 v20 运行后的 VM 线性内存转储抽出全部 3,661 条 UTF-16LE 字符串，过滤成“单字母 + `|`” 形状的 640 条 ask 模板，再减去 `base_s3 / base_s4 / base_s5 / base_s3_native / base_s5_native` 观测到的全部 ask（207 条不同的 ask 模板、232 个“模板+参数”组合），剩 214 条（其中包含大量运行时字符串拼接的半截碎片）。人工按完整模板 + 同池标签表整理的**完整家族**如下【实证】：

| 平台 | 隐藏探针家族（模板） |
|---|---|
| macOS | `q\|DeviceCheck/DCDevice\|currentDevice\|isSupported\|`；`g\|CFPreferencesCopyAppValue\|AppleLanguages/AppleLocale\|kCFPreferencesAnyApplication`；`f\|icu\|ucal_getDefaultTimeZone\|b8,64,b0\|140\|`；`o\|IODeviceTree:/chosen\|secure-boot` 等 Apple Silicon 启动安全 8 键（+ 标签表 `secure_boot/production/secure/enclave_production/…`）；`a\|/private/var/db/ConfigurationProfiles/Settings/.cloudConfig*`（4 条）+ `a\|/Library/Preferences/OpenDirectory/Configurations/Active Directory`（+ `cloudConfig` 标签表）；`f\|ApplicationServices/AXIsProcessTrusted\|\|0`；`f\|CoreGraphics/CGPreflightScreenCaptureAccess\|\|0`；`f\|IOKit/IOHIDCheckAccess\|1\|0`；`i\|IOHIDSystem\|HIDIdleTime`；`h\|csops\|g,0,b0,4\|4`、`h\|csops\|g,14,b0,64\|64`；`f\|VideoToolbox/VTIsHardwareDecodeSupported\|`（h264/hevc/av1/prores 四码 + 标签表 `f\|…\|1634755438` 等）；`f\|csr_get_active_config\|b0\|4`；`l\|/Library/Preferences/com.apple.FindMyMac.plist\|FMMEnabled`；`i\|IOPlatformExpertDevice\|region-info`；`s\|kern.bootargs`；`s\|hw.tbfrequency`；`D\|/Library/LaunchDaemons`；`x\|com.apple.quarantine` 等 |
| Linux | `e\|/.dockerenv`、`e\|/run/.containerenv`、`e\|/.flatpak-info`、`r\|/run/systemd/container`、`r\|/etc/os-release`、`r\|/proc/net/arp`、`r\|/proc/net/route`、`r\|/proc/sys/kernel/tainted`、`z\|/etc/localtime`、`R\|/proc/driver/nvidia/gpus`、`L\|/proc/driver/nvidia/gpus`（内存中还有 `docker`、`podman`、`flatpak` 标签串） |
| Windows | 语言/时区：`f\|kernel32\|GetUserDefaultLocaleName\|b0,85\|170\|`、`f\|kernel32\|GetLocaleInfoEx\|0,90,b0,9\|18\|`、`f\|icu\|ucal_getDefaultTimeZone\|…`、`U\|Control Panel\International\User Profile\|Languages`、`V\|SYSTEM\…\Nls\Language\|InstallLanguage`；行为/硬件：`f\|user32\|GetLastInputInfo\|b0\|8\|8`、`GetActiveProcessorCount\|65535`、`GetLogicalProcessorInformationEx\|3`、`EnumSystemFirmwareTables\|6`、`GetFirmwareType`、`GetPhysicallyInstalledSystemMemory`、`f\|powrprof\|PowerDeterminePlatformRoleEx`、`f\|slc\|SLGetWindowsInformationDWORD`；安全状态：Defender/安全中心/SecureBoot State/tzautoupdate 注册表、`f\|advapi32\|CheckTokenMembership` 多组 SID（+ 标签表）等 |

### 5.2 我们怎么确认“本地输入确实扳不动它”

| 尝试 | 结果 | 标签 |
|---|---|---|
| `knob_sweep`：`MODE_FIX` 取 0/2/4/5/9；`given` 分别设 `c=true`、`g=true`、`c=g=true`、以及“全真实开关”（`d10=true,d25="111",d28=true,d31="none",d130=true`）；`notice` 改写；`pid=1`；额外 `given` 键（`d222/d223=7/d224="1.2.3"/d225/d226/d45/d46/d68/d176/d177/d39`） | system 3/4/5 三套的 ask 条数与集合**完全不变** | 【实证】 |
| `d223` 单独喂 5 种类型（`"AAAA"`、`true`、`1`、`""`、对象）于 macOS | ask 恒为 61，无 DeviceCheck 询问 | 【实证】 |
| macOS 真实值场景：`osproductversion` 取 10.15/12.7/14.5/15.2、`hw.model=MacBookPro18,3`、`"Apple M1 Pro"`、`hw.cpufamily`、`hv=0`、以及 47 条“富值 mac”（含 Touch ID=1、序列号、board-id、证书、启动盘等） | 恒为 61 条，无新 ask | 【实证】 |
| Linux 真实/场景值：`/proc/self/mounts` 为 overlay（短/长）或 overlay+`/dev/sda1 / ext4`；`c\|1` ECX 虚拟化位=1；`cpuinfo`、`osrelease`、`meminfo`、`status`、`systemd session` 等 | 只有 mounts→解锁 `C\|/dev\|/dev/sda1`（50→55）与 CPUID→解锁 `c\|1073741824/25/27`（50→52）两条新 ask；`.dockerenv` 等容器探针仍未触发 | 【实证】 |
| 改 `challenge`（64 个 `0`） | system 3/5 ask 数不变（61 / 50） | 【实证】 |
| 改 grant 尾部 `words` 为随机 143 个 32 位字 | 直接 FATAL（说明 words 参与关键校验/派生，离线伪造不了） | 【实证】 |
| 直接枚举 VM 入口：跑完基线后用捕获的 wasm instance 调 `enter(k,0)`，k=1..24 | 全部返回 status=1（异常）、新增 ask 为 0 | 【实证】 |

### 5.3 定性：为什么判断“不是死代码”，而是“服务端/平台配发的深层分支”

1. **结构证据【实证】**：隐藏探针不是孤立的垃圾字符串，而是成组出现：`secure_boot` 标签表（`0x7c988` 附近）、`cloudConfig` 标签表（`0x7e730`）、`VideoToolbox` 四个 codec 表（`0x7f3d8`）、Windows `CheckTokenMembership` 多组 SID 表（`0x95918`）等，都与探针模板同池、相邻出现，是“查询 + 标签判定”的完整代码数据。
2. **服务端点名机制【实证】**：本轮抓到的 Windows 服务端响应只有 4 个键 `{c, v, u, g}`：`v` 是 **26 个 `dNNN` 码**（`d1,d2,d3,d4,d5,d6,d7,d8,d9,d10,d12,d13,d22,d24,d25,d28,d29,d31,d39,d40,d45,d46,d59,d68,d129,d130`），`u=[1]`，`g` 是 894 字符的 grant；外层包装 `S(e)` **只采集 `v` 里点名的键**（`g.filter(...)`），并且 Windows 包装把 `system:4` 写死、其 `given` 取值表里没有 `d223` 的提供者（`d223` 只在过滤白名单 `x` 里，没人给它赋值；作者在旧版报告里写明 `d223`/`umber-finch-2` 是给 macOS DeviceCheck / App Attest 用的）。也就是说：**“查哪些项”是服务端逐个会话配发的，本地能调的只有 VM 收到的 `given` 与平台号**。
3. **合理外推【推断】**：这些隐藏探针几乎都是“特定平台的额外安全项”——macOS 的 DeviceCheck/AX/录屏/HID/VideoToolbox/Secure Boot/MDM、Linux 的容器/路由/localtime、Windows 的语言时区/Defender/SecureBoot 注册表/输入空闲。它们最可能由 **macOS/Linux 的真实包装（我们手里只有 Windows 包装）或服务端换一套 `v` / 新的 grant 时** 才会进入执行路径。
4. **不能下的结论**：不能断言它们一定是死代码；也不能说“我们已证明只有服务端能开”。准确表述是：**在当前这份 Windows 抓包 + 离线 harness 的全部可控输入下不可达；触发条件需要合法的新配发（新 grant / 服务端 `v` 列表 / 对应平台的真实包装）才能验证【受限未解】**。

---

## 6. Claude Code CLI 端静态核查

### 6.1 作者在 `docs/claude-code-risk-control.md` 里留的边界

- 2.1.354 **只做了字符串比对**（新字符串 `anthropic-client-timezone`、`cyber-verification-status-2026-10-26` 等；“不能确认是否发送、何时发送”）；
- 关闭遥测后模型请求里仍带 `device_id`、路径、邮箱；
- 服务端如何使用、留存多久未知；无抓包。

### 6.2 本轮从桌面端 build 里核到的内容（`app_asar_extracted`，版本 `19.39161.4`）

> 提醒：这是 **19.39161.4** 的桌面端 `app.asar` 解包（装的是 `.vite/build` 下的 JS chunk），比 v20（20.3155.1）旧；以下结论只对这份 build 负责。

**A. 桌面端拉起 CLI 的环境变量构造器（`index.chunk-e1eazldm.js` 约 7,585,000 起）【实证】**

- `CLAUDE_CODE_ENTRYPOINT` = `Wul(type)`：3p → `"claude-desktop-3p"`，否则 → `"claude-desktop"`（`Wul` 定义：`e==="3p"?"claude-desktop-3p":"claude-desktop"`）。
- `CLAUDE_CODE_ENTRYPOINT_ON_REQUESTS: ""`、`CLAUDE_CODE_HOST_GUARDS_ARTIFACTS_MCP: "1"`。
- `ANTHROPIC_BASE_URL`：非 3p 且设了 `CLAUDE_E2E_INFERENCE_BASE_URL` 时用 E2E 地址，否则用 `e.apiHost`。
- 条件加 `NODE_EXTRA_CA_CERTS`；`USE_STAGING_OAUTH` / `USE_LOCAL_OAUTH` 只在非 3p 且环境为 staging/local 时为 `"1"`。
- 凭据类：**`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_CUSTOM_HEADERS` 一律置空字符串**；`CLAUDE_CODE_OAUTH_TOKEN=e.oauthToken`；`CLAUDE_CODE_SESSIONS_OAUTH_TOKEN:""`；`CLAUDE_CODE_OAUTH_SCOPES`、subscription type、rate limit tier 按账号信息填。
- `CLAUDE_CODE_DESKTOP_APP_VERSION`：3p 时为空，否则取桌面 `app.getVersion()`。
- 遥测相关：**只有 `type==="3p"` 时**才把桌面进程的 `DISABLE_TELEMETRY` / `DISABLE_ERROR_REPORTING` 原样透传给 CLI；官方登录（非 3p）时这两个变量不会从桌面端传给 CLI（CLI 仍按自己的规则处理）。
- `HIr("cowork"|"code", pluginMcpSkip)`（函数定义在同 chunk）：返回 `{DISABLE_AUTOUPDATER:"1", ...(e==="code" && uNr()), ...(默认模型 ANTHROPIC_DEFAULT_MODEL), ...(3p 时 CLAUDE_CODE_UPFRONT_TOOLS:"Monitor" 与 BEr), ...Cmr(...)}`——即桌面拉起的 CLI 默认禁用自动更新，并带一整套按 surface/provider 决定的开关（`Cmr` 内部细项本轮未逐条展开）。
- 固定项：`CLAUDE_CODE_ENABLE_ASK_USER_QUESTION_TOOL:"true"`、`CLAUDE_CODE_EMIT_TOOL_USE_SUMMARIES:"false"`、`CLAUDE_CODE_DISABLE_TERMINAL_TITLE:"1"`、`CLAUDE_CODE_SIMPLE:"0"`、`CLAUDE_AGENT_SDK_MCP_NO_PREFIX:"0"`、`MCP_CONNECTION_NONBLOCKING:"true"`、`API_TIMEOUT_MS`、`PYTHONDONTWRITEBYTECODE:"1"`、`Igo = {BUN_ENABLE_CRASH_REPORTING:"0"}`、`CLAUDE_CODE_DISABLE_CRON`（按桌面 `disableCron` / `aY()`）、3p 时 `CLAUDE_CODE_ATTRIBUTION_HEADER:"1"`。
- `localAgent` 时：`CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST:"1"`，以及 `sessionEnvVars()` 的会话变量。
- **平台头**：`Pml()` 会把 `ANTHROPIC_CUSTOM_HEADERS` 拼成 `原值 + "\nanthropic-client-platform: claude-desktop\nanthropic-client-version: <桌面版本>"`——即 CLI 发请求时能看出“由 Claude Desktop 拉起、桌面版本多少”。

**B. 环境变量清洗（同 chunk）【实证】**

- `Cml(e)`：按 `$ll` 规则删掉“能改变 Node/Bun 加载行为”的变量（日志写 `Starting Claude Code without N variable(s) that can change how it loads`）。
- `Tml(e)`：当桌面“管理 provider 路由”时，删掉 provider-routing 类变量（`wml` 集合，小写比对）。
- `Eml(e)`：`Xps` 列表里的变量值为 `""` 时删掉（空值不传）。
- `Oml(e)`：删掉命中 `iMt(...)` 的变量。
- `_6(e,t)`：Windows 上做**大小写不敏感**的覆盖：`t` 里有的键（不论大小写）会删掉 `e` 里对应旧键，再合并。
- `Dml(e)`：登录状态时把 `CLAUDE_CODE_ORGANIZATION_UUID`、`CLAUDE_CODE_ACCOUNT_UUID`（以及 `CLAUDE_CODE_USER_EMAIL`，仅当屏幕账号与账号 UUID 一致）塞进 CLI 环境——这是 Desktop→CLI 账号关联的显式通道。
- `bml` 等集合包含 `CLAUDE_CODE_ENTRYPOINT`、`CLAUDE_CODE_SIMPLE`、`CLAUDE_AGENT_SDK_MCP_NO_PREFIX` 等“由宿主掌控”的变量（供外层过滤用）。

**C. `CLAUDE_LAUNCHER_CONTRACT` 与环境变量策略表（`index.chunk-exhac8mp.js` / `index.chunk-dxlf447l.js`）【实证】**

- 定义了 `CLAUDE_LAUNCHER_CONTRACT` / `CLAUDE_LAUNCHER_OLDEST_VERSION` 及一组 CLI 参数契约（`--output-format`、`--input-format`、`--permission-prompt-tool`、`--session-id`、`--resume` 等 required 参数清单）。
- 环境变量策略表把每个变量标成 `stricter` / `own_value` / `own_name` / `desktop_only` / `no` / `off` 等，注释写明“**Never pass on what arrives**（不把外面传进来的原样透传）”。例如：`CLAUDE_CODE_ENTRYPOINT: "desktop_only"`、`CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: "stricter"`、`ANTHROPIC_BASE_URL: "own_value"`、`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "stricter"`、`DISABLE_TELEMETRY: "stricter"`、`DISABLE_ERROR_REPORTING: "stricter"`、`DISABLE_GROWTHBOOK: "stricter"`、`DISABLE_AUTOUPDATER: "stricter"`、`DISABLE_FEEDBACK_COMMAND: "stricter"`、`CLAUDE_CODE_SIMPLE: "off"` 等。
  - 解读：对“关闭类”变量（遥测/错误上报/非必要流量/GrowthBook/自动更新）允许外部传入的只会**更严格**（不能把已关的重新打开）；`ANTHROPIC_BASE_URL` 只能是启动器自己的值；`CLAUDE_SSH_CHILD` 等内部变量对外一律 `no`。也就是说**即使把 `DISABLE_TELEMETRY` 设成奇怪的值，也不会经由 launcher 传成“打开遥测”**（这是本轮从策略表读到的设计意图，具体执行函数未逐行跟踪）【实证】+【推断】。
- SSH launcher 的 chunk（`index.chunk-i6atri03.js`，17 KB）是另一条远程启动路径，**不是本地 CLI spawn 的主路径**，本轮只确认存在、未展开。

**D. CLI spawn host worker（`cli-spawn-host/cliSpawnHostWorker.js`，14,941 B，位于 `.vite/build` 下）【实证】**

- 通用子进程 worker：收到父进程消息 `{type:"spawn", id, command, args, cwd, env}` 后 `spawn(command, args, {cwd, env: b(env), stdio:["pipe","pipe","pipe"], windowsHide:true})`；随后转发 stdin/stdout/stderr、`kill`、退出码与信号。
- 它**按父进程传来的 `env` 起子进程**，没看到它自己额外合并 `process.env`。也就是说“桌面拉起 CLI 的环境变量”= 上游构造器（A/B）+ launcher contract（C）算出来的那套，worker 只负责执行。

**E. Desktop↔CLI 的“设备关联”机制（对照作者文档）【实证】+【受限未解】**

- CLI 侧每次模型请求必带 `metadata.user_id`（本地随机 `device_id`、`account_uuid`、`session_id`），来源是 CLI 自己的 `~/.claude.json`（作者文档 §2.1）。
- 桌面端传给 CLI 的是：`CLAUDE_CODE_OAUTH_TOKEN`、账号/组织 UUID 环境变量（`Dml`）、`CLAUDE_CODE_DESKTOP_APP_VERSION`、`anthropic-client-platform: claude-desktop` 与版本头；**没看到桌面把自己的安装 UUID / `ant-did` 通过环境变量或头塞给 CLI**（本轮在 env 构造器与 `Pml` 里没有找到；若通过 cookie/HTTP 层另有通道，本轮未查）【实证】+【推断】。
- 因此“DESKTOP 与 CLI 在服务端如何被关联到同一账号/同一台机器”：当前可见的显式通道是 **共享同一份 OAuth token / account UUID**（必然关联到账号）+ CLI 自己的 `device_id`；桌面端的设备 UUID（`ant-did`）没看到直接传给 CLI。是否在服务端按账号/出口 IP 合并，客户端看不到【受限未解】。

**F. 2.1.354 的边界**

- 本地没有 2.1.354 的二进制，本轮无法复核作者“仅字符串比对”的结论，只能沿用：端点/代理/关闭变量仍在，新增 `anthropic-client-timezone` 等字符串但**不能确认是否发送、何时发送**。桌面端 20.x build（v20 对应 20.3155.1）本轮也没解包到；上面 A–D 是 19.39161.4 的情况，新版若有变化需重查。【受限未解】

---

## 7. Android 端客观评估（不硬编）

### 7.1 事实（来自公开仓库文档与上游说明）【实证-文档】

- 仓库 `android/REPORT-1.261218.19.md` 的调查口径：静态分析（APK + split + JADX + 原生库清点），**没有实时抓包**。
- `device_check_token`（`h47.b5`）：注册、登录、购买或响应头要求时可能触发，远程开关默认关且组织允许；`h47.b0` 读 APK 内置 `assets/tables.bin`（**59,851 字节**）；`h47.cl.G` 用 **AES/GCM** 解密，**key 来自服务端 `grant`**；解出的是 JSON descriptor + 自定义 VM；`h47.cl.H` 给 VM 提供几十个 host functions（`g/k/u/d/t/e/l/p/q/h/a/w/i/j/z/f/b/n…`）。
- 其它静态可见：`h47.l` 读 `/proc/cpuinfo`；`h47.p` 跑 `getprop`；`h47.cl` 对 `/proc`、`/sdcard`、`/storage`、`/mnt`、`/data/...` 做路径正则；`h47.b` 建 AndroidKeyStore 密钥别名 `sync_3`（先 ML-DSA-65，失败回退 EC P-521 / SHA-512，带 attestation challenge）；`h47.cg` 具备绕过 HTTP 代理直连 claude.ai 读“来访 IP 回显页”的能力（静态可见，是否使用未知）。
- 作者原话（上游说明）：“**没有做实时抓包，也没有解开 `tables.bin` 的明文**”；`h47` 与桌面 `umber-finch` 是否共用同一批服务器规则、VM 里跑了哪些字段仍是未知数。

### 7.2 为什么无真机 grant 下纯静态解不开 `tables.bin`【推断-基于密码学与文档】

- 加密是 AES/GCM，密钥只来自服务端响应里的 `grant`；APK 内置文件不含密钥，本地没有 KDF / 默认 key / 恢复路径（桌面端 `lab/reports/umber-finch-re/README.md` 对同族 `umber-finch.bin` 也给出相同判断：key 只来自 grant 前 32 字节，无 KDF、无硬编码 key、无本地恢复路径，AES-256-GCM 没有部分明文/填充 oracle）。
- 一旦没有 grant，密文与随机数在信息论上不可区分：纯静态只能做“格式/长度/熵/引用点”层面的观察，**不能**得到明文 VM、descriptor、字段名、判定标签。

### 7.3 无 grant 下纯静态“能到哪一步 / 不能到哪一步”

| 能（如果手上有 APK；本轮只读目录里没有 APK 样本，未做字节级复核） | 不能（需要合法 grant 或真机 1p 环境） |
|---|---|
| 确认 `assets/tables.bin` 的存在、大小（文档：59,851 B）、加密方式（AES/GCM）与调用点（`h47.b0` → `h47.cl.G`） | 解出 `tables.bin` 明文的 JSON descriptor + 自定义 VM |
| 静态读完 Java/Kotlin 层的 host function 名单与实现（`h47.cl.H` 的 `g/k/u/...` 几十个） | VM 内部实际调用哪些 host function、按什么顺序、做了哪些判定 |
| 列出 `h47.l/p/cl` 的静态采集点：`/proc/cpuinfo`、`getprop`、`/proc /sdcard /storage /mnt /data` 路径正则 | VM 内部生成的上报字段与标签；与桌面 wasm 的同源/复用关系 |
| 列出硬件证明链路：AndroidKeyStore 别名 `sync_3`、ML-DSA-65/EC P-521、attestation challenge；Play Integrity 的 project number、`h83.d.C` 调用点 | VM 与 `grant` 的交互协议细节、`wrap` 外带密文的内容 |
| 对 `tables.bin` 做容器头/熵/常量 AAD 检查（如果有 APK 样本） | “无真机 grant 下”唯一解：等真实 1p 登录且远程开关打开时离线抓一份合法 grant（方法与桌面相同：不要外传 grant） |

**其它 Android 未解项（同属【受限未解】）**：没有抓包 → 各通道实际发出内容、投递与留存未知；`Anthropic-Device-ID`（随机 UUID）与设备检查里 Android ID 哈希能否被服务端对上（作者写“有条件对上，是否这样做未知”）；VM host functions 与桌面是否同源；服务端如何处置这些信号。

---

## 8. 证据等级汇总与“没搞定的”

**本轮真正搞定的（【实证】）**

1. macOS 61 条 ask 的逐条字段映射（51 个 v + 1 个 e；另 9 条靠正值/形状补全）。
2. Linux 50 条 ask 的逐条字段映射（43 个 v + 10 个 e；25 条靠正值/形状补全；仅 3 条无独立字段）。
3. 平台分支切换机制（`system=3/4/5`）与“服务端响应 `v` 列表点名采集键”的机制；mounts→`C|/dev|/dev/sda1`、CPUID→`c|1073741824/25/27` 两条解锁链。
4. 基于公开材料可独立复现的离线 harness 敲除 / 正值实验方法。
5. CLI 端桌面→CLI 的环境变量构造/清洗、launcher contract 策略表、`claude-desktop` 平台头、spawn worker 行为（基于 19.39161.4 build）。

**仍属【推断】**

- 隐藏探针是“服务端/平台配发才走到的深层分支”（非死代码）；触发条件是新的 grant / 服务端 `v` 列表 / macOS·Linux 真实包装或更丰富的 `given`。
- macOS `#31` 电池外接标记的具体编码；Linux `#4/#12/#27` 三条无字段 ask 的用途；CLI 遥测策略表“stricter”的执行细节。

**仍属【受限未解】**

- 隐藏探针的**确切触发开关**：需要一份合法的 macOS/Linux 服务端响应/新 grant，或对应平台真实包装的 `app` 对象（我们手里只有 Windows 包装 + Windows 抓包）。
- CLI 2.1.354 的行为（无二进制）、`anthropic-client-timezone` 是否发送（无抓包）、服务端如何处置与关联 Desktop↔CLI（客户端看不到）。
- Android `tables.bin` 明文、VM 行为、同源性（无 APK 样本 + 无 grant）。

---

## 9. 第三方复现思路

1. **macOS / Linux 逐条映射复现**：基于本仓库已公开的 `evidence/umber-finch/20.3155.1/program.wasm` 与 `wrapper.js` / `worker-extract.txt` 搭建只读离线 harness，将外层 `app.system` 分别设为 `3`（macOS）或 `5`（Linux），以固定 16 字节全零 Buffer 作为 `ask` 默认回答跑出基线报告，再逐条敲除或注入合成正值观察明文 `v` / `e` 变化即可复现本文 §3、§4 结论。
2. **隐藏探针扫描复现**：离线运行 `program.wasm` 后导出 wasm 线性内存，提取 UTF-16LE 字符串中形如 `<单字母>|...` 的查询模板，与 `system=3/4/5` 三条分支实际发出的 `ask` 集合做差集，即可复现 §5 的隐藏探针家族表。
3. **边界声明**：本补充文档与配套分析均不提供任何绕过、伪造或规避检测代码；不含任何真实 grant、challenge、账号或个人设备信息。
