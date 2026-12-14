// Deterministic non-custodial TESTNET/REGTEST faucet model
// (FAUCET-2026-12-13.md). Simulation only: no real funds, keys,
// signing, broadcast, daemon, or mainnet. The faucet never holds
// user keys; a separate wallet signing boundary (simulated) must
// approve the exact drip payload before a simulated broadcast.
// Every public method fails closed and returns a frozen result;
// no exception escapes to compromise wallet/portal state.

export const FAUCET_CHAINS = Object.freeze(['kat-regtest', 'kat-testnet']);
export const DEFAULT_FAUCET_CONFIG = Object.freeze({
  chain: 'kat-regtest',
  dripSat: 10000,
  feeSat: 500,
  supplyCapSat: 1000000,       // hard lifetime cap for the vault model
  windowCapSat: 100000,        // max dispensed per rolling window
  windowMs: 3600000,
  addressCooldownMs: 86400000, // one drip per address per day
  identityDailyCap: 2,         // drips per identity key per window-day
  ipDailyCap: 5,               // drips per network key per window-day
  globalDailyCap: 50,
  minConfirmations: 1,
});

function hash(str) { // deterministic model hash, not authorization
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
const fail = (code) => Object.freeze({ ok: false, code, state: 'FAIL_CLOSED' });
const isPosInt = (v) => Number.isSafeInteger(v) && v > 0;
const isKey = (v) => typeof v === 'string' && v.length >= 8 && v.length <= 128 && !/\s/.test(v);
// KAT Taproot address: bech32m, HRP kat/tkat/bcrt, witness v1 ('p'),
// 32-byte program. Shape AND checksum verified; fail closed otherwise.
// (Bug 2026-12-14: regex only allowed kat1/tb1, rejecting valid tkat1.)
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
export function isKatTaprootAddress(v) {
  if (typeof v !== 'string') return false;
  const m = /^(kat|tkat|bcrt)1p([ac-hj-np-z02-9]{58})$/.exec(v);
  if (!m) return false;
  const hrp = m[1];
  const data = [...('p' + m[2])].map((c) => BECH32_CHARSET.indexOf(c));
  if (data.some((d) => d < 0)) return false;
  let chk = 1;
  const polymod = (values) => {
    const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    for (const value of values) {
      const top = chk >> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ value;
      for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= GEN[i];
    }
    return chk;
  };
  const hrpExpand = [...hrp].map((c) => c.charCodeAt(0) >> 5)
    .concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));
  return polymod(hrpExpand.concat(data)) === 0x2bc830a3; // bech32m const
}
const isAddress = isKatTaprootAddress;
// Deterministic valid bech32m Taproot fixture address (tests/simulations).
export function demoKatAddress(seed = 1, hrp = 'tkat') {
  const prog = Array.from({ length: 32 }, (_, k) => ((seed + 1) * 31 + k * 7) & 255);
  let acc = 0, bits = 0; const data = [1];
  for (const b of prog) { acc = (acc << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; data.push((acc >> bits) & 31); } }
  if (bits > 0) data.push((acc << (5 - bits)) & 31);
  const vals = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0],
    [...hrp].map((c) => c.charCodeAt(0) & 31), data, [0, 0, 0, 0, 0, 0]);
  let chk = 1; const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  for (const v of vals) { const top = chk >> 25; chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= GEN[i]; }
  chk ^= 0x2bc830a3;
  const sum = [0, 1, 2, 3, 4, 5].map((i) => (chk >> (5 * (5 - i))) & 31);
  return hrp + '1' + data.concat(sum).map((d) => BECH32_CHARSET[d]).join('');
}

export function validateFaucetConfig(cfg = {}) {
  try {
    const c = { ...DEFAULT_FAUCET_CONFIG, ...(cfg && typeof cfg === 'object' ? cfg : {}) };
    if (!FAUCET_CHAINS.includes(c.chain)) return fail('CHAIN_NOT_ALLOWED');
    for (const k of ['dripSat','feeSat','supplyCapSat','windowCapSat','windowMs',
      'addressCooldownMs','identityDailyCap','ipDailyCap','globalDailyCap','minConfirmations'])
      if (!isPosInt(c[k])) return fail('CONFIG_INVALID');
    if (c.dripSat + c.feeSat > c.supplyCapSat) return fail('CONFIG_INVALID');
    if (c.windowCapSat > c.supplyCapSat) return fail('CONFIG_INVALID');
    return Object.freeze({ ok: true, config: Object.freeze(c) });
  } catch { return fail('CONFIG_INVALID'); }
}

