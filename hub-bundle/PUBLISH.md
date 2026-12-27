# killahaudiotools.hub — KAT NFT Market bundle

This folder is the static, IPFS-ready bundle of the KAT NFT Market
storefront for the **killahaudiotools.hub** Web3 mirror.

- `nft-market.html` — the complete storefront as ONE self-contained
  file (142 KB; no relative assets, no external files). It is
  byte-identical to the page served at
  `https://8ie8ieengine.xyz/nft-market.html` and is rebuilt by
  `tools/build-nft-market.mjs` in the portal repo — rebuild there,
  never hand-edit this copy.
- The page talks only to the live testnet gateway
  (`https://gateway.8ie8ieengine.xyz`) for listings, content and
  settlement, and signs through the visitor's own KATORDINALS
  wallet. It holds no keys and no server-side state, which is
  what makes it safe to serve from IPFS.

**Honest labels:** content pinned to IPFS is *hosted* content —
it is not "on-chain". The .hub mirror is a second door, never
the only one: **8ie8ieengine.xyz stays the main door** (it
resolves in every browser; .hub names resolve only in
Web3-aware browsers, Opera, Brave, or with the Unstoppable
extension/gateway).

## Publish steps (DeWayn — your Unstoppable account, your step)

1. **Pin the file.** In the Unstoppable Domains website builder
   for killahaudiotools.hub (or any IPFS pinning service you
   already use), upload `nft-market.html` from this folder.
   To make the market the site's front page, upload it AS the
   site's index page if the builder asks for one; otherwise
   upload it as a page named `nft-market.html` and set it as
   the landing page.
2. **Point the domain at the content.** In the Unstoppable
   dashboard for killahaudiotools.hub, set the website/IPFS
   record to the CID (content hash) the upload returned.
   Confirm the change on-chain in the dashboard — the record
   update is a transaction on the chain the name lives on.
3. **Verify.** Open `https://killahaudiotools.hub` in a
   Web3-aware browser (or via an IPFS gateway URL the dashboard
   shows you). The hero must read "KAT NFT Market", the board
   must show the live listing count from the gateway, and the
   TESTNET pill must be visible. If the board says the gateway
   is unreachable, the mirror is stale or the CID is wrong —
   do not announce it until the live count shows.
4. **Updating later.** Rebuild in the portal repo
   (`node tools/build-nft-market.mjs`), then repeat steps 1–2
   with the new file — IPFS content is immutable per CID, so
   every update is a new pin + a record update. Expect this to
   be slower than the 8ie8ieengine.xyz push; that is the
   trade-off of the mirror, and it is why the main door stays
   on the portal.

## What is NOT in this bundle

- No wallet keys, no signing code beyond the public wallet
  packet calls the page makes in the visitor's own browser.
- No server component: listings, previews and settlement all
  come from the same public gateway the portal uses.
- The Rare Sats shelf on the page reads the Rare Sats index
  API at `gateway.8ie8ieengine.xyz/rare-sats-api` once that
  route is proxied on the gateway; until then the shelf shows
  its honest "index syncing" state on every door, including
  this mirror.
