// Frontier knockouts (fix list group E, 2026-11-30, sim/knockouts.js): a player's hero or crew knocked out on the island
// lie where they fell 45 s; Release sends them on at once; Shift + right-click (a 'knockout' revive command) sends a
// friend to revive them in 5 s at 30% health; any hit breaks it; a revive under way when the clock runs out finishes;
// calm crew revive on their own; the island stays awake round the fallen hero.
// Run: node tools/test_knockouts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, TICK_RATE } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world: data('data/world.json'), worldChunks: data('data/world_chunks.json'), frontier: data('data/frontier.json'),
  animals: data('data/wildlife.json').animals, hidden: data('data/hidden_places.json') };
const K = options.units.rules.knockout;
assert.equal(K.seconds, 45); assert.equal(K.reviveSeconds, 5); assert.equal(K.reviveHp, 0.3);

const g = createGame(options);
const match = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 91 });
const S = g.state, hero = S.entities[match.heroId], me = hero.owner;
const sec = s => Math.round(s * TICK_RATE);
const run = (s, cmds = []) => { for (let i = 0; i < sec(s); i++) g.step(i ? [] : cmds); };
// a dry open spot on the island: the hero parked there wakes its chunks, then the nearest free cells
const towns = Object.values(S.frontier.settlements).filter(s => Number.isFinite(s.x));
let spot = null;
for (let k = 0; k < 400 && !spot; k++) {
  const x = 500 + (k * 977) % 13000, z = 500 + (k * 613) % 7000;
  if (!towns.every(s => Math.hypot(s.x - x, s.z - z) > 600)) continue;
  g.areas.update([{ x, z, place: 'world' }]); const p = g.areas.nav.nearestFree(x, z);
  if (p && g.areas.nav.findPath(p[0], p[1], p[0] + 40, p[1])?.length && g.areas.nav.findPath(p[0], p[1], p[0] - 30, p[1])?.length) spot = p;
}
assert.ok(spot, 'a spot in the wild');
const [X, Z] = spot;
Object.assign(hero, { place: 'world', area: 'world', x: X, z: Z }); g.step([]);
assert.ok(g.areas.nav.findPath(X, Z, X + 40, Z)?.length, 'a walk out to where the crew wait');
const U = options.units.types;
for (let i = 0; i < 2; i++) g.spawn('thug', U.thug.sprite, X + 40 + i * 2, Z, { owner: me, place: 'world', hp: U.thug.hp });
const crew = Object.values(S.entities).filter(e => e.owner === me && e.type === 'thug' && e.place === 'world');
assert.ok(crew.length >= 2, 'the starting crew');
const park = (e, x, z) => Object.assign(e, { place: 'world', area: 'world', x, z, path: null, order: { kind: 'move', x, z, arrived: true } });
// the crew far off (beyond autoRange) so nobody revives on their own unless a test says so
const away = () => crew.forEach((u, i) => park(u, X + 40 + i * 2, Z));
park(hero, X, Z); away(); run(1);
const ko = () => { delete hero.revive; Object.assign(hero, { hp: 0, dead: true, diedAt: S.tick, anim: 'death' }); delete hero.ko; delete hero.released; };
const up = e => !e.dead && !e.downed;
const at30 = e => Math.abs(e.hp / e.maxHp - 0.3) < 0.03;   // 30%, give or take a tick of regeneration

// 1. down 45 s where he fell, the island still awake round him; then up as before (not here)
ko(); const at = [hero.x, hero.z];
run(30);
assert.ok(hero.dead, 'still down after 30 s');
assert.deepEqual([hero.x, hero.z], at, 'lying where he fell');
assert.ok(hero.ko && hero.ko.until > S.tick, 'countdown running');
const chunk = g.areas?.chunkId?.(...g.areas.chunkOf(hero.x, hero.z));
if (chunk != null) assert.ok(g.areas.activeIds().includes(chunk), 'his chunk stays awake (bosses and animals do not vanish)');
run(16);
assert.ok(up(hero), 'up again after 45 s');
assert.ok(!hero.ko && !hero.released, 'knockout marks cleared');

// 2. Release: up at once
park(hero, X, Z); away(); run(0.5); ko(); run(2);
assert.ok(hero.dead);
run(0.5, [{ id: hero.id, type: 'knockout', action: 'release' }]);
assert.ok(up(hero), "Release sends him on at once");

// 3. Shift + right-click revive: the selected crew member walks over, 5 s, hero up at 30%
park(hero, X, Z); away(); run(0.5); ko(); run(1);
const medic = crew[0];
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: hero.id, units: [medic.id] }]);
assert.equal(medic.revive?.target, hero.id, 'the nearest selected crew member goes');
let t = 0; while (hero.dead && t < sec(40)) { g.step([]); t++; }
assert.ok(up(hero), 'revived');
assert.ok(at30(hero), `at 30% health (${hero.hp} of ${hero.maxHp})`);
assert.ok(Math.hypot(medic.x - hero.x, medic.z - hero.z) <= K.reach + 0.5, 'the reviver walked over');

