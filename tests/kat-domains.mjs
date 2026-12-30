// .kat domains gateway tests — pure registry (src/kat-domains.js)
// plus BlockIndexer + HTTP routes (tools/testnet-gateway.mjs).
// Run: node tests/kat-domains.mjs
import assert from 'node:assert';
import {
  KAT_DOMAIN_RESERVED, validateKatDomainName,
  normalizeKatDomainLookup, isValidTkatTaprootAddress,
  validateKatDomainRecords, parseKatDomainClaim,
  buildKatDomainRegistry, resolveKatDomain, listKatDomains,
  addressKatDomains,
  KAT_DOMAIN_SITE_CATEGORIES, KAT_DOMAIN_SITE_CATEGORY_IDS,
  KAT_DOMAIN_SITE_CATEGORY_LABELS,
  katDomainSiteCategoryId, katDomainSiteCategoryLabel,
  KAT_DOMAIN_NAMESPACES, KAT_DOMAIN_NAMESPACE_IDS,
} from '../src/kat-domains.js';
import * as gw from '../tools/testnet-gateway.mjs';

// Checksum-valid tkat1p (the markets fee recipient in src/markets.js).
const VALID_TKAT =
  'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
const OWNER = 'tkat1p' + 'q'.repeat(58);
const OWNER2 = 'tkat1p' + 'p'.repeat(58);
const OWNER3 = 'tkat1p' + 'r'.repeat(58);

/* ---- name rules ---- */
/* Label bounds widened 3-32 -> 1-63 on 2026-12-26 (DeWayn
 * namespace spec): 'ab.kat', 'a.kat' and 33-63 char labels are
 * valid now; every previously valid name stays valid. */
for (const ok of ['abc.kat', 'a1b.kat', 'alice-1.kat',
    'a'.repeat(32) + '.kat', '0-0.kat', 'ab.kat', 'a.kat',
    'a'.repeat(63) + '.kat', '1.kat']) {
  const v = validateKatDomainName(ok);
  assert.equal(v.valid, true, ok);
  assert.equal(v.claimable, true, ok);
}
for (const [bad, reason] of [
  ['.kat', 'LABEL_TOO_SHORT'],
  ['a'.repeat(64) + '.kat', 'LABEL_TOO_LONG'],
  ['Alice.kat', 'BAD_CHARACTERS'],
  ['alice.KAT', 'BAD_SUFFIX'],
  ['alice.rtbnxh', 'BAD_SUFFIX'],
  ['alice', 'BAD_SUFFIX'],
  ['a.b.kat', 'BAD_CHARACTERS'],
  ['alice_1.kat', 'BAD_CHARACTERS'],
  ['-alice.kat', 'BAD_HYPHEN'],
  ['alice-.kat', 'BAD_HYPHEN'],
  ['al--ice.kat', 'BAD_HYPHEN'],
  ['', 'NOT_A_NAME'], [null, 'NOT_A_NAME'], [42, 'NOT_A_NAME'],
]) {
  const v = validateKatDomainName(bad);
  assert.equal(v.valid, false, String(bad));
  assert.equal(v.claimable, false, String(bad));
  assert.equal(v.reason, reason, String(bad));
}
for (const label of KAT_DOMAIN_RESERVED) {
  const v = validateKatDomainName(label + '.kat');
  assert.equal(v.valid, true, label);
  assert.equal(v.reserved, true, label);
  assert.equal(v.claimable, false, label);
  assert.equal(parseKatDomainClaim('text/plain', label + '.kat'), null,
    'reserved never claims: ' + label);
}
assert.equal(KAT_DOMAIN_RESERVED.size, 18);
// Lookup normalizes case/space; claim content does not (below).
assert.equal(normalizeKatDomainLookup('  Alice.KAT ').name, 'alice.kat');
console.log('ok name rules + reserved');

/* ---- records validation ---- */
assert.equal(isValidTkatTaprootAddress(VALID_TKAT), true);
assert.equal(isValidTkatTaprootAddress(
  VALID_TKAT.slice(0, -1) + 'q'), false, 'bad checksum');
