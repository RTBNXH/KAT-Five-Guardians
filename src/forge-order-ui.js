/* FORGE order UI (2026-12-25, DeWayn UniSat-style reference):
   presentation + order layer over the EXISTING forge signing flow.
   It never signs or broadcasts itself: Pay calls
   window.__katForge.signAndBroadcast(), so the in-page Step 1
   Approve -> Step 2 Sign web-wallet flow and the extension popup
   stay exactly as confirmed working. Fees are the locked model
   (inscribe 0.05 KAT/KB = 5000 Katoshi/byte, etch 0.001 KAT flat,
   mint network-only, 330 Katoshi postage pinned by the wallet packet).
   Destination is wallet-bound in the packet, so a receiving
   address that is not the connected tkat1p blocks Pay honestly
   instead of pretending to redirect. Delegate/parent-child and
   reinscription have no wallet envelope support yet: labelled
   NOT LIVE, never faked. Testnet only, no USD price invented. */
export var forgeOrderMath = {
  serviceSat: function (kind, bytes) {
    if (kind === 'rune-etch') return 100000;
    if (kind === 'rune-mint') return 0;
    return Math.max(0, Math.floor(bytes) || 0) * 5000;
  },
  breakdown: function (kind, bytes, rate, extraSat) {
    var b = Math.max(0, Math.floor(bytes) || 0);
    var r = Number(rate);
    var service = forgeOrderMath.serviceSat(kind, b) +
      (extraSat || 0);
    var postage = 330;
    var vsize = null, network = null;
    if (isFinite(r) && r > 0) {
      if (kind === 'rune-etch' || kind === 'rune-mint') {
        vsize = 197;
      } else {
        vsize = 197 + Math.ceil(b / 4) + 250;
      }
      network = Math.ceil(vsize * r);
    }
    return { kind: kind, bytes: b, rate: isFinite(r) && r > 0 ? r : null,
      vsize: vsize, networkSat: network, postageSat: postage,
      serviceSat: service,
      totalSat: network === null ? null : network + postage + service };
  },
  validTkat: function (a) {
    return typeof a === 'string' &&
      /^tkat1p[ac-hj-np-z02-9]{58}$/.test(a.trim());
  }
};
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.getElementById) return;
  var panel = document.getElementById('panel-forge');
  if (!panel || panel.__fgx) return;
  panel.__fgx = true;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function q(sel, root) {
    try { return (root || panel).querySelector(sel); }
    catch (e) { return null; }
  }
  function qa(sel, root) {
    try {
      return Array.prototype.slice.call(
        (root || panel).querySelectorAll(sel));
    } catch (e) { return []; }
  }
  function on(e, ev, fn, cap) {
    if (e && e.addEventListener) e.addEventListener(ev, fn, !!cap);
  }
  function fmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'UNKNOWN';
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function kat(sat) {
    if (sat === null || sat === undefined) return 'UNKNOWN';
    return (sat / 100000000).toFixed(8).replace(/0+$/, '')
      .replace(/\.$/, '.0') + ' KAT';
  }
  function gateway() {
    try {
      if (typeof KAT_GATEWAY !== 'undefined' && KAT_GATEWAY)
        return String(KAT_GATEWAY).replace(/\/$/, '');
    } catch (e) {}
    return 'https://gateway.8ie8ieengine.xyz';
  }
  var css = [
    '#panel-forge .fg-subtabs{background:#141414;border:1px solid #2c2c2c;border-radius:14px;padding:6px;gap:6px}',
    '#panel-forge .fg-subtabs button{border:0;border-radius:10px;padding:12px 18px;font-size:17px}',
    '#panel-forge .fg-subtabs button[aria-selected=true]{background:linear-gradient(90deg,#f5a623,#e07b24);color:#1a1200}',
    '.fgx-cols{display:grid;grid-template-columns:1fr 1.15fr;gap:16px;align-items:start}',
    '.fgx-left,.fgx-right{min-width:0}',
    '.fgx-left{grid-row:1/span 10}',
    '@media(max-width:760px){.fgx-left{grid-row:auto}}',
    '.fgx-item{display:flex;gap:10px;align-items:center;background:#101010;border:1px solid #2c2c2c;border-radius:12px;padding:12px;margin:0 0 10px;overflow-wrap:anywhere}',
    '.fgx-prev{height:180px;background:#000;border:1px solid #2c2c2c;border-radius:12px;display:grid;place-items:center;overflow:hidden;margin:0 0 10px;color:#9aa5bb;text-align:center;padding:10px}',
    '.fgx-prev img{width:100%;height:100%;object-fit:cover}',
    '.fgx-prev pre{white-space:pre-wrap;overflow:auto;max-height:160px;text-align:left;font-size:13px}',
    '.fgx-adv{border:1px solid #2c2c2c;border-radius:12px;padding:10px 12px;margin-top:14px;background:#101010}',
    '.fgx-adv summary{cursor:pointer;font-weight:800;min-height:44px;display:flex;align-items:center}',
    '.fgx-tog{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #222;flex-wrap:wrap}',
    '.fgx-tog small{display:block;color:#9aa5bb}',
    '.fgx-switch{width:52px;height:30px;accent-color:#f5a623;flex:0 0 auto}',
    '.fgx-addr{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
    '.fgx-addr input{flex:1 1 220px;min-height:48px;font-size:16px;padding:10px;border-radius:10px;border:1px solid #b97d10;background:#0a0a0a;color:#fff;box-sizing:border-box}',
    '.fgx-tabs2{display:flex;gap:18px;margin-top:14px;flex-wrap:wrap}',
    '.fgx-tabs2 button{background:none;border:0;border-bottom:3px solid transparent;color:#d7dce8;font:inherit;font-weight:800;padding:10px 2px;cursor:pointer}',
    '.fgx-tabs2 button[aria-pressed=true]{color:#f5a623;border-bottom-color:#f5a623}',
    '.fgx-feecards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}',
    '.fgx-feecard{background:#101010;border:1px solid #3a3a3a;border-radius:12px;color:#d7dce8;font:inherit;padding:14px 8px;cursor:pointer;text-align:center;min-height:76px}',
    '.fgx-feecard b{display:block;font-size:17px}',
    '.fgx-feecard[aria-pressed=true]{border-color:#f5a623;background:#241a08;color:#f5c04a}',
    '.fgx-slider{width:100%;accent-color:#7ee787;min-height:44px}',
    '.fgx-rows{margin-top:12px;border-top:1px solid #2c2c2c}',
    '.fgx-row{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px dashed #2c2c2c;flex-wrap:wrap}',
    '.fgx-row b{color:#f5a623}',
    '.fgx-risk{display:flex;gap:10px;align-items:flex-start;margin-top:14px;color:#c9cfdd}',
    '.fgx-risk input{width:24px;height:24px;accent-color:#f5a623;flex:0 0 auto}',
    '.fgx-note{color:#9aa5bb;font-size:14px;line-height:1.45;margin-top:8px}',
    '.fgx-warnbox{border:1px solid #b97d10;background:#241a08;border-radius:12px;padding:12px;margin-top:12px;color:#f5c04a;font-weight:700}',
    '.fgx-over{border:2px solid #e07b24;background:#2a1602;border-radius:12px;padding:12px;margin:0 0 10px;color:#ffd9a0}',
    '.fgx-over[hidden]{display:none}',
    '.fgx-over b{color:#ffb84d}',
    '.fgx-comp{border:1px solid #b97d10;background:#14100a;border-radius:12px;padding:12px;margin:0 0 10px;color:#e8e2d4}',
    '.fgx-comp[hidden]{display:none}',
    '.fgx-comp h4{margin:0 0 6px;color:#f5c04a}',
    '.fgx-cbtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}',
    '.fgx-cbtn{background:#101010;border:1px solid #b97d10;border-radius:10px;color:#f5c04a;font:inherit;font-weight:800;padding:12px 14px;cursor:pointer;min-height:48px}',
    '.fgx-cbtn.hot{background:linear-gradient(90deg,#f5c04a,#e07b24);color:#1a1200;border:0}',
    '.fgx-cbtn[disabled]{opacity:.45;cursor:not-allowed}',
    '.fgx-compgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}',
    '.fgx-compprev{background:#000;border:1px solid #2c2c2c;border-radius:10px;min-height:110px;display:grid;place-items:center;overflow:hidden;padding:6px;text-align:center;color:#9aa5bb;font-size:13px}',
    '.fgx-compprev img,.fgx-compprev video{max-width:100%;max-height:150px;object-fit:cover}',
    '.fgx-compprev audio{width:100%}',
    '.fgx-compbar{height:10px;background:#2c2c2c;border-radius:6px;overflow:hidden;margin-top:8px}',
    '.fgx-compbar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#f5c04a,#e07b24)}',
    '.fgx-comp input[type=range]{width:100%;accent-color:#f5a623;min-height:44px}',
    '.fgx-modal{position:fixed;inset:0;z-index:99000;background:rgba(0,0,0,.8);display:grid;place-items:center;padding:14px;overflow:auto}',
    '.fgx-modal[hidden]{display:none}',
    '.fgx-box{background:#171a21;border:1px solid #333a47;border-radius:18px;max-width:560px;width:100%;padding:20px;box-sizing:border-box;max-height:92vh;overflow:auto}',
    '.fgx-box h3{text-align:center;margin:0 36px 14px;font-size:22px}',
    '.fgx-x{float:right;width:40px;height:40px;border-radius:50%;border:1px solid #3a4052;background:#10131a;color:#fff;font-size:18px;cursor:pointer}',
    '.fgx-steps{display:flex;align-items:center;gap:8px;justify-content:space-between;margin:0 0 16px;flex-wrap:wrap}',
    '.fgx-step{display:flex;align-items:center;gap:7px;color:#9aa5bb;font-weight:700;font-size:14px}',
    '.fgx-step i{width:28px;height:28px;border-radius:50%;border:2px solid #3a4052;display:grid;place-items:center;font-style:normal;flex:0 0 auto}',
    '.fgx-step.on{color:#f5c04a}.fgx-step.on i{border-color:#f5a623;color:#f5a623}',
    '.fgx-step.done{color:#7ee787}.fgx-step.done i{border-color:#7ee787;color:#7ee787}',
    '.fgx-meta{background:#10131a;border:1px solid #2c3342;border-radius:12px;padding:12px;margin-bottom:12px;overflow-wrap:anywhere}',
    '.fgx-payopt{display:flex;gap:10px;align-items:center;padding:14px;border:1px solid #2c3342;border-radius:12px;margin-top:10px;cursor:pointer}',
    '.fgx-payopt input{width:22px;height:22px;accent-color:#f5a623}',
    '.fgx-otherpay{border:1px solid #b97d10;background:#171106;border-radius:12px;padding:12px;margin-top:10px;overflow-wrap:anywhere}',
    '.fgx-otherpay canvas{max-width:220px;width:100%;height:auto;background:#fff;border-radius:8px}',
    '.fgx-otherpay .fgx-addr{font-family:monospace;font-size:13px;margin:8px 0}',
    '.fgx-pay{display:block;width:100%;border:0;border-radius:12px;background:linear-gradient(90deg,#f5c04a,#e07b24);color:#1a1200;font:inherit;font-size:19px;font-weight:900;padding:16px;margin-top:16px;cursor:pointer;min-height:56px}',
    '.fgx-pay[disabled]{opacity:.45;cursor:not-allowed}',
    '.fgx-status{white-space:pre-wrap;overflow-wrap:anywhere;color:#c9cfdd;margin-top:12px;font-size:14px;line-height:1.5}',
    '.fgx-summary{font-weight:800;color:#e8ecf5;font-size:15px;margin:0 0 10px;overflow-wrap:anywhere}',
    '.fgx-orders{margin-top:18px}',
    '.fgx-orders h3{margin:0 0 4px}',
    '.fgx-ordtools{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}',
    '.fgx-ordtools input,.fgx-ordtools select{min-height:44px;font-size:16px;padding:8px 10px;border-radius:10px;border:1px solid #3a3a3a;background:#0a0a0a;color:#fff}',
    '.fgx-ordtools input{flex:1 1 180px}',
    '.fgx-order{border:1px solid #2c2c2c;border-radius:12px;padding:12px;margin:0 0 10px;background:#101010;overflow-wrap:anywhere}',
    '.fgx-order a{color:#f5c04a}',
    '.fgx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-top:12px}',
    '.fgx-tile{border:1px solid #2c2c2c;border-radius:12px;padding:10px;background:#101010;overflow-wrap:anywhere;font-size:13px}',
    '.fgx-tile a{color:#f5c04a}',
    '@media(max-width:760px){.fgx-cols{grid-template-columns:1fr}.fgx-feecards{grid-template-columns:repeat(3,1fr)}.fgx-box{padding:16px 14px}}'
  ].join('\n');
  try {
    var style = el('style');
    style.textContent = css;
    (document.head || panel).appendChild(style);
  } catch (e) {}
  var ORD_KEY = 'kat-forge-orders-v1';
  function loadOrders() {
    try {
      var raw = localStorage.getItem(ORD_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveOrders(list) {
    try { localStorage.setItem(ORD_KEY, JSON.stringify(list.slice(0, 100))); }
    catch (e) {}
  }
  function newOrderId() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    var rnd = '';
    try {
      var a = new Uint8Array(4);
      crypto.getRandomValues(a);
      rnd = Array.prototype.map.call(a, function (b) {
        return b.toString(36).toUpperCase().padStart(2, '0');
      }).join('').slice(0, 8);
    } catch (e) { rnd = String(Date.now() % 100000000); }
    return d.getFullYear() + p(d.getMonth() + 1) + '-KAT-' + rnd;
  }
  var orders = loadOrders();
  var current = null;
  var bulkQueue = [];
  var lastPreparedKey = '';
  var modal = el('div', 'fgx-modal');
  modal.id = 'fgx-order-modal';
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Inscribing order');
  var box = el('div', 'fgx-box');
  var closeBtn = el('button', 'fgx-x', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close order');
  var mTitle = el('h3', null, 'Inscribing Order');
  var stepsEl = el('div', 'fgx-steps');
  var stepNames = ['Payment', 'Payment Result', 'Start Inscribing'];
  var stepEls = stepNames.map(function (name, i) {
    var s = el('span', 'fgx-step');
    s.appendChild(el('i', null, String(i + 1)));
    s.appendChild(el('span', null, name));
    stepsEl.appendChild(s);
    return s;
  });
  var metaEl = el('div', 'fgx-meta');
  var rowsEl = el('div', 'fgx-rows');
  /* Collapsible order details (DeWayn, 2027-01-01): the summary line
     stays visible with the live status + confirmation state; the full
     meta + fee rows fold behind the Order details toggle. */
  var sumEl = el('div', 'fgx-summary');
  sumEl.setAttribute('aria-live', 'polite');
  var detailsEl = document.createElement('details');
  detailsEl.className = 'fgx-adv';
  var detailsSummary = el('summary', null, 'Order details');
  var detailsBody = el('div', null);
  detailsBody.appendChild(metaEl);
  detailsBody.appendChild(rowsEl);
  detailsEl.appendChild(detailsSummary);
  detailsEl.appendChild(detailsBody);
  function setSummary(txt) { sumEl.textContent = txt; }
  var payOtherLabel = el('label', 'fgx-payopt');
  payOtherLabel.id = 'fgx-pay-other-label';
  var payOther = el('input'); payOther.type = 'radio';
  payOther.name = 'fgx-pay'; payOther.value = 'other';
  payOther.id = 'fgx-pay-other';
  payOtherLabel.appendChild(payOther);
  payOtherLabel.appendChild(el('span', null,
    'Pay from another KAT wallet — address + QR, exact amount'));
  var otherPanel = el('div', 'fgx-otherpay');
  otherPanel.id = 'fgx-other-pay';
  otherPanel.hidden = true;
  var payWalletLabel = el('label', 'fgx-payopt');
  var payWallet = el('input'); payWallet.type = 'radio';
  payWallet.name = 'fgx-pay'; payWallet.value = 'wallet';
  payWallet.checked = true;
  payWalletLabel.appendChild(payWallet);
  payWalletLabel.appendChild(el('span', null,
    'Pay with Wallet (Step 1 Approve → Step 2 Sign)'));
  var payBtn = el('button', 'fgx-pay', 'Pay with Wallet');
  payBtn.type = 'button';
  payBtn.id = 'fgx-pay-btn';
  var mStatus = el('div', 'fgx-status');
  mStatus.setAttribute('aria-live', 'polite');
  var filesDetails = document.createElement('details');
  filesDetails.className = 'fgx-adv';
  var filesSummary = el('summary', null, 'Files (1)');
  var filesBody = el('div', 'fgx-note');
  filesDetails.appendChild(filesSummary);
  filesDetails.appendChild(filesBody);
  var nextBulkBtn = el('button', 'fgx-pay',
    'Prepare next bulk item');
  nextBulkBtn.type = 'button';
  nextBulkBtn.hidden = true;
  box.appendChild(closeBtn);
  box.appendChild(mTitle);
  box.appendChild(stepsEl);
  box.appendChild(sumEl);
  box.appendChild(detailsEl);
  box.appendChild(payOtherLabel);
  box.appendChild(otherPanel);
  box.appendChild(payWalletLabel);
  box.appendChild(payBtn);
  box.appendChild(mStatus);
  box.appendChild(filesDetails);
  box.appendChild(nextBulkBtn);
  modal.appendChild(box);
  panel.appendChild(modal);
  on(closeBtn, 'click', function () { modal.hidden = true; stopOtherWatch(); });
  [payOther, payWallet].forEach(function (r) {
    on(r, 'change', function () {
      stopOtherWatch();
      if (payOther.checked) renderOtherPay(pendingNow());
      else { otherPanel.hidden = true; payBtn.textContent = 'Pay with Wallet'; }
    });
  });
  on(modal, 'click', function (e) {
    if (e.target === modal) modal.hidden = true;
  });
  function setSteps(n) {
    stepEls.forEach(function (s, i) {
      s.className = 'fgx-step' + (i < n ? ' done' : i === n ? ' on' : '');
    });
  }
  function forge() { return window.__katForge || null; }
  function pendingNow() {
    var f = forge();
    try { return f && f.pending ? f.pending() : null; }
    catch (e) { return null; }
  }
  function stageNow() {
    var f = forge();
    try { return f && f.state ? f.state() : { stage: 'IDLE', lines: [] }; }
    catch (e) { return { stage: 'IDLE', lines: [] }; }
  }
  function rateNow() {
    var f = forge();
    try {
      var sel = f && f.feeSelection ? f.feeSelection() : null;
      return sel && typeof sel.rate === 'number' ? sel.rate : null;
    } catch (e) { return null; }
  }
  function accountNow() {
    try {
      if (window.__katWallet && window.__katWallet.account)
        return window.__katWallet.account() || '';
    } catch (e) {}
    return '';
  }
  function breakdownFor(p) {
    if (!p) return null;
    var bytes = p.payloadBytes ? p.payloadBytes.length : 0;
    return forgeOrderMath.breakdown(p.kind, bytes, rateNow(),
      p.extraServiceFeeSat || 0);
  }
  function row(label, value, bold) {
    var r = el('div', 'fgx-row');
    r.appendChild(el('span', null, label));
    r.appendChild(el(bold ? 'b' : 'span', null, value));
    return r;
  }
  function renderRows(p) {
    rowsEl.textContent = '';
    var bd = breakdownFor(p);
    if (!bd) return bd;
    var rateLabel = bd.rate === null
      ? 'live rate UNKNOWN — Pay fails closed until the gateway estimate loads (or pick Custom)'
      : bd.rate + ' Katoshi/vB';
    rowsEl.appendChild(row('Network Fee (' + rateLabel + ')',
      bd.networkSat === null ? 'UNKNOWN'
        : fmt(bd.networkSat) + ' Katoshi · ~' + fmt(bd.vsize) + ' vB'));
    rowsEl.appendChild(row('Katoshi In Item (postage, wallet-pinned)',
      '1 × 330 Katoshi'));
    rowsEl.appendChild(row(p.kind === 'rune-etch'
      ? 'Service Fee (etch 0.001 KAT flat)'
      : p.kind === 'rune-mint' ? 'Service Fee (mint: none)'
      : 'Service Fee (inscribe 0.05 KAT/KB)',
      fmt(bd.serviceSat) + ' Katoshi (' + kat(bd.serviceSat) + ')'));
    rowsEl.appendChild(row('Total',
      bd.totalSat === null ? 'UNKNOWN — no live fee rate'
        : fmt(bd.totalSat) + ' Katoshi · ' + kat(bd.totalSat) +
          ' testnet, no USD price', true));
    return bd;
  }
  function upsertOrder(patch) {
    if (!current) return;
    Object.keys(patch).forEach(function (k) { current[k] = patch[k]; });
    var found = false;
    orders = orders.map(function (o) {
      if (o.id === current.id) { found = true; return current; }
      return o;
    });
    if (!found) orders.unshift(current);
    saveOrders(orders);
    renderOrders();
  }

  /* Pay from another KAT wallet (top option, 2026-12-29):
     funded commit -> show commit address/QR + exact funded
     amount, amount due 0, DO NOT PAY AGAIN; watch the commit
     confirm, then RETRY REVEAL ONLY reuses it (no new commit,
     no double charge). No commit yet -> show the connected
     receiving wallet address/QR + exact order total; watch for
     a NEW confirmed incoming payment of at least that amount,
     then the normal wallet commit/reveal approvals run. No
     custodial address is invented. */
  var otherWatch = { timer: null, baseline: null, busy: false,
    confirmed: false, key: '' };
  function recoveryNow() {
    var f = forge();
    try { return f && f.recovery ? f.recovery() : null; }
    catch (e) { return null; }
  }
  function drawQrInto(box, text) {
    box.textContent = '';
    try {
      if (!window.__katQr) throw new Error('qr unavailable');
      var qr = window.__katQr(0, 'M');
      qr.addData(text); qr.make();
      var n = qr.getModuleCount();
      var cv = document.createElement('canvas');
      cv.width = cv.height = (n + 8) * 6;
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', 'QR code for KAT testnet address ' + text);
      var ctx = cv.getContext && cv.getContext('2d');
      if (!ctx) throw new Error('canvas unavailable');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#000';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++)
        if (qr.isDark(r, c)) ctx.fillRect((c + 4) * 6, (r + 4) * 6, 6, 6);
      box.appendChild(cv);
    } catch (e) {
      box.appendChild(el('div', 'fgx-note',
        'QR unavailable in this browser — copy the address below exactly.'));
    }
  }
  function otherPayModel(p) {
    var rec = recoveryNow();
    var pend = p || pendingNow();
    if (rec && rec.commit) return { funded: true,
      address: rec.commit.address, amountSat: rec.commit.amountSat,
      dueSat: 0, commit: rec.commit, title: rec.title };
    if (pend && pend.commit) return { funded: true,
      address: pend.commit.address, amountSat: pend.commit.amountSat,
      dueSat: 0, commit: pend.commit, title: pend.title };
    var bd = pend ? breakdownFor(pend) : null;
    return { funded: false, address: accountNow() || '',
      amountSat: bd ? bd.totalSat : null,
      dueSat: bd ? bd.totalSat : null, commit: null,
      title: pend ? pend.title : '' };
  }
  function renderOtherPay(p) {
    var m = otherPayModel(p);
    otherPanel.textContent = '';
    otherPanel.hidden = !payOther.checked;
    if (!payOther.checked) return m;
    if (m.funded) {
      otherPanel.appendChild(el('b', null,
        'ALREADY FUNDED — DO NOT PAY AGAIN'));
      otherPanel.appendChild(el('div', 'fgx-note',
        'Exact funded amount: ' + fmt(m.amountSat) + ' Katoshi (' +
        kat(m.amountSat) + ') · amount due now: 0 Katoshi. ' +
        'Commit ' + m.commit.txid + ':' + m.commit.vout +
        ' is preserved in this browser across reload. ' +
        'Paying this address again would be a double charge.'));
    } else if (!m.address) {
      otherPanel.appendChild(el('div', 'fgx-note',
        'Connect the receiving tkat1p wallet first — its address ' +
        'is the payment address (no custodial address is invented).'));
      return m;
    } else {
      otherPanel.appendChild(el('b', null,
        'Send exact amount from another KAT wallet'));
      otherPanel.appendChild(el('div', 'fgx-note',
        'Exact amount: ' + (m.amountSat === null
          ? 'UNKNOWN — live fee rate not loaded, do not pay yet'
          : fmt(m.amountSat) + ' Katoshi (' + kat(m.amountSat) + ')') +
        ' to your connected receiving wallet below. Scan the QR ' +
        '(address only), then enter the exact amount in the other ' +
        'wallet. This page watches for the payment to confirm, ' +
        'then starts the normal commit/reveal approvals.'));
    }
    var qrBox = el('div'); qrBox.id = 'fgx-other-qr';
    otherPanel.appendChild(qrBox);
    drawQrInto(qrBox, m.address);
    var addrEl = el('div', 'fgx-addr', m.address);
    addrEl.id = 'fgx-other-address';
    otherPanel.appendChild(addrEl);
    var amtEl = el('div', 'fgx-note',
      m.funded ? 'Amount due: 0 Katoshi — RETRY REVEAL ONLY'
        : 'Exact amount: ' + fmt(m.amountSat) + ' Katoshi');
    amtEl.id = 'fgx-other-amount';
    otherPanel.appendChild(amtEl);
    payBtn.textContent = m.funded
      ? 'RETRY REVEAL ONLY — no new charge'
      : 'Watch payment, then inscribe';
    return m;
  }
  function stopOtherWatch() {
    if (otherWatch.timer) { clearInterval(otherWatch.timer); otherWatch.timer = null; }
    otherWatch.busy = false;
  }
  function fetchJson(url) {
    var opts = { cache: 'no-store', credentials: 'omit',
      referrerPolicy: 'no-referrer' };
    try { opts.signal = AbortSignal.timeout(10000); } catch (e) {}
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return null; })
        .then(function (d) { return { status: r.status, data: d }; });
    });
  }
  function watchOtherPay(p, onConfirmed) {
    var m = renderOtherPay(p);
    if (!m.funded && (!m.address || m.amountSat === null)) {
      mStatus.textContent = !m.address
        ? 'Connect the receiving tkat1p wallet first — nothing watched, nothing charged.'
        : 'Exact amount UNKNOWN (live fee rate not loaded) — do not pay yet.';
      return;
    }
    stopOtherWatch();
    otherWatch.confirmed = false;
    otherWatch.baseline = null;
    otherWatch.key = m.funded ? m.commit.txid : m.address + ':' + m.amountSat;
    setSteps(1);
    mStatus.textContent = m.funded
      ? 'Watching funded commit ' + m.commit.txid + ' confirm — amount due 0, do NOT pay again…'
      : 'Watching ' + m.address + ' for a confirmed payment of ' +
        fmt(m.amountSat) + ' Katoshi…';
    var tries = 0;
    var tickWatch = function () {
      if (otherWatch.busy || otherWatch.confirmed) return;
      otherWatch.busy = true; tries++;
      var url = m.funded
        ? gateway() + '/tx/' + m.commit.txid
        : gateway() + '/address/' + encodeURIComponent(m.address);
      fetchJson(url).then(function (res) {
        otherWatch.busy = false;
        var done = false, note = '';
        if (m.funded) {
          var tx = res.data && res.data.tx;
          if (res.status === 200 && tx && tx.confirmations >= 1) {
            done = true;
            note = 'Commit confirmed (' + tx.confirmations +
              ' conf) — finishing reveal only, no new charge.';
          } else note = 'Commit not confirmed yet (check ' + tries +
            ') — amount due 0, do NOT pay again. Order preserved.';
        } else {
          var utxos = res.data && Array.isArray(res.data.utxos)
            ? res.data.utxos : [];
          var seen = {};
          utxos.forEach(function (u) {
            if (u && u.txid) seen[u.txid + ':' + u.vout] = u;
          });
          if (otherWatch.baseline === null) {
            otherWatch.baseline = seen;
            note = 'Baseline recorded — send the exact amount from ' +
              'the other wallet now; watching for confirmation…';
          } else {
            var fresh = 0;
            Object.keys(seen).forEach(function (k) {
              var u = seen[k];
              if (!otherWatch.baseline[k] &&
                  (u.confirmations || 0) >= 1)
                fresh += Number(u.valueSat) || 0;
            });
            if (fresh >= m.amountSat) {
              done = true;
              note = 'Payment confirmed: ' + fmt(fresh) +
                ' Katoshi received — starting commit/reveal approvals.';
            } else note = 'Waiting for confirmed payment of ' +
              fmt(m.amountSat) + ' Katoshi (check ' + tries +
              '; seen confirmed new: ' + fmt(fresh) + ')…';
          }
        }
        mStatus.textContent = note;
        if (done) {
          otherWatch.confirmed = true;
          stopOtherWatch();
          onConfirmed();
        }
      }).catch(function () {
        otherWatch.busy = false;
        mStatus.textContent = 'Payment watch: gateway unreachable ' +
          '(check ' + tries + ') — order preserved, nothing ' +
          'charged by watching. Retrying…';
      });
    };
    tickWatch();
    otherWatch.timer = setInterval(tickWatch, 15000);
  }
  function openOrder(p) {
    var bd = breakdownFor(p);
    current = {
      id: newOrderId(), kind: p.kind,
      title: p.title || p.kind, status: 'Pending',
      time: new Date().toISOString(),
      bytes: p.payloadBytes ? p.payloadBytes.length : 0,
      contentType: p.contentType || '',
      totalSat: bd ? bd.totalSat : null,
      txid: '', inscriptionId: ''
    };
    upsertOrder({});
    metaEl.textContent = '';
    metaEl.appendChild(el('div', null,
      'Order ID: ' + current.id + ' (local order — this device only)'));
    metaEl.appendChild(el('div', null,
      'Status: Pending · Time: ' +
      new Date(current.time).toLocaleString()));
    metaEl.appendChild(el('div', null,
      'Destination: ' + (accountNow() ||
        'connected tkat1p wallet (connect before Pay)') +
      ' · wallet-bound, testnet only'));
    metaEl.appendChild(el('div', null,
      'Kind: ' + current.kind + ' · ' + current.title +
      (current.bytes ? ' · ' + fmt(current.bytes) + ' bytes' : '')));
    renderRows(p);
    setSummary('Status: Pending · ' + current.kind +
      (current.title ? ' · ' + current.title : ''));
    filesSummary.textContent = 'Files (1)';
    filesBody.textContent = (current.title || current.kind) +
      (current.bytes ? ' · ' + fmt(current.bytes) + ' bytes' : '') +
      (current.contentType ? ' · ' + current.contentType : '') +
      (p.payloadSha256 ? ' · SHA-256 ' + p.payloadSha256 : '');
    mStatus.textContent = bulkQueue.length
      ? 'Bulk queue: ' + bulkQueue.length +
        ' more item(s) after this one — each is its own inscription and its own approval.'
      : '';
    nextBulkBtn.hidden = true;
    payBtn.disabled = false;
    payBtn.textContent = 'Pay with Wallet';
    renderOtherPay(p);
    setSteps(0);
    modal.hidden = false;
    try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
  }
  var ordersSection = el('div', 'fgx-orders');
  ordersSection.id = 'fgx-local-orders';
  ordersSection.appendChild(el('h3', null, 'Local Orders'));
  ordersSection.appendChild(el('div', 'fgx-note',
    'My Orders on this device only (localStorage). ' +
    'Only orders from the last 2 months are displayed. ' +
    'Nothing here is a chain record — txid links are.'));
  var ordTools = el('div', 'fgx-ordtools');
  var ordSearch = el('input');
  ordSearch.type = 'search';
  ordSearch.placeholder = 'Search by order id';
  ordSearch.setAttribute('aria-label', 'Search by order id');
  var ordFilter = document.createElement('select');
  ordFilter.setAttribute('aria-label', 'Order status filter');
  ['All', 'Pending', 'Broadcast', 'Confirmed', 'Failed'].forEach(
    function (v) {
      var o = el('option', null, v);
      o.value = v;
      ordFilter.appendChild(o);
    });
  ordTools.appendChild(ordSearch);
  ordTools.appendChild(ordFilter);
  var ordList = el('div');
  ordList.id = 'fgx-orders-list';
  ordersSection.appendChild(ordTools);
  ordersSection.appendChild(ordList);
  var orderBtn = q('[data-live-action="orders"]');
  if (orderBtn && orderBtn.parentNode) {
    orderBtn.parentNode.insertBefore(ordersSection, orderBtn);
    on(orderBtn, 'click', function (e) {
      e.preventDefault();
      try {
        ordersSection.scrollIntoView({ behavior: 'smooth' });
      } catch (err) {}
    });
  } else {
    panel.appendChild(ordersSection);
  }
  function renderOrders() {
    if (!ordList) return;
    ordList.textContent = '';
    var cutoff = Date.now() - 62 * 24 * 3600 * 1000;
    var needle = String(ordSearch.value || '').toLowerCase();
    var filter = ordFilter.value || 'All';
    var shown = orders.filter(function (o) {
      if (new Date(o.time).getTime() < cutoff) return false;
      if (filter !== 'All' && o.status !== filter) return false;
      if (needle && String(o.id).toLowerCase().indexOf(needle) < 0 &&
          String(o.title || '').toLowerCase().indexOf(needle) < 0)
        return false;
      return true;
    });
    if (!shown.length) {
      ordList.appendChild(el('div', 'fgx-note',
        'No local orders yet — prepare an inscription or etch above and it lands here.'));
      return;
    }
    shown.forEach(function (o) {
      var card = el('div', 'fgx-order');
      card.appendChild(el('div', null,
        o.id + ' · ' + o.kind + ' · ' + o.status));
      card.appendChild(el('div', 'fgx-note',
        (o.title || '') + ' · ' +
        new Date(o.time).toLocaleString() +
        (o.totalSat ? ' · total ' + fmt(o.totalSat) + ' Katoshi (' +
          kat(o.totalSat) + ')' : '')));
      if (o.txid) {
        var line = el('div', 'fgx-note', 'Txid: ' + o.txid + ' ');
        card.appendChild(line);
      }
      if (o.inscriptionId) {
        var links = el('div');
        [['Preview', '/preview/'], ['Content', '/content/']]
          .forEach(function (x, i) {
            var a = el('a', null, x[0]);
            a.href = gateway() + x[1] + o.inscriptionId;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            links.appendChild(a);
            if (!i) links.appendChild(el('span', null, ' · '));
          });
        links.appendChild(el('span', 'fgx-note',
          ' · ' + o.inscriptionId));
        card.appendChild(links);
      }
      ordList.appendChild(card);
    });
  }
  on(ordSearch, 'input', renderOrders);
  on(ordFilter, 'change', renderOrders);
  renderOrders();
  function receivingValue() {
    var inp = document.getElementById('fgx-receive');
    return inp ? String(inp.value || '').trim() : '';
  }
  on(payBtn, 'click', function () {
    var f = forge();
    var p = pendingNow();
    if (!f || !p) {
      mStatus.textContent =
        'Nothing prepared — go back, fill the form, tap Next first.';
      return;
    }
    var recv = receivingValue();
    if (recv && !forgeOrderMath.validTkat(recv)) {
      mStatus.textContent =
        'Receiving address invalid — tkat1p testnet only. Nothing signed.';
      return;
    }
    var acct = accountNow();
    if (recv && acct && recv !== acct) {
      mStatus.textContent =
        'Destination is wallet-bound: the inscription lands in the ' +
        'signing wallet (' + acct.slice(0, 12) + '…), not ' +
        recv.slice(0, 12) + '…. Connect that wallet or clear the ' +
        'receiving field. Nothing signed.';
      return;
    }
    if (payOther.checked) {
      var om = otherPayModel(p);
      if (!om.funded && recv && acct && recv !== acct) return;
      payBtn.disabled = true;
      watchOtherPay(p, function () {
        payBtn.disabled = false;
        upsertOrder({ status: 'Pending' });
        var r2;
        try { r2 = f.signAndBroadcast(); }
        catch (e) { r2 = Promise.reject(e); }
        Promise.resolve(r2).then(function () { syncStage(true); })
          .catch(function (e) {
            payBtn.disabled = false; setSteps(0);
            mStatus.textContent = 'Reveal/inscribe did not complete: ' +
              (e && e.code ? e.code : 'SIGN_FAILED') +
              (e && e.detail ? ' — ' + e.detail : '') +
              '. Funded commit preserved — RETRY REVEAL ONLY, no new charge.';
            renderOtherPay(pendingNow());
          });
      });
      /* Re-enable if watch cannot start (no address/amount). */
      if (!otherWatch.timer && !otherWatch.confirmed) payBtn.disabled = false;
      return;
    }
    payBtn.disabled = true;
    setSteps(1);
    upsertOrder({ status: 'Pending' });
    var result;
    try { result = f.signAndBroadcast(); }
    catch (e) { result = Promise.reject(e); }
    Promise.resolve(result).then(function () {
      syncStage(true);
    }).catch(function (e) {
      payBtn.disabled = false;
      setSteps(0);
      mStatus.textContent = 'Payment did not complete: ' +
        (e && e.code ? e.code : 'SIGN_FAILED') +
        (e && e.detail ? ' — ' + e.detail : '') +
        '. Nothing extra was broadcast by this order layer.';
      upsertOrder({ status: 'Failed' });
    });
  });
  on(nextBulkBtn, 'click', function () {
    var next = bulkQueue.shift();
    if (!next) { nextBulkBtn.hidden = true; return; }
    var f = forge();
    if (!f) return;
    lastPreparedKey = '';
    f.prepare({
      kind: 'inscribe-text',
      contentType: 'text/plain;charset=utf-8',
      payloadBytes: new TextEncoder().encode(next),
      title: 'Ordinal text inscription (bulk)'
    }).catch(function (e) {
      mStatus.textContent = 'Bulk item failed to prepare: ' +
        (e && e.code ? e.code : 'PREPARE_FAILED');
    });
  });
  // FORGE freshness (2026-12-26, DeWayn live-test rule): the
  // create form is FRESH after a successful inscription and fresh
  // again whenever he leaves the FORGE panel and comes back. This
  // clears FORM STATE ONLY — it never touches localStorage, so
  // Local Orders, funded-commit recovery records
  // (kat_forge_recovery_v1 / RETRY REVEAL) and the saved
  // domain-site draft (user-tapped Restore only) are preserved
  // exactly. The forge core pending packet is left alone too:
  // a funded-but-unrevealed commit still needs it for retry.
  var compResetHook = null;
  var lastFreshKey = '';
  function resetForgeForms(reason) {
    if (compResetHook) {
      try { compResetHook(); } catch (e) {}
    }
    qa('form', panel).forEach(function (f) {
      try { if (f.reset) f.reset(); } catch (e) {}
    });
    var fi = document.getElementById('fg-file');
    if (fi) { try { fi.value = ''; } catch (e) {} }
    var lf = document.getElementById('fg-logo-file');
    if (lf) { try { lf.value = ''; } catch (e) {} }
    var lt = document.getElementById('fg-logo-text');
    if (lt) lt.value = '';
    var kn = document.getElementById('fgx-kat-name');
    if (kn) kn.value = '';
    var knot = document.getElementById('fgx-kat-note');
    if (knot) knot.textContent = '';
  }
  function freshOnce(tag, stage) {
    var fk = tag + '|' + (current ? current.id : '') + '|' + stage;
    if (lastFreshKey === fk) return;
    lastFreshKey = fk;
    resetForgeForms(tag);
  }
  /* Confirmation chime (DeWayn, 2027-01-01): a small two-note
     WebAudio indication when an order confirms. Synthesized, no
     assets; any audio failure is swallowed — it can never break
     the order flow. Fires once per order + stage. */
  var chimedFor = '';
  function chime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = chime.ctx || (chime.ctx = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      var t = ctx.currentTime;
      [[660, 0], [880, 0.12]].forEach(function (nf) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = nf[0];
        g.gain.setValueAtTime(0.0001, t + nf[1]);
        g.gain.exponentialRampToValueAtTime(0.15, t + nf[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + nf[1] + 0.35);
        o.connect(g); g.connect(ctx.destination);
        o.start(t + nf[1]); o.stop(t + nf[1] + 0.4);
      });
    } catch (e) {}
  }
  var CONFIRMED = ['INSCRIBED_CONFIRMED', 'ETCH_CONFIRMED',
    'MINT_CONFIRMED', 'LOGO_LINKED_CONFIRMED'];
  function syncStage(force) {
    var st = stageNow();
    var p = pendingNow();
    if (st.stage === 'PREPARED' && p) {
      var key = p.kind + '|' + (p.payloadSha256 || '') + '|' +
        (p.title || '') + '|' +
        (p.payloadBytes ? p.payloadBytes.length : 0);
      if (force || key !== lastPreparedKey) {
        lastPreparedKey = key;
        openOrder(p);
      }
      return;
    }
    if (!current || modal.hidden) return;
    var lines = (st.lines || []).join('\n');
    var txMatch = lines.match(/[0-9a-f]{64}/);
    var inscMatch = lines.match(/[0-9a-f]{64}i\d+/);
    if (/BROADCAST|CONFIRMATION_PENDING|COMMIT_/.test(st.stage)) {
      setSteps(2);
      upsertOrder({ status: 'Broadcast',
        txid: txMatch ? txMatch[0] : current.txid });
      mStatus.textContent = lines ||
        'Broadcast — waiting for confirmation. Honest pending until the chain confirms.';
      setSummary('Status: Broadcast — waiting for confirmation' +
        (current.txid ? ' · tx ' + current.txid.slice(0, 12) + '…' : ''));
      if (['BROADCAST_PENDING', 'CONFIRMATION_PENDING',
          'REVEAL_BROADCAST_UNCONFIRMED'].indexOf(st.stage) >= 0)
        freshOnce('broadcast', st.stage);
    } else if (CONFIRMED.indexOf(st.stage) >= 0) {
      setSteps(3);
      upsertOrder({ status: 'Confirmed',
        txid: txMatch ? txMatch[0] : current.txid,
        inscriptionId: inscMatch ? inscMatch[0]
          : current.inscriptionId });
      mStatus.textContent = lines;
      payBtn.disabled = true;
      payBtn.textContent = 'Confirmed on KAT testnet';
      setSummary('Status: Confirmed on KAT testnet' +
        (current.inscriptionId
          ? ' · Inscription ' + current.inscriptionId.slice(0, 20) + '…'
          : ''));
      var ck = (current ? current.id : '') + '|' + st.stage;
      if (chimedFor !== ck) { chimedFor = ck; chime(); }
      nextBulkBtn.hidden = !bulkQueue.length;
      if (bulkQueue.length)
        nextBulkBtn.textContent = 'Prepare next bulk item (' +
          bulkQueue.length + ' left)';
      freshOnce('success', st.stage);
    } else if (/REJECTED|FAILED|NO_SIGNED|INSUFFICIENT|UNAVAILABLE|INVALID|MISMATCH|TOO_HIGH|NOT_OPEN|NAME_TAKEN/.test(st.stage)) {
      setSteps(0);
      payBtn.disabled = false;
      mStatus.textContent = lines ||
        (st.stage + ' — nothing was broadcast by this order layer.');
      upsertOrder({ status: 'Failed' });
      setSummary('Status: Failed');
    } else if (st.stage !== 'IDLE' && lines) {
      mStatus.textContent = lines;
    }
  }
  if (typeof setInterval === 'function')
    setInterval(function () { syncStage(false); }, 700);
  // Leaving FORGE (panel hidden) wipes the create form, so coming
  // back is always a fresh start. Edge-triggered on visible->hidden
  // only; attribute noise while visible does nothing.
  if (typeof MutationObserver !== 'undefined' && panel) {
    var forgeWasHidden = !!panel.hidden;
    try {
      new MutationObserver(function () {
        var h = !!panel.hidden;
        if (h && !forgeWasHidden) resetForgeForms('leave');
        forgeWasHidden = h;
      }).observe(panel, { attributes: true,
        attributeFilter: ['hidden', 'class', 'style'] });
    } catch (e) {}
  }
  window.__katForgeOrder = {
    orders: function () { return orders.slice(); },
    resetForms: resetForgeForms,
    open: function () {
      var p = pendingNow();
      if (p) openOrder(p);
      return !!p;
    },
    breakdown: breakdownFor,
    otherPayModel: otherPayModel,
    renderOtherPay: renderOtherPay,
    watchOtherPay: watchOtherPay,
    stopOtherWatch: stopOtherWatch,
    bulkQueue: function () { return bulkQueue.slice(); }
  };
  var subtabs = q('.fg-subtabs');
  if (subtabs && !q('[data-fgx-names]', subtabs)) {
    var namesPill = el('button', null, 'Names');
    namesPill.type = 'button';
    namesPill.setAttribute('data-fgx-names', '1');
    namesPill.setAttribute('aria-selected', 'false');
    on(namesPill, 'click', function () {
      var tab = document.getElementById('tab-domains');
      if (tab && tab.click) tab.click();
      else {
        try { location.hash = '#domains'; } catch (e) {}
      }
    });
    subtabs.appendChild(namesPill);
  }
  var fileForm = q('form[data-ordpanel="files"]');
  var feeCards = {};
  var feeSlider = null;
  var fileRows = null;
  var metaState = { enabled: false, bytes: null, appliedFor: '' };
  function tierRate(id) {
    var f = forge();
    var tiers = f && f.fees ? f.fees.tiers : [];
    for (var i = 0; i < tiers.length; i++)
      if (tiers[i].id === id) return tiers[i].satPerVb;
    return null;
  }
  function refreshFeeCards() {
    [['economy', 'Sub'], ['normal', 'Normal'], ['fast', 'Fast']]
      .forEach(function (x) {
        var card = feeCards[x[0]];
        if (!card) return;
        var r = tierRate(x[0]);
        card.textContent = '';
        card.appendChild(el('b', null, x[1]));
        card.appendChild(el('span', null,
          r === null ? 'UNKNOWN live rate' : r + ' Katoshi/vB'));
        var sel = forge() && forge().feeSelection
          ? forge().feeSelection() : null;
        card.setAttribute('aria-pressed',
          sel && sel.tier === x[0] ? 'true' : 'false');
      });
    renderFileRows();
  }
  function currentFile() {
    var input = document.getElementById('fg-file');
    return input && input.files && input.files[0]
      ? input.files[0] : null;
  }
  function renderFileRows() {
    if (!fileRows) return;
    fileRows.textContent = '';
    var file = currentFile();
    var bytes = file ? file.size : 0;
    var bd = forgeOrderMath.breakdown('inscribe-file', bytes,
      rateNow(), 0);
    fileRows.appendChild(row('Katoshi In Item (postage, wallet-pinned)',
      '330 Katoshi'));
    fileRows.appendChild(row('Network Fee',
      bd.networkSat === null
        ? 'UNKNOWN — live rate not loaded; FORGE fails closed'
        : fmt(bd.networkSat) + ' Katoshi · ~' + fmt(bd.vsize) +
          ' vB · ' + bd.rate + ' Katoshi/vB'));
    fileRows.appendChild(row('Service Fee (0.05 KAT/KB)',
      fmt(bd.serviceSat) + ' Katoshi (' + kat(bd.serviceSat) + ')'));
    fileRows.appendChild(row('Total',
      bd.totalSat === null ? 'UNKNOWN'
        : fmt(bd.totalSat) + ' Katoshi · ' + kat(bd.totalSat) +
          ' testnet', true));
  }
  if (fileForm) {
    fileForm.classList.add('fgx-cols');
    var left = el('div', 'fgx-left');
    var itemBox = el('div', 'fgx-item', 'No file selected yet — 1 item max per order, 60,000 byte FORGE target (65,000 hard cap).');
    itemBox.id = 'fgx-file-item';
    var prevBox = el('div', 'fgx-prev', 'Preview appears here after you pick a file.');
    prevBox.id = 'fgx-file-preview';
    var feeHist = el('div', 'fgx-item');
    feeHist.id = 'fgx-fee-live';
    feeHist.textContent = 'Live fee tiers from the gateway mempool — no fake history chart.';
    left.appendChild(itemBox);
    left.appendChild(prevBox);
    left.appendChild(feeHist);
    fileForm.insertBefore(left, fileForm.firstChild);
    qa(':scope > *', fileForm).forEach(function (child) {
      if (child !== left) child.classList.add('fgx-right');
    });
    var nextBtn = q('.fg-next', fileForm);
    var adv = document.createElement('details');
    adv.className = 'fgx-adv fgx-right';
    adv.appendChild(el('summary', null,
      'Advanced — Parent/Child · Title & Traits · Metadata · Reinscription'));
    function toggleRow(label, note, disabled) {
      var r = el('div', 'fgx-tog');
      var lab = el('span');
      lab.appendChild(el('b', null, label));
      lab.appendChild(el('small', null, note));
      var sw = el('input', 'fgx-switch');
      sw.type = 'checkbox';
      if (disabled) sw.disabled = true;
      r.appendChild(lab);
      r.appendChild(sw);
      adv.appendChild(r);
      return sw;
    }
    toggleRow('Parent/Child',
      'NOT LIVE — wallet envelope has no parent tag yet. Disabled, not faked.', true);
    var titleToggle = toggleRow('Title & Traits',
      'Wired: rides as tag-5 metadata (max 1,024 bytes), wallet-verified.');
    var titleInput = el('input');
    titleInput.type = 'text';
    titleInput.placeholder = 'Title (optional)';
    titleInput.id = 'fgx-meta-title';
    titleInput.style.cssText = 'width:100%;min-height:44px;font-size:16px;padding:8px;box-sizing:border-box;margin:6px 0';
    adv.appendChild(titleInput);
    var traitsInput = el('input');
    traitsInput.type = 'text';
    traitsInput.placeholder = 'Traits JSON, e.g. {"color":"red"} (optional)';
    traitsInput.id = 'fgx-meta-traits';
    traitsInput.style.cssText = titleInput.style.cssText;
    adv.appendChild(traitsInput);
    var metaToggle = toggleRow('Metadata',
      'Wired: raw JSON tag-5 metadata (max 1,024 bytes). Overrides Title & Traits.');
    var metaInput = document.createElement('textarea');
    metaInput.placeholder = '{"key":"value"}';
    metaInput.id = 'fgx-meta-json';
    metaInput.rows = 3;
    metaInput.style.cssText = 'width:100%;font-size:15px;padding:8px;box-sizing:border-box;margin:6px 0';
    adv.appendChild(metaInput);
    toggleRow('Reinscription',
      'NOT LIVE — no reinscription flow in the wallet yet. Disabled, not faked.', true);
    function collectMetadata() {
      metaState.enabled = !!(titleToggle.checked || metaToggle.checked);
      metaState.bytes = null;
      if (!metaState.enabled) return;
      var obj = null;
      if (metaToggle.checked && metaInput.value.trim()) {
        try { obj = JSON.parse(metaInput.value); }
        catch (e) { obj = { metadata: metaInput.value.trim() }; }
      } else {
        obj = {};
        if (titleInput.value.trim()) obj.title = titleInput.value.trim();
        if (traitsInput.value.trim()) {
          try { obj.traits = JSON.parse(traitsInput.value); }
          catch (e) { obj.traits = traitsInput.value.trim(); }
        }
        if (!Object.keys(obj).length) obj = null;
      }
      if (obj) {
        var bytes = new TextEncoder().encode(JSON.stringify(obj));
        if (bytes.length <= 1024) metaState.bytes = bytes;
        else metaState.bytes = 'TOO_LARGE';
      }
    }
    [titleToggle, metaToggle].forEach(function (t) {
      on(t, 'change', collectMetadata);
    });
    [titleInput, traitsInput, metaInput].forEach(function (t) {
      on(t, 'input', collectMetadata);
    });
    var recvWrap = el('div', 'fgx-right');
    var addrTabs = el('div', 'fgx-tabs2');
    var singleBtn = el('button', null, 'To Single Address');
    singleBtn.type = 'button';
    singleBtn.setAttribute('aria-pressed', 'true');
    var multiBtn = el('button', null, 'To Multiple Addresses');
    multiBtn.type = 'button';
    multiBtn.setAttribute('aria-pressed', 'false');
    multiBtn.disabled = true;
    multiBtn.title = 'NOT LIVE — one destination per FORGE packet';
    addrTabs.appendChild(singleBtn);
    addrTabs.appendChild(multiBtn);
    recvWrap.appendChild(addrTabs);
    recvWrap.appendChild(el('div', 'fgx-note',
      'Multiple addresses: NOT LIVE — one wallet-bound destination per packet.'));
    var addrRow = el('div', 'fgx-addr');
    var recvInput = el('input');
    recvInput.id = 'fgx-receive';
    recvInput.placeholder = 'Receiving tkat1p address (blank = connected wallet)';
    recvInput.setAttribute('aria-label', 'Receiving tkat1 address');
    recvInput.autocomplete = 'off';
    addrRow.appendChild(recvInput);
    recvWrap.appendChild(addrRow);
    var recvNote = el('div', 'fgx-note',
      'Destination is wallet-bound in the signing packet: if you enter an address, it must be the connected tkat1p wallet or Pay blocks honestly.');
    recvWrap.appendChild(recvNote);
    on(recvInput, 'input', function () {
      var v = recvInput.value.trim();
      recvNote.textContent = !v
        ? 'Blank = inscription lands in the connected wallet.'
        : forgeOrderMath.validTkat(v)
          ? 'Valid tkat1p shape — must match the connected signing wallet at Pay.'
          : 'Invalid — tkat1p testnet address only (62 chars).';
    });
    var feeWrap = el('div', 'fgx-right');
    feeWrap.appendChild(el('div', null,
      'Select the network fee you want to pay:'));
    var cards = el('div', 'fgx-feecards');
    [['economy', 'Sub'], ['normal', 'Normal'], ['fast', 'Fast']]
      .forEach(function (x) {
        var card = el('button', 'fgx-feecard');
        card.type = 'button';
        card.setAttribute('data-fgx-tier', x[0]);
        card.setAttribute('aria-pressed', 'false');
        on(card, 'click', function () {
          var f = forge();
          if (f && f.setFeeTier) f.setFeeTier(x[0]);
          refreshFeeCards();
          var p = pendingNow();
          if (p && !modal.hidden) renderRows(p);
        });
        feeCards[x[0]] = card;
        cards.appendChild(card);
      });
    feeWrap.appendChild(cards);
    feeSlider = el('input', 'fgx-slider');
    feeSlider.type = 'range';
    feeSlider.min = '0.1';
    feeSlider.max = '20';
    feeSlider.step = '0.1';
    feeSlider.value = '1';
    feeSlider.setAttribute('aria-label',
      'Custom fee rate Katoshi per virtual byte');
    var sliderLabel = el('div', 'fgx-note',
      'Custom bid: 1 Katoshi/vB (slider sets Custom tier)');
    on(feeSlider, 'input', function () {
      var f = forge();
      if (f && f.setFeeTier) f.setFeeTier('custom', feeSlider.value);
      sliderLabel.textContent =
        'Custom bid: ' + feeSlider.value + ' Katoshi/vB';
      refreshFeeCards();
      var p = pendingNow();
      if (p && !modal.hidden) renderRows(p);
    });
    feeWrap.appendChild(feeSlider);
    feeWrap.appendChild(sliderLabel);
    fileRows = el('div', 'fgx-rows');
    feeWrap.appendChild(fileRows);
    var risk = el('label', 'fgx-risk fgx-right');
    var riskBox = el('input');
    riskBox.type = 'checkbox';
    riskBox.id = 'fgx-risk';
    risk.appendChild(riskBox);
    risk.appendChild(el('span', null,
      'I have read and agreed to the risk warning: testnet only, ' +
      'coins have no value, inscription is permanent once the ' +
      'reveal confirms, fees are estimates until the wallet packet.'));
    if (nextBtn) {
      fileForm.insertBefore(adv, nextBtn);
      fileForm.insertBefore(recvWrap, nextBtn);
      fileForm.insertBefore(feeWrap, nextBtn);
      fileForm.insertBefore(risk, nextBtn);
      nextBtn.textContent = 'Submit & Pay invoice';
      on(nextBtn, 'click', function (e) {
        collectMetadata();
        if (metaState.bytes === 'TOO_LARGE') {
          e.preventDefault();
          e.stopPropagation();
          itemBox.textContent =
            'Metadata over 1,024 bytes — shrink Title/Traits/Metadata. Nothing prepared.';
          return;
        }
        if (!riskBox.checked) {
          e.preventDefault();
          e.stopPropagation();
          itemBox.textContent =
            'Tick the risk warning first — then Submit & Pay invoice.';
          try { riskBox.focus(); } catch (err) {}
        }
      }, true);
    }
    var fileInput = document.getElementById('fg-file');
    function showFile() {
      var file = currentFile();
      renderFileRows();
      if (!file) return;
      itemBox.textContent = '1 · ' + file.name + ' · ' +
        fmt(file.size) + ' bytes' +
        (file.size > 60000
          ? (/^image\//.test(file.type || '') &&
             !/gif/i.test(file.type || '')
             ? ' — OVER the 60,000-byte FORGE target: ' +
               'auto-correcting image size to fit…'
             : ' — OVER the 60,000-byte FORGE target: compress ' +
               'below (panel under the preview) or pick another file')
          : ' · within the 60,000-byte FORGE target') +
        ' · ' + (file.type || 'unknown type');
      prevBox.textContent = '';
      if (/^image\//.test(file.type || '') &&
          typeof URL !== 'undefined' && URL.createObjectURL) {
        var img = el('img');
        img.alt = 'File preview';
        try { img.src = URL.createObjectURL(file); } catch (e) {}
        prevBox.appendChild(img);
      } else if (/^(text\/|application\/json)/.test(file.type || '') &&
          file.text) {
        file.text().then(function (t) {
          prevBox.textContent = '';
          prevBox.appendChild(el('pre', null, t.slice(0, 2000)));
        }).catch(function () {
          prevBox.textContent = file.name;
        });
      } else {
        prevBox.textContent = file.name + ' — preview after inscription via Preview link.';
      }
    }
    on(fileInput, 'change', showFile);
    var drop = q('.fg-drop', fileForm);
    if (drop) {
      on(drop, 'dragover', function (e) { e.preventDefault(); });
      on(drop, 'drop', function (e) {
        e.preventDefault();
        try {
          if (e.dataTransfer && e.dataTransfer.files &&
              e.dataTransfer.files.length && fileInput) {
            fileInput.files = e.dataTransfer.files;
            showFile();
          }
        } catch (err) {}
      });
    }
    // FORGE compressor UI (2026-12-26): oversized uploads get a
    // warning banner + compressor panel instead of a dead end.
    // Engine: window.__katForgeCompress (src/forge-compress.js).
    var comp = { key: '', orig: null, result: null, busy: false,
      open: false, nextStep: 0, audioStep: -1, videoStep: -1,
      videoCtl: null, appliedKey: '', appliedSummary: '',
      summaryOrderId: '', autoKey: '', autoApply: false,
      origFile: null };
    compResetHook = function () {
      if (comp.videoCtl && comp.videoCtl.cancel) {
        try { comp.videoCtl.cancel(); } catch (e) {}
      }
      comp.videoCtl = null;
      comp.busy = false;
      comp.result = null;
      comp.resultBlob = null;
      comp.open = false;
      comp.nextStep = 0;
      comp.audioStep = -1;
      comp.videoStep = -1;
      comp.appliedKey = '';
      comp.appliedSummary = '';
      comp.autoKey = '';
      comp.autoApply = false;
      comp.origFile = null;
      comp.key = '';
      comp.orig = null;
      try { titleToggle.checked = false; } catch (e) {}
      try { metaToggle.checked = false; } catch (e) {}
      [titleInput, traitsInput, metaInput].forEach(function (t) {
        if (t) t.value = '';
      });
      metaState.enabled = false;
      metaState.bytes = null;
      metaState.appliedFor = '';
      if (recvInput) recvInput.value = '';
      if (riskBox) riskBox.checked = false;
      if (feeSlider) feeSlider.value = '1';
      overBanner.hidden = true;
      compPanel.hidden = true;
      compStatus.textContent = 'Nothing compressed yet.';
      compInfo.textContent = '';
      compTrimRow.hidden = true;
      itemBox.textContent = 'No file selected yet — 1 item max ' +
        'per order, 60,000 byte FORGE target (65,000 hard cap).';
      prevBox.textContent =
        'Preview appears here after you pick a file.';
      renderFileRows();
    };
    var overBanner = el('div', 'fgx-over');
    overBanner.id = 'fgx-over-banner';
    overBanner.hidden = true;
    var overText = el('div');
    overBanner.appendChild(overText);
    var overBtns = el('div', 'fgx-cbtns');
    var compOpenBtn = el('button', 'fgx-cbtn hot', 'Compress to fit');
    compOpenBtn.type = 'button';
    var compDiffBtn = el('button', 'fgx-cbtn', 'Choose different file');
    compDiffBtn.type = 'button';
    overBtns.appendChild(compOpenBtn);
    overBtns.appendChild(compDiffBtn);
    overBanner.appendChild(overBtns);
    var compPanel = el('div', 'fgx-comp');
    compPanel.id = 'fgx-compress-panel';
    compPanel.hidden = true;
    compPanel.appendChild(el('h4', null, 'Compressor — shrink it to fit'));
    var compStatus = el('div', 'fgx-note',
      'Nothing compressed yet.');
    compPanel.appendChild(compStatus);
    var compInfo = el('div', 'fgx-note');
    compPanel.appendChild(compInfo);
    var compGrid = el('div', 'fgx-compgrid');
    var compPrevA = el('div', 'fgx-compprev', 'Before');
    var compPrevB = el('div', 'fgx-compprev', 'After');
    compGrid.appendChild(compPrevA);
    compGrid.appendChild(compPrevB);
    compPanel.appendChild(compGrid);
    var compBar = el('div', 'fgx-compbar');
    var compBarFill = el('i');
    compBar.appendChild(compBarFill);
    compBar.hidden = true;
    compPanel.appendChild(compBar);
    var compTrimRow = el('div');
    compTrimRow.hidden = true;
    var compTrimLabel = el('div', 'fgx-note');
    var compTrim = el('input');
    compTrim.type = 'range';
    compTrim.min = '1'; compTrim.max = '5'; compTrim.value = '5';
    compTrim.setAttribute('aria-label', 'Trim audio to first N seconds');
    var compTrimBtn = el('button', 'fgx-cbtn hot', 'Trim & compress');
    compTrimBtn.type = 'button';
    compTrimRow.appendChild(compTrimLabel);
    compTrimRow.appendChild(compTrim);
    compTrimRow.appendChild(compTrimBtn);
    compPanel.appendChild(compTrimRow);
    var compBtns = el('div', 'fgx-cbtns');
    var compUseBtn = el('button', 'fgx-cbtn hot', 'Use compressed');
    compUseBtn.type = 'button'; compUseBtn.disabled = true;
    var compHardBtn = el('button', 'fgx-cbtn', 'Try harder');
    compHardBtn.type = 'button'; compHardBtn.hidden = true;
    var compRasterBtn = el('button', 'fgx-cbtn',
      'Convert to WebP image');
    compRasterBtn.type = 'button'; compRasterBtn.hidden = true;
    var compCancelBtn = el('button', 'fgx-cbtn',
      'Cancel — keep original');
    compCancelBtn.type = 'button';
    var compUndoBtn = el('button', 'fgx-cbtn',
      'Keep original instead');
    compUndoBtn.type = 'button'; compUndoBtn.hidden = true;
    var compVidCancelBtn = el('button', 'fgx-cbtn', 'Cancel transcode');
    compVidCancelBtn.type = 'button'; compVidCancelBtn.hidden = true;
    compBtns.appendChild(compUseBtn);
    compBtns.appendChild(compHardBtn);
    compBtns.appendChild(compRasterBtn);
    compBtns.appendChild(compVidCancelBtn);
    compBtns.appendChild(compCancelBtn);
    compBtns.appendChild(compUndoBtn);
    compPanel.appendChild(compBtns);
    left.insertBefore(overBanner, feeHist);
    left.insertBefore(compPanel, feeHist);
    function compModule() {
      return (typeof window !== 'undefined' &&
        window.__katForgeCompress) || null;
    }
    function fileKey(f) {
      return f ? f.name + '|' + f.size + '|' + (f.lastModified || 0)
        : '';
    }
    function setCompPreview(boxEl, blob, type, label) {
      boxEl.textContent = '';
      boxEl.appendChild(el('div', null, label));
      if (!blob) return;
      var t = type || blob.type || '';
      try {
        if (typeof URL === 'undefined' || !URL.createObjectURL) {
          boxEl.appendChild(el('div', null,
            fmt(blob.size) + ' bytes · ' + (t || 'file')));
          return;
        }
        var url = URL.createObjectURL(blob);
        if (/^image\//.test(t)) {
          var im = el('img'); im.alt = label; im.src = url;
          boxEl.appendChild(im);
        } else if (/^audio\//.test(t)) {
          var au = document.createElement('audio');
          au.controls = true; au.src = url;
          boxEl.appendChild(au);
        } else if (/^video\//.test(t)) {
          var vi = document.createElement('video');
          vi.controls = true; vi.src = url;
          boxEl.appendChild(vi);
        } else {
          boxEl.appendChild(el('div', null,
            fmt(blob.size) + ' bytes · ' + (t || 'file') +
            ' — no inline preview for this type'));
        }
      } catch (e) {
        boxEl.appendChild(el('div', null,
          fmt(blob.size) + ' bytes · ' + (t || 'file')));
      }
    }
    function renderComp() {
      var f = comp.orig;
      if (!f) {
        overBanner.hidden = true; compPanel.hidden = true;
        return;
      }
      if (comp.appliedKey && comp.appliedKey === fileKey(f)) {
        overBanner.hidden = true;
        compPanel.hidden = false;
        compStatus.textContent = '✓ ' + comp.appliedSummary +
          ' — this compressed file is in the order. Fees, size ' +
          'and the inscription payload all use these exact bytes.';
        compUseBtn.disabled = true;
        compHardBtn.hidden = true;
        compRasterBtn.hidden = true;
        compUndoBtn.hidden = !comp.origFile;
        return;
      }
      if (f.size <= 60000) {
        overBanner.hidden = true;
        compUndoBtn.hidden = true;
        if (!comp.result) compPanel.hidden = true;
        return;
      }
      overBanner.hidden = false;
      overText.textContent = '';
      overText.appendChild(el('b', null, '⚠ Too big to inscribe: '));
      overText.appendChild(el('span', null,
        f.name + ' is ' + fmt(f.size) + ' bytes — over the ' +
        '60,000-byte FORGE target (65,000-byte hard cap including ' +
        'envelope). Images auto-correct to fit on pick; other ' +
        'files compress below. Nothing is charged for trying.'));
      compPanel.hidden = !comp.open;
    }
    function showCompResult(r) {
      comp.busy = false;
      compBar.hidden = true;
      compVidCancelBtn.hidden = true;
      if (!r) {
        compStatus.textContent =
          'Compression failed unexpectedly — original kept, ' +
          'order still blocked while it is over target.';
        return;
      }
      comp.result = r;
      var f = comp.orig;
      if (r.needsInteractive) { startVideo(); return; }
      if (typeof r.nextStep === 'number') comp.nextStep = r.nextStep;
      if (typeof r.stepIndex === 'number' && r.stepIndex >= 0)
        comp.audioStep = r.stepIndex;
      var resultBlob = r.blob ||
        (r.bytes ? new Blob([r.bytes],
          { type: r.type || 'application/octet-stream' }) : null);
      comp.resultBlob = resultBlob;
      setCompPreview(compPrevA, f, f.type || '', 'Before · ' +
        fmt(f.size) + ' B');
      if (resultBlob)
        setCompPreview(compPrevB, resultBlob, r.type || '',
          'After · ' + fmt(r.size) + ' B');
      var saved = f.size > 0
        ? Math.round((1 - r.size / f.size) * 100) : 0;
      compInfo.textContent = f.name + ' (' + (f.type || 'file') +
        ', ' + fmt(f.size) + ' B) → ' + (r.name || 'compressed') +
        ' (' + (r.type || 'file') + ', ' + fmt(r.size) + ' B) · ' +
        'saved ' + saved + '% · ' + (r.label || '') +
        (r.lossless ? ' · lossless' : ' · LOSSY — quality reduced') +
        (r.note ? ' · ' + r.note : '');
      compUseBtn.disabled = !r.ok || !resultBlob;
      compHardBtn.hidden = !(r.canHarder ||
        (r.kind === 'audio' && r.ok) ||
        (r.kind === 'video' && typeof comp.videoStep === 'number'));
      compRasterBtn.hidden = !r.offerRaster;
      compTrimRow.hidden = !(r.cannotFit && r.plan);
      if (r.cannotFit) {
        compStatus.textContent = 'CANNOT FIT yet — smallest result ' +
          'so far is ' + fmt(r.size || 0) + ' bytes, still over ' +
          'the 60,000-byte target. ' + (r.note || '') +
          ' The original stays in place and the order stays blocked.';
        if (r.plan) {
          compTrim.max = String(r.plan.trim.seconds);
          compTrim.value = String(r.plan.trim.seconds);
          compTrimLabel.textContent = 'Trim to the first ' +
            r.plan.trim.seconds + 's (of ' + r.duration.toFixed(1) +
            's) at 11025 Hz 8-bit mono → exactly ' +
            fmt(r.plan.trim.bytes) + ' bytes. Drag to pick fewer ' +
            'seconds, then Trim & compress.';
        }
      } else {
        compStatus.textContent = '✓ Compressed to ' + fmt(r.size) +
          ' bytes — within the 60,000-byte target. Preview it, ' +
          'then Use compressed to put THESE bytes in the order.';
        if (comp.autoApply && r.ok && resultBlob) {
          applyCompressed();
        }
      }
    }
    function startVideo() {
      var C = compModule(), f = comp.orig;
      if (!C || !f) return;
      if (!C.videoSupported()) {
        comp.busy = false;
        compStatus.textContent = 'VIDEO COMPRESSION NOT AVAILABLE ' +
          'on this browser (no MediaRecorder/captureStream) — ' +
          'shrink the video in an editor and re-pick it. Nothing faked.';
        return;
      }
      var probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.src = URL.createObjectURL(f);
      probe.onloadedmetadata = function () {
        var dur = probe.duration || 0;
        URL.revokeObjectURL(probe.src);
        var steps = C.videoSteps();
        if (comp.videoStep < 0)
          comp.videoStep = C.pickVideoStep(dur, C.TARGET);
        var step = steps[Math.min(comp.videoStep, steps.length - 1)];
        compStatus.textContent = 'Transcoding runs IN REAL TIME ' +
          '(about ' + Math.ceil(dur) + 's for this clip) at ' +
          step.label + ' · estimated ' +
          fmt(C.videoEstimate(dur, step.vbps)) + ' bytes. ' +
          'Keep this tab open…';
        compBar.hidden = false;
        compBarFill.style.width = '0%';
        compVidCancelBtn.hidden = false;
        var tc = C.transcodeVideo(f, step, function (p) {
          compBarFill.style.width =
            Math.round(p * 100) + '%';
        });
        comp.videoCtl = tc.ctl;
        tc.promise.then(function (r) {
          comp.videoCtl = null;
          if (r && r.cancelled) {
            comp.busy = false;
            compBar.hidden = true;
            compVidCancelBtn.hidden = true;
            compStatus.textContent =
              'Transcode cancelled — original kept, order still ' +
              'blocked while it is over target.';
            return;
          }
          r.canHarder = comp.videoStep < steps.length - 1;
          showCompResult(r);
        }).catch(function (e) {
          comp.busy = false;
          compBar.hidden = true;
          compVidCancelBtn.hidden = true;
          compStatus.textContent = 'VIDEO COMPRESSION FAILED — ' +
            (e && e.message ? e.message : 'unknown error') +
            ' Original kept.';
        });
      };
    }
    function runCompress(harder) {
      var C = compModule(), f = comp.orig;
      if (!C) {
        compStatus.textContent = 'Compressor module did not load — ' +
          'cannot compress. Pick a smaller file.';
        return;
      }
      if (!f || comp.busy) return;
      comp.open = true;
      compPanel.hidden = false;
      comp.busy = true;
      compUseBtn.disabled = true;
      compStatus.textContent = 'Compressing ' + f.name + ' (' +
        fmt(f.size) + ' bytes) in your browser — nothing uploads…';
      var kind = C.classify(f.name, f.type || '');
      var opts = {};
      if (kind === 'image')
        opts.fromStep = harder ? comp.nextStep : 0;
      if (kind === 'audio' && harder && comp.audioStep >= 0)
        opts.stepIndex = comp.audioStep + 1;
      if (kind === 'video') {
        if (harder) comp.videoStep++;
        startVideo();
        return;
      }
      C.compressFile(f, opts).then(showCompResult)
        .catch(function (e) {
          comp.busy = false;
          compStatus.textContent = 'Compression not possible: ' +
            (e && e.message ? e.message : 'unknown error') +
            ' — original kept, order still blocked.';
        });
    }
    on(compOpenBtn, 'click', function () { runCompress(false); });
    on(compDiffBtn, 'click', function () {
      if (fileInput) {
        try { fileInput.click(); } catch (e) {}
      }
    });
    on(compHardBtn, 'click', function () { runCompress(true); });
    on(compRasterBtn, 'click', function () {
      var C = compModule(), f = comp.orig;
      if (!C || !f || comp.busy) return;
      comp.busy = true;
      compStatus.textContent = 'Converting SVG to a WebP image — ' +
        'this is a TYPE CHANGE, the result is a flat picture…';
      C.svgRasterize(f).then(showCompResult)
        .catch(function (e) {
          comp.busy = false;
          compStatus.textContent = 'SVG convert failed: ' +
            (e && e.message ? e.message : 'unknown error');
        });
    });
    on(compTrimBtn, 'click', function () {
      var C = compModule(), f = comp.orig;
      if (!C || !f || comp.busy) return;
      comp.busy = true;
      compStatus.textContent = 'Trimming + compressing audio…';
      C.compressFile(f, { trimSeconds: Number(compTrim.value) || 1 })
        .then(showCompResult).catch(function (e) {
          comp.busy = false;
          compStatus.textContent = 'Trim failed: ' +
            (e && e.message ? e.message : 'unknown error');
        });
    });
    on(compTrim, 'input', function () {
      var r = comp.result;
      if (r && r.plan)
        compTrimLabel.textContent = 'Trim to the first ' +
          compTrim.value + 's (of ' + r.duration.toFixed(1) +
          's) at 11025 Hz 8-bit mono → exactly ' +
          fmt(44 + Number(compTrim.value) * 11025) + ' bytes.';
    });
    on(compVidCancelBtn, 'click', function () {
      if (comp.videoCtl && comp.videoCtl.cancel) comp.videoCtl.cancel();
    });
    on(compCancelBtn, 'click', function () {
      if (comp.videoCtl && comp.videoCtl.cancel) comp.videoCtl.cancel();
      comp.result = null;
      comp.open = false;
      compPanel.hidden = true;
      compStatus.textContent = 'Nothing compressed yet.';
      var f = comp.orig;
      if (f && f.size > 60000)
        itemBox.textContent = 'Compressor cancelled — ' + f.name +
          ' is still ' + fmt(f.size) + ' bytes, over the ' +
          '60,000-byte target. Submit stays blocked until it is ' +
          'compressed or replaced.';
    });
    function applyCompressed() {
      var r = comp.result, f = comp.orig;
      if (!r || !r.ok || !comp.resultBlob || !f) return;
      var nf = null;
      try {
        nf = new File([comp.resultBlob], r.name,
          { type: r.type || comp.resultBlob.type || '' });
        var dt = new DataTransfer();
        dt.items.add(nf);
        fileInput.files = dt.files;
      } catch (e) {
        compStatus.textContent = 'Could not swap the compressed ' +
          'file into the order on this browser (' +
          (e && e.message ? e.message : 'no DataTransfer') +
          '). Original kept.';
        return;
      }
      comp.appliedKey = fileKey(nf);
      comp.appliedSummary = (comp.autoApply
        ? 'Auto-corrected image size ' : 'Compressed ') +
        fmt(f.size) + ' → ' + fmt(nf.size) + ' bytes · ' +
        (r.label || r.type || '') +
        (r.note ? ' · ' + r.note : '');
      comp.autoApply = false;
      comp.orig = nf;
      comp.key = fileKey(nf);
      comp.result = null;
      try {
        fileInput.dispatchEvent(
          new Event('change', { bubbles: true }));
      } catch (e) {}
      renderComp();
    }
    on(compUseBtn, 'click', applyCompressed);
    on(compUndoBtn, 'click', function () {
      var f = comp.origFile;
      if (!f) return;
      try {
        var dt = new DataTransfer();
        dt.items.add(f);
        fileInput.files = dt.files;
      } catch (e) {
        compStatus.textContent = 'Could not restore the original ' +
          'file on this browser — the auto-corrected image stays ' +
          'in the order.';
        return;
      }
      comp.autoKey = fileKey(f);
      comp.appliedKey = '';
      comp.appliedSummary = '';
      comp.origFile = null;
      comp.orig = f;
      comp.key = fileKey(f);
      comp.result = null;
      comp.open = false;
      try {
        fileInput.dispatchEvent(
          new Event('change', { bubbles: true }));
      } catch (e) {}
      renderComp();
      itemBox.textContent = 'Original kept — ' + f.name + ' is ' +
        fmt(f.size) + ' bytes, over the 60,000-byte target. ' +
        'Compress it below or choose a different file.';
    });
    if (nextBtn) {
      on(nextBtn, 'click', function (e) {
        var f = currentFile();
        if (f && f.size > 60000) {
          e.preventDefault();
          e.stopPropagation();
          comp.open = true;
          renderComp();
          itemBox.textContent = 'BLOCKED — ' + f.name + ' is ' +
            fmt(f.size) + ' bytes, over the 60,000-byte FORGE ' +
            'target (65,000-byte hard cap with envelope). ' +
            'Compress it in the panel under the preview or choose ' +
            'a different file. Nothing prepared, nothing charged.';
          try {
            overBanner.scrollIntoView(
              { behavior: 'smooth', block: 'center' });
          } catch (err) {}
        }
      }, true);
    }
    function checkCompFile() {
      var f = currentFile();
      var k = fileKey(f);
      if (k === comp.key) return;
      comp.key = k;
      comp.orig = f;
      comp.result = null;
      comp.resultBlob = null;
      comp.nextStep = 0;
      comp.audioStep = -1;
      comp.videoStep = -1;
      comp.open = false;
      renderComp();
      var C = compModule();
      if (f && f.size > 60000 && C && !comp.busy &&
          comp.autoKey !== k &&
          C.classify(f.name, f.type || '') === 'image' &&
          !/gif/i.test(f.type || '') &&
          !/\.gif$/i.test(f.name || '')) {
        comp.autoKey = k;
        comp.origFile = f;
        comp.autoApply = true;
        itemBox.textContent = 'Auto-correcting image size — ' +
          f.name + ' is ' + fmt(f.size) + ' bytes, over the ' +
          '60,000-byte FORGE target. Shrinking it to fit in ' +
          'your browser; nothing uploads…';
        runCompress(false);
      }
    }
    checkCompFile();
    if (typeof setInterval === 'function') {
      setInterval(checkCompFile, 400);
      setInterval(function () {
        if (!comp.appliedSummary || modal.hidden || !current)
          return;
        if (comp.summaryOrderId === current.id) return;
        comp.summaryOrderId = current.id;
        filesBody.textContent = filesBody.textContent + ' · ' +
          comp.appliedSummary;
      }, 700);
    }
    refreshFeeCards();
    if (typeof setInterval === 'function')
      setInterval(refreshFeeCards, 5000);
  }
  if (typeof setInterval === 'function') {
    setInterval(function () {
      var p = pendingNow();
      if (!p || modal.hidden || !metaState.enabled ||
          !metaState.bytes || metaState.bytes === 'TOO_LARGE')
        return;
      if (p.kind !== 'inscribe-file' && p.kind !== 'inscribe-text' &&
          p.kind !== 'audio-svg') return;
      var key = p.payloadSha256 || p.title;
      if (metaState.appliedFor === key && p.metadataBytes) return;
      metaState.appliedFor = key;
      payBtn.disabled = true;
      mStatus.textContent = 'Attaching tag-5 metadata…';
      var bytes = metaState.bytes;
      var done = function (hash) {
        p.metadataBytes = bytes;
        p.metadataSha256 = hash;
        payBtn.disabled = false;
        mStatus.textContent =
          'Tag-5 metadata attached (' + bytes.length +
          ' bytes) — wallet verifies it in the packet.';
        renderRows(p);
      };
      try {
        crypto.subtle.digest('SHA-256', bytes).then(function (d) {
          done(Array.prototype.map.call(new Uint8Array(d),
            function (b) {
              return b.toString(16).padStart(2, '0');
            }).join(''));
        }).catch(function () { payBtn.disabled = false; });
      } catch (e) { payBtn.disabled = false; }
    }, 400);
  }
  var logoBox = el('div', 'fgx-warnbox');
  logoBox.id = 'fg-logo-auto';
  logoBox.hidden = true;
  var logoNote = el('div', null, '');
  logoNote.id = 'fg-logo-auto-note';
  var logoBtns = el('div', 'fgx-cbtns');
  var logoGo = el('button', 'fgx-cbtn hot',
    'Auto compress logo to fit');
  logoGo.type = 'button'; logoGo.id = 'fg-logo-compress';
  var logoUndo = el('button', 'fgx-cbtn', 'Keep original logo');
  logoUndo.type = 'button'; logoUndo.hidden = true;
  logoBtns.appendChild(logoGo);
  logoBtns.appendChild(logoUndo);
  logoBox.appendChild(logoNote);
  logoBox.appendChild(logoBtns);
  var logoOrig = null, logoOrigText = null, logoAutoKey = '',
    logoBusy = false, logoDoneKey = '';
  function logoMode() {
    var r = document.querySelector(
      'input[name="logo"]:checked');
    return r ? r.value : 'none';
  }
  function logoComp() {
    return (typeof window !== 'undefined' &&
      window.__katForgeCompress) || null;
  }
  function logoPlace() {
    var fi = document.getElementById('fg-logo-file');
    var ti = document.getElementById('fg-logo-text');
    var anchor = (logoMode() === 'text' ? ti : fi) || fi || ti;
    if (!anchor) return;
    var lab = anchor.closest ? anchor.closest('label') : null;
    var host = lab && lab.parentNode ? lab.parentNode
      : anchor.parentNode;
    if (!host) return;
    var after = lab || anchor;
    if (logoBox.parentNode !== host ||
        logoBox.previousSibling !== after) {
      host.insertBefore(logoBox, after.nextSibling);
    }
  }
  function logoShow(msg, canGo) {
    logoPlace();
    logoBox.hidden = false;
    logoNote.textContent = msg;
    logoGo.hidden = !canGo;
    logoGo.disabled = !!logoBusy;
  }
  function logoSwapFile(input, file) {
    var dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    try {
      input.dispatchEvent(
        new Event('change', { bubbles: true }));
    } catch (e) {}
  }
  function logoApplyResult(input, orig, r) {
    var blob = r && (r.blob || (r.bytes
      ? new Blob([r.bytes], { type: r.type || '' }) : null));
    if (!r || !r.ok || !blob) return false;
    var nf = new File([blob], r.name || orig.name,
      { type: r.type || blob.type || '' });
    logoSwapFile(input, nf);
    logoOrig = orig;
    logoUndo.hidden = false;
    logoDoneKey = nf.name + '|' + nf.size;
    logoShow('✓ Auto-corrected logo size ' + fmt(orig.size) +
      ' → ' + fmt(nf.size) + ' bytes · ' +
      (r.label || r.type || '') +
      (r.note ? ' · ' + r.note : '') +
      ' — this logo etches with the KatRune.', false);
    return true;
  }
  function logoRunFile(input, f, manual) {
    var C = logoComp();
    if (!C || logoBusy) return;
    logoBusy = true;
    logoShow('Auto-correcting logo size — ' + f.name + ' is ' +
      fmt(f.size) + ' bytes, over the 60,000-byte target ' +
      '(65,536 cap). Shrinking it to fit in your browser; ' +
      'nothing uploads…', true);
    var kind = C.classify(f.name, f.type || '');
    var p = C.compressFile(f, {});
    if (kind === 'svg') {
      p = p.then(function (r) {
        if (r && r.ok) return r;
        if (C.svgRasterize) return C.svgRasterize(f);
        return r;
      });
    }
    p.then(function (r) {
      logoBusy = false;
      if (!logoApplyResult(input, f, r)) {
        logoShow('Logo could not auto-fit — smallest result ' +
          fmt((r && r.size) || 0) + ' bytes, still over ' +
          'target. Original kept; pick a smaller logo.' +
          (r && r.note ? ' ' + r.note : ''), true);
      }
    }).catch(function (e) {
      logoBusy = false;
      logoShow('Logo auto-correct failed: ' +
        (e && e.message ? e.message : 'unknown error') +
        ' — original kept. Tap Auto compress to retry.', true);
    });
  }
  function logoRunText(input, text) {
    var C = logoComp();
    if (!C || logoBusy) return;
    var out = null, label = '';
    if (/^\s*<(svg|!doctype|html)/i.test(text) &&
        C.minifySvg && /<svg/i.test(text)) {
      out = C.minifySvg(text).text;
      label = 'SVG minified';
    } else if (/^\s*<(html|!doctype)/i.test(text) &&
        C.minifyHtml) {
      out = C.minifyHtml(text).text;
      label = 'HTML minified (scripts untouched)';
    }
    if (!out) {
      logoShow('Logo text is ' +
        fmt(new TextEncoder().encode(text).length) +
        ' bytes — plain text cannot be compressed in-browser. ' +
        'Shorten it, or use With Logo = File with an image ' +
        'so it can auto-compress.', false);
      return;
    }
    var before = new TextEncoder().encode(text).length;
    var after = new TextEncoder().encode(out).length;
    logoOrigText = text;
    input.value = out;
    logoUndo.hidden = false;
    try {
      input.dispatchEvent(
        new Event('input', { bubbles: true }));
    } catch (e) {}
    logoShow('✓ Auto-corrected logo text ' + fmt(before) +
      ' → ' + fmt(after) + ' bytes · ' + label +
      (after > 60000
        ? ' — still over the 60,000-byte target; shorten ' +
          'it more or use a logo image file.'
        : ' — this logo etches with the KatRune.'),
      after > 60000);
  }
  function logoCheck() {
    if (logoBusy) return;
    var mode = logoMode();
    var C = logoComp();
    if (mode === 'file') {
      var input = document.getElementById('fg-logo-file');
      var f = input && input.files && input.files[0];
      if (!f || f.size <= 60000) {
        if (!logoOrig) logoBox.hidden = true;
        return;
      }
      var key = f.name + '|' + f.size + '|' +
        (f.lastModified || 0);
      if (key === logoAutoKey) return;
      var kind = C ? C.classify(f.name, f.type || '')
        : 'other';
      var isGif = /gif/i.test(f.type || '') ||
        /\.gif$/i.test(f.name || '');
      if (!C) {
        logoShow('Logo is ' + fmt(f.size) + ' bytes — over ' +
          'the 60,000-byte target. Compressor still loading; ' +
          'wait a second or hard-refresh.', false);
        return;
      }
      if (kind !== 'image' && kind !== 'svg') {
        logoShow('Logo is ' + fmt(f.size) + ' bytes — over ' +
          'the 65,536-byte cap and not an image/SVG, so it ' +
          'cannot auto-compress. Pick an image logo.', false);
        return;
      }
      logoShow('Logo is ' + fmt(f.size) + ' bytes — over ' +
        'the 60,000-byte target (65,536 cap).' +
        (isGif
          ? ' GIF: auto compress keeps a still frame ' +
            '(animation lost, labelled) — tap to apply.'
          : ' Auto compress is ready.'), true);
      if (!isGif) {
        logoAutoKey = key;
        logoRunFile(input, f, false);
      }
    } else if (mode === 'text') {
      var ti = document.getElementById('fg-logo-text');
      var text = ti ? ti.value : '';
      var bytes = text
        ? new TextEncoder().encode(text).length : 0;
      if (bytes <= 60000) {
        if (!logoOrigText) logoBox.hidden = true;
        return;
      }
      var tkey = 'text|' + bytes + '|' +
        text.slice(0, 64);
      if (tkey === logoAutoKey) return;
      logoShow('Logo text is ' + fmt(bytes) + ' bytes — ' +
        'over the 60,000-byte target (65,536 cap). ' +
        'Auto compress is ready.', true);
      logoAutoKey = tkey;
      logoRunText(ti, text);
    } else if (!logoOrig && !logoOrigText) {
      logoBox.hidden = true;
    }
  }
  on(logoGo, 'click', function () {
    logoAutoKey = '';
    var mode = logoMode();
    if (mode === 'text') {
      var ti = document.getElementById('fg-logo-text');
      if (ti) logoRunText(ti, ti.value);
    } else {
      var input = document.getElementById('fg-logo-file');
      var f = input && input.files && input.files[0];
      if (input && f) logoRunFile(input, f, true);
    }
  });
  on(logoUndo, 'click', function () {
    if (logoOrigText !== null) {
      var ti = document.getElementById('fg-logo-text');
      if (ti) {
        ti.value = logoOrigText;
        try {
          ti.dispatchEvent(
            new Event('input', { bubbles: true }));
        } catch (e) {}
      }
      logoAutoKey = 'text|' +
        new TextEncoder().encode(logoOrigText).length +
        '|' + logoOrigText.slice(0, 64);
      logoOrigText = null;
      logoUndo.hidden = true;
      logoShow('Original logo text kept. Over 65,536 bytes ' +
        'it cannot etch; shorten it or tap Auto compress.',
        true);
      return;
    }
    if (!logoOrig) return;
    var input = document.getElementById('fg-logo-file');
    if (!input) return;
    try {
      logoSwapFile(input, logoOrig);
    } catch (e) {
      logoShow('Could not restore the original logo on ' +
        'this browser — auto-corrected logo stays.', false);
      return;
    }
    logoAutoKey = logoOrig.name + '|' + logoOrig.size +
      '|' + (logoOrig.lastModified || 0);
    logoShow('Original logo kept — ' + fmt(logoOrig.size) +
      ' bytes. Over 65,536 it cannot etch; tap Auto ' +
      'compress or pick a smaller logo.', true);
    logoOrig = null;
    logoUndo.hidden = true;
  });
  document.addEventListener('change', function (e) {
    if (e.target && (e.target.id === 'fg-logo-file' ||
        e.target.name === 'logo')) {
      logoAutoKey = logoOrig ? logoAutoKey : '';
      setTimeout(logoCheck, 0);
    }
  }, true);
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'fg-logo-text')
      setTimeout(logoCheck, 0);
  }, true);
  logoCheck();
  if (typeof setInterval === 'function')
    setInterval(logoCheck, 400);
  var namesPanel = q('[data-ordpanel="names"]');
  if (namesPanel && !document.getElementById('fgx-kat-name')) {
    var katBox = el('div', 'fg-card');
    katBox.appendChild(el('h3', null, 'Names — claim a domain'));
    katBox.appendChild(el('p', 'fg-help',
      'Real claims live in the Domains tab (KAT testnet registry only — not ICANN, not DNS; first confirmed claim wins per namespace; name price is one-time by length — 5+ chars 250 KAT, 4 chars 1,000 KAT, 3 chars 5,000 KAT, 1–2 chars 10,000 KAT, no renewal; a website in the claim adds the 8 KAT domain site fee). Pick a namespace, check availability live here, then claim there.'));
    var NS_LIST = [['kat', '.kat'], ['kom', '.kom'], ['rom', '.rom'], ['8ie', '.8ie'], ['company', '.company'], ['nexthustle', '.NextHustle'], ['katordinals', '.katordinals'], ['enterprise', '.enterprise'], ['hiphop', '.hiphop'], ['rap', '.rap'], ['rnb', '.rnb'], ['music', '.music'], ['video', '.video'], ['movie', '.movie'], ['sexy', '.sexy'], ['kati', '.kati'], ['katinet', '.katinet'], ['katinternet', '.katinternet'], ['audio', '.audio'], ['cooperation', '.cooperation'], ['katordi', '.katordi'], ['k', '.k'], ['r', '.r'], ['exchange', '.exchange']];
    var fgxNs = 'kat';
    var nsRow = el('div', 'fgx-addr');
    nsRow.setAttribute('role', 'group');
    nsRow.setAttribute('aria-label', 'Namespace');
    NS_LIST.forEach(function (x) {
      var b = el('button', 'btn fgx-ns', x[1]);
      b.type = 'button';
      b.setAttribute('data-fgx-ns', x[0]);
      b.setAttribute('aria-pressed', x[0] === 'kat' ? 'true' : 'false');
      b.style.cssText = 'width:auto;margin:0;padding:10px 14px';
      on(b, 'click', function () {
        fgxNs = x[0];
        nsRow.querySelectorAll('[data-fgx-ns]').forEach(function (y) {
          y.setAttribute('aria-pressed',
            y.getAttribute('data-fgx-ns') === fgxNs ? 'true' : 'false');
        });
        var kn = document.getElementById('fgx-kat-note');
        if (kn) kn.textContent = 'Namespace ' + x[1] + ' selected — '
          + 'the same label in another namespace is a different name. '
          + 'Type a name and tap Check.';
      });
      nsRow.appendChild(b);
    });
    katBox.appendChild(nsRow);
    var katRow = el('div', 'fgx-addr');
    var katInput = el('input');
    katInput.id = 'fgx-kat-name';
    katInput.placeholder = 'yourname or yourname.company';
    katInput.autocomplete = 'off';
    var katCheck = el('button', 'fg-next', 'Check');
    katCheck.type = 'button';
    katCheck.style.cssText = 'width:auto;margin:0;padding:12px 22px';
    var katClaim = el('button', 'fg-next', 'Claim in Domains →');
    katClaim.type = 'button';
    katClaim.style.cssText = 'width:auto;margin:0;padding:12px 22px';
    katRow.appendChild(katInput);
    katRow.appendChild(katCheck);
    katRow.appendChild(katClaim);
    katBox.appendChild(katRow);
    var katNote = el('div', 'fgx-note', '');
    katNote.id = 'fgx-kat-note';
    katBox.appendChild(katNote);
    namesPanel.insertBefore(katBox, namesPanel.firstChild);
    function katName() {
      var v = String(katInput.value || '').trim().toLowerCase();
      if (!v) return '';
      var dot = v.lastIndexOf('.');
      if (dot >= 0) {
        var suf = v.slice(dot + 1), known = false;
        NS_LIST.forEach(function (x) { if (x[0] === suf) known = true; });
        if (!known) return 'BADNS:' + suf;
        return v;
      }
      return v + '.' + fgxNs;
    }
    var NAME_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?\.(kat|kom|rom|8ie|company|nexthustle|katordinals|enterprise)$/;
    on(katCheck, 'click', function () {
      var name = katName();
      if (name.indexOf('BADNS:') === 0) {
        katNote.textContent = '"' + name.slice(6) + '" is not a KAT '
          + 'testnet-registry namespace (not ICANN/DNS). Use .kat, '
          + '.kom, .rom, .8ie, .company, .NextHustle, '
          + '.katordinals or .enterprise.';
        return;
      }
      if (!NAME_RE.test(name) || name.indexOf('--') >= 0
          || name.split('.')[0].length > 63) {
        katNote.textContent = 'Enter a name like yourname or '
          + 'yourname.company (1-63 chars, a-z 0-9 and single '
          + 'hyphens).';
        return;
      }
      katNote.textContent = 'Checking ' + name + ' on the gateway…';
      fetch(gateway() + '/domain/' + encodeURIComponent(name), {
        cache: 'no-store', credentials: 'omit'
      }).then(function (r) {
        return r.json().catch(function () { return null; })
          .then(function (d) { return { status: r.status, d: d }; });
      }).then(function (res) {
        if (res.status === 404)
          katNote.textContent = name +
            ' — no claim found on the indexer. First confirmed claim wins; claim in Domains.';
        else if (res.status === 200 && res.d
            && res.d.available === true)
          katNote.textContent = name + ' — AVAILABLE to claim on '
            + 'KAT testnet. First confirmed claim wins; tap Claim '
            + 'in Domains.';
        else if (res.status === 200 && res.d)
          katNote.textContent = name + ' — claimed. Owner: ' +
            (res.d.owner || (res.d.domain && res.d.domain.owner) ||
             'UNKNOWN');
        else
          katNote.textContent = name +
            ' — availability UNKNOWN (gateway HTTP ' + res.status +
            '), nothing invented.';
      }).catch(function () {
        katNote.textContent = name +
          ' — availability UNKNOWN, gateway unreachable.';
      });
    });
    on(katClaim, 'click', function () {
      var name = katName();
      if (name.indexOf('BADNS:') === 0 || !NAME_RE.test(name)) {
        katNote.textContent = 'Enter a valid name first (namespace '
          + '.kat, .kom, .rom, .8ie, .company, .NextHustle, '
          + '.katordinals or .enterprise), then tap Claim in Domains.';
        return;
      }
      var tab = document.getElementById('tab-domains');
      if (tab && tab.click) tab.click();
      else {
        try { location.hash = '#domains'; } catch (e) {}
      }
      setTimeout(function () {
        var inp = document.getElementById('kd-name');
        if (inp && name) {
          inp.value = name;
          try {
            inp.dispatchEvent(new Event('input', { bubbles: true }));
          } catch (e) {}
        }
      }, 300);
    });
  }
  var delegateForm = q('form[data-ordpanel="delegate"]');
  if (delegateForm && !q('.fgx-warnbox', delegateForm)) {
    var dWarn = el('div', 'fgx-warnbox',
      'Delegate — NOT LIVE on KAT yet: the wallet envelope has no delegate tag, so this cannot inscribe honestly today. Form kept for layout; Next is disabled until the wallet supports it.');
    delegateForm.insertBefore(dWarn, delegateForm.firstChild);
    var dNext = q('.fg-next', delegateForm);
    if (dNext) {
      dNext.disabled = true;
      dNext.textContent = 'Delegate — NOT LIVE yet';
    }
  }
  var galleryForm = q('form[data-ordpanel="gallery"]');
  if (galleryForm && !document.getElementById('fgx-gallery-live')) {
    var gBox = el('div');
    gBox.id = 'fgx-gallery-live';
    gBox.appendChild(el('h3', null, 'Your gallery — live inscriptions'));
    var gNote = el('div', 'fgx-note',
      'Loading latest inscriptions from the gateway indexer…');
    var gGrid = el('div', 'fgx-grid');
    gBox.appendChild(gNote);
    gBox.appendChild(gGrid);
    galleryForm.appendChild(gBox);
    var gWarn = el('div', 'fgx-warnbox',
      'Gallery inscription (traits JSON on-chain) is preparation-only today — the tiles below are real indexed inscriptions with Preview/Content; the JSON form above does not broadcast.');
    galleryForm.insertBefore(gWarn, galleryForm.firstChild);
    fetch(gateway() + '/inscriptions?limit=24', {
      cache: 'no-store', credentials: 'omit'
    }).then(function (r) { return r.json(); }).then(function (d) {
      var list = d && Array.isArray(d.inscriptions)
        ? d.inscriptions : [];
      var acct = accountNow();
      var mine = acct
        ? list.filter(function (i) { return i.owner === acct; })
        : [];
      var show = mine.length ? mine : list.slice(0, 12);
      gNote.textContent = mine.length
        ? mine.length + ' inscription(s) owned by your connected wallet (latest page).'
        : 'Latest indexed inscriptions (connect a wallet to filter yours): ' +
          (typeof d.inscriptionCount === 'number'
            ? d.inscriptionCount + ' total indexed.' : '');
      if (!show.length) {
        gNote.textContent =
          'No inscriptions returned — UNKNOWN/empty, nothing invented.';
        return;
      }
      show.forEach(function (i) {
        if (!/^[0-9a-f]{64}i\d+$/.test(String(i.id || ''))) return;
        var tile = el('div', 'fgx-tile');
        tile.appendChild(el('div', null,
          '#' + (i.number !== undefined ? i.number : '?') + ' · ' +
          (i.contentType || 'unknown type')));
        [['Preview', '/preview/'], ['Content', '/content/']]
          .forEach(function (x, idx) {
            var a = el('a', null, x[0]);
            a.href = gateway() + x[1] + i.id;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            tile.appendChild(a);
            if (!idx) tile.appendChild(el('span', null, ' · '));
          });
        gGrid.appendChild(tile);
      });
    }).catch(function () {
      gNote.textContent =
        'Gallery UNKNOWN — gateway unreachable, nothing invented.';
    });
  }
  on(panel, 'submit', function (e) {
    var form = e.target;
    if (!form || !form.getAttribute) return;
    if (form.getAttribute('data-ordpanel') !== 'text') return;
    var bulk = q('input[name="bulk"]:checked', form);
    if (!bulk || bulk.value !== 'bulk') return;
    var ta = q('textarea[name="text"]', form);
    var lines = String(ta ? ta.value : '').split('\n')
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
    if (lines.length < 2) return;
    bulkQueue = lines.slice(1);
    lastPreparedKey = '';
    var f = forge();
    if (!f) return;
    f.prepare({
      kind: 'inscribe-text',
      contentType: 'text/plain;charset=utf-8',
      payloadBytes: new TextEncoder().encode(lines[0]),
      title: 'Ordinal text inscription (bulk 1/' + lines.length + ')'
    }).catch(function (err) {
      var out = document.getElementById('fg-out');
      if (out) out.textContent =
        (err && err.code ? err.code : 'PREPARE_FAILED') +
        ' — bulk item 1 not prepared, nothing signed.';
    });
  }, true);
})();
