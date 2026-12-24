/* Reveal previews: sandboxed HTML iframe, image/audio/video/text,
   rune logo/text/file etch metadata in lists/detail/portfolio.
   Run: node tests/reveal-previews-2026-12-22.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const gwSrc = readFileSync(new URL('../tools/testnet-gateway.mjs', import.meta.url), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); console.log('ok', m); n++; };

// --- static portal contract ---
ok(idx.includes('frame-src blob: https://gateway.8ie8ieengine.xyz;')
  && !idx.includes("frame-src 'none'") && !/frame-src https:;/.test(idx),
  'CSP frame-src = blob + exact gateway origin only');
ok(idx.includes('setAttribute("sandbox","allow-scripts")')
  && !idx.includes('allow-same-origin'),
  'HTML iframe sandbox=allow-scripts only, no same-origin anywhere');
ok(idx.includes('__katPreview') && idx.includes('logoRows')
  && idx.includes('logoLine') && idx.includes('rememberLogo')
  && idx.includes('__pfSig') && idx.includes('tap: sandboxed HTML'),
  'preview helper + logo metadata + portfolio sig guard wired');
ok(gwSrc.includes('"sandbox allow-scripts; "')
  && gwSrc.includes("pct === 'text/html'"),
  'gateway /preview serves raw HTML under sandbox allow-scripts CSP');

// --- functional helper in a vm with a minimal DOM stub ---
const begin = idx.indexOf('BEGIN GENERATED INSCRIPTION RUNE PREVIEW JS');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
function el(tag) {
  return { tag, children: [], style: {}, attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(c) { this.children.push(c); return c; } };
}
const store = {};
URL.createObjectURL = () => 'blob:mock';
const sandbox = {
  console, URL, Promise, Blob,
  KAT_GATEWAY: 'https://gateway.8ie8ieengine.xyz',
  document: { createElement: el },
  localStorage: {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = v; },
  },
  fetch: async () => ({ ok: true, text: async () => 'hello <b>kat</b>' }),
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);
const P = sandbox.__katPreview;
const ID = 'a'.repeat(64) + 'i0';
const GW = 'https://gateway.8ie8ieengine.xyz';

ok(P.kind('text/html;charset=utf-8') === 'html'
  && P.kind('image/png') === 'image' && P.kind('audio/mpeg') === 'audio'
  && P.kind('video/mp4') === 'video' && P.kind('text/plain') === 'text'
  && P.kind('application/json') === 'text'
  && P.kind('application/octet-stream') === 'other', 'kind() by content type');

const frame = P.node({ ct: 'text/html', url: GW + '/content/' + ID,
  preview: GW + '/preview/' + ID, name: 'DAW #6' });
await new Promise((r) => setTimeout(r, 10));
ok(frame.tag === 'iframe' && frame.attrs.sandbox === 'allow-scripts'
  && frame.src === 'blob:mock'
  && frame.attrs.referrerpolicy === 'no-referrer',
  'html -> fetched content in sandboxed blob iframe (no framing headers)');
ok(!idx.includes('"Aa"') && idx.includes('no logo etched')
  && idx.includes('fg-logo-preview') && idx.includes('Logo text / SVG markup')
  && !idx.includes('recursiveUrl') && !idx.includes('content_url:'),
  'round2: no Aa tiles, no-logo label, forge toggle preview, no dup url fields');
ok(P.node({ ct: 'text/html', url: 'javascript:alert(1)' }) === null
  && P.node({ ct: 'text/html', url: 'https://evil.example/content/' + ID }) === null
  && P.node({ ct: 'text/html', url: GW + '/content/notanid' }) === null
  && P.node({ ct: 'image/png', url: 'https://8ie8ieengine.xyz/content/' + ID }) === null,
  'non-gateway / malformed URLs render nothing');

const img = P.node({ ct: 'image/webp', url: GW + '/content/' + ID });
const aud = P.node({ ct: 'audio/ogg', url: GW + '/content/' + ID });
const vid = P.node({ ct: 'video/webm', url: GW + '/content/' + ID });
ok(img.tag === 'img' && aud.tag === 'audio' && aud.controls === true
  && vid.tag === 'video' && vid.controls === true && vid.playsInline === true,
  'image/audio/video native elements with controls');
const txt = P.node({ ct: 'text/plain', url: GW + '/content/' + ID });
await new Promise((r) => setTimeout(r, 10));
ok(txt.tag === 'pre' && txt.textContent === 'hello <b>kat</b>',
  'text fetched into textContent (never innerHTML)');

// --- rune logo metadata: indexer shape + prepared-local shape ---
const runeFile = { name: 'KILLAHTOOLSTEST', spacedName: 'KILLAH•TOOLS•TEST',
  logo: { mode: 'file', inscriptionId: ID, contentType: 'image/png', size: 1234 },
  logoInscriptionId: ID };
ok(P.logoLine(runeFile).includes('logo file')
  && P.logoLine(runeFile).includes('image/png')
  && P.logoLine(runeFile).includes('inscribed on KAT testnet')
  && P.logoNode(runeFile, 'K').tag === 'img',
  'indexer file logo: line + image node');
const runeText = { name: 'KAT', logo: { mode: 'text', logoText: 'KAT!',
  inscriptionId: ID, contentType: 'application/json', size: 40 },
  logoInscriptionId: ID };
ok(P.logoLine(runeText).includes('KAT!')
  && P.logoNode(runeText, 'K').textContent === 'KAT!',
  'indexer text logo: line + text node');
ok(P.logoRows({ name: 'NONE' })[0][1].includes('no logo etched'),
  'no logo -> honest no-logo-etched rows');
P.rememberLogo('MY•RUNE', { mode: 'file', contentType: 'image/png',
  bytes: 99, title: 'logo.png' });
const prepared = P.logoLine({ name: 'MYRUNE', spacedName: 'MY•RUNE' });
ok(prepared.includes('logo.png') && prepared.includes('NOT inscribed'),
  'FORGE-prepared logo remembered, labelled NOT inscribed');

console.log(`reveal-previews-2026-12-22: ${n}/${n} passed`);
