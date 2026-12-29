/* KAT NFT Market — storefront glue (2026-12-27, rev 2:
 * OpenSea / Magic Eden shape per DeWayn's design direction).
 * Everything the standalone page adds around the shipped
 * portal market module (src/markets-ui.js, inlined verbatim
 * after this script):
 *   - hero stats + a listings cache,
 *   - COLLECTIONS with live stat strips (items + floor from
 *     active listings; volume + sales from REAL settlements
 *     only — the sold records the gateway returns),
 *   - collection pages: banner + stat strip + real
 *     settlement history (provenance over promises),
 *   - a KAT-BACKED badge that reads backing state from data
 *     (?backing= / localStorage / backing.json beside the
 *     page) and shows NOTHING until backing exists,
 *   - left-rail filters (category, asking-price range,
 *     sort, classified-sats rarity) composed over the
 *     module's own chips, plus card search,
 *   - the listing DETAIL view (window.__katMarketDetail),
 *   - the Rare KATs shelf fed by the KAT Rare KATs index API.
 * Prices are sellers' asking prices everywhere; no USD, no
 * valuation language, no invented numbers. */
(function () {
  "use strict";
  var G = KAT_GATEWAY;
  function el(id) { return document.getElementById(id); }
  function kat(sat) {
    return (sat / 1e8).toFixed(8).replace(/0+$/, "").replace(/\.$/, ".0") + " KAT";
  }
  function getJson(path, ms) {
    return fetch(G + path, { credentials: "omit", cache: "no-store",
      signal: AbortSignal.timeout(ms || 12000) })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) {
          if (r.status !== 200 || !d || d.ok === false)
            throw new Error("gateway " + path + " HTTP " + r.status);
          return d;
        });
      });
  }
  function M() { return window.__katMarkets || null; }

  /* ---------- caches ---------- */
  var cache = {};        /* listing id -> active listing */
  var cacheList = [];
  var soldList = [];     /* real settlements (gateway window) */
  var shelfSet = {};     /* listing id -> classified sats[] */
  function refreshCache() {
    return getJson("/markets/listings?status=active").then(function (d) {
      cacheList = Array.isArray(d) ? d : (d.listings || []);
      cache = {};
      cacheList.forEach(function (l) { cache[l.id] = l; });
      var hc = el("hs-count");
      if (hc) hc.textContent = cacheList.length + " active";
      return cacheList;
    }).catch(function () {
      var hc = el("hs-count");
      if (hc) hc.textContent = "UNKNOWN — gateway unreachable";
      return [];
    });
  }
  function refreshSold() {
    return getJson("/markets/listings?status=sold").then(function (d) {
      soldList = Array.isArray(d) ? d : (d.listings || []);
      return soldList;
    }).catch(function () { soldList = []; return []; });
  }
  getJson("/status").then(function (d) {
    var h = el("hs-height");
    if (h) h.textContent = d.height != null ? String(d.height) : "UNKNOWN";
  }).catch(function () {
    var h = el("hs-height");
    if (h) h.textContent = "UNKNOWN";
  });

  /* ---------- collections ---------- */
  function kindOf(l) {
    var m = M();
    if (!m) return l.assetType === "rune" ? "rune" : "inscription";
    return m.listingKind(l, m.kinds());
  }
  function collKey(l) {
    var k = kindOf(l);
    return k === "rune" ? "rune:" + l.assetId : k;
  }
  var COLL_DEFS = {
    plot: { name: "KATLAS Plots", desc: "Land in the KATLAS city. Buildings travel with the plot — the buyer gets the land and everything built on it." },
    citizen: { name: "KATLAS Citizens", desc: "Voxel citizens of the KATLAS city — the avatar follows whoever holds the character inscription." },
    inscription: { name: "Inscriptions", desc: "KATORDINALS inscriptions of every other kind — art, text, code, media." },
  };
  function collName(key) {
    if (COLL_DEFS[key]) return COLL_DEFS[key].name;
    if (key.indexOf("rune:") === 0) {
      var id = key.slice(5);
      return "KatRune " + (runeNames[id] || id);
    }
    return key;
  }
  var runeNames = {};
  function resolveRuneName(id) {
    if (runeNames[id]) return;
    runeNames[id] = id;
    getJson("/rune/" + encodeURIComponent(id)).then(function (d) {
      var r = (d && d.rune) || d || {};
      if (r.spacedName || r.name) {
        runeNames[id] = String(r.spacedName || r.name) + " (" + id + ")";
        renderCollections();
      }
    }).catch(function () {});
  }
  function collStats(key) {
    var act = cacheList.filter(function (l) { return collKey(l) === key; });
    var sold = soldList.filter(function (l) { return collKey(l) === key; });
    var floor = null;
    act.forEach(function (l) {
      if (Number.isSafeInteger(l.priceSat) && (floor === null || l.priceSat < floor))
        floor = l.priceSat;
    });
    var vol = sold.reduce(function (s, l) {
      return s + (Number.isSafeInteger(l.priceSat) ? l.priceSat : 0);
    }, 0);
    return { items: act.length, floor: floor, volume: vol, sales: sold.length, sold: sold };
  }
  function allCollKeys() {
    var seen = {}, keys = [];
    cacheList.concat(soldList).forEach(function (l) {
      var k = collKey(l);
      if (!seen[k]) { seen[k] = 1; keys.push(k); }
    });
    var order = { plot: 0, citizen: 1, inscription: 2 };
    keys.sort(function (a, b) {
      var ka = a.indexOf("rune:") === 0 ? 3 : (order[a] != null ? order[a] : 4);
      var kb = b.indexOf("rune:") === 0 ? 3 : (order[b] != null ? order[b] : 4);
      return ka - kb || a.localeCompare(b);
    });
    return keys;
  }

  /* ---------- KAT-Backed (data-driven; empty until DeFi) ---------- */
  var backing = null;
  function backedEntry(key) {
    var b = backing && backing.collections && backing.collections[key];
    return b && b.backed === true ? b : null;
  }
  function loadBacking() {
    try {
      var q = new URLSearchParams(location.search).get("backing");
      if (q) { backing = JSON.parse(q); return; }
    } catch (e) {}
    try {
      var ls = localStorage.getItem("katMarketBacking");
      if (ls) { backing = JSON.parse(ls); return; }
    } catch (e) {}
    fetch("backing.json", { credentials: "omit", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.collections) { backing = j; renderCollections(); }
      })
      .catch(function () {});
  }
  /* Safe-DOM helpers (no innerHTML anywhere in this file —
   * the repo lint bans the sink): the KAT-BACKED badge and the
   * stat-strip spans are built as elements, with every dynamic
   * string landing in textContent. */
  function appendBadge(parent, key) {
    if (!backedEntry(key)) return;
    parent.appendChild(document.createTextNode(" "));
    var sp = document.createElement("span");
    sp.className = "backed";
    sp.textContent = "KAT-BACKED";
    parent.appendChild(sp);
  }
  function statSpan(label, value) {
    var sp = document.createElement("span");
    sp.appendChild(document.createTextNode(label));
    var b = document.createElement("b");
    b.textContent = value;
    sp.appendChild(b);
    return sp;
  }

  /* ---------- collection rankings (restyled 2026-12-27) ----------
   * DeWayn, scrolling the storefront: the Collections block "still
   * look very ugly" — a tower of identical tall cards, stats in a
   * ragged wrap, no rank order. It is now a rankings table in the
   * OpenSea / Magic Eden shape: one bordered panel, a header row,
   * and one compact row per collection RANKED by real settled
   * volume (then sales, then items) — the exact same collStats
   * numbers as before (floor = lowest active asking, volume/sales
   * from real settlements in the gateway window). No new data,
   * nothing projected. The whole row opens the collection. */
  function rankHeadCell(text, full, cls) {
    var sp = document.createElement("span");
    sp.className = "rk-h" + (cls ? " " + cls : "");
    sp.textContent = text;
    if (full) sp.title = full;
    return sp;
  }
  function rankStat(label, value) {
    var sp = document.createElement("span");
    sp.className = "rk-stat";
    var lab = document.createElement("i");
    lab.className = "rk-lab";
    lab.textContent = label;
    sp.appendChild(lab);
    var val = document.createElement("b");
    val.textContent = value;
    sp.appendChild(val);
    return sp;
  }
  var currentColl = null;
  function renderCollections() {
    var box = el("collections");
    if (!box) return;
    var keys = allCollKeys();
    if (!keys.length) {
      box.textContent = "";
      var np = document.createElement("p");
      np.className = "sub";
      np.textContent = "No collections to show — the gateway returned no listings or settlements. Nothing invented.";
      box.appendChild(np);
      return;
    }
    keys.forEach(function (key) {
      if (key.indexOf("rune:") === 0) resolveRuneName(key.slice(5));
    });
    var ranked = keys.map(function (key) {
      return { key: key, s: collStats(key) };
    });
    ranked.sort(function (a, b) {
      return b.s.volume - a.s.volume || b.s.sales - a.s.sales
        || b.s.items - a.s.items
        || collName(a.key).localeCompare(collName(b.key));
    });
    box.textContent = "";
    var head = document.createElement("div");
    head.className = "rk-head";
    head.appendChild(rankHeadCell("#"));
    head.appendChild(rankHeadCell("Collection"));
    head.appendChild(rankHeadCell("Floor", "Floor — lowest asking", "r"));
    head.appendChild(rankHeadCell("Volume", "Volume — real settlements", "r"));
    head.appendChild(rankHeadCell("Sales", null, "r"));
    head.appendChild(rankHeadCell("Items", null, "r"));
    box.appendChild(head);
    ranked.forEach(function (r, i) {
      var key = r.key, s = r.s;
      var row = document.createElement("button");
      row.type = "button";
      row.className = "rk-row";
      var rk = document.createElement("span");
      rk.className = "rk-rank";
      rk.textContent = String(i + 1);
      row.appendChild(rk);
      var nm = document.createElement("span");
      nm.className = "rk-name";
      var nmt = document.createElement("span");
      nmt.className = "rk-nmt";
      nmt.textContent = collName(key);
      appendBadge(nmt, key);
      nm.appendChild(nmt);
      var ds = document.createElement("span");
      ds.className = "rk-desc";
      ds.textContent = COLL_DEFS[key] ? COLL_DEFS[key].desc
        : "Whole-outpoint listings of this rune.";
      nm.appendChild(ds);
      row.appendChild(nm);
      var stats = document.createElement("span");
      stats.className = "rk-stats";
      stats.appendChild(rankStat("Floor", s.floor === null ? "—" : kat(s.floor)));
      stats.appendChild(rankStat("Volume", kat(s.volume)));
      stats.appendChild(rankStat("Sales", String(s.sales)));
      stats.appendChild(rankStat("Items", String(s.items)));
      row.appendChild(stats);
      row.addEventListener("click", function () { selectCollection(key, true); });
      box.appendChild(row);
    });
    var note = el("collections-status");
    if (note) note.textContent = "";
  }

  function assetLabel(l) {
    var m = M();
    if (m && l.assetType === "inscription") {
      var k = m.kinds()[l.assetId];
      if (k && k.state === "done") {
        if (k.kind === "plot" && k.plot != null) return "Plot #" + Number(k.plot).toLocaleString();
        if (k.kind === "citizen") return (k.name || "KATLAS Citizen") + " (character)";
      }
    }
    if (l.assetType === "rune") return "KatRune " + l.assetId;
    return "Inscription " + String(l.assetId).slice(0, 12) + "…";
  }
  function renderBanner(key) {
    var b = el("collection-banner");
    if (!b) return;
    if (!key) { b.hidden = true; b.textContent = ""; return; }
    var s = collStats(key);
    var be = backedEntry(key);
    b.textContent = "";
    var h = document.createElement("h3");
    h.textContent = collName(key);
    appendBadge(h, key);
    b.appendChild(h);
    var desc = document.createElement("p");
    desc.className = "sub";
    desc.textContent = COLL_DEFS[key] ? COLL_DEFS[key].desc
      : "Whole-outpoint listings of this rune.";
    b.appendChild(desc);
    if (be) {
      var bp = document.createElement("p");
      bp.className = "sub";
      bp.appendChild(document.createTextNode("KAT-Backed: the launcher staked "));
      var stake = document.createElement("b");
      stake.textContent = Number.isSafeInteger(be.stakeSat) ? kat(be.stakeSat) : "KAT";
      bp.appendChild(stake);
      bp.appendChild(document.createTextNode(
        " before this collection opened — recorded backing data, shown only because the record exists."));
      b.appendChild(bp);
    }
    var stats = document.createElement("div");
    stats.className = "stats";
    stats.appendChild(statSpan("Items", String(s.items)));
    stats.appendChild(statSpan("Floor — lowest asking price", s.floor === null ? "—" : kat(s.floor)));
    stats.appendChild(statSpan("Volume — real settlements", kat(s.volume)));
    stats.appendChild(statSpan("Sales", String(s.sales)));
    b.appendChild(stats);
    var atomic = document.createElement("p");
    atomic.className = "sub";
    atomic.textContent = "Atomic settlement — payment and asset move together in the same on-chain transaction, or neither moves.";
    b.appendChild(atomic);
    var hist = document.createElement("div");
    hist.className = "hist";
    var hh = document.createElement("h4");
    if (s.sold.length) {
      hh.textContent = "SETTLEMENT HISTORY — REAL SALES ONLY";
      hist.appendChild(hh);
      s.sold.slice().sort(function (a2, b2) {
        return (b2.soldHeight || 0) - (a2.soldHeight || 0);
      }).slice(0, 8).forEach(function (l) {
        var r = document.createElement("div");
        r.className = "hist-row";
        var a1 = document.createElement("span");
        a1.textContent = assetLabel(l);
        r.appendChild(a1);
        var a2 = document.createElement("span");
        a2.className = "p";
        a2.textContent = kat(l.priceSat);
        r.appendChild(a2);
        var a3 = document.createElement("span");
        a3.textContent = "block " + (l.soldHeight != null ? l.soldHeight : "?");
        r.appendChild(a3);
        if (l.soldTxid) {
          var tx = document.createElement("a");
          tx.href = G + "/tx/" + l.soldTxid;
          tx.target = "_blank";
          tx.rel = "noopener noreferrer";
          tx.textContent = "settlement tx";
          r.appendChild(tx);
        }
        hist.appendChild(r);
      });
    } else {
      hh.textContent = "SETTLEMENT HISTORY";
      hist.appendChild(hh);
      var np = document.createElement("p");
      np.className = "sub";
      np.textContent = "No settled sales for this collection in the gateway window yet — the first real sale will appear here with its transaction.";
      hist.appendChild(np);
    }
    b.appendChild(hist);
    var pp = document.createElement("p");
    pp.style.marginTop = "10px";
    var bc = document.createElement("button");
    bc.type = "button";
    bc.className = "btn";
    bc.id = "banner-clear";
    bc.textContent = "← Show all collections";
    bc.addEventListener("click", function () { selectCollection(null, true); });
    pp.appendChild(bc);
    b.appendChild(pp);
    b.hidden = false;
  }
  function chipClick(label) {
    var chips = document.querySelectorAll("#kmkt-list .kmkt-chips .btn");
    for (var i = 0; i < chips.length; i++) {
      if ((chips[i].textContent || "").indexOf(label) === 0) { chips[i].click(); return true; }
    }
    return false;
  }
  function selectCollection(key, scroll) {
    currentColl = key;
    renderBanner(key);
    var m = M();
    if (!key) { chipClick("All"); }
    else if (key === "plot") chipClick("Plots");
    else if (key === "citizen") chipClick("Citizens");
    else if (key === "inscription") chipClick("Inscriptions");
    else if (key.indexOf("rune:") === 0 && m) m.showRune(key.slice(5));
    if (scroll) {
      var b = el("board-h");
      if (b && b.scrollIntoView) b.scrollIntoView({ block: "start" });
    }
    setTimeout(applyView, 120);
  }

  /* ---------- view filters (rail + search + sort) ---------- */
  var view = { min: null, max: null, sort: "recent", rare: false };
  var ordStamp = 0, ordOf = {};
  function searchText(l) {
    var parts = [l.assetId, l.assetType, l.sellerAddress, l.id];
    var m = M();
    if (m && l.assetType === "inscription") {
      var k = m.kinds()[l.assetId];
      if (k && k.state === "done") {
        if (k.kind) parts.push(k.kind);
        if (k.plot != null) parts.push("plot " + k.plot, "#" + k.plot, String(k.plot));
        if (k.name) parts.push(k.name);
      }
    }
    if (l.assetType === "rune") parts.push("rune");
    return parts.join(" ").toLowerCase();
  }
  function applyView() {
    var q = ((el("mk-search") || {}).value || "").trim().toLowerCase();
    var cards = document.querySelectorAll("#kmkt-list .kmkt-card");
    var vis = 0;
    cards.forEach(function (c) {
      var id = c.dataset && c.dataset.listingId;
      if (id && ordOf[id] === undefined) ordOf[id] = ordStamp++;
      var l = id ? cache[id] : null;
      var show = true;
      if (q && l && searchText(l).indexOf(q) < 0) show = false;
      if (l && Number.isSafeInteger(l.priceSat)) {
        if (view.min !== null && l.priceSat < view.min) show = false;
        if (view.max !== null && l.priceSat > view.max) show = false;
      }
      if (view.rare && !(id && shelfSet[id])) show = false;
      c.style.display = show ? "" : "none";
      if (show) vis++;
    });
    document.querySelectorAll("#kmkt-list .kmkt-group").forEach(function (h) {
      var g = h.nextElementSibling;
      if (!g || !g.classList.contains("kmkt-cards")) return;
      var any = false;
      g.querySelectorAll(".kmkt-card").forEach(function (c) {
        if (c.style.display !== "none") any = true;
      });
      h.style.display = any ? "" : "none";
      g.style.display = any ? "" : "none";
    });
    if (view.sort !== "recent") {
      var dir = view.sort === "priceAsc" ? 1 : -1;
      document.querySelectorAll("#kmkt-list .kmkt-cards").forEach(function (g) {
        var kids = Array.prototype.slice.call(g.querySelectorAll(".kmkt-card"));
        kids.sort(function (a, b) {
          var la = cache[a.dataset.listingId], lb = cache[b.dataset.listingId];
          var pa = la && Number.isSafeInteger(la.priceSat) ? la.priceSat : Infinity;
          var pb = lb && Number.isSafeInteger(lb.priceSat) ? lb.priceSat : Infinity;
          return (pa - pb) * dir;
        });
        kids.forEach(function (k) { g.appendChild(k); });
      });
    }
    var sn = el("mk-search-note");
    if (sn) sn.textContent = q
      ? "Search matches " + vis + " loaded card(s). Cards load 24 at a time — “Load all listings” searches the full board."
      : "";
    var vn = el("view-note");
    if (vn) {
      var bits = [];
      if (view.min !== null || view.max !== null)
        bits.push("price " + (view.min !== null ? "≥ " + kat(view.min) : "") +
          (view.min !== null && view.max !== null ? " and " : "") +
          (view.max !== null ? "≤ " + kat(view.max) : ""));
      if (view.sort !== "recent") bits.push(view.sort === "priceAsc" ? "sorted by price ↑" : "sorted by price ↓");
      if (view.rare) bits.push("classified sats only");
      vn.textContent = bits.length
        ? "View: " + vis + " card(s) — " + bits.join(", ") + "."
        : "";
    }
    /* mirror the module chips into the rail */
    var pressed = {};
    document.querySelectorAll("#kmkt-list .kmkt-chips .btn").forEach(function (ch) {
      if (ch.getAttribute("aria-pressed") === "true") {
        var t = ch.textContent || "";
        ["All", "Inscriptions", "Plots", "Citizens", "KATRUNES"].forEach(function (w) {
          if (t.indexOf(w) === 0) pressed[w] = 1;
        });
      }
    });
    document.querySelectorAll("#rail-cats .rail-cat").forEach(function (b) {
      var map = { all: "All", inscription: "Inscriptions", plot: "Plots", citizen: "Citizens", rune: "KATRUNES" };
      b.setAttribute("aria-pressed", pressed[map[b.dataset.cat]] ? "true" : "false");
    });
  }
  var viewTimer = null;
  function scheduleView() {
    if (viewTimer) clearTimeout(viewTimer);
    viewTimer = setTimeout(applyView, 180);
  }

  /* ---------- detail view ---------- */
  function openDetail(l) {
    var m = M();
    var kind = kindOf(l);
    var b = m ? m.breakdown(l.priceSat) : null;
    var dt = el("detail-title");
    dt.textContent = (kind === "plot" ? "KATLAS Plot listing"
      : kind === "citizen" ? "KATLAS Citizen listing"
      : kind === "rune" ? "KatRune listing" : "Inscription listing");
    appendBadge(dt, collKey(l));
    var art = el("detail-art");
    art.textContent = "";
    var info = m ? m.kinds()[l.assetId] : null;
    if ((kind === "plot" || kind === "citizen") && info && info.state === "done") {
      var cv = document.createElement("canvas");
      if (kind === "plot") {
        cv.width = 288; cv.height = 216;
        try {
          window.__katKatlas.drawThumb(cv, {
            plot: info.plot, x: info.plot % 10000, y: Math.floor(info.plot / 10000),
            claimInscriptionId: l.assetId,
          });
          art.appendChild(cv);
        } catch (e) { art.textContent = "Plot preview unavailable."; }
      } else {
        cv.width = 216; cv.height = 324;
        try {
          window.__katKatlas.characters.drawPortrait(cv, info.traits);
          art.appendChild(cv);
        } catch (e) { art.textContent = "Citizen portrait unavailable."; }
      }
    } else if (l.assetType === "inscription" && window.__katPreview) {
      var n = window.__katPreview.node({
        ct: l.contentType, url: G + "/content/" + l.assetId,
        preview: G + "/preview/" + l.assetId, thumb: false,
        name: "Inscription " + l.assetId.slice(0, 12),
      });
      if (n) art.appendChild(n);
      else art.textContent = "Preview not renderable for this content type — use Content / Raw for the exact bytes.";
    } else if (l.assetType === "rune") {
      art.textContent = "Loading KatRune…";
      getJson("/rune/" + encodeURIComponent(l.assetId)).then(function (d) {
        var r = (d && d.rune) || d || {};
        art.textContent = "";
        var ln = window.__katPreview && window.__katPreview.logoNode(r, r.spacedName || r.name);
        if (ln) art.appendChild(ln);
        else {
          var coin = document.createElement("div");
          coin.textContent = String(r.symbol || "K");
          coin.style.cssText = "display:grid;place-items:center;width:120px;height:120px;border-radius:50%;font:900 48px system-ui,sans-serif;color:#fff;background:radial-gradient(circle at 32% 28%,#f59e0b,#92400e 70%)";
          art.appendChild(coin);
          var cap = document.createElement("div");
          cap.textContent = "no logo etched";
          cap.className = "kmkt-meta";
          art.appendChild(cap);
        }
      }).catch(function () { art.textContent = "KatRune data UNKNOWN — gateway did not answer."; });
    } else {
      art.textContent = "Preview UNKNOWN — asset not recognized.";
    }
    var rows = [];
    function row(k, v, mono, bold) {
      rows.push({ k: k, v: v, mono: !!mono, bold: !!bold });
    }
    if (kind === "plot" && info && info.plot != null) {
      var labels = m ? m.katlasNumberLabels(info.plot) : [];
      row("Plot", "#" + Number(info.plot).toLocaleString() +
        (labels.length ? " · " + labels.join(" · ") : ""));
    }
    if (kind === "citizen" && info && info.name) row("Citizen", info.name);
    row("Asset id", l.assetId, true);
    var op = l.outpoint || {};
    row("Asset UTXO", (op.txid || "UNKNOWN") + ":" +
      (op.vout == null ? "" : op.vout), true);
    row("Postage", Number.isSafeInteger(l.assetValueSat) ? l.assetValueSat + " sat" : "UNKNOWN");
    if (b) {
      row("Asking price", kat(b.priceSat), false, true);
      row("Marketplace fee (1.5%, buyer pays)", kat(b.feeSat));
      row("Total before network fee", kat(b.totalSat));
    } else {
      row("Asking price", "UNKNOWN — listing carried no priceSat");
    }
    row("Seller", l.sellerAddress || "UNKNOWN", true);
    row("Status", (l.status || "UNKNOWN") +
      (l.expiresAt ? " · expires " + new Date(l.expiresAt * 1000).toISOString() : ""));
    row("Settlement", "Atomic — payment and asset move together in one on-chain transaction, or neither moves");
    row("Network", "KAT testnet — coins have no value");
    var dbody = el("detail-body");
    dbody.textContent = "";
    var table = document.createElement("table");
    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      var tdK = document.createElement("td");
      tdK.className = "k";
      tdK.textContent = r.k;
      tr.appendChild(tdK);
      var tdV = document.createElement("td");
      if (r.mono) tdV.className = "mono";
      if (r.bold) {
        var bb = document.createElement("b");
        bb.textContent = r.v;
        tdV.appendChild(bb);
      } else {
        tdV.textContent = r.v;
      }
      tr.appendChild(tdV);
      table.appendChild(tr);
    });
    dbody.appendChild(table);
    if (kind === "plot" && m) {
      var wp = document.createElement("p");
      wp.className = "warn";
      wp.textContent = m.PLOT_SALE_WARNING;
      dbody.appendChild(wp);
    }
    if (kind === "citizen" && m) {
      var wc = document.createElement("p");
      wc.className = "warn";
      wc.textContent = m.CITIZEN_SALE_WARNING;
      dbody.appendChild(wc);
    }
    var ex = document.createElement("p");
    ex.className = "kmkt-explain";
    ex.textContent = m ? m.BEARER_WARNING :
      "Listing = signed offer in orderbook (off-chain). Sale settles on-chain in one tx.";
    dbody.appendChild(ex);
    var row2 = el("detail-row");
    row2.textContent = "";
    function linkBtn(label, href) {
      var a = document.createElement("a");
      a.className = "btn"; a.textContent = label; a.href = href;
      a.target = "_blank"; a.rel = "noopener noreferrer";
      return a;
    }
    if (l.assetType === "inscription") {
      row2.appendChild(linkBtn("Preview", G + "/preview/" + l.assetId));
      row2.appendChild(linkBtn("Content / Raw", G + "/content/" + l.assetId));
    }
    var buy = document.createElement("button");
    buy.type = "button"; buy.className = "btn hot"; buy.textContent = "Buy (testnet)";
    buy.addEventListener("click", function () {
      closeDetail();
      if (m && m.buyListing) m.buyListing(l);
      var o = el("kmkt-out");
      if (o && o.scrollIntoView) o.scrollIntoView({ block: "center" });
    });
    row2.appendChild(buy);
    var del = document.createElement("button");
    del.type = "button"; del.className = "btn"; del.textContent = "Delist offer";
    del.addEventListener("click", function () {
      closeDetail();
      if (m && m.cancelListing) m.cancelListing(l);
      var o = el("kmkt-out");
      if (o && o.scrollIntoView) o.scrollIntoView({ block: "center" });
    });
    row2.appendChild(del);
    el("detail").classList.add("open");
  }
  function closeDetail() { el("detail").classList.remove("open"); }
  window.__katMarketDetail = openDetail;

  /* ---------- Rare KATs shelf ---------- */
  var RS_BASE = (function () {
    try {
      var q = new URLSearchParams(location.search).get("api");
      if (q) return q.replace(/\/$/, "");
      var ls = localStorage.getItem("katRareSatsApi");
      if (ls) return ls.replace(/\/$/, "");
    } catch (e) {}
    return "https://gateway.8ie8ieengine.xyz/rare-sats-api";
  })();
  function rsGet(path) {
    return fetch(RS_BASE + path, { credentials: "omit", cache: "no-store",
      signal: AbortSignal.timeout(9000) })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
  }
  function classifiedOf(d) {
    if (!d || typeof d !== "object") return [];
    var u = d.utxo && typeof d.utxo === "object" ? d.utxo : d;
    var cs = u.classifiedSats || u.classified || [];
    if (!Array.isArray(cs) && u.sats && Array.isArray(u.sats.classified))
      cs = u.sats.classified;
    return Array.isArray(cs) ? cs : [];
  }
  function hasClassified(d) {
    if (!d || typeof d !== "object") return false;
    var u = d.utxo && typeof d.utxo === "object" ? d.utxo : d;
    return u.hasClassified === true || classifiedOf(d).length > 0;
  }
  function exoticNames(x) {
    var out = [];
    function push(v) {
      if (typeof v === "string") out.push(v);
      else if (v && typeof v === "object" && (v.kind || v.name)) out.push(v.kind || v.name);
    }
    if (Array.isArray(x)) x.forEach(push);
    else if (x && typeof x === "object") Object.keys(x).forEach(function (k) {
      if (x[k] === true) out.push(k); else push(x[k]);
    });
    return out;
  }
  function shelfCard(l, sats) {
    var m = M();
    var c = document.createElement("div");
    c.className = "kmkt-card";
    var t = document.createElement("b");
    var kind = kindOf(l);
    t.textContent = (kind === "plot" ? "KATLAS Plot" : kind === "citizen" ? "KATLAS Citizen"
      : kind === "rune" ? "KatRune" : "Inscription") + " · " + String(l.assetId).slice(0, 16) + "…";
    c.appendChild(t);
    var chips = document.createElement("div");
    var seen = {};
    sats.slice(0, 6).forEach(function (s) {
      var r = String(s.rarity || s.class || "UNKNOWN").toUpperCase();
      if (!seen["r" + r]) {
        seen["r" + r] = 1;
        var sp = document.createElement("span");
        sp.className = "rarity " + r;
        sp.textContent = r + " sat";
        chips.appendChild(sp);
      }
      exoticNames(s.exotics || s.exotic).forEach(function (x) {
        if (seen["x" + x]) return;
        seen["x" + x] = 1;
        var sp2 = document.createElement("span");
        sp2.className = "exotic";
        sp2.textContent = String(x);
        chips.appendChild(sp2);
      });
    });
    c.appendChild(chips);
    var lines = document.createElement("div");
    lines.className = "kmkt-lines";
    lines.textContent = Number.isSafeInteger(l.priceSat)
      ? "Asking price: " + kat(l.priceSat) + " (+1.5% buyer fee)"
      : "Asking price: UNKNOWN";
    c.appendChild(lines);
    var meta = document.createElement("div");
    meta.className = "kmkt-meta";
    meta.textContent = sats.length + " classified sat(s) in the asset UTXO · seller " +
      String(l.sellerAddress || "UNKNOWN").slice(0, 12) + "…";
    c.appendChild(meta);
    var row = document.createElement("div");
    row.className = "kmkt-row";
    var det = document.createElement("button");
    det.type = "button"; det.className = "btn"; det.textContent = "Details";
    det.addEventListener("click", function () { openDetail(l); });
    row.appendChild(det);
    var buy = document.createElement("button");
    buy.type = "button"; buy.className = "btn hot"; buy.textContent = "Buy (testnet)";
    buy.addEventListener("click", function () {
      if (m && m.buyListing) m.buyListing(l);
      var o = el("kmkt-out");
      if (o && o.scrollIntoView) o.scrollIntoView({ block: "center" });
    });
    row.appendChild(buy);
    c.appendChild(row);
    return c;
  }
  function loadShelf(listings) {
    var st = el("shelf-status"), grid = el("shelf-grid");
    if (!st || !grid) return;
    rsGet("/sats/overview").then(function (ov) {
      var h = ov && (ov.indexHeight != null ? ov.indexHeight
        : ov.height != null ? ov.height : ov.indexerHeight);
      st.textContent = "Rare KATs index live" +
        (h != null ? " at height " + h : "") +
        " — checking the board's UTXOs for classified sats…";
      var found = [];
      var idx = 0, pending = 0, finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        st.textContent = found.length
          ? "Rare KATs index" + (h != null ? " at height " + h : "") + " — " +
            found.length + " listing(s) on the board carry classified sats."
          : "Rare KATs index" + (h != null ? " at height " + h : "") +
            " — no listing on the board currently carries a classified sat in its asset UTXO.";
        found.forEach(function (f) {
          shelfSet[f.listing.id] = f.sats;
          grid.appendChild(shelfCard(f.listing, f.sats));
        });
        var fr = el("f-rare"), fn = el("f-rare-note");
        if (fr) fr.disabled = false;
        if (fn) fn.textContent = "Rare KATs index live — " + found.length +
          " board listing(s) carry classified sats.";
      }
      function step() {
        if (idx >= listings.length) {
          if (pending === 0) finish();
          return;
        }
        var l = listings[idx++];
        pending++;
        function done() { pending--; step(); }
        if (!l.outpoint || !/^[0-9a-f]{64}$/.test(l.outpoint.txid || "")) { done(); return; }
        rsGet("/utxo/" + l.outpoint.txid + "/" + l.outpoint.vout + "/sats")
          .then(function (d) {
            var cs = classifiedOf(d);
            if (hasClassified(d)) {
              if (!cs.length) cs = [{ rarity: "classified" }];
              var first = cs.slice(0, 3);
              return Promise.all(first.map(function (s) {
                if (s.exotics || s.exotic || !Number.isSafeInteger(s.ordinal)) return s;
                return rsGet("/sats/" + s.ordinal + "/rarity").then(function (r) {
                  if (r && (r.exotics || r.exotic)) { s.exotics = r.exotics || r.exotic; }
                  return s;
                }).catch(function () { return s; });
              })).then(function () { found.push({ listing: l, sats: cs }); });
            }
          })
          .catch(function () {})
          .then(done);
      }
      step(); step(); step();
      if (!listings.length) finish();
    }).catch(function () {
      st.textContent = "Rare KATs index syncing — the shelf lights up when the Rare KATs API answers at " +
        RS_BASE + ". No rare-sat listings are shown until the index classifies real sats; nothing is invented here.";
    });
  }

  /* ---------- wiring ---------- */
  function init() {
    loadBacking();
    var s = el("mk-search");
    if (s) s.addEventListener("input", scheduleView);
    var la = el("mk-loadall");
    if (la) la.addEventListener("click", function () {
      var n = 0;
      (function step() {
        var more = el("kmkt-more");
        if (more && n < 40) { more.click(); n++; setTimeout(step, 60); }
        else scheduleView();
      })();
    });
    var dc = el("detail-close");
    if (dc) dc.addEventListener("click", closeDetail);
    var ov = el("detail");
    if (ov) ov.addEventListener("click", function (e) {
      if (e.target === ov) closeDetail();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeDetail();
    });
    /* rail */
    document.querySelectorAll("#rail-cats .rail-cat").forEach(function (b) {
      b.addEventListener("click", function () {
        selectCollection(null, false);
        var map = { all: "All", inscription: "Inscriptions", plot: "Plots", citizen: "Citizens", rune: "KATRUNES" };
        chipClick(map[b.dataset.cat]);
        setTimeout(applyView, 120);
      });
    });
    var fa = el("f-apply");
    if (fa) fa.addEventListener("click", function () {
      var mn = parseFloat((el("f-min") || {}).value);
      var mx = parseFloat((el("f-max") || {}).value);
      view.min = isFinite(mn) && mn > 0 ? Math.round(mn * 1e8) : null;
      view.max = isFinite(mx) && mx > 0 ? Math.round(mx * 1e8) : null;
      if (view.min !== null && view.max !== null && view.min > view.max) {
        var t = view.min; view.min = view.max; view.max = t;
      }
      applyView();
    });
    var fs = el("f-sort");
    if (fs) fs.addEventListener("change", function () {
      view.sort = fs.value;
      applyView();
    });
    var fr = el("f-rare");
    if (fr) fr.addEventListener("change", function () {
      view.rare = !!fr.checked;
      applyView();
    });
    var fc = el("f-clear");
    if (fc) fc.addEventListener("click", function () {
      view = { min: null, max: null, sort: "recent", rare: false };
      if (el("f-min")) el("f-min").value = "";
      if (el("f-max")) el("f-max").value = "";
      if (el("f-sort")) el("f-sort").value = "recent";
      if (el("f-rare")) el("f-rare").checked = false;
      if (el("mk-search")) el("mk-search").value = "";
      selectCollection(null, false);
      chipClick("All");
      setTimeout(applyView, 120);
    });
    /* re-apply the view whenever the module re-renders the board */
    var list = el("kmkt-list");
    if (list && window.MutationObserver) {
      new MutationObserver(scheduleView).observe(list, { childList: true });
    }
    /* data: listings + settlements, then collections */
    refreshCache().then(function (listings) {
      loadShelf(listings);
      renderCollections();
      var m = M();
      if (m) {
        /* classify settlements too, so plot/citizen stats and
         * history labels are real, then re-render */
        refreshSold().then(function (sold) {
          var soldIns = sold.filter(function (l) { return l.assetType === "inscription"; });
          var driveSold = function () {
            /* Batched 4-at-a-time: firing all settlements at the
             * gateway at once throttles everyone (the board is
             * classifying at the same time) and the failures
             * then have to wait out their retry cooldown. */
            var queue = soldIns.slice();
            var step = function () {
              var batch = queue.splice(0, 4);
              if (!batch.length) return Promise.resolve();
              return Promise.all(batch.map(function (l) {
                return m.classifyListing(l);
              })).then(step);
            };
            return step();
          };
          driveSold().then(function () { renderCollections(); });
          renderCollections();
          /* failed classifications retry on the module's
           * cooldown — re-drive while the stats settle */
          var siv = setInterval(function () {
            driveSold().then(function () { renderCollections(); });
          }, 20000);
          setTimeout(function () { clearInterval(siv); }, 300000);
        });
        /* The board module classifies on load() only — it has
         * no poll — so failed classifications would sit in
         * their retry cooldown forever on this page. Drive
         * them: every 25 s, re-classify the listings whose
         * kind is not done/loading yet (the module no-ops
         * entries that are not due), until all settle. */
        var biv = setInterval(function () {
          var ks = m.kinds();
          var pending = m.listings().filter(function (l) {
            var k = ks[l.assetId];
            return !k || (k.state !== "done" && k.state !== "loading");
          });
          if (!pending.length) { clearInterval(biv); return; }
          pending.slice(0, 6).forEach(function (l) { m.classifyListing(l); });
        }, 25000);
        setTimeout(function () { clearInterval(biv); }, 600000);
        /* board classification settles async — refresh stats
         * while the counts signature keeps changing */
        var lastSig = "", tries = 0;
        var iv = setInterval(function () {
          tries++;
          var counts = m.marketCounts(m.listings(), m.kinds());
          var sig = JSON.stringify(counts);
          if (sig !== lastSig) { lastSig = sig; renderCollections(); }
          if (tries > 90) clearInterval(iv);
        }, 2000);
      } else {
        refreshSold().then(renderCollections);
      }
    });
    /* deep link: #listing=<id> opens the detail view */
    var mm = /listing=([0-9a-f]{32})/.exec(location.hash || "");
    if (mm) {
      var iv2 = setInterval(function () {
        if (cache[mm[1]] && M()) {
          clearInterval(iv2);
          openDetail(cache[mm[1]]);
        }
      }, 400);
      setTimeout(function () { clearInterval(iv2); }, 20000);
    }
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
