/* KAT portal gateway failover / cross-check (2026-12-29).
   Additive client layer: primary AWS gateway + two RAK read-only
   gateways with pinned Ed25519 witness pubkeys. Reads fail over with
   a visible source label; RAK indexer parity is incomplete (440 vs
   943 inscriptions at install), so non-primary reads are labeled
   DEGRADED PARITY, never presented as complete. Buy/broadcast stays
   primary-only and is blocked on disagreement, lag > 5, or when no
   secondary cross-check passes. F11 (2026-12-29 audit): unblock
   ONLY when a secondary witness is VERIFIED Ed25519, unexpired,
   genesis-correct, and its signed height/hash exactly equals that
   gateway's /status height/hash, the primary /status is fully valid
   (numeric height, 64-hex hash, genesis correct, indexer lag known
   and <= 5, height gap vs the qualifying secondary <= 5), and the
   two tips agree: same height + same hash, or different heights
   with ancestry proven by the signed witness header (secondary
   exactly primary+1; RAK /block/<h> is 404 live) or a
   /block/<height> hash lookup. A passing agreement older than
   30s is re-probed immediately before broadcast (F22 race).
   UNVERIFIED / witness fetch failure / INVALID / expired / stale /
   malformed status or witness / unproven ancestry all block
   buy/broadcast (fail-closed). Testnet only — mainnet not live.
   KAT-2026-069 badge taxonomy (exact reason always shown):
   CROSS-CHECKED = primary + EVERY configured secondary witness
   VERIFIED and agreeing; PARTIAL = primary + some but not all
   secondaries VERIFIED/agreeing (e.g. gateway2 down, gateway3
   verified — buy/broadcast still allowed on that one verified
   cross-check, never labeled full agreement); DEGRADED = no
   qualifying cross-check / primary down or lagging / disagreement
   / stale / tampered witness, buy/broadcast blocked. The primary
   node's P2P peer count is reported separately from the gateway
   count — peers are node connections, not gateways. */