assert.equal(isValidTkatTaprootAddress(
  'kat1p' + VALID_TKAT.slice(6)), false, 'mainnet hrp');
assert.equal(isValidTkatTaprootAddress(
  'tkat1q' + 'q'.repeat(58)), false, 'segwit v0');
assert.equal(isValidTkatTaprootAddress(OWNER), false,
  'shape-only fake address has no valid checksum');
assert.deepEqual(validateKatDomainRecords({
  kat: VALID_TKAT, url: 'https://example.com/x?y=1', text: 'hello',
  evil: 'drop me',
}), { kat: VALID_TKAT, url: 'https://example.com/x?y=1', text: 'hello' });
for (const url of ['http://example.com', 'javascript:alert(1)',
    '//example.com', 'https://user:pass@example.com',
    'https://exa mple.com', 'not a url']) {
  assert.deepEqual(validateKatDomainRecords({ url }), {},
    'url dropped: ' + url);
}
assert.deepEqual(validateKatDomainRecords({ kat: OWNER }), {});
assert.deepEqual(validateKatDomainRecords({ text: 'a\u0007b' }), {});
assert.deepEqual(validateKatDomainRecords({ text: 'x'.repeat(513) }), {});
assert.deepEqual(validateKatDomainRecords(null), {});
assert.deepEqual(validateKatDomainRecords(['kat']), {});
console.log('ok records validation (tkat1p checksum, https only)');

/* ---- claim parsing ---- */
/* 24 namespaces incl. .exchange (Ivan 2026-12-29): claimable in
 * the KAT testnet registry only — not ICANN, not DNS. */
assert.equal(KAT_DOMAIN_NAMESPACES.length, 24);
assert.ok(KAT_DOMAIN_NAMESPACE_IDS.includes('exchange'));
assert.deepEqual(parseKatDomainClaim('text/plain', 'alice.exchange'),
  { name: 'alice.exchange', label: 'alice', namespace: 'exchange',
    records: {}, format: 'text' });
assert.deepEqual(parseKatDomainClaim('text/plain', 'alice.kat'),
  { name: 'alice.kat', label: 'alice', namespace: 'kat',
    records: {}, format: 'text' });
assert.equal(parseKatDomainClaim(
  'text/plain;charset=utf-8', Buffer.from('alice.kat')).name, 'alice.kat');
