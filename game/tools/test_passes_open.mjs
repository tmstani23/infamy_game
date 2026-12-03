// Every mountain pass lets walkers through (2026-12-03, "not all passes have a way through"): with the game's
// real chunk blockers (world_chunks.json plus paint and biome_props, as main.js builds them: cliffs, river, trees,
// rocks), walked on a 1-unit grid with the nav pad,
//  1. each road (corridor) that runs through a pass connects from one side of the pass to the other, and
//  2. each pass joins the two sides of its range, whether or not a road runs through it.
// Also: no road line steps diagonally between two mountain cells that only touch at a corner (the cliff art draws
// that as a ridge across the road, and walkers cannot squeeze through; tools/seed_world.mjs opens them).
//   node game/tools/test_passes_open.mjs            (WORLD=<path> checks another world file)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildChunk } from '../src/sim/chunk_gen.js';
const data = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const world = process.env.WORLD ? JSON.parse(readFileSync(process.env.WORLD)) : data('world');
const cfg = { ...data('world_chunks'), paint: { ...data('world_paint'), ...data('world_crossings') }, biomeProps: data('biome_props') };
const S = cfg.chunk, C = world.terrain.cell, rows = world.terrain.rows, pad = cfg.navPad ?? 0.4, chunks = new Map();
const chunk = (cx, cz) => { const k = cx + ',' + cz; if (!chunks.has(k)) chunks.set(k, buildChunk(world, cfg, cx, cz, world.seed ?? 1, {})); return chunks.get(k); };
const R = 450, D = 2 * R;          // the box walked round each pass
const problems = [];

// 0. no corner pinch on any road line
for (const c of world.corridors) {
  let prev = null;
  for (let q = 0; q + 1 < c.points.length; q++) {
    const [ax, az] = c.points[q], [bx, bz] = c.points[q + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
    for (let t = 0; t <= n; t++) {
      const i = Math.floor((az + (bz - az) * t / n) / C), j = Math.floor((ax + (bx - ax) * t / n) / C);
      if (rows[i][j] === 'm') problems.push(`${c.id} runs over mountain at ${j * C},${i * C}`);
      if (prev && prev[0] !== i && prev[1] !== j && rows[prev[0]][j] === 'm' && rows[i][prev[1]] === 'm') problems.push(`${c.id} squeezes between two mountain corners at ${Math.max(j, prev[1]) * C},${Math.max(i, prev[0]) * C}`);
      prev = [i, j];
    }
  }
}

function walkGrid(px, pz) {
  const x0 = Math.round(px) - R, z0 = Math.round(pz) - R, open = new Uint8Array(D * D).fill(1);
  for (let cz = Math.floor(z0 / S); cz <= Math.floor((z0 + D) / S); cz++) for (let cx = Math.floor(x0 / S); cx <= Math.floor((x0 + D) / S); cx++)
    for (const b of chunk(cx, cz).blockers) {
      const i0 = Math.max(0, Math.floor(b.minZ - pad - z0)), i1 = Math.min(D - 1, Math.ceil(b.maxZ + pad - z0));
      const j0 = Math.max(0, Math.floor(b.minX - pad - x0)), j1 = Math.min(D - 1, Math.ceil(b.maxX + pad - x0));
      for (let i = i0; i <= i1; i++) { const z = z0 + i + 0.5; if (z <= b.minZ - pad || z >= b.maxZ + pad) continue;
        for (let j = j0; j <= j1; j++) { const x = x0 + j + 0.5; if (x > b.minX - pad && x < b.maxX + pad) open[i * D + j] = 0; } }
    }
  const comp = new Int32Array(D * D).fill(-1); let nc = 0;
  for (let s = 0; s < D * D; s++) {
    if (!open[s] || comp[s] >= 0) continue;
    const st = [s]; comp[s] = nc;
    while (st.length) { const k = st.pop(), i = (k / D) | 0, j = k % D;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || b < 0 || a >= D || b >= D) continue; const m = a * D + b; if (open[m] && comp[m] < 0) { comp[m] = nc; st.push(m); } } }
    nc++;
  }
  // the walk component nearest a point (a road point may sit on a tree's pad)
  const at = (x, z) => { const ci = Math.floor(z - z0), cj = Math.floor(x - x0);
    for (let r = 0; r <= 6; r++) for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) if (i >= 0 && j >= 0 && i < D && j < D && comp[i * D + j] >= 0) return comp[i * D + j];
    return -1; };
  return { at, comp, x0, z0 };
}

const spineSide = (range, x, z) => {   // signed distance from the range's spine (left/right of its direction)
  let best = Infinity, side = 0;
  for (let q = 0; q + 1 < range.spine.length; q++) {
    const [a, b] = [range.spine[q], range.spine[q + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)), d = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z);
    if (d < best) { best = d; side = Math.sign(dx * (z - a[1]) - dz * (x - a[0])); }
  }
  return side * best;
};

let roads = 0;
for (const p of world.passes) {
  const G = walkGrid(p.x, p.z), range = world.ranges.find(r => r.id === p.range);
  // 1. roads through the pass: where each road line enters and leaves the circle of radius R - 20
  for (const c of world.corridors) {
    const pts = [];
    for (let q = 0; q + 1 < c.points.length; q++) {
      const [ax, az] = c.points[q], [bx, bz] = c.points[q + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let t = 0; t <= n; t++) pts.push([ax + (bx - ax) * t / n, az + (bz - az) * t / n]);
    }
    const inside = pts.map(([x, z]) => Math.hypot(x - p.x, z - p.z) < R - 20);
    if (!inside.some(Boolean) || Math.min(...pts.map(([x, z]) => Math.hypot(x - p.x, z - p.z))) > world.rules.passRadius) continue;
    for (let s = 0; s < pts.length;) {   // each stretch inside the circle
      if (!inside[s]) { s++; continue; }
      let e = s; while (e + 1 < pts.length && inside[e + 1]) e++;
      const [a, b] = [pts[s], pts[e]], ca = G.at(...a), cb = G.at(...b);
      if (Math.sign(spineSide(range, ...a)) !== Math.sign(spineSide(range, ...b))) {
        roads++;
        if (ca < 0 || ca !== cb) problems.push(`${p.id}: road ${c.id} is cut between ${a.map(Math.round)} and ${b.map(Math.round)}`);
      }
      s = e + 1;
    }
  }
  // 2. the pass joins the two sides of its range: some walk area holds ground well off both sides of the spine
  const sides = new Map();
  for (let i = 0; i < D; i += 5) for (let j = 0; j < D; j += 5) {
    const c = G.comp[i * D + j]; if (c < 0) continue;
    const x = G.x0 + j + 0.5, z = G.z0 + i + 0.5; if (Math.hypot(x - p.x, z - p.z) > R) continue;
    const s = spineSide(range, x, z), f = sides.get(c) || sides.set(c, [0, 0]).get(c);
    if (s < -150) f[0]++; else if (s > 150) f[1]++;
  }
  if (![...sides.values()].some(([l, r]) => l > 50 && r > 50)) problems.push(`${p.id}: no way through from one side of ${range.id} to the other`);
}
console.log(problems.join('\n'));
assert.ok(roads >= 10, `only ${roads} road crossings of passes found`);
assert.equal(problems.length, 0, `${problems.length} blocked passes or roads`);
console.log(`test_passes_open: ok (${world.passes.length} passes, ${roads} road crossings, ${chunks.size} chunks)`);
