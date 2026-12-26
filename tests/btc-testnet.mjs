/* Bitcoin Testnet4 network support (2026-12-26): BIP86 coin-1
   vault key re-encoded as tb1p, chain-guarded signing, Esplora
   provider shape. Uses the public BIP39 test-vector mnemonic
   ("abandon" x11 + "about") — NOT a real seed, never funded. */
import { readFileSync } from 'node:fs';
import {
  createWebWalletFromMnemonic, createEphemeralWebWallet,
  taprootAddressFor, decodeTaproot, decodeTkatTaproot,
  signBtcTestnetTransfer, signWebTransfer,
} from '../src/web-wallet.js';

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok ' : 'FAIL ') + msg); if (!cond) fails++; };

const MN = Array(11).fill('abandon').concat('about').join(' ');
const signer = await createWebWalletFromMnemonic(MN, '', 1);
const katAddr = signer.address;
const tbAddr = taprootAddressFor(signer, 'tb');
ok(/^tkat1p[ac-hj-np-z02-9]{58}$/.test(katAddr), 'KAT testnet address derived: ' + katAddr);
ok(/^tb1p[ac-hj-np-z02-9]{58}$/.test(tbAddr) && tbAddr.length === 62,
  'tb1p address derived from same vault key: ' + tbAddr);
const katProg = decodeTkatTaproot(katAddr);
const tbProg = decodeTaproot(tbAddr, 'tb');
ok(katProg && tbProg && Buffer.from(katProg).equals(Buffer.from(tbProg)),
  'tb1p and tkat1p encode the SAME BIP86 witness program (only HRP differs)');
ok(decodeTaproot(tbAddr, 'tkat') === null && decodeTkatTaproot(tbAddr) === null,
  'cross-HRP decode rejected (no network mixing)');

const other = await createEphemeralWebWallet();
const destTb = taprootAddressFor(other, 'tb');
const packet = {
  version: 3, chainId: 'bitcoin-testnet4', sighashType: 0,
  transfer: { destination: destTb, amountSat: 50000, feeRateSatPerVb: 2 },
  inputs: [{ txid: '11'.repeat(32), vout: 0, amountSat: 100000, address: tbAddr }],
  outputs: [
    { role: 'payment', address: destTb, amountSat: 50000 },
    { role: 'change', address: tbAddr, amountSat: 49714 }],
  feeSat: 286, nonce: '00'.repeat(16), expiresAt: Date.now() + 300000,
};
const signed = await signBtcTestnetTransfer(packet, signer);
ok(signed.chainId === 'bitcoin-testnet4' && /^[0-9a-f]{64}$/.test(signed.txid)
  && typeof signed.txHex === 'string' && signed.txHex.length > 200,
  'BTC testnet transfer signed: txid ' + signed.txid);
let guard = false;
try { await signWebTransfer(packet, signer); } catch (e) { guard = /PSBT_BAD_TRANSFER/.test(e.message); }
ok(guard, 'KAT signer path rejects bitcoin-testnet4 packet (chainId guard)');
guard = false;
try { await signBtcTestnetTransfer({ ...packet, chainId: 'kat-testnet' }, signer); }
catch (e) { guard = /PSBT_BAD_TRANSFER/.test(e.message); }
ok(guard, 'BTC signer path rejects kat-testnet packet (chainId guard)');
guard = false;
try { await signBtcTestnetTransfer({ ...packet, outputs: [{ role: 'payment', address: katAddr, amountSat: 50000 }] }, signer); }
catch (e) { guard = /PSBT_BAD_OUTPUT_ADDRESS/.test(e.message); }
ok(guard, 'BTC signer rejects tkat1 output address (wrong-network outputs blocked)');

/* Live Esplora shape checks (keyless, CORS * verified 2026-12-26). */
const API = 'https://mempool.space/testnet4/api';
try {
  const tip = await (await fetch(API + '/blocks/tip/height')).text();
  ok(/^\d+$/.test(tip.trim()) && Number(tip) > 100000, 'Esplora testnet4 tip height live: ' + tip.trim());
  const fees = await (await fetch(API + '/v1/fees/recommended')).json();
  ok(isFinite(fees.fastestFee) && isFinite(fees.halfHourFee) && isFinite(fees.economyFee),
    'Esplora fee tiers shape ok: ' + JSON.stringify(fees));
  const ad = await (await fetch(API + '/address/' + tbAddr)).json();
  ok(ad && ad.chain_stats && typeof ad.chain_stats.funded_txo_sum === 'number',
    'Esplora /address/<tb1p> returns chain_stats for the derived test address');
  const ux = await (await fetch(API + '/address/' + tbAddr + '/utxo')).json();
  ok(Array.isArray(ux), 'Esplora /address/<tb1p>/utxo returns an array');
} catch (e) { ok(false, 'live Esplora checks threw: ' + e.message); }

/* Fractal testnet evidence for NOT CONFIGURED: height works but
   address lookups are disabled on the keyless mempool instance. */
try {
  const t = await (await fetch('https://mempool-testnet.fractalbitcoin.io/api/address/' + tbAddr)).text();
  ok(/cannot be used|not found|invalid/i.test(t),
    'Fractal testnet keyless API has NO address index (NOT CONFIGURED evidence): ' + t.slice(0, 60));
} catch (e) { ok(false, 'fractal probe threw: ' + e.message); }

/* Built portal carries the network selector contract. */
const idx = readFileSync(new URL('../docs/index.html', import.meta.url), 'utf8');
for (const needle of ['Select Network', 'Bitcoin Testnet', 'Fractal Bitcoin Testnet',
  'NOT CONFIGURED', 'NOT LIVE — PRE-AUDIT', 'KAT Mainnet',
  'https://mempool.space/testnet4/api', 'kat_wallet_network',
  'bitcoin-testnet4', 'requestSignBtc', 'Address Book',
  'kw-view-discover', 'kw-view-utxo', 'kw-review-rows', 'Transaction Sent']) {
  ok(idx.includes(needle), 'built portal includes: ' + needle);
}
console.log(fails ? ('btc-testnet: ' + fails + ' FAIL') : 'btc-testnet PASS');
process.exit(fails ? 1 : 0);
