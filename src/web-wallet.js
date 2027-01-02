const P = (1n << 256n) - (1n << 32n) - 977n;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = { x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n };
const mod = (a, m = P) => ((a % m) + m) % m;
function modInv(a, m = P) {
  let [or, r] = [mod(a, m), m], [os, s] = [1n, 0n];
  while (r) { const q = or / r; [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; }
  return mod(os, m);
}
function pointAdd(a, b) {
  if (!a) return b; if (!b) return a;
  if (a.x === b.x && mod(a.y + b.y) === 0n) return null;
  const lam = a.x === b.x && a.y === b.y
    ? mod(3n * a.x * a.x * modInv(2n * a.y))
    : mod((b.y - a.y) * modInv(b.x - a.x));
  const x = mod(lam * lam - a.x - b.x);
  return { x, y: mod(lam * (a.x - x) - a.y) };
}
function pointMul(k, point = G) {
  let r = null, a = point; k = mod(k, N);
  while (k) { if (k & 1n) r = pointAdd(r, a); a = pointAdd(a, a); k >>= 1n; }
  return r;
}
const bytesToBig = (b) => BigInt('0x'
  + ([...b].map((x) => x.toString(16).padStart(2, '0')).join('') || '0'));
function bigToBytes(v, len = 32) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return out;
}
const hexOf = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytesOfHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
async function sha256(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}
async function taggedHash(tag, data) {
  const th = await sha256(new TextEncoder().encode(tag));
  const msg = new Uint8Array(th.length * 2 + data.length);
  msg.set(th); msg.set(th, th.length); msg.set(data, th.length * 2);
  const out = await sha256(msg); th.fill(0); msg.fill(0); return out;
}
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function bech32Polymod(values) {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= gen[i];
  }
  return chk;
}
function hrpExpand(hrp) {
  const out = [];
  for (const c of hrp) out.push(c.charCodeAt(0) >> 5);
  out.push(0);
  for (const c of hrp) out.push(c.charCodeAt(0) & 31);
  return out;
}
function convertBits(data, from, to, pad = true) {
  let acc = 0, bits = 0; const out = [], max = (1 << to) - 1;
  for (const v of data) {
    acc = (acc << from) | v; bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & max); }
  }
  if (pad && bits) out.push((acc << (to - bits)) & max);
  return out;
}
export function encodeTaproot(outputKey, hrp) {
  const data = [1, ...convertBits(outputKey, 8, 5)];
  const pm = bech32Polymod([...hrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0])
    ^ 0x2bc830a3;
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (pm >> (5 * (5 - i))) & 31);
  return hrp + '1' + [...data, ...checksum].map((v) => BECH32[v]).join('');
}
export function encodeTkatTaproot(outputKey) {
  return encodeTaproot(outputKey, 'tkat');
}
/* Address of an existing signer under another taproot HRP
   (same BIP86 output key, different encoding — e.g. 'tb' for
   Bitcoin testnet). Signing itself is HRP-independent. */
export function taprootAddressFor(signer, hrp) {
  if (!signer || !/^[0-9a-f]{64}$/.test(signer.outputKeyHex || '')) return null;
  return encodeTaproot(bytesOfHex(signer.outputKeyHex), hrp);
}
export function decodeTaproot(address, hrp) {
  if (typeof address !== 'string'
      || address.length !== hrp.length + 60
      || !address.startsWith(hrp + '1p')) return null;
  const data = [];
  for (const c of address.slice(hrp.length + 1)) {
    const v = BECH32.indexOf(c);
    if (v < 0) return null;
    data.push(v);
  }
  if (data[0] !== 1) return null;
  if (bech32Polymod([...hrpExpand(hrp), ...data]) !== 0x2bc830a3) return null;
  const payload = data.slice(1, -6);
  let acc = 0, bits = 0; const program = [];
  for (const v of payload) {
    acc = (acc << 5) | v; bits += 5;
    while (bits >= 8) { bits -= 8; program.push((acc >> bits) & 0xff); }
  }
  if (bits >= 5 || ((acc << (8 - bits)) & 0xff) !== 0) return null;
  return program.length === 32 ? new Uint8Array(program) : null;
}
export function decodeTkatTaproot(address) {
  return decodeTaproot(address, 'tkat');
}
function liftX(x) {
  if (x >= P) return null;
  const y2 = mod(x * x * x + 7n);
  let y = 1n, base = y2, exp = (P + 1n) / 4n;
  while (exp) { if (exp & 1n) y = mod(y * base); base = mod(base * base); exp >>= 1n; }
  if (mod(y * y) !== y2) return null;
  return { x, y: (y & 1n) ? P - y : y };
}
export async function verifySchnorr(xonly, msg32, sig) {
  try {
    const pt = liftX(bytesToBig(xonly)); if (!pt) return false;
    const r = bytesToBig(sig.slice(0, 32)), s = bytesToBig(sig.slice(32));
    if (r >= P || s >= N) return false;
    const eBytes = await taggedHash('BIP0340/challenge',
      new Uint8Array([...sig.slice(0, 32), ...xonly, ...msg32]));
    const e = mod(bytesToBig(eBytes), N); eBytes.fill(0);
    const R = pointAdd(pointMul(s), pointMul(mod(N - e, N), pt));
    return !!R && (R.y & 1n) === 0n && R.x === r;
  } catch { return false; }
}
async function schnorrSign(priv, outputKey, msg32) {
  const d = bytesToBig(priv);
  const aux = crypto.getRandomValues(new Uint8Array(32));
  const auxHash = await taggedHash('BIP0340/aux', aux); aux.fill(0);
  const t = bigToBytes(d ^ bytesToBig(auxHash)); auxHash.fill(0);
  const rand = await taggedHash('BIP0340/nonce',
    new Uint8Array([...t, ...outputKey, ...msg32]));
  t.fill(0);
  let k = mod(bytesToBig(rand), N); rand.fill(0);
  if (k === 0n) throw new Error('SCHNORR_NONCE_FAIL');
  const R = pointMul(k);
  if (R.y & 1n) k = N - k;
  const eBytes = await taggedHash('BIP0340/challenge',
    new Uint8Array([...bigToBytes(R.x), ...outputKey, ...msg32]));
  const e = mod(bytesToBig(eBytes), N); eBytes.fill(0);
  const sig = new Uint8Array([...bigToBytes(R.x),
    ...bigToBytes(mod(k + e * d, N))]);
  if (!(await verifySchnorr(outputKey, msg32, sig))) {
    throw new Error('SCHNORR_SELF_VERIFY_FAIL');
  }
  return sig;
}

export const KAT_TESTNET_COIN_TYPE = 1;
export const KAT_LEGACY_COIN_TYPE = 3001;
export async function createWebWalletFromPrivateKey(privBytes, meta = {}) {
  let priv = new Uint8Array(privBytes);
  let d = mod(bytesToBig(priv), N);
  if (d === 0n) { priv.fill(0); throw new Error('WEB_WALLET_KEY_FAIL'); }
  const internal = pointMul(d);
  const xonly = bigToBytes(internal.x);
  const tweak = await taggedHash('TapTweak', xonly);
  const d0 = (internal.y & 1n) === 0n ? d : N - d;
  let tweaked = bigToBytes(mod(d0 + bytesToBig(tweak), N));
  tweak.fill(0); priv.fill(0); d = 0n;
  const outputPoint = pointMul(bytesToBig(tweaked));
  if (outputPoint.y & 1n) tweaked = bigToBytes(N - bytesToBig(tweaked));
  const outputKey = bigToBytes(outputPoint.x);
  const address = encodeTkatTaproot(outputKey);
  let destroyed = false;
  const internalPriv = bigToBytes(d0);
  return Object.freeze({
    address, network: 'katTest', ephemeral: false,
    coinType: meta.coinType ?? null,
    derivationPath: meta.coinType ? `m/86'/${meta.coinType}'/0'/0/0` : null,
    legacy: meta.coinType === KAT_LEGACY_COIN_TYPE,
    internalKeyHex: hexOf(xonly), outputKeyHex: hexOf(outputKey),
    signSchnorr: async (msg32) => {
      if (destroyed) throw new Error('WEB_WALLET_DESTROYED');
      if (!(msg32 instanceof Uint8Array) || msg32.length !== 32) {
        throw new Error('BAD_SIGHASH');
      }
      return hexOf(await schnorrSign(tweaked, outputKey, msg32));
    },
    signSchnorrInternal: async (msg32) => {
      if (destroyed) throw new Error('WEB_WALLET_DESTROYED');
      if (!(msg32 instanceof Uint8Array) || msg32.length !== 32) {
        throw new Error('BAD_SIGHASH');
      }
      return hexOf(await schnorrSign(internalPriv, xonly, msg32));
    },
    destroy: () => { destroyed = true; tweaked.fill(0); internalPriv.fill(0); },
  });
}

export async function createEphemeralWebWallet() {
  const priv = crypto.getRandomValues(new Uint8Array(32));
  try {
    const w = await createWebWalletFromPrivateKey(priv);
    return Object.freeze({ ...w, ephemeral: true });
  } finally { priv.fill(0); }
}

