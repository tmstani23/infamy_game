// The three reveal rewards of the finds (world variety P5, sim/finds.js), end to end in a real island game, checked on
// what the player is actually sent (the frontier snapshot and the hidden places view the maps draw from):
//   dispatches (dead courier's satchel): rival towns of that zone come onto the map, now and when founded later; other zones do not
//   survey chest: unfound hidden places are pinned on both maps without going there (never plain chests)
//   map scrap (plain chest): the one nearest unfound place worth the ride is pinned
// Run: node tools/test_finds_reveals.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { frontierFor } from '../src/sim_snapshot.js';
import { atlasItems } from '../src/world_atlas.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const HP = data('data/hidden_places.json'), F = HP.finds;
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world: data('data/world.json'), worldChunks: data('data/world_chunks.json'),
  frontier: { ...data('data/frontier.json'), railways: data('data/railways.json'), castleBlueprint: data('data/castle_default.json'), campaignZones: data('data/campaign_zones.json') },
  animals: data('data/wildlife.json').animals, hidden: HP };
const g = createGame(options);
const match = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 91 });
const S = g.state, hero = S.entities[match.heroId], me = hero.owner, W = options.world;
const rival = Object.keys(S.clans).find(id => id !== me && S.clans[id].bot !== undefined && id !== 'neutral') || Object.keys(S.clans).find(id => id !== me);
const run = n => { for (let i = 0; i < n; i++) g.step([]); };
const put = (x, z) => Object.assign(hero, { place: 'world', area: 'world', x, z, path: null, order: null });
for (const e of Object.values(S.entities)) if (e.owner === me && e.type !== 'hero') Object.assign(e, { place: 'world', area: 'world', x: 60, z: 60 });
const at = id => HP.places.find(p => p.id === id);
const zones = g.frontier.campaignZones, zoneAt = (x, z) => zones.zoneAt(x, z);
const sent = () => frontierFor(S.frontier, me, g.discovery, [], null, null, null, null, g.sightings).settlements;   // what this clan is sent
const townsOnMap = () => Object.values(sent()).filter(t => t.owner !== me).map(t => t.id);
const hiddenFound = () => g.hidden.viewFor(me).filter(v => v.state === 'found');
const search = p => { put(p.x + 2, p.z); run(3); g.step([{ id: hero.id, type: 'find', action: 'search', place: p.id }]); run(F.searchSeconds * 20 + 3); assert.ok(g.finds.viewFor(me, p.id).claimed, `${p.id} searched`); };
const addTown = (id, name, site) => g.frontier.world.addTown({ id, name, region: null, owner: rival, x: site.x, z: site.z, site: site.id ?? null,
  traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 8, stock: { food: 300, timber: 300, stone: 300, goods: 200, ryo: 600 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });

// ---- 1. the dispatches --------------------------------------------------------------------------------------------
const C = at('courier_satchel'), zone = zoneAt(C.x, C.z);
assert.ok(zone != null, 'the courier lies inside a zone');
const taken = () => Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x));
const free = s => taken().every(t => Math.hypot(t.x - s.x, t.z - s.z) > 900);
const inZone = W.sites.filter(s => zoneAt(s.x, s.z) === zone && Math.hypot(s.x - C.x, s.z - C.z) > 1100).sort((a, b) => Math.hypot(b.x - C.x, b.z - C.z) - Math.hypot(a.x - C.x, a.z - C.z));
const outZone = W.sites.filter(s => zoneAt(s.x, s.z) != null && zoneAt(s.x, s.z) !== zone && Math.hypot(s.x - C.x, s.z - C.z) > 2500);
assert.ok(inZone.length >= 2 && outZone.length >= 1, `sites to test with (${inZone.length} in the zone, ${outZone.length} outside)`);
const s1 = inZone.find(free); addTown('rv_in', 'Inzone', s1); run(2);
const s2 = outZone.find(free); addTown('rv_out', 'Outzone', s2); run(2);
put(C.x + 30, C.z); run(20);
assert.ok(!townsOnMap().includes('rv_in') && !townsOnMap().includes('rv_out'), 'before: neither rival town is on the map');
assert.equal(g.discovery.isDiscovered(me, s1.x, s1.z), false);
search(C);
assert.ok(townsOnMap().includes('rv_in'), 'after: the rival town of the courier zone is sent to the player (on the maps, drawn in the world)');
assert.ok(!townsOnMap().includes('rv_out'), 'a rival town of another zone stays hidden');
assert.match(S.clans[me].notice.text, /\(1 marked now\)/);
assert.ok(S.news.concat([]).length >= 0);
// founded later in that zone: marked within dispatchEveryTicks
const s3 = inZone.filter(s => s !== s1).find(free); assert.ok(s3, 'a second site in the zone');
addTown('rv_late', 'Latecomer', s3); run(2);
assert.ok(!townsOnMap().includes('rv_late'), 'a town founded later is not known at once');
run(F.dispatchEveryTicks + 2);
assert.ok(townsOnMap().includes('rv_late'), 'the dispatches keep telling: the later town is on the map within a few seconds');
// the town is on the World map's own list too (atlasItems draws st.towns straight from the snapshot)
const atlasTowns = atlasItems(W, { towns: Object.values(sent()).filter(t => t.owner !== me), hidden: [] }, { sites: true }, () => false).filter(r => r.kind === 'town').map(r => r.id);
assert.ok(atlasTowns.includes('rv_in') && atlasTowns.includes('rv_late'));
// saved and loaded: the zone is plain data in state.world
assert.deepEqual(JSON.parse(JSON.stringify(S.world.finds.dispatch[me])), [zone]);

