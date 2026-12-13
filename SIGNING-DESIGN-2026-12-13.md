# Signing Design — 2026-12-13 (design only, no write code)

Locked sequence step 6, per DECISIONS-2026-12-13 D3: read-only gateway
first, signing designed separately. **Nothing in this document is
implemented.** No write, broadcast, transfer, or wallet-connect code
exists in the portal, and none is authorized until DeWayn explicitly
authorizes a signing workflow. FORGE capability stays UNAVAILABLE and
authorization NOT_AUTHORIZED until then.

## Boundaries

1. **Keys never touch the portal.** No seed phrase, private key, or
   password is ever entered, stored, or transmitted by the website.
   The Connect surface keeps its seed-phrase warning permanently.
2. **Signing happens in the user's wallet** (external signer), or in a
   future DeWayn-approved local tool. The portal may only *prepare*
   unsigned payloads (etch/inscribe parameters, audio SVG file) and
   display them for review.
3. **Read/write split.** The read-only gateway (polling, provenance,
   explorer) shares no credentials, host trust, or code path with any
   future write path. A compromised gateway must not be able to request
   a signature.
4. **No privileged execution from governance.** Royal Command Center
   stays read-only; Guardian reports are observation/recommendation,
   never authorization. King authorization is a human decision recorded
   outside the portal, not a button in it.
5. **Mainnet gate unchanged.** Outside audit + DeWayn go-ahead before
   any real-funds signing, regardless of this design.

## Authorization model (proposed, awaiting DeWayn)

- Every signing request shows, before the wallet prompt: action type
  (etch / inscribe / mint / transfer), exact payload hash, fee estimate
  with source, destination, and network identity (genesis-verified
  chain label — never sign against UNVERIFIED environment).
- Explicit per-action user confirmation in the wallet; no session-wide
  blanket approvals, no "sign all" batching without itemized review.
- FORGE capability flips UNAVAILABLE → AVAILABLE only when: gateway
  identity is NETWORK_VERIFIED, a signer integration is reviewed, and
  DeWayn authorizes. Authorization field stays NOT_AUTHORIZED in code
  until that day — it is not a config toggle a deploy can flip silently;
  changing it requires a reviewed commit.
- Fee collection (etch 25 / inscribe 5 / launchpad 50 KAT, regtest-
  approved rates) needs the treasury address and collection mechanism
  decided first (F-FEE-1 remains displayed-not-collected).

## Threat notes

- Payload substitution: display hash of exactly what the wallet signs;
  mismatch aborts.
- Gateway spoofing: production HTTPS + host/chain allowlists +
  genesis verification already enforced client-side; signing adds
  "never sign when verificationStatus is not NETWORK_VERIFIED".
- Phishing clones: canonical domain messaging; seed-phrase warning;
  no signing on lookalike hosts (allowlist check before wallet prompt).
- Replay across chains: payload binds chain id / genesis hash.

## Open decisions for DeWayn

1. Signer choice: external wallet standard vs KAT-native wallet first.
2. Treasury address + fee collection mechanism.
3. Whether mint/etch preparation exports a file for offline signing
   (air-gapped option) in v1.
4. Princess appointment/reward and eligibility thresholds remain
   separate owner decisions — untouched by signing design.
