#!/usr/bin/env node
// Reproducible, offline verifier for the umber-finch report-sealing KDF and trailing MAC.
// Scope: cryptography only. It contains no bypass, spoofing or detection-evasion logic.
// Uses only Node.js built-ins (node:crypto, node:fs). Node.js 18+.
//
// What it implements (Claude Desktop 20.3155.1, Windows, P-256 grant path):
//   K1     = HMAC-SHA256(key = "ds4-seal", msg = sec)
//   K2     = HMAC-SHA256(key = K1, msg = "ds4-root" || modeByte || P || Q || 0x01)
//   padKey = HMAC-SHA256(key = K2, msg = "pad")
//   macKey = HMAC-SHA256(key = K2, msg = "mac")
//   tail16 = HMAC-SHA256(key = macKey, msg = iv || ciphertext)[0:16]
//   blob   = 0x04 0x01 || P(65) || iv(16) || ciphertext(8192) || tail16(16)   // 8291 bytes
//
// Where the inputs come from in a capture:
//   sec      P-256 ECDH shared secret (32 bytes) returned by the host "agree" step
//   modeByte grant[32] (the 33rd byte of the decoded grant; 0x01 in the observed capture)
//   Q        grant[33:98] (65-byte uncompressed server public key)
//   P        blob[2:67] (65-byte uncompressed client ephemeral public key)
//   iv       blob[67:83]
//   ciphertext blob[83:8275]
//   tail16   blob[8275:8291]
//
// Usage:
//   node verify_kdf_and_mac.mjs
//       Run the built-in synthetic self-test and exit 0.
//   node verify_kdf_and_mac.mjs --json
//       Same, machine-readable JSON output.
//   node verify_kdf_and_mac.mjs --sec <64hex> --mode 0x01 --pubP <130hex> --pubQ <130hex> \
//        --iv <32hex> --ciphertext <hex> [--expect-tail16 <32hex>]
//       Recompute K1 / K2 / padKey / macKey / tail16 for your own inputs.
//       --mode accepts 0x01, 01 / 0a / ff (hex byte) or a 3-digit decimal 0-255 value.
//       For long inputs use --ciphertext-file <path> (raw bytes, or hex text with whitespace).
//
// All built-in test vectors are synthetic. No captured grant, challenge, key or host value
// is included in this file.
import crypto from 'node:crypto';
import fs from 'node:fs';

const VERSION_PREFIX = Buffer.from([0x04, 0x01]);
const REPORT_BYTES = 8192;
const IV_BYTES = 16;
const TAIL_BYTES = 16;
const BLOB_BYTES = 2 + 65 + IV_BYTES + REPORT_BYTES + TAIL_BYTES; // 8291

const utf8 = (s) => Buffer.from(s, 'utf8');

function hmacSha256(key, ...chunks) {
  const h = crypto.createHmac('sha256', key);
  for (const chunk of chunks) h.update(chunk);
  return h.digest();
}

function deriveKeys({ sec, modeByte, pubP, pubQ }) {
  if (!Buffer.isBuffer(sec) || sec.length !== 32) throw new Error('sec must be 32 bytes');
  if (!Buffer.isBuffer(pubP) || pubP.length !== 65 || pubP[0] !== 0x04) {
    throw new Error('pubP must be a 65-byte uncompressed P-256 public key (0x04 prefix)');
  }
  if (!Buffer.isBuffer(pubQ) || pubQ.length !== 65 || pubQ[0] !== 0x04) {
    throw new Error('pubQ must be a 65-byte uncompressed P-256 public key (0x04 prefix)');
  }
  const mode = Buffer.isBuffer(modeByte) ? modeByte : Buffer.from([modeByte & 0xff]);
  if (mode.length !== 1) throw new Error('modeByte must be 1 byte');

  // (1) HKDF-Extract-like first pass: the label is the HMAC key, sec is the message.
  const K1 = hmacSha256(utf8('ds4-seal'), sec);

  // (2) HKDF-Expand-like first block: "ds4-root" || mode || P || Q || counter(1).
  const info = Buffer.concat([utf8('ds4-root'), mode, pubP, pubQ, Buffer.from([0x01])]);
  const K2 = hmacSha256(K1, info);

  // (3) Purpose-specific sub-keys.
  const padKey = hmacSha256(K2, utf8('pad'));
  const macKey = hmacSha256(K2, utf8('mac'));
  return { K1, K2, padKey, macKey };
}

function computeTail16(macKey, iv, ciphertext) {
  if (!Buffer.isBuffer(iv) || iv.length !== IV_BYTES) throw new Error('iv must be 16 bytes');
  return hmacSha256(macKey, iv, ciphertext).subarray(0, TAIL_BYTES);
}