for (const [ct, body] of [
  ['text/plain', 'alice.kat\n'], ['text/plain', ' alice.kat'],
  ['text/plain', 'alice.kat extra'], ['text/plain', 'Alice.kat'],
  ['text/plain', 'alice.rtbnxh'], ['text/html', 'alice.kat'],
  ['application/json', 'alice.kat'], [null, 'alice.kat'],
  ['text/plain', ''], ['text/plain', Buffer.from([0xff, 0xfe])],
]) {
  assert.equal(parseKatDomainClaim(ct, body), null,
    `not a claim: ${ct} ${String(body).slice(0, 24)}`);
}
const jsonClaim = (obj) => JSON.stringify(obj);
assert.deepEqual(parseKatDomainClaim('application/json', jsonClaim({
  p: 'kat-domain', op: 'claim', name: 'alice.kat',
  records: { kat: VALID_TKAT, url: 'http://nope.example', text: 'hi' },
})), { name: 'alice.kat', label: 'alice', namespace: 'kat',
  op: 'claim', format: 'json',
  records: { kat: VALID_TKAT, text: 'hi' } },
'bad record field dropped, claim stands');
assert.equal(parseKatDomainClaim('text/plain', jsonClaim({
  p: 'kat-domain', op: 'claim', name: 'alice.kat',
})).format, 'json', 'JSON form accepted under text/plain');
for (const obj of [
  { p: 'other', op: 'claim', name: 'alice.kat' },
  { p: 'kat-domain', op: 'transfer', name: 'alice.kat' },
  { p: 'kat-domain', op: 'claim', name: 'king.kat' },
  { p: 'kat-domain', op: 'claim', name: 'alice.rtbnxh' },
  { p: 'kat-domain', op: 'claim', name: 'alice.kat', v: 1 },
  { p: 'kat-domain', op: 'claim' },
  ['alice.kat'],
]) {
  assert.equal(parseKatDomainClaim('application/json', jsonClaim(obj)),
    null, 'not a claim: ' + jsonClaim(obj));
}
assert.equal(parseKatDomainClaim('application/json', jsonClaim({
  p: 'kat-domain', op: 'claim', name: 'alice.kat',
  records: { text: 'x'.repeat(66000) },
})), null, 'oversized claim body');
console.log('ok claim parsing (text + JSON, .kat only)');
/* ---- single-file website record ---- */
{
  const site = { contentType: 'text/html',
    data: '<!doctype html><h1>hi</h1><script>1</script>' };
  const c = parseKatDomainClaim('application/json', jsonClaim({
    p: 'kat-domain', op: 'claim', name: 'site.kat',
    records: { kat: VALID_TKAT, site } }));
  assert.deepEqual(c.records.site, { ...site, version: 1 }, 'site record kept');
  for (const badSite of [
    { contentType: 'text/javascript', data: 'x' },
    { contentType: 'text/html', data: '' },
    { contentType: 'text/html', data: 'x', extra: 1 },
    { contentType: 'image/svg+xml', data: 'x'.repeat(65001) },
    'https://example.com', null]) {
    const bc = parseKatDomainClaim('application/json', jsonClaim({
      p: 'kat-domain', op: 'claim', name: 'site.kat',
      records: { site: badSite } }));
    // Oversized site pushes whole payload past 65,000 cap: no claim.
    if (badSite && badSite.data && badSite.data.length > 65000)
      assert.equal(bc, null, 'oversized payload is not a claim');
    else assert.equal(bc.records.site, undefined,
      'bad site dropped, claim stands: ' + JSON.stringify(badSite)?.slice(0, 40));
  }
  const reg = buildKatDomainRegistry([{
    id: 'a'.repeat(64) + 'i0', number: 7, inscriptionNumber: 7,
    height: 107, contentType: 'application/json',
    content: Buffer.from(jsonClaim({ p: 'kat-domain', op: 'claim',
      name: 'site.kat', records: { site } })),
    owner: OWNER, creator: OWNER, burned: false,
    lostToFee: false, unbound: false }]);
  const full = resolveKatDomain(reg, 'site.kat', { withSiteData: true });
  assert.deepEqual(full.records.site, { ...site, version: 1 }, 'resolve carries site data');
  const listed = listKatDomains(reg).domains[0];
  assert.equal(listed.records.site.hasSite, true);
  assert.equal(listed.records.site.data, undefined,
    'list view summarizes site, no data dump');
  assert.equal(listed.records.site.bytes,
    Buffer.byteLength(site.data));
}
console.log('ok single-file website record (html/svg, cap, summary)');
/* ---- site versions: owner update supersedes, history kept ---- */
{
  const mk = (number, obj, creator) => ({
    id: String(number).padStart(64, 'f') + 'i0', number,
    inscriptionNumber: number, height: 100 + number,
    contentType: 'application/json',
    content: Buffer.from(jsonClaim(obj)),
    owner: OWNER, creator, burned: false, lostToFee: false,
    unbound: false });
  const reg = buildKatDomainRegistry([
    mk(20, { p: 'kat-domain', op: 'claim', name: 'ver.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>v1</h1>', version: 1 } } }, OWNER),
    mk(21, { p: 'kat-domain', op: 'site', name: 'ver.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>v2</h1>', version: 2 } } }, OWNER),
    mk(22, { p: 'kat-domain', op: 'site', name: 'ver.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>evil v3</h1>', version: 3 } } }, OWNER3),
    mk(23, { p: 'kat-domain', op: 'site', name: 'ghost.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>x</h1>', version: 1 } } }, OWNER),
  ]);
  const view = resolveKatDomain(reg, 'ver.kat', { withSiteData: true });
  assert.equal(view.records.site.version, 2, 'latest authorized wins');
  assert.equal(view.records.site.data, '<h1>v2</h1>');
  assert.deepEqual(view.siteHistory.map((h) => h.version), [1, 2],
    'history keeps old, unauthorized v3 excluded');
  assert.equal(resolveKatDomain(reg, 'ghost.kat').available, true,
    'site update alone never claims');
  const listed = listKatDomains(reg).domains
    .find((d) => d.name === 'ver.kat');
  assert.equal(listed.records.site.version, 2);
  assert.equal(listed.records.site.data, undefined);
  assert.equal(listed.siteHistory.length, 2);
}
console.log('ok site versions (owner-authorized latest + history)');
/* ---- site categories (2026-12-26, DeWayn) ---- */
{
  // The approved set, exactly: ids + display labels.
  assert.deepEqual(KAT_DOMAIN_SITE_CATEGORIES, [
    { id: 'interactive', label: 'Interactive' },
    { id: 'music', label: 'Music' },
    { id: 'business', label: 'Business' },
    { id: 'creator', label: 'Creator / Portfolio' },
    { id: 'tools', label: 'Tools' },
    { id: 'community', label: 'Community' },
    { id: 'personal', label: 'Personal' },
    { id: 'other', label: 'Other' },
  ]);
  assert.equal(KAT_DOMAIN_SITE_CATEGORY_LABELS.creator,
    'Creator / Portfolio');
  const html = '<!doctype html><h1>cat</h1>';
  // Every valid id survives parse on both claim and site ops.
  for (const id of KAT_DOMAIN_SITE_CATEGORY_IDS) {
    for (const op of ['claim', 'site']) {
      const c = parseKatDomainClaim('application/json', jsonClaim({
        p: 'kat-domain', op, name: 'cat.kat',
        records: { site: { contentType: 'text/html', data: html,
          version: 1, cat: id } } }));
      assert.equal(c.records.site.cat, id, op + ' keeps cat ' + id);
    }
  }
  // Invalid cat values reject ONLY the cat field: the site
  // stands, cat is absent, and the display is Uncategorized —
  // never silently 'other'.
  for (const bad of ['games', 'Music', 'MUSIC', '', 'uncategorized',
      42, null, true, ['music'], { id: 'music' }]) {
    const c = parseKatDomainClaim('application/json', jsonClaim({
      p: 'kat-domain', op: 'claim', name: 'cat.kat',
      records: { site: { contentType: 'text/html', data: html,
        version: 1, cat: bad } } }));
    assert.ok(c && c.records.site, 'site stands for cat=' +
      JSON.stringify(bad));
    assert.equal('cat' in c.records.site, false,
      'invalid cat dropped: ' + JSON.stringify(bad));
    assert.equal(katDomainSiteCategoryId(c.records.site), null);
    assert.equal(katDomainSiteCategoryLabel(c.records.site),
      'Uncategorized');
  }
  // An unknown extra key beside a valid cat still drops the
  // whole site (existing fail-closed shape rule, unchanged).
  const extra = parseKatDomainClaim('application/json', jsonClaim({
    p: 'kat-domain', op: 'claim', name: 'cat.kat',
    records: { site: { contentType: 'text/html', data: html,
      cat: 'music', nope: 1 } } }));
  assert.equal(extra.records.site, undefined,
    'unknown site key still drops the site');
  // Views: full resolve carries cat; list summary carries
  // cat + display category; legacy (no cat) is Uncategorized.
  const mk = (number, obj, creator) => ({
    id: String(number).padStart(64, 'e') + 'i0', number,
    inscriptionNumber: number, height: 100 + number,
    contentType: 'application/json',
    content: Buffer.from(jsonClaim(obj)),
    owner: OWNER, creator, burned: false, lostToFee: false,
    unbound: false });
  const reg = buildKatDomainRegistry([
    mk(30, { p: 'kat-domain', op: 'claim', name: 'tunes.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>v1</h1>', version: 1, cat: 'music' } } }, OWNER),
    mk(31, { p: 'kat-domain', op: 'site', name: 'tunes.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>v2</h1>', version: 2, cat: 'interactive' } } },
      OWNER),
    mk(32, { p: 'kat-domain', op: 'claim', name: 'legacy.kat',
      records: { site: { contentType: 'text/html',
        data: '<h1>old</h1>', version: 1 } } }, OWNER),
  ]);
  const full = resolveKatDomain(reg, 'tunes.kat',
    { withSiteData: true });
  assert.equal(full.records.site.cat, 'interactive',
    're-picked category on v2 wins with the latest version');
  assert.deepEqual(full.siteHistory.map((h) => h.cat),
    ['music', 'interactive'], 'history keeps each version cat');
  assert.deepEqual(full.siteHistory.map((h) => h.category),
    ['Music', 'Interactive']);
  const listed = listKatDomains(reg).domains
    .find((d) => d.name === 'tunes.kat');
  assert.equal(listed.records.site.cat, 'interactive');
  assert.equal(listed.records.site.category, 'Interactive');
  const legacy = listKatDomains(reg).domains
    .find((d) => d.name === 'legacy.kat');
  assert.equal(legacy.records.site.cat, null);
  assert.equal(legacy.records.site.category, 'Uncategorized',
    'legacy site without cat displays Uncategorized');
  const legacyFull = resolveKatDomain(reg, 'legacy.kat',
    { withSiteData: true });
  assert.equal('cat' in legacyFull.records.site, false,
    'legacy full site has no cat key at all');
  assert.equal(katDomainSiteCategoryLabel(null), 'Uncategorized');
  assert.equal(katDomainSiteCategoryLabel({}), 'Uncategorized');
}
console.log('ok site categories (closed set, field-level reject, '
  + 'Uncategorized display, re-pick)');



