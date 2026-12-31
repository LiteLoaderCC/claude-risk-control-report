<h1 align="center">What Does Claude Actually See?</h1>

<p align="center"><strong>A field guide to client-side risk-control reporting in Claude Desktop, Claude Code CLI, and the Android APK</strong></p>

<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <img src="docs/images/hero.en.svg" alt="What does Claude actually see? A three-platform teardown of Claude Desktop, Claude Code CLI, and Android APK risk-control reporting">
</p>

> This is a public investigation notebook and a technical record that other people can check.
>
> I do not have Anthropic's server code or anyone's account data. I simply opened the clients installed on my own computers and phone, followed the `POST` requests in the code, and looked at what those clients prepare to hand over.
>
> Real account IDs, organization IDs, and private runtime reports are removed. What remains is mechanism, categories of data, version numbers, code paths that can be checked in official installers, and a clear account of what I do not know. The original `umber-finch` encrypted payload, its 32-byte decryption key, decrypted wasm/WAT, wrapper code, and verification script are included as evidence under [`evidence/umber-finch/`](evidence/umber-finch/README.md).

> [!IMPORTANT]
> **Update (2026-12-28): the latest stable release, `20.3155.2`, has removed `umber-finch`.**
>
> I checked both official packages of `20.3155.2` byte by byte: macOS arm64 (DMG 279,048,383 bytes) and Windows x64 (Squirrel installer 283,837,600 bytes, wrapping `AnthropicClaude-20.3155.2-full.nupkg`). Neither package contains `umber-finch.bin`; in `app.asar`, the strings `umber-finch`, `umberFinch`, `sendUmberFinch`, `umberFinchAsk`, `device_check_token`, and remote gate `4002574122` all occur **0** times, and `heavy-work-worker` no longer contains an `umberFinchAsk` call. The previous stable, `20.3155.1`, had all of them. See [`evidence/umber-finch/20.3155.2/verification.json`](evidence/umber-finch/20.3155.2/verification.json) for the verification record.
>
> Other reporting channels (telemetry, crash reports, etc.) were not re-audited. The investigation below is kept as the record for `19.39161.4` / `20.3155.1`.

> [!NOTE]
> **Update (2026-12-30): on the recently discussed `Glistening Summit` (`cai_glistening_summit`).**
>
> I re-checked the official macOS and Windows packages: it is indeed present in the bundled web code (`ion-dist.asar`) of `20.3155.2`, as a web-side anti-fraud browser-report component (`SendBrowserReport`, reusing the `device_check_token` endpoint), but switched off in the shipped copy. In the latest builds — macOS `20.10192.0` / `20.10192.1` / `20.10767.0` and Windows `20.10192.0` / `20.10192.1` — the identifiers and code are gone. See the section below and the evidence record.

> [!NOTE]
> **Update (2026-12-30): the latest desktop builds still keep the third-party Sift browser-beacon configuration.**
>
> In the latest packages (`20.10192.0`, `20.10192.1`, `20.10767.0`), `ion-dist.asar` still contains `siftBeaconKey:"99dfa2e716"`, `siftCdnHost:"s-cdn.anthropic.com"`, and the remote switch `sift_browser_script_kill_switch`; `s-cdn.anthropic.com` CNAMEs to `b-0.hexagon-cdn.com`. I downloaded the current beacon script `s.js` (version 122) from that host and captured two live 1×1 GIF beacons on macOS `20.10192.1` (1p login mode): 77 parameters on the login page and 79 after login. The section below covers script loading and report timing, the field list, the `__ssid` cookie mechanism, and why a 1×1 GIF is returned.

---

## Follow-up check: Desktop Sift browser beacon (2026-12-30)

Sift (Sift Science) is a third-party anti-fraud service. Unlike the encrypted local Umber Finch module, it consists of a script loaded by the web page and a 1×1 GIF beacon, with no local wasm. The findings below are based on the latest official packages, the script downloaded from `https://s-cdn.anthropic.com/s.js` (version 122, 58,420 bytes decompressed, SHA-256 `f3eca28a…`), and a live capture on macOS `20.10192.1` (1p login mode) on 2026-12-30.

<p align="center">
  <img src="docs/images/sift-beacon-flow.en.png" alt="Claude Desktop Sift browser beacon chain" width="860">
</p>
<p align="center"><sub>Sift loading, collection, and 1×1 GIF reporting chain in the Claude page</sub></p>

### Configuration and script

The latest stable macOS/Windows `20.10192.1` (as well as `20.10192.0` and `20.10767.0`) still contains the following in `ion-dist.asar`; `app.asar` also keeps `s-cdn.anthropic.com` in its allow lists:

| Setting | Value |
| --- | --- |
| `siftBeaconKey` | `99dfa2e716` |
| `siftCdnHost` | `s-cdn.anthropic.com` |
| Remote switch | `sift_browser_script_kill_switch` |
| DNS CNAME | `b-0.hexagon-cdn.com` |

`s.js` exposes a `_sift` command queue including `_setAccount`, `_setTrackerUrl`, `_setUserId`, `_setSessionId`, `_setRedactedQueryParams`, and `_trackPageview`. After collecting page signals, `_trackPageview` creates `new Image(1,1)` and requests `https://<trackerUrl>/images/<random>.gif?<query>&z=z`, which returns a tiny 1×1 GIF.

Current page configuration:

- `_setTrackerUrl`: `s-cdn.anthropic.com` (script default: `hexagon-analytics.com`)
- `_setRedactedQueryParams`: `["q","returnTo"]`
- `_setSessionId`: MD5-hashed and reported as `S`
- `cacheStableSignals`: `true`

