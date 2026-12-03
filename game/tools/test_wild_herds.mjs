// Herds of wild horses, boar sounders and bears by day (sim/wild_animals.js, 2026-12-02).
// Run: node tools/test_wild_herds.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { terrainAt } from '../src/sim/world_data.js';
import { makeSave, loadSave } from '../src/sim/save.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json'), W = data('data/wildlife.json');
const A = structuredClone(W.animals);
A.rules.spawnChance = 0;   // only the groups this test puts down
delete A.species.horse.herd.run.ground;   // (the test stands in a forest; horses live on open ground)
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), frontier: data('data/frontier.json'), animals: A };

const g = createGame(options);
const m = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 77 });
const hero = g.state.entities[m.heroId], S = g.state;
const animals = () => Object.values(S.entities).filter(e => e.wildlife && !e.dead && !e.wm?.den);   // (den wolves and bears live by their dens: test_wild_predators)
const run = n => { for (let i = 0; i < n; i++) g.step([]); };
// a forest spot well away from the gate, towns and camps
const [gx, gz] = g.gate.island;
let spot = null;
for (let z = 200; z < world.size.h - 200 && !spot; z += 50) for (let x = 200; x < world.size.w - 200 && !spot; x += 50) {
  if (Math.hypot(x - gx, z - gz) < 600 || (world.camps || []).some(c => Math.hypot(c.x - x, c.z - z) < 250) || (world.sites || []).some(c => Math.hypot(c.x - x, c.z - z) < 250)) continue;
  let n = 0; for (let dz = -100; dz <= 100; dz += 25) for (let dx = -100; dx <= 100; dx += 25) n += terrainAt(world, x + dx, z + dz) === 'f';
  if (n > 70) spot = [x, z];
}
assert.ok(spot, 'a deep forest to stand in');
const crew = Object.values(S.entities).filter(e => e.owner === hero.owner && e.type !== 'hero');
for (const e of [hero, ...crew]) Object.assign(e, { place: 'world', area: 'world', x: spot[0] + (e === hero ? 0 : 1), z: spot[1] });
for (const e of crew) e.order = { kind: 'move', x: e.x, z: e.z, arrived: true };
for (const c of crew) Object.assign(c, { x: hero.x + 300, z: hero.z + 300, order: { kind: 'move', x: hero.x + 300, z: hero.z + 300, arrived: true } });
run(5);
const W2 = g.wildAnimals, ents = ids => ids.map(id => S.entities[id]).filter(Boolean);
const clear = () => { for (const e of Object.values(S.entities)) if (e.wildlife && !e.wm?.den) delete S.entities[e.id]; };
S.night = false;

// horses: one lead stallion, the mares keep round him
{
  clear();
  const ids = W2.place('horse', hero.x + 60, hero.z);
  const herd = ents(ids), lead = herd.find(e => e.wm.lead);
  assert.ok(herd.length >= 3 && lead?.type === 'wild_stallion', `a herd with a stallion lead (${herd.length})`);
  assert.ok(herd.every(e => e.wm.herd === ids[0]), 'one herd');
  run(20 * 40);
  const live = ents(ids).filter(e => !e.dead);
  const far = Math.max(...live.map(e => Math.hypot(e.x - lead.x, e.z - lead.z)));
  assert.ok(far < A.species.horse.herd.spread * 2.5, `they keep together (${far.toFixed(1)})`);
  // the run: the lead takes them all off at a gallop, and they end up together
  const x0 = lead.x, z0 = lead.z;
  for (const e of live) { e.wm.mode = 'idle'; e.wm.until = S.tick; }
  lead.wm.runAt = S.tick;
  run(2);
  assert.ok(live.every(e => e.wm.mode === 'gallop'), 'off at a gallop: ' + live.map(e => e.wm.mode));
  assert.ok(live.every(e => e.anim === 'run' || e.wm.mode === 'gallop'));
  run(20 * 20);
  const moved = Math.hypot(lead.x - x0, lead.z - z0), spread = Math.max(...live.map(e => Math.hypot(e.x - lead.x, e.z - lead.z)));
  console.log(`  run: ${moved.toFixed(0)} units, bunch ${spread.toFixed(1)}`);
  assert.ok(moved > 25, 'they ran a fair way');
  assert.ok(spread < A.species.horse.herd.spread * 2.5, 'and arrive as a bunch');
  // a mare chased until spent drops out of the herd and can be caught on foot
  const mare = live.find(e => !e.wm.lead);
  for (let i = 0; i < 6; i++) { W2.flee(mare, mare.x - 3, mare.z); mare.wm.until = 0; run(3); }
  assert.ok(mare.wm.spent > S.tick && mare.wm.herd == null, 'run down, she leaves the herd');
  assert.ok(live.filter(e => e !== mare).every(e => (e.wm.flights || 0) === 0), 'the others do not tire with her');
  Object.assign(hero, { x: mare.x + 2, z: mare.z, anim: 'idle' });
  assert.ok(W2.catchPrompt(hero)?.text.includes('Catch'), 'he can catch her on foot');
}

