# Provenance Endpoint Spec — 2026-12-13

Locked sequence step 4. Bridge-side contract for inscription provenance
(parent inscriptions + mint/transfer history). The portal adapter
(`src/adapter.js` `getInscriptionHistory`) implements the client side and
shape-validates every response; the bridge endpoint itself is **not yet
deployed** — until it answers on a configured gateway, the adapter returns
honest unavailable and the portal shows UNKNOWN / no parent recorded.
Nothing is fabricated.

## Endpoint

```
GET /api/inscription/:id/history?chain=<chain>
```

- Read-only GET, same trust rules as the rest of the bridge: behind the
  TLS gateway, CORS portal-origin only, rate-limited, no wallet/signing
  path (see `PHASE3-GATEWAY-RUNBOOK.md`).
- `:id` is the inscription id (`<txid>i<index>` form). Unknown id → 404
  with `{"error":"inscription not found"}`; the client treats any non-200
  as unavailable, never as empty provenance.

## Response (200)

```json
{
  "inscriptionId": "<txid>i0",
  "parents": [
    {"id": "<parent-txid>i0", "relationship": "parent"}
  ],
  "events": [
    {"type": "reveal",   "txid": "...", "height": 121, "timestamp": 0},
    {"type": "mint",     "txid": "...", "height": 122, "timestamp": 0,
     "from": null, "to": "kat1..."},
    {"type": "transfer", "txid": "...", "height": 130, "timestamp": 0,
     "from": "kat1...", "to": "kat1..."}
  ]
}
```

Rules:

- `inscriptionId` must echo the requested id; mismatch is rejected
  client-side as invalid (anti-spoofing).
- `parents`: every parent inscription recorded at reveal, in order.
  Empty array means *verified no parents* — only return it when the
  indexer actually knows. Cap 64 client-side.
- `events`: chronological, reveal first, then every mint/transfer the
  indexer has seen. Unknown event types are passed through and labeled,
  not dropped. Cap 1000 client-side; paginate bridge-side beyond that
  (future `?cursor=` — not in this contract yet).
- `height`/`timestamp` are numbers or null (null = not yet confirmed /
  not reported). Never invent values.
- Addresses are display data only; ownership claims still require the
  separate verified ownership source (`getOwnership` stays UNAVAILABLE).

## Client behavior (implemented + fixture-tested)

- Valid response → normalized `{inscriptionId, parents, events,
  mintCount}` with the adapter's verification status carried through.
- Malformed shape, id mismatch, oversized arrays → `ok:false`,
  reachable, `SOURCE_IDENTIFIED`, errors listed. Data is not displayed
  as provenance.
- Endpoint absent/unreachable → `ok:false` unavailable with
  "provenance endpoint not verified on this gateway" appended.
- No id → unavailable without a network call.