/* BIP39 create/import. PRIMARY testnet derivation is coin type 1
   (m/86'/1'/0'/0/0, matches KAT Paper Wallet ordered spec).
   Legacy coin type 3001 (m/86'/3001'/0'/0/0, pre-unification web /
   extension wallets) stays derivable for detection/restore so no
   funds are stranded; callers must label it Legacy 3001 and never
   silently switch a stored wallet's address. Seed/private key are
   handled only in this page, encrypted at rest in localStorage,
   never transmitted. */
const BIP39_WORDS = "abandon ability able about above absent absorb abstract absurd abuse access accident account accuse achieve acid acoustic acquire across act action actor actress actual adapt add addict address adjust admit adult advance advice aerobic affair afford afraid again age agent agree ahead aim air airport aisle alarm album alcohol alert alien all alley allow almost alone alpha already also alter always amateur amazing among amount amused analyst anchor ancient anger angle angry animal ankle announce annual another answer antenna antique anxiety any apart apology appear apple approve april arch arctic area arena argue arm armed armor army around arrange arrest arrive arrow art artefact artist artwork ask aspect assault asset assist assume asthma athlete atom attack attend attitude attract auction audit august aunt author auto autumn average avocado avoid awake aware away awesome awful awkward axis baby bachelor bacon badge bag balance balcony ball bamboo banana banner bar barely bargain barrel base basic basket battle beach bean beauty because become beef before begin behave behind believe below belt bench benefit best betray better between beyond bicycle bid bike bind biology bird birth bitter black blade blame blanket blast bleak bless blind blood blossom blouse blue blur blush board boat body boil bomb bone bonus book boost border boring borrow boss bottom bounce box boy bracket brain brand brass brave bread breeze brick bridge brief bright bring brisk broccoli broken bronze broom brother brown brush bubble buddy budget buffalo build bulb bulk bullet bundle bunker burden burger burst bus business busy butter buyer buzz cabbage cabin cable cactus cage cake call calm camera camp can canal cancel candy cannon canoe canvas canyon capable capital captain car carbon card cargo carpet carry cart case cash casino castle casual cat catalog catch category cattle caught cause caution cave ceiling celery cement census century cereal certain chair chalk champion change chaos chapter charge chase chat cheap check cheese chef cherry chest chicken chief child chimney choice choose chronic chuckle chunk churn cigar cinnamon circle citizen city civil claim clap clarify claw clay clean clerk clever click client cliff climb clinic clip clock clog close cloth cloud clown club clump cluster clutch coach coast coconut code coffee coil coin collect color column combine come comfort comic common company concert conduct confirm congress connect consider control convince cook cool copper copy coral core corn correct cost cotton couch country couple course cousin cover coyote crack cradle craft cram crane crash crater crawl crazy cream credit creek crew cricket crime crisp critic crop cross crouch crowd crucial cruel cruise crumble crunch crush cry crystal cube culture cup cupboard curious current curtain curve cushion custom cute cycle dad damage damp dance danger daring dash daughter dawn day deal debate debris decade december decide decline decorate decrease deer defense define defy degree delay deliver demand demise denial dentist deny depart depend deposit depth deputy derive describe desert design desk despair destroy detail detect develop device devote diagram dial diamond diary dice diesel diet differ digital dignity dilemma dinner dinosaur direct dirt disagree discover disease dish dismiss disorder display distance divert divide divorce dizzy doctor document dog doll dolphin domain donate donkey donor door dose double dove draft dragon drama drastic draw dream dress drift drill drink drip drive drop drum dry duck dumb dune during dust dutch duty dwarf dynamic eager eagle early earn earth easily east easy echo ecology economy edge edit educate effort egg eight either elbow elder electric elegant element elephant elevator elite else embark embody embrace emerge emotion employ empower empty enable enact end endless endorse enemy energy enforce engage engine enhance enjoy enlist enough enrich enroll ensure enter entire entry envelope episode equal equip era erase erode erosion error erupt escape essay essence estate eternal ethics evidence evil evoke evolve exact example excess exchange excite exclude excuse execute exercise exhaust exhibit exile exist exit exotic expand expect expire explain expose express extend extra eye eyebrow fabric face faculty fade faint faith fall false fame family famous fan fancy fantasy farm fashion fat fatal father fatigue fault favorite feature february federal fee feed feel female fence festival fetch fever few fiber fiction field figure file film filter final find fine finger finish fire firm first fiscal fish fit fitness fix flag flame flash flat flavor flee flight flip float flock floor flower fluid flush fly foam focus fog foil fold follow food foot force forest forget fork fortune forum forward fossil foster found fox fragile frame frequent fresh friend fringe frog front frost frown frozen fruit fuel fun funny furnace fury future gadget gain galaxy gallery game gap garage garbage garden garlic garment gas gasp gate gather gauge gaze general genius genre gentle genuine gesture ghost giant gift giggle ginger giraffe girl give glad glance glare glass glide glimpse globe gloom glory glove glow glue goat goddess gold good goose gorilla gospel gossip govern gown grab grace grain grant grape grass gravity great green grid grief grit grocery group grow grunt guard guess guide guilt guitar gun gym habit hair half hammer hamster hand happy harbor hard harsh harvest hat have hawk hazard head health heart heavy hedgehog height hello helmet help hen hero hidden high hill hint hip hire history hobby hockey hold hole holiday hollow home honey hood hope horn horror horse hospital host hotel hour hover hub huge human humble humor hundred hungry hunt hurdle hurry hurt husband hybrid ice icon idea identify idle ignore ill illegal illness image imitate immense immune impact impose improve impulse inch include income increase index indicate indoor industry infant inflict inform inhale inherit initial inject injury inmate inner innocent input inquiry insane insect inside inspire install intact interest into invest invite involve iron island isolate issue item ivory jacket jaguar jar jazz jealous jeans jelly jewel job join joke journey joy judge juice jump jungle junior junk just kangaroo keen keep ketchup key kick kid kidney kind kingdom kiss kit kitchen kite kitten kiwi knee knife knock know lab label labor ladder lady lake lamp language laptop large later latin laugh laundry lava law lawn lawsuit layer lazy leader leaf learn leave lecture left leg legal legend leisure lemon lend length lens leopard lesson letter level liar liberty library license life lift light like limb limit link lion liquid list little live lizard load loan lobster local lock logic lonely long loop lottery loud lounge love loyal lucky luggage lumber lunar lunch luxury lyrics machine mad magic magnet maid mail main major make mammal man manage mandate mango mansion manual maple marble march margin marine market marriage mask mass master match material math matrix matter maximum maze meadow mean measure meat mechanic medal media melody melt member memory mention menu mercy merge merit merry mesh message metal method middle midnight milk million mimic mind minimum minor minute miracle mirror misery miss mistake mix mixed mixture mobile model modify mom moment monitor monkey monster month moon moral more morning mosquito mother motion motor mountain mouse move movie much muffin mule multiply muscle museum mushroom music must mutual myself mystery myth naive name napkin narrow nasty nation nature near neck need negative neglect neither nephew nerve nest net network neutral never news next nice night noble noise nominee noodle normal north nose notable note nothing notice novel now nuclear number nurse nut oak obey object oblige obscure observe obtain obvious occur ocean october odor off offer office often oil okay old olive olympic omit once one onion online only open opera opinion oppose option orange orbit orchard order ordinary organ orient original orphan ostrich other outdoor outer output outside oval oven over own owner oxygen oyster ozone pact paddle page pair palace palm panda panel panic panther paper parade parent park parrot party pass patch path patient patrol pattern pause pave payment peace peanut pear peasant pelican pen penalty pencil people pepper perfect permit person pet phone photo phrase physical piano picnic picture piece pig pigeon pill pilot pink pioneer pipe pistol pitch pizza place planet plastic plate play please pledge pluck plug plunge poem poet point polar pole police pond pony pool popular portion position possible post potato pottery poverty powder power practice praise predict prefer prepare present pretty prevent price pride primary print priority prison private prize problem process produce profit program project promote proof property prosper protect proud provide public pudding pull pulp pulse pumpkin punch pupil puppy purchase purity purpose purse push put puzzle pyramid quality quantum quarter question quick quit quiz quote rabbit raccoon race rack radar radio rail rain raise rally ramp ranch random range rapid rare rate rather raven raw razor ready real reason rebel rebuild recall receive recipe record recycle reduce reflect reform refuse region regret regular reject relax release relief rely remain remember remind remove render renew rent reopen repair repeat replace report require rescue resemble resist resource response result retire retreat return reunion reveal review reward rhythm rib ribbon rice rich ride ridge rifle right rigid ring riot ripple risk ritual rival river road roast robot robust rocket romance roof rookie room rose rotate rough round route royal rubber rude rug rule run runway rural sad saddle sadness safe sail salad salmon salon salt salute same sample sand satisfy satoshi sauce sausage save say scale scan scare scatter scene scheme school science scissors scorpion scout scrap screen script scrub sea search season seat second secret section security seed seek segment select sell seminar senior sense sentence series service session settle setup seven shadow shaft shallow share shed shell sheriff shield shift shine ship shiver shock shoe shoot shop short shoulder shove shrimp shrug shuffle shy sibling sick side siege sight sign silent silk silly silver similar simple since sing siren sister situate six size skate sketch ski skill skin skirt skull slab slam sleep slender slice slide slight slim slogan slot slow slush small smart smile smoke smooth snack snake snap sniff snow soap soccer social sock soda soft solar soldier solid solution solve someone song soon sorry sort soul sound soup source south space spare spatial spawn speak special speed spell spend sphere spice spider spike spin spirit split spoil sponsor spoon sport spot spray spread spring spy square squeeze squirrel stable stadium staff stage stairs stamp stand start state stay steak steel stem step stereo stick still sting stock stomach stone stool story stove strategy street strike strong struggle student stuff stumble style subject submit subway success such sudden suffer sugar suggest suit summer sun sunny sunset super supply supreme sure surface surge surprise surround survey suspect sustain swallow swamp swap swarm swear sweet swift swim swing switch sword symbol symptom syrup system table tackle tag tail talent talk tank tape target task taste tattoo taxi teach team tell ten tenant tennis tent term test text thank that theme then theory there they thing this thought three thrive throw thumb thunder ticket tide tiger tilt timber time tiny tip tired tissue title toast tobacco today toddler toe together toilet token tomato tomorrow tone tongue tonight tool tooth top topic topple torch tornado tortoise toss total tourist toward tower town toy track trade traffic tragic train transfer trap trash travel tray treat tree trend trial tribe trick trigger trim trip trophy trouble truck true truly trumpet trust truth try tube tuition tumble tuna tunnel turkey turn turtle twelve twenty twice twin twist two type typical ugly umbrella unable unaware uncle uncover under undo unfair unfold unhappy uniform unique unit universe unknown unlock until unusual unveil update upgrade uphold upon upper upset urban urge usage use used useful useless usual utility vacant vacuum vague valid valley valve van vanish vapor various vast vault vehicle velvet vendor venture venue verb verify version very vessel veteran viable vibrant vicious victory video view village vintage violin virtual virus visa visit visual vital vivid vocal voice void volcano volume vote voyage wage wagon wait walk wall walnut want warfare warm warrior wash wasp waste water wave way wealth weapon wear weasel weather web wedding weekend weird welcome west wet whale what wheat wheel when where whip whisper wide width wife wild will win window wine wing wink winner winter wire wisdom wise wish witness wolf woman wonder wood wool word work world worry worth wrap wreck wrestle wrist write wrong yard year yellow you young youth zebra zero zone zoo".split(' ');
const BIP39_INDEX = new Map(BIP39_WORDS.map((w, i) => [w, i]));
export const normalizeMnemonic = (m) => String(m || '').normalize('NFKD')
  .toLowerCase().replace(/[#]?\d+\s*[.):\-]\s*/g, ' ')
  .replace(/[,;|/]+/g, ' ').replace(/[^a-z\s]/g, ' ')
  .trim().replace(/\s+/g, ' ');
export async function generateMnemonic(strength = 128) {
  if (![128, 256].includes(strength)) throw new Error('BAD_ENTROPY_STRENGTH');
  const entropy = crypto.getRandomValues(new Uint8Array(strength / 8));
  const hash = await sha256(entropy); const bits = [];
  for (const b of entropy) for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
  for (let i = 0; i < strength / 32; i++) bits.push((hash[0] >> (7 - i)) & 1);
  const words = [];
  for (let i = 0; i < bits.length; i += 11) {
    let idx = 0; for (let j = 0; j < 11; j++) idx = (idx << 1) | bits[i + j];
    words.push(BIP39_WORDS[idx]);
  }
  entropy.fill(0); hash.fill(0);
  return words.join(' ');
}
export async function validateMnemonic(mnemonic) {
  const words = normalizeMnemonic(mnemonic).split(' ').filter(Boolean);
  if (![12, 15, 18, 21, 24].includes(words.length)) return false;
  const bits = [];
  for (const w of words) {
    const idx = BIP39_INDEX.get(w); if (idx === undefined) return false;
    for (let i = 10; i >= 0; i--) bits.push((idx >> i) & 1);
  }
  const entropyBits = bits.length * 32 / 33;
  const entropy = new Uint8Array(entropyBits / 8);
  for (let i = 0; i < entropyBits; i++) {
    if (bits[i]) entropy[i >> 3] |= 1 << (7 - (i & 7));
  }
  const hash = await sha256(entropy); let ok = true;
  for (let i = 0; i < bits.length - entropyBits; i++) {
    if (bits[entropyBits + i] !== ((hash[0] >> (7 - i)) & 1)) ok = false;
  }
  entropy.fill(0); hash.fill(0); return ok;
}
async function hmacSha512(key, data) {
  const k = await crypto.subtle.importKey('raw', key,
    { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function ckdPriv(node, index) {
  const data = new Uint8Array(37);
  if (index >= 0x80000000) data.set(node.priv, 1);
  else {
    const pt = pointMul(bytesToBig(node.priv));
    data[0] = (pt.y & 1n) ? 3 : 2; data.set(bigToBytes(pt.x), 1);
  }
  new DataView(data.buffer).setUint32(33, index >>> 0, false);
  const I = await hmacSha512(node.chain, data);
  const child = (bytesToBig(I.slice(0, 32)) + bytesToBig(node.priv)) % N;
  if (child === 0n) throw new Error('BIP32_INVALID_CHILD');
  const out = { priv: bigToBytes(child), chain: I.slice(32) };
  I.fill(0); data.fill(0); return out;
}
export async function createWebWalletFromMnemonic(mnemonic, passphrase = '', coinType = KAT_TESTNET_COIN_TYPE) {
  if (![KAT_TESTNET_COIN_TYPE, KAT_LEGACY_COIN_TYPE].includes(coinType)) throw new Error('BAD_COIN_TYPE');
  const phrase = normalizeMnemonic(mnemonic);
  if (!(await validateMnemonic(phrase))) throw new Error('INVALID_MNEMONIC');
  const key = await crypto.subtle.importKey('raw',
    new TextEncoder().encode(phrase), 'PBKDF2', false, ['deriveBits']);
  const seed = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-512',
      salt: new TextEncoder().encode('mnemonic'
        + String(passphrase || '').normalize('NFKD')), iterations: 2048 },
    key, 512));
  let node = null;
  try {
    const I = await hmacSha512(new TextEncoder().encode('Bitcoin seed'), seed);
    node = { priv: I.slice(0, 32), chain: I.slice(32) }; I.fill(0);
    for (const idx of [86 + 0x80000000, coinType + 0x80000000, 0x80000000, 0, 0]) {
      const next = await ckdPriv(node, idx);
      node.priv.fill(0); node.chain.fill(0); node = next;
    }
    return await createWebWalletFromPrivateKey(node.priv, { coinType });
  } finally {
    seed.fill(0);
    if (node) { node.priv.fill(0); node.chain.fill(0); }
  }
}

/* Derive BOTH testnet addresses for one seed: primary coin 1 and
   Legacy 3001. Caller scans/displays both, destroys the unused. */
export async function createWebWalletDual(mnemonic, passphrase = '') {
  const primary = await createWebWalletFromMnemonic(
    mnemonic, passphrase, KAT_TESTNET_COIN_TYPE);
  try {
    const legacy = await createWebWalletFromMnemonic(
      mnemonic, passphrase, KAT_LEGACY_COIN_TYPE);
    return Object.freeze({ primary, legacy });
  } catch (e) { primary.destroy(); throw e; }
}
/* Pick the active signer without ever silently switching a stored
   wallet: storedAddress match wins (either derivation); explicit
   material coinType next; otherwise new/import default coin 1.
   Returns {signer, other, coinType, legacy, matchedStored}. */
export async function resolveWebWalletMnemonic(mnemonic, opts = {}) {
  const { primary, legacy } = await createWebWalletDual(
    mnemonic, opts.passphrase || '');
  let signer = primary, matchedStored = false;
  if (opts.storedAddress && opts.storedAddress === legacy.address) {
    signer = legacy; matchedStored = true;
  } else if (opts.storedAddress && opts.storedAddress === primary.address) {
    signer = primary; matchedStored = true;
  } else if (opts.storedAddress) {
    primary.destroy(); legacy.destroy();
    throw new Error('VAULT_ADDRESS_MISMATCH');
  } else if (opts.coinType === KAT_LEGACY_COIN_TYPE) signer = legacy;
  else if (opts.coinType !== undefined
      && opts.coinType !== KAT_TESTNET_COIN_TYPE) {
    primary.destroy(); legacy.destroy(); throw new Error('BAD_COIN_TYPE');
  }
  const other = signer === primary ? legacy : primary;
  return Object.freeze({ signer, other, coinType: signer.coinType,
    legacy: signer.legacy, matchedStored,
    primaryAddress: primary.address, legacyAddress: legacy.address });
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export async function parsePrivateKeyInput(text) {
  const t = String(text || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(t)) return bytesOfHex(t.toLowerCase());
  /* WIF (base58check): prefix byte + 32-byte key + optional 01. */
  if (/^[1-9A-HJ-NP-Za-km-z]{50,52}$/.test(t)) {
    let n = 0n;
    for (const c of t) n = n * 58n + BigInt(B58.indexOf(c));
    let bytes = [];
    while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
    for (const c of t) { if (c === '1') bytes.unshift(0); else break; }
    const raw = new Uint8Array(bytes);
    if (raw.length < 37) throw new Error('INVALID_PRIVATE_KEY');
    const body = raw.slice(0, -4), check = raw.slice(-4);
    const expect = (await sha256(await sha256(body))).slice(0, 4);
    if (!check.every((b, i) => b === expect[i])) {
      throw new Error('INVALID_PRIVATE_KEY');
    }
    if (body.length === 34 && body[33] === 1) return body.slice(1, 33);
    if (body.length === 33) return body.slice(1, 33);
  }
  throw new Error('INVALID_PRIVATE_KEY');
}
/* Encrypted local vault: PBKDF2-HMAC-SHA256 600k -> AES-256-GCM.
   Stored only in this browser's localStorage by the caller. */
const b64Of = (b) => btoa(String.fromCharCode(...b));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function vaultKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw',
    new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptWebVault(password, material) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('VAULT_PASSWORD_TOO_SHORT');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 600000;
  const key = await vaultKey(password, salt, iterations);
  const data = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv,
      additionalData: new TextEncoder().encode('kat-web-wallet-v1') },
    key, new TextEncoder().encode(JSON.stringify(material))));
  return { v: 1, kdf: 'PBKDF2-HMAC-SHA256', iterations,
    salt: b64Of(salt), iv: b64Of(iv), data: b64Of(data) };
}
export async function decryptWebVault(password, blob) {
  if (!blob || blob.v !== 1 || blob.kdf !== 'PBKDF2-HMAC-SHA256'
      || !Number.isInteger(blob.iterations)
      || blob.iterations < 100000 || blob.iterations > 2000000) {
    throw new Error('VAULT_BAD_FORMAT');
  }
  try {
    const key = await vaultKey(password, unb64(blob.salt), blob.iterations);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64(blob.iv),
        additionalData: new TextEncoder().encode('kat-web-wallet-v1') },
      key, unb64(blob.data));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { throw new Error('VAULT_UNLOCK_FAILED'); }
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const u32le = (n) => new Uint8Array(
  [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]);
