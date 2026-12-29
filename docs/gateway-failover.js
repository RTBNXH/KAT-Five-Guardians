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
   buy/broadcast (fail-closed). Testnet only — mainnet not live. */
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

  function crossCheck(probes, opts) {
    opts = opts || {};
    var nowSec = opts.nowSec || Math.floor(Date.now() / 1000);
    probes = Array.isArray(probes) ? probes : [];
    /* Re-validate defensively: a probe marked ok with a malformed
       status (null height, bad hash/genesis, ...) never counts. */
    var good = probes.filter(function (p) { return p && p.ok && !statusInvalidReason(p); });
    var primary = probes.filter(function (p) { return p && p.primary; })[0] || null;
    var primaryGood = !!(primary && primary.ok && !statusInvalidReason(primary));
    var state = { probes: probes, primary: primary, state: 'down', blockBuyBroadcast: true,
      blockReason: 'no gateway reachable', crossChecked: false,
      checkedAtSec: nowSec, validUntilSec: null,
      label: 'ALL GATEWAYS UNREACHABLE' };
    /* Readable = valid status even if its witness did not verify:
       enough to label read failover, never enough to unblock. */
    var readable = probes.filter(function (p) { return p && !statusInvalidReason(p); });
    if (!readable.length) return state;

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
      state.label = 'GATEWAYS DISAGREE — data unverified, buy/broadcast blocked';
      return state;
    }

    if (!primaryGood) {
      state.state = 'single-source';
      state.blockReason = 'primary gateway unreachable or invalid status' +
        (primary && primary.error ? ' (' + primary.error + ')' : '') +
        ' — buy/broadcast is primary-only';
      state.label = 'PRIMARY DOWN — read failover to ' + (good[0] || readable[0]).id + ' (DEGRADED PARITY), buy/broadcast blocked';
      return state;
    }
    if (primary.indexerLag > RULES.maxIndexerLag) {
      state.state = 'single-source';
      state.blockReason = 'primary indexer lag ' + primary.indexerLag + ' > ' + RULES.maxIndexerLag;
      state.label = 'PRIMARY INDEXER LAGGING — buy/broadcast blocked';
      return state;
    }

    var qualifying = good.filter(function (p) {
      return qualifyingSecondary(p, primary, nowSec);
    });
    if (!qualifying.length) {
      state.state = 'single-source';
      var sec = probes.filter(function (p) { return p && !p.primary; });
      var why = sec.map(function (p) {
        return p.id + ': ' + (p.error ||
          (p.witness ? 'witness ' + p.witness.status + ' (' + p.witness.reason + ')'
                     : 'no witness'));
      }).join('; ');
      state.blockReason = 'no VERIFIED secondary witness cross-check' +
        (why ? ' — ' + why : '');
      state.label = 'NOT CROSS-CHECKED — buy/broadcast blocked until a secondary ' +
        'witness VERIFIES against its status and the primary tip';
      return state;
    }

    state.crossChecked = true;
    state.state = 'agree';
    state.blockBuyBroadcast = false;
    state.blockReason = null;
    state.validUntilSec = Math.min.apply(null,
      qualifying.map(function (p) { return p.witnessExpiresAt; }));
    state.label = (qualifying.length + 1) + ' gateways agree h' + primary.height +
      ' (witness VERIFIED, ' + qualifying.map(function (p) { return p.id; }).join('+') + ')';
    return state;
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
    statusInvalidReason: statusInvalidReason, qualifyingSecondary: qualifyingSecondary,
    crossCheck: crossCheck, assertCanBuyBroadcast: assertCanBuyBroadcast,
    isBroadcastRequest: isBroadcastRequest, installBroadcastGuard: installBroadcastGuard,
    installXhrGuard: installXhrGuard, proveAncestry: proveAncestry,
    headerAncestry: headerAncestry,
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
