/* KATLAS voxel characters (DeWayn 2026-12-26): generative
 * trait-layer characters for the KATLAS city. A character is
 * FULLY described by its trait spec — ten layers, each a named
 * option — and any client rebuilds the identical voxel model
 * from the spec alone (buildCharacterModel is pure and
 * deterministic; characterModelHash fingerprints the model).
 *
 * Claim envelope (inscription, JSON, <= 65,000 B):
 *   {"p":"katlas","op":"character","traits":{...spec...}}
 *   plus an OPTIONAL envelope-level "name" (citizen name,
 *   <= 24 chars, trimmed; absent = "KATLAS Citizen"). The name
 *   is a LABEL only — never part of spec identity/uniqueness.
 * First confirmed claim wins the exact combination; the
 * registry lives in src/katlas.js (buildKatlasCharacterRegistry)
 * and is mirrored by the portal local index in
 * src/katlas-ui.js. Claiming costs the inscription size fee
 * (0.05 KAT/KB) + network ONLY — no protocol fee (DeWayn set
 * none). Characters are VOXEL style, matching the city
 * renderer — never 2D layered (DeWayn 2026-12-26 10:11).
 *
 * RENDERER v2 (2026-12-26, DeWayn's proportion/shading sheet):
 * bigger head with a jaw taper, nose and ears, real voxel face
 * features per face trait (grin/frown/smirk/flat mouths, teeth,
 * brows), segmented legs with a knee seam, tapered torso with
 * a PROUD front relief layer (outfit emblems sit a voxel step
 * off the body), sleeve/elbow/hand arm segmentation, hair with
 * volume and a darker under-layer, and two new trait layers —
 * headwear + footwear — whose pieces render as real geometry.
 * The SPEC format grew by exactly those two OPTIONAL layers:
 * a spec without them (e.g. inscription #619) validates
 * unchanged, keeps the identical spec key, and resolves its
 * gear from the outfit's coordinated set ("auto"). Renderer v2
 * is a deliberate visual bump for every character, claimed and
 * new; spec identity did not change.
 *
 * Gear lines (all ORIGINAL designs, style reference only —
 * no Minecraft/Mojang or any other game's assets):
 *   RTBNXH/BLOCKCHAIN — KAT-gold medallion fits, Genesis
 *     hoodie, rune-etched jacket, circuit-trace bomber,
 *     waveform prints, Guardian pieces (FORGE hammer tee,
 *     SENTINEL visor), turntable/vinyl charms. No price/moon/
 *     hype graphics (house rule).
 *   URBAN HIP-HOP — oversized hoodies, baggy cargos, snapbacks,
 *     beanies, high-tops, varsity jacket, camo set.
 *   ROCK'N'ROLL — leather jacket, RTBNXH band tee, ripped
 *     jeans, boots, studded belt, denim vest.
 *   MYSTERIOUS — hooded cloaks, shadow robes, masks, long
 *     eclipse coat.
 *
 * Model grid: x 0..7 (width), z 0..3 (depth, front = z 2/3
 * face), y 0.. up. Blocks are [x, y, z, "#rrggbb"].
 * Pure module: no chain, network, filesystem access.
 */

/* ---- trait layers ----
 * Order is canonical: spec objects are always serialised in
 * this layer order, and the combination count is the true
 * product of the option counts (computed, never hardcoded).
 * headwear/footwear come LAST and are OPTIONAL in a spec:
 * absent (or the explicit id "auto") resolves to the outfit
 * set's matching pieces, and "auto" is normalised OUT of the
 * canonical spec so an old 8-layer spec keeps its exact key. */
