# Windows MSIX `20.3155.1` 补充拆解：`umber-finch` 无 `grant` 双轨上报、`1p` 策略删除链、第二套 TPM 会话签名 `DeviceRegistry` 与 `LocalSystem` 驻留边界

> 本文是对主报告第一章、第二章（原第二章基于 macOS `19.39161.7`）以及 PR #1（聚焦 `umber-finch` 内层 WASM 与 KDF）的**纯静态 / 本地只读补充**，基于 Windows 11 x64 官方 MSIX 安装包 **`Claude_20.3155.1.0_x64__pzs8sxrjxfjjc`**（`@ant/desktop` `20.3155.1`）。
>
> **合规与边界声明**：全文不包含任何绕过风控、伪造指纹或规避检测的操作配方；所有账号、组织、机器名、SID 与本地密钥 UUID 均已剔除并以 `<UUID>` / `<USER>` 占位。文中每一项结论均附带可在 `20.3155.1` 官方签名包内直接复算的 SHA-256 与零起算字节/字符偏移（随附零依赖只读验算脚本 [`evidence/windows-msix-20.3155.1/verify_msix_host_findings.mjs`](../evidence/windows-msix-20.3155.1/verify_msix_host_findings.mjs)，可在安装有 `20.3155.1` 的 Windows 主机或解包目录上一键复核全部 21 项断言），并严格区分**“本地已确认事实”**、**“代码证实的能力”**与**“受服务端条件控制的路径”**。

---

## 复核基准哈希（`Claude_20.3155.1.0_x64__pzs8sxrjxfjjc`）

所有文件均通过 `AppxSignature.p7x`（`Anthropic, PBC`，DigiCert EV Thumbprint `60C2D9C51F09822FFF4F194DE9EEDB67451292D1`）与 `AppxBlockMap.xml` / ASAR Header Integrity 校验：

| 容器 / 路径 | 大小 (Bytes) | SHA-256 |
| --- | ---: | --- |
| `AppxManifest.xml` | `13,258` | `e0f69b0d112343cafa72ae4dde23c8c183f450d8d094933349e4d12ee93fb801` |
| `app\resources\app.asar` | `155,866,433` | `85406a33c468e7bf06709cc4f2f058d6ac0e447b0d4d912aa2c94d9b274abd71` |
| `app\resources\ion-dist.asar` | `186,141,150` | `cc74b20d42e9ddb2e95aaa9f503b03ecae2824388c10fcfc847da0e26d40a1d5` |
| `app\resources\cowork-svc.exe` | `12,639,056` | `5fcdd4c05c41ef27b9cd00617af6e11e1c7a9e361a0bcb288bf1aaefb37a4bff` |
| `app\resources\chrome-native-host.exe` | `1,333,584` | `bc16eeb0df077cca9dace3005cd29928d3a4e2bcaf2b4286cfcd2071d2b17996` |
| `app\resources\claude-make-data-folder.exe` | `1,597,776` | `19fc7e2b4ebed7b4b46fb7d913223137a88cbb0803314f609ed1e120302d50a7` |
| `app.asar` → `.vite/build/index.chunk-5xh687h2.js` | `9,277,669` | `1372f07583c005bc5b3abc6c2767d94333f08db326355e0b86f7fdcae051bf5b` |
| `app.asar` → `.vite/build/index.chunk-e7pacadj.js` | `9,693` | `4a598d83702f01b47cf7fa11a3fc5619ffd4e465781ae1d53335b6d0aa7d1c57` |
| `app.asar` → `.vite/build/managedConfigSchemas.js` | `522,301` | `827fce8c544b0027b83b280860b50965f8d917f9c43c95a0793c8277326b989d` |
| `app.asar` → `.vite/build/heavy-work-worker/heavyWorkWorker.js` | `1,190,261` | `1ba92123d0b7bf8386cd526c89682e0e6cb404ce570416c7da53d8f4365a1506` |
| `app.asar` → `.vite/build/index.pre.js` | `619,487` | `4f23e5425754cf7bc95000b44ffe65e76bded69f8fc3d99fbb8f6f0306950aee` |
| `app.asar` → `.vite/build/index.chunk-d9306p87.js` | `3,248` | `c270e3c51f1dd6d42310f250813ca758548eb1e96478b53ecee70ed7fdfe4854` |
| `app.asar` → `.vite/build/index.chunk-colln4qr.js` | `44,371` | `8ac39c9cdb03260158933241a0afd85d5ad29aedc06e1198fc5c7d68832b0caa` |
| `app.asar` → `.vite/build/mainView.js` | `284,419` | `ba0178e812de93e1a34be09cd05d6f03c4cd8255720170e08c7268a6bfd49f83` |
| `app.asar` → `.vite/build/mainWindow.js` | `90,768` | `fac885b5be93beac08dd6dbf9daa5ba2d4742d8e81d18d9553cce11654bbcfaa` |
| `app.asar` → `.vite/build/extensionWorker.js` | `38,245` | `5481750f3fb5629eb2397e7087d98b1b14e72868ee47ff8bee593bc23e3322be` |
| `app.asar` → `.vite/build/index.chunk-f7oaffok.js` | `45,795` | `becbd3fa3e6b24df71cee000872f6a8859461441676903af315ea83c33114a24` |
| `app.asar` → `.vite/build/index.chunk-30agdajf.js` | `52,717` | `43f7e39836d399d9a413188fd487ef6404bf055189260fc7798cd7afc807baa3` |
| `app.asar` → `.vite/build/index.chunk-3gnbov82.js` | `125,181` | `571069ea899f52e4430fad8c146811524ad8d0bcd177aa3d0f991abd09cf278d` |

