/* KAT domains — inscription-based TESTNET registry (gateway only).
 *
 * KAT-2026-063 (2026-12-29, Ivan): TLDs .kom, .rom and .8ie added
 * alongside .kat. Testnet registry only — these suffixes are
 * namespaces in this inscription registry, resolved by KAT
 * gateways/portal. They are NOT ICANN TLDs, NOT DNS names, and
 * confer no DNS/ICANN rights or resolution.
 *
 * Pure module: no chain, network, filesystem, or Buffer access.
 * The gateway indexer feeds it confirmed inscription records; it
 * derives the canonical registry deterministically from them, so
 * a reorg/rebuild that replays the same inscriptions in number
 * order always derives the same registry. Nothing here signs,
 * broadcasts, or invents ownership.
 *
 * Claim forms (confirmed inscriptions only — the indexer never
 * feeds mempool txs in, so an unconfirmed claim claims nothing):
 *   text/plain       exactly `name.kat`
 *   text/plain or
 *   application/json {"p":"kat-domain","op":"claim",
 *                     "name":"name.kat",
 *                     "records":{...}}   (records optional)
 * Namespaces: the registry is name + namespace;
 * first-claim-wins applies PER namespace, so killah.kat,
 * killah.kom, killah.rom, killah.8ie and killah.company are
 * different assets. Known namespaces: kat, kom, rom, 8ie
 * (063), company, nexthustle (brand display .NextHustle,
 * stored/resolved lowercase), katordinals, enterprise
 * (2026-12-26), plus Ivan's 2026-12-29 claimable batch: hiphop,
 * rap, rnb (R&B — .r&b is invalid, & is not a label character;
 * rejected, never silently mapped), music, video, movie, sexy,
 * kati, katinet, katinternet, audio, cooperation, katordi, k, r
 * (23 namespaces). Any other suffix (e.g. .rtbnxh, .xyz, .com)
 * is not a claim. Content-type parameters (e.g. ;charset=utf-8) are
 * allowed; the base type must be text/plain or application/json.
 * A bare name under application/json is not JSON and not a claim.
 * Unknown top-level JSON keys reject the claim (fail closed, no
 * guessing at future fields). Claim bodies over
 * KAT_DOMAIN_MAX_CLAIM_BYTES are not claims.
 *
 * Name rules: label 1-63 chars of lowercase a-z0-9-, no leading,
 * trailing, or consecutive hyphen, then `.` + namespace.
 * (Label bounds widened from 3-32 to 1-63 on 2026-12-26 — a
 * superset, so every previously valid claim stays valid,
 * including the existing 1-char labels 1.kat-4.kat.) Uppercase
 * in a claim is invalid (not normalized); resolution lookups
 * are case-insensitive and normalize to the canonical
 * lowercase name. Reserved labels (below) can never be claimed
 * in any namespace.
 *
 * First valid confirmed claim (lowest inscription number) is
 * canonical and wins forever; later valid claims for the same
 * name are non-canonical duplicates and never take over — not
 * even if the canonical inscription is burned, lost to fee, or
 * unbound. In those states the name stays unavailable with
 * owner null and empty records (resolution fails closed); it
 * does not become available for re-claim. Owner is the current
 * inscription owner, so transferring the canonical inscription
 * transfers the domain. Records are the ones inscribed in the
 * canonical claim and do not change on transfer.
 *
 * Records (optional, JSON form only): {kat, url, text, site}.
 * site is a single-file website {contentType, data, version,
 * cat} where
 * contentType is text/html or image/svg+xml and data is the
 * file text (whole claim payload capped 65,000 bytes). cat is
 * the publisher-picked site category (see
 * KAT_DOMAIN_SITE_CATEGORIES). Each
 * field is validated independently and an invalid field is
 * dropped, never served: `kat` must be a checksum-valid tkat1p
 * (bech32m, witness v1, 32-byte program) testnet address, `url`
 * must be an https URL with a host and no credentials, `text`
 * a short control-free string. Unknown record keys are dropped.
 * A bad record field does not void the name claim itself.
 */

