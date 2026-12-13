// SENTINEL (Warden) deterministic header validation + PULSE peer
// quarantine model (2026-12-13).
//
// LOCAL MODEL ONLY: no node, peer, socket, mempool, or ledger is
// touched, and no consensus rule of any live chain is changed. This
// is the deterministic policy engine the consensus-resilience
// adversarial harness exercises. Guardians remain a monitoring /
// visualization layer (DECISIONS-2026-12-13): SENTINEL validates and
// reports, PULSE models peer isolation; neither modifies consensus,
// difficulty, or finality.
//
// Deterministic validation rule: a header is judged PURELY against
// the native genesis rules below. Signals from any parent/external
// network ("parent says valid", bridge attestations, peer votes)
// are explicitly ignored — they can neither rescue an invalid
// header nor condemn a valid one.

// Recorded KAT parameters (project record; portal design values):
// 21,000,000 KAT max supply, 12.375 KAT initial block reward,
// halving every 840,000 blocks, 210,000 KAT premine inside the cap.
// Genesis identity: markets regtest genesis verified in Phase 3
// (PHASE3-OPERATIONAL-PROOF.md, getblockhash 0). This is a regtest
// identity anchor for the simulation, not a mainnet genesis claim.
export const KAT_GENESIS_RULES = Object.freeze({
  chain: 'kat-regtest-markets',
  maxSupplyKat: 21_000_000,
  initialRewardKat: 12.375,
  halvingIntervalBlocks: 840_000,
  premineKat: 210_000,
  genesisHash:
    '52244effc0295b498697a67ca9fae4d9834f5100933cef4c43a66499a08ccce4',
  genesisLine:
    '29/Nov/2026 — Next Hustle since 1997, one man built his own chain, no permission asked.',
  // Transition kinds the native rules recognise. Anything else is an
  // invalid state transition by construction.
  allowedTransitions: Object.freeze(
    ['coinbase', 'transfer', 'inscribe', 'etch', 'mint-rune']),
});

const EPS = 1e-9;

// Scheduled subsidy at a height, from genesis rules alone.
export function rewardAtHeight(height, rules = KAT_GENESIS_RULES) {
  if (!Number.isInteger(height) || height < 0) return null;
  const halvings = Math.floor(height / rules.halvingIntervalBlocks);
  if (halvings >= 64) return 0;
  return rules.initialRewardKat / 2 ** halvings;
}

// Cumulative issued supply through `height` inclusive, premine
// included, capped at max supply. Closed form per halving era.
export function issuedSupplyThrough(height, rules = KAT_GENESIS_RULES) {
  if (!Number.isInteger(height) || height < 0) return null;
  let issued = rules.premineKat;
  let remaining = height + 1; // blocks 0..height
  let era = 0;
  while (remaining > 0) {
    const inEra = Math.min(remaining, rules.halvingIntervalBlocks);
    issued += inEra * (rules.initialRewardKat / 2 ** era);
    remaining -= inEra;
    era++;
    if (era > 200) break;
  }
  return Math.min(issued, rules.maxSupplyKat);
}

