# 补充：`umber-finch` Windows 内层深度拆解

> 这篇补充对应主报告第一章和 [`evidence/umber-finch/README.md`](../evidence/umber-finch/README.md) 里“尚未解决 / 我们不知道的部分”。
>
> **观察对象**：Claude Desktop `20.3155.1`（Windows，`system=4`）解密后的 wasm，即本仓库已公开的 `evidence/umber-finch/20.3155.1/program.wasm` 与 `program.wat`；旧版 `19.39161.4` 只用于 ask 集对照。下文提到的函数编号、内存地址都来自这一版。
>
> **配套脚本**：[`evidence/umber-finch/verify_kdf_and_mac.mjs`](../evidence/umber-finch/verify_kdf_and_mac.mjs)。纯 Node.js 内置 `crypto`，只做密码学公式验算，默认用内置合成向量自检。
>
> **边界先说在前面**：这是一份纯静态 / 离线只读研究的补充，不含任何绕过、伪造、欺骗检测的代码或操作配方，也没有服务端视角。文中所有设备标识、密钥、哈希示例都是**合成值**，不含真实抓包 `grant/challenge`、本机标识或原始报告。结论只对应我们手上的 `20.3155.1`（必要时用 `19.39161.4` 对照），不能外推到未来版本或线上服务端规则。

---

## 一览：这份补充补上了什么