---

## 一、`umber-finch` 的双轨上报：即使没有服务端 WASM `grant`，JS 层仍可回传 `facts` 与硬件密钥签名，且不落盘 `umber-finch-3.json`

在 `.vite/build/index.chunk-e7pacadj.js` 的 `ie(e, n, i)` 中：

1. **明确豁免受 HIPAA 监管或配置企业自备密钥（BYOK `customerKey`）的组织**（偏移 `7353`）：
   ```js
   async function re(e, n) {
     ...
     return i.includes(n.toLowerCase()) && a.every(e => e.hipaa === "not_regulated" && !e.customerKey)
   }
   ```
2. **无有效 `grant`（`!m.g`）时的第一轨独立上报路径**（偏移 `8550`～`9480`）：
   - 当 `POST /api/organizations/{org}/device_check_token`（`a: 1`）返回的 JSON 中没有提供有效的 `g`（`m.g === undefined`）时：
     - 5 秒键鼠统计 `A(m.g ? g : [])`、DPAPI 本地随机标识 `d129`（`umber-finch-3`）与 `resolveProxy` 不会启动；
     - `$()` 因 `!e` 直接返回 `{ q: 1 }`（不加载 `umber-finch.bin` WASM，`P.n === undefined`）；
     - **但 `S(g.filter(e => m.g || e !== "d223"))` 仍然会执行**，按服务端 `v` 指定的白名单收集外层 `facts`（含 `d1` OS 版本、`d3/d4` 架构与 ARM64 转译、`d5/d6` CPU 型号与核数、`d7` 内存、`d8/d9` 最多 4 组 GPU `vendorId:deviceId` 与驱动版本、`d11/d12` 最多 8 个显示器参数与色深、`d13` 开机分钟数、`d18`～`d21` 语言/地区/时区、`d22` 电池状态、`d40` `isWindowsTokenElevated()`、`d45/d46` 注册表 `HKLM\HARDWARE\DESCRIPTION\System\BIOS` 的 `SystemProductName` 与 `SystemManufacturer`、`d59` 主目录磁盘容量、`d68` `cuIsRemoteSession()`）；
     - **初步硬件密钥签名 `d39` 亦有独立分支**：只要服务端 `u` 含 `1` 且 `v` 含 `"d39"`（`let V = _.includes(1) && g.includes("d39")`），即便没有 `m.g`，仍会调用 `te(U)` 通过 `hardwareKeyGetOrCreate("umber-finch-p384" / "umber-finch")` 对载荷摘要签名；
     - 随后 `f({ a: 2, m: v, c: h, r: H, ...P, e: T, k: G ? [G.key] : [], ... })` 仍会将明文 JSON `r: H`（`facts`）与硬件公钥签名 `k` 提交回 `device_check_token`。
   - **取证判读提醒**：在 `ie()` 末尾，`umber-finch-3.json` 的落盘回调 `k?.()` 仅在 `(await f(...)).ok && P.n && k?.()`（即存在有效 WASM 输出 `P.n`）时触发；且当由 `s`（`Wln` 授权回调）触发时 `X.store`（`umber-finch.json`）亦不写入。因此，**本地磁盘未出现 `umber-finch*.json` 状态文件，不能单独用来排除外层 `facts` 曾被采集并提交**。

---

## 二、回答主报告第二章“没找到个人开关”：`1p` 模式在配置解析阶段显式删除 `disableEssentialTelemetry`

