# KAT Five Guardians — Super Breakdown Before Blockchain Integration

Prepared 2026-12-12 at DeWayn's request: breakdown first, integration after. Duplicate directive received twice; treated as one.

## 1. What the prototype actually is inside

- One standalone HTML file, 15,894 bytes, zero external dependencies.
- Custom WebGL1 renderer: two procedural primitives (box, 8-sided cylinder), one shader pair (diffuse + fresnel rim + emissive), hand-rolled matrix math.
- Five guardians defined as data (name, role, part, colors, dimensions) and built from ~15-20 boxes each: body, legs with hip pivots, head block, mane plate, tail, emissive eyes, plus one signature detail each (Forge crest, Sentinel side shields, Pulse chest ring, Nexus body rings, Sovereign crown spikes).
- Fusion is a single progress value p (0-1) with per-guardian time windows; each lion lerps from a pentagon formation to its assembly slot with an arc, pitch rotation, and part articulation (legs/head/tail fold). A separate armor shell scales in at p>0.83 to sell the combined warrior.
- Ownership is a mock boolean array with checkboxes. Eligibility = all five true. No chain connection.
- WATCH is a mock 5-level state (NOMINAL..UNKNOWN) that tints emissive color when fused. No data source.
- Camera: orbit/pinch/wheel/keyboard, auto target/zoom by state. Context-loss recovery present. DPR capped at 2.
- Honest limits: lions are primitive block assemblies, not recognizable lion anatomy; no jaw, paws, walk cycle, or hands; fused form depends on the armor shell more than the lions; no ownership, indexer, or monitoring data; no reduced-motion handling yet.

## 2. How integration should work inside (layers)

1. **Identity layer (on-chain, immutable):** each guardian gets a canonical ID bound to its inscription/asset ID and issuance tx. Identity never changes; ownership does.
2. **Ownership adapter (read-only, external):** an indexer/API lookup per guardian ID returning owner, verification timestamp, data source, status (verified / unverified / unavailable / stale). Responses are untrusted input: schema-validate, never inject HTML.
3. **Eligibility engine (pure logic, in viewer):** configurable policy over the five verified states. Default question: all five represented by anyone, or one wallet? Missing/unverified never counts as present.
4. **Renderer (self-contained):** WebGL scene consumes only eligibility + WATCH state objects. No chain code inside the renderer; portable across Bitcoin/Fractal/Litecoin/Dogecoin/KAT viewers.
5. **Sentinel monitoring (separate service):** observes block interval, node connectivity, mining participation, sync, unusual activity; publishes signed/timestamped state with source + confidence. Visualization only, never consensus authority.
6. **Discovery:** polling or event subscription against the indexer with cache TTL, reorg/stale handling, and ownership-change invalidation. The inscription alone cannot monitor; it renders what the adapter reports.
7. **Security gates:** read-only, no keys, no custody, no signing/broadcast in viewer; any future transaction flow is a separate explicitly authorized workflow.

## 3. Decision gates before any blockchain integration

- G1: canonical guardian IDs + which chain/inscription standard first (KAT testnet vs Bitcoin/Fractal).
- G2: uniqueness model per guardian (1-of-1 vs editions) and holder rights.
- G3: fusion policy (represented-by-anyone vs single wallet vs creator-approved set).
- G4: indexer/data source that actually exists for KAT chain; no invented endpoints.
- G5: WATCH data source and thresholds for the five states.
- G6: payload budget: ~16 KB viewer vs extended build; what geometry quality that buys.
- G7: ultimate protector name/identity and weapon.

## 4. Twenty major questions per lion

### FORGE — Creator → right arm
Look: orange/copper energy, hammer/forge crest, heavier forelegs. Note: weapon arm: cannon, blade or hammer; creation/etching symbolism.

