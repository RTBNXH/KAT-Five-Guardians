/* FORGE fair fee model (2026-12-17) — Bitcoin-style size-based fees.
   Pure functions, no chain access. This file is the single source:
   tools/build-website.mjs embeds it verbatim (minus `export`) into
   the portal FORGE signing JS, and tests import it directly.

   Locked 2026-12-17 by DeWayn: FORGE inscribe service fee 0.05 KAT
   per KB (1 KB = 1,000 bytes, so 5,000 Katoshi/byte) PLUS network
   Katoshi/vB. Domain NAME CLAIMS supersede the size fee with the
   length-tier schedule locked 2027-01-01 (see
   FORGE_DOMAIN_CLAIM_TIERS_SAT below). Etch service fee re-locked 2026-12-18 by DeWayn:
   0.001 KAT flat (100,000 Katoshi) plus network, superseding the
   2026-12-17 25 KAT flat. No USD price
   (testnet KAT has no price). Bigger file pays more. Service fee
   is a separate forge-fee output to the gateway-configured
   recipient (never miner fee, never invented here).

   Inscribe estimate (commit + reveal, like Ordinals):
     commitVsize  = ceil(10.5 + 57.5*inputs + 43*outputs)
                    P2TR key-path input 57.5 vB (41 + 66/4 witness),
                    P2TR output 43 vB, tx overhead 10.5 vB.
                    Estimate assumes 1 input, 2 outputs (reserve +
                    change) = 154 vB; actual inputs may add 57.5 vB
                    each and the packet fee is recomputed exactly.
     revealVsize  = ceil(payloadBytes/4) + 250
                    Payload rides in the witness (SegWit discount:
                    4 witness bytes = 1 vB). 250 vB is a documented
                    overhead allowance for envelope script, control
                    block, signature, postage output and padding;
                    the packet reserve uses the exact wallet-
                    verified reveal vsize, so this stays an
                    estimate, never a quote.
     networkFee   = ceil(commitVsize*rate) + ceil(revealVsize*rate)
     total        = networkFee + 330 Katoshi postage (the inscription
                    UTXO value; it stays yours, locked to the Katoshi).
   The funding packet splits this exactly: feeSat = commit part,
   destination reserve = 330 + reveal part. No 500 Katoshi floor.

   Etch estimate (1-input estimate; the packet fee is exact
   vsize x rate for the real inputs/outputs): one tx, OP_RETURN
   runestone output is non-witness so it pays full vsize. Script
   bytes grow with rune name length (name is a base-26 integer,
   ~5 bits/char, runestone varints carry 7 bits/byte). Single-tx
   etch: no name-commitment tx on KAT testnet.

   Priority tiers are LIVE estimates from the gateway mempool
   (projected-block cutoff ancestor fee rates, floored at the
   node relay minimum) — never hardcoded/invented rates. Until
   forgeSetLiveFeeTiers() loads them, tier rates are null and
   forgeTierRate throws FEE_ESTIMATE_UNAVAILABLE (fail closed,
   nothing signed). Custom remains a user-chosen bid. */
export var FORGE_POSTAGE_SAT = 330;
export var FORGE_SERVICE_SAT_PER_BYTE = 5000; /* 0.05 KAT / 1,000 B */
export var FORGE_ETCH_SERVICE_SAT = 100000; /* 0.001 KAT flat, locked 2026-12-18 */
export function forgeServiceFeeSat(payloadBytes) {
  return Math.max(0, Math.floor(payloadBytes) || 0) *
    FORGE_SERVICE_SAT_PER_BYTE;
}
/* Domain NAME CLAIM price schedule (LOCKED 2027-01-01 by
   DeWayn): one-time claim service fee by label length (name
   without namespace suffix), no renewal. The tier REPLACES the
   per-byte inscribe size fee above as the service-fee component
   of a kat-domain claim inscription; network fee + postage are
   unchanged, and a website riding in the claim still adds the
   flat 8 KAT domain site fee. Canonical table:
   KAT_DOMAIN_CLAIM_FEE_TIERS_SAT in src/kat-domains.js — the
   values below mirror it exactly and must never drift. */
export var FORGE_DOMAIN_CLAIM_TIERS_SAT = [
  { maxLabelLength: 2, feeSat: 1000000000000 }, /* 1–2 chars: 10,000 KAT */
  { maxLabelLength: 3, feeSat: 500000000000 },  /* 3 chars: 5,000 KAT */
  { maxLabelLength: 4, feeSat: 100000000000 },  /* 4 chars: 1,000 KAT */
  { maxLabelLength: Infinity, feeSat: 25000000000 }]; /* 5+: 250 KAT */
