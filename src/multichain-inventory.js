// Multi-chain asset inventory: read-only, domain-separated worker model.
// No RPC endpoint is configured here and no keys/signing exist in this
// module. A worker may only answer an inventory query for its own chain;
// anything else is discarded and the chain stays UNKNOWN.
export const INVENTORY_CHAINS = Object.freeze([
  Object.freeze({ id: 'kat', name: 'KAT', symbol: 'KAT', protocol: 'KATORDINALS · KAT Runes' }),
  Object.freeze({ id: 'bitcoin', name: 'Bitcoin', symbol: 'BTC', protocol: 'Ordinals · Runes' }),
  Object.freeze({ id: 'litecoin', name: 'Litecoin', symbol: 'LTC', protocol: 'LiteScribe' }),
  Object.freeze({ id: 'fractal', name: 'Fractal Bitcoin', symbol: 'FB', protocol: 'Ordinals' }),
  Object.freeze({ id: 'dogecoin', name: 'Dogecoin', symbol: 'DOGE', protocol: 'Doginals' }),
  Object.freeze({ id: 'tezos', name: 'Tezos', symbol: 'XTZ', protocol: 'Objkt NFTs' }),
  // Robinhood Chain is exploration only in the ecosystem record: never
  // presented as deployed, no RPC, no balance — UNKNOWN by construction.
  Object.freeze({ id: 'robinhood', name: 'Robinhood Chain',
    symbol: 'EXPLORATION ONLY', protocol: 'NFT collections · not deployed',
    explorationOnly: true, deployed: false }),
]);

const unknown = (chain, reason) => Object.freeze({
  chain, status: 'UNKNOWN', balance: 'UNKNOWN', assets: 'UNKNOWN',
  readOnly: true, signing: false, reason,
  explorationOnly: chain === 'robinhood',
  deployed: chain === 'robinhood' ? false : null,
});

// One isolated channel per chain. workerFactory(chain) must return a
// Worker-like {postMessage, terminate, onmessage setter}; latency or a
// crash in one channel can never block or contaminate another, and the
// main KAT ledger path is never touched by external-chain queries.
export function createInventoryCoordinator({ workerFactory = null, timeoutMs = 4000 } = {}) {
  let seq = 0;
  async function queryChain(chain) {
    if (!INVENTORY_CHAINS.some(c => c.id === chain))
      return unknown(String(chain), 'CHAIN_NOT_ALLOWED');
    if (typeof workerFactory !== 'function')
      return unknown(chain, 'WORKER_UNAVAILABLE');
    const requestId = 'inv-' + (++seq) + '-' + chain;
    let worker;
    try { worker = workerFactory(chain); }
    catch { return unknown(chain, 'WORKER_UNAVAILABLE'); }
    if (!worker || typeof worker.postMessage !== 'function') {
      try { worker?.terminate?.(); } catch {}
      return unknown(chain, 'WORKER_UNAVAILABLE');
    }
    return await new Promise(resolve => {
      let settled = false;
      const finish = result => {
        if (settled) return; settled = true;
        clearTimeout(timer);
        try { worker.terminate?.(); } catch {}
        resolve(result);
      };
      const timer = setTimeout(
        () => finish(unknown(chain, 'WORKER_TIMEOUT')), timeoutMs);
      worker.onmessage = event => {
        const d = event?.data;
        // Domain separation: a response is accepted only for the exact
        // chain + request this channel issued, read-only, unsigned.
        if (!d || d.type !== 'inventory-result' || d.chain !== chain ||
            d.requestId !== requestId || d.readOnly !== true ||
            d.signing !== false)
          return finish(unknown(chain, 'RESPONSE_REJECTED'));
        // No live RPC is configured in this build: a worker claiming a
        // balance without a verified source is never believed.
        if (d.status !== 'UNKNOWN' || d.source !== 'simulation')
          return finish(unknown(chain, 'UNVERIFIED_SOURCE'));
        finish(unknown(chain, d.reason || 'NO_RPC_CONFIGURED'));
      };
      worker.onerror = () => finish(unknown(chain, 'WORKER_ERROR'));
      try {
        worker.postMessage(Object.freeze({
          type: 'inventory-query', chain, requestId,
          readOnly: true, signing: false,
        }));
      } catch { finish(unknown(chain, 'WORKER_ERROR')); }
    });
  }
  return Object.freeze({
    chains: INVENTORY_CHAINS,
    readOnly: true,
    signing: false,
    // Signing does not exist in this sub-view; refuse by construction.
    sign: () => Object.freeze({ ok: false, code: 'READ_ONLY_NO_SIGNING' }),
    queryChain,
    // Parallel per-chain channels: total latency is the slowest chain,
    // never the sum, and one hung chain resolves UNKNOWN on timeout.
    queryAll: () => Promise.all(INVENTORY_CHAINS.map(c => queryChain(c.id))),
  });
}
