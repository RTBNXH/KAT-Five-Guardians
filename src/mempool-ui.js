/* KAT Mempool panel redesign (2026-12-26): mempool.space-style
 * layout language, KAT testnet data only. Fee reference is Ivan's
 * testnet target $0.01/KAT (a penny) \u2014 target only, not a market
 * price, no guarantee; testnet KAT has no market value. No mempool.space branding. Every value is
 * LIVE from the gateway, last-known + STALE, or UNKNOWN — nothing
 * is invented. Source of truth for the portal's Mempool panel;
 * tools/build-website.mjs embeds this file verbatim.
 *
 * Gateway data actually used (tools/testnet-gateway.mjs):
 *  /api/mempool -> total, bytes, usage, maxMempool,
 *    minRelayFeeSatPerVb, mempoolMinFeeSatPerVb, totalVsize,
 *    totalFeeSat, feeRate{min,max,median}, buckets[],
 *    projectedBlocks[3]{medianFeeRate,minFeeRate,maxFeeRate,
 *    totalFeeSat,txCount,totalVsize,fillPct},
 *    feeEstimate.tiers[economy|normal|fast]{satPerVb,targetBlocks},
 *    txs[]{txid,vsize,feeSat,feeRate,ancestorFeeRate,time,
 *    bip125Replaceable}  (NOTE: the feed carries no output
 *    totals; the Recent Transactions rows enrich the visible page
 *    via /tx/<txid> -> tx.totalOutSat / vout sum, cached by txid.
 *    A row whose detail fetch fails keeps UNKNOWN + the reason.)
 *  /status -> difficulty (maybe), height, mempoolTx, targetSeconds,
 *    chain, bestHash
 *  /block/0 -> block.hash (genesis identity check, throttled 5 min:
 *    VERIFIED only when hash == the locked KAT genesis constant
 *    AND chain == 'test' AND bestHash/height are consistent)
 *  /blocks?limit=50 (+ ?before=<height> pagination, bounded
 *    12 pages / 5 min) -> 144-block + 24h window stats computed
 *    client-side from live blocks; /block/<h> + /block/<h-10>
 *    difficulty -> DigiShield change vs 10 blocks ago.
 *  /api/presence -> light_clients_online (mp-net-light).
 *  gateway2 /network (seed connections if served) else peer
 *    total with in/out split honestly UNKNOWN.
 * NOT exposed: RBF replacement events. UNKNOWN only when the
 * gateway is truly unreachable / a field is truly absent.
 */
