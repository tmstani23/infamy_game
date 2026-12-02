// Loop 1: the 17 river crossings (9 bridges, 8 fords) sit on their river, have walkable banks, are
// the only way over (or the only short way), and real island routes (sim/areas.js HPA*) use them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAreas } from '../src/sim/areas.js';
import { existsSync } from 'node:fs';
import { terrainAt, passable } from '../src/sim/world_data.js';
import { createPaint } from '../src/world_paint.js';
import { crossingPropsInChunk, riverDirection, bridgeSpans } from '../src/world_features.js';

const data = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const world = data('world'), cfg = data('world_chunks');
const R = world.rules.fordRadius;
assert.equal(world.fords.length, 17);
assert.equal(world.fords.filter(f => f.kind === 'bridge').length, 9);
assert.equal(world.fords.filter(f => f.kind === 'ford').length, 8);

// distance of a point to a river polyline, and the local direction
function riverNear(f) {
  const r = world.rivers.find(r => r.id === f.river);
  let best = { d: Infinity };
  for (let i = 0; i < r.points.length - 1; i++) {
    const [a, b] = [r.points[i], r.points[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((f.x - a[0]) * dx + (f.z - a[1]) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(a[0] + t * dx - f.x, a[1] + t * dz - f.z);
    if (d < best.d) best = { d, dx, dz, r };
  }
  const n = Math.hypot(best.dx, best.dz);
  return { ...best, nx: -best.dz / n, nz: best.dx / n };
}
// first walkable land point leaving the crossing along the river's normal, on each side
function bank(f, k, sign, extra = 60) {
  for (let s = 60; s <= 420; s += 20) {
    const x = f.x + sign * k.nx * s, z = f.z + sign * k.nz * s;
    if (terrainAt(world, x, z) !== 'r' && passable(world, x, z)) return [x + sign * k.nx * extra, z + sign * k.nz * extra];
  }
  return null;
}
// distance from a point to the nearest part of a path
function near(points, f) {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((f.x - a[0]) * dx + (f.z - a[1]) * dz) / L));
    best = Math.min(best, Math.hypot(a[0] + t * dx - f.x, a[1] + t * dz - f.z));
  }
  return best;
}

