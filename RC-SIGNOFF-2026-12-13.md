# RC Sign-Off — KAT / KATORDINALS Full-Stack Super Stress (2026-12-13)

## Verdict

- **GO** — Release Candidate for pre-audit freeze / external audit handoff.
- **NO-GO** — mainnet, store release, live relay, live daemon, physical
  hardware signing. Every live-environment gate below remains
  **BLOCKED** and fail-closed; nothing live was faked or claimed.

Baseline entering the run: guardians tests 124/124, site 144/144;
wallet `npm test` green. Frozen audit baseline `183fd3c` untouched
historically; this run is a post-freeze hardening commit candidate.
Parent pushes after independent verify; this report was not pushed
by the harness run itself.

## Combined harness

`tools/rc-super-stress.mjs` (guardians repo, imports the sibling
wallet repo; wallet regression wrapper `tests/rc-super-stress.mjs`
wired into `npm test`, skips honestly if sibling absent).
Deterministic: two `--json` runs byte-identical.

| Section | Cases | Rejected/contained | Accepted | Crashes |
|---|---:|---:|---:|---:|
| origin-spoof | 34 | 34 | 0 | 0 |
| handshake | 13 | 13 | 0 | 0 |
| fuzz (wire 800 + PSBT 1000 + cross-chain) | 1805 | 1805 | 0 | 0 |
| bridge-replay | 54 | 54 | 0 | 0 |
| chaos (60 episodes × 5 nodes) | 3 gates | 3 | 0 | 0 |
| privilege | 33 | 33 | 0 | 0 |
| stasis | 16 | 16 | 0 | 0 |
| red-team | 50 | 50 | 0 | 0 |
| **Total** | **2008** | **2008** | **0** | **0** |

Zero silent substitutions (mutated PSBT accepted only with a
different render hash), zero unauthorized approvals, zero
cross-chain acceptance, zero seed/key bleed, Nexus stasis latched
until authenticated operator reset in every drill.

## Red-team matrix (parent-directed vectors)

| Vector | Result |
|---|---|
| Daemon/IPC spoof packets (mainnet binding, null transport, secret telemetry, unknown kind, spoofed header) | PASS — all rejected |
| Partition / out-of-order delivery | PASS — 60/60 episodes converged, 0 diverged |
| Mempool flood (20 proof-less flood peers, 500 dust vs 50 native) | PASS — 20/20 shed latched, native 50/50 confirmed, data loss 0 |
| Conflicting tips | PASS — both nodes on heavier valid tip |
| Portal injection / DOM tampering | PASS — no innerHTML/eval/document.write sinks, CSP frame-src/object-src none |
| WebSocket hijack | PASS — no WebSocket surface exists; ws/wss/non-allowlist gateway = UNKNOWN, zero fetch |
| Origin session termination | PASS — revoke kills authorize + provider exposure |
| HAL fuzz / rogue change / dust / malformed hardware bytes | PASS — parser rejects, 0 reports reach simulated device |
| Seed unreachable via postMessage | PASS — seed methods unknown, web-layer keygen forbidden, export forbidden, nothing serialized |
| Forced stasis reset without operator auth | PASS — 7 unsigned/truthy attempts rejected, latch held |

## Findings found and fixed (reproduced first: 22 accepted attacks)

1. **Origin normalization leniency (wallet, Medium).**
   `normalizeOrigin` accepted case variants, whitespace, path,
   query, fragment, backslash, and explicit `:443` forms of
   allowlisted origins via URL-parser reduction — contradicting the
   byte-exact claim (WalletConnect layer already byte-checked;
   handshake/vault did not). Fix: strict serialized-origin shape in
   `extension/src/origin.js`; only one trailing slash tolerated
   (dApp metadata), reduced away. 11 harness cases now reject.
2. **Nested IPC smuggling (wallet, Medium).**
   `validateIpcMessage` scanned only top-level params keys; nested
   `privateKey`/`seedPhrase`/`mnemonic`/`confirmed`/`userApproved`/
   `__proto__` passed validation. Fix: bounded recursive scan
   (depth 8, 512 nodes) in `extension/src/ipc.js` and the same in
   `provider/katordinals-provider.js`. Error code aligned to the
   established `PAGE_CANNOT_CONFIRM` after a suite regression caught
   the rename.
3. **Nested consensus-attempt evasion (guardians, Low/Medium).**
   `detectConsensusAttempt` scanned only top-level keys; nested or
   method/type-valued attempts (`{method:'submitBlock'}`,
   `{nested:{freeze:true}}`) were stripped by the allowlist but did
   not trip the latched halt. Fix: bounded recursive scan
   (depth 6, 256 nodes) incl. method/type/action values in
   `src/sovereign-bridge.js`; bridge pipeline now HALTS on nested
   attempts, asserted in harness.

No Critical/High findings. No other code changes.

## Suite re-runs after fixes (zero regressions)

- Guardians: `node tests/run.mjs` **124/124**;
  `node website/check-site.mjs` **144 ok**.
- Wallet: `npm test` **exit 0** — run 8/8, adversarial matrix 16/16,
  core/HAL/WC 7/7, broadcast simulation PASS, portal-integration 4/4,
  WebHID 6/6, handshake 6/6, PSBT barrier 9/9, PSBT+WebHID stress
  (160 honest signed, 2288 anomalies rejected, 0 device bytes),
  WalletConnect transport 8/8, keystore-unlock 9/9, final-audit 3/3,
  rc-super-stress 1/1.
- Secret scan: clean (only `'x'` test vectors match).

## BLOCKED gates (explicit, fail-closed)

| Gate | Status |
|---|---|
| Live regtest daemon binary + boot | BLOCKED — no binary on this machine |
| Live Reown/WalletConnect relay projectId | BLOCKED — operator build config |
| Physical WebHID devices (Ledger/SecuX/KeepKey/SafePal) | BLOCKED — simulated only |
| Production keystore/unlock popup wiring | BLOCKED — design + core only |
| Real-browser extension test | BLOCKED — not run |
| Gateway hosting deployment | BLOCKED — operator host authorization |
| External audit sign-off | BLOCKED — gates mainnet/store |
| Eligibility nulls / Princess / final lion models | Operator decisions, untouched |

## Changed files (parent to verify + push)

Guardians: `tools/rc-super-stress.mjs` (new),
`src/sovereign-bridge.js`, `RC-SIGNOFF-2026-12-13.md` (new),
README link.
Wallet: `extension/src/origin.js`, `extension/src/ipc.js`,
`provider/katordinals-provider.js`, `tests/rc-super-stress.mjs`
(new), `package.json` test wiring, README link.