export const KATLAS_CHAR_LAYERS = [
  { key: 'body', name: 'Body', options: [
    { id: 'male', name: 'Male', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 4, shoulderW: 6 },
    { id: 'female', name: 'Female', legLen: 4, torsoLen: 5, torsoW: 4, hipW: 6, shoulderW: 4 },
    { id: 'male-tall', name: 'Male — Tall', legLen: 5, torsoLen: 6, torsoW: 6, hipW: 4, shoulderW: 6 },
    { id: 'female-tall', name: 'Female — Tall', legLen: 5, torsoLen: 6, torsoW: 4, hipW: 6, shoulderW: 4 },
    { id: 'male-broad', name: 'Male — Broad', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 6, shoulderW: 8 },
    { id: 'female-broad', name: 'Female — Broad', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 8, shoulderW: 6 },
  ] },
  { key: 'skin', name: 'Skin tone', options: [
    { id: 'porcelain', name: 'Porcelain', color: '#f6d7b8' },
    { id: 'fair', name: 'Fair', color: '#f0c8a0' },
    { id: 'sand', name: 'Sand', color: '#e6b98c' },
    { id: 'honey', name: 'Honey', color: '#d9a05f' },
    { id: 'tan', name: 'Tan', color: '#c98a4b' },
    { id: 'bronze', name: 'Bronze', color: '#a96f35' },
    { id: 'amber', name: 'Amber', color: '#8a5527' },
    { id: 'umber', name: 'Umber', color: '#6e421c' },
    { id: 'deep', name: 'Deep', color: '#52300f' },
    { id: 'espresso', name: 'Espresso', color: '#38200a' },
  ] },
  { key: 'hair', name: 'Hair style', options: [
    { id: 'bald', name: 'Bald' },
    { id: 'buzz', name: 'Buzz Cut' },
    { id: 'fade', name: 'Fade' },
    { id: 'spikes', name: 'Spikes' },
    { id: 'mohawk', name: 'Mohawk' },
    { id: 'waves', name: 'Waves' },
    { id: 'bun', name: 'Top Bun' },
    { id: 'ponytail', name: 'Ponytail' },
    { id: 'braids', name: 'Braids' },
    { id: 'dreads', name: 'Dreads' },
    { id: 'long', name: 'Long' },
    { id: 'afro', name: 'Afro' },
  ] },
  { key: 'hairColor', name: 'Hair colour', options: [
    { id: 'black', name: 'Black', color: '#17171a' },
    { id: 'brown', name: 'Brown', color: '#6b4a26' },
    { id: 'blonde', name: 'Blonde', color: '#e8cf7a' },
    { id: 'red', name: 'Red', color: '#b03a1e' },
    { id: 'orange', name: 'Orange', color: '#e06a1b' },
    { id: 'gold', name: 'Gold', color: '#f4c542' },
    { id: 'pink', name: 'Pink', color: '#ff6bd5' },
    { id: 'purple', name: 'Purple', color: '#8a4bd6' },
    { id: 'blue', name: 'Blue', color: '#29b6ff' },
    { id: 'green', name: 'Green', color: '#2fa84f' },
    { id: 'silver', name: 'Silver', color: '#c9c9ce' },
    { id: 'white', name: 'White', color: '#f5f5f7' },
  ] },
  { key: 'face', name: 'Face', options: [
    { id: 'determined', name: 'Determined', eye: '#17171a', mouth: '#7a2a1a', mouthShape: 'flat', mouthW: 2, brows: true, blush: false },
    { id: 'chill', name: 'Chill', eye: '#17171a', mouth: '#8a5a2b', mouthShape: 'flat', mouthW: 1, brows: false, blush: false },
    { id: 'fierce', name: 'Fierce', eye: '#e10618', mouth: '#9e1220', mouthShape: 'frown', mouthW: 2, brows: true, blush: false },
    { id: 'happy', name: 'Happy', eye: '#17171a', mouth: '#c4552a', mouthShape: 'grin', mouthW: 2, teeth: true, brows: false, blush: true },
    { id: 'cool', name: 'Cool', eye: '#29b6ff', mouth: '#5a3a6b', mouthShape: 'flat', mouthW: 1, brows: false, blush: false },
    { id: 'royal', name: 'Royal', eye: '#27408b', mouth: '#7a2a1a', mouthShape: 'flat', mouthW: 1, brows: true, blush: false },
    { id: 'sly', name: 'Sly', eye: '#2fa84f', mouth: '#2e7d32', mouthShape: 'smirk', mouthW: 2, brows: true, blush: false },
    { id: 'sweet', name: 'Sweet', eye: '#52300f', mouth: '#ff6bd5', mouthShape: 'grin', mouthW: 2, teeth: false, brows: false, blush: true },
    { id: 'stoic', name: 'Stoic', eye: '#3a3a40', mouth: '#3a3a40', mouthShape: 'flat', mouthW: 1, brows: true, blush: false },
    { id: 'star', name: 'Star', eye: '#f4c542', mouth: '#c4552a', mouthShape: 'grin', mouthW: 2, teeth: true, brows: false, blush: true },
  ] },
  { key: 'outfit', name: 'Outfit', options: [
    /* Original 14 sets (ids locked — claimed specs use them).
     * set.head / set.feet = the coordinated "auto" gear. */
    { id: 'hoodie', name: 'Hoodie', primary: '#2e7d32', accent: '#f5f5f7', pants: '#27408b', set: { head: 'none', feet: 'hightops' } },
    { id: 'denim', name: 'Denim Jacket', primary: '#27408b', accent: '#d8d8dc', pants: '#17171a', set: { head: 'none', feet: 'work-boots' } },
    { id: 'leather', name: 'Leather Jacket', primary: '#241f31', accent: '#8a5a2b', pants: '#17171a', set: { head: 'leather-band', feet: 'leather-boots' } },
    { id: 'armor', name: 'Knight Armor', primary: '#8d8d93', accent: '#f4c542', pants: '#6e6e73', set: { head: 'none', feet: 'eclipse-boots' } },
    { id: 'robe', name: 'Sorcerer Robe', primary: '#5b2a86', accent: '#b26bff', pants: '#241f31', long: true, set: { head: 'hood-shadow', feet: 'silent-slippers' } },
    { id: 'tee', name: 'Classic Tee', primary: '#f5f5f7', accent: '#e10618', pants: '#8a5a2b', sleeve: 'short', set: { head: 'snapback', feet: 'hightops' } },
    { id: 'suit', name: 'Midnight Suit', primary: '#141821', accent: '#f4c542', pants: '#141821', set: { head: 'none', feet: 'chelsea-boots' } },
    { id: 'crimson', name: 'Crimson Street', primary: '#9e1220', accent: '#17171a', pants: '#17171a', set: { head: 'bandana-rock', feet: 'studded-boots' } },
    { id: 'goldset', name: 'Gold Set', primary: '#f4c542', accent: '#17171a', pants: '#241f31', set: { head: 'kat-cap-gold', feet: 'gold-runners' } },
    { id: 'neon', name: 'Neon Suit', primary: '#10131c', accent: '#29b6ff', pants: '#10131c', set: { head: 'sentinel-visor', feet: 'circuit-kicks' } },
    { id: 'forest', name: 'Forest Kit', primary: '#4a6741', accent: '#8a5a2b', pants: '#6b4a26', set: { head: 'bucket-camo', feet: 'work-boots' } },
    { id: 'royal', name: 'Royal Fit', primary: '#27408b', accent: '#f4c542', pants: '#1a2a52', set: { head: 'none', feet: 'chelsea-boots' } },
    { id: 'sunset', name: 'Sunset Set', primary: '#ff7a00', accent: '#ff6bd5', pants: '#5b2a86', set: { head: 'waveform-beanie', feet: 'retro-runners' } },
    { id: 'shadow', name: 'Shadow Ops', primary: '#17171a', accent: '#3a3a40', pants: '#0d0d10', set: { head: 'eclipse-cowl', feet: 'shadow-wraps' } },
    /* RTBNXH / BLOCKCHAIN line (original designs). */
    { id: 'genesis-hoodie', name: 'Genesis Hoodie Set', line: 'RTBNXH', primary: '#141416', accent: '#f4c542', pants: '#1c1c20', emblem: 'medallion', set: { head: 'genesis-hood', feet: 'gold-runners' } },
    { id: 'rune-jacket', name: 'Rune-Etched Jacket Set', line: 'RTBNXH', primary: '#1a2340', accent: '#f4c542', pants: '#10131c', emblem: 'rune', set: { head: 'none', feet: 'circuit-kicks' } },
    { id: 'circuit-bomber', name: 'Circuit Bomber Set', line: 'RTBNXH', primary: '#101820', accent: '#29b6ff', pants: '#17171a', emblem: 'wave', set: { head: 'waveform-beanie', feet: 'circuit-kicks' } },
    { id: 'forge-crew', name: 'FORGE Hammer Tee Set', line: 'RTBNXH', primary: '#232733', accent: '#ff7a00', pants: '#3a2e22', emblem: 'hammer', sleeve: 'short', set: { head: 'none', feet: 'work-boots' } },
    /* URBAN HIP-HOP line. */
    { id: 'camo-set', name: 'Camo Field Set', line: 'Urban', primary: '#4a6741', accent: '#8a5a2b', pants: '#55613f', set: { head: 'bucket-camo', feet: 'hightops' } },
    { id: 'varsity', name: 'Varsity Jacket Set', line: 'Urban', primary: '#9e1220', accent: '#f5f5f7', pants: '#27408b', set: { head: 'snapback', feet: 'retro-runners' } },
    /* ROCK'N'ROLL line. */
    { id: 'band-tee', name: 'RTBNXH Band Tee Set', line: 'Rock', primary: '#17171a', accent: '#e10618', pants: '#27408b', detail: 'rips', sleeve: 'short', set: { head: 'bandana-rock', feet: 'studded-boots' } },
    { id: 'denim-vest', name: 'Denim Vest Set', line: 'Rock', primary: '#3a5a8c', accent: '#d8d8dc', pants: '#17171a', sleeve: 'vest', set: { head: 'leather-band', feet: 'leather-boots' } },
    /* MYSTERIOUS line. */
    { id: 'eclipse-coat', name: 'Eclipse Coat Set', line: 'Mysterious', primary: '#241b33', accent: '#8a4bd6', pants: '#17121f', long: true, set: { head: 'eclipse-cowl', feet: 'eclipse-boots' } },
    { id: 'shadow-robe', name: 'Shadow Robe Set', line: 'Mysterious', primary: '#101014', accent: '#3a3a40', pants: '#0d0d10', long: true, set: { head: 'hood-shadow', feet: 'shadow-wraps' } },
    /* 2026-12-26 REMIXED families (original designs, style
     * reference only — no copied assets). */
    /* TECHWEAR / RACER — moto jackets + cargo joggers. */
    { id: 'tech-racer', name: 'Tech Racer Set — Red/Black', line: 'Techwear', primary: '#8c0f16', accent: '#17171a', pants: '#17171a', set: { head: 'tech-visor', feet: 'racer-hightops' } },
    { id: 'tech-racer-blue', name: 'Tech Racer Set — Black/Blue', line: 'Techwear', primary: '#12233f', accent: '#29b6ff', pants: '#10131c', set: { head: 'racer-beanie', feet: 'racer-hightops' } },
    /* NEON CIRCUIT — RTBNXH circuit line, purple/cyan, with
     * a KAT-gold colourway. */
    { id: 'neon-circuit', name: 'Neon Circuit Set', line: 'RTBNXH', primary: '#2a1052', accent: '#22e6ff', pants: '#1b0b38', emblem: 'wave', set: { head: 'neon-visor', feet: 'neon-runners' } },
    { id: 'neon-circuit-gold', name: 'Neon Circuit Set — KAT Gold', line: 'RTBNXH', primary: '#2a1052', accent: '#f4c542', pants: '#1b0b38', emblem: 'wave', set: { head: 'neon-visor', feet: 'gold-runners' } },
    /* SHADOW OPS — black tactical (extends Mysterious). */
    { id: 'shadow-ops-pro', name: 'Shadow Ops Pro Set', line: 'Mysterious', primary: '#0d0d10', accent: '#23272e', pants: '#0d0d10', set: { head: 'ops-mask', feet: 'ops-boots' } },
    /* GOLD HOOD / ADVENTURER. */
    { id: 'gold-hood-set', name: 'Gold Hood Adventurer Set', line: 'RTBNXH', primary: '#2e2a1a', accent: '#f4c542', pants: '#3a3a40', set: { head: 'gold-hood', feet: 'gold-runners' } },
    /* CAVALIER — flamboyant performer line. */
    { id: 'cavalier', name: 'Cavalier Performer Set', line: 'Cavalier', primary: '#7a1f4d', accent: '#2e9e5b', pants: '#241f31', set: { head: 'cavalier-hat', feet: 'buckle-boots' } },
    /* GUARDIAN ARMOR — Five Guardians red/gold plate. */
    { id: 'guardian-armor', name: 'Guardian Armor Set', line: 'Guardians', primary: '#8c0f16', accent: '#f4c542', pants: '#5e0a10', set: { head: 'guardian-helm', feet: 'guardian-boots' } },
  ] },
  { key: 'accessory', name: 'Accessory', options: [
    { id: 'none', name: 'None' },
    { id: 'chain', name: 'Gold Chain' },
    { id: 'headphones', name: 'Headphones' },
    { id: 'crown', name: 'Crown' },
    { id: 'cap', name: 'Cap' },
    { id: 'shades', name: 'Shades' },
    { id: 'mic', name: 'Hand Mic' },
    { id: 'sword', name: 'Sword' },
    { id: 'shield', name: 'Shield' },
    { id: 'halo', name: 'Halo' },
    { id: 'earrings', name: 'Earrings' },
    { id: 'bandana', name: 'Bandana' },
    /* 2026-12-26 gear expansion (original designs). */
    { id: 'gold-medallion', name: 'KAT-Gold Medallion' },
    { id: 'vinyl-charm', name: 'Vinyl Charm' },
    { id: 'glow-wristband', name: 'Glow Wristband' },
    { id: 'side-bag', name: 'Side Bag' },
    { id: 'black-halo', name: 'Black Halo' },
    { id: 'scroll-case', name: 'Scroll Case' },
  ] },
  { key: 'aura', name: 'Aura', options: [
    { id: 'none', name: 'None', color: null, ring: null },
    { id: 'gold-glow', name: 'Gold Glow', color: '#f4c542', ring: 'feet' },
    { id: 'neon-red', name: 'Neon Red', color: '#ff1e2d', ring: 'feet' },
    { id: 'neon-blue', name: 'Neon Blue', color: '#29b6ff', ring: 'feet' },
    { id: 'neon-green', name: 'Neon Green', color: '#39ff6a', ring: 'feet' },
    { id: 'neon-pink', name: 'Neon Pink', color: '#ff6bd5', ring: 'feet' },
    { id: 'purple-haze', name: 'Purple Haze', color: '#b26bff', ring: 'posts' },
    { id: 'frost', name: 'Frost', color: '#bfe9ef', ring: 'posts' },
    { id: 'shadow', name: 'Shadow', color: '#3a3a40', ring: 'posts' },
    { id: 'white-halo', name: 'White Halo', color: '#f5f5f7', ring: 'top' },
  ] },
  { key: 'headwear', name: 'Headwear', options: [
    { id: 'auto', name: 'Auto — outfit set match' },
    { id: 'none', name: 'None' },
    /* RTBNXH / BLOCKCHAIN */
    { id: 'kat-cap-gold', name: 'KAT-Gold Cap', line: 'RTBNXH', kind: 'cap', main: '#f4c542', trim: '#17171a' },
    { id: 'genesis-hood', name: 'Genesis Hood', line: 'RTBNXH', kind: 'hood', main: '#141416', trim: '#f4c542' },
    { id: 'sentinel-visor', name: 'SENTINEL Visor', line: 'RTBNXH', kind: 'visor', main: '#141821', trim: '#f4c542' },
    { id: 'waveform-beanie', name: 'Waveform Beanie', line: 'RTBNXH', kind: 'beanie', main: '#232733', trim: '#29b6ff' },
    /* URBAN HIP-HOP */
    { id: 'snapback', name: 'Crimson Snapback', line: 'Urban', kind: 'cap', main: '#9e1220', trim: '#17171a' },
    { id: 'beanie-grey', name: 'Grey Beanie', line: 'Urban', kind: 'beanie', main: '#4a4a52', trim: '#d8d8dc' },
    { id: 'bucket-camo', name: 'Camo Bucket Hat', line: 'Urban', kind: 'bucket', main: '#4a6741', trim: '#8a5a2b' },
    { id: 'fitted-royal', name: 'Royal Fitted Cap', line: 'Urban', kind: 'cap', main: '#27408b', trim: '#f4c542' },
    /* ROCK'N'ROLL */
    { id: 'leather-band', name: 'Leather Headband', line: 'Rock', kind: 'band', main: '#241f31', trim: '#8a5a2b' },
    { id: 'bandana-rock', name: 'Rock Bandana', line: 'Rock', kind: 'bandana', main: '#17171a', trim: '#e10618' },
    /* MYSTERIOUS */
    { id: 'hood-shadow', name: 'Shadow Hood', line: 'Mysterious', kind: 'hood', main: '#101014', trim: '#3a3a40' },
    { id: 'eclipse-cowl', name: 'Eclipse Cowl', line: 'Mysterious', kind: 'hood', main: '#241b33', trim: '#8a4bd6' },
    { id: 'void-mask', name: 'Void Mask', line: 'Mysterious', kind: 'mask', main: '#101014', trim: '#8a4bd6' },
    /* 2026-12-26 REMIXED families — individual pieces. */
    /* TECHWEAR / RACER */
    { id: 'tech-visor', name: 'Tech Racer Visor', line: 'Techwear', kind: 'visor', main: '#17171a', trim: '#e10618' },
    { id: 'racer-beanie', name: 'Racer Beanie', line: 'Techwear', kind: 'beanie', main: '#12233f', trim: '#29b6ff' },
    { id: 'racer-headset', name: 'Racer Headset', line: 'Techwear', kind: 'band', main: '#17171a', trim: '#e10618' },
    /* NEON CIRCUIT */
    { id: 'neon-visor', name: 'Neon Circuit Visor', line: 'RTBNXH', kind: 'visor', main: '#2a1052', trim: '#22e6ff' },
    /* SHADOW OPS */
    { id: 'ops-mask', name: 'Shadow Ops Mask', line: 'Mysterious', kind: 'mask', main: '#0d0d10', trim: '#23272e' },
    /* GOLD HOOD / ADVENTURER */
    { id: 'gold-hood', name: 'Gold Hood', line: 'RTBNXH', kind: 'hood', main: '#8a6d1f', trim: '#f4c542' },
    /* CAVALIER */
    { id: 'cavalier-hat', name: 'Cavalier Feather Hat', line: 'Cavalier', kind: 'cap', main: '#7a1f4d', trim: '#2e9e5b' },
    /* GUARDIAN ARMOR */
    { id: 'guardian-helm', name: 'Guardian Helm', line: 'Guardians', kind: 'hood', main: '#8c0f16', trim: '#f4c542' },
  ] },
  { key: 'footwear', name: 'Footwear', options: [
    { id: 'auto', name: 'Auto — outfit set match' },
    { id: 'barefoot', name: 'Barefoot' },
    /* RTBNXH / BLOCKCHAIN */
    { id: 'gold-runners', name: 'Gold Runners', line: 'RTBNXH', main: '#f4c542', sole: '#f5f5f7', accent: '#17171a' },
    { id: 'circuit-kicks', name: 'Circuit Kicks', line: 'RTBNXH', main: '#101820', sole: '#29b6ff', accent: '#29b6ff' },
    { id: 'genesis-boots', name: 'Genesis Boots', line: 'RTBNXH', main: '#141416', sole: '#3a3a40', accent: '#f4c542' },
    /* URBAN HIP-HOP */
    { id: 'hightops', name: 'High-Top Sneakers', line: 'Urban', main: '#f5f5f7', sole: '#e10618', accent: '#17171a' },
    { id: 'retro-runners', name: 'Retro Runners', line: 'Urban', main: '#e8cf7a', sole: '#f5f5f7', accent: '#9e1220' },
    { id: 'work-boots', name: 'Work Boots', line: 'Urban', main: '#8a5a2b', sole: '#3a2a16', accent: '#d8d8dc' },
    /* ROCK'N'ROLL */
    { id: 'leather-boots', name: 'Leather Boots', line: 'Rock', main: '#241f31', sole: '#17171a', accent: '#8a5a2b' },
    { id: 'studded-boots', name: 'Studded Boots', line: 'Rock', main: '#17171a', sole: '#101014', accent: '#d8d8dc' },
    { id: 'chelsea-boots', name: 'Chelsea Boots', line: 'Rock', main: '#3a3a40', sole: '#17171a', accent: '#6e6e73' },
    /* MYSTERIOUS */
    { id: 'shadow-wraps', name: 'Shadow Wraps', line: 'Mysterious', main: '#101014', sole: '#0d0d10', accent: '#3a3a40' },
    { id: 'eclipse-boots', name: 'Eclipse Boots', line: 'Mysterious', main: '#241b33', sole: '#17121f', accent: '#8a4bd6' },
    { id: 'silent-slippers', name: 'Silent Slippers', line: 'Mysterious', main: '#5b2a86', sole: '#241f31', accent: '#b26bff' },
    /* 2026-12-26 REMIXED families — individual pieces. */
    /* TECHWEAR / RACER */
    { id: 'racer-hightops', name: 'Racer High-Tops', line: 'Techwear', main: '#17171a', sole: '#e10618', accent: '#f5f5f7' },
    /* NEON CIRCUIT */
    { id: 'neon-runners', name: 'Neon Circuit Runners', line: 'RTBNXH', main: '#2a1052', sole: '#22e6ff', accent: '#22e6ff' },
    /* SHADOW OPS */
    { id: 'ops-boots', name: 'Shadow Ops Boots', line: 'Mysterious', main: '#0d0d10', sole: '#17171a', accent: '#23272e' },
    /* CAVALIER */
    { id: 'buckle-boots', name: 'Cavalier Buckle Boots', line: 'Cavalier', main: '#241f31', sole: '#17171a', accent: '#f4c542' },
    /* GUARDIAN ARMOR */
    { id: 'guardian-boots', name: 'Guardian Plate Boots', line: 'Guardians', main: '#8c0f16', sole: '#3a3a40', accent: '#f4c542' },
  ] },
];

