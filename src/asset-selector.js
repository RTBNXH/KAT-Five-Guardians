/* KAT asset inventory / selector — display + selection safety only.
 * Testnet, mainnet NO-GO. Protocol/API/JSON unchanged: gateway fields
 * stay runes/runeBalances/runeId/etchedRunes, routes stay /runes.
 * Display: KATRUNES (singular KatRune), KATORDINALS, Katoshi for KAT.
 * Bitcoin views keep "Runes" and sat — never renamed here.
 * Gateway data only: a missing/absent field is UNKNOWN (null count),
 * never 0 and never invented. Protected UTXOs (KatRune / Katordinal /
 * domain / KATLAS) can only move via their own exact-asset flow;
 * a plain-KAT PSBT including one fails closed. */

export const ASSET_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'kat', label: 'KAT', internal: 'kat' }),
  Object.freeze({ id: 'katrunes', label: 'KATRUNES', internal: 'runes' }),
  Object.freeze({ id: 'katordinals', label: 'KATORDINALS', internal: 'inscriptions' }),
  Object.freeze({ id: 'katlas', label: 'KATLAS', internal: 'plots' }),
  Object.freeze({ id: 'characters', label: 'Characters', internal: 'characters' }),
  Object.freeze({ id: 'domains', label: 'Domains', internal: 'domains' }),
]);

export const DOMAIN_TLDS = Object.freeze(['.kat', '.kom', '.rom', '.8ie']);

/* Display label for a KAT-chain asset kind. Internal kinds unchanged. */
export function assetKindLabel(kind) {
  return {
    kat: 'KAT', rune: 'KatRune', runes: 'KATRUNES', katrunes: 'KATRUNES',
    inscription: 'Katordinal', inscriptions: 'KATORDINALS',
    katordinals: 'KATORDINALS', plot: 'KATLAS plot', plots: 'KATLAS',
    katlas: 'KATLAS', character: 'Character', characters: 'Characters',
    domain: 'Domain', domains: 'Domains',
  }[kind] || 'UNKNOWN';
}

/* Bitcoin is not ours to rename. */
export function btcAssetLabel(kind) {
  return kind === 'rune' || kind === 'runes' ? 'Runes'
    : kind === 'inscription' ? 'Ordinals' : 'BTC';
}
export const KATOSHI_PER_KAT = 100000000;
export function katUnitLabel(chain) { return chain === 'btc' ? 'sat' : 'Katoshi'; }

export function domainTld(name) {
  const n = String(name || '').toLowerCase();
  return DOMAIN_TLDS.find((t) => n.endsWith(t)) || null;
}

const arrOrNull = (v) => (Array.isArray(v) ? v : null);
const outpoint = (u) => (u && u.txid != null && u.vout != null
  ? String(u.txid) + ':' + String(u.vout) : null);

/* A UTXO is protected if gateway marks it, or it carries any asset. */
export function isProtectedUtxo(u) {
  if (!u || typeof u !== 'object') return true; /* unknown = protected */
  if (u.protected === true || u.spendable === false) return true;
  const nonEmpty = (v) => Array.isArray(v) ? v.length > 0
    : v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v;
  return nonEmpty(u.inscriptions) || nonEmpty(u.inscriptionId)
    || nonEmpty(u.runeBalances) || nonEmpty(u.runes) || nonEmpty(u.balances)
    || nonEmpty(u.domain) || nonEmpty(u.domains) || u.locked === true;
}

/* Normalize gateway portfolio data into selector cards.
 * Input fields are the existing gateway JSON (unchanged). Any absent
 * source => count:null + status:'UNKNOWN'. Present-but-empty => 0. */