export const KAT_DOMAIN_SUFFIX = '.kat';
/* Namespaces: id is the stored/resolved lowercase suffix;
 * display is the brand form shown in the portal. */
export const KAT_DOMAIN_REGISTRY_LABEL =
  'KAT testnet registry only - not ICANN, not DNS; '
  + 'names resolve only via KAT gateways/portal';
export const KAT_DOMAIN_NAMESPACES = [
  { id: 'kat', display: '.kat' },
  { id: 'kom', display: '.kom' },
  { id: 'rom', display: '.rom' },
  { id: '8ie', display: '.8ie' },
  { id: 'company', display: '.company' },
  { id: 'nexthustle', display: '.NextHustle' },
  { id: 'katordinals', display: '.katordinals' },
  { id: 'enterprise', display: '.enterprise' },
  { id: 'hiphop', display: '.hiphop' },
  { id: 'rap', display: '.rap' },
  { id: 'rnb', display: '.rnb (R&B)' },
  { id: 'music', display: '.music' },
  { id: 'video', display: '.video' },
  { id: 'movie', display: '.movie' },
  { id: 'sexy', display: '.sexy' },
  { id: 'kati', display: '.kati' },
  { id: 'katinet', display: '.katinet' },
  { id: 'katinternet', display: '.katinternet' },
  { id: 'audio', display: '.audio' },
  { id: 'cooperation', display: '.cooperation' },
  { id: 'katordi', display: '.katordi' },
  { id: 'k', display: '.k' },
  { id: 'r', display: '.r' },
];
export const KAT_DOMAIN_NAMESPACE_IDS =
  KAT_DOMAIN_NAMESPACES.map((n) => n.id);
/* The namespace a full name belongs to, or null when the suffix
 * is not a known namespace (or the name has no dot). */
export function katDomainNamespaceOf(name) {
  if (typeof name !== 'string') return null;
  const dot = name.lastIndexOf('.');
  if (dot < 0) return null;
  const ns = name.slice(dot + 1);
  return KAT_DOMAIN_NAMESPACE_IDS.includes(ns) ? ns : null;
}
export const KAT_DOMAIN_MIN_LABEL = 1;
export const KAT_DOMAIN_MAX_LABEL = 63;
export const KAT_DOMAIN_MAX_CLAIM_BYTES = 65000;
export const KAT_DOMAIN_SITE_MAX_BYTES = 65000;
export const KAT_DOMAIN_SITE_TYPES = ['text/html', 'image/svg+xml'];
/* Site categories (2026-12-26, DeWayn): when a user publishes
 * a domain website they pick what kind of site it is, and the
 * Names Indexer files it under that category. The category
 * rides the site record as `cat`, one of these ids — the set
 * is closed and parsers accept exactly these values. A site
 * with no cat (every legacy version) or with an out-of-set
 * cat inscribed displays as Uncategorized: an invalid cat
 * rejects ONLY the cat field at parse time (the site itself
 * stands) and is never silently mapped to 'other'.
 * Uncategorized is a display state, not a ninth category. */
export const KAT_DOMAIN_SITE_CATEGORIES = [
  { id: 'interactive', label: 'Interactive' },
  { id: 'music', label: 'Music' },
  { id: 'business', label: 'Business' },
  { id: 'creator', label: 'Creator / Portfolio' },
  { id: 'tools', label: 'Tools' },
  { id: 'community', label: 'Community' },
  { id: 'personal', label: 'Personal' },
  { id: 'other', label: 'Other' },
];
export const KAT_DOMAIN_SITE_CATEGORY_IDS =
  KAT_DOMAIN_SITE_CATEGORIES.map((c) => c.id);
export const KAT_DOMAIN_SITE_CATEGORY_LABELS = Object.fromEntries(
  KAT_DOMAIN_SITE_CATEGORIES.map((c) => [c.id, c.label]));
/* The valid category id a site record carries, or null when it
 * carries none (legacy site, or an invalid cat was dropped at
 * parse time). null is what the index displays as
 * 'Uncategorized'. */
