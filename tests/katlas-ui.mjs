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
    'ka-viewer-sec', 'ka-view', 'ka-view-info', 'ka-view-fallback',
    'ka-view-close', 'ka-editor-sec', 'ka-ed-palette', 'ka-ed-grid',
    'ka-ed-layer', 'ka-ed-meta', 'ka-ed-erase', 'ka-ed-clear-layer',
    'ka-ed-view', 'ka-ed-publish', 'ka-ed-close', 'ka-ed-out']) {
  assert.ok(idx.includes('id="' + id + '"'), 'missing #' + id);
}
console.log('ok KATLAS panel + controls present');

// Wired to the real gateway routes and the FORGE flow.
for (const marker of ['/katlas/status', '/katlas/plot/', '/katlas/build/',
    '/katlas/map?x0=', '/katlas/owner/', '/katlas/presence',
    '__katForge.prepare', '__katForge.signAndBroadcast',
    'RETRY REVEAL ONLY', 'extraServiceFeeSat']) {
  assert.ok(idx.includes(marker), 'missing wiring: ' + marker);
}
// Claim payload shape + 1 KAT fee constant in the embedded UI.
assert.ok(idx.includes('"katlas"') && idx.includes('"claim"'), 'claim envelope');
assert.ok(idx.includes('100000000'), '1 KAT fee (sat) present');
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
console.log('PASS katlas-ui');