主报告第二章指出 Sentry / `landfill` 与 `device_check_token`“没找到个人开关”。在 `20.3155.1` 中可以完整定位到这一设计的代码链：

1. **策略 Schema 限定 `scopes: ["3p"]`**：在 `.vite/build/managedConfigSchemas.js`（偏移 `414503`）中，`disableEssentialTelemetry`、`disableNonessentialTelemetry`、`disableNonessentialServices` 的启用范围均写死为 `scopes: ["3p"]`：
   ```js
   disableEssential: P(C().optional(), {
     flatKey: "disableEssentialTelemetry",
     readers: ["desktop", "code"],
     support: { enabled: { scopes: ["3p"], availableInVersion: "1.2581.0" }, ... }
   })
   ```
2. **`mzt()` 按运行模式直接 `delete` 不适用策略**：在 `.vite/build/index.chunk-5xh687h2.js` 中：
   - 偏移 `1527051`：`resolveMode: e => Oqt() || qm(e) ? "3p" : "1p"` 判定当前运行模式；
   - 偏移 `1462912`（`function mzt`）至偏移 `1466177`：从合并后的配置对象 `le` 中直接删除 `scopes` 不包含当前模式 `re` 的配置项：
     ```js
     for (let e of em(i)) {
       let t = Qp(e);
       (!tm(t).includes(re) || t.support.executionTarget === "selfHosted" && u === void 0) && delete le[e]
     }
     ```
3. **绑定在 `disableEssentialTelemetry` 下的通道**：
   - `Umber Finch`（要求 `type === "1p"` 且 `!telemetry.disableEssential`）；
   - `index.chunk-5xh687h2.js`（偏移 `1469659`、`1469865`）中的 `"crash-reports"`（`/api/landfill/desktop/`）与 `"datadog-rum"`（`/api/v2/rum`）；
   - `.vite/build/mainWindow.js`（偏移 `21191`、`86640`）中的 `@sentry/browser`（`10.49.0`）：仅检查启动参数 `--desktop-managed-config=` 内的 `disableEssentialTelemetry === true`，默认开启 DOM `click` / `keypress` Breadcrumbs、`xhr` / `fetch` 追踪，并通过 `ConversationId` 集成把 **`gen_ai.conversation.id`** 写入 trace span。

也就是说，用户在网页端切换的统计开关（`Account.reportAnalyticsChoice`）不控制上述 `disableEssentialTelemetry` 通道，而在 `1p` 运行模式下，`disableEssentialTelemetry` 托管策略又会被 `mzt()` 直接剔除。

---

## 三、回答主报告第二章 `ant-did` 之外的拼图：常态运行的第二套硬件标识与 TPM 会话签名系统 `DeviceRegistry`

主报告第二章提到 `ant-did` 是随机生成的 UUID。但在 `20.3155.1` 中，**独立于 `umber-finch` 远端开关之外**，主进程常态内置了另一套 **`DeviceRegistry`** 机制（`.vite/build/index.chunk-5xh687h2.js` 偏移 `1118053`、`5940282`、`5969666`、`5972590` 及 `mainView.js`）：

1. **明文读取 `MachineGuid` 派生 `machineId`**：在 `Mys()` / `Nys()`（偏移 `5940282`）直接调用原生模块读取 `HKLM\SOFTWARE\Microsoft\Cryptography` 的 `MachineGuid`，计算 `HMAC-SHA256(MachineGuid.toLowerCase(), "linked-computer:" + accountUuid).slice(0, 32)`，并在 `getLocalDeviceInfo` 中连同 `deviceId`（`ant-did`）、`displayName`、本地 `homePath` 一并返回。
2. **TPM 硬件密钥绑定登录会话与单条对话**：通过 Windows `PCPKSP`（Platform Crypto Provider）在本地创建 TPM 硬件 ECDSA 密钥（本地实机已验证落盘于 `Packages\Claude_pzs8sxrjxfjjc\LocalCache\Local\Microsoft\Crypto\PCPKSP\*.PCPKEY`，密钥内嵌 UTF-16LE 标签 `Claude-HwKey-device-registry-<UUID>`，并在 `Claude-Data\ant-device-registry.json` 记录公钥），向前端 `claude.web.DeviceRegistry` 暴露 24 个接口，包括：
   - `signForSessionHeader` / `signCreateSessionBind` / `signSessionBind`
   - `signConversationBind`（校验 `accountUuid`、`orgUuid`、`conversationUuid` 后以硬件密钥签名）
   - `signProjectThreadLink` / `signAttestationPreimage` / `signSessionFileCopy`

