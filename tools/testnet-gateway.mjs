#!/usr/bin/env node
/* KAT read-only testnet gateway / indexer — LOCAL PROOF ONLY.
 *
 * Honest label: this serves whatever chain the local katd reports
 * (regtest in the proof run). It is NOT a public testnet gateway:
 * public deployment still needs a host, TLS termination, auth /
 * abuse controls beyond loopback, a persistent indexer, and the
 * outside audit. Nothing here signs or holds keys. The ONE write
 * is POST /api/tx/broadcast (FORGE testnet signing, authorized
 * 2026-12-17): it relays an already wallet-signed raw tx to the
 * node, and ONLY when the node reports chain=test — a mainnet or
 * regtest node refuses, so this can never broadcast real funds.
 *
 * Security posture (fail-closed):
 *  - binds 127.0.0.1 only (hardcoded, not configurable);
 *  - GET for reads; the only POSTs are the faucet claim proxy and
 *    /api/tx/broadcast, both exact-Origin gated with preflight.
 *    Every other method/route combination is refused (405);
 *  - exact Origin allowlist. A present-but-unlisted Origin is
 *    refused (403) and never receives CORS headers. No Origin
 *    (curl / health checks) is allowed because loopback bind is
 *    the boundary — Origin is a browser gate, not authentication;
 *  - per-IP token-bucket rate limit (429 + Retry-After +
 *    retryAfterMs; edge throttle, never a node rejection);
 *  - RPC target must be loopback http; RPC method allowlist is
 *    read-only; cookie/env credentials are used for the RPC call
 *    only, never returned, never logged;
 *  - RPC/indexer failure => generic 502, no upstream detail leak;
 *  - unknown route 404, malformed params 400, oversized URL 414.
 *
 * Indexer: in-memory block scan from genesis to tip, polling RPC.
 * UTXO set + tx index + per-address balance are derived locally.
 * A reorg/shrink rolls back incrementally to the fork point via
 * a per-height undo journal (binary-search fork probe, tip
 * re-probe before "synced", bounded retries, REORG_DURING_SCAN
 * label); full genesis rebuild only if undo state is absent.
 * Scan is capped (KAT_GATEWAY_MAX_BLOCKS,
 * default 20000); past the cap the gateway reports indexerState
 * "too_large" and refuses data endpoints rather than lying.
 *
 * Config (env):
 *  KAT_GATEWAY_PORT          default 19887 (18787 was held by an
 *                            unknown program on the desktop;
 *                            if busy, tries next ports up to +9
 *                            and prints the chosen port - it
 *                            never kills the holder)
 *  KAT_RPC_URL               default http://127.0.0.1:18443
 *  KAT_RPC_COOKIE_FILE       path to katd .cookie (preferred), or
 *  KAT_RPC_USER + KAT_RPC_PASSWORD
 *  KAT_GATEWAY_ORIGINS       comma list of EXACT origins replacing
 *                            the defaults below
 *  KAT_GATEWAY_ALLOW_LOCAL_ORIGIN=1
 *                            also allow http://127.0.0.1:<port>
 *                            (any port) for local portal dev
 *  KAT_GATEWAY_RATE_LIMIT    requests/min/IP, default 120
 *  KAT_GATEWAY_POLL_MS       indexer poll, default 2000
 *  KAT_GATEWAY_MAX_BLOCKS    scan cap, default 20000
 *  KAT_RUNE_INDEX_PATH       rune journal JSONL (default
 *                            ./rune-index.jsonl beside gateway;
 *                            'off' = in-memory only)
 *  KAT_TX_BROADCAST_PUBLIC=0 kill switch for /api/tx/broadcast
 *                            (default on, testnet chain only)
 *  KAT_TX_BROADCAST_RATE     broadcasts/min/IP, default 5
 *  KAT_MARKETS_PUBLIC=0      kill switch for /markets/* (src/markets.js)
 *  KAT_MARKETS_FEE_RECIPIENT 1.5% buyer-side fee tkat1p (operator default)
 *  KAT_MARKETS_STORE_PATH    listings/trades JSON store ('off' = memory)
 *  KAT_MARKETS_WRITE_RATE    list+cancel/min/IP, default 10
 *
 * Endpoints (all GET, JSON):
 *  /health            liveness + indexer height + rpc reachability
 *  /status            chain, height, best hash, peers, mempool,
 *                     indexer state, honest environment label
 *  /block/<height|hash>  detail: confirmations, miner, fees,
 *                     subsidy, prev/next, tx summaries[]
 *  /blocks?limit=N    latest blocks (max 50)
 *  /txs?limit=N       latest confirmed txs (max 50)
 *  /search/<q>        height | txid | block hash | address |
 *                     inscription id | name.kat
 *                     -> {kind, ...detail}
 *  /api/mempool       fee-band buckets + projected blocks +
 *                     unconfirmed tx list (mempool cubes)
 *  /tx/<txid>         confirmed (indexer: inputs w/ prevout
 *                     address+value, fee, fee rate, size/vsize)
 *                     or mempool (RPC + getmempoolentry fee,
 *                     confirmations 0) — confirmation polling
 *  /address/<address> balance (sat + KAT), UTXOs (keyset
 *                     pagination: ?utxo_limit=1..500&
 *                     utxo_cursor=<utxosNextCursor>; default
 *                     first 100, utxosTruncated=more remain),
 *                     inscriptions,
 *                     runeBalances, etchedRunes (runes etched by
 *                     this address, incl. premine-0), activity[]
 *                     typed coinbase|etch|mint|inscribe|transfer|
 *                     burn|faucet (faucet only when the sender is
 *                     the configured KAT_FAUCET_ADDRESS; a bare
 *                     10 KAT receive is possibleFaucetClaim only)
 *  /address/<address>/inscriptions  owned inscriptions
 *  /domains?limit=N   canonical KAT testnet-registry domains
 *                     (.kat/.kom/.rom/.8ie + portal namespaces;
 *                     NOT ICANN, NOT DNS), latest claim
 *                     first (cap 100) — inscription registry
 *                     (src/kat-domains.js): first valid claim
 *                     wins, duplicates non-canonical
 *  /names             alias of /domains (KAT-2026-063)
 *  /domain/<name>     resolve {available, owner, inscriptionId,
 *  /resolve/<name>    alias of /domain/<name> (KAT-2026-063)
 *                     number, height, records, duplicates, ...};
 *                     reserved = available:false, invalid = 400;
 *                     burned/lost/unbound canonical = owner null,
 *                     records {}, never re-claimable
 *  /s/<name>          crawler-readable share page: Open Graph /
 *                     Twitter tags generated from the indexer's
 *                     site record (title = the domain name,
 *                     description from the site, image = the
 *                     site's first image or the KAT card image),
 *                     then a human redirect to the portal domain
 *                     view; invalid name = 400 like /domain
 *  /s/<name>/image    the site's first image bytes (data: image
 *                     decoded, SVG site served as-is, absolute
 *                     image URL = 302 to it); none = 404
 *  /s/card            the KAT emblem card image (WebP) — the
 *                     og:image fallback for sites with no image
 *                     of their own; embedded as base64 text in
 *                     this source (Pages has no standalone file)
 *  /address/<address>/domains  canonical .kat domains currently
 *                     owned by the address (cap 100)
 *  /runes             all etched runes, latest first (etch
 *                     height desc, then rune number desc); each
 *                     rune carries number + lastActivityHeight
 *  /rune/<id-or-name> one rune, e.g. /rune/101:1 or /rune/KILLAH
 *  /address/<address>/runes  rune balances + outpoints + etchedRunes
 *  /inscriptions      all indexed inscriptions, latest first (cap 100)
 *  Inscription views (list, single, per-address, and the
 *  inscriptionNumber/inscriptionNumbers on activity entries)
 *  carry number + inscriptionNumber (same value): sequential
 *  from 0 in chain order (height, tx order, envelope index),
 *  reassigned from 0 on a reset/reorg rebuild.
 *  /inscription/<txid>i<n>  metadata + contentBase64
 *  /inscription/<txid>i<n>/content  raw inscribed bytes
 *  /content/<id>  raw bytes, inscribed content-type preserved
 *                 (incl. safe params e.g. charset), CSP sandbox
 *  /preview/<id>  sandboxed HTML preview by content-type
 *  /r/inscription/<id>  JSON metadata (recursive-endpoint shape)
 * Rune views (/runes, /rune/<id>, etchedRunes, runeBalances)
 * carry logo + logoInscriptionId: an inscription in the etching
 * tx, or a later etcher-created declaration inscription
 * {kind:"rune-logo",rune:<name|spaced|id>,logoText} (text),
 * {kind:"rune-logo",rune:...,inscriptionId:<id>} (file), or a
 * file inscription whose metadata field (tag 5) is that JSON.
 * Third-party declarations never link (creator must be etcher);
 * no logo on chain = logo:null, never invented. Rune outpoints
 * carry valueSat/height/confirmations/protected for send coin
 * selection (protected = never spend as plain KAT).
 *  POST /api/tx/broadcast {txHex} -> {ok,txid,network:'testnet'}
 *                     exact https portal Origin required, JSON
 *                     only, chain=test verified before relay
 *  GET  /markets/listings, GET /markets/trades (read Origin gate)
 *  POST /markets/list {sellerAddress, assetType, assetId,
 *       runeAmount?, priceSat, expiresAt, psbtBase64,
 *       sellerSigHex?} — wallet dummy-template PSBT (asset
 *       input 1 signed 0x83 over price output 1, fee output 2
 *       exact ceil(1.5%)); legacy 1-input form also accepted.
 *       Listing stores sellerSigHex + psbtModel server-side
 *       only: listing views never carry the bearer sig/PSBT
 *       (any status); sellerSigPresent is the only flag.
 *  POST /markets/reveal {listingId, buyerAddress} — reveals
 *       sellerSigHex/psbtBase64 only while active+unexpired+
 *       UTXO unspent (exact-Origin + write rate limit).
 *       Cancelled/expired/sold reveal nothing; cancel purges
 *       the stored sig and is off-chain delist only (a sig
 *       already revealed stays fillable until UTXO moves).
 *  POST /markets/cancel {listingId, sellerAddress, message,
 *       nonce, expiresAt, signatureHex} wallet canonical
 *       BIP340 proof (legacy issuedAt form also accepted)
 *                     markets writes: exact-Origin like broadcast,
 *                     chain=test + indexer synced, rate-limited;
 *                     sale detection via indexer (src/markets.js)
 */