In the live capture, the page actually loaded the script from `https://s-cdn.anthropic.com/js/s-122.js`: 200 on the first load and 304 from cache on later pages, with the same v122 content as `s.js`.

### Timing and chain

The capture was recorded on macOS `20.10192.1` in 1p login mode with Network Inspector. The full chain was: page asset `sift-B8VeVO8D.js` → `s-cdn.anthropic.com/js/s-122.js` → 1×1 GIF beacon.

| Time | Request | Notes |
| --- | --- | --- |
| 12:19:46.900 | `assets-proxy.anthropic.com/.../sift-B8VeVO8D.js` | 200, Sift wrapper and config on the Claude page |
| 12:19:47.305 | `s-cdn.anthropic.com/js/s-122.js` | 200, loads the v122 script, referer `claude.ai/` |
| 12:19:48.059 | `s-cdn.anthropic.com/images/423100.gif` | 200, login-page beacon, 77 parameters |
| 12:20:23.678 | `s-cdn.anthropic.com/js/s-122.js` | 304, cache hit on the new page |
| 12:20:23.976 | `s-cdn.anthropic.com/images/525691.gif` | 200, post-login new-session beacon, 79 parameters |

Differences between the two beacons:

| Item | Login page | New session after login |
| --- | --- | --- |
| Page | `claude.ai/login` | `claude.ai/new` (`rf` = `claude.ai/`) |
| Beacon | `423100.gif` | `525691.gif` |
| Parameter count | 77, no `ui` or `rf` | 79, adds `ui` (account UUID) and `rf` |
| Window | `ow`/`oh` 600×600 | `ow`/`oh` 1101×1084 |
| Collection time `pfe` | 12 | 4 |

Fields identical across both beacons include `uu`, `S`, `bk`, `hc`/`fhc` (14), `fdm` (32), `sw`/`sh`/`fsw`/`fsh` (2560×1440), `cf`, `fad`, `fvch`, `fmf`, `ph`/`fph`, and `mh`. `uu` differs from the account `ui` seen after login, and `ph` and `fph` are two different hashes even within the same beacon.

In this capture, the login-page beacon fired about 0.75 seconds after the script loaded, and the post-login beacon fired about 0.3 seconds after the cached script was revalidated. The two page loads were more than three minutes apart, and no periodic polling was observed during that gap. The capture covers only the login page and a post-login new-session page; other pages and long-term use were not tested.

### Reported fields

The code defines two key sets, up to 54 + 31 = 85 keys, plus the fixed suffix `z=z`; empty values are omitted. The captured login-page beacon carried 77 parameters; the post-login beacon carried 79.

| Category | Fields and content |
| --- | --- |
| Identity/session | `bk` (beacon key), `ui` (caller-supplied user ID; the account UUID in the capture, distinct from `uu`), `S` (MD5 of session ID), `uu` (device UUID from the `__ssid` cookie), `P`, `tm`, `r`, `v` |
| Page | title, URL, referrer `rf` (`q`/`returnTo` redacted per config), hostname, charset, language |
| Browser/environment | UA, platform, vendor, screen/window sizes, color depth, timezone and DST offsets, cookie/DNT, touch points, online, `hardwareConcurrency`, `deviceMemory`, plugins/mimeTypes hashes, javaEnabled, storage, notification permission, webdriver, `outerWidth`/`outerHeight`, adBlock detection, private/incognito detection, browserName |
| Fingerprints | canvas hash `cf`, audio fingerprint `fad` (OfflineAudioContext), WebGL vendor/renderer `fvch`, math fingerprint `fmf`, languages/timezone `fl`/`ft`, and stable screen/color/contrast/HDR/PDF signals (`fph`…`pfe`) |
| Tamper detection | `tl`, `tr`, `ts`, `tb` (language, resolution, OS, browser tampering) |

The `__ssid` cookie works as follows: `s.js` reads `__ssid` from `document.cookie`; if it is missing or shorter than 15 characters, the script generates a random UUID, writes it back (set to expire in four years in the script), and reports it as `uu`.

### Why a 1×1 GIF is returned

<p align="center">
  <img src="docs/images/sift-gif-purpose.en.png" alt="Why Sift reports with a 1x1 GIF" width="860">
</p>
<p align="center"><sub>Why the 1×1 GIF image beacon exists, and why it does not hide the payload</sub></p>

A 1×1 GIF is the classic image-beacon implementation, chosen mainly for engineering reasons rather than to hide the reported content:

- **Cross-origin simple request, no CORS.** The beacon goes from `claude.ai` to `s-cdn.anthropic.com`. A GET triggered by `new Image(1,1)` needs no CORS preflight, no custom headers, and no response parsing; all fields are placed directly in the URL query string, and the report is complete once the request reaches the CDN or server.
- **Non-blocking.** Reporting is decoupled from page rendering and interaction; it needs no `fetch`/XHR error handling or JSON parsing and cannot affect page logic through its response.
- **Low-profile request shape.** The request type is `image`, the host is a static CDN `s-cdn.anthropic.com`, and the path is `/images/<random>.gif`, blending in with ordinary image resources and standing out less than a dedicated JSON API endpoint.
- **The response only has to be valid and tiny.** A tiny 1×1 GIF avoids broken-image errors or retries; the response carries `cache-control: private, no-cache, no-cache=Set-Cookie, proxy-revalidate`, preventing caching so each page visit can be recorded.
- **Why there is no Cookie header.** The beacon targets `s-cdn.anthropic.com`, so the `__ssid` cookie on `.claude.ai` is not sent with the request; the script reads the device UUID from `document.cookie` and puts it in the URL `uu` parameter instead. This is why both beacon requests had no `Cookie` header.

