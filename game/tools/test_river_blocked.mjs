// River water stays solid with the painted island on (2026-12-03): with the game's real chunk settings (world_chunks.json
// plus paint and biome_props, as main.js builds them) every point of open river water lies inside a walk blocker.
// The prop scaling (biome_props propScale) once shrank the river's boxes and opened gaps to walk through.
//   node game/tools/test_river_blocked.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildChunk } from '../src/sim/chunk_gen.js';
import { passable, terrainAt } from '../src/sim/world_data.js';
const data = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const world = data('world'), cfg = { ...data('world_chunks'), paint: { ...data('world_paint'), ...data('world_crossings') }, biomeProps: data('biome_props') };
const S = cfg.chunk, rows = world.terrain.rows, C = world.terrain.cell, chunks = new Map();
const chunk = (cx, cz) => { const k = cx + ',' + cz; if (!chunks.has(k)) chunks.set(k, buildChunk(world, cfg, cx, cz, world.seed ?? 1, {})); return chunks.get(k); };
let points = 0, open = 0, first = null;
for (let i = 0; i < rows.length; i++) for (let j = 0; j < rows[0].length; j++) {
  if (rows[i][j] !== 'r' || (i * 31 + j * 17) % 7) continue;   // a spread sample of river cells
  for (const [fx, fz] of [[0.1337, 0.1291], [0.5113, 0.4927], [0.8719, 0.3133], [0.2937, 0.8311], [0.9713, 0.9689]]) {
    const x = (j + fx) * C, z = (i + fz) * C;
    if (terrainAt(world, x, z) !== 'r' || passable(world, x, z)) continue;
    points++;
    if (!chunk(Math.floor(x / S), Math.floor(z / S)).blockers.some(b => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ)) { open++; first ||= [x, z]; }
  }
}
assert.ok(points > 300, `sampled ${points} river points`);
assert.equal(open, 0, `${open} of ${points} river points have no blocker, first at ${first}`);
console.log(`test_river_blocked: ok (${points} river points in ${chunks.size} chunks, all solid)`);
