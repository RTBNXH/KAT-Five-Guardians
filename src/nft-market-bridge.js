/* KAT NFT Market — KATLAS art bridge (2026-12-27).
 * Implements the window.__katKatlas surface src/markets-ui.js
 * consumes ({drawThumb, characters:{drawPortrait, summary}})
 * for the standalone storefront. Portraits are rendered from
 * the canonical character model (src/katlas-characters.js
 * buildCharacterModel, inlined by tools/build-nft-market.mjs)
 * — the same deterministic voxel model the portal draws, front
 * projection, depth-shaded. Plot thumbs use the portal's own
 * deterministic fallback pattern (gold/amber tones seeded by
 * the plot coordinates + claim id). No letters, no invented
 * art: a portrait is the citizen's real model, a thumb is the
 * plot's deterministic map pattern. */
(function () {
  "use strict";
  function drawThumb(cv, info) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, cv.width, cv.height);
    var tones = ["#f4c542", "#ffb020", "#ff7a00", "#c46a1b", "#6e4514"];
    var seed = 2166136261;
    var s = String(info.x + "," + info.y + ":" + (info.claimInscriptionId || ""));
    for (var i = 0; i < s.length; i++) {
      seed ^= s.charCodeAt(i);
      seed = (seed * 16777619) >>> 0;
    }
    function rnd() {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
      return seed / 4294967296;
    }
    var cols = 18, rows = 13, cw = cv.width / cols, ch = cv.height / rows;
    for (var gy = 0; gy < rows; gy++) for (var gx = 0; gx < cols; gx++) {
      if (rnd() > 0.5) continue;
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
    }
  }
  function drawPortrait(cv, traits) {
    var M = window.__katCharModel;
    if (!M || typeof M.buildCharacterModel !== "function")
      throw new Error("character model module unavailable");
    var blocks = M.buildCharacterModel(traits);
    if (!blocks) throw new Error("traits did not validate");
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.fillStyle = "#141821";
    ctx.fillRect(0, 0, cv.width, cv.height);
    /* Model space: x 0..7, y 0..26 (up), z 0..3 (front = +z).
     * Draw back-to-front so nearer voxels land on top, with a
     * depth shade per z layer. */
    var cell = Math.max(2, Math.floor(Math.min(cv.width / 8, cv.height / 27)));
    var ox = Math.floor((cv.width - 8 * cell) / 2);
    var oy = cv.height - 27 * cell;
    var sorted = blocks.slice().sort(function (a, b) { return a[2] - b[2]; });
    sorted.forEach(function (b) {
      var f = b[2] >= 3 ? 1 : b[2] === 2 ? 0.93 : b[2] === 1 ? 0.86 : 0.79;
      ctx.fillStyle = M.shadeHex(b[3], f);
      ctx.fillRect(ox + b[0] * cell, oy + (26 - b[1]) * cell, cell, cell);
    });
  }
  function summary(traits) {
    var M = window.__katCharModel;
    if (M && typeof M.characterTraitSummary === "function")
      return M.characterTraitSummary(traits);
    return "";
  }
  window.__katKatlas = {
    drawThumb: drawThumb,
    characters: { drawPortrait: drawPortrait, summary: summary },
  };
})();