/* ---- registry: first wins, duplicates, fail-closed states ---- */
const fake = (number, body, extra = {}) => ({
  id: String(number).padStart(64, '0') + 'i0', number,
  inscriptionNumber: number, height: 100 + number,
  contentType: 'text/plain', content: Buffer.from(body),
  owner: OWNER, creator: OWNER, burned: false, lostToFee: false,
  unbound: false, ...extra,
});
{
  const canonical = fake(5, jsonClaim({
    p: 'kat-domain', op: 'claim', name: 'alice.kat',
    records: { kat: VALID_TKAT },
  }), { contentType: 'application/json' });
  const duplicate = fake(9, 'alice.kat', { owner: OWNER3 });
  // Input order reversed: lowest number still wins.
  const reg = buildKatDomainRegistry([duplicate, canonical]);
  let view = resolveKatDomain(reg, 'ALICE.kat',
    { indexerHeight: 200, withDuplicates: true });
  assert.equal(view.available, false);
  assert.equal(view.status, 'claimed');
  assert.equal(view.owner, OWNER);
  assert.equal(view.inscriptionId, canonical.id);
  assert.equal(view.number, 5);
  assert.equal(view.height, 105);
  assert.equal(view.confirmations, 96);
  assert.deepEqual(view.records, { kat: VALID_TKAT });
  assert.equal(view.duplicateCount, 1);
  assert.deepEqual(view.duplicates, [{
    inscriptionId: duplicate.id, number: 9, inscriptionNumber: 9,
    height: 109, owner: OWNER3, canonical: false,
    burned: false, lostToFee: false, unbound: false,
  }]);
  assert.deepEqual(addressKatDomains(reg, OWNER).domains
    .map((d) => d.name), ['alice.kat']);
  assert.equal(addressKatDomains(reg, OWNER3).domainCount, 0,
    'duplicate holder owns no domain');

  // Transfer moves the domain; records stay as inscribed.
  canonical.owner = OWNER2;
  view = resolveKatDomain(reg, 'alice.kat', { withDuplicates: true });
  assert.equal(view.owner, OWNER2);
  assert.deepEqual(view.records, { kat: VALID_TKAT });
  assert.equal(addressKatDomains(reg, OWNER).domainCount, 0);
  assert.equal(addressKatDomains(reg, OWNER2).domainCount, 1);

  // Burned canonical: unavailable forever, no owner, no records,
  // duplicate does not take over.
  canonical.owner = null; canonical.burned = true;
  view = resolveKatDomain(reg, 'alice.kat', { withDuplicates: true });
  assert.equal(view.available, false);
  assert.equal(view.status, 'burned');
  assert.equal(view.owner, null);
  assert.deepEqual(view.records, {});
  assert.equal(view.duplicateCount, 1);
  assert.equal(addressKatDomains(reg, OWNER3).domainCount, 0);
  assert.equal(listKatDomains(reg).domainCount, 1,
    'burned canonical still listed as claimed, not available');
}
for (const [extra, status] of [
  [{ unbound: true, owner: null }, 'unbound'],
  [{ lostToFee: true, owner: null }, 'lost-to-fee'],
]) {
  const reg = buildKatDomainRegistry([
    fake(0, 'bob.kat', extra), fake(1, 'bob.kat', { owner: OWNER2 }),
  ]);
  const view = resolveKatDomain(reg, 'bob.kat',
    { withDuplicates: true });
  assert.equal(view.status, status);
  assert.equal(view.available, false);
  assert.equal(view.owner, null);
  assert.deepEqual(view.records, {});
  assert.equal(view.duplicateCount, 1);
}
// Invalid/reserved earlier inscriptions do not block a later claim.
{
  const reg = buildKatDomainRegistry([
    fake(0, 'Upper.kat'), fake(1, 'upper.kat'),
    fake(2, 'king.kat'), fake(3, 'plain text, not a domain'),
    fake(4, 'gone.kat', { content: null, contentOversized: true }),
    fake(5, 'delegated.kat', { delegate: '0'.repeat(64) + 'i0' }),
  ]);
  assert.equal(resolveKatDomain(reg, 'upper.kat').owner, OWNER);
  assert.equal(resolveKatDomain(reg, 'king.kat').status, 'reserved');
  assert.equal(resolveKatDomain(reg, 'gone.kat').available, true,
    'not-stored content claims nothing');
  assert.equal(resolveKatDomain(reg, 'delegated.kat').available, true,
    'delegate inscription carries no claim');
  assert.equal(resolveKatDomain(reg, '-ab.kat'), null,
    'syntactically invalid resolves to null (gateway 400)');
  assert.equal(resolveKatDomain(reg, 'ab.kat').available, true,
    'ab.kat is a valid available name under the 1-63 label rule');
  const avail = resolveKatDomain(reg, 'free-name.kat',
    { withDuplicates: true });
  assert.equal(avail.available, true);
  assert.equal(avail.owner, null);
  assert.deepEqual(avail.duplicates, []);
}
// List cap + duplicate cap.
{
  const many = [];
  for (let i = 0; i < 105; i++) many.push(fake(i, `name-${i}.kat`));
  const reg = buildKatDomainRegistry(many);
  const list = listKatDomains(reg);
  assert.equal(list.domainCount, 105);
  assert.equal(list.domains.length, 100);
  assert.equal(list.domainsTruncated, true);
  assert.equal(list.domains[0].name, 'name-104.kat', 'latest first');
  assert.equal(listKatDomains(reg, 2).domains.length, 2);
  const dupReg = buildKatDomainRegistry(
    Array.from({ length: 102 }, (_, i) => fake(i, 'dup.kat')));
  const view = resolveKatDomain(dupReg, 'dup.kat',
    { withDuplicates: true });
  assert.equal(view.duplicateCount, 101);
  assert.equal(view.duplicates.length, 100);
  assert.equal(view.duplicatesTruncated, true);
}
console.log('ok registry first-wins / burned / unbound / caps');