function sealReport(padKey, macKey, iv, plaintext) {
  const cipher = crypto.createCipheriv('aes-256-ctr', padKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { ciphertext, tail16: computeTail16(macKey, iv, ciphertext) };
}

function openReport(padKey, macKey, iv, ciphertext, tail16) {
  const expected = computeTail16(macKey, iv, ciphertext);
  if (!Buffer.isBuffer(tail16) || tail16.length !== TAIL_BYTES) throw new Error('tail16 must be 16 bytes');
  if (!crypto.timingSafeEqual(expected, tail16)) throw new Error('tail16 mismatch');
  const decipher = crypto.createDecipheriv('aes-256-ctr', padKey, iv);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

// ---------------------------------------------------------------------------
// Built-in synthetic test vector (deterministic, no captured data).
// Two fixed P-256 private scalars stand in for the client and server key pairs.
// ---------------------------------------------------------------------------
function buildSyntheticVector() {
  const client = crypto.createECDH('prime256v1');
  client.setPrivateKey(Buffer.from('11'.repeat(32), 'hex'));
  const server = crypto.createECDH('prime256v1');
  server.setPrivateKey(Buffer.from('22'.repeat(32), 'hex'));

  const pubP = client.getPublicKey(); // 65 bytes, 0x04 || X || Y
  const pubQ = server.getPublicKey();
  const sec = client.computeSecret(pubQ);
  if (!sec.equals(server.computeSecret(pubP))) throw new Error('ECDH self-check failed');

  const iv = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
  const modeByte = 0x01;

  // A synthetic 8192-byte report slot: short JSON followed by space padding.
  const sample = Buffer.from(JSON.stringify({ c: 'synthetic-vector', v: { '00000000': 'synthetic' }, e: [] }), 'utf8');
  if (sample.length > REPORT_BYTES) throw new Error('synthetic sample too long');
  const plaintext = Buffer.alloc(REPORT_BYTES, 0x20);
  sample.copy(plaintext);

  const keys = deriveKeys({ sec, modeByte, pubP, pubQ });
  const { ciphertext, tail16 } = sealReport(keys.padKey, keys.macKey, iv, plaintext);
  const blob = Buffer.concat([VERSION_PREFIX, pubP, iv, ciphertext, tail16]);

  // Self-checks: tail MAC, full decrypt round-trip, blob offsets and length.
  if (blob.length !== BLOB_BYTES) throw new Error(`unexpected blob length ${blob.length}`);
  if (!blob.subarray(2, 67).equals(pubP)) throw new Error('P offset check failed');
  if (!blob.subarray(67, 83).equals(iv)) throw new Error('iv offset check failed');
  if (!blob.subarray(83, 8275).equals(ciphertext)) throw new Error('ciphertext offset check failed');
  if (!blob.subarray(8275, 8291).equals(tail16)) throw new Error('tail16 offset check failed');
  const opened = openReport(keys.padKey, keys.macKey, iv, ciphertext, tail16);
  if (!opened.equals(plaintext)) throw new Error('AES-256-CTR round-trip failed');
  const again = deriveKeys({ sec: Buffer.from(sec), modeByte, pubP, pubQ });
  for (const name of ['K1', 'K2', 'padKey', 'macKey']) {
    if (!again[name].equals(keys[name])) throw new Error(`${name} is not deterministic`);
  }

  return { modeByte, sec, pubP, pubQ, iv, plaintext, ciphertext, tail16, blob, keys };
}

function hex(buf) {
  return Buffer.from(buf).toString('hex');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function vectorSummary(v, source) {
  return {
    source,
    inputs: {
      sec: hex(v.sec),
      modeByte: '0x' + v.modeByte.toString(16).padStart(2, '0'),
      pubP: hex(v.pubP),
      pubQ: hex(v.pubQ),
      iv: hex(v.iv),
      ciphertextBytes: v.ciphertext.length,
      ciphertextSha256: sha256(v.ciphertext),
      ...(v.plaintext ? { plaintextBytes: v.plaintext.length, plaintextSha256: sha256(v.plaintext) } : {}),
    },
    keys: {
      K1: hex(v.keys.K1),
      K2: hex(v.keys.K2),
      padKey: hex(v.keys.padKey),
      macKey: hex(v.keys.macKey),
    },
    tail16: hex(v.tail16),
    ...(v.blob
      ? {
          blob: {
            bytes: v.blob.length,
            prefix: hex(v.blob.subarray(0, 2)),
            layout: {
              version: '[0:2]',
              clientEphemeralPublicKeyP: '[2:67]',
              iv: '[67:83]',
              ciphertext: '[83:8275]',
              tail16: '[8275:8291]',
            },
          },
        }
      : {}),
    checks: source.startsWith('built-in') ? { syntheticSelfTest: 'OK' } : {},
  };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
function arg(name) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : undefined;
}
function has(name) {
  return args.includes(name);
}
function parseHexBuf(name, value, expectedBytes) {
  if (!/^[0-9a-fA-F]+$/.test(value) || value.length % 2 !== 0) {
    throw new Error(`${name} must be an even-length hex string`);
  }
  const buf = Buffer.from(value, 'hex');
  if (expectedBytes !== undefined && buf.length !== expectedBytes) {
    throw new Error(`${name} must be ${expectedBytes} bytes, got ${buf.length}`);
  }
  return buf;
}
function parseMode(value) {
  let n;
  if (/^0x[0-9a-fA-F]{1,2}$/.test(value)) n = parseInt(value.slice(2), 16);
  else if (/^[0-9a-fA-F]{1,2}$/.test(value)) n = parseInt(value, 16);
  else if (/^\d{1,3}$/.test(value)) n = parseInt(value, 10);
  else throw new Error('--mode must be a one-byte hex value (0x01 / 01 / ff) or a 3-digit decimal 0-255');
  if (!Number.isInteger(n) || n < 0 || n > 255) throw new Error('--mode out of range');
  return n;
}
function readCiphertextFromFile(file) {
  const raw = fs.readFileSync(file);
  const text = raw.toString('utf8').trim();
  if (text.length > 0 && text.length % 2 === 0 && /^[0-9a-fA-F\s]+$/.test(text)) {
    return Buffer.from(text.replace(/\s+/g, ''), 'hex');
  }
  return raw;
}

function printHuman(summary) {
  const { inputs, keys } = summary;
  console.log(`source: ${summary.source}`);
  console.log(`sec:      ${inputs.sec}`);
  console.log(`mode:     ${inputs.modeByte}`);
  console.log(`pubP:     ${inputs.pubP}`);
  console.log(`pubQ:     ${inputs.pubQ}`);
  console.log(`iv:       ${inputs.iv}`);
  console.log(`ciphertext: ${inputs.ciphertextBytes} bytes  sha256=${inputs.ciphertextSha256}`);
  if (inputs.plaintextBytes !== undefined) {
    console.log(`plaintext:  ${inputs.plaintextBytes} bytes  sha256=${inputs.plaintextSha256}`);
  }
  console.log('');
  console.log(`K1:     ${keys.K1}`);
  console.log(`K2:     ${keys.K2}`);
  console.log(`padKey: ${keys.padKey}`);
  console.log(`macKey: ${keys.macKey}`);
  console.log(`tail16: ${summary.tail16}`);
  if (summary.blob) {
    console.log('');
    console.log(`blob: ${summary.blob.bytes} bytes (prefix ${summary.blob.prefix}) ${JSON.stringify(summary.blob.layout)}`);
  }
  console.log('');
  console.log(`checks: ${JSON.stringify(summary.checks)}`);
}

function main() {
  const cliMode = ['--sec', '--mode', '--pubP', '--pubQ', '--iv', '--ciphertext', '--ciphertext-file'].some(has);
  if (!cliMode) {
    const v = buildSyntheticVector();
    const summary = vectorSummary(v, 'built-in synthetic vector (no captured data)');
    if (has('--json')) console.log(JSON.stringify(summary, null, 2));
    else {
      printHuman(summary);
      console.log('self-test: OK (KDF, AES-256-CTR round-trip, tail16, 8291-byte blob layout)');
    }
    return;
  }

  const required = ['--sec', '--mode', '--pubP', '--pubQ', '--iv'];
  for (const name of required) {
    if (!arg(name)) throw new Error(`missing ${name}`);
  }
  if (!arg('--ciphertext') && !arg('--ciphertext-file')) {
    throw new Error('missing --ciphertext <hex> or --ciphertext-file <path>');
  }
  const sec = parseHexBuf('--sec', arg('--sec'), 32);
  const modeByte = parseMode(arg('--mode'));
  const pubP = parseHexBuf('--pubP', arg('--pubP'), 65);
  const pubQ = parseHexBuf('--pubQ', arg('--pubQ'), 65);
  const iv = parseHexBuf('--iv', arg('--iv'), IV_BYTES);
  const ciphertext = arg('--ciphertext-file')
    ? readCiphertextFromFile(arg('--ciphertext-file'))
    : parseHexBuf('--ciphertext', arg('--ciphertext'));
  if (ciphertext.length === 0) throw new Error('ciphertext must not be empty');

  const keys = deriveKeys({ sec, modeByte, pubP, pubQ });
  const tail16 = computeTail16(keys.macKey, iv, ciphertext);
  const v = { sec, modeByte, pubP, pubQ, iv, ciphertext, tail16, keys };
  const summary = vectorSummary(v, 'cli inputs');

  const expected = arg('--expect-tail16');
  if (expected) {
    const want = parseHexBuf('--expect-tail16', expected, TAIL_BYTES);
    if (!crypto.timingSafeEqual(want, tail16)) throw new Error(`computed tail16 ${hex(tail16)} != expected ${hex(want)}`);
    summary.checks.expectTail16 = 'MATCH';
  } else {
    summary.checks.expectTail16 = 'not provided';
  }

  if (has('--json')) console.log(JSON.stringify(summary, null, 2));
  else printHuman(summary);
}

try {
  main();
} catch (err) {
  console.error(`error: ${err && err.message ? err.message : String(err)}`);
  process.exitCode = 1;
}