1. Identity: what is FORGE's canonical guardian ID, and is it fixed forever or versioned?
2. Role: what does Creator mean in one sentence a holder can repeat without hype?
3. Silhouette: what single shape makes FORGE recognizable at thumbnail size?
4. Palette: are the current colors final, and what is the emissive signature color?
5. Head: how articulated is the jaw, and does it roar, speak, or stay silent?
6. Eyes: what do the optical sensors show — mood, network state, or ownership?
7. Mane: how many segments, and do they move independently or as one plate?
8. Legs/paws: walk cycle style — heavy mech stomp or fluid lion gait?
9. Tail: segmented weapon, cable, antenna, or pure silhouette?
10. Cannon: where mounted, what does it fire visually, and is it ever usable?
11. Armor: which plates separate during fusion, and where do they dock?
12. Fusion part: as the right arm, what exact attachment points and locks define success?
13. Fusion timing: when does FORGE move in the sequence, and what triggers its lock?
14. Reverse: how does FORGE detach without clipping the other four?
15. Animations: which of idle/walk/run/attack/defend/special/damage are must-have v1?
16. Special ability: what is FORGE's one signature move, tied to Creator?
17. Ownership: is FORGE one unique inscription, an edition, or a role token?
18. Holder rights: what can FORGE's holder do that a viewer cannot?
19. Transfer: if FORGE moves wallets mid-fusion-view, what should the viewer show?
20. Failure state: if FORGE is missing, unverified, or stale, how is that shown honestly?

### SENTINEL — Protector → left arm
Look: steel-blue armor, shield plates, cyan optics. Note: shield arm: defense, monitoring, WATCH state carrier.

1. Identity: what is SENTINEL's canonical guardian ID, and is it fixed forever or versioned?
2. Role: what does Protector mean in one sentence a holder can repeat without hype?
3. Silhouette: what single shape makes SENTINEL recognizable at thumbnail size?
4. Palette: are the current colors final, and what is the emissive signature color?
5. Head: how articulated is the jaw, and does it roar, speak, or stay silent?
6. Eyes: what do the optical sensors show — mood, network state, or ownership?
7. Mane: how many segments, and do they move independently or as one plate?
8. Legs/paws: walk cycle style — heavy mech stomp or fluid lion gait?
9. Tail: segmented weapon, cable, antenna, or pure silhouette?
10. Cannon: where mounted, what does it fire visually, and is it ever usable?
11. Armor: which plates separate during fusion, and where do they dock?
12. Fusion part: as the left arm, what exact attachment points and locks define success?
13. Fusion timing: when does SENTINEL move in the sequence, and what triggers its lock?
14. Reverse: how does SENTINEL detach without clipping the other four?
15. Animations: which of idle/walk/run/attack/defend/special/damage are must-have v1?
16. Special ability: what is SENTINEL's one signature move, tied to Protector?
17. Ownership: is SENTINEL one unique inscription, an edition, or a role token?
18. Holder rights: what can SENTINEL's holder do that a viewer cannot?
19. Transfer: if SENTINEL moves wallets mid-fusion-view, what should the viewer show?
20. Failure state: if SENTINEL is missing, unverified, or stale, how is that shown honestly?

### PULSE — Life Force → torso
Look: violet/magenta core ring, heartbeat light rhythm. Note: torso/core: energy distribution, health of the whole.

1. Identity: what is PULSE's canonical guardian ID, and is it fixed forever or versioned?
2. Role: what does Life Force mean in one sentence a holder can repeat without hype?
3. Silhouette: what single shape makes PULSE recognizable at thumbnail size?
4. Palette: are the current colors final, and what is the emissive signature color?
5. Head: how articulated is the jaw, and does it roar, speak, or stay silent?
6. Eyes: what do the optical sensors show — mood, network state, or ownership?
7. Mane: how many segments, and do they move independently or as one plate?
8. Legs/paws: walk cycle style — heavy mech stomp or fluid lion gait?
9. Tail: segmented weapon, cable, antenna, or pure silhouette?
10. Cannon: where mounted, what does it fire visually, and is it ever usable?
11. Armor: which plates separate during fusion, and where do they dock?
12. Fusion part: as the torso, what exact attachment points and locks define success?
13. Fusion timing: when does PULSE move in the sequence, and what triggers its lock?
14. Reverse: how does PULSE detach without clipping the other four?
15. Animations: which of idle/walk/run/attack/defend/special/damage are must-have v1?
16. Special ability: what is PULSE's one signature move, tied to Life Force?
17. Ownership: is PULSE one unique inscription, an edition, or a role token?
18. Holder rights: what can PULSE's holder do that a viewer cannot?
19. Transfer: if PULSE moves wallets mid-fusion-view, what should the viewer show?
20. Failure state: if PULSE is missing, unverified, or stale, how is that shown honestly?

