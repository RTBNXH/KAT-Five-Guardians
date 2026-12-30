/* BlockExplorer-style Explorer rebuild (P6, 2026-12-26).
 * Sub-views Home | Blocks | Transactions | Broadcast + search,
 * inside the existing Explorer panel; all other portal content
 * below it is untouched. Dark cards, blue accent, mobile-first
 * (tables scroll-x). Data: gateway /status, /blocks, /txs,
 * /search, /block, /tx, POST /api/tx/broadcast. Honest states:
 * missing data renders UNKNOWN; KAT has no market price — the
 * header shows the production-cost EVALUATION (src/
 * kat-evaluation.js), never a price. textContent only. */
(function () {
  'use strict';
  var app = document.getElementById('bx-app');
  if (!app) return;
  var GW = (typeof window !== 'undefined' && window.KAT_GATEWAY)
    || 'https://gateway.8ie8ieengine.xyz';
  /* gateway1 /status carries height/peers/markets but NOT
   * difficulty/hashrate/avgBlockSeconds; gateway2 /status serves
   * difficulty + networkHashrate + avgBlockSeconds live. The
   * evaluation reads those real fields (never invented). */
  var GW2 = 'https://gateway2.8ie8ieengine.xyz';
  /* Block found/solved indication (Ivan 2026-12-30): baseline on
   * first sighting, banner + newest-row flash on a real height
   * rise, reorg warning on a fall. Never invented. */
  var lastBxHeight = null, bxFlashHeight = null, bxFlashUntil = 0;
  function noteBxHeight(h) {
    if (typeof h !== 'number') return;
    if (lastBxHeight === null) { lastBxHeight = h; return; }
    if (h === lastBxHeight) return;
    var prev = lastBxHeight; lastBxHeight = h;
    var banner = document.getElementById('bx-block-found');
    if (!banner) return;
    if (h > prev) { bxFlashHeight = h; bxFlashUntil = Date.now() + 30000;
      banner.textContent = '⛏ BLOCK FOUND / SOLVED — #' + h
        + (h - prev > 1 ? ' (+' + (h - prev) + ' blocks)' : '')
        + ' · chain height ' + h + ' · '
        + new Date().toLocaleTimeString();
      banner.className = 'bx-block-found show';
    } else {
      banner.textContent = '⚠ HEIGHT MOVED DOWN ' + prev + ' → ' + h
        + ' — possible reorg, verify before trusting';
      banner.className = 'bx-block-found show reorg';
    }
    banner.hidden = false;
  }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function get(path, base) {
    return fetch((base || GW) + path,
      { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().then(function (j) {
        return { status: r.status, data: j }; }); })
      .catch(function () { return { status: 0, data: null }; });
  }
  function fmtInt(n) {
    return typeof n === 'number' ? n.toLocaleString('en-US') : 'UNKNOWN';
  }
  function fmtBytes(n) {
    if (typeof n !== 'number') return 'UNKNOWN';
    if (n >= 1048576) return (n / 1048576).toFixed(2) + ' MiB';
    if (n >= 1024) return (n / 1024).toFixed(2) + ' KiB';
    return n + ' B';
  }
  function fmtKat(sat) {
    if (typeof sat !== 'number') return 'UNKNOWN';
    var v = (sat / 1e8).toFixed(8).replace(/0+$/, '').replace(/\.$/, '.0');
    return v + ' KAT';
  }
  function ago(tsSec) {
    if (typeof tsSec !== 'number') return 'UNKNOWN';
    var s = Math.max(0, Math.floor(Date.now() / 1000) - tsSec);
    if (s < 60) return s + ' seconds ago';
    if (s < 3600) return Math.floor(s / 60) + ' minutes ago';
    if (s < 86400) return Math.floor(s / 3600) + ' hours ago';
    return Math.floor(s / 86400) + ' days ago';
  }
  function fmtTime(tsSec) {
    if (typeof tsSec !== 'number') return 'UNKNOWN';
    var d = new Date(tsSec * 1000);
    function p(x) { return String(x).padStart(2, '0'); }
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-'
      + p(d.getUTCDate()) + ' ' + p(d.getUTCHours()) + ':'
      + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' UTC';
  }
  function fmtInterval(sec) {
    if (typeof sec !== 'number') return '—';
    if (sec < 60) return sec + 's';
    return Math.floor(sec / 60) + 'm' + (sec % 60) + 's';
  }
  function shortHash(h) {
    if (typeof h !== 'string' || h.length < 14) return String(h || 'UNKNOWN');
    return h.slice(0, 6) + '…' + h.slice(-4);
  }
  var VIEWS = ['home', 'blocks', 'txs', 'broadcast', 'detail'];
  var lastView = 'home';
  function showView(name) {
    if (name !== 'detail') lastView = name;
    VIEWS.forEach(function (v) {
      var s = $('bx-' + v);
      if (s) s.hidden = v !== name;
    });
    app.querySelectorAll('[data-bx-view]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-bx-view') === name);
    });
    if (name === 'blocks' && !blocksLoaded) loadBlocks(true);
    if (name === 'txs' && !txsLoaded) loadTxs(true);
  }
  app.querySelectorAll('[data-bx-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      showView(b.getAttribute('data-bx-view'));
    });
  });
  app.querySelectorAll('[data-bx-goto]').forEach(function (b) {
    b.addEventListener('click', function () {
      showView(b.getAttribute('data-bx-goto'));
    });
  });
  var backBtn = $('bx-back');
  if (backBtn) backBtn.addEventListener('click', function () {
    showView(lastView);
  });

  function stat(id, v) { var n = $(id); if (n) n.textContent = v; }

  function renderEval(st, ev) {
    var refEl = $('bx-eval-ref');
    if (refEl) refEl.textContent = KAT_DISPLAY_REFERENCE_LINE
      + ' · penny reference only — not a market price, KAT is not'
      + ' listed, testnet coins have no value';
    var valueEl = $('bx-eval-value');
    var src = ev || st;
    var hashrate = null;
    if (src && typeof src.hashrate === 'number' && src.hashrate > 0) {
      hashrate = src.hashrate;
    } else if (src && typeof src.networkHashrate === 'number'
        && src.networkHashrate > 0) {
      hashrate = src.networkHashrate;
    } else if (src) {
      hashrate = katHashrateFromDifficulty(src.difficulty,
        src.avgBlockSeconds);
    }
    var usd = (src && hashrate !== null)
      ? katProductionCostUsdPerKat(hashrate, src.avgBlockSeconds)
      : null;
    var fmt = usd !== null ? formatKatEvalUsd(usd) : null;
    if (valueEl) {
      valueEl.textContent = fmt !== null ? fmt + ' per KAT'
        : KAT_EVAL_UNAVAILABLE;
    }
    stat('bx-ev-hashrate', hashrate !== null
      ? fmtInt(Math.round(hashrate)) + ' H/s' : 'UNKNOWN');
    stat('bx-ev-difficulty', src && typeof src.difficulty === 'number'
      ? String(src.difficulty) : 'UNKNOWN');
    stat('bx-ev-blocktime', src && typeof src.avgBlockSeconds === 'number'
      ? src.avgBlockSeconds.toFixed(1) + ' s' : 'UNKNOWN');
    var sc = $('bx-ev-scenarios');
    if (sc && src && typeof src.avgBlockSeconds === 'number') {
      sc.textContent = '';
      katEvalScenarios(src.avgBlockSeconds).forEach(function (row) {
        var label = row.hashrate >= 1e9 ? (row.hashrate / 1e9) + ' GH/s'
          : row.hashrate >= 1e6 ? (row.hashrate / 1e6) + ' MH/s'
          : row.hashrate + ' H/s';
        var tr = el('tr');
        tr.appendChild(el('td', null, label));
        tr.appendChild(el('td', null,
          row.usdPerKat !== null ? formatKatEvalUsd(row.usdPerKat)
            : 'UNKNOWN'));
        sc.appendChild(tr);
      });
    }
    stat('bx-ev-insc', st && typeof st.inscriptionCount === 'number'
      ? fmtInt(st.inscriptionCount) : 'UNKNOWN');
    stat('bx-ev-trades', st && st.markets
      && typeof st.markets.trades === 'number'
      ? fmtInt(st.markets.trades) : 'UNKNOWN');
    stat('bx-ev-listings', st && st.markets
      && typeof st.markets.activeListings === 'number'
      ? fmtInt(st.markets.activeListings) : 'UNKNOWN');
    var height = st && typeof st.height === 'number' ? st.height
      : (src && typeof src.height === 'number' ? src.height : null);
    var supply = katMinedSupplyKat(height);
    stat('bx-ev-supply', supply !== null
      ? fmtInt(Math.round(supply)) + ' KAT mined (est. height x 12.375)'
        + ' of 20,999,987.541 max'
      : 'UNKNOWN');
    stat('bx-ev-height', height !== null ? fmtInt(height) : 'UNKNOWN');
    var peers = st && typeof st.peers === 'number' ? st.peers
      : (src && typeof src.peers === 'number' ? src.peers : null);
    stat('bx-ev-peers', peers !== null ? fmtInt(peers) : 'UNKNOWN');
    stat('bx-ev-source', src && src.__evalSource ? src.__evalSource
      : 'UNKNOWN — no live gateway data');
  }

  function blockRowHome(b) {
    var row = el('div', 'bx-row');
    var left = el('div');
    var link = el('button', 'bx-link', fmtInt(b.height));
    link.addEventListener('click', function () { openBlock(b.height); });
    left.appendChild(link);
    left.appendChild(el('div', 'bx-dim', ago(b.time)));
    var right = el('div', 'bx-right');
    right.appendChild(el('div', null, fmtBytes(b.size)));
    right.appendChild(el('div', 'bx-dim', fmtInt(b.nTx) + ' txs'));
    row.appendChild(left);
    row.appendChild(right);
    return row;
  }
  function txRowHome(t) {
    var row = el('div', 'bx-row');
    var link = el('button', 'bx-link', shortHash(t.txid));
    link.addEventListener('click', function () { openTx(t.txid); });
    var right = el('div', 'bx-right');
    right.appendChild(el('div', null, fmtKat(t.totalOutSat)));
    row.appendChild(link);
    row.appendChild(right);
    return row;
  }

  function loadHome() {
    Promise.all([get('/status'), get('/status', GW2)])
      .then(function (rs) {
        var st = rs[0].data && rs[0].data.ok ? rs[0].data : null;
        var ev = rs[1].data && rs[1].data.ok ? rs[1].data : null;
        if (ev && (typeof ev.difficulty === 'number'
            || typeof ev.networkHashrate === 'number')) {
          ev.__evalSource = 'gateway2 /status (live difficulty/'
            + 'networkHashrate/avgBlockSeconds)';
        } else if (st && typeof st.height === 'number') {
          /* Fallback: difficulty from the tip block + avg interval
           * from the latest blocks, both live gateway1 reads. */
          return Promise.all([get('/block/' + st.height),
            get('/blocks?limit=10')]).then(function (bs) {
            var blk = bs[0].data && bs[0].data.block;
            var blocks = bs[1].data && bs[1].data.blocks;
            var avg = null;
            if (Array.isArray(blocks) && blocks.length > 1
                && typeof blocks[0].time === 'number'
                && typeof blocks[blocks.length - 1].time === 'number') {
              avg = (blocks[0].time
                - blocks[blocks.length - 1].time)
                / (blocks.length - 1);
            }
            ev = blk && typeof blk.difficulty === 'number' && avg > 0
              ? { difficulty: blk.difficulty, avgBlockSeconds: avg,
                  height: st.height, peers: st.peers,
                  __evalSource: 'gateway /block tip difficulty +'
                    + ' latest-blocks avg interval (live)' }
              : null;
            finishHome(st, ev);
          });
        } else {
          ev = null;
        }
        finishHome(st, ev);
      });
    function finishHome(st, ev) {
      noteBxHeight(st && typeof st.height === 'number' ? st.height
        : (ev && typeof ev.height === 'number' ? ev.height : null));
      stat('bx-h', st ? fmtInt(st.height)
        : (ev ? fmtInt(ev.height) : 'UNKNOWN'));
      stat('bx-peers', st ? fmtInt(st.peers)
        : (ev ? fmtInt(ev.peers) : 'UNKNOWN'));
      stat('bx-mempool', st ? fmtInt(st.mempoolTx) : 'UNKNOWN');
      stat('bx-insc', st ? fmtInt(st.inscriptionCount) : 'UNKNOWN');
      renderEval(st, ev);
    }
    get('/blocks?limit=10').then(function (r) {
      var box = $('bx-latest-blocks');
      if (!box) return;
      box.textContent = '';
      var blocks = r.data && Array.isArray(r.data.blocks)
        ? r.data.blocks : null;
      if (!blocks || !blocks.length) {
        box.appendChild(el('div', 'bx-dim',
          'Latest blocks UNKNOWN — gateway unreachable.'));
        return;
      }
      blocks.forEach(function (b, bi) {
        var row = blockRowHome(b);
        if (bi === 0 && b.height === bxFlashHeight
            && Date.now() < bxFlashUntil) row.className += ' bx-flash';
        box.appendChild(row); });
    });
    get('/txs?limit=10').then(function (r) {
      var box = $('bx-latest-txs');
      if (!box) return;
      box.textContent = '';
      var txs = r.data && Array.isArray(r.data.txs) ? r.data.txs : null;
      if (!txs || !txs.length) {
        box.appendChild(el('div', 'bx-dim',
          'Latest transactions UNKNOWN — gateway unreachable.'));
        return;
      }
      txs.forEach(function (t) { box.appendChild(txRowHome(t)); });
    });
    get('/katlas/status').then(function (r) {
      stat('bx-ev-katlas', r.data && r.data.ok
        ? fmtInt(r.data.claimedCount) + ' Plots claimed'
        : 'UNKNOWN');
    });
  }

  var blocksLoaded = false;
  var blocksBefore = null;
  var blocksDone = false;
  function loadBlocks(first) {
    var out = $('bx-blocks-out');
    var body = $('bx-blocks-body');
    if (!body) return;
    if (first) { body.textContent = ''; blocksBefore = null; blocksDone = false; }
    if (blocksDone) return;
    if (out) out.textContent = 'Loading blocks…';
    var path = '/blocks?limit=25' + (blocksBefore !== null
      ? '&before=' + blocksBefore : '');
    get(path).then(function (r) {
      var blocks = r.data && Array.isArray(r.data.blocks)
        ? r.data.blocks : null;
      if (!blocks) {
        if (out) out.textContent = 'Blocks UNKNOWN — gateway unreachable.';
        return;
      }
      blocksLoaded = true;
      if (r.data && typeof r.data.indexerHeight === 'number') {
        stat('bx-blocks-count', fmtInt(r.data.indexerHeight + 1)
          + ' blocks since inception (testnet)');
      }
      blocks.forEach(function (b) {
        var tr = el('tr');
        var hCell = el('td');
        var link = el('button', 'bx-link', fmtInt(b.height));
        link.addEventListener('click', function () { openBlock(b.height); });
        hCell.appendChild(link);
        tr.appendChild(hCell);
        tr.appendChild(el('td', null, shortHash(b.hash)));
        tr.appendChild(el('td', null, fmtTime(b.time)));
        tr.appendChild(el('td', null, fmtInterval(b.intervalSec)));
        tr.appendChild(el('td', null, fmtInt(b.nTx)));
        tr.appendChild(el('td', null,
          typeof b.size === 'number' ? fmtInt(b.size) : 'UNKNOWN'));
        tr.appendChild(el('td', null,
          typeof b.nonce === 'number' ? fmtInt(b.nonce) : 'UNKNOWN'));
        tr.appendChild(el('td', null, fmtInt(b.confirmations)));
        body.appendChild(tr);
      });
      if (!blocks.length || blocks[blocks.length - 1].height <= 0) {
        blocksDone = true;
        if (out) out.textContent = 'End of block history (genesis reached).';
      } else {
        blocksBefore = blocks[blocks.length - 1].height - 1;
        if (out) out.textContent = blocks.length + ' blocks loaded.';
      }
      var more = $('bx-blocks-more');
      if (more) more.disabled = blocksDone;
    });
  }
  var blocksMore = $('bx-blocks-more');
  if (blocksMore) blocksMore.addEventListener('click', function () {
    loadBlocks(false);
  });

  var txsLoaded = false;
  var txsCursor = null;
  var txsDone = false;
  function loadTxs(first) {
    var out = $('bx-txs-out');
    var body = $('bx-txs-body');
    if (!body) return;
    if (first) { body.textContent = ''; txsCursor = null; txsDone = false; }
    if (txsDone) return;
    if (out) out.textContent = 'Loading transactions…';
    var path = '/txs?limit=25' + (txsCursor
      ? '&cursor=' + encodeURIComponent(txsCursor) : '');
    get(path).then(function (r) {
      var txs = r.data && Array.isArray(r.data.txs) ? r.data.txs : null;
      if (!txs) {
        if (out) out.textContent = 'Transactions UNKNOWN — gateway unreachable.';
        return;
      }
      txsLoaded = true;
      txs.forEach(function (t) {
        var tr = el('tr');
        var hCell = el('td');
        var link = el('button', 'bx-link', shortHash(t.txid));
        link.addEventListener('click', function () { openTx(t.txid); });
        hCell.appendChild(link);
        tr.appendChild(hCell);
        tr.appendChild(el('td', null, fmtInt(t.height)));
        tr.appendChild(el('td', null, fmtInt(t.inputCount)));
        tr.appendChild(el('td', null, fmtInt(t.outputCount)));
        tr.appendChild(el('td', null, fmtKat(t.totalOutSat)));
        body.appendChild(tr);
      });
      txsCursor = r.data.nextCursor || null;
      if (!txsCursor) {
        txsDone = true;
        if (out) out.textContent = 'End of indexed transaction history.';
      } else if (out) {
        out.textContent = txs.length + ' transactions loaded.';
      }
      var more = $('bx-txs-more');
      if (more) more.disabled = txsDone;
    });
  }
  var txsMore = $('bx-txs-more');
  if (txsMore) txsMore.addEventListener('click', function () {
    loadTxs(false);
  });

  function detailLine(box, k, v) {
    var row = el('div', 'bx-drow');
    row.appendChild(el('span', 'bx-dim', k));
    row.appendChild(el('span', 'bx-dval', v === null || v === undefined
      || v === '' ? 'UNKNOWN' : String(v)));
    box.appendChild(row);
  }
  function openDetail(title) {
    var t = $('bx-detail-title');
    if (t) t.textContent = title;
    var body = $('bx-detail-body');
    if (body) body.textContent = 'Loading…';
    showView('detail');
    return body;
  }
  function openBlock(ref) {
    var body = openDetail('Block ' + ref);
    get('/block/' + encodeURIComponent(ref)).then(function (r) {
      if (!body) return;
      body.textContent = '';
      var b = r.data && r.data.block ? r.data.block : null;
      if (!b) {
        body.appendChild(el('div', null,
          'Block not found — gateway said ' + (r.data && r.data.error
            ? r.data.error : 'UNREACHABLE') + '.'));
        return;
      }
      detailLine(body, 'Height', fmtInt(b.height));
      detailLine(body, 'Hash', b.hash);
      detailLine(body, 'Mined at', fmtTime(b.time));
      detailLine(body, 'Confirmations', fmtInt(b.confirmations));
      detailLine(body, 'Transactions', fmtInt(b.nTx));
      detailLine(body, 'Size', typeof b.size === 'number'
        ? fmtInt(b.size) + ' bytes' : null);
      detailLine(body, 'Nonce', typeof b.nonce === 'number'
        ? fmtInt(b.nonce) : null);
      detailLine(body, 'Miner', b.miner);
      detailLine(body, 'Total fees', fmtKat(b.totalFeesSat));
      detailLine(body, 'Subsidy', fmtKat(b.subsidySat));
    });
  }
  function openTx(txid) {
    var body = openDetail('Transaction ' + shortHash(txid));
    get('/tx/' + encodeURIComponent(txid)).then(function (r) {
      if (!body) return;
      body.textContent = '';
      var t = r.data && r.data.tx ? r.data.tx : null;
      if (!t) {
        body.appendChild(el('div', null,
          'Transaction not found — gateway said ' + (r.data && r.data.error
            ? r.data.error : 'UNREACHABLE') + '.'));
        return;
      }
      detailLine(body, 'Txid', t.txid);
      detailLine(body, 'Block height', fmtInt(t.height));
      detailLine(body, 'Confirmations', fmtInt(t.confirmations));
      detailLine(body, 'Inputs', Array.isArray(t.vin)
        ? t.vin.length : t.inputCount);
      detailLine(body, 'Outputs', Array.isArray(t.vout)
        ? t.vout.length : t.outputCount);
      detailLine(body, 'Total out', fmtKat(t.totalOutSat));
      detailLine(body, 'Fee', fmtKat(t.feeSat));
      detailLine(body, 'Coinbase', t.coinbase ? 'yes' : 'no');
    });
  }
  function openSearch(q) {
    var body = openDetail('Search: ' + q);
    get('/search/' + encodeURIComponent(q)).then(function (r) {
      if (!body) return;
      body.textContent = '';
      var d = r.data;
      if (!d || !d.ok) {
        body.appendChild(el('div', null,
          'No result — gateway said ' + (d && d.error ? d.error
            : 'UNREACHABLE') + '. Search covers block height, block hash, txid, tkat1 address, inscription id and KAT testnet-registry names (.kat/.kom/.rom/.8ie + portal namespaces; not ICANN/DNS) on the testnet gateway.'));
        return;
      }
      if (d.kind === 'block' && d.block) {
        detailLine(body, 'Kind', 'block');
        detailLine(body, 'Height', fmtInt(d.block.height));
        detailLine(body, 'Hash', d.block.hash);
        detailLine(body, 'Transactions', fmtInt(d.block.nTx));
        detailLine(body, 'Confirmations', fmtInt(d.block.confirmations));
      } else if (d.kind === 'tx' && d.tx) {
        detailLine(body, 'Kind', 'transaction');
        detailLine(body, 'Txid', d.tx.txid);
        detailLine(body, 'Block height', fmtInt(d.tx.height));
        detailLine(body, 'Total out', fmtKat(d.tx.totalOutSat));
        detailLine(body, 'Confirmations', fmtInt(d.tx.confirmations));
      } else if (d.kind === 'address') {
        detailLine(body, 'Kind', 'address');
        detailLine(body, 'Address', d.address);
        detailLine(body, 'Found', d.found ? 'yes' : 'no');
        detailLine(body, 'Balance', fmtKat(d.balanceSat));
        detailLine(body, 'UTXOs', fmtInt(d.utxoCount));
      } else if (d.kind === 'inscription' && d.inscription) {
        detailLine(body, 'Kind', 'inscription');
        detailLine(body, 'Number', fmtInt(d.inscription.number));
        detailLine(body, 'ID', d.inscription.id);
        detailLine(body, 'Owner', d.inscription.owner);
      } else if (d.kind === 'domain' && d.domain) {
        detailLine(body, 'Kind', 'KAT testnet-registry domain (not ICANN/DNS)');
        detailLine(body, 'Name', d.domain.name);
        detailLine(body, 'Owner', d.domain.owner);
        detailLine(body, 'Status', d.domain.status);
      } else {
        body.appendChild(el('div', null,
          'Result kind ' + String(d.kind || 'UNKNOWN')
          + ' — open the matching portal tab for detail.'));
      }
    });
  }
  var searchForm = $('bx-search');
  if (searchForm) searchForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = ($('bx-q').value || '').trim();
    if (!q) return;
    openSearch(q);
  });

  var sendBtn = $('bx-send');
  if (sendBtn) sendBtn.addEventListener('click', function () {
    var out = $('bx-broadcast-out');
    var hex = ($('bx-hex').value || '').trim().toLowerCase();
    if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2 !== 0
        || hex.length < 20) {
      if (out) out.textContent = 'Paste a valid raw transaction hex first (even-length hex, at least 20 characters). Nothing was sent.';
      return;
    }
    if (out) out.textContent = 'Broadcasting via the testnet gateway…';
    fetch(GW + '/api/tx/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ txHex: hex }),
    }).then(function (r) { return r.json().then(function (j) {
      return { status: r.status, data: j }; }); })
      .then(function (r) {
        if (!out) return;
        if (r.data && r.data.ok && r.data.txid) {
          out.textContent = 'Broadcast accepted by the testnet gateway. Txid: ' + r.data.txid;
        } else {
          out.textContent = 'Broadcast rejected — gateway said '
            + (r.data && (r.data.error || r.data.reason)
              ? (r.data.error || '') + ' ' + (r.data.reason || '')
              : 'HTTP ' + r.status) + '.';
        }
      })
      .catch(function () {
        if (out) out.textContent = 'Broadcast failed — gateway unreachable. Nothing was confirmed sent.';
      });
  });

  loadHome();
  setInterval(function () {
    var panel = $('panel-explorer');
    if (panel && !panel.hidden && !document.hidden) loadHome();
  }, 30000);
})();