const u64le = (n) => {
  const b = new Uint8Array(8); let v = BigInt(n);
  for (let i = 0; i < 8; i++) { b[i] = Number(v & 0xffn); v >>= 8n; }
  return b;
};
const varint = (n) => n < 0xfd ? new Uint8Array([n])
  : n <= 0xffff ? concat(new Uint8Array([0xfd]), u32le(n).slice(0, 2))
  : concat(new Uint8Array([0xfe]), u32le(n));
const varBytes = (b) => concat(varint(b.length), b);

async function signTaprootTransfer(packet, signer, hrp, chainId) {
  if (!packet || packet.version !== 3 || packet.chainId !== chainId
      || !packet.transfer || packet.transfer.destination === undefined) {
    throw new Error('PSBT_BAD_TRANSFER');
  }
  const signerProgram = decodeTaproot(
    hrp === 'tkat' ? signer.address : taprootAddressFor(signer, hrp), hrp);
  if (!signerProgram) throw new Error('SIGNER_BAD_ADDRESS');
  const signerScript = concat(new Uint8Array([0x51, 0x20]), signerProgram);
  const outputScripts = packet.outputs.map((o) => {
    const program = decodeTaproot(o.address, hrp);
    if (!program) throw new Error('PSBT_BAD_OUTPUT_ADDRESS');
    return concat(new Uint8Array([0x51, 0x20]), program);
  });
  const unsignedTx = concat(
    u32le(2), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    u32le(0));
  const prevouts = concat(...packet.inputs.map((i) =>
    concat(bytesOfHex(i.txid).reverse(), u32le(i.vout))));
  const amounts = concat(...packet.inputs.map((i) => u64le(i.amountSat)));
  const scripts = concat(...packet.inputs.map(() => varBytes(signerScript)));
  const sequences = concat(...packet.inputs.map(() => u32le(0xfffffffd)));
  const outputs = concat(...packet.outputs.map((o, n) =>
    concat(u64le(o.amountSat), varBytes(outputScripts[n]))));
  const [shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs] =
    await Promise.all([prevouts, amounts, scripts, sequences, outputs]
      .map(sha256));
  const sigs = [];
  for (let index = 0; index < packet.inputs.length; index++) {
    const msg = concat(
      new Uint8Array([0x00, 0x00]), u32le(2), u32le(0),
      shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs,
      new Uint8Array([0x00]), u32le(index));
    const sighash = await taggedHash('TapSighash', msg);
    const sigHex = await signer.signSchnorr(sighash);
    if (!/^[0-9a-f]{128}$/.test(sigHex ?? '')) {
      throw new Error('SIGNER_BAD_OUTPUT');
    }
    sigs.push(bytesOfHex(sigHex));
  }
  const tx = concat(
    u32le(2), new Uint8Array([0x00, 0x01]), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    ...sigs.map((sig) => concat(new Uint8Array([0x01]), varBytes(sig))),
    u32le(0));
  const txid = hexOf((await sha256(await sha256(unsignedTx))).reverse());
  return Object.freeze({
    txHex: hexOf(tx), txid, chainId, testnetOnly: true,
    phase: 'transfer', action: 'transfer',
    destination: packet.transfer.destination,
    amountSat: packet.transfer.amountSat, feeSat: packet.feeSat,
  });
}
export async function signWebTransfer(packet, signer) {
  return signTaprootTransfer(packet, signer, 'tkat', 'kat-testnet');
}
/* Bitcoin testnet4 (BIP86 coin type 1, tb1p) plain transfer.
   Same vault key as KAT testnet — only the address encoding,
   chainId guard and caller-side Esplora broadcast differ. */