| 原文里的未解项 | 这份补充给出的结论 | 位置 |
| --- | --- | --- |
| 输出尾部 16 字节校验值的算法未知 | 不是标准 AEAD 标签，而是自拼的 `HMAC-SHA256(macKey, IV ‖ 密文)[0:16]`；`macKey` 来自三层 HMAC KDF | [§1](#1-报告封包kdf-与尾部-16-字节) |
| `pad` 的 key 怎么来的（原文“共享密钥当 key”需要修正） | `padKey = HMAC-SHA256(K2, "pad")`，不是 ECDH `sec` 本身；`sec` 只作第一层 HMAC 的消息 | [§1.2](#12-四步公式) |
| `random(32)` 的用途 | 在 P-256 grant 分支（未走 wrap）里**未被使用**：把 `random(32)` 全换成固定字节后，13 次 SHA-256 输入和最终输出都不变 | [§1.4](#14-random32-在-p-256-分支未被使用证伪实验) |
| 136 个字段和 153 次查询的逐项对应没有完全还原 | 138 个内层字段全部落地（8 个“对不上来源”的字段已定位）；136 vs 138 是回放 / 原生两种口径的完整度差；外层 38 + 内层 138 = **176** 个字段编号 | [§2](#2-14-个设备指纹哈希的原文公式) [§4](#4-138-个内层字段与-136--176-的口径) |
| 哪些端口、进程、模块、虚拟机、hosts、DNS 信号会点亮哪个字段 | 完整判定规则表；`sing_box` 标签来自**进程名单查询 `P`**（字段 `fa8592e5`），不是端口也不是模块 | [§5](#5-判定规则表端口进程模块虚拟机hostsdns) |
| 单字母查询 `y` / `o` / `r` / `i` 的语义 | 已用只读 API 钩子 + 独立交叉验证对上号 | [§3](#3-四个单字母查询yo-ri-的语义与验证方法) |
| macOS / Linux 分支的 ask 集与字段含义 | ask 集已跑出：Windows 155 / macOS 56 / Linux 51；macOS、Linux 的字段语义只做到部分（空答案下分别解出 23 / 37 项），没有逐项命名 | [§6](#6-三平台-ask-集对照隐藏探针与不采的项目) |
| 内层到底采不采时区、语言、IPv6 | 三条分支的内层都不采时区 / 语言；时区、语言只在外层 facts `d18–d21`。内层也不采 IPv6（addon 有相关导出，但 155 条 ask 里 0 次调用） | [§6.5](#65-时区与语言不采只在外层-facts) [§6.6](#66-ipv6-不采) |
| 第三方怎样自己复现验算 | 运行 `verify_kdf_and_mac.mjs`（纯密码学）；或对仓库公开的 `program.wasm` / `program.wat` 按 §7 的步骤做离线日志观测 | [§7](#7-复现方法) |

仍然没解决、仍然不知道的部分集中在 [§7.3](#73-仍不知道的边界)。

---

## 1. 报告封包：KDF 与尾部 16 字节

### 1.1 最终发出的 blob（8,291 字节）

wasm 收尾时把 8,192 字节明文报告（`{"c":…,"v":{138 个字段},"e":[]}`）封成一个固定 8,291 字节的 blob，再以 base64url 交回主进程：

```text
偏移        长度    内容
[0:2]       2 B     版本 / 标志：04 01
[2:67]      65 B    客户端临时公钥 P（未压缩 P-256 点，0x04 开头）
[67:83]     16 B    IV
[83:8275]   8192 B  密文 = 明文 XOR AES-256-CTR 密钥流
[8275:8291] 16 B    tail16：尾部 16 字节校验值
------------------------------------------------------------
合计        8291 B
```

### 1.2 四步公式

记 `‖` 为直接拼接（字符串按 UTF-8 取字节），`HMAC-SHA256(key, msg)` 的 key 与 msg 位置如下：

```text
sec      = P-256 ECDH 共享密钥（32 字节；hostAct 的 agree 步骤返回）
K1       = HMAC-SHA256(key = "ds4-seal", msg = sec)
K2       = HMAC-SHA256(key = K1, msg = "ds4-root" ‖ modeByte ‖ P ‖ Q ‖ 0x01)
padKey   = HMAC-SHA256(key = K2, msg = "pad")
macKey   = HMAC-SHA256(key = K2, msg = "mac")
cipher   = AES-256-CTR(key = padKey, iv = IV, plaintext = 8192 B 明文报告)
tail16   = HMAC-SHA256(key = macKey, msg = IV ‖ ciphertext)[0:16]
```

各输入从哪里取：

| 输入 | 长度 | 含义 |
| --- | ---: | --- |
| `sec` | 32 B | 客户端临时私钥与服务器公钥算出的 P-256 ECDH 共享密钥（离线 harness 里由 `agree` 宿主调用返回） |
| `modeByte` | 1 B | 解码后 `grant` 的第 33 字节（0 起算下标 32；抓包那次为 `0x01`） |
| `P` | 65 B | 客户端临时公钥，同时也在最终 blob 的 `[2:67]` |
| `Q` | 65 B | 服务器公钥，`grant[33:98]` 这 65 字节 |
| `IV` | 16 B | 本次封包随机 IV，blob `[67:83]` |

两点说明：

- **① + ② 就是 HKDF-SHA256 的 Extract 加第一块 Expand**：salt 是 `"ds4-seal"`，IKM 是 `sec`，info 是 `"ds4-root" ‖ modeByte ‖ P ‖ Q`，末尾的 `0x01` 是 HKDF-Expand 风格的计数字节（第 1 块）。之后 ③ 再按用途拧出两把子密钥：`pad` 给加密，`mac` 给校验。
- **原文里“共享密钥当 key”需要修正**：AES-256-CTR 的钥匙是 `padKey`，不是 `sec` 本身；另外，解开 `umber-finch.bin` 容器用的 `grant[0:32]`（AES-256-GCM）和这里给报告上锁的 `padKey` 是两把不同的钥匙。

### 1.3 日志里 13 次 SHA-256 分别在算什么

我们用离线日志观测抓到了一次完整封包里的 13 次 SHA-256 输入（编号沿用观测顺序）：

| # | 内容 |
| ---: | --- |
| 0 | `sha256("")`（空串；就是标准空哈希 `e3b0c442…`） |
| 1 | `sha256("app-report-id/v1:fonts_id:" + 上一条)`（占位答案下，字体名单为空） |
| 2 | `sha256("app-report-id/v1:boot_id::nan")`（占位答案下，GUID 为空、时间为 `nan`） |
| 3 + 4 | HMAC 内层 + 外层：`HMAC("ds4-seal", sec)` → `K1` |
| 5 + 6 | HMAC 内层 + 外层：`HMAC(K1, "ds4-root"‖mode‖P‖Q‖01)` → `K2` |
| 7 + 8 | HMAC 内层 + 外层：`HMAC(K2, "pad")` → `padKey`（AES 钥匙） |
| 9 + 10 | HMAC 内层 + 外层：`HMAC(K2, "mac")` → `macKey` |
| 11 + 12 | HMAC 内层 + 外层：`HMAC(macKey, IV ‖ 密文)` → 前 16 字节就是 `tail16` |

HMAC 的内外层在哈希输入里能直接认出来：内层是 `key XOR 0x36` 填充块，外层是 `key XOR 0x5c` 填充块，把两块拼回去就能读出每次 HMAC 的 key 和 data。

顺带记一笔：在挖出这套结构之前，常见候选都试过且不中——sha256/512、sha1、md5、blake2、sha3、shake、常规 HMAC 拼接、AES-GCM 认证标签（多 key、多 AAD）、AES-ECB 计数块、CTR 第 512 块、XOR 折叠、xxh3_128、Poly1305、带长度前缀的拼接。原因后来看很简单：`tail16` 不是某种密码库标准库直接产生的标签，而是程序自己按 `HMAC(macKey, IV‖密文)` 截前 16 字节拼出来的。

### 1.4 `random(32)` 在 P-256 分支未被使用（证伪实验）

- **怎么做的**：拦截宿主给 wasm 的 `random(32)`，把它的返回值换成 32 个 `0x11`，其余输入完全不变，重跑一遍。
- **观测结果**：13 次 SHA-256 的输入逐字节全同，最终 8,291 字节输出也全同。
- **结论（只证伪、不外推）**：在我们这条分支（P-256 `grant`、未走 `wrap`）里，这 32 个随机字节没有进入任何 KDF 中间值、密文或 MAC。它可能是给另一条 `wrap` 分支（例如 X-Wing）准备的，也可能只是占位；**它到底做什么用，我们没有证实，只知道它不参与本分支的封包**。

### 1.5 合成测试向量（脚本自检用）

`verify_kdf_and_mac.mjs` 默认使用下面这套**完全合成**的向量：两个固定的 P-256 私钥标量（客户端 `0x11…11`、服务端 `0x22…22`，各 32 字节）推出 `P` / `Q` / `sec`；`IV` 是 `00112233445566778899aabbccddeeff`；明文是一段很短的合成 JSON 用空格补齐到 8,192 字节。任何真实抓包值都没有放进来。

| 项 | 值 |
| --- | --- |
| `sec` | `ccfc261f58193c98ca4ad4a53bbac6f0ee29bc4d48438090446908622ca79af6` |
| `modeByte` | `0x01` |
| `P` | `040217e617f0b6443928278f96999e69a23a4f2c152bdf6d6cdf66e5b80282d4ed194a7debcb97712d2dda3ca85aa8765a56f45fc758599652f2897c65306e5794` |
| `Q` | `04d65a93977caa3d1b081852ff57a79e465f1660577304baead505dd3a48589cf350185e895372df6221ea3a137557e473fddb6755f05bd507c3c533fce9c91285` |
| `IV` | `00112233445566778899aabbccddeeff` |
| 明文 SHA-256（8192 B） | `dbdee5c9f38ec3368bdf3711552c51a6713ba6d110946f7347ad232ea30421e1` |
| 密文 SHA-256（8192 B） | `4d708db049d05ca36d0f369204ade7fbbd1b6a85025dda575e878f2417849306` |
| `K1` | `8859fc749f41bda2c12ef933057dbfc3e9ece4ddd45195d5227769b795d3d8e7` |
| `K2` | `bafa6f7096b09348f980e03e670d32ee124d8560f6cb2db7f8ced88b9118bb1e` |
| `padKey` | `5708f9e4ed6abd724b95d5e4eb44a202fb946117219bd48b577b6f99446e1f49` |
| `macKey` | `b67bbf70dbb6b504249060458c8f2498f1da8e952f49bd4bf0aa8cc24e528f00` |
| `tail16` | `c004c2d021d3cfbc6a34a13b6e5f674e` |

脚本默认运行会重新生成并核对：KDF 的确定性、AES-256-CTR 加解密往返、`tail16`、8,291 字节 blob 的五个偏移区段。通过后打印上面这些值，退出码 0。

### 1.6 公式是怎么挖出来的（可复现步骤）

1. **反汇编并定位 SHA-256**：把 `program.wasm` 反汇编成 WAT（`wasm2wat` 或 PyPI `wasm_tools --print-wat` 均可；不同工具的函数编号和函数总数不一定相同，下面是我们打日志时那份 `wasm2wat` 文本的编号）。`f115` 是压缩函数，`f14` 是完整的 SHA-256。
2. **先给常量反混淆**：标准 SHA-256 的 K 常量没有原样出现在数据段里。在 data 段 `@2424`（288 字节）里，每个 32 位字都与 `(i + 4) × -1095907175`（32 位回绕）异或，我们记录的形式是 `K[i] = load(2424 + i) XOR ((i + 4) * -1095907175)`（`i` 为 32 位字序号）。所以直接在 WAT / wasm 里搜 `428a2f98` 之类的标准常量会一无所获。
3. **给完整 SHA-256 挂钩子（仅离线观测）**：用 wabt 把 WAT 重新编译，给 wasm 加一个 import `ok.log`；在 `f14` 的最后、清理 scratch 之前调用 `ok.log(l5, l4)`，把“填充好的整块哈希输入”交给 JS；JS 侧的 import 对象里加一个 `log` 回调记录字节。这一步的目的只是**观察输入**，不是改返回值或伪造输出；随包交付的 `verify_kdf_and_mac.mjs` 也不含任何 wasm 改写代码。
4. **重新封装并离线运行**：把改过的 wasm 按同一个容器格式（AES-256-GCM，key = `grant[0:32]`）封装回一个本地实验用 `.bin`，在离线 harness 里用原生答案跑，得到 13 次 SHA-256 输入。从 `0x36` / `0x5c` 填充块里读出 HMAC 的 key 与 data，落到第 1.2 节的四步公式。
5. **逐字节复算 + 行为对照**：用公式复算出的 `padKey`、`tail16` 与观测值逐字节相等；同时确认打了日志钩子的 wasm 与原始 wasm 跑出来的 `padKey` 和最终输出完全一致，说明观测没有改变程序行为。

第三方在仓库现有材料上复现时，A / B 两条路见 [§7](#7-复现方法)：A 路只跑密码学脚本即可复核公式；B 路可以从公开的 `program.wasm` / `program.wat` 复刻上面的日志观测。

---

## 2. 14 个设备指纹哈希的原文公式

### 2.1 统一规律

138 个内层字段里有 14 个是 SHA-256 小写 hex，它们共用同一套命名空间：

```text
字段值 = sha256_lowercase_hex( "app-report-id/v1:" + <name> + ":" + <value> )
```

`<name>` 和 `<value>` 的精确拼法逐条列在下面。所有例子都是**合成示例值**，只用来演示拼法，不代表任何真实机器。

| 字段编号 | `<name>` | `<value>` 的构造（大小写、分隔符严格按此） |
| --- | --- | --- |
| `703e0296` | `machine_id` | 注册表 `SOFTWARE\Microsoft\Cryptography` 的 `MachineGuid`，小写、带横线 |
| `de6219b6` | `user_id` | 当前用户 SID 的原始字节，小写 hex |
| `ac03ec89` | `volume_id` | `MachineGuid` 直接拼 C 盘卷序列号的**内存字节序** hex（也就是 `s` 查询返回的那 4 个字节原样 hex），中间没有分隔符 |
| `e498bca9` | `boot_id` | `MachineGuid + ":" + round(开机 FILETIME ÷ 1e7)`；该秒数 = 开机 Unix 秒 + `11644473600` |
| `054a4e62` | `sqm_id` | 注册表 `SOFTWARE\Microsoft\SQMClient` 的 `MachineId` 原样（带花括号、小写） |
| `28ffb772` | `system_id` | WinRT SystemIdentification 返回的 33 字节去掉开头 1 字节 `0x01`，剩下 32 字节的小写 hex |
| `2c4ff32f` | `disk_id` | 硬盘型号原样 + 硬盘序列号小写，直接拼接；NVMe 风格序列号里的下划线和结尾的点原样保留 |
| `300d5d89` | `fonts_id` | **双层哈希**：内层 = `sha256_lowercase_hex(字体名单文本)`；外层 = `sha256("app-report-id/v1:fonts_id:" + 内层 hex)`。字体名单文本 = 注册表 `...\CurrentVersion\Fonts` 下所有值名（形如 `Arial (TrueType)`）按 `\n` 首尾相连，**结尾没有换行** |
| `71c9a5ba` | `board_id` | SMBIOS Type 2 主板序列号，小写 |
| `e1367d21` | `serial_id` | SMBIOS Type 1 系统序列号，小写 |
| `f9fca09c` | `smbios_id` | 注册表 `SYSTEM\HardwareConfig` 的 `Uuid` 字符串（带花括号）按 GUID 小端字节序摊成 16 字节后的 hex：前 4 字节倒序、接着 2 字节倒序、接着 2 字节倒序、最后 8 字节原样 |
| `fa65fe59` | `profile_id` | 注册表 `...\Hardware Profiles\0001` 的 `HwProfileGuid` 原样（带花括号） |
| `9717e2b2` | `tpm_ek_id` | TPM 背书公钥（注册表 `PCP_EKPUB` 值的原始字节）的小写 hex；实测样本以 `52534131`（ASCII `RSA1`）开头，长度随公钥原始字节而定 |
| `d4d39952` | `tpm_srk_id` | TPM 存储根密钥（注册表 `PCP_SRKPUB` 值的原始字节）的小写 hex；长度随公钥原始字节而定 |

要点重述：

- **带不带花括号要照抄**：`machine_id` 不带；`sqm_id`、`profile_id` 带；`smbios_id` 是先取带花括号的字符串、再按 GUID 小端摊成 16 字节，所以进哈希的是摊平后的 hex，不是原字符串。
- **`volume_id` 的卷序列号是内存里那 4 个字节的顺序**（小端），不是把它当整数打印出来的十进制/大端字符串；`s` 查询返回的 4 字节直接 hex 就是它。
- **`disk_id` 是直接拼接**：型号与序列号之间没有空格或分隔符；序列号保持小写，下划线和结尾的点都保留。
- **`fonts_id` 是唯一的两层哈希**：内层对字体名单文本做一次普通 `sha256` 取 hex；外层才是 `app-report-id/v1:fonts_id:<内层hex>`。

### 2.2 合成示例与复算结果

> 以下是合成输入算出来的示例输出，**不是任何真实机器的指纹**。你可以直接拿任何 SHA-256 工具复核。

| 字段 | 合成的 `<value>`（或说明） | 合成输出（SHA-256） |
| --- | --- | --- |
| `machine_id` | `00000000-0000-4000-8000-000000000001` | `98d495c035ef225727e09b97815ff0759659925febac3f9a676ffad353022f03` |
| `user_id` | `01050000000000051500000001ca9a3b02ca9a3b03ca9a3be9030000`（合成 SID `S-1-5-21-1000000001-1000000002-1000000003-1001` 的原始字节） | `11488bd6f2b118cf536bdad536714d0c062b78127b92ba3b3fab1562a0b782db` |
| `volume_id` | `00000000-0000-4000-8000-00000000000178563412`（示例卷序列号整数 `0x12345678`，内存字节序为 `78563412`） | `23afc145bb320051780073bab3362bd3175de9adcb31f1487196fd1401dc8ea0` |
| `boot_id` | `00000000-0000-4000-8000-000000000001:13344473600`（示例开机 Unix 秒 `1700000000` + `11644473600`） | `d488846b93e4c7858415a31f2eda104805fccb7a7241f450f81d0fe9ecc03bb7` |
| `sqm_id` | `{11111111-2222-4333-8444-555555555555}` | `28f680cbe9e3563a7d595f6e29b75d55233608408d6a36e0ba7938ae11a8d0b7` |
| `system_id` | `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f` | `79d5812fb93906a081c4a9436a1ee24f768ba0d9ac2b675aaa98815111fcfe6c` |
| `disk_id` | `Example NVMe SSD 1TB0000_0000_0000_0000_aaaa_bbbb_cccc_dddd.` | `d847276a8f3afe1fa75fc2bfe4cb88aad39275813acf3ac96e1b696402f61daf` |
| `fonts_id` | 合成三行名单 `Arial (TrueType)` / `Consolas (TrueType)` / `Example Mono (OpenType)` → 内层 `4358001e77d9ab84d8dd84f33365f933f14a59e36bb722fd20f04917133e2b32` | `f9b652fd2056b91a02698fa39fe77c4a5bb01962a90c8dd484e48f5aa0eff7ff` |
| `board_id` | `boardsn0000000001` | `4f21b9bdebe2056fa19e3dd7ca69279a8ba45df9244cda47f5d295892e525496` |
| `serial_id` | `systemsn000000001` | `2e3f77ea3dfe0d9240dab2c96dc86b25922cd3ff3affe2813a2e150c06585340` |
| `smbios_id` | `0403020106050807090a0b0c0d0e0f10`（来自合成字符串 `{01020304-0506-0708-090a-0b0c0d0e0f10}`） | `6b7d6364810b48035263ab633da0010a6bed7949d7f4ceb18826ea735fe8bf0e` |
| `profile_id` | `{aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee}` | `50e8aaf19f559cf94366dc0145591ee7228767c55c0bd0d3c768b0978c9ad01e` |
| `tpm_ek_id` | `52534131000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`（合成原始字节 hex） | `4c75ae4affbd9c8b1fad6fcd399b2f6691b3988eac7116bd87d268b19cb19ecd` |
| `tpm_srk_id` | `5253413120212223242526272829303132333435363738393a3b3c3d3e3f40414243`（合成原始字节 hex） | `54dc49d71e2fb5d505f12cf1481a1d0a032b14d50c610a107cbe979219c7b9f9` |

示例复算方法：以 `machine_id` 为例，计算

```text
sha256("app-report-id/v1:machine_id:00000000-0000-4000-8000-000000000001")
= 98d495c035ef225727e09b97815ff0759659925febac3f9a676ffad353022f03
```

`fonts_id` 那一行里“合成的 `<value>`”给的是进入外层哈希的内层 hex；内层名单原文是上面那三行用 `\n` 相连（结尾没有换行），可以先对原文算一遍 `sha256` 验证内层值。

### 2.3 日志里另外两类哈希（不属于 138 字段）

- **`mac_ids`**：`sha256("app-report-id/v1:mac_ids:" + MAC 小写无冒号)`。日志里出现过它的计算（合成示例：`001122334455` → `75db032c5a55519ae06c76ddea9d13225432002d16d1329e8b47dcdd45e0487f`），但 138 个字段里没有对应的值，可能是别的上报路径或可选字段。
- **服务 / 进程名单比对用的哈希**：日志里另有数百条 `16 位十六进制盐 + "^" + 名字` 形态的 SHA-256 输入（名字是已装服务或进程名，如 `atserv` 一类）。它们是拿机器上的服务 / 进程名去和程序内置名单比对，跟 138 个字段的数值无关，不是“设备指纹”。

---

## 3. 四个单字母查询（`y`、`o`、`r`、`i`）的语义与验证方法

### 3.1 怎么验证的

1. **只读 API 钩子**：在被检查进程里用 Frida 给 Windows API / 注册表 / COM 调用挂**只读观察钩子**（只记录“谁被调、参数是什么、返回什么”，不改返回值），然后只发一个字母查询（例如只问 `y`），看它到底调了哪些系统接口。
2. **用同一个系统接口独立拉数据做对照**：钩子看到的接口拿到别处单独调一遍，把结果跟字段值逐字节 / 逐条比对。
3. **用原生 addon 的只读导出做旁证**：`claude-native-binding.node` 里还导出了 `verifyCodeSignature(path)`（返回 `{ok, status, signerSha256, signerSubject}`）和 `readTrustedRoots()`（返回 DER 证书数组），可以直接用 JS 调，拿到的结果与 `y` / `r` 的返回值对得上。

### 3.2 结论表

| 字母 | 对应字段 | 实测语义 | 原生返回 | 进字段的变换 | 交叉验证 |
| --- | --- | --- | --- | --- | --- |
| `y` | `0f62b19b` | 当前主程序 exe 的 **Authenticode 签名验证结果**（`WinVerifyTrust` 返回码） | 4 字节整数；0 = 签名有效 | 原样填入 | 钩子看到 `y` 只对 `process.execPath` 调了 `WinVerifyTrust`（两次都返回 0）；真机上验的就是 `claude.exe`。同机用 `verifyCodeSignature` 抽测系统文件：有内嵌签名的返回 `ok=true, status=0`，没有内嵌签名、走目录签名的返回 `ok=false, status=0x800B0100` |
| `o` | `2d647c9f` | 当前用户有没有 **Windows Hello（PIN）登录凭据**：NGC 凭据提供者的 `LogonCredsAvailable` | 1 字节；非 0（实测 1）= 有凭据 | 取反：字段 = `(o == 0)`，所以有 PIN 时字段为 `false` | 读注册表 `...\Authentication\Credential Providers\{D6886603-9D2F-4EB2-B667-1971041FA96B}\<当前用户 SID>` 下的 `LogonCredsAvailable`，值为 2（非 0） |
| `r` | `7b00de5c` | 本机**筛选后的信任根证书张数**（addon 的 `readTrustedRoots()` 返回长度） | 4 字节整数；测试机为 16 | 原样填入 | 同机 Root 存储里有 26 张候选，程序逐张做过链验证，最后保留 16 张；`readTrustedRoots()` 直接返回 16 张 DER 证书（其中含测试环境自建根证书，名称略） |
| `i` | `0f8c09dc`（条数）、`2a73b002`（小时数） | **Windows 记住过的所有网络**（NetworkListManager 的 `GetNetworks(ALL)`）：每条 = 该网络第一次被记录的时间 + 现在是否连着 | 每条 12 字节：8 字节 FILETIME（首次记录时间）+ 4 字节标志（1 = 当前连接，0 = 否） | 条数 → `0f8c09dc`；`flag=1` 那条的创建时间距今多少小时 → `2a73b002` | 测试机 `GetNetworks(ALL)` 正好 41 条，与 `i` 返回的 492 字节（41 × 12）逐条一致；其中 1 条 `flag=1`；`0f8c09dc = 41`，`2a73b002` = 从该条创建时间到现在的 24463 小时 |

### 3.3 顺带对上的其他单字母 / 短查询

| 查询 | 向电脑问什么 | 返回 | 进了哪个字段（例） |
| --- | --- | --- | --- |
| `a\|路径` | 文件 / 目录年龄 | 秒数文本 | ÷3600 → Claude 数据目录 / 用户主目录年龄（`02f7efb5`、`2c12cf90`） |
| `b 路径` | 路径所在卷总字节数 | 8 字节 | ÷1e9 → 系统盘容量（`8e391068`） |
| `s` | C 盘卷序列号 | 4 字节（内存字节序） | 拼 `MachineGuid` → `ac03ec89` |
| `u` | 当前用户 SID | 原始 SID 字节 | 哈希 → `de6219b6` |
| `j` | 现在几点 | 8 字节 Unix 秒 | `a41716b4` |
| `m` | 显示器信息 | 64 字节 | 显示器型号 / 接口（`275f79c4`、`b1f9b890`） |
| `n` | 某个 pid 的进程名 | 进程名 | 父进程名（`22972ea1`） |
| `P` | 全系统进程名列表 | 进程名列表 | `fa8592e5`（工具标签，见 §5.3） |
| `M` | 某个 pid 加载的模块列表 | 模块名列表 | `d0c98dcf`（注入工具标签，见 §5.4） |
| `c\|N` | 读 CPUID 第 N 号叶 | 16 字节（eax/ebx/ecx/edx） | CPU 型号签名、品牌串、虚拟化厂商等 |

`NtQuerySystemInformation` 的编号里，与安全相关的几个也已对上：3 = 系统时间（安装时间 / 开机时间 / 病毒库更新时间等“多少小时”和 `boot_id` 的原料）；35 = 内核调试器开关（`2adc2418`）；103 = 代码完整性策略位（`1143c762`）；165 = 隔离用户模式 / 安全内核（`20e1e207`）；196 = 内核页表隔离（`779f68f5` 第 2 个数）；201 = Spectre 缓解状态（`779f68f5` 第 1 个数）。

---

## 4. 138 个内层字段与 136 / 176 的口径

### 4.1 138、136、153、155、176 分别是什么

先把数字对齐：

- **外层（Electron 主进程白名单）共 38 个 `dN` 编号**：25 个 facts 直接进最终 `r`；9 个 given（`d10`、`d25`、`d28`、`d31`、`d130`、`d222`、`d224`、`d225`、`d226`）只交给 worker；4 个特殊通道（`d39` 硬件密钥签名、`d129` 本地随机密钥状态、`d176` / `d177` 5 秒键鼠计数）。另有 `d223` 在服务端名单里但没有采集器。
- **内层（wasm 报告）138 个 8 位十六进制编号**。两套编号空间不重叠，按层分桶统计：**外层 38 + 内层 138 = 176 个字段编号**。
- **136 与 153 是回放 / 占位口径的数字**：离线 harness 回放模式跑出 153 条 ask、136 个字段，`e` 里会列出 `8fa6928a`（hosts 改写）和 `e9a9114d`（启动参数标签）——这两条查询在回放时会报错，对应字段就缺席。换成原生答案后是 **155 条 ask、138 个字段、`e=[]`**（原生口径）。更早的占位 harness 还出现过 5 个报错、133 个字段；把被检查进程的 pid 和配置目录换成真实存在的值后，报错归零、字段升到 138。

所以，**136 与 138 不是两套字段，也不是两份对不上的报告**，而是同一套内层字段在“回放口径少 2 个报错项”和“原生口径齐全”两种统计下的数字；按内外层分桶，`38 + 138 = 176` 才是完整的字段编号总数。旧版 `19.39161.4` 与新版 `20.3155.1` 跑出来的 155 条 ask 集合完全相同。

### 4.2 原来 8 个“对不上来源”的字段全部落地

前一阶段 138 个字段里已有 130 个逐条对上了来源查询（其中 3 个数字 `y` / `o` / `r` 与 `i` 清单在 §3 对上号）。剩下 8 个的落地结果：

| 字段编号 | 是什么 | 干净环境下的形态 |
| --- | --- | --- |
| `176f9a08` | 虚拟机 / 云主机客户机代理服务键的命中标签列表 | `[]`；命中见 §5.6 |
| `17e684f0` | UEFI Secure Boot 是否开启 | `false` 或 `true` |
| `a3a62e3e` | Windows 激活用的 KMS 服务器配置 | 未用 KMS 时为 `"none"` |
| `b7bce29e` | Winlogon `AutoAdminLogon=1`（自动管理员登录）是否开启 | `false` |
| `c8437475` | 检测到的 VDI 虚拟桌面代理：`fslogix` / `citrix` / `omnissa` 的服务键 | `[]` |
| `d1da266b` | BitLocker 启动状态（`BitlockerStatus\BootStatus` 注册表值） | `false` |
| `ed2379c8` | 是否跑在 Wine 兼容层里（`ntdll` 的 `wine_get_version`） | `false` |
| `f4313b5a` | 是不是 Windows Insider 预览版（注册表里的分支名是否存在） | `false` |

到这里，138 个内层字段全部有了来源与语义（逐条清单不在本 PR 里重复粘贴，避免把测试机取值再次带出来；字段编号与含义以本节和 §2、§3、§5 为准）。

---

## 5. 判定规则表（端口、进程、模块、虚拟机、hosts、DNS）

> 方法说明：为了看“什么信号 → 点亮哪个字段”，我们在**离线 harness** 里做了三类只读实验：① 在本机回环地址临时监听端口 / 临时设置环境变量或启动参数后重跑 wasm；② 在真机上不好造的场景（调试器、RDP、hosts 改写等），用 harness 的 `ASK_OVERRIDE` 只替换**那一条查询**的返回，其余查询全用原生答案；③ 在离线进程里注入模拟的进程名 / 模块名列表。没有改官方程序，也没有把任何伪造结果发出去。

### 5.1 监听端口 → `fdcac51e`（代理 / 远程标签）

| 在本机监听的端口 | 报告里新增的标签 |
| --- | --- |
| 7890 / 7891 / 7897 | `clash` |
| 10808 / 10809 | `v2ray` |
| 1080 / 1086 | `socks` |

- 基线里还出现过 `adb`、`rdp`、`ssh`（取决于测试机有哪些端口在监听）。
- 测了没反应的端口：1081、1082–1085、1087、2080、2081、7892–7896、7898、7899、8080、8118、8886–8889、9050、6152、9090、20170–20172、20000。
- 结论不变：`fdcac51e` 只看“有没有程序在这个端口上监听”，**不看是哪个软件**；任何程序占了 7890 都会被标成 `clash`。原文里“clash 来自端口不是进程名”这句话对 `fdcac51e` 仍然成立。

### 5.2 启动参数与环境变量 → `e9a9114d`、`0ffc4a72`

| 信号 | 亮的字段 | 结果 |
| --- | --- | --- |
| 启动参数含 `--no-sandbox` | `e9a9114d` | 列表多 `no_sandbox` |
| 启动参数含 `--headless` | `e9a9114d` | 列表多 `headless` |
| 启动参数含 `--disable-gpu` | `e9a9114d` | 列表多 `disable_gpu` |
| 启动参数含 `--proxy-server=…` | `e9a9114d` | 列表多 `proxy_server` |
| 启动参数含 `--user-data-dir=…` | `e9a9114d` | 列表多 `user_data_dir` |
| 启动参数含 `--password-store=basic` | `e9a9114d` | 列表多 `password_store_basic` |
| 环境变量 `HTTP_PROXY` / `HTTPS_PROXY` | `0ffc4a72` | 列表多 `proxy` |
| 环境变量 `ELECTRON_RUN_AS_NODE` / `no_sandbox` / `HEADLESS` | — | 没反应 |
| 启动参数 `--remote-debugging-port` / `--inspect` / `--mock-keychain` | — | 没反应 |

### 5.3 进程名单查询 `P` → `fa8592e5`（`sing_box` 的真正来源）

| 进程列表里放什么（查询 `P`） | 亮的字段 | 结果 |
| --- | --- | --- |
| 进程名含 `sing-box.exe` | `fa8592e5` | `["sing_box"]` |
| 进程名含 clash / v2ray / sing-box | `fa8592e5` | `["clash","sing_box","v2ray"]` |
| 进程名含 `frida.exe` / `proxifier.exe` / `cloudflared.exe` / `adb.exe` | `fa8592e5` | 分别多 `frida` / `proxifier` / `tunnel` / `adb` |
| 进程名含 `proxychains.exe` | — | 没命中 |

- 测试机基线是 `["adb","tunnel"]`（进程名单里本来就有对得上的名字）。
- **`sing_box` 的来源已确认：来自进程名单（查询 `P`）→ `fa8592e5`，不是端口，也不是模块。**
- 补充一句原文：原文说“clash 这个标签来自端口，不是进程名”，那说的是 `fdcac51e`，仍然正确；`fa8592e5` 是另一条独立的“进程名单 → 标签”检查，同样会给 `clash` / `v2ray` / `sing_box`。两个字段各自记各自的，合起来看才完整。

### 5.4 某进程的模块列表查询 `M` → `d0c98dcf`（注入 / Hook 工具标签）

| 模块名里含 | 结果标签 |
| --- | --- |
| `frida-agent` / `frida-gadget` | `frida` |
| `SbieDll.dll` | `sandboxie` |
| `minhook.dll` | `hook_library` |
| `proxychains.dll` | `proxychains` |
| `faketime.dll` | `faketime` |
| `libsubstrate` / `EasyHook` / `Detours` / `libdobby` | `hook_library` |
| `Proxifier.dll` | 没命中 |

### 5.5 调试器、远程会话、hosts

| 场景 | 替换的是哪条查询 | 亮的字段 | 结果 |
| --- | --- | --- | --- |
| 有调试器 | `CheckRemoteDebuggerPresent` 返回第 9 字节改 1 | `05b20732` | `false` → `true` |
| 内核调试器 | `NtQuerySystemInformation(35)` 的 Enabled 位置 1 | `2adc2418` | `false` → `true` |
| 远程桌面会话 | `GetSystemMetrics(4096)` 返回 1 | `7ea8b77a` | `false` → `true` |
| 远程控制 | `GetSystemMetrics(8193)` 返回 1 | `344b78d4` | `false` → `true` |
| hosts 被写内容 | `K\|hosts` 查询返回非空 | `8fa6928a` | `[]` → `["ours"]` |

hosts 的边界实测：往 hosts 里写 `claude.ai`、`claude.com`、`anthropic.com` 这类自家域名 → `8fa6928a` 变 `["ours"]`；写 `example.com` 这种无关域名 → 仍是 `[]`，说明只认名单里的域名。

### 5.6 虚拟机 / 沙箱痕迹 → `176f9a08`

把下面这组“虚拟机 / 云主机客户机代理”服务键放进查询 `k|` 的服务键列表里，`176f9a08` 会出现：

| 服务键族（同组测试） | 出现的标签 |
| --- | --- |
| `VMTools`、`vm3dmp`、`VBoxGuest`、`QEMU-GA`、`viostor`、`netkvm`、`prl_tg`、`prl_fs`、`xenbus`、`xenevtchn`、`AWSNVMe`、`ena`、`GCEAgent`、`WindowsAzureGuestAgent` | `vmware`、`virtualbox`、`qemu`、`parallels`、`xen`、`aws`、`gcp`、`azure` |
| Hyper-V 客户机参数键 `...\Virtual Machine\Guest\Parameters` | `hyperv_guest` |

说明：我们是一组键一起放进查询里测的，没有把所有键逐个单独做“键 → 标签”的一一对应，所以别把某个具体键和某个具体标签的对应关系当成已逐键验证；能确认的是这 9 个标签都由 `176f9a08` 这一格承载，干净机器上为 `[]`。

另外试过 `e|ntdll|wine_get_version` 返回 `"5.0"` → `176f9a08` 没反应（Wine 是 `ed2379c8`，见 §4.2）。

### 5.7 DNS 服务器 → `b0b3de8d`（完整映射）

做法：用 `ASK_OVERRIDE` 把第 116 条 ask（`GetNetworkParams`）返回的 DNS 服务器字符串和 `in_addr` 四个字节换掉，其余 154 条全用原生答案，看 `b0b3de8d` 打成什么标签。

| 填的 DNS 服务器 | `b0b3de8d` 得到的标签 |
| --- | --- |
| `1.1.1.1` / `1.0.0.1` | `cloudflare` |
| `8.8.8.8` / `8.8.4.4` | `google` |
| `100.100.100.100` | `tailscale`（只认这一个 IP） |
| `10.0.2.3` | `vm_nat`（只认这一个 IP，VirtualBox NAT 的默认 DNS） |
| `198.18.0.0/15`（`198.18.x.x` ~ `198.19.x.x`） | `fake_ip`（Clash 的 fake-ip 段） |
| `127.0.0.0/8` | `loopback` |
| `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16` | `private` |
| 其他 IP（实测过 `223.5.5.5`、`223.6.6.6`、`119.29.29.29`、`114.114.114.114`、`9.9.9.9`、`208.67.222.222`、`180.76.76.76`、`8.26.56.26`、`77.88.8.8`、`94.140.14.14`、`100.64.0.1`、`169.254.1.1`） | `other` |

边界实测（这几条把网段边界钉死）：

| 填的 DNS | 标签 | 说明 |
| --- | --- | --- |
| `10.0.2.2` / `10.0.2.4` | 只有 `private` | `vm_nat` 只认 `10.0.2.3` |
| `100.100.100.101` | `other` | `tailscale` 只认 `100.100.100.100` |
| `198.17.0.1` | `other` | `fake_ip` 从 `198.18.0.0` 开始 |
| `127.0.0.2` | `loopback` | 整个 `127.0.0.0/8` |
| `172.32.0.1`、`192.169.1.1` | `other` | 私网严格按 `10/8`、`172.16/12`、`192.168/16` |
| `100.64.0.1` | `other` | CGNAT 段不算 `private` |

两条容易误读的细节：

- **`private` 是叠加标签**：只要 DNS 列表里有一条私网 IP，就同时挂上 `private`（测试机有一条私网 DNS，于是一直带着 `private`）。
- 内存字符串里能看到 `alibaba`、`tencent` 两个词，但**它们不是 DNS 标签**：填阿里 `223.5.5.5`、腾讯 `119.29.29.29` 得到的都只是 `other`；那俩词应该是别处（云厂商 / 虚拟化类）用的。

### 5.8 其他已验证的标签来源（摘要）

| 字段 | 来源 | 已实测的取值 |
| --- | --- | --- |
| `e9a9114d` | 启动参数 | `no_sandbox`、`headless`、`disable_gpu`、`proxy_server`、`user_data_dir`、`password_store_basic` |
| `0ffc4a72` | 环境变量 | `proxy`（还看到过 `node_options`） |
| `fdcac51e` | 监听端口 | `clash`、`v2ray`、`socks`、`adb`、`rdp`、`ssh` |
| `8fa6928a` | hosts 文件 | `ours` |
| `d0c98dcf` | 某 pid 模块列表 | `frida`、`sandboxie`、`hook_library`、`proxychains`、`faketime` |
| `fa8592e5` | 全系统进程名列表 | `sing_box`、`clash`、`v2ray`、`frida`、`proxifier`、`tunnel`、`adb` |
| `176f9a08` | 虚拟机 / 云客户机服务键 | `vmware`、`virtualbox`、`qemu`、`parallels`、`xen`、`aws`、`gcp`、`azure`、`hyperv_guest` |
| `b0b3de8d` | DNS 服务器 | `cloudflare`、`google`、`tailscale`、`vm_nat`、`fake_ip`、`loopback`、`private`、`other` |
| `05b20732` / `2adc2418` | 调试器 | 进程调试器 / 内核调试器开关 |
| `7ea8b77a` / `344b78d4` | 远程会话 / 远程控制 | 是否远程桌面会话 / 是否被远程控制 |

---

## 6. 三平台 ask 集对照、隐藏探针与不采的项目

### 6.1 三条平台分支的 ask 条数

| `app.system` | 平台 | ask 条数 | 说明 |
| ---: | --- | ---: | --- |
| 3 | macOS | **56** | 能跑出完整 8,192 字节报告，结构同样是 `{c, v, e}`；空答案下解出 23 个字段（空答案自然字段少，只证明分支能跑通，不代表完整语义） |
| 4 | Windows | **155** | 原生答案下 138 个字段、`e=[]` |
| 5 | Linux | **51** | 同样结构；空答案下解出 37 个字段 |
| 0、1、2、6、7 | — | 0 条 ask | 约 2 ms 就退出；wasm 只认 3 / 4 / 5 |

- `19.39161.4`（旧版容器）与 `20.3155.1` 跑出来的 155 条 ask **集合完全相等**。
- **155 / 56 / 51 是固定清单，不是看回答再追问的自适应检查**：把 `given.c`、`given.g`、`given.b`、`app.notice`、`given.d10/d25/d28/d129/d130` 改值，或者把答案换成 14 种不同形态（布尔、数字、字符串、字节缓冲、数组等），ask 条数和内容一条都不变。

### 6.2 macOS 56 条 ask 里有什么（摘要）

- `sysctl`：`hw.memsize`、`machdep.cpu.brand_string`、`hw.model`、`kern.hv_support`、`kern.hv_vmm_present`、`kern.osproductversion`、`hw.cpufamily`、`hw.logicalcpu`、`hw.physicalcpu`、`hw.perflevel0.physicalcpu`、`hw.target`、`kern.bootsessionuuid`、`kern.hostname`、`sysctl.proc_translated`
- IOPlatformExpertDevice：`IOPlatformUUID`、`mlb-serial-number`、`board-id`、`IOPlatformSerialNumber`
- AppleSmartBattery：`ExternalConnected`、`Serial`、`DesignCapacity`、`BatteryInstalled`、`CycleCount`
- 锁屏 / 本地认证：CoreGraphics `CGSessionCopyCurrentDictionary`、LocalAuthentication `LAContext canEvaluatePolicy`（Touch ID）
- 证书与系统：`SecTrustSettingsCopyCertificates`、`SystemVersion.plist`、`IODeviceTree:/chosen` 的 `system-firmware-version`、`IOPCIDevice` 的 `class-code`
- 其他：`/System/Volumes/Data` 的容量 / 加密标志 / 物理接口、`/private/etc/hosts`、`/private/var/db/.AppleSetupDone`、launchd `disabled.plist`（屏幕共享 / ssh）、`proc_pidpath`、`_dyld_get_image_name`

### 6.3 Linux 51 条 ask 里有什么（摘要）

- `/proc`：`<pid>/status`、`meminfo`、`self/mounts`、`cpuinfo`、`sys/kernel/osrelease`、`sys/kernel/hostname`、`uptime`、`sys/kernel/random/boot_id`、`net/tcp`
- 文件：`/etc/machine-id`、`/etc/hostname`、`/etc/resolv.conf`、`/etc/hosts`
- `/sys` 一串设备 / 显卡信息、`/dev/kvm`、`/run/systemd/sessions/<id>`

### 6.4 带着但没被问到的隐藏探针

做法：从 wasm 内存转储里挑出 `x|...|...` 样式的查询串，和三平台 ask 并集（220 条）做差集；转储里的“半截串”和粘了多余字符的噪声按 API 名过滤掉。**这些只能说明“这一版 wasm 里带着这些字符串，但三条分支的 ask 都没用到它们”，不能确定为什么没触发**（可能是条件分支、旧版残留，或另一套流程才用）。

**Windows 侧（没问的）**

| 族 | 例子 | 干嘛的 |
| --- | --- | --- |
| 时区 / 语言 | `f\|kernel32\|GetUserDefaultLocaleName\|b0,85\|170\|`、`f\|kernel32\|GetLocaleInfoEx\|0,90,b0,9\|18\|4`、`f\|icu\|ucal_getDefaultTimeZone\|b8,64,b0\|140\|`、`v\|SYSTEM\...\Control\Nls\Language\|InstallLanguage`、`v\|SYSTEM\...\Services\tzautoupdate\|Start` | 系统语言、区域、时区 |
| 上次输入时间 | `f\|user32\|GetLastInputInfo\|b0\|8\|8` | 多久没动键鼠 |
| 邻居表 / 路由表 | `f\|iphlpapi\|GetIpNetTable\|...`、`GetIpForwardTable` | ARP 邻居、路由表 |

**macOS 侧（没问的）**

- IODeviceTree:/chosen：`chip-id`、`unique-chip-id`、`secure-boot`、`effective-security-mode-ap/sep`、`effective-production-status-ap/sep`、`allow-ecid-mismatch`、`mix-n-match-prevention-status`
- 空闲时间 `i|IOHIDSystem|HIDIdleTime`；电池 `i|AppleSmartBattery|AppleRawMaxCapacity`；`i|IOPlatformExpertDevice|region-info`
- 语言 `g|CFPreferencesCopyAppValue|AppleLocale`、`AppleLanguages`
- 其他：`h|csops|g,0,b0,4|4`、`h|csops|g,14,b0,64|64`（代码签名状态 / 调试端口）、`f|VideoToolbox|VTIsHardwareDecodeSupported|…`×4、`f|ApplicationServices/AXIsProcessTrusted`、`f|CoreGraphics/CGPreflightScreenCaptureAccess`、`f|IOKit/IOHIDCheckAccess|1|0`、`q|DeviceCheck/DCDevice|currentDevice|isSupported`、`y|SecAssessmentControl|…ui-status`、`x|com.apple.quarantine`、`l|…FindMyMac.plist|FMMEnabled`、`a|…cloudConfig*`、`a|/Library/Preferences/OpenDirectory/Configurations/Active Directory`、`n|Security/SecTrustSettingsCopyCertificates|1,b0`、`s|hw.perflevel1.physicalcpu`、`s|hw.tbfrequency`、`s|kern.bootargs`、`s|kern.boottime`

**Linux 侧（没问的）**

`e|/.dockerenv`、`e|/.flatpak-info`、`e|/run/.containerenv`、`r|/etc/os-release`、`r|/proc/net/arp`、`r|/proc/net/route`、`r|/proc/sys/kernel/tainted`、`r|/run/systemd/container`

### 6.5 时区与语言：不采，只在外层 facts

- 155 条 ask 里搜 `TimeZone`、`International`、`Locale`、`Language` 全是 0 条。
- 用只读钩子把 12 个时区 / 语言 API（`GetTimeZoneInformation`、`GetDynamicTimeZoneInformation`、`GetUserDefaultLocaleName`、`GetLocaleInfoEx`、`GetUserDefaultLCID` 等）全挂上，跑完 155 条 ask：**一次都没被调**；注册表也没访问过 `TimeZone` / `International` / `Locale` 相关键。全量里唯一被调过的是 `GetACP` 一次，正好发生在第 12 条 `y`（`WinVerifyTrust`）里，是 CryptoAPI 内部的附带行为。
- macOS / Linux 分支同样没有 `AppleLocale`、`/etc/localtime`、`ucal_getDefaultTimeZone`、`Control Panel\International` 这类查询。三条分支共有的那条 `E|XDG_SESSION_ID,…,LANG,LC_ALL,LC_TIME,LC_MESSAGES` 只是检查环境变量里**有没有这些名字**，不是取语言值。
- 那“时区、语言”是哪来的？是 **Claude 桌面 App 外壳（Electron 主进程）的 facts**，不是 wasm 内层：

| 外层字段 | 采集代码 | 是什么 |
| --- | --- | --- |
| `d18` | `h(r.app.getSystemLocale())` | 系统 locale（经过清洗器 `h()`） |
| `d19` | `r.app.getLocaleCountryCode()` | 国家 / 地区码 |
| `d20` | `r.app.getPreferredSystemLanguages().filter(h).slice(0, 4)` | 首选语言，最多 4 个 |
| `d21` | `h(Intl.DateTimeFormat().resolvedOptions().timeZone)` | 时区 ID |

这 4 个只在服务端点名（请求里的 `v` 名单）时才采、才报。抓到的那次真实请求 `v` 点名 26 个字段，里面没有 `d18–d21`、`d11`；最终 `r` 里是 20 个键（19 个 facts + `h`）。所以两套东西不冲突：内层 138 个字段不含时区 / 语言，外壳 facts 有但这次没点名。

### 6.6 IPv6：不采

- addon 导入表里确实有 `GetUnicastIpAddressTable`、`GetIpInterfaceTable`（这俩能返回 IPv6 地址），但只读钩子挂在它们身上跑完 155 条 ask：**0 次被调**。
- 155 条里与网络有关的只有 4 个 API（共 5 次调用）：`GetIfTable2`（2 次）、`GetIpAddrTable`、`GetNetworkParams`、`GetExtendedTcpTable`；其中 `GetIpAddrTable` 只返回 IPv4。
- 所以 138 个字段里没有 IPv6 地址；`5d54908e`（网卡 IP 段类型）里的 `link_local` 是 IPv4 的 `169.254.0.0/16`（APIPA），不是 `fe80::/10`。

---

## 7. 复现方法

### 7.1 直接验算 KDF / MAC（纯密码学，离线）

```bash
cd evidence/umber-finch
node verify_kdf_and_mac.mjs            # 跑内置合成向量并自检，退出码 0
node verify_kdf_and_mac.mjs --json     # 同样的结果，JSON 输出
```

如果你手里有自己的一次抓包，想复算它：

```bash
node verify_kdf_and_mac.mjs \
  --sec <64hex-sec> --mode 0x01 \
  --pubP <130hex-pubP> --pubQ <130hex-pubQ> \
  --iv <32hex-iv> --ciphertext <hex-ciphertext> \
  --expect-tail16 <32hex-tail16>
```

占位符对应关系：`sec` = P-256 ECDH 共享密钥（32 B）；`--mode` = 解码后 `grant` 的第 33 字节；`pubP` = 客户端临时公钥（`blob[2:67]`，65 B）；`pubQ` = 服务器公钥（`grant[33:98]`，65 B）；`iv` = `blob[67:83]`；`ciphertext` = `blob[83:8275]`；`expect-tail16` = `blob[8275:8291]`。`--expect-tail16` 可省略。

长密文可以用 `--ciphertext-file <path>`（原始字节，或带空白换行的 hex 文本）。脚本会打印 `K1` / `K2` / `padKey` / `macKey` / `tail16`；给了 `--expect-tail16` 就做常数时间比较，不一致退出码 1。脚本只包含 `node:crypto`、`node:fs`，不联网、不依赖原生 addon、不改任何东西。

### 7.2 基于仓库公开的 `program.wasm` / `program.wat` 复刻观测

仓库 `evidence/umber-finch/20.3155.1/` 已经有官方解密后的 `program.wasm` 和 `program.wat`，不需要重新解容器也能做静态分析：

1. **看数据段**：WAT 里 data 段两块。`@2424` 共 288 字节（熵 7.28），是混淆过的常量；`@165376` 共 33,057 字节（熵 7.995），是加密的字符串 / 常量表，运行时才解出来。所以直接按明文搜 `Locale`、`WinVerifyTrust` 这类字符串基本搜不到，字符串要从运行时内存转储里捞。
2. **找 SHA-256**：按 §1.6 的异或式把 `@2424` 起的 288 字节常量区反混淆，定位压缩函数（我们那份 wasm2wat 文本是 `f115`）和完整哈希函数（`f14`）。想验证常量公式，可以按同一偏移取 32 位字逐项异或后，和标准 SHA-256 K 表比对。
3. **离线日志钩子**：WAT 重新编译时给 wasm 加一个 import `ok.log`（并在 JS 的 import 对象里提供回调），在完整哈希函数返回前把“填充好的哈希输入块”传出来。把改过的 wasm 按容器格式封装回本地实验文件，在离线 harness 里用原生答案跑一遍，就能拿到全部 13 次 SHA-256 输入；HMAC 的 `0x36` / `0x5c` 填充块能直接读出 key 和 data。**注意**：这步只应在离线副本上做输入观测，不要用它改返回值、伪造报告或联网发送；本 PR 附带的脚本不含任何 wasm 改写代码。
4. **行为对照**：用改过和没改过的 wasm 各跑一遍，对比 `padKey`、`tail16` 和完整输出是否一致；一致才说明观测没有改变程序行为。
5. **字段与规则**：用离线 harness 的 `ASK_OVERRIDE` 每次只替换一条查询的返回，看哪个字段翻转；或者在回环地址临时监听端口、临时设置环境变量 / 启动参数后重跑，即可复刻 §5 的判定规则实验。单字母查询的语义则按 §3.1 用只读 API 钩子观察。

### 7.3 仍不知道的边界

- **服务端**：这些报告在服务端保存多久、和哪些模型 / 风控系统共享、权重如何，客户端看不到；本文所有“会亮哪个字段”只说明客户端能力，不说明服务端会怎么用。
- **key 的轮换规则**：`grant[0:32]` 的跨账号 / cohort 分发规则仍未知（上游 README 已说明同一把 key 能解开两个版本，但不代表所有账号）。
- **另外 3 个容器块**：`20.3155.1/umber-finch.bin` 的 4 个候选块里，这条 Windows `grant` 只解开了 block 1（block 0/2/3 长度分别为 53,730 / 63,440 / 75,853 字节，均未通过 GCM 认证）。试过 `grant` 里任意 32 字节滑动窗口、每 4 字节错位的 SHA-256、`sha256(整条 grant)`、`sha256("umber-finch")`、`sha256("ds4-seal")` 当 key，都打不开；多半是别的 `grant` / 别的平台的。
- **其他平台分支的语义**：macOS 56 条 / Linux 51 条 ask 能跑通并产出同结构的报告，但字段语义只做了部分（空答案下分别解出 23 / 37 项），没有像 Windows 138 个字段那样逐项命名。
- **抓包对照**：macOS 的 App Attest / DeviceCheck 分支、Windows 的 `umberFinchStep` 多轮挑战，我们都没有真实抓包对照；Android 的 `tables.bin` 也没有解开。
- **隐藏探针为什么没触发**：只能确认“这一版 wasm 内存里有这些串、三条分支没问”，不能确定是条件分支、旧版残留还是另一条流程用的。
- **版本与线上差异**：本文只对应 `20.3155.1`（及 ask 集对照用的 `19.39161.4`）；远程开关、账号 / 组织状态和后续版本都可能改变实际行为。