(function () {
  'use strict';
  var TARGET_SEC = 150; // KAT block target (DigiShield per-block)
  var PAGE = 10;

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function fmtRate(r) { r = num(r); return r === null ? 'UNKNOWN'
    : (Math.round(r * 10) / 10).toString(); }
  function kat(sat) { sat = num(sat); return sat === null ? 'UNKNOWN'
    : (sat / 1e8).toFixed(8).replace(/0+$/, '').replace(/\.$/, '.0'); }
  function ago(t, now) { t = num(t); if (t === null) return 'UNKNOWN';
    var s = Math.max(0, Math.round(now / 1000 - t));
    if (s < 60) return s + 's ago';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    return Math.round(s / 3600) + ' h ago'; }
  function fmtInt(n) { n = num(n); return n === null ? 'UNKNOWN'
    : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function truncTxid(id) { id = String(id || '');
    return id.length > 20 ? id.slice(0, 10) + '…' + id.slice(-6) : id; }
  function rateOf(t) { return num(t.ancestorFeeRate) !== null
    ? num(t.ancestorFeeRate) : num(t.feeRate); }
  function bandOf(r) { return r === null ? 'low'
    : r >= 5 ? 'high' : r >= 2 ? 'med' : 'low'; }
  var BAND_COLOR = { low: '#2fbf8f', med: '#f5a623', high: '#e8323a' };
  var BAND_LABEL = { all: 'All', low: 'Under 2 Katoshi/vB',
    med: '2-5 Katoshi/vB', high: '5+ Katoshi/vB' };
  /* Display unit (Ivan 2026-12-29): 1 KAT = 100,000,000 Katoshi.
   * KAT fee rates read Katoshi/vB; external BTC/FB views keep sat per vB.
   * Internal field names (feeSat, satPerVb, ...) are unchanged. */
  function feeUnit() {
    return !state || state.netKey === 'kat-testnet' ? 'Katoshi' : 'sat'; }
  function bandLabel(k) {
    return k === 'all' ? 'All'
      : BAND_LABEL[k].replace('Katoshi', feeUnit()); }
  var BLOCK_REWARD_KAT = 12.375, HALVING_HEIGHT = 840000;
  /* Testnet premine coinbase payout address (DeWayn, on file
   * 2026-12-16): blocks paying it are the anchor's blocks. */
  var PREMINE_TKAT = 'tkat1pq78g5yzw72v239uq4wpl32q6cswkdje5tj40tzve0uqqkj4jv54qrwvl0a';

  /* ---- pure view models (unit-tested in tests/mempool-ui.mjs) ---- */
  function projectedCubes(mp) {
    var blocks = mp && Array.isArray(mp.projectedBlocks)
      ? mp.projectedBlocks : [];
    return blocks.slice(0, 3).map(function (b, i) {
      var mins = (i + 1) * TARGET_SEC / 60;
      return { index: i,
        label: b.label || (i === 0 ? 'Next block' : 'Block +' + i),
        median: num(b.medianFeeRate), lo: num(b.minFeeRate),
        hi: num(b.maxFeeRate), totalFeeKat: kat(b.totalFeeSat),
        txCount: num(b.txCount) || 0, vsize: num(b.totalVsize) || 0,
        fillPct: num(b.fillPct),
        etaText: 'In ~' + (mins % 1 ? mins.toFixed(1) : mins) + ' min' };
    });
  }
  /* Client mirror of the gateway's projected-block packing
   * (buildMempoolView): ancestor-feerate order (the node's own
   * verbose fees.ancestor/ancestorsize, served per tx), greedy
   * fill of 1,000,000 vB per block, an oversize tx is SKIPPED
   * (not a cut) so membership is not a contiguous slice. Used by
   * the cube drill so member lists match the gateway's counts. */
  var BLOCK_VSIZE_CAP = 1000000;
  function packProjected(txs) {
    var sorted = (Array.isArray(txs) ? txs.slice() : []).sort(
      function (a, b) { return (rateOf(b) || 0) - (rateOf(a) || 0); });
    var blocks = [], rest = sorted;
    for (var i = 0; i < 3; i++) {
      var picked = [], v = 0;
      for (var j = 0; j < rest.length; j++) {
        var t = rest[j], tv = num(t.vsize) || 0;
        if (v + tv > BLOCK_VSIZE_CAP && picked.length) continue;
        picked.push(t); v += tv;
        if (v >= BLOCK_VSIZE_CAP) break;
      }
      var ids = {}; picked.forEach(function (t) { ids[t.txid] = 1; });
      rest = rest.filter(function (t) { return !ids[t.txid]; });
      blocks.push({ index: i, members: picked, txCount: picked.length,
        totalVsize: v });
      if (!rest.length) break;
    }
    return blocks;
  }
  function confirmedCubes(blocks, now) {
    var list = Array.isArray(blocks) ? blocks : [];
    return list.slice(0, 6).map(function (b) {
      return { height: num(b.height), nTx: num(b.nTx),
        timeAgo: ago(b.time, now),
        miner: typeof b.miner === 'string' && b.miner ? b.miner : null };
    });
  }
  function feeTiers(mp) {
    var tiers = mp && mp.feeEstimate && Array.isArray(mp.feeEstimate.tiers)
      ? mp.feeEstimate.tiers : [];
    function byId(id) { for (var i = 0; i < tiers.length; i++)
      if (tiers[i].id === id) return num(tiers[i].satPerVb); return null; }
    var floor = num(mp && mp.minRelayFeeSatPerVb);
    if (floor === null) floor = num(mp && mp.mempoolMinFeeSatPerVb);
    return [
      { id: 'none', label: 'No Priority', satPerVb: floor,
        sub: 'node relay floor' },
      { id: 'low', label: 'Low Priority', satPerVb: byId('economy'),
        sub: 'economy · ~3 blocks' },
      { id: 'med', label: 'Medium Priority', satPerVb: byId('normal'),
        sub: 'normal · ~2 blocks' },
      { id: 'high', label: 'High Priority', satPerVb: byId('fast'),
        sub: 'fast · next block' }];
  }
  function difficultyView(st, blocks, now) {
    var target = num(st && st.targetSeconds) || TARGET_SEC;
    var cur = num(st && st.difficulty);
    var change = num(st && st.difficultyChangePct);
    if (change === null) change = num(st && st.difficultyChange);
    /* DigiShield change vs 10 blocks ago, computed from live
     * /block difficulty (st.difficultyPrev10, fetched in pollKat)
     * or a difficulty-carrying block list. Never invented. */
    var prev10 = num(st && st.difficultyPrev10);
    var list0 = Array.isArray(blocks) ? blocks : [];
    if (prev10 === null && list0.length > 10)
      prev10 = num(list0[10] && list0[10].difficulty);
    if (change === null && cur !== null && prev10 !== null && prev10 > 0)
      change = Math.round((cur / prev10 - 1) * 10000) / 100;
    var list = Array.isArray(blocks) ? blocks : [];
    var avg = null;
    if (list.length > 1) {
      var span = num(list[0].time) !== null && num(list[list.length - 1].time) !== null
        ? list[0].time - list[list.length - 1].time : null;
      if (span !== null && span > 0) avg = span / (list.length - 1);
    }
    var pct = null;
    if (list.length && num(list[0].time) !== null) {
      var elapsed = now / 1000 - list[0].time;
      pct = Math.max(0, Math.min(100, Math.round(elapsed / target * 100)));
    }
    return { current: cur, changePct: change, avgSec: avg,
      targetSec: target, progressPct: pct };
  }
  function statsView(mp) {
    var bytes = num(mp && mp.bytes);
    if (bytes === null) bytes = num(mp && mp.usage);
    var max = num(mp && mp.maxMempool);
    return { minFee: num(mp && mp.minRelayFeeSatPerVb),
      unconfirmed: num(mp && mp.total), bytes: bytes, max: max,
      pct: bytes !== null && max ? Math.min(100, Math.round(bytes / max * 100)) : null };
  }
  function replacementsView(mp) {
    var rows = mp && Array.isArray(mp.replacements) ? mp.replacements : null;
    var txs = mp && Array.isArray(mp.txs) ? mp.txs : [];
    var rbf = txs.filter(function (t) { return t.bip125Replaceable; }).length;
    return { exposed: rows !== null, rows: rows || [], rbfSignalled: rbf };
  }
  function recentRows(mp, shown) {
    var txs = mp && Array.isArray(mp.txs) ? mp.txs : [];
    return { total: txs.length, rows: txs.slice(0, shown).map(function (t) {
      var amt = num(t.totalOutSat);
      if (amt === null) amt = num(t.amountSat);
      return { txid: String(t.txid || ''), short: truncTxid(t.txid),
        amountKat: amt === null ? null : kat(amt),
        feeRate: rateOf(t), vsize: num(t.vsize) };
    }) };
  }
  /* Output total of one tx detail answer (/tx/<txid>): the
   * gateway's totalOutSat when present, else the sum of its vout
   * valueSat. Null when the answer carries neither — the caller
   * keeps UNKNOWN, never a guessed amount. */
  function txOutTotal(tx) {
    if (!tx || typeof tx !== 'object') return null;
    var t = num(tx.totalOutSat);
    if (t !== null) return t;
    if (Array.isArray(tx.vout) && tx.vout.length) {
      var sum = 0;
      for (var i = 0; i < tx.vout.length; i++) {
        var v = num(tx.vout[i] && tx.vout[i].valueSat);
        if (v === null) return null;
        sum += v;
      }
      return sum;
    }
    return null;
  }
  /* Genesis identity verdict (2026-12-26, "make it real"):
   * VERIFIED only for the pinned pair — /block/0 hash equals the
   * locked KAT genesis constant AND /status chain == 'test' AND
   * the status tip is consistent (height >= 0, 64-hex bestHash).
   * chain 'test' serving a different genesis is a MISMATCH (red
   * NOT VERIFIED). Anything not yet proven stays gateway UNKNOWN;
   * a non-test chain is never verified by this testnet portal. */
  var GENESIS_KAT = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
  var GENESIS_SHORT = '000000000999\u2026f4d878';
  function genesisVerdict(v) {
    v = v || {};
    var chain = typeof v.chain === 'string' ? v.chain : '';
    var gh = typeof v.genesisHash === 'string' ? v.genesisHash : '';
    var h = num(v.height);
    var bh = typeof v.bestHash === 'string' ? v.bestHash : '';
    if (chain === 'test' && gh && gh !== GENESIS_KAT)
      return { state: 'mismatch',
        line: 'NOT VERIFIED \u2014 genesis mismatch' };
    if (chain === 'test' && gh === GENESIS_KAT && bh
        && !/^[0-9a-f]{64}$/.test(bh))
      return { state: 'mismatch',
        line: 'NOT VERIFIED \u2014 genesis mismatch' };
    if (chain === 'test' && gh === GENESIS_KAT && h !== null && h >= 0
        && /^[0-9a-f]{64}$/.test(bh))
      return { state: 'verified',
        line: 'VERIFIED \u2014 KAT testnet \u00b7 genesis matched (genesis '
          + GENESIS_SHORT + ')' };
    return { state: 'pending',
      line: 'gateway UNKNOWN — genesis identity check pending' };
  }
  /* Squarified treemap: squares sized by vsize, colored by fee band. */
  function squarify(items, x, y, w, h) {
    var out = [];
    if (!items.length || w <= 0 || h <= 0) return out;
    var total = items.reduce(function (n, t) { return n + t.v; }, 0);
    if (total <= 0) return out;
    var scale = (w * h) / total;
    var rects = items.map(function (t) { return { t: t, a: t.v * scale }; });
    var cx = x, cy = y, cw = w, ch = h;
    function worst(row, side) {
      var s = 0, mx = 0, mn = Infinity;
      row.forEach(function (r) { s += r.a;
        if (r.a > mx) mx = r.a; if (r.a < mn) mn = r.a; });
      return Math.max((side * side * mx) / (s * s),
        (s * s) / (side * side * mn));
    }
    function layout(row) {
      var s = 0; row.forEach(function (r) { s += r.a; });
      var i, o;
      if (cw >= ch) { var rw = s / ch, yy = cy;
        for (i = 0; i < row.length; i++) { o = { x: cx, y: yy,
          w: rw, h: row[i].a / rw, t: row[i].t }; out.push(o); yy += o.h; }
        cx += rw; cw -= rw;
      } else { var rh = s / cw, xx = cx;
        for (i = 0; i < row.length; i++) { o = { x: xx, y: cy,
          w: row[i].a / rh, h: rh, t: row[i].t }; out.push(o); xx += o.w; }
        cy += rh; ch -= rh;
      }
    }
    var row = [], i = 0;
    while (i < rects.length) {
      var side = Math.min(cw, ch);
      if (!row.length || worst(row.concat([rects[i]]), side) <= worst(row, side)) {
        row.push(rects[i]); i++;
      } else { layout(row); row = []; }
    }
    if (row.length) layout(row);
    return out;
  }
  function gogglesModel(txs, filter, w, h) {
    var list = (Array.isArray(txs) ? txs : []).filter(function (t) {
      if (!(num(t.vsize) > 0)) return false;
      if (filter === 'all') return true;
      if (filter === 'rbfhi') return !!t.bip125Replaceable
        || (rateOf(t) !== null && rateOf(t) >= 5);
      return bandOf(rateOf(t)) === filter;
    }).map(function (t) { return { v: t.vsize, txid: String(t.txid || ''),
      rate: rateOf(t), band: bandOf(rateOf(t)) }; })
      .sort(function (a, b) { return b.v - a.v; }).slice(0, 400);
    return squarify(list, 0, 0, w, h).map(function (r) {
      return { x: r.x, y: r.y, w: r.w, h: r.h, txid: r.t.txid,
        rate: r.t.rate, band: r.t.band, color: BAND_COLOR[r.t.band] };
    });
  }
  /* ---- expansion view models (2026-12-26, tabs) ---- */
  function bitsDiff(bits) {
    var n = parseInt(bits, 16);
    if (!isFinite(n)) return null;
    var exp = n >>> 24, mant = n & 0x7fffff;
    if (!mant) return null;
    var target = mant * Math.pow(2, 8 * (exp - 3));
    return Math.pow(2, 208) * 65535 / target;
  }
  function feePriorityView(mp) {
    var txs = mp && Array.isArray(mp.txs) ? mp.txs : [];
    var rbf = txs.filter(function (t) { return t.bip125Replaceable; });
    var maxRate = num(mp && mp.feeRate && mp.feeRate.max);
    if (maxRate === null) { var rs = txs.map(rateOf).filter(function (r) {
      return r !== null; });
      maxRate = rs.length ? Math.max.apply(null, rs) : null; }
    return { rbfCount: mp ? rbf.length : null,
      rbfVsize: rbf.reduce(function (n, t) { return n + (num(t.vsize) || 0); }, 0),
      maxRate: maxRate, totalVsize: num(mp && mp.totalVsize) };
  }
  function bandVsize(mp) {
    var out = { low: 0, med: 0, high: 0 };
    var buckets = mp && Array.isArray(mp.buckets) ? mp.buckets : [];
    buckets.forEach(function (b) { var lo = num(b.minFeeRate);
      if (lo === null) return;
      var k = lo >= 5 ? 'high' : lo >= 2 ? 'med' : 'low';
      out[k] += num(b.totalVsize) || 0; });
    return out;
  }
  function miningView(blocks, subsidy) {
    var list = Array.isArray(blocks) ? blocks : [];
    var feesSat = 0, txs = 0, feesKnown = 0;
    list.forEach(function (b) { var f = num(b.totalFeesSat);
      if (f !== null) { feesSat += f; feesKnown++; }
      txs += num(b.nTx) || 0; });
    var sub = num(subsidy);
    return { n: list.length,
      reward: list.length
        ? kat((sub !== null ? list.length * sub * 1e8 : 0) + feesSat) : null,
      subsidyKnown: sub !== null,
      feesKat: feesKnown ? kat(feesSat) : null,
      avgBlockFeesKat: feesKnown ? kat(feesSat / feesKnown) : null,
      avgTxFeeSat: feesKnown && txs ? Math.round(feesSat / txs * 10) / 10 : null,
      totalTx: txs, feesKnown: feesKnown };
  }
  function halvingView(height, interval, targetSec) {
    var iv = num(interval) || HALVING_HEIGHT;
    var tgt = num(targetSec) || TARGET_SEC;
    var nx = nextHalving(height, iv);
    if (nx === null) return { halvingHeight: null, remaining: null, etaDays: null };
    var rem = Math.max(0, nx - (num(height) || 0));
    return { halvingHeight: nx, remaining: rem,
      etaDays: Math.round(rem * tgt / 86400) };
  }
  function trendPct(avgSec) {
    var a = num(avgSec);
    if (a === null || a <= 0) return null;
    return Math.round((TARGET_SEC / a - 1) * 1000) / 10;
  }
  function minerGroups(blocks) {
    var list = Array.isArray(blocks) ? blocks : [];
    var g = { anchor: 0, other: 0, unknown: 0, otherAddrs: {} };
    list.forEach(function (b) {
      if (typeof b.miner !== 'string' || !b.miner) g.unknown++;
      else if (b.miner === PREMINE_TKAT) g.anchor++;
      else { g.other++; g.otherAddrs[b.miner] = 1; } });
    return [
      { key: 'anchor', count: g.anchor,
        label: 'Anchor — coinbase pays the premine address' },
      { key: 'other', count: g.other,
        label: 'Other miners (desktop / external) — '
          + Object.keys(g.otherAddrs).length + ' distinct payout address(es)' },
      { key: 'unknown', count: g.unknown,
        label: 'UNKNOWN — gateway exposed no coinbase payout address' }];
  }
  function networkView(st, presence) {
    var light = num(presence && presence.light_clients_online);
    return { peers: num(st && st.peers), light: light,
      height: num(st && st.height), mempoolTx: num(st && st.mempoolTx),
      indexerLag: num(st && st.height) !== null && num(st && st.indexerHeight) !== null
        ? st.height - st.indexerHeight : null };
  }
  /* 144-block + 24h stats from live /blocks pages (bounded
   * pagination in pollKat). Pure: dedupe by height, newest first. */
  function windowStats(blocks, nowMs) {
    var seen = {}, list = [];
    (Array.isArray(blocks) ? blocks : []).forEach(function (b) {
      var h = num(b && b.height);
      if (h === null || seen[h]) return; seen[h] = 1; list.push(b); });
    list.sort(function (a, b) { return b.height - a.height; });
    function agg(rows) {
      var txs = 0, fees = 0, feesKnown = 0;
      rows.forEach(function (b) { txs += num(b.nTx) || num(b.txcount) || 0;
        var f = num(b.totalFeesSat);
        if (f !== null) { fees += f; feesKnown++; } });
      var span = rows.length > 1 && num(rows[0].time) !== null
        && num(rows[rows.length - 1].time) !== null
        ? rows[0].time - rows[rows.length - 1].time : null;
      return { blocks: rows.length, txs: txs,
        feesKat: feesKnown ? kat(fees) : null, feesKnown: feesKnown,
        avgSec: span !== null && span > 0
          ? Math.round(span / (rows.length - 1)) : null,
        fromHeight: rows.length ? rows[rows.length - 1].height : null,
        toHeight: rows.length ? rows[0].height : null }; }
    var cutoff = (num(nowMs) || Date.now()) / 1000 - 86400;
    return { last144: agg(list.slice(0, 144)),
      last24h: agg(list.filter(function (b) {
        return num(b.time) !== null && b.time >= cutoff; })),
      total: list.length }; }
  /* Seed connections: gateway2 /network when it serves a count,
   * else the live peer total with the in/out split UNKNOWN
   * (no gateway exposes it today) \u2014 never a bare UNKNOWN
   * while peers are live, never an invented split. */
  function seedView(st, network, gw2) {
    var n = network && typeof network === 'object' ? network : {};
    var seeds = num(n.seedConnections);
    if (seeds === null) seeds = num(n.seeds);
    if (seeds === null) seeds = num(n.seed_connections);
    var peersIn = num(n.peersIn); if (peersIn === null) peersIn = num(st && st.peersIn);
    var peersOut = num(n.peersOut); if (peersOut === null) peersOut = num(st && st.peersOut);
    var peers = num(st && st.peers);
    var gw2Peers = num(gw2 && gw2.peers);
    if (seeds !== null) return { text: String(seeds)
      + ' seed connection(s) \u00b7 gateway2 /network', known: true };
    if (peersIn !== null || peersOut !== null) return { text:
      (peers !== null ? peers + ' peers' : 'peers UNKNOWN')
      + ' \u00b7 in ' + (peersIn !== null ? peersIn : 'UNKNOWN')
      + ' / out ' + (peersOut !== null ? peersOut : 'UNKNOWN'), known: true };
    if (peers !== null) return { text: peers + ' peers'
      + (gw2Peers !== null ? ' \u00b7 gateway2 ' + gw2Peers + ' peers' : '')
      + ' \u00b7 seed in/out UNKNOWN (no /network seed count served)',
      known: false };
    return { text: 'UNKNOWN \u2014 gateway offline', known: false }; }
  function vbsSeries(series) {
    var out = [];
    for (var i = 1; i < (series || []).length; i++) {
      var d = series[i].vsize - series[i - 1].vsize;
      var dt = (series[i].t - series[i - 1].t) / 1000;
      out.push({ t: series[i].t, vbs: dt > 0 && d > 0 ? d / dt : 0 });
    }
    return out;
  }
  /* ---- network switcher (2026-12-26): six networks, own storage
   * key, independent of the wallet's network choice. External
   * networks are mempool.space-style APIs (CORS * verified from the
   * build 2026-12-26) normalized into the same view shapes as the
   * KAT gateway. KAT Mainnet is locked, never selectable. ---- */
  var NET_KEY = 'kat-explorer-network';
  var NETWORKS = {
    'kat-testnet': { label: 'KAT Testnet', coin: 'KAT', unit: 'KAT (testnet)',
      mark: 'K', color: '#e10618', status: 'LIVE', target: 150,
      halving: 840000, subsidy: 12.375,
      provider: 'KAT testnet gateway (gateway.8ie8ieengine.xyz)',
      explorer: null },
    'btc-testnet4': { label: 'Bitcoin Testnet (testnet4)', coin: 'BTC',
      unit: 'BTC (testnet4)', mark: '₿', color: '#f7931a',
      status: 'LIVE READ-ONLY', target: 600, halving: 210000,
      api: 'https://mempool.space/testnet4/api',
      explorer: 'https://mempool.space/testnet4',
      provider: 'mempool.space testnet4 API (read-only)' },
    'fractal-testnet': { label: 'Fractal Bitcoin Testnet', coin: 'FB',
      unit: 'FB (testnet)', mark: 'F', color: '#8b7bff',
      status: 'LIVE READ-ONLY', target: 600, halving: 210000,
      api: 'https://mempool-testnet.fractalbitcoin.io/api',
      explorer: 'https://mempool-testnet.fractalbitcoin.io',
      provider: 'Fractal Bitcoin testnet API (read-only; address lookup refused by their backend)' },
    'btc-mainnet': { label: 'Bitcoin (mainnet)', coin: 'BTC', unit: 'BTC',
      mark: '₿', color: '#f7931a', status: 'LIVE READ-ONLY', mainnet: true,
      target: 600, halving: 210000,
      api: 'https://mempool.space/api', explorer: 'https://mempool.space',
      provider: 'mempool.space API (read-only)' },
    'fractal-mainnet': { label: 'Fractal Bitcoin (mainnet)', coin: 'FB',
      unit: 'FB', mark: 'F', color: '#8b7bff', status: 'LIVE READ-ONLY',
      mainnet: true, target: 600, halving: 210000,
      api: 'https://mempool.fractalbitcoin.io/api',
      explorer: 'https://mempool.fractalbitcoin.io',
      provider: 'Fractal Bitcoin API (read-only)' },
    'kat-mainnet': { label: 'KAT Mainnet', coin: 'KAT', unit: 'KAT',
      mark: 'K', color: '#555', status: 'NOT LIVE — Phase 2 gate',
      locked: true, provider: 'KAT mainnet — NOT LIVE' }
  };
  function subsidyFor(key, height) {
    var h = num(height);
    if (h === null) return null;
    if (key === 'kat-testnet') return BLOCK_REWARD_KAT;
    if (key === 'btc-mainnet' || key === 'btc-testnet4')
      return 50 / Math.pow(2, Math.floor(h / 210000));
    return null; // Fractal subsidy schedule not asserted here
  }
  function nextHalving(height, interval) {
    var h = num(height), iv = num(interval);
    if (h === null || !iv) return null;
    return (Math.floor(h / iv) + 1) * iv;
  }
  function histBuckets(hist) {
    var bands = [[0, 1], [1, 2], [2, 5], [5, 10], [10, 20], [20, 50], [50, Infinity]];
    var byBand = bands.map(function () { return 0; });
    (Array.isArray(hist) ? hist : []).forEach(function (pair) {
      var rate = num(pair && pair[0]), vs = num(pair && pair[1]) || 0;
      if (rate === null) return;
      for (var i = 0; i < bands.length; i++)
        if (rate >= bands[i][0] && rate < bands[i][1]) { byBand[i] += vs; break; }
    });
    return bands.map(function (b, i) { return { minFeeRate: b[0],
      maxFeeRate: b[1] === Infinity ? null : b[1], txCount: null,
      totalVsize: byBand[i], totalFeeSat: null }; })
      .filter(function (b) { return b.totalVsize > 0; });
  }
  /* Normalize a mempool.space-style API answer set into the KAT
   * gateway shapes the renderers already consume. Anything the API
   * does not serve stays null -> UNKNOWN downstream. */
  function normalizeExternal(net, j) {
    j = j || {};
    var mem = j.mempool || {}, fees = j.fees || {};
    var proj = Array.isArray(j.projBlocks) ? j.projBlocks : [];
    var rawBlocks = Array.isArray(j.blocks) ? j.blocks : [];
    var recent = Array.isArray(j.recent) ? j.recent : [];
    var rates = (Array.isArray(mem.fee_histogram) ? mem.fee_histogram : [])
      .map(function (p) { return num(p && p[0]); }).filter(function (r) {
        return r !== null; });
    var blocks = rawBlocks.map(function (b) {
      var ex = b.extras || {};
      return { height: num(b.height), hash: b.id || null,
        nTx: num(b.tx_count), time: num(b.timestamp),
        totalFeesSat: num(ex.totalFees),
        miner: ex.pool && ex.pool.name ? String(ex.pool.name) : null,
        difficulty: num(b.difficulty) };
    });
    var mp = { total: num(mem.count), totalVsize: num(mem.vsize),
      totalFeeSat: num(mem.total_fee), bytes: null, maxMempool: null,
      minRelayFeeSatPerVb: num(fees.minimumFee),
      mempoolMinFeeSatPerVb: num(fees.minimumFee),
      feeEstimate: { tiers: [
        { id: 'economy', satPerVb: num(fees.hourFee) },
        { id: 'normal', satPerVb: num(fees.halfHourFee) },
        { id: 'fast', satPerVb: num(fees.fastestFee) }] },
      feeRate: rates.length ? { min: Math.min.apply(null, rates),
        max: Math.max.apply(null, rates), median: null } : null,
      buckets: histBuckets(mem.fee_histogram),
      projectedBlocks: proj.map(function (b, i) {
        var fr = Array.isArray(b.feeRange) ? b.feeRange : [];
        return { index: i, label: i === 0 ? 'Next block' : 'Block +' + i,
          txCount: num(b.nTx) || 0, totalVsize: num(b.blockVSize) || 0,
          totalFeeSat: num(b.totalFees),
          medianFeeRate: num(b.medianFee),
          minFeeRate: fr.length ? num(fr[0]) : null,
          maxFeeRate: fr.length ? num(fr[fr.length - 1]) : null,
          fillPct: null }; }),
      txs: recent.map(function (t) {
        var r = num(t.vsize) > 0 && num(t.fee) !== null
          ? t.fee / t.vsize : null;
        return { txid: String(t.txid || ''), vsize: num(t.vsize),
          feeSat: num(t.fee), feeRate: r, ancestorFeeRate: r,
          totalOutSat: num(t.value), bip125Replaceable: undefined }; }) };
    var st = { height: blocks.length ? blocks[0].height : null,
      mempoolTx: num(mem.count), peers: null, indexerHeight: null,
      difficulty: blocks.length ? blocks[0].difficulty : null,
      difficultyChangePct: j.diffAdj ? num(j.diffAdj.difficultyChange) : null,
      targetSeconds: net.target };
    return { mp: mp, st: st, blocks: blocks };
  }

  /* Block found/solved detection (Ivan 2026-12-30): pure height
   * transition. First sighting is a baseline, never a find; a rise
   * is found/solved; a fall is a reorg warning, never a find. */
  function blockFoundEvent(prev, next) {
    var p = num(prev), n = num(next);
    if (p === null || n === null || n === p) return null;
    if (n > p) return { kind: 'found', height: n, count: n - p,
      prev: p };
    return { kind: 'reorg', height: n, count: p - n, prev: p };
  }

  var api = { num: num, fmtRate: fmtRate, kat: kat, ago: ago,
    truncTxid: truncTxid, rateOf: rateOf, bandOf: bandOf,
    projectedCubes: projectedCubes, packProjected: packProjected,
    confirmedCubes: confirmedCubes,
    feeTiers: feeTiers, difficultyView: difficultyView,
    statsView: statsView, replacementsView: replacementsView,
    recentRows: recentRows, gogglesModel: gogglesModel,
    txOutTotal: txOutTotal, genesisVerdict: genesisVerdict,
    GENESIS_KAT: GENESIS_KAT,
    bitsDiff: bitsDiff, feePriorityView: feePriorityView,
    bandVsize: bandVsize, miningView: miningView,
    halvingView: halvingView, trendPct: trendPct,
    minerGroups: minerGroups, networkView: networkView,
    windowStats: windowStats, seedView: seedView,
    vbsSeries: vbsSeries, PREMINE_TKAT: PREMINE_TKAT,
    NETWORKS: NETWORKS, NET_KEY: NET_KEY,
    normalizeExternal: normalizeExternal, subsidyFor: subsidyFor,
    nextHalving: nextHalving, histBuckets: histBuckets,
    TARGET_SEC: TARGET_SEC, PAGE: PAGE, BAND_LABEL: BAND_LABEL,
    feeUnit: feeUnit, bandLabel: bandLabel,
    blockFoundEvent: blockFoundEvent };
  if (typeof window !== 'undefined') window.__katMempoolUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---- browser wiring (portal only) ---- */
  if (typeof document === 'undefined' || !document.getElementById) return;
  var panel = document.getElementById('panel-mempool');
  if (!panel) return;
  var GW = (typeof KAT_GATEWAY !== 'undefined' && KAT_GATEWAY)
    || 'https://gateway.8ie8ieengine.xyz';
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text; return e; }
  function get(p) { return fetch(GW + p, { cache: 'no-store',
    credentials: 'omit', headers: { accept: 'application/json' } })
    .then(function (r) { return r.json(); }); }

  var style = el('style');
  /* Uniform cubes (Ivan 2026-12-29): every projected/confirmed cube is
   * the SAME fixed size — content never stretches a cube. Capacity is
   * the consensus ceiling: 4,000,000 weight units = 1,000,000 vB. */
  style.textContent = '.mp-cuberow{display:flex;gap:14px;overflow-x:auto;padding:30px 24px 14px 6px;align-items:stretch;scrollbar-width:thin}'
    + '.mp-cubes{display:flex;gap:34px;flex:0 0 auto;align-items:stretch}'
    + '.mp-divider{border-left:2px dashed #3d4a68;flex:0 0 auto;margin:2px 4px}'
    + '.mp-cuberow .cube{position:relative;flex:0 0 172px;width:172px;height:204px;min-height:204px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:14px 10px;text-align:center;font:inherit;border:1px solid;border-radius:3px;box-shadow:0 12px 24px rgba(0,0,0,.5)}'
    + '.mp-cuberow .cube::before{content:"";position:absolute;left:-1px;right:-1px;top:-19px;height:18px;transform:skewX(-45deg);transform-origin:bottom left;border-radius:3px 3px 0 0}'
    + '.mp-cuberow .cube::after{content:"";position:absolute;left:calc(100% + 1px);top:-1px;bottom:-1px;width:18px;transform:skewY(-45deg);transform-origin:top left;border-radius:0 3px 3px 0}'
    + '.mp-cuberow .cube .fee{font-size:15px;font-weight:800;line-height:1.25}'
    + '.mp-cuberow .cube .range{font-size:12px;line-height:1.3}'
    + '.mp-cuberow .cube .total{font-size:20px;font-weight:900;line-height:1.2;margin:4px 0 0;overflow-wrap:anywhere}'
    + '.mp-cuberow .cube .txs{font-size:12.5px;line-height:1.3}'
    + '.mp-cuberow .cube .eta{font-size:12px;opacity:.85}'
    + '.mp-cuberow .cube .cap{font-size:10.5px;line-height:1.35;opacity:.85;font-variant-numeric:tabular-nums}'
    + '.mp-fill{width:100%;height:5px;border-radius:3px;background:rgba(0,0,0,.45);overflow:hidden;margin-top:5px}'
    + '.mp-fill i{display:block;height:100%;background:#ffe27a;border-radius:3px}'
    + '.mp-capnote{font-size:12px;color:#9aa5bb;margin:2px 4px 0;line-height:1.5}'
    + '.mp-block-found{display:none;margin:0 4px 10px;padding:12px 14px;border-radius:10px;font-weight:900;font-size:16px;text-align:center;color:#06281b;background:linear-gradient(90deg,#2fbf8f,#ffe27a,#2fbf8f);box-shadow:0 0 24px rgba(47,191,143,.65)}'
    + '.mp-block-found.show{display:block;animation:mpbf 1s ease-in-out 6}'
    + '.mp-block-found.reorg{background:linear-gradient(90deg,#f5a623,#e8323a);color:#fff}'
    + '@keyframes mpbf{0%,100%{transform:scale(1)}50%{transform:scale(1.02)}}'
    + '#kat-block-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9999;max-width:92vw;padding:12px 18px;border-radius:999px;font-weight:900;font-size:15px;text-align:center;color:#06281b;background:linear-gradient(90deg,#2fbf8f,#ffe27a);box-shadow:0 10px 34px rgba(0,0,0,.55);display:none}'
    + '#kat-block-toast.show{display:block;animation:mpbf 1s ease-in-out 6}'
    + '.cube.conf.flash{outline:3px solid #ffe27a;box-shadow:0 0 34px rgba(255,226,122,.95)}'
    + '.mp-prio4{grid-template-columns:repeat(4,1fr)}'
    + '.mp-prio4 div{padding:9px 4px;text-align:center}'
    + '.mp-fees{grid-template-columns:repeat(4,1fr);gap:10px}'
    + '.mp-fees>div{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 4px}'
    + '.mp-fees b{font-size:24px;line-height:1.1}'
    + '.mp-fees .u{font-size:11.5px;color:#9aa5bb;line-height:1.45}'
    + '#mp-treemap{width:100%;height:auto;aspect-ratio:640/420;display:block;border-radius:8px}'
    + '@media(max-width:640px){.mp-cuberow .cube{flex-basis:140px;width:140px;height:184px;min-height:184px}.mp-cuberow .cube::before{top:-15px;height:14px}.mp-cuberow .cube::after{width:14px}.mp-cubes{gap:28px}.mp-fees{grid-template-columns:repeat(2,1fr)}.mp-prio4{grid-template-columns:repeat(2,1fr)}}'
    + '.cube.proj{background:linear-gradient(160deg,#0d3b2e,#0a7a4f 55%,#0c5c3e);border-color:#2fbf8f;color:#eafff5;cursor:pointer}'
    + '.cube.proj::before{background:#2fbf8f}.cube.proj::after{background:#07382a}'
    + '.cube.proj .range{color:#ffe27a}'
    + '.cube.conf{background:linear-gradient(160deg,#3b2a7a,#5b3df0 55%,#2a1c5c);border-color:#8b7bff;color:#f0edff;cursor:pointer}'
    + '.cube.conf::before{background:#8b7bff}.cube.conf::after{background:#1d1440}'
    + '.cube.conf .range{color:#c9c2ff}'
    + '.mp-prio4{background:linear-gradient(90deg,#14532d,#2fbf8f 38%,#f5a623 72%,#e8323a);border-radius:8px;color:#fff;font-weight:700}'
    + '.mpd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:10px}'
    + '.mpd-grid b{font-size:19px}.mpd-grid .prev{color:#9aa5bb;font-size:12px}'
    + '.mp-gog-title{font-weight:800;color:#7db4ff;margin-bottom:8px}'
    + '.mp-txrow{display:grid;grid-template-columns:1fr auto auto;gap:10px;width:100%;text-align:left;padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.08);background:none;border-top:0;border-left:0;border-right:0;color:inherit;cursor:pointer;font-size:13px}'
    + '.mp-txhead{display:grid;grid-template-columns:1fr auto auto;gap:10px;padding:4px;font-size:11px;letter-spacing:.08em;color:#9aa5bb}'
    + '.mp-drill{border:1px solid #2b3347;border-radius:10px;padding:10px;margin:8px 0;font-size:13px;overflow-wrap:anywhere;white-space:pre-wrap}'
    + '.mp-drill:empty{display:none}'
    + '.mp-stale{color:#f5a623;font-weight:700}'
    + '.mp-tabs{display:flex;gap:4px;overflow-x:auto;margin:12px 0 4px;border-bottom:1px solid #2b3347}'
    + '.mp-tab{display:flex;align-items:center;gap:6px;background:none;border:0;border-bottom:3px solid transparent;color:#9aa5bb;padding:9px 10px;cursor:pointer;white-space:nowrap;font-size:14px;min-height:44px}'
    + '.mp-tab[aria-selected="true"]{color:#fff;border-bottom-color:#e10618}'
    + '.mp-netpick{position:relative}'
    + '.mp-netbtn{display:flex;align-items:center;gap:8px;min-height:44px;background:#160507;border:1px solid #5c1a21;border-radius:10px;color:#fff;padding:6px 10px;cursor:pointer;font-weight:700}'
    + '.mp-net-ic{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;color:#fff;font-weight:900;font-size:13px;flex:0 0 auto}'
    + '.mp-netmenu{position:absolute;z-index:60;top:52px;left:0;min-width:290px;background:#0d0304;border:1px solid #5c1a21;border-radius:12px;padding:6px;box-shadow:0 12px 32px rgba(0,0,0,.6)}'
    + '.mp-netrow{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;color:#eef1f8;padding:9px;cursor:pointer;border-radius:8px;min-height:44px}'
    + '.mp-netrow:hover{background:#1a070a}.mp-netrow[disabled]{opacity:.55;cursor:not-allowed}'
    + '.mp-netrow .st{margin-left:auto;font-size:11px;color:#9aa5bb;letter-spacing:.04em}'
    + '.mp-netnote{color:#f5a623;font-size:12px;margin:6px 0 0;max-width:300px}'
    + '.mp-netnote:empty{display:none}'
    + '.mp-about p{margin:8px 0;line-height:1.55}';
  document.head.appendChild(style);

  var state = { mp: null, st: null, blocks: null, at: 0,
    filter: 'all', shown: PAGE, history: [], series: [],
    presence: null, diff: null, diffPrev10: null, diffHeight: null,
    windowBlocks: null, windowAt: 0, windowBusy: false,
    seedNetwork: null, gw2: null, section: 'dashboard',
    netKey: 'kat-testnet',
    txTotals: {}, txPending: {}, genesisAt: 0, genesisHash: null,
    lastHeight: null, lastHeightNet: null, blockFlashHeight: null,
    blockFlashUntil: 0,
    identity: null };
  try { var savedNet = window.localStorage
      && window.localStorage.getItem(NET_KEY);
    if (savedNet && NETWORKS[savedNet] && !NETWORKS[savedNet].locked)
      state.netKey = savedNet;
  } catch (e) {}
  function net() { return NETWORKS[state.netKey]; }
  function isKat() { return state.netKey === 'kat-testnet'; }

  function lookup(q, label) {
    var out = $('mp-drill');
    if (!out) return;
    if (!isKat() && net().explorer) {
      out.textContent = '';
      out.appendChild(el('div', null, label + ' ' + q + ' — ' + net().label
        + ' detail opens on the provider explorer (read-only):'));
      var a = el('a', null, net().explorer + (label === 'Block' ? '/block/' : '/tx/') + q);
      a.href = net().explorer + (label === 'Block' ? '/block/' : '/tx/') + q;
      a.target = '_blank'; a.rel = 'noopener';
      out.appendChild(a);
      return;
    }
    if (typeof window !== 'undefined' && window.__katLiveSearch) {
      out.textContent = 'Loading ' + label + ' ' + q + ' …';
      window.__katLiveSearch(q, out, label);
    } else {
      out.textContent = label + ' ' + q
        + ' — detail lookup UNKNOWN (live search not loaded).';
    }
  }
  function staleTag() { return state.stale
    ? ' · STALE — gateway flap, last known from '
      + new Date(state.at).toLocaleTimeString() : ''; }

  /* Live block found/solved indication: banner above the cubes +
   * a global toast (visible on any tab) + flash on the newest
   * confirmed cube. Driven only by real polled height rises. */
  function noteHeight(h) {
    if (typeof h !== 'number') return;
    if (state.lastHeightNet !== state.netKey) {
      state.lastHeightNet = state.netKey; state.lastHeight = h; return; }
    var ev = blockFoundEvent(state.lastHeight, h);
    state.lastHeight = h;
    if (!ev) return;
    var label = ev.kind === 'found'
      ? '⛏ BLOCK FOUND / SOLVED — #' + ev.height
        + (ev.count > 1 ? ' (+' + ev.count + ' blocks)' : '')
        + ' · chain height ' + ev.height + ' · '
        + new Date().toLocaleTimeString()
      : '⚠ HEIGHT MOVED DOWN ' + ev.prev + ' → ' + ev.height
        + ' — possible reorg, verify before trusting';
    if (ev.kind === 'found') {
      state.blockFlashHeight = ev.height;
      state.blockFlashUntil = Date.now() + 30000; }
    var banner = $('mp-block-found');
    if (!banner) { banner = el('div', 'mp-block-found');
      banner.id = 'mp-block-found';
      banner.setAttribute('role', 'status');
      var row = panel.querySelector('.mp-cuberow');
      if (row && row.parentNode) row.parentNode.insertBefore(banner, row);
      else panel.insertBefore(banner, panel.firstChild); }
    banner.textContent = label;
    banner.className = 'mp-block-found show'
      + (ev.kind === 'reorg' ? ' reorg' : '');
    var toast = $('kat-block-toast');
    if (!toast) { toast = el('div'); toast.id = 'kat-block-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast); }
    toast.textContent = label;
    toast.className = 'show';
    if (typeof setTimeout === 'function') setTimeout(function () {
      toast.className = ''; }, 12000);
  }
  function renderCubes() {
    var proj = $('mp-proj-cubes'), conf = $('mp-conf-cubes');
    if (proj) { proj.textContent = '';
      var cubes = state.mp ? projectedCubes(state.mp) : [];
      if (!cubes.length) proj.appendChild(el('div', 'cube proj dim',
        'Projected blocks UNKNOWN — gateway not reached yet'
        + ' (connecting or unreachable); no cubes are shown'
        + ' until live mempool data arrives.'));
      if (state.stale) proj.appendChild(el('div', 'cube proj dim',
        'STALE — gateway flap, last known from '
        + new Date(state.at).toLocaleTimeString()));
      /* Ivan 2026-12-30: projected cubes read farthest-first
       * left to right (~7.5, ~5, ~2.5 min) so the NEXT block sits
       * nearest the divider/confirmed cubes, like mempool.space.
       * Packing is unchanged: ancestor-feerate order fills the
       * next block with the highest-fee txs first; slower txs land
       * in the later cubes only when earlier blocks fill. Drill
       * uses c.index, the true projected-block index. */
      cubes.slice().reverse().forEach(function (c) {
        var d = el('button', 'cube proj');
        d.type = 'button';
        d.appendChild(el('div', 'fee', c.txCount
          ? '~' + fmtRate(c.median) + ' ' + feeUnit() + '/vB' : 'empty'));
        d.appendChild(el('div', 'range', c.txCount
          ? fmtRate(c.lo) + ' – ' + fmtRate(c.hi) + ' ' + feeUnit() + '/vB'
          : 'no txs projected'));
        d.appendChild(el('div', 'total', c.totalFeeKat + ' KAT'));
        d.appendChild(el('div', 'txs', c.txCount + ' transactions'));
        d.appendChild(el('div', 'eta', c.etaText));
        d.appendChild(el('div', 'cap', fmtInt(c.vsize)
          + ' / 1,000,000 vB'));
        d.appendChild(el('div', 'cap', 'cap 4,000,000 WU'));
        var fill = el('div', 'mp-fill');
        var bar = el('i');
        bar.style.width = Math.max(0, Math.min(100,
          c.fillPct !== null ? c.fillPct
            : c.vsize / BLOCK_VSIZE_CAP * 100)) + '%';
        fill.appendChild(bar); d.appendChild(fill);
        d.setAttribute('aria-label', c.label + ' projected, ' + c.etaText);
        d.addEventListener('click', function () {
          drillProjected(c.index); });
        proj.appendChild(d);
      }); }
    if (conf) { conf.textContent = '';
      var cc = state.blocks ? confirmedCubes(state.blocks, Date.now()) : [];
      if (!cc.length) conf.appendChild(el('div', 'cube conf dim',
        'Latest blocks UNKNOWN — gateway not reached yet'
        + ' (connecting or unreachable); no blocks are shown'
        + ' until live chain data arrives.'));
      cc.forEach(function (b, bi) {
        var d = el('button', 'cube conf' + (bi === 0
          && b.height === state.blockFlashHeight
          && Date.now() < state.blockFlashUntil ? ' flash' : ''));
        d.type = 'button';
        d.appendChild(el('div', 'fee', b.height !== null
          ? '#' + b.height : 'UNKNOWN'));
        d.appendChild(el('div', 'range', b.nTx !== null
          ? b.nTx + ' transactions' : 'tx count UNKNOWN'));
        d.appendChild(el('div', 'total', b.timeAgo));
        d.appendChild(el('div', 'txs', b.miner
          ? 'Miner ' + b.miner.slice(0, 18) + '…' : ''));
        d.appendChild(el('div', 'cap', 'cap 1,000,000 vB'));
        d.appendChild(el('div', 'cap', '4,000,000 WU'));
        d.addEventListener('click', function () {
          if (b.height !== null) lookup(String(b.height), 'Block');
        });
        conf.appendChild(d);
      }); }
  }
  var amountCache = {};
  function drillProjected(i) {
    var out = $('mp-drill'); if (!out || !state.mp) return;
    var stats = (state.mp.projectedBlocks || [])[i];
    var packed = packProjected(state.mp.txs || []);
    var mine = packed[i] ? packed[i].members : [];
    out.textContent = '';
    out.appendChild(el('b', null, ((stats && stats.label)
      || (i === 0 ? 'Next block' : 'Block +' + i))
      + ' · median ' + fmtRate(stats && stats.medianFeeRate) + ' ' + feeUnit() + '/vB · '
      + mine.length + ' tx · ' + kat(stats && stats.totalFeeSat)
      + ' KAT fees (testnet, no value) · '
      + fmtInt(stats && stats.totalVsize)
      + ' / 1,000,000 vB (cap 4,000,000 WU) · members packed by'
      + ' ancestor feerate (CPFP-aware, gateway order)'));
    if (!mine.length) out.appendChild(el('div', null,
      'No transactions are projected into this block right now.'));
    mine.slice(0, 20).forEach(function (t) {
      var r = el('button', 'mp-txrow');
      r.type = 'button';
      r.appendChild(el('span', null, truncTxid(t.txid)));
      r.appendChild(el('span', null, fmtRate(rateOf(t)) + ' ' + feeUnit() + '/vB'));
      r.appendChild(el('span', null, (num(t.vsize) || 0) + ' vB'));
      var amt = el('span', null, 'amount …');
      r.appendChild(amt);
      r.addEventListener('click', function () {
        lookup(String(t.txid), 'Transaction'); });
      out.appendChild(r);
      /* Amount where known: total outputs from /tx/<txid>,
       * cached; UNKNOWN when the gateway cannot provide it. */
      if (amountCache[t.txid] !== undefined) {
        amt.textContent = amountCache[t.txid];
      } else {
        get('/tx/' + t.txid).then(function (d) {
          var tx = (d && d.tx) || d || {};
          var outs = Array.isArray(tx.vout) ? tx.vout : [];
          var sum = 0, ok = outs.length > 0;
          outs.forEach(function (o) {
            var v = num(o.valueSat);
            if (v === null) ok = false; else sum += v; });
          amountCache[t.txid] = ok ? 'Σ out ' + kat(sum) + ' KAT'
            : 'amount UNKNOWN';
          amt.textContent = amountCache[t.txid];
        }).catch(function () {
          amountCache[t.txid] = 'amount UNKNOWN';
          amt.textContent = 'amount UNKNOWN';
        });
      }
    });
  }
  function renderFees() {
    var box = $('mp-fees'); if (!box || !state.mp) return;
    box.textContent = '';
    var txCount = Array.isArray(state.mp.txs) ? state.mp.txs.length
      : (num(state.mp.total) || 0);
    feeTiers(state.mp).forEach(function (t) {
      var cell = el('div');
      var b = el('b', null, t.satPerVb === null ? 'UNKNOWN' : fmtRate(t.satPerVb));
      cell.appendChild(b);
      cell.appendChild(el('small', null, ' ' + feeUnit() + '/vB'));
      cell.appendChild(el('span', 'u', t.label + ' · ' + t.sub));
      box.appendChild(cell);
    });
    box.appendChild(el('div', 'dim', isKat()
      ? 'Priority tiers from projected block cutoffs \u00b7 mempool ' + txCount
        + ' txs \u00b7 same gateway estimates FORGE uses. Fee reference: Ivan\'s '
        + 'testnet target $0.01 per KAT (a penny) \u2014 target/reference only, '
        + 'not a market price and no guarantee; testnet KAT itself has no market value.'
      : 'Priority tiers from projected block cutoffs \u00b7 mempool ' + txCount + ' txs.'));
    if (txCount === 0 && !state.stale) box.appendChild(el('div', 'dim',
      'Mempool empty — the next block takes any feerate at or above'
      + ' the relay floor shown in No Priority.'));
  }
  function renderDifficulty() {
    var stx = state.st ? Object.assign({}, state.st,
      { difficulty: state.diff !== null ? state.diff : state.st.difficulty,
        difficultyPrev10: state.diffPrev10 }) : state.st;
    var v = difficultyView(stx, state.blocks ? state.blocks.slice(0, 20) : state.blocks, Date.now());
    var avg = $('mp-diff-avg'), cur = $('mp-diff-cur'),
      chg = $('mp-diff-change'), bar = $('mp-diff-bar');
    if (avg) avg.textContent = v.avgSec !== null
      ? '~' + Math.round(v.avgSec) + 's average block time'
      : 'UNKNOWN';
    var avgSub = $('mp-diff-avg-sub');
    if (avgSub) avgSub.textContent = 'vs ' + v.targetSec
      + 's target · last ' + (state.blocks ? Math.min(20, state.blocks.length) : 0)
      + ' blocks · live';
    if (cur) cur.textContent = v.current !== null
      ? String(v.current) : 'UNKNOWN';
    if (chg) chg.textContent = v.changePct !== null
      ? (v.changePct > 0 ? '+' : '') + v.changePct + ' %'
      : 'UNKNOWN';
    var chgSub = $('mp-diff-change-sub');
    if (chgSub) chgSub.textContent = isKat()
      ? (v.changePct !== null
        ? 'DigiShield change vs 10 blocks ago \u00b7 computed from live /block difficulty'
        : 'DigiShield change vs 10 blocks ago \u00b7 UNKNOWN \u2014 gateway offline')
      : 'Change vs previous period \u00b7 provider difficulty-adjustment estimate';
    if (bar && v.progressPct !== null) bar.style.width = v.progressPct + '%';
  }
  function drawGoggles() {
    var cv = $('mp-treemap'); if (!cv || !cv.getContext) return;
    var x = null; try { x = cv.getContext('2d'); } catch (e) {}
    if (!x) return;
    var W = cv.width, H = cv.height;
    x.fillStyle = '#0b0e14'; x.fillRect(0, 0, W, H);
    var title = $('mp-goggles-title');
    if (title) title.textContent = 'Mempool Goggles: '
      + bandLabel(state.filter) + staleTag();
    var note = $('mp-goggle-note');
    var txs = state.mp && Array.isArray(state.mp.txs) ? state.mp.txs : null;
    if (txs === null) { x.fillStyle = '#eef1f8'; x.font = '700 16px system-ui';
      x.textAlign = 'center';
      x.fillText('Mempool Goggles UNKNOWN — connecting to gateway…', W / 2, H / 2);
      x.textAlign = 'left'; return; }
    var rects = gogglesModel(txs, state.filter, W, H);
    if (!rects.length) { x.fillStyle = '#eef1f8'; x.font = '700 16px system-ui';
      x.textAlign = 'center';
      x.fillText(state.filter === 'all' ? 'Mempool empty — no transactions to show'
        : 'No transactions in ' + bandLabel(state.filter) + ' right now', W / 2, H / 2);
      x.textAlign = 'left';
      if (note) note.textContent = 'Mempool Goggles: named empty state — '
        + 'no squares because there are no matching live transactions.';
      return; }
    rects.forEach(function (r) { x.fillStyle = r.color;
      x.fillRect(r.x + 0.5, r.y + 0.5, Math.max(1, r.w - 1), Math.max(1, r.h - 1)); });
    if (note) note.textContent = rects.length
      + ' live transactions as squares sized by vsize, colored by fee band '
      + '(green under 2, amber 2–5, red 5+ ' + feeUnit() + '/vB). Filter: '
      + bandLabel(state.filter) + '.' + staleTag();
  }
  function drawIncoming() {
    var cv = $('mp-incoming'); if (!cv || !cv.getContext) return;
    var x = null; try { x = cv.getContext('2d'); } catch (e) {}
    if (!x) return;
    var W = cv.width, H = cv.height;
    x.fillStyle = '#0b0e14'; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#26304a'; x.fillStyle = '#9aa5bb'; x.font = '12px system-ui';
    for (var g = 0; g < 4; g++) { var gy = 30 + g * (H - 70) / 3;
      x.beginPath(); x.moveTo(46, gy); x.lineTo(W - 14, gy); x.stroke(); }
    var pts = state.history;
    if (pts.length < 2) { x.fillStyle = '#eef1f8'; x.font = '700 14px system-ui';
      x.fillText('Collecting session polls — the line appears after the next poll (15s).', 56, H / 2);
      return; }
    var max = Math.max.apply(null, pts.concat([1]));
    var grad = x.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, '#2fbf8f'); grad.addColorStop(0.55, '#f5a623');
    grad.addColorStop(1, '#e8323a');
    x.strokeStyle = grad; x.lineWidth = 2; x.beginPath();
    pts.forEach(function (v, i) { var px = 46 + i * (W - 60) / Math.max(pts.length - 1, 1);
      var py = H - 34 - (v / max) * (H - 80);
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); });
    x.stroke(); x.lineWidth = 1;
    x.fillStyle = '#eef1f8'; x.font = '700 13px system-ui';
    x.fillText('Unconfirmed TXs per poll · session window (' + pts.length
      + ' polls, 15s apart) · last ' + pts[pts.length - 1], 56, 22);
  }
  function renderStats() {
    if (!state.mp) return;
    var v = statsView(state.mp);
    var mf = $('mp-min-fee'); if (mf) mf.textContent = v.minFee !== null
      ? fmtRate(v.minFee) : 'UNKNOWN';
    var un = $('mp-unconfirmed'); if (un) un.textContent = v.unconfirmed !== null
      ? String(v.unconfirmed) : 'UNKNOWN';
    var note = $('mp-mem-note'), bar = $('mp-mem-bar');
    if (note) note.textContent = v.bytes !== null && v.max !== null
      ? v.bytes + ' bytes in mempool of ' + v.max
        + ' bytes node maxmempool · live from gateway.' + staleTag()
      : 'Memory usage UNKNOWN — gateway did not expose mempool bytes / maxmempool.';
    if (bar) bar.style.width = v.pct !== null ? v.pct + '%' : '0%';
    var fb = $('mp-fee-bands');
    if (fb) { var buckets = Array.isArray(state.mp.buckets) ? state.mp.buckets : [];
      fb.textContent = buckets.length ? buckets.map(function (b) {
        return fmtRate(b.minFeeRate) + '–'
          + (b.maxFeeRate === null || b.maxFeeRate === undefined
            ? '+' : fmtRate(b.maxFeeRate)) + ' ' + feeUnit() + '/vB: '
          + (b.txCount !== null && b.txCount !== undefined
            ? b.txCount + ' txs' : (b.totalVsize || 0) + ' vB');
      }).join(' · ') : 'No fee bands — mempool empty. Relay floor '
        + (v.minFee !== null ? fmtRate(v.minFee) + ' ' + feeUnit() + '/vB' : 'UNKNOWN') + '.'; }
    var sent = $('mp-sentinel');
    if (sent && state.st) sent.textContent =
      (state.st.mempoolTx >= 50 ? 'CONGESTED' : state.st.mempoolTx > 0
        ? 'WATCHING' : 'NOMINAL') + ' on live KAT testnet · depth '
      + state.st.mempoolTx + ' · height ' + state.st.height
      + ' · telemetry; Guardian finality locked design, not yet active.'
      + staleTag();
  }
  function renderReplacements() {
    var box = $('mp-replacements'); if (!box) return;
    box.textContent = '';
    if (!state.mp) { box.textContent = 'UNKNOWN — connecting to gateway…'; return; }
    var v = replacementsView(state.mp);
    if (v.exposed && v.rows.length) {
      v.rows.slice(0, 10).forEach(function (r) {
        var row = el('div', 'mp-txrow');
        row.appendChild(el('span', null, truncTxid(r.txid)));
        row.appendChild(el('span', null, fmtRate(r.feeRate) + ' ' + feeUnit() + '/vB'));
        row.appendChild(el('span', null, 'RBF'));
        box.appendChild(row);
      });
      return;
    }
    box.appendChild(el('div', null, 'No recent replacements — the gateway '
      + 'does not expose RBF replacement events, so none are invented.'));
    box.appendChild(el('div', null, v.rbfSignalled
      + ' waiting transaction(s) are RBF-signalled (bip125) — signalling '
      + 'is not a replacement.'));
  }
  /* Enrich the visible Recent Transactions rows with real output
   * totals: the KAT mempool feed carries no totals, so fetch
   * /tx/<txid> per visible tx (cache by txid, max 6 in flight).
   * Failures cache their reason; the row keeps UNKNOWN + reason. */
  function enrichRecent() {
    if (!isKat() || !state.mp) return;
    var rows = recentRows(state.mp, state.shown).rows;
    var want = [];
    rows.forEach(function (r) {
      if (r.amountKat === null && r.txid
          && !(r.txid in state.txTotals) && !state.txPending[r.txid])
        want.push(r.txid);
    });
    want.slice(0, 6).forEach(function (txid) {
      state.txPending[txid] = true;
      get('/tx/' + txid).then(function (d) {
        if (d && d.ok === false)
          throw new Error('gateway answered ' + (d.error || 'error'));
        var t = txOutTotal(d && (d.tx || d));
        state.txTotals[txid] = t === null
          ? { err: 'gateway /tx answer carried no output total' }
          : { sat: t };
      }).catch(function (e) {
        state.txTotals[txid] = { err: 'detail fetch failed: '
          + String(e && e.message || e) };
      }).then(function () {
        delete state.txPending[txid];
        renderRecent();
      });
    });
  }
  function renderRecent() {
    var box = $('mp-recent-txs'); if (!box) return;
    box.textContent = '';
    if (!state.mp) { box.textContent = 'UNKNOWN — connecting to gateway…'; return; }
    var v = recentRows(state.mp, state.shown);
    if (!v.total) { box.textContent = 'Mempool empty — no waiting transactions right now.';
      var m0 = $('mp-recent-more'); if (m0) m0.hidden = true; return; }
    var head = el('div', 'mp-txhead');
    head.appendChild(el('span', null, 'TXID'));
    head.appendChild(el('span', null, 'AMOUNT ' + net().unit.toUpperCase()));
    head.appendChild(el('span', null, 'FEE ' + feeUnit() + '/vB'));
    box.appendChild(head);
    v.rows.forEach(function (r) {
      var row = el('button', 'mp-txrow');
      row.type = 'button';
      row.appendChild(el('span', null, r.short));
      var amt = r.amountKat, note = null;
      if (amt === null && isKat()) {
        var c = state.txTotals[r.txid];
        if (c && typeof c.sat === 'number') amt = kat(c.sat);
        else if (c && c.err) note = 'Amount UNKNOWN \u2014 ' + c.err;
        else note = 'Amount UNKNOWN \u2014 the mempool feed carries no '
          + 'output totals; fetching this tx\u2019s /tx detail\u2026';
      }
      var amtEl = el('span', null, amt !== null ? amt : 'UNKNOWN');
      if (note) amtEl.title = note;
      row.appendChild(amtEl);
      row.appendChild(el('span', null, r.feeRate !== null ? fmtRate(r.feeRate) : 'UNKNOWN'));
      row.addEventListener('click', function () { lookup(r.txid, 'Transaction'); });
      box.appendChild(row);
    });
    var more = $('mp-recent-more');
    if (more) { more.hidden = state.shown >= v.total;
      more.textContent = 'Show more transactions (' + Math.min(state.shown, v.total)
        + ' of ' + v.total + ')'; }
    enrichRecent();
  }
  /* ---- expansion tabs: renderers ---- */
  function ctx2d(id) { var cv = $(id);
    if (!cv || !cv.getContext) return null;
    var x = null; try { x = cv.getContext('2d'); } catch (e) {}
    return x ? { cv: cv, x: x, W: cv.width, H: cv.height } : null; }
  function collecting(c, text) { c.x.fillStyle = '#0b0e14';
    c.x.fillRect(0, 0, c.W, c.H); c.x.fillStyle = '#eef1f8';
    c.x.font = '700 13px system-ui'; c.x.fillText(text, 16, c.H / 2); }
  function drawLines(id, list, labels) {
    var c = ctx2d(id); if (!c) return;
    c.x.fillStyle = '#0b0e14'; c.x.fillRect(0, 0, c.W, c.H);
    var any = list.some(function (s) { return s.data.length >= 2; });
    if (!any) { collecting(c, 'Collecting session polls — line appears after the next poll (15s).'); return; }
    var max = 0;
    list.forEach(function (s) { s.data.forEach(function (v) {
      if (v !== null && v > max) max = v; }); });
    if (max <= 0) max = 1;
    c.x.strokeStyle = '#26304a';
    for (var g = 0; g < 4; g++) { var gy = 26 + g * (c.H - 60) / 3;
      c.x.beginPath(); c.x.moveTo(10, gy); c.x.lineTo(c.W - 10, gy); c.x.stroke(); }
    list.forEach(function (s) {
      c.x.strokeStyle = s.color; c.x.lineWidth = 2; c.x.beginPath();
      var started = false;
      s.data.forEach(function (v, i) { if (v === null) { started = false; return; }
        var px = 10 + i * (c.W - 20) / Math.max(s.data.length - 1, 1);
        var py = c.H - 26 - (v / max) * (c.H - 60);
        if (!started) { c.x.moveTo(px, py); started = true; }
        else c.x.lineTo(px, py); });
      c.x.stroke(); c.x.lineWidth = 1; });
    c.x.font = '700 12px system-ui';
    list.forEach(function (s, i) { c.x.fillStyle = s.color;
      c.x.fillText(s.label, 14 + i * 210, 16); });
    if (labels) { c.x.fillStyle = '#9aa5bb'; c.x.font = '11px system-ui';
      c.x.fillText(labels, 14, c.H - 6); }
  }
  function renderFeeTab() {
    if (!isKat()) { /* external: RBF flags are not served by the API */
      var r0 = $('mp-acc-rbf'); if (r0) r0.textContent = 'UNKNOWN';
    }
    if (!state.mp) return;
    var v = feePriorityView(state.mp);
    var set = function (id, val) { var e = $(id); if (e) e.textContent = val; };
    if (isKat()) set('mp-acc-rbf', v.rbfCount !== null ? String(v.rbfCount) : 'UNKNOWN');
    else set('mp-acc-rbf', 'UNKNOWN');
    set('mp-acc-maxfee', v.maxRate !== null ? fmtRate(v.maxRate) : 'UNKNOWN');
    set('mp-acc-vsize', v.totalVsize !== null ? String(v.totalVsize) : 'UNKNOWN');
    var box = $('mp-acc-stats');
    if (box && state.series.length) {
      var maxRbf = Math.max.apply(null, state.series.map(function (p) { return p.rbf || 0; }));
      var maxRate = Math.max.apply(null, state.series.map(function (p) { return p.maxRate || 0; }));
      box.textContent = 'Session window (' + state.series.length + ' polls, 15s apart): '
        + 'most RBF-signalled pending at once ' + (isKat() ? maxRbf : 'UNKNOWN — API does not flag RBF')
        + ' · highest fee rate seen ' + fmtRate(maxRate) + ' ' + feeUnit() + '/vB. '
        + (isKat() && state.windowBlocks
          ? (function () { var w = windowStats(state.windowBlocks, Date.now()).last24h;
              return '24h (computed from live /blocks pagination, bounded): '
                + w.blocks + ' blocks \u00b7 ' + w.txs + ' txs \u00b7 fees '
                + (w.feesKat !== null ? w.feesKat + ' KAT' : 'UNKNOWN')
                + (w.avgSec !== null ? ' \u00b7 avg ' + w.avgSec + 's/block' : '') + '. '; })()
          : '24h statistics: UNKNOWN — window not loaded yet (gateway offline or first poll). ')
        + 'There are no bids or acceleration requests on KAT — this is fee data only.' + staleTag();
    }
    var c = ctx2d('mp-acc-goggles');
    if (c) { c.x.fillStyle = '#0b0e14'; c.x.fillRect(0, 0, c.W, c.H);
      var txs = Array.isArray(state.mp.txs) ? state.mp.txs : [];
      var rects = gogglesModel(txs, 'rbfhi', c.W, c.H);
      if (!rects.length) { c.x.fillStyle = '#eef1f8'; c.x.font = '700 14px system-ui';
        c.x.fillText(isKat() ? 'No RBF-signalled or 5+ ' + feeUnit() + '/vB transactions right now'
          : 'No 5+ ' + feeUnit() + '/vB transactions in the provider\u2019s recent sample', 16, c.H / 2); }
      rects.forEach(function (r) { c.x.fillStyle = r.color;
        c.x.fillRect(r.x + 0.5, r.y + 0.5, Math.max(1, r.w - 1), Math.max(1, r.h - 1)); });
      var note = $('mp-acc-gog-note');
      if (note) note.textContent = rects.length + ' transaction(s) shown, sized by vsize. '
        + (isKat() ? 'RBF-signalled (bip125) or fee rate 5+ ' + feeUnit() + '/vB, live from the gateway.'
          : 'Fee rate 5+ ' + feeUnit() + '/vB in the provider\u2019s recent-tx sample; RBF flags are not served by this API (UNKNOWN).');
    }
    drawLines('mp-acc-trend', [
      { data: state.series.map(function (p) { return p.maxRate; }), color: '#e8323a', label: 'Highest fee rate ' + feeUnit() + '/vB' },
      { data: state.series.map(function (p) { return p.rbf; }), color: '#2fbf8f', label: 'RBF-signalled count' }],
      'Session window · ' + state.series.length + ' polls');
  }
  function renderMining() {
    var blocks = (isKat() && state.windowBlocks && state.windowBlocks.length > (state.blocks || []).length)
      ? state.windowBlocks.slice(0, 144) : (state.blocks || []);
    var v = miningView(blocks, subsidyFor(state.netKey,
      state.st && state.st.height));
    var set = function (id, val) { var e = $(id); if (e) e.textContent = val; };
    set('mp-mine-window', String(v.n));
    set('mp-mine-reward', v.reward !== null ? v.reward : 'UNKNOWN');
    set('mp-mine-avgfees', v.avgBlockFeesKat !== null ? v.avgBlockFeesKat : 'UNKNOWN');
    set('mp-mine-avgtxfee', v.avgTxFeeSat !== null ? String(v.avgTxFeeSat) : 'UNKNOWN');
    var ru = $('mp-mine-reward-unit'); if (ru) ru.textContent = net().unit;
    var au = $('mp-mine-avgfees-unit'); if (au) au.textContent = net().coin + '/block';
    var note = $('mp-mine-note');
    if (note) note.textContent = isKat()
      ? 'Block reward 12.375 KAT + fees, from live gateway block data. Window: last '
        + v.n + ' blocks (144-block + 24h stats computed client-side from bounded /blocks pagination, 50/page via ?before=). '
        + (state.windowBlocks ? (function () { var ws = windowStats(state.windowBlocks, Date.now());
            return 'Last 144: ' + ws.last144.blocks + ' blocks \u00b7 ' + ws.last144.txs + ' txs \u00b7 fees '
              + (ws.last144.feesKat !== null ? ws.last144.feesKat + ' KAT' : 'UNKNOWN') + '. '
              + '24h: ' + ws.last24h.blocks + ' blocks \u00b7 ' + ws.last24h.txs + ' txs \u00b7 fees '
              + (ws.last24h.feesKat !== null ? ws.last24h.feesKat + ' KAT' : 'UNKNOWN') + '. '; })()
          : '144/24h window loading from gateway\u2026 ')
        + 'Fee reference: Ivan\'s testnet target $0.01 per KAT (a penny) \u2014 target/reference only, not a market price and no guarantee; testnet KAT itself has no market value.'
      : 'Subsidy ' + (v.subsidyKnown ? 'per the ' + net().label + ' halving schedule' : 'UNKNOWN in this view — reward shown is fees only')
        + ' + fees from ' + net().provider + '. Fees are UNKNOWN where the API does not serve per-block fee totals ('
        + v.feesKnown + ' of ' + v.n + ' blocks served them). Amounts in ' + net().coin + '.';
    var dv = difficultyView(state.st ? Object.assign({}, state.st,
      { difficulty: state.diff !== null ? state.diff : state.st.difficulty,
        difficultyPrev10: state.diffPrev10 }) : state.st,
      blocks.slice(0, 20), Date.now());
    set('mp-mine-diff', dv.current !== null ? String(dv.current) : 'UNKNOWN');
    var tp = trendPct(dv.avgSec);
    set('mp-mine-trend', tp !== null
      ? (tp > 0 ? '+' : '') + tp + ' % (est. from avg block time vs '
        + dv.targetSec + 's target)' : 'UNKNOWN');
    var hv = halvingView(state.st && state.st.height, net().halving, net().target);
    set('mp-mine-halving', hv.halvingHeight !== null
      ? 'Block ' + hv.halvingHeight : 'UNKNOWN');
    var hn = $('mp-mine-halving-note');
    if (hn) hn.textContent = (isKat()
      ? 'DigiShield retargets every block toward the 150s target — the trend estimate compares the recent average block time with that target. '
      : 'This network retargets every 2016 blocks — the trend estimate compares the recent average block time with its '
        + net().target + 's target. ')
      + (hv.remaining !== null
        ? 'Halving at block ' + hv.halvingHeight + ': ' + hv.remaining
          + ' blocks remaining · ETA ~' + hv.etaDays + ' days at target pace (estimate).'
        : 'Halving countdown UNKNOWN — height not loaded.');
    /* miners donut */
    var c = ctx2d('mp-mine-donut');
    var groups = minerGroups(blocks);
    if (c) { c.x.fillStyle = '#0b0e14'; c.x.fillRect(0, 0, c.W, c.H);
      var total = groups.reduce(function (n, g) { return n + g.count; }, 0);
      if (!total) { c.x.fillStyle = '#eef1f8'; c.x.font = '700 13px system-ui';
        c.x.fillText('Miners UNKNOWN — no blocks loaded', 16, c.H / 2); }
      else { var colors = { anchor: '#f5a623', other: '#2fbf8f', unknown: '#5b6478' };
        var ang = -Math.PI / 2, cx = c.W / 2, cy = c.H / 2, R = Math.min(c.W, c.H) / 2 - 14;
        groups.forEach(function (g) { if (!g.count) return;
          var a2 = ang + (g.count / total) * Math.PI * 2;
          c.x.beginPath(); c.x.moveTo(cx, cy);
          c.x.arc(cx, cy, R, ang, a2); c.x.closePath();
          c.x.fillStyle = colors[g.key]; c.x.fill(); ang = a2; });
        c.x.beginPath(); c.x.arc(cx, cy, R * 0.52, 0, Math.PI * 2);
        c.x.fillStyle = '#0b0e14'; c.x.fill();
        c.x.fillStyle = '#eef1f8'; c.x.font = '700 15px system-ui';
        c.x.textAlign = 'center'; c.x.fillText(total + ' blocks', cx, cy + 5);
        c.x.textAlign = 'left'; } }
    var legend = $('mp-mine-legend');
    if (legend) { legend.textContent = '';
      groups.forEach(function (g) { legend.appendChild(el('div', null,
        g.label + ': ' + g.count + ' block(s)')); });
      if (!isKat()) legend.appendChild(el('div', null,
        'Miner/pool labels come from the provider API (extras.pool) where served; '
        + 'the premine-address grouping only applies to KAT Testnet.')); }
    drawLines('mp-mine-graph', [
      { data: state.series.map(function (p) { return p.hr; }), color: '#00e5ff', label: 'Hashrate est.' },
      { data: state.series.map(function (p) { return p.diff; }), color: '#a855f7', label: 'Difficulty' }],
      'Session window · hashrate = difficulty × 2³² ÷ avg block time (ESTIMATE)');
  }
  function renderNetwork() {
    var v = networkView(state.st, state.presence);
    var set = function (id, val) { var e = $(id); if (e) e.textContent = val; };
    set('mp-net-peers', v.peers !== null ? String(v.peers) : 'UNKNOWN');
    set('mp-net-light', isKat()
      ? (v.light !== null ? String(v.light) : 'UNKNOWN')
      : 'UNKNOWN — KAT-only metric');
    set('mp-net-height', v.height !== null ? String(v.height) : 'UNKNOWN');
    set('mp-net-mempool', v.mempoolTx !== null ? String(v.mempoolTx) : 'UNKNOWN');
    set('mp-net-lag', v.indexerLag !== null ? String(v.indexerLag) : 'UNKNOWN');
    set('mp-net-seeds', isKat()
      ? seedView(state.st, state.seedNetwork, state.gw2).text
      : 'UNKNOWN \u2014 KAT-only metric');
    var lightSub = $('mp-net-light-sub');
    if (lightSub) lightSub.textContent = isKat()
      ? (v.light !== null
        ? 'live \u00b7 gateway /api/presence \u00b7 separate \u2014 not peers'
        : 'UNKNOWN \u2014 gateway offline \u00b7 separate \u2014 not peers')
      : 'separate \u2014 not peers';
    var seedNote = $('mp-net-seed-note');
    if (seedNote && isKat()) seedNote.textContent =
      'Seed connections: ' + seedView(state.st, state.seedNetwork, state.gw2).text
      + '. Light clients are gateway-visible screens (heartbeats, /api/presence); '
      + 'they do not relay blocks and are never counted as peers.';
    set('mp-net-gw', state.mp ? (state.stale ? 'STALE — last known' : 'LIVE') : 'UNKNOWN');
    var c = ctx2d('mp-net-graph');
    if (c) { c.x.fillStyle = '#050914'; c.x.fillRect(0, 0, c.W, c.H);
      var seed = 42; var rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648; };
      c.x.fillStyle = 'rgba(125,180,255,.25)';
      for (var i = 0; i < 130; i++) c.x.fillRect(rnd() * c.W, rnd() * c.H, 1.6, 1.6);
      var cx = c.W / 2, cy = c.H / 2;
      if (!isKat()) { c.x.fillStyle = '#eef1f8'; c.x.font = '700 14px system-ui';
        c.x.fillText('Peer graph UNKNOWN — ' + net().provider, 16, 24);
        c.x.font = '12px system-ui'; c.x.fillStyle = '#9aa5bb';
        c.x.fillText('does not expose peer topology. Best height and mempool above are live from that API;', 16, 44);
        c.x.fillText('nothing about the KAT peer network is shown here.', 16, 60);
      } else if (v.peers === null) { c.x.fillStyle = '#eef1f8';
        c.x.font = '700 14px system-ui';
        c.x.fillText('Peer graph UNKNOWN — connecting to gateway…', 16, c.H / 2);
      } else { var np = Math.min(v.peers, 36), nl = Math.min(v.light || 0, 36);
        var node = function (x, y, r, col) { c.x.beginPath();
          c.x.arc(x, y, r, 0, Math.PI * 2); c.x.fillStyle = col; c.x.fill(); };
        var ring = function (n, r, col, dot) { for (var k = 0; k < n; k++) {
          var a = (k / Math.max(n, 1)) * Math.PI * 2 + 0.4;
          var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.72;
          c.x.strokeStyle = 'rgba(0,229,255,.35)'; c.x.beginPath();
          c.x.moveTo(cx, cy); c.x.lineTo(x, y); c.x.stroke();
          node(x, y, dot, col); } };
        ring(np, 128, '#00e5ff', 4);
        ring(nl, 74, '#2fbf8f', 3);
        node(cx, cy, 9, '#e10618');
        c.x.fillStyle = '#eef1f8'; c.x.font = '700 12px system-ui';
        c.x.textAlign = 'center';
        c.x.fillText('KAT anchor / gateway', cx, cy + 26);
        c.x.fillText(v.peers + ' peers (cyan) · ' + (v.light !== null ? v.light : 'UNKNOWN')
          + ' light clients (green, separate)', cx, 20);
        c.x.textAlign = 'left'; } }
    drawLines('mp-net-history', [
      { data: state.series.map(function (p) { return p.peers; }), color: '#00e5ff', label: 'Peers' },
      { data: state.series.map(function (p) { return p.light; }), color: '#2fbf8f', label: 'Light clients (separate)' }],
      'Session window · ' + state.series.length + ' polls');
  }
  function renderGraphs() {
    var c = ctx2d('mp-graph-area');
    if (c) { c.x.fillStyle = '#0b0e14'; c.x.fillRect(0, 0, c.W, c.H);
      var s = state.series;
      if (s.length < 2) collecting(c, 'Collecting session polls — the stacked area appears after the next poll (15s).');
      else { var max = 0;
        s.forEach(function (p) { var t = p.bands.low + p.bands.med + p.bands.high;
          if (t > max) max = t; });
        if (max <= 0) max = 1;
        var cols = ['low', 'med', 'high'];
        cols.forEach(function (k, ki) {
          c.x.beginPath();
          s.forEach(function (p, i) { var base = 0;
            for (var q = 0; q < ki; q++) base += p.bands[cols[q]];
            var px = 8 + i * (c.W - 16) / Math.max(s.length - 1, 1);
            var py = c.H - 22 - ((base + p.bands[k]) / max) * (c.H - 48);
            if (i === 0) c.x.moveTo(px, py); else c.x.lineTo(px, py); });
          for (var i2 = s.length - 1; i2 >= 0; i2--) { var b2 = 0;
            for (var q2 = 0; q2 < ki; q2++) b2 += s[i2].bands[cols[q2]];
            var px2 = 8 + i2 * (c.W - 16) / Math.max(s.length - 1, 1);
            var py2 = c.H - 22 - (b2 / max) * (c.H - 48);
            c.x.lineTo(px2, py2); }
          c.x.closePath(); c.x.fillStyle = BAND_COLOR[k]; c.x.globalAlpha = 0.75;
          c.x.fill(); c.x.globalAlpha = 1; });
        c.x.fillStyle = '#eef1f8'; c.x.font = '700 12px system-ui';
        c.x.fillText('Mempool by vBytes — green under 2 · amber 2–5 · red 5+ ' + feeUnit() + '/vB · session span '
          + Math.round((s[s.length - 1].t - s[0].t) / 1000) + 's of 2H (LIVE) window', 12, 16); } }
    var b = ctx2d('mp-graph-brush');
    if (b) { b.x.fillStyle = '#101623'; b.x.fillRect(0, 0, b.W, b.H);
      var s2 = state.series;
      if (s2.length >= 2) { var mx = Math.max.apply(null, s2.map(function (p) { return p.vsize; }).concat([1]));
        b.x.beginPath(); b.x.moveTo(0, b.H);
        s2.forEach(function (p, i) { b.x.lineTo(i * b.W / Math.max(s2.length - 1, 1),
          b.H - (p.vsize / mx) * (b.H - 6)); });
        b.x.lineTo(b.W, b.H); b.x.closePath();
        b.x.fillStyle = '#3d5a99'; b.x.fill(); } }
    var vbs = vbsSeries(state.series);
    drawLines('mp-graph-vbs', [
      { data: vbs.map(function (p) { return p.vbs; }), color: '#f5a623', label: 'vB/s (session estimate)' }],
      'Session window · ' + state.series.length + ' polls');
    var note = $('mp-graph-note');
    if (note && state.series.length) note.textContent = 'Session window: '
      + state.series.length + ' polls × 15s = '
      + Math.round(state.series.length * 15) + 's collected of the 2H (LIVE) range. '
      + (state.windowBlocks
        ? (function () { var w = windowStats(state.windowBlocks, Date.now()).last24h;
            return '24h chain stats (computed from bounded live /blocks pagination): '
              + w.blocks + ' blocks \u00b7 ' + w.txs + ' txs \u00b7 fees '
              + (w.feesKat !== null ? w.feesKat + ' KAT' : 'UNKNOWN')
              + '. 1W mempool history stays greyed \u2014 no such history is served or fabricated.'; })()
        : '24h chain stats load from bounded /blocks pagination; 1W mempool history is not served and none is fabricated.');
  }
  function renderBlocksTab() {
    var box = $('mp-blocks-list'); if (!box) return;
    box.textContent = '';
    var blocks = state.blocks || [];
    if (!blocks.length) { box.textContent = 'Blocks UNKNOWN — connecting…'; return; }
    var head = el('div', 'mp-txhead');
    head.appendChild(el('span', null, 'BLOCK'));
    head.appendChild(el('span', null, 'FEES ' + net().coin));
    head.appendChild(el('span', null, 'TXS · TIME'));
    box.appendChild(head);
    blocks.forEach(function (bl) {
      var row = el('button', 'mp-txrow'); row.type = 'button';
      row.appendChild(el('span', null, '#' + bl.height + ' · '
        + String(bl.hash || '').slice(0, 14) + '…'));
      row.appendChild(el('span', null, bl.totalFeesSat !== null && bl.totalFeesSat !== undefined
        ? kat(bl.totalFeesSat) : 'UNKNOWN'));
      row.appendChild(el('span', null, (bl.nTx !== null && bl.nTx !== undefined ? bl.nTx : 'UNKNOWN')
        + ' tx · ' + ago(bl.time, Date.now())
        + (bl.miner ? ' · ' + String(bl.miner).slice(0, 16) : '')));
      row.addEventListener('click', function () {
        showSection('dashboard');
        lookup(String(isKat() ? bl.height : (bl.hash || bl.height)), 'Block'); });
      box.appendChild(row);
    });
  }
  function pushSeries() {
    if (!state.mp) return;
    var dv = difficultyView(state.st, state.blocks ? state.blocks.slice(0, 20) : null, Date.now());
    var diff = state.diff !== null ? state.diff
      : (state.st ? num(state.st.difficulty) : null);
    var fp = feePriorityView(state.mp);
    state.series.push({ t: Date.now(), total: state.mp.total || 0,
      vsize: state.mp.totalVsize || 0, bands: bandVsize(state.mp),
      maxRate: fp.maxRate, rbf: fp.rbfCount,
      peers: state.st ? num(state.st.peers) : null,
      light: isKat() && state.presence
        ? num(state.presence.light_clients_online) : null,
      diff: diff,
      hr: diff !== null && dv.avgSec ? diff * 4294967296 / dv.avgSec : null });
    if (state.series.length > 480) state.series.shift();
    state.history.push(state.mp.total || 0);
    if (state.history.length > 120) state.history.shift();
  }
  function showSection(name) {
    state.section = name;
    document.querySelectorAll('[data-mp-section]').forEach(function (sec) {
      sec.hidden = sec.getAttribute('data-mp-section') !== name; });
    document.querySelectorAll('[data-mp-tab]').forEach(function (t) {
      t.setAttribute('aria-selected',
        t.getAttribute('data-mp-tab') === name ? 'true' : 'false'); });
    var head = $('mp-shared-head');
    if (head) head.style.display =
      (name === 'dashboard' || name === 'fee' || name === 'mining') ? '' : 'none';
    if (name === 'fee') renderFeeTab();
    if (name === 'mining') renderMining();
    if (name === 'network') renderNetwork();
    if (name === 'graphs') renderGraphs();
    if (name === 'blocks') renderBlocksTab();
  }
  function applyNetwork() {
    var n = net();
    var btn = $('mp-net-name'); if (btn) btn.textContent = n.label;
    var ic = $('mp-net-ic'); if (ic) { ic.textContent = n.mark;
      ic.style.background = n.color; }
    document.querySelectorAll('[data-mp-band]').forEach(function (b) {
      var k = b.getAttribute('data-mp-band');
      if (k && k !== 'all') b.textContent = bandLabel(k); });
    var lab = $('mp-net-label');
    if (lab) lab.textContent = n.label.toUpperCase() + ' · ' + n.status;
    var note = $('mp-net-note');
    if (note) note.textContent = n.mainnet
      ? 'Explorer view — wallet signing NOT LIVE'
      : isKat() ? '' : 'Read-only explorer data — ' + n.provider;
    var dt = $('mp-diff-title');
    if (dt) dt.textContent = isKat() ? 'Difficulty — DigiShield' : 'Difficulty Adjustment';
    var mt = $('mp-mine-diff-title');
    if (mt) mt.textContent = isKat() ? 'DIFFICULTY ADJUSTMENT — DIGISHIELD' : 'DIFFICULTY ADJUSTMENT';
    var ap = $('mp-about-provider'); if (ap) ap.textContent = n.provider;
    var dn = $('mp-diff-note');
    if (dn) dn.textContent = isKat()
      ? 'KAT retargets every block with DigiShield — no 2016-block adjustment epoch. The bar tracks time into the current block against the 150s target; the next retarget is the next block.'
      : n.label + ' retargets every 2016 blocks. The bar tracks time into the current block against its '
        + n.target + 's target; the % change is the provider\u2019s live difficulty-adjustment estimate.';
    var ft = $('mp-fee-title');
    if (ft) ft.textContent = isKat() ? 'FEE PRIORITY (RBF) — NO ACCELERATOR ON KAT' : 'FEE PRIORITY (RBF)';
    var fh = $('mp-fee-honesty');
    if (fh) fh.textContent = isKat()
      ? 'KAT has no accelerator service — no paid bids, no acceleration requests, nothing to buy. This view tracks the transactions that fee-bump themselves: RBF-signalled (bip125) pending transactions and the highest fee rates in the mempool. To move faster on KAT you replace-by-fee from your own wallet.'
      : 'No accelerator service is provided by this view on any network — no paid bids, no requests. On '
        + n.label + ' this view tracks the highest fee rates in the provider\u2019s recent sample; RBF flags are not served by this API, so the RBF count is UNKNOWN.';
    state.series = []; state.history = []; state.shown = PAGE;
    state.mp = null; state.st = null; state.blocks = null;
    state.presence = null; state.diff = null; state.stale = false;
  }
  function selectNetwork(key) {
    var n = NETWORKS[key];
    if (!n || n.locked) return false;
    state.netKey = key;
    try { if (window.localStorage) window.localStorage.setItem(NET_KEY, key); } catch (e) {}
    applyNetwork();
    renderAll();
    poll();
    return true;
  }
  if (typeof window !== 'undefined') window.__katSelectNetwork = selectNetwork;

  function identityLine() {
    return state.identity ? state.identity.line
      : 'gateway UNKNOWN — genesis identity check pending';
  }
  function publishIdentity() {
    if (!isKat()) return;
    var v = state.identity;
    try {
      window.__katIdentity = { state: v ? v.state : 'pending',
        line: identityLine(),
        chain: state.st && state.st.chain || '',
        genesisHash: state.genesisHash || '', at: Date.now() };
      window.__katIdentityLine = function () { return identityLine(); };
    } catch (e) {}
    var ab = $('mp-about-identity');
    if (ab) { ab.textContent = identityLine();
      ab.style.color = v && v.state === 'mismatch' ? '#e8323a'
        : v && v.state === 'verified' ? '#2fbf8f' : ''; }
  }
  function refreshIdentity() {
    if (!isKat()) return;
    state.identity = genesisVerdict({
      chain: state.st && state.st.chain,
      genesisHash: state.genesisHash,
      height: state.st && state.st.height,
      bestHash: state.st && state.st.bestHash });
    publishIdentity();
  }
  function renderAll() {
    renderCubes(); renderFees(); renderDifficulty(); drawGoggles();
    drawIncoming(); renderStats(); renderReplacements(); renderRecent();
    renderFeeTab(); renderMining(); renderNetwork(); renderGraphs();
    renderBlocksTab();
    publishIdentity();
    var src = $('mp-source');
    if (src && state.mp) src.textContent = isKat()
      ? 'Data source: live KAT testnet gateway mempool · ' + state.mp.total + ' txs · '
        + state.mp.totalVsize + ' vB · fees ' + kat(state.mp.totalFeeSat)
        + ' KAT · updates every 15s · gateway cross-check state (CROSS-CHECKED/PARTIAL/DEGRADED + exact reason) in the badge above. '
        + identityLine() + '.'
        + staleTag()
      : 'Data source: ' + net().provider + ' · ' + state.mp.total + ' txs · '
        + state.mp.totalVsize + ' vB · fees ' + kat(state.mp.totalFeeSat) + ' '
        + net().coin + ' · updates every 15s · read-only.' + staleTag();
  }
  function getJ(base, p) { return fetch(base + p, { cache: 'no-store',
    credentials: 'omit', headers: { accept: 'application/json' } })
    .then(function (r) { return r.json(); }); }
  var GW2 = 'https://gateway2.8ie8ieengine.xyz';
  /* Bounded /blocks pagination for the 144-block + 24h windows:
   * 50/page via ?before=<height>, at most 12 pages, refreshed at
   * most every 5 min. Stops at 24h of chain time or when a page
   * adds no new heights. Failures keep the last window. */
  function refreshWindow() {
    if (state.windowBusy || Date.now() - state.windowAt < 300000)
      return Promise.resolve();
    state.windowBusy = true;
    var acc = [], seen = {}, pages = 0;
    var cutoff = Date.now() / 1000 - 86400;
    function page(before) {
      if (pages >= 12) return Promise.resolve();
      pages++;
      return get('/blocks?limit=50' + (before !== null ? '&before=' + before : ''))
        .then(function (d) {
          var rows = d && Array.isArray(d.blocks) ? d.blocks : [];
          var added = 0, minH = null, minT = null;
          rows.forEach(function (b) {
            if (num(b.height) === null || seen[b.height]) return;
            seen[b.height] = 1; acc.push(b); added++;
            if (minH === null || b.height < minH) minH = b.height;
            if (num(b.time) !== null && (minT === null || b.time < minT)) minT = b.time; });
          if (!added || minH === null || minH <= 0
              || (acc.length >= 144 && minT !== null && minT < cutoff))
            return null;
          return page(minH - 1);
        }).catch(function () { return null; });
    }
    return page(null).then(function () {
      state.windowBusy = false;
      if (acc.length) { state.windowBlocks = acc; state.windowAt = Date.now(); }
    });
  }
  function pollKat() {
    return Promise.all([
      get('/api/mempool').catch(function () { return null; }),
      get('/status').catch(function () { return null; }),
      get('/blocks?limit=50').catch(function () { return null; }),
      get('/api/presence').catch(function () { return null; }),
      getJ(GW2, '/status').catch(function () { return null; }),
      getJ(GW2, '/network').catch(function () { return null; })
    ]).then(function (rs) {
      var mp = rs[0], st = rs[1], bl = rs[2];
      if (rs[3] && typeof rs[3] === 'object'
          && num(rs[3].light_clients_online) !== null) state.presence = rs[3];
      if (rs[4] && typeof rs[4] === 'object' && num(rs[4].height) !== null)
        state.gw2 = rs[4];
      if (rs[5] && typeof rs[5] === 'object') state.seedNetwork = rs[5];
      if (st && typeof st.height === 'number') state.st = st;
      if (st && typeof st.height === 'number') noteHeight(st.height);
      if (bl && Array.isArray(bl.blocks)) state.blocks = bl.blocks;
      if (mp && typeof mp.total === 'number') {
        state.mp = mp; state.stale = false; state.at = Date.now();
      } else if (state.mp) { state.stale = true; }
      /* Genesis identity check: /block/0 throttled to 5 min;
       * the verdict recomputes every poll from the last known
       * genesis hash + fresh /status (chain/height/bestHash). */
      if (Date.now() - state.genesisAt > 300000) {
        state.genesisAt = Date.now();
        get('/block/0').then(function (d) {
          var b = (d && d.block) || d || {};
          if (typeof b.hash === 'string') state.genesisHash = b.hash;
          refreshIdentity(); renderAll();
        }).catch(function () {});
      }
      refreshIdentity();
      var done = function () { pushSeries(); renderAll(); };
      /* Difficulty + DigiShield change vs 10 blocks ago from live
       * /block difficulty (primary /status carries no difficulty;
       * gateway2 /status does and is the fallback). Cached per
       * height so this is 2 bounded reads per new block. */
      var hgt = state.st && typeof state.st.height === 'number'
        ? state.st.height : null;
      var jobs = [refreshWindow()];
      if (hgt !== null && state.diffHeight !== hgt) {
        var grabDiff = function (h) {
          return get('/block/' + h).then(function (bd) {
            var b = (bd && bd.block) || bd || {};
            return num(b.difficulty) !== null ? num(b.difficulty)
              : bitsDiff(b.bits);
          }).catch(function () { return null; }); };
        jobs.push(Promise.all([grabDiff(hgt),
          hgt >= 10 ? grabDiff(hgt - 10) : Promise.resolve(null)])
          .then(function (ds) {
            if (ds[0] !== null) { state.diff = ds[0]; state.diffHeight = hgt; }
            else if (state.gw2 && num(state.gw2.difficulty) !== null) {
              state.diff = state.gw2.difficulty; state.diffHeight = hgt; }
            if (ds[1] !== null) state.diffPrev10 = ds[1];
          }));
      } else if (hgt !== null && state.diff === null
          && state.gw2 && num(state.gw2.difficulty) !== null) {
        state.diff = state.gw2.difficulty; state.diffHeight = hgt;
      }
      return Promise.all(jobs).then(done);
    }).catch(function () { if (state.mp) state.stale = true; renderAll(); });
  }
  function pollExternal() {
    var api = net().api;
    var grab = function (p) { return getJ(api, p).catch(function () { return null; }); };
    return Promise.all([grab('/mempool'), grab('/v1/fees/recommended'),
      grab('/v1/fees/mempool-blocks'), grab('/v1/blocks'),
      grab('/mempool/recent'), grab('/v1/difficulty-adjustment')])
    .then(function (rs) {
      if (!rs[0] || typeof rs[0].count !== 'number') {
        if (state.mp) state.stale = true; renderAll(); return; }
      var v = normalizeExternal(net(), { mempool: rs[0], fees: rs[1] || {},
        projBlocks: rs[2], blocks: rs[3], recent: rs[4], diffAdj: rs[5] });
      state.mp = v.mp; state.st = v.st; state.blocks = v.blocks;
      if (v.st && typeof v.st.height === 'number') noteHeight(v.st.height);
      state.diff = v.st.difficulty; state.presence = null;
      state.stale = false; state.at = Date.now();
      pushSeries(); renderAll();
    }).catch(function () { if (state.mp) state.stale = true; renderAll(); });
  }
  function poll() {
    return isKat() ? pollKat() : pollExternal();
  }
  document.querySelectorAll('[data-mp-band]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.filter = b.getAttribute('data-mp-band') || 'all';
      document.querySelectorAll('[data-mp-band]').forEach(function (xb) {
        xb.setAttribute('aria-pressed',
          xb.getAttribute('data-mp-band') === state.filter ? 'true' : 'false');
      });
      drawGoggles();
    });
  });
  var moreBtn = $('mp-recent-more');
  if (moreBtn) moreBtn.addEventListener('click', function () {
    state.shown += PAGE; renderRecent();
  });
  document.querySelectorAll('[data-mp-tab]').forEach(function (t) {
    t.addEventListener('click', function () {
      showSection(t.getAttribute('data-mp-tab')); });
  });
  document.querySelectorAll('[data-mp-gtab]').forEach(function (t) {
    t.addEventListener('click', function () {
      var g = t.getAttribute('data-mp-gtab');
      document.querySelectorAll('[data-mp-gtab]').forEach(function (x) {
        x.setAttribute('aria-pressed', x === t ? 'true' : 'false'); });
      if (g === 'goggles') showSection('dashboard');
      else if (g === 'mining') showSection('mining');
      else if (g === 'network') showSection('network');
      else if (g === 'more') showSection('about');
    });
  });
  /* network switcher menu */
  var menu = $('mp-net-menu'), netBtn = $('mp-net-btn');
  if (menu) { Object.keys(NETWORKS).forEach(function (key) {
    var n = NETWORKS[key];
    var row = el('button', 'mp-netrow'); row.type = 'button';
    row.setAttribute('role', 'option');
    row.setAttribute('data-mp-network', key);
    var ic = el('span', 'mp-net-ic', n.mark); ic.style.background = n.color;
    row.appendChild(ic);
    row.appendChild(el('span', null, n.label));
    row.appendChild(el('span', 'st', n.status));
    if (n.locked) { row.disabled = true;
      row.title = 'KAT Mainnet is NOT LIVE — blocked by the Phase 2 gate'; }
    row.addEventListener('click', function () {
      if (selectNetwork(key)) { menu.hidden = true;
        if (netBtn) netBtn.setAttribute('aria-expanded', 'false'); }
    });
    menu.appendChild(row);
  }); }
  if (netBtn && menu) netBtn.addEventListener('click', function () {
    menu.hidden = !menu.hidden;
    netBtn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
  });
  applyNetwork();
  showSection('dashboard');
  renderAll();
  poll();
  if (typeof setInterval === 'function') setInterval(poll, 15000);
  if (typeof window !== 'undefined') window.__katMempoolPoll = poll;
})();