/* Layers that may be absent from a spec (see header). */
export const KATLAS_CHAR_OPTIONAL_KEYS = ['headwear', 'footwear'];
/* Display name for a citizen with no name key (label only). */
export const KATLAS_CHARACTER_DEFAULT_NAME = 'KATLAS Citizen';
export const KATLAS_CHARACTER_NAME_MAX = 24;

/* The TRUE combination count: the product of the layer
 * option counts, computed from the tables above. */
export const KATLAS_CHAR_COMBINATIONS = KATLAS_CHAR_LAYERS
  .reduce((p, l) => p * l.options.length, 1);

export const KATLAS_CHAR_LAYER_KEYS =
  KATLAS_CHAR_LAYERS.map((l) => l.key);

const LAYER_BY_KEY = new Map(KATLAS_CHAR_LAYERS.map((l) => [l.key, l]));
export function charLayerOption(layerKey, optionId) {
  const layer = LAYER_BY_KEY.get(layerKey);
  if (!layer || typeof optionId !== 'string') return null;
  return layer.options.find((o) => o.id === optionId) || null;
}

/* Validate a raw traits value into a canonical spec (keys in
 * layer order, option ids only). Strict: non-object, unknown
 * trait keys, missing BASE layers, non-string or unknown
 * options all reject — fail closed, mirroring the plot parsers.
 * The two optional layers (headwear/footwear) may be absent;
 * the explicit id "auto" normalises AWAY (absent === auto), so
 * a pre-expansion spec keeps its exact canonical key. */
