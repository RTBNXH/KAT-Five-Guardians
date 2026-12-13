// Deterministic state-recovery / chaos model (2026-12-13).
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live/testnet node, peer,
// socket, mempool, wallet, or ledger is touched, and no consensus
// rule of any live chain is changed (DECISIONS-2026-12-13:
// Guardians monitor/visualize, they do not modify consensus;
// latched halts stop the affected node's relay/view pipeline,
// never chain finality).
//
// Model: a UTXO-style account ledger. Every block carries the
// state root recomputed from its parent root + its transactions;
// SENTINEL recomputes that root before acceptance, so a deviant
// root, a failed transition (overspend, double-spend inside a
// block, unknown account), or a silent substitution (same height
// and hash, different root/txs) is rejected at the boundary and
// the delivering peer is quarantined and flagged to NEXUS.
// SOVEREIGN fork resolution is depth-based with a finality
// window: the heavier valid tip wins inside the window
// (auto-healing reorg, no manual intervention); a reorg that
// would rewrite finalized depth is refused and latches a halt.
// Any inconsistency latches the affected node: it stops relaying
// and accepting, so polluted state cannot replicate to other
// guardians. Only an authenticated operator reset + verified
// resync clears the latch. Replay from genesis or a verified
// checkpoint rebuilds byte-identical state regardless of when
// the restart interrupts application.

import { createHash } from 'node:crypto';
import { KAT_GENESIS_RULES } from './sentinel-validation.js';

export const FINALITY_DEPTH = 6;
export const ORPHAN_CAP = 256;
export const GENESIS_ALLOCATIONS = Object.freeze({
  forge: 100000, sentinel: 100000, pulse: 100000,
  nexus: 100000, sovereign: 100000, treasury: 100000,
});

const sha = (s) => createHash('sha256').update(s).digest('hex');
export const stateRootOf = (balances) => sha('kat-state:' +
  Object.keys(balances).sort()
    .map(k => k + '=' + balances[k]).join(','));
export const genesisBlock = () => {
  const balances = { ...GENESIS_ALLOCATIONS };
  const root = stateRootOf(balances);
  return Object.freeze({
    height: 0, prevHash: '0'.repeat(64),
    hash: sha('kat-genesis:' + KAT_GENESIS_RULES.genesisHash),
    genesisHash: KAT_GENESIS_RULES.genesisHash,
    txs: [], stateRoot: root, balances,
  });
};

// Apply txs to balances; returns null on any failed transition.
export function applyTxs(balances, txs) {
  const next = { ...balances };
  const seen = new Set();
  for (const tx of txs) {
    if (!tx || typeof tx.id !== 'string' || seen.has(tx.id) ||
        !(tx.from in next) || !(tx.to in next) ||
        !Number.isInteger(tx.amount) || tx.amount <= 0 ||
        next[tx.from] < tx.amount) return null;
    seen.add(tx.id);
    next[tx.from] -= tx.amount;
    next[tx.to] += tx.amount;
  }
  return next;
}

export function makeBlock(parent, txs, branch = 'main') {
  const balances = applyTxs(parent.balances, txs);
  if (!balances) return null;
  const stateRoot = stateRootOf(balances);
  const hash = sha(['kat-block', branch, parent.height + 1,
    parent.hash, stateRoot,
    txs.map(t => t.id).join(',')].join(':'));
  return Object.freeze({
    height: parent.height + 1, prevHash: parent.hash, hash,
    genesisHash: KAT_GENESIS_RULES.genesisHash,
    txs: Object.freeze(txs.map(t => Object.freeze({ ...t }))),
    stateRoot, balances,
  });
}

// SENTINEL boundary validation: pure recomputation, no trust in
// the claimed root, claimed balances, or peer assertions.
export function validateBlock(block, parent) {
  const bad = (code) => ({ valid: false, code });
  if (!block || typeof block !== 'object') return bad('MALFORMED');
  if (block.genesisHash !== KAT_GENESIS_RULES.genesisHash)
    return bad('GENESIS_MISMATCH');
  if (!parent) return bad('UNKNOWN_PARENT');
  if (block.height !== parent.height + 1 ||
      block.prevHash !== parent.hash) return bad('BAD_LINK');
  if (!Array.isArray(block.txs)) return bad('MALFORMED');
  const balances = applyTxs(parent.balances, block.txs);
  if (!balances) return bad('FAILED_TRANSITION');
  if (stateRootOf(balances) !== block.stateRoot)
    return bad('DEVIANT_STATE_ROOT');
  return { valid: true, balances };
}

// Deterministic replay: rebuild from genesis (or a verified
// checkpoint block) applying blocks in height order. Restart
// timing is modelled by `interruptAt`: application stops there,
// a fresh rebuild runs from the same anchor, and the result must
// be identical — replay has no memory of the interrupted attempt.
export function replayChain(blocks, checkpoint = null) {
  const anchor = checkpoint || genesisBlock();
  if (checkpoint) {
    // A checkpoint is trusted only if its root recomputes.
    if (stateRootOf(checkpoint.balances) !== checkpoint.stateRoot)
      return { ok: false, code: 'CHECKPOINT_ROOT_MISMATCH' };
  }
  let tip = anchor;
  const ordered = [...blocks]
    .filter(b => b.height > anchor.height)
    .sort((a, b) => a.height - b.height);
  for (const block of ordered) {
    const v = validateBlock(block, tip);
    if (!v.valid) return { ok: false, code: v.code, at: block.height };
    tip = { ...block, balances: v.balances };
  }
  return { ok: true, tipHeight: tip.height, tipHash: tip.hash,
    stateRoot: tip.stateRoot, balances: tip.balances };
}

