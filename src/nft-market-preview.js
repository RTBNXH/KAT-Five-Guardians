/* KAT NFT Market — asset preview renderer (2026-12-27).
 * Implements the portal's window.__katPreview contract
 * ({node, logoNode}) for the standalone storefront: the
 * [Preview] standard — the asset's ACTUAL content rendered
 * from the gateway content/preview URLs, never a letter tile
 * or invented art. Unsupported types return null and the
 * caller falls back to an honest "open Content / Raw" line.
 * HTML inscriptions render in a sandboxed iframe
 * (allow-scripts only, no same-origin), exactly like the
 * portal's domain-site previews. */
(function () {
  "use strict";
  function base(ct) {
    return String(ct || "").split(";")[0].trim().toLowerCase();
  }
  function node(o) {
    var ct = base(o && o.ct);
    var url = o && o.url, pv = o && o.preview;
    var wrap = document.createElement("div");
    wrap.className = "pv";
    if (/^image\//.test(ct)) {
      var img = document.createElement("img");
      img.src = ct === "image/svg+xml" ? (url || pv) : (pv || url);
      img.alt = o.name || "Inscription preview";
      img.loading = "lazy";
      img.addEventListener("error", function () {
        wrap.textContent = "Preview unavailable — open Content / Raw for the exact bytes.";
      });
      wrap.appendChild(img);
      return wrap;
    }
    if (ct === "text/html") {
      var f = document.createElement("iframe");
      f.setAttribute("sandbox", "allow-scripts");
      f.src = pv || url;
      f.title = o.name || "HTML inscription preview";
      wrap.appendChild(f);
      return wrap;
    }
    if (/^audio\//.test(ct)) {
      var a = document.createElement("audio");
      a.controls = true; a.src = url; a.preload = "metadata";
      wrap.appendChild(a);
      return wrap;
    }
    if (/^video\//.test(ct)) {
      var v = document.createElement("video");
      v.controls = true; v.muted = true; v.src = url; v.preload = "metadata";
      wrap.appendChild(v);
      return wrap;
    }
    if (ct === "application/json" || ct === "application/xml" || /^text\//.test(ct)) {
      var pre = document.createElement("pre");
      pre.className = "pv-text";
      pre.textContent = "Loading content…";
      fetch(url, { credentials: "omit", cache: "no-store",
        signal: AbortSignal.timeout(12000) })
        .then(function (r) { return r.text(); })
        .then(function (t) { pre.textContent = t.slice(0, 6000); })
        .catch(function () {
          pre.textContent = "Content unavailable here — open Content / Raw for the exact bytes.";
        });
      wrap.appendChild(pre);
      return wrap;
    }
    return null;
  }
  function logoNode(r, name) {
    var lid = r && (r.logoInscriptionId || (r.logo && r.logo.inscriptionId));
    if (!lid || !/^[0-9a-f]{64}i\d{1,6}$/.test(lid)) return null;
    var img = document.createElement("img");
    img.src = KAT_GATEWAY + "/preview/" + lid;
    img.alt = (name || "KatRune") + " logo";
    img.loading = "lazy";
    img.style.cssText = "width:96px;height:96px;object-fit:contain";
    return img;
  }
  window.__katPreview = { node: node, logoNode: logoNode };
})();
