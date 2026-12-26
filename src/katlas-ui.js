/* KATLAS portal tab (2026-12-26): 2D world map, plot claim via
 * FORGE, canvas voxel viewer, build editor, gateway-relay
 * presence — plus the Bitmap-style browse/district cards.
 * Source of truth for the portal's KATLAS panel;
 * tools/build-website.mjs embeds this file verbatim.
 *
 * LOCAL INDEX (2026-12-26, "make KATLAS real"): the deployed
 * gateway does NOT serve /katlas/* yet, so the tab derives
 * everything itself from data the gateway already serves:
 *  - UNLOCK STATE is pure math from chain height (mirror of
 *    src/katlas.js: genesis district = center 10,000 plots open
 *    at KATLAS_LAUNCH_HEIGHT, then +100 plots/block in expanding
 *    square rings, ring order then Y then X).
 *  - CLAIMS/BUILDS are indexed client-side by scanning
 *    GET /inscriptions?limit&offset (full pagination) and
 *    fetching content for JSON/text candidates only, parsed
 *    with the exact src/katlas.js envelope rules (unknown keys
 *    reject, 65,000-byte cap, first confirmed claim wins,
 *    builds valid only from the current owner). Parse results
 *    are cached in localStorage by inscription id + sha256
 *    (content is immutable), so refreshes only fetch new
 *    inscriptions; ownership is always read live from the
 *    fresh list, so transfers move plots exactly like the
 *    gateway registry. A failed rescan keeps the last good
 *    index and labels the map STALE — states are never
 *    invented.
 *  - LISTINGS/PRICES come from GET /markets/listings and
 *    activity sales from GET /markets/trades, matched to
 *    plots by claim inscription id. No price is ever shown
 *    for an unlisted plot.
 *
 * Claim = inscription via the existing FORGE approve -> sign
 * flow: 1 KAT protocol fee (extraServiceFeeSat) + FORGE
 * inscription size fee 0.05 KAT/KB + network. A funded FORGE
 * recovery session turns Claim/Publish into RETRY REVEAL
 * ONLY — a fresh claim is never started over a funded commit.
 * Presence stays a gateway relay (nothing stored, nothing
 * on-chain) and simply shows no visitors until the gateway
 * serves it.
 */
