// KAT name namespaces: registry is name + namespace — kat,
// kom, rom, 8ie (KAT-2026-063, 2026-12-29, Ivan; KAT testnet
// registry only, NOT ICANN/DNS), company, nexthustle (brand
// .NextHustle), katordinals, enterprise (2026-12-26).
// First-claim-wins PER namespace; .kat backward compatibility
// is regression-locked.
// Run: node tests/kat-namespaces.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  KAT_DOMAIN_NAMESPACES, KAT_DOMAIN_NAMESPACE_IDS,
  katDomainNamespaceOf, validateKatDomainName,
  normalizeKatDomainLookup, parseKatDomainClaim,
  parseKatBrowserAddress, KAT_TRADITIONAL_ALLOWED_HOST,
  buildKatDomainRegistry, resolveKatDomain, listKatDomains,
} from '../src/kat-domains.js';

const OWNER = 'tkat1p' + 'q'.repeat(58);
const OWNER2 = 'tkat1p' + 'p'.repeat(58);
let n = 0;
const mk = (name, owner, ct, content) => ({
  id: 'ns' + (++n) + 'i0', number: n, inscriptionNumber: n,
  height: 100 + n, contentType: ct || 'text/plain',
  content: content !== undefined ? content : name,
  owner, creator: owner, burned: false, lostToFee: false,
  unbound: false,
});

/* ---- namespace table + suffix parsing ---- */
assert.deepEqual(KAT_DOMAIN_NAMESPACE_IDS,
  ['kat', 'kom', 'rom', '8ie', 'company', 'nexthustle',
    'katordinals', 'enterprise', 'hiphop', 'rap', 'rnb', 'music',
    'video', 'movie', 'sexy', 'kati', 'katinet', 'katinternet',
    'audio', 'cooperation', 'katordi', 'k', 'r']);
assert.equal(KAT_DOMAIN_NAMESPACES.find((x) => x.id === 'rnb')
  .display, '.rnb (R&B)');
assert.equal(katDomainNamespaceOf('alice.r&b'), null,
  '.r&b invalid: & is not a label character, never mapped to .rnb');
assert.equal(validateKatDomainName('alice.r&b').valid, false);
assert.equal(KAT_DOMAIN_NAMESPACES.find((x) => x.id === 'nexthustle')
  .display, '.NextHustle');
assert.equal(katDomainNamespaceOf('killah.kat'), 'kat');
assert.equal(katDomainNamespaceOf('killah.kom'), 'kom');
assert.equal(katDomainNamespaceOf('killah.rom'), 'rom');
assert.equal(katDomainNamespaceOf('killah.8ie'), '8ie');
assert.equal(katDomainNamespaceOf('killah.com'), null,
  '.com is not a KAT namespace — no ICANN/DNS claim');
assert.equal(katDomainNamespaceOf('killah.company'), 'company');
assert.equal(katDomainNamespaceOf('killah.nexthustle'), 'nexthustle');
assert.equal(katDomainNamespaceOf('killah.katordinals'), 'katordinals');
assert.equal(katDomainNamespaceOf('killah.enterprise'), 'enterprise');
assert.equal(katDomainNamespaceOf('killah.xyz'), null);
assert.equal(katDomainNamespaceOf('killah'), null);
assert.equal(katDomainNamespaceOf('killah.KAT'), null,
  'stored form is lowercase only');
console.log('ok namespace table + suffix parsing');

/* ---- validation per namespace ---- */
for (const ns of KAT_DOMAIN_NAMESPACE_IDS) {
  const v = validateKatDomainName('aim-verify.' + ns);
  assert.equal(v.valid, true, ns);
  assert.equal(v.claimable, true, ns);
  assert.equal(v.namespace, ns, ns);
  assert.equal(v.label, 'aim-verify', ns);
}
assert.equal(validateKatDomainName('killah.xyz').reason, 'BAD_SUFFIX');
assert.equal(validateKatDomainName('killah.rtbnxh').reason, 'BAD_SUFFIX',
  'wrong-namespace confusion rejected, not silently mapped to .kat');
assert.equal(validateKatDomainName('a.b.kat').reason, 'BAD_CHARACTERS');
assert.equal(validateKatDomainName('-bad.company').reason, 'BAD_HYPHEN');
assert.equal(validateKatDomainName('bad-.company').reason, 'BAD_HYPHEN');
assert.equal(validateKatDomainName('a'.repeat(64) + '.company').reason,
  'LABEL_TOO_LONG');
assert.equal(validateKatDomainName('a'.repeat(63) + '.company').valid,
  true);
assert.equal(validateKatDomainName('1.kat').claimable, true,
  'existing 1-char labels (1.kat-4.kat) stay claimable');
assert.equal(validateKatDomainName('king.company').reserved, true,
  'reserved labels are reserved in every namespace');