export function validateCharacterTraits(traits) {
  if (!traits || typeof traits !== 'object' || Array.isArray(traits)) {
    return null;
  }
  for (const k of Object.keys(traits)) {
    if (!LAYER_BY_KEY.has(k)) return null;
  }
  const spec = {};
  for (const layer of KATLAS_CHAR_LAYERS) {
    const v = traits[layer.key];
    if (v === undefined) {
      if (KATLAS_CHAR_OPTIONAL_KEYS.includes(layer.key)) continue;
      return null;
    }
    if (!charLayerOption(layer.key, v)) return null;
    if (KATLAS_CHAR_OPTIONAL_KEYS.includes(layer.key) && v === 'auto') {
      continue;
    }
    spec[layer.key] = v;
  }
  return spec;
}

/* Canonical uniqueness key for a spec: JSON with the trait
 * keys in layer order. Two specs are the same character iff
 * their keys are equal strings. Names never enter the key. */
export function characterSpecKey(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  return JSON.stringify(s);
}

export function characterEnvelope(spec, name) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  const env = { p: 'katlas', op: 'character', traits: s };
  if (name !== undefined && name !== null) {
    const n = validateCharacterName(name);
    if (n === null) return null;
    env.name = n;
  }
  return env;
}

/* Citizen name validation (envelope-level label): a string
 * that trims to 1..24 chars with no control characters.
 * Returns the trimmed name or null. Blank/absent is NOT an
 * error at envelope level — callers treat it as no name. */