export var FORGE_DOMAIN_SITE_FEE_SAT = 800000000; /* 8 KAT flat */
export var FORGE_DOMAIN_CLAIM_TIER_VALUES_SAT =
  FORGE_DOMAIN_CLAIM_TIERS_SAT.map(function (t) { return t.feeSat; });
/* Reserved labels (mirror of KAT_DOMAIN_RESERVED in
   src/kat-domains.js): unclaimable at any price, so no tier. */
export var FORGE_DOMAIN_RESERVED_LABELS = [
  'admin', 'kat', 'rtbnxh', 'forge', 'sentinel', 'pulse',
  'nexus', 'sovereign', 'king', 'princess', 'katordi', 'wallet',
  'faucet', 'gateway', 'explorer', 'marketplace', 'root', 'system'];
/* Namespace suffixes (mirror of KAT_DOMAIN_NAMESPACES ids in
   src/kat-domains.js — all of them, so a claim in any live
   namespace is tier-priced, never size-priced). */
export var FORGE_DOMAIN_NAMESPACE_SUFFIXES = [
  'kat', 'kom', 'rom', '8ie', 'company', 'nexthustle',
  'katordinals', 'enterprise', 'hiphop', 'rap', 'rnb', 'music',
  'video', 'movie', 'sexy', 'kati', 'katinet', 'katinternet',
  'audio', 'cooperation', 'katordi', 'k', 'r', 'exchange'];
export function forgeDomainClaimFeeSat(labelLength) {
  var n = Number(labelLength);
  if (!isFinite(n) || Math.floor(n) !== n || n < 1 || n > 63) return null;
  for (var i = 0; i < FORGE_DOMAIN_CLAIM_TIERS_SAT.length; i++) {
    if (n <= FORGE_DOMAIN_CLAIM_TIERS_SAT[i].maxLabelLength) {
      return FORGE_DOMAIN_CLAIM_TIERS_SAT[i].feeSat;
    }
  }
  return null;
}
/* Parse an inscribe payload as a kat-domain NAME CLAIM.
   Returns {name, label, labelLength, withSite, tierSat} or null
   when the payload is not a claim (site updates, KATLAS, plain
   inscribes) — and null when the claim's name is invalid or
   reserved (tierSat null marks "claim-shaped but unpriceable":
   callers must fail closed, never fall back to the size fee). */
export function forgeParseDomainClaim(payloadBytes) {
  try {
    var text = typeof payloadBytes === 'string' ? payloadBytes
      : new TextDecoder().decode(payloadBytes);
    var j = JSON.parse(text);
    if (!j || j.p !== 'kat-domain' || j.op !== 'claim'
        || typeof j.name !== 'string') return null;
    var name = j.name;
    var dot = name.lastIndexOf('.');
    if (dot < 1) return { name: name, label: null, labelLength: 0,
      withSite: false, tierSat: null };
    var ns = name.slice(dot + 1), label = name.slice(0, dot);
    var withSite = !!(j.records && j.records.site);
    if (FORGE_DOMAIN_NAMESPACE_SUFFIXES.indexOf(ns) < 0
        || !/^[a-z0-9-]+$/.test(label)
        || label.charAt(0) === '-' || label.slice(-1) === '-'
        || label.indexOf('--') >= 0
        || FORGE_DOMAIN_RESERVED_LABELS.indexOf(label) >= 0) {
      return { name: name, label: label, labelLength: label.length,
        withSite: withSite, tierSat: null };
    }
    return { name: name, label: label, labelLength: label.length,
      withSite: withSite,
      tierSat: forgeDomainClaimFeeSat(label.length) };
  } catch (e) { return null; }
}
/* The exact FORGE service fee (sat) for an inscribe packet, or
   -1 when the (payload, extra) pair is not a lawful fee — every
   caller fails closed on -1. Domain claims: extraServiceFeeSat
   must be exactly the label-length tier and the total is the
   tier (+ 8 KAT flat when a website rides in the claim); the
   per-byte size fee is NOT added (the tier replaced it). Every
   other inscribe keeps the locked model: size fee + a protocol
   extra of exactly 0, 100,000,000 (1 KAT KATLAS plot claim) or
   800,000,000 (8 KAT domain site / studio export). */
export function forgeInscribeServiceFeeSat(payloadBytes, extraServiceFeeSat) {
  var extra = extraServiceFeeSat || 0;
  var claim = forgeParseDomainClaim(payloadBytes);
  if (claim) {
    if (claim.tierSat === null || extra !== claim.tierSat) return -1;
    return claim.tierSat +
      (claim.withSite ? FORGE_DOMAIN_SITE_FEE_SAT : 0);
  }
  if ([0, 100000000, 800000000].indexOf(extra) < 0) return -1;
  return forgeServiceFeeSat(payloadBytes ? payloadBytes.length : 0) + extra;
}
export var FORGE_REVEAL_OVERHEAD_VB = 250;
export var FORGE_FEE_TIERS = [
  { id: 'economy', label: 'Economy', targetBlocks: 3, satPerVb: null },
  { id: 'normal', label: 'Normal', targetBlocks: 2, satPerVb: null },
  { id: 'fast', label: 'Fast', targetBlocks: 1, satPerVb: null }];
