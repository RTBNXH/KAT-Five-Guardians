/* Domain NAME CLAIM tier pricing tests (locked 2027-01-01 by
 * DeWayn): one-time claim service fee by label length —
 * 1-2 chars 10,000 KAT, 3 chars 5,000 KAT, 4 chars 1,000 KAT,
 * 5+ chars 250 KAT, no renewal. The tier REPLACES the per-byte
 * inscribe size fee on kat-domain claims; reserved names are
 * refused at any price; website publishing is unchanged.
 * Canonical table: KAT_DOMAIN_CLAIM_FEE_TIERS_SAT in
 * src/kat-domains.js; every mirror (src/forge-fees.js,
 * src/web-wallet.js) must agree with it exactly.
 * Run: node tests/domain-claim-fees.mjs */
import assert from 'node:assert';
import {
  KAT_DOMAIN_CLAIM_FEE_TIERS_SAT, katDomainClaimFeeSatForLength,
  katDomainClaimFeeSat,
} from '../src/kat-domains.js';
import {
  FORGE_DOMAIN_CLAIM_TIERS_SAT, FORGE_DOMAIN_CLAIM_TIER_VALUES_SAT,
  forgeDomainClaimFeeSat, forgeParseDomainClaim,
  forgeInscribeServiceFeeSat, forgeServiceFeeSat,
} from '../src/forge-fees.js';
import {
  DOMAIN_CLAIM_TIERS_SAT, domainClaimFeeSatForLength,
  parseDomainClaim,
} from '../src/web-wallet.js';

const T12 = 1000000000000;   /* 10,000 KAT */
const T3 = 500000000000;     /* 5,000 KAT */
const T4 = 100000000000;     /* 1,000 KAT */
const T5 = 25000000000;      /* 250 KAT */
const SITE = 800000000;      /* 8 KAT */

/* ---- canonical table is exactly the locked schedule ---- */
assert.deepEqual(
  KAT_DOMAIN_CLAIM_FEE_TIERS_SAT.map((t) => [t.maxLabelLength, t.feeSat]),
  [[2, T12], [3, T3], [4, T4], [Infinity, T5]]);

/* ---- tier boundaries by label length ---- */
assert.equal(katDomainClaimFeeSatForLength(1), T12);
assert.equal(katDomainClaimFeeSatForLength(2), T12);
assert.equal(katDomainClaimFeeSatForLength(3), T3);
assert.equal(katDomainClaimFeeSatForLength(4), T4);
assert.equal(katDomainClaimFeeSatForLength(5), T5);
assert.equal(katDomainClaimFeeSatForLength(6), T5);
assert.equal(katDomainClaimFeeSatForLength(63), T5);
assert.equal(katDomainClaimFeeSatForLength(0), null);
assert.equal(katDomainClaimFeeSatForLength(64), null);
assert.equal(katDomainClaimFeeSatForLength(2.5), null); /* non-integer */
assert.equal(katDomainClaimFeeSatForLength('x'), null);

/* ---- by full name, across all five namespaces ---- */
assert.equal(katDomainClaimFeeSat('ab.kat'), T12);
assert.equal(katDomainClaimFeeSat('xy.nexthustle'), T12);
assert.equal(katDomainClaimFeeSat('abc.kat'), T3);
assert.equal(katDomainClaimFeeSat('xyz.katordinals'), T3);
assert.equal(katDomainClaimFeeSat('abcd.kat'), T4);
assert.equal(katDomainClaimFeeSat('wxyz.enterprise'), T4);
assert.equal(katDomainClaimFeeSat('abcde.kat'), T5);
assert.equal(katDomainClaimFeeSat('abcdef.company'), T5);
assert.equal(katDomainClaimFeeSat('katpool.kat'), T5); /* 7 chars */

/* ---- reserved names are refused at any price ---- */
for (const r of ['forge.kat', 'rtbnxh.kat', 'sentinel.company',
    'nexus.nexthustle', 'pulse.katordinals', 'sovereign.enterprise',
    'king.kat', 'wallet.kat', 'admin.kat']) {
  assert.equal(katDomainClaimFeeSat(r), null, r);
}

/* ---- invalid names are refused ---- */
for (const bad of ['bad_name.kat', '-abc.kat', 'abc-.kat', 'a--b.kat',
    'abc.unknownns', 'kat', '.kat', 'ab..kat']) {
  assert.equal(katDomainClaimFeeSat(bad), null, bad);
}

/* ---- forge-fees mirror agrees with the canonical table ---- */
assert.deepEqual(
  FORGE_DOMAIN_CLAIM_TIERS_SAT.map((t) => [t.maxLabelLength, t.feeSat]),
  KAT_DOMAIN_CLAIM_FEE_TIERS_SAT.map((t) => [t.maxLabelLength, t.feeSat]));