This does not make the traffic truly stealthy: the request is a plaintext GET, the referer is `claude.ai/`, and the URL query fields and values are fully visible; Network Inspector, a proxy, or a packet capture can reconstruct all of it. The 1×1 GIF reduces how conspicuous the beacon looks in ordinary UI and request lists, but the payload itself is neither encrypted nor steganographic.

### Boundary

The above combines static inspection of packages and script source with the live capture on macOS `20.10192.1` in 1p login mode on 2026-12-30 (sanitized record: `evidence/sift/capture-2026-12-30.json`). The capture covers the login page and a post-login new-session page, not other pages or long-term use.

The script is gated by remote switch, compliance conditions, and specific paths, and is delivered remotely (cached for one hour and updated independently); the field list is for version 122 fetched during this check. No user-facing opt-out was found in the page code.

See [`evidence/sift/verification.json`](evidence/sift/verification.json) and [`evidence/sift/capture-2026-12-30.json`](evidence/sift/capture-2026-12-30.json) for the verification record and sanitized capture.

---

## Follow-up check: Glistening Summit (2026-12-30)

After `umber-finch` was removed, another name surfaced: `Glistening Summit` (`cai_glistening_summit`). I tore down the official packages again, and the findings split into two parts:

- **It is present in `20.3155.2`, but switched off in the shipped copy.** It lives in `ion-dist.asar` (the bundled claude.ai web code), not in the native `app.asar`. The entry is the `cai_glistening_summit` flag and the `SendBrowserReport` component; a code comment reads “Anti-fraud control for claude.ai sign-in”. It reuses the `device_check_token` endpoint through a `browser_report` flow (`ask` then `send`), records the next check time in `cai_glistening_summit.next` / `.last`, and the collector reads browser/navigator properties, WebGL graphics renderer information, and a canvas test result. In the shipped copy the flag check defaults to off; I did not observe it actually starting.
- **It is gone from the latest builds.** I checked macOS `20.10192.0` (DMG), `20.10192.1` (stable update package), and `20.10767.0` (latest-channel package), plus Windows `20.10192.0` (exe) and `20.10192.1` (stable update package). In `app.asar` and `ion-dist.asar` of those packages, `cai_glistening_summit`, `glistening_summit`, `Glistening Summit`, `SendBrowserReport`, `browser_report`, and `device_check_token` all occur 0 times, and there are no files with those names. Newer builds still contain randomly named feature flags such as `cai_glistening_boot`, `cai_glistening_galaxy`, and `cai_breezy_summit`, which are unrelated to this device-check component.
- **Third-party Sift configuration remains.** The latest `ion-dist.asar` still contains `sift_browser_script` and `siftCdnHost` config; see the Sift section above.

The boundary is unchanged: absence from the client package only shows that this version's static files no longer include that web code; server-delivered web bundles and feature flags can still change independently. See [`evidence/glistening-summit/verification.json`](evidence/glistening-summit/verification.json) for the verification record.

---

## The short version

- **The heaviest desktop piece is called `umber-finch`.** The server first hands the client a temporary key (`grant`); the client uses it to decrypt a local wasm program. The outer wrapper collects a few dozen basics; the inner wasm made **153 native system queries** on Windows and built a **136-field** report. Beyond hardware, it looks at loaded modules (Frida, MinHook, Sandboxie, Proxifier, etc.), proxy hints, hosts changes, TPM, Secure Boot, listening ports, sessions, and user names. (Update: this module is gone from stable `20.3155.2`; see the note above.)
- **Desktop does not have just one device check.** Usage statistics, page performance, anonymous failure rows, Sentry errors/crash dumps (an unredacted memory snapshot may be attached), and the device check form five reporting paths. Bundled web code also contains autocomplete and draft-sync logic that may send text before the Send button is pressed — but that last point comes from bundled code only, not a live capture of the remote claude.ai page.
- **Claude Code CLI tells a different story.** I found no `umber-finch`, but it does not need to inspect your motherboard: every `/v1/messages` carries `device_id`, `account_uuid`, `session_id`, the working directory, Git context, and system environment; telemetry adds process stats, terminal/IDE, package managers, `tengu_init` (68 fields in my capture), and CLI flags. **Pointing `ANTHROPIC_BASE_URL` at a gateway does not turn off telemetry to `api.anthropic.com`.**
- **Android is a separate building, not a smaller desktop.** Three main doors: Sift (the **raw Android ID**), Anthropic's own `device_check_token` (an encrypted VM in the APK, AndroidKeyStore attestation, and Play Integrity), and event/diagnostic/analytics SDKs. The client does not block you locally for using a VPN, root, an emulator, or a timezone; it reads those states, reports them, and the server decides.
- **Put together, the three clients see more than any one report.** Account UUIDs, persistent device IDs, egress IP, timing, organization policy, third-party risk data, and client history meet on the server. The client is a witness; I do not hold the verdict.
- **"The code can do it" is not "it happens every time."** Remote gates, sign-in mode, organization compliance, and platform behavior change what actually runs. Every claim below comes with its version and its blind spots.

<p align="center">
  <img src="docs/images/three-platforms.en.svg" alt="Overview of what Desktop, CLI, and Android report">
</p>

---

## Meet the three subjects

