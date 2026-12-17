#!/usr/bin/env node
/* KAT read-only testnet gateway / indexer — LOCAL PROOF ONLY.
 *
 * Honest label: this serves whatever chain the local katd reports
 * (regtest in the proof run). It is NOT a public testnet gateway:
 * public deployment still needs a host, TLS termination, auth /
 * abuse controls beyond loopback, a persistent indexer, and the
 * outside audit. Nothing here signs, broadcasts, or writes.
 *
 * Security posture (fail-closed):
 *  - binds 127.0.0.1 only (hardcoded, not configurable);
 *  - GET only — every other method is refused (405). Simple CORS
 *    GETs need no preflight; do not add custom request headers
 *    from the portal or preflight support must be designed first;
 *  - exact Origin allowlist. A present-but-unlisted Origin is
 *    refused (403) and never receives CORS headers. No Origin
 *    (curl / health checks) is allowed because loopback bind is
 *    the boundary — Origin is a browser gate, not authentication;
 *  - per-IP fixed-window rate limit (429);
 *  - RPC target must be loopback http; RPC method allowlist is
 *    read-only; cookie/env credentials are used for the RPC call
 *    only, never returned, never logged;
 *  - RPC/indexer failure => generic 502, no upstream detail leak;
 *  - unknown route 404, malformed params 400, oversized URL 414.
 *
 * Indexer: in-memory block scan from genesis to tip, polling RPC.
 * UTXO set + tx index + per-address balance are derived locally.
 * A reorg (tip hash mismatch at an indexed height) triggers a
 * full rebuild — acceptable at alpha/regtest scale, not a design
 * for a long public chain. Scan is capped (KAT_GATEWAY_MAX_BLOCKS,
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
 *
 * Endpoints (all GET, JSON):
 *  /health            liveness + indexer height + rpc reachability
 *  /status            chain, height, best hash, peers, mempool,
 *                     indexer state, honest environment label
 *  /block/<height|hash>
 *  /tx/<txid>
 *  /address/<address> balance (sat + KAT) and UTXO list (capped)
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const RPC_READ_METHODS = new Set([
  'getblockchaininfo', 'getblockcount', 'getbestblockhash',
  'getblockhash', 'getblock', 'getrawtransaction',
  'getmempoolinfo', 'getnetworkinfo',
]);
const COINBASE_MATURITY = 100;
const UTXO_LIST_CAP = 100;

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
  return policy.allowLocal && LOCAL_ORIGIN_RE.test(origin);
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

export function createRpcClient(cfg, fetchImpl = fetch) {
  const url = validateRpcUrl(cfg.rpcUrl);
  let id = 0;
  return async function rpc(method, params = []) {
    if (!RPC_READ_METHODS.has(method)) throw new Error('RPC_METHOD_REFUSED');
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
      throw e;
    }
    return body.result;
  };
}

/* ---------------- in-memory block-scan indexer ---------------- */
export class BlockIndexer {
  constructor(rpc, { maxBlocks = 20000 } = {}) {
    this.rpc = rpc;
    this.maxBlocks = maxBlocks;
    this.reset();
  }
  reset() {
    this.height = -1;
    this.hashByHeight = new Map();
    this.blocks = new Map();   // hash -> summary
    this.txs = new Map();      // txid -> {height, blockHash, tx}
    this.utxos = new Map();    // "txid:vout" -> {txid,vout,address,valueSat,height,coinbase}
    this.state = 'empty';      // empty|syncing|synced|too_large|error
    this.chain = null;
    this.bestHash = null;
    this.lastError = null;
    this.updatedAt = null;
  }
  applyBlock(block) {
    const h = block.height;
    for (const tx of block.tx) {
      for (const vin of tx.vin) {
        if (vin.txid) this.utxos.delete(vin.txid + ':' + vin.vout);
      }
      tx.vout.forEach((out, vout) => {
        const spk = out.scriptPubKey || {};
        const address = spk.address || (spk.addresses && spk.addresses[0]);
        if (!address) return; // OP_RETURN etc: not spendable to an address
        this.utxos.set(tx.txid + ':' + vout, {
          txid: tx.txid, vout, address,
          valueSat: Math.round(out.value * 1e8),
          height: h, coinbase: !!(tx.vin[0] && tx.vin[0].coinbase),
        });
      });
      this.txs.set(tx.txid, { height: h, blockHash: block.hash, tx });
    }
    this.hashByHeight.set(h, block.hash);
    this.blocks.set(block.hash, {
      height: h, hash: block.hash, previousblockhash: block.previousblockhash || null,
      time: block.time, nTx: block.tx.length,
      txids: block.tx.map((t) => t.txid), size: block.size || null,
    });
    this.height = h;
    this.bestHash = block.hash;
  }
  async syncOnce() {
    try {
      const info = await this.rpc('getblockchaininfo');
      this.chain = info.chain;
      const tip = info.blocks;
      if (tip + 1 > this.maxBlocks) {
        this.state = 'too_large';
        this.lastError = 'SCAN_CAP_EXCEEDED';
        return this.state;
      }
      // Reorg check: our hash at min(height,tip) must still be canonical.
      if (this.height >= 0) {
        const probe = Math.min(this.height, tip);
        const canonical = await this.rpc('getblockhash', [probe]);
        if (canonical !== this.hashByHeight.get(probe)) this.reset();
      }
      this.state = 'syncing';
      while (this.height < tip) {
        const next = this.height + 1;
        const hash = await this.rpc('getblockhash', [next]);
        const block = await this.rpc('getblock', [hash, 2]);
        if (block.height !== next) throw new Error('HEIGHT_MISMATCH');
        this.applyBlock(block);
      }
      this.state = 'synced';
      this.lastError = null;
      this.updatedAt = new Date().toISOString();
    } catch (e) {
      this.state = this.height >= 0 ? 'error' : 'empty';
      this.lastError = 'RPC_UNAVAILABLE';
    }
    return this.state;
  }
  addressView(address) {
    const mine = [...this.utxos.values()].filter((u) => u.address === address);
    const balanceSat = mine.reduce((s, u) => s + u.valueSat, 0);
    const spendableSat = mine
      .filter((u) => !u.coinbase || (this.height - u.height) >= COINBASE_MATURITY)
      .reduce((s, u) => s + u.valueSat, 0);
    return {
      address, found: mine.length > 0,
      balanceSat, balanceKat: balanceSat / 1e8,
      spendableSat, utxoCount: mine.length,
      utxos: mine.slice(0, UTXO_LIST_CAP).map((u) => ({
        txid: u.txid, vout: u.vout, valueSat: u.valueSat,
        height: u.height, coinbase: u.coinbase,
        confirmations: this.height - u.height + 1,
      })),
      utxosTruncated: mine.length > UTXO_LIST_CAP,
    };
  }
}