assert.deepEqual(FORGE_DOMAIN_CLAIM_TIER_VALUES_SAT, [T12, T3, T4, T5]);
for (let n = 1; n <= 63; n++) {
  assert.equal(forgeDomainClaimFeeSat(n), katDomainClaimFeeSatForLength(n));
}

/* ---- web-wallet mirror agrees too ---- */
assert.deepEqual(
  DOMAIN_CLAIM_TIERS_SAT.map((t) => [t.maxLabelLength, t.feeSat]),
  KAT_DOMAIN_CLAIM_FEE_TIERS_SAT.map((t) => [t.maxLabelLength, t.feeSat]));
for (let n = 1; n <= 63; n++) {
  assert.equal(domainClaimFeeSatForLength(n),
    katDomainClaimFeeSatForLength(n));
}

/* ---- packet fee math: claims ---- */
const enc = (o) => new TextEncoder().encode(JSON.stringify(o));
const claimBytes = enc({ p: 'kat-domain', op: 'claim', name: 'abcde.kat' });
const claimSiteBytes = enc({ p: 'kat-domain', op: 'claim',
  name: 'abcde.kat', records: { site: { version: 1 } } });
const shortClaimBytes = enc({ p: 'kat-domain', op: 'claim', name: 'ab.kat' });
const reservedClaimBytes = enc({ p: 'kat-domain', op: 'claim',
  name: 'forge.kat' });

assert.deepEqual(forgeParseDomainClaim(claimBytes),
  { name: 'abcde.kat', label: 'abcde', labelLength: 5,
    withSite: false, tierSat: T5 });
assert.equal(forgeParseDomainClaim(claimSiteBytes).withSite, true);
assert.equal(forgeParseDomainClaim(shortClaimBytes).tierSat, T12);
assert.equal(forgeParseDomainClaim(reservedClaimBytes).tierSat, null);
assert.equal(forgeParseDomainClaim(enc({ p: 'kat-domain', op: 'site',
  name: 'abcde.kat' })), null); /* site updates are not claims */
assert.equal(forgeParseDomainClaim(enc({ hello: 'world' })), null);
assert.equal(forgeParseDomainClaim(new TextEncoder().encode('name.kat')),
  null); /* plain-text name claims carry no JSON: not claim-priced here */

/* exact tier passes; the size fee is NOT added */
assert.equal(forgeInscribeServiceFeeSat(claimBytes, T5), T5);
assert.equal(forgeInscribeServiceFeeSat(shortClaimBytes, T12), T12);
/* claim + website: tier + flat 8 KAT site fee, still no size fee */
assert.equal(forgeInscribeServiceFeeSat(claimSiteBytes, T5), T5 + SITE);
/* wrong or missing tier fails closed */
assert.equal(forgeInscribeServiceFeeSat(claimBytes, 0), -1);
assert.equal(forgeInscribeServiceFeeSat(claimBytes, T4), -1);
assert.equal(forgeInscribeServiceFeeSat(claimBytes, T5 + SITE), -1);
assert.equal(forgeInscribeServiceFeeSat(claimSiteBytes, T5 + SITE), -1);
/* a reserved name cannot be priced at any extra */
assert.equal(forgeInscribeServiceFeeSat(reservedClaimBytes, T5), -1);
assert.equal(forgeInscribeServiceFeeSat(reservedClaimBytes, 0), -1);

/* ---- packet fee math: non-claims unchanged ---- */
const plain = new TextEncoder().encode('hello inscription');
assert.equal(forgeInscribeServiceFeeSat(plain, 0),
  forgeServiceFeeSat(plain.length));
assert.equal(forgeInscribeServiceFeeSat(plain, 100000000),
  forgeServiceFeeSat(plain.length) + 100000000);
assert.equal(forgeInscribeServiceFeeSat(plain, SITE),
  forgeServiceFeeSat(plain.length) + SITE);
/* tier values are not lawful extras on non-claim payloads */
assert.equal(forgeInscribeServiceFeeSat(plain, T5), -1);
assert.equal(forgeInscribeServiceFeeSat(plain, T12), -1);
assert.equal(forgeInscribeServiceFeeSat(plain, 5), -1);
assert.equal(forgeInscribeServiceFeeSat(plain, -1), -1);
/* site-update payload keeps the old math: size + 8 KAT */
const siteUpdate = enc({ p: 'kat-domain', op: 'site', name: 'abcde.kat',
  records: { site: { version: 2 } } });
assert.equal(forgeInscribeServiceFeeSat(siteUpdate, SITE),
  forgeServiceFeeSat(siteUpdate.length) + SITE);

/* ---- web-wallet claim parser agrees ---- */
assert.equal(parseDomainClaim(claimBytes).tierSat, T5);
assert.equal(parseDomainClaim(claimSiteBytes).tierSat, T5);
assert.equal(parseDomainClaim(claimSiteBytes).withSite, true);
assert.equal(parseDomainClaim(reservedClaimBytes).tierSat, null);
assert.equal(parseDomainClaim(plain), null);

console.log('domain-claim-fees: all assertions passed');