import { createServer } from 'node:http';
import { readFileSync, appendFileSync, writeFileSync, existsSync,
  openSync, writeSync, fsyncSync, closeSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { RuneIndexer, RUNE_REORG_WINDOW } from '../src/rune-indexer.js';
import { createMarkets, MARKETS_FEE_RECIPIENT_DEFAULT }
  from '../src/markets.js';
import { buildKatDomainRegistry, listKatDomains as listKatDomainViews,
  resolveKatDomain as resolveKatDomainView,
  addressKatDomains as addressKatDomainViews,
  katDomainNamespaceOf,
  normalizeKatDomainLookup } from '../src/kat-domains.js';
import { buildKatlasRegistry, katlasPlotView, katlasBuildData,
  katlasStatusView, katlasMapView, katlasOwnerPlots, katlasDistrictView,
  buildKatlasCharacterRegistry, KATLAS_LAUNCH_HEIGHT } from '../src/katlas.js';
import { characterDisplayName } from '../src/katlas-characters.js';
import { createKatlasPresence } from '../src/katlas-presence.js';
export { RuneIndexer };

export const DEFAULT_ORIGINS = [
  'https://rtbnxh.github.io',
  'https://8ie8ieengine.xyz',
  'https://www.8ie8ieengine.xyz',
  // Interim while the custom-domain HTTPS cert provisions: the
  // portal may be served over http, and its exact Origin must be
  // allowlisted or every browser fetch is CORS-blocked (gateway
  // unreachable). Read-only GET gateway only; exact origins,
  // never wildcards. Drop the http entries once HTTPS is enforced.
  'http://8ie8ieengine.xyz',
  'http://www.8ie8ieengine.xyz',
];
const LOCAL_ORIGIN_RE = /^http:\/\/127\.0\.0\.1:\d{1,5}$/;
// Wallet shells (extension/desktop/Android) may READ portfolio
// data and relay an already wallet-signed tx (broadcast). They
// may never claim the faucet. Mirrors the desktop app gateway.
const EXTENSION_ORIGIN_RE =
  /^(?:chrome-extension|moz-extension|safari-web-extension):\/\/[a-z0-9][a-z0-9-]{2,127}$/;
export function isExtensionOrigin(origin) {
  return typeof origin === 'string' && EXTENSION_ORIGIN_RE.test(origin);
}
export const WALLET_APP_ORIGINS = new Set([
  'tauri://localhost', 'http://tauri.localhost',
  'https://tauri.localhost', 'https://localhost', 'http://localhost',
]);
export function isWalletAppOrigin(origin) {
  return typeof origin === 'string' && WALLET_APP_ORIGINS.has(origin);
}
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const RPC_READ_METHODS = new Set([
  'getblockchaininfo', 'getblockcount', 'getbestblockhash',
  'getblockhash', 'getblock', 'getrawtransaction',
  'getmempoolinfo', 'getrawmempool', 'getmempoolentry',
  'getnetworkinfo', 'estimatesmartfee',
]);
// The single write method, reachable only from the broadcast route
// after its Origin/chain/rate gates. Never exposed as raw RPC.
const RPC_WRITE_METHODS = new Set(['sendrawtransaction']);
const COINBASE_MATURITY = 100;
const UTXO_LIST_CAP = 100;
const UTXO_PAGE_MAX = 500;

// Keyset cursor over the deterministic UTXO order
// (height, txid, vout). Opaque to clients: base64url of
// "height:txid:vout". Strictly validated; anything else is a
// 400, never a silent restart from page 1 (fail-closed: a
// wallet sweeping on a truncated/garbled page could miss or
// double-count UTXOs).
export function encodeUtxoCursor(u) {
  return Buffer.from(u.height + ':' + u.txid + ':' + u.vout, 'utf8')
    .toString('base64url');
}
export function decodeUtxoCursor(raw) {
  if (typeof raw !== 'string' || raw.length < 8 || raw.length > 160
      || !/^[A-Za-z0-9_-]+$/.test(raw)) return null;
  let text;
  try { text = Buffer.from(raw, 'base64url').toString('utf8'); }
  catch { return null; }
  const m = /^(\d{1,10}):([0-9a-f]{64}):(\d{1,7})$/.exec(text);
  if (!m) return null;
  return { height: Number(m[1]), txid: m[2], vout: Number(m[3]) };
}
const utxoKeyCmp = (a, b) => a.height - b.height
  || (a.txid < b.txid ? -1 : a.txid > b.txid ? 1 : 0)
  || a.vout - b.vout;

// Token-bucket rate limiter (replaces fixed windows 2026-12-23):
// sustained rate = limitPerMin, burst = full bucket, smooth
// refill so one client cannot double-burst across a window
// boundary and starve others sharing the gateway. check()
// returns exact retryAfterMs so 429s can carry Retry-After and
// clients back off instead of hammering. Per-key (per-IP)
// buckets: fairness is per client, limits unchanged.
export function createRateLimiter(limitPerMin, nowFn = Date.now) {
  const limit = Math.max(1, Number(limitPerMin) || 1);
  const refillPerMs = limit / 60000;
  const buckets = new Map();
  return {
    limit,
    check(key) {
      const now = nowFn();
      if (buckets.size > 10000) {
        for (const [k, b] of buckets) {
          if (now - b.last >= 60000) buckets.delete(k);
        }
      }
      let b = buckets.get(key);
      if (!b) { b = { tokens: limit, last: now }; buckets.set(key, b); }
      b.tokens = Math.min(limit, b.tokens + (now - b.last) * refillPerMs);
      b.last = now;
      if (b.tokens >= 1) {
        b.tokens -= 1;
        return { ok: true, limit, remaining: Math.floor(b.tokens),
          retryAfterMs: 0 };
      }
      return { ok: false, limit, remaining: 0,
        retryAfterMs: Math.max(1,
          Math.ceil((1 - b.tokens) / refillPerMs)) };
    },
  };
}

// Plain-language node rejection reasons. The node's raw RPC
// message is never relayed; known substrings map to a stable
// reason code + sentence a beginner can act on. Unknown stays
// honest UNKNOWN. This is a NODE rejection (consensus/mempool
// policy, rpcCode -26 etc.) — distinct from a 429 edge
// throttle, which never reaches the node.
const NODE_REJECT_REASONS = [
  [/txn-mempool-conflict|txn-already-in-mempool|already have transaction/,
    'CONFLICT', 'This spends a coin that is already being spent by another pending transaction. Wait for that one to confirm, then try again.'],
  [/inputs-missingorspent|missingorspent|bad-txns-inputs/,
    'INPUT_SPENT_OR_UNKNOWN', 'One of the coins this transaction spends is already spent or does not exist. Refresh your balance and rebuild the transaction.'],
  [/too-long-mempool-chain|too many.*descendant|descendant/,
    'TOO_MANY_UNCONFIRMED', 'Too many unconfirmed transactions are chained together (node limit 25). Wait for the next block to confirm some, then continue.'],
  [/min relay fee not met|insufficient fee|fee.*too low|mempool min fee/,
    'FEE_TOO_LOW', 'The fee is below what the network accepts right now. Raise the fee rate and try again.'],
  [/dust/,
    'DUST_OUTPUT', 'An output is too small (dust) for the node to relay. Send a larger amount or merge small coins first.'],
  [/non-final|locktime|non-BIP68-final/,
    'NOT_FINAL_YET', 'This transaction is timelocked and cannot be mined yet. Wait until its locktime passes.'],
  [/script|witness|signature|sigops|non-mandatory/,
    'BAD_SIGNATURE_OR_SCRIPT', 'The signature or script did not verify. Re-sign the transaction in your wallet and try again.'],
  [/bad-txns|tx-size|oversize|too large|vout-empty|vin-empty|duplicate/,
    'MALFORMED_TX', 'The transaction itself is malformed (empty, duplicate, or oversized parts). Rebuild it in your wallet.'],
  [/mempool full|mempool.*full/,
    'MEMPOOL_FULL', 'The mempool is full right now. Wait for blocks to clear space, then retry.'],
];
export function plainNodeReject(rpcCode, rpcMessage) {
  const msg = typeof rpcMessage === 'string'
    ? rpcMessage.toLowerCase() : '';
  for (const [re, reason, detail] of NODE_REJECT_REASONS) {
    if (re.test(msg)) return { reason, detail };
  }
  return { reason: 'NODE_REJECTED_UNKNOWN',
    detail: 'The node rejected this transaction'
      + (Number.isInteger(rpcCode) ? ' (code ' + rpcCode + ')' : '')
      + '. Nothing was broadcast; your coins did not move. '
      + 'Refresh your balance and try again.' };
}

export function parseOrigins(raw, allowLocal) {
  const list = raw
    ? raw.split(',').map((s) => s.trim()).filter(Boolean)
    : [...DEFAULT_ORIGINS];
  for (const o of list) {
    let u;
    try { u = new URL(o); } catch { throw new Error('BAD_ORIGIN:' + o); }
    // Exact origin only: scheme://host[:port], no path/query/wildcard.
    if (u.origin !== o || o.includes('*')) throw new Error('BAD_ORIGIN:' + o);
  }
  return { exact: new Set(list), allowLocal: !!allowLocal };
}

export function originAllowed(origin, policy) {
  if (!origin) return true; // non-browser; loopback is the boundary
  if (policy.exact.has(origin)) return true;
  if (isExtensionOrigin(origin) || isWalletAppOrigin(origin)) return true;
  return policy.allowLocal && LOCAL_ORIGIN_RE.test(origin);
}
// Faucet claim stays exact-portal-origin only.
export function claimOriginAllowed(origin, policy) {
  return !!origin && policy.exact.has(origin);
}

export function validateRpcUrl(raw) {
  const u = new URL(raw);
  if (u.protocol !== 'http:' || !LOOPBACK_HOSTS.has(u.hostname)
      || u.username || u.password) {
    throw new Error('RPC_URL_MUST_BE_LOOPBACK_HTTP_WITHOUT_CREDENTIALS');
  }
  return u;
}

function rpcAuthHeader(cfg) {
  // Credentials come from cookie file or env; never logged/returned.
  if (cfg.cookieFile) {
    const line = readFileSync(cfg.cookieFile, 'utf8').trim();
    if (!line.includes(':')) throw new Error('BAD_COOKIE_FILE');
    return 'Basic ' + Buffer.from(line).toString('base64');
  }
  if (cfg.rpcUser && cfg.rpcPass) {
    return 'Basic ' + Buffer.from(cfg.rpcUser + ':' + cfg.rpcPass)
      .toString('base64');
  }
  return null;
}


/* Mempool cubes view (mempool.space-style, KAT-native): bucket
   unconfirmed txs by ancestor fee rate (CPFP-aware), project the
   next blocks by filling 1,000,000 vB (4M weight units) in
   ancestor-feerate order. Pure function over getrawmempool(true)
   + getmempoolinfo so it is unit-testable without a node. Caps:
   tx list 500 (highest ancestor feerate first), truncated flag
   honest. Empty mempool returns empty buckets/projected blocks
   with zero counts — never invented congestion. */
export const MEMPOOL_TX_CAP = 500;
export const BLOCK_VSIZE_CAP = 1000000;
const FEE_BANDS = [[0,1],[1,2],[2,5],[5,10],[10,20],[20,50],[50,Infinity]];
export function buildMempoolView(raw, info) {
  const entries = raw && typeof raw === 'object' ? Object.entries(raw) : [];
  const txs = [];
  for (const [txid, e] of entries) {
    if (!e || typeof e !== 'object') continue;
    const vsize = Number(e.vsize) > 0 ? Number(e.vsize) : null;
    const feeSat = e.fees && typeof e.fees.base === 'number'
      ? Math.round(e.fees.base * 1e8) : null;
    const ancFeeSat = e.fees && typeof e.fees.ancestor === 'number'
      ? Math.round(e.fees.ancestor * 1e8) : feeSat;
    const ancVsize = Number(e.ancestorsize) > 0 ? Number(e.ancestorsize) : vsize;
    txs.push({
      txid, vsize, feeSat,
      feeRate: vsize && feeSat !== null ? feeSat / vsize : null,
      ancestorFeeRate: ancVsize && ancFeeSat !== null
        ? ancFeeSat / ancVsize : null,
      ancestorCount: Number(e.ancestorcount) || 1,
      descendantCount: Number(e.descendantcount) || 1,
      depends: Array.isArray(e.depends) ? e.depends.length : 0,
      time: typeof e.time === 'number' ? e.time : null,
      bip125Replaceable: e['bip125-replaceable'] === true,
    });
  }
  const rate = (t) => t.ancestorFeeRate ?? t.feeRate ?? 0;
  txs.sort((a, b) => rate(b) - rate(a));
  const buckets = FEE_BANDS.map(([lo, hi]) => {
    const inBand = txs.filter((t) => rate(t) >= lo && rate(t) < hi);
    return {
      minFeeRate: lo, maxFeeRate: hi === Infinity ? null : hi,
      txCount: inBand.length,
      totalVsize: inBand.reduce((n, t) => n + (t.vsize || 0), 0),
      totalFeeSat: inBand.reduce((n, t) => n + (t.feeSat || 0), 0),
    };
  }).filter((b) => b.txCount > 0);
  const projectedBlocks = [];
  let rest = txs.slice();
  for (let i = 0; i < 3; i++) {
    const picked = []; let v = 0;
    for (const t of rest) {
      const tv = t.vsize || 0;
      if (v + tv > BLOCK_VSIZE_CAP && picked.length) continue;
      picked.push(t); v += tv;
      if (v >= BLOCK_VSIZE_CAP) break;
    }
    const pickedIds = new Set(picked.map((t) => t.txid));
    rest = rest.filter((t) => !pickedIds.has(t.txid));
    const rates = picked.map(rate);
    projectedBlocks.push({
      index: i, label: i === 0 ? 'Next block' : 'Block +' + i,
      txCount: picked.length, totalVsize: v,
      totalFeeSat: picked.reduce((n, t) => n + (t.feeSat || 0), 0),
      minFeeRate: rates.length ? Math.min(...rates) : null,
      maxFeeRate: rates.length ? Math.max(...rates) : null,
      medianFeeRate: rates.length
        ? rates.slice().sort((a, b) => a - b)[Math.floor(rates.length / 2)]
        : null,
      fillPct: Math.min(100, Math.round(v / BLOCK_VSIZE_CAP * 1000) / 10),
    });
    if (!rest.length) break;
  }
  while (projectedBlocks.length < 3) {
    const i = projectedBlocks.length;
    projectedBlocks.push({ index: i,
      label: i === 0 ? 'Next block' : 'Block +' + i, txCount: 0,
      totalVsize: 0, totalFeeSat: 0, minFeeRate: null,
      maxFeeRate: null, medianFeeRate: null, fillPct: 0 });
  }
  const allRates = txs.map(rate).filter((r) => r > 0);
  const minRelay = info && typeof info.minrelaytxfee === 'number'
    ? info.minrelaytxfee * 1e5 : null;
  const mempoolMin = info && typeof info.mempoolminfee === 'number'
    ? info.mempoolminfee * 1e5 : null;
  /* Live priority-tier fee estimation (mempool.space-style, from
     THIS node's actual mempool — never invented): sort by ancestor
     fee rate (CPFP-aware), walk cumulative vsize; the cutoff for
     confirming within T blocks is the ancestor rate of the last tx
     that fits in T x BLOCK_VSIZE_CAP. If the whole mempool fits,
     the node relay floor suffices. If congested, bid one 0.1
     sat/vB step above the cutoff to displace the marginal tx.
     Floor = max(minrelaytxfee, mempoolminfee) from getmempoolinfo;
     if the node reports neither, tiers are null (UNKNOWN). */
  const floorRate = [minRelay, mempoolMin].filter(
    (r) => typeof r === 'number' && r > 0);
  const floor = floorRate.length ? Math.max(...floorRate) : null;
  const round1 = (r) => Math.ceil(r * 10) / 10;
  const cutoffRate = (targetBlocks) => {
    if (floor === null) return null;
    const cap = targetBlocks * BLOCK_VSIZE_CAP;
    let cum = 0, marginal = null;
    for (const t of txs) {
      cum += t.vsize || 0;
      if (cum > cap) { marginal = rate(t); break; }
    }
    if (marginal === null) return round1(floor);
    return round1(Math.max(floor, marginal + 0.1));
  };
  const feeEstimate = {
    method: 'projected-block-cutoff',
    basis: { txCount: txs.length,
      totalVsize: txs.reduce((n, t) => n + (t.vsize || 0), 0),
      blockVsizeCap: BLOCK_VSIZE_CAP,
      minRelayFeeSatPerVb: minRelay,
      mempoolMinFeeSatPerVb: mempoolMin },
    tiers: [
      { id: 'economy', label: 'Economy', targetBlocks: 3,
        satPerVb: cutoffRate(3) },
      { id: 'normal', label: 'Normal', targetBlocks: 2,
        satPerVb: cutoffRate(2) },
      { id: 'fast', label: 'Fast', targetBlocks: 1,
        satPerVb: cutoffRate(1) },
    ],
    note: floor === null
      ? 'UNKNOWN — node reported no relay floor; no rate invented.'
      : txs.length === 0
        ? 'Mempool empty: tiers are the node relay floor (minrelaytxfee/mempoolminfee), not a market rate.'
        : 'Cutoff ancestor fee rate from projected blocks; assumes no new higher-fee txs arrive.',
  };
  return {
    total: info && typeof info.size === 'number' ? info.size : txs.length,
    bytes: info && typeof info.bytes === 'number' ? info.bytes : null,
    usage: info && typeof info.usage === 'number' ? info.usage : null,
    maxMempool: info && typeof info.maxmempool === 'number'
      ? info.maxmempool : null,
    mempoolMinFeeSatPerVb: info && typeof info.mempoolminfee === 'number'
      ? info.mempoolminfee * 1e5 : null,
    minRelayFeeSatPerVb: info && typeof info.minrelaytxfee === 'number'
      ? info.minrelaytxfee * 1e5 : null,
    totalVsize: txs.reduce((n, t) => n + (t.vsize || 0), 0),
    totalFeeSat: txs.reduce((n, t) => n + (t.feeSat || 0), 0),
    feeRate: allRates.length ? {
      min: Math.min(...allRates), max: Math.max(...allRates),
      median: allRates.slice().sort((a, b) => a - b)[
        Math.floor(allRates.length / 2)],
    } : null,
    buckets, projectedBlocks, feeEstimate,
    txs: txs.slice(0, MEMPOOL_TX_CAP),
    truncated: txs.length > MEMPOOL_TX_CAP,
  };
}

export function createRpcClient(cfg, fetchImpl = fetch) {
  const url = validateRpcUrl(cfg.rpcUrl);
  let id = 0;
  return async function rpc(method, params = []) {
    if (!RPC_READ_METHODS.has(method) && !RPC_WRITE_METHODS.has(method)) {
      throw new Error('RPC_METHOD_REFUSED');
    }
    const headers = { 'content-type': 'application/json' };
    const auth = rpcAuthHeader(cfg); // re-read: cookie rotates on restart
    if (auth) headers.authorization = auth;
    const res = await fetchImpl(url, {
      method: 'POST', headers,
      body: JSON.stringify({ jsonrpc: '1.0', id: ++id, method, params }),
      signal: AbortSignal.timeout(cfg.rpcTimeoutMs || 10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || body.error) {
      const e = new Error('RPC_FAILED');
      e.rpcCode = body && body.error ? body.error.code : res.status;
      // Mapped to a plain reason by plainNodeReject(); since
      // 2026-12-26 the broadcast route also relays the node's
      // own short error string as nodeMessage (see broadcastTx).
      e.rpcMessage = body && body.error
        && typeof body.error.message === 'string'
        ? body.error.message.slice(0, 256) : null;
      throw e;
    }
    return body.result;
  };
}

/* ---------------- inscription indexer (ord envelope) ----------------
 * Parses taproot reveal envelopes from witness scripts in blocks
 * the indexer already scans (getblock verbosity 2 txinwitness).
 * No ord binary, no --index-sats: this is KAT's own read-back.
 * Envelope: OP_FALSE OP_IF "ord" <tag> <value> ... OP_0 <body
 * chunks...> OP_ENDIF. Tag 1 = content-type, tag 0 (OP_0, a
 * one-byte push of 0x00, or PUSHDATA of 0x00 — all the same tag)
 * starts the body; the chunk after it is body, never a tag value.
 * Inscription id = <reveal txid>i<index within tx>. The inscribed
 * sat is the first sat of the reveal input, unless a pointer
 * field (tag 2, little-endian sat offset into the reveal tx's
 * OUTPUT sat space, ord semantics) below the total output value
 * redirects it; a pointer at/past total output is ignored (ord
 * rule) and the default placement stands. Owner/location then
 * follow that sat through later spends by sat-offset accounting
 * over input/output values (no-address/OP_RETURN output = burned,
 * offset past total output value = paid to fee; owner null both).
 * Fail-closed (redteam 2026-12-22): a well-formed envelope ord
 * leaves unbound (unrecognized even tag, duplicate singleton
 * field, over-long pointer, zero-value reveal input) is indexed
 * with owner/location null + unbound:true, and the output that
 * would have carried it stays protected; an envelope-like
 * (OP_FALSE OP_IF "ord") script that cannot be fully classified
 * (truncated, bad tag, non-push in fields/body) is NOT indexed
 * as an inscription but its candidate output is protected and
 * tracked through spends (unclassifiedEnvelopes), so no wallet
 * coin selection silently spends/burns it as plain KAT.
 * Only witness_v1_taproot prevouts count (ord rule): envelope
 * bytes in a P2WSH witness script are not an inscription. Content
 * is held in memory with the rest of the alpha indexer; bodies
 * over the cap keep metadata only (contentOversized, no bytes).
 * Routes: GET /inscription/<id> (JSON + contentBase64),
 * GET /inscription/<id>/content (raw bytes, CSP sandbox),
 * GET /address/<address>/inscriptions. Read-only, same Origin
 * gate as /block|/tx|/address; 502 until indexer synced.
 */
export const INSCRIPTION_CONTENT_CAP = 1048576;
const INSCRIPTION_ID_RE = /^[0-9a-f]{64}i\d{1,6}$/;
export function isInscriptionId(s) {
  return typeof s === 'string' && INSCRIPTION_ID_RE.test(s);
}
/* Inscribed content-type for the raw /content response: keep the
 * exact type incl. safe parameters (text/plain;charset=utf-8 is
 * 15+ live inscriptions; dropping the param to octet-stream
 * broke text/HTML rendering). Anything that is not a bare
 * type/subtype plus token/quoted params (CRLF/header injection,
 * whitespace tricks) falls back to octet-stream. */
export function safeContentType(ct) {
  if (typeof ct !== 'string') return 'application/octet-stream';
  const v = ct.trim();
  const re = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+(?:\s*;\s*[a-z0-9!#$&^_.+-]+=(?:[a-z0-9!#$&^_.+-]+|"[a-z0-9!#$&^_.+ -]+"))*$/i;
  return re.test(v) ? v : 'application/octet-stream';
}
export function contentTypeBase(ct) {
  return safeContentType(ct).split(';')[0].trim().toLowerCase();
}

/* ---- domain share pages (/s/<name>, 2026-12-27) ----
 * Social crawlers (Facebook / X / iMessage) do not run JS and
 * do not read hash fragments, so the portal's #domain/<name>
 * URL can never render a preview card by itself. This endpoint
 * serves a tiny crawler-readable HTML page whose Open Graph /
 * Twitter tags are generated from the indexer's own site
 * record for the domain, then sends humans on to the portal
 * view. Everything dynamic is escaped; the site's own HTML is
 * NEVER embedded — only its extracted description text and
 * first image reference are used. */
/* KAT emblem card image (website/kat-emblem.webp, 12056 B WebP)
 * as base64 text: the repo snapshot push is UTF-8-only and
 * GitHub Pages therefore has no standalone emblem file —
 * the share fallback card must travel inside this source.
 * Regenerate: base64 -w0 website/kat-emblem.webp. */
export const SHARE_CARD_WEBP_B64 =
  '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';

export function escShareHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function shareTextOf(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ').trim();
}
/* What a share card says about the site, from the site itself:
 * its meta description, else its <title>, else its first
 * heading/text — capped plain text. Null when nothing in the
 * site is extractable. */
export function siteShareDescription(site) {
  if (!site || typeof site.data !== 'string') return null;
  if (contentTypeBase(site.contentType) === 'image/svg+xml') {
    return null;
  }
  const data = site.data;
  let m = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
    .exec(data)
    || /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i
      .exec(data);
  if (m) { const t = shareTextOf(m[1]); if (t) return t.slice(0, 200); }
  m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(data);
  if (m) { const t = shareTextOf(m[1]); if (t) return t.slice(0, 200); }
  const t = shareTextOf(data);
  return t ? t.slice(0, 200) : null;
}
/* The first image a share card can use, from the site record:
 *  {kind:'site'}    the site itself is an image (SVG)
 *  {kind:'url',url} absolute http(s) image — including the
 *                   site's own declared og:image, honored first
 *  {kind:'data',contentType,base64} inline data: image
 *  {kind:'content',id} inscription content the gateway already
 *                   serves at /content/<id>
 *  null             nothing usable — the caller falls back to
 *                   the KAT-branded card image. */
export function extractSiteImage(site) {
  if (!site || typeof site.data !== 'string') return null;
  const ct = contentTypeBase(site.contentType);
  if (ct === 'image/svg+xml') return { kind: 'site' };
  if (ct !== 'text/html' && ct !== 'application/xhtml+xml') return null;
  const data = site.data;
  const srcs = [];
  const m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
    .exec(data)
    || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
      .exec(data);
  if (m) srcs.push(m[1]);
  const imgRe = /<img[^>]+src=["']([^"']+)["']/gi;
  let im;
  while ((im = imgRe.exec(data)) !== null) srcs.push(im[1]);
  for (const raw of srcs) {
    const src = String(raw || '').trim();
    if (!src) continue;
    const dm = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i
      .exec(src);
    if (dm) {
      return { kind: 'data', contentType: dm[1].toLowerCase(),
        base64: dm[2].replace(/\s+/g, '') };
    }
    if (/^https?:\/\//i.test(src)) return { kind: 'url', url: src };
    const cm = /(?:^|\/)content\/([0-9a-f]{64}i\d+)$/i.exec(src)
      || /^([0-9a-f]{64}i\d+)$/i.exec(src);
    if (cm) return { kind: 'content', id: cm[1].toLowerCase() };
  }
  return null;
}
export function domainShareImageUrl(domain, bases) {
  const site = domain && domain.records ? domain.records.site : null;
  const img = extractSiteImage(site);
  if (!img) return bases.gateway + '/s/card';
  if (img.kind === 'url') return img.url;
  if (img.kind === 'content') {
    return bases.gateway + '/content/' + img.id;
  }
  return bases.gateway + '/s/' + encodeURIComponent(domain.name)
    + '/image';
}
/* Bytes behind /s/<name>/image, or a redirect for an absolute
 * image URL, or null when the site has no servable image. */
export function siteShareImageBytes(domain, indexer) {
  const site = domain && domain.records ? domain.records.site : null;
  const img = extractSiteImage(site);
  if (!img) return null;
  if (img.kind === 'url') return { redirect: img.url };
  if (img.kind === 'data') {
    const body = Buffer.from(img.base64, 'base64');
    if (!body.length || body.length > 1000000) return null;
    return { contentType: safeContentType(img.contentType), body };
  }
  if (img.kind === 'site') {
    return { contentType: 'image/svg+xml',
      body: Buffer.from(site.data, 'utf8') };
  }
  if (img.kind === 'content') {
    const insc = indexer && indexer.inscriptions
      ? indexer.inscriptions.get(img.id) : null;
    if (!insc || !insc.content) return null;
    return { contentType: safeContentType(insc.contentType),
      body: insc.content };
  }
  return null;
}
export function buildDomainSharePage(domain, bases) {
  const name = domain.name;
  const site = domain && domain.records ? domain.records.site : null;
  const hasSite = !!(site && typeof site.data === 'string'
    && site.data.length);
  const desc = siteShareDescription(site)
    || (hasSite
      ? 'A website published on the KAT testnet blockchain.'
      : 'A domain name claimed on the KAT testnet blockchain.');
  const shareUrl = bases.gateway + '/s/' + encodeURIComponent(name);
  const portalUrl = bases.portal + '/#domain/'
    + encodeURIComponent(name) + (hasSite ? '/open' : '');
  const image = domainShareImageUrl(domain, bases);
  const e = escShareHtml;
  return '<!doctype html><html lang="en"><head>'
    + '<meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + e(name) + ' — KAT testnet website</title>'
    + '<meta name="description" content="' + e(desc) + '">'
    + '<meta property="og:type" content="website">'
    + '<meta property="og:url" content="' + e(shareUrl) + '">'
    + '<meta property="og:title" content="' + e(name) + '">'
    + '<meta property="og:description" content="' + e(desc) + '">'
    + '<meta property="og:image" content="' + e(image) + '">'
    + '<meta property="og:image:alt" content="' + e(name) + '">'
    + '<meta name="twitter:card" content="summary_large_image">'
    + '<meta name="twitter:title" content="' + e(name) + '">'
    + '<meta name="twitter:description" content="' + e(desc) + '">'
    + '<meta name="twitter:image" content="' + e(image) + '">'
    + '<meta http-equiv="refresh" content="0;url='
    + e(portalUrl) + '">'
    + '<style>body{margin:0;min-height:100vh;display:grid;'
    + 'place-items:center;background:#0b0b0e;color:#f2e9e4;'
    + 'font-family:system-ui,-apple-system,"Segoe UI",sans-serif}'
    + 'main{max-width:460px;padding:28px 22px;text-align:center}'
    + 'img.card{max-width:100%;border-radius:12px;'
    + 'border:1px solid #5c1a21}h1{font-size:24px;'
    + 'overflow-wrap:anywhere}p{color:#d8d8de;line-height:1.5}'
    + 'a.btn{display:inline-block;margin-top:12px;min-height:48px;'
    + 'line-height:48px;padding:0 22px;border-radius:12px;'
    + 'background:#e10618;color:#fff;font-weight:800;'
    + 'text-decoration:none}.small{font-size:13px;color:#9a9aa5}'
    + '</style></head><body><main>'
    + '<img class="card" src="' + e(image) + '" alt="'
    + e(name) + '">'
    + '<h1>' + e(name) + '</h1>'
    + '<p>' + e(desc) + '</p>'
    + '<p><a class="btn" href="' + e(portalUrl) + '">Open '
    + e(name) + '</a></p>'
    + '<p class="small">KAT testnet — testnet names and coins '
    + 'have no monetary value.</p>'
    + '</main>'
    + '<script>location.replace('
    + JSON.stringify(portalUrl) + ');</script>'
    + '</body></html>';
}
function scriptTokens(buf) {
  const tokens = [];
  let i = 0;
  while (i < buf.length) {
    const op = buf[i++];
    if (op === 0) { tokens.push({ op, data: Buffer.alloc(0) }); continue; }
    if (op < 0x4c) {
      if (i + op > buf.length) return null;
      tokens.push({ op, data: buf.subarray(i, i + op) }); i += op; continue;
    }
    if (op === 0x4c || op === 0x4d || op === 0x4e) {
      const lenBytes = op === 0x4c ? 1 : op === 0x4d ? 2 : 4;
      if (i + lenBytes > buf.length) return null;
      const len = lenBytes === 1 ? buf[i]
        : lenBytes === 2 ? buf.readUInt16LE(i) : buf.readUInt32LE(i);
      i += lenBytes;
      if (i + len > buf.length) return null;
      tokens.push({ op, data: buf.subarray(i, i + len) }); i += len; continue;
    }
    tokens.push({ op, data: null });
  }
  return tokens;
}
// Ord field tags this indexer understands. Even tags are
// "must-understand" in ord: an unrecognized even tag makes the
// inscription unbound; unrecognized odd tags are ignored.
// Singleton tags may not repeat (parent 3 / metadata 5 may:
// multiple parents, chunked metadata); a duplicate singleton is
// ambiguous, so it is unbound rather than first-wins guessed.
const KNOWN_ENVELOPE_TAGS = new Set([0, 1, 2, 3, 5, 7, 9, 11, 13, 15]);
const SINGLETON_ENVELOPE_TAGS = new Set([1, 2, 7, 9, 11, 13, 15]);
// Tag of a token, any encoding: OP_0/push([0]) = 0, OP_1..OP_16,
// or a one-byte data push. Anything else is not a tag.
function envelopeTag(t) {
  if (!t) return null;
  if (t.op === 0) return 0;
  if (t.op >= 0x51 && t.op <= 0x60) return t.op - 0x50;
  if (t.data && t.data.length === 1) return t.data[0];
  return null;
}
// Pointer field: little-endian u64 sat offset. Empty value = 0
// (OP_0 value push). Over 8 bytes cannot be a u64: null + flag.
function decodePointer(buf) {
  if (!buf || buf.length > 8) return null;
  let v = 0n;
  for (let i = buf.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(buf[i]);
  return v;
}
// Parent/delegate value: 32-byte txid + 4-byte LE index (36 B),
// surfaced for provenance; NOT validated against ownership here
// (ord parent/delegate authorization is not enforced — labelled
// in the view, never silently claimed).
function decodeInscriptionIdField(buf) {
  if (!buf || buf.length !== 36) return null;
  const txid = Buffer.from(buf.subarray(0, 32)).reverse().toString('hex');
  return txid + 'i' + buf.readUInt32LE(32);
}
/* Detailed parse: { envelopes, malformed }.
 * envelopes: well-formed OP_FALSE OP_IF "ord" ... OP_ENDIF, each
 *   {contentType, content, fields, fieldList, pointer (BigInt|null),
 *    parents, delegate, unbound, unboundReason}
 * malformed: envelope-like starts that could not be fully
 *   classified [{reason}] in script order — the indexer protects
 *   their candidate output instead of dropping them fail-open.
 * Never throws on arbitrary script bytes (fuzz boundary). */
export function parseInscriptionEnvelopesDetailed(scriptHex) {
  const envelopes = [], malformed = [];
  if (typeof scriptHex !== 'string' || scriptHex.length % 2 !== 0
      || !/^[0-9a-fA-F]*$/.test(scriptHex)) return { envelopes, malformed };
  const tokens = scriptTokens(Buffer.from(scriptHex, 'hex'));
  if (!tokens) {
    // Truncated push somewhere: if an "ord" envelope start is
    // still visible in the raw bytes, fail closed on it.
    if (Buffer.from(scriptHex, 'hex').includes(
      Buffer.from([0x00, 0x63, 0x03, 0x6f, 0x72, 0x64]))) {
      malformed.push({ reason: 'TRUNCATED_SCRIPT' });
    }
    return { envelopes, malformed };
  }
  for (let i = 0; i + 2 < tokens.length; i++) {
    if (tokens[i].op !== 0 || tokens[i + 1].op !== 0x63
        || !tokens[i + 2].data
        || tokens[i + 2].data.toString('utf8') !== 'ord') continue;
    const fields = new Map();       // tag -> first value (compat)
    const fieldList = [];           // [[tag, Buffer], ...] in order
    const chunks = [];
    let inBody = false, ok = false, reason = null, j = i + 3;
    while (j < tokens.length) {
      const t = tokens[j];
      if (t.op === 0x68) { ok = true; j++; break; } // OP_ENDIF
      if (inBody) {
        if (!t.data) { reason = 'NON_PUSH_IN_BODY'; break; }
        chunks.push(t.data); j++; continue;
      }
      const tag = envelopeTag(t);
      if (tag === 0) { inBody = true; j++; continue; } // body tag
      const v = tokens[j + 1];
      if (tag === null) { reason = 'BAD_TAG'; break; }
      if (!v || !v.data) { reason = 'MISSING_FIELD_VALUE'; break; }
      fieldList.push([tag, v.data]);
      if (!fields.has(tag)) fields.set(tag, v.data);
      j += 2;
    }
    if (!ok) {
      malformed.push({ reason: reason || 'UNTERMINATED_ENVELOPE' });
      continue; // keep scanning: a later envelope may still parse
    }
    let unboundReason = null;
    const seen = new Set();
    for (const [tag] of fieldList) {
      if (!KNOWN_ENVELOPE_TAGS.has(tag) && tag % 2 === 0) {
        unboundReason = unboundReason || 'UNRECOGNIZED_EVEN_TAG_' + tag;
      }
      if (SINGLETON_ENVELOPE_TAGS.has(tag) && seen.has(tag)) {
        unboundReason = unboundReason || 'DUPLICATE_TAG_' + tag;
      }
      seen.add(tag);
    }
    let pointer = null;
    if (fields.has(2)) {
      pointer = decodePointer(fields.get(2));
      if (pointer === null) {
        unboundReason = unboundReason || 'POINTER_TOO_LONG';
      }
    }
    const ct = fields.get(1);
    envelopes.push({
      contentType: ct ? ct.toString('utf8') : null,
      content: Buffer.concat(chunks),
      fields, fieldList, pointer,
      parents: fieldList.filter(([t]) => t === 3)
        .map(([, v]) => decodeInscriptionIdField(v)).filter(Boolean),
      metaprotocol: fields.has(7)
        ? fields.get(7).toString('utf8') : null,
      metadata: fieldList.some(([t]) => t === 5)
        ? Buffer.concat(fieldList.filter(([t]) => t === 5)
            .map(([, v]) => v)) : null,
      delegate: fields.has(11)
        ? decodeInscriptionIdField(fields.get(11)) : null,
      unbound: !!unboundReason, unboundReason,
    });
    i = j - 1;
  }
  return { envelopes, malformed };
}
// Returns [{contentType, content:Buffer, fields:Map<int,Buffer>,
// pointer, unbound, ...}] — well-formed envelopes only.
// Malformed envelope-like scripts are reported by the Detailed
// variant (and protected by the indexer), never half-indexed.
export function parseInscriptionEnvelopes(scriptHex) {
  return parseInscriptionEnvelopesDetailed(scriptHex).envelopes;
}

/* ---------------- in-memory block-scan indexer ---------------- */
/* Rune index persistence (KAT_RUNE_INDEX_PATH; 'off' disables):
 * ONE journal file, rewritten atomically (temp file in the same
 * directory + fsync + rename) on every mutation — never appended
 * to blindly. Format: JSONL, one line per height: {height, hash}
 * for every height (cheap), plus the full state on lines inside
 * the retained reorg window (RUNE_REORG_WINDOW tip heights)
 * only. The pre-2027 format appended a full state snapshot per
 * block and load() silently dropped unparseable lines; on the
 * anchor that grew a 22GB journal of stacked full histories and
 * filled the root disk. load() is now strict: any unparseable
 * line, height gap, malformed state, or missing tip state throws
 * RUNE_JOURNAL_CORRUPT, and the indexer answers with a loud clean
 * rescan from genesis (journal reset, never stacked appends).
 * Write failures throw here; the indexer records them in
 * runeIndexer.persistenceError (surfaced in /status) and stops
 * writing rather than corrupting silently. The in-memory model
 * is authoritative after the first load, so append/truncate
 * never re-read the file. */
export function runeJournalPersist(path) {
  if (!path || path === 'off') return null;
  let model = null; // { hashes: [], states: Map<height, state> }
  const emptyModel = () => ({ hashes: [], states: new Map() });
  const corrupt = (detail) =>
    new Error('RUNE_JOURNAL_CORRUPT: ' + detail);
  function serialize() {
    const lines = [];
    for (let h = 0; h < model.hashes.length; h++) {
      const st = model.states.get(h);
      lines.push(st
        ? JSON.stringify({ height: h, hash: model.hashes[h], state: st })
        : JSON.stringify({ height: h, hash: model.hashes[h] }));
    }
    return lines.length ? lines.join('\n') + '\n' : '';
  }
  function writeAtomic() {
    const tmp = path + '.tmp';
    const fd = openSync(tmp, 'w');
    try { writeSync(fd, serialize()); fsyncSync(fd); }
    finally { closeSync(fd); }
    renameSync(tmp, path);
  }
  function view(legacy) {
    return {
      hashes: model.hashes.slice(),
      snapshots: [...model.states.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([height, state]) =>
          ({ height, hash: model.hashes[height], state })),
      legacy: !!legacy,
    };
  }
  return {
    /* -> { hashes, snapshots: [{height, hash, state}], legacy }.
     * Throws RUNE_JOURNAL_CORRUPT on any structural problem;
     * a missing or empty file is a fresh journal, not corruption. */
    load() {
      if (model) return view(false);
      const m = emptyModel();
      if (!existsSync(path)) { model = m; return view(false); }
      const lines = readFileSync(path, 'utf8')
        .split('\n').filter((l) => l.trim() !== '');
      let legacy = false;
      for (let i = 0; i < lines.length; i++) {
        let e;
        try { e = JSON.parse(lines[i]); }
        catch { throw corrupt('line ' + i + ' is not valid JSON'); }
        if (!e || e.height !== i || typeof e.hash !== 'string'
            || !e.hash) {
          throw corrupt('line ' + i + ' height/hash mismatch');
        }
        m.hashes.push(e.hash);
        if (e.state !== undefined) {
          const st = e.state;
          if (!st || typeof st !== 'object' || !st.runes
              || !st.nameToId || !st.outpoints) {
            throw corrupt('line ' + i + ' state malformed');
          }
          // Legacy detection (pre-etcher/events), same predicate
          // the indexer always used, over every state on disk.
          if (!Array.isArray(st.events)
              || Object.values(st.runes).some(
                (r) => !Object.hasOwn(r, 'etcher'))) {
            legacy = true;
          }
          m.states.set(i, st);
        }
      }
      const tip = m.hashes.length - 1;
      if (tip >= 0 && !m.states.has(tip)) {
        throw corrupt('tip state missing at height ' + tip);
      }
      // Retain only the window (older states can exist in files
      // written by the pre-window format; the next rewrite drops
      // them). The model is committed only on a clean parse, so
      // a corrupt file never leaves a half-loaded model behind.
      for (const h of [...m.states.keys()]) {
        if (h <= tip - RUNE_REORG_WINDOW) m.states.delete(h);
      }
      model = m;
      return view(legacy);
    },
    append(entry) {
      if (!model) this.load();
      const h = entry.height;
      if (h > model.hashes.length) {
        throw new Error('RUNE_JOURNAL_APPEND_GAP: height ' + h
          + ' after tip ' + (model.hashes.length - 1));
      }
      // Defensive: an append at or below the tip replaces the
      // fork tail (the indexer truncates first; this keeps the
      // file consistent even if a caller does not).
      model.hashes.length = h;
      model.hashes.push(entry.hash);
      for (const k of [...model.states.keys()]) {
        if (k >= h || k <= h - RUNE_REORG_WINDOW) {
          model.states.delete(k);
        }
      }
      model.states.set(h, entry.state);
      writeAtomic();
    },
    truncate(height) {
      if (!model) this.load();
      model.hashes.length = Math.max(0, height + 1);
      for (const k of [...model.states.keys()]) {
        if (k > height) model.states.delete(k);
      }
      writeAtomic();
    },
    reset() {
      model = emptyModel();
      writeAtomic();
    },
  };
}

export class BlockIndexer {
  constructor(rpc, { maxBlocks = 20000, runeIndexPath = null,
      faucetAddress = null } = {}) {
    this.rpc = rpc;
    this.maxBlocks = maxBlocks;
    // Operator faucet wallet address (KAT_FAUCET_ADDRESS), used
    // ONLY to label activity type 'faucet' when a tx's sender is
    // exactly this address. Unset = never labelled faucet.
    this.faucetAddress = faucetAddress || null;
    this.runeIndexer = new RuneIndexer(
      { persist: runeJournalPersist(runeIndexPath) });
    this._syncInFlight = null; // F-2: syncOnce re-entrancy guard
    this.reset();
  }
  reset() {
    this.height = -1;
    this.hashByHeight = new Map();
    this.blocks = new Map();   // hash -> summary
    this.txs = new Map();      // txid -> {height, blockHash, tx}
    this.utxos = new Map();    // "txid:vout" -> {txid,vout,address,valueSat,height,coinbase}
    this.inscriptions = new Map(); // id -> inscription record (content Buffer|null)
    this.inscriptionLocations = new Map(); // "txid:vout" -> Set of inscription ids
    // Fail-closed candidates (redteam 2026-12-22): unbound
    // inscriptions and unclassified envelope-like scripts keep a
    // candidateLocation whose UTXO stays protected (never plain
    // KAT coin selection) and is tracked through spends, even
    // though owner/location are null / no inscription is claimed.
    this.unclassifiedEnvelopes = new Map(); // id -> {id,txid,height,reason,candidateLocation}
    this.protectedLocations = new Map(); // "txid:vout" -> Set of candidate keys
    // Per-height undo journal for incremental reorg rollback:
    // applying a block records before-images of everything it
    // touches, so rollbackTo(fork) is O(reorg depth), not a
    // genesis rescan (full rescan per shallow reorg was a
    // gateway-liveness DoS lever growing with height).
    this.undoByHeight = new Map();
    // Sequential inscription numbers from 0, assigned in
    // applyBlock in chain order (height, tx order in block,
    // envelope index). Rollback restores the counter, so a fork
    // renumbers from the fork point, never continuing the
    // orphaned fork's counter. Clients must key on id, not #N.
    this.nextInscriptionNumber = 0;
    if (this.runeIndexer) this.runeIndexer.reset();
    this.state = 'empty';      // empty|syncing|synced|too_large|error
    this.chain = null;
    this.bestHash = null;
    this.lastError = null;
    this.updatedAt = null;
  }
  _rebuildLocationMaps() {
    this.inscriptionLocations = new Map();
    this.protectedLocations = new Map();
    const add = (map, loc, key) => {
      if (!loc) return;
      const k = loc.txid + ':' + loc.vout;
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(key);
    };
    for (const insc of this.inscriptions.values()) {
      add(this.inscriptionLocations, insc.location, insc.id);
      add(this.protectedLocations, insc.candidateLocation,
        'insc:' + insc.id);
    }
    for (const rec of this.unclassifiedEnvelopes.values()) {
      add(this.protectedLocations, rec.candidateLocation,
        'unclass:' + rec.id);
    }
  }
  /* Incremental rollback to `height` (inclusive) using the undo
   * journal; rune state rolls back via its snapshots/journal.
   * Returns true, or false after a fail-closed full reset when
   * no undo exists for a height (state injected without
   * applyBlock) — caller then rescans from genesis. */
  rollbackTo(height) {
    const target = Math.max(-1, height);
    if (target >= this.height) return true;
    while (this.height > target) {
      const undo = this.undoByHeight.get(this.height);
      if (!undo) { this.reset(); return false; }
      this._applyUndo(undo);
      this.undoByHeight.delete(this.height);
      this.height -= 1;
    }
    this.bestHash = target >= 0
      ? (this.hashByHeight.get(target) || null) : null;
    if (this.runeIndexer && this.runeIndexer.height > target) {
      if (this.runeIndexer.rollbackTo(target) === false) {
        // Rune rollback target is deeper than the retained
        // window: the rune indexer reset to genesis, so fail
        // closed to a full rescan (same as missing undo above).
        this.reset();
        return false;
      }
    }
    this._rebuildLocationMaps();
    return true;
  }
  _applyUndo(undo) {
    for (const [k, before] of undo.utxosBefore) {
      if (before === null) this.utxos.delete(k);
      else this.utxos.set(k, before);
    }
    for (const [k, before] of undo.txsBefore) {
      if (before === null) this.txs.delete(k);
      else this.txs.set(k, before);
    }
    for (const id of undo.inscriptionsCreated) {
      this.inscriptions.delete(id);
    }
    for (const [id, before] of undo.inscriptionsBefore) {
      const insc = this.inscriptions.get(id);
      if (insc) Object.assign(insc, before);
    }
    for (const id of undo.unclassifiedCreated) {
      this.unclassifiedEnvelopes.delete(id);
    }
    for (const [id, before] of undo.unclassifiedBefore) {
      const rec = this.unclassifiedEnvelopes.get(id);
      if (rec) Object.assign(rec, before);
    }
    for (const [k, before] of undo.blocksBefore) {
      if (before === null) this.blocks.delete(k);
      else this.blocks.set(k, before);
    }
    for (const [k, before] of undo.hashByHeightBefore) {
      if (before === null) this.hashByHeight.delete(k);
      else this.hashByHeight.set(k, before);
    }
    this.nextInscriptionNumber = undo.prevNextInscriptionNumber;
  }
  applyBlock(block) {
    // Shape validation before ANY mutation (fuzz boundary): a
    // malformed block from RPC must fail closed, never splice
    // partial UTXO/inscription state into the index.
    if (!block || typeof block !== 'object'
        || !Number.isInteger(block.height) || block.height < 0
        || typeof block.hash !== 'string' || !block.hash
        || !Array.isArray(block.tx)) {
      throw new Error('BAD_BLOCK');
    }
    for (const tx of block.tx) {
      if (!tx || typeof tx.txid !== 'string' || !tx.txid
          || !Array.isArray(tx.vin) || !Array.isArray(tx.vout)) {
        throw new Error('BAD_BLOCK');
      }
      for (const vin of tx.vin) {
        if (!vin || typeof vin !== 'object') throw new Error('BAD_BLOCK');
      }
      for (const o of tx.vout) {
        if (!o || typeof o !== 'object'
            || typeof o.value !== 'number' || !Number.isFinite(o.value)
            || o.value < 0) throw new Error('BAD_BLOCK');
      }
    }
    const h = block.height;
    // F-2: prevhash continuity. A block that does not extend the
    // indexed tip exactly (height+1, previousblockhash == our tip
    // hash) is refused before any UTXO/tx mutation, so a reorg
    // racing the scan can never splice two forks into one UTXO set.
    // Genesis (h=0) must be applied to an empty indexer.
    if (h === 0) {
      if (this.height !== -1) throw new Error('HEIGHT_MISMATCH');
    } else if (h !== this.height + 1
        || block.previousblockhash !== this.hashByHeight.get(h - 1)) {
      throw new Error('PREVHASH_MISMATCH');
    }
    const undo = {
      utxosBefore: new Map(), txsBefore: new Map(),
      inscriptionsCreated: [], inscriptionsBefore: new Map(),
      unclassifiedCreated: [], unclassifiedBefore: new Map(),
      blocksBefore: new Map(), hashByHeightBefore: new Map(),
      prevNextInscriptionNumber: this.nextInscriptionNumber,
    };
    const touch = (map, store, key) => {
      if (!store.has(key)) store.set(key, map.get(key) ?? null);
    };
    const runeHeightBefore = this.runeIndexer.height;
    // Pre-block rune state clone: restores a rune apply that
    // threw mid-block (state mutated, no snapshot/journal yet)
    // without changing src/rune-indexer.js (desktop-copy parity).
    const runeStateBefore = runeHeightBefore === h - 1
      ? structuredClone(this.runeIndexer.state) : null;
    let runeApplied = false;
    try {
      this._applyBlockInner(block, undo, touch,
        () => { runeApplied = true; });
    } catch (e) {
      // Atomicity: undo every partial mutation of this block,
      // including a rune apply that threw mid-block.
      this._applyUndo(undo);
      if (runeApplied && this.runeIndexer.height === h) {
        // Snapshot + journal entry exist: normal rollback.
        this.runeIndexer.rollbackTo(h - 1);
      } else if (runeStateBefore
          && this.runeIndexer.height === h - 1) {
        this.runeIndexer.state = runeStateBefore;
      }
      this._rebuildLocationMaps();
      if (e && e.message === 'RUNE_HEIGHT_MISMATCH'
          && this.runeIndexer && this.runeIndexer.needsRescan) {
        // The rune indexer hit a fork deeper than its retained
        // window and reset to genesis: fail closed to a full
        // rescan instead of wedging on sequential applies.
        this.reset();
        throw new Error('REORG_DURING_SCAN');
      }
      throw e;
    }
    this.undoByHeight.set(h, undo);
  }
  _applyBlockInner(block, undo, touch, markRuneApplied) {
    const h = block.height;
    // Prevout addresses per tx for etcher/minter derivation
    // (rune-indexer header): from the tx index plus earlier txs
    // in this same block. Address only, no values/keys.
    const blockOutAddr = new Map();
    for (const tx of block.tx) {
      blockOutAddr.set(tx.txid, tx.vout.map((o) => {
        const spk = o.scriptPubKey || {};
        return spk.address || (spk.addresses && spk.addresses[0]) || null;
      }));
    }
    const inputAddresses = {};
    for (const tx of block.tx) {
      inputAddresses[tx.txid] = (tx.vin || []).map((vin) => {
        if (!vin.txid) return null; // coinbase
        const inBlock = blockOutAddr.get(vin.txid);
        if (inBlock) return inBlock[vin.vout] || null;
        const prev = this.txs.get(vin.txid);
        const po = prev && prev.tx.vout[vin.vout];
        if (!po) return null;
        const spk = po.scriptPubKey || {};
        return spk.address || (spk.addresses && spk.addresses[0]) || null;
      });
    }
    if (this.runeIndexer.applyBlock(block, { inputAddresses })
        === 'applied') markRuneApplied();
    for (const tx of block.tx) {
      const outSat = tx.vout.map((o) => Math.round(o.value * 1e8));
      const totalOutSat = outSat.reduce((s, v) => s + v, 0);
      const outAddr = tx.vout.map((o) => {
        const spk = o.scriptPubKey || {};
        return spk.address || (spk.addresses && spk.addresses[0]) || null;
      });
      // Output containing sat offset `pos` in this tx (ord sat
      // accounting): no-address output burns it, past-the-end
      // means the sat was paid to the miner as fee.
      const locate = (pos) => {
        let cum = 0;
        for (let vout = 0; vout < outSat.length; vout++) {
          if (pos < cum + outSat[vout]) {
            return outAddr[vout]
              ? { owner: outAddr[vout], burned: false, lostToFee: false,
                  location: { txid: tx.txid, vout, offset: pos - cum } }
              : { owner: null, location: null, burned: true, lostToFee: false };
          }
          cum += outSat[vout];
        }
        return { owner: null, location: null, burned: false, lostToFee: true };
      };
      const touchInsc = (insc) => {
        if (!undo.inscriptionsBefore.has(insc.id)
            && !undo.inscriptionsCreated.includes(insc.id)) {
          undo.inscriptionsBefore.set(insc.id, {
            owner: insc.owner, location: insc.location,
            candidateLocation: insc.candidateLocation ?? null,
            burned: insc.burned, lostToFee: insc.lostToFee,
            creator: insc.creator,
            // Copy, not reference: place() only appends, so a
            // shallow copy is the exact pre-block lineage and
            // Object.assign on rollback restores it wholesale.
            ownerHistory: Array.isArray(insc.ownerHistory)
              ? insc.ownerHistory.slice() : [],
          });
        }
      };
      const place = (insc, placed) => {
        touchInsc(insc);
        if (insc.location) {
          const k = insc.location.txid + ':' + insc.location.vout;
          const s = this.inscriptionLocations.get(k);
          if (s) { s.delete(insc.id); if (!s.size) this.inscriptionLocations.delete(k); }
        }
        insc.owner = placed.owner; insc.location = placed.location;
        insc.burned = placed.burned; insc.lostToFee = placed.lostToFee;
        // Owner lineage (2026-12-26, buildings-travel rule): one
        // point per ownership CHANGE at the block it happened, so
        // registries can resolve who owned an inscription at any
        // past height (e.g. whether a KATLAS build's author owned
        // the plot when the build was inscribed). Append-only;
        // same-owner moves add nothing. A burn/lost placement
        // records owner:null from that height.
        if (!Array.isArray(insc.ownerHistory)) insc.ownerHistory = [];
        { const hist = insc.ownerHistory;
          const last = hist.length ? hist[hist.length - 1] : null;
          if (!last || last.owner !== placed.owner) {
            hist.push({ height: h, owner: placed.owner });
          } }
        if (placed.location) {
          const k = placed.location.txid + ':' + placed.location.vout;
          if (!this.inscriptionLocations.has(k)) {
            this.inscriptionLocations.set(k, new Set());
          }
          this.inscriptionLocations.get(k).add(insc.id);
        }
      };
      // Move a fail-closed candidate (unbound inscription or
      // unclassified envelope) with its candidate sat.
      const placeCandidate = (rec, key, placed) => {
        if (rec.candidateLocation) {
          const k = rec.candidateLocation.txid + ':'
            + rec.candidateLocation.vout;
          const s = this.protectedLocations.get(k);
          if (s) { s.delete(key); if (!s.size) this.protectedLocations.delete(k); }
        }
        rec.candidateLocation = placed.location;
        if (placed.location) {
          const k = placed.location.txid + ':' + placed.location.vout;
          if (!this.protectedLocations.has(k)) {
            this.protectedLocations.set(k, new Set());
          }
          this.protectedLocations.get(k).add(key);
        }
      };
      let inputOffset = 0;
      const inputInfo = tx.vin.map((vin) => {
        if (!vin.txid) return { valueSat: null, type: null, offset: 0,
          prevKnown: false };
        const prev = this.utxos.get(vin.txid + ':' + vin.vout);
        const info = {
          valueSat: prev ? prev.valueSat : null,
          type: prev ? prev.type : null,
          offset: inputOffset,
          prevKnown: !!prev,
        };
        const sitting = this.inscriptionLocations.get(vin.txid + ':' + vin.vout);
        if (sitting) {
          for (const id of [...sitting]) {
            const insc = this.inscriptions.get(id);
            if (insc && insc.location) {
              place(insc, locate(inputOffset + insc.location.offset));
            }
          }
        }
        const candidates = this.protectedLocations
          .get(vin.txid + ':' + vin.vout);
        if (candidates) {
          for (const key of [...candidates]) {
            const isInsc = key.startsWith('insc:');
            const rec = isInsc
              ? this.inscriptions.get(key.slice(5))
              : this.unclassifiedEnvelopes.get(key.slice(8));
            if (!rec || !rec.candidateLocation) continue;
            if (isInsc) touchInsc(rec);
            else if (!undo.unclassifiedBefore.has(rec.id)
                && !undo.unclassifiedCreated.includes(rec.id)) {
              undo.unclassifiedBefore.set(rec.id,
                { candidateLocation: rec.candidateLocation });
            }
            placeCandidate(rec, key,
              locate(inputOffset + rec.candidateLocation.offset));
          }
        }
        touch(this.utxos, undo.utxosBefore, vin.txid + ':' + vin.vout);
        this.utxos.delete(vin.txid + ':' + vin.vout);
        if (prev) inputOffset += prev.valueSat;
        return info;
      });
      tx.vout.forEach((out, vout) => {
        const spk = out.scriptPubKey || {};
        const address = spk.address || (spk.addresses && spk.addresses[0]);
        if (!address) return; // OP_RETURN etc: not spendable to an address
        touch(this.utxos, undo.utxosBefore, tx.txid + ':' + vout);
        this.utxos.set(tx.txid + ':' + vout, {
          txid: tx.txid, vout, address, type: spk.type || null,
          valueSat: Math.round(out.value * 1e8),
          height: h, coinbase: !!(tx.vin[0] && tx.vin[0].coinbase),
        });
      });
      // New inscriptions: ord envelopes in taproot script-path
      // witnesses. Witness is [..., script, controlBlock]; an
      // annex (last item starts 0x50) shifts the script by one.
      let inscIndex = 0, unclassIndex = 0;
      tx.vin.forEach((vin, vinIdx) => {
        const wit = vin.txinwitness;
        if (!Array.isArray(wit) || wit.length < 2) return;
        const prevType = inputInfo[vinIdx].type;
        // Known non-taproot prevout: ord-definitively not an
        // inscription. Unknown prevout: cannot classify, so an
        // envelope-like witness fails closed below instead of
        // being dropped (its output stays protected).
        if (prevType && prevType !== 'witness_v1_taproot') return;
        let scriptHex = wit[wit.length - 2];
        if (wit.length >= 3 && typeof wit[wit.length - 1] === 'string'
            && wit[wit.length - 1].startsWith('50')) {
          scriptHex = wit[wit.length - 3];
        }
        const { envelopes, malformed } =
          parseInscriptionEnvelopesDetailed(scriptHex);
        const addUnclassified = (reason) => {
          const rec = {
            id: tx.txid + 'u' + (unclassIndex++),
            txid: tx.txid, height: h, reason,
            candidateLocation: null,
          };
          this.unclassifiedEnvelopes.set(rec.id, rec);
          undo.unclassifiedCreated.push(rec.id);
          placeCandidate(rec, 'unclass:' + rec.id,
            locate(inputInfo[vinIdx].offset));
        };
        if (!inputInfo[vinIdx].prevKnown) {
          for (const env of envelopes) {
            void env; addUnclassified('UNKNOWN_PREVOUT');
          }
          for (const m of malformed) addUnclassified(m.reason);
          return;
        }
        for (const m of malformed) addUnclassified(m.reason);
        for (const env of envelopes) {
          const index = inscIndex++;
          const id = tx.txid + 'i' + index;
          const number = this.nextInscriptionNumber++;
          const oversized = env.content.length > INSCRIPTION_CONTENT_CAP;
          // Pointer (tag 2): output-space sat offset when below
          // total output value; at/past it, ord ignores it.
          let pos = inputInfo[vinIdx].offset;
          let pointerApplied = false, pointerIgnored = false;
          if (env.pointer !== null && env.pointer !== undefined) {
            if (env.pointer < BigInt(totalOutSat)) {
              pos = Number(env.pointer); pointerApplied = true;
            } else pointerIgnored = true;
          }
          let unboundReason = env.unboundReason || null;
          if (inputInfo[vinIdx].valueSat === 0) {
            unboundReason = unboundReason || 'ZERO_VALUE_INPUT';
          }
          const insc = {
            id, number, inscriptionNumber: number,
            txid: tx.txid, index, height: h, blockHash: block.hash,
            contentType: env.contentType, size: env.content.length,
            sha256: createHash('sha256').update(env.content).digest('hex'),
            content: oversized ? null : env.content,
            contentOversized: oversized,
            owner: null, ownerHistory: [], location: null,
            candidateLocation: null,
            burned: false, lostToFee: false,
            creator: null,
            pointer: env.pointer === null || env.pointer === undefined
              ? null : env.pointer.toString(),
            pointerApplied, pointerIgnored,
            unbound: !!unboundReason, unboundReason,
            parents: env.parents || [], delegate: env.delegate ?? null,
            metaprotocol: env.metaprotocol ?? null,
            metadata: env.metadata ?? null,
          };
          this.inscriptions.set(id, insc);
          undo.inscriptionsCreated.push(id);
          if (insc.unbound) {
            // Indexed, owner null (ord unbound), candidate
            // output protected fail-closed.
            const placed = locate(pos);
            placeCandidate(insc, 'insc:' + id, placed);
            insc.creator = placed.owner;
          } else {
            place(insc, locate(pos));
            // Creator = initial owner (reveal destination); owner
            // moves with later transfers, creator does not. Used
            // to label the reveal tx 'inscribe' in activity.
            insc.creator = insc.owner;
          }
        }
      });
      touch(this.txs, undo.txsBefore, tx.txid);
      this.txs.set(tx.txid, { height: h, blockHash: block.hash, tx });
    }
    touch(this.hashByHeight, undo.hashByHeightBefore, h);
    this.hashByHeight.set(h, block.hash);
    touch(this.blocks, undo.blocksBefore, block.hash);
    this.blocks.set(block.hash, {
      height: h, hash: block.hash, previousblockhash: block.previousblockhash || null,
      time: block.time, mediantime: block.mediantime || null,
      nTx: block.tx.length,
      txids: block.tx.map((t) => t.txid), size: block.size || null,
      weight: block.weight || null,
      difficulty: typeof block.difficulty === 'number' ? block.difficulty : null,
      nonce: typeof block.nonce === 'number' ? block.nonce : null,
      version: typeof block.version === 'number' ? block.version : null,
      merkleroot: block.merkleroot || null,
      chainwork: block.chainwork || null,
      bits: block.bits || null,
    });
    this.height = h;
    this.bestHash = block.hash;
  }
  // F-2: in-flight guard. The 2s poll can fire during a long scan;
  // overlapping syncs double-applied blocks and raced height/reset.
  // Concurrent callers share the one in-flight sync instead.
  syncOnce() {
    if (this._syncInFlight) return this._syncInFlight;
    this._syncInFlight = this._syncOnceInner()
      .finally(() => { this._syncInFlight = null; });
    return this._syncInFlight;
  }
  async _syncOnceInner() {
    // Bounded retries: a reorg racing the scan re-runs fork
    // detection + incremental rollback in the same poll instead
    // of serving an orphan tip as synced; persistent churn
    // surfaces as error/REORG_DURING_SCAN (data routes 502).
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const info = await this.rpc('getblockchaininfo');
        this.chain = info.chain;
        const tip = info.blocks;
        if (!Number.isInteger(tip) || tip < 0) {
          throw new Error('RPC_UNAVAILABLE');
        }
        if (tip + 1 > this.maxBlocks) {
          this.state = 'too_large';
          this.lastError = 'SCAN_CAP_EXCEEDED';
          return this.state;
        }
        // Fork detection: largest height <= min(height,tip) whose
        // canonical hash still matches ours. Fast path one probe;
        // on mismatch binary-search the fork point (match is
        // monotone below the fork), then roll back incrementally
        // to it — shrink and reorg both, O(depth) undo + O(log n)
        // hash probes, never a genesis rescan per shallow reorg.
        if (this.height >= 0) {
          const probe = Math.min(this.height, tip);
          const canonical = await this.rpc('getblockhash', [probe]);
          if (canonical !== this.hashByHeight.get(probe)) {
            let lo = -1, hi = probe; // lo matches, hi mismatches
            while (hi - lo > 1) {
              const mid = (lo + hi) >> 1;
              const hash = await this.rpc('getblockhash', [mid]);
              if (hash === this.hashByHeight.get(mid)) lo = mid;
              else hi = mid;
            }
            this.rollbackTo(lo);
          } else if (tip < this.height) {
            this.rollbackTo(tip); // pure shrink to an ancestor
          }
        }
        this.state = 'syncing';
        while (this.height < tip) {
          const next = this.height + 1;
          const hash = await this.rpc('getblockhash', [next]);
          const block = await this.rpc('getblock', [hash, 2]);
          if (!block || block.height !== next
              || block.hash !== hash) {
            throw new Error('REORG_DURING_SCAN');
          }
          this.applyBlock(block);
        }
        if (this.runeIndexer.height > this.height) {
          if (this.runeIndexer.rollbackTo(this.height) === false) {
            // Deep rune reset: rescan from genesis next attempt.
            this.reset();
            throw new Error('REORG_DURING_SCAN');
          }
        }
        // Re-probe before declaring synced: a reorg between the
        // first getblockchaininfo and scan end must not leave an
        // orphan tip served as synced for a poll interval.
        const info2 = await this.rpc('getblockchaininfo');
        const canonicalTip = await this.rpc('getblockhash', [tip]);
        if (info2.blocks !== tip || canonicalTip !== this.bestHash) {
          this.lastError = 'REORG_DURING_SCAN';
          continue;
        }
        this.state = 'synced';
        this.lastError = null;
        this.updatedAt = new Date().toISOString();
        return this.state;
      } catch (e) {
        const msg = e && e.message;
        const reorg = msg === 'PREVHASH_MISMATCH'
          || msg === 'HEIGHT_MISMATCH' || msg === 'REORG_DURING_SCAN'
          || msg === 'RUNE_HEIGHT_MISMATCH';
        if (reorg && attempt < 2) {
          this.lastError = 'REORG_DURING_SCAN';
          continue;
        }
        this.state = this.height >= 0 ? 'error' : 'empty';
        this.lastError = reorg ? 'REORG_DURING_SCAN'
          : msg === 'BAD_BLOCK' ? 'BAD_BLOCK' : 'RPC_UNAVAILABLE';
        return this.state;
      }
    }
    this.state = this.height >= 0 ? 'error' : 'empty';
    this.lastError = 'REORG_DURING_SCAN';
    return this.state;
  }
  addressView(address, page = {}) {
    const mine = [...this.utxos.values()]
      .filter((u) => u.address === address)
      .sort(utxoKeyCmp);
    const balanceSat = mine.reduce((s, u) => s + u.valueSat, 0);
    const insc = this.addressInscriptions(address);
    const runes = this.addressRunes(address);
    // Protected UTXOs carry an inscription or rune balance and
    // must NEVER be selected as plain KAT by Send/FORGE coin
    // selection. Mark them here, at the indexer, so every wallet
    // (portal/extension/desktop/Android) sees the same truth.
    const runeOutpoints = new Set((runes.runeOutpoints || [])
      .map((o) => o.txid + ':' + o.vout));
    const isProtected = (u) => {
      const k = u.txid + ':' + u.vout;
      return runeOutpoints.has(k)
        || (this.inscriptionLocations
          && this.inscriptionLocations.has(k))
        // Fail-closed candidates: unbound inscriptions and
        // unclassified envelope-like scripts protect their
        // candidate UTXO exactly like a bound inscription.
        || (this.protectedLocations
          && this.protectedLocations.has(k));
    };
    const unclassified = [...(this.unclassifiedEnvelopes
      ? this.unclassifiedEnvelopes.values() : [])]
      .filter((rec) => rec.candidateLocation
        && this.utxos.get(rec.candidateLocation.txid + ':'
          + rec.candidateLocation.vout)?.address === address)
      .map((rec) => ({ id: rec.id, txid: rec.txid,
        height: rec.height, reason: rec.reason,
        candidateLocation: rec.candidateLocation }));
    const isSpendable = (u) => !isProtected(u)
      && (!u.coinbase || (this.height - u.height) >= COINBASE_MATURITY);
    const spendableSat = mine.filter(isSpendable)
      .reduce((s, u) => s + u.valueSat, 0);
    return {
      address,
      found: mine.length > 0 || (runes.etchedRunes || []).length > 0,
      runeBalances: runes.runeBalances,
      runeOutpoints: runes.runeOutpoints,
      etchedRunes: runes.etchedRunes || [],
      inscriptionCount: insc.inscriptionCount,
      inscriptions: insc.inscriptions,
      unclassifiedEnvelopeCount: unclassified.length,
      unclassifiedEnvelopes: unclassified,
      balanceSat, balanceKat: balanceSat / 1e8,
      spendableSat, utxoCount: mine.length,
      protectedUtxoCount: mine.filter(isProtected).length,
      // Keyset pagination (2026-12-23): default page = first
      // 100 exactly as before (backward compatible); pass
      // ?utxo_cursor=<utxosNextCursor>&utxo_limit=<1..500> to
      // drain the full set. utxosTruncated keeps its old meaning
      // (more remain after this page) so existing wallets that
      // fail closed on truncation keep working.
      ...(() => {
        const limit = Math.min(UTXO_PAGE_MAX, Math.max(1,
          Number.isInteger(page.limit) ? page.limit : UTXO_LIST_CAP));
        const after = page.cursor
          ? mine.filter((u) => utxoKeyCmp(u, page.cursor) > 0)
          : mine;
        const slice = after.slice(0, limit);
        const hasMore = after.length > slice.length;
        return {
          utxos: slice.map((u) => ({
            txid: u.txid, vout: u.vout, valueSat: u.valueSat,
            height: u.height, coinbase: u.coinbase,
            confirmations: this.height - u.height + 1,
            protected: isProtected(u),
            spendable: isSpendable(u),
          })),
          utxosReturned: slice.length,
          utxosHasMore: hasMore,
          utxosNextCursor: hasMore && slice.length
            ? encodeUtxoCursor(slice[slice.length - 1]) : null,
          utxosTruncated: hasMore,
        };
      })(),
      activity: this.addressActivity(address),
    };
  }
  // Confirmed activity for the wallet portfolio: net delta per
  // tx touching the address, newest first, capped. Derived only
  // from indexed blocks — mempool txs are not invented here.
  // Each entry is typed, honestly derived:
  //  coinbase  coinbase tx paying this address
  //  etch      rune indexer recorded a successful etching by
  //            this address in this tx (incl. premine-0)
  //  mint      successful rune mint by this address (over-cap /
  //            closed-window mint attempts are NOT labelled mint)
  //  inscribe  inscription reveal tx whose initial owner
  //            (creator) is this address
  //  burn      rune balance carried in by this address burned
  //            (cenotaph / OP_RETURN pointer), no transfer out
  //  faucet    sender is the configured KAT_FAUCET_ADDRESS
  //            (operator-set; unset = never used)
  //  transfer  everything else touching the address, incl.
  //            rune transfers (runeEvents carries the detail)
  // A bare 10 KAT receive with no sends is only flagged
  // possibleFaucetClaim:true — the sender is not verified as
  // the faucet, so type stays 'transfer'. Priority when a tx
  // does several things: coinbase > etch > mint > inscribe >
  // burn > faucet > transfer; runeEvents[] / inscriptionId
  // still carry every sub-action. Entries also include txs
  // where this address etched/minted/inscribed even if its
  // net KAT delta is zero.
  addressActivity(address, cap = 50) {
    const out = [];
    const runeEventsByTx = new Map();
    for (const ev of this.runeIndexer.events()) {
      if (!runeEventsByTx.has(ev.txid)) runeEventsByTx.set(ev.txid, []);
      runeEventsByTx.get(ev.txid).push(ev);
    }
    const inscByTx = new Map();
    for (const insc of this.inscriptions.values()) {
      if (!inscByTx.has(insc.txid)) inscByTx.set(insc.txid, []);
      inscByTx.get(insc.txid).push(insc);
    }
    const entries = [...this.txs.values()]
      .sort((a, b) => b.height - a.height);
    for (const { height, tx } of entries) {
      let received = 0, sent = 0;
      const senders = new Set();
      for (const o of tx.vout) {
        const spk = o.scriptPubKey || {};
        const a = spk.address || (spk.addresses && spk.addresses[0]);
        if (a === address) received += Math.round(o.value * 1e8);
      }
      for (const vin of tx.vin) {
        if (!vin.txid) continue;
        const prev = this.txs.get(vin.txid);
        const po = prev && prev.tx.vout[vin.vout];
        if (!po) continue;
        const spk = po.scriptPubKey || {};
        const a = spk.address || (spk.addresses && spk.addresses[0]);
        if (a) senders.add(a);
        if (a === address) sent += Math.round(po.value * 1e8);
      }
      const coinbase = !!(tx.vin[0] && tx.vin[0].coinbase);
      const txRuneEvents = runeEventsByTx.get(tx.txid) || [];
      const myRuneEvents = txRuneEvents.filter(
        (ev) => ev.address === address);
      const myInscriptions = (inscByTx.get(tx.txid) || [])
        .filter((i) => i.creator === address);
      const touched = received > 0 || sent > 0
        || myRuneEvents.length > 0 || myInscriptions.length > 0;
      if (!touched) continue;
      const has = (t) => myRuneEvents.some((ev) => ev.type === t);
      const fromFaucet = !!this.faucetAddress
        && senders.has(this.faucetAddress) && received > 0;
      let type = 'transfer';
      if (coinbase) type = 'coinbase';
      else if (has('etch')) type = 'etch';
      else if (has('mint')) type = 'mint';
      else if (myInscriptions.length) type = 'inscribe';
      else if (has('burn') && !has('transfer')) type = 'burn';
      else if (fromFaucet) type = 'faucet';
      const primary = myRuneEvents.find((ev) => ev.type === type)
        || myRuneEvents[0] || null;
      const possibleFaucetClaim = !coinbase && !fromFaucet
        && received === 1000000000 && sent === 0;
      const label = {
        coinbase: 'Coinbase (mined)',
        etch: 'Etched ' + (primary?.spacedName || 'rune'),
        mint: 'Minted ' + (primary?.spacedName || 'rune'),
        inscribe: 'Inscribed ' + (myInscriptions[0]?.id || ''),
        burn: 'Burned ' + (primary?.spacedName || 'rune'),
        faucet: 'Faucet claim',
        transfer: possibleFaucetClaim
          ? 'Received 10 KAT (possible faucet claim — sender not verified)'
          : (received && sent ? 'Transfer'
            : received ? 'Received' : 'Sent'),
      }[type];
      out.push({ txid: tx.txid, height,
        confirmations: this.height - height + 1,
        type, label,
        receivedSat: received, sentSat: sent,
        deltaSat: received - sent, coinbase,
        ...(primary ? { runeId: primary.runeId,
          runeName: primary.runeName, spacedName: primary.spacedName,
          runeAmount: primary.amount } : {}),
        ...(myRuneEvents.length ? { runeEvents: myRuneEvents } : {}),
        ...(myInscriptions.length
          ? { inscriptionId: myInscriptions[0].id,
              inscriptionIds: myInscriptions.map((i) => i.id),
              inscriptionNumber: myInscriptions[0].number ?? null,
              inscriptionNumbers: myInscriptions
                .map((i) => i.number ?? null) } : {}),
        ...(possibleFaucetClaim ? { possibleFaucetClaim: true } : {}),
      });
      if (out.length >= cap) break;
    }
    return out;
  }
  /* ---- rune logo linking (see header) ---- */
  _logoDeclaration(insc) {
    // Parsed {kind:"rune-logo",...} from JSON body or tag-5
    // metadata JSON; cached by id+sha (content is immutable).
    if (!this._logoDeclCache) this._logoDeclCache = new Map();
    const key = insc.id + ':' + (insc.sha256 || '');
    if (this._logoDeclCache.has(key)) return this._logoDeclCache.get(key);
    let decl = null;
    const tryParse = (buf) => {
      if (!buf || buf.length > 65536) return null;
      try {
        const j = JSON.parse(buf.toString('utf8'));
        return j && j.kind === 'rune-logo' && typeof j.rune === 'string'
          ? j : null;
      } catch { return null; }
    };
    if (contentTypeBase(insc.contentType) === 'application/json') {
      decl = tryParse(insc.content);
    }
    if (!decl) decl = tryParse(insc.metadata);
    this._logoDeclCache.set(key, decl);
    return decl;
  }
  _logoView(insc, mode, extra = {}) {
    return {
      inscriptionId: insc.id, mode,
      contentType: insc.contentType ?? null,
      size: insc.size ?? null, sha256: insc.sha256 ?? null,
      contentUrl: '/content/' + insc.id,
      previewUrl: '/preview/' + insc.id,
      recursiveUrl: '/r/inscription/' + insc.id,
      ...extra,
    };
  }
  /* Map runeId -> logo view. Etch-tx inscription wins first;
   * otherwise latest etcher-created declaration wins (etcher can
   * update their logo; third parties cannot hijack it). */
  runeLogoMap() {
    const runes = this.runeIndexer.listRunes();
    const byKey = new Map();
    for (const r of runes) {
      byKey.set(r.id, r); byKey.set(r.name, r);
      byKey.set(r.spacedName, r);
    }
    const inscs = [...this.inscriptions.values()]
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
    const logos = new Map();
    for (const r of runes) {
      const inEtch = inscs.find((i) => i.txid === r.etchingTxid
        && !i.unbound);
      if (inEtch) logos.set(r.id, this._logoView(inEtch, 'etch-tx'));
    }
    for (const insc of inscs) {
      if (insc.unbound) continue;
      const decl = this._logoDeclaration(insc);
      if (!decl) continue;
      const rune = byKey.get(decl.rune)
        || byKey.get(decl.rune.replace(/•/g, '').toUpperCase());
      if (!rune || !rune.etcher || insc.creator !== rune.etcher) continue;
      const targetId = decl.inscriptionId || decl.logoInscriptionId;
      if (typeof targetId === 'string' && isInscriptionId(targetId)) {
        const target = this.inscriptions.get(targetId);
        if (target && !target.unbound
            && (target.creator === rune.etcher
              || target.owner === rune.etcher)) {
          logos.set(rune.id, this._logoView(target, 'file',
            { declarationInscriptionId: insc.id }));
        }
        continue;
      }
      if (typeof decl.logoText === 'string') {
        logos.set(rune.id, this._logoView(insc, 'text',
          { logoText: decl.logoText.slice(0, 65536) }));
      } else if (insc.metadata && decl === this._logoDeclaration(insc)
          && contentTypeBase(insc.contentType) !== 'application/json') {
        // File inscription carrying the declaration in tag-5 metadata.
        logos.set(rune.id, this._logoView(insc, 'file'));
      }
    }
    return logos;
  }
  runeViewWithLogo(rune, logos = null) {
    if (!rune) return null;
    const logo = (logos || this.runeLogoMap()).get(rune.id) || null;
    return { ...rune, logo,
      logoInscriptionId: logo ? logo.inscriptionId : null };
  }
  listRunes() {
    const logos = this.runeLogoMap();
    return this.runeIndexer.listRunes()
      .map((r) => this.runeViewWithLogo(r, logos));
  }
  getRune(idOrName) {
    return this.runeViewWithLogo(this.runeIndexer.getRune(idOrName));
  }
  /* Rune balances + send-ready outpoints: every outpoint carries
   * its KAT value/height/confirmations and protected:true so a
   * wallet can build a rune send (edict + pointer) without a
   * second lookup, and never selects it as plain KAT. Balances
   * carry logo + etching/mintable metadata for display/send UI. */
  addressRunes(address) {
    const base = this.runeIndexer.addressRunes(address);
    const logos = this.runeLogoMap();
    const runeById = new Map(this.runeIndexer.listRunes()
      .map((r) => [r.id, r]));
    const enrichBal = (b) => {
      const r = runeById.get(b.id);
      const logo = logos.get(b.id) || null;
      return { ...b, number: r ? r.number : null,
        etchingTxid: r ? r.etchingTxid : null,
        etchHeight: r ? r.height : null,
        mintable: r && r.terms ? r.terms.mintable : false,
        logo, logoInscriptionId: logo ? logo.inscriptionId : null };
    };
    return {
      address,
      runeBalances: base.runeBalances.map(enrichBal),
      runeOutpoints: base.runeOutpoints.map((o) => {
        const u = this.utxos.get(o.txid + ':' + o.vout);
        return { ...o, address,
          valueSat: u ? u.valueSat : null,
          height: u ? u.height : null,
          confirmations: u ? this.height - u.height + 1 : null,
          coinbase: u ? !!u.coinbase : null,
          protected: true, spendableAsPlainKat: false,
          balances: o.balances.map((b) => {
            const r = runeById.get(b.id);
            const logo = logos.get(b.id) || null;
            return { ...b, name: r ? r.name : null,
              spacedName: r ? r.spacedName : null,
              symbol: r ? r.symbol : null,
              divisibility: r ? r.divisibility : 0,
              logoInscriptionId: logo ? logo.inscriptionId : null };
          }) };
      }),
      etchedRunes: (base.etchedRunes || [])
        .map((r) => this.runeViewWithLogo(r, logos)),
    };
  }
  inscriptionView(insc, { withContent = false } = {}) {
    return {
      id: insc.id,
      number: insc.number ?? insc.inscriptionNumber ?? null,
      inscriptionNumber: insc.inscriptionNumber ?? insc.number ?? null,
      txid: insc.txid, index: insc.index,
      contentType: insc.contentType, size: insc.size,
      sha256: insc.sha256, height: insc.height,
      blockHash: insc.blockHash,
      confirmations: this.height - insc.height + 1,
      owner: insc.owner, creator: insc.creator ?? null,
      ownerHistory: Array.isArray(insc.ownerHistory)
        ? insc.ownerHistory : [],
      location: insc.location,
      burned: insc.burned, lostToFee: insc.lostToFee,
      pointer: insc.pointer ?? null,
      pointerApplied: !!insc.pointerApplied,
      pointerIgnored: !!insc.pointerIgnored,
      unbound: !!insc.unbound,
      unboundReason: insc.unboundReason ?? null,
      candidateLocation: insc.candidateLocation ?? null,
      parents: insc.parents || [], delegate: insc.delegate ?? null,
      // Parent/delegate are surfaced, not authorization-checked.
      parentDelegateValidated: false,
      metaprotocol: insc.metaprotocol ?? null,
      metadataBase64: insc.metadata
        ? insc.metadata.toString('base64') : null,
      contentOversized: insc.contentOversized,
      contentUrl: '/content/' + insc.id,
      previewUrl: '/preview/' + insc.id,
      recursiveUrl: '/r/inscription/' + insc.id,
      ...(withContent && insc.content
        ? { contentBase64: insc.content.toString('base64') } : {}),
    };
  }
  allInscriptions(cap = UTXO_LIST_CAP) {
    // Latest first = highest inscription number first (number
    // already encodes height/tx/envelope order). Height/index
    // fallback only for records injected without a number.
    const all = [...this.inscriptions.values()]
      .sort((a, b) => ((b.number ?? -1) - (a.number ?? -1))
        || b.height - a.height
        || (b.index || 0) - (a.index || 0)
        || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    return {
      inscriptionCount: all.length,
      inscriptions: all.slice(0, cap)
        .map((i) => this.inscriptionView(i)),
      inscriptionsTruncated: all.length > cap,
    };
  }
  addressInscriptions(address) {
    const mine = [...this.inscriptions.values()]
      .filter((i) => i.owner === address)
      .sort((a, b) => ((a.number ?? Number.MAX_SAFE_INTEGER)
          - (b.number ?? Number.MAX_SAFE_INTEGER))
        || a.height - b.height || (a.id < b.id ? -1 : 1));
    return {
      address, inscriptionCount: mine.length,
      inscriptions: mine.slice(0, UTXO_LIST_CAP)
        .map((i) => this.inscriptionView(i)),
      inscriptionsTruncated: mine.length > UTXO_LIST_CAP,
    };
  }
  /* ---- .kat domains (src/kat-domains.js) ----
   * Derived on read from confirmed inscriptions only (mempool
   * claims claim nothing); parse results memoized by id+sha,
   * ownership always read live so transfers move the domain. */
  katDomainRegistry() {
    if (!this._katDomainClaimCache) this._katDomainClaimCache = new Map();
    if (this._katDomainClaimCache.size > 10000) {
      this._katDomainClaimCache.clear();
    }
    return buildKatDomainRegistry(this.inscriptions.values(),
      { cache: this._katDomainClaimCache });
  }
  listKatDomains(cap, namespace) {
    return listKatDomainViews(this.katDomainRegistry(), cap,
      { indexerHeight: this.height, namespace });
  }
  resolveKatDomain(name) {
    return resolveKatDomainView(this.katDomainRegistry(), name,
      { indexerHeight: this.height, withDuplicates: true,
        withSiteData: true });
  }
  addressKatDomains(address) {
    return addressKatDomainViews(this.katDomainRegistry(), address,
      undefined, { indexerHeight: this.height });
  }
  /* ---- KATLAS (src/katlas.js) ----
   * Derived on read under the VALIDATED model (2026-12-26):
   * a claim counts only when confirmed, correctly enveloped,
   * and for a plot unlocked at the claim's block height;
   * unconfirmed claims surface as pending, never claimed.
   * Same pattern as domains: parse memoized by id+sha,
   * ownership read live so claim-inscription transfers move
   * the plot. The portal's local index mirrors this exactly. */
  katlasRegistry() {
    if (!this._katlasClaimCache) this._katlasClaimCache = new Map();
    if (this._katlasClaimCache.size > 10000) {
      this._katlasClaimCache.clear();
    }
    return buildKatlasRegistry(this.inscriptions.values(),
      { cache: this._katlasClaimCache });
  }
  katlasStatus() {
    return katlasStatusView(this.katlasRegistry(),
      { indexerHeight: this.height,
        coverage: { scanned: this.inscriptions.size,
          total: this.inscriptions.size,
          throughHeight: this.height } });
  }
  katlasPlot(n) {
    return katlasPlotView(this.katlasRegistry(), n,
      { indexerHeight: this.height });
  }
  katlasDistrict(dx, dy) {
    return katlasDistrictView(this.katlasRegistry(), dx, dy,
      { indexerHeight: this.height });
  }
  katlasBuild(n) {
    return katlasBuildData(this.katlasRegistry(), n);
  }
  katlasMap(rect) {
    return katlasMapView(this.katlasRegistry(), rect,
      { indexerHeight: this.height });
  }
  katlasOwner(address) {
    return katlasOwnerPlots(this.katlasRegistry(), address,
      { indexerHeight: this.height });
  }
  /* ---- KATLAS VISITING providers (src/katlas-presence.js) ----
   * Live, fail-closed reads over the same registries: current
   * owner of a canonical character claim / plot claim, read
   * from the inscription's live UTXO state (burned / lost /
   * unbound = no owner, exactly like the plot registry). */
  katlasCharacters() {
    if (!this._katlasCharCache) this._katlasCharCache = new Map();
    if (this._katlasCharCache.size > 10000) {
      this._katlasCharCache.clear();
    }
    return buildKatlasCharacterRegistry(this.inscriptions.values(),
      { cache: this._katlasCharCache });
  }
  katlasCharacterById(id) {
    for (const entry of this.katlasCharacters().values()) {
      const insc = entry.canonical.inscription;
      if (insc.id !== id) continue;
      if (insc.unbound || insc.burned || insc.lostToFee) return null;
      if (!insc.owner) return null;
      return { owner: insc.owner,
        name: characterDisplayName(entry.name), spec: entry.spec };
    }
    return null;
  }
  /* The citizen a wallet currently owns, if any — same
   * fail-closed registry read as katlasCharacterById. Gates
   * ghost joins (a citizen owner never walks as a ghost). */
  katlasCharacterByOwner(address) {
    if (!address) return null;
    for (const entry of this.katlasCharacters().values()) {
      const insc = entry.canonical.inscription;
      if (insc.unbound || insc.burned || insc.lostToFee) continue;
      if (!insc.owner || insc.owner !== address) continue;
      return { id: insc.id, owner: insc.owner,
        name: characterDisplayName(entry.name), spec: entry.spec };
    }
    return null;
  }
  katlasPlotOwner(n) {
    const entry = this.katlasRegistry().get(n);
    if (!entry) return null;
    const insc = entry.canonical.inscription;
    if (insc.unbound || insc.burned || insc.lostToFee) return null;
    return insc.owner ?? null;
  }
  katlasFirstPlotOf(address) {
    const view = katlasOwnerPlots(this.katlasRegistry(), address,
      { indexerHeight: this.height });
    return view.plots.length ? view.plots[0].plot : null;
  }
  /* ---- Bitcoin-style explorer views (2026-12-18) ----
   * Derived only from indexed blocks: input values/addresses
   * from prevouts in the tx index, fee = inputs - outputs
   * (null for coinbase or when a prevout is unknown — never
   * invented). */
  prevOut(txid, vout) {
    const prev = this.txs.get(txid);
    const o = prev && prev.tx.vout[vout];
    if (!o) return null;
    const spk = o.scriptPubKey || {};
    return {
      address: spk.address || (spk.addresses && spk.addresses[0]) || null,
      type: spk.type || null,
      valueSat: Math.round(o.value * 1e8),
    };
  }
  txView(txid) {
    const hit = this.txs.get(txid);
    if (!hit) return null;
    const tx = hit.tx;
    const coinbase = !!(tx.vin[0] && tx.vin[0].coinbase);
    let totalInSat = coinbase ? null : 0;
    const vin = tx.vin.map((v) => {
      if (v.coinbase) return { coinbase: true };
      const prev = this.prevOut(v.txid, v.vout);
      if (prev) totalInSat += prev.valueSat;
      else totalInSat = null;
      return {
        txid: v.txid, vout: v.vout,
        address: prev ? prev.address : null,
        type: prev ? prev.type : null,
        valueSat: prev ? prev.valueSat : null,
        sequence: typeof v.sequence === 'number' ? v.sequence : null,
      };
    });
    const vout = tx.vout.map((o, i) => {
      const spk = o.scriptPubKey || {};
      return {
        n: i, valueSat: Math.round(o.value * 1e8),
        address: spk.address || (spk.addresses && spk.addresses[0]) || null,
        type: spk.type || null,
        spent: !this.utxos.has(txid + ':' + i)
          && !!(spk.address || (spk.addresses && spk.addresses[0])),
      };
    });
    const totalOutSat = vout.reduce((s, o) => s + o.valueSat, 0);
    const feeSat = !coinbase && totalInSat !== null
      ? totalInSat - totalOutSat : null;
    const vsize = typeof tx.vsize === 'number' ? tx.vsize : null;
    const summary = this.blocks.get(hit.blockHash);
    return {
      txid, height: hit.height, blockHash: hit.blockHash,
      blockTime: summary ? summary.time : null,
      confirmations: this.height - hit.height + 1,
      inMempool: false, coinbase,
      size: typeof tx.size === 'number' ? tx.size : null,
      vsize, weight: typeof tx.weight === 'number' ? tx.weight : null,
      version: typeof tx.version === 'number' ? tx.version : null,
      locktime: typeof tx.locktime === 'number' ? tx.locktime : null,
      totalInSat, totalOutSat, feeSat,
      feeRateSatPerVb: feeSat !== null && vsize
        ? Math.round(feeSat / vsize * 100) / 100 : null,
      vin, vout,
    };
  }
  txSummary(txid) {
    const v = this.txView(txid);
    if (!v) return null;
    return {
      txid: v.txid, height: v.height, blockHash: v.blockHash,
      blockTime: v.blockTime, confirmations: v.confirmations,
      coinbase: v.coinbase, vsize: v.vsize,
      totalOutSat: v.totalOutSat, feeSat: v.feeSat,
      feeRateSatPerVb: v.feeRateSatPerVb,
      inputCount: v.vin.length, outputCount: v.vout.length,
    };
  }
  blockView(hash) {
    const s = this.blocks.get(hash);
    if (!s) return null;
    const txs = s.txids.map((id) => this.txSummary(id)).filter(Boolean);
    const totalFeesSat = txs.reduce(
      (n, t) => n + (t.feeSat || 0), 0);
    const coinbaseTx = txs.find((t) => t.coinbase) || null;
    const nextHash = this.hashByHeight.get(s.height + 1) || null;
    return {
      ...s,
      confirmations: this.height - s.height + 1,
      nextblockhash: nextHash,
      miner: coinbaseTx ? (() => {
        const cb = this.txs.get(coinbaseTx.txid);
        const o = cb && cb.tx.vout[0];
        const spk = (o && o.scriptPubKey) || {};
        return spk.address || (spk.addresses && spk.addresses[0]) || null;
      })() : null,
      coinbaseTxid: coinbaseTx ? coinbaseTx.txid : null,
      coinbaseOutSat: coinbaseTx ? coinbaseTx.totalOutSat : null,
      totalFeesSat,
      subsidySat: coinbaseTx
        ? coinbaseTx.totalOutSat - totalFeesSat : null,
      totalOutSat: txs.reduce((n, t) => n + t.totalOutSat, 0),
      txs,
    };
  }
  /* Latest blocks, newest first. beforeHeight (optional) starts
   * the page below that height (pagination). nonce comes from
   * the stored getblock record (null when unknown — never
   * invented); intervalSec is this block's time minus the
   * previous block's time (null at genesis / unknown). */
  latestBlocks(limit = 10, beforeHeight = null) {
    const out = [];
    const start = beforeHeight === null || beforeHeight === undefined
      ? this.height : Math.min(this.height, beforeHeight);
    for (let h = start; h >= 0 && out.length < limit; h--) {
      const hash = this.hashByHeight.get(h);
      const s = hash && this.blocks.get(hash);
      if (!s) continue;
      const view = this.blockView(hash);
      const prevHash = this.hashByHeight.get(h - 1);
      const prev = prevHash && this.blocks.get(prevHash);
      out.push({
        height: s.height, hash: s.hash, time: s.time, nTx: s.nTx,
        size: s.size, weight: s.weight,
        nonce: typeof s.nonce === 'number' ? s.nonce : null,
        intervalSec: prev && typeof s.time === 'number'
          && typeof prev.time === 'number' ? s.time - prev.time : null,
        confirmations: this.height - s.height + 1,
        miner: view.miner, totalFeesSat: view.totalFeesSat,
        coinbaseOutSat: view.coinbaseOutSat,
      });
    }
    return out;
  }
  /* Latest txs, newest first (block desc, in-block index desc).
   * cursor {height, index} resumes strictly after that tx;
   * returns {txs, nextCursor} where nextCursor is null at the
   * end of indexed history. Each tx carries blockTxIndex. */
  latestTxs(limit = 10, cursor = null) {
    const out = [];
    let nextCursor = null;
    const startH = cursor ? Math.min(this.height, cursor.height)
      : this.height;
    outer:
    for (let h = startH; h >= 0; h--) {
      const hash = this.hashByHeight.get(h);
      const s = hash && this.blocks.get(hash);
      if (!s) continue;
      const startI = (cursor && h === cursor.height)
        ? cursor.index - 1 : s.txids.length - 1;
      for (let i = startI; i >= 0; i--) {
        if (out.length >= limit) {
          const last = out[out.length - 1];
          nextCursor = { height: last.height, index: last.blockTxIndex };
          break outer;
        }
        const sum = this.txSummary(s.txids[i]);
        if (sum) out.push({ ...sum, blockTxIndex: i });
      }
    }
    return { txs: out, nextCursor };
  }
}

/* ---------------- HTTP gateway ---------------- */
const HEX64 = /^[0-9a-f]{64}$/;
// Shape gate: bech32/bech32m testnet (tkat1) or regtest-proof
// (bcrt1) only, bech32 charset (no 1/b/i/o in data part).
// A garbage address is a plain 400, never a 200 empty view
// (watchdog finding 2026-12-23). Checksum validity is the
// wallet/faucet's job; unknown-but-wellformed = found:false.
const ADDRESS_RE = /^(?:tkat1|bcrt1)[ac-hj-np-z02-9]{8,84}$/;

export function configFromEnv(env = process.env) {
  return {
    port: Number(env.KAT_GATEWAY_PORT || 18787),
    rpcUrl: env.KAT_RPC_URL || 'http://127.0.0.1:18443',
    cookieFile: env.KAT_RPC_COOKIE_FILE || null,
    rpcUser: env.KAT_RPC_USER || null,
    rpcPass: env.KAT_RPC_PASSWORD || null,
    origins: parseOrigins(env.KAT_GATEWAY_ORIGINS,
      env.KAT_GATEWAY_ALLOW_LOCAL_ORIGIN === '1'),
    rateLimit: Number(env.KAT_GATEWAY_RATE_LIMIT || 120),
    // Tunnel mode (v7): gateway still binds loopback; cloudflared
    // is the only ingress. CF-Connecting-IP is set by Cloudflare
    // edge, so per-IP rate buckets work behind the tunnel instead
    // of one shared 127.0.0.1 bucket. Only enable behind tunnel.
    trustCfIp: env.KAT_GATEWAY_TRUST_CF_IP === '1',
    publicTunnel: env.KAT_GATEWAY_PUBLIC_TUNNEL === '1',
    publicAnchor: env.KAT_GATEWAY_PUBLIC_ANCHOR === '1',
    // Public faucet (approved 2026-12-16): gateway proxies ONLY
    // claim/status/balance to the loopback faucet service. RPC
    // is never exposed; faucet caps/cooldown enforce server-side.
    faucetUrl: env.KAT_FAUCET_URL || 'http://127.0.0.1:18781',
    rareSatsUrl: env.KAT_RARE_SATS_URL || 'http://127.0.0.1:19931',
    faucetEnabled: env.KAT_FAUCET_PUBLIC !== '0',
    faucetClaimRate: Number(env.KAT_FAUCET_CLAIM_RATE || 5),
    broadcastEnabled: env.KAT_TX_BROADCAST_PUBLIC !== '0',
    broadcastRate: Number(env.KAT_TX_BROADCAST_RATE || 5),
    // FORGE service fee recipient (inscribe 0.05 KAT/KB +
    // network locked 2026-12-17; etch 0.001 KAT flat + network
    // re-locked 2026-12-18, superseding 25 KAT). Operator
    // sets KAT_FORGE_FEE_RECIPIENT to a tkat1p address; unset/invalid
    // reports null and the portal refuses to sign (fail closed).
    forgeFeeRecipient: /^tkat1p[ac-hj-np-z02-9]{58}$/.test(env.KAT_FORGE_FEE_RECIPIENT || '')
      ? env.KAT_FORGE_FEE_RECIPIENT : null,
    // Operator faucet wallet address, activity labelling only
    // (type 'faucet' when sender matches exactly). Unset/invalid
    // = null = faucet type never used, honest transfer label.
    faucetAddress: /^tkat1[ac-hj-np-z02-9]{38,59}$/.test(env.KAT_FAUCET_ADDRESS || '')
      ? env.KAT_FAUCET_ADDRESS : null,
    pollMs: Number(env.KAT_GATEWAY_POLL_MS || 2000),
    maxBlocks: Number(env.KAT_GATEWAY_MAX_BLOCKS || 20000),
    // Rune journal beside this gateway file unless overridden;
    // KAT_RUNE_INDEX_PATH=off disables persistence.
    runeIndexPath: env.KAT_RUNE_INDEX_PATH
      || fileURLToPath(new URL('./rune-index.jsonl', import.meta.url)),
    // Markets (src/markets.js): listings/trades, 1.5% buyer-side
    // fee. Kill switch KAT_MARKETS_PUBLIC=0; fee recipient
    // defaults to the operator address, tkat1p override only;
    // store beside this gateway unless KAT_MARKETS_STORE_PATH
    // ('off' = in-memory only).
    marketsEnabled: env.KAT_MARKETS_PUBLIC !== '0',
    marketsFeeRecipient: env.KAT_MARKETS_FEE_RECIPIENT
      || MARKETS_FEE_RECIPIENT_DEFAULT,
    marketsStorePath: env.KAT_MARKETS_STORE_PATH
      || fileURLToPath(new URL('./markets-store.json', import.meta.url)),
    marketsWriteRate: Number(env.KAT_MARKETS_WRITE_RATE || 10),
    // Domain share pages (/s/<name>, 2026-12-27): public bases
    // used ONLY to build the Open Graph URLs and the human
    // redirect on the share page. Env-overridable for staging;
    // defaults are the live public homes.
    sharePortalBase: env.KAT_GATEWAY_SHARE_PORTAL_BASE
      || 'https://8ie8ieengine.xyz',
    shareGatewayBase: env.KAT_GATEWAY_SHARE_GATEWAY_BASE
      || 'https://gateway.8ie8ieengine.xyz',
  };
}

/* Locked KAT genesis hash (chainparams.cpp; the portal pins the
 * same constant). /status reports the node's own block-0 hash
 * against it as genesisHash + networkVerified so clients can show
 * a real VERIFIED state instead of trusting the chain label. */
export const KAT_GENESIS_HASH =
  '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';

export function createGateway(cfg, deps = {}) {
  const rpc = deps.rpc || createRpcClient(cfg);
  const indexer = deps.indexer || new BlockIndexer(rpc, { maxBlocks: cfg.maxBlocks, runeIndexPath: cfg.runeIndexPath, faucetAddress: cfg.faucetAddress || null });
  let timer = null;
  let genesisHashCache = null; // block 0 never changes; fetch once
  const markets = deps.markets || createMarkets({
    indexer,
    feeRecipient: cfg.marketsFeeRecipient
      || MARKETS_FEE_RECIPIENT_DEFAULT,
    storePath: cfg.marketsStorePath || 'off',
    enabled: cfg.marketsEnabled !== false,
  });

  const label = () => cfg.publicAnchor ? ({
    environment: 'aws-anchor-testnet-gateway',
    network: indexer.chain || 'UNKNOWN',
    warning: 'Live read-only view of the KAT testnet AWS anchor '
      + 'node via TLS gateway. Testnet coins have NO value. '
      + 'Explorer read-only; faucet claim proxied with '
      + 'caps/cooldown. Broadcast relays wallet-signed testnet '
      + 'txs only (chain=test verified). No RPC, no signing, '
      + 'no keys, no wallet/admin methods. Outside audit pending.',
  }) : cfg.publicTunnel ? ({
    environment: 'desktop-testnet-read-only-gateway-tunnel',
    network: indexer.chain || 'UNKNOWN',
    warning: 'Live read-only view of the operator desktop testnet '
      + 'node via tunnel. Testnet coins have NO value. Desktop '
      + 'uptime = gateway uptime. Explorer read-only; faucet '
      + 'claim proxied with caps/cooldown. Broadcast relays '
      + 'wallet-signed testnet txs only (chain=test verified). '
      + 'No RPC, no signing, no keys, no wallet/admin methods. '
      + 'Outside audit still pending.',
  }) : ({
    environment: 'local-read-only-gateway',
    network: indexer.chain || 'UNKNOWN',
    warning: 'Local proof only. Public use needs host, TLS, auth, '
      + 'persistent indexer and outside audit. Chain label is '
      + 'whatever the local node reports (regtest in proof runs).',
  });

  const readLimiter = createRateLimiter(cfg.rateLimit || 120);
  const rateCheck = (ip) => readLimiter.check(ip);
  const rateOk = (ip) => rateCheck(ip).ok;

  function send(req, res, status, obj, extraHeaders) {
    const body = JSON.stringify(obj);
    const headers = {
      'content-type': 'application/json',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'",
      vary: 'Origin',
    };
    const origin = req.headers.origin;
    if (origin && originAllowed(origin, cfg.origins)) {
      headers['access-control-allow-origin'] = origin; // exact echo, never *
      headers['access-control-allow-methods'] = 'GET, POST, OPTIONS';
      headers['access-control-allow-headers'] = 'Content-Type';
    }
    if (extraHeaders) Object.assign(headers, extraHeaders);
    res.writeHead(status, headers);
    res.end(body);
  }
  const fail = (req, res, status, code, extra, headers) =>
    send(req, res, status,
      { ok: false, error: code, ...label(), ...(extra || {}) }, headers);
  // 429 = EDGE throttle: the request never reached the node, the
  // tx was not judged invalid. Say so plainly, with exact
  // Retry-After (seconds, ceil) + retryAfterMs for backoff UX.
  const rateLimited = (req, res, check) => {
    const retryAfterMs = check && check.retryAfterMs
      ? check.retryAfterMs : 1000;
    return fail(req, res, 429, 'RATE_LIMITED', {
      errorClass: 'edge-throttle',
      retryAfterMs,
      detail: 'Too many requests from your connection right now '
        + '— this is the gateway pacing traffic, not the chain '
        + 'rejecting anything. Nothing was broadcast. Wait '
        + Math.ceil(retryAfterMs / 1000) + 's and retry; '
        + 'back off a little more each time if it repeats.',
    }, {
      'retry-after': String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
      'x-ratelimit-limit': String(check ? check.limit : ''),
      'x-ratelimit-remaining': '0',
    });
  };

  const claimLimiter = createRateLimiter(cfg.faucetClaimRate || 5);
  const claimRateCheck = (ip) => claimLimiter.check(ip);
  function faucetBase() {
    const u = new URL(cfg.faucetUrl || 'http://127.0.0.1:18781');
    if (u.protocol !== 'http:' || !LOOPBACK_HOSTS.has(u.hostname)
        || u.username || u.password) throw new Error('FAUCET_URL_MUST_BE_LOOPBACK');
    return u.origin;
  }
  async function faucetProxy(req, res, path, clientIp, bodyObj) {
    let base;
    try { base = faucetBase(); } catch { return fail(req, res, 502, 'FAUCET_UNAVAILABLE'); }
    try {
      const r = await (deps.fetchImpl || fetch)(base + path, {
        method: bodyObj ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json',
          'x-kat-client-ip': clientIp },
        body: bodyObj ? JSON.stringify(bodyObj) : undefined,
        signal: AbortSignal.timeout(20000),
      });
      const text = (await r.text()).slice(0, 65536);
      let obj; try { obj = JSON.parse(text); } catch { obj = null; }
      if (!obj || typeof obj !== 'object') return fail(req, res, 502, 'FAUCET_UNAVAILABLE');
      return send(req, res, r.status, obj);
    } catch { return fail(req, res, 502, 'FAUCET_UNAVAILABLE'); }
  }

  /* KAT RARE SATS (2026-12-27): read-only proxy to the Rare Sats
   * index service (kat-raresats.service, loopback :19931). The
   * public prefix /rare-sats-api is stripped before forwarding:
   * /rare-sats-api/sats/overview -> /sats/overview. GET only; the
   * service is a deterministic FIFO sat indexer (ranges, rarity,
   * exotics, isolation/inscribe PLANS — it never signs or
   * broadcasts). Upstream failure is a plain 502, never a
   * fabricated answer. */
  async function rareSatsProxy(req, res, path) {
    let base;
    try {
      const u = new URL(cfg.rareSatsUrl || 'http://127.0.0.1:19931');
      if (u.protocol !== 'http:' || !LOOPBACK_HOSTS.has(u.hostname)
          || u.username || u.password) throw new Error('BAD_RARE_SATS_URL');
      base = u.origin;
    } catch { return fail(req, res, 502, 'RARE_SATS_UNAVAILABLE'); }
    const sub = path.slice('/rare-sats-api'.length) || '/';
    let search = '';
    try { search = new URL(req.url, 'http://127.0.0.1').search || ''; }
    catch { search = ''; }
    try {
      const r = await (deps.fetchImpl || fetch)(base + sub + search, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      const text = (await r.text()).slice(0, 4194304);
      let obj; try { obj = JSON.parse(text); } catch { obj = null; }
      if (!obj || typeof obj !== 'object') {
        return fail(req, res, 502, 'RARE_SATS_UNAVAILABLE');
      }
      return send(req, res, r.status, obj);
    } catch { return fail(req, res, 502, 'RARE_SATS_UNAVAILABLE'); }
  }

  /* KATLAS VISITING / PRESENCE v1 (2026-12-26): the signed
   * relay of src/katlas-presence.js — in-memory ONLY, nothing
   * persisted, nothing on-chain, no keys, no signing here.
   * Every write is a wallet/session-signed statement the
   * engine verifies against the live character/plot
   * registries before relay. Providers default to the
   * indexer; tests inject their own via deps.presenceProviders.
   * (Replaces the P5 anonymous per-plot stub: anonymous
   * presence is gone — you can only appear as a citizen you
   * own. The legacy GET ?plot= read keeps its shape, now fed
   * by real signed sessions.) */
  const presence = createKatlasPresence(
    deps.presenceProviders || {
      characters: (id) => indexer.katlasCharacterById(id),
      citizenOf: (address) => indexer.katlasCharacterByOwner(address),
      plotOwner: (plot) => indexer.katlasPlotOwner(plot),
      firstPlotOf: (address) => indexer.katlasFirstPlotOf(address),
    });
  const PRESENCE_ERR_STATUS = {
    BAD_PRESENCE: 400, BAD_MESSAGE: 400, BAD_INVITE: 400,
    BAD_SIGNATURE: 403, NOT_CHARACTER_OWNER: 403,
    INVITE_NOT_FOR_YOU: 403,
    CHARACTER_NOT_FOUND: 404, PLOT_NOT_CLAIMED: 404,
    SESSION_NOT_FOUND: 404,
    INVITE_REVOKED: 409, STALE_STATEMENT: 409, BAD_SEQ: 409,
    HAS_CITIZEN: 409,
    PRESENCE_TOO_FAST: 429, PRESENCE_FULL: 429,
  };
  async function presenceReadBody(req, res) {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) {
      fail(req, res, 415, 'JSON_ONLY');
      return undefined;
    }
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8192) {
        fail(req, res, 413, 'BODY_TOO_LARGE');
        return undefined;
      }
    }
    try { return JSON.parse(raw); } catch { return null; }
  }
  function presenceResult(req, res, result) {
    if (!result || result.ok !== true) {
      const code = (result && result.error) || 'BAD_PRESENCE';
      return fail(req, res, PRESENCE_ERR_STATUS[code] || 400, code);
    }
    return send(req, res, 200, { ok: true, ...label(), ...result,
      relay: true,
      note: 'gateway relay presence — in-memory only, not on-chain' });
  }
  async function katlasPresenceRoute(req, res, clientIp, sub) {
    if (req.method === 'GET') {
      const gate = rateCheck(clientIp);
      if (!gate.ok) return rateLimited(req, res, gate);
      const params = new URL(req.url, 'http://127.0.0.1').searchParams;
      if (sub === 'city') {
        return send(req, res, 200, { ok: true, ...label(),
          available: true, citizensHere: presence.countCitizens(),
          guestsHere: presence.countGuests(),
          relay: true,
          note: 'gateway relay presence — in-memory only, not on-chain' });
      }
      if (sub === 'plot' || sub === '') {
        const raw = params.get('plot');
        if (raw === null || !/^\d{1,8}$/.test(raw)
            || Number(raw) >= 100000000) {
          return fail(req, res, 400, 'BAD_PLOT');
        }
        const plot = Number(raw);
        const citizens = presence.citizensInPlot(plot);
        return send(req, res, 200, { ok: true, ...label(), plot,
          citizens,
          /* legacy P5 shape for the 2D plot viewer */
          visitors: citizens.map((c) => ({
            id: c.characterId || ('guest:' + c.guest),
            name: c.name, x: c.x, y: 0, z: c.z })),
          relay: true,
          note: 'gateway relay presence — in-memory only, not on-chain' });
      }
      if (sub === 'access') {
        const raw = params.get('plot');
        if (raw === null || !/^\d{1,8}$/.test(raw)
            || Number(raw) >= 100000000) {
          return fail(req, res, 400, 'BAD_PLOT');
        }
        return send(req, res, 200, { ok: true, ...label(),
          ...presence.accessFor(Number(raw)), relay: true,
          note: 'visiting access is an off-chain owner statement, not on-chain' });
      }
      return fail(req, res, 404, 'NOT_FOUND');
    }
    if (req.method === 'OPTIONS') {
      if (!broadcastOriginAllowed(req.headers.origin)) {
        return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
      }
      return send(req, res, 204, {});
    }
    if (req.method !== 'POST') {
      return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
    }
    if (!broadcastOriginAllowed(req.headers.origin)) {
      return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
    }
    /* heartbeats ride the read bucket (+ the engine's own
     * per-session floor); statements ride the write bucket */
    const gate = sub === 'move' ? rateCheck(clientIp)
      : marketsWriteRateCheck(clientIp);
    if (!gate.ok) return rateLimited(req, res, gate);
    const body = await presenceReadBody(req, res);
    if (body === undefined) return;
    if (body === null || typeof body !== 'object'
        || Array.isArray(body)) {
      return fail(req, res, 400, 'BAD_PRESENCE');
    }
    switch (sub) {
      case 'join': return presenceResult(req, res, presence.join(body));
      case 'ghostjoin': return presenceResult(req, res, presence.joinGhost(body));
      case 'move': return presenceResult(req, res, presence.move(body));
      case 'leave': return presenceResult(req, res, presence.leave(body));
      case 'enter': return presenceResult(req, res, presence.enter(body));
      case 'access': return presenceResult(req, res, presence.setAccess(body));
      case 'invite': return presenceResult(req, res, presence.registerInvite(body));
      case 'revoke': return presenceResult(req, res, presence.revoke(body));
      case 'kick': return presenceResult(req, res, presence.kick(body));
      case 'kickguest': return presenceResult(req, res, presence.kickGuest(body));
      default: return fail(req, res, 404, 'NOT_FOUND');
    }
  }

  const broadcastLimiter = createRateLimiter(cfg.broadcastRate || 5);
  const broadcastRateCheck = (ip) => broadcastLimiter.check(ip);
  const marketsWriteLimiter = createRateLimiter(cfg.marketsWriteRate || 10);
  const marketsWriteRateCheck = (ip) => marketsWriteLimiter.check(ip);
  // Broadcast is state-changing: stricter than reads. Exact https
  // portal origins from the allowlist only (the interim http portal
  // entries never qualify); local dev origin only when opted in.
  function broadcastOriginAllowed(origin) {
    if (!origin) return false;
    if (cfg.origins.exact.has(origin) && origin.startsWith('https://')) {
      return true;
    }
    // Wallet shells relay their own already-signed Send tx.
    // Broadcast cannot sign or move funds by itself; chain=test
    // + rate limits still gate every relay.
    if (isExtensionOrigin(origin) || isWalletAppOrigin(origin)) return true;
    return cfg.origins.allowLocal && LOCAL_ORIGIN_RE.test(origin);
  }
  async function broadcastTx(req, res, clientIp) {
    if (req.method !== 'POST') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
    if (!broadcastOriginAllowed(req.headers.origin)) {
      return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
    }
    const readGate = rateCheck(clientIp);
    if (!readGate.ok) return rateLimited(req, res, readGate);
    const bcGate = broadcastRateCheck(clientIp);
    if (!bcGate.ok) return rateLimited(req, res, bcGate);
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) {
      return fail(req, res, 415, 'JSON_ONLY');
    }
    // 65 KB inscription reveal tx is ~131k hex chars; cap with room
    // for commit/reveal overhead, refuse anything larger unread.
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 270000) return fail(req, res, 413, 'BODY_TOO_LARGE');
    }
    let body; try { body = JSON.parse(raw); } catch { body = null; }
    const badHex = () => fail(req, res, 400, 'BAD_TX_HEX', {
      errorClass: 'client-format',
      detail: 'That is not a complete signed transaction in hex '
        + 'form, so nothing was sent to the node. Rebuild/sign '
        + 'it in your wallet and try again.',
    });
    if (!body || typeof body !== 'object' || Array.isArray(body)
        || Object.keys(body).length !== 1 || typeof body.txHex !== 'string') {
      return badHex();
    }
    const txHex = body.txHex.trim().toLowerCase();
    if (txHex.length < 120 || txHex.length > 262144
        || txHex.length % 2 !== 0 || !/^[0-9a-f]+$/.test(txHex)) {
      return badHex();
    }
    // TESTNET ONLY, verified against the node itself on every call:
    // a mainnet/regtest node behind this gateway refuses outright.
    let info;
    try { info = await rpc('getblockchaininfo'); }
    catch { return fail(req, res, 502, 'UPSTREAM_UNAVAILABLE'); }
    if (!info || info.chain !== 'test') {
      return send(req, res, 403, { ok: false,
        error: 'CHAIN_NOT_TESTNET', ...label(),
        detail: 'broadcast refused: node chain is '
          + (info && info.chain ? String(info.chain) : 'UNKNOWN')
          + ', not test — nothing broadcast' });
    }
    try {
      const txid = await rpc('sendrawtransaction', [txHex]);
      if (typeof txid !== 'string' || !HEX64.test(txid)) {
        return fail(req, res, 502, 'UPSTREAM_UNAVAILABLE');
      }
      return send(req, res, 200, { ok: true, ...label(), txid,
        network: 'testnet', chain: 'test' });
    } catch (e) {
      // Node rejected the tx (bad signature, fee, dust, ...).
      // Relay the RPC code + a plain-language mapped reason —
      // never the raw upstream message. errorClass separates
      // this node rejection (-26 etc.) from a 429 edge throttle.
      const rpcCode = e && Number.isInteger(e.rpcCode) ? e.rpcCode : null;
      const plain = plainNodeReject(rpcCode, e && e.rpcMessage);
      // 2026-12-26: also pass the node's own short error string
      // (e.g. "bad-txns-inputs-missingorspent") so the portal can
      // show the real reason verbatim. It is a protocol error
      // string from our own node — no user data, capped at 200.
      const nodeMessage = typeof (e && e.rpcMessage) === 'string'
        ? e.rpcMessage.slice(0, 200) : null;
      return send(req, res, 400, { ok: false,
        error: 'BROADCAST_REJECTED', ...label(),
        errorClass: 'node-rejection',
        rpcCode, reason: plain.reason, detail: plain.detail,
        nodeMessage });
    }
  }

  async function handle(req, res) {
    if ((req.url || '').length > 512) return fail(req, res, 414, 'URI_TOO_LONG');
    let path;
    try { path = new URL(req.url, 'http://127.0.0.1').pathname; }
    catch { return fail(req, res, 400, 'BAD_URL'); }
    const clientIp = (cfg.trustCfIp
      && typeof req.headers['cf-connecting-ip'] === 'string'
      && /^[0-9a-fA-F.:]{3,45}$/.test(req.headers['cf-connecting-ip']))
      ? req.headers['cf-connecting-ip']
      : (req.socket.remoteAddress || 'unknown');
    if (path === '/katlas/presence'
        || path.startsWith('/katlas/presence/')) {
      const sub = path.slice('/katlas/presence'.length)
        .replace(/^\//, '');
      return katlasPresenceRoute(req, res, clientIp, sub);
    }
    const faucetRoute = path === '/api/faucet/claim'
      || path === '/api/faucet/status'
      || /^\/api\/address\/tkat1[a-z0-9]+\/balance$/.test(path);
    if (path.startsWith('/markets/')) {
      let query;
      try { query = new URL(req.url, 'http://127.0.0.1').searchParams; }
      catch { query = new URLSearchParams(); }
      return markets.handle(req, res, path, {
        send, fail, label, clientIp, query, rateOk,
        rateCheck, writeRateCheck: marketsWriteRateCheck,
        rateLimited,
        writeRateOk: (ip) => marketsWriteRateCheck(ip).ok,
        readOriginOk: (o) => originAllowed(o, cfg.origins),
        // State-changing: same exact-Origin gate as broadcast
        // (https portal + wallet shells; never missing/local
        // unless local origin was explicitly opted in).
        writeOriginOk: (o) => broadcastOriginAllowed(o),
      });
    }
    if (path === '/api/tx/broadcast' && cfg.broadcastEnabled !== false) {
      if (req.method === 'OPTIONS') {
        if (!broadcastOriginAllowed(req.headers.origin)) {
          return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
        }
        return send(req, res, 204, {});
      }
      return broadcastTx(req, res, clientIp);
    }
    if (req.method === 'OPTIONS' && faucetRoute) {
      if (!req.headers.origin || !originAllowed(req.headers.origin, cfg.origins)) {
        return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
      }
      return send(req, res, 204, {});
    }
    if (faucetRoute && cfg.faucetEnabled !== false) {
      // Claim is state-changing: exact allowlisted Origin required
      // (CSRF gate), tkat1 only, strict claim rate, caps/cooldown
      // enforced by the faucet service itself.
      if (!req.headers.origin || !originAllowed(req.headers.origin, cfg.origins)) {
        return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
      }
      const faucetGate = rateCheck(clientIp);
      if (!faucetGate.ok) return rateLimited(req, res, faucetGate);
      if (path === '/api/faucet/claim') {
        if (!claimOriginAllowed(req.headers.origin, cfg.origins)) {
          return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
        }
        if (req.method !== 'POST') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
        const claimGate = claimRateCheck(clientIp);
        if (!claimGate.ok) return rateLimited(req, res, claimGate);
        if (!/^application\/json\b/.test(req.headers['content-type'] || '')) {
          return fail(req, res, 415, 'JSON_ONLY');
        }
        let raw = '';
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 1024) return fail(req, res, 413, 'BODY_TOO_LARGE');
        }
        let body; try { body = JSON.parse(raw); } catch { body = null; }
        const address = body && typeof body.address === 'string'
          ? body.address.trim() : '';
        // tkat1p taproot (64 chars) or tkat1q segwit v0 P2WPKH
        // (44) / P2WSH (64) — shape gate only; the faucet does the
        // real bech32/bech32m checksum validation (F-5).
        if (!/^tkat1(?:p[ac-hj-np-z02-9]{58}|q(?:[ac-hj-np-z02-9]{38}|[ac-hj-np-z02-9]{58}))$/.test(address)) {
          return send(req, res, 400, { ok: false, reason: 'bad-address',
            detail: 'tkat1 testnet address only — nothing sent' });
        }
        return faucetProxy(req, res, path, clientIp, { address });
      }
      if (req.method !== 'GET') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
      return faucetProxy(req, res, path, clientIp, null);
    }
    if (path === '/rare-sats-api' || path.startsWith('/rare-sats-api/')) {
      if (req.method === 'OPTIONS') {
        if (!originAllowed(req.headers.origin, cfg.origins)) {
          return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
        }
        return send(req, res, 204, {});
      }
      if (req.method !== 'GET') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
      if (!originAllowed(req.headers.origin, cfg.origins)) {
        return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
      }
      const rsGate = rateCheck(clientIp);
      if (!rsGate.ok) return rateLimited(req, res, rsGate);
      return rareSatsProxy(req, res, path);
    }
    if (req.method !== 'GET') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
    if (!originAllowed(req.headers.origin, cfg.origins)) {
      return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
    }
    const readGate2 = rateCheck(clientIp);
    if (!readGate2.ok) return rateLimited(req, res, readGate2);
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);

    try {
      if (path === '/health') {
        return send(req, res, 200, {
          ok: indexer.state === 'synced', ...label(),
          indexerState: indexer.state, indexerHeight: indexer.height,
          bestHash: indexer.bestHash, updatedAt: indexer.updatedAt,
          chains: indexer.chain ? [indexer.chain] : [],
          readOnly: cfg.broadcastEnabled === false,
          txBroadcast: cfg.broadcastEnabled !== false,
          faucetClaim: cfg.faucetEnabled !== false,
        });
      }
      if (path === '/api/mempool') {
        const [mempool, raw] = await Promise.all([
          rpc('getmempoolinfo'),
          rpc('getrawmempool', [true]).catch(() => ({})),
        ]);
        return send(req, res, 200, {
          ok: true, ...label(), ...buildMempoolView(raw, mempool),
          readOnly: cfg.broadcastEnabled === false,
          txBroadcast: cfg.broadcastEnabled !== false,
        });
      }
      if (path === '/status' || path === '/api/status') {
        const [info, mempool, net, fee] = await Promise.all([
          rpc('getblockchaininfo'), rpc('getmempoolinfo'),
          rpc('getnetworkinfo').catch(() => null),
          rpc('estimatesmartfee', [6]).catch(() => null),
        ]);
        // feerate is KAT/kvB; sat/vB = feerate * 1e5. Null when the
        // node has no estimate (quiet testnet) — never invented.
        const feeRateSatPerVb = fee && typeof fee.feerate === 'number'
          && fee.feerate > 0 ? Math.ceil(fee.feerate * 1e5 * 100) / 100
          : null;
        // Genesis identity, server-side: the node's own block-0
        // hash vs the locked KAT constant. Cached after the first
        // success (block 0 is immutable); null while unknown.
        if (genesisHashCache === null) {
          try {
            const h = await rpc('getblockhash', [0]);
            if (typeof h === 'string' && HEX64.test(h))
              genesisHashCache = h;
          } catch { /* stays null; networkVerified false */ }
        }
        return send(req, res, 200, {
          ok: true, ...label(), chain: info.chain,
          genesisHash: genesisHashCache,
          networkVerified: info.chain === 'test'
            && genesisHashCache === KAT_GENESIS_HASH,
          height: info.blocks, headers: info.headers,
          bestHash: info.bestblockhash,
          initialBlockDownload: info.initialblockdownload,
          peers: net ? net.connections : null,
          mempoolTx: mempool.size,
          // Global indexed inscription count (Explorer card);
          // 0 is honest when none indexed yet.
          inscriptionCount: indexer.inscriptions
            ? indexer.inscriptions.size : 0,
          indexerState: indexer.state, indexerHeight: indexer.height,
          indexerUpdatedAt: indexer.updatedAt,
          // Rune journal health, loud in /status (never silent):
          // null when healthy, else JOURNAL_CORRUPT_RESCAN /
          // JOURNAL_APPEND_FAILED / JOURNAL_TRUNCATE_FAILED /
          // JOURNAL_RESET_FAILED from the rune indexer.
          runePersistenceError: indexer.runeIndexer
            ? indexer.runeIndexer.persistenceError : null,
          feeRateSatPerVb,
          forgeFeeRecipient: cfg.forgeFeeRecipient || null,
          forgeFeeModel: 'inscribe 0.05 KAT/KB + network sat/vB; etch 0.001 KAT flat + network',
          readOnly: cfg.broadcastEnabled === false,
          txBroadcast: cfg.broadcastEnabled !== false,
          faucetClaim: cfg.faucetEnabled !== false,
          markets: markets.counts(),
        });
      }
      // Data endpoints refuse unless the indexer is synced: stale
      // or partial answers dressed as truth are worse than a 502.
      const dataRoute = ['block', 'blocks', 'txs', 'search', 'address', 'inscription', 'inscriptions', 'runes', 'rune', 'content', 'preview', 'r', 'domains', 'names', 'domain', 'resolve', 's'].includes(parts[0]);
      if (dataRoute && indexer.state !== 'synced') {
        return fail(req, res, 502, 'INDEXER_NOT_SYNCED');
      }
      const limitParam = () => {
        let n = 10;
        try {
          const raw = new URL(req.url, 'http://127.0.0.1')
            .searchParams.get('limit');
          if (raw !== null && /^\d{1,3}$/.test(raw)) n = Number(raw);
        } catch { /* default */ }
        return Math.min(50, Math.max(1, n));
      };
      if (parts[0] === 'blocks' && parts.length === 1) {
        let before = null;
        try {
          const raw = new URL(req.url, 'http://127.0.0.1')
            .searchParams.get('before');
          if (raw !== null && /^\d{1,10}$/.test(raw)) before = Number(raw);
        } catch { /* tip page */ }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          blocks: indexer.latestBlocks(limitParam(), before),
        });
      }
      if (parts[0] === 'txs' && parts.length === 1) {
        let cursor = null;
        try {
          const raw = new URL(req.url, 'http://127.0.0.1')
            .searchParams.get('cursor');
          const m = raw && /^(\d{1,10}):(\d{1,10})$/.exec(raw);
          if (m) cursor = { height: Number(m[1]), index: Number(m[2]) };
        } catch { /* first page */ }
        const page = indexer.latestTxs(limitParam(), cursor);
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          txs: page.txs, nextCursor: page.nextCursor
            ? page.nextCursor.height + ':' + page.nextCursor.index : null,
        });
      }
      if (parts[0] === 'search' && parts.length === 2) {
        const q = parts[1].trim();
        if (/^\d{1,10}$/.test(q)) {
          const hash = indexer.hashByHeight.get(Number(q));
          if (!hash) return fail(req, res, 404, 'BLOCK_NOT_FOUND');
          return send(req, res, 200, { ok: true, ...label(),
            kind: 'block', block: indexer.blockView(hash) });
        }
        if (katDomainNamespaceOf(q.toLowerCase())) {
          const domain = indexer.resolveKatDomain(q);
          if (!domain) {
            return send(req, res, 400, { ok: false,
              error: 'BAD_DOMAIN_NAME', ...label(),
              reason: normalizeKatDomainLookup(q).reason });
          }
          return send(req, res, 200, { ok: true, ...label(),
            kind: 'domain', indexerHeight: indexer.height, domain });
        }
        if (isInscriptionId(q.toLowerCase())) {
          const insc = indexer.inscriptions
            ? indexer.inscriptions.get(q.toLowerCase()) : null;
          if (!insc) return fail(req, res, 404, 'INSCRIPTION_NOT_FOUND');
          return send(req, res, 200, { ok: true, ...label(),
            kind: 'inscription', indexerHeight: indexer.height,
            inscription: indexer.inscriptionView(insc) });
        }
        if (HEX64.test(q.toLowerCase())) {
          const hex = q.toLowerCase();
          if (indexer.txs.has(hex)) {
            return send(req, res, 200, { ok: true, ...label(),
              kind: 'tx', tx: indexer.txView(hex) });
          }
          if (indexer.blocks.has(hex)) {
            return send(req, res, 200, { ok: true, ...label(),
              kind: 'block', block: indexer.blockView(hex) });
          }
          return fail(req, res, 404, 'NOT_FOUND');
        }
        if (/^(tkat1|kat1)[a-zA-Z0-9]{8,84}$/.test(q)) {
          return send(req, res, 200, { ok: true, ...label(),
            kind: 'address', indexerHeight: indexer.height,
            ...indexer.addressView(q) });
        }
        return fail(req, res, 400, 'BAD_SEARCH_QUERY');
      }
      if (parts[0] === 'block' && parts.length === 2) {
        const q = parts[1];
        let hash = null;
        if (/^\d{1,10}$/.test(q)) hash = indexer.hashByHeight.get(Number(q));
        else if (HEX64.test(q)) hash = q;
        else return fail(req, res, 400, 'BAD_BLOCK_REF');
        const view = hash && indexer.blockView(hash);
        if (!view) return fail(req, res, 404, 'BLOCK_NOT_FOUND');
        return send(req, res, 200, {
          ok: true, ...label(), block: view,
        });
      }
      if (parts[0] === 'tx' && parts.length === 2) {
        const txid = parts[1].toLowerCase();
        if (!HEX64.test(txid)) return fail(req, res, 400, 'BAD_TXID');
        const hit = indexer.state === 'synced'
          ? indexer.txs.get(txid) : null;
        if (!hit) {
          // Confirmation polling: a just-broadcast tx lives in the
          // mempool before the indexer sees it in a block. Ask the
          // node directly; 0 confirmations is the honest answer.
          let rawTx = null;
          try { rawTx = await rpc('getrawtransaction', [txid, true]); }
          catch { rawTx = null; }
          if (!rawTx || rawTx.txid !== txid) {
            return fail(req, res, 404, 'TX_NOT_FOUND');
          }
          const conf = Number.isInteger(rawTx.confirmations)
            ? rawTx.confirmations : 0;
          let entry = null;
          if (conf === 0) {
            try { entry = await rpc('getmempoolentry', [txid]); }
            catch { entry = null; }
          }
          const vin = rawTx.vin.map((v) => {
            if (v.coinbase) return { coinbase: true };
            const prev = indexer.prevOut
              ? indexer.prevOut(v.txid, v.vout) : null;
            return { txid: v.txid, vout: v.vout,
              address: prev ? prev.address : null,
              type: prev ? prev.type : null,
              valueSat: prev ? prev.valueSat : null };
          });
          const vout = rawTx.vout.map((o, i) => ({
            n: i, valueSat: Math.round(o.value * 1e8),
            address: (o.scriptPubKey || {}).address
              || ((o.scriptPubKey || {}).addresses || [])[0] || null,
            type: (o.scriptPubKey || {}).type || null,
          }));
          const totalOutSat = vout.reduce((s, o) => s + o.valueSat, 0);
          const feeSat = entry && entry.fees
            && typeof entry.fees.base === 'number'
            ? Math.round(entry.fees.base * 1e8) : null;
          const vsize = typeof rawTx.vsize === 'number'
            ? rawTx.vsize
            : (entry && typeof entry.vsize === 'number'
              ? entry.vsize : null);
          return send(req, res, 200, {
            ok: true, ...label(),
            tx: {
              txid, height: null, blockHash: rawTx.blockhash || null,
              blockTime: rawTx.blocktime || null,
              confirmations: conf, inMempool: conf === 0,
              coinbase: !!(rawTx.vin[0] && rawTx.vin[0].coinbase),
              size: typeof rawTx.size === 'number' ? rawTx.size : null,
              vsize,
              weight: typeof rawTx.weight === 'number'
                ? rawTx.weight : null,
              totalInSat: feeSat !== null ? totalOutSat + feeSat : null,
              totalOutSat, feeSat,
              feeRateSatPerVb: feeSat !== null && vsize
                ? Math.round(feeSat / vsize * 100) / 100 : null,
              ancestorFeeRateSatPerVb: entry && entry.fees
                && typeof entry.fees.ancestor === 'number'
                && entry.ancestorsize
                ? Math.round(entry.fees.ancestor * 1e8
                  / entry.ancestorsize * 100) / 100 : null,
              mempoolTime: entry && typeof entry.time === 'number'
                ? entry.time : null,
              bip125Replaceable: entry
                ? entry['bip125-replaceable'] === true : null,
              vin, vout,
            },
          });
        }
        return send(req, res, 200, {
          ok: true, ...label(), tx: indexer.txView(txid),
        });
      }
      if (parts[0] === 'address' && parts.length === 2) {
        const address = parts[1];
        if (!ADDRESS_RE.test(address)) return fail(req, res, 400, 'BAD_ADDRESS', {
          errorClass: 'client-format',
          detail: 'That is not a valid KAT testnet address '
            + '(tkat1...). Check for typos and try again.',
        });
        const q = new URL(req.url, 'http://127.0.0.1').searchParams;
        let page = {};
        const rawLimit = q.get('utxo_limit');
        if (rawLimit !== null) {
          if (!/^\d{1,4}$/.test(rawLimit) || Number(rawLimit) < 1) {
            return fail(req, res, 400, 'BAD_UTXO_LIMIT', {
              errorClass: 'client-format',
              detail: 'utxo_limit must be a whole number 1-500.',
            });
          }
          page.limit = Math.min(UTXO_PAGE_MAX, Number(rawLimit));
        }
        const rawCursor = q.get('utxo_cursor');
        if (rawCursor !== null) {
          const cursor = decodeUtxoCursor(rawCursor);
          if (!cursor) return fail(req, res, 400, 'BAD_UTXO_CURSOR', {
            errorClass: 'client-format',
            detail: 'That pagination cursor is not valid. Start '
              + 'again without utxo_cursor, then follow '
              + 'utxosNextCursor page by page — do not sweep from '
              + 'a partial UTXO list.',
          });
          page.cursor = cursor;
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.addressView(address, page),
        });
      }
      const inscRoute = (parts[0] === 'inscription'
            && (parts.length === 2
              || (parts.length === 3 && parts[2] === 'content')))
          || ((parts[0] === 'content' || parts[0] === 'preview')
            && parts.length === 2)
          || (parts[0] === 'r' && parts.length === 3
            && parts[1] === 'inscription');
      if (inscRoute) {
        const id = (parts[0] === 'r' ? parts[2] : parts[1]).toLowerCase();
        if (!isInscriptionId(id)) {
          return fail(req, res, 400, 'BAD_INSCRIPTION_ID');
        }
        const insc = indexer.inscriptions
          ? indexer.inscriptions.get(id) : null;
        if (!insc) return fail(req, res, 404, 'INSCRIPTION_NOT_FOUND');
        if (parts[0] === 'r') {
          return send(req, res, 200, {
            ok: true, ...label(), indexerHeight: indexer.height,
            inscription: indexer.inscriptionView(insc),
          });
        }
        if (parts[0] === 'preview') {
          if (!insc.content) {
            return fail(req, res, 413, 'CONTENT_OVERSIZED_NOT_STORED');
          }
          const pct = contentTypeBase(insc.contentType);
          const src = '/content/' + id;
          if (pct === 'text/html' || pct === 'application/xhtml+xml') {
            // Reveal preview: raw single-file HTML, scripts allowed
            // ONLY inside an opaque-origin sandbox (no
            // allow-same-origin anywhere: portal iframe is
            // sandbox="allow-scripts", this CSP repeats it).
            // Inline code + same-gateway /content recursion only;
            // no external network, forms, or base hijack.
            res.writeHead(200, {
              'content-type': 'text/html;charset=utf-8',
              'content-length': insc.content.length,
              'x-content-type-options': 'nosniff',
              'cache-control': 'no-store',
              'content-security-policy': "sandbox allow-scripts; "
                + "default-src 'none'; script-src 'unsafe-inline' 'self'; "
                + "style-src 'unsafe-inline' 'self'; "
                + "img-src 'self' data: blob:; media-src 'self' data: blob:; "
                + "font-src 'self' data:; connect-src 'self'; "
                + "frame-src 'self'; base-uri 'none'; form-action 'none'",
              'access-control-allow-origin': '*',
              vary: 'Origin', 'x-kat-inscription-id': id,
              'x-kat-content-type': safeContentType(insc.contentType),
            });
            return res.end(insc.content);
          }
          // Full-viewport render + real Preview/Content links on
          // the page itself (2026-12-24, matches reveal service).
          const bar = '<div style="display:flex;gap:14px;align-items:center;'
            + 'padding:10px 14px;background:#0b0b0b;'
            + 'border-bottom:1px solid #222;font:700 14px system-ui">'
            + `<a href="/preview/${id}" aria-current="page" style="color:#fff;background:#e10618;padding:7px 16px;border-radius:8px;text-decoration:none">Preview</a>`
            + `<a href="${src}" style="color:#fff;border:2px solid #e10618;padding:5px 14px;border-radius:8px;text-decoration:none">Content / Raw</a>`
            + '<span style="color:#888;font-weight:400;overflow:hidden;'
            + `text-overflow:ellipsis;white-space:nowrap">${id}</span></div>`;
          const fill = 'width:100%;height:calc(100vh - 45px);border:0;'
            + 'display:block;background:#000';
          const body = pct === 'image/svg+xml'
            ? `<iframe sandbox="allow-scripts" src="${src}" style="${fill}"></iframe>`
            : /^image\//.test(pct)
            ? '<div style="display:grid;place-items:center;'
              + 'height:calc(100vh - 45px);background:#000">'
              + `<img src="${src}" alt="inscription content" `
              + 'style="max-width:100%;max-height:100%;object-fit:contain"></div>'
            : /^audio\//.test(pct)
              ? '<div style="display:grid;place-items:center;'
                + `height:calc(100vh - 45px)"><audio controls src="${src}"></audio></div>`
              : /^video\//.test(pct)
                ? `<video controls playsinline src="${src}" style="${fill};object-fit:contain"></video>`
                : /^(text\/|application\/(json|javascript))/.test(pct)
                  ? '<pre style="white-space:pre-wrap;word-break:break-word;'
                    + 'margin:0;padding:18px;font:14px/1.65 ui-monospace,monospace">'
                    + `${insc.content.toString('utf8')
                      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
                      .slice(0, 65536)}</pre>`
                  : `<p>Content type ${pct.replace(/[<>&"]/g, '') || 'UNKNOWN'}`
                    + ` \u2014 <a href="${src}">Content / Raw</a></p>`;
          const page = '<!doctype html><meta charset="utf-8">'
            + '<meta name="viewport" content="width=device-width,initial-scale=1">'
            + `<title>Preview ${id}</title>`
            + '<body style="margin:0;background:#000;color:#cffafe;font-family:system-ui">'
            + bar + body + '</body>';
          const pHeaders = {
            'content-type': 'text/html;charset=utf-8',
            'content-length': Buffer.byteLength(page),
            'x-content-type-options': 'nosniff',
            'cache-control': 'no-store',
            'content-security-policy': "sandbox allow-scripts; default-src 'none'; "
              + "img-src 'self' data:; media-src 'self'; "
              + "frame-src 'self'; style-src 'unsafe-inline'",
            vary: 'Origin', 'x-kat-inscription-id': id,
            'x-kat-content-type': safeContentType(insc.contentType),
          };
          const pOrigin = req.headers.origin;
          if (pOrigin && originAllowed(pOrigin, cfg.origins)) {
            pHeaders['access-control-allow-origin'] = pOrigin;
            pHeaders['access-control-allow-methods'] = 'GET, OPTIONS';
            pHeaders['access-control-allow-headers'] = 'Content-Type';
          }
          res.writeHead(200, pHeaders);
          return res.end(page);
        }
        if (parts[0] === 'content'
            || (parts.length === 3 && parts[2] === 'content')) {
          if (!insc.content) {
            return fail(req, res, 413, 'CONTENT_OVERSIZED_NOT_STORED');
          }
          // Raw inscribed bytes: exact content-type only when it is
          // a bare type/subtype, CSP sandbox so inscribed HTML can
          // never run in the gateway/portal origin.
          const ct = safeContentType(insc.contentType);
          const headers = {
            'content-type': ct, 'content-length': insc.content.length,
            'x-content-type-options': 'nosniff',
            'cache-control': 'no-store',
            'content-security-policy': 'sandbox', vary: 'Origin',
            'x-kat-inscription-id': id,
            'x-kat-content-sha256': insc.sha256,
          };
          headers['access-control-allow-origin'] = '*';
          const origin = req.headers.origin;
          if (origin && originAllowed(origin, cfg.origins)) {
            headers['access-control-allow-origin'] = origin;
            headers['access-control-allow-methods'] = 'GET, OPTIONS';
            headers['access-control-allow-headers'] = 'Content-Type';
          }
          res.writeHead(200, headers);
          return res.end(insc.content);
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          inscription: indexer.inscriptionView(insc, { withContent: true }),
        });
      }
      if (parts[0] === 'inscriptions' && parts.length === 1) {
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...(indexer.allInscriptions
            ? indexer.allInscriptions()
            : { inscriptionCount: 0, inscriptions: [],
                inscriptionsTruncated: false }),
        });
      }
      if ((parts[0] === 'domains' || parts[0] === 'names')
          && parts.length === 1) {
        let cap = 100;
        let namespace;
        try {
          const params = new URL(req.url, 'http://127.0.0.1')
            .searchParams;
          const raw = params.get('limit');
          if (raw !== null && /^\d{1,3}$/.test(raw)) {
            cap = Math.min(100, Math.max(1, Number(raw)));
          }
          const nsRaw = params.get('ns');
          if (nsRaw !== null) namespace = nsRaw.toLowerCase();
        } catch { /* default cap */ }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.listKatDomains(cap, namespace),
        });
      }
      if ((parts[0] === 'domain' || parts[0] === 'resolve')
          && parts.length === 2) {
        const domain = indexer.resolveKatDomain(parts[1]);
        if (!domain) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_DOMAIN_NAME', ...label(),
            reason: normalizeKatDomainLookup(parts[1]).reason });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...domain,
        });
      }
      /* Domain share pages (2026-12-27): crawler-readable OG /
       * Twitter card page from the indexer's site record, then
       * a human redirect to the portal domain view. The image
       * subroute serves the site's first image (data: bytes,
       * the SVG site itself, or inscription content) so the
       * card image URL always resolves on this gateway. */
      if (parts[0] === 's' && parts.length === 2
          && parts[1] === 'card') {
        const card = Buffer.from(SHARE_CARD_WEBP_B64, 'base64');
        res.writeHead(200, {
          'content-type': 'image/webp',
          'content-length': card.length,
          'x-content-type-options': 'nosniff',
          'cache-control': 'no-store',
          'content-security-policy': 'sandbox',
          'access-control-allow-origin': '*',
          vary: 'Origin',
        });
        return res.end(card);
      }
      if (parts[0] === 's' && parts.length === 2) {
        const domain = indexer.resolveKatDomain(parts[1]);
        if (!domain) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_DOMAIN_NAME', ...label(),
            reason: normalizeKatDomainLookup(parts[1]).reason });
        }
        const page = buildDomainSharePage(domain, {
          portal: cfg.sharePortalBase || 'https://8ie8ieengine.xyz',
          gateway: cfg.shareGatewayBase
            || 'https://gateway.8ie8ieengine.xyz' });
        res.writeHead(200, {
          'content-type': 'text/html;charset=utf-8',
          'content-length': Buffer.byteLength(page),
          'x-content-type-options': 'nosniff',
          'cache-control': 'no-store',
          'content-security-policy': "default-src 'none'; "
            + "script-src 'unsafe-inline'; "
            + "style-src 'unsafe-inline'; img-src https: data:; "
            + "base-uri 'none'; form-action 'none'",
          vary: 'Origin', 'x-kat-share-domain': domain.name,
        });
        return res.end(page);
      }
      if (parts[0] === 's' && parts.length === 3
          && parts[2] === 'image') {
        const domain = indexer.resolveKatDomain(parts[1]);
        if (!domain) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_DOMAIN_NAME', ...label(),
            reason: normalizeKatDomainLookup(parts[1]).reason });
        }
        const img = siteShareImageBytes(domain, indexer);
        if (!img) return fail(req, res, 404, 'NO_SITE_IMAGE');
        if (img.redirect) {
          res.writeHead(302, {
            location: img.redirect,
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          });
          return res.end();
        }
        res.writeHead(200, {
          'content-type': img.contentType,
          'content-length': img.body.length,
          'x-content-type-options': 'nosniff',
          'cache-control': 'no-store',
          'content-security-policy': 'sandbox',
          'access-control-allow-origin': '*',
          vary: 'Origin', 'x-kat-share-domain': domain.name,
        });
        return res.end(img.body);
      }
      if (parts[0] === 'katlas' && parts[1] === 'status'
          && parts.length === 2) {
        return send(req, res, 200, {
          ok: true, ...label(), ...indexer.katlasStatus(),
        });
      }
      if (parts[0] === 'katlas' && parts[1] === 'plot'
          && parts.length === 3) {
        if (!/^\d{1,8}$/.test(parts[2])) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_PLOT', ...label() });
        }
        const view = indexer.katlasPlot(Number(parts[2]));
        if (!view) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_PLOT', ...label() });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height, ...view,
        });
      }
      if (parts[0] === 'katlas' && parts[1] === 'district'
          && parts.length === 4) {
        if (!/^-?\d{1,3}$/.test(parts[2]) || !/^-?\d{1,3}$/.test(parts[3])) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_DISTRICT', ...label() });
        }
        const view = indexer.katlasDistrict(Number(parts[2]), Number(parts[3]));
        if (!view) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_DISTRICT', ...label() });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height, ...view,
        });
      }
      if (parts[0] === 'katlas' && parts[1] === 'build'
          && parts.length === 3) {
        if (!/^\d{1,8}$/.test(parts[2])) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_PLOT', ...label() });
        }
        const build = indexer.katlasBuild(Number(parts[2]));
        if (!build) {
          return send(req, res, 404, { ok: false,
            error: 'NO_BUILD', ...label() });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height, ...build,
        });
      }
      if (parts[0] === 'katlas' && parts[1] === 'map'
          && parts.length === 2) {
        const params = new URL(req.url, 'http://127.0.0.1').searchParams;
        const num = (k) => {
          const v = params.get(k);
          return v !== null && /^\d{1,5}$/.test(v) ? Number(v) : null;
        };
        const rect = { x0: num('x0'), y0: num('y0'),
          x1: num('x1'), y1: num('y1') };
        if (Object.values(rect).some((v) => v === null)) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_RECT', ...label() });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.katlasMap(rect),
        });
      }
      if (parts[0] === 'katlas' && parts[1] === 'owner'
          && parts.length === 3) {
        const address = parts[2];
        if (!ADDRESS_RE.test(address)) {
          return send(req, res, 400, { ok: false,
            error: 'BAD_ADDRESS', ...label() });
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.katlasOwner(address),
        });
      }
      if (parts[0] === 'runes' && parts.length === 1) {
        const runes = indexer.listRunes();
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          runeCount: runes.length, runes,
        });
      }
      if (parts[0] === 'rune' && parts.length === 2) {
        const rune = indexer.getRune(parts[1]);
        if (!rune) return fail(req, res, 404, 'RUNE_NOT_FOUND');
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height, rune,
        });
      }
      if (parts[0] === 'address' && parts.length === 3
          && parts[2] === 'runes') {
        const address = parts[1];
        if (!ADDRESS_RE.test(address)) {
          return fail(req, res, 400, 'BAD_ADDRESS');
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.addressRunes(address),
        });
      }
      if (parts[0] === 'address' && parts.length === 3
          && parts[2] === 'domains') {
        const address = parts[1];
        if (!ADDRESS_RE.test(address)) {
          return fail(req, res, 400, 'BAD_ADDRESS');
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.addressKatDomains(address),
        });
      }
      if (parts[0] === 'address' && parts.length === 3
          && parts[2] === 'inscriptions') {
        const address = parts[1];
        if (!ADDRESS_RE.test(address)) {
          return fail(req, res, 400, 'BAD_ADDRESS');
        }
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...(indexer.addressInscriptions
            ? indexer.addressInscriptions(address)
            : { address, inscriptionCount: 0, inscriptions: [],
                inscriptionsTruncated: false }),
        });
      }
      return fail(req, res, 404, 'NOT_FOUND');
    } catch (e) {
      return fail(req, res, 502, 'UPSTREAM_UNAVAILABLE');
    }
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      try { fail(req, res, 502, 'UPSTREAM_UNAVAILABLE'); } catch { /* closed */ }
    });
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;

  return {
    server, indexer, rpc, markets,
    async start() {
      await indexer.syncOnce();
      timer = setInterval(() => {
        indexer.syncOnce().then(() => markets.refresh()).catch(() => {});
      }, cfg.pollMs);
      timer.unref();
      // Port auto-detect: if the chosen port is held by another
      // program (e.g. superbot.exe held 18787), try the next ports
      // instead of failing - and NEVER kill the holder. Port 0
      // (tests) keeps single-try ephemeral behaviour.
      const firstPort = cfg.port;
      const attempts = firstPort === 0 ? 1 : 10;
      let lastErr = null;
      for (let i = 0; i < attempts; i++) {
        const tryPort = firstPort === 0 ? 0 : firstPort + i;
        try {
          await new Promise((res2, rej) => {
            const onErr = (e) => { server.removeListener('listening', onOk); rej(e); };
            const onOk = () => { server.removeListener('error', onErr); res2(); };
            server.once('error', onErr);
            server.once('listening', onOk);
            server.listen(tryPort, '127.0.0.1');
          });
          cfg.port = server.address().port;
          if (cfg.port !== firstPort) {
            console.log(`gateway port ${firstPort} was busy - using ${cfg.port} instead `
              + '(holder left untouched)');
          }
          return server.address();
        } catch (e) {
          lastErr = e;
          if (e.code !== 'EADDRINUSE') throw e;
          console.log(`gateway port ${tryPort} is held by another program - trying next`);
        }
      }
      throw lastErr;
    },
    async stop() {
      if (timer) clearInterval(timer);
      await new Promise((res2) => server.close(res2));
    },
  };
}

const isMain = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const cfg = configFromEnv();
  const gw = createGateway(cfg);
  gw.start().then((addr) => {
    // No credentials, no cookie path contents: bind + label only.
    console.log(`kat testnet gateway (local read-only proof) `
      + `http://127.0.0.1:${addr.port} chain=${gw.indexer.chain || 'UNKNOWN'} `
      + `indexer=${gw.indexer.state} height=${gw.indexer.height}`);
    console.log('Public deployment still needs host/TLS/auth/persistent '
      + 'indexer/outside audit. Ctrl-C to stop.');
  }).catch((e) => {
    console.error('gateway failed to start:', e.message);
    process.exit(1);
  });
  process.on('SIGINT', () => gw.stop().then(() => process.exit(0)));
  process.on('SIGTERM', () => gw.stop().then(() => process.exit(0)));
}