export async function signBtcTestnetTransfer(packet, signer) {
  return signTaprootTransfer(packet, signer, 'tb', 'bitcoin-testnet4');
}

/* FORGE packet v2 signing for the built-in web wallet (testnet
   only): etch/mint key-path, inscribe commit key-path + reveal
   script-path. Validates chain/expiry/fee math/roles and the
   pinned FORGE fee recipient before signing; the user approves
   in the portal UI (confirm dialog) before this is called. */
export const FORGE_FEE_RECIPIENT =
  'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
/* Domain NAME CLAIM price schedule (LOCKED 2027-01-01 by DeWayn):
   one-time claim service fee by label length, no renewal; the tier
   REPLACES the per-byte inscribe size fee on kat-domain claims.
   Canonical table: KAT_DOMAIN_CLAIM_FEE_TIERS_SAT in
   src/kat-domains.js — this mirror must never drift from it. */
export const DOMAIN_CLAIM_TIERS_SAT = [
  { maxLabelLength: 2, feeSat: 1000000000000 },
  { maxLabelLength: 3, feeSat: 500000000000 },
  { maxLabelLength: 4, feeSat: 100000000000 },
  { maxLabelLength: Infinity, feeSat: 25000000000 }];
export const DOMAIN_SITE_FEE_SAT = 800000000;
const DOMAIN_RESERVED_LABELS = [
  'admin', 'kat', 'rtbnxh', 'forge', 'sentinel', 'pulse',
  'nexus', 'sovereign', 'king', 'princess', 'katordi', 'wallet',
  'faucet', 'gateway', 'explorer', 'marketplace', 'root', 'system'];
const DOMAIN_NAMESPACE_SUFFIXES = [
  'kat', 'kom', 'rom', '8ie', 'company', 'nexthustle',
  'katordinals', 'enterprise', 'hiphop', 'rap', 'rnb', 'music',
  'video', 'movie', 'sexy', 'kati', 'katinet', 'katinternet',
  'audio', 'cooperation', 'katordi', 'k', 'r', 'exchange'];
export function domainClaimFeeSatForLength(labelLength) {
  const n = Number(labelLength);
  if (!Number.isInteger(n) || n < 1 || n > 63) return null;
  for (const t of DOMAIN_CLAIM_TIERS_SAT) {
    if (n <= t.maxLabelLength) return t.feeSat;
  }
  return null;
}
/* Parse payload bytes as a kat-domain NAME CLAIM. Returns null
   when the payload is not a claim; a claim object with
   tierSat === null when the name is invalid or reserved (callers
   fail closed — a claim never falls back to the size fee). */
export function parseDomainClaim(payload) {
  try {
    const j = JSON.parse(new TextDecoder().decode(payload));
    if (!j || j.p !== 'kat-domain' || j.op !== 'claim'
        || typeof j.name !== 'string') return null;
    const dot = j.name.lastIndexOf('.');
    if (dot < 1) {
      return { name: j.name, label: null, labelLength: 0,
        withSite: false, tierSat: null };
    }
    const ns = j.name.slice(dot + 1);
    const label = j.name.slice(0, dot);
    const withSite = !!(j.records && j.records.site);
    if (!DOMAIN_NAMESPACE_SUFFIXES.includes(ns)
        || !/^[a-z0-9-]+$/.test(label)
        || label.startsWith('-') || label.endsWith('-')
        || label.includes('--')
        || DOMAIN_RESERVED_LABELS.includes(label)) {
      return { name: j.name, label, labelLength: label.length,
        withSite, tierSat: null };
    }
    return { name: j.name, label, labelLength: label.length,
      withSite, tierSat: domainClaimFeeSatForLength(label.length) };
  } catch { return null; }
}
const pushData = (b) => b.length < 76
  ? concat(new Uint8Array([b.length]), b)
  : b.length <= 255 ? concat(new Uint8Array([76, b.length]), b)
  : concat(new Uint8Array([77, b.length & 255, b.length >> 8]), b);