| Subject | Version | What I did | What I can conclude |
| --- | --- | --- | --- |
| Claude Desktop (macOS) | `19.39161.7` | Static reading of the extracted `app.asar` | Reporting paths, headers, account states, GrowthBook, managed policy |
| Claude Desktop (Windows) | `19.39161.4` | Unpacked installer; reviewed the device-check wrapper and encrypted file | Triggers, data lanes, encrypted container structure |
| Claude Desktop (Windows) | `20.3155.1` | Captured traffic after a 1p sign-in; decrypted the payload offline with the grant and ran the wasm | Full device-check chain, 153 native queries, 136-field report, 8,291-byte output |
| Claude Desktop (macOS / Windows) | `20.3155.2` | Downloaded the official macOS arm64 DMG and Windows x64 installer; byte-searched `app.asar`, `ion-dist.asar`, and workers | `umber-finch` payload, identifiers, and worker call are gone (verification record in evidence) |
| Claude Code CLI | `2.1.308` / `2.1.354` / `2.1.358` | Static analysis of `2.1.308` (Bun standalone), string comparison for `2.1.354`, live capture on `2.1.358` | Model-request metadata, event logs, switch matrix, headers, account/org logic |
| Claude for Android | `1.261218.19` | Pulled `base.apk` and three split APKs from a phone; JADX decompilation and native-library review | Sift, Anthropic device check, Play Integrity, event/diagnostic lanes; no live capture |

> Desktop looks deepest, CLI looks nearest, Android looks broadest. None of them replaces the others.

---

# Chapter 1 — The 255 KB at 1 a.m.: how Desktop runs a checkup

> **Update (2026-12-28):** This chapter documents `19.39161.4` and `20.3155.1`. Stable `20.3155.2` no longer contains `umber-finch`; the chapter is kept as a historical record.

On the evening of December 25, 2026, Windows Claude Desktop had just signed in to a 1p account. `network-inspector` recorded:

```text
POST /api/organizations/{org}/device_check_token
HTTP 200
```

Nothing sexy about it. But earlier that day I had been staring at another file in the Windows install: `resources/umber-finch.bin`.

It is fixed per version: 191,337 bytes in `19.39161.4`, 255,597 bytes in `20.3155.1`. It does not open a socket or read your chats. Just a file sitting there. Yet there was a worker thread, a burst of network activity about 30 seconds after login, and a name that sounds like a joke: **umber-finch**.

The file was encrypted, and the key was not local.

### The first letter is not a questionnaire; it is an invitation with a one-time key

The first response returned 1,136 bytes of JSON:

- `c`: a 64-character challenge;
- `v`: a list of **26 requested checks**;
- `u`: `[1]`;
- `g`: 894 base64url characters — **670 bytes** of `grant` after decoding.

`v` is the server's menu for this round. The outer wrapper implements a whitelist; fields not named in `v` are not collected. `g` is the medicine: the first 32 bytes of `grant` are an AES-256-GCM key.

That explained the container. It holds several **mutually exclusive candidate blocks**, each an envelope with its own lock:

```text
u32_be(L) | nonce[12] | ciphertext[L-28] | tag[16]
```

Trying `grant[0:32]` in order, only block index 1 authenticated. Out came:

- a 4-byte length prefix;
- an 814-byte JSON descriptor;
- a **61,712-byte wasm program**;
- 62,530 bytes of plaintext in total.

A counter-intuitive discovery: I assumed "one file per version, therefore one key per version." The same grant captured on `20.3155.1` also opened block 1 of the older `19.39161.4` file. The plaintext length (62,265 bytes) and wasm (61,447 bytes) differed; the descriptor was identical. **The file is per-version; the key is not.** It looks more like per-cohort/per-account/rotating delivery, and I do not know the real rule.

<p align="center">
  <img src="docs/images/desktop-umber-finch.en.svg" alt="Desktop device check: server trigger, grant decryption, wasm execution, and final submission">
</p>

### Moving the checkup machine into a lab

I rebuilt the worker's host bridge as an offline harness, loaded the native `claude-native-binding.node` from `20.3155.1`, and gave the VM the real `umberFinchAsk`, P-256 ECDH, random bytes, and AES-256-CTR. Then I ran the wasm.

The result: **153 native `ask` queries, zero exceptions, and a 136-field report JSON in VM memory.**

That report does not represent any real Claude run. The process was `node.exe`, some `given` inputs were placeholders, and the PID, versions, command line, and loaded modules belonged to the test process. It tells me what the component **can ask**, not what Claude actually **reported**.

The output was always 8,291 bytes — even when every query returned fake data. Equal length only means equal format, not equal content. A useful reminder that reverse engineering often fools you with "it fits just right."

<p align="center">
  <img src="docs/images/intro-evidence.en.svg" alt="One capture requested 26 checks; one offline run made 153 queries and produced 136 report fields">
</p>

### What does it actually ask?

The outer wrapper collects roughly 38 fields, some sent directly as facts and some passed to the wasm as `given`. Combined with inner queries:

| Area | Visible in the outer layer | Actually queried by the inner component |
| --- | --- | --- |
| System & hardware | OS version/build, CPU model/cores/arch, RAM, GPU vendor/device IDs, driver version, display, BIOS vendor/product, home-volume capacity, locale/timezone | MachineGuid, SQM MachineId, Windows ProductId, hardware-profile GUID, CPU topology, GPU driver, disk/board/BIOS/firmware, monitor/audio devices, TPM endorsement/storage-root public keys, install date, boot ID |
| Runtime state | Uptime, battery, idle bucket, screen lock, RDP session, admin token, install channel, launch timing, GPU acceleration state | Loaded modules, process command line, startup arguments, environment variables, WTS session type, user/admin names, Node/Electron versions |
| Security & licensing | `fact.d39` hardware-key proof, `d129` local random value, TLS-root anomaly count, DevTools tri-state, non-default userData | Secure Boot, Defender service/realtime/tamper/signature, WSC providers, BitLocker, TPM, code-integrity policy, activation/licensing, KMS, developer mode, Insider state, third-party security services |
| Environment & traces | System proxy result, 5-second key/mouse **counts**, launch flags | Debugger/VM/cloud signatures (VMware, VirtualBox, QEMU, Parallels, Xen, AWS, GCE, Azure), injection/hook tools (Frida, MinHook, EasyHook, Detours, libsubstrate, Sandboxie, Proxifier, faketime), hosts changes, network interface/IP table, listening TCP ports, DNS/RDP/SSH/domain join/NTP |

