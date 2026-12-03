import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { CAST_WALK } from '../src/sim/cast_walk.js';
// 2026-12-03 (the user): an asked-for special out of range: the caster runs up, casts at its longest range; any other order calls it off.
const read = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url)));
const units = read('data/units.json');
for (const t of Object.values(units.types)) { t.dodgeChance = 0; t.critChance = 0; }
const g = createGame({ district: read('data/port_town.json'), catalog: read('data/art.json'), cutouts: read('art/cutouts.json'), interiors: read('data/interiors.json'), parts: read('data/interior_parts.json'), recipes: read('data/room_recipes.json'), units, settings: { ...read('data/settings.json') } });
const { heroId } = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', bots: read('data/bots.json') });
const st = g.state, hero = st.entities[heroId], me = hero.owner;
for (const e of Object.values(st.entities)) { e.holdFire = true; if (e.type !== 'hero') e.order = { kind: 'stop' }; if (e.type === 'hero') e.x += 80; }
const sector = st.deployment.sectors[0], ax = sector.anchor.x, az = sector.anchor.z, group = sector.id;
const rival = Object.keys(st.clans).find(id => id !== me);
const free = (x, z) => g.nav?.nearestFree?.(x, z) || [x, z];
// put t at distance L from a, on an open straight line (so the shot is not blocked)
const lineUp = (a, t, L) => { for (let k = 0; k < 64; k++) { const ang = k / 64 * Math.PI * 2, x = a.x + Math.cos(ang) * L, z = a.z + Math.sin(ang) * L;
  if (g.nav.free(x, z) && g.nav.clearLine(a.x, a.z, x, z)) { t.x = x; t.z = z; return; } } throw new Error('no open line'); };
const mine = (type, dx, dz) => { const [x, z] = free(ax + dx, az + dz); return st.entities[g.spawn(type, type, x, z, { owner: me, deployment: { group: 'hero' }, order: { kind: 'move', x, z, arrived: true } })]; };
const foe = (type, dx, dz) => { const [x, z] = free(ax + dx, az + dz); return st.entities[g.spawn(type, type, x, z, { owner: rival, deployment: { group: 'hero' }, order: { kind: 'stop' }, holdFire: true })]; };
const cast = (ability, ids, extra = {}) => g.step([{ id: hero.id, type: 'special', ability, units: ids, ...extra }]);
const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- dog handler: target beyond castRange: he runs, looses the dogs at about castRange, stays there ----
{ const D = units.types.dog_handler.dogs, h = mine('dog_handler', 0, 0), t = foe('thug', 0, 0);
  t.x = h.x + D.castRange + 8; t.z = h.z;   // out of reach
  const spot = mine('thug', 0, 0); spot.x = t.x - 2; spot.z = t.z; spot.holdFire = true; spot.order = { kind: 'stop' };   // someone of ours sees him
  const d0 = d(h, t); cast('dogs', [h.id], { x: t.x, z: t.z });
  let loosed = false, at = null;
  for (let i = 0; i < 200 && !loosed; i++) { g.step(); if (Object.values(st.entities).some(e => e.pack)) { loosed = true; at = d(h, t); } }
  assert.ok(loosed, 'the dogs go once he is in range');
  assert.ok(at <= D.castRange && at >= D.castRange - 2, `from about his longest range (${at?.toFixed(1)} of ${D.castRange}, started ${d0.toFixed(1)})`);
  assert.equal(h.order.kind, 'move'); assert.ok(h.order.arrived && Math.hypot(h.order.x - h.x, h.order.z - h.z) < 0.5, 'and stays where he cast');
  delete st.entities[h.id]; delete st.entities[t.id]; for (const e of Object.values(st.entities)) if (e.pack) delete st.entities[e.id]; }

// ---- rifleman: Aimed Shot out of range: walks up, aims at range; walking blocks his auto ----
{ const R = units.types.kuroda_rifleman.rifle, r = mine('kuroda_rifleman', 0, 0), t = foe('thug', 0, 0);
  lineUp(r, t, R.range + 6);
  const spot2 = mine('thug', 0, 0); spot2.x = t.x; spot2.z = t.z; spot2.holdFire = true; spot2.order = { kind: 'stop' };
  cast('aimed', [r.id], { x: t.x, z: t.z });
  let aimAt = null;
  for (let i = 0; i < 200 && aimAt == null; i++) { g.step(); if (i === 2) assert.ok(r.castReq?.walking, 'walking to cast'); if (r.rifle?.aim) aimAt = d(r, t); }
  assert.ok(aimAt != null && aimAt <= R.range && aimAt >= R.range - 1.5, `aims from about his range (${aimAt?.toFixed(1)} of ${R.range})`);
  delete st.entities[r.id]; delete st.entities[t.id]; }

// ---- any other order calls it off; the next press takes the next caster (one press, one caster) ----
{ const D = units.types.dog_handler.dogs, a = mine('dog_handler', 0, 0), b = mine('dog_handler', 1, 0), t = foe('thug', 0, 0);
  t.x = a.x + D.castRange + 20; t.z = a.z;
  cast('dogs', [a.id, b.id], { x: t.x, z: t.z });
  const first = a.castReq ? a : b, second = first === a ? b : a;
  g.step(); g.step();
  assert.ok(first.castReq?.walking && !second.castReq, 'one press, one caster');
  cast('dogs', [a.id, b.id], { x: t.x, z: t.z });
  assert.ok(second.castReq, 'the second press takes the next one');
  g.step([{ id: hero.id, type: 'order', kind: 'move', units: [first.id], x: first.x - 3, z: first.z }]);
  assert.equal(first.castReq, undefined, 'a move order calls the walk off');
  g.step([{ id: hero.id, type: 'order', kind: 'stop', units: [second.id] }]);
  assert.equal(second.castReq, undefined, 'so does Z');
  for (let i = 0; i < 40; i++) g.step();
  assert.ok(!Object.values(st.entities).some(e => e.pack), 'no dogs after calling off');
  delete st.entities[a.id]; delete st.entities[b.id]; delete st.entities[t.id]; }

// ---- in range: casts at once, no walking (as before) ----
{ const h = mine('dog_handler', 0, 0), t = foe('thug', 0, 0); t.x = h.x + 6; t.z = h.z;
  const x0 = h.x; cast('dogs', [h.id], { x: t.x, z: t.z }); g.step();
  assert.ok(Object.values(st.entities).some(e => e.pack), 'in range: the dogs go at once'); assert.ok(Math.abs(h.x - x0) < 0.3, 'without a step'); }
assert.ok(CAST_WALK.maxTicks > 0);
console.log('test_cast_walk: ok');
