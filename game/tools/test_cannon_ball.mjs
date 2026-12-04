// Cannonballs on troops scatter and splash (2026-12-04, sim/cannon_ball.js, frontier.json war.cannonBall).
import { readFileSync } from 'node:fs';
import { scatterSpot, landBall } from '../src/sim/cannon_ball.js';
const F = JSON.parse(readFileSync(new URL('../data/frontier.json', import.meta.url))), CB = F.war.cannonBall;
let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// scatter: never past scatterNear at point blank or scatterFar at full range; no rng or no cfg = on the spot
let maxNear = 0, maxFar = 0;
for (let i = 0; i < 2000; i++) {
  const a = scatterSpot(CB, { x: 0, z: 0 }, { x: 0, z: 0.001 }, 42, rng); maxNear = Math.max(maxNear, Math.hypot(a.x, a.z - 0.001));
  const b = scatterSpot(CB, { x: 0, z: 0 }, { x: 42, z: 0 }, 42, rng); maxFar = Math.max(maxFar, Math.hypot(b.x - 42, b.z));
}
ok(maxNear <= CB.scatterNear + 1e-9 && maxFar <= CB.scatterFar + 1e-9 && maxFar > CB.scatterFar * 0.9, `scatter near ${maxNear.toFixed(2)} far ${maxFar.toFixed(2)}`);
const past = scatterSpot(CB, { x: 0, z: 0 }, { x: 80, z: 0 }, 42, rng); ok(Math.hypot(past.x - 80, past.z) <= CB.scatterFar, 'beyond range scatters no more than at full range');
ok(JSON.stringify(scatterSpot(null, { x: 0, z: 0 }, { x: 5, z: 5 }, 42, rng)) === '{"x":5,"z":5}' && scatterSpot(CB, { x: 0, z: 0 }, { x: 5, z: 5 }, 42, null).x === 5, 'no cfg or no rng: lands on the target');
ok(Number.isFinite(scatterSpot(CB, { x: 1, z: 1 }, { x: 1, z: 1 }, 0, rng).x), 'zero range and zero distance: still a number');
// landing
const mk = list => ({ entities: Object.fromEntries(list.map(e => [e.id, { place: 'world', hp: 100, ...e }])) });
const run = (st, x, z, damage, cfg = CB) => { const got = {}; const n = landBall({ state: st, cfg, x, z, damage, radiusOf: () => 0.5, foe: e => e.owner === 'b', hit: (e, d) => { got[e.id] = (got[e.id] || 0) + d; } }); return { n, got }; };
let st = mk([{ id: 'a1', owner: 'b', x: 0, z: 0 }, { id: 'a2', owner: 'b', x: 2, z: 0 }, { id: 'a3', owner: 'b', x: 10, z: 0 }, { id: 'm1', owner: 'a', x: 0.5, z: 0 }]);
let r = run(st, 0.2, 0, 60);
ok(r.got.a1 === Math.round(60 * CB.troopShare) && r.got.a2 === Math.round(60 * CB.splashShare) && !r.got.a3 && !r.got.m1 && r.n === 2, `direct ${r.got.a1}, splash ${r.got.a2}, far and own side untouched`);
r = run(st, 0, 6, 60); ok(r.n === 0 && !Object.keys(r.got).length, 'clean miss hits nobody');
r = run(st, 0.2, 0, 0); ok(r.got.a1 === 0 && !r.got.a2, 'zero damage: no splash, direct hit 0');
r = run(mk([{ id: 'd', owner: 'b', x: 0, z: 0, downed: true }, { id: 'x', owner: 'b', x: 0, z: 0, dead: true }]), 0, 0, 60); ok(r.n === 0, 'downed and dead are not hit');
r = run(st, 0.2, 0, 60, null); ok(r.got.a1 === 60 && !r.got.a2, 'missing cfg: plain direct hit, no splash');
// two at the same distance: the lower id takes the direct hit (same every replay)
st = mk([{ id: 'b2', owner: 'b', x: 1, z: 0 }, { id: 'b1', owner: 'b', x: -1, z: 0 }]); r = run(st, 0, 0, 50);
ok(r.got.b1 === Math.round(50 * CB.troopShare) && r.got.b2 === Math.round(50 * CB.splashShare), 'tie goes to the lower id');
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
