// KATLAS portal static tests — the built single-file portal
// carries the KATLAS tab, panel, viewer and editor, wired to
// the gateway /katlas routes, with honest labels, and no other
// tab stripped. Run: node tests/katlas-ui.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');

// Tab registered + panel present exactly once.
assert.equal(idx.split('["katlas","KATLAS"]').length - 1, 1, 'KATLAS tab registered once');
assert.equal(idx.split('id="panel-katlas"').length - 1, 1, 'panel-katlas once');
for (const id of ['ka-status', 'ka-map', 'ka-map-label', 'ka-zoom-in',
    'ka-zoom-out', 'ka-goto-genesis', 'ka-goto-plot', 'ka-plot-input',
    'ka-refresh', 'ka-plot', 'ka-out', 'ka-mine-btn', 'ka-mine',
    'ka-hover', 'ka-pan-n', 'ka-pan-s', 'ka-pan-e', 'ka-pan-w',
    'ka-browse-sec', 'ka-br-tab-all', 'ka-br-tab-listed',
    'ka-br-tab-activity', 'ka-br-search', 'ka-br-filter', 'ka-br-sort',
    'ka-br-count', 'ka-cards', 'ka-br-more', 'ka-activity', 'ka-districts',
    'ka-viewer-sec', 'ka-view', 'ka-view-info', 'ka-view-fallback',
    'ka-view-close', 'ka-editor-sec', 'ka-ed-palette', 'ka-ed-grid',
    'ka-ed-layer', 'ka-ed-meta', 'ka-ed-erase', 'ka-ed-clear-layer',
    'ka-ed-view', 'ka-ed-publish', 'ka-ed-close', 'ka-ed-out',
    'ka-city-enter', 'ka-city-sec', 'ka-city', 'ka-city-fps',
    'ka-city-load', 'ka-city-stick', 'ka-city-nub', 'ka-city-card',
    'ka-city-out', 'ka-city-close',
    'ka-guide-open', 'ka-guide', 'ka-guide-body',
    'ka-subnav', 'ka-nav-map', 'ka-nav-citizens', 'ka-nav-browse',
    'ka-group-map', 'ka-legend', 'ka-legend-counts', 'ka-avail-only',
    'ka-char-name', 'ka-char-walk', 'ka-cit-tab-mine', 'ka-cit-tab-all',
    'ka-citizens', 'ka-citizens-count']) {
  assert.ok(idx.includes('id="' + id + '"'), 'missing #' + id);
}
console.log('ok KATLAS panel + controls present');

// Wired to the LOCAL INDEX (gateway /katlas/* is not deployed):
// full inscription scan + content fetches + markets, and the
// FORGE flow. The old gateway /katlas data routes must NOT be
// called for plot data any more.
for (const marker of ['/inscriptions?limit=', '/content/', '/status',
    '/markets/listings', '/markets/trades', '/katlas/presence',
    '__katForge.prepare', '__katForge.signAndBroadcast',
    'RETRY REVEAL ONLY', 'extraServiceFeeSat',
    'claims indexed from inscriptions',
    'unlock states computed from block height',
    'Enter the City', 'drawElementsInstanced',
    '3D CITY UNAVAILABLE', 'FPS ']) {
  assert.ok(idx.includes(marker), 'missing wiring: ' + marker);
}
{
  // Scope: the generated KATLAS JS block only (an unrelated
  // Explorer evidence box elsewhere in the portal still reads
  // /katlas/status and is not the KATLAS tab's data path).
  const kb = idx.indexOf('BEGIN GENERATED KATLAS JS');
  const ke = idx.indexOf('END GENERATED KATLAS JS');
  assert.ok(kb > 0 && ke > kb, 'KATLAS JS block present');
  const kjs = idx.slice(kb, ke);
  for (const gone of ['/katlas/status', '/katlas/plot/', '/katlas/build/',
      '/katlas/map?x0=', '/katlas/owner/']) {
    assert.ok(!kjs.includes(gone),
      'stale gateway katlas route still used by KATLAS tab: ' + gone);
  }
  assert.ok(kjs.includes('/katlas/presence'), 'presence relay kept');
}
assert.ok(idx.includes('plots X 4930'), 'default window spec present in source or label logic');
// Claim payload shape + 1 KAT fee constant in the embedded UI.
assert.ok(idx.includes('"katlas"') && idx.includes('"claim"'), 'claim envelope');
assert.ok(idx.includes('100000000'), '1 KAT fee (Katoshi) present');
// Honest labels: relay presence is not on-chain; testnet no value.
assert.ok(idx.includes('NOT on-chain'), 'presence honesty label');
assert.ok(idx.includes('65,000'), 'size cap shown');
console.log('ok KATLAS wiring + honest labels');

// Regression guard: every pre-existing panel still present.
// P7 (2026-12-26): panel-guardians is gone as a top-level panel — the
// whole Guardians tab moved into Kingdom as #km-sub-guardians.
for (const p of ['panel-overview',
    'panel-explorer', 'panel-mempool', 'panel-ordinals', 'panel-runes',
    'panel-forge', 'panel-marketplace', 'panel-kingdom',
    'panel-gallery', 'panel-domains']) {
  assert.ok(idx.includes('id="' + p + '"'), 'regression: missing ' + p);
}
assert.ok(idx.includes('id="km-sub-guardians"'),
  'guardians moved into kingdom sub-panel (P7)');
assert.ok(!idx.includes('id="panel-guardians"'),
  'guardians top panel removed (P7)');
// Katordi move (2026-12-26): panel-katordi is gone as a top-level
// panel — the whole Katordi tab moved into Kingdom as #km-sub-katordi.
assert.ok(idx.includes('id="km-sub-katordi"'),
  'katordi moved into kingdom sub-panel (2026-12-26)');
assert.ok(!idx.includes('id="panel-katordi"'),
  'katordi top panel removed (2026-12-26)');
console.log('ok no existing tab stripped');

// Plot sharing (2026-12-27): Share button in the plot panel, short
// link on the portal's own domain, QR drawn with the in-page
// encoder the portal already ships (window.__katQr), copy with a
// named state change, native share sheet where offered.
for (const marker of ['.id = "ka-share-btn"', 'Share this plot',
    'function plotShortUrl', '/p/?', '.id = "ka-share-card"',
    '.id = "ka-share-link"', '.id = "ka-share-qr"',
    '.id = "ka-share-copy"',
    'function drawPlotShareQr', 'function renderShareCard',
    'window.__katQr', 'Copied ✓', 'Close share card']) {
  assert.ok(idx.includes(marker), 'plot share marker: ' + marker);
}
console.log('ok plot share card + short link + QR markers');
console.log('PASS katlas-ui');
