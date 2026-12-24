import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const gw = readFileSync(new URL('../tools/testnet-gateway.mjs', import.meta.url), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); console.log('ok', m); n++; };
// mempool cubes isometric black/cyan, red hot, gray dim
ok(idx.includes('x.fillStyle="#000"') && idx.includes('"#00e5ff"')
  && idx.includes('"#e10618"') && idx.includes('hot=it.next||it.rate>=5')
  && idx.includes('.cube.hot{') && idx.includes('.cube.dim{'),
  'cubes black/cyan isometric, red hot >=5/next, gray dim');
// inscription viewer by content type + /content /preview /r
ok(idx.includes('"/content/"+String(i.id).toLowerCase()')
  && idx.includes('replace("/content/","/preview/")')
  && !idx.includes('recursiveUrl') && idx.includes('Content / Raw')
  && idx.includes('m.controls=!o.thumb') && idx.includes('Loading inscription content')
  && idx.includes('setAttribute("sandbox","allow-scripts")')
  && !idx.includes('allow-same-origin')
  && idx.includes("media-src 'self' https://gateway.8ie8ieengine.xyz"),
  'viewer by type, two buttons only, media-src CSP');
ok(gw.includes("parts[0] === 'content'") && gw.includes("parts[0] === 'preview'")
  && gw.includes("parts[1] === 'inscription'")
  && gw.includes("contentUrl: '/content/' + insc.id"),
  'gateway /content /preview /r/inscription routes');
// rune etch With Logo text/file, 65536 cap, payload event
ok(idx.includes('With Logo') && idx.includes('Logo text / SVG markup') && idx.includes('fg-logo-preview')
  && idx.includes('Logo file (image/SVG') && idx.includes('fg-logo-text')
  && idx.includes('kat-forge-payload') && idx.includes('cap:CAP')
  && idx.includes('logo payload') && idx.includes('exceeds cap 65,536'),
  'etch With Logo Text/File panels, 65536 cap, kat-forge-payload event');
// reconnecting not offline on 429/502, reduced polling/cache
ok(idx.includes('transient(s){return s===429||s===502')
  && idx.includes('reconnecting') && idx.includes('lastStatus')
  && idx.includes('setTimeout(pollStatus,30000)')
  && idx.includes('setTimeout(pollMempool,30000)')
  && idx.includes('pollTick%2===1'),
  'reconnecting on 429/502 with last-known cache, 30s polling, inscriptions/runes cached alternate polls');
// guardrails
ok(idx.includes('Mainnet not live') && !idx.includes('kat1pq78'),
  'testnet only, mainnet NO-GO, premine address untouched in portal');
console.log(`portal-fixes-2026-12-22: ${n}/${n} passed`);