// ---- 2. the survey chest ------------------------------------------------------------------------------------------
const V = at('survey_chest'), vz = zoneAt(V.x, V.z);
put(V.x + 30, V.z); run(20);
const before = new Set(hiddenFound().map(v => v.id));
const openBefore = HP.places.filter(p => p.id !== V.id && p.kind !== 'chest' && !before.has(p.id));
const zoneOpen = openBefore.filter(p => zoneAt(p.x, p.z) === vz);
search(V);
const pinned = hiddenFound().filter(v => !before.has(v.id) && v.id !== V.id);
assert.ok(pinned.length >= F.minPins, `at least ${F.minPins} pinned (${pinned.length})`);
assert.ok(pinned.every(v => v.kind !== 'chest'), 'never a plain chest');
for (const p of zoneOpen) assert.ok(pinned.some(v => v.id === p.id), `${p.id}: every unfound place of the chest's own zone is pinned`);
for (const v of pinned) { const p = at(v.id); assert.ok(v.x === p.x && v.z === p.z && v.name === p.name, `${v.id}: pinned at its true spot with its name`); }
assert.match(S.clans[me].notice.text, new RegExp(`${pinned.length} hidden places pinned`));
// they are on the World map through the fog (hidden marks do not ask whether the ground is known)
const marks = atlasItems(W, { towns: [], hidden: g.hidden.viewFor(me) }, { sites: true }, () => false).filter(r => r.kind === 'hidden').map(r => r.id);
for (const v of pinned) assert.ok(marks.includes(v.id), `${v.id} drawn on the World map`);
// a pinned find can still be searched when you get there, and a pinned place is not told as a rumour again
const pf = pinned.map(v => at(v.id)).find(p => p.find && !p.guard);
if (pf) { search(pf); assert.match(S.news.map(n => n.text || '').join(' ') + S.clans[me].notice.text, new RegExp(pf.name)); }

// ---- 3. the map scrap ---------------------------------------------------------------------------------------------
const scraps = HP.places.filter(p => p.kind === 'chest' && p.find.reward.reveal === 'nearest');
assert.ok(scraps.length >= 2, 'map scrap chests exist');
for (const p of scraps) {
  put(p.x + 30, p.z); run(20);
  const known = new Set(hiddenFound().map(v => v.id)), ryo = S.clans[me].ryo;
  const cands = HP.places.filter(q => q.id !== p.id && q.kind !== 'chest' && !known.has(q.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  search(p);
  const fresh = hiddenFound().filter(v => !known.has(v.id) && v.id !== p.id);
  if (cands.length) { assert.deepEqual(fresh.map(v => v.id), [cands[0].id], `${p.id}: pins exactly the nearest unfound place (${cands[0].id})`); assert.match(S.clans[me].notice.text, new RegExp(`${cands[0].name} is pinned`)); }
  else { assert.equal(fresh.length, 0); assert.equal(S.clans[me].ryo, ryo + F.noPinRyo, 'nothing left to pin: sold for ryo'); }
}
console.log(`test_finds_reveals: ok (courier zone ${zone}: 2 rival towns marked, 1 left hidden; survey chest pinned ${pinned.length}; ${scraps.length} map scraps)`);