// boar: a sow and her young, or one old tusker
{
  clear();
  const kinds = { sounder: 0, lone: 0 };
  for (let i = 0; i < 30; i++) {
    const herd = ents(W2.place('boar', hero.x + 60, hero.z + (i % 5) * 10));
    if (herd.length === 1) { assert.equal(herd[0].type, 'boar'); kinds.lone++; }
    else { assert.equal(herd[0].type, 'boar_sow'); assert.ok(herd.slice(1).every(e => e.type === 'boar_young')); kinds.sounder++; }
    for (const e of herd) delete S.entities[e.id];
  }
  console.log('  boar groups', JSON.stringify(kinds));
  assert.ok(kinds.lone > 0 && kinds.sounder > kinds.lone, 'mostly sounders, some lone tuskers');
  // hit a young one: it runs and its mother charges
  let herd = [];
  for (let i = 0; i < 20 && herd.length < 3; i++) { clear(); herd = ents(W2.place('boar', hero.x + 30, hero.z)); }
  run(1);
  const sow = herd[0], young = herd[1];
  W2.provoke(Object.assign(young, { hitBy: { id: hero.id, tick: S.tick } }), hero.owner);
  assert.equal(young.wm.mode, 'charge', 'the young one fights back');
  assert.equal(sow.wm.mode, 'charge', 'its mother charges');
  assert.ok(herd.every(e => e.wm.mode === 'charge' && e.wm.toDeath), 'hit one: the whole sounder charges to the death (2026-12-03)');
  // and the charge lands: the hero (standing still, not fighting back) takes their bites
  { const hp0 = hero.hp, bit = new Set();
    Object.assign(hero, { x: sow.x + 3, z: sow.z, anim: 'idle' }); delete hero.order;
    for (let i = 0; i < 20 * 4; i++) { g.step([]); for (const h of S.hits || []) if (h.t === hero.id) bit.add(h.a); }
    console.log(`  boar charge: hero ${Math.round(hp0)} -> ${Math.round(hero.hp)}, biters ${[...bit].map(id => S.entities[id]?.type).join(',')}`);
    assert.ok(hero.hp < hp0, 'the boar bites land');
    assert.ok(bit.has(sow.id), 'the sow bites'); }
  for (const e of herd) { delete e.angry; delete e.wm.toDeath; e.wm.mode = 'idle'; }
  Object.assign(hero, { x: sow.x - 80, z: sow.z }); delete hero.order;   // (the hero walks off, out of their sight)
  // single file in the woods behind her
  sow.wm.mode = 'idle'; delete sow.angry;
  for (const e of herd.slice(1)) Object.assign(e.wm, { mode: 'idle', until: S.tick + 999 });
  Object.assign(sow.wm, { mode: 'walk', x: sow.x + 20, z: sow.z, until: S.tick + 400 });
  if (A.species.boar.herd.fileOn.includes(terrainAt(world, sow.x, sow.z))) { run(2); assert.ok(herd.slice(1).some(e => e.wm.mode === 'trail'), 'the young trail her'); }
}

