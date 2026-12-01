// The relic places' hand-set look (2026-11-30): a centrepiece and a ring of props from data/world_paint.json dress,
// at the x,z of each relic place in data/hidden_places.json (src/world_features.js dressPropsInChunk), with a
// clearing stamp so random trees keep off it (src/world_paint.js).
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dressPropsInChunk } from '../src/world_features.js';
import { buildChunk } from '../src/sim/chunk_gen.js';
import { passable } from '../src/sim/world_data.js';
const read = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
const world = read('data/world.json'), paint = { ...read('data/world_paint.json'), ...read('data/world_crossings.json') }, H = read('data/hidden_places.json'), art = read('data/art.json');
const chunks = read('data/world_chunks.json'), cfg = { ...chunks, paint, biomeProps: read('data/biome_props.json') };
const D = paint.dress, relics = H.places.filter(p => !p.find && p.kind === 'relic');
assert.equal(relics.length, 7, 'seven relic places');
for (const p of relics) {
  const d = D.places.find(d => d.id === p.id);
  assert.ok(d, `${p.name} has its dressing`);
  assert.deepEqual([d.x, d.z], [p.x, p.z], `${p.name}: dressing sits on the place`);
  const items = [[d.centre, ...d.centreAt], ...d.items];
  assert.ok(d.items.length >= 8 && d.centre === `relic_${p.id}`, `${p.name}: its own painting and a real ring (${d.items.length})`);
  for (const [name, dx, dz] of items) {
    assert.ok(art.items[name], `${p.name}: ${name} is in art.json`);
    assert.ok(existsSync(new URL(`../art/props/${name}.png`, import.meta.url)), `${p.name}: art/props/${name}.png`);
    assert.ok(Math.hypot(dx, dz) <= D.r, `${p.name}: ${name} inside the clearing`);
    assert.ok(passable(world, d.x + dx, d.z + dz), `${p.name}: ${name} stands on open ground`);
  }
  // every item comes out of exactly one chunk, whatever the chunk size
  const S = chunks.chunk, got = [];
  for (let cx = Math.floor((d.x - 40) / S); cx <= Math.floor((d.x + 40) / S); cx++) for (let cz = Math.floor((d.z - 40) / S); cz <= Math.floor((d.z + 40) / S); cz++)
    got.push(...dressPropsInChunk(D, cx * S, cz * S, S).filter(q => q.feature === p.id));
  assert.equal(got.length, items.length, `${p.name}: each prop drawn once`);
  // walk blockers (tools/finds/dress_solids.py): the painting and the hard ring pieces, nobody inside or hidden behind them
  assert.ok(d.solid?.length, `${p.name}: solid parts`);
  for (const [a0, b0, a1, b1] of d.solid) assert.ok(a1 > a0 && b1 > b0, `${p.name}: solid box the right way round`);
  const blocked = (x, z) => d.solid.some(([a0, b0, a1, b1]) => x >= a0 && x <= a1 && z >= b0 && z <= b1);
  const [ffa, ffb] = art.items[d.centre].foot, [ccx, ccz] = d.centreAt;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) assert.ok(blocked(ccx + (i / 4 - 0.5) * ffa * 0.98, ccz + (j / 4 - 0.5) * ffb * 0.98), `${p.name}: the painting's foot is solid`);
  for (const [name, dx, dz] of d.items) if (!/grass|fern|reeds|scrub|tussock|drift|bush|orchard|cemetery/.test(name)) assert.ok(blocked(dx, dz), `${p.name}: ${name} is solid`);
  let open = 0, all = 0;
  for (let x = -D.r; x <= D.r; x += 1) for (let z = -D.r; z <= D.r; z += 1) if (Math.hypot(x, z) <= D.r) { all++; if (!blocked(x, z)) open++; }
  assert.ok(open / all > 0.45, `${p.name}: room to walk and fight (${Math.round(100 * open / all)}% open)`);
  let near = false;
  for (let a = 0; a < 16 && !near; a++) near = !blocked(Math.cos(a * Math.PI / 8) * 3, Math.sin(a * Math.PI / 8) * 3);
  assert.ok(near, `${p.name}: open ground by the place for the boss`);
  { const S0 = chunks.chunk, [a0, b0, a1, b1] = d.solid[0];
    const hit = buildChunk(world, cfg, Math.floor((d.x + a0) / S0), Math.floor((d.z + b0) / S0), 1).blockers.filter(b => b.kind === 'site_dress');
    assert.ok(hit.length, `${p.name}: the solid parts block walking`); }
  // the clearing: no generated tree or rock within half the radius of the centre
  const own = [];
  for (let cx = Math.floor((d.x - 30) / S); cx <= Math.floor((d.x + 30) / S); cx++) for (let cz = Math.floor((d.z - 30) / S); cz <= Math.floor((d.z + 30) / S); cz++)
    own.push(...buildChunk(world, cfg, cx, cz, 1).props.filter(q => Math.hypot(q.x - d.x, q.z - d.z) < D.r * 0.5));
  assert.equal(own.length, 0, `${p.name}: random props keep off the middle (${own.map(q => q.art || q.kind).join(', ')})`);
}
console.log('relic dress ok', D.places.map(d => `${d.id} ${d.items.length + 1}`).join(', '));