这意味着即使服务端关闭了 `umber-finch` 的 `"4002574122"` 开关，`DeviceRegistry` 的 `MachineGuid` 派生与 TPM 硬件密钥签名体系仍然是桌面端常态存在的基础设施。

---

## 四、Windows MSIX 选择性解除虚拟化（`unvirtualizedResources`）：卸载后 `ant-did` 残留与跨浏览器 / Office 注册表写入

按 Windows 11 MSIX Flexible Virtualization 优先级规则，`AppxManifest.xml` 申请了 `unvirtualizedResources` 能力，并显式将 **4 个 `LocalAppData` 目录**与多项 `HKCU` 注册表键排除在容器虚拟化之外：

1. **文件系统排除目录（`AppxManifest.xml` 第 50～61 行）**：
   - `$(KnownFolder:LocalAppData)\Microsoft\Office\16.0\WEF`
   - `$(KnownFolder:LocalAppData)\Claude-3p`
   - `$(KnownFolder:LocalAppData)\Claude-Data`
   - `$(KnownFolder:LocalAppData)\Claude\logs`
   - 开发者在第 50 行注释中写道：`<!-- Keep this list even if its entries go: with one, Windows 11 lets the app write Start menu shortcuts that Start shows (measured, not documented) -->`，并配合 `claude-make-data-folder.exe` 将 `1p` `userData` 迁出包容器至真实的 `%LOCALAPPDATA%\Claude-Data`。其客观后果是：**当用户通过系统设置正常卸载 MSIX 应用时，位于容器外的 `%LOCALAPPDATA%\Claude-Data\ant-did` 等数据不会被 MSIX 自动清理机制一并删除**。
2. **注册表排除键（`AppxManifest.xml` 第 29～47 行，本地实机已确认写入）**：
   - 穿透 **9 款浏览器**（Chrome、Edge、Brave、Arc、Vivaldi、Opera、Chromium、Island、PrismaAccessBrowser）的 `HKCU\SOFTWARE\...\NativeMessagingHosts`；
   - 写入两组 Chrome 外部扩展注册表项（`fcoeoabgfenejglbffodgkkbkcdhcgfn`、`dngcpimnedloihjnnfngkgjoidhnaolf`）及 Microsoft Office 信任加载项目录 `HKCU\SOFTWARE\Microsoft\Office\16.0\WEF\TrustedCatalogs`；
   - 本地实测表明，在关闭 Claude Desktop 主程序数日后，只要打开浏览器，扩展仍会自动唤醒 `chrome-native-host.exe` 驻留后台并监听命名管道 `\\.\pipe\claude-mcp-browser-bridge-<USER>`。

---

## 五、全天候 `LocalSystem` 服务 `CoworkVMService` 与命名管道 SDDL 实测

`AppxManifest.xml` 声明 `<rescap:Capability Name="localSystemServices" />`，注册开机自启（`StartupType="auto"`）的 `LocalSystem`（`NT AUTHORITY\SYSTEM`）服务 `CoworkVMService`（`app\resources\cowork-svc.exe`，服务显示名称仅标为 `"Claude"`），同时注册全网络配置文件（`Profile="all"`：域、专用、公用）的 TCP 任意端口出站允许防火墙规则。

- **驻留实况**：即使用户从未使用 Cowork 功能、且退出 Claude Desktop 主程序超过 60 小时后，`cowork-svc.exe` 仍以 `LocalSystem` 身份在后台运行并监听 `\\.\pipe\cowork-vm-service`。
- **命名管道 ACL（SDDL）实测**：
  ```text
  O:SYG:SYD:P(A;;FA;;;OW)(A;;0x12019b;;;AU)(A;;FA;;;SY)(A;;FA;;;BA)
  ```
  管道层直接向 `NT AUTHORITY\Authenticated Users`（`AU`，本机任意已认证普通进程）授予 `0x12019b`（读、写属性、写扩展属性、创建/写入管道、同步）权限。虽然二进制字符串显示应用层另有 `GetTokenInformation(TokenUser)` 等校验逻辑（本文不将其定性为已确认的本地提权漏洞），但在普通聊天桌面端默认常驻 `LocalSystem` 服务并向 `AU` 暴露可读写 IPC 边界，显著扩大了本机攻击面。

---

## 六、明文 JS / 原生层的其他主机环境扫描与跨浏览器数据模块

以下逻辑均位于未加密的常态 JS 模块中，不依赖 `umber-finch.bin`：