A few details stick with you:

- **The five-second input counter really only counts.** It does not read characters or mouse coordinates; it counts key/mouse events in the main window over five seconds. Still a behavioral signal.
- **The `clash` proxy label comes from a port, not a process name.** The inner component checks listening TCP ports and has a `^7890$` rule. A different proxy listening on 7890 got labeled `clash` on the test machine.
- **It really enumerates loaded modules.** DLL names from the test process showed up in the offline run. The hook/sandbox tool signatures are not decoration.
- **No explicit Authenticode/app-signature check appeared in this tested path.** But injection/hook detection is real, so "would LiteLoaderCC be recognized?" stays honestly **unknown**. No `liteloader`/`asar` strings appeared in this run, but some strings are obfuscated.
- **Lack of chat access does not mean it knows nothing.** Usernames, paths, environment variables, sessions, and network configuration together describe a person far better than "a computer running Claude."

What I still do not know: the mapping between the 136 fields and 153 queries, the trailing 16-byte checksum, how the server stores/uses reports, key rotation, the macOS App Attest/DeviceCheck branch, and the Windows multi-step challenge. And again: the offline report is a test process, not a real user's data.

---

# Chapter 2 — Desktop has more than one mouth

<p align="center">
  <img src="docs/images/desktop-data-flow.en.svg" alt="Five desktop reporting paths and their user controls">
</p>

In macOS `19.39161.7`, I found at least five paths:

| Path | Possible contents | Personal control |
| --- | --- | --- |
| Usage events → `/api/event_logging/v2/batch` | Account/org UUID, install ID, CPU model, RAM, OS version/build, arch, process usage, event fields | Yes: claude.ai statistics cookie; refusal stops and drops the queue |
| Web performance (Datadog RUM) | Page timing and errors; replay sample rate 0; no automatic click capture | Statistics choice or browser GPC |
| Anonymous failure rows → same endpoint | A few fixed failures, user ID hardcoded `anonymous`, no cookie, time rounded to hour | **No switch found**; still sent with statistics off |
| Errors/crashes → Sentry/landfill | Cleaned error text/stack, install ID, timezone/locale, resolution, uptime, CPU/GPU; an **unredacted memory snapshot** may be attached on crash | No UI switch found; not seen to consult the statistics choice |
| Device check `device_check_token` | All of the desktop hardware/runtime/environment/attestation material above | No personal switch; runs only in 1p plus remote gate and org eligibility |

A few specifics:

**Install identity `ant-did`.** A random UUID in `userData/ant-did`, generated on first run. It is `install_id` in telemetry and `user.id` in Sentry. The `anthropic-device-id` header on OAuth/device-check requests is a different thing: the claude.ai cookie of that name. Two identities let the server keep separate books for "installation" and "login session."

**Client fingerprint headers.** `anthropic-client-*` headers tell claude.ai/api.anthropic.com the platform, app id, version, memory bucket (`le4`, `8`, `16`, `gt16`), RAM in GB, and OS version. Harmless individually; very stable as a bundle.

**GrowthBook and account states.** Desktop pulls remote gates from `/api/desktop/features` and handles statuses like `untrusted_device`, `approval_needed`, `missing_client_attestation`, `account_on_hold`, `subscription_past_due`, `org_not_allowed`, `region_unavailable`. The client displays and obeys; the server decides.

**Before you press Send.** In the bundled web code, autocomplete may send the full input after 3 characters and a ~0.3 s pause; Code drafts sync about once a second; attachments may upload when added. **This is bundled-code evidence, not a live capture of the remote page.** Hold both facts at once: it is worth knowing, and it is not proof of what claude.ai does today.

**What was not found.** None of the three platforms has WebRTC or DNS-leak detection; Desktop reads only the `Date` header from `/cdn-cgi/trace` to correct time and does not read its body or look up its own IP. Proxy checks report only direct/via-proxy and timing. VPN appears only in Cowork VM failure diagnostics. Of course, the server already sees your egress IP; it does not need the client to detect it.

---

# Chapter 3 — Claude Code: writing code and a desk résumé at the same time

<p align="center">
  <img src="docs/images/cli-what-it-sends.en.svg" alt="Claude Code CLI model-request metadata and automatic telemetry">
</p>

### Every prompt carries a badge

In `2.1.308`, `metadata.user_id` on `/v1/messages` contains:

```text
device_id / account_uuid / session_id
```

`device_id` comes from the top-level `userID` in `~/.claude.json` and is persistent; `session_id` is the current session. Headers include `X-Claude-Code-Session-Id`, `x-claude-code-prompt-id`, `x-claude-code-request-class` (`main`, `subagent`, `workflow`, `compaction`, `auxiliary`, `side_reply`), agent IDs, `User-Agent`, and `anthropic-client-*` when hosted by Desktop.

Context also carries the full working directory path, extra directories, Git repo status, platform, shell, and OS version. With an account login, the login email may enter the model context. Git branch, git user name, `git status`, and recent five commits are commonly included; `includeGitInstructions` or `CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS` can turn off the Git instructions part.

**These are model requests, not telemetry.** `DISABLE_TELEMETRY=1` does not remove them.

### Telemetry: it writes the weekly report without asking

Claude Code posts first-party events to:

```text
POST https://api.anthropic.com/api/event_logging/v2/batch
```