export function forgeSetLiveFeeTiers(tiers) {
  if (!Array.isArray(tiers)) return false;
  var ok = false;
  for (var i = 0; i < FORGE_FEE_TIERS.length; i++) {
    for (var j = 0; j < tiers.length; j++) {
      if (tiers[j] && tiers[j].id === FORGE_FEE_TIERS[i].id) {
        var r = Number(tiers[j].satPerVb);
        FORGE_FEE_TIERS[i].satPerVb =
          isFinite(r) && r > 0 && r <= 1000 ? r : null;
        if (FORGE_FEE_TIERS[i].satPerVb !== null) ok = true;
      }
    }
  }
  return ok;
}
export var FORGE_CUSTOM_MIN = 0.1;
export var FORGE_CUSTOM_MAX = 1000;

export function forgeTierRate(tierId, customSatPerVb) {
  if (tierId === 'custom') {
    var r = Number(customSatPerVb);
    if (!isFinite(r) || r < FORGE_CUSTOM_MIN || r > FORGE_CUSTOM_MAX) {
      var e = new Error('FEE_RATE_INVALID');
      e.code = 'FEE_RATE_INVALID';
      e.detail = 'custom rate must be ' + FORGE_CUSTOM_MIN + ' to ' +
        FORGE_CUSTOM_MAX + ' Katoshi/vB — nothing signed';
      throw e;
    }
    return r;
  }
  for (var i = 0; i < FORGE_FEE_TIERS.length; i++) {
    if (FORGE_FEE_TIERS[i].id === tierId) {
      if (FORGE_FEE_TIERS[i].satPerVb === null) {
        var e3 = new Error('FEE_ESTIMATE_UNAVAILABLE');
        e3.code = 'FEE_ESTIMATE_UNAVAILABLE';
        e3.detail = 'live mempool fee estimate not loaded yet — ' +
          'wait for the gateway estimate or choose Custom; nothing signed';
        throw e3;
      }
      return FORGE_FEE_TIERS[i].satPerVb;
    }
  }
  var e2 = new Error('FEE_TIER_INVALID');
  e2.code = 'FEE_TIER_INVALID';
  e2.detail = 'choose Economy, Normal, Fast or Custom — nothing signed';
  throw e2;
}
export function forgeCommitVsize(inputCount, outputCount) {
  var n = Math.max(1, Math.floor(inputCount) || 1);
  var m = Math.max(1, Math.floor(outputCount) || 2);
  return Math.ceil(10.5 + 57.5 * n + 43 * m);
}
export function forgeRevealVsize(payloadBytes) {
  var b = Math.max(0, Math.floor(payloadBytes) || 0);
  return Math.ceil(b / 4) + FORGE_REVEAL_OVERHEAD_VB;
}
export function forgeFormatSat(sat) {
  var s = String(Math.round(sat)), out = '';
  while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
  return s + out;
}
export function forgeFormatKat(sat) {
  var whole = Math.floor(sat / 100000000);
  var frac = String(Math.round(sat % 100000000));
  while (frac.length < 8) frac = '0' + frac;
  return whole + '.' + frac;
}
export function forgeEstimateInscribe(payloadBytes, satPerVb, inputCount) {
  var bytes = Math.max(0, Math.floor(payloadBytes) || 0);
  var rate = forgeTierRate('custom', satPerVb);
  var commitVb = forgeCommitVsize(inputCount || 1, 3);
  var revealVb = forgeRevealVsize(bytes);
  var commitFeeSat = Math.ceil(commitVb * rate);
  var revealFeeSat = Math.ceil(revealVb * rate);
  var serviceFeeSat = forgeServiceFeeSat(bytes);
  var totalSat = commitFeeSat + revealFeeSat + FORGE_POSTAGE_SAT +
    serviceFeeSat;
  return { kind: 'inscribe', payloadBytes: bytes, satPerVb: rate,
    serviceFeeSat: serviceFeeSat,
    commitVsize: commitVb, revealVsize: revealVb,
    totalVsize: commitVb + revealVb, commitFeeSat: commitFeeSat,
    revealFeeSat: revealFeeSat, networkFeeSat: commitFeeSat + revealFeeSat,
    postageSat: FORGE_POSTAGE_SAT, reserveSat: FORGE_POSTAGE_SAT + revealFeeSat,
    totalSat: totalSat, totalKat: forgeFormatKat(totalSat),
    estimateOnly: false };
}
export function forgeEstimateEtch(name, satPerVb, inputCount) {
  var clean = String(name || '').trim();
  var rate = forgeTierRate('custom', satPerVb);
  var nameLength = clean.length;
  var nameVarintBytes = Math.ceil(nameLength * 5 / 7);
  /* OP_RETURN + OP_13 magic + push prefix (3) + name varint +
     14 B allowance for flags/symbol/premine/divisibility/terms
     tag+value pairs. Estimate; packet uses the exact runestone. */
  var runestoneScriptBytes = 3 + nameVarintBytes + 14;
  var opReturnVsize = 9 + runestoneScriptBytes;
  var txVsize = Math.ceil(10.5 + 57.5 * Math.max(1, inputCount || 1) +
    43 * 2 + opReturnVsize); /* destination + forge-fee outputs */
  var networkFeeSat = Math.ceil(txVsize * rate);
  var totalSat = networkFeeSat + FORGE_POSTAGE_SAT +
    FORGE_ETCH_SERVICE_SAT;
  return { kind: 'etch', name: clean, nameLength: nameLength,
    serviceFeeSat: FORGE_ETCH_SERVICE_SAT,
    satPerVb: rate, runestoneScriptBytes: runestoneScriptBytes,
    opReturnVsize: opReturnVsize, txVsize: txVsize,
    totalVsize: txVsize, networkFeeSat: networkFeeSat,
    postageSat: FORGE_POSTAGE_SAT, totalSat: totalSat,
    totalKat: forgeFormatKat(totalSat), estimateOnly: true };
}
export function forgeFeeLines(est) {
  var head = 'FORGE fee (locked: inscribe 0.05 KAT/KB + network; etch 0.001 KAT flat + network): ' +
    est.satPerVb + ' Katoshi/vB';
  if (est.kind === 'etch') {
    return [head + ' · ESTIMATE (1 input) — exact fee recomputed in the signing packet',
      'KatRune name: ' + (est.name || '(none)') + ' (' + est.nameLength +
        ' chars) · runestone OP_RETURN script ~' +
        est.runestoneScriptBytes + ' B = ' + est.opReturnVsize + ' vB',
      'Etch tx ~' + est.txVsize + ' vB (1 input + OP_RETURN + postage ' +
        'output; single-tx etch, no name-commitment tx)',
      'Service fee 0.001 KAT flat (' + forgeFormatSat(est.serviceFeeSat) +
        ' Katoshi) + network fee ' + forgeFormatSat(est.networkFeeSat) +
        ' Katoshi + postage ' + est.postageSat + ' Katoshi = ' +
        forgeFormatSat(est.totalSat) +
        ' Katoshi (' + est.totalKat + ' KAT testnet, no USD price)'];
  }
  return [head,
    'File size: ' + forgeFormatSat(est.payloadBytes) + ' bytes · commit ' +
      est.commitVsize + ' vB + reveal ' + forgeFormatSat(est.revealVsize) +
      ' vB (payload/4 witness discount + ' + FORGE_REVEAL_OVERHEAD_VB +
      ' vB overhead) = ' + forgeFormatSat(est.totalVsize) + ' vB',
    'FORGE service fee 0.05 KAT/KB: ' + forgeFormatSat(est.serviceFeeSat) +
      ' Katoshi (' + forgeFormatKat(est.serviceFeeSat) + ' KAT) + commit network fee ' +
      forgeFormatSat(est.commitFeeSat) + ' Katoshi + reveal network fee ' +
      forgeFormatSat(est.revealFeeSat) + ' Katoshi + postage ' + est.postageSat +
      ' Katoshi = ' + forgeFormatSat(est.totalSat) + ' Katoshi (' + est.totalKat +
      ' KAT testnet, no USD price)'];
}
export function forgeTierLines(payloadBytes) {
  var lines = [];
  for (var i = 0; i < FORGE_FEE_TIERS.length; i++) {
    var t = FORGE_FEE_TIERS[i];
    if (t.satPerVb === null) {
      lines.push(t.label + ': UNKNOWN — live mempool estimate not loaded');
      continue;
    }
    var est = forgeEstimateInscribe(payloadBytes, t.satPerVb);
    lines.push(t.label + ' ' + t.satPerVb + ' Katoshi/vB (live, ~' +
      t.targetBlocks + ' block' + (t.targetBlocks > 1 ? 's' : '') + '): ' +
      forgeFormatSat(est.totalSat) + ' Katoshi (' + est.totalKat + ' KAT)');
  }
  return lines;
}
