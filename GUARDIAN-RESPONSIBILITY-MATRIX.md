# Guardian Responsibility Matrix
| Guardian | Part | Subsystem | Real responsibility | Source |
|---|---|---|---|---|
| FORGE | right arm | etch-inscribe | creation availability, fee/status presentation; no fake etch, no silent signing | bridge status; write workflow unauthorized |
| SENTINEL | left arm | mempool-watch | mempool depth, anomaly thresholds, alerts w/ source+confidence | /api/mempool |
| PULSE | torso | block-heartbeat | height/tip/sync honesty, stale detection | /api/status |
| NEXUS | hips/legs | indexer-relay | chain/ord registry, indexer reachability | /api/chains |
| SOVEREIGN | head | explorer-command | overview/search coordination, Katordi presentation | /api/status |
Each guardian independent; one down never fabricates another.
