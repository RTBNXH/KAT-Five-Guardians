# KAT Names — multi-namespace registry (2026-12-26, DeWayn)

DeWayn: Names gets more namespaces alongside .kat — .company,
.NextHustle, .katordinals, .enterprise. Plus the end-to-end
proof requirement: a claimed name must be ACTIVE and REACHABLE.

## Model

- Registry key is name + namespace; first-claim-wins applies
  PER namespace (killah.kat and killah.company are different
  assets). Namespaces: kat, company, nexthustle (brand display
  .NextHustle, stored/resolved lowercase), katordinals,
  enterprise.
- Label rules: 1-63 chars, lowercase a-z0-9 + internal single
  hyphens, no leading/trailing hyphen. (Widened from 3-32 —
  superset: every existing claim stays valid, including the
  1-char labels 1.kat-4.kat.) Uppercase in a claim inscription
  is invalid (not normalized); lookups are case-insensitive.
  Unknown suffix (.xyz, .rtbnxh) rejects with BAD_SUFFIX —
  never silently mapped to .kat.
- Reserved labels stay reserved in every namespace.
- Pricing unchanged per namespace: name-only claim =
  inscription fee only (FORGE 0.05 KAT/KB + network); website
  publish = 8 KAT site fee + size + network, same recipient.
- Funded-commit RETRY REVEAL guard keys on the full
  name.namespace string, so it applies per name+namespace.

## Code

- src/kat-domains.js: KAT_DOMAIN_NAMESPACES /
  katDomainNamespaceOf; validate/parse/resolve/list carry
  `namespace`; listKatDomains accepts a namespace filter
  (unknown namespace filters to empty, never everything).
- tools/testnet-gateway.mjs: /search resolves any known
  namespace; /domains accepts ?ns=<namespace>; /domain/<full
  name> unchanged (namespace is part of the name).
- Portal (tools/build-website.mjs): Domains panel renamed
  "KAT Names"; namespace pills (.kat/.company/.NextHustle/
  .katordinals/.enterprise) drive Check/claim/publish; typing
  a full name adopts its namespace; wrong-namespace input gets
  a named rejection. Indexer: namespace filter select +
  namespace badge on every card; search matches the full
  name.namespace. Publish fee table shows "Name: <full name>".
  FORGE Names box: pill renamed "Names", namespace pills
  added, Check composes label + selected namespace and now
  reports AVAILABLE correctly (was: any HTTP 200 said
  "claimed").
- Gateway deploy (anchor): the host gateway carries host-side
  patches the repo lacks (allInscriptions pagination, /status
  hashrate fields), so the namespace edits were applied onto
  the HOST file — never overwritten wholesale. Backup:
  /opt/kat-services/backup-20261226-pre-namespaces. New md5s:
  testnet-gateway.mjs 31794f6c2f9d54ab73e5f2160d5b2ae8,
  kat-domains.js 247910f5d638e073a65417b3c6f2f3c5. Repo gateway
  has the same logical edits; the host-only patches still need
  back-porting to the repo (pre-existing drift, flagged).

## Tests

- tests/kat-namespaces.mjs (new): per-namespace validation +
  text/JSON claim parse, per-namespace first-wins
  independence, indexer filter, .kat backward compatibility
  (legacy claims + site records + 1-char labels), portal UI
  strings. PASS.
- tests/kat-domains.mjs updated for the 1-63 label rule
  (ab.kat valid now; LABEL_TOO_SHORT only for an empty label;
  64 chars too long) + namespace field in parse results. PASS.
- check-site 192 ok / 0 FAIL; forge-order-ui, forge-compress,
  forge-fresh, web-wallet, ui-navigation PASS.

## Live proof (testnet)

- Gateway after deploy: /domains = 23 (.kat unchanged),
  /domain/killah.kat claimed + site v1 served (control),
  /domain/aim-verify.company = available/namespace company,
  /domains?ns=company = 0, /domain/aim-verify.xyz =
  BAD_SUFFIX.
- Proof claim: aim-verify.company claimed for real via the
  FORGE protocol path from lean wallet flood15 — run record in
  ~/workspace/goals/own-bitcoin-fork/hidden_files/kat-agent-2026-12-26-aim-verify/
  Commit tx 026176f5eb6c6c68a5791758e8b2e068806f278d03e38f21d1b92cd6a7f833f6,
  reveal tx b50d653d4525e3e6794c6c29fe2829966ce3cc831f08c9b5ef0e07abed2931ff,
  inscription b50d653d4525e3e6794c6c29fe2829966ce3cc831f08c9b5ef0e07abed2931ffi0
  = inscription #514, confirmed height 2636. Gateway resolve:
  status claimed, namespace company, owner flood15
  (tkat1pnc8zqfzacvjep6p8mn2h4wzpgcqhsr8wr4mh3d7cf5dskmf0gfasdlz6sf),
  records {kat: owner}, siteHistory [] — the honest
  no-website-yet state the detail page renders. Indexer:
  /domains?ns=company lists it (count 1); /domains total
  23 → 24. Reconciliation delta 0, treasury delta exact,
  pass=true. Control killah.kat re-verified in the same run:
  claimed #482, namespace kat, site v1 served.
  NOTE: the portal-side #domain/aim-verify.company/open page
  needs the new portal build (its route parser now accepts
  any namespace) — that ships with the GitHub push below,
  which is pending DeWayn's approval. Gateway resolution —
  the data the page renders — is live and proven now.

## Pending

- Portal GitHub push (sources + built site) was APPROVAL-
  DECLINED on 2026-12-26 ~01:12 EST — not retried. The new
  portal UI is built + tested locally but NOT live at
  8ie8ieengine.xyz until DeWayn approves a push. Gateway side
  is live, so the on-chain/registry half works today; the
  live portal still shows the .kat-only UI until then.

## Update 2026-12-29 — KAT-2026-063: .kom / .rom / .8ie

Ivan added TLDs .kom, .rom, .8ie alongside .kat. KAT **testnet
registry only — not ICANN, not DNS**; names resolve only via KAT
gateways/portal and confer no DNS/ICANN rights. Same model:
first confirmed claim wins per full name (alice.kat ≠ alice.kom
≠ alice.rom ≠ alice.8ie), exact lowercase ASCII claim names
(uppercase/unicode-spoof/xn--/leading, trailing or consecutive
hyphen invalid), every other suffix rejected. Implemented in
src/kat-domains.js (canonical registry; gateway1 source
tools/testnet-gateway.mjs gains /names + /resolve aliases),
portal Domains/FORGE/explorer UI + share shim, and the RAK
gateway package v2.1 (phase C). Live gateway/RAK deploy and
hardware verification pending Ivan/AIM.
