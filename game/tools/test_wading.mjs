// Wading look (2026-12-01): sim/world_data.js wadeDepth on the real map. Run: node game/tools/test_wading.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wadeDepth, passable, terrainAt, streamEdge } from '../src/sim/world_data.js';

const world = JSON.parse(readFileSync(new URL('../data/world.json', import.meta.url)));
const fords = world.fords.filter(f => f.kind !== 'bridge'), bridges = world.fords.filter(f => f.kind === 'bridge');
assert.ok(fords.length && bridges.length);
for (const f of fords) { const d = wadeDepth(world, f.x, f.z); assert.ok(d > 0 && d <= 0.45, `ford ${f.id} centre is shallow water (${d})`); }
for (const b of bridges) assert.equal(wadeDepth(world, b.x, b.z), 0, `bridge ${b.id} deck is dry`);
let open = 0, dryLand = 0;
for (let x = 200; x < world.size.w; x += 97) for (let z = 200; z < world.size.h; z += 97) {
  const t = terrainAt(world, x, z), d = wadeDepth(world, x, z);
  if (t !== 'r') { assert.equal(d, streamEdge(world, x, z) < 0 ? d : 0); if (d === 0) dryLand++; }
  else if (d === 1) { assert.ok(!passable(world, x, z), 'open river is not walkable without the charm'); open++; }
}
assert.ok(open > 10 && dryLand > 100);
// P7f streams (2026-12-02): shallow wading water along each stream, walkable, dry a little way off
let wet = 0;
for (const s of world.streams) for (let k = 1; k < s.points.length - 2; k++) {
  const [x, z] = s.points[k];
  if (terrainAt(world, x, z) === 'r' || !passable(world, x, z)) continue;
  const d = wadeDepth(world, x, z);
  assert.ok(d >= 0.1 && d <= 0.22, `stream point (${x}, ${z}) is ankle deep (${d})`); wet++;
  const a = s.points[k - 1], tx = x - a[0], tz = z - a[1], n = Math.hypot(tx, tz);
  for (const side of [-1, 1]) { const px = x - tz / n * 22 * side, pz = z + tx / n * 22 * side;
    if (terrainAt(world, px, pz) !== 'r' && streamEdge(world, px, pz) > 0) assert.equal(wadeDepth(world, px, pz), 0); }
}
assert.ok(wet > 80, `stream points wade (${wet})`);
console.log('test_wading: ok');