const areas = createAreas({ world, cfg, seed: 1 });
const bad = [];
for (const f of world.fords) {
  const k = riverNear(f);
  assert.equal(terrainAt(world, f.x, f.z), 'r', `${f.id} sits on a river cell`);
  assert.ok(k.d < 30, `${f.id} sits on its river line (${k.d.toFixed(0)} u off)`);
  const A = bank(f, k, 1), B = bank(f, k, -1);
  assert.ok(A && B, `${f.id} has walkable banks on both sides`);
  assert.ok(passable(world, f.x, f.z), `${f.id} is walkable`);
  const r = areas.route(A[0], A[1], B[0], B[1]);
  assert.ok(r && r.points.length, `${f.id} has a route across`);
  const pts = [A, ...r.points];
  const used = near(pts, f);
  // a route may use a nearer crossing, but the path units really walk (fine grid) never wades anywhere else
  areas.update([{ place: 'world', x: f.x, z: f.z }]);
  const A2 = bank(f, k, 1, 10), B2 = bank(f, k, -1, 10), nA = areas.nav.nearestFree(...A2), nB = areas.nav.nearestFree(...B2);   // just off the water: a bank point can sit on a tree
  assert.ok(nA && nB, `${f.id} banks near free ground (${A2.map(Math.round)} ${B2.map(Math.round)})`);
  const [a0, a1] = nA, [b0, b1] = nB;
  // a long trip is refined only ahead (replanAt coarse waypoints follow): ask again from the refined end, as crews do
  const wp = [[a0, a1]];
  for (let leg = 0; leg < 6 && Math.hypot(wp.at(-1)[0] - b0, wp.at(-1)[1] - b1) > 1; leg++) {
    const walk = areas.nav.findPath(...wp.at(-1), b0, b1);
    assert.ok(walk && walk.length, `${f.id} has a walked path across`);
    wp.push(...walk.slice(0, walk.length - (walk.replanAt || 0)));
  }
  assert.ok(Math.hypot(wp.at(-1)[0] - b0, wp.at(-1)[1] - b1) <= 1, `${f.id} walked path reaches the far bank`);
  for (let i = 0; i < wp.length - 1; i++) for (let t = 0; t <= 1; t += 0.05) {
    const x = wp[i][0] + (wp[i + 1][0] - wp[i][0]) * t, z = wp[i][1] + (wp[i + 1][1] - wp[i][1]) * t;
    if (terrainAt(world, x, z) === 'r') assert.ok([[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([u, v]) => passable(world, x + u, z + v)), `${f.id}: route wades river at ${x | 0},${z | 0} off the crossing art`);   // 1.5 u: walk-grid cell
  }
  // only the crossing art is walkable (2026-11-20): the water beside a bridge deck or past a ford's gravel bar blocks
  const off = f.kind === 'bridge' ? 25 : 130;
  for (const s of [-1, 1]) { const x = f.x + s * k.dx / Math.hypot(k.dx, k.dz) * off, z = f.z + s * k.dz / Math.hypot(k.dx, k.dz) * off;
    if (terrainAt(world, x, z) === 'r') assert.ok(!passable(world, x, z), `${f.id}: river ${off} u along the flow is not walkable`); }
  if (used > R) bad.push(`${f.id} (route passes ${used.toFixed(0)} u away, via another crossing)`);
}
// Drawing: gravel bar at every ford (not elsewhere), plank strip across the river at every bridge.
const pc = { ...data('world_paint'), ...data('world_crossings') }, paint = createPaint(world, pc);
for (const f of world.fords.filter(f => f.kind === 'ford')) {
  assert.ok(paint.fordAt(f.x, f.z) > 0.9, `${f.id} has a gravel bar`);
  assert.equal(paint.fordAt(f.x + 400, f.z + 400), 0, `${f.id} gravel stays local`);
  const o = paint.paintChunk(Math.floor(f.x / 250) * 250, Math.floor(f.z / 250) * 250, 250, { segs: [], stamps: [] });
  const k = Math.floor((f.z - Math.floor(f.z / 250) * 250) / 250 * (o.N - 2) + 1) * o.N + Math.floor((f.x - Math.floor(f.x / 250) * 250) / 250 * (o.N - 2) + 1);
  assert.ok(o.O[k * 4] < 0.5 * 255, `${f.id}: ford water is thin`);
  assert.ok(o.O[k * 4 + 1] > 150, `${f.id}: ford has the clear shallow look`);
}
for (const f of world.fords.filter(f => f.kind === 'bridge')) assert.equal(paint.fordAt(f.x, f.z), 0, `${f.id} bridges get no gravel bar`);
const decals = [];
for (let z = 0; z < world.size.h; z += 250) for (let x = 0; x < world.size.w; x += 250) decals.push(...crossingPropsInChunk(world, x, z, 250, pc.bridge, paint.waterAt));
// P7 swing bridges (2026-12-01; 2026-12-02 built from small repeating pieces by render/swing_bridge_fx.js): only the
// winch hut is a prop; the stone landings, fixed boards and the turning deck come from the same spans
assert.equal(decals.filter(d => d.decal && d.kind === 'bridge').length, 0, 'no stretched bridge decals');
assert.equal(decals.filter(d => d.art === 'winch_hut').length, 9, 'one winch hut per bridge');
for (const a of ['props/bridge_boards.png', 'props/bridge_rail.png', 'props/swing_ring.png', 'props/truss_side.png', 'ground/cobbles.jpg', 'props/winch_hut.png', 'props/bridge_landing.png']) assert.ok(existsSync(new URL(`../art/${a}`, import.meta.url)), `${a} art exists`);
for (const s of bridgeSpans(world, pc.bridge, paint.waterAt)) {
  const r = riverDirection(world, s.f);
  assert.ok(Math.abs(Math.cos(s.angle) * r.tx + Math.sin(s.angle) * r.tz) < 1e-6, `${s.id} runs across the river`);
  assert.ok(s.len > 8 && s.len < 280, `${s.id} spans the painted water, not far past it (${s.len.toFixed(0)} u)`);
  assert.ok(s.deck >= s.w && s.deck <= 96 && s.deck + 2 * s.end + 8 <= s.len + 1e-6, `${s.id} deck fits between its landings with fixed boards each side`);
}
console.log('crossings routed through another crossing:', bad.length ? bad.join('; ') : 'none');
console.log('test_crossings: 17 crossings on the river, banks walkable, routes only wade on the crossing art, water beside it blocks, 8 gravel fords, 9 swing bridges (landings, deck and winch huts)');