function inscriptionScript(internalKeyHex, contentType, payload, metadata) {
  const parts = [pushData(bytesOfHex(internalKeyHex)),
    new Uint8Array([0xac, 0x00, 0x63]),
    pushData(new TextEncoder().encode('ord')),
    new Uint8Array([0x51]), pushData(new TextEncoder().encode(contentType))];
  // Ord tag-5 metadata (chunked, gateway concatenates): carries the
  // rune-logo declaration JSON on a file logo inscription so the
  // indexer links the logo to the rune (etcher-created only).
  if (metadata && metadata.length) {
    for (let i = 0; i < metadata.length; i += 520) {
      parts.push(new Uint8Array([0x55]),
        pushData(metadata.slice(i, i + 520)));
    }
  }
  parts.push(new Uint8Array([0x00]));
  for (let i = 0; i < payload.length; i += 520) {
    parts.push(pushData(payload.slice(i, i + 520)));
  }
  if (!payload.length) parts.push(new Uint8Array([0x00]));
  parts.push(new Uint8Array([0x68]));
  return concat(...parts);
}
async function deriveCommitWeb(signer, forge) {
  const payload = Uint8Array.from(atob(forge.payloadBase64 || ''),
    (c) => c.charCodeAt(0));
  if (payload.length !== forge.payloadBytes || payload.length > 65536) {
    throw new Error('INSCRIPTION_PAYLOAD_MISMATCH');
  }
  if (hexOf(await sha256(payload)) !== forge.contentHash) {
    throw new Error('INSCRIPTION_CONTENT_HASH_MISMATCH');
  }
  let metadata = null;
  if (forge.metadataBase64 !== undefined && forge.metadataBase64 !== null) {
    metadata = Uint8Array.from(atob(forge.metadataBase64 || ''),
      (c) => c.charCodeAt(0));
    if (!metadata.length || metadata.length > 1024
        || metadata.length !== forge.metadataBytes
        || hexOf(await sha256(metadata)) !== forge.metadataHash) {
      throw new Error('INSCRIPTION_METADATA_MISMATCH');
    }
    // Only a rune-logo declaration may ride tag 5 in this signer:
    // {kind:"rune-logo",rune:"NAME"} — nothing else is approved.
    let decl = null;
    try { decl = JSON.parse(new TextDecoder().decode(metadata)); }
    catch { decl = null; }
    if (!decl || decl.kind !== 'rune-logo'
        || typeof decl.rune !== 'string'
        || !/^[A-Z](•?[A-Z])*$/.test(decl.rune)
        || Object.keys(decl).some((k) => !['kind', 'rune'].includes(k))) {
      throw new Error('INSCRIPTION_METADATA_NOT_RUNE_LOGO');
    }
  }
  const script = inscriptionScript(signer.internalKeyHex,
    forge.contentType, payload, metadata);
  const leafHash = await taggedHash('TapLeaf',
    concat(new Uint8Array([0xc0]), varBytes(script)));
  const tweak = await taggedHash('TapTweak',
    concat(bytesOfHex(signer.internalKeyHex), leafHash));
  const internal = liftX(bytesToBig(bytesOfHex(signer.internalKeyHex)));
  const q = pointAdd(internal, pointMul(bytesToBig(tweak)));
  tweak.fill(0);
  if (!q) throw new Error('BAD_TAPROOT_TWEAK');
  const outputKey = bigToBytes(q.x);
  return { payload, script, leafHash, outputKey,
    address: encodeTkatTaproot(outputKey),
    scriptPubKey: concat(new Uint8Array([0x51, 0x20]), outputKey),
    controlBlock: concat(new Uint8Array([0xc0 | Number(q.y & 1n)]),
      bytesOfHex(signer.internalKeyHex)) };
}
function outputScriptWeb(o, commit) {
  if (o.role === 'commit') return commit.scriptPubKey;
  if (o.role === 'opreturn') {
    if (!/^[0-9a-f]+$/.test(o.dataHex || '') || o.amountSat !== 0) {
      throw new Error('FORGE_BAD_OPRETURN');
    }
    return bytesOfHex(o.dataHex);
  }
  const program = decodeTkatTaproot(o.address || '');
  if (!program) throw new Error('FORGE_BAD_OUTPUT_ADDRESS');
  return concat(new Uint8Array([0x51, 0x20]), program);
}
export async function signWebForge(packet, signer) {
  const f = packet && packet.forge;
  if (!packet || packet.version !== 2 || packet.chainId !== 'kat-testnet'
      || !f || ![0, 1].includes(packet.sighashType)
      || !(packet.expiresAt > Date.now())
      || !Array.isArray(packet.inputs) || !packet.inputs.length
      || !Array.isArray(packet.outputs) || !packet.outputs.length) {
    throw new Error('FORGE_BAD_PACKET');
  }
  const inSum = packet.inputs.reduce((s, i) => s + i.amountSat, 0);
  const outSum = packet.outputs.reduce((s, o) => s + o.amountSat, 0);
  if (!Number.isSafeInteger(packet.feeSat) || packet.feeSat < 0
      || packet.feeSat > 1000000 || inSum - outSum !== packet.feeSat) {
    throw new Error('FORGE_FEE_MISMATCH');
  }
  for (const o of packet.outputs) {
    if (o.role === 'change' && o.address !== signer.address) {
      throw new Error('FORGE_CHANGE_NOT_OWNED');
    }
    if (o.role === 'forge-fee' && o.address !== FORGE_FEE_RECIPIENT) {
      throw new Error('FORGE_FEE_RECIPIENT_MISMATCH');
    }
  }
  const isInscribe = f.action === 'inscribe';
  const commit = isInscribe ? await deriveCommitWeb(signer, f) : null;
  if (!isInscribe) {
    if (!['etch', 'mint'].includes(f.action)) throw new Error('FORGE_BAD_ACTION');
    const op = packet.outputs.filter((o) => o.role === 'opreturn');
    const dest = packet.outputs.filter((o) => o.role === 'destination');
    if (op.length !== 1 || dest.length !== 1
        || dest[0].address !== signer.address || dest[0].amountSat !== 330) {
      throw new Error('FORGE_BAD_RUNE_OUTPUTS');
    }
    const feeOut = packet.outputs.filter((o) => o.role === 'forge-fee');
    if (f.action === 'etch' && (feeOut.length !== 1
        || feeOut[0].amountSat !== 100000)) {
      throw new Error('FORGE_ETCH_FEE_MISMATCH');
    }
    if (f.action === 'mint' && feeOut.length) {
      throw new Error('FORGE_MINT_FEE_UNEXPECTED');
    }
  } else if (f.phase === 'commit') {
    const c = packet.outputs.filter((o) => o.role === 'commit');
    const feeOut = packet.outputs.filter((o) => o.role === 'forge-fee');
    const extra = f.extraServiceFeeSat ?? 0;
    const claim = parseDomainClaim(commit.payload);
    if (claim) {
      /* Domain name claim: the extra must be exactly the locked
         label-length tier and the fee output is the tier (+ the
         flat 8 KAT site fee when a website rides in the claim).
         The per-byte size fee does NOT apply to claims. */
      const want = claim.tierSat === null ? -1
        : claim.tierSat + (claim.withSite ? DOMAIN_SITE_FEE_SAT : 0);
      if (claim.tierSat === null || extra !== claim.tierSat
          || c.length !== 1 || feeOut.length !== 1
          || feeOut[0].amountSat !== want) {
        throw new Error('FORGE_COMMIT_OUTPUTS_MISMATCH');
      }
    } else if (![0, 800000000, 100000000].includes(extra)
        || c.length !== 1 || feeOut.length !== 1
        || feeOut[0].amountSat !== 5000 * f.payloadBytes + extra) {
      throw new Error('FORGE_COMMIT_OUTPUTS_MISMATCH');
    }
  } else if (f.phase === 'reveal') {
    if (packet.inputs.length !== 1
        || packet.inputs[0].address !== commit.address) {
      throw new Error('INSCRIPTION_COMMIT_ADDRESS_MISMATCH');
    }
  } else throw new Error('FORGE_BAD_PHASE');
  const outputScripts = packet.outputs.map((o) => outputScriptWeb(o, commit));
  const unsignedTx = concat(
    u32le(2), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    u32le(0));
  const txid = hexOf((await sha256(await sha256(unsignedTx))).reverse());
  const prevouts = concat(...packet.inputs.map((i) =>
    concat(bytesOfHex(i.txid).reverse(), u32le(i.vout))));
  const amounts = concat(...packet.inputs.map((i) => u64le(i.amountSat)));
  const signerScript = concat(new Uint8Array([0x51, 0x20]),
    decodeTkatTaproot(signer.address));
  const inputScripts = packet.inputs.map((i) => f.phase === 'reveal'
    ? commit.scriptPubKey : signerScript);
  const scripts = concat(...inputScripts.map(varBytes));
  const sequences = concat(...packet.inputs.map(() => u32le(0xfffffffd)));
  const outputs = concat(...packet.outputs.map((o, n) =>
    concat(u64le(o.amountSat), varBytes(outputScripts[n]))));
  const [shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs] =
    await Promise.all([prevouts, amounts, scripts, sequences, outputs]
      .map(sha256));
  const witnesses = [];
  for (let index = 0; index < packet.inputs.length; index++) {
    const reveal = f.phase === 'reveal';
    const msg = reveal
      ? concat(new Uint8Array([0x00, packet.sighashType]), u32le(2), u32le(0),
        shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs,
        new Uint8Array([0x02]), u32le(0), commit.leafHash,
        new Uint8Array([0x00]), u32le(0xffffffff))
      : concat(new Uint8Array([0x00, packet.sighashType]), u32le(2), u32le(0),
        shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs,
        new Uint8Array([0x00]), u32le(index));
    const sighash = await taggedHash('TapSighash', msg);
    const sigHex = reveal
      ? await signer.signSchnorrInternal(sighash)
      : await signer.signSchnorr(sighash);
    const sig = packet.sighashType === 0 ? bytesOfHex(sigHex)
      : concat(bytesOfHex(sigHex), new Uint8Array([packet.sighashType]));
    witnesses.push(reveal
      ? concat(new Uint8Array([0x03]), varBytes(sig),
        varBytes(commit.script), varBytes(commit.controlBlock))
      : concat(new Uint8Array([0x01]), varBytes(sig)));
  }
  const tx = concat(u32le(2), new Uint8Array([0x00, 0x01]),
    unsignedTx.slice(4, -4), ...witnesses, u32le(0));
  const phase = isInscribe ? f.phase : f.action;
  return Object.freeze({
    txHex: hexOf(tx), txid, chainId: 'kat-testnet', testnetOnly: true,
    sighashType: packet.sighashType, phase, action: f.action,
    ...(commit ? { commitAddress: commit.address,
      payloadBytes: f.payloadBytes, postageSat: 330,
      destination: f.destination } : {}),
    ...(f.phase === 'commit' ? { commitTxid: txid,
      commitVout: packet.outputs.findIndex((o) => o.role === 'commit'),
      commitAmountSat: packet.outputs.find((o) => o.role === 'commit')
        .amountSat } : {}),
    ...(f.phase === 'reveal' ? { inscriptionId: txid + 'i0' } : {}),
    ...(!isInscribe ? { name: f.name || null, runeId: f.runeId || null,
      runestoneScriptHex: packet.outputs[0].dataHex,
      destination: f.destination, postageSat: 330,
      serviceFeeSat: f.action === 'etch' ? 100000 : 0,
      serviceFeeRecipient: FORGE_FEE_RECIPIENT } : {}),
  });
}

