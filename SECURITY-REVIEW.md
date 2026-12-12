# Security Review
Read-only by default. No keys/seeds/custody/signing/broadcast. No public admin RPC; bridge URL operator-configured, production needs server-side gateway + CORS + rate limits + CSP. External data validated, rendered via textContent (no innerHTML with external data in portal/inscription). Monitoring != consensus security; SENTINEL never claims attack prevention. Secret scan run before delivery (see readiness report). On-chain state writes blocked pending explicit authorization.


## Senior-review corrections (2026-12-12)
- Verification pipeline: UNAVAILABLE/SOURCE_IDENTIFIED/RESPONSE_VALIDATED/NETWORK_VERIFIED/CORROBORATED/STALE/CONFLICTING carried adapter->state->reporting; VERIFIED only on verified network identity; mock never verified.
- Network identity: no hardcoded environment; UNVERIFIED until genesis hash/chain id matches operator-configured trusted value (config slot, no invented values) and chain is allowlisted; mismatch = CONFLICTING, rejected.
- Gateway trust: ?bridge= is user-controlled = LOCAL DEV label only. Production mode requires HTTPS, host allowlist, chain allowlist, rejects private/local destinations; invalid config never fetches. Per-endpoint schema validation retained.
- CSP: portal ships a Content-Security-Policy meta (default-src 'self'; connect-src self/https/local-dev loopback). Production deployment must serve CSP + CORS restricted to the portal origin on the gateway, and tighten connect-src to the allowlisted gateway host.
- SENTINEL anomaly severity/confidence separate from guardian health; CRITICAL preserved to King view.
- FORGE subsystemHealth / capabilityReadiness / authorization reported as separate dimensions.