export function normalizeAssetInventory(gw) {
  const d = gw && typeof gw === 'object' ? gw : {};
  const runeBalances = arrOrNull(d.runeBalances);
  const etched = arrOrNull(d.etchedRunes);
  const inscriptions = arrOrNull(d.inscriptions);
  const domains = arrOrNull(d.domains);
  const plots = arrOrNull(d.plots);
  const characters = arrOrNull(d.characters);
  const utxos = arrOrNull(d.utxos);
  const spendableSat = typeof d.spendableSat === 'number' ? d.spendableSat : null;
  const balanceSat = typeof d.balanceSat === 'number' ? d.balanceSat : null;

  const katruneItems = [];
  if (runeBalances) for (const r of runeBalances) if (r && r.id) {
    katruneItems.push({ kind: 'rune', id: String(r.id),
      name: r.spacedName || r.name || String(r.id),
      amount: r.amount != null ? String(r.amount) : null,
      displayAmount: r.displayAmount != null ? String(r.displayAmount) : null,
      protected: true });
  }
  if (etched) for (const r of etched) {
    if (r && r.id && !katruneItems.some((x) => x.id === String(r.id))) {
      katruneItems.push({ kind: 'rune', id: String(r.id),
        name: r.spacedName || r.name || String(r.id),
        amount: null, etched: true, protected: true });
    }
  }
  const card = (id, items, known) => ({
    id, label: assetKindLabel(id),
    status: known ? 'LIVE' : 'UNKNOWN',
    count: known ? items.length : null,
    items: known ? items : [],
  });
  const domainItems = domains ? domains.filter((x) => x && x.name).map((x) => ({
    kind: 'domain', id: String(x.name), name: String(x.name),
    tld: domainTld(x.name), namespace: x.namespace || null, protected: true,
  })) : [];
  return {
    testnet: true,
    cards: [
      { id: 'kat', label: 'KAT', status: balanceSat === null ? 'UNKNOWN' : 'LIVE',
        count: balanceSat === null ? null : 1,
        balanceSat, spendableSat,
        balanceKatoshi: balanceSat, spendableKatoshi: spendableSat,
        protectedUtxoCount: utxos ? utxos.filter(isProtectedUtxo).length : null,
        items: balanceSat === null ? [] : [{ kind: 'kat', id: 'KAT',
          name: 'KAT', amountSat: balanceSat, spendableSat, protected: false }] },
      card('katrunes', katruneItems, runeBalances !== null || etched !== null),
      card('katordinals', inscriptions ? inscriptions.filter((i) => i && i.id)
        .map((i) => ({ kind: 'inscription', id: String(i.id),
          name: i.number != null ? 'Katordinal #' + i.number : String(i.id),
          number: i.number != null ? i.number : null,
          outpoint: outpoint(i), protected: true })) : [],
        inscriptions !== null),
      card('katlas', plots ? plots.filter(Boolean).map((p) => ({
        kind: 'plot', id: String(p.id || p.plot || p.inscriptionId || 'UNKNOWN'),
        name: p.name || 'KATLAS plot', protected: true })) : [],
        plots !== null),
      card('characters', characters ? characters.filter(Boolean).map((c) => ({
        kind: 'character', id: String(c.id || c.inscriptionId || 'UNKNOWN'),
        name: c.name || 'Character', protected: true })) : [],
        characters !== null),
      card('domains', domainItems, domains !== null),
    ],
    domainTlds: DOMAIN_TLDS.map((tld) => ({ tld,
      count: domains === null ? null
        : domainItems.filter((x) => x.tld === tld).length })),
  };
}

/* Select one exact asset from inventory. Fail-closed: UNKNOWN category,
 * missing id, or ambiguous id all throw — nothing is guessed. */
export function selectAsset(inventory, categoryId, assetId) {
  const cards = inventory && Array.isArray(inventory.cards) ? inventory.cards : [];
  const c = cards.find((x) => x.id === categoryId);
  if (!c) throw new Error('ASSET_SELECTOR_UNKNOWN_CATEGORY');
  if (c.status === 'UNKNOWN') throw new Error('ASSET_SELECTOR_UNKNOWN_DATA');
  const hits = c.items.filter((i) => i.id === String(assetId));
  if (hits.length !== 1) throw new Error('ASSET_SELECTOR_NOT_EXACTLY_ONE');
  return Object.freeze({ category: c.id, ...hits[0] });
}

/* PSBT / packet gate. `packet` is the existing internal packet shape
 * (kind/assetType/runeId unchanged). Rules:
 * - plain KAT: no protected input may be present;
 * - asset flow: selection must match packet kind+id exactly, and the
 *   asset input outpoint (when known) must be among packet inputs;
 * - anything unknown/mismatched throws. Nothing signed on throw. */
export function assertPsbtAssetSelection(selection, packet) {
  if (!packet || typeof packet !== 'object') throw new Error('PSBT_ASSET_UNKNOWN_PACKET');
  const inputs = Array.isArray(packet.inputs) ? packet.inputs : null;
  if (!inputs) throw new Error('PSBT_ASSET_UNKNOWN_INPUTS');
  const kind = packet.assetType || packet.kind
    || (packet.runeSend ? 'rune' : packet.transfer ? 'kat' : null);
  if (!kind) throw new Error('PSBT_ASSET_UNKNOWN_KIND');
  if (kind === 'kat') {
    if (inputs.some(isProtectedUtxo)) throw new Error('PSBT_PROTECTED_UTXO_IN_KAT_SEND');
    return true;
  }
  if (!selection || selection.kind !== kind) throw new Error('PSBT_ASSET_SELECTION_MISMATCH');
  const packetId = packet.assetId || packet.runeId
    || (packet.runeSend && packet.runeSend.runeId) || null;
  if (!packetId || String(packetId) !== String(selection.id)) {
    throw new Error('PSBT_ASSET_ID_MISMATCH');
  }
  if (selection.outpoint
      && !inputs.some((u) => outpoint(u) === selection.outpoint)) {
    throw new Error('PSBT_ASSET_OUTPOINT_NOT_IN_INPUTS');
  }
  return true;
}
