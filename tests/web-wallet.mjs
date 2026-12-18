import assert from 'node:assert';
import { createWebWalletFromMnemonic, createWebWalletFromPrivateKey,
  generateMnemonic, validateMnemonic, parsePrivateKeyInput,
  encryptWebVault, decryptWebVault, signWebForge, signWebTransfer,
  FORGE_FEE_RECIPIENT } from '../src/web-wallet.js';
const phrase = 'abandon '.repeat(11) + 'about';
const w = await createWebWalletFromMnemonic(phrase);
assert.equal(w.address, 'tkat1p7rljyt78cmevxwy7ewv4sv2ntfdefrhngmp924upxjmas2v5c6jsr0ff6s');
assert.ok(await validateMnemonic(await generateMnemonic(128)));
assert.ok(!(await validateMnemonic('abandon '.repeat(12))));
const priv = await parsePrivateKeyInput('11'.repeat(32));
const w2 = await createWebWalletFromPrivateKey(priv); priv.fill(0);
assert.ok(w2.address.startsWith('tkat1p'));
const blob = await encryptWebVault('password123', { kind: 'bip39', mnemonic: phrase });
assert.ok(!JSON.stringify(blob).includes('abandon'));
assert.equal((await decryptWebVault('password123', blob)).mnemonic, phrase);
await assert.rejects(decryptWebVault('wrong-password', blob), /VAULT_UNLOCK_FAILED/);
const base = { version: 2, chainId: 'kat-testnet', sighashType: 0,
  nonce: '00'.repeat(16), expiresAt: Date.now() + 60000,
  inputs: [{ txid: 'aa'.repeat(32), vout: 0, amountSat: 1000000, address: w.address }] };
const etch = await signWebForge({ ...base,
  forge: { action: 'etch', phase: 'etch', name: 'TEST', destination: w.address },
  outputs: [{ role: 'opreturn', amountSat: 0, dataHex: '6a5d00' },
    { role: 'destination', address: w.address, amountSat: 330 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 100000 },
    { role: 'change', address: w.address, amountSat: 899000 }],
  feeSat: 670 }, w);
assert.equal(etch.phase, 'etch'); assert.match(etch.txid, /^[0-9a-f]{64}$/);
const payload = new TextEncoder().encode('hello kat');
const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', payload))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');
const forgeMeta = (phase) => ({ action: 'inscribe', phase,
  contentType: 'text/plain', contentHash: hash, destination: w.address,
  payloadBase64: btoa('hello kat'), payloadBytes: payload.length,
  postageSat: 330, feeRateSatPerVb: 1, serviceFeeSat: 45000,
  serviceFeeRecipient: FORGE_FEE_RECIPIENT });
const commit = await signWebForge({ ...base, forge: forgeMeta('commit'),
  outputs: [{ role: 'commit', amountSat: 500 },
    { role: 'forge-fee', address: FORGE_FEE_RECIPIENT, amountSat: 45000 },
    { role: 'change', address: w.address, amountSat: 954000 }],
  feeSat: 500 }, w);
assert.equal(commit.phase, 'commit'); assert.ok(commit.commitAddress.startsWith('tkat1p'));
const reveal = await signWebForge({ ...base, forge: forgeMeta('reveal'),
  inputs: [{ txid: commit.txid, vout: commit.commitVout, amountSat: 500,
    address: commit.commitAddress }],
  outputs: [{ role: 'destination', address: w.address, amountSat: 330 }],
  feeSat: 170 }, w);
assert.equal(reveal.inscriptionId, reveal.txid + 'i0');
await assert.rejects(signWebForge({ ...base, chainId: 'kat-mainnet',
  forge: { action: 'mint', phase: 'mint', destination: w.address },
  outputs: [], feeSat: 0 }, w), /FORGE_BAD_PACKET/);
console.log('web-wallet PASS', w.address);