export class TestnetFaucet {
  #cfg; #utxos; #signer; #dispensedSat = 0; #nonces = new Set();
  #byAddress = new Map(); #byIdentity = new Map(); #byIp = new Map();
  #window = []; #dayCount = 0; #dayStart = null; #halted = false;

  constructor({ config = {}, utxos = [], signer = null } = {}) {
    const v = validateFaucetConfig(config);
    this.configValid = v.ok;
    this.#cfg = v.ok ? v.config : DEFAULT_FAUCET_CONFIG;
    this.#signer = typeof signer === 'function' ? signer : null;
    this.#utxos = [];
    const seen = new Set();
    if (Array.isArray(utxos)) for (const u of utxos) {
      if (!u || typeof u !== 'object') continue;
      const id = `${u.txid}:${u.vout}`;
      if (typeof u.txid !== 'string' || !/^[0-9a-f]{64}$/.test(u.txid)) continue;
      if (!Number.isSafeInteger(u.vout) || u.vout < 0 || seen.has(id)) continue;
      if (!isPosInt(u.valueSat) || u.chain !== this.#cfg.chain) continue;
      if (!Number.isSafeInteger(u.confirmations) ||
          u.confirmations < this.#cfg.minConfirmations) continue;
      seen.add(id);
      this.#utxos.push({ id, txid: u.txid, vout: u.vout,
        valueSat: u.valueSat, spent: false, reserved: false });
    }
    // Deterministic multi-input order: value asc, then id.
    this.#utxos.sort((a, b) => a.valueSat - b.valueSat || (a.id < b.id ? -1 : 1));
    this.vaultTotalSat = this.#utxos.reduce((s, u) => s + u.valueSat, 0);
    // Supply-cap binding: vault may never exceed the cap.
    if (!v.ok || this.vaultTotalSat > this.#cfg.supplyCapSat) this.#halted = true;
  }

  status() {
    const availableSat = this.#utxos.filter(u => !u.spent && !u.reserved)
      .reduce((s, u) => s + u.valueSat, 0);
    return Object.freeze({
      chain: this.#cfg.chain, testnetOnly: true, simulation: true,
      realFunds: false, mainnet: false,
      state: this.#halted ? 'FAIL_CLOSED' : 'READY',
      vaultTotalSat: this.vaultTotalSat, availableSat,
      dispensedSat: this.#dispensedSat, supplyCapSat: this.#cfg.supplyCapSat,
      dripSat: this.#cfg.dripSat, feeSat: this.#cfg.feeSat,
      utxoCount: this.#utxos.filter(u => !u.spent).length,
    });
  }

  #rollDay(now) {
    if (this.#dayStart === null || now - this.#dayStart >= 86400000) {
      this.#dayStart = now; this.#dayCount = 0;
      this.#byIdentity.clear(); this.#byIp.clear();
    }
    this.#window = this.#window.filter(w => now - w.at < this.#cfg.windowMs);
  }