// an old tusker (2026-12-03): charges the hero on sight, and at once when hit
{
  clear();
  let tusk = null;
  for (let i = 0; i < 40 && !tusk; i++) { clear(); const h = ents(W2.place('boar', hero.x + 40, hero.z)); if (h.length === 1) tusk = h[0]; }
  assert.ok(tusk, 'a lone tusker placed');
  Object.assign(hero, { x: tusk.x + 30, z: tusk.z, anim: 'idle', hp: hero.maxHp }); delete hero.order;
  for (let i = 0; i < 10; i++) g.step([]);
  assert.notEqual(tusk.wm.mode, 'charge', 'out of sight: he leaves the hero be');
  Object.assign(hero, { x: tusk.x + 10, z: tusk.z, anim: 'idle' });
  const hp0 = hero.hp; let charged = false;
  for (let i = 0; i < 20 * 5; i++) { g.step([]); if (tusk.wm.mode === 'charge') charged = true; }
  console.log(`  tusker on sight: charged ${charged}, hero ${Math.round(hp0)} -> ${Math.round(hero.hp)}`);
  assert.ok(charged, 'in sight: he charges');
  assert.ok(hero.hp < hp0, 'and his tusks land');
  clear();
  let t2 = null;
  for (let i = 0; i < 40 && !t2; i++) { clear(); const h = ents(W2.place('boar', hero.x + 40, hero.z)); if (h.length === 1) t2 = h[0]; }
  Object.assign(hero, { x: t2.x + 30, z: t2.z, anim: 'idle', hp: hero.maxHp });
  W2.provoke(Object.assign(t2, { hitBy: { id: hero.id, tick: S.tick } }), hero.owner);
  assert.equal(t2.wm.mode, 'charge', 'hit: he charges at once');
  const d0 = Math.hypot(t2.x - hero.x, t2.z - hero.z);
  for (let i = 0; i < 20 * 2; i++) g.step([]);
  assert.ok(Math.hypot(t2.x - hero.x, t2.z - hero.z) < d0 - 5, 'hit by a shot from 30 away: he runs at the shooter');
}

// bears: by day one stands and rears up, then walks off; hit, it fights to the death
{
  clear();
  const id = W2.place('bear', hero.x + 15, hero.z)[0], bear = S.entities[id];
  Object.assign(hero, { anim: 'idle' });
  for (let i = 0; i < 6; i++) g.step([]);
  assert.equal(bear.wm.mode, 'stand', 'it stands its ground by day');
  assert.equal(bear.anim, 'attack', 'rearing up');
  for (let i = 0; i < 20 * (A.species.bear.stand.seconds + 1); i++) g.step([]);
  assert.equal(bear.wm.mode, 'walk', 'then lumbers off');
  W2.provoke(Object.assign(bear, { hitBy: { id: hero.id, tick: S.tick } }), hero.owner);
  assert.ok(bear.wm.toDeath && ['hunt', 'stalk'].includes(bear.wm.mode), 'hit: it comes for them to the death');
  bear.hp = bear.maxHp * 0.1;
  for (let i = 0; i < 20 * 4; i++) g.step([]);
  assert.ok(bear.dead || bear.wm.mode === 'hunt', 'badly hurt it still fights: ' + bear.wm.mode);
}
// fighting back (2026-12-02): a stallion turns on whoever hit him while his mares bolt; a doe only runs; a stag or boar run down turns on them
{
  clear();
  const hit = e => W2.provoke(Object.assign(e, { hitBy: { id: hero.id, tick: S.tick } }), hero.owner);
  const herd = ents(W2.place('horse', hero.x + 20, hero.z)), lead = herd.find(e => e.wm.lead);
  run(1);
  hit(lead);
  assert.equal(lead.wm.mode, 'charge', 'the stallion fights back');
  assert.ok(herd.filter(e => e !== lead).every(e => e.wm.mode === 'flee'), 'his mares bolt');
  const mare = herd.find(e => e !== lead);
  hit(mare);
  assert.equal(mare.wm.mode, 'flee', 'a mare not cornered runs');
  clear();
  const deer = ents(W2.place('deer', hero.x + 20, hero.z));
  const doe = deer.find(e => e.type === 'doe');
  if (doe) { hit(doe); assert.equal(doe.wm.mode, 'flee', 'a doe only runs'); }
  const stag = deer.find(e => e.type === 'stag');
  if (stag) {
    Object.assign(hero, { x: stag.x + 3, z: stag.z, anim: 'idle' });
    stag.wm.spent = S.tick + 100; delete stag.angry; stag.wm.mode = 'idle';
    W2.flee(stag, hero.x, hero.z);
    assert.equal(stag.wm.mode, 'charge', 'a run-down stag turns on him');
  }
}
console.log('wild herds ok');