1. **查询 Windows `System` 事件日志并生成 12 个启动遥测字段（`.vite/build/index.chunk-d9306p87.js`）**：
   - `reportWindowsLaunchContext` 使用当前用户 `UserSid` 查询 `System` 日志中的 `Microsoft-Windows-Winlogon`（`EventID=7001`），并在特定条件下查询 `Microsoft-Windows-Kernel-Power` / `EventLog`（`EventID=41` 或 `6008`）；
   - 随后将以下 **12 个衍生字段**交由 `desktop_windows_launch_context` 遥测函数处理：`born_hidden`、`born_hidden_reason`、`update_relaunch_marker`、`start_at_sign_in`、`tray_enabled`、`os_sign_in_age_bucket`（`under_10m` / `under_1h` / `under_4h` / `under_12h` / `under_24h` / `older`）、`first_launch_since_os_sign_in`、`last_quit_cause`、`unexpected_shutdown_logged`、`unexpected_shutdown_stop_code`、`started_by_startup_task`、`start_at_sign_in_seen_while_running`（注：原始 `UserSid` 与完整事件 XML 未直接放入该事件对象）。
2. **主进程加载前枚举全机所有 Windows 账户 SID 与主目录（`index.pre.js` 偏移 `390047`）**：通过 `@ant/claude-native` 枚举 `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList` 与 `Authentication\LogonUI`。
3. **扫描 13 种云盘同步根目录（`index.chunk-5xh687h2.js` 偏移 `1840230`）**：扫描注册表 `Explorer\SyncRootManager`、`Google\DriveFS\PerAccount`、`Box\Box`，识别 OneDrive、SharePoint、Box、Dropbox、GoogleDrive、iCloudDrive、ProtonDrive、Nextcloud、ownCloud、pCloud、Egnyte、Tresorit 本地路径。
4. **枚举全机已安装 Windows Update `KB*` 补丁包（`heavyWorkWorker.js` 偏移 `151937`）**：枚举 `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\Packages`，另有 `readTrustedRoots`、`cuListInstalledApps`、`readProcessFootprints`、`formatEdrExtensionReport` 等原生导出。
5. **跨浏览器 Cookie 数据库导入能力（`.vite/build/index.chunk-colln4qr.js`）与 Preload / 扩展桥接**：
   - `index.chunk-colln4qr.js` 实现探测本机 Chrome、Edge、Brave 等 Chromium 浏览器的 `Local State` 与 `Network\Cookies`（以及 Firefox `cookies.sqlite`）以导入登录态，并发送 `desktop_ccd_chrome_import` 统计事件（含浏览器类别、站点数、Cookie 数等统计字段，未见统计事件直接包含 Cookie 明文）；
   - `mainView.js` 向受信任源暴露 `importChromeLogins`、`DeviceRegistry`、`LocalSessions.runBashCommand`、`getSSHSavedPassword` 等接口（注：preload 层部分 origin 判断含 `e.hostname === "localhost"` 未限定端口/协议，主进程另有封装/模式校验），并在启动阶段挂载 `{ capture: true }` 全局 `keydown` 缓冲（`claude.telemetry.EarlyKeysQuery`）；
   - `extensionWorker.js`（偏移 `37803`）改写 `navigator.userAgent` 与 `appVersion` 抹除 `Electron`、`Claude` 与尾端 `MSIX` 字样，并针对白名单扩展 `gejiddohjgogedgjnonbofjigllpkmbf` 包装 `autofill-perform-fill` 与 `googleUsername` 填入检查。
6. **另外三个双词代号模块与 `/api/mojito/v1`**：
   - **`opal-newt`（`index.chunk-f7oaffok.js`）**：面向 `1p` Pro/Max 账号（`isProOrMax === true`），带授权弹窗逻辑（`NeedsGrant`），支持下载远端 `.zst` 并以 `windowsHide: true` 启动 `opal-newt.exe`；
   - **`skerry-burdock`（`index.chunk-30agdajf.js`）**：每小时（`36e5` ms）检查长效 OAuth 令牌召回/封禁状态，发送 `desktop_ccd_skerry_burdock_step` 时指定 `{ withoutAccount: true }`；
   - **`sable-otter`（`index.chunk-3gnbov82.js`）**：跨浏览器焦点与语音听写粘贴模块，写剪贴板时附加 `ExcludeClipboardContentFromMonitorProcessing` 与 `CanIncludeInClipboardHistory` 标记；
   - **`/api/mojito/v1`（`ion-dist.asar` → `assets/v1/c9de70f65-SvL72Eji.js` & `shared-160-CCG7klEo.js`）**：上报 `desktop_release`、`os_release`、`deviceGroup` 及 `__claude_ai_rum_rules__` 资源时间统计。