/* RUNE SEND signing for the built-in web wallet (testnet only),
   packet v5: user approves in the portal (Review + confirm) before
   this is called. Outputs are fixed: [0] OP_RETURN runestone
   (pointer=2, body, edict amount -> output 1), [1] 330 Katoshi to the
   destination carrying the sent runes, [2] 330 Katoshi back to the
   sender carrying ALL leftover runes via the pointer (remainder of
   this rune + any other runes on the inputs — never burned), then
   optional KAT change to the sender. The signer re-derives the
   runestone and checks the declared per-input rune amounts cover
   the send; the portal builds those from gateway runeOutpoints.
   Extension/desktop packets are NOT this version — portal routes
   rune sends to the built-in web wallet only (honest gap). */
export function runeSendRunestoneHex(runeId, amount) {
  const m = /^(\d+):(\d+)$/.exec(runeId || '');
  if (!m || !/^(0|[1-9]\d*)$/.test(String(amount))
      || BigInt(amount) === 0n) throw new Error('RUNE_SEND_BAD_RUNESTONE');
  const leb = (n) => { const o = []; n = BigInt(n);
    do { let b = Number(n & 127n); n >>= 7n; if (n) b |= 128; o.push(b); }
    while (n); return o; };
  const payload = [22n, 2n, 0n, BigInt(m[1]), BigInt(m[2]),
    BigInt(amount), 1n].flatMap(leb);
  const push = payload.length < 76 ? [payload.length]
    : payload.length <= 255 ? [0x4c, payload.length]
    : [0x4d, payload.length & 255, payload.length >> 8];
  return hexOf(new Uint8Array([0x6a, 0x5d, ...push, ...payload]));
}
export async function signWebRuneSend(packet, signer) {
  const s = packet && packet.runeSend;
  if (!packet || packet.version !== 5 || packet.chainId !== 'kat-testnet'
      || !s || packet.sighashType !== 0
      || !(packet.expiresAt > Date.now())
      || packet.expiresAt > Date.now() + 600000
      || !Array.isArray(packet.inputs) || !packet.inputs.length
      || packet.inputs.length > 50
      || !Array.isArray(packet.outputs)
      || ![3, 4].includes(packet.outputs.length)
      || !decodeTkatTaproot(signer.address)
      || !decodeTkatTaproot(s.destination || '')
      || s.destination === signer.address
      || !/^(0|[1-9]\d*)$/.test(String(s.amount || ''))
      || BigInt(s.amount) === 0n
      || BigInt(s.amount) > (1n << 128n) - 1n) {
    throw new Error('RUNE_SEND_BAD_PACKET');
  }
  const seen = new Set();
  let runeIn = 0n, inSum = 0;
  for (const i of packet.inputs) {
    const key = i.txid + ':' + i.vout;
    if (!/^[0-9a-f]{64}$/.test(i.txid || '')
        || !Number.isInteger(i.vout) || i.vout < 0 || seen.has(key)
        || i.address !== signer.address
        || !Number.isSafeInteger(i.amountSat) || i.amountSat <= 0
        || !/^(0|[1-9]\d*)$/.test(String(i.runeAmount ?? ''))) {
      throw new Error('RUNE_SEND_BAD_INPUT');
    }
    seen.add(key); inSum += i.amountSat; runeIn += BigInt(i.runeAmount);
  }
  if (runeIn < BigInt(s.amount)) throw new Error('RUNE_SEND_INSUFFICIENT_RUNES');
  const [op, dest, back, change] = packet.outputs;
  if (op.role !== 'opreturn' || op.amountSat !== 0
      || op.dataHex !== runeSendRunestoneHex(s.runeId, s.amount)
      || dest.role !== 'destination' || dest.address !== s.destination
      || dest.amountSat !== 330
      || back.role !== 'rune-change' || back.address !== signer.address
      || back.amountSat !== 330
      || (change && (change.role !== 'change'
        || change.address !== signer.address
        || !Number.isSafeInteger(change.amountSat)
        || change.amountSat < 330))) {
    throw new Error('RUNE_SEND_BAD_OUTPUTS');
  }
  const outSum = packet.outputs.reduce((t, o) => t + o.amountSat, 0);
  if (!Number.isSafeInteger(packet.feeSat) || packet.feeSat <= 0
      || packet.feeSat > 1000000 || inSum - outSum !== packet.feeSat) {
    throw new Error('RUNE_SEND_FEE_MISMATCH');
  }
  const signerScript = concat(new Uint8Array([0x51, 0x20]),
    decodeTkatTaproot(signer.address));
  const outputScripts = packet.outputs.map((o) => o.role === 'opreturn'
    ? bytesOfHex(o.dataHex)
    : concat(new Uint8Array([0x51, 0x20]), decodeTkatTaproot(o.address)));
  const unsignedTx = concat(
    u32le(2), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    u32le(0));
  const [shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs] =
    await Promise.all([
      concat(...packet.inputs.map((i) =>
        concat(bytesOfHex(i.txid).reverse(), u32le(i.vout)))),
      concat(...packet.inputs.map((i) => u64le(i.amountSat))),
      concat(...packet.inputs.map(() => varBytes(signerScript))),
      concat(...packet.inputs.map(() => u32le(0xfffffffd))),
      concat(...packet.outputs.map((o, n) =>
        concat(u64le(o.amountSat), varBytes(outputScripts[n])))),
    ].map(sha256));
  const sigs = [];
  for (let index = 0; index < packet.inputs.length; index++) {
    const msg = concat(
      new Uint8Array([0x00, 0x00]), u32le(2), u32le(0),
      shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs,
      new Uint8Array([0x00]), u32le(index));
    const sigHex = await signer.signSchnorr(
      await taggedHash('TapSighash', msg));
    if (!/^[0-9a-f]{128}$/.test(sigHex ?? '')) {
      throw new Error('SIGNER_BAD_OUTPUT');
    }
    sigs.push(bytesOfHex(sigHex));
  }
  const tx = concat(
    u32le(2), new Uint8Array([0x00, 0x01]), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    ...sigs.map((sig) => concat(new Uint8Array([0x01]), varBytes(sig))),
    u32le(0));
  const txid = hexOf((await sha256(await sha256(unsignedTx))).reverse());
  return Object.freeze({
    txHex: hexOf(tx), txid, chainId: 'kat-testnet', testnetOnly: true,
    phase: 'rune-send', action: 'rune-send',
    runeId: s.runeId, runeName: s.name || null, amount: String(s.amount),
    destination: s.destination, feeSat: packet.feeSat,
    runeChangeAmount: (runeIn - BigInt(s.amount)).toString(),
  });
}