### NEXUS — Connector → hips and legs
Look: teal/green rings, longer body, relay nodes. Note: hips/legs: grounding, relay between chains/nodes.

1. Identity: what is NEXUS's canonical guardian ID, and is it fixed forever or versioned?
2. Role: what does Connector mean in one sentence a holder can repeat without hype?
3. Silhouette: what single shape makes NEXUS recognizable at thumbnail size?
4. Palette: are the current colors final, and what is the emissive signature color?
5. Head: how articulated is the jaw, and does it roar, speak, or stay silent?
6. Eyes: what do the optical sensors show — mood, network state, or ownership?
7. Mane: how many segments, and do they move independently or as one plate?
8. Legs/paws: walk cycle style — heavy mech stomp or fluid lion gait?
9. Tail: segmented weapon, cable, antenna, or pure silhouette?
10. Cannon: where mounted, what does it fire visually, and is it ever usable?
11. Armor: which plates separate during fusion, and where do they dock?
12. Fusion part: as the hips and legs, what exact attachment points and locks define success?
13. Fusion timing: when does NEXUS move in the sequence, and what triggers its lock?
14. Reverse: how does NEXUS detach without clipping the other four?
15. Animations: which of idle/walk/run/attack/defend/special/damage are must-have v1?
16. Special ability: what is NEXUS's one signature move, tied to Connector?
17. Ownership: is NEXUS one unique inscription, an edition, or a role token?
18. Holder rights: what can NEXUS's holder do that a viewer cannot?
19. Transfer: if NEXUS moves wallets mid-fusion-view, what should the viewer show?
20. Failure state: if NEXUS is missing, unverified, or stale, how is that shown honestly?

### SOVEREIGN — Leader → head
Look: black/gold armor, crown spikes, gold optics. Note: head: command, identity, final activation authority.

1. Identity: what is SOVEREIGN's canonical guardian ID, and is it fixed forever or versioned?
2. Role: what does Leader mean in one sentence a holder can repeat without hype?
3. Silhouette: what single shape makes SOVEREIGN recognizable at thumbnail size?
4. Palette: are the current colors final, and what is the emissive signature color?
5. Head: how articulated is the jaw, and does it roar, speak, or stay silent?
6. Eyes: what do the optical sensors show — mood, network state, or ownership?
7. Mane: how many segments, and do they move independently or as one plate?
8. Legs/paws: walk cycle style — heavy mech stomp or fluid lion gait?
9. Tail: segmented weapon, cable, antenna, or pure silhouette?
10. Cannon: where mounted, what does it fire visually, and is it ever usable?
11. Armor: which plates separate during fusion, and where do they dock?
12. Fusion part: as the head, what exact attachment points and locks define success?
13. Fusion timing: when does SOVEREIGN move in the sequence, and what triggers its lock?
14. Reverse: how does SOVEREIGN detach without clipping the other four?
15. Animations: which of idle/walk/run/attack/defend/special/damage are must-have v1?
16. Special ability: what is SOVEREIGN's one signature move, tied to Leader?
17. Ownership: is SOVEREIGN one unique inscription, an edition, or a role token?
18. Holder rights: what can SOVEREIGN's holder do that a viewer cannot?
19. Transfer: if SOVEREIGN moves wallets mid-fusion-view, what should the viewer show?
20. Failure state: if SOVEREIGN is missing, unverified, or stale, how is that shown honestly?

## 5. Recommended next step
Answer G1-G7 plus the per-lion questions that change geometry (3,4,11,12,15,16), then Phase 2 redesign. Blockchain adapter stays blocked until G4 names a real data source.

## 6. Main objective (DeWayn, 2026-12-12 00:28 EST)
Modeling route undecided (Blender export vs procedural). Main objective: the five Guardians do what they say — and more. Each guardian's stated role must be real function in the system, not just a name: FORGE creates, SENTINEL protects/monitors, PULSE carries life/energy state, NEXUS connects, SOVEREIGN leads/activates. "And more" = capability beyond the label, defined per guardian before integration.
