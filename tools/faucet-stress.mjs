// Deterministic faucet drain/Sybil/exhaustion/replay stress.
// Simulation only; no real funds, keys, signing, or broadcast.
import { TestnetFaucet, demoVaultUtxos, simulatedSigner } from '../src/faucet.js';

const addr = (i) => 'kat1' + String(i).padStart(24, '0').replace(/1/g, 'q');
export function runFaucetStress() {
  const t0 = 1700000000000;
  // Sybil drain: 500 identities/IPs/addresses, one day.
  const f = new TestnetFaucet({ utxos: demoVaultUtxos(), signer: simulatedSigner });
  let dispensed = 0; const codes = {};
  for (let i = 0; i < 500; i++) {
    const r = f.request({ address: addr(i), identityKey: 'id-' + i + '-xxxx',
      ipKey: 'ip-' + i + '-xxxx', nonce: 'nonce-' + i + '-xxxx', now: t0 + i });
    codes[r.code] = (codes[r.code] || 0) + 1;
    if (r.ok) dispensed++;
  }
  const sybil = { attempts: 500, dispensed, codes,
    dispensedSat: f.status().dispensedSat, supplyCapSat: f.status().supplyCapSat };
  // Replay: same nonce 50x.
  const f2 = new TestnetFaucet({ utxos: demoVaultUtxos(), signer: simulatedSigner });
  let replayAccepted = 0;
  for (let i = 0; i < 50; i++) {
    const r = f2.request({ address: addr(900 + i), identityKey: 'id-r' + i + '-xx',
      ipKey: 'ip-r' + i + '-xx', nonce: 'same-nonce-xxxx', now: t0 + i * 90000000 });
    if (r.ok && i > 0) replayAccepted++;
  }
  // Exhaustion: tiny vault, signer throws after first.
  let calls = 0;
  const f3 = new TestnetFaucet({ config: { supplyCapSat: 30000, windowCapSat: 30000 },
    utxos: demoVaultUtxos('kat-regtest', 2, 15000),
    signer: (p) => { calls++; if (calls > 1) throw new Error('boom'); return simulatedSigner(p); } });
  const ex = [];
  for (let i = 0; i < 5; i++) ex.push(f3.request({ address: addr(700 + i),
    identityKey: 'id-e' + i + '-xx', ipKey: 'ip-e' + i + '-xx',
    nonce: 'nonce-e' + i + '-xx', now: t0 + i * 90000000 }).code);
  // Mainnet / malformed flood: never throws.
  let crashes = 0, mainnetAccepted = 0;
  for (let i = 0; i < 200; i++) {
    try {
      const r = f.request(i % 2 ? { chain: 'kat-mainnet', address: addr(i),
        identityKey: 'id-mxxxx', ipKey: 'ip-mxxxx', nonce: 'nonce-m' + i + 'xx', now: t0 }
        : [null, 42, 'x', {}, { address: 1 }][i % 5]);
      if (r.ok) mainnetAccepted++;
    } catch { crashes++; }
  }
  const pass = dispensed <= 50 && sybil.dispensedSat <= sybil.supplyCapSat &&
    replayAccepted === 0 && crashes === 0 && mainnetAccepted === 0 &&
    ex[0] === 'DISPENSED_SIMULATION' && ex.slice(1).every(c => c !== 'DISPENSED_SIMULATION');
  return Object.freeze({ pass, sybil, replayAccepted, exhaustion: ex, crashes, mainnetAccepted });
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runFaucetStress();
  console.log(JSON.stringify(r, null, 1));
  console.log(r.pass ? 'FAUCET STRESS PASS' : 'FAUCET STRESS FAIL');
  if (!r.pass) process.exit(1);
}
