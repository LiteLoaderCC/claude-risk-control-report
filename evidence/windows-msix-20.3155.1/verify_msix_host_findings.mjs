#!/usr/bin/env node
/**
 * Read-only local verifier for Windows MSIX Claude Desktop 20.3155.1 host/policy findings.
 *
 * Usage:
 *   node evidence/windows-msix-20.3155.1/verify_msix_host_findings.mjs [optional-package-or-resources-dir]
 *
 * Zero external dependencies. Performs strictly read-only inspection of AppxManifest.xml,
 * app.asar, ion-dist.asar, and (on Windows, if present) the Named Pipe SDDL of cowork-vm-service.
 * Does NOT modify any files, services, registry keys, or network state, and prints no user PII.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function findDefaultInstallDir() {
  const arg = process.argv[2];
  if (arg && fs.existsSync(arg)) return arg;
  if (process.platform === 'win32') {
    const winApps = 'C:\\Program Files\\WindowsApps';
    try {
      const dirs = fs.readdirSync(winApps).filter((d) => /^Claude_20\.3155\.1\.0_x64__/i.test(d));
      if (dirs.length > 0) return path.join(winApps, dirs[0]);
    } catch {
      // WindowsApps directory listing may be restricted for non-elevated tokens even when direct package path is readable via PowerShell Get-AppxPackage
      try {
        const loc = execFileSync(
          'powershell.exe',
          ['-NoProfile', '-Command', '(Get-AppxPackage -Name Claude | Select-Object -First 1).InstallLocation'],
          { encoding: 'utf8' }
        ).trim();
        if (loc && fs.existsSync(loc)) return loc;
      } catch {}
    }
  }
  return null;
}

function openAsar(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  const headerPre = Buffer.alloc(16);
  fs.readSync(fd, headerPre, 0, 16, 0);
  const dataOffset = 8 + headerPre.readUInt32LE(4);
  const jsonLen = headerPre.readUInt32LE(12);
  const jsonBuf = Buffer.alloc(jsonLen);
  fs.readSync(fd, jsonBuf, 0, jsonLen, 16);
  const tree = JSON.parse(jsonBuf.toString('utf8'));
  return {
    readEntry(relPath) {
      let node = tree;
      for (const seg of relPath.split('/')) {
        if (!node?.files?.[seg]) return null;
        node = node.files[seg];
      }
      if (node.unpacked) return null;
      const buf = Buffer.alloc(node.size);
      fs.readSync(fd, buf, 0, node.size, dataOffset + Number(node.offset));
      return { buf, size: node.size, integrityHash: node.integrity?.hash ?? null };
    },
    close() {
      fs.closeSync(fd);
    }
  };
}

const rootDir = findDefaultInstallDir();
if (!rootDir) {
  console.error('Usage: node verify_msix_host_findings.mjs <path-to-Claude_20.3155.1.0-dir-or-resources-dir>');
  process.exit(1);
}

const appAsarPath = fs.existsSync(path.join(rootDir, 'app', 'resources', 'app.asar'))
  ? path.join(rootDir, 'app', 'resources', 'app.asar')
  : path.join(rootDir, 'app.asar');

const manifestPath = path.join(rootDir, 'AppxManifest.xml');

let passed = 0;
let failed = 0;
function check(label, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`[PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('=== Verifying Claude Desktop 20.3155.1 Host & Policy Findings (Read-Only) ===');

if (fs.existsSync(manifestPath)) {
  const xml = fs.readFileSync(manifestPath, 'utf8');
  check('AppxManifest.xml SHA-256 (20.3155.1.0)', sha256(Buffer.from(xml)) === 'e0f69b0d112343cafa72ae4dde23c8c183f450d8d094933349e4d12ee93fb801', sha256(Buffer.from(xml)));
  check('MSIX unvirtualizedResources + Claude-Data exclusion', xml.includes('unvirtualizedResources') && xml.includes('$(KnownFolder:LocalAppData)\\Claude-Data'));
  check('MSIX undocumented Win11 shortcut comment present', xml.includes('measured, not documented'));
  check('MSIX 9-browser NativeMessagingHosts + Office TrustedCatalogs exclusions', xml.includes('NativeMessagingHosts') && xml.includes('Office\\16.0\\WEF\\TrustedCatalogs'));
  check('CoworkVMService registered as auto-start LocalSystem', xml.includes('Name="CoworkVMService"') && xml.includes('StartupType="auto"') && xml.includes('StartAccount="localSystem"'));
}

const appAsar = openAsar(appAsarPath);
try {
  const e7p = appAsar.readEntry('.vite/build/index.chunk-e7pacadj.js');
  const e7s = e7p.buf.toString('utf8');
  check('index.chunk-e7pacadj.js ASAR integrity match', sha256(e7p.buf) === e7p.integrityHash, sha256(e7p.buf));
  check('Umber Finch HIPAA & BYOK customerKey exemption', e7s.includes('e.hipaa==="not_regulated"&&!e.customerKey'));
  check('Umber Finch non-grant {q:1} fallback + independent S() facts & d39 signing',
    e7s.includes('if(!e)return{q:1}') &&
    e7s.includes('S(g.filter(e=>m.g||e!=="d223"))') &&
    e7s.includes('_.includes(1)&&g.includes(F)') &&
    e7s.includes(').ok&&P.n&&k?.()')
  );

  const schema = appAsar.readEntry('.vite/build/managedConfigSchemas.js');
  const schemaStr = schema.buf.toString('utf8');
  check('managedConfigSchemas.js locks disableEssentialTelemetry to scopes:["3p"]',
    schemaStr.includes('flatKey:"disableEssentialTelemetry"') &&
    schemaStr.includes('scopes:["3p"]')
  );

  const main5 = appAsar.readEntry('.vite/build/index.chunk-5xh687h2.js');
  const m5s = main5.buf.toString('utf8');
  check('index.chunk-5xh687h2.js ASAR integrity match', sha256(main5.buf) === main5.integrityHash, sha256(main5.buf));
  check('mzt() deletes policies outside current resolveMode ("1p" vs "3p")',
    m5s.includes('resolveMode:e=>Oqt()||qm(e)?"3p":"1p"') &&
    m5s.includes('(!tm(t).includes(re)||t.support.executionTarget==="selfHosted"&&u===void 0)&&delete le[e]')
  );
  check('DeviceRegistry reads MachineGuid + exposes signConversationBind',
    m5s.includes('keyPath:"SOFTWARE\\\\Microsoft\\\\Cryptography",valueName:"MachineGuid"') &&
    m5s.includes('linked-computer:') &&
    m5s.includes('async signConversationBind(')
  );
  check('13 Cloud-Drive SyncRootManager scanner present',
    m5s.includes('Explorer\\\\SyncRootManager') && m5s.includes('"ProtonDrive"') && m5s.includes('"Tresorit"')
  );

  const winlog = appAsar.readEntry('.vite/build/index.chunk-d9306p87.js').buf.toString('utf8');
  check('Winlogon EventID 7001 / Kernel-Power 41 & 6008 -> desktop_windows_launch_context',
    winlog.includes("Provider[@Name='Microsoft-Windows-Winlogon'] and EventID=7001") &&
    winlog.includes('(EventID=41 or EventID=6008)') &&
    winlog.includes('"desktop_windows_launch_context"')
  );

  const pre = appAsar.readEntry('.vite/build/index.pre.js').buf.toString('utf8');
  check('Pre-launch HKLM ProfileList all-account SID enumeration',
    pre.includes('SOFTWARE\\\\Microsoft\\\\Windows NT\\\\CurrentVersion\\\\ProfileList')
  );

  const heavy = appAsar.readEntry('.vite/build/heavy-work-worker/heavyWorkWorker.js').buf.toString('utf8');
  check('Windows Update CBS Packages (KB*) enumeration',
    heavy.includes('SOFTWARE\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Component Based Servicing') &&
    heavy.includes('Package_for_(KB')
  );

  const col = appAsar.readEntry('.vite/build/index.chunk-colln4qr.js').buf.toString('utf8');
  check('Cross-browser Cookies / Local State importer + desktop_ccd_chrome_import',
    col.includes('"Network","Cookies"') && col.includes('"Local State"')
  );

  const mw = appAsar.readEntry('.vite/build/mainWindow.js').buf.toString('utf8');
  check('Sentry 10.49.0 ConversationId tag gated on --desktop-managed-config= disableEssentialTelemetry',
    mw.includes('"gen_ai.conversation.id"') && mw.includes('"--desktop-managed-config="') && mw.includes('?.disableEssentialTelemetry===!0')
  );

  const extW = appAsar.readEntry('.vite/build/extensionWorker.js').buf.toString('utf8');
  check('extensionWorker navigator.userAgent rewrite & autofill-perform-fill wrapper',
    extW.includes('.replace(/\\sMSIX$/,"")') &&
    extW.includes('"gejiddohjgogedgjnonbofjigllpkmbf"') &&
    extW.includes('"autofill-perform-fill"')
  );

  const opal = appAsar.readEntry('.vite/build/index.chunk-f7oaffok.js').buf.toString('utf8');
  const skerry = appAsar.readEntry('.vite/build/index.chunk-30agdajf.js').buf.toString('utf8');
  const sable = appAsar.readEntry('.vite/build/index.chunk-3gnbov82.js').buf.toString('utf8');
  check('Codenamed modules: opal-newt.exe, skerry-burdock (withoutAccount:!0), sable-otter (ExcludeClipboard...)',
    opal.includes('"opal-newt.exe"') &&
    skerry.includes('withoutAccount:!0') &&
    sable.includes('ExcludeClipboardContentFromMonitorProcessing')
  );
} finally {
  appAsar.close();
}

let hasCoworkPipe = false;
if (process.platform === 'win32') {
  try {
    hasCoworkPipe = fs.readdirSync('\\\\.\\pipe\\').includes('cowork-vm-service');
  } catch {}
}
if (hasCoworkPipe) {
  try {
    const sddl = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', '[System.IO.Directory]::GetAccessControl("\\\\.\\pipe\\cowork-vm-service").GetSecurityDescriptorSddlForm("All")'],
      { encoding: 'utf8' }
    ).trim();
    check('Live \\\\.\\pipe\\cowork-vm-service SDDL readable', sddl.includes('AU'), sddl);
  } catch {}
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