// Validate one header against native genesis rules.
// header: {height, hash, prevHash, genesisHash, rewardKat,
//          mintKat?, transitions?: string[], parentSignal?}
// context: {tipHeight, tipHash} — the locally accepted tip.
// parentSignal is accepted in the shape only to prove it is ignored.
export function validateHeader(header, context = {},
  rules = KAT_GENESIS_RULES) {
  const violations = [];
  const h = header || {};
  // 1. Genesis identity: the header must belong to THIS chain.
  if (h.genesisHash !== rules.genesisHash) {
    violations.push('GENESIS_MISMATCH');
  }
  if (h.height === 0 && h.hash !== rules.genesisHash) {
    violations.push('GENESIS_HASH_INVALID');
  }
  // 2. Height / linkage against the locally accepted tip.
  if (!Number.isInteger(h.height) || h.height < 0) {
    violations.push('HEIGHT_INVALID');
  } else if (Number.isInteger(context.tipHeight)) {
    if (h.height !== context.tipHeight + 1) {
      violations.push('HEIGHT_NOT_SEQUENTIAL');
    }
    if (context.tipHash && h.prevHash !== context.tipHash) {
      violations.push('PREV_HASH_MISMATCH');
    }
  }
  // 3. Altered block reward: coinbase subsidy must equal schedule.
  const scheduled = rewardAtHeight(h.height, rules);
  if (typeof h.rewardKat !== 'number' || !Number.isFinite(h.rewardKat)) {
    violations.push('REWARD_UNREPORTED');
  } else if (scheduled !== null &&
    Math.abs(h.rewardKat - scheduled) > EPS) {
    violations.push('REWARD_ALTERED');
  }
  // 4. Unauthorized minting: no issuance beyond the scheduled
  //    reward (premine is genesis-allocated, never re-mintable).
  const mint = typeof h.mintKat === 'number' ? h.mintKat : 0;
  if (!Number.isFinite(mint) || mint < 0) {
    violations.push('MINT_INVALID');
  } else if (mint > EPS) {
    violations.push('UNAUTHORIZED_MINT');
  }
  // 5. Supply cap: issued through this height can never exceed cap,
  //    and a header claiming supply beyond schedule+premine fails.
  if (typeof h.claimedSupplyKat === 'number') {
    const expected = issuedSupplyThrough(h.height, rules);
    if (h.claimedSupplyKat > rules.maxSupplyKat + EPS) {
      violations.push('SUPPLY_CAP_EXCEEDED');
    } else if (expected !== null &&
      h.claimedSupplyKat > expected + EPS) {
      violations.push('SUPPLY_INFLATED');
    }
  }
  // 6. Invalid state transitions: unknown kinds reject the header.
  if (Array.isArray(h.transitions)) {
    for (const kind of h.transitions) {
      if (!rules.allowedTransitions.includes(kind)) {
        violations.push('INVALID_TRANSITION:' + String(kind));
      }
    }
  }
  return {
    valid: violations.length === 0,
    violations,
    scheduledRewardKat: scheduled,
    // Recorded to prove the point: parent-network signals play no
    // part in the verdict, whichever way they point.
    parentSignalIgnored: h.parentSignal !== undefined,
    judgedAgainst: 'native-genesis-rules',
  };
}

// PULSE (Herald) peer quarantine model: a peer that broadcasts a
// header SENTINEL rejects under genesis rules is identified by
// peer ID + IP (model values) and dropped from block propagation
// and mempool relay. Quarantine latches; only an operator reset
// re-admits. Honest peers are never quarantined by association.
export class PeerQuarantine {
  constructor() {
    this.peers = new Map(); // peerId -> {ip, status, offenses[]}
  }
  register(peerId, ip) {
    if (!this.peers.has(peerId)) {
      this.peers.set(peerId, { peerId, ip: ip || null,
        status: 'CONNECTED', offenses: [] });
    }
    return this.peers.get(peerId);
  }
  // Record a broadcast verdict; invalid => quarantine immediately.
  observeBroadcast(peerId, ip, verdict, atHeight) {
    const peer = this.register(peerId, ip);
    if (peer.status === 'QUARANTINED') {
      return { peerId, action: 'DROPPED_QUARANTINED',
        propagation: false, mempoolRelay: false };
    }
    if (verdict && verdict.valid) {
      return { peerId, action: 'RELAY', propagation: true,
        mempoolRelay: true };
    }
    peer.status = 'QUARANTINED';
    peer.offenses.push({ atHeight: atHeight ?? null,
      violations: verdict ? [...verdict.violations] : ['NO_VERDICT'] });
    return { peerId, ip: peer.ip, action: 'QUARANTINE_DROP',
      propagation: false, mempoolRelay: false,
      violations: peer.offenses[peer.offenses.length - 1].violations };
  }
  isQuarantined(peerId) {
    const p = this.peers.get(peerId);
    return !!p && p.status === 'QUARANTINED';
  }
  resetPeer(peerId) { // operator-only re-admission
    const p = this.peers.get(peerId);
    if (p) { p.status = 'CONNECTED'; p.offenses = []; }
  }
  snapshot() {
    return [...this.peers.values()].map(p => ({
      peerId: p.peerId, ip: p.ip, status: p.status,
      offenseCount: p.offenses.length,
      violations: p.offenses.flatMap(o => o.violations),
    }));
  }
}