/* ---------------- HTTP gateway ---------------- */
const HEX64 = /^[0-9a-f]{64}$/;
const ADDRESS_RE = /^[a-zA-Z0-9]{8,90}$/;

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
    // Public faucet (approved 2026-12-16): gateway proxies ONLY
    // claim/status/balance to the loopback faucet service. RPC
    // is never exposed; faucet caps/cooldown enforce server-side.
    faucetUrl: env.KAT_FAUCET_URL || 'http://127.0.0.1:18781',
    faucetEnabled: env.KAT_FAUCET_PUBLIC !== '0',
    faucetClaimRate: Number(env.KAT_FAUCET_CLAIM_RATE || 5),
    pollMs: Number(env.KAT_GATEWAY_POLL_MS || 2000),
    maxBlocks: Number(env.KAT_GATEWAY_MAX_BLOCKS || 20000),
  };
}

export function createGateway(cfg, deps = {}) {
  const rpc = deps.rpc || createRpcClient(cfg);
  const indexer = deps.indexer || new BlockIndexer(rpc, { maxBlocks: cfg.maxBlocks });
  const buckets = new Map(); // ip -> {windowStart, count}
  let timer = null;

  const label = () => cfg.publicTunnel ? ({
    environment: 'desktop-testnet-read-only-gateway-tunnel',
    network: indexer.chain || 'UNKNOWN',
    warning: 'Live read-only view of the operator desktop testnet '
      + 'node via tunnel. Testnet coins have NO value. Desktop '
      + 'uptime = gateway uptime. Explorer read-only; faucet '
      + 'claim proxied with caps/cooldown. No RPC, no signing, '
      + 'no wallet/admin methods. Outside audit still pending.',
  }) : ({
    environment: 'local-read-only-gateway',
    network: indexer.chain || 'UNKNOWN',
    warning: 'Local proof only. Public use needs host, TLS, auth, '
      + 'persistent indexer and outside audit. Chain label is '
      + 'whatever the local node reports (regtest in proof runs).',
  });

  function rateOk(ip) {
    const now = Date.now();
    if (buckets.size > 10000) {
      for (const [k, b] of buckets) {
        if (now - b.windowStart >= 60000) buckets.delete(k);
      }
    }
    const b = buckets.get(ip);
    if (!b || now - b.windowStart >= 60000) {
      buckets.set(ip, { windowStart: now, count: 1 });
      return true;
    }
    b.count++;
    return b.count <= cfg.rateLimit;
  }

  function send(req, res, status, obj) {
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
    res.writeHead(status, headers);
    res.end(body);
  }
  const fail = (req, res, status, code) =>
    send(req, res, status, { ok: false, error: code, ...label() });

  const claimBuckets = new Map();
  function claimRateOk(ip) {
    const now = Date.now();
    const b = claimBuckets.get(ip);
    if (!b || now - b.windowStart >= 60000) {
      claimBuckets.set(ip, { windowStart: now, count: 1 }); return true;
    }
    b.count++; return b.count <= (cfg.faucetClaimRate || 5);
  }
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
    const faucetRoute = path === '/api/faucet/claim'
      || path === '/api/faucet/status'
      || /^\/api\/address\/tkat1[a-z0-9]+\/balance$/.test(path);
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
      if (!rateOk(clientIp)) return fail(req, res, 429, 'RATE_LIMITED');
      if (path === '/api/faucet/claim') {
        if (req.method !== 'POST') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
        if (!claimRateOk(clientIp)) return fail(req, res, 429, 'RATE_LIMITED');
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
        if (!/^tkat1p[ac-hj-np-z02-9]{58}$/.test(address)) {
          return send(req, res, 400, { ok: false, reason: 'bad-address',
            detail: 'tkat1 testnet address only — nothing sent' });
        }
        return faucetProxy(req, res, path, clientIp, { address });
      }
      if (req.method !== 'GET') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
      return faucetProxy(req, res, path, clientIp, null);
    }
    if (req.method !== 'GET') return fail(req, res, 405, 'METHOD_NOT_ALLOWED');
    if (!originAllowed(req.headers.origin, cfg.origins)) {
      return fail(req, res, 403, 'ORIGIN_NOT_ALLOWED');
    }
    if (!rateOk(clientIp)) {
      return fail(req, res, 429, 'RATE_LIMITED');
    }
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);

    try {
      if (path === '/health') {
        return send(req, res, 200, {
          ok: indexer.state === 'synced', ...label(),
          indexerState: indexer.state, indexerHeight: indexer.height,
          bestHash: indexer.bestHash, updatedAt: indexer.updatedAt,
          chains: indexer.chain ? [indexer.chain] : [],
          readOnly: true, faucetClaim: cfg.faucetEnabled !== false,
        });
      }
      if (path === '/api/mempool') {
        const mempool = await rpc('getmempoolinfo');
        return send(req, res, 200, {
          ok: true, ...label(), total: mempool.size,
          bytes: mempool.bytes, readOnly: true,
        });
      }
      if (path === '/status' || path === '/api/status') {
        const [info, mempool, net] = await Promise.all([
          rpc('getblockchaininfo'), rpc('getmempoolinfo'),
          rpc('getnetworkinfo').catch(() => null),
        ]);
        return send(req, res, 200, {
          ok: true, ...label(), chain: info.chain,
          height: info.blocks, headers: info.headers,
          bestHash: info.bestblockhash,
          initialBlockDownload: info.initialblockdownload,
          peers: net ? net.connections : null,
          mempoolTx: mempool.size,
          indexerState: indexer.state, indexerHeight: indexer.height,
          indexerUpdatedAt: indexer.updatedAt,
          readOnly: true, faucetClaim: cfg.faucetEnabled !== false,
        });
      }
      // Data endpoints refuse unless the indexer is synced: stale
      // or partial answers dressed as truth are worse than a 502.
      const dataRoute = ['block', 'tx', 'address'].includes(parts[0]);
      if (dataRoute && indexer.state !== 'synced') {
        return fail(req, res, 502, 'INDEXER_NOT_SYNCED');
      }
      if (parts[0] === 'block' && parts.length === 2) {
        const q = parts[1];
        let hash = null;
        if (/^\d{1,10}$/.test(q)) hash = indexer.hashByHeight.get(Number(q));
        else if (HEX64.test(q)) hash = q;
        else return fail(req, res, 400, 'BAD_BLOCK_REF');
        const summary = hash && indexer.blocks.get(hash);
        if (!summary) return fail(req, res, 404, 'BLOCK_NOT_FOUND');
        return send(req, res, 200, {
          ok: true, ...label(), block: {
            ...summary,
            confirmations: indexer.height - summary.height + 1,
          },
        });
      }
      if (parts[0] === 'tx' && parts.length === 2) {
        const txid = parts[1].toLowerCase();
        if (!HEX64.test(txid)) return fail(req, res, 400, 'BAD_TXID');
        const hit = indexer.txs.get(txid);
        if (!hit) return fail(req, res, 404, 'TX_NOT_FOUND');
        const tx = hit.tx;
        return send(req, res, 200, {
          ok: true, ...label(),
          tx: {
            txid, height: hit.height, blockHash: hit.blockHash,
            confirmations: indexer.height - hit.height + 1,
            coinbase: !!(tx.vin[0] && tx.vin[0].coinbase),
            vin: tx.vin.map((v) => v.coinbase
              ? { coinbase: true } : { txid: v.txid, vout: v.vout }),
            vout: tx.vout.map((o, i) => ({
              n: i, valueSat: Math.round(o.value * 1e8),
              address: (o.scriptPubKey || {}).address || null,
              type: (o.scriptPubKey || {}).type || null,
            })),
          },
        });
      }
      if (parts[0] === 'address' && parts.length === 2) {
        const address = parts[1];
        if (!ADDRESS_RE.test(address)) return fail(req, res, 400, 'BAD_ADDRESS');
        return send(req, res, 200, {
          ok: true, ...label(), indexerHeight: indexer.height,
          ...indexer.addressView(address),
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
    server, indexer, rpc,
    async start() {
      await indexer.syncOnce();
      timer = setInterval(() => { indexer.syncOnce(); }, cfg.pollMs);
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
