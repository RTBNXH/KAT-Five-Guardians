# Relay WebSocket Client Hardening — 2026-12-14

Simulation only. No relay is configured, no socket is created on
portal load, no token exists in the repo or page storage, and
mainnet/live remains NO-GO. This hardens the client state machine
ahead of any operator-authorized live relay.

## Architecture (approved blueprint)

Node → local read-only daemon → outbound authenticated relay →
portal subscribes `wss://`. The public portal holds no secrets and
never talks to node RPC. Direct browser-to-RPC and public RPC
ports remain forbidden.

## Client state machine (`src/relay-client.js`)

`disconnected → connecting → authenticating → resyncing → live`,
with `backoff`, `unauthorized`, and `halted` fail-closed exits.

- **Auth token before stream.** A fresh single-use token is fetched
  per attempt from an injected provider (operator/relay-issued),
  held only in a closure, sent as the first frame, and the
  reference dropped immediately after send. Never persisted to
  repo, localStorage, or sessionStorage; never logged. No/invalid
  token = `unauthorized` before any transport is created. Auth
  rejection (frame or close 4401/1008) fails closed with no retry
  loop.
- **Exponential backoff with jitter.** Equal jitter: delay in
  `[capped/2, capped]`, `capped = min(30s, 500ms · 2^attempt)`.
  Max 8 reconnect attempts, then `halted` for operator reconnect.
  Auth timeout 10s; stale stream (>45s silent) degrades to
  backoff/resync — degradation is never an alarm.
- **Automated state recovery, no false alarms.** Events are
  accepted only in `live`, after auth ack AND a resync snapshot
  (`shield: passive`). Pre-auth and pre-snapshot alerts are
  dropped/buffered, never fired. Sequence numbers dedupe replays;
  gaps and epoch changes trigger resync instead of guessing;
  buffered events apply once, in order, after the snapshot.
  Disconnects and snapshots fire no alert; shield stays passive.
- **Read-only, schema-validated, rate-limited.** Exact-key frame
  schemas (`auth-ok`, `auth-rejected`, `snapshot`,
  `malicious-traffic`, `heartbeat`), 512-byte cap, count 1..12,
  6 alerts/10s, malformed-burst halt at 10. The only outbound
  frames that exist are `auth` and `resync`; there is no general
  `send()` (returns `READ_ONLY`).

## Portal surface

Armory gains a **Simulate relay drop / recover** button and relay
status line; `window.__katRelay` exposes config/caps/state/backoff/
simulate. Default state is `disconnected`. The placeholder
`wss://relay.invalid/kat-alerts` is deliberately **absent** from
CSP (`connect-src 'self'` only), so any stray connect attempt
fails closed. Configuring a live relay is one deliberate operator
change: set the exact `wss` origin in `RELAY_CONFIG` and add that
exact origin to CSP `connect-src` in the same commit — never
`https:`/`wss:` wholesale, never a token in the page.

## Verification

- Tests **133/133** (new relay lifecycle test: URL validation,
  backoff bounds/cap, auth-first, pre-auth drop, buffered-until-
  snapshot, replay dedupe, malformed reject, drop→backoff→fresh
  token→resync recovery with zero false alarms, gap healing,
  auth-rejection halt, no-token no-transport).
- Site check **153 ok** (new relay hardening check incl. CSP and
  no-token-in-storage assertions).
- UI navigation regression **210 checks** (relay disconnected
  default, backoff bounds, READ_ONLY send, drop/recover sequence).
- Portal 351,246 B under the 360 KB cap (raised honestly from
  350 KB for this client); website/docs/lite byte-identical
  (md5 `6f914994…`), build idempotent.

Caveat: DOM-stub/static proof plus injected-transport simulation —
no live relay, socket, or browser network path was exercised.
DeWayn's phone tap-through remains the visual proof.