// 4. any hit breaks it off
park(hero, X, Z); away(); park(medic, X + 1, Z); run(0.5); ko(); run(0.2);
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: hero.id, units: [medic.id] }]);
run(1);
assert.ok(Number.isFinite(medic.revive?.start), 'channel started');
medic.hitBy = { id: 'someone', tick: S.tick };
run(0.1);
assert.ok(!medic.revive, 'a hit on the reviver breaks it');
assert.ok(hero.dead, 'still down');

// 5. a revive under way when the clock runs out still finishes
park(hero, X, Z); away(); park(medic, X + 1, Z); run(0.5); ko();
hero.diedAt = S.tick - sec(43); delete hero.ko; run(0.05);
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: hero.id, units: [medic.id] }]);
run(4);
assert.ok(hero.dead && hero.ko.until < S.tick, 'past the 45 s mark, still on the ground');
run(2);
assert.ok(up(hero) && at30(hero), 'the revive finished, not sent back');
assert.ok(Math.hypot(hero.x - X, hero.z - Z) < 1.5, 'got up where he fell, not at a town');

// 6. calm crew revive the hero on their own
park(hero, X, Z); away(); park(crew[1], X + 8, Z); run(0.5); ko();
run(12);
assert.ok(up(hero), 'a calm crew member nearby revived him unasked');

// 7. crew lie there 45 s too, and the hero can revive them
park(hero, X, Z); away(); run(0.5);
const mate = crew[1]; park(mate, X + 3, Z); run(0.1);
Object.assign(mate, { hp: 0, downed: true, downedAt: S.tick, anim: 'death' }); delete mate.ko;
run(30);
assert.ok(S.entities[mate.id]?.downed, 'downed crew still there after 30 s (was 20)');
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: mate.id, units: [] }]);
assert.equal(hero.revive?.target, mate.id, 'nothing selected: the hero goes');
run(7);
assert.ok(up(mate) && at30(mate), 'the hero revived his crew member');

// 9. on horseback is no bar (2026-12-01: a mounted hero was refused): he gets off and goes
park(hero, X, Z); away(); park(mate, X + 3, Z); run(0.5);
Object.assign(mate, { hp: 0, downed: true, downedAt: S.tick, anim: 'death' }); delete mate.ko; run(0.1);
Object.assign(hero, { mounted: true });
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: mate.id, units: [] }]);
assert.ok(hero.revive?.target === mate.id && !hero.mounted, 'the mounted hero got off to revive');
assert.match(S.clans[me].notice?.text || '', /revive/i, 'a notice says so');
run(7);
assert.ok(up(mate), 'revived from horseback');

// 10. a crew member busy attacking drops it and revives; the hero's assist call does not pull them back
park(hero, X, Z); away(); park(mate, X + 3, Z); park(medic, X + 6, Z); run(0.5);
Object.assign(mate, { hp: 0, downed: true, downedAt: S.tick, anim: 'death' }); delete mate.ko; run(0.1);
medic.order = { kind: 'attack', target: 'nobody', assist: hero.id };
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: mate.id, units: [medic.id] }]);
assert.equal(medic.revive?.target, mate.id);
run(7);
assert.ok(up(mate), 'revived by the crew member who was attacking');

// 11. refused or broken: the notice line says why
park(hero, X, Z); away(); park(mate, X + 3, Z); park(medic, X + 4, Z); run(0.5);
Object.assign(mate, { hp: 0, downed: true, downedAt: S.tick, anim: 'death' }); delete mate.ko; run(0.1);
run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: mate.id, units: [medic.id] }]);
run(1.5); medic.hitBy = { id: 'someone', tick: S.tick }; run(0.1);
assert.match(S.clans[me].notice?.text || '', /broken/i, 'broken: the notice says so');
mate.released = true; run(0.05, [{ id: hero.id, type: 'knockout', action: 'revive', target: mate.id, units: [medic.id] }]);
assert.ok(!medic.revive, 'released: no revive (the carry-off notice says where they went)');

// 8. crew left alone are carried off after 45 s as before
park(hero, X - 30, Z); away(); run(0.5);
const lone = crew[0]; park(lone, X, Z); run(0.1);
Object.assign(lone, { hp: 0, downed: true, downedAt: S.tick, anim: 'death' }); delete lone.ko;
run(44);
assert.ok(S.entities[lone.id]?.downed, 'still there at 44 s');
run(3);
assert.ok(!S.entities[lone.id] || !S.entities[lone.id].downed || S.entities[lone.id].place !== 'world' || Math.hypot(S.entities[lone.id].x - X, S.entities[lone.id].z - Z) > 1, 'carried off after 45 s');

console.log('knockouts: ok');