export function validateCharacterName(name) {
  if (typeof name !== 'string') return null;
  const t = name.trim();
  if (t.length < 1 || t.length > KATLAS_CHARACTER_NAME_MAX) return null;
  if (/[\u0000-\u001f\u007f]/.test(t)) return null;
  return t;
}
export function characterDisplayName(name) {
  return validateCharacterName(name) || KATLAS_CHARACTER_DEFAULT_NAME;
}

/* Resolve a spec's effective gear: explicit headwear/footwear
 * win; absent/"auto" falls back to the outfit set's matching
 * pieces. Returns option objects (head may be the 'none'
 * option). */
export function characterGear(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  const outfit = charLayerOption('outfit', s.outfit);
  const headId = s.headwear !== undefined ? s.headwear
    : (outfit.set ? outfit.set.head : 'none');
  const feetId = s.footwear !== undefined ? s.footwear
    : (outfit.set ? outfit.set.feet : 'barefoot');
  return { head: charLayerOption('headwear', headId),
    feet: charLayerOption('footwear', feetId), outfit };
}

/* Human summary: "Female — Tall · Honey · Mohawk · Gold ·
 * Fierce · Gold Set · Headphones · Gold Glow" — optional
 * layers appear only when the spec carries them explicitly. */
export function characterTraitSummary(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  return KATLAS_CHAR_LAYERS
    .filter((layer) => s[layer.key] !== undefined)
    .map((layer) => charLayerOption(layer.key, s[layer.key]).name)
    .join(' · ');
}

/* Deterministic per-colour shading for seams/under-layers:
 * multiply each RGB channel by f (0..1), clamp, re-encode. */