assert.equal(normalizeKatDomainLookup('KILLAH.NextHustle').name,
  'killah.nexthustle', 'brand-case lookup normalizes to lowercase');
assert.equal(normalizeKatDomainLookup(' Killah.COMPANY ').namespace,
  'company');
console.log('ok validation + lookup normalization per namespace');

/* ---- claim parsing per namespace ---- */
for (const ns of KAT_DOMAIN_NAMESPACE_IDS) {
  const c = parseKatDomainClaim('text/plain', 'aim-verify.' + ns);
  assert.equal(c.name, 'aim-verify.' + ns, ns);
  assert.equal(c.namespace, ns, ns);
  const j = parseKatDomainClaim('application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'aim-verify.' + ns }));
  assert.equal(j.namespace, ns, 'json ' + ns);
}
assert.equal(parseKatDomainClaim('text/plain', 'Aim-Verify.company'),
  null, 'uppercase claim is invalid, not normalized');
assert.equal(parseKatDomainClaim('text/plain', 'aim-verify.xyz'), null);
assert.equal(parseKatDomainClaim('text/plain', 'aim-verify.rtbnxh'),
  null, 'cross-namespace suffix never parses as a claim');
console.log('ok claim parsing per namespace (text + JSON)');

/* ---- per-namespace first-wins independence ---- */
const reg = buildKatDomainRegistry([
  mk('killah.kat', OWNER),
  mk('killah.company', OWNER2),
  mk('killah.company', OWNER), // duplicate in company: never takes over
  mk('killah.nexthustle', OWNER),
  mk('aim-verify.company', OWNER2),
]);
assert.equal(reg.size, 4, 'same label in 2 namespaces = 2 assets');
const kKat = resolveKatDomain(reg, 'killah.kat');
const kCo = resolveKatDomain(reg, 'killah.company');
assert.equal(kKat.owner, OWNER);
assert.equal(kKat.namespace, 'kat');
assert.equal(kCo.owner, OWNER2, 'company first claim wins independently');
assert.equal(kCo.namespace, 'company');
assert.equal(kCo.duplicateCount, 1);
assert.equal(resolveKatDomain(reg, 'KILLAH.Company').owner, OWNER2,
  'case-insensitive lookup resolves the company asset, not the .kat one');
assert.equal(resolveKatDomain(reg, 'killah.enterprise').available, true,
  'unclaimed namespace stays available even when .kat/.company are taken');
assert.equal(resolveKatDomain(reg, 'killah.enterprise').namespace,
  'enterprise');
console.log('ok first-claim-wins is per namespace');

/* ---- indexer list filter ---- */
const all = listKatDomains(reg, 100);
assert.equal(all.domainCount, 4);
const coOnly = listKatDomains(reg, 100, { namespace: 'company' });
assert.equal(coOnly.domainCount, 2);
assert.ok(coOnly.domains.every((d) => d.namespace === 'company'));
const katOnly = listKatDomains(reg, 100, { namespace: 'kat' });
assert.equal(katOnly.domainCount, 1);
assert.equal(katOnly.domains[0].name, 'killah.kat');
assert.equal(listKatDomains(reg, 100, { namespace: 'xyz' }).domainCount,
  0, 'unknown namespace filter returns nothing, never everything');
console.log('ok indexer namespace filter');

/* ---- .kat backward compatibility ---- */
const legacy = buildKatDomainRegistry([
  mk('killah.kat', OWNER, 'application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'killah.kat',
    records: { site: { contentType: 'text/html',
      data: '<h1>killah</h1>', version: 1 } } })),
  mk('nexthustle.kat', OWNER),
  mk('1.kat', OWNER2),
]);
const kv = resolveKatDomain(legacy, 'killah.kat', { withSiteData: true });
assert.equal(kv.namespace, 'kat');
assert.equal(kv.owner, OWNER);
assert.equal(kv.records.site.data, '<h1>killah</h1>',
  'legacy .kat site claim resolves identically');
assert.equal(resolveKatDomain(legacy, '1.kat').owner, OWNER2,
  'existing 1-char .kat claims still resolve');
assert.equal(listKatDomains(legacy, 100).domainCount, 3);
console.log('ok .kat backward compatibility (legacy claims + sites)');

/* ---- KATINET address-bar alignment (Ivan 2026-12-29) ---- */
assert.equal(KAT_TRADITIONAL_ALLOWED_HOST, '8ie8ieengine.xyz');
for (const ns of KAT_DOMAIN_NAMESPACE_IDS) {
  const a = parseKatBrowserAddress('alice.' + ns);
  assert.equal(a.kind, 'name', ns);
  assert.equal(a.namespace, ns, ns);
}
assert.equal(parseKatBrowserAddress('www.killah.kat').name, 'killah.kat');
assert.equal(parseKatBrowserAddress('kati://killah.hiphop').kind, 'name');
assert.equal(parseKatBrowserAddress('8ie8ieengine.xyz').kind,
  'traditional');
