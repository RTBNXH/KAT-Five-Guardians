// Build the KAT one-click node starter package (separate from wallet):
// regenerates node-starter/manifest.json + SHA256SUMS.txt and a
// deterministic dist/kat-node-starter.zip (+ dist/release-manifest.json
// with the zip hash). No binary is included; regtest only.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = join(ROOT, 'node-starter');
const VERSION = '0.1.0';
const GENERATED = new Set(['manifest.json', 'SHA256SUMS.txt']);

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (relative(PKG, p) === 'dist') continue;
      out.push(...walk(p));
    } else out.push(p);
  }
  return out;
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// CRC32 for the stored (uncompressed) deterministic zip.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  // entries: [{name, data, exec}] sorted; fixed DOS date 2026-12-14.
  const chunks = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x5c2e, 12); // 2026-12-14
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18); local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, name, e.data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(0x031e, 4); // unix creator
    cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(0, 10); cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x5c2e, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(e.data.length, 20); cen.writeUInt32LE(e.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(((e.exec ? 0o100755 : 0o100644) << 16) >>> 0, 38);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + e.data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

const files = walk(PKG)
  .map((p) => relative(PKG, p).split('\\').join('/'))
  .filter((f) => !GENERATED.has(f))
  .sort();
const fileMeta = files.map((f) => {
  const data = readFileSync(join(PKG, f));
  return { path: f, bytes: data.length, sha256: sha256(data),
    exec: /\.(sh|command)$/.test(f) };
});
const manifest = {
  name: 'kat-node-starter', version: VERSION,
  description: 'KAT one-click regtest node starter (separate from the wallet). No binary included.',
  network: 'regtest', mainnet: 'NO-GO', binaryIncluded: false,
  binaryNote: 'Proven katd is AuxPoW-era; regtest/testnet label only under the 2026-12-13 RandomX standalone lock.',
  devices: ['windows', 'macos', 'linux', 'raspberry-pi'],
  defaults: { listen: 0, rpcBind: '127.0.0.1', rpcPort: 19443, p2pPort: 19444,
    zmq: ['127.0.0.1:28332', '127.0.0.1:28333', '127.0.0.1:28334'] },
  files: fileMeta,
};
writeFileSync(join(PKG, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(join(PKG, 'SHA256SUMS.txt'),
  fileMeta.map((f) => `${f.sha256}  ${f.path}`).join('\n') + '\n');

// Zip includes manifest + sums (they list the other files; a file
// cannot hash itself, so the zip hash lives in dist/release-manifest).
const zipEntries = [...files, 'manifest.json', 'SHA256SUMS.txt'].sort().map((f) => ({
  name: `kat-node-starter/${f}`,
  data: readFileSync(join(PKG, f)),
  exec: /\.(sh|command)$/.test(f),
}));
const zip = makeZip(zipEntries);
mkdirSync(join(PKG, 'dist'), { recursive: true });
writeFileSync(join(PKG, 'dist', 'kat-node-starter.zip'), zip);
const release = { ...manifest, zip: { path: 'kat-node-starter.zip',
  bytes: zip.length, sha256: sha256(zip), entries: zipEntries.length } };
writeFileSync(join(PKG, 'dist', 'release-manifest.json'),
  JSON.stringify(release, null, 2) + '\n');
console.log(`kat-node-starter v${VERSION}: ${files.length} files, zip ${zip.length} B sha256 ${release.zip.sha256}`);
