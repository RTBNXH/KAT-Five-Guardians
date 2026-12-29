#!/usr/bin/env node
/* Build the standalone KAT NFT Market storefront page
 * (website/nft-market.html) from its authored sources:
 *   src/nft-market.page.html    page shell + CSS + hero/shelf/board markup
 *   src/nft-market-preview.js   window.__katPreview (portal contract)
 *   src/katlas-characters.js    canonical character model (ES module;
 *                               exports stripped, wrapped in an IIFE
 *                               exposing window.__katCharModel)
 *   src/nft-market-bridge.js    window.__katKatlas art bridge
 *   src/nft-market-glue.js      search / detail view / Rare Sats shelf
 *   website/gateway-failover.js F11 buy/broadcast gate (VERIFIED
 *                               secondary witness cross-check + fetch
 *                               broadcast guard), inlined VERBATIM so
 *                               this standalone page cannot bypass it
 *   src/markets-ui.js           the portal's shipped market module,
 *                               inlined VERBATIM (same list/buy/delist
 *                               builders, same gateway contract)
 * The output is a single self-contained HTML file (no relative
 * assets) so the identical bytes serve from GitHub Pages docs/
 * and from the killahaudiotools.hub IPFS bundle.
 * Usage: node tools/build-nft-market.mjs */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function scriptTag(src, label) {
  if (/<\/script/i.test(src)) {
    throw new Error(label + ' contains a literal </script> — refusing to inline');
  }
  return '<script>\n/* ' + label + ' */\n' + src + '\n</script>';
}

/* katlas-characters.js is an ES module with only `export `
 * prefixes to strip (no imports — verified by the grep in the
 * build log of 2026-12-27; the assert below keeps that true). */
const charsRaw = read('src/katlas-characters.js');
if (/^import\s/m.test(charsRaw)) {
  throw new Error('katlas-characters.js grew an import — inline transform no longer safe');
}
const charsBody = charsRaw.replace(/^export /gm, '');
for (const name of ['buildCharacterModel', 'characterTraitSummary', 'shadeHex', 'validateCharacterTraits']) {
  if (!charsBody.includes('function ' + name) && !charsBody.includes('const ' + name)) {
    throw new Error('katlas-characters.js no longer defines ' + name);
  }
}
const charsWrapped =
  '(function(){\n"use strict";\n' + charsBody +
  '\nwindow.__katCharModel={buildCharacterModel:buildCharacterModel,' +
  'characterTraitSummary:characterTraitSummary,shadeHex:shadeHex,' +
  'validateCharacterTraits:validateCharacterTraits};\n})();';

let html = read('src/nft-market.page.html');
const swaps = [
  ['<!--INLINE:preview-->', () => scriptTag(read('src/nft-market-preview.js'), 'src/nft-market-preview.js')],
  ['<!--INLINE:characters-->', () => scriptTag(charsWrapped, 'src/katlas-characters.js (exports stripped)')],
  ['<!--INLINE:bridge-->', () => scriptTag(read('src/nft-market-bridge.js'), 'src/nft-market-bridge.js')],
  ['<!--INLINE:glue-->', () => scriptTag(read('src/nft-market-glue.js'), 'src/nft-market-glue.js')],
  ['<!--INLINE:gateway-failover-->', () => scriptTag(read('website/gateway-failover.js'), 'website/gateway-failover.js — verbatim')],
  ['<!--INLINE:markets-ui-->', () => scriptTag(read('src/markets-ui.js'), 'src/markets-ui.js — verbatim')],
];
for (const [marker, make] of swaps) {
  if (!html.includes(marker)) throw new Error('page shell missing marker ' + marker);
  html = html.replace(marker, make());
}
if (html.includes('<!--INLINE:')) throw new Error('unreplaced INLINE marker remains');

const outPath = join(root, 'website', 'nft-market.html');
writeFileSync(outPath, html);
const hubDir = join(root, 'hub-bundle');
mkdirSync(hubDir, { recursive: true });
writeFileSync(join(hubDir, 'nft-market.html'), html);
const bytes = Buffer.byteLength(html);
console.log(`built ${outPath}: ${bytes} B (hub-bundle copy identical)`);
