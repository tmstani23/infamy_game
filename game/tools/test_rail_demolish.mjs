// Blowing up a rival's rail line at its ruined station (sim/frontier/rail_demolish.js, 2026-12-04). Only in a war with
// the line's owner, only once the station is a ruin, hero on foot at the railhead: 20 s of wiring (a hit or a step
// breaks it), then a chain of blasts along the track and every line at that station is torn up. A war camp spur goes
// with its rail sections. Run: node game/tools/test_rail_demolish.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json'), frontier = data('data/frontier.json'), railways = data('data/railways.json');
const D = railways.demolish;
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), frontier: { ...frontier, railways, fixtureTowns: false } };
const g = createGame(options);
const m = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 41 });
const S = g.state, F = S.frontier, hero = S.entities[m.heroId], hall = frontier.founding.townHall;
const rival = Object.keys(S.clans).find(k => k !== 'player');
const s0 = world.sites[3], s1 = world.sites[4];
for (const [id, s] of [['tA', s0], ['tB', s1]]) g.frontier.world.addTown({ id, name: id, owner: rival, x: s.x, z: s.z, pop: 3, stock: { food: 50 }, buildings: [{ type: hall, stage: 'built', cell: 0 }] });
g.step([]);
const ax = s0.x + 40, az = s0.z + 40, L = 600;
F.rail.links.r1 = { id: 'r1', owner: rival, from: 'tA', to: 'tB', done: true, length: L, points: [[ax, az], [ax + L, az]], dist: [0, L] };
const tA = F.settlements.tA, station = { type: 'station', stage: 'built', cell: 5 };
tA.buildings.push(station);
const run = n => { let casts = 0; for (let i = 0; i < n; i++) { g.step([]); casts += (S.casts || []).filter(c => c.kind === 'railBlast').length; } return casts; };
const use = () => g.step([{ id: hero.id, type: 'frontier', action: 'rail', mode: 'demolish' }]);
const rail = g.frontier.rail, notice = () => S.clans.player.notice?.text || '';
Object.assign(hero, { place: 'world', area: 'world', x: ax + 3, z: az + 2 });
g.step([]);

// a standing station: nothing offered
assert.notEqual(rail.prompt(hero)?.mode, 'demolish', 'no prompt while the station stands');
// a ruin, but no war with its owner
station.stage = 'ruined';
assert.match(String(rail.demolish.check(hero)), /war/i, 'only in a war');
// at war: offered at the railhead, not far down the line
const wars = (F.wars ||= {}); wars.list ||= {}; wars.cooldown ||= {}; wars.history ||= [];
wars.list.wz = { id: 'wz', state: 'active', attacker: 'player', defender: rival, town: 'tB' };
assert.equal(rail.prompt(hero)?.mode, 'demolish', 'Space offers it at the railhead');
assert.match(rail.prompt(hero).text, /Blow up the line/);
Object.assign(hero, { x: ax + 30, z: az + 4 });
assert.equal(rail.prompt(hero)?.mode, 'demolish', 'anywhere on the first stretch of track out of the station');
Object.assign(hero, { x: ax + 100, z: az + 2 });
assert.notEqual(rail.prompt(hero)?.mode, 'demolish', 'not away from the railhead');
Object.assign(hero, { x: ax + 3, z: az + 2 });

// a step breaks the wiring
use(); assert.ok(hero.demolish, 'wiring started');
assert.equal(hero.demolish.until - hero.demolish.start, D.seconds * 20, '20 seconds');
run(10); hero.x += 3; run(2);
assert.ok(!hero.demolish, 'moving breaks it'); assert.match(notice(), /unwired/);
hero.x -= 3;
// a hit breaks it
use(); run(20); hero.hitAt = S.tick; run(2);
assert.ok(!hero.demolish, 'a hit breaks it'); assert.match(notice(), /Hit!/);
assert.ok(F.rail.links.r1, 'line still there');

// held to the end: the chain goes off along the track, then the line is gone with its train
use();
let blasts = run(D.seconds * 20 + 2);
assert.ok(!hero.demolish, 'wiring done');
assert.ok(F.rail.links.r1, 'line stands until the last blast');
blasts += run(Math.round(D.blasts * D.blastSeconds * 20) + 5);
assert.equal(blasts, D.blasts, `${D.blasts} blasts`);
assert.ok(!F.rail.links.r1, 'line torn up');
assert.ok(!Object.values(F.rail.trains).some(t => t.link === 'r1'), 'its train gone');
assert.match(S.clans[rival].notice?.text || '', /blown up.*Rebuild the station/i, 'owner told');
assert.match(notice(), /Rail destroyed/, 'player told');
assert.notEqual(rail.prompt(hero)?.mode, 'demolish', 'nothing left to blow up');

// a war camp spur: ruined camp station, the line and its rail sections go
const node = 'camp:wc';
wars.list.wc = { id: 'wc', state: 'active', attacker: rival, defender: 'player', town: 'tA', camp: { buildings: [
  { id: 'wc:st', type: 'camp_station', stage: 'ruined', x: ax, z: az + 200 },
  { id: 'wc:rail1', type: 'rail_section', stage: 'built', x: ax + 60, z: az + 200, rail: { link: 'r9' } }], sectionsMade: 'r9', station: { node, link: 'r9', linked: true } } };
F.rail.links.r9 = { id: 'r9', owner: rival, from: node, to: 'tB', camp: 'wc', done: true, closed: true, cutBy: 'war', length: L, points: [[ax, az + 200], [ax + L, az + 200]], dist: [0, L] };
Object.assign(hero, { x: ax + 2, z: az + 203 });
assert.equal(rail.prompt(hero)?.mode, 'demolish', 'offered at a ruined camp station');
use(); run(D.seconds * 20 + Math.round(D.blasts * D.blastSeconds * 20) + 10);
const c = wars.list.wc.camp;
assert.ok(!F.rail.links.r9, 'spur torn up');
assert.ok(!c.buildings.some(b => b.type === 'rail_section'), 'its rail sections gone');
assert.ok(c.station.torn && !c.station.linked && !c.sectionsMade, 'camp knows its spur is gone');
console.log('test_rail_demolish ok');