(function () {
  "use strict";
  var GRID = 10000, CAP = 100000000, GLO = 4950, GHI = 5049;
  var LAUNCH = 2671; /* KATLAS_LAUNCH_HEIGHT, mirror src/katlas.js */
  var GENESIS_COUNT = 10000, PER_BLOCK = 100;
  var PLOT_W = 32, PLOT_H = 64, MAX_BYTES = 65000;
  var FEE_SAT = 100000000;
  var FEE_RECIPIENT = "tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
  var COL = { mine: "#f4c542", claimed: "#e10618",
    open: "#1e9e4a", locked: "#101014", pending: "#ff7a00" };
  var PALETTE = [
    [1, "Grass", "#4caf50"], [2, "Dirt", "#8a5a2b"],
    [3, "Stone", "#8d8d93"], [4, "Cobble", "#6e6e73"],
    [5, "Planks", "#b08954"], [6, "Log", "#6b4a26"],
    [7, "Leaves", "#2e7d32"], [8, "Glass", "#bfe9ef"],
    [9, "Sand", "#e3d9a0"], [10, "Brick", "#a34a3a"],
    [11, "Concrete", "#c9c9ce"], [12, "Obsidian", "#241f31"],
    [13, "Gold", "#f4c542"], [14, "Iron", "#d8d8dc"],
    [15, "Neon Red", "#ff1e2d"], [16, "Neon Orange", "#ff7a00"],
    [17, "Neon Green", "#39ff6a"], [18, "Neon Blue", "#29b6ff"],
    [19, "Neon Purple", "#b26bff"], [20, "Neon Pink", "#ff6bd5"],
    [21, "White", "#f5f5f7"], [22, "Black", "#17171a"],
    [23, "Crimson", "#9e1220"], [24, "Royal", "#27408b"]
  ];
  var COLOR = {};
  var BLOCK_IDS = {};
  PALETTE.forEach(function (p) { COLOR[p[0]] = p[2]; BLOCK_IDS[p[0]] = true; });

  function $(id) { return document.getElementById(id); }
  function gw() {
    try {
      if (typeof KAT_GATEWAY === "undefined" || !KAT_GATEWAY) return null;
      var u = new URL(KAT_GATEWAY);
      if (u.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(u.hostname)) return null;
      return KAT_GATEWAY.replace(/\/$/, "");
    } catch (e) { return null; }
  }
  function get(path) {
    var g = gw();
    if (!g) return Promise.resolve({ status: 0, data: null });
    return fetch(g + path, { credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        return r.json().catch(function () { return null; })
          .then(function (d) { return { status: r.status, data: d }; });
      })
      .catch(function () { return { status: 0, data: null }; });
  }
  function getContent(id) {
    var g = gw();
    if (!g) return Promise.resolve(null);
    return fetch(g + "/content/" + encodeURIComponent(id),
      { credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        if (r.status !== 200) return null;
        return r.arrayBuffer();
      })
      .then(function (buf) {
        if (!buf) return null;
        try {
          return new TextDecoder("utf-8", { fatal: true })
            .decode(new Uint8Array(buf));
        } catch (e) { return null; }
      })
      .catch(function () { return null; });
  }
  function post(path, body) {
    var g = gw();
    if (!g) return Promise.resolve({ status: 0, data: null });
    return fetch(g + path, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; })
        .then(function (d) { return { status: r.status, data: d }; });
    }).catch(function () { return { status: 0, data: null }; });
  }
  function account() {
    try {
      return window.__katWallet && window.__katWallet.account
        ? window.__katWallet.account() : null;
    } catch (e) { return null; }
  }
  function forgeRecovery() {
    try {
      return window.__katForge && window.__katForge.recovery
        ? window.__katForge.recovery() : null;
    } catch (e) { return null; }
  }
  function out(lines) {
    var el = $("ka-out");
    if (el) el.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }
  function say(lines) {
    var el = $("ka-ed-out");
    if (el) el.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }

  /* ---- unlock math (exact mirror of src/katlas.js) ---- */
  function ringOf(x, y) {
    var dx = Math.max(GLO - x, 0, x - GHI);
    var dy = Math.max(GLO - y, 0, y - GHI);
    return Math.max(dx, dy);
  }
  function rankOf(n) {
    var x = n % GRID, y = Math.floor(n / GRID), k = ringOf(x, y);
    if (k === 0) return (y - GLO) * 100 + (x - GLO);
    var before = (98 + 2 * k) * (98 + 2 * k);
    var x0 = GLO - k, x1 = GHI + k, y0 = GLO - k, y1 = GHI + k;
    var side = 100 + 2 * k, within;
    if (y === y0) within = x - x0;
    else if (y === y1) within = side + 2 * (side - 2) + (x - x0);
    else within = side + (y - y0 - 1) * 2 + (x === x1 ? 1 : 0);
    return before + within;
  }
  function unlockedCountAt(height) {
    if (!Number.isInteger(height)) return 0;
    var d = height - LAUNCH;
    if (d < 0) return 0;
    return Math.min(CAP, GENESIS_COUNT + d * PER_BLOCK);
  }
  function isUnlockedAt(n, height) {
    if (!Number.isInteger(height)) return false;
    return rankOf(n) < unlockedCountAt(height);
  }
  function unlockHeightOf(n) {
    var rank = rankOf(n);
    if (rank < GENESIS_COUNT) return LAUNCH;
    return LAUNCH + Math.floor((rank - GENESIS_COUNT) / PER_BLOCK) + 1;
  }
  function coordsOf(n) { return { x: n % GRID, y: Math.floor(n / GRID) }; }
  function plotNumber(x, y) { return y * GRID + x; }
  /* Districts: 100x100 tiles aligned so the genesis district
   * is exactly tile (0,0) covering X/Y 4950-5049. */
  function districtOf(x, y) {
    var dx = Math.floor((x - GLO) / 100), dy = Math.floor((y - GLO) / 100);
    return { dx: dx, dy: dy, x0: GLO + dx * 100, y0: GLO + dy * 100,
      name: (dx === 0 && dy === 0) ? "Genesis District"
        : "District " + dx + ", " + dy };
  }

  /* ---- inscription parsing (exact mirror of src/katlas.js) ---- */
  function ctBase(ct) {
    if (typeof ct !== "string") return null;
    return ct.split(";")[0].trim().toLowerCase();
  }
  function validateBuildData(data) {
    if (!Array.isArray(data)) return null;
    var byKey = {}, order = [];
    for (var i = 0; i < data.length; i++) {
      var e = data[i];
      if (!Array.isArray(e) || e.length !== 4) return null;
      var x = e[0], y = e[1], z = e[2], id = e[3];
      if (!Number.isInteger(x) || !Number.isInteger(y)
          || !Number.isInteger(z) || !Number.isInteger(id)) return null;
      if (x < 0 || x >= PLOT_W || z < 0 || z >= PLOT_W
          || y < 0 || y >= PLOT_H) return null;
      if (!BLOCK_IDS[id]) return null;
      var k = x + "," + y + "," + z;
      if (!(k in byKey)) order.push(k);
      byKey[k] = [x, y, z, id];
    }
    return order.map(function (k) { return byKey[k]; });
  }
  /* Parse inscription text as a KATLAS claim/build. Returns
   * {op:'claim',plot} | {op:'build',plot,v,data} | null.
   * Byte length is the raw content length (mirror: >65,000
   * rejects before parsing). */
  function parseInscription(contentType, text, byteLen) {
    var base = ctBase(contentType);
    if (base !== "application/json" && base !== "text/plain") return null;
    if (byteLen === null || byteLen === 0 || byteLen > MAX_BYTES) return null;
    if (typeof text !== "string") return null;
    var j;
    try { j = JSON.parse(text); } catch (e) { return null; }
    if (!j || typeof j !== "object" || Array.isArray(j)) return null;
    if (j.p !== "katlas") return null;
    var keys = Object.keys(j), i, k;
    if (j.op === "claim") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "plot") return null;
      }
      if (!Number.isInteger(j.plot) || j.plot < 0 || j.plot >= CAP) return null;
      return { op: "claim", plot: j.plot };
    }
    if (j.op === "build") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "plot" && k !== "v" && k !== "data") return null;
      }
      if (!Number.isInteger(j.plot) || j.plot < 0 || j.plot >= CAP) return null;
      if (!Number.isInteger(j.v) || j.v < 1 || j.v > 1000000) return null;
      var data = validateBuildData(j.data);
      if (data === null) return null;
      return { op: "build", plot: j.plot, v: j.v, data: data };
    }
    return null;
  }

  /* ---- local index ---- */
  var CACHE_KEY = "katlas_parse_v1";
  var idx = {
    ready: false, stale: false, error: null, scanning: false,
    height: null, registry: new Map(), scanned: 0, total: 0,
    claimedCount: 0, buildCount: 0, updatedAt: 0,
    pending: new Map(), pendingBuildCount: 0, rejectedCount: 0,
    contentFailed: 0,
    listings: new Map(), trades: [], buildData: new Map()
  };
  var parseCache = null; /* id -> [sha256, opCache-or-null] */
  function loadParseCache() {
    if (parseCache) return parseCache;
    parseCache = {};
    try {
      var raw = window.localStorage
        ? window.localStorage.getItem(CACHE_KEY) : null;
      if (raw) {
        var j = JSON.parse(raw);
        if (j && typeof j === "object") parseCache = j;
      }
    } catch (e) { parseCache = {}; }
    return parseCache;
  }
  function saveParseCache() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify(parseCache));
      }
    } catch (e) { /* quota: cache is an optimisation only */ }
  }
  function opToCache(op) {
    if (!op) return null;
    if (op.op === "claim") return { o: "c", p: op.plot };
    return { o: "b", p: op.plot, v: op.v, c: op.data ? op.data.length : 0 };
  }
  function opFromCache(c, inscId) {
    if (!c) return null;
    if (c.o === "c") return { op: "claim", plot: c.p };
    // Build data is not cached (size); it is refetched on
    // demand by buildDataFor(). The registry only needs the
    // envelope + block count until then.
    return { op: "build", plot: c.p, v: c.v, data: null,
      count: c.c || 0, id: inscId };
  }
  function liveOwner(entry) {
    var insc = entry.canonical.inscription;
    if (insc.unbound || insc.burned || insc.lostToFee) return null;
    return insc.owner || null;
  }
  /* Registry build — exact mirror of buildKatlasRegistry
   * (VALIDATED model): number order; a claim counts only when
   * CONFIRMED (integer block height), envelope-valid, and the
   * plot was unlocked AT THE CLAIM'S BLOCK HEIGHT — first
   * valid claim wins, later valid claims are duplicates,
   * locked-at-height claims are rejected (never claim, never
   * block), unconfirmed claims are PENDING (never claimed).
   * Builds count only when confirmed, parked then kept only
   * when creator == final live owner, sorted by (v, number).
   * The returned Map carries .pendingClaims (plot -> list),
   * .pendingBuilds and .rejectedClaims like the canonical. */
  function buildRegistry(records, opsById) {
    var sorted = records.slice().sort(function (a, b) {
      var na = a.number, nb = b.number;
      if (na !== null && nb !== null && na !== nb) return na - nb;
      if (na !== null && nb === null) return -1;
      if (na === null && nb !== null) return 1;
      return ((a.height || 0) - (b.height || 0))
        || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    var registry = new Map(), parked = [];
    var pendingClaims = new Map(), pendingBuilds = [], rejectedClaims = [];
    sorted.forEach(function (insc) {
      var op = opsById[insc.id];
      if (!op) return;
      var confirmed = Number.isInteger(insc.height) && insc.height > 0;
      if (op.op === "build") {
        if (!confirmed) { pendingBuilds.push({ inscription: insc, build: op }); return; }
        parked.push({ inscription: insc, build: op });
        return;
      }
      if (!confirmed) {
        if (!pendingClaims.has(op.plot)) pendingClaims.set(op.plot, []);
        pendingClaims.get(op.plot).push({ inscription: insc, claim: op });
        return;
      }
      if (!isUnlockedAt(op.plot, insc.height)) {
        rejectedClaims.push({ inscription: insc, claim: op,
          reason: "plot-locked-at-claim-height",
          claimHeight: insc.height, unlockHeight: unlockHeightOf(op.plot) });
        return;
      }
      var entry = registry.get(op.plot);
      if (!entry) {
        registry.set(op.plot, { plot: op.plot,
          canonical: { inscription: insc, claim: op },
          duplicates: [], builds: [] });
      } else entry.duplicates.push({ inscription: insc, claim: op });
    });
    parked.forEach(function (pb) {
      var entry = registry.get(pb.build.plot);
      if (!entry) return;
      var owner = liveOwner(entry);
      if (!owner || pb.inscription.creator !== owner) return;
      entry.builds.push(pb);
    });
    registry.forEach(function (entry) {
      entry.builds.sort(function (a, b) {
        return (a.build.v - b.build.v)
          || ((a.inscription.number || 0) - (b.inscription.number || 0));
      });
    });
    registry.pendingClaims = pendingClaims;
    registry.pendingBuilds = pendingBuilds;
    registry.rejectedClaims = rejectedClaims;
    return registry;
  }
  function liveOwnerOf(insc) {
    if (!insc || insc.unbound || insc.burned || insc.lostToFee) return null;
    return insc.owner || null;
  }
  function plotView(n) {
    if (!Number.isInteger(n) || n < 0 || n >= CAP) return null;
    var c = coordsOf(n), h = idx.height;
    var unlocked = h === null ? false : isUnlockedAt(n, h);
    var pendList = idx.pending ? (idx.pending.get(n) || []) : [];
    var pendFirst = pendList.length ? pendList[0].inscription : null;
    var base = { plot: n, x: c.x, y: c.y, ring: ringOf(c.x, c.y),
      unlocked: unlocked, unlockHeight: unlockHeightOf(n),
      district: districtOf(c.x, c.y).name,
      pendingInscriptionId: pendFirst ? pendFirst.id : null,
      pendingOwner: pendFirst ? liveOwnerOf(pendFirst) : null,
      pendingCount: pendList.length };
    var entry = idx.registry.get(n);
    if (!entry) {
      return Object.assign(base, { status: pendList.length ? "pending"
          : unlocked ? "available" : "locked",
        owner: null, claimInscriptionId: null, claimNumber: null,
        claimHeight: null, creator: null, burned: false,
        lostToFee: false, unbound: false, build: null,
        buildHistory: [], duplicateCount: 0 });
    }
    var insc = entry.canonical.inscription;
    var owner = liveOwner(entry);
    var status = insc.unbound ? "unbound" : insc.burned ? "burned"
      : insc.lostToFee ? "lost-to-fee" : owner ? "claimed" : "no-owner";
    var latest = entry.builds.length ? entry.builds[entry.builds.length - 1] : null;
    function buildSummary(b) {
      return { version: b.build.v, inscriptionId: b.inscription.id,
        number: b.inscription.number,
        height: b.inscription.height || null,
        blocks: b.build.data ? b.build.data.length : (b.build.count || 0) };
    }
    return Object.assign(base, { status: status, owner: owner,
      claimInscriptionId: insc.id, claimNumber: insc.number,
      claimHeight: insc.height || null, creator: insc.creator || null,
      burned: !!insc.burned, lostToFee: !!insc.lostToFee,
      unbound: !!insc.unbound,
      build: latest && owner ? buildSummary(latest) : null,
      buildHistory: owner ? entry.builds.map(buildSummary) : [],
      duplicateCount: entry.duplicates.length });
  }
  function ownerPlotsList(address) {
    var mine = [];
    idx.registry.forEach(function (entry) {
      if (liveOwner(entry) === address) mine.push(entry.plot);
    });
    mine.sort(function (a, b) { return a - b; });
    return mine.map(function (n) { return plotView(n); });
  }
  /* Latest build's full block data for viewer/editor: from
   * memory when this session fetched it, else one content
   * fetch of that build inscription. */
  function buildDataFor(n) {
    var entry = idx.registry.get(n);
    if (!entry || !liveOwner(entry) || !entry.builds.length) {
      return Promise.resolve(null);
    }
    var latest = entry.builds[entry.builds.length - 1];
    if (latest.build.data) {
      return Promise.resolve({ plot: n, version: latest.build.v,
        inscriptionId: latest.inscription.id, data: latest.build.data });
    }
    if (idx.buildData.has(latest.inscription.id)) {
      var cached = idx.buildData.get(latest.inscription.id);
      return Promise.resolve(cached ? { plot: n,
        version: latest.build.v, inscriptionId: latest.inscription.id,
        data: cached } : null);
    }
    return getContent(latest.inscription.id).then(function (text) {
      var op = text === null ? null
        : parseInscription(latest.inscription.contentType, text,
            latest.inscription.size);
      var data = op && op.op === "build" && op.plot === n ? op.data : null;
      idx.buildData.set(latest.inscription.id, data);
      if (data) latest.build.data = data;
      return data ? { plot: n, version: latest.build.v,
        inscriptionId: latest.inscription.id, data: data } : null;
    });
  }
  function isCandidate(rec) {
    var base = ctBase(rec.contentType);
    if (base !== "application/json" && base !== "text/plain") return false;
    if (rec.delegate) return false;
    if (rec.contentOversized) return false;
    return Number.isInteger(rec.size) && rec.size > 0 && rec.size <= MAX_BYTES;
  }
  function scanIndex() {
    if (idx.scanning) return idx.scanPromise || Promise.resolve(idx);
    if (!gw()) {
      idx.error = "gateway not configured";
      if (idx.ready) idx.stale = true;
      renderStatus();
      return Promise.resolve(idx);
    }
    idx.scanning = true;
    renderStatus();
    var p = (async function () {
      try {
        var sres = await get("/status");
        if (sres.status !== 200 || !sres.data) {
          throw new Error("status HTTP " + sres.status);
        }
        var height = Number.isInteger(sres.data.indexerHeight)
          ? sres.data.indexerHeight
          : (Number.isInteger(sres.data.height) ? sres.data.height : null);
        if (height === null) throw new Error("status carried no height");
        // Full pagination of the inscription list. The seen-id
        // guard stops the loop if a gateway ignores offset
        // (an unpatched list endpoint returns page 1 forever).
        var records = [], total = null, offset = 0, seenIds = {}, guard = 0;
        while ((total === null || offset < total) && guard++ < 100) {
          var res = await get("/inscriptions?limit=500&offset=" + offset);
          if (res.status !== 200 || !res.data
              || !Array.isArray(res.data.inscriptions)) {
            throw new Error("inscriptions HTTP " + res.status);
          }
          var page = res.data.inscriptions;
          total = Number.isInteger(res.data.total)
            ? res.data.total : res.data.inscriptionCount;
          if (!page.length) break;
          var fresh = 0;
          page.forEach(function (rec) {
            if (!seenIds[rec.id]) { seenIds[rec.id] = true; records.push(rec); fresh++; }
          });
          if (!fresh) break;
          offset += page.length;
          if (!res.data.hasMore && offset >= (total || 0)) break;
          if (page.length < 500 && offset >= (total || 0)) break;
        }
        // Content for candidates only; parse cache by id+sha.
        var cache = loadParseCache();
        var opsById = {}, jobs = [];
        records.forEach(function (rec) {
          if (!isCandidate(rec)) return;
          var hit = cache[rec.id];
          if (hit && hit[0] === rec.sha256) {
            var op = opFromCache(hit[1], rec.id);
            if (op) opsById[rec.id] = op;
            return;
          }
          jobs.push(rec);
        });
        var cursor = 0, contentFailed = 0;
        async function worker() {
          while (cursor < jobs.length) {
            var rec = jobs[cursor++];
            var text = await getContent(rec.id);
            if (text === null) {
              // Unreadable content is a coverage gap, never a
              // "not a KATLAS inscription" verdict: leave it
              // uncached so the next scan retries, and count it
              // for the coverage line.
              contentFailed++;
              continue;
            }
            var op = parseInscription(rec.contentType, text, rec.size);
            cache[rec.id] = [rec.sha256, opToCache(op)];
            if (op) {
              if (op.op === "build") idx.buildData.set(rec.id, op.data);
              opsById[rec.id] = op;
            }
          }
        }
        var workers = [];
        for (var w = 0; w < 6; w++) workers.push(worker());
        await Promise.all(workers);
        saveParseCache();
        idx.registry = buildRegistry(records, opsById);
        idx.pending = idx.registry.pendingClaims || new Map();
        idx.pendingBuildCount = (idx.registry.pendingBuilds || []).length;
        idx.rejectedCount = (idx.registry.rejectedClaims || []).length;
        idx.contentFailed = contentFailed;
        idx.height = height;
        idx.scanned = records.length;
        idx.total = total === null ? records.length : total;
        idx.claimedCount = idx.registry.size;
        var bc = 0;
        idx.registry.forEach(function (e) { bc += e.builds.length; });
        idx.buildCount = bc;
        idx.ready = true; idx.stale = false; idx.error = null;
        idx.updatedAt = Date.now();
      } catch (e) {
        idx.error = (e && e.message) || "scan failed";
        if (idx.ready) idx.stale = true;
      }
      idx.scanning = false;
      renderStatus();
      drawMap();
      if (selected) renderPlotPanel();
      renderBrowse(); renderDistricts(); renderActivity();
      return idx;
    })();
    idx.scanPromise = p;
    return p;
  }
  function loadMarkets() {
    return Promise.all([
      get("/markets/listings"), get("/markets/trades")
    ]).then(function (rs) {
      var l = rs[0], t = rs[1];
      idx.listings = new Map();
      if (l.status === 200 && l.data && Array.isArray(l.data.listings)) {
        l.data.listings.forEach(function (x) {
          if (x && x.status === "active" && x.assetType === "inscription"
              && typeof x.assetId === "string") {
            idx.listings.set(x.assetId, x);
          }
        });
      }
      idx.trades = (t.status === 200 && t.data
        && Array.isArray(t.data.trades)) ? t.data.trades : [];
      renderBrowse(); renderActivity();
    });
  }
  function listingFor(view) {
    if (!view || !view.claimInscriptionId) return null;
    return idx.listings.get(view.claimInscriptionId) || null;
  }
  function fmtKat(sat) {
    var v = sat / 100000000;
    return (Math.round(v * 100000) / 100000).toLocaleString() + " KAT";
  }

  /* ---- state ---- */
  var view = { ox: 4930, oy: 4930, span: 141 };
  var selected = null;
  var busy = false;
  var presenceId = "v" + Math.random().toString(36).slice(2, 10);
  var presenceTimer = null;
  var visitors = [];

  function honestySuffix() {
    return "unlock states computed from block height · claims indexed from inscriptions — "
      + idx.claimedCount.toLocaleString() + " plots indexed";
  }
  function pendingTotal() {
    var t = 0;
    idx.pending.forEach(function (list) { t += list.length; });
    return t;
  }
  function renderStatus() {
    var el = $("ka-status");
    if (!el) return;
    if (idx.ready) {
      var partial = idx.scanned < idx.total;
      el.textContent = "KATLAS · chain height " + idx.height.toLocaleString()
        + " · unlocked " + unlockedCountAt(idx.height).toLocaleString()
        + " / 100,000,000 plots · claimed " + idx.claimedCount.toLocaleString()
        + " · builds " + idx.buildCount
        + (pendingTotal() ? " · " + pendingTotal() + " claims pending confirmation" : "")
        + (idx.rejectedCount ? " · " + idx.rejectedCount
          + " invalid claims rejected (plot locked at claim height)" : "")
        + " · " + honestySuffix()
        + " · inscriptions scanned " + idx.scanned.toLocaleString()
        + " of " + idx.total.toLocaleString()
        + " · through block " + idx.height.toLocaleString()
        + (partial ? " · COVERAGE PARTIAL — plots beyond coverage are not yet indexed" : "")
        + (idx.contentFailed ? " · " + idx.contentFailed
          + " inscription contents unreadable — any claims in them are not yet indexed" : "")
        + (idx.stale ? " · STALE — last good scan kept; rescan failed: " + idx.error : "")
        + (idx.scanning ? " · rescanning…" : "")
        + " · testnet, no value";
    } else if (idx.scanning) {
      el.textContent = "KATLAS indexing — scanning inscriptions from the gateway…";
    } else {
      el.textContent = "KATLAS index unavailable — " + (idx.error || "not loaded yet")
        + ". Nothing is invented; press Refresh to retry.";
    }
  }

  /* ---- map ---- */
  function cellColor(n) {
    var entry = idx.registry.get(n);
    if (entry) {
      var me = account();
      return (me && liveOwner(entry) === me) ? COL.mine : COL.claimed;
    }
    if (idx.pending && idx.pending.has(n)) return COL.pending;
    if (idx.height !== null && rankOf(n) < unlockedCountAt(idx.height)) {
      return COL.open;
    }
    return COL.locked;
  }
  function drawMap() {
    var cv = $("ka-map");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height;
    var s = view.span, cell = W / s;
    ctx.fillStyle = "#0b0b0e";
    ctx.fillRect(0, 0, W, H);
    var step = s > 320 ? Math.ceil(s / 320) : 1;
    var me = account();
    void me;
    for (var gy = view.oy; gy < view.oy + s; gy += step) {
      if (gy < 0 || gy >= GRID) continue;
      for (var gx = view.ox; gx < view.ox + s; gx += step) {
        if (gx < 0 || gx >= GRID) continue;
        var n = gy * GRID + gx;
        ctx.fillStyle = cellColor(n);
        var px = (gx - view.ox) * cell, py = (gy - view.oy) * cell;
        var sz = Math.max(1, cell * step - (cell * step >= 4 ? 1 : 0));
        ctx.fillRect(px, py, sz, sz);
      }
    }
    if (selected) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect((selected.x - view.ox) * cell - 1,
        (selected.y - view.oy) * cell - 1, cell + 2, cell + 2);
    }
    var lbl = $("ka-map-label");
    if (lbl) {
      lbl.textContent = "Map: plots X " + Math.max(0, view.ox) + "–"
        + Math.min(GRID - 1, view.ox + s - 1) + ", Y " + Math.max(0, view.oy)
        + "–" + Math.min(GRID - 1, view.oy + s - 1)
        + " · gold = yours, red = claimed, green = unlocked, dark = locked, orange = claim pending"
        + (idx.ready ? " · " + honestySuffix()
          + (idx.stale ? " · STALE — rescan failed (" + idx.error
            + "); showing last good scan" : "")
          : " · indexing — states unknown until the first scan finishes");
    }
  }
  function setView(ox, oy, span) {
    view.span = Math.max(10, Math.min(2000, Math.round(span)));
    view.ox = Math.max(-view.span + 1, Math.min(GRID - 1, Math.round(ox)));
    view.oy = Math.max(-view.span + 1, Math.min(GRID - 1, Math.round(oy)));
    drawMap();
    renderBrowse();
  }
  function centerOn(x, y, span) {
    var s = span || view.span;
    setView(x - Math.floor(s / 2), y - Math.floor(s / 2), s);
  }
  function mapEventCell(ev) {
    var cv = $("ka-map");
    var r = cv.getBoundingClientRect();
    var sx = (ev.clientX - r.left) / r.width, sy = (ev.clientY - r.top) / r.height;
    var gx = Math.floor(view.ox + sx * view.span);
    var gy = Math.floor(view.oy + sy * view.span);
    if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) return null;
    return gy * GRID + gx;
  }
  function statusText(v) {
    if (!v) return "unknown";
    if (v.status === "claimed") return "claimed";
    if (v.status === "pending") return "claim pending — unconfirmed, not claimed yet";
    if (v.status === "available") return "unlocked — unclaimed";
    if (v.status === "locked") return "locked (unlocks at height "
      + v.unlockHeight.toLocaleString() + ")";
    return v.status;
  }
  function wireMap() {
    var cv = $("ka-map");
    if (!cv) return;
    var drag = null;
    cv.addEventListener("pointerdown", function (ev) {
      drag = { x: ev.clientX, y: ev.clientY, ox: view.ox, oy: view.oy, moved: false };
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!drag) {
        var hn = mapEventCell(ev), hov = $("ka-hover");
        if (hov) {
          if (hn === null) hov.textContent = "Hover the map for coordinates.";
          else {
            var hv = plotView(hn), hc = coordsOf(hn);
            hov.textContent = "X " + hc.x.toLocaleString() + " · Y "
              + hc.y.toLocaleString() + " · Plot " + hn.toLocaleString()
              + " · " + statusText(hv)
              + (hv && hv.owner ? " · owner " + hv.owner : "");
          }
        }
        return;
      }
      var r = cv.getBoundingClientRect();
      var dx = Math.round((ev.clientX - drag.x) / r.width * view.span);
      var dy = Math.round((ev.clientY - drag.y) / r.height * view.span);
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 6) drag.moved = true;
      view.ox = Math.max(-view.span + 1, Math.min(GRID - 1, drag.ox - dx));
      view.oy = Math.max(-view.span + 1, Math.min(GRID - 1, drag.oy - dy));
      drawMap();
    });
    cv.addEventListener("pointerup", function (ev) {
      var wasDrag = drag && drag.moved;
      drag = null;
      if (wasDrag) { renderBrowse(); return; }
      var n = mapEventCell(ev);
      if (n !== null) selectPlot(n);
    });
    var zoom = function (f) {
      var cx = view.ox + view.span / 2, cy = view.oy + view.span / 2;
      var s = Math.max(10, Math.min(2000, Math.round(view.span * f)));
      setView(cx - s / 2, cy - s / 2, s);
    };
    $("ka-zoom-in").addEventListener("click", function () { zoom(0.6); out("Zoomed in — map shows " + view.span + " plots across."); });
    $("ka-zoom-out").addEventListener("click", function () { zoom(1.7); out("Zoomed out — map shows " + view.span + " plots across."); });
    var stepPan = Math.max(1, Math.round(view.span / 4));
    function pan(dx, dy, label) {
      setView(view.ox + dx * Math.max(1, Math.round(view.span / 4)),
        view.oy + dy * Math.max(1, Math.round(view.span / 4)), view.span);
      out(label + " — map now at X " + view.ox + ", Y " + view.oy + ".");
    }
    void stepPan;
    $("ka-pan-w").addEventListener("click", function () { pan(-1, 0, "Panned west"); });
    $("ka-pan-e").addEventListener("click", function () { pan(1, 0, "Panned east"); });
    $("ka-pan-n").addEventListener("click", function () { pan(0, -1, "Panned north"); });
    $("ka-pan-s").addEventListener("click", function () { pan(0, 1, "Panned south"); });
    $("ka-goto-genesis").addEventListener("click", function () {
      setView(4930, 4930, 141);
      out("Centered on the genesis district window (plots X 4930–5070, Y 4930–5070).");
    });
    $("ka-goto-plot").addEventListener("click", function () {
      var v = Number(($("ka-plot-input") || {}).value);
      if (!Number.isInteger(v) || v < 0 || v >= CAP) {
        out("Enter a plot number 0 – 99,999,999 first. Nothing moved.");
        return;
      }
      var c = coordsOf(v);
      centerOn(c.x, c.y, Math.min(view.span, 141));
      selectPlot(v);
    });
    $("ka-refresh").addEventListener("click", function () {
      out("Refreshing KATLAS — rescanning inscriptions (only new ones are fetched)…");
      scanIndex().then(loadMarkets).then(function () {
        out(idx.ready
          ? "KATLAS refreshed. " + honestySuffix() + " at height "
            + idx.height.toLocaleString() + "."
          : "KATLAS refresh failed: " + (idx.error || "unknown")
            + " — showing last good data if any.");
      });
    });
  }

  /* ---- plot panel + claim ---- */
  function selectPlot(n) {
    selected = plotView(n);
    drawMap();
    renderPlotPanel();
    if (!selected) { out("Plot " + n + " is out of range. Nothing selected."); return selected; }
    out("Plot " + selected.plot.toLocaleString() + " — "
      + selected.status.toUpperCase() + " · X " + selected.x + ", Y " + selected.y
      + " · " + selected.district + " · ring " + selected.ring
      + (selected.owner ? " · owner " + selected.owner : "")
      + (selected.status === "locked" ? " · unlocks at height "
        + selected.unlockHeight.toLocaleString() : ""));
    return selected;
  }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text !== undefined) d.textContent = text;
    return d;
  }
  function renderPlotPanel() {
    var panel = $("ka-plot");
    if (!panel) return;
    panel.textContent = "";
    if (!selected) {
      panel.textContent = "Tap a plot on the map (or enter its number) to see its status.";
      return;
    }
    var s = selected, me = account();
    panel.appendChild(el("div", null,
      "Plot " + s.plot.toLocaleString() + " · X " + s.x + " · Y " + s.y
      + " · " + s.district + " · ring " + s.ring));
    panel.appendChild(el("div", null,
      "Status: " + s.status.toUpperCase()
      + (s.status === "locked" ? " (unlocks at chain height "
        + s.unlockHeight.toLocaleString() + ")" : "")
      + (s.status === "available" ? " (unlocked, unclaimed)" : "")));
    if (s.owner) {
      panel.appendChild(el("div", null,
        "Owner: " + s.owner + (me && s.owner === me ? " (you)" : "")));
    }
    if (s.claimInscriptionId) {
      var line = el("div");
      line.appendChild(document.createTextNode(
        "Claim inscription: #" + s.claimNumber + " · "));
      var a = document.createElement("a");
      a.href = (gw() || "") + "/inscription/" + encodeURIComponent(s.claimInscriptionId);
      a.target = "_blank"; a.rel = "noopener";
      a.textContent = s.claimInscriptionId;
      line.appendChild(a);
      panel.appendChild(line);
    }
    if (s.status === "pending" && s.pendingInscriptionId) {
      var pline = el("div");
      pline.appendChild(document.createTextNode(
        "Pending claim inscription: "));
      var pa = document.createElement("a");
      pa.href = (gw() || "") + "/inscription/" + encodeURIComponent(s.pendingInscriptionId);
      pa.target = "_blank"; pa.rel = "noopener";
      pa.textContent = s.pendingInscriptionId;
      pline.appendChild(pa);
      pline.appendChild(document.createTextNode(
        " · by " + (s.pendingOwner || "unknown")
        + " — UNCONFIRMED (mempool). The plot is not claimed until it confirms"
        + " in a block where the plot is unlocked."));
      panel.appendChild(pline);
    }
    panel.appendChild(el("div", null,
      s.build ? "Build: v" + s.build.version + " · " + s.build.blocks + " blocks"
        : "Build: none yet"));
    var listing = listingFor(s);
    if (listing) {
      panel.appendChild(el("div", null,
        "Listed on the marketplace: " + fmtKat(listing.priceSat)
        + " (testnet, no value)"));
    }
    var row = el("div", "ka-row");
    var rec = forgeRecovery();
    if (s.status === "available") {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn hot";
      b.textContent = rec ? "RETRY REVEAL ONLY — finish funded claim"
        : "Claim this Plot — 1 KAT + inscription/network";
      b.addEventListener("click", claimSelected);
      row.appendChild(b);
    } else if (s.status === "locked") {
      var lb = document.createElement("button");
      lb.type = "button"; lb.className = "btn"; lb.disabled = true;
      lb.textContent = "Claim unavailable — locked until height "
        + s.unlockHeight.toLocaleString();
      row.appendChild(lb);
    } else if (s.status === "pending") {
      var pb = document.createElement("button");
      pb.type = "button"; pb.className = "btn"; pb.disabled = true;
      pb.textContent = "Claim unavailable — a claim is pending confirmation";
      row.appendChild(pb);
    } else if (s.status === "claimed") {
      var v = document.createElement("button");
      v.type = "button"; v.className = "btn hot";
      v.textContent = "View in 3D";
      v.addEventListener("click", function () { openViewer(s.plot); });
      row.appendChild(v);
      if (me && s.owner === me) {
        var e = document.createElement("button");
        e.type = "button"; e.className = "btn";
        e.textContent = rec ? "RETRY REVEAL ONLY — finish funded publish" : "Build on my plot";
        e.addEventListener("click", function () {
          if (forgeRecovery()) { retryRevealOnly("build"); return; }
          openEditor(s.plot);
        });
        row.appendChild(e);
      }
    }
    panel.appendChild(row);
  }
  function refreshAfterForge() {
    return scanIndex().then(loadMarkets);
  }
  function forgeRun(payloadObj, extraFeeSat, title, doneMsg) {
    var payload = JSON.stringify(payloadObj);
    var bytes = new TextEncoder().encode(payload);
    if (bytes.length > MAX_BYTES) {
      out("Payload is " + bytes.length.toLocaleString() + " bytes — over the 65,000-byte cap. Nothing signed or charged.");
      return Promise.resolve(null);
    }
    busy = true;
    out("Preparing " + title + " via FORGE — wallet prompt 1 of 2: approve the commit, then prompt 2 of 2: sign the reveal.");
    return window.__katForge.prepare({
      kind: "inscribe-text", contentType: "application/json",
      payloadBytes: bytes, extraServiceFeeSat: extraFeeSat, title: title
    }).then(function () {
      var mirror = setInterval(function () {
        try {
          var st = window.__katForge.state();
          if (st && st.lines) out([title + " — FORGE stage " + st.stage].concat(st.lines));
        } catch (e) { /* noop */ }
      }, 1200);
      return window.__katForge.signAndBroadcast().then(function (st) {
        clearInterval(mirror); busy = false;
        var stage = st && st.stage ? st.stage : "UNKNOWN";
        out([title + " — FORGE stage " + stage].concat((st && st.lines) || [])
          .concat(stage === "INSCRIBED_CONFIRMED" ? [doneMsg]
            : ["Not confirmed yet — if the commit is funded, the button becomes RETRY REVEAL ONLY. Do NOT start a fresh one (double charge)."]));
        if (stage === "INSCRIBED_CONFIRMED") {
          setTimeout(function () {
            refreshAfterForge().then(function () {
              if (selected) { selected = plotView(selected.plot); renderPlotPanel(); }
            });
          }, 1500);
        }
        renderPlotPanel();
        return st;
      }, function (e) { clearInterval(mirror); busy = false; throw e; });
    }).catch(function (e) {
      busy = false;
      out(title + " FAILED: " + ((e && e.code) || (e && e.message) || "UNKNOWN")
        + " — if a commit was funded, use RETRY REVEAL ONLY; nothing new was charged by this failure.");
      renderPlotPanel();
      return null;
    });
  }
  function retryRevealOnly(kind) {
    if (busy) { out("FORGE already working — wait for the wallet prompt. Nothing new sent."); return; }
    if (!window.__katForge || !window.__katForge.signAndBroadcast) {
      out("FORGE signing unavailable in this build — nothing sent."); return;
    }
    busy = true;
    out("RETRY REVEAL ONLY — finishing the already-funded " + kind + ". Tiny network fee only; no new protocol/size fee.");
    window.__katForge.signAndBroadcast().then(function (st) {
      busy = false;
      var stage = st && st.stage ? st.stage : "UNKNOWN";
      out(["Retry reveal — FORGE stage " + stage].concat((st && st.lines) || []));
      if (stage === "INSCRIBED_CONFIRMED") {
        setTimeout(function () {
          refreshAfterForge().then(function () {
            if (selected) { selected = plotView(selected.plot); renderPlotPanel(); }
          });
        }, 1500);
      }
      renderPlotPanel();
    }, function (e) {
      busy = false;
      out("RETRY REVEAL FAILED: " + ((e && e.code) || (e && e.message) || "UNKNOWN") + " — commit stays funded; press RETRY REVEAL ONLY again.");
    });
  }
  function waitForClaimIndexed(n, tries) {
    var v = plotView(n);
    if (v && v.status === "claimed") {
      selected = v; drawMap(); renderPlotPanel(); renderBrowse();
      out("Plot " + n.toLocaleString() + " is CLAIMED in the local index — owner "
        + v.owner + " · claim inscription " + v.claimInscriptionId + ".");
      return Promise.resolve(v);
    }
    if (tries <= 0) {
      out("Reveal confirmed; the local index has not picked the claim up yet — press Refresh in a few seconds. Nothing to re-sign.");
      return Promise.resolve(v);
    }
    return new Promise(function (res) { setTimeout(res, 15000); })
      .then(function () { return scanIndex(); })
      .then(function () { return waitForClaimIndexed(n, tries - 1); });
  }
  function claimSelected() {
    if (forgeRecovery()) { retryRevealOnly("claim"); return; }
    if (busy) { out("Claim already working — wait for the FORGE stage. Nothing new sent."); return; }
    if (!selected) { out("Select a plot on the map first. Nothing claimed."); return; }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      out("WALLET NOT CONNECTED — connect/unlock a tkat1p testnet wallet, then press Claim again. Nothing sent.");
      try { if (window.__katWallet && window.__katWallet.openModal) window.__katWallet.openModal(); } catch (e) { /* noop */ }
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare || !window.__katForge.signAndBroadcast) {
      out("FORGE signing unavailable in this build — nothing claimed."); return;
    }
    var n = selected.plot;
    out("Re-checking plot " + n.toLocaleString() + " — fresh inscription scan before signing…");
    scanIndex().then(function () {
      var d = plotView(n);
      if (!d || d.status !== "available") {
        out("Claim stopped — plot " + n + " is "
          + (d ? d.status.toUpperCase() : "UNKNOWN")
          + " on fresh local index check"
          + (d && d.status === "locked" ? " (unlocks at height "
            + d.unlockHeight.toLocaleString() + ")" : "")
          + (d && d.owner ? " · owner " + d.owner : "")
          + ". Nothing signed. Availability is never invented.");
        if (d) { selected = d; drawMap(); renderPlotPanel(); }
        return;
      }
      selected = d; drawMap(); renderPlotPanel();
      var payload = JSON.stringify({ p: "katlas", op: "claim", plot: n });
      var bytes = new TextEncoder().encode(payload).length;
      var sizeKat = (bytes * 0.00005).toFixed(5);
      if (!window.confirm("Claim KATLAS Plot " + n.toLocaleString() + " (X " + d.x + ", Y " + d.y + ") on KAT TESTNET?\n"
        + "Protocol fee: 1 KAT to the FORGE fee address\n"
        + "Inscription size fee: ~" + sizeKat + " KAT (0.05 KAT/KB, " + bytes + " bytes)\n"
        + "Plus network fee. First confirmed claim wins. Testnet, no value.\n"
        + "Wallet prompt 1 of 2 approves the commit; prompt 2 of 2 signs the reveal.")) {
        out("Claim cancelled — nothing signed or broadcast.");
        return;
      }
      forgeRun({ p: "katlas", op: "claim", plot: n }, FEE_SAT,
        "Claim KATLAS Plot " + n.toLocaleString(),
        "Plot claimed — re-indexing so the map shows it as yours.")
        .then(function (st) {
          if (st && st.stage === "INSCRIBED_CONFIRMED") {
            return waitForClaimIndexed(n, 10);
          }
        });
    });
  }

  /* ---- voxel viewer (2D canvas isometric, no WebGL needed) ---- */
  var viewer = { plot: null, build: [], neighbors: {}, az: 0.7, scale: 13, cx: 0, cy: 0 };
  function shade(hex, f) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    r = Math.max(0, Math.min(255, Math.round(r * f)));
    g = Math.max(0, Math.min(255, Math.round(g * f)));
    b = Math.max(0, Math.min(255, Math.round(b * f)));
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function iso(x, y, z) {
    var c = Math.cos(viewer.az), s = Math.sin(viewer.az);
    var rx = x * c - z * s, rz = x * s + z * c;
    return [viewer.cx + rx * viewer.scale, viewer.cy + rz * viewer.scale * 0.5 - y * viewer.scale];
  }
  function drawCube(ctx, x, y, z, color, ox, oz) {
    var S = viewer.scale;
    var t = iso(x + ox, y + 1, z + oz),
      r = iso(x + ox + 1, y, z + oz), b = iso(x + ox + 1, y, z + oz + 1),
      tl = iso(x + ox, y + 1, z + oz + 1), tr = iso(x + ox + 1, y + 1, z + oz);
    ctx.fillStyle = shade(color, 1.15);
    ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1] - 0); ctx.lineTo(tl[0], tl[1]); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.75);
    ctx.beginPath(); ctx.moveTo(tl[0], tl[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tl[0], tl[1] + S); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.55);
    ctx.beginPath(); ctx.moveTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tr[0], tr[1] + S); ctx.closePath(); ctx.fill();
    void r;
  }
  function drawViewer() {
    var cv = $("ka-view");
    if (!cv) return;
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) {
      var fb = $("ka-view-fallback");
      if (fb) fb.hidden = false;
      return;
    }
    var W = cv.width, H = cv.height;
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, W, H);
    if (viewer.plot === null) {
      ctx.fillStyle = "#9a9aa5";
      ctx.font = "14px sans-serif";
      ctx.fillText("Open a claimed plot to view its world.", 16, 28);
      return;
    }
    viewer.cx = W / 2; viewer.cy = H * 0.62;
    ctx.strokeStyle = "#233026";
    for (var i = 0; i <= PLOT_W; i += 4) {
      var a = iso(i, 0, 0), b = iso(i, 0, PLOT_W), c = iso(0, 0, i), d = iso(PLOT_W, 0, i);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
    }
    var entries = [];
    viewer.build.forEach(function (e) { entries.push({ e: e, ox: 0, oz: 0, dim: 1 }); });
    Object.keys(viewer.neighbors).forEach(function (key) {
      var nb = viewer.neighbors[key];
      nb.data.forEach(function (e) {
        entries.push({ e: e, ox: nb.dx * (PLOT_W + 2), oz: nb.dz * (PLOT_W + 2), dim: 0.55 });
      });
    });
    entries.sort(function (p, q) {
      var pp = (p.e[0] + p.ox) + (p.e[2] + p.oz) + p.e[1] * 0.01;
      var qq = (q.e[0] + q.ox) + (q.e[2] + q.oz) + q.e[1] * 0.01;
      return pp - qq;
    });
    entries.forEach(function (it) {
      drawCube(ctx, it.e[0], it.e[1], it.e[2],
        it.dim === 1 ? COLOR[it.e[3]] : shade(COLOR[it.e[3]], 0.6), it.ox, it.oz);
    });
    visitors.forEach(function (v) {
      var p = iso(v.x || 16, 0, v.z || 16);
      ctx.fillStyle = "#ffd54a";
      ctx.beginPath(); ctx.arc(p[0], p[1] - 8, 5, 0, 7); ctx.fill();
      ctx.fillStyle = "#e8e8ee";
      ctx.font = "11px sans-serif";
      ctx.fillText(String(v.name || "guest").slice(0, 18), p[0] + 8, p[1] - 6);
    });
    var info = $("ka-view-info");
    if (info) info.textContent = "Plot " + viewer.plot.toLocaleString()
      + " · " + viewer.build.length + " blocks"
      + (Object.keys(viewer.neighbors).length ? " · neighbors shown dimmed" : "")
      + " · drag to orbit · visitors are gateway-relay presence, NOT on-chain";
  }
  function openViewer(n) {
    var sec = $("ka-viewer-sec");
    if (sec) sec.hidden = false;
    viewer.plot = n; viewer.build = []; viewer.neighbors = {};
    drawViewer();
    out("Loading plot " + n.toLocaleString() + " build from the local index…");
    buildDataFor(n).then(function (res) {
      if (res && Array.isArray(res.data)) {
        viewer.build = res.data;
        out("Plot " + n.toLocaleString() + " build v" + res.version + " loaded — "
          + viewer.build.length + " blocks. Drag the viewer to orbit.");
      } else {
        viewer.build = [];
        out("Plot " + n.toLocaleString() + " has no build yet — showing the empty plot ground.");
      }
      drawViewer();
      loadNeighbors(n);
    });
    startPresence(n);
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
  }
  function loadNeighbors(n) {
    var x = n % GRID, y = Math.floor(n / GRID);
    var jobs = [];
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
      var nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) return;
      var nn = ny * GRID + nx;
      if (!idx.registry.has(nn)) return;
      jobs.push(buildDataFor(nn).then(function (res) {
        if (res && res.data && res.data.length) {
          viewer.neighbors[nn] = { dx: d[0], dz: d[1], data: res.data.slice(0, 800) };
        }
      }));
    });
    Promise.all(jobs).then(drawViewer);
  }
  function wireViewer() {
    var cv = $("ka-view");
    if (!cv) return;
    var drag = null;
    cv.addEventListener("pointerdown", function (ev) {
      drag = { x: ev.clientX, az: viewer.az };
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      viewer.az = drag.az + (ev.clientX - drag.x) * 0.01;
      drawViewer();
    });
    cv.addEventListener("pointerup", function () { drag = null; });
    $("ka-view-close").addEventListener("click", function () {
      stopPresence();
      $("ka-viewer-sec").hidden = true;
      out("Viewer closed.");
    });
  }

  /* ---- KATLAS City: sunset voxel city over the land grid ----
   * Raw WebGL2 instanced rendering (no library, single file):
   * ONE instanced draw for every building in the loaded chunks,
   * one procedural texture atlas, no shadows, no per-frame
   * allocations. Chunks are 4x4 plots around the camera (3x3
   * loaded, rebuilt only when the camera crosses a chunk edge),
   * pixelRatio capped at 2 with adaptive step-down under frame
   * pressure, real FPS readout, and a named 2D-map fallback when
   * WebGL is unavailable or FPS stays under 20 for 5 s.
   * Buildings derive from the local index: real build columns
   * when the build data is already in memory, a deterministic
   * default tower for claimed plots, an empty lot slab for
   * unclaimed; the connected wallet's plots get gold trim. */
  var CITY_CHUNK = 4;              /* plots per chunk edge */
  var CITY_WORLD = 32;             /* world units per plot */
  var city = {
    open: false, gl: null, prog: null, skyProg: null, tex: null,
    instBuf: null, instCount: 0, boxes: [], raf: 0,
    cam: { x: 0, y: 60, z: 0, yaw: 0, pitch: -0.42 },
    keys: {}, chunkKey: "", building: false,
    lastTs: 0, fps: 0, frames: 0, fpsTs: 0, lowTs: 0,
    pr: 1, prLevel: 0, stick: null, look: null, tap: null,
    center: { x: 5000, y: 5000 }
  };
  var CITY_PR_STEPS = [2, 1.5, 1.25, 1];
  function cityHash(n) {
    var h = (n >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
    h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  function cityOut(lines) {
    var e = $("ka-city-out");
    if (e) e.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }
  function cityLoadNote(t) {
    var e = $("ka-city-load");
    if (e) e.textContent = t || "";
  }
  /* unit box: 24 verts (pos, normal, uv), 36 indices. Side
   * faces sample the facade half of the atlas, top/bottom the
   * roof half. */
  function cityBoxGeometry() {
    var F = [0.02, 0.02, 0.48, 0.98], R = [0.52, 0.02, 0.98, 0.98];
    var faces = [
      { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: F },
      { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: F },
      { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: F },
      { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: F },
      { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: R },
      { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: R }
    ];
    var verts = [], idxs = [];
    faces.forEach(function (f, fi) {
      var uvs = [[f.uv[0], f.uv[1]], [f.uv[2], f.uv[1]],
        [f.uv[2], f.uv[3]], [f.uv[0], f.uv[3]]];
      f.c.forEach(function (p, i) {
        verts.push(p[0], p[1], p[2], f.n[0], f.n[1], f.n[2],
          uvs[i][0], uvs[i][1]);
      });
      var b = fi * 4;
      idxs.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    return { verts: new Float32Array(verts), idxs: new Uint16Array(idxs) };
  }
  function cityTexture(gl) {
    var cv = document.createElement("canvas");
    cv.width = 256; cv.height = 128;
    var c = cv.getContext && cv.getContext("2d");
    if (!c) return null;
    /* facade (left half): warm-dark wall, lit window grid */
    c.fillStyle = "#232733"; c.fillRect(0, 0, 128, 128);
    var rnd = rng(1234567);
    for (var wy = 0; wy < 10; wy++) {
      for (var wx = 0; wx < 6; wx++) {
        var lit = rnd();
        c.fillStyle = lit > 0.55 ? "#ffd9a0" : (lit > 0.3 ? "#8a5a30" : "#141821");
        c.fillRect(8 + wx * 20, 8 + wy * 12, 11, 7);
      }
    }
    /* roof (right half) */
    c.fillStyle = "#3b404c"; c.fillRect(128, 0, 128, 128);
    c.fillStyle = "#31363f"; c.fillRect(140, 12, 104, 104);
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA,
      gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  function cityShader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
    return s;
  }
  function cityProgram(gl, vs, fs) {
    var p = gl.createProgram();
    var a = cityShader(gl, gl.VERTEX_SHADER, vs);
    var b = cityShader(gl, gl.FRAGMENT_SHADER, fs);
    if (!a || !b) return null;
    gl.attachShader(p, a); gl.attachShader(p, b);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    return p;
  }
  var CITY_VS = [
    "attribute vec3 pos; attribute vec3 nor; attribute vec2 uv;",
    "attribute vec3 ipos; attribute vec3 iscale; attribute vec3 itint;",
    "uniform mat4 view; uniform mat4 proj; uniform vec3 sunDir;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float vdist;",
    "void main(){ vec3 wp = ipos + pos * iscale;",
    "vec4 mv = view * vec4(wp, 1.0);",
    "gl_Position = proj * mv; vuv = uv; vtint = itint;",
    "vlight = 0.42 + 0.58 * max(dot(nor, sunDir), 0.0);",
    "vdist = -mv.z; }"
  ].join("\n");
  var CITY_FS = [
    "precision mediump float;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float vdist;",
    "uniform sampler2D tex; uniform vec3 fogColor; uniform float fogDensity;",
    "void main(){ vec4 t = texture2D(tex, vuv);",
    "vec3 col = t.rgb * vtint * vlight;",
    "float f = 1.0 - exp(-fogDensity * fogDensity * vdist * vdist);",
    "col = mix(col, fogColor, clamp(f, 0.0, 1.0));",
    "gl_FragColor = vec4(col, 1.0); }"
  ].join("\n");
  var CITY_SKY_VS = [
    "attribute vec2 spos;",
    "varying float vh;",
    "void main(){ gl_Position = vec4(spos, 0.999, 1.0); vh = spos.y; }"
  ].join("\n");
  var CITY_SKY_FS = [
    "precision mediump float;",
    "varying float vh;",
    "void main(){ vec3 top = vec3(0.13, 0.06, 0.28);",
    "vec3 mid = vec3(0.85, 0.32, 0.22);",
    "vec3 low = vec3(1.0, 0.62, 0.30);",
    "vec3 col = vh > 0.0 ? mix(mid, top, pow(vh, 0.62))",
    "  : mix(mid, low, pow(-vh, 0.7));",
    "gl_FragColor = vec4(col, 1.0); }"
  ].join("\n");
  function cityMatPerspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = 2 * far * near * nf; out[15] = 0;
    return out;
  }
  var cityViewM = new Float32Array(16), cityProjM = new Float32Array(16);
  function cityMatView(out, cam) {
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var fx = Math.sin(cam.yaw) * cp, fy = sp, fz = -Math.cos(cam.yaw) * cp;
    /* right = normalize(cross(forward, up)) */
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx /= rl; rz /= rl;
    /* true up = cross(right, forward) */
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    out[0] = rx; out[1] = ux; out[2] = -fx; out[3] = 0;
    out[4] = ry; out[5] = uy; out[6] = -fy; out[7] = 0;
    out[8] = rz; out[9] = uz; out[10] = -fz; out[11] = 0;
    out[12] = -(rx * cam.x + ry * cam.y + rz * cam.z);
    out[13] = -(ux * cam.x + uy * cam.y + uz * cam.z);
    out[14] = fx * cam.x + fy * cam.y + fz * cam.z;
    out[15] = 1;
    return out;
  }
  function hexRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255];
  }
  /* Append one building instance (and its raycast box). */
  function cityPush(list, boxes, plot, wx, y0, wz, sx, sy, sz, tint) {
    list.push(wx, y0, wz, sx, sy, sz, tint[0], tint[1], tint[2]);
    boxes.push({ plot: plot, x0: wx, y0: y0, z0: wz,
      x1: wx + sx, y1: y0 + sy, z1: wz + sz });
  }
  function cityPlotInstances(list, boxes, n) {
    var c = coordsOf(n), wx = c.x * CITY_WORLD, wz = c.y * CITY_WORLD;
    var v = plotView(n), me = account();
    var mine = !!(me && v.owner === me);
    var entry = idx.registry.get(n);
    var built = null;
    if (entry && entry.builds.length) {
      var latest = entry.builds[entry.builds.length - 1];
      if (latest.build.data) built = latest.build.data;
      else if (idx.buildData.has(latest.inscription.id)) {
        built = idx.buildData.get(latest.inscription.id);
      }
    }
    /* ground lot for every plot */
    var lotTint = v.status === "claimed" ? [0.32, 0.28, 0.26]
      : v.status === "pending" ? [0.36, 0.22, 0.10]
      : v.status === "available" ? [0.16, 0.24, 0.16] : [0.10, 0.10, 0.13];
    cityPush(list, boxes, n, wx + 1, -0.4, wz + 1, 30, 0.4, 30, lotTint);
    if (built && built.length) {
      var top = {};
      built.forEach(function (e) {
        var k = e[0] + "," + e[2];
        if (!top[k] || e[1] > top[k].y) top[k] = { y: e[1], id: e[3] };
      });
      var keys = Object.keys(top), stride = Math.max(1, Math.ceil(keys.length / 384));
      for (var i = 0; i < keys.length; i += stride) {
        var parts = keys[i].split(","), bx = Number(parts[0]), bz = Number(parts[1]);
        var cell = top[keys[i]];
        var tint = hexRgb(COLOR[cell.id] || "#8d8d93");
        if (mine) { tint[0] = Math.min(1, tint[0] + 0.25); tint[1] = Math.min(1, tint[1] + 0.18); }
        cityPush(list, boxes, n, wx + bx, 0, wz + bz, 1, cell.y + 1, 1, tint);
      }
      return;
    }
    if (v.status === "claimed") {
      var h = 6 + Math.floor(cityHash(n) * 15);
      var tint2 = mine ? [1.15, 0.92, 0.38] : [0.92, 0.80, 0.70];
      cityPush(list, boxes, n, wx + 7, 0, wz + 7, 18, h, 18, tint2);
      if (mine) cityPush(list, boxes, n, wx + 6, h, wz + 6, 20, 0.7, 20,
        [1.3, 1.05, 0.30]);
      return;
    }
    if (v.status === "pending") {
      cityPush(list, boxes, n, wx + 10, 0, wz + 10, 12, 3, 12,
        [1.1, 0.55, 0.12]);
    }
  }
  async function cityBuildChunks(force) {
    if (city.building || !city.gl) return;
    var camChunkX = Math.floor(city.cam.x / (CITY_CHUNK * CITY_WORLD));
    var camChunkZ = Math.floor(city.cam.z / (CITY_CHUNK * CITY_WORLD));
    var key = camChunkX + "," + camChunkZ;
    if (!force && key === city.chunkKey) return;
    city.building = true;
    var chunks = [];
    for (var dz = -1; dz <= 1; dz++) {
      for (var dx = -1; dx <= 1; dx++) chunks.push([camChunkX + dx, camChunkZ + dz]);
    }
    var list = [], boxes = [];
    for (var ci = 0; ci < chunks.length; ci++) {
      var cx = chunks[ci][0], cz = chunks[ci][1];
      var dName = districtOf(Math.max(0, Math.min(GRID - 1, cx * CITY_CHUNK)),
        Math.max(0, Math.min(GRID - 1, cz * CITY_CHUNK))).name;
      cityLoadNote("Loading chunk " + (ci + 1) + "/" + chunks.length + " — " + dName + "…");
      for (var pz = 0; pz < CITY_CHUNK; pz++) {
        for (var px = 0; px < CITY_CHUNK; px++) {
          var gx = cx * CITY_CHUNK + px, gy = cz * CITY_CHUNK + pz;
          if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
          cityPlotInstances(list, boxes, plotNumber(gx, gy));
        }
      }
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    var gl = city.gl;
    var data = new Float32Array(list);
    if (!city.instBuf) city.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, city.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    city.instCount = data.length / 9;
    city.boxes = boxes;
    city.chunkKey = key;
    city.building = false;
    cityLoadNote(chunks.length + " chunks · " + city.instCount.toLocaleString()
      + " buildings · " + districtOf(city.center.x, city.center.y).name);
  }
  function cityResize() {
    var cv = $("ka-city");
    if (!cv) return;
    var w = cv.clientWidth || 720;
    var h = Math.round(w * 9 / 16);
    var pr = Math.min(window.devicePixelRatio || 1, CITY_PR_STEPS[city.prLevel]);
    var bw = Math.max(2, Math.round(w * pr)), bh = Math.max(2, Math.round(h * pr));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  }
  function cityFrame(ts) {
    if (!city.open) return;
    city.raf = requestAnimationFrame(cityFrame);
    var gl = city.gl;
    if (!gl) return;
    var dt = city.lastTs ? Math.min(0.05, (ts - city.lastTs) / 1000) : 0.016;
    city.lastTs = ts;
    /* fps bookkeeping + adaptive quality (no allocs) */
    city.frames++;
    if (ts - city.fpsTs >= 500) {
      city.fps = Math.round(city.frames * 1000 / Math.max(1, ts - city.fpsTs));
      city.frames = 0; city.fpsTs = ts;
      var fe = $("ka-city-fps");
      if (fe) fe.textContent = "FPS " + city.fps + " · " + city.instCount.toLocaleString() + " buildings";
      if (city.fps > 0 && city.fps < 45 && city.prLevel < CITY_PR_STEPS.length - 1) {
        city.prLevel++; cityResize();
      }
      if (city.fps > 0 && city.fps < 20) {
        city.lowTs += 0.5;
        if (city.lowTs >= 5) {
          cityOut("Frame rate is under 20 FPS on this device — the city is heavy here. "
            + "Quality already stepped down. Use “Back to 2D map” for the full map "
            + "(gold = yours, red = claimed, green = unlocked, dark = locked, orange = pending).");
          city.lowTs = -100000; /* say it once */
        }
      } else city.lowTs = 0;
    }
    /* movement */
    var sp = ((city.keys.ShiftLeft || city.keys.ShiftRight) ? 78 : 30) * dt;
    var cp = Math.cos(city.cam.pitch);
    var fx = Math.sin(city.cam.yaw) * cp, fz = -Math.cos(city.cam.yaw) * cp;
    var rx = -fz, rz = fx;
    var mx = 0, mz = 0, my = 0;
    if (city.keys.KeyW || city.keys.ArrowUp) { mx += fx; mz += fz; }
    if (city.keys.KeyS || city.keys.ArrowDown) { mx -= fx; mz -= fz; }
    if (city.keys.KeyD || city.keys.ArrowRight) { mx += rx; mz += rz; }
    if (city.keys.KeyA || city.keys.ArrowLeft) { mx -= rx; mz -= rz; }
    if (city.keys.KeyR || city.keys.KeyE) my += 1;
    if (city.keys.KeyF || city.keys.KeyQ) my -= 1;
    if (city.stick) { mx += fx * -city.stick.dy + rx * city.stick.dx; mz += fz * -city.stick.dy + rz * city.stick.dx; }
    var ml = Math.sqrt(mx * mx + mz * mz);
    if (ml > 0.001) { city.cam.x += mx / ml * sp; city.cam.z += mz / ml * sp; }
    city.cam.y += my * sp;
    city.cam.x = Math.max(-64, Math.min(GRID * CITY_WORLD + 64, city.cam.x));
    city.cam.z = Math.max(-64, Math.min(GRID * CITY_WORLD + 64, city.cam.z));
    city.cam.y = Math.max(3, Math.min(400, city.cam.y));
    cityResize();
    cityBuildChunks(false);
    /* render: sky quad, then one instanced draw */
    var cv = $("ka-city");
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(city.skyProg);
    gl.bindVertexArray(city.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(city.prog);
    gl.bindVertexArray(city.vao);
    cityMatView(cityViewM, city.cam);
    cityMatPerspective(cityProjM, 1.13, cv.width / Math.max(1, cv.height), 0.5, 1400);
    gl.uniformMatrix4fv(city.uView, false, cityViewM);
    gl.uniformMatrix4fv(city.uProj, false, cityProjM);
    if (city.instCount) gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, city.instCount);
  }
  function cityRaycast(clientX, clientY) {
    var cv = $("ka-city");
    if (!cv || !city.boxes.length) return;
    var r = cv.getBoundingClientRect();
    var nx = ((clientX - r.left) / r.width) * 2 - 1;
    var ny = 1 - ((clientY - r.top) / r.height) * 2;
    var cp = Math.cos(city.cam.pitch), sp2 = Math.sin(city.cam.pitch);
    var fx = Math.sin(city.cam.yaw) * cp, fy = sp2, fz = -Math.cos(city.cam.yaw) * cp;
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx /= rl; rz /= rl;
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    var t = Math.tan(1.13 / 2), asp = r.width / Math.max(1, r.height);
    var dx = fx + rx * nx * t * asp + ux * ny * t;
    var dy = fy + ry * nx * t * asp + uy * ny * t;
    var dz = fz + rz * nx * t * asp + uz * ny * t;
    var dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
    var ox = city.cam.x, oy = city.cam.y, oz = city.cam.z;
    var best = null, bestT = Infinity;
    for (var i = 0; i < city.boxes.length; i++) {
      var b = city.boxes[i], tmin = 0, tmax = Infinity, ok = true;
      var axes = [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]];
      for (var a = 0; a < 3 && ok; a++) {
        var o = axes[a][0], d = axes[a][1], mn = axes[a][2], mx2 = axes[a][3];
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx2) ok = false; }
        else {
          var t1 = (mn - o) / d, t2 = (mx2 - o) / d;
          if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) ok = false;
        }
      }
      if (ok && tmin > 0.5 && tmin < bestT) { bestT = tmin; best = b; }
    }
    if (!best) { cityOut("No building there — tap a building to open its plot card."); return; }
    var v = plotView(best.plot);
    var card = $("ka-city-card");
    if (!card || !v) return;
    card.textContent = "";
    card.appendChild(el("div", null,
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()
      + " · " + v.district));
    card.appendChild(el("div", null,
      "Status: " + statusText(v)
      + (v.owner ? " · owner " + v.owner : "")));
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn hot";
    btn.textContent = "Open plot card";
    btn.addEventListener("click", function () {
      closeCity();
      centerOn(v.x, v.y, Math.min(view.span, 141));
      selectPlot(v.plot);
      var m = $("ka-map");
      if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
    });
    card.appendChild(btn);
    card.hidden = false;
  }
  function cityGlInit() {
    var cv = $("ka-city");
    if (!cv || !cv.getContext) return null;
    var gl = null;
    try { gl = cv.getContext("webgl2", { antialias: false, powerPreference: "high-performance" }); }
    catch (e) { gl = null; }
    if (!gl || !gl.createShader || !gl.createBuffer || !gl.createProgram) return null;
    return gl;
  }
  function openCity() {
    var sec = $("ka-city-sec");
    if (sec) sec.hidden = false;
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
    var gl = city.gl || cityGlInit();
    if (!gl) {
      cityOut("3D CITY UNAVAILABLE — WebGL2 is not supported on this device/browser, "
        + "so the city cannot render here. Nothing is blanked out on purpose: "
        + "use the 2D map above (gold = yours, red = claimed, green = unlocked, "
        + "dark = locked, orange = claim pending).");
      var cv0 = $("ka-city");
      if (cv0) cv0.style.display = "none";
      return;
    }
    var cv = $("ka-city");
    if (cv) cv.style.display = "";
    if (!city.prog) {
      city.gl = gl;
      city.prog = cityProgram(gl, CITY_VS, CITY_FS);
      city.skyProg = cityProgram(gl, CITY_SKY_VS, CITY_SKY_FS);
      city.tex = cityTexture(gl);
      if (!city.prog || !city.skyProg || !city.tex) {
        cityOut("3D CITY UNAVAILABLE — the graphics setup failed on this device. "
          + "Use the 2D map above; no plot data is affected.");
        city.gl = null;
        return;
      }
      function attr(prog, name, size, stride, off, divisor) {
        var loc = gl.getAttribLocation(prog, name);
        if (loc < 0) return;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
        if (divisor) gl.vertexAttribDivisor(loc, 1);
      }
      /* city VAO: static box geometry + instanced attribs */
      city.vao = gl.createVertexArray();
      gl.bindVertexArray(city.vao);
      var geo = cityBoxGeometry();
      var gb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, gb);
      gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idxs, gl.STATIC_DRAW);
      attr(city.prog, "pos", 3, 32, 0, 0);
      attr(city.prog, "nor", 3, 32, 12, 0);
      attr(city.prog, "uv", 2, 32, 24, 0);
      city.instBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, city.instBuf);
      attr(city.prog, "ipos", 3, 36, 0, 1);
      attr(city.prog, "iscale", 3, 36, 12, 1);
      attr(city.prog, "itint", 3, 36, 24, 1);
      /* sky VAO: one fullscreen triangle */
      city.skyVao = gl.createVertexArray();
      gl.bindVertexArray(city.skyVao);
      var sb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, sb);
      gl.bufferData(gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      attr(city.skyProg, "spos", 2, 0, 0, 0);
      gl.bindVertexArray(null);
      city.uView = gl.getUniformLocation(city.prog, "view");
      city.uProj = gl.getUniformLocation(city.prog, "proj");
      gl.useProgram(city.prog);
      gl.uniform3f(gl.getUniformLocation(city.prog, "sunDir"), -0.55, 0.62, -0.45);
      gl.uniform3f(gl.getUniformLocation(city.prog, "fogColor"), 0.98, 0.48, 0.26);
      gl.uniform1f(gl.getUniformLocation(city.prog, "fogDensity"), 0.0016);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, city.tex);
      gl.uniform1i(gl.getUniformLocation(city.prog, "tex"), 0);
      gl.enable(gl.DEPTH_TEST);
    }
    /* camera over the district the map is centred on */
    var ccx = view.ox + Math.floor(view.span / 2);
    var ccy = view.oy + Math.floor(view.span / 2);
    var dist = districtOf(Math.max(0, Math.min(GRID - 1, ccx)),
      Math.max(0, Math.min(GRID - 1, ccy)));
    city.center = { x: dist.x0 + 50, y: dist.y0 + 50 };
    city.cam.x = city.center.x * CITY_WORLD;
    city.cam.z = city.center.y * CITY_WORLD + 150;
    city.cam.y = 52; city.cam.yaw = 0; city.cam.pitch = -0.42;
    city.open = true; city.chunkKey = ""; city.lowTs = 0;
    city.prLevel = 0; city.fpsTs = 0; city.frames = 0; city.lastTs = 0;
    cityOut("Entering the city over " + dist.name + " — chunks load around you. "
      + "Buildings: real build data when loaded, default towers for claimed plots, "
      + "empty lots otherwise. Testnet, no value.");
    cityResize();
    cityBuildChunks(true);
    cancelAnimationFrame(city.raf);
    city.raf = requestAnimationFrame(cityFrame);
  }
  function closeCity() {
    city.open = false;
    cancelAnimationFrame(city.raf);
    if (document.exitPointerLock) document.exitPointerLock();
    var sec = $("ka-city-sec");
    if (sec) sec.hidden = true;
    var card = $("ka-city-card");
    if (card) card.hidden = true;
    cityOut("City closed — back to the 2D map.");
  }
  function wireCity() {
    var enter = $("ka-city-enter");
    if (enter) enter.addEventListener("click", openCity);
    var close = $("ka-city-close");
    if (close) close.addEventListener("click", closeCity);
    var cv = $("ka-city");
    if (!cv) return;
    cv.addEventListener("pointerdown", function (ev) {
      city.tap = { x: ev.clientX, y: ev.clientY, ts: Date.now(), moved: false };
      if (ev.pointerType === "touch") {
        if (ev.clientX < cv.getBoundingClientRect().left + cv.clientWidth * 0.45
            && !city.stick) {
          var stick = $("ka-city-stick");
          var rect = cv.getBoundingClientRect();
          city.stick = { id: ev.pointerId, ox: ev.clientX, oy: ev.clientY, dx: 0, dy: 0 };
          if (stick) {
            stick.style.display = "block";
            stick.style.left = (ev.clientX - rect.left - 52) + "px";
            stick.style.top = (ev.clientY - rect.top - 52) + "px";
          }
        } else if (!city.look) {
          city.look = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
        }
      }
      if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ } }
    });
    cv.addEventListener("pointermove", function (ev) {
      if (city.tap && (Math.abs(ev.clientX - city.tap.x) + Math.abs(ev.clientY - city.tap.y)) > 8) {
        city.tap.moved = true;
      }
      if (city.stick && ev.pointerId === city.stick.id) {
        city.stick.dx = Math.max(-1, Math.min(1, (ev.clientX - city.stick.ox) / 46));
        city.stick.dy = Math.max(-1, Math.min(1, (ev.clientY - city.stick.oy) / 46));
        var nub = $("ka-city-nub");
        if (nub) nub.style.transform = "translate(" + (city.stick.dx * 28) + "px," + (city.stick.dy * 28) + "px)";
      } else if (city.look && ev.pointerId === city.look.id) {
        city.cam.yaw -= (ev.clientX - city.look.x) * 0.0052;
        city.cam.pitch = Math.max(-1.35, Math.min(1.35,
          city.cam.pitch - (ev.clientY - city.look.y) * 0.0052));
        city.look.x = ev.clientX; city.look.y = ev.clientY;
      }
    });
    function cityPointerEnd(ev) {
      if (city.stick && ev.pointerId === city.stick.id) {
        city.stick = null;
        var stick = $("ka-city-stick");
        if (stick) stick.style.display = "none";
        var nub = $("ka-city-nub");
        if (nub) nub.style.transform = "";
      }
      if (city.look && ev.pointerId === city.look.id) city.look = null;
      if (city.tap && ev.pointerId !== (city.stick && city.stick.id)) {
        var wasTap = !city.tap.moved && (Date.now() - city.tap.ts) < 350;
        var tx = city.tap.x, ty = city.tap.y;
        city.tap = null;
        if (wasTap && city.open && document.pointerLockElement !== cv) {
          cityRaycast(tx, ty);
        }
      }
    }
    cv.addEventListener("pointerup", cityPointerEnd);
    cv.addEventListener("pointercancel", cityPointerEnd);
    cv.addEventListener("click", function () {
      if (city.open && window.matchMedia
          && window.matchMedia("(pointer: fine)").matches
          && document.pointerLockElement !== cv
          && cv.requestPointerLock) {
        try { cv.requestPointerLock(); } catch (e) { /* noop */ }
      } else if (city.open && document.pointerLockElement === cv) {
        var r = cv.getBoundingClientRect();
        cityRaycast(r.left + r.width / 2, r.top + r.height / 2);
      }
    });
    document.addEventListener("mousemove", function (ev) {
      if (!city.open || document.pointerLockElement !== cv) return;
      city.cam.yaw -= (ev.movementX || 0) * 0.0026;
      city.cam.pitch = Math.max(-1.35, Math.min(1.35,
        city.cam.pitch - (ev.movementY || 0) * 0.0026));
    });
    document.addEventListener("keydown", function (ev) {
      if (!city.open) return;
      city.keys[ev.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) {
        ev.preventDefault();
      }
    });
    document.addEventListener("keyup", function (ev) {
      city.keys[ev.code] = false;
    });
  }

  /* ---- presence (gateway relay, in-memory only) ---- */
  function startPresence(n) {
    stopPresence();
    var beat = function () {
      var me = account();
      post("/katlas/presence", {
        plot: n, id: presenceId,
        name: me ? me.slice(0, 10) + "…" : "guest",
        x: 16, y: 0, z: 16
      }).then(function () {
        return get("/katlas/presence?plot=" + n);
      }).then(function (res) {
        visitors = (res.data && res.data.visitors || [])
          .filter(function (v) { return v.id !== presenceId; });
        drawViewer();
      });
    };
    beat();
    presenceTimer = setInterval(beat, 5000);
  }
  function stopPresence() {
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = null;
    visitors = [];
  }

  /* ---- build editor ---- */
  var editor = { plot: null, layer: 0, tool: 13, erase: false, cells: new Map(), nextVersion: 1 };
  function cellKey(x, y, z) { return x + "," + y + "," + z; }
  function editorData() {
    return [...editor.cells.values()];
  }
  function editorBytes() {
    if (editor.plot === null) return 0;
    var payload = JSON.stringify({
      p: "katlas", op: "build", plot: editor.plot,
      v: editor.nextVersion || 1, data: editorData()
    });
    return new TextEncoder().encode(payload).length;
  }
  function drawEditor() {
    var cv = $("ka-ed-grid");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var W = cv.width, cell = W / PLOT_W;
    ctx.fillStyle = "#101014";
    ctx.fillRect(0, 0, W, cv.height);
    for (var z = 0; z < PLOT_W; z++) {
      for (var x = 0; x < PLOT_W; x++) {
        var id = editor.cells.get(cellKey(x, editor.layer, z));
        ctx.fillStyle = id ? COLOR[id] : ((x + z) % 2 ? "#17171c" : "#1b1b21");
        ctx.fillRect(x * cell + 0.5, z * cell + 0.5, cell - 1, cell - 1);
      }
    }
    var meta = $("ka-ed-meta");
    if (meta) meta.textContent = "Layer Y=" + editor.layer
      + " · " + editor.cells.size + " blocks in draft"
      + " · payload " + editorBytes().toLocaleString() + " / 65,000 bytes"
      + (editorBytes() > MAX_BYTES ? " — OVER CAP, publish blocked" : "");
  }
  function openEditor(n) {
    var sec = $("ka-editor-sec");
    if (sec) sec.hidden = false;
    editor.plot = n; editor.cells = new Map(); editor.layer = 0;
    editor.nextVersion = 1;
    say("Loading your current build for plot " + n.toLocaleString() + "…");
    var d = plotView(n);
    var me = account();
    if (!d || d.status !== "claimed" || !me || d.owner !== me) {
      say("EDITOR BLOCKED — the connected wallet does not own plot " + n.toLocaleString()
        + " (index owner: " + (d ? (d.owner || "none") : "UNKNOWN") + "). Nothing editable.");
      return;
    }
    editor.nextVersion = (d.build ? d.build.version : 0) + 1;
    buildDataFor(n).then(function (res) {
      if (res && Array.isArray(res.data)) {
        res.data.forEach(function (e) {
          editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
        });
        say("Loaded build v" + res.version + " (" + editor.cells.size
          + " blocks). Publishing saves as v" + editor.nextVersion + ". Tap cells to place the selected block; Erase removes.");
      } else {
        say("No build yet on plot " + n.toLocaleString()
          + " — empty draft. Publishing saves as v1. Tap cells to place the selected block.");
      }
      drawEditor();
    });
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
  }
  function publishBuild() {
    if (forgeRecovery()) { retryRevealOnly("build"); return; }
    if (busy) { say("Publish already working — wait for the FORGE stage. Nothing new sent."); return; }
    if (editor.plot === null) { say("Open the editor on one of your plots first. Nothing published."); return; }
    var bytes = editorBytes();
    if (bytes > MAX_BYTES) {
      say("PUBLISH BLOCKED — draft payload is " + bytes.toLocaleString()
        + " bytes, over the 65,000-byte cap by " + (bytes - MAX_BYTES).toLocaleString()
        + " bytes. Remove blocks, then publish. Nothing signed or charged.");
      return;
    }
    if (!editor.cells.size) {
      say("PUBLISH BLOCKED — the draft is empty. Place at least one block. Nothing signed.");
      return;
    }
    var n = editor.plot, me = account();
    say("Re-checking ownership of plot " + n.toLocaleString() + " — fresh scan before signing…");
    scanIndex().then(function () {
      var d = plotView(n);
      if (!d || d.status !== "claimed" || !me || d.owner !== me) {
        say("PUBLISH BLOCKED — connected wallet is not the current owner of plot "
          + n.toLocaleString() + " (index owner: " + (d ? (d.owner || "none") : "UNKNOWN") + "). Nothing signed.");
        return;
      }
      editor.nextVersion = (d.build ? d.build.version : 0) + 1;
      if (!window.confirm("Publish build v" + editor.nextVersion + " to KATLAS Plot "
        + n.toLocaleString() + " on KAT TESTNET?\n"
        + editor.cells.size + " blocks · payload " + editorBytes().toLocaleString() + " bytes\n"
        + "Cost: inscription size fee (0.05 KAT/KB) + network. No protocol fee for builds.\n"
        + "On-chain permanent — a newer version can replace it, old versions stay in history.")) {
        say("Publish cancelled — nothing signed or broadcast.");
        return;
      }
      var payloadObj = { p: "katlas", op: "build", plot: n, v: editor.nextVersion, data: editorData() };
      say("Publishing — follow the FORGE stage in the output line above the map.");
      forgeRun(payloadObj, 0, "Publish KATLAS Plot " + n.toLocaleString() + " build v" + editor.nextVersion,
        "Build published — the local index shows v" + editor.nextVersion + " once the reveal confirms.");
    });
  }
  function wireEditor() {
    var pal = $("ka-ed-palette");
    if (pal) {
      PALETTE.forEach(function (p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "btn ka-swatch";
        b.style.background = p[2];
        b.textContent = p[1];
        b.setAttribute("aria-label", "Block " + p[1]);
        b.addEventListener("click", function () {
          editor.tool = p[0]; editor.erase = false;
          say("Selected block: " + p[1] + ". Tap grid cells to place it at layer Y=" + editor.layer + ".");
          drawEditor();
        });
        pal.appendChild(b);
      });
    }
    var cv = $("ka-ed-grid");
    if (cv) {
      var paint = function (ev) {
        var r = cv.getBoundingClientRect();
        var x = Math.floor((ev.clientX - r.left) / r.width * PLOT_W);
        var z = Math.floor((ev.clientY - r.top) / r.height * PLOT_W);
        if (x < 0 || z < 0 || x >= PLOT_W || z >= PLOT_W) return;
        var k = cellKey(x, editor.layer, z);
        if (editor.erase) editor.cells.delete(k);
        else editor.cells.set(k, [x, editor.layer, z, editor.tool]);
        drawEditor();
      };
      cv.addEventListener("pointerdown", function (ev) {
        if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
        paint(ev);
        var move = function (e2) { paint(e2); };
        var up = function () {
          cv.removeEventListener("pointermove", move);
          cv.removeEventListener("pointerup", up);
        };
        cv.addEventListener("pointermove", move);
        cv.addEventListener("pointerup", up);
      });
    }
    $("ka-ed-layer").addEventListener("input", function (ev) {
      editor.layer = Number(ev.target.value) || 0;
      drawEditor();
    });
    $("ka-ed-erase").addEventListener("click", function () {
      editor.erase = !editor.erase;
      say(editor.erase ? "Erase ON — tap cells to remove blocks on this layer."
        : "Erase OFF — placing blocks again.");
    });
    $("ka-ed-clear-layer").addEventListener("click", function () {
      var n0 = editor.cells.size;
      [...editor.cells.keys()].forEach(function (k) {
        if (Number(k.split(",")[1]) === editor.layer) editor.cells.delete(k);
      });
      say("Cleared layer Y=" + editor.layer + " (" + (n0 - editor.cells.size) + " blocks removed from the draft). Not published yet.");
      drawEditor();
    });
    $("ka-ed-view").addEventListener("click", function () {
      if (editor.plot === null) { say("No plot open in the editor. Nothing to view."); return; }
      viewer.plot = editor.plot;
      viewer.build = editorData();
      viewer.neighbors = {};
      var sec = $("ka-viewer-sec");
      if (sec) sec.hidden = false;
      drawViewer();
      say("Previewing your draft in the viewer (not published).");
    });
    $("ka-ed-publish").addEventListener("click", publishBuild);
    $("ka-ed-close").addEventListener("click", function () {
      $("ka-editor-sec").hidden = true;
      say("Editor closed. Draft was in memory only — reopening reloads the on-chain build.");
    });
  }

  /* ---- my plots ---- */
  function loadMine() {
    var panel = $("ka-mine");
    if (!panel) return;
    var a = account();
    if (!a) {
      panel.textContent = "Connect a tkat1p wallet to see your KATLAS plots.";
      return;
    }
    panel.textContent = "";
    var mine = ownerPlotsList(a);
    if (!idx.ready) {
      panel.textContent = "Index not ready yet — press Refresh. Nothing invented.";
      return;
    }
    if (!mine.length) {
      panel.textContent = "No KATLAS plots owned by " + a + " yet — claim one from the map.";
      return;
    }
    mine.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn ka-item";
      b.textContent = "Plot " + p.plot.toLocaleString() + " (X " + p.x + ", Y " + p.y + ")"
        + (p.build ? " · build v" + p.build.version : " · no build");
      b.addEventListener("click", function () {
        centerOn(p.x, p.y, Math.min(view.span, 141));
        selectPlot(p.plot);
      });
      panel.appendChild(b);
    });
  }

  /* ---- browse: Bitmap-style cards, districts, activity ---- */
  var br = { tab: "all", q: "", filter: "all", sort: "coord-asc", shown: 24 };
  var BR_PAGE = 24;
  var THUMB_TONES = ["#f4c542", "#ffb020", "#ff7a00", "#c46a1b", "#6e4514"];
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* Deterministic Bitmap-style thumbnail: gold/orange pattern
   * on near-black, unique per plot (seeded by coords + claim
   * id). When the plot's build data is already in memory, the
   * actual 32x32 footprint is rendered in gold tones scaled
   * by block height. */
  function drawThumb(cv, v) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);
    var entry = idx.registry.get(v.plot);
    var built = null;
    if (entry && entry.builds.length) {
      var latest = entry.builds[entry.builds.length - 1];
      if (latest.build.data) built = latest.build.data;
      else if (idx.buildData.has(latest.inscription.id)) {
        built = idx.buildData.get(latest.inscription.id);
      }
    }
    if (built) {
      var top = {};
      built.forEach(function (e) {
        var k = e[0] + "," + e[2];
        if (!top[k] || e[1] > top[k]) top[k] = e[1];
      });
      var cs = Math.min(W / PLOT_W, H / PLOT_W);
      Object.keys(top).forEach(function (k) {
        var parts = k.split(","), bx = Number(parts[0]), bz = Number(parts[1]);
        var tone = THUMB_TONES[Math.min(4, Math.floor(top[k] / PLOT_H * 5))];
        ctx.fillStyle = tone;
        ctx.fillRect(bx * cs + 0.5, bz * cs + 0.5, Math.max(1, cs - 1), Math.max(1, cs - 1));
      });
      return;
    }
    var seed = hashStr(v.x + "," + v.y + ":" + (v.claimInscriptionId || ""));
    var rand = rng(seed);
    var cols = 18, rows = 13, cw = W / cols, ch = H / rows;
    var density = v.status === "claimed" ? 0.5
      : v.status === "pending" ? 0.3
      : v.status === "available" ? 0.16 : 0.045;
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        if (rand() > density) continue;
        ctx.fillStyle = THUMB_TONES[Math.floor(rand() * THUMB_TONES.length)];
        ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
      }
    }
  }
  function browseUniverse() {
    var map = new Map(), me = account();
    idx.registry.forEach(function (entry, n) {
      if (br.tab === "listed" && !idx.listings.has(entry.canonical.inscription.id)) return;
      map.set(n, plotView(n));
    });
    if (br.tab === "all") {
      for (var gy = Math.max(0, view.oy); gy < Math.min(GRID, view.oy + view.span); gy++) {
        for (var gx = Math.max(0, view.ox); gx < Math.min(GRID, view.ox + view.span); gx++) {
          var n = gy * GRID + gx;
          if (!map.has(n)) map.set(n, plotView(n));
        }
      }
    }
    var list = [...map.values()];
    var q = br.q.trim();
    if (q) {
      var m = q.match(/^(\d{1,5})\s*,\s*(\d{1,5})$/);
      if (m) {
        var qn = plotNumber(Number(m[1]), Number(m[2]));
        list = [plotView(qn)];
      } else if (/^\d+$/.test(q) && Number(q) < CAP) {
        list = [plotView(Number(q))];
      } else {
        var ql = q.toLowerCase();
        list = list.filter(function (v) {
          return v.district.toLowerCase().indexOf(ql) >= 0
            || String(v.plot) === q;
        });
      }
    }
    if (br.filter !== "all") {
      list = list.filter(function (v) {
        if (br.filter === "yours") return !!(me && v.owner === me);
        if (br.filter === "claimed") return v.status === "claimed";
        if (br.filter === "unlocked") return v.status === "available";
        if (br.filter === "locked") return v.status === "locked";
        return true;
      });
    }
    list.sort(function (a, b) {
      if (br.sort === "coord-desc") return b.plot - a.plot;
      if (br.sort === "recent") {
        return ((b.claimHeight || 0) - (a.claimHeight || 0)) || (a.plot - b.plot);
      }
      return a.plot - b.plot;
    });
    return list;
  }
  function cardFor(v) {
    var card = el("div", "ka-card");
    var cv = document.createElement("canvas");
    cv.width = 144; cv.height = 108;
    cv.className = "ka-thumb";
    cv.setAttribute("aria-label", "Plot pattern for " + v.x + ", " + v.y);
    card.appendChild(cv);
    drawThumb(cv, v);
    card.appendChild(el("div", "ka-card-name",
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()));
    card.appendChild(el("div", "ka-card-dist", v.district + " · #" + v.plot.toLocaleString()));
    var me = account();
    var sub;
    if (v.status === "claimed") {
      sub = el("div", "ka-card-sub gold",
        "Inscription #" + v.claimNumber
        + (me && v.owner === me ? " · yours" : ""));
    } else if (v.status === "pending") {
      sub = el("div", "ka-card-sub pending",
        "Pending — unconfirmed claim" + (v.pendingCount > 1
          ? " (" + v.pendingCount + ")" : ""));
    } else if (v.status === "available") {
      sub = el("div", "ka-card-sub", "Unclaimed — 1 KAT");
    } else if (v.status === "locked") {
      sub = el("div", "ka-card-sub", "Locked — unlocks at height "
        + v.unlockHeight.toLocaleString());
    } else {
      sub = el("div", "ka-card-sub", v.status);
    }
    card.appendChild(sub);
    var listing = listingFor(v);
    if (listing) {
      card.appendChild(el("div", "ka-card-price",
        fmtKat(listing.priceSat) + " · listed"));
    }
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn" + (listing || v.status === "available" ? " hot" : "");
    if (listing) {
      btn.textContent = "Buy";
      btn.addEventListener("click", function () {
        var tab = document.getElementById("tab-marketplace");
        if (tab && tab.click) tab.click();
        out("Plot " + v.x + ", " + v.y + " is listed for " + fmtKat(listing.priceSat)
          + " — complete the buy in the Marketplace tab (listing "
          + listing.id + "). Nothing bought from the KATLAS tab.");
      });
    } else if (v.status === "available") {
      btn.textContent = "Claim";
      btn.addEventListener("click", function () {
        centerOn(v.x, v.y, Math.min(view.span, 141));
        selectPlot(v.plot);
        claimSelected();
      });
    } else {
      btn.textContent = "View";
      btn.addEventListener("click", function () {
        centerOn(v.x, v.y, Math.min(view.span, 141));
        selectPlot(v.plot);
        var m = $("ka-map");
        if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
      });
    }
    card.appendChild(btn);
    return card;
  }
  function renderBrowse() {
    var grid = $("ka-cards"), count = $("ka-br-count"), more = $("ka-br-more");
    if (!grid) return;
    var act = $("ka-activity");
    if (br.tab === "activity") {
      grid.style.display = "none";
      if (more) more.style.display = "none";
      if (act) act.style.display = "";
      if (count) count.textContent = "";
      renderActivity();
      return;
    }
    grid.style.display = "";
    if (act) act.style.display = "none";
    if (!idx.ready) {
      grid.textContent = "";
      if (count) count.textContent = idx.scanning
        ? "Indexing inscriptions…" : "Index unavailable — " + (idx.error || "not loaded");
      if (more) more.style.display = "none";
      return;
    }
    var list = browseUniverse();
    if (count) {
      count.textContent = list.length.toLocaleString() + " results"
        + (br.tab === "listed" ? " · listed plots only"
          : " · claimed plots + plots in the current map window");
    }
    grid.textContent = "";
    list.slice(0, br.shown).forEach(function (v) { grid.appendChild(cardFor(v)); });
    if (more) {
      more.style.display = list.length > br.shown ? "" : "none";
      more.textContent = "Show more (" + (list.length - br.shown).toLocaleString() + " more)";
    }
  }
  function districtsList() {
    var h = idx.height;
    var frontier = 0;
    if (h !== null) {
      var c = unlockedCountAt(h);
      frontier = Math.max(0, Math.ceil((Math.sqrt(c) - 100) / 2));
    }
    var xLo = GLO - frontier, xHi = GHI + frontier;
    var d0 = districtOf(Math.max(0, xLo), Math.max(0, xLo));
    var d1 = districtOf(Math.min(GRID - 1, xHi), Math.min(GRID - 1, xHi));
    var outList = [];
    for (var dy = d0.dy; dy <= d1.dy; dy++) {
      for (var dx = d0.dx; dx <= d1.dx; dx++) {
        var x0 = GLO + dx * 100, y0 = GLO + dy * 100;
        var claimed = 0;
        idx.registry.forEach(function (entry) {
          var c = coordsOf(entry.plot);
          if (c.x >= x0 && c.x < x0 + 100 && c.y >= y0 && c.y < y0 + 100) claimed++;
        });
        /* Unlocked count from the same validated pass: the
         * same height + rank math the parcels use, counted
         * plot by plot inside this district. */
        var unlockedInDistrict = 0;
        if (h !== null) {
          var uCount = unlockedCountAt(h);
          for (var uy = Math.max(0, y0); uy < Math.min(GRID, y0 + 100); uy++) {
            for (var ux = Math.max(0, x0); ux < Math.min(GRID, x0 + 100); ux++) {
              if (rankOf(plotNumber(ux, uy)) < uCount) unlockedInDistrict++;
            }
          }
        }
        var fullyUnlocked = h !== null
          && isUnlockedAt(plotNumber(Math.min(GRID - 1, x0 + 99), Math.min(GRID - 1, y0 + 99)), h)
          && isUnlockedAt(plotNumber(Math.max(0, x0), Math.max(0, y0)), h)
          && isUnlockedAt(plotNumber(Math.min(GRID - 1, x0 + 99), Math.max(0, y0)), h)
          && isUnlockedAt(plotNumber(Math.max(0, x0), Math.min(GRID - 1, y0 + 99)), h);
        var anyUnlocked = h !== null && [[x0, y0], [x0 + 99, y0], [x0, y0 + 99], [x0 + 99, y0 + 99]]
          .some(function (pt) {
            return pt[0] >= 0 && pt[1] >= 0 && pt[0] < GRID && pt[1] < GRID
              && isUnlockedAt(plotNumber(pt[0], pt[1]), h);
          });
        outList.push({ dx: dx, dy: dy, x0: x0, y0: y0,
          name: (dx === 0 && dy === 0) ? "Genesis District" : "District " + dx + ", " + dy,
          claimed: claimed, unlocked: unlockedInDistrict,
          state: fullyUnlocked ? "Fully unlocked"
            : anyUnlocked ? "Unlocking — frontier ring" : "Locked" });
      }
    }
    return outList;
  }
  function drawDistrictThumb(cv, d) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height, S = 25;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);
    var cw = W / S, ch = H / S, me = account();
    for (var gy = 0; gy < S; gy++) {
      for (var gx = 0; gx < S; gx++) {
        var x = d.x0 + gx * 4, y = d.y0 + gy * 4;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        var n = plotNumber(x, y), entry = idx.registry.get(n);
        var col;
        if (entry) {
          col = (me && liveOwner(entry) === me) ? "#ffd94a"
            : THUMB_TONES[hashStr(String(n)) % 3];
        } else if (idx.height !== null && rankOf(n) < unlockedCountAt(idx.height)) {
          col = "#3a2a12";
        } else col = "#0d0d0f";
        ctx.fillStyle = col;
        ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
      }
    }
  }
  function renderDistricts() {
    var grid = $("ka-districts");
    if (!grid) return;
    grid.textContent = "";
    if (!idx.ready) {
      grid.appendChild(el("div", "fg-help",
        idx.scanning ? "Indexing…" : "Districts load with the index."));
      return;
    }
    districtsList().forEach(function (d) {
      var card = el("div", "ka-card");
      var cv = document.createElement("canvas");
      cv.width = 144; cv.height = 108; cv.className = "ka-thumb";
      card.appendChild(cv);
      drawDistrictThumb(cv, d);
      card.appendChild(el("div", "ka-card-name", d.name));
      card.appendChild(el("div", "ka-card-sub",
        "Claimed " + d.claimed.toLocaleString() + " / 10,000 plots · Unlocked "
        + d.unlocked.toLocaleString() + " / 10,000 · " + d.state));
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn";
      b.textContent = "Open district";
      b.addEventListener("click", function () {
        setView(d.x0, d.y0, 100);
        out("Map jumped to " + d.name + " (plots X " + Math.max(0, d.x0)
          + "–" + (d.x0 + 99) + ", Y " + Math.max(0, d.y0) + "–" + (d.y0 + 99) + ").");
        var m = $("ka-map");
        if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
      });
      card.appendChild(b);
      grid.appendChild(card);
    });
  }
  function renderActivity() {
    var box = $("ka-activity");
    if (!box) return;
    box.textContent = "";
    if (!idx.ready) {
      box.appendChild(el("div", "fg-help", "Activity loads with the index."));
      return;
    }
    var events = [];
    idx.registry.forEach(function (entry) {
      var insc = entry.canonical.inscription;
      var v = plotView(entry.plot);
      events.push({ h: insc.height || 0, text: "Claim · Plot " + v.x + ", " + v.y
        + " (#" + v.plot.toLocaleString() + ") claimed by " + (insc.owner || "unknown")
        + " · inscription #" + insc.number, id: insc.id });
      entry.builds.forEach(function (b) {
        events.push({ h: b.inscription.height || 0,
          text: "Build · Plot " + v.x + ", " + v.y + " build v" + b.build.v
          + " (" + (b.build.data ? b.build.data.length : b.build.count || 0)
          + " blocks) · inscription #" + b.inscription.number,
          id: b.inscription.id });
      });
    });
    idx.pending.forEach(function (list, n) {
      var v = plotView(n);
      list.forEach(function (p) {
        events.push({ h: (idx.height || 0) + 1,
          text: "Claim pending · Plot " + v.x + ", " + v.y
          + " (#" + n.toLocaleString() + ") claimed by "
          + (p.inscription.owner || "unknown")
          + " · inscription " + p.inscription.id + " · UNCONFIRMED",
          id: p.inscription.id });
      });
    });
    var byClaimId = {};
    idx.registry.forEach(function (entry) {
      byClaimId[entry.canonical.inscription.id] = entry.plot;
    });
    idx.listings.forEach(function (l, assetId) {
      if (!(assetId in byClaimId)) return;
      var v = plotView(byClaimId[assetId]);
      events.push({ h: idx.height || 0,
        text: "Listed · Plot " + v.x + ", " + v.y + " listed for "
          + fmtKat(l.priceSat) + " by " + l.sellerAddress, id: assetId });
    });
    idx.trades.forEach(function (t) {
      if (!t || !(t.assetId in byClaimId)) return;
      var v = plotView(byClaimId[t.assetId]);
      events.push({ h: idx.height || 0,
        text: "Sale · Plot " + v.x + ", " + v.y + " sold for "
          + fmtKat(t.priceSat || 0) + " · " + (t.sellerAddress || "?")
          + " → " + (t.buyerAddress || "?"), id: t.assetId });
    });
    events.sort(function (a, b) { return b.h - a.h; });
    if (!events.length) {
      box.appendChild(el("div", "fg-help",
        "No KATLAS activity yet — claims, builds, listings and sales will appear here from the local index and gateway trades."));
      return;
    }
    events.slice(0, 60).forEach(function (ev) {
      var row = el("div", "ka-act-row");
      row.appendChild(document.createTextNode(ev.text + " · "));
      var a = document.createElement("a");
      a.href = (gw() || "") + "/inscription/" + encodeURIComponent(ev.id);
      a.target = "_blank"; a.rel = "noopener";
      a.textContent = ev.id;
      row.appendChild(a);
      box.appendChild(row);
    });
  }
  function wireBrowse() {
    function tabBtn(id, tab) {
      var b = $(id);
      if (!b) return;
      b.addEventListener("click", function () {
        br.tab = tab; br.shown = BR_PAGE;
        ["ka-br-tab-all", "ka-br-tab-listed", "ka-br-tab-activity"].forEach(function (x) {
          var n = $(x);
          if (n) n.setAttribute("aria-selected", x === id ? "true" : "false");
        });
        renderBrowse();
        out("Browse tab: " + tab + ".");
      });
    }
    tabBtn("ka-br-tab-all", "all");
    tabBtn("ka-br-tab-listed", "listed");
    tabBtn("ka-br-tab-activity", "activity");
    var search = $("ka-br-search");
    if (search) search.addEventListener("input", function () {
      br.q = search.value; br.shown = BR_PAGE; renderBrowse();
    });
    var filter = $("ka-br-filter");
    if (filter) filter.addEventListener("change", function () {
      br.filter = filter.value; br.shown = BR_PAGE; renderBrowse();
    });
    var sort = $("ka-br-sort");
    if (sort) sort.addEventListener("change", function () {
      br.sort = sort.value; br.shown = BR_PAGE; renderBrowse();
    });
    var more = $("ka-br-more");
    if (more) more.addEventListener("click", function () {
      br.shown += BR_PAGE; renderBrowse();
    });
  }

  /* Deep links (wallet Plots cards + extension View/Build):
   *   #katlas/plot/<n>         map centred, plot card open
   *   #katlas/plot/<n>/city    + city viewer spawned at the plot
   *   #katlas/plot/<n>/build   + build editor open for the plot
   * The hash carries ONLY public data (a plot number). Tab
   * switching goes through the portal's global select() when it
   * is present; selection re-applies after the first index scan
   * so the card shows indexed state, not a pre-scan guess. */
  var deepLinkPending = null;
  function deepLink() {
    var hash = (typeof location !== "undefined" && location.hash) || "";
    var m = /^#katlas\/plot\/(\d{1,8})(?:\/(city|build))?$/
      .exec(hash);
    if (!m) { deepLinkPending = null; return false; }
    var n = Number(m[1]);
    if (!Number.isInteger(n) || n < 0 || n >= CAP) return false;
    deepLinkPending = { plot: n, mode: m[2] || "" };
    applyDeepLink();
    return true;
  }
  function applyDeepLink() {
    var d = deepLinkPending;
    if (!d) return;
    if (typeof window.select === "function") {
      try { window.select("katlas", false); } catch (e) { /* noop */ }
    }
    var c = coordsOf(d.plot);
    setView(c.x - 35, c.y - 35, 71);
    selectPlot(d.plot);
    if (d.mode === "city") openCity();
    if (d.mode === "build") openEditor(d.plot);
  }
  if (typeof window.addEventListener === "function") {
    window.addEventListener("hashchange", deepLink);
  }

  function init() {
    if (!$("panel-katlas")) return;
    wireMap(); wireViewer(); wireEditor(); wireBrowse(); wireCity();
    var mineBtn = $("ka-mine-btn");
    if (mineBtn) mineBtn.addEventListener("click", function () {
      loadMine();
      out("My Plots refreshed from the local index — tap one to jump to it on the map.");
    });
    renderStatus();
    drawMap();
    deepLink();
    scanIndex().then(function () {
      loadMarkets();
      if (deepLinkPending) applyDeepLink();
    });
    setInterval(function () {
      var p = $("panel-katlas");
      if (p && !p.hidden) scanIndex();
    }, 30000);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();
  window.__katKatlas = {
    scanIndex: scanIndex, plotView: plotView, selectPlot: selectPlot,
    drawThumb: drawThumb, deepLink: deepLink,
    claimSelected: claimSelected, openViewer: openViewer,
    openEditor: openEditor, loadMine: loadMine,
    parseInscription: parseInscription,
    unlockedCountAt: unlockedCountAt, isUnlockedAt: isUnlockedAt,
    unlockHeightOf: unlockHeightOf, rankOf: rankOf, ringOf: ringOf,
    districtOf: districtOf, setView: setView, drawMap: drawMap,
    cellColor: cellColor, browseUniverse: browseUniverse,
    districtsList: districtsList,
    city: { open: openCity, close: closeCity,
      info: function () {
        return { open: city.open, hasGl: !!city.gl,
          instances: city.instCount, fps: city.fps,
          chunkKey: city.chunkKey };
      } },
    indexInfo: function () {
      return { ready: idx.ready, stale: idx.stale, error: idx.error,
        height: idx.height, scanned: idx.scanned, total: idx.total,
        claimedCount: idx.claimedCount, buildCount: idx.buildCount,
        pendingCount: pendingTotal(), pendingBuildCount: idx.pendingBuildCount,
        rejectedCount: idx.rejectedCount, contentFailed: idx.contentFailed,
        listings: idx.listings.size };
    },
    COLORS: COL
  };
})();