assert.equal(parseKatBrowserAddress('https://www.8ie8ieengine.xyz/x?y=1')
  .url, 'https://8ie8ieengine.xyz/x?y=1');
for (const bad of ['google.com', 'https://example.com/', 'katinet.xyz',
  'rtbnxh.github.io', 'gateway.8ie8ieengine.xyz',
  'evil8ie8ieengine.xyz', '8ie8ieengine.xyz.evil.com', 'localhost',
  '127.0.0.1', 'user@8ie8ieengine.xyz', '8ie8ieengine.xyz:8443',
  'javascript://alert(1)', 'data:text/html,hi', 'alice.r&b',
  '-bad.kat', 'a--b.kat', 'a.b.kat']) {
  assert.equal(parseKatBrowserAddress(bad).kind, 'blocked', bad);
}
assert.equal(parseKatBrowserAddress('hello world').kind, 'search');
assert.equal(parseKatBrowserAddress('killah').kind, 'search');
assert.equal(parseKatBrowserAddress('').kind, 'home');
console.log('ok KATINET address-bar alignment (only 8ie8ieengine.xyz)');

/* ---- portal UI carries namespaces ---- */
const idx = readFileSync(new URL('../website/index.html',
  import.meta.url), 'utf8');
for (const s of ['data-kd-ns="kom"', 'data-kd-ns="rom"',
    'data-kd-ns="8ie"', 'data-kd-ns="company"',
    'data-kd-ns="nexthustle"', 'data-kd-ns="katordinals"',
    'data-kd-ns="enterprise"', 'data-kd-ns="hiphop"',
    'data-kd-ns="rnb"', 'data-kd-ns="katinet"', 'data-kd-ns="k"',
    'data-kd-ns="r"', 'value="kom"', 'value="8ie"',
    'value="hiphop"', 'value="rnb"', 'value="katinternet"',
    'id="kd-idx-ns"', 'data-fgx-ns', 'setNamespace',
    'not a KAT testnet-registry namespace',
    'KAT testnet registry only — not ICANN, not DNS',
    'All namespaces']) {
  assert.ok(idx.includes(s), 'built portal missing: ' + s);
}
console.log('ok portal namespace selector / filter / FORGE pills');

/* ---- KAT-2026-063: claim each new TLD, overwrite, resolve ---- */
const reg063 = buildKatDomainRegistry([
  mk('alice.kat', OWNER, 'application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'alice.kat', records: {} })),
  mk('alice.kom', OWNER2, 'application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'alice.kom', records: {} })),
  mk('alice.rom', OWNER, 'application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'alice.rom', records: {} })),
  mk('alice.8ie', OWNER2, 'application/json', JSON.stringify({
    p: 'kat-domain', op: 'claim', name: 'alice.8ie', records: {} })),
  mk('alice.kom', OWNER), // non-owner duplicate: never takes over
  mk('mallory.xyz', OWNER), // invalid TLD: not a claim
  mk('Mallory.kom', OWNER), // uppercase claim: invalid, not normalized
  mk('аlice.kat', OWNER), // Cyrillic-а homoglyph spoof: not a claim
  mk('a--b.rom', OWNER), // consecutive hyphen: not a claim
]);
assert.equal(reg063.size, 4, 'only the four valid TLD claims register');
assert.equal(resolveKatDomain(reg063, 'alice.kat').owner, OWNER);
assert.equal(resolveKatDomain(reg063, 'alice.kom').owner, OWNER2,
  'first .kom claim wins; overwrite duplicate rejected');
assert.equal(resolveKatDomain(reg063, 'alice.kom').duplicateCount, 1);
assert.equal(resolveKatDomain(reg063, 'ALICE.ROM').owner, OWNER,
  'lookup folds case to the exact lowercase claim');
assert.equal(resolveKatDomain(reg063, 'alice.8ie').tld, '8ie');
assert.equal(resolveKatDomain(reg063, 'alice.8ie').dns, false);
assert.equal(resolveKatDomain(reg063, 'alice.8ie').icann, false);
assert.equal(resolveKatDomain(reg063, 'alice.8ie').registry,
  'kat-testnet-registry');
assert.equal(resolveKatDomain(reg063, 'nope.kom').available, true);
assert.equal(resolveKatDomain(reg063, 'alice.xyz'), null,
  'invalid TLD lookup refused');
assert.equal(listKatDomains(reg063, 100, { namespace: 'kom' })
  .domainCount, 1);
assert.equal(listKatDomains(reg063, 100, { namespace: '8ie' })
  .domains[0].name, 'alice.8ie');
console.log('ok KAT-2026-063 .kom/.rom/.8ie claim/overwrite/resolve');

console.log('PASS kat-namespaces');

