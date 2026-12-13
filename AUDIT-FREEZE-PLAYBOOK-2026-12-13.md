# Audit-Freeze Playbook — 2026-12-13

Execution playbook covering three items: pinning the frozen release tag,
preparing the public gateway rollout plan, and locking in responses for
external auditor Q&A.

**Status at time of writing:** documentation only. No tag has been
published, no gateway deployed, and no mainnet route opened by this
playbook. Mainnet remains strictly gated pending independent external
audit sign-off and DeWayn's explicit go-ahead.

**Frozen baseline:** commit `183fd3c` — 113/113 core deterministic
harness tests, 142/142 portal/site integrity checks.
**Audit documentation:** commit `7370c80` (SECURITY.md,
EXTERNAL-AUDIT-HANDOFF-2026-12-13.md, README link), sitting ahead of
the frozen baseline on HEAD so zero source files changed after the
test runs.

---

## 1. Publishing the Frozen Release Tag (`audit-freeze-183fd3c`)

Because commit `7370c80` sits on HEAD with the audit documentation,
tagging the older commit `183fd3c` preserves an exact, immutable
reference to the code baseline that passed 113/113 core tests and
142/142 site checks.

### Option A: GitHub Web UI (Zero-CLI Path)

1. Open the repository on GitHub and click **Releases** on the
   right-hand sidebar, then click **Draft a new release**.
2. Click **Choose a tag**, type `audit-freeze-183fd3c`, and select
   **Create new tag: audit-freeze-183fd3c on publish**.
3. Open the **Target** dropdown next to the tag box, switch from
   `main` to **Recent commits**, and select `183fd3c` (do not leave
   it on `7370c80`).
4. Title the release
   `audit-freeze-183fd3c — Pre-Audit Frozen Baseline`, link to
   [EXTERNAL-AUDIT-HANDOFF-2026-12-13.md](EXTERNAL-AUDIT-HANDOFF-2026-12-13.md)
   and [SECURITY.md](SECURITY.md) in the release notes, check
   **Set as a pre-release** (since mainnet remains gated behind audit
   sign-off), and click **Publish release**.

### Option B: Local Git CLI (Annotated Tag)

If an annotated Git tag stored directly in the object database is
preferred before drafting the release:

```sh
git tag -a audit-freeze-183fd3c 183fd3c -m "Pre-audit frozen baseline (113/113 core, 142/142 site)"
git push origin audit-freeze-183fd3c
```

Once pushed, select `audit-freeze-183fd3c` from the existing tags
dropdown in GitHub Releases and publish.

---

## 2. Public Gateway Deployment & Host Call Plan (Gated Post-Audit)

No gateway endpoint or mainnet route goes live until external audit
sign-off and DeWayn's explicit go-ahead. When the host call is made,
deploy in three controlled stages rather than exposing the full stack
at once:

| Stage | Scope & Exposure | Mandatory Gate Criteria |
|---|---|---|
| Stage 1: Read-Only Scrying Gateway (Nexus) | Expose read-only provenance and state queries behind a reverse proxy with strict rate limits, TLS termination, and request size caps. Zero write/relay endpoints open. | External audit report cleared (0 unfixed Critical/High findings); Nexus stasis quarantine verified against simulated upstream desync. |
| Stage 2: Hardened P2P/Mempool Edge (Pulse + Forge) | Open public peer relay and transaction ingress with Pulse connection limits, per-IP/subnet rate throttles, and Forge UTXO-weight fee escalation active. | Stage 1 clean for 72+ hours; slow-loris socket timeouts and distributed slow-drip Sybil thresholds verified on live staging traffic. |
| Stage 3: Bridge Exit & Mainnet Activation (Sovereign + Sentinel) | Enable cross-chain bridge burn/exit verification and full mainnet consensus participation. | Multi-day staging soak complete; operator halt/reset keys stored in hardware/offline custody; automated alerting wired to Sovereign latch triggers. |

---

## 3. External Auditor Q&A Prep

External reviewers typically probe the gap between clean deterministic
simulations and messy production conditions. Keep these five concise
technical answers ready:

### Q1: Why are the audit docs on `7370c80` while the release tag points to `183fd3c`?

**Answer:** `183fd3c` is the exact source revision verified by the
113/113 core harness and 142/142 site suite. Adding SECURITY.md and
EXTERNAL-AUDIT-HANDOFF-2026-12-13.md in `7370c80` ensures zero source
files changed after test execution while giving reviewers full
documentation in the repository.

### Q2: How do you prevent a slow-drip Sybil attack where hundreds of IPs send spam just below Pulse's per-peer threshold?

**Answer:** Pulse enforces per-peer boundary rate limits and immediate
quarantine for overt floods, while Forge provides the economic
backstop at the aggregate mempool level — scaling required fees by
UTXO density (200 sat/B under flood pressure) so distributed dust
becomes cost-prohibitive even if individual peers stay under
connection throttles.

### Q3: Can an attacker bounce traffic up and down to trap Forge in a high-fee state and lock out normal users?

**Answer:** Fee-floor hysteresis and decay tuning are explicitly
flagged in the audit scope
([EXTERNAL-AUDIT-HANDOFF-2026-12-13.md](EXTERNAL-AUDIT-HANDOFF-2026-12-13.md)).
Auditors are invited to verify the decay curve parameters so
legitimate baseline transactions recover promptly once UTXO-weight
congestion subsides.

### Q4: What stops a bug or recovery routine from accidentally clearing a Sovereign solvency halt or Nexus stasis lock?

**Answer:** Halts are implemented as one-way latches in state.
Automated recovery paths in Pulse and Nexus are isolated from clearing
Sovereign halt flags — verified in `183fd3c` where concurrent
multi-ministry recovery storms produced 0 unauthorized latch clears.
Only an explicit, authenticated operator reset clears a latched state.

### Q5: If a node loses power or restarts mid-attack, do quarantined peers, burned nullifiers, and latched halts persist?

**Answer:** Burned UTXO nullifiers and spend-set locks are committed
to persistent chain/bridge state so restarts cannot re-enable spent
bridge inputs. For production gateway deployment, persistent storage
and startup checks for active Sovereign halt flags are also required,
so a reboot never defaults to an unlocked green state
(UNKNOWN = no green).

---

## Next step

Once the `audit-freeze-183fd3c` tag is published in GitHub Releases,
confirm here; then review incoming auditor feedback or stage the host
setup per Section 2. Nothing in this playbook authorizes a tag,
deployment, or mainnet activation by itself — each remains DeWayn's
explicit call.