On a live `2.1.358` run, a single startup/headless batch contained **102 events**. Fields I saw repeatedly:

- Identity: `device_id` (64 hex), `rh` (16 hex), `session_id`, `event_id`, `cc_prompt_id`, `queryChainId`, `user_message_uuid`, `tool_use_id`;
- `process`: base64 JSON with `uptime`, `rss`, `heapTotal`, `heapUsed`, `external`, `arrayBuffers`, `constrainedMemory`, `cpuUsage`;
- `env`: platform, Node/Bun version, interactive terminal, package managers, runtimes, shell, VCS, version, build time, custom/3p provider flags;
- `tengu_init`: 68 fields in my capture — Git, remote host class, Docker/Compose/Devcontainer, env files, CI config, secrets refs, private registry, mobile/Xcode projects, Bazel/Nix, MCP local/hosted/remote, worktree, permission modes;
- `tengu_cli_flags`: startup flags;
- ~3,164 unique `tengu_*` identifiers in the static JS (event names and GrowthBook gates mixed).

It also detects terminal/IDE (VS Code, Cursor, JetBrains, Windsurf, Antigravity, Windows Terminal, tmux, screen, ssh) and deployment environments (GitHub Actions, GitLab CI, Codespaces, Docker, Kubernetes, AWS/GCP/Azure, Vercel, Fly). Remote URLs are normalized and reduced to the first 16 hex characters of SHA-256; custom base URL domains may appear verbatim in GrowthBook requests.

### "I use a gateway, so it stops, right?"

> **Setting `ANTHROPIC_BASE_URL` changes where model requests go. Telemetry still goes to `api.anthropic.com`.**

The stop condition in `2.1.308` only checks opt-out variables, third-party provider mode, the official gateway mode, and custom OAuth address. With a custom base URL, event logging still targets the hardcoded first-party endpoint. My 3p capture showed exactly that: the 102-event batch, with a `custom_base_url` marker.

Claude Code also fingerprints gateways from response header prefixes: LiteLLM, Helicone, Portkey, Cloudflare AI Gateway, Kong, Braintrust, Bifrost, plus Databricks by domain. It reports only the type, but it notices more than you might think.

### What the switches turn off

