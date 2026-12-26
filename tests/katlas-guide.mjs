// KATLAS beginner guided claim ("Claim a Plot") static tests —
// the built single-file portal carries the guided flow next to
// the untouched map flow: prominent entry button, three steps,
// honest price card, plain-language progress, success/pending
// states, recovery finish, taken-mid-flow reroute. Behaviour
// (pool ordering, live claim, reconciliation) is proven by the
// harness in katlas-guide-proof-2026-12-26. Run:
// node tests/katlas-guide.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');

const kb = idx.indexOf('BEGIN GENERATED KATLAS JS');
const ke = idx.indexOf('END GENERATED KATLAS JS');
assert.ok(kb > 0 && ke > kb, 'KATLAS JS block present');
const kjs = idx.slice(kb, ke);

/* Entry points: KATLAS tab button + wallet Plots empty state. */
assert.equal(idx.split('id="ka-guide-open"').length - 1, 1, 'guide open button once');
assert.ok(idx.includes('Claim a Plot — guided, step by step'), 'guide button label');
assert.ok(idx.includes('id="ka-guide"') && idx.includes('id="ka-guide-body"'), 'guide section present');
{
  const emptyAt = idx.indexOf('No KATLAS plots owned by this wallet yet');
  assert.ok(emptyAt > 0, 'wallet plots empty state present');
  const after = idx.slice(emptyAt, emptyAt + 1600);
  assert.ok(after.includes('Claim a Plot — guided, step by step'),
    'wallet plots empty state carries the guided claim button');
  assert.ok(after.includes('__katKatlas') && after.includes('guide'),
    'wallet button opens the guide via __katKatlas.guide');
}
console.log('ok guide entry points (tab + wallet empty state)');

/* Step 1: three ways to pick, pick-for-me default. */
for (const s of ['Pick for me', 'Choose from a list', 'Pick on the map',
    'Show me another', 'This one — continue', 'Choose this plot',
    "Here's a free plot picked for you:",
    'The free plots closest to the city centre:',
    'Right by the city centre — the Genesis District, where KATLAS began.',
    'One ring out from the city centre.',
    'rings out from the city centre.']) {
  assert.ok(kjs.includes(s), 'step 1 copy missing: ' + s);
}
assert.ok(kjs.includes('function guidePool'), 'pool builder present');
assert.ok(kjs.includes('idx.registry.has(n)'), 'pool excludes confirmed claims');
assert.ok(kjs.includes('idx.pending.has(n)'), 'pool excludes pending claims');
assert.ok(kjs.includes('unlockedCountAt(idx.height)'), 'pool bounded by unlock height');
console.log('ok guide step 1 (pick)');

/* Step 2: one honest price card before any wallet prompt. */
for (const s of ['Claim fee: 1 KAT', 'Writing it on the chain: ~',
    'Network fee: ~', 'Postage: ', 'Total: ~',
    'Estimate — the network fee part can move a little',
    "You'll be asked to approve 2 times — that's normal, both are needed to put your name on the plot.",
    'Connect wallet', 'Get testnet KAT', 'Check again', 'Try again',
    'The faucet gives 10 free test KAT, once a day.']) {
  assert.ok(kjs.includes(s), 'step 2 copy missing: ' + s);
}
assert.ok(kjs.includes('function guideEstimate'), 'estimate fn present');
assert.ok(kjs.includes('estimateInscribe'), 'estimate uses the FORGE estimator');
assert.ok(kjs.includes('feeSelection'), 'estimate uses the live FORGE fee selection');
assert.ok(kjs.includes('FEE_SAT + est.totalSat'), 'total = claim fee + FORGE estimate');
console.log('ok guide step 2 (price card)');

/* Step 3: plain-language progress + success/pending/failure. */
for (const s of ['Step 1 of 2 — reserving your plot…',
    'Step 2 of 2 — putting your name on it…',
    'Your claim is in line', 'is yours',
    "that's your receipt. ", 'See it in my wallet', 'Build on it',
    'Enter the city here', 'Claim another plot',
    'Finish my claim', 'was just taken',
    "someone else's claim is in line for it.",
    'someone claimed it first.',
    'never the claim fee again']) {
  assert.ok(kjs.includes(s), 'step 3 copy missing: ' + s);
}
console.log('ok guide step 3 (progress + outcomes)');

/* Safety: same FORGE flow + recovery guard as the map claim;
 * no jargon words in the guided block; map flow untouched. */
const gb = kjs.indexOf('function openGuide');
const ge = kjs.indexOf('function renderCharPickers');
assert.ok(gb > 0 && ge > gb, 'guided block located');
const gjs = kjs.slice(gb, ge);
/* Jargon guard at copy level: strip block comments, then no
 * user-facing string in the guided block may carry the chain
 * words a beginner should never meet here. (FORGE stage
 * constants like COMMIT_CONFIRMED are code, not copy, and are
 * never rendered — the guide translates them into the plain
 * step lines asserted above.) */
const gCopy = gjs.replace(/\/\*[\s\S]*?\*\//g, '');
for (const banned of ['UTXO', 'envelope', 'commit tx', 'reveal tx',
    'commit transaction', 'reveal transaction']) {
  assert.ok(!gCopy.includes(banned),
    'guided copy must stay jargon-free: ' + banned);
}
assert.ok(gjs.includes('__katForge.prepare') && gjs.includes('signAndBroadcast'),
  'guide runs the same FORGE flow');
assert.ok(gjs.includes('extraServiceFeeSat: FEE_SAT'), 'guide pays the same 1 KAT claim fee');
assert.ok(gjs.includes('forgeRecovery()'), 'guide honours the funded-recovery guard');
assert.ok(kjs.includes('Claim this Plot — 1 KAT + inscription/network'),
  'map claim button unchanged');
assert.ok(kjs.includes('RETRY REVEAL ONLY — finish funded claim'),
  'map recovery path unchanged');
assert.ok(kjs.includes('guide: { open: openGuide'), 'guide exported for wallet/tests');
console.log('ok guide safety (same FORGE flow, recovery guard, map flow intact)');

console.log('PASS katlas-guide');