/* ---- indexer + HTTP integration (real envelopes/blocks) ---- */
const push = (data) => {
  const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (b.length === 0) return Buffer.from([0]);
  if (b.length < 76) return Buffer.concat([Buffer.from([b.length]), b]);
  const h = Buffer.alloc(2); h[0] = 0x4c; h[1] = b.length;
  return Buffer.concat([h, b]);
};
function envelope(contentType, content) {
  const parts = [push(Buffer.alloc(32, 7)), Buffer.from([0xac, 0x00, 0x63]),
    push('ord'), push(Buffer.from([1])), push(contentType),
    Buffer.from([0x00])];
  for (let i = 0; i < content.length; i += 520) {
    parts.push(push(content.subarray(i, i + 520)));
  }
  parts.push(Buffer.from([0x68]));
  return Buffer.concat(parts).toString('hex');
}
const txid = (c) => c.repeat(64);
const out = (sat, address) => ({
  value: sat / 1e8,
  scriptPubKey: { address, type: 'witness_v1_taproot' },
});
const COMMIT = 'tkat1p' + 'z'.repeat(58);
const idx = new gw.BlockIndexer(async () => { throw new Error('no rpc'); });
idx.applyBlock({ height: 0, hash: txid('0'), previousblockhash: null,
  time: 1, tx: [{ txid: txid('c'), vin: [{ coinbase: '00' }],
    vout: Array.from({ length: 8 }, () => out(20000, COMMIT)) }] });
