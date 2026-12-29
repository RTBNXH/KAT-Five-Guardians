#!/usr/bin/env node
/* KAT-2026-002 Phase G soak probe (read-only, small).
 * Polls gateway1/2/3 /status + /witness at a polite interval and
 * asserts: chain=test, canonical genesis, tip agreement (same
 * height => same hash; height gap <= 5), peers >= 2 on primary.
 * STOP conditions mirror the locked operating instructions:
 * peers < 2, disagreement, or lag > 5 exits non-zero immediately.
 * This is a short soak script, not the 72h Phase 2 soak.
 * Usage: node tools/phase-g-soak.mjs [--rounds N] [--interval-sec S]
 * Defaults: 3 rounds, 20s apart. No writes, no broadcast. */
const GENESIS =
  '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const GATEWAYS = [
  'https://gateway.8ie8ieengine.xyz',
  'https://gateway2.8ie8ieengine.xyz',
  'https://gateway3.8ie8ieengine.xyz',
];
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i === -1 ? dflt : Number(args[i + 1]);
};
const rounds = opt('--rounds', 3);
const intervalSec = opt('--interval-sec', 20);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'KAT-PhaseG-Soak/1.0' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
  return res.json();
}

let failures = 0;
for (let round = 1; round <= rounds; round++) {
  const statuses = [];
  for (const base of GATEWAYS) {
    const s = await getJson(base + '/status');
    statuses.push({ base, ...s });
  }
  const [primary, ...secondaries] = statuses;
  const problems = [];
  for (const s of statuses) {
    if (s.chain !== 'test') problems.push(s.base + ' chain!=test');
    if (s.genesisHash !== GENESIS)
      problems.push(s.base + ' genesis mismatch');
    if (!Number.isInteger(s.height))
      problems.push(s.base + ' height not integer');
  }
  if (!(primary.peers >= 2))
    problems.push('primary peers<2: ' + primary.peers);
  for (const s of secondaries) {
    const gap = Math.abs(s.height - primary.height);
    if (gap > 5) problems.push(s.base + ' height gap ' + gap);
    if (s.height === primary.height
        && s.bestHash !== primary.bestHash)
      problems.push(s.base + ' same-height hash disagreement');
    const lag = s.indexerLag ?? (s.height - s.indexerHeight);
    if (lag > 5) problems.push(s.base + ' indexer lag ' + lag);
  }
  const summary = statuses.map((s) =>
    `${s.base.split('//')[1]} h${s.height} peers${s.peers} `
    + `insc${s.inscriptionCount ?? s.inscriptions}`).join(' | ');
  if (problems.length) {
    failures++;
    console.log(`round ${round} STOP: ${problems.join('; ')}`);
    console.log('  ' + summary);
    break;
  }
  console.log(`round ${round} OK ${summary} `
    + `hash ${primary.bestHash.slice(0, 12)}…`);
  if (round < rounds) await sleep(intervalSec * 1000);
}
console.log(failures
  ? 'phase-g-soak: FAIL (stop condition hit)'
  : `phase-g-soak: PASS ${rounds} rounds (short soak only; `
    + '72h Phase 2 soak still open)');
process.exit(failures ? 1 : 0);
