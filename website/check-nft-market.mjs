#!/usr/bin/env node
/* check-nft-market.mjs — static verification for the standalone
 * KAT NFT Market storefront (website/nft-market.html), in the
 * spirit of website/check-site.mjs. Asserts the page is
 * self-contained, carries the shipped market module verbatim,
 * keeps the honest labels (TESTNET, asking price, no USD, no
 * IPFS-as-on-chain claim), and that the portal entry + docs
 * sync are in place. Live behaviour (listings count, flows,
 * shelf) is proven separately by the Playwright/proof runs —
 * this file never claims a live result. */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const page = readFileSync(join(here, 'nft-market.html'), 'utf8');
const srcMarkets = readFileSync(join(root, 'src', 'markets-ui.js'), 'utf8');
const srcFailover = readFileSync(join(here, 'gateway-failover.js'), 'utf8');
const idx = readFileSync(join(here, 'index.html'), 'utf8');
const docsPage = join(root, 'docs', 'nft-market.html');
const docsIdx = readFileSync(join(root, 'docs', 'index.html'), 'utf8');

let fails = 0;
const ok = (cond, label) => {
  console.log((cond ? 'ok ' : 'FAIL ') + label);
  if (!cond) fails++;
};

ok(page.includes('KAT_GATEWAY = "https://gateway.8ie8ieengine.xyz"'),
  'gateway base pinned to the live testnet gateway');
ok(page.includes(srcMarkets),
  'src/markets-ui.js embedded verbatim (same builders/contract as the portal)');
ok(page.includes(srcFailover) && page.includes('assertCanBuyBroadcast'),
  'F11 gateway-failover gate embedded verbatim (buy/broadcast cross-check, no bypass)');
ok(page.includes('window.__katPreview') && page.includes('window.__katKatlas')
  && page.includes('window.__katCharModel') && page.includes('window.__katMarketDetail'),
  'preview renderer + KATLAS art bridge + character model + detail hook present');
ok(!/<!--INLINE:/.test(page), 'no unreplaced INLINE markers');
ok(!/<script[^>]+src=/.test(page) && !/<link[^>]+href="(?!https?:)/.test(page)
  && !/<img[^>]+src="(?!https?:|data:)/.test(page),
  'self-contained: no relative script/link/img assets (IPFS-bundle safe)');
ok((page.match(/testnet/gi) || []).length >= 10 && page.includes('coins have no value'),
  'TESTNET + no-value labels present');
ok(page.includes('asking price') && page.includes('Asking price'),
  'prices labelled as asking prices');
ok(!/\$[0-9]/.test(page) && ![...page.matchAll(/\bUSD\b/g)]
  .some((m) => !/no\s$/i.test(page.slice(Math.max(0, m.index - 4), m.index))),
  'no USD figures anywhere on the page (USD appears only in "no USD" notes)');
ok(page.includes('IPFS-hosted — hosted content, not on-chain'),
  '.hub described as IPFS-hosted, never on-chain');
ok(page.includes('id="shelf-status"') && page.includes('Rare Sats index syncing'),
  'Rare Sats shelf with honest index-syncing state');
ok(page.includes('Atomic settlement') && page.includes('move together'),
  'atomic-settlement line present (payment and asset move together, or neither)');
ok(page.includes('only surfaces assets the gateway indexer knows'),
  'indexed-assets-only rule stated on the page');
ok(page.includes('id="collections"') && page.includes('Floor — lowest asking')
  && page.includes('Volume — real settlements'),
  'collections strip with real floor/volume labels');
ok(page.includes('KAT-BACKED') && page.includes('backedEntry')
  && page.includes('no badge shows'),
  'KAT-Backed badge is data-driven with an honest no-backing state');
ok(page.includes('id="collection-banner"') && page.includes('SETTLEMENT HISTORY'),
  'collection page banner with settlement history');
for (const id of ['rail-cats', 'f-min', 'f-max', 'f-apply', 'f-sort', 'f-rare', 'f-clear']) {
  ok(page.includes('id="' + id + '"'), 'rail filter element #' + id + ' present');
}
ok(page.includes('/rare-sats-api') && page.includes('katRareSatsApi'),
  'shelf wired to the documented rare-sats API base + overrides');
for (const id of ['kmkt-status', 'kmkt-refresh', 'kmkt-list', 'kmkt-type', 'kmkt-days',
  'kmkt-asset', 'kmkt-price', 'kmkt-preview', 'kmkt-list-btn', 'kmkt-gap', 'kmkt-out']) {
  ok(page.includes('id="' + id + '"'), 'market module element #' + id + ' present');
}
ok(idx.includes('href="nft-market.html"') && idx.includes('NFT Market — full storefront'),
  'portal Marketplace panel carries the storefront entry');
ok(existsSync(docsPage) && readFileSync(docsPage, 'utf8') === page,
  'docs/nft-market.html byte-identical to website/nft-market.html');
ok(docsIdx === idx, 'docs/index.html byte-identical to website/index.html');
/* Cap mirrors tools/build-website.mjs (raised 1696->1760 KB
   2026-12-29 Phase B); this check lagged at the old cap and
   failed on the pre-069 portal too. */
ok(Buffer.byteLength(idx) < 1760000,
  'portal index inside its 1,760,000 B cap (' + Buffer.byteLength(idx) + ' B)');

console.log(fails ? `\n${fails} FAIL` : '\nall checks ok');
process.exit(fails ? 1 : 0);
