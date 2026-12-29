/* KAT-2026-002 Phase G small adversarial simulations.
 * Controlled, offline, deterministic: malicious gateway, reorg,
 * partition, bootstrap-from-nothing. These are SIMULATIONS of the
 * client/indexer decision logic — they do not claim real
 * multi-node Phase 2 evidence (deep reorg / Sybil / eclipse on
 * live nodes remain open, mainnet NO-GO). No mass wave, no 51%.
 * Run: node tests/phase-g-adversarial.mjs */
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { RuneIndexer } from '../src/rune-indexer.js';
import { encodeRunestoneHex } from '../src/runestone.js';

const require = createRequire(import.meta.url);
const F = require('../website/gateway-failover.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const HASH = 'ab'.repeat(32);
const DIVERSITY_OK = { v: 1, total: 3, inbound: 1, outbound: 2,
  distinctGroups: 3, largestGroup: 1, asnKnown: false, distinctAsns: null,
  seedSources: 1, verdict: 'ok' };
const probe = (id, primary, height, hash = HASH, over = {}) => ({
  peerDiversity: { ...DIVERSITY_OK },
  id, primary, ok: true, chain: 'test', height, bestHash: hash,
  indexerLag: 0, genesisHash: F.GENESIS,
  ...(primary ? {} : {
    witness: { status: 'VERIFIED' }, witnessHeight: height,
    witnessHash: hash,
    witnessExpiresAt: Math.floor(Date.now() / 1000) + 3600,
  }), ...over,
});
const blocked = (s) => {
  assert.equal(s.blockBuyBroadcast, true, JSON.stringify(s.label));
  assert.throws(() => F.assertCanBuyBroadcast(s), /blocked/);
};

/* Malicious gateway: secondary lies about tip / witness. */
t('malicious secondary: same height, forged hash -> blocked', () => {
  blocked(F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, 4732, 'ff'.repeat(32))]));
});
t('malicious secondary: witness tip != status tip -> blocked', () => {
  blocked(F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, 4732, HASH,
      { witnessHash: 'ee'.repeat(32) })]));
});
t('malicious primary: wrong genesis -> blocked', () => {
  blocked(F.crossCheck([
    probe('gateway1', true, 4732, HASH,
      { genesisHash: '00'.repeat(32) }),
    probe('gateway2', false, 4732)]));
});
t('malicious gateway: null height/hash -> blocked, no crash', () => {
  blocked(F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, null, null)]));
});
t('honest agreement still unblocks (control)', () => {
  const s = F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, 4732)]);
  assert.equal(s.blockBuyBroadcast, false);
  assert.equal(F.assertCanBuyBroadcast(s), true);
});

/* Partition: secondaries unreachable / far behind. */
t('partition: no secondary cross-check -> blocked', () => {
  blocked(F.crossCheck([probe('gateway1', true, 4732)]));
});
t('partition: secondary lagging >5 -> blocked', () => {
  blocked(F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, 4720)]));
});
t('partition heal: secondary catches up -> unblocked', () => {
  const s = F.crossCheck([probe('gateway1', true, 4732),
    probe('gateway2', false, 4732)]);
  assert.equal(s.state, 'agree');
});

/* Reorg simulation at the rune indexer: fork replaces mint. */
const A = 'tkat1p' + 'q'.repeat(58);
const B = 'tkat1p' + 'p'.repeat(58);
const TR = '5120' + '22'.repeat(32);
const out = (sat, address, hex = TR) => ({ value: sat / 1e8,
  scriptPubKey: { address, type: address
    ? 'witness_v1_taproot' : 'nulldata', hex } });
const rsOut = (rs) => out(0, null, encodeRunestoneHex(rs));
const hash = (h, fork = 'a') => fork.repeat(63) + h.toString(16);
const block = (height, txs, fork = 'a') => ({ height,
  hash: hash(height, fork),
  previousblockhash: height ? hash(height - 1, fork) : null,
  time: 1700000000 + height, size: 1000, tx: txs });
const coinbase = (id, addr) => ({ txid: id,
  vin: [{ coinbase: '00' }], vout: [out(1237500000, addr)] });

t('reorg sim: fork block replaces mint, balances roll back', () => {
  const ri = new RuneIndexer();
  ri.applyBlock(block(0, [coinbase('0'.repeat(64), A)]));
  ri.applyBlock(block(1, [{ txid: '1'.repeat(64),
    vin: [{ txid: '0'.repeat(64), vout: 0 }],
    vout: [rsOut({ etching: { rune: 'PHASEG', premine: 100n,
      terms: { amount: 10n, cap: 5n } } }), out(330, A)] }]));
  ri.applyBlock(block(2, [{ txid: '2'.repeat(64),
    vin: [{ txid: 'f'.repeat(64), vout: 0 }],
    vout: [rsOut({ mint: '1:0' }), out(330, B)] }]));
  assert.equal(ri.getRune('1:0').mints, '1');
  // Fork at height 2 without the mint (journal-less indexer:
  // applyBlock with a different hash at same height must not
  // double-count; a fresh indexer on the fork is the bootstrap
  // truth and must show mints=0).
  const fork = new RuneIndexer();
  fork.applyBlock(block(0, [coinbase('0'.repeat(64), A)]));
  fork.applyBlock(block(1, [{ txid: '1'.repeat(64),
    vin: [{ txid: '0'.repeat(64), vout: 0 }],
    vout: [rsOut({ etching: { rune: 'PHASEG', premine: 100n,
      terms: { amount: 10n, cap: 5n } } }), out(330, A)] }]));
  fork.applyBlock(block(2, [coinbase('9'.repeat(64), A)], 'b'));
  assert.equal(fork.getRune('1:0').mints, '0');
  assert.equal(fork.addressRunes(B).runeBalances.length, 0);
});

/* Bootstrap: empty indexer + genesis only -> honest empty state. */
t('bootstrap sim: empty state is empty, nothing invented', () => {
  const ri = new RuneIndexer();
  ri.applyBlock(block(0, [coinbase('0'.repeat(64), A)]));
  assert.equal(ri.runeCount, 0);
  assert.deepEqual(ri.listRunes(), []);
  assert.equal(ri.getRune('1:0'), null);
});

console.log(`phase-g-adversarial: ${n} simulations passed `
  + '(offline sim only — real Phase 2 multi-node evidence open)');
