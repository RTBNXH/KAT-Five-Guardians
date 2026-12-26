/* KATLAS portal tab (2026-12-26): 2D world map, plot claim via
 * FORGE, canvas voxel viewer, build editor, gateway-relay
 * presence. Source of truth for the portal's KATLAS panel;
 * tools/build-website.mjs embeds this file verbatim.
 *
 * Data (tools/testnet-gateway.mjs, src/katlas.js):
 *  GET /katlas/status, /katlas/plot/<n>, /katlas/build/<n>,
 *      /katlas/map?x0&y0&x1&y1, /katlas/owner/<addr>,
 *      /katlas/presence?plot=<n>
 *  POST /katlas/presence {plot,id,name,x,y,z} (relay only,
 *      nothing stored, nothing on-chain)
 * Every value is LIVE from the gateway or UNKNOWN — locked /
 * available / claimed states come from the indexer, never
 * invented locally. Claim = inscription via the existing FORGE
 * approve -> sign flow: 1 KAT protocol fee (extraServiceFeeSat)
 * + FORGE inscription size fee 0.05 KAT/KB + network. A funded
 * FORGE recovery session turns Claim/Publish into RETRY REVEAL
 * ONLY — a fresh claim is never started over a funded commit.
 */
(function () {
  "use strict";
  var GRID = 10000, CAP = 100000000, GLO = 4950, GHI = 5049;
  var PLOT_W = 32, PLOT_H = 64, MAX_BYTES = 65000;
  var FEE_SAT = 100000000;
  var FEE_RECIPIENT = "tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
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
  PALETTE.forEach(function (p) { COLOR[p[0]] = p[2]; });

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

  /* ---- unlock math (mirror of src/katlas.js) ---- */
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

  /* ---- state ---- */
  var status = null;
  var view = { cx: 5000, cy: 5000, span: 140 };
  var claimed = new Map();
  var selected = null;
  var busy = false;
  var presenceId = "v" + Math.random().toString(36).slice(2, 10);
  var presenceTimer = null;
  var visitors = [];

  /* ---- map ---- */
  function loadStatus() {
    return get("/katlas/status").then(function (res) {
      var el = $("ka-status");
      if (res.status === 200 && res.data && res.data.ok) {
        status = res.data;
        if (el) el.textContent = "KATLAS live · chain height "
          + status.indexerHeight + " · unlocked "
          + Number(status.unlockedCount).toLocaleString()
          + " / 100,000,000 plots · claimed "
          + Number(status.claimedCount).toLocaleString()
          + " · builds " + status.buildCount
          + " · testnet, no value";
      } else {
        status = null;
        if (el) el.textContent = "KATLAS status UNKNOWN — gateway did not answer (HTTP "
          + res.status + "). Nothing is invented; map states are unknown until it answers.";
      }
      drawMap();
      return status;
    });
  }
  function loadMapRect() {
    var s = view.span;
    var x0 = Math.max(0, Math.floor(view.cx - s / 2));
    var y0 = Math.max(0, Math.floor(view.cy - s / 2));
    var x1 = Math.min(GRID - 1, x0 + s - 1);
    var y1 = Math.min(GRID - 1, y0 + s - 1);
    return get("/katlas/map?x0=" + x0 + "&y0=" + y0 + "&x1=" + x1 + "&y1=" + y1)
      .then(function (res) {
        claimed = new Map();
        if (res.status === 200 && res.data && res.data.plots) {
          res.data.plots.forEach(function (p) { claimed.set(p.plot, p); });
        }
        drawMap();
      });
  }
  function drawMap() {
    var cv = $("ka-map");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height;
    var s = view.span, cell = W / s;
    var x0 = view.cx - s / 2, y0 = view.cy - s / 2;
    ctx.fillStyle = "#0b0b0e";
    ctx.fillRect(0, 0, W, H);
    var unlockedCount = status ? status.unlockedCount : null;
    var me = account();
    var ix0 = Math.max(0, Math.floor(x0)), iy0 = Math.max(0, Math.floor(y0));
    var ix1 = Math.min(GRID - 1, Math.ceil(x0 + s)), iy1 = Math.min(GRID - 1, Math.ceil(y0 + s));
    for (var gy = iy0; gy <= iy1; gy++) {
      for (var gx = ix0; gx <= ix1; gx++) {
        var n = gy * GRID + gx;
        var px = (gx - x0) * cell, py = (gy - y0) * cell;
        var c = claimed.get(n);
        var col;
        if (c) col = (me && c.owner === me) ? "#f4c542" : "#e10618";
        else if (unlockedCount === null) col = "#15151a";
        else if (rankOf(n) < unlockedCount) col = (gx >= GLO && gx <= GHI && gy >= GLO && gy <= GHI) ? "#1d4d2b" : "#173a2a";
        else col = "#101014";
        ctx.fillStyle = col;
        ctx.fillRect(px, py, Math.max(1, cell - (cell >= 4 ? 1 : 0)), Math.max(1, cell - (cell >= 4 ? 1 : 0)));
      }
    }
    if (selected) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect((selected.x - x0) * cell - 1, (selected.y - y0) * cell - 1, cell + 2, cell + 2);
    }
    var lbl = $("ka-map-label");
    if (lbl) lbl.textContent = "Map: plots X " + Math.max(0, Math.floor(x0)) + "–" + Math.min(GRID - 1, Math.ceil(x0 + s))
      + ", Y " + Math.max(0, Math.floor(y0)) + "–" + Math.min(GRID - 1, Math.ceil(y0 + s))
      + " · gold = yours, red = claimed, green = unlocked, dark = locked"
      + (status ? "" : " · gateway UNKNOWN — unlock states not verified");
  }
  function mapEventCell(ev) {
    var cv = $("ka-map");
    var r = cv.getBoundingClientRect();
    var sx = (ev.clientX - r.left) / r.width, sy = (ev.clientY - r.top) / r.height;
    var gx = Math.floor(view.cx - view.span / 2 + sx * view.span);
    var gy = Math.floor(view.cy - view.span / 2 + sy * view.span);
    if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) return null;
    return gy * GRID + gx;
  }
  function wireMap() {
    var cv = $("ka-map");
    if (!cv) return;
    var drag = null;
    cv.addEventListener("pointerdown", function (ev) {
      drag = { x: ev.clientX, y: ev.clientY, cx: view.cx, cy: view.cy, moved: false };
      cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var r = cv.getBoundingClientRect();
      var dx = (ev.clientX - drag.x) / r.width * view.span;
      var dy = (ev.clientY - drag.y) / r.height * view.span;
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 6) drag.moved = true;
      view.cx = Math.max(0, Math.min(GRID - 1, drag.cx - dx));
      view.cy = Math.max(0, Math.min(GRID - 1, drag.cy - dy));
      drawMap();
    });
    cv.addEventListener("pointerup", function (ev) {
      var wasDrag = drag && drag.moved;
      drag = null;
      if (wasDrag) { loadMapRect(); return; }
      var n = mapEventCell(ev);
      if (n !== null) selectPlot(n);
    });
    var zoom = function (f) {
      view.span = Math.max(10, Math.min(2000, Math.round(view.span * f)));
      drawMap(); loadMapRect();
    };
    $("ka-zoom-in").addEventListener("click", function () { zoom(0.6); out("Zoomed in — map shows " + view.span + " plots across."); });
    $("ka-zoom-out").addEventListener("click", function () { zoom(1.7); out("Zoomed out — map shows " + view.span + " plots across."); });
    $("ka-goto-genesis").addEventListener("click", function () {
      view = { cx: 5000, cy: 5000, span: 140 }; drawMap(); loadMapRect();
      out("Centered on the genesis district (center 10,000 plots, X/Y 4950–5049).");
    });
    $("ka-goto-plot").addEventListener("click", function () {
      var v = Number(($("ka-plot-input") || {}).value);
      if (!Number.isInteger(v) || v < 0 || v >= CAP) {
        out("Enter a plot number 0 – 99,999,999 first. Nothing moved.");
        return;
      }
      view.cx = v % GRID; view.cy = Math.floor(v / GRID);
      if (view.span > 140) view.span = 140;
      drawMap(); loadMapRect(); selectPlot(v);
    });
    $("ka-refresh").addEventListener("click", function () {
      out("Refreshing KATLAS from the gateway…");
      loadStatus().then(loadMapRect).then(function () {
        out("KATLAS refreshed from the gateway. " + (status ? "Unlocked " + Number(status.unlockedCount).toLocaleString() + " plots." : "Gateway UNKNOWN."));
      });
    });
  }

  /* ---- plot panel + claim ---- */
  function selectPlot(n) {
    out("Loading plot " + n.toLocaleString() + " from the gateway…");
    return get("/katlas/plot/" + n).then(function (res) {
      if (res.status !== 200 || !res.data || !res.data.plot && res.data.plot !== 0) {
        selected = null;
        out("Plot " + n + " — UNKNOWN. Gateway did not answer clearly (HTTP " + res.status + "). Nothing invented.");
        renderPlotPanel();
        return null;
      }
      selected = res.data;
      drawMap();
      renderPlotPanel();
      out("Plot " + selected.plot.toLocaleString() + " — " + selected.status.toUpperCase()
        + " · X " + selected.x + ", Y " + selected.y + " · ring " + selected.ring
        + (selected.owner ? " · owner " + selected.owner : "")
        + (selected.status === "locked" ? " · unlocks at height " + selected.unlockHeight : ""));
      return selected;
    });
  }
  function renderPlotPanel() {
    var el = $("ka-plot");
    if (!el) return;
    el.textContent = "";
    if (!selected) {
      el.textContent = "Tap a plot on the map (or enter its number) to see its status.";
      return;
    }
    var s = selected, me = account();
    var lines = [
      "Plot " + s.plot.toLocaleString() + " · X " + s.x + " · Y " + s.y + " · ring " + s.ring,
      "Status: " + s.status.toUpperCase()
        + (s.status === "locked" ? " (unlocks at chain height " + s.unlockHeight + ")" : ""),
      s.owner ? "Owner: " + s.owner + (me && s.owner === me ? " (you)" : "") : "Owner: none",
      s.build ? "Build: v" + s.build.version + " · " + s.build.blocks + " blocks" : "Build: none yet"
    ];
    lines.forEach(function (t) {
      var d = document.createElement("div");
      d.textContent = t;
      el.appendChild(d);
    });
    var row = document.createElement("div");
    row.className = "ka-row";
    var rec = forgeRecovery();
    if (s.status === "available") {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn hot";
      b.textContent = rec ? "RETRY REVEAL ONLY — finish funded claim"
        : "Claim this plot — 1 KAT + inscription + network";
      b.addEventListener("click", claimSelected);
      row.appendChild(b);
    }
    if (s.status === "claimed") {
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
    el.appendChild(row);
  }
  function forgeRun(payloadObj, extraFeeSat, title, doneMsg) {
    var payload = JSON.stringify(payloadObj);
    var bytes = new TextEncoder().encode(payload);
    if (bytes.length > MAX_BYTES) {
      out("Payload is " + bytes.length.toLocaleString() + " bytes — over the 65,000-byte cap. Nothing signed or charged.");
      return Promise.resolve(null);
    }
    busy = true;
    out("Preparing " + title + " via FORGE — approve the commit in your wallet, then sign the reveal.");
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
            loadStatus().then(loadMapRect);
            if (selected) selectPlot(selected.plot);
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
          loadStatus().then(loadMapRect);
          if (selected) selectPlot(selected.plot);
        }, 1500);
      }
      renderPlotPanel();
    }, function (e) {
      busy = false;
      out("RETRY REVEAL FAILED: " + ((e && e.code) || (e && e.message) || "UNKNOWN") + " — commit stays funded; press RETRY REVEAL ONLY again.");
    });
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
    out("Re-checking plot " + n.toLocaleString() + " on the gateway before signing…");
    get("/katlas/plot/" + n).then(function (res) {
      var d = res.data;
      if (res.status !== 200 || !d || d.status !== "available") {
        out("Claim stopped — plot " + n + " is " + (d ? d.status.toUpperCase() : "UNKNOWN")
          + " on fresh check (HTTP " + res.status + "). Nothing signed. Availability is never invented.");
        if (d && d.plot !== undefined) { selected = d; renderPlotPanel(); }
        return;
      }
      selected = d; renderPlotPanel();
      var payload = JSON.stringify({ p: "katlas", op: "claim", plot: n });
      var bytes = new TextEncoder().encode(payload).length;
      var sizeKat = (bytes * 0.00005).toFixed(5);
      if (!window.confirm("Claim KATLAS Plot " + n.toLocaleString() + " (X " + d.x + ", Y " + d.y + ") on KAT TESTNET?\n"
        + "Protocol fee: 1 KAT to the FORGE fee address\n"
        + "Inscription size fee: ~" + sizeKat + " KAT (0.05 KAT/KB, " + bytes + " bytes)\n"
        + "Plus network fee. First confirmed claim wins. Testnet, no value.\n"
        + "You approve the commit, then sign the reveal, in your wallet.")) {
        out("Claim cancelled — nothing signed or broadcast.");
        return;
      }
      forgeRun({ p: "katlas", op: "claim", plot: n }, FEE_SAT,
        "Claim KATLAS Plot " + n.toLocaleString(),
        "Plot claimed — the indexer will show it once the reveal confirms.");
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
    var t = iso(x + ox, y + 1, z + oz), l = iso(x + ox, y, z + oz + 1),
      r = iso(x + ox + 1, y, z + oz), b = iso(x + ox + 1, y, z + oz + 1),
      tl = iso(x + ox, y + 1, z + oz + 1), tr = iso(x + ox + 1, y + 1, z + oz);
    ctx.fillStyle = shade(color, 1.15);
    ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1] - 0); ctx.lineTo(tl[0], tl[1]); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.75);
    ctx.beginPath(); ctx.moveTo(tl[0], tl[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tl[0], tl[1] + S); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.55);
    ctx.beginPath(); ctx.moveTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tr[0], tr[1] + S); ctx.closePath(); ctx.fill();
    void l; void r;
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
    // ground grid
    ctx.strokeStyle = "#233026";
    for (var i = 0; i <= PLOT_W; i += 4) {
      var a = iso(i, 0, 0), b = iso(i, 0, PLOT_W), c = iso(0, 0, i), d = iso(PLOT_W, 0, i);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
    }
    // neighbor builds (low detail: same renderer, dimmed, offset by plot)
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
    // visitors (presence relay — not on-chain)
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
    out("Loading plot " + n.toLocaleString() + " build from the gateway…");
    get("/katlas/build/" + n).then(function (res) {
      if (res.status === 200 && res.data && Array.isArray(res.data.data)) {
        viewer.build = res.data.data;
        out("Plot " + n.toLocaleString() + " build v" + res.data.version + " loaded — "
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
      if (!claimed.has(nn)) return;
      jobs.push(get("/katlas/build/" + nn).then(function (res) {
        if (res.status === 200 && res.data && Array.isArray(res.data.data) && res.data.data.length) {
          viewer.neighbors[nn] = { dx: d[0], dz: d[1], data: res.data.data.slice(0, 800) };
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
      cv.setPointerCapture(ev.pointerId);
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
  var editor = { plot: null, layer: 0, tool: 13, erase: false, cells: new Map() };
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
    get("/katlas/plot/" + n).then(function (res) {
      var d = res.data;
      var me = account();
      if (!d || d.status !== "claimed" || !me || d.owner !== me) {
        say("EDITOR BLOCKED — the connected wallet does not own plot " + n.toLocaleString()
          + " (gateway owner: " + (d ? d.owner : "UNKNOWN") + "). Nothing editable.");
        return null;
      }
      editor.nextVersion = (d.build ? d.build.version : 0) + 1;
      return get("/katlas/build/" + n);
    }).then(function (res) {
      if (res && res.status === 200 && res.data && Array.isArray(res.data.data)) {
        res.data.data.forEach(function (e) {
          editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
        });
        say("Loaded build v" + res.data.version + " (" + editor.cells.size
          + " blocks). Publishing saves as v" + editor.nextVersion + ". Tap cells to place the selected block; Erase removes.");
      } else if (editor.plot !== null) {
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
    say("Re-checking ownership of plot " + n.toLocaleString() + " before signing…");
    get("/katlas/plot/" + n).then(function (res) {
      var d = res.data;
      if (!d || d.status !== "claimed" || !me || d.owner !== me) {
        say("PUBLISH BLOCKED — connected wallet is not the current owner of plot "
          + n.toLocaleString() + " (gateway owner: " + (d ? d.owner : "UNKNOWN") + "). Nothing signed.");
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
        "Build published — the indexer shows v" + editor.nextVersion + " once the reveal confirms.");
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
        cv.setPointerCapture(ev.pointerId);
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
    var el = $("ka-mine");
    if (!el) return;
    var a = account();
    if (!a) {
      el.textContent = "Connect a tkat1p wallet to see your KATLAS plots.";
      return;
    }
    el.textContent = "Loading your plots from the gateway…";
    get("/katlas/owner/" + encodeURIComponent(a)).then(function (res) {
      el.textContent = "";
      if (res.status !== 200 || !res.data || !res.data.plots) {
        el.textContent = "My Plots UNKNOWN — gateway did not answer (HTTP " + res.status + ").";
        return;
      }
      if (!res.data.plots.length) {
        el.textContent = "No KATLAS plots owned by " + a + " yet — claim one from the map.";
        return;
      }
      res.data.plots.forEach(function (p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "btn ka-item";
        b.textContent = "Plot " + p.plot.toLocaleString() + " (X " + p.x + ", Y " + p.y + ")"
          + (p.build ? " · build v" + p.build.version : " · no build");
        b.addEventListener("click", function () {
          view.cx = p.x; view.cy = p.y;
          if (view.span > 140) view.span = 140;
          drawMap(); loadMapRect(); selectPlot(p.plot);
        });
        el.appendChild(b);
      });
    });
  }

  function init() {
    if (!$("panel-katlas")) return;
    wireMap(); wireViewer(); wireEditor();
    var mineBtn = $("ka-mine-btn");
    if (mineBtn) mineBtn.addEventListener("click", function () {
      loadMine();
      out("My Plots refreshed — tap one to jump to it on the map.");
    });
    loadStatus().then(loadMapRect);
    setInterval(function () {
      var p = $("panel-katlas");
      if (p && !p.hidden) loadStatus();
    }, 30000);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();
  window.__katKatlas = {
    loadStatus: loadStatus, selectPlot: selectPlot,
    openViewer: openViewer, openEditor: openEditor, loadMine: loadMine
  };
})();
