/* KAT portal gateway failover / cross-check (2026-12-29).
   Additive client layer: primary AWS gateway + two RAK read-only
   gateways with pinned Ed25519 witness pubkeys. Reads fail over with
   a visible source label; RAK indexer parity is incomplete (440 vs
   943 inscriptions at install), so non-primary reads are labeled
   DEGRADED PARITY, never presented as complete. Buy/broadcast stays
   primary-only and is blocked on disagreement, lag > 5, or when no
   secondary cross-check passes. Testnet only — mainnet not live. */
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
  var RULES = { timeoutMs: 3000, maxHeightGap: 5, maxIndexerLag: 5 };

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
     means this browser lacks WebCrypto Ed25519 — labeled, never faked. */
  function verifyWitness(gateway, w, nowSec) {
    nowSec = nowSec || Math.floor(Date.now() / 1000);
    if (!w || typeof w !== 'object') return Promise.resolve({ status: 'INVALID', reason: 'no witness' });
    if (w.chain !== 'test') return Promise.resolve({ status: 'INVALID', reason: 'chain not test' });
    if (w.genesisHash !== GENESIS) return Promise.resolve({ status: 'INVALID', reason: 'genesis mismatch' });
    if (w.gateway !== gateway.id) return Promise.resolve({ status: 'INVALID', reason: 'gateway name mismatch' });
    if (!gateway.witnessPubkey || w.pubkey !== gateway.witnessPubkey)
      return Promise.resolve({ status: 'INVALID', reason: 'pubkey not pinned' });
    if (!w.sig) return Promise.resolve({ status: 'INVALID', reason: 'unsigned witness' });
    if (typeof w.expiresAt === 'number' && w.expiresAt < nowSec)
      return Promise.resolve({ status: 'INVALID', reason: 'witness expired' });
    var subtle = global.crypto && global.crypto.subtle;
    if (!subtle || typeof subtle.importKey !== 'function')
      return Promise.resolve({ status: 'UNVERIFIED', reason: 'WebCrypto Ed25519 unavailable' });
    var payload = new TextEncoder().encode(witnessSignedPayload(w));
    return subtle.importKey('raw', hexToBytes(gateway.witnessPubkey), { name: 'Ed25519' }, false, ['verify'])
      .then(function (key) { return subtle.verify({ name: 'Ed25519' }, key, base64ToBytes(w.sig), payload); })
      .then(function (ok) {
        return ok ? { status: 'VERIFIED', reason: 'Ed25519 signature valid' }
                  : { status: 'INVALID', reason: 'Ed25519 signature invalid' };
      })
      .catch(function () { return { status: 'UNVERIFIED', reason: 'WebCrypto Ed25519 unavailable' }; });
  }

  function fetchJson(fetchImpl, url, timeoutMs) {
    var signal = (typeof AbortSignal !== 'undefined' && AbortSignal.timeout)
      ? AbortSignal.timeout(timeoutMs) : undefined;
    return fetchImpl(url, signal ? { signal: signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  function normalizeStatus(gateway, s) {
    var height = (s.height != null ? s.height : s.blocks);
    var indexerHeight = (s.indexerHeight != null ? s.indexerHeight : null);
    return {
      id: gateway.id, base: gateway.base, primary: !!gateway.primary, ok: true,
      chain: s.chain, height: height, bestHash: s.bestHash || s.bestblockhash || null,
      peers: (s.peers != null ? s.peers : s.connectionCount),
      indexerHeight: indexerHeight,
      indexerLag: (s.indexerLag != null ? s.indexerLag
        : (indexerHeight != null && height != null ? height - indexerHeight : null)),
      inscriptions: (s.inscriptions != null ? s.inscriptions : s.inscriptionCount)
    };
  }

  function probeGateway(gateway, fetchImpl, opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs || RULES.timeoutMs;
    return fetchJson(fetchImpl, gateway.base + '/status', timeoutMs).then(function (s) {
      var probe = normalizeStatus(gateway, s);
      if (probe.chain !== 'test') { probe.ok = false; probe.error = 'chain not test'; return probe; }
      if (!gateway.witnessPubkey) { probe.witness = { status: 'NONE', reason: 'primary has no witness endpoint yet' }; return probe; }
      return fetchJson(fetchImpl, gateway.base + '/witness', timeoutMs)
        .then(function (w) { return verifyWitness(gateway, w, opts.nowSec).then(function (v) {
          probe.witness = v; probe.witnessHeight = w.height; probe.witnessHash = w.bestHash;
          if (v.status === 'INVALID') { probe.ok = false; probe.error = 'witness ' + v.reason; }
          return probe;
        }); })
        .catch(function (e) {
          probe.witness = { status: 'UNVERIFIED', reason: 'witness fetch failed: ' + e.message };
          return probe;
        });
    }).catch(function (e) {
      return { id: gateway.id, base: gateway.base, primary: !!gateway.primary, ok: false, error: String(e && e.message || e) };
    });
  }

  function probeAll(fetchImpl, opts) {
    opts = opts || {};
    var list = opts.gateways || GATEWAYS;
    return Promise.all(list.map(function (g) { return probeGateway(g, fetchImpl, opts); }))
      .then(function (probes) { return crossCheck(probes); });
  }

  function crossCheck(probes) {
    var good = probes.filter(function (p) { return p.ok; });
    var primary = probes.filter(function (p) { return p.primary; })[0] || null;
    var state = { probes: probes, primary: primary, state: 'down', blockBuyBroadcast: true,
      blockReason: 'no gateway reachable', crossChecked: false, label: 'ALL GATEWAYS UNREACHABLE' };
    if (!good.length) return state;

    var heights = good.map(function (p) { return p.height; }).filter(function (h) { return h != null; });
    var gap = heights.length ? Math.max.apply(null, heights) - Math.min.apply(null, heights) : 0;
    var sameHeightConflict = false;
    good.forEach(function (a) { good.forEach(function (b) {
      if (a.height != null && a.height === b.height && a.bestHash && b.bestHash && a.bestHash !== b.bestHash)
        sameHeightConflict = true;
    }); });

    if (sameHeightConflict || gap > RULES.maxHeightGap) {
      state.state = 'disagree';
      state.blockReason = sameHeightConflict
        ? 'gateways disagree: different best hash at same height'
        : 'gateways disagree: height gap ' + gap + ' > ' + RULES.maxHeightGap;
      state.label = 'GATEWAYS DISAGREE — data unverified, buy/broadcast blocked';
      return state;
    }

    var secondaries = good.filter(function (p) { return !p.primary; });
    state.crossChecked = !!(primary && primary.ok && secondaries.length);
    state.state = state.crossChecked ? 'agree' : 'single-source';

    if (!primary || !primary.ok) {
      state.blockReason = 'primary gateway unreachable — buy/broadcast is primary-only';
      state.label = 'PRIMARY DOWN — read failover to ' + good[0].id + ' (DEGRADED PARITY), buy/broadcast blocked';
      return state;
    }
    if (primary.indexerLag != null && primary.indexerLag > RULES.maxIndexerLag) {
      state.blockReason = 'primary indexer lag ' + primary.indexerLag + ' > ' + RULES.maxIndexerLag;
      state.label = 'PRIMARY INDEXER LAGGING — buy/broadcast blocked';
      return state;
    }
    if (!state.crossChecked) {
      state.blockReason = 'no secondary gateway cross-check available';
      state.label = 'SINGLE GATEWAY — NOT CROSS-CHECKED, buy/broadcast blocked until a secondary answers';
      return state;
    }
    state.blockBuyBroadcast = false;
    state.blockReason = null;
    var verified = secondaries.some(function (p) { return p.witness && p.witness.status === 'VERIFIED'; });
    state.label = good.length + ' gateways agree h' + primary.height +
      (verified ? ' (witness VERIFIED)' : ' (witness UNVERIFIED in this browser)');
    return state;
  }

  function assertCanBuyBroadcast(state) {
    if (!state)
      throw new Error('Buy/broadcast blocked: gateway cross-check has not completed yet. ' +
        'Testnet only — mainnet not live.');
    if (state.blockBuyBroadcast)
      throw new Error('Buy/broadcast blocked: ' + state.blockReason + '. Testnet only — mainnet not live.');
    return true;
  }

  /* Broadcast guard: every portal POST to /api/tx/broadcast (market
     buy, forge commit/reveal, wallet send, publish) passes through
     fetch, so gating here covers handlers that were not individually
     wired. Blocked broadcasts get a synthetic 403 JSON refusal in
     the shape handlers already parse ({ok:false,error}) — nothing is
     sent. GETs and non-broadcast POSTs pass through untouched. */
  function isBroadcastRequest(url, init) {
    var method = (init && init.method) || 'GET';
    return String(method).toUpperCase() === 'POST' &&
      String(url).indexOf('/api/tx/broadcast') !== -1;
  }

  function installBroadcastGuard(fetchImpl) {
    if (!fetchImpl || fetchImpl.__katBroadcastGuard) return fetchImpl;
    var guarded = function (url, init) {
      if (isBroadcastRequest(url, init)) {
        try { assertCanBuyBroadcast(global.__katGatewayFailover); }
        catch (e) {
          var body = JSON.stringify({ ok: false, error: e.message, reason: e.message });
          if (typeof Response === 'function')
            return Promise.resolve(new Response(body,
              { status: 403, headers: { 'Content-Type': 'application/json' } }));
          return Promise.reject(e);
        }
      }
      return fetchImpl(url, init);
    };
    guarded.__katBroadcastGuard = true;
    guarded.__katOriginalFetch = fetchImpl;
    return guarded;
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
    el.textContent = 'Gateways: ' + state.label + ' · Testnet only — mainnet not live';
    el.style.cssText = 'padding:6px 10px;font:12px monospace;' +
      (state.state === 'disagree' || state.state === 'down'
        ? 'background:#4a0d0d;color:#ffd7d7'
        : state.blockBuyBroadcast ? 'background:#4a380d;color:#ffe9b0'
        : 'background:#0d3a1a;color:#c8ffd7');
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
    crossCheck: crossCheck, assertCanBuyBroadcast: assertCanBuyBroadcast,
    isBroadcastRequest: isBroadcastRequest, installBroadcastGuard: installBroadcastGuard,
    readWithFailover: readWithFailover, renderBadge: renderBadge, start: start };

  global.KatGatewayFailover = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && global.fetch) {
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', function () { start(); });
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