export function shadeHex(hex, f) {
  const n = parseInt(String(hex).slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

/* ---- voxel model (RENDERER v2) ----
 * Deterministic: the same spec always yields the same block
 * list, in the same order (sorted by y, then z, then x), on
 * every client. Returns [[x, y, z, "#rrggbb"], ...]. */
export function buildCharacterModel(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  const body = charLayerOption('body', s.body);
  const skin = charLayerOption('skin', s.skin).color;
  const hairStyle = s.hair;
  const hc = charLayerOption('hairColor', s.hairColor).color;
  const face = charLayerOption('face', s.face);
  const outfit = charLayerOption('outfit', s.outfit);
  const acc = s.accessory;
  const aura = charLayerOption('aura', s.aura);
  const gear = characterGear(s);
  const head = gear.head, feet = gear.feet;
  const B = new Map();
  const put = (x, y, z, c) => {
    if (x < 0 || x > 7 || z < 0 || z > 3 || y < 0 || y > 26) return;
    B.set(x + ',' + y + ',' + z, [x, y, z, c]);
  };
  const legLen = body.legLen, torsoLen = body.torsoLen;
  const hipY = legLen;
  const torsoY0 = legLen + 1, torsoY1 = legLen + torsoLen;
  const neckY = torsoY1 + 1;
  const headY0 = neckY + 1, headY1 = headY0 + 4;
  const capY = headY1 + 1, topY = capY + 1;
  const tx0 = 4 - body.torsoW / 2, tx1 = 4 + body.torsoW / 2 - 1;
  const hx0 = 4 - body.hipW / 2, hx1 = 4 + body.hipW / 2 - 1;
  const sx0 = 4 - body.shoulderW / 2, sx1 = 4 + body.shoulderW / 2 - 1;
  let x, y, z;
  /* feet + legs: footwear rows (sole + toe cap forward at
   * z=3), then segmented pants with a darker knee seam; long
   * outfits drape a skirt over the top two leg rows. */
  const bare = !feet || feet.id === 'barefoot';
  const shoe = bare ? skin : feet.main;
  const sole = bare ? shadeHex(skin, 0.8) : feet.sole;
  for (x = 2; x <= 5; x++) {
    for (z = 0; z <= 2; z++) put(x, 0, z, z === 0 ? shadeHex(shoe, 0.7) : sole);
    put(x, 0, 3, shoe); /* toe cap */
    for (z = 0; z <= 2; z++) put(x, 1, z, shoe);
    if (!bare && feet.accent) put(x, 1, 2, feet.accent);
  }
  const kneeY = legLen - 2;
  for (y = 2; y < legLen; y++) {
    for (x = 2; x <= 5; x++) {
      for (z = 0; z <= 2; z++) {
        put(x, y, z, y === kneeY ? shadeHex(outfit.pants, 0.72) : outfit.pants);
      }
    }
    if (outfit.detail === 'rips' && y === kneeY) {
      put(2, y, 2, skin); put(5, y, 2, skin); /* ripped-jean skin flashes */
    }
  }
  if (outfit.long) {
    for (y = legLen - 2; y < legLen; y++) {
      for (x = tx0; x <= tx1; x++) {
        for (z = 0; z <= 2; z++) put(x, y, z, shadeHex(outfit.primary, 0.9));
      }
    }
  }
  /* hips + belt row */
  for (x = hx0; x <= hx1; x++) {
    for (z = 0; z <= 2; z++) put(x, hipY, z, shadeHex(outfit.primary, 0.92));
  }
  /* torso: tapered widths, belt at the bottom row, PROUD
   * front relief layer at z=3 with the outfit emblem. */
  for (y = torsoY0; y <= torsoY1; y++) {
    const w = y === torsoY0 ? body.hipW
      : (y === torsoY1 && body.shoulderW > body.torsoW)
        ? body.shoulderW : body.torsoW;
    const wx0 = 4 - w / 2, wx1 = 4 + w / 2 - 1;
    for (x = wx0; x <= wx1; x++) {
      for (z = 0; z <= 2; z++) {
        put(x, y, z, y === torsoY0 ? shadeHex(outfit.primary, 0.55)
          : outfit.primary);
      }
    }
    if (y === torsoY0) { put(3, y, 2, outfit.accent); put(4, y, 2, outfit.accent); }
    if (y > torsoY0) {
      for (x = wx0; x <= wx1; x++) put(x, y, 3, outfit.primary);
    }
  }
  /* chest emblem on the relief layer (top two torso rows) */
  const emb = outfit.emblem || null;
  if (emb === 'medallion') {
    put(3, torsoY1, 3, '#f4c542'); put(4, torsoY1, 3, '#f4c542');
    put(3, torsoY1 - 1, 3, '#f4c542'); put(4, torsoY1 - 1, 3, '#f4c542');
  } else if (emb === 'rune') {
    for (y = torsoY0 + 1; y <= torsoY1; y++) put(3, y, 3, outfit.accent);
    put(4, torsoY1, 3, outfit.accent); put(4, torsoY0 + 1, 3, outfit.accent);
  } else if (emb === 'wave') {
    put(2, torsoY1 - 1, 3, outfit.accent); put(3, torsoY1, 3, outfit.accent);
    put(4, torsoY1 - 1, 3, outfit.accent); put(5, torsoY1, 3, outfit.accent);
  } else if (emb === 'hammer') {
    put(3, torsoY1, 3, outfit.accent); put(4, torsoY1, 3, outfit.accent);
    put(3, torsoY1 - 1, 3, outfit.accent);
    put(4, torsoY1 - 2, 3, outfit.accent);
  } else {
    put(3, torsoY1, 3, outfit.accent); put(4, torsoY1, 3, outfit.accent);
    put(3, torsoY1 - 1, 3, outfit.accent); put(4, torsoY1 - 1, 3, outfit.accent);
  }
  /* arms: shoulder pad, sleeve rows, elbow seam, forearm by
   * sleeve style, skin hand at the bottom. */
  const ax0 = Math.max(0, tx0 - 1), ax1 = Math.min(7, tx1 + 1);
  for (y = hipY; y <= torsoY1; y++) {
    for (z = 0; z <= 1; z++) {
      let c;
      if (y === hipY) c = skin; /* hand */
      else if (y >= torsoY1 - 1) c = outfit.primary; /* sleeve cap */
      else if (y === torsoY1 - 2) c = shadeHex(outfit.primary, 0.7); /* elbow seam */
      else if (outfit.sleeve === 'short' || outfit.sleeve === 'vest') c = skin;
      else c = outfit.primary;
      put(ax0, y, z, c);
      put(ax1, y, z, c);
    }
  }
  /* neck + head: jaw row narrower, full rows above, ears,
   * nose proud at z=3. */
  for (x = 3; x <= 4; x++) {
    for (z = 0; z <= 2; z++) put(x, neckY, z, skin);
  }
  for (x = 2; x <= 5; x++) {
    for (z = 0; z <= 2; z++) put(x, headY0, z, shadeHex(skin, 0.94));
  }
  for (y = headY0 + 1; y <= headY1; y++) {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, y, z, skin);
    }
  }
  put(0, headY0 + 2, 1, shadeHex(skin, 0.9));
  put(7, headY0 + 2, 1, shadeHex(skin, 0.9));
  put(3, headY0 + 1, 3, shadeHex(skin, 0.88));
  put(4, headY0 + 1, 3, shadeHex(skin, 0.88));
  /* face on the front relief plane (z=3): eyes row
   * headY0+3, brow row headY0+4, mouth at headY0+1. */
  put(2, headY0 + 3, 3, face.eye);
  put(5, headY0 + 3, 3, face.eye);
  put(2, headY0 + 3, 2, face.eye);
  put(5, headY0 + 3, 2, face.eye);
  if (face.brows) {
    put(1, headY0 + 4, 3, hc); put(2, headY0 + 4, 3, hc);
    put(5, headY0 + 4, 3, hc); put(6, headY0 + 4, 3, hc);
  }
  const my = headY0 + 1;
  if (face.mouthShape === 'grin') {
    put(2, my, 3, face.mouth);
    put(5, my, 3, face.mouth);
    if (face.teeth) { put(3, my, 3, '#f5f5f7'); put(4, my, 3, '#f5f5f7'); }
    else { put(3, my, 3, face.mouth); put(4, my, 3, face.mouth); }
  } else if (face.mouthShape === 'frown') {
    put(3, my, 3, face.mouth); put(4, my, 3, face.mouth);
    put(2, headY0, 3, face.mouth); put(5, headY0, 3, face.mouth);
  } else if (face.mouthShape === 'smirk') {
    put(4, my, 3, face.mouth); put(5, my, 3, face.mouth);
    put(5, my + 1, 3, face.mouth);
  } else if (face.mouthW === 2) {
    put(3, my, 3, face.mouth); put(4, my, 3, face.mouth);
  } else {
    put(3, my, 3, face.mouth);
  }
  if (face.blush) {
    put(1, headY0 + 1, 3, '#ff8fa3');
    put(6, headY0 + 1, 3, '#ff8fa3');
  }
  /* hair: cap + volume, with a darker under-layer at the
   * hairline (sides/back of the top head row). */
  const under = shadeHex(hc, 0.62);
  const hairline = () => {
    for (x = 2; x <= 5; x++) put(x, headY1, 0, under);
    put(1, headY1, 0, under); put(1, headY1, 1, under); put(1, headY1, 2, under);
    put(6, headY1, 0, under); put(6, headY1, 1, under); put(6, headY1, 2, under);
  };
  const capFull = () => {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, capY, z, hc);
    }
  };
  switch (hairStyle) {
    case 'bald': break;
    case 'buzz': hairline(); capFull(); break;
    case 'fade':
      hairline(); capFull();
      put(1, headY1, 0, hc); put(1, headY1, 1, hc); put(1, headY1, 2, hc);
      put(6, headY1, 0, hc); put(6, headY1, 1, hc); put(6, headY1, 2, hc);
      break;
    case 'spikes':
      hairline(); capFull();
      put(1, topY, 1, hc); put(3, topY, 0, hc); put(5, topY, 2, hc);
      put(6, topY, 1, hc); put(3, topY + 1, 1, hc);
      break;
    case 'mohawk':
      for (x = 3; x <= 4; x++) {
        for (z = 0; z <= 2; z++) { put(x, capY, z, hc); put(x, topY, z, hc); }
      }
      put(3, topY + 1, 1, hc); put(4, topY + 1, 1, hc);
      break;
    case 'waves':
      hairline(); capFull();
      for (x = 1; x <= 6; x++) put(x, headY1, 2, hc);
      break;
    case 'bun':
      hairline(); capFull();
      put(3, topY, 0, hc); put(4, topY, 0, hc);
      put(3, topY, 1, hc); put(4, topY, 1, hc);
      break;
    case 'ponytail':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) put(3, y, 0, hc);
      break;
    case 'braids':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) {
        put(1, y, 2, hc); put(6, y, 2, hc);
      }
      break;
    case 'dreads':
      hairline(); capFull();
      for (y = headY0 + 1; y <= headY1; y++) {
        for (z = 0; z <= 2; z++) { put(1, y, z, hc); put(6, y, z, hc); }
      }
      for (y = headY0 + 2; y <= headY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'long':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) {
        for (x = 1; x <= 6; x++) put(x, y, 0, hc);
        put(1, y, 1, hc); put(6, y, 1, hc);
      }
      for (y = torsoY0; y <= torsoY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'afro':
      hairline(); capFull();
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, topY, z, hc);
      }
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, topY + 1, z, hc);
      }
      for (z = 0; z <= 2; z++) { put(0, headY1, z, hc); put(7, headY1, z, hc); }
      break;
    default: break;
  }
  /* headwear (resolved piece; drawn over hair) */
  if (head && head.id !== 'none' && head.id !== 'auto') {
    const hm = head.main, ht = head.trim;
    if (head.kind === 'cap') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
        put(x, headY1, 3, shadeHex(hm, 0.8)); /* brim */
      }
      put(3, topY, 1, ht); put(4, topY, 1, ht);
    } else if (head.kind === 'beanie') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) { put(x, capY, z, hm); put(x, headY1, z, hm); }
        put(x, headY1, 3, ht);
      }
    } else if (head.kind === 'bucket') {
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
        put(x, headY1, 3, shadeHex(hm, 0.85));
      }
      put(0, headY1, 1, shadeHex(hm, 0.85)); put(7, headY1, 1, shadeHex(hm, 0.85));
      put(0, headY1, 2, shadeHex(hm, 0.85)); put(7, headY1, 2, shadeHex(hm, 0.85));
    } else if (head.kind === 'band' || head.kind === 'bandana') {
      for (x = 1; x <= 6; x++) { put(x, headY1, 2, hm); put(x, headY1, 0, hm); }
      put(1, headY1, 1, hm); put(6, headY1, 1, hm);
      if (head.kind === 'bandana') {
        put(6, headY0 + 3, 0, shadeHex(hm, 0.8));
        put(6, headY0 + 2, 0, shadeHex(hm, 0.8));
        put(3, headY1, 2, ht); put(4, headY1, 2, ht);
      }
    } else if (head.kind === 'hood') {
      for (y = headY0 + 2; y <= capY; y++) {
        for (x = 0; x <= 7; x++) put(x, y, 0, hm);
        put(0, y, 1, hm); put(7, y, 1, hm);
        put(0, y, 2, hm); put(7, y, 2, hm);
      }
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
      }
      for (x = 1; x <= 6; x++) put(x, capY, 2, ht);
      for (x = 2; x <= 5; x++) {
        for (z = 0; z <= 2; z++) put(x, neckY, z, shadeHex(hm, 0.9));
      }
    } else if (head.kind === 'visor') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, headY1, z, hm);
        put(x, headY0 + 3, 3, ht); /* gold lens over the eyes */
      }
      put(1, headY0 + 3, 2, hm); put(6, headY0 + 3, 2, hm);
    } else if (head.kind === 'mask') {
      for (y = headY0; y <= headY0 + 2; y++) {
        for (x = 1; x <= 6; x++) put(x, y, 3, hm);
      }
      put(3, headY0 + 1, 3, ht); put(4, headY0 + 1, 3, ht);
      put(1, headY0 + 1, 1, hm); put(6, headY0 + 1, 1, hm);
    }
  }
  /* accessory */
  switch (acc) {
    case 'none': break;
    case 'chain': {
      const gold = '#f4c542';
      put(tx0, torsoY1, 3, gold); put(tx1, torsoY1, 3, gold);
      put(3, torsoY1 - 1, 3, gold); put(4, torsoY1 - 1, 3, gold);
      break;
    }
    case 'gold-medallion': {
      const gold = '#f4c542';
      put(tx0, torsoY1, 3, gold); put(tx1, torsoY1, 3, gold);
      put(3, torsoY1 - 1, 3, gold); put(4, torsoY1 - 1, 3, gold);
      put(3, torsoY1 - 2, 3, gold); put(4, torsoY1 - 2, 3, '#ffd94a');
      break;
    }
    case 'vinyl-charm':
      put(3, torsoY1 - 1, 3, '#17171a'); put(4, torsoY1 - 1, 3, '#17171a');
      put(3, torsoY1 - 2, 3, '#17171a'); put(4, torsoY1 - 2, 3, outfit.accent);
      break;
    case 'glow-wristband':
      put(ax1, hipY + 1, 1, '#39ff6a'); put(ax0, hipY + 1, 1, '#39ff6a');
      put(ax1, hipY + 1, 0, '#39ff6a'); put(ax0, hipY + 1, 0, '#39ff6a');
      break;
    case 'side-bag':
      put(ax0, hipY, 2, '#8a5a2b'); put(ax0, hipY, 3, '#8a5a2b');
      put(ax0, hipY + 1, 3, '#6b4a26');
      put(3, torsoY1 - 1, 3, '#8a5a2b');
      break;
    case 'scroll-case':
      put(3, torsoY0 + 1, 0, '#d9c9a3'); put(4, torsoY0 + 1, 0, '#d9c9a3');
      put(3, torsoY0 + 2, 0, '#d9c9a3'); put(4, torsoY0 + 2, 0, '#8a5a2b');
      break;
    case 'headphones': {
      const band = '#232733';
      put(0, headY0 + 1, 1, '#e10618'); put(0, headY0 + 2, 1, '#e10618');
      put(7, headY0 + 1, 1, '#e10618'); put(7, headY0 + 2, 1, '#e10618');
      for (x = 1; x <= 6; x++) put(x, topY, 1, band);
      break;
    }
    case 'crown': {
      const gold = '#f4c542';
      for (x = 1; x <= 6; x++) { put(x, topY, 0, gold); put(x, topY, 2, gold); }
      put(1, topY, 1, gold); put(6, topY, 1, gold);
      put(1, topY + 1, 0, gold); put(6, topY + 1, 0, gold);
      put(1, topY + 1, 2, gold); put(6, topY + 1, 2, gold);
      break;
    }
    case 'cap': {
      const cap = '#e10618';
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, cap);
        put(x, headY1, 2, cap);
      }
      break;
    }
    case 'shades':
      for (x = 1; x <= 6; x++) put(x, headY0 + 3, 3, '#101014');
      break;
    case 'mic':
      put(ax1, hipY + 1, 2, '#17171a');
      put(ax1, hipY + 2, 2, '#d8d8dc');
      break;
    case 'sword':
      put(ax1, hipY + 1, 2, '#f4c542');
      put(ax1, hipY + 2, 2, '#d8d8dc');
      put(ax1, hipY + 3, 2, '#d8d8dc');
      put(ax1, hipY + 4, 2, '#d8d8dc');
      put(ax1, hipY + 5, 2, '#d8d8dc');
      break;
    case 'shield':
      for (y = torsoY0; y <= torsoY1 - 1; y++) put(ax0, y, 2, '#8d8d93');
      put(ax0, torsoY0 + 1, 2, outfit.accent);
      break;
    case 'halo': {
      const gold = '#ffd94a';
      for (x = 2; x <= 5; x++) { put(x, topY + 1, 0, gold); put(x, topY + 1, 2, gold); }
      put(2, topY + 1, 1, gold); put(5, topY + 1, 1, gold);
      break;
    }
    case 'black-halo': {
      const dark = '#17171a';
      for (x = 2; x <= 5; x++) { put(x, topY + 1, 0, dark); put(x, topY + 1, 2, dark); }
      put(2, topY + 1, 1, dark); put(5, topY + 1, 1, dark);
      break;
    }
    case 'earrings':
      put(1, headY0 + 1, 3, '#f4c542');
      put(6, headY0 + 1, 3, '#f4c542');
      break;
    case 'bandana': {
      const bc = '#27408b';
      for (x = 1; x <= 6; x++) {
        put(x, headY1, 2, bc);
        put(x, headY1, 0, bc);
      }
      put(1, headY1, 1, bc); put(6, headY1, 1, bc);
      break;
    }
    default: break;
  }
  /* aura (drawn last: it wins ties against hair/accessory) */
  if (aura && aura.color) {
    if (aura.ring === 'feet' || aura.ring === 'posts') {
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) {
          if (x === 0 || x === 7 || z === 2) put(x, 0, z, aura.color);
        }
      }
      if (aura.ring === 'posts') {
        for (y = 1; y <= 2; y++) {
          put(0, y, 0, aura.color); put(7, y, 0, aura.color);
          put(0, y, 2, aura.color); put(7, y, 2, aura.color);
        }
      }
    } else if (aura.ring === 'top') {
      for (x = 2; x <= 5; x++) {
        put(x, topY + 1, 0, aura.color); put(x, topY + 1, 2, aura.color);
      }
      put(2, topY + 1, 1, aura.color); put(5, topY + 1, 1, aura.color);
    }
  }
  return [...B.values()].sort((a, b) =>
    (a[1] - b[1]) || (a[2] - b[2]) || (a[0] - b[0]));
}