export function katDomainSiteCategoryId(site) {
  return site && KAT_DOMAIN_SITE_CATEGORY_IDS.includes(site.cat)
    ? site.cat : null;
}
export function katDomainSiteCategoryLabel(site) {
  const id = katDomainSiteCategoryId(site);
  return id ? KAT_DOMAIN_SITE_CATEGORY_LABELS[id] : 'Uncategorized';
}
export const KAT_DOMAIN_LIST_CAP = 100;
export const KAT_DOMAIN_DUPLICATES_CAP = 100;

export const KAT_DOMAIN_RESERVED = new Set([
  'admin', 'kat', 'rtbnxh', 'forge', 'sentinel', 'pulse',
  'nexus', 'sovereign', 'king', 'princess', 'katordi', 'wallet',
  'faucet', 'gateway', 'explorer', 'marketplace', 'root', 'system',
]);

/* Syntactic + reserved validation of a full `label.kat` name.
 * Exact/lowercase only: callers that accept user input normalize
 * case first (see normalizeKatDomainLookup). Returns
 * {valid, claimable, reserved, name, label, reason} where valid
 * means syntactically well-formed (reserved names are valid but
 * not claimable) and reason is null or a stable code. */
export function validateKatDomainName(name) {
  const bad = (reason) => ({
    valid: false, claimable: false, reserved: false,
    name: typeof name === 'string' ? name : null,
    label: null, namespace: null, reason,
  });
  if (typeof name !== 'string' || name.length === 0) {
    return bad('NOT_A_NAME');
  }
  const namespace = katDomainNamespaceOf(name);
  if (!namespace) return bad('BAD_SUFFIX');
  const label = name.slice(0, name.length - namespace.length - 1);
  if (label.length < KAT_DOMAIN_MIN_LABEL) return bad('LABEL_TOO_SHORT');
  if (label.length > KAT_DOMAIN_MAX_LABEL) return bad('LABEL_TOO_LONG');
  if (!/^[a-z0-9-]+$/.test(label)) return bad('BAD_CHARACTERS');
  if (label.startsWith('-') || label.endsWith('-')
      || label.includes('--')) {
    return bad('BAD_HYPHEN');
  }
  const reserved = KAT_DOMAIN_RESERVED.has(label);
  return {
    valid: true, claimable: !reserved, reserved,
    name, label, namespace, reason: reserved ? 'RESERVED' : null,
  };
}

/* Lookup normalization for resolution/search input: surrounding
 * whitespace is trimmed and case folded, then the same rules
 * apply. Claim content is never normalized this way. */
export function normalizeKatDomainLookup(input) {
  if (typeof input !== 'string') return validateKatDomainName(input);
  return validateKatDomainName(input.trim().toLowerCase());
}

/* KATINET / portal address-bar alignment (Ivan, 2026-12-29):
 * typing any claimable namespace name opens it full-screen like
 * a browser. The ONLY traditional domain allowed is Ivan's
 * 8ie8ieengine.xyz (www. normalizes to the apex; subdomains are
 * internal services and never open from an address bar). Every
 * other traditional domain, IP, localhost, credential/port
 * form, and non-web scheme is blocked honestly — nothing
 * opens, no DNS fallback — and the only search fallback is
 * internal KAT-name search (searchQuery below). Pure function:
 * callers render/search, this only classifies. */