  // Never throws. signer(payload)->{ok:true,proof} simulated boundary;
  // absent/failing signer = fail closed, reservation released, nonce
  // burned (replay-safe), rate counters NOT charged for undispensed drip.
  request(req = {}) {
    try {
      if (this.#halted || !this.configValid) return fail('FAUCET_HALTED');
      if (!req || typeof req !== 'object' || Array.isArray(req)) return fail('REQUEST_INVALID');
      const { address, identityKey, ipKey, nonce, now, chain } = req;
      if (chain !== undefined && chain !== this.#cfg.chain) return fail('CHAIN_NOT_ALLOWED');
      if (!isAddress(address)) return fail('ADDRESS_INVALID');
      if (!isKey(identityKey) || !isKey(ipKey) || !isKey(nonce)) return fail('REQUEST_INVALID');
      if (!Number.isSafeInteger(now) || now < 0) return fail('REQUEST_INVALID');
      if (this.#nonces.has(nonce)) return fail('NONCE_REPLAY');
      this.#nonces.add(nonce); // burn first: replay can never re-enter
      this.#rollDay(now);
      const last = this.#byAddress.get(address);
      if (last !== undefined && now - last < this.#cfg.addressCooldownMs)
        return fail('ADDRESS_COOLDOWN');
      if ((this.#byIdentity.get(identityKey) || 0) >= this.#cfg.identityDailyCap)
        return fail('IDENTITY_RATE_LIMIT');
      if ((this.#byIp.get(ipKey) || 0) >= this.#cfg.ipDailyCap)
        return fail('IP_RATE_LIMIT');
      if (this.#dayCount >= this.#cfg.globalDailyCap) return fail('GLOBAL_RATE_LIMIT');
      const need = this.#cfg.dripSat + this.#cfg.feeSat;
      const windowSum = this.#window.reduce((s, w) => s + w.amountSat, 0);
      if (windowSum + need > this.#cfg.windowCapSat) return fail('WINDOW_CAP');
      if (this.#dispensedSat + need > this.#cfg.supplyCapSat) return fail('SUPPLY_CAP');
      // Deterministic multi-input selection from dedicated vault only.
      const picked = []; let sum = 0;
      for (const u of this.#utxos) {
        if (u.spent || u.reserved) continue;
        picked.push(u); sum += u.valueSat;
        if (sum >= need) break;
      }
      if (sum < need) { this.#halted = true; return fail('VAULT_EXHAUSTED'); }
      for (const u of picked) u.reserved = true;
      const payload = Object.freeze({
        kind: 'kat_faucet_drip', chain: this.#cfg.chain, address,
        amountSat: this.#cfg.dripSat, feeSat: this.#cfg.feeSat,
        changeSat: sum - need,
        inputs: Object.freeze(picked.map(u => u.id)),
        nonce, simulation: true,
      });
      let signed = null;
      try { signed = this.#signer ? this.#signer(payload) : null; } catch { signed = null; }
      if (!signed || signed.ok !== true || typeof signed.proof !== 'string' || !signed.proof) {
        for (const u of picked) u.reserved = false;
        return fail('SIGNING_UNAVAILABLE');
      }
      // Simulated broadcast: inputs spent, change returns as new vault UTXO.
      for (const u of picked) { u.reserved = false; u.spent = true; }
      const txid = hash(JSON.stringify(payload) + signed.proof).repeat(4);
      if (payload.changeSat > 0) this.#utxos.push({
        id: `${txid}:1`, txid, vout: 1, valueSat: payload.changeSat,
        spent: false, reserved: false });
      this.#dispensedSat += need;
      this.#byAddress.set(address, now);
      this.#byIdentity.set(identityKey, (this.#byIdentity.get(identityKey) || 0) + 1);
      this.#byIp.set(ipKey, (this.#byIp.get(ipKey) || 0) + 1);
      this.#dayCount++;
      this.#window.push({ at: now, amountSat: need });
      return Object.freeze({ ok: true, code: 'DISPENSED_SIMULATION', txid,
        chain: this.#cfg.chain, amountSat: this.#cfg.dripSat,
        inputsUsed: picked.length, changeSat: payload.changeSat,
        simulation: true, realFunds: false });
    } catch { return fail('FAUCET_ERROR'); }
  }
}

// Deterministic demo vault (model UTXOs, no real funds).
export function demoVaultUtxos(chain = 'kat-regtest', count = 20, valueSat = 50000) {
  return Array.from({ length: count }, (_, i) => ({
    txid: hash(`kat-faucet-vault-${chain}-${i}`).repeat(4),
    vout: 0, valueSat, chain, confirmations: 10,
  }));
}
export const simulatedSigner = (payload) =>
  payload && FAUCET_CHAINS.includes(payload.chain)
    ? Object.freeze({ ok: true, proof: 'sim:' + hash(JSON.stringify(payload)) })
    : Object.freeze({ ok: false });