/* MARKET signing for built-in web wallet (testnet only), same
   contract as extension market-psbt.js packet v4: seller sets
   price, buyer pays price + ceil(1.5%) fee to pinned recipient.
   list: seller 0x83 dummy-template PSBT; buy: verify seller sig
   over exact sale, sign buyer inputs, return txHex; cancel:
   canonical BIP340 proof. Caller must confirm with user first. */
export const MARKET_FEE_RECIPIENT = FORGE_FEE_RECIPIENT;
const marketScript = (addr) => {
  const p = decodeTkatTaproot(addr || '');
  if (!p) throw new Error('PSBT_BAD_OUTPUT_ADDRESS');
  return concat(new Uint8Array([0x51, 0x20]), p);
};
const marketOutScript = (o) => o.role === 'opreturn'
  ? bytesOfHex(o.dataHex) : marketScript(o.address);
function marketRunestoneHex(runeId, amount) {
  const m = /^(\d+):(\d+)$/.exec(runeId || '');
  if (!m || !/^\d+$/.test(String(amount))) throw new Error('PSBT_MARKET_RUNESTONE_MISMATCH');
  const leb = (n) => { const o = []; n = BigInt(n);
    do { let b = Number(n & 127n); n >>= 7n; if (n) b |= 128; o.push(b); } while (n); return o; };
  const payload = [22n, 0n, 0n, BigInt(m[1]), BigInt(m[2]), BigInt(amount), 0n]
    .flatMap(leb);
  const push = payload.length < 76 ? [payload.length]
    : payload.length <= 255 ? [0x4c, payload.length]
    : [0x4d, payload.length & 255, payload.length >> 8];
  return hexOf(new Uint8Array([0x6a, 0x5d, ...push, ...payload]));
}
function marketVsize(inputs, outputs) {
  const vl = (n) => n < 0xfd ? 1 : n <= 0xffff ? 3 : 5;
  let nonWit = 4 + vl(inputs.length) + inputs.length * 41 + vl(outputs.length) + 4;
  for (const o of outputs) {
    const sl = o.role === 'opreturn' ? o.dataHex.length / 2 : 34;
    nonWit += 8 + vl(sl) + sl;
  }
  let wit = 2;
  for (const i of inputs) wit += 66 + (i.sighashType ? 1 : 0);
  return Math.ceil((nonWit * 4 + wit) / 4);
}
async function marketSighash(inputs, outputs, index) {
  const input = inputs[index], hashType = input.sighashType || 0;
  if (![0, 0x83].includes(hashType)) throw new Error('PSBT_SIGHASH_NOT_ALLOWED');
  const parts = [new Uint8Array([0x00, hashType]), u32le(2), u32le(0)];
  if (!(hashType & 0x80)) {
    parts.push(...await Promise.all([
      concat(...inputs.map((i) => concat(bytesOfHex(i.txid).reverse(), u32le(i.vout)))),
      concat(...inputs.map((i) => u64le(i.amountSat))),
      concat(...inputs.map((i) => varBytes(marketScript(i.address)))),
      concat(...inputs.map(() => u32le(0xfffffffd))),
    ].map(sha256)));
  }
  if ((hashType & 3) !== 3) {
    parts.push(await sha256(concat(...outputs.map((o) =>
      concat(u64le(o.amountSat), varBytes(marketOutScript(o)))))));
  }
  parts.push(new Uint8Array([0x00]));
  if (hashType & 0x80) {
    parts.push(bytesOfHex(input.txid).reverse(), u32le(input.vout),
      u64le(input.amountSat), varBytes(marketScript(input.address)),
      u32le(0xfffffffd));
    const o = outputs[index];
    if (!o) throw new Error('PSBT_MARKET_SINGLE_OUTPUT_MISSING');
    parts.push(await sha256(concat(u64le(o.amountSat),
      varBytes(marketOutScript(o)))));
  } else parts.push(u32le(index));
  return taggedHash('TapSighash', concat(...parts));
}
export async function signWebMarket(params, signer) {
  const p = params || {}, a = p.asset || {};
  const fee = Number((BigInt(p.priceSat || 0) * 150n + 9999n) / 10000n);
  if (!['list', 'buy', 'cancel'].includes(p.action)
      || !signer || !decodeTkatTaproot(signer.address)
      || !Number.isSafeInteger(p.priceSat) || p.priceSat < 22000
      || p.marketFeeSat !== fee || fee < 330
      || !['inscription', 'rune'].includes(a.kind)
      || !/^[0-9a-f]{64}$/.test(a.txid || '')
      || !Number.isInteger(a.vout) || a.vout < 0
      || !Number.isSafeInteger(a.amountSat) || a.amountSat < 330
      || !decodeTkatTaproot(p.seller || '')) {
    throw new Error('PSBT_BAD_MARKET');
  }
  if ((p.action !== 'buy' && p.seller !== signer.address)
      || (p.action === 'buy' && p.buyer !== signer.address)) {
    throw new Error('PSBT_MARKET_NOT_OWNER');
  }
  if (p.action === 'cancel') {
    if (!/^[0-9a-f]{32}$/.test(p.listingId || '')
        || !/^[0-9a-f]{32}$/.test(p.nonce || '')
        || !(p.expiresAt > Date.now()) || p.expiresAt > Date.now() + 600000) {
      throw new Error('PSBT_BAD_MARKET_CANCEL');
    }
    const message = ['KATORDINALS MARKET CANCEL v1', 'chain:kat-testnet',
      'seller:' + p.seller, 'asset:' + a.kind + ':' + a.id,
      'outpoint:' + a.txid + ':' + a.vout, 'priceSat:' + p.priceSat,
      'marketFeeSat:' + p.marketFeeSat, 'listingId:' + p.listingId,
      'nonce:' + p.nonce, 'expiresAt:' + p.expiresAt].join('\n');
    const hash = await sha256(new TextEncoder().encode(message));
    const signatureHex = await signer.signSchnorr(hash);
    if (!/^[0-9a-f]{128}$/.test(signatureHex || '')
        || !(await verifySchnorr(decodeTkatTaproot(p.seller), hash,
          bytesOfHex(signatureHex)))) throw new Error('SIGNER_BAD_OUTPUT');
    return Object.freeze({ action: 'cancel', testnetOnly: true,
      signatureHex, message, listingId: p.listingId });
  }
  const inputs = p.psbt && p.psbt.inputs, outputs = p.psbt && p.psbt.outputs;
  if (!(p.listingExpiresAt > Date.now())
      || !Array.isArray(inputs) || !Array.isArray(outputs)
      || inputs.length < 2 || outputs.length < 3) {
    throw new Error('PSBT_BAD_MARKET_LAYOUT');
  }
  const assetIn = inputs[1], sellerOut = outputs[1], feeOut = outputs[2];
  if (assetIn.role !== 'asset' || assetIn.txid !== a.txid
      || assetIn.vout !== a.vout || assetIn.amountSat !== a.amountSat
      || assetIn.address !== p.seller || assetIn.sighashType !== 0x83
      || sellerOut.role !== 'seller-payment' || sellerOut.address !== p.seller
      || sellerOut.amountSat !== p.priceSat
      || feeOut.role !== 'market-fee' || feeOut.address !== MARKET_FEE_RECIPIENT
      || feeOut.amountSat !== fee) throw new Error('PSBT_BAD_MARKET_LAYOUT');
  const unsignedTx = concat(u32le(2), varint(inputs.length),
    ...inputs.map((i) => concat(bytesOfHex(i.txid).reverse(), u32le(i.vout),
      new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(outputs.length),
    ...outputs.map((o) => concat(u64le(o.amountSat), varBytes(marketOutScript(o)))),
    u32le(0));
  const kv = (k, v) => concat(varBytes(k), varBytes(v));
  if (p.action === 'list') {
    const d = inputs[0], assetOut = outputs[0];
    if (inputs.length !== 2 || outputs.length !== 3
        || d.role !== 'dummy-placeholder' || d.txid !== '0'.repeat(64)
        || d.vout !== 4294967295 || assetOut.role !== 'asset'
        || assetOut.address !== p.seller || assetOut.amountSat !== a.amountSat
        || p.psbt.feeSat !== 0) throw new Error('PSBT_BAD_MARKET_LAYOUT');
    const sellerSigHex = await signer.signSchnorr(
      await marketSighash(inputs, outputs, 1));
    if (!/^[0-9a-f]{128}$/.test(sellerSigHex || '')) throw new Error('SIGNER_BAD_OUTPUT');
    const psbt = concat(bytesOfHex('70736274ff'),
      kv(new Uint8Array([0x00]), unsignedTx), new Uint8Array([0x00, 0x00]),
      kv(new Uint8Array([0x01]),
        concat(u64le(a.amountSat), varBytes(marketScript(p.seller)))),
      kv(new Uint8Array([0x03]), u32le(0x83)),
      ...(/^[0-9a-f]{64}$/.test(signer.internalKeyHex || '')
        ? [kv(new Uint8Array([0x17]), bytesOfHex(signer.internalKeyHex))] : []),
      kv(new Uint8Array([0x13]),
        concat(bytesOfHex(sellerSigHex), new Uint8Array([0x83]))),
      new Uint8Array([0x00, 0x00, 0x00, 0x00]));
    return Object.freeze({ action: 'list', testnetOnly: true, sighashType: 0x83,
      signedPsbtBase64: b64Of(psbt), signedPsbtHex: hexOf(psbt),
      sellerSigHex, txHex: null });
  }
  const dummy = inputs[0], assetOut = outputs[0];
  if (dummy.role !== 'dummy' || dummy.address !== p.buyer
      || dummy.inscribed || dummy.locked
      || !Number.isSafeInteger(dummy.amountSat) || dummy.amountSat < 330
      || assetOut.role !== 'asset' || assetOut.address !== p.buyer
      || assetOut.amountSat !== dummy.amountSat + a.amountSat) {
    throw new Error('PSBT_BAD_MARKET_LAYOUT');
  }
  for (const i of inputs.slice(2)) {
    if (i.role !== 'payment' || i.address !== p.buyer || i.inscribed
        || i.locked || (i.sighashType || 0) !== 0) throw new Error('PSBT_BAD_MARKET_LAYOUT');
  }
  for (const o of outputs.slice(3)) {
    if (o.role === 'change' && o.address !== p.buyer) throw new Error('PSBT_CHANGE_NOT_OWNED');
    if (!['opreturn', 'change'].includes(o.role)) throw new Error('PSBT_BAD_MARKET_LAYOUT');
  }
  if (a.kind === 'rune') {
    const want = marketRunestoneHex(a.runeId || a.id, a.runeAmount);
    if (!outputs.some((o) => o.role === 'opreturn' && o.dataHex === want)) {
      throw new Error('PSBT_MARKET_RUNESTONE_MISMATCH');
    }
  } else if (outputs.some((o) => o.role === 'opreturn')) {
    throw new Error('PSBT_BAD_MARKET_LAYOUT');
  }
  const inSum = inputs.reduce((s, i) => s + i.amountSat, 0);
  const outSum = outputs.reduce((s, o) => s + o.amountSat, 0);
  const rate = p.feeRateSatPerVb;
  if (!(rate > 0) || inSum - outSum !== p.psbt.feeSat
      || p.psbt.feeSat !== Math.ceil(marketVsize(inputs, outputs) * rate - 1e-9)) {
    throw new Error('PSBT_FEE_MISMATCH');
  }
  if (!/^[0-9a-f]{128}$/.test(p.sellerSigHex || '')
      || !(await verifySchnorr(decodeTkatTaproot(p.seller),
        await marketSighash(inputs, outputs, 1), bytesOfHex(p.sellerSigHex)))) {
    throw new Error('PSBT_MARKET_SELLER_SIG_INVALID');
  }
  const sigs = [];
  for (let n = 0; n < inputs.length; n++) {
    if (n === 1) { sigs.push(concat(bytesOfHex(p.sellerSigHex), new Uint8Array([0x83]))); continue; }
    const s = await signer.signSchnorr(await marketSighash(inputs, outputs, n));
    if (!/^[0-9a-f]{128}$/.test(s || '')) throw new Error('SIGNER_BAD_OUTPUT');
    sigs.push(bytesOfHex(s));
  }
  const tx = concat(u32le(2), new Uint8Array([0x00, 0x01]),
    unsignedTx.slice(4, -4),
    ...sigs.map((s) => concat(new Uint8Array([0x01]), varBytes(s))), u32le(0));
  const txid = hexOf((await sha256(await sha256(unsignedTx))).reverse());
  return Object.freeze({ action: 'buy', testnetOnly: true, txHex: hexOf(tx),
    txid, sellerSigHex: p.sellerSigHex, feeSat: p.psbt.feeSat });
}

/* KATLAS VISITING / PRESENCE signing for the built-in web
   wallet (testnet only). Canonical BIP340 proofs, byte-for-
   byte the texts of src/katlas-presence.js (the gateway
   rebuilds them from the fields and requires an exact match;
   tests cross-check). Actions:
   - join:    the character owner's wallet binds an ephemeral
              session address; heartbeats are session-signed.
   - access:  plot owner sets Open / Invite only / Closed.
   - invite:  plot owner issues a visit pass (guest = 'any',
              a tkat address, or a character inscription id).
   - revoke:  plot owner revokes an invite by nonce.
   - kick:    plot owner removes a citizen from their plot.
   - ghost-join: a wallet with NO citizen signs for itself to
              walk as a Guest Ghost (the gateway refuses if the
              wallet owns a citizen — no downgrading).
   - kick-guest: plot owner removes a Guest Ghost (keyed by
              the guest's wallet address) from their plot.
   Nothing here moves funds or touches the chain; every proof
   is an off-chain statement the gateway verifies + relays.
   Caller must confirm with the user first. */
const PRESENCE_INSCRIPTION_RE = /^[0-9a-f]{64}i\d+$/;
export function presenceMessageFor(p) {
  if (!p || typeof p !== 'object') return null;
  if (p.action === 'join') {
    if (!PRESENCE_INSCRIPTION_RE.test(p.character || '')
        || !decodeTkatTaproot(p.address || '')
        || !decodeTkatTaproot(p.session || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS PRESENCE JOIN v1', 'chain:kat-testnet',
      'character:' + p.character, 'address:' + p.address,
      'session:' + p.session, 'ts:' + p.ts].join('\n');
  }
  if (p.action === 'access') {
    if (!Number.isInteger(p.plot) || p.plot < 0
        || p.plot >= 100000000
        || !['open', 'invite', 'closed'].includes(p.access)
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS VISITING ACCESS v1', 'chain:kat-testnet',
      'plot:' + p.plot, 'access:' + p.access,
      'ts:' + p.ts].join('\n');
  }
  if (p.action === 'invite') {
    if (!Number.isInteger(p.plot) || p.plot < 0
        || p.plot >= 100000000
        || !(p.guest === 'any' || decodeTkatTaproot(p.guest || '')
          || PRESENCE_INSCRIPTION_RE.test(p.guest || ''))
        || !Number.isSafeInteger(p.expiresAt)
        || !/^[0-9a-f]{32}$/.test(p.nonce || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS VISITING INVITE v1', 'chain:kat-testnet',
      'plot:' + p.plot, 'guest:' + p.guest,
      'expiresAt:' + p.expiresAt, 'nonce:' + p.nonce,
      'ts:' + p.ts].join('\n');
  }
  if (p.action === 'revoke') {
    if (!Number.isInteger(p.plot) || p.plot < 0
        || p.plot >= 100000000
        || !/^[0-9a-f]{32}$/.test(p.inviteNonce || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS VISITING REVOKE v1', 'chain:kat-testnet',
      'plot:' + p.plot, 'inviteNonce:' + p.inviteNonce,
      'ts:' + p.ts].join('\n');
  }
  if (p.action === 'kick') {
    if (!Number.isInteger(p.plot) || p.plot < 0
        || p.plot >= 100000000
        || !PRESENCE_INSCRIPTION_RE.test(p.character || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS VISITING KICK v1', 'chain:kat-testnet',
      'plot:' + p.plot, 'character:' + p.character,
      'ts:' + p.ts].join('\n');
  }
  if (p.action === 'ghost-join') {
    /* a wallet with NO citizen signs for ITSELF — the signer
     * must equal p.address (checked in signWebPresence) */
    if (!decodeTkatTaproot(p.address || '')
        || !decodeTkatTaproot(p.session || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS PRESENCE GHOST JOIN v1', 'chain:kat-testnet',
      'address:' + p.address, 'session:' + p.session,
      'ts:' + p.ts].join('\n');
  }
  if (p.action === 'kick-guest') {
    if (!Number.isInteger(p.plot) || p.plot < 0
        || p.plot >= 100000000
        || !decodeTkatTaproot(p.guest || '')
        || !Number.isSafeInteger(p.ts)) return null;
    return ['KATLAS VISITING GUEST-KICK v1', 'chain:kat-testnet',
      'plot:' + p.plot, 'guest:' + p.guest,
      'ts:' + p.ts].join('\n');
  }
  return null;
}
export async function signWebPresence(params, signer) {
  const p = params || {};
  if (!signer || !decodeTkatTaproot(signer.address || '')) {
    throw new Error('PRESENCE_NO_SIGNER');
  }
  /* join is signed by the character owner's own key; ghost-join
   * by the guest wallet's own key; the visiting statements by
   * the plot owner's key — in every case the connected account
   * must be that signer. */
  if (((p.action === 'join' || p.action === 'ghost-join')
        && p.address !== signer.address)
      || (['access', 'invite', 'revoke', 'kick',
        'kick-guest'].includes(p.action)
        && p.owner !== undefined && p.owner !== signer.address)) {
    throw new Error('PRESENCE_NOT_OWNER');
  }
  const message = presenceMessageFor(p);
  if (message === null) throw new Error('PRESENCE_BAD_PARAMS');
  const hash = await sha256(new TextEncoder().encode(message));
  const signatureHex = await signer.signSchnorr(hash);
  if (!/^[0-9a-f]{128}$/.test(signatureHex || '')
      || !(await verifySchnorr(decodeTkatTaproot(signer.address),
        hash, bytesOfHex(signatureHex)))) {
    throw new Error('SIGNER_BAD_OUTPUT');
  }
  return Object.freeze({ action: p.action, testnetOnly: true,
    signatureHex, message });
}