(function (global) {
  'use strict';

  var GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
  var GATEWAYS = [
    { id: 'gateway1', base: 'https://gateway.8ie8ieengine.xyz', primary: true, witnessPubkey: null },
    { id: 'gateway2', base: 'https://gateway2.8ie8ieengine.xyz', primary: false,
      witnessPubkey: 'de61b69009e0e3f63ff15b90df22b7123809be73f6abbbaa4560f1370a4d8433' },
    { id: 'gateway3', base: 'https://gateway3.8ie8ieengine.xyz', primary: false,
      witnessPubkey: '2892389f35abb4155dd6484aef5769717d84e735661a14166df53c9520164992' }
  ];
  var RULES = { timeoutMs: 3000, maxHeightGap: 5, maxIndexerLag: 5,
    maxStateAgeSec: 180, witnessClockSkewSec: 300,
    broadcastReprobeAgeSec: 30 };

  function canonicalJson(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
    return '{' + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ':' + canonicalJson(value[k]);
    }).join(',') + '}';
  }

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  function base64ToBytes(b64) {
    if (typeof atob === 'function') {
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  function isHex64(v) { return typeof v === 'string' && /^[0-9a-fA-F]{64}$/.test(v); }
  function isHeight(v) { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0; }
  function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  /* F11: every /status that counts toward unblocking must be fully
     well-formed. Returns a reason string, or null when valid.
     Primary must carry genesisHash === GENESIS (its /status does;
     null while the node has not answered block 0 yet = invalid).
     A secondary's genesis is proven by its signed witness, so its
     /status genesisHash is enforced only when present — but the
     witness tip must equal the status tip (checked in probeGateway
     and again in crossCheck), which binds status to that genesis. */
  function statusInvalidReason(p) {
    if (!isPlainObject(p)) return 'status not an object';
    if (p.chain !== 'test') return 'chain not test';
    if (!isHeight(p.height)) return 'height missing/not a non-negative integer';
    if (!isHex64(p.bestHash)) return 'bestHash missing/not 64-hex';
    if (p.primary) {
      if (p.genesisHash !== GENESIS) return 'primary genesisHash missing/mismatch';
    } else if (p.genesisHash != null && p.genesisHash !== GENESIS) {
      return 'genesisHash mismatch';
    }
    if (p.indexerLag != null &&
        !(typeof p.indexerLag === 'number' && Number.isFinite(p.indexerLag) && p.indexerLag >= 0))
      return 'indexerLag malformed';
    if (p.primary && p.indexerLag == null) return 'primary indexerLag unknown';
    return null;
  }

  /* Signed fields are everything except sig/pubkey/sigAlg, matching the
     RAK gateway witness_obj(): canonical JSON, sorted keys, compact. */
  function witnessSignedPayload(w) {
    var copy = {};
    Object.keys(w).forEach(function (k) {
      if (k !== 'sig' && k !== 'pubkey' && k !== 'sigAlg') copy[k] = w[k];
    });
    return canonicalJson(copy);
  }

  /* Returns {status: VERIFIED|UNVERIFIED|INVALID, reason}. UNVERIFIED
     means this browser lacks WebCrypto Ed25519 — labeled, never
     faked, and (F11) it blocks buy/broadcast exactly like INVALID:
     only VERIFIED can unblock. Malformed fields are INVALID, never
     silently skipped: height/bestHash shape, numeric observedAt /
     expiresAt with expiresAt in the future, 64-byte base64 sig. */
  function verifyWitness(gateway, w, nowSec) {
    nowSec = nowSec || Math.floor(Date.now() / 1000);
    var invalid = function (reason) { return Promise.resolve({ status: 'INVALID', reason: reason }); };
    if (!isPlainObject(w)) return invalid('no witness');
    if (w.chain !== 'test') return invalid('chain not test');
    if (w.genesisHash !== GENESIS) return invalid('genesis mismatch');
    if (w.gateway !== gateway.id) return invalid('gateway name mismatch');
    if (!isHeight(w.height)) return invalid('witness height missing/not a non-negative integer');
    if (!isHex64(w.bestHash)) return invalid('witness bestHash missing/not 64-hex');
    if (!gateway.witnessPubkey || w.pubkey !== gateway.witnessPubkey)
      return invalid('pubkey not pinned');
    if (w.sigAlg != null && w.sigAlg !== 'ed25519-canonical-json')
      return invalid('sigAlg not ed25519-canonical-json');
    if (typeof w.sig !== 'string' || !w.sig) return invalid('unsigned witness');
    var sigBytes;
    try { sigBytes = base64ToBytes(w.sig); } catch (e) { return invalid('sig not base64'); }
    if (sigBytes.length !== 64) return invalid('sig not 64 bytes');
    if (typeof w.observedAt !== 'number' || !Number.isFinite(w.observedAt))
      return invalid('observedAt missing/not numeric');
    if (w.observedAt > nowSec + RULES.witnessClockSkewSec)
      return invalid('observedAt in the future');
    if (typeof w.expiresAt !== 'number' || !Number.isFinite(w.expiresAt))
      return invalid('expiresAt missing/not numeric');
    if (w.expiresAt <= nowSec) return invalid('witness expired');
    var subtle = global.crypto && global.crypto.subtle;
    if (!subtle || typeof subtle.importKey !== 'function')
      return Promise.resolve({ status: 'UNVERIFIED', reason: 'WebCrypto Ed25519 unavailable' });
    var payload = new TextEncoder().encode(witnessSignedPayload(w));
    return subtle.importKey('raw', hexToBytes(gateway.witnessPubkey), { name: 'Ed25519' }, false, ['verify'])
      .then(function (key) { return subtle.verify({ name: 'Ed25519' }, key, sigBytes, payload); },
        function () { return null; }) /* importKey rejection = no Ed25519 here */
      .then(function (ok) {
        if (ok === null) return { status: 'UNVERIFIED', reason: 'WebCrypto Ed25519 unavailable' };
        return ok ? { status: 'VERIFIED', reason: 'Ed25519 signature valid' }
                  : { status: 'INVALID', reason: 'Ed25519 signature invalid' };
      })
      .catch(function () { return { status: 'INVALID', reason: 'Ed25519 verify failed' }; });
  }

  function fetchJson(fetchImpl, url, timeoutMs) {
    var signal = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout)
      ? AbortSignal.timeout(timeoutMs) : undefined;
    return fetchImpl(url, signal ? { signal: signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  /* Phase 2 Sybil/eclipse (KAT-2026-002/028): peer COUNT alone passed
     simulated eclipses. Gateways report peerDiversity from katd
     getpeerinfo; the verdict is recomputed here from the numbers (a
     supplied verdict string is never trusted). Missing/malformed =
     UNKNOWN and blocks value actions exactly like eclipse-risk.
     seedSources is honest: 1 public P2P seed today (AWS anchor;
     gateway2/3 are HTTP witnesses, NOT P2P seeds). */
  var BOOTSTRAP_SEEDS = [
    { kind: 'p2p', host: 'testnet-seed.8ie8ieengine.xyz', port: 19333,
      role: 'public seed (AWS anchor)', public: true },
    { kind: 'p2p', host: '3.143.3.104', port: 19333,
      role: 'same anchor, IP fallback — not a second seed', public: true },
    { kind: 'http-witness', host: 'gateway.8ie8ieengine.xyz',
      role: 'gateway1 HTTP primary (unsigned)', public: true },
    { kind: 'http-witness', host: 'gateway2.8ie8ieengine.xyz',
      role: 'gateway2 HTTP witness (RAK Node1) — NOT a P2P seed', public: true },
    { kind: 'http-witness', host: 'gateway3.8ie8ieengine.xyz',
      role: 'gateway3 HTTP witness (RAK Node2) — NOT a P2P seed', public: true },
    { kind: 'p2p-lan', host: '192.168.1.160', port: 19333,
      role: 'RAK Node1 P2P (LAN only)', public: false },
    { kind: 'p2p-lan', host: '192.168.1.223', port: 19333,
      role: 'RAK Node2 P2P (LAN only)', public: false }
  ];
  /* DNS seed stub — NOT live. seed.8ie8ieengine.xyz does not exist;
     keep dnsseed=0 until Ivan creates it over >=2 public P2P seeds in
     distinct failure domains with a fresh crawler. */
  var DNS_SEED_PLAN = { host: 'seed.8ie8ieengine.xyz', live: false };

  function evaluatePeerDiversity(d) {
    var unknown = function (r) { return { verdict: 'unknown', reasons: [r] }; };
    if (!isPlainObject(d))
      return unknown('peer diversity missing (gateway pre-v2.2?)');
    var fields = ['total', 'inbound', 'outbound', 'distinctGroups',
      'largestGroup', 'seedSources'];
    for (var i = 0; i < fields.length; i++) {
      var v = d[fields[i]];
      if (!Number.isSafeInteger(v) || v < 0)
        return unknown('peer diversity field ' + fields[i] + ' missing/malformed');
    }
    if (d.inbound + d.outbound !== d.total || d.distinctGroups > d.total ||
        d.largestGroup > d.total ||
        (d.total > 0 && (d.distinctGroups === 0 || d.largestGroup === 0)))
      return unknown('peer diversity fields inconsistent');
    var asnKnown = d.asnKnown === true;
    if (asnKnown && (!Number.isSafeInteger(d.distinctAsns) ||
        d.distinctAsns < 0 || d.distinctAsns > d.total))
      return unknown('peer diversity ASN fields inconsistent');
    var reasons = [];
    if (d.total < 2)
      reasons.push('only ' + d.total + ' peer(s) — eclipse/partition risk');
    if (d.distinctGroups < 2)
      reasons.push('all peers in one netgroup (/16) — Sybil eclipse risk');
    if (d.outbound < 1 && !(d.inbound >= 3 && d.distinctGroups >= 3))
      reasons.push('no outbound peer and not a diverse seed (inbound ' +
        d.inbound + ', netgroups ' + d.distinctGroups + ')');
    if (d.total >= 4 && d.largestGroup * 4 > d.total * 3)
      reasons.push('one netgroup holds ' + d.largestGroup + '/' + d.total +
        ' peers (>75%)');
    if (asnKnown && d.distinctAsns < 2)
      reasons.push('all peers in one ASN — Sybil eclipse risk');
    if (reasons.length) return { verdict: 'eclipse-risk', reasons: reasons };
    var warnings = [];
    if (!asnKnown)
      warnings.push('ASN diversity unverified (no asmap) — netgroup check only');
    if (d.seedSources < 2)
      warnings.push('single public P2P seed source — bootstrap single ' +
        'point of failure (KAT-2026-056)');
    return { verdict: 'ok', reasons: warnings };
  }

  function normalizeStatus(gateway, s) {
    if (!isPlainObject(s)) s = {};
    var height = (s.height != null ? s.height : s.blocks);
    var indexerHeight = (s.indexerHeight != null ? s.indexerHeight : null);
    var bestHash = s.bestHash || s.bestblockhash || null;
    return {
      id: gateway.id, base: gateway.base, primary: !!gateway.primary, ok: true,
      chain: s.chain, height: height,
      bestHash: (typeof bestHash === 'string' ? bestHash.toLowerCase() : bestHash),
      genesisHash: (s.genesisHash != null ? s.genesisHash : null),
      peers: (s.peers != null ? s.peers : s.connectionCount),
      peerDiversity: (isPlainObject(s.peerDiversity) ? s.peerDiversity : null),
      indexerHeight: indexerHeight,
      indexerLag: (s.indexerLag != null ? s.indexerLag
        : (indexerHeight != null && height != null ? height - indexerHeight : null)),
      inscriptions: (s.inscriptions != null ? s.inscriptions : s.inscriptionCount)
    };
  }

  function probeGateway(gateway, fetchImpl, opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs || RULES.timeoutMs;
    return probeGatewayOnce(gateway, fetchImpl, opts, timeoutMs, false);
  }

  function probeGatewayOnce(gateway, fetchImpl, opts, timeoutMs, retried) {
    return fetchJson(fetchImpl, gateway.base + '/status', timeoutMs).then(function (s) {
      var probe = normalizeStatus(gateway, s);
      var bad = statusInvalidReason(probe);
      if (bad) { probe.ok = false; probe.error = 'invalid status: ' + bad; return probe; }
      if (!gateway.witnessPubkey) { probe.witness = { status: 'NONE', reason: 'primary has no witness endpoint yet' }; return probe; }
      return fetchJson(fetchImpl, gateway.base + '/witness', timeoutMs)
        .then(function (w) { return verifyWitness(gateway, w, opts.nowSec).then(function (v) {
          probe.witness = v;
          if (isPlainObject(w)) {
            probe.witnessHeight = w.height;
            probe.witnessHash = (typeof w.bestHash === 'string' ? w.bestHash.toLowerCase() : w.bestHash);
            probe.witnessExpiresAt = w.expiresAt;
            probe.witnessHeaderHex = (typeof w.headerHex === 'string' ? w.headerHex.toLowerCase() : null);
          }
          /* F11 core: the signed tip must be the status tip. A valid
             signature over some other height/hash proves nothing
             about the /status answers this gateway is serving. */
          if (v.status === 'VERIFIED' &&
              (probe.witnessHeight !== probe.height || probe.witnessHash !== probe.bestHash)) {
            /* Live race (2026-12-29, h4713 status -> h4714 witness):
               a block landing between the /status and /witness
               fetches makes a VERIFIED witness disagree with the
               just-fetched status. Re-probe the pair ONCE; only a
               mismatch that survives the retry is INVALID. */
            if (!retried)
              return probeGatewayOnce(gateway, fetchImpl, opts, timeoutMs, true);
            probe.witness = { status: 'INVALID',
              reason: 'witness tip h' + probe.witnessHeight + '/' + probe.witnessHash +
                ' != status tip h' + probe.height + '/' + probe.bestHash };
            v = probe.witness;
          }
          if (v.status !== 'VERIFIED') { probe.ok = false; probe.error = 'witness ' + v.status + ': ' + v.reason; }
          return probe;
        }); })
        .catch(function (e) {
          /* F11: witness fetch failure blocks, it does not unblock. */
          probe.witness = { status: 'UNVERIFIED', reason: 'witness fetch failed: ' + e.message };
          probe.ok = false; probe.error = 'witness fetch failed: ' + e.message;
          return probe;
        });
    }).catch(function (e) {
      return { id: gateway.id, base: gateway.base, primary: !!gateway.primary, ok: false, error: String(e && e.message || e) };
    });
  }

  /* Ancestry proof for different-height tips (F11, fail-closed):
     ask the HIGHER gateway for /block/<lowerHeight> and require the
     returned hash to equal the lower tip's hash. If the secondary
     is higher and its /block lookup fails, fall back to asking the
     primary for /block/<witnessHash>: the primary indexer holding
     that exact block at the witness height proves the tips share a
     chain. Any fetch failure / malformed answer / mismatch leaves
     ancestryVerified false, and crossCheck blocks. Same-height
     tips need no lookup: hash equality is checked in crossCheck. */
  function blockHashAt(fetchImpl, base, ref, timeoutMs) {
    return fetchJson(fetchImpl, base + '/block/' + ref, timeoutMs).then(function (d) {
      var b = isPlainObject(d) && isPlainObject(d.block) ? d.block : d;
      if (!isPlainObject(b) || !isHeight(b.height) || !isHex64(b.hash)) return null;
      return { height: b.height, hash: b.hash.toLowerCase() };
    }).catch(function () { return null; });
  }

  /* Signed-header ancestry (Phase A live finding 2026-12-29): the
     RAK lightweight gateways serve /status + /witness but /block/<h>
     is 404 live on gateway2/3, so a secondary exactly one block
     ahead could never prove ancestry by lookup and buy/broadcast
     blocked until heights equalised. The witness headerHex is
     inside the Ed25519-signed payload: when the secondary is
     primary+1, ancestry is proven iff SHA256d(header) reversed ==
     the signed bestHash AND the header prev-hash (bytes 4..36,
     reversed for display) == the primary tip hash. Anything else
     (bad shape, no WebCrypto digest, mismatch) proves nothing and
     the /block lookups below still run. Secondary ahead by >1
     still needs a lookup / equalisation — fail-closed. */
  function bytesToHex(bytes) {
    return Array.prototype.map.call(bytes, function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }
  function headerAncestry(primary, secondary) {
    if (secondary.height !== primary.height + 1) return Promise.resolve(false);
    var hex = secondary.witnessHeaderHex;
    if (typeof hex !== 'string' || !/^[0-9a-f]{160}$/.test(hex))
      return Promise.resolve(false);
    var header = hexToBytes(hex);
    var prev = bytesToHex(Array.prototype.slice.call(header, 4, 36).reverse());
    if (prev !== String(primary.bestHash).toLowerCase())
      return Promise.resolve(false);
    var subtle = global.crypto && global.crypto.subtle;
    if (!subtle || typeof subtle.digest !== 'function')
      return Promise.resolve(false);
    return subtle.digest('SHA-256', header)
      .then(function (h1) { return subtle.digest('SHA-256', h1); })
      .then(function (h2) {
        var hash = bytesToHex(Array.prototype.slice.call(new Uint8Array(h2)).reverse());
        return hash === String(secondary.bestHash).toLowerCase();
      })
      .catch(function () { return false; });
  }

  function proveAncestry(primary, secondary, fetchImpl, timeoutMs) {
    if (primary.height === secondary.height) {
      secondary.ancestryVerified = primary.bestHash === secondary.bestHash;
      return Promise.resolve(secondary);
    }
    var lower = primary.height < secondary.height ? primary : secondary;
    var higher = lower === primary ? secondary : primary;
    return headerAncestry(primary, secondary).then(function (byHeader) {
      if (byHeader) { secondary.ancestryVerified = true; return secondary; }
      return blockHashAt(fetchImpl, higher.base, lower.height, timeoutMs);
    }).then(function (b) {
      if (secondary.ancestryVerified === true) return secondary;
      if (b && b.height === lower.height && b.hash === lower.bestHash) {
        secondary.ancestryVerified = true; return secondary;
      }
      if (higher === secondary) {
        return blockHashAt(fetchImpl, primary.base, secondary.bestHash, timeoutMs)
          .then(function (b2) {
            secondary.ancestryVerified = !!(b2 && b2.height === secondary.height &&
              b2.hash === secondary.bestHash);
            return secondary;
          });
      }
      secondary.ancestryVerified = false;
      return secondary;
    });
  }

  function probeAll(fetchImpl, opts) {
    opts = opts || {};
    var list = opts.gateways || GATEWAYS;
    var timeoutMs = opts.timeoutMs || RULES.timeoutMs;
    return Promise.all(list.map(function (g) { return probeGateway(g, fetchImpl, opts); }))
      .then(function (probes) {
        var primary = probes.filter(function (p) { return p.primary && p.ok; })[0] || null;
        var jobs = probes.filter(function (p) { return !p.primary && p.ok; })
          .map(function (p) {
            return primary ? proveAncestry(primary, p, fetchImpl, timeoutMs)
                           : Promise.resolve(p);
          });
        return Promise.all(jobs).then(function () {
          return crossCheck(probes, opts);
        });
      });
  }

  /* A secondary qualifies to unblock ONLY if (F11): status valid,
     witness VERIFIED and unexpired, signed witness tip exactly
     equals its status tip, height gap vs primary <= maxHeightGap,
     and tips agree (same height+hash, or ancestryVerified from the
     /block lookup). Anything else is decoration, not a cross-check. */
  function qualifyingSecondary(p, primary, nowSec) {
    if (!p || p.primary || !p.ok || statusInvalidReason(p)) return false;
    if (!p.witness || p.witness.status !== 'VERIFIED') return false;
    if (typeof p.witnessExpiresAt !== 'number' || p.witnessExpiresAt <= nowSec) return false;
    if (p.witnessHeight !== p.height) return false;
    if (typeof p.witnessHash !== 'string' ||
        p.witnessHash.toLowerCase() !== String(p.bestHash).toLowerCase()) return false;
    if (Math.abs(p.height - primary.height) > RULES.maxHeightGap) return false;
    if (p.height === primary.height)
      return String(p.bestHash).toLowerCase() === String(primary.bestHash).toLowerCase();
    return p.ancestryVerified === true;
  }

  /* Exact per-secondary failure reason (KAT-2026-069): the badge
     must say WHY a secondary did not qualify — down (with the
     fetch error), invalid status, witness status/reason, expiry,
     tip mismatch, height gap, hash conflict, or unproven
     ancestry — never a vague "not cross-checked". */
  function secondaryWhy(p, primary, nowSec) {
    if (!p) return 'not probed';
    if (!p.ok && p.error)
      return /^(invalid status|witness )/.test(p.error) ? p.error : 'down: ' + p.error;
    var bad = statusInvalidReason(p);
    if (bad) return 'invalid status: ' + bad;
    if (!p.witness) return 'no witness';
    if (p.witness.status !== 'VERIFIED')
      return 'witness ' + p.witness.status + ' (' + p.witness.reason + ')';
    if (typeof p.witnessExpiresAt !== 'number' || p.witnessExpiresAt <= nowSec)
      return 'witness expired at ' + p.witnessExpiresAt + ' (now ' + nowSec + ')';
    if (p.witnessHeight !== p.height ||
        typeof p.witnessHash !== 'string' ||
        p.witnessHash.toLowerCase() !== String(p.bestHash).toLowerCase())
      return 'witness tip h' + p.witnessHeight + ' != status tip h' + p.height;
    if (primary && Math.abs(p.height - primary.height) > RULES.maxHeightGap)
      return 'height gap ' + Math.abs(p.height - primary.height) + ' > ' +
        RULES.maxHeightGap + ' vs primary h' + primary.height;
    if (primary && p.height === primary.height &&
        String(p.bestHash).toLowerCase() !== String(primary.bestHash).toLowerCase())
      return 'different best hash at h' + p.height + ' than primary';
    if (primary && p.height !== primary.height && p.ancestryVerified !== true)
      return 'ancestry unproven vs primary h' + primary.height +
        ' (no /block or signed-header proof)';
    return 'not qualifying';
  }

  function crossCheck(probes, opts) {
    opts = opts || {};
    var nowSec = opts.nowSec || Math.floor(Date.now() / 1000);
    probes = Array.isArray(probes) ? probes : [];
    /* Re-validate defensively: a probe marked ok with a malformed
       status (null height, bad hash/genesis, ...) never counts. */
    var good = probes.filter(function (p) { return p && p.ok && !statusInvalidReason(p); });
    var primary = probes.filter(function (p) { return p && p.primary; })[0] || null;
    var primaryGood = !!(primary && primary.ok && !statusInvalidReason(primary));
    var secondaries = probes.filter(function (p) { return p && !p.primary; });
    /* P2P peers belong to a node, not to the gateway set: report
       the primary node's count separately, never merged into the
       "N gateways agree" count. */
    var p2pPeers = (primary && typeof primary.peers === 'number' &&
      Number.isFinite(primary.peers) && primary.peers >= 0) ? primary.peers : null;
    var peersSuffix = ' · P2P peers (primary node, not gateways): ' +
      (p2pPeers === null ? 'UNKNOWN' : p2pPeers);
    var state = { probes: probes, primary: primary, state: 'down', blockBuyBroadcast: true,
      blockReason: 'no gateway reachable', crossChecked: false, partial: false,
      badge: 'DEGRADED', reason: 'no gateway reachable',
      qualifying: [], expectedSecondaries: secondaries.length,
      p2pPeers: p2pPeers,
      gateways: probes.map(function (p) { return p && { id: p.id, ok: !!p.ok,
        height: (typeof p.height === 'number' ? p.height : null),
        peers: (typeof p.peers === 'number' ? p.peers : null),
        witness: p.witness ? p.witness.status : null,
        error: p.error || null }; }),
      checkedAtSec: nowSec, validUntilSec: null,
      label: 'DEGRADED — no gateway reachable' + peersSuffix };
    var finish = function () {
      state.label = state.badge + ' — ' + state.reason + peersSuffix;
      return state;
    };
    /* Readable = valid status even if its witness did not verify:
       enough to label read failover, never enough to unblock. */
    var readable = probes.filter(function (p) { return p && !statusInvalidReason(p); });
    if (!readable.length) {
      state.reason = 'no gateway reachable' + (probes.length
        ? ' — ' + probes.map(function (p) {
            return p.id + ': ' + (p.error || 'invalid status'); }).join('; ') : '');
      state.blockReason = state.reason;
      return finish();
    }

    var heights = good.map(function (p) { return p.height; });
    var gap = heights.length ? Math.max.apply(null, heights) - Math.min.apply(null, heights) : 0;
    var sameHeightConflict = false;
    good.forEach(function (a) { good.forEach(function (b) {
      if (a.height === b.height &&
          String(a.bestHash).toLowerCase() !== String(b.bestHash).toLowerCase())
        sameHeightConflict = true;
    }); });

    if (sameHeightConflict || gap > RULES.maxHeightGap) {
      state.state = 'disagree';
      state.blockReason = sameHeightConflict
        ? 'gateways disagree: different best hash at same height'
        : (primaryGood && primary.height === Math.min.apply(null, heights)
            ? 'primary stale: height gap ' + gap + ' > ' + RULES.maxHeightGap
            : 'gateways disagree: height gap ' + gap + ' > ' + RULES.maxHeightGap);
      state.reason = state.blockReason + ' — data unverified, buy/broadcast blocked';
      return finish();
    }

    if (!primaryGood) {
      state.state = 'degraded';
      state.blockReason = 'primary gateway unreachable or invalid status' +
        (primary && primary.error ? ' (' + primary.error + ')' : '') +
        ' — buy/broadcast is primary-only';
      state.reason = state.blockReason + '; read failover to ' +
        (good[0] || readable[0]).id + ' (DEGRADED PARITY)';
      return finish();
    }
    if (primary.indexerLag > RULES.maxIndexerLag) {
      state.state = 'degraded';
      state.blockReason = 'primary indexer lag ' + primary.indexerLag + ' > ' + RULES.maxIndexerLag;
      state.reason = state.blockReason + ' — buy/broadcast blocked';
      return finish();
    }

    var qualifying = good.filter(function (p) {
      return qualifyingSecondary(p, primary, nowSec);
    });
    state.qualifying = qualifying.map(function (p) { return p.id; });
    if (!qualifying.length) {
      state.state = 'degraded';
      var why = secondaries.map(function (p) {
        return p.id + ': ' + secondaryWhy(p, primary, nowSec);
      }).join('; ');
      state.blockReason = 'no VERIFIED secondary witness cross-check' +
        (why ? ' — ' + why : '');
      state.reason = state.blockReason + ' — buy/broadcast blocked';
      return finish();
    }

    /* Eclipse gate (fail-closed): primary node diversity must be ok
       AND at least one qualifying secondary's node diversity ok.
       UNKNOWN (pre-v2.2 gateway) blocks exactly like eclipse-risk. */
    var primaryDiv = evaluatePeerDiversity(primary.peerDiversity);
    var qualifyingDiv = qualifying.map(function (p) {
      return { id: p.id, div: evaluatePeerDiversity(p.peerDiversity) };
    });
    state.peerDiversity = { primary: primaryDiv, secondaries: qualifyingDiv };
    var divOk = qualifyingDiv.filter(function (q) {
      return q.div.verdict === 'ok'; });
    if (primaryDiv.verdict !== 'ok' || !divOk.length) {
      state.state = 'degraded';
      var divWhy = [];
      if (primaryDiv.verdict !== 'ok')
        divWhy.push(primary.id + ' peer diversity ' +
          primaryDiv.verdict.toUpperCase() + ': ' +
          primaryDiv.reasons.join('; '));
      if (!divOk.length)
        divWhy.push(qualifyingDiv.map(function (q) {
          return q.id + ' peer diversity ' + q.div.verdict.toUpperCase() +
            ': ' + q.div.reasons.join('; '); }).join('; '));
      state.blockReason = 'eclipse check failed — ' + divWhy.join('; ');
      state.reason = state.blockReason + ' — buy/broadcast blocked';
      return finish();
    }

    state.crossChecked = true;
    state.blockBuyBroadcast = false;
    state.blockReason = null;
    state.validUntilSec = Math.min.apply(null,
      qualifying.map(function (p) { return p.witnessExpiresAt; }));
    if (qualifying.length >= secondaries.length) {
      state.state = 'agree';
      state.partial = false;
      state.badge = 'CROSS-CHECKED';
      state.reason = [primary.id].concat(state.qualifying).join('+') +
        ' agree h' + primary.height + ' (witness VERIFIED: ' +
        state.qualifying.join('+') + ')';
    } else {
      /* PARTIAL is honest, not full: name the verified secondary
         AND the exact reason each other secondary is missing. */
      state.state = 'partial';
      state.partial = true;
      state.badge = 'PARTIAL';
      var missing = secondaries.filter(function (p) {
        return state.qualifying.indexOf(p.id) === -1;
      }).map(function (p) {
        return p.id + ' ' + secondaryWhy(p, primary, nowSec);
      }).join('; ');
      state.reason = state.qualifying.join('+') +
        ' witness VERIFIED and agrees h' + primary.height + '; ' + missing +
        ' (' + qualifying.length + ' of ' + secondaries.length +
        ' secondaries verified; buy/broadcast allowed on the verified ' +
        'cross-check, not full agreement)';
    }
    return finish();
  }

  /* Badge text at render time: a passing state that has since
     expired / gone stale must read DEGRADED with the exact
     reason, not keep showing its old CROSS-CHECKED/PARTIAL. */
  function badgeLabel(state, nowSec) {
    nowSec = nowSec || Math.floor(Date.now() / 1000);
    if (!state) return 'DEGRADED — gateway cross-check has not completed yet';
    if (!state.blockBuyBroadcast) {
      if (typeof state.validUntilSec !== 'number' || state.validUntilSec <= nowSec)
        return 'DEGRADED — secondary witness expired at ' + state.validUntilSec +
          ' (now ' + nowSec + ') — buy/broadcast blocked until re-verification';
      if (typeof state.checkedAtSec !== 'number' ||
          nowSec - state.checkedAtSec > RULES.maxStateAgeSec)
        return 'DEGRADED — gateway cross-check stale (checked ' +
          (nowSec - state.checkedAtSec) + 's ago, limit ' + RULES.maxStateAgeSec +
          's) — buy/broadcast blocked until re-verification';
    }
    return state.label;
  }

  function assertCanBuyBroadcast(state) {
    if (!state)
      throw new Error('Buy/broadcast blocked: gateway cross-check has not completed yet. ' +
        'Testnet only — mainnet not live.');
    if (state.blockBuyBroadcast)
      throw new Error('Buy/broadcast blocked: ' + state.blockReason + '. Testnet only — mainnet not live.');
    /* A passing state goes stale: witness expiry and probe age both
       re-block until the next 60s poll re-verifies (F11). */
    var nowSec = Math.floor(Date.now() / 1000);
    if (typeof state.validUntilSec !== 'number' || state.validUntilSec <= nowSec)
      throw new Error('Buy/broadcast blocked: secondary witness expired or missing — ' +
        'waiting for re-verification. Testnet only — mainnet not live.');
    if (typeof state.checkedAtSec !== 'number' ||
        nowSec - state.checkedAtSec > RULES.maxStateAgeSec)
      throw new Error('Buy/broadcast blocked: gateway cross-check is stale — ' +
        'waiting for re-verification. Testnet only — mainnet not live.');
    return true;
  }

  /* Broadcast guard: every portal POST to /api/tx/broadcast (market
     buy, forge commit/reveal, wallet send, publish) passes through
     fetch, so gating here covers handlers that were not individually
     wired. Blocked broadcasts get a synthetic 403 JSON refusal in
     the shape handlers already parse ({ok:false,error}) — nothing is
     sent. GETs and non-broadcast POSTs pass through untouched. */
  function isBroadcastRequest(url, init) {
    /* Covers fetch(url, {method}), fetch(new Request(url, {method}))
       and fetch(request, {method: override}) — a Request object
       must not slip past with its method hidden in url.method. */
    var method = (init && init.method) || (url && url.method) || 'GET';
    var href = (url && typeof url === 'object' && typeof url.url === 'string')
      ? url.url : String(url);
    return String(method).toUpperCase() === 'POST' &&
      href.indexOf('/api/tx/broadcast') !== -1;
  }

  function broadcastRefusal(e) {
    var body = JSON.stringify({ ok: false, error: e.message, reason: e.message });
    if (typeof Response === 'function')
      return Promise.resolve(new Response(body,
        { status: 403, headers: { 'Content-Type': 'application/json' } }));
    return Promise.reject(e);
  }

  function installBroadcastGuard(fetchImpl) {
    if (!fetchImpl || fetchImpl.__katBroadcastGuard) return fetchImpl;
    var guarded = function (url, init) {
      if (isBroadcastRequest(url, init)) {
        var state = global.__katGatewayFailover;
        try { assertCanBuyBroadcast(state); }
        catch (e) { return broadcastRefusal(e); }
        /* F22 race: a passing poll is not a blank cheque until the
           witness expires. If the agreement is older than
           broadcastReprobeAgeSec, re-probe every gateway NOW and
           re-assert before anything is sent; a disagreement that
           appeared since the poll blocks this broadcast. */
        var ageSec = Math.floor(Date.now() / 1000) - state.checkedAtSec;
        if (ageSec > RULES.broadcastReprobeAgeSec) {
          return probeAll(fetchImpl).then(function (fresh) {
            global.__katGatewayFailover = fresh;
            assertCanBuyBroadcast(fresh);
            return fetchImpl(url, init);
          }).catch(function (e) { return broadcastRefusal(e); });
        }
      }
      return fetchImpl(url, init);
    };
    guarded.__katBroadcastGuard = true;
    guarded.__katOriginalFetch = fetchImpl;
    return guarded;
  }

  /* F22: no portal broadcast uses XHR today, but a future (or
     injected) XHR POST to /api/tx/broadcast must not bypass the
     gate. Synchronous transport, so it asserts on the cached
     state (witness expiry / staleness still enforced) and throws
     before send() puts anything on the wire. */
  function installXhrGuard(XHR) {
    if (!XHR || !XHR.prototype || XHR.prototype.__katBroadcastGuard) return XHR;
    var origOpen = XHR.prototype.open;
    var origSend = XHR.prototype.send;
    XHR.prototype.open = function (method, url) {
      this.__katMethod = method; this.__katUrl = url;
      return origOpen.apply(this, arguments);
    };
    XHR.prototype.send = function () {
      if (isBroadcastRequest(this.__katUrl, { method: this.__katMethod }))
        assertCanBuyBroadcast(global.__katGatewayFailover);
      return origSend.apply(this, arguments);
    };
    XHR.prototype.__katBroadcastGuard = true;
    return XHR;
  }

  /* Read failover for idempotent GETs. Non-primary source is always
     labeled degraded parity: RAK indexers are partial. */
  function readWithFailover(path, fetchImpl, opts) {
    opts = opts || {};
    var list = opts.gateways || GATEWAYS;
    var attempt = function (i, errors) {
      if (i >= list.length) throw new Error('all gateways failed for ' + path + ': ' + errors.join('; '));
      var g = list[i];
      return fetchJson(fetchImpl, g.base + path, opts.timeoutMs || RULES.timeoutMs)
        .then(function (data) {
          return { data: data, source: g.id, degradedParity: !g.primary,
            label: g.primary ? 'source: gateway1 (primary)'
              : 'source: ' + g.id + ' — DEGRADED PARITY (partial indexer, not complete)' };
        })
        .catch(function (e) { return attempt(i + 1, errors.concat(g.id + ': ' + e.message)); });
    };
    return attempt(0, []);
  }

  function renderBadge(state) {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('gw-failover-badge');
    if (!el) {
      el = document.createElement('div');
      el.id = 'gw-failover-badge';
      el.setAttribute('role', 'status');
      var anchor = document.getElementById('gw-trust');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor.nextSibling);
      else if (document.body) document.body.insertBefore(el, document.body.firstChild);
    }
    var text = badgeLabel(state);
    el.textContent = 'Gateways: ' + text + ' · Testnet only — mainnet not live';
    el.style.cssText = 'padding:6px 10px;font:12px monospace;' +
      (text.indexOf('CROSS-CHECKED') === 0 ? 'background:#0d3a1a;color:#c8ffd7'
        : text.indexOf('PARTIAL') === 0 ? 'background:#4a380d;color:#ffe9b0'
        : 'background:#4a0d0d;color:#ffd7d7');
  }

  function start(fetchImpl) {
    fetchImpl = fetchImpl || global.fetch;
    if (typeof document !== 'undefined' && global.fetch)
      global.fetch = installBroadcastGuard(global.fetch);
    var run = function () {
      return probeAll(fetchImpl).then(function (state) {
        global.__katGatewayFailover = state;
        renderBadge(state);
        return state;
      });
    };
    run();
    if (typeof setInterval === 'function') setInterval(run, 60000);
    return run;
  }

  var api = { GENESIS: GENESIS, GATEWAYS: GATEWAYS, RULES: RULES,
    canonicalJson: canonicalJson, witnessSignedPayload: witnessSignedPayload,
    verifyWitness: verifyWitness, probeGateway: probeGateway, probeAll: probeAll,
    statusInvalidReason: statusInvalidReason, qualifyingSecondary: qualifyingSecondary,
    crossCheck: crossCheck, assertCanBuyBroadcast: assertCanBuyBroadcast,
    isBroadcastRequest: isBroadcastRequest, installBroadcastGuard: installBroadcastGuard,
    installXhrGuard: installXhrGuard, proveAncestry: proveAncestry,
    headerAncestry: headerAncestry,
    BOOTSTRAP_SEEDS: BOOTSTRAP_SEEDS, DNS_SEED_PLAN: DNS_SEED_PLAN,
    evaluatePeerDiversity: evaluatePeerDiversity,
    secondaryWhy: secondaryWhy, badgeLabel: badgeLabel,
    readWithFailover: readWithFailover, renderBadge: renderBadge, start: start };

  global.KatGatewayFailover = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && global.fetch) {
    /* Install the broadcast guard NOW, not on DOMContentLoaded:
       fetch-only broadcast handlers (wallet/rune send, explorer
       raw-tx) must be gated from the first possible click, and
       __katGatewayFailover is unset until the first probe lands,
       so the guard blocks (fail-closed) in the meantime. */
    global.fetch = installBroadcastGuard(global.fetch);
    if (typeof global.XMLHttpRequest === 'function')
      installXhrGuard(global.XMLHttpRequest);
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', function () { start(); });
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
