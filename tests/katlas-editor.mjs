// KATLAS full-screen 3D build editor (2026-12-26) — static asserts on the
// built portal file: full-screen shell, beginner tool bar, WYSIWYG renderer
// hooks, local drafts, in-editor price card, unchanged publish economics.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const has = (s) => idx.includes(s);

// full-screen shell + slim top bar actions
for (const id of ['ka-editor-sec', 'ka-ed-title', 'ka-ed-view', 'ka-ed-publish', 'ka-ed-close',
  'ka-ed-canvas', 'ka-ed-stage', 'ka-ed-tools', 'ka-ed-meta', 'ka-ed-out',
  'ka-ed-fill', 'ka-ed-undo', 'ka-ed-redo', 'ka-ed-clear', 'ka-ed-discard',
  'ka-ed-plus', 'ka-ed-minus', 'ka-ed-layer-val', 'ka-ed-mode-build', 'ka-ed-mode-look', 'ka-ed-topview',
  'ka-ed-price', 'ka-ed-palette', 'ka-ed-grid', 'ka-ed-layer', 'ka-ed-erase', 'ka-ed-clear-layer']) {
  assert.ok(has(`id="${id}"`), `editor element missing: ${id}`);
}
// beginner tools: grass/dirt/stone/wood/glass/water/tree stamp/eraser
for (const t of ['grass', 'dirt', 'stone', 'wood', 'glass', 'water', 'tree', 'erase']) {
  assert.ok(has(`data-ed-tool="${t}"`), `tool button missing: ${t}`);
}
assert.ok(has('Fill ground'), 'one-tap grass floor button');
assert.ok(has('Top view'), 'top view toggle');
assert.ok(has('Build mode') && has('Look mode'), 'plain-words mode toggle');
// WYSIWYG renderer: instanced editor scene, materials atlas, water/glass alpha path
for (const s of ['edBoxGeometry', 'edTexture', 'ED_TILE_PLAIN', 'drawElementsInstanced', 'uTime']) {
  assert.ok(has(s), `editor renderer missing: ${s}`);
}
// water is a real palette block now (id 25), in both the model and the UI mirror
assert.ok(has('[25, "Water", "#2f7fe0"]'), 'UI palette carries Water');
const model = readFileSync(new URL('../src/katlas.js', import.meta.url), 'utf8');
assert.ok(model.includes("{ id: 25, name: 'Water'"), 'model palette carries Water');
// drafts: local, free, restored only on the matching chain version
assert.ok(has('katlas_draft_v1_'), 'draft storage key');
assert.ok(has('Draft saved on this device — free until you publish'), 'draft banner copy');
assert.ok(has('Reset to published'), 'reset-to-published action');
// publish: price card + 2-approval explainer + shipped recovery guard reused
assert.ok(has("You'll be asked to approve 2 times"), 'two-approval explainer');
assert.ok(has('Publish build'), 'publish confirm button');
assert.ok(has('retryRevealOnly("build")'), 'FORGE recovery guard reused for builds');
// scene data == draft == envelope: the editor exposes one data source
assert.ok(has('data: editorData'), 'editor API exposes the scene data');
assert.ok(has('envelope: edEnvelopeObj'), 'editor API exposes the publish envelope');
assert.ok(has('place: edPlaceApi'), 'editor API exposes exact-cell placement (tap-path stroke)');
// build generator (2026-12-26): [Generate] tool + panel + mirror + API
for (const id of ['ka-ed-gen', 'ka-ed-genpanel', 'ka-ed-gen-families',
  'ka-ed-gen-reroll', 'ka-ed-gen-density', 'ka-ed-gen-height',
  'ka-ed-gen-theme', 'ka-ed-gen-info', 'ka-ed-gen-apply',
  'ka-ed-gen-close', 'ka-ed-gen-seed']) {
  assert.ok(has(`id="${id}"`), `generator element missing: ${id}`);
}
assert.ok(has('Generate another'), 'seed reroll button');
assert.ok(has('Build it on my plot'), 'generator apply button');
for (const s of ['function katlasGenerateBuild', 'function genCity',
  'function genTown', 'function genHouses', 'function genCabins',
  'function genCave', 'function genCastle', 'function genForest',
  'function genRuins', 'function genFit', 'genVariantCount',
  'possible variations', 'generate: edGenApply',
  'AUTO-TRIMMED']) {
  assert.ok(has(s), `generator code missing: ${s}`);
}
for (const fam of ['City', 'Town', 'Houses', 'Log Cabins', 'Cave',
  'Castle', 'Forest Village', 'Ruins']) {
  assert.ok(has(fam), `generator family missing: ${fam}`);
}
console.log('PASS katlas-editor');