/* Stable fingerprint of the model a spec rebuilds to:
 * FNV-1a 32-bit over the canonical model JSON. Two clients
 * agree on a character iff their hashes match. (Renderer v2
 * changed the model for every spec on 2026-12-26 — the SPEC
 * and its key did not change.) */
export function characterModelHash(spec) {
  const model = buildCharacterModel(spec);
  if (!model) return null;
  const text = JSON.stringify(model);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}

/* ---- GUEST GHOST model (DeWayn 2026-12-26 18:53) ----
 * Visitors WITHOUT a claimed citizen walk as a Ghost — a
 * friendly voxel spirit, name exactly 'Guest'. Neutral by
 * construction: no human body, no traits, no spec. The model
 * is a built-in constant in the same citizen coordinate
 * space (x 0..7, z 0..3, y up): a sheet ghost — domed head,
 * wavy hem, soft white #f4f6ff with shaded sides/back, gold
 * #f4c542 eyes + trim on the front face (front = z 3).
 * Translucency is palette-level only: the instanced city
 * shader is opaque RGB, so the ghost reads as a pale spirit
 * by colour, not by alpha — stated honestly, never faked.
 * The city draw gives ghosts a hover bob (lifted sine, no
 * walk cycle) via the session kind flag. */
export const KATLAS_GHOST_DISPLAY_NAME = 'Guest';
export const KATLAS_GHOST_COLOR = '#f4f6ff';
export const KATLAS_GHOST_GOLD = '#f4c542';
export function buildGhostModel() {
  const main = KATLAS_GHOST_COLOR;
  const side = shadeHex(main, 0.86);
  const back = shadeHex(main, 0.76);
  const gold = KATLAS_GHOST_GOLD;
  const B = new Map();
  const put = (x, y, z, c) => {
    if (x < 0 || x > 7 || z < 0 || z > 3 || y < 0 || y > 26) return;
    B.set(x + ',' + y + ',' + z, [x, y, z, c]);
  };
  const tone = (x, z) => (z === 0 ? back
    : (x === 1 || x === 6) ? side : main);
  let x, y, z;
  /* wavy hem: two dangling scallops at y=0, full sheet at y=1 */
  for (const hx of [1, 2, 4, 5]) {
    for (z = 0; z <= 3; z++) put(hx, 0, z, tone(hx, z));
  }
  for (y = 1; y <= 7; y++) {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 3; z++) put(x, y, z, tone(x, z));
    }
  }
  /* little side arms */
  for (y = 4; y <= 5; y++) {
    for (const ax of [0, 7]) {
      for (z = 1; z <= 2; z++) put(ax, y, z, side);
    }
  }
  /* domed head */
  for (y = 8; y <= 9; y++) {
    for (x = 2; x <= 5; x++) {
      for (z = 0; z <= 3; z++) put(x, y, z, tone(x, z));
    }
  }
  for (x = 3; x <= 4; x++) {
    for (z = 1; z <= 2; z++) put(x, 10, z, main);
  }
  /* face on the front (z = 3): gold eyes, gold cheek trim,
   * gold dome trim */
  put(2, 6, 3, gold); put(5, 6, 3, gold);
  put(2, 5, 3, gold); put(5, 5, 3, gold);
  put(3, 9, 3, gold); put(4, 9, 3, gold);
  return [...B.values()].sort((a, b) =>
    (a[1] - b[1]) || (a[2] - b[2]) || (a[0] - b[0]));
}
export function ghostModelHash() {
  const text = JSON.stringify(buildGhostModel());
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