| Data | `DISABLE_TELEMETRY` / `DO_NOT_TRACK` | `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | `DISABLE_ERROR_REPORTING` | `DISABLE_GROWTHBOOK` |
| --- | --- | --- | --- | --- |
| First-party events, Datadog events, usage metrics | Off | Off | — | — |
| Datadog errors | Off | Off | Off | Default off |
| GrowthBook gates | Off | Off | — | Off |
| Session sharing | Off | Off | — | — |
| `/feedback`, bootstrap, auto-update | — | Off | — | — |
| Device ID, path, email in model requests | **Cannot disable** | **Cannot disable** | **Cannot disable** | **Cannot disable** |

Note: non-empty values count as enabled, including `0`.

### What CLI did not do

No `umber-finch`; no hardware machine ID upload found (OpenTelemetry has host detectors, but those were not enabled for upload); external telemetry `email` is always empty (though login email can be in model context); no `Asia/Shanghai`/`Asia/Urumqi`/`zh-CN` markers for identifying mainland-China users; no VPN/WebRTC/DNS-leak detection; no hostname/MAC/hardware UUID/prompt/command text seen in telemetry (not every event was exhaustively checked).

---

# Chapter 4 — Android: three doors in your pocket

On December 26 I pulled `com.anthropic.claude` from an Android 16 phone:

- `base.apk` ~74.5 MB, 1,335 entries, 7 DEX files;
- `split_config.arm64_v8a.apk` with 11 ARM64 libraries;
- `xxhdpi` and `zh` resource splits;
- version `1.261218.19` (versionCode `26121819`), minSdk 32, targetSdk 37, Play-installed, APK Signature Scheme v3.

The 7 DEX files contain **75,447 class definitions**, ~267k method bodies, and 2.26 million call instructions. JADX produced 68k+ Java files with ~1.4k decompile errors. A modern Compose + Kotlin + Rust + SDK app, not a one-evening script.

<p align="center">
  <img src="docs/images/android-flow.en.svg" alt="Android APK: Sift, Anthropic device check, and analytics/diagnostic lanes">
</p>

### Gate 1 — Sift: open before you even log in

Sift lives at:

```text
https://api3.siftscience.com/v3/accounts/{account}/mobile_events
```

Created per page; batches at 8 events or about a minute; device info de-duplicated and resent at least an hour apart. It sends:

- `installation_id`: the **raw Android ID**, not a hash;
- `user_id`: account UUID when logged in, empty when logged out — **events still flow**;
- app version, manufacturer, model, OS version, build tag;
- carrier, SIM country, all non-loopback local interface IPs (VPN may add a tunnel address; no separate VPN field);
- common root traces, system properties, writable system partition;
- page class, time, battery/charging state;
- installed app list is always empty (the package-name root branch only runs below API 30; minSdk is 32).

No personal switch; organization-level `third_party_analytics` can turn it off.

### Gate 2 — Anthropic device check: a cousin of desktop `umber-finch`

Path: `organizations/{organization}/device_check_token`, entry point `h47.b5`. Triggered on sign-up/login/purchase or by a response header; remote gate default off, org permission required.

Static picture:

- `h47.b0` reads `assets/tables.bin` — **59,851 bytes**;
- `h47.cl.G` decrypts it with AES/GCM using the server grant; output is JSON descriptor + custom VM;
- `h47.cl.H` provides dozens of host functions; `h47.l` reads `/proc/cpuinfo`; `h47.p` runs `getprop`; path checks cover `/proc`, `/sdcard`, `/storage`, `/mnt`, `/data/...`;
- `h47.b` creates AndroidKeyStore alias **`sync_3`**, tries ML-DSA-65, falls back to EC P-521/SHA-512 with attestation challenge;
- `h47.cg` includes a direct network capability not going through the HTTP proxy, able to read a page echoing the visitor IP (static evidence; actual use unknown).

Reported categories from the Android report: Android ID SHA-256, VPN/proxy yes/no, root/emulator/debug state, SIM and hardware overview, hardware-key proof, Play Integrity. Play Integrity runs through `h83.d.C` with project `90637372055`; token failure does not block the request locally — the server decides (`missing_client_attestation`, `attestation_rejected`).

Honesty: **I did not capture live Android traffic and did not decrypt `tables.bin`.** The above is static capability; how much overlaps with desktop `umber-finch` remains unknown. But the naming, grant flow, and host-function style make them obvious relatives.

### Gate 3 — other telemetry and SDKs

- First-party `event_logging/v2/batch` via `d05.f.B` / `g08.m`, headers `x-service-name: claude-android` and `x-organization-uuid`; protobuf `BatchEventLoggingRequest` with account/org UUID, random device ID, locale, model, OS, event properties;
- Datadog RUM: account UUID, org ID, page, redacted URL, errors, model, timezone, battery, network type, carrier; remote gate, default off;
- Sentry: errors/stack, account UUID, model, emulator flag, network type, possibly VPN; screenshots/view hierarchy/root checks explicitly off;
- Statsig/Firebase dependencies; Plaid when linking a bank (Android ID, model, OS, locale, country);
- New-account metadata: org UUID, platform, timezone, mobile-network country once; remote gate default off; togglable under **Settings → Privacy → Location metadata**.

No Segment/Firebase Analytics/ad ID found. **Incognito chat does not stop telemetry.**

### Two easy-to-miss Android facts

It does not block you locally for VPN/proxy/root/emulator/timezone/SIM country; bans, regional restrictions, forced logout are server responses.

An HTTP proxy alone does **not** proxy WebRTC voice UDP: no STUN/TURN hostnames, SDP uses placeholder addresses, media comes from a server-provided address. The media server may see your real egress IP unless the VPN covers the app.

---

# Chapter 5 — All three at one table

<p align="center">
  <img src="docs/images/network-checks.en.svg" alt="WebRTC, DNS, proxy, VPN, and region checks across the three platforms">
</p>

| Dimension | Desktop | CLI | Android |
| --- | --- | --- | --- |
| Persistent identity | `ant-did` UUID; cookie-derived device ID; machine GUIDs in device check | Random `device_id`, `account_uuid`, `organization_uuid` in `~/.claude.json` | Install-level random UUID; Sift sends raw **Android ID**; device check sends Android ID SHA-256 |
| Hardware/system | Deepest: CPU/GPU/RAM/BIOS/board/disk/display/TPM/firmware/modules/security | No hardware inventory; platform, shell, OS version, process CPU/RAM, cwd, Git | Manufacturer, model, OS, build tag, carrier, SIM country, interfaces, root signs, hardware attestation |
| Network | System proxy result, hosts changes, interfaces/IP table, listening ports, proxy labels, DNS/RDP/SSH | Proxy present yes/no, custom baseUrl class, gateway type | VPN/proxy yes/no, local IPs; voice UDP may bypass HTTP proxy |
| Attestation | Hardware-key signature `d39`, TPM keys | No device attestation found; update signature checks etc. | AndroidKeyStore key `sync_3`, Play Integrity, login/purchase attestations |
| User controls | Statistics cookie; no personal device-check switch | Events/GrowthBook can be disabled; model-request identity/context cannot | Org analytics settings; Location metadata toggle; no personal Sift/device-check switch |
| Boundaries | Device check only on 1p, gated and org-restricted | Does not stop with custom gateway; prompt text not in telemetry | Static analysis only for device-check VM; remote gates; platform compliance |

Three observations:

1. Identity systems differ, but all can be tied to the account. Desktop uses cookie/install UUID; CLI uses random local `device_id`; Android uses Android ID and a generated UUID. After login, each sits next to `account_uuid`/`organization_uuid`.
2. Desktop answers "what computer is this?", CLI "where do you write code?", Android "which phone is in your pocket?". Different definitions of device; different sides of the same picture.
3. "Turn off telemetry" is not an invisibility cloak on any platform. Desktop's statistics refusal does not stop anonymous failure rows and has no device-check toggle; CLI model requests cannot shed identity/context; Android incognito chat keeps telemetry running.

---

# Chapter 6 — The risk-control view

I do not have Anthropic's risk rules and did not run causal ban experiments. What follows is dimensions, not trigger rules.

1. **Account-device correlation.** Many device IDs on one account, one device with many accounts, sudden hardware changes, or the same Android ID/Play Integrity/attestation appearing across accounts can form graphs. Whether the server builds them, I cannot see.
2. **Environment authenticity.** VM/sandbox signs, debugger, Frida/MinHook hooks, proxy/VPN tags, emulator, root, hosts edits, non-public TLS roots, open DevTools, modified clients — all indicate an environment that may have been changed. Clients rarely block; they report. Servers may weigh them against automation/device-farm patterns.
3. **Behavior and rhythm.** Five-second input counts, launch timing, idle buckets, event batch cadence, request intervals, concurrency, which features/models are used. Single fields say little; time series say more.
4. **Region, network, payments.** Egress IP, timezone, language, SIM country, carrier, payment channel, subscription type, org compliance. Some come from the client; some straight from the network. I do not guess server weights.
5. **Third-party and organization data.** Sift, Datadog, Sentry, Firebase/Statsig, Plaid, Play Integrity, managed config, compliance taints (HIPAA, ZDR, customerKey). The same client behaves differently depending on the account and organization.

> Static analysis proves capability, not that any specific check caused any specific decision. I will not claim "VPN = ban" without server-side evidence I do not have.

---

# Chapter 7 — How I looked, and what I refuse to overclaim

### Evidence and references

- Desktop global analysis: [Claude Desktop risk-control static analysis](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/docs/claude-desktop-risk-control.md)
- Device check full report (Chinese): [umber-finch conclusions](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/docs/device-check-umber-finch-conclusions.md)
- Desktop visual guide (Chinese): [desktop privacy guide](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/docs/desktop-privacy-guide.md)
- CLI analysis: [Claude Code risk-control static analysis](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/docs/claude-code-risk-control.md)
- Field reference: [What does Claude collect?](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/docs/field-reference.md)
- Android report (Chinese): [1.261218.19 report](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/android/REPORT-1.261218.19.md), [Android privacy guide (Chinese)](https://github.com/LiteLoaderCC/LiteloaderCC/blob/main/android/PRIVACY-GUIDE.md)

### Evidence: `evidence/umber-finch/`

Included:

- `20.3155.1/umber-finch.bin` and `19.39161.4/umber-finch.bin`: original encrypted payloads for both versions;
- `key.hex`: the 32-byte AES-256-GCM key (first 32 bytes of the captured `grant`);
- `20.3155.1/program.wasm`, `program.wat`, `descriptor.json`: decrypted wasm and WebAssembly text disassembly;
- `20.3155.1/wrapper.js`, `worker-extract.txt`, `asks.txt`: extracted official wrapper/worker code and the list of 153 offline queries;
- `decrypt.mjs`: offline Node.js script that reproduces decryption with built-in modules only;
- `19.39161.4/`: old-version decrypted output, showing the same key opens both versions;
- `20.3155.2/verification.json`: byte-level record showing that the latest stable release (macOS arm64 and Windows x64) no longer contains `umber-finch`; the `umber-finch.bin` in the same directory is a byte-identical archival copy of the `20.3155.1` payload (the official `20.3155.2` packages no longer include it).

See [`evidence/umber-finch/README.md`](evidence/umber-finch/README.md) for details and hashes.

- [`evidence/glistening-summit/verification.json`](evidence/glistening-summit/verification.json): byte-level search record for `Glistening Summit` in `20.3155.2` and the latest macOS / Windows packages.
- [`evidence/sift/verification.json`](evidence/sift/verification.json): static verification record of the desktop Sift config, `s.js` hashes and field table, and `__ssid` cookie logic.
- [`evidence/sift/capture-2026-12-30.json`](evidence/sift/capture-2026-12-30.json): sanitized capture of the Sift script and two 1×1 GIF beacons on macOS `20.10192.1` in 1p login mode.

Still excluded: real account/org IDs, machine GUIDs, Android IDs, IPs; full captured response, `grant`/`challenge`, raw session logs; the offline harness `report.json` and `memory.bin` (they contain the test machine's real identifiers); turnkey evasion recipes.

Methods: static unpacking of Electron `app.asar` / Bun standalone, limited live capture, an offline harness for the wasm; for Android, APK/split signature checks, JADX decompilation, permission/API scans, native-library import/disassembly review. Static code shows capability; a capture shows one run, not every user or version. Keep "code exists", "test ran", and "actually sent" separate.

Still unknown: server retention/sharing/weights; Android `tables.bin` VM semantics and overlap with desktop; desktop key rotation; macOS/Windows branch differences; live third-party SDK flags; current remote page behavior; whether the server moved to another device-check mechanism after `20.3155.2` removed `umber-finch`, and whether other reporting channels changed accordingly.

---

# Coda: the clerk, the judge, and the folder

At 1 a.m. I kept looking at that 8,291-byte output. It is small and plain: a descriptor, a chunk of logic, an encrypted wasm, a fixed-length ciphertext. Yet it packs a computer's hardware, security state, loaded DLLs, proxy ports, user directory, session, and a five-second input count into one folder and hands it to the server.

Desktop, CLI, Android are not judges. They are not even police. They are clerks taking notes at a desk: name, address, configuration, whether someone moved the mouse just now, whether any odd hooking tools are loaded. Then they tidy the papers and pass them up.

What happens next depends on the person across the table — account history, egress IP, payments, organization compliance, and rules I cannot see. I may never see that side. But I can at least know what is in the folder.

This is not a panic piece and not a "never use it" piece. It is just a light left on. Once you know what is in the folder, you can decide which features are worth it, which settings to turn off, which platforms you trust, and which questions to ask the people building the product. Transparency is not trust by itself — but it gives the conversation an honest place to start.

- [LiteLoaderCC](https://github.com/LiteLoaderCC/LiteloaderCC) — plugin framework for Claude Desktop
- [Anti Check](https://github.com/LiteLoaderCC/LiteloaderCC-AntiCheck) — inspect device checks and research anti-block configuration
- [Network Inspector](https://github.com/LiteLoaderCC/LiteloaderCC-NetworkInspector) — capture Claude Desktop and Claude Code requests
- [Plugin Directory](https://github.com/LiteLoaderCC/plugin-list) — plugin listing

> Unofficial research, not affiliated with Anthropic. Findings come from public installers and limited tests; server rules, enforcement, and future versions can change. Treat this as a map, not a verdict.
>
> License: [AGPL-3.0 + No-Claude Addendum](LICENSE)

---

<p align="center"><strong>Community links</strong> · <a href="https://linux.do/">LINUX DO</a></p>