export const KAT_TRADITIONAL_ALLOWED_HOST = '8ie8ieengine.xyz';
export function parseKatBrowserAddress(raw) {
  if (typeof raw !== 'string') return { kind: 'search', q: '' };
  const input = raw.trim();
  if (!input) return { kind: 'home' };
  if (/\s/.test(input)) return { kind: 'search', q: input };
  let rest = input.toLowerCase();
  const scheme = rest.match(/^([a-z][a-z0-9+.-]*):\/\//);
  if (scheme) {
    if (!['kati', 'kat', 'http', 'https'].includes(scheme[1])) {
      return { kind: 'blocked', reason: 'scheme', host: '',
        searchQuery: '' };
    }
    rest = rest.slice(scheme[0].length);
  } else if (/^[a-z][a-z0-9+.-]*:/.test(rest)) {
    return { kind: 'blocked', reason: 'scheme', host: '',
      searchQuery: '' };
  }
  const cut = rest.search(/[\/?#]/);
  let host = (cut < 0 ? rest : rest.slice(0, cut)).replace(/\.$/, '');
  const path = cut < 0 ? '' : rest.slice(cut);
  if (!host || /[@:%_\[\]]/.test(host)) {
    return { kind: 'blocked', reason: 'host', host,
      searchQuery: host.split('.')[0].replace(/[^a-z0-9-]/g, '') };
  }
  if (host === 'www.' + KAT_TRADITIONAL_ALLOWED_HOST) {
    host = KAT_TRADITIONAL_ALLOWED_HOST;
  }
  if (host === KAT_TRADITIONAL_ALLOWED_HOST) {
    return { kind: 'traditional', host, path,
      url: 'https://' + KAT_TRADITIONAL_ALLOWED_HOST + (path || '/') };
  }
  if (host.endsWith('.' + KAT_TRADITIONAL_ALLOWED_HOST)) {
    return { kind: 'blocked', reason: 'traditional-subdomain',
      host, searchQuery: '8ie8ieengine' };
  }
  if (host.endsWith('.r&b')) {
    return { kind: 'blocked', reason: 'r-and-b', host, tld: 'r&b',
      searchQuery: host.slice(0, -4) };
  }
  if (host.startsWith('www.')) host = host.slice(4);
  const v = validateKatDomainName(host);
  if (v.valid) {
    return { kind: 'name', name: host, label: v.label,
      namespace: v.namespace, reserved: v.reserved, path };
  }
  if (host === 'localhost' || path || host.includes('.')) {
    const tld = host.split('.').pop();
    return { kind: 'blocked',
      reason: KAT_DOMAIN_NAMESPACE_IDS.includes(tld)
        ? 'invalid-name' : 'traditional',
      host, tld, searchQuery: host.split('.')[0] };
  }
  return { kind: 'search', q: input };
}

/* ---- tkat1p (bech32m taproot) checksum validation ---- */
const BECH32_CHARS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function bech32Polymod(values) {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd,
    0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= gen[i];
  }
  return chk;
}
/* True only for a checksum-valid testnet taproot address:
 * tkat1p + 58 bech32 chars, witness version 1, 32-byte program.
 * Mainnet kat1p, segwit tkat1q, and bad-checksum strings fail. */
export function isValidTkatTaprootAddress(address) {
  if (typeof address !== 'string' || address.length !== 64
      || !address.startsWith('tkat1p')) return false;
  const data = [];
  for (const c of address.slice(5)) {
    const v = BECH32_CHARS.indexOf(c);
    if (v < 0) return false;
    data.push(v);
  }
  if (data[0] !== 1) return false; // witness v1 ('p')
  const hrp = [];
  for (const c of 'tkat') hrp.push(c.charCodeAt(0) >> 5);
  hrp.push(0);
  for (const c of 'tkat') hrp.push(c.charCodeAt(0) & 31);
  if (bech32Polymod([...hrp, ...data]) !== 0x2bc830a3) return false;
  // Payload (minus version + 6-char checksum) must decode to
  // exactly a 32-byte witness program with clean padding.
  let acc = 0, bits = 0, programBytes = 0;
  for (const v of data.slice(1, -6)) {
    acc = (acc << 5) | v; bits += 5;
    while (bits >= 8) { bits -= 8; programBytes++; }
  }
  if (bits >= 5 || ((acc << (8 - bits)) & 0xff) !== 0) return false;
  return programBytes === 32;
}

const RECORD_TEXT_MAX = 512;
const RECORD_URL_MAX = 2048;
/* Sanitize a records object: only kat/url/text survive, each
 * only when valid. Anything else (non-object, unknown keys,
 * wrong types, http URL, credentialed URL, bad-checksum kat)
 * is dropped. Always returns a plain object (possibly {}). */
export function validateKatDomainRecords(records) {
  const out = {};
  if (!records || typeof records !== 'object'
      || Array.isArray(records)) return out;
  if (isValidTkatTaprootAddress(records.kat)) out.kat = records.kat;
  if (typeof records.url === 'string'
      && records.url.length <= RECORD_URL_MAX
      && !/[\s\\\u0000-\u001f\u007f]/.test(records.url)) {
    try {
      const u = new URL(records.url);
      if (u.protocol === 'https:' && u.hostname
          && !u.username && !u.password) {
        out.url = records.url;
      }
    } catch { /* not a URL: dropped */ }
  }
  if (records.site && typeof records.site === 'object'
      && !Array.isArray(records.site)
      && Object.keys(records.site).every(
        (k) => ['contentType', 'data', 'version', 'cat'].includes(k))
      && (records.site.version === undefined
        || (Number.isInteger(records.site.version)
          && records.site.version >= 1
          && records.site.version <= 1000000))
      && KAT_DOMAIN_SITE_TYPES.includes(records.site.contentType)
      && typeof records.site.data === 'string'
      && records.site.data.length > 0
      && new TextEncoder().encode(records.site.data).length
        <= KAT_DOMAIN_SITE_MAX_BYTES) {
    out.site = { contentType: records.site.contentType,
      data: records.site.data,
      version: records.site.version ?? 1 };
    /* cat is validated at field level: a valid id is kept; an
     * out-of-set or wrong-type value rejects ONLY the cat
     * field — the site itself stands and the index displays
     * it as Uncategorized. It is never silently mapped to
     * 'other' (that would file the site under a category the
     * publisher never picked). */
    if (KAT_DOMAIN_SITE_CATEGORY_IDS.includes(records.site.cat)) {
      out.site.cat = records.site.cat;
    }
  }
  if (typeof records.text === 'string'
      && records.text.length >= 1
      && records.text.length <= RECORD_TEXT_MAX
      && !/[\u0000-\u001f\u007f]/.test(records.text)) {
    out.text = records.text;
  }
  return out;
}

function contentTypeBase(ct) {
  if (typeof ct !== 'string') return null;
  return ct.split(';')[0].trim().toLowerCase();
}
function decodeContent(content) {
  if (typeof content === 'string') return content;
  if (content instanceof Uint8Array) {
    // Fatal decode: invalid UTF-8 is not a claim, never lossy.
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(content);
    } catch { return null; }
  }
  return null;
}
function contentByteLength(content) {
  if (typeof content === 'string') {
    return new TextEncoder().encode(content).length;
  }
  if (content instanceof Uint8Array) return content.length;
  return null;
}

/* Parse one inscription's content as a .kat claim.
 * Returns {name, label, records, format:'text'|'json'} or null
 * when the inscription is not a valid claim (wrong content
 * type, malformed, invalid/reserved name, oversized, ...). */
export function parseKatDomainClaim(contentType, content) {
  const base = contentTypeBase(contentType);
  if (base !== 'text/plain' && base !== 'application/json') return null;
  const bytes = contentByteLength(content);
  if (bytes === null || bytes === 0
      || bytes > KAT_DOMAIN_MAX_CLAIM_BYTES) return null;
  const text = decodeContent(content);
  if (text === null) return null;

  // Plain form: text/plain body is exactly the name, nothing else
  // (no surrounding whitespace/newline, no extra lines).
  if (base === 'text/plain' && !text.startsWith('{')) {
    const v = validateKatDomainName(text);
    if (!v.claimable) return null;
    return { name: v.name, label: v.label, namespace: v.namespace,
      records: {}, format: 'text' };
  }

  // JSON form (either allowed content type).
  let j;
  try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  if (j.p !== 'kat-domain'
      || !['claim', 'site'].includes(j.op)) return null;
  for (const key of Object.keys(j)) {
    if (!['p', 'op', 'name', 'records'].includes(key)) return null;
  }
  const v = validateKatDomainName(j.name);
  if (!v.claimable) return null;
  const records = validateKatDomainRecords(j.records);
  // A site update must carry a valid site record, nothing else
  // counts; it never claims the name by itself.
  if (j.op === 'site' && !records.site) return null;
  return {
    name: v.name, label: v.label, namespace: v.namespace, op: j.op,
    records, format: 'json',
  };
}

/* Claim carried by an indexer inscription record, or null.
 * Oversized/not-stored content (content null) cannot be a claim:
 * its bytes were never verified here, so it claims nothing. */
export function katDomainClaimFromInscription(insc) {
  // A delegate inscription borrows another inscription's content;
  // it carries no claim of its own (fail closed).
  if (!insc || !insc.content || insc.delegate) return null;
  return parseKatDomainClaim(insc.contentType, insc.content);
}

const inscriptionNumberOf = (insc) => {
  const n = insc.number ?? insc.inscriptionNumber;
  return Number.isInteger(n) ? n : null;
};

/* Build the canonical registry from confirmed inscription
 * records (any iterable; indexer Map values in practice).
 * Sorted by inscription number ascending — lowest number wins;
 * height/id are only deterministic tie-breaks for records
 * injected without a number. Returns a Map name -> entry:
 * {name, label, canonical:{inscription, claim},
 *  duplicates:[{inscription, claim}]}.
 * opts.cache: optional Map for parse memoization keyed by
 * inscription id + sha256 (content is immutable; ownership is
 * read live from the record, never cached). */
export function buildKatDomainRegistry(inscriptions, opts = {}) {
  const cache = opts.cache instanceof Map ? opts.cache : null;
  const sorted = [...inscriptions].sort((a, b) => {
    const na = inscriptionNumberOf(a), nb = inscriptionNumberOf(b);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na !== null && nb === null) return -1;
    if (na === null && nb !== null) return 1;
    return ((a.height ?? 0) - (b.height ?? 0))
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const registry = new Map();
  for (const insc of sorted) {
    // Cheap pre-filter before any decode/parse: only text/JSON
    // bodies up to the 65,000-byte claim cap can be claims.
    const base = contentTypeBase(insc.contentType);
    if (base !== 'text/plain' && base !== 'application/json') continue;
    if (!insc.content
        || insc.content.length > KAT_DOMAIN_MAX_CLAIM_BYTES) continue;
    let claim;
    const cacheKey = cache && insc.id
      ? insc.id + ':' + (insc.sha256 || '') + ':' + base : null;
    if (cacheKey && cache.has(cacheKey)) {
      claim = cache.get(cacheKey);
    } else {
      claim = katDomainClaimFromInscription(insc);
      if (cacheKey) cache.set(cacheKey, claim);
    }
    if (!claim) continue;
    if (claim.op === 'site') {
      // Park updates; authorization (creator == current canonical
      // owner) is judged after the full pass, since ownership is
      // read live from the canonical inscription record.
      (registry._siteUpdates ??= []).push({ inscription: insc, claim });
      continue;
    }
    const entry = registry.get(claim.name);
    if (!entry) {
      registry.set(claim.name, {
        name: claim.name, label: claim.label,
        namespace: claim.namespace || katDomainNamespaceOf(claim.name),
        canonical: { inscription: insc, claim }, duplicates: [],
      });
    } else {
      entry.duplicates.push({ inscription: insc, claim });
    }
  }
  for (const upd of registry._siteUpdates ?? []) {
    const entry = registry.get(upd.claim.name);
    if (!entry) continue;
    const owner = entry.canonical.inscription.owner;
    if (!owner || upd.inscription.creator !== owner) continue;
    (entry.siteUpdates ??= []).push(upd);
  }
  delete registry._siteUpdates;
  return registry;
}

/* Site versions: claim site is v-base; owner-authorized site
 * updates (creator == current canonical owner) supersede by
 * highest version, then highest inscription number. Old
 * versions stay in history forever (on-chain permanent). */
function siteVersionsOf(entry) {
  const versions = [];
  const base = entry.canonical.claim.records.site;
  if (base) versions.push({ site: base,
    inscription: entry.canonical.inscription });
  for (const upd of entry.siteUpdates ?? []) {
    versions.push({ site: upd.claim.records.site,
      inscription: upd.inscription });
  }
  return versions.sort((a, b) =>
    ((a.site.version ?? 1) - (b.site.version ?? 1))
    || ((inscriptionNumberOf(a.inscription) ?? 0)
      - (inscriptionNumberOf(b.inscription) ?? 0)));
}
function latestSiteRecords(entry) {
  const records = { ...entry.canonical.claim.records };
  const versions = siteVersionsOf(entry);
  if (versions.length) {
    records.site = versions[versions.length - 1].site;
  }
  return records;
}
function siteHistoryOf(entry) {
  return siteVersionsOf(entry).map(({ site, inscription }) => ({
    version: site.version ?? 1,
    contentType: site.contentType,
    cat: katDomainSiteCategoryId(site),
    category: katDomainSiteCategoryLabel(site),
    bytes: new TextEncoder().encode(site.data).length,
    inscriptionId: inscription.id,
    number: inscriptionNumberOf(inscription),
    height: inscription.height ?? null,
  }));
}
function viewRecords(records, withSiteData) {
  const out = { ...records };
  if (out.site && !withSiteData) {
    out.site = { contentType: out.site.contentType, hasSite: true,
      version: out.site.version ?? 1,
      cat: katDomainSiteCategoryId(out.site),
      category: katDomainSiteCategoryLabel(out.site),
      bytes: new TextEncoder().encode(out.site.data).length };
  }
  return out;
}
function duplicateView({ inscription: insc }) {
  const number = inscriptionNumberOf(insc);
  return {
    inscriptionId: insc.id, number, inscriptionNumber: number,
    height: insc.height ?? null,
    owner: insc.owner ?? null, canonical: false,
    burned: !!insc.burned, lostToFee: !!insc.lostToFee,
    unbound: !!insc.unbound,
  };
}

/* Public view of one registry entry (canonical claim exists).
 * Burned/lost/unbound canonical: available false, owner null,
 * records {} — resolution fails closed and duplicates do not
 * take over. opts: {indexerHeight, withDuplicates}. */
export function katDomainEntryView(entry, opts = {}) {
  const insc = entry.canonical.inscription;
  const number = inscriptionNumberOf(insc);
  const unbound = !!insc.unbound;
  const burned = !!insc.burned;
  const lostToFee = !!insc.lostToFee;
  const owner = (!unbound && !burned && !lostToFee)
    ? (insc.owner ?? null) : null;
  const status = unbound ? 'unbound'
    : burned ? 'burned'
    : lostToFee ? 'lost-to-fee'
    : owner ? 'claimed' : 'no-owner';
  const view = {
    name: entry.name, label: entry.label,
    namespace: entry.namespace || katDomainNamespaceOf(entry.name),
    tld: entry.namespace || katDomainNamespaceOf(entry.name),
    registry: 'kat-testnet-registry', testnet: true,
    dns: false, icann: false,
    valid: true, reserved: false, claimable: false,
    available: false, status,
    owner,
    inscriptionId: insc.id, number, inscriptionNumber: number,
    height: insc.height ?? null,
    confirmations: Number.isInteger(opts.indexerHeight)
        && Number.isInteger(insc.height)
      ? opts.indexerHeight - insc.height + 1 : null,
    creator: insc.creator ?? null,
    burned, lostToFee, unbound,
    // Records resolve only while a live owner holds the domain.
    // Site data is heavy: list/address views carry a summary
    // {contentType, bytes, hasSite}; single-domain resolve
    // passes opts.withSiteData for the full single-file site.
    records: owner ? viewRecords(
      latestSiteRecords(entry), opts.withSiteData) : {},
    siteHistory: owner ? siteHistoryOf(entry) : [],
    duplicateCount: entry.duplicates.length,
  };
  if (opts.withDuplicates) {
    view.duplicates = entry.duplicates
      .slice(0, KAT_DOMAIN_DUPLICATES_CAP).map(duplicateView);
    view.duplicatesTruncated =
      entry.duplicates.length > KAT_DOMAIN_DUPLICATES_CAP;
  }
  return view;
}

/* Resolve a lookup name against a registry. Returns the public
 * view for syntactically valid names (claimed, available, or
 * reserved), or null for syntactically invalid input so the
 * caller can refuse it (gateway: 400 BAD_DOMAIN_NAME). */
export function resolveKatDomain(registry, input, opts = {}) {
  const v = normalizeKatDomainLookup(input);
  if (!v.valid) return null;
  if (v.reserved) {
    return {
      name: v.name, label: v.label, namespace: v.namespace,
      tld: v.namespace, registry: 'kat-testnet-registry',
      testnet: true, dns: false, icann: false,
      valid: true, reserved: true,
      claimable: false, available: false, status: 'reserved',
      owner: null, inscriptionId: null, number: null,
      inscriptionNumber: null, height: null, confirmations: null,
      creator: null, burned: false, lostToFee: false,
      unbound: false, records: {}, siteHistory: [], duplicateCount: 0,
      ...(opts.withDuplicates
        ? { duplicates: [], duplicatesTruncated: false } : {}),
    };
  }
  const entry = registry.get(v.name);
  if (entry) return katDomainEntryView(entry, opts);
  return {
    name: v.name, label: v.label, namespace: v.namespace,
    tld: v.namespace, registry: 'kat-testnet-registry',
    testnet: true, dns: false, icann: false,
    valid: true, reserved: false,
    claimable: true, available: true, status: 'available',
    owner: null, inscriptionId: null, number: null,
    inscriptionNumber: null, height: null, confirmations: null,
    creator: null, burned: false, lostToFee: false, unbound: false,
    records: {}, siteHistory: [], duplicateCount: 0,
    ...(opts.withDuplicates
      ? { duplicates: [], duplicatesTruncated: false } : {}),
  };
}

const clampCap = (cap) => {
  const n = Number.isInteger(cap) ? cap : KAT_DOMAIN_LIST_CAP;
  return Math.min(KAT_DOMAIN_LIST_CAP, Math.max(1, n));
};

/* Canonical domains, latest claim first (highest inscription
 * number first, matching /inscriptions and /runes), capped.
 * opts.namespace (a known namespace id) filters to that
 * namespace; an unknown namespace id filters to nothing rather
 * than silently returning everything. */
export function listKatDomains(registry, cap, opts = {}) {
  const limit = clampCap(cap);
  let entries = [...registry.values()];
  if (opts.namespace !== undefined && opts.namespace !== null) {
    entries = KAT_DOMAIN_NAMESPACE_IDS.includes(opts.namespace)
      ? entries.filter((e) => (e.namespace
          || katDomainNamespaceOf(e.name)) === opts.namespace)
      : [];
  }
  entries = entries.sort((a, b) =>
    (inscriptionNumberOf(b.canonical.inscription) ?? -1)
    - (inscriptionNumberOf(a.canonical.inscription) ?? -1));
  return {
    domainCount: entries.length,
    domains: entries.slice(0, limit)
      .map((e) => katDomainEntryView(e, opts)),
    domainsTruncated: entries.length > limit,
  };
}

/* Canonical domains currently owned by an address, oldest claim
 * first (matching /address/<addr>/inscriptions), capped.
 * Non-canonical duplicates an address holds are not domains and
 * are never listed here. */
export function addressKatDomains(registry, address, cap, opts = {}) {
  const limit = clampCap(cap);
  const entries = [...registry.values()]
    .filter((e) => {
      const insc = e.canonical.inscription;
      return !insc.unbound && !insc.burned && !insc.lostToFee
        && insc.owner === address;
    })
    .sort((a, b) =>
      (inscriptionNumberOf(a.canonical.inscription)
        ?? Number.MAX_SAFE_INTEGER)
      - (inscriptionNumberOf(b.canonical.inscription)
        ?? Number.MAX_SAFE_INTEGER));
  return {
    address, domainCount: entries.length,
    domains: entries.slice(0, limit)
      .map((e) => katDomainEntryView(e, opts)),
    domainsTruncated: entries.length > limit,
  };
}