const reveal = (vinVout, txChar, ct, body, owner) => ({
  txid: txid(txChar),
  vin: [{ txid: txid('c'), vout: vinVout,
    txinwitness: ['aa'.repeat(64), envelope(ct, Buffer.from(body)),
      'c0' + '11'.repeat(32)] }],
  vout: [out(330, owner), out(19000, owner)],
});
idx.applyBlock({ height: 1, hash: txid('8'), previousblockhash: txid('0'),
  time: 2, tx: [
    reveal(0, 'a', 'application/json', jsonClaim({
      p: 'kat-domain', op: 'claim', name: 'alice.kat',
      records: { kat: VALID_TKAT, url: 'https://example.com' },
    }), OWNER),
    reveal(1, 'b', 'text/plain', 'alice.kat', OWNER3),
    reveal(2, 'd', 'text/plain', 'builder.kat', OWNER),
    reveal(3, 'e', 'text/plain', 'king.kat', OWNER),
    reveal(4, 'f', 'text/plain', 'Upper.kat', OWNER),
    reveal(5, '1', 'text/plain', 'upper.kat', OWNER),
  ] });
// Transfer the canonical alice inscription OWNER -> OWNER2.
idx.applyBlock({ height: 2, hash: txid('9'), previousblockhash: txid('8'),
  time: 3, tx: [{ txid: txid('2'),
    vin: [{ txid: txid('a'), vout: 0 }], vout: [out(330, OWNER2)] }] });

