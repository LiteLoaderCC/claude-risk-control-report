#!/usr/bin/env node
// Reproducible offline decryptor for the umber-finch candidate-block container.
// No network, no native addon, no account data. Uses only the 32-byte key in key.hex.
//
// Usage:
//   node decrypt.mjs
//   node decrypt.mjs --input 19.39161.4/umber-finch.bin
//   node decrypt.mjs --input 20.3155.1/umber-finch.bin --out /tmp/umber-finch-out
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}
const input = path.resolve(here, arg('--input', '20.3155.1/umber-finch.bin'));
const outDir = arg('--out', '');
const key = Buffer.from(fs.readFileSync(path.join(here, 'key.hex'), 'utf8').trim(), 'hex');
if (key.length !== 32) throw new Error('key.hex must contain 32 bytes');

const data = fs.readFileSync(input);
const results = [];
let offset = 0;
let index = 0;
while (offset + 4 <= data.length) {
  const length = data.readUInt32BE(offset);
  if (length < 28 || offset + 4 + length > data.length) break;
  const block = data.subarray(offset + 4, offset + 4 + length);
  offset += 4 + length;
  index++;
  try {
    const nonce = block.subarray(0, 12);
    const tag = block.subarray(block.length - 16);
    const ciphertext = block.subarray(12, block.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (plain.length < 4) continue;
    const descriptorLength = plain.readUInt32BE(0);
    if (descriptorLength + 4 > plain.length) continue;
    const descriptorBytes = plain.subarray(4, 4 + descriptorLength);
    const wasm = plain.subarray(4 + descriptorLength);
    const descriptor = JSON.parse(descriptorBytes.toString('utf8'));
    const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
    const item = {
      input: path.relative(here, input),
      containerBytes: data.length,
      blockIndexOneBased: index,
      blockIndexZeroBased: index - 1,
      headerOffset: offset - length - 4,
      lengthPrefix: length,
      plaintextBytes: plain.length,
      descriptorBytes: descriptorBytes.length,
      wasmBytes: wasm.length,
      descriptorSha256: sha256(descriptorBytes),
      wasmSha256: sha256(wasm),
      wasmMagicOk: wasm.subarray(0, 4).equals(Buffer.from([0x00, 0x61, 0x73, 0x6d])),
      descriptorKind: descriptor.kind,
    };
    results.push({ item, plain, descriptorBytes, wasm });
  } catch {
    // Not this candidate block.
  }
}
if (results.length !== 1) {
  throw new Error(`expected exactly 1 authenticated block, got ${results.length}`);
}
const { item, plain, descriptorBytes, wasm } = results[0];
if (outDir) {
  const dir = path.resolve(outDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'container.plain.bin'), plain);
  fs.writeFileSync(path.join(dir, 'descriptor.json'), descriptorBytes);
  fs.writeFileSync(path.join(dir, 'program.wasm'), wasm);
}
console.log(JSON.stringify(item, null, 2));
