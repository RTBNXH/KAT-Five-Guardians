// KATLAS build generator (2026-12-26) — canonical module tests:
// every family x seed x params produces a valid, in-bounds,
// palette-only scene that fits the 65,000-byte inscription cap
// (worst-case header), generation is deterministic (same inputs
// -> identical envelope bytes), different seeds differ, the
// variation count is the computed families x themes x density
// x height x 2^32 figure, and generation is fast.
import assert from 'node:assert';
import {
  KATLAS_GEN_FAMILIES, KATLAS_GEN_VARIATIONS, katlasGenerateBuild,
  genVariantCount,
} from '../src/katlas-generate.js';
import {
  validateKatlasBuildData, parseKatlasInscription, KATLAS_MAX_BYTES,
} from '../src/katlas.js';

assert.deepEqual(KATLAS_GEN_FAMILIES.map((f) => f.id),
  ['city', 'town', 'houses', 'cabins', 'cave', 'castle', 'forest', 'ruins'],
  'the eight style families DeWayn named (plus Forest Village + Ruins)');

/* honest variation count: computed, >= DeWayn's million ask */
const themeTotal = KATLAS_GEN_FAMILIES.reduce((n, f) => n + f.themes.length, 0);
assert.equal(KATLAS_GEN_VARIATIONS, themeTotal * 10 * 3 * 4294967296);
assert.equal(genVariantCount(), KATLAS_GEN_VARIATIONS);
assert.ok(KATLAS_GEN_VARIATIONS >= 1000000, 'at least a million variations');

const envelope = (plot, v, data) => JSON.stringify(
  { p: 'katlas', op: 'build', plot, v, data });

let worstBytes = 0, worstMs = 0;
for (const fam of KATLAS_GEN_FAMILIES) {
  for (const seed of [0, 1, 2, 42, 123456789, 4294967295]) {
    for (const density of [1, 5, 10]) {
      for (const height of [0, 1, 2]) {
        for (let theme = 0; theme < fam.themes.length; theme++) {
          const opts = { density, height, theme };
          const t0 = performance.now();
          const a = katlasGenerateBuild(fam.id, seed, opts);
          const ms = performance.now() - t0;
          if (ms > worstMs) worstMs = ms;
          assert.ok(a, `${fam.id} generates`);
          assert.ok(a.blocks > 100, `${fam.id} scene is substantial (${a.blocks})`);
          /* validity: canonical validator (bounds + palette + shape) */
          const valid = validateKatlasBuildData(a.data);
          assert.ok(valid && valid.length === a.data.length,
            `${fam.id} seed ${seed} passes validateKatlasBuildData`);
          /* height cap */
          for (const c of a.data) assert.ok(c[1] < 64, 'height <= 64');
          /* fits the cap even with the worst-case header, and the
           * canonical inscription parser accepts the envelope */
          const env = envelope(99999999, 1000000, a.data);
          assert.equal(a.bytes, env.length, 'reported bytes are exact');
          assert.ok(env.length <= KATLAS_MAX_BYTES,
            `${fam.id} fits 65,000 B (${env.length})`);
          if (env.length > worstBytes) worstBytes = env.length;
          const parsed = parseKatlasInscription('application/json',
            envelope(50004949, 3, a.data));
          assert.ok(parsed && parsed.op === 'build', 'parser accepts envelope');
          /* determinism: identical inputs -> identical envelope bytes */
          const b = katlasGenerateBuild(fam.id, seed, opts);
          assert.equal(envelope(50004949, 3, b.data),
            envelope(50004949, 3, a.data), `${fam.id} deterministic`);
        }
      }
    }
  }
  /* different seeds differ */
  const s1 = katlasGenerateBuild(fam.id, 1, {});
  const s2 = katlasGenerateBuild(fam.id, 2, {});
  assert.notEqual(JSON.stringify(s1.data), JSON.stringify(s2.data),
    `${fam.id}: seed 1 != seed 2`);
  /* every theme is reachable and named */
  for (let t = 0; t < fam.themes.length; t++) {
    const g = katlasGenerateBuild(fam.id, 7, { theme: t });
    assert.equal(g.theme, t);
    assert.equal(g.themeName, fam.themes[t].name);
  }
}
/* unknown family fails closed */
assert.equal(katlasGenerateBuild('nope', 1, {}), null);
/* generation speed: the whole matrix ran in-process; the slowest
 * single generation must be far under the ~300 ms phone budget */
assert.ok(worstMs < 300, `slowest generation ${worstMs.toFixed(1)} ms < 300 ms`);
console.log(`PASS katlas-generate (worst envelope ${worstBytes} B, ` +
  `slowest generation ${worstMs.toFixed(1)} ms, ` +
  `${KATLAS_GEN_VARIATIONS.toLocaleString()} possible variations)`);