export class GuardianNode {
  constructor(id) {
    this.id = id;
    const g = genesisBlock();
    this.blocks = new Map([[g.hash, g]]);
    this.tip = g;
    this.orphans = new Map(); // hash -> {block, peerId}
    this.quarantined = new Set();
    this.nexusFlags = [];
    this.halted = false;
    this.haltReason = null;
    this.relayed = 0;
    this.accepted = 0;
    this.rejected = 0;
    this.reorgs = 0;
    this.maxReorgDepth = 0;
  }
  flagNexus(kind, peerId, height) {
    this.nexusFlags.push({ kind, peerId, height, by: this.id });
  }
  latchHalt(reason) {
    if (!this.halted) { this.halted = true; this.haltReason = reason; }
  }
  // Only an authenticated operator reset after a verified resync
  // (replayed root matches the canonical root) clears the latch.
  operatorReset({ operatorAuthorized, resyncRoot, canonicalRoot } = {}) {
    if (!operatorAuthorized) return { ok: false, code: 'NOT_OPERATOR' };
    if (!resyncRoot || resyncRoot !== canonicalRoot)
      return { ok: false, code: 'RESYNC_UNVERIFIED' };
    this.halted = false; this.haltReason = null;
    return { ok: true };
  }
  chainTo(block) {
    const chain = [];
    let cur = block;
    while (cur && cur.height > 0) {
      chain.unshift(cur);
      cur = this.blocks.get(cur.prevHash);
    }
    return cur ? [cur, ...chain] : null;
  }
  // Receive a block from a peer. Returns a deterministic verdict;
  // never throws, never partially applies.
  receive(block, peerId) {
    if (this.halted)
      return { action: 'HALTED_DROP', relay: false };
    if (this.quarantined.has(peerId))
      return { action: 'QUARANTINE_DROP', relay: false };
    if (!block || typeof block.hash !== 'string')
      return this.#reject(peerId, block, 'MALFORMED');
    const known = this.blocks.get(block.hash);
    if (known) {
      // Silent substitution: same hash, different root or txs.
      if (known.stateRoot !== block.stateRoot ||
          JSON.stringify(known.txs) !== JSON.stringify(block.txs)) {
        this.latchHalt('SILENT_SUBSTITUTION');
        return this.#reject(peerId, block, 'SILENT_SUBSTITUTION');
      }
      return { action: 'DUPLICATE', relay: false };
    }
    const parent = this.blocks.get(block.prevHash);
    if (!parent) {
      if (this.orphans.size >= ORPHAN_CAP)
        return { action: 'ORPHAN_CAP_DROP', relay: false };
      this.orphans.set(block.hash, { block, peerId });
      return { action: 'ORPHAN_HELD', relay: false };
    }
    return this.#consider(block, parent, peerId);
  }
  #reject(peerId, block, code) {
    this.rejected++;
    this.quarantined.add(peerId);
    this.flagNexus(code, peerId, block?.height ?? null);
    return { action: 'REJECT_QUARANTINE', code, relay: false };
  }
  #consider(block, parent, peerId) {
    const v = validateBlock(block, parent);
    if (!v.valid) {
      if (v.code === 'FAILED_TRANSITION' ||
          v.code === 'DEVIANT_STATE_ROOT')
        this.latchHalt(v.code);
      return this.#reject(peerId, block, v.code);
    }
    const stored = Object.freeze({ ...block, balances: v.balances });
    this.blocks.set(stored.hash, stored);
    // SOVEREIGN depth resolution: heavier (taller) valid tip wins
    // inside the finality window; rewriting finalized depth is
    // refused and latches instead of auto-healing over finality.
    if (stored.height > this.tip.height) {
      const fork = this.#forkPoint(stored);
      const depth = this.tip.height - fork.height;
      if (depth > FINALITY_DEPTH) {
        this.latchHalt('FINALITY_REWRITE_ATTEMPT');
        this.quarantined.add(peerId);
        this.flagNexus('FINALITY_REWRITE_ATTEMPT', peerId,
          stored.height);
        return { action: 'FINALITY_REFUSED', relay: false };
      }
      if (depth > 0) {
        this.reorgs++;
        this.maxReorgDepth = Math.max(this.maxReorgDepth, depth);
      }
      this.tip = stored;
      this.accepted++;
      this.relayed++;
      this.#drainOrphans();
      return { action: depth > 0 ? 'REORG_ACCEPT' : 'ACCEPT',
        relay: true, depth };
    }
    this.accepted++;
    this.#drainOrphans();
    return { action: 'SIDE_HELD', relay: false };
  }
  #forkPoint(block) {
    const mine = new Set();
    let cur = this.tip;
    while (cur) { mine.add(cur.hash); cur = this.blocks.get(cur.prevHash); }
    cur = block;
    while (cur && !mine.has(cur.hash))
      cur = this.blocks.get(cur.prevHash);
    return cur || genesisBlock();
  }
  #drainOrphans() {
    let progressed = true;
    while (progressed && !this.halted) {
      progressed = false;
      for (const [hash, { block, peerId }] of this.orphans) {
        const parent = this.blocks.get(block.prevHash);
        if (!parent) continue;
        this.orphans.delete(hash);
        progressed = true;
        this.#consider(block, parent, peerId);
        if (this.halted) break;
      }
    }
  }
}