assert.equal(idx.resolveKatDomain('alice.kat').owner, OWNER2,
  'domain follows inscription transfer');
assert.equal(idx.resolveKatDomain('alice.kat').duplicateCount, 1);
assert.deepEqual(idx.listKatDomains().domains.map((d) => d.name),
  ['upper.kat', 'builder.kat', 'alice.kat'],
  'canonical only, latest first; reserved/invalid excluded');
assert.deepEqual(idx.addressKatDomains(OWNER).domains.map((d) => d.name),
  ['builder.kat', 'upper.kat']);
assert.deepEqual(idx.addressKatDomains(OWNER2).domains.map((d) => d.name),
  ['alice.kat']);
assert.equal(idx.addressKatDomains(OWNER3).domainCount, 0);

idx.state = 'synced'; idx.chain = 'test';
const rpc = async (method, params = []) => {
  if (method === 'getblockchaininfo') {
    return { chain: 'test', blocks: idx.height, headers: idx.height,
      bestblockhash: idx.bestHash, initialblockdownload: false };
  }
  if (method === 'getblockhash') return idx.hashByHeight.get(params[0]);
  if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
  if (method === 'getnetworkinfo') return { connections: 0 };
  throw new Error('unexpected rpc ' + method);
};
idx.rpc = rpc;
const cfg = {
  port: 0, rpcUrl: 'http://127.0.0.1:19332', cookieFile: null,
  rpcUser: null, rpcPass: null,
  origins: gw.parseOrigins(undefined, false), rateLimit: 1000,
  trustCfIp: false, publicTunnel: false,
  faucetUrl: 'http://127.0.0.1:18781', faucetEnabled: false,
  faucetClaimRate: 5, pollMs: 60000, maxBlocks: 20000,
  broadcastRate: 10, broadcastMaxBytes: 200000, broadcastEnabled: false,
  marketsStorePath: 'off',
};
const server = gw.createGateway(cfg, { rpc, indexer: idx });
const addr = await server.start();
const base = `http://127.0.0.1:${addr.port}`;
try {
  let r = await fetch(base + '/domain/alice.kat');
  assert.equal(r.status, 200);
  let j = await r.json();
  assert.equal(j.available, false);
  assert.equal(j.owner, OWNER2);
  assert.equal(j.inscriptionId, txid('a') + 'i0');
  assert.equal(j.number, 0);
  assert.equal(j.height, 1);
  assert.deepEqual(j.records,
    { kat: VALID_TKAT, url: 'https://example.com' });
  assert.equal(j.duplicates.length, 1);
  assert.equal(j.duplicates[0].owner, OWNER3);
  assert.equal(j.duplicates[0].canonical, false);

  j = await (await fetch(base + '/domain/ALICE.KAT')).json();
  assert.equal(j.name, 'alice.kat', 'lookup case-insensitive');
  j = await (await fetch(base + '/domain/free-name.kat')).json();
  assert.equal(j.available, true);
  assert.equal(j.owner, null);
  j = await (await fetch(base + '/domain/king.kat')).json();
  assert.equal(j.available, false);
  assert.equal(j.reserved, true);
  assert.equal(j.status, 'reserved');
  r = await fetch(base + '/domain/.kat');
  assert.equal(r.status, 400);
  j = await r.json();
  assert.equal(j.error, 'BAD_DOMAIN_NAME');
  assert.equal(j.reason, 'LABEL_TOO_SHORT');
  r = await fetch(base + '/domain/alice.rtbnxh');
  assert.equal(r.status, 400);
  assert.equal((await r.json()).reason, 'BAD_SUFFIX');

  j = await (await fetch(base + '/domains')).json();
  assert.equal(j.domainCount, 3);
  assert.deepEqual(j.domains.map((d) => d.name),
    ['upper.kat', 'builder.kat', 'alice.kat']);
  assert.equal(j.domainsTruncated, false);
  j = await (await fetch(base + '/domains?limit=2')).json();
  assert.equal(j.domains.length, 2);
  assert.equal(j.domainsTruncated, true);

  j = await (await fetch(base + `/address/${OWNER2}/domains`)).json();
  assert.equal(j.address, OWNER2);
  assert.deepEqual(j.domains.map((d) => d.name), ['alice.kat']);
  r = await fetch(base + '/address/nope!/domains');
  assert.equal(r.status, 400);

  j = await (await fetch(base + '/search/alice.kat')).json();
  assert.equal(j.kind, 'domain');
  assert.equal(j.domain.owner, OWNER2);
  j = await (await fetch(base + '/search/king.kat')).json();
  assert.equal(j.kind, 'domain');
  assert.equal(j.domain.reserved, true);
  r = await fetch(base + '/search/-ab.kat');
  assert.equal(r.status, 400);

  r = await fetch(base + '/domains',
    { headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 403, 'unlisted origin refused');
  console.log('ok HTTP /domains /domain /address/:a/domains /search');
} finally {
  await server.stop();
}

/* ---- data routes refuse while indexer is not synced ---- */
{
  const cold = new gw.BlockIndexer(
    async () => { throw new Error('no rpc'); });
  const coldRpc = async () => { throw new Error('no rpc'); };
  const coldServer = gw.createGateway({ ...cfg, port: 0 },
    { rpc: coldRpc, indexer: cold });
  const coldAddr = await coldServer.start();
  const coldBase = `http://127.0.0.1:${coldAddr.port}`;
  try {
    for (const path of ['/domains', '/domain/alice.kat',
        `/address/${OWNER}/domains`, '/search/alice.kat']) {
      const r = await fetch(coldBase + path);
      assert.equal(r.status, 502, path + ' while not synced');
      assert.equal((await r.json()).error, 'INDEXER_NOT_SYNCED');
    }
  } finally {
    await coldServer.stop();
  }
  console.log('ok domain routes 502 until indexer synced');
}
console.log('PASS kat-domains');
