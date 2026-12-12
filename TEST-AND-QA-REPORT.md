# Test and QA Report
node tests/run.mjs — 47 tests passed (2026-12-12, after senior-review corrections): state normalization (unknown/healthy/stale/down/degraded/no-source), engine independence, fusion ready/locked/defensive-honesty/advance-interrupt-reverse, ownership policies, renderer selection + quality, asset contract, snapshot validation, sentinel thresholds, unavailable/invalid/unreachable adapters, guardian refresh with mock-labeled data. Not tested: live regtest integration (nothing running), real mobile Safari/Android, Babylon Tier C load, DeWayn lion models. Mocks never presented as live.


Senior-review correction coverage: source-present-but-unverified not VERIFIED, wrong genesis CONFLICTING, matching genesis NETWORK_VERIFIED, corroboration conflict, CRITICAL SENTINEL severity preserved to King view, stale verification, mock never verified, untrusted gateway/invalid chain rejected in production, rejected config never fetches, FORGE health/capability/authorization dimensions, empty decision queue.

Exact test output (2026-12-12):

```
ok normalize unknown
ok normalize healthy
ok normalize stale
ok normalize down vs degraded
ok no source never healthy
ok engine independence
ok fusion ready
ok fusion locked unconfigured ownership
ok fusion locked unhealthy
ok defensive never fakes healthy
ok fusion advance/interrupt/reverse
ok single wallet policy
ok renderer selection
ok quality
ok asset contract placeholders
ok snapshot validation
ok sentinel anomaly thresholds
ok unavailable adapter honest
ok bridge adapter invalid response
ok bridge adapter unreachable
ok refresh guardians mock-labeled
ok governance invariants hold
ok princess unassigned inactive no rights
ok princess proposal never applies
ok king ultimate sovereign coordinates
ok report format + observation vs recommendation
ok privileged recommendation requires authorization
ok report validation
ok aggregation to king view
ok source present but network unverified is not VERIFIED
ok wrong chain identity rejected as CONFLICTING
ok matching genesis verifies network
ok conflicting responses corroborate to CONFLICTING
ok critical SENTINEL anomaly stays CRITICAL in King view
ok stale data verification becomes STALE
ok mock source never verified
ok untrusted gateway URL rejected in production
ok invalid chain selection rejected
ok rejected gateway config never fetches
ok FORGE dimensions separate in report
ok empty decision queue
47 tests passed
```
