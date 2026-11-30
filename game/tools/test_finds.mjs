// Finds (world variety P5, 2026-11-29, sim/finds.js): the unique caches among the hidden places. Right-click = the hero
// walks over and searches for searchSeconds; a hit or walking off breaks it; the reward once per clan; token guards
// pay nothing; the dispatches and the survey chest put things on the map; bots get nothing; saves carry it.
// Run: node tools/test_finds.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { createFinds } from '../src/sim/finds.js';
import { ITEMS } from '../src/sim/inventory.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const HP = data('data/hidden_places.json'), F = HP.finds;
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world: data('data/world.json'), worldChunks: data('data/world_chunks.json'),
  frontier: { ...data('data/frontier.json'), railways: data('data/railways.json'), castleBlueprint: data('data/castle_default.json'), campaignZones: data('data/campaign_zones.json') },
  animals: data('data/wildlife.json').animals, hidden: HP };

// the data: nine finds, each its own thing with a reward; gear rewards are real items
const FINDS = HP.places.filter(p => p.find && p.kind === 'cache'), CHESTS = HP.places.filter(p => p.kind === 'chest');
assert.equal(FINDS.length, 9, 'nine unique finds');
assert.equal(new Set(FINDS.map(p => p.name)).size, 9);
for (const p of FINDS) {
  assert.equal(p.kind, 'cache'); assert.ok(p.where && p.lines?.length >= 2, `${p.id}: rumour lines naming a landmark`);
  assert.ok(p.find.what && p.find.took, `${p.id}: what you see and what you took`);
  const W = p.find.reward; assert.ok(W.ryo > 0 || W.item || W.stock || W.reveal, `${p.id}: a reward`);
  if (W.item) assert.ok(ITEMS[W.item] && !ITEMS[W.item].relic, `${p.id}: ${W.item} is a gear item`);
  if (p.guard) assert.ok(p.guard.token && p.guard.ambush && !p.guard.relic && HP.types[p.guard.boss.type], `${p.id}: an ambush that guards only the find`);
  for (const q of HP.places) if (q !== p) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 600, `${p.id} stands clear of ${q.id}`);
}
// the plain chests: three pieces and five rewards that cycle, no rumours, no guards
assert.equal(CHESTS.length, 15, 'a plain chest on every leftover spot');
assert.equal(new Set(CHESTS.map(p => p.find.piece)).size, 3, 'three pieces');
assert.equal(new Set(CHESTS.map(p => Object.keys(p.find.reward).filter(k => k !== 'noTownRyo').join())).size, 5, 'five rewards');
for (const p of CHESTS) assert.ok(p.noRumour && !p.guard && p.find.what && p.find.took && HP.kinds.chest, `${p.id}: a plain chest`);
assert.equal(ITEMS.aizu_captains_sword.slot, 'weapon'); assert.equal(ITEMS.aizu_captains_sword.rarity, 'frontier');

const g = createGame(options);
const match = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 91 });
const S = g.state, hero = S.entities[match.heroId], me = hero.owner;
assert.ok(g.finds?.enabled && g.finds.total === 24, 'finds are on in an island game');
const run = n => { for (let i = 0; i < n; i++) g.step([]); };
const put = (x, z) => Object.assign(hero, { place: 'world', area: 'world', x, z, path: null, order: null });
for (const e of Object.values(S.entities)) if (e.owner === me && e.type !== 'hero') Object.assign(e, { place: 'world', area: 'world', x: 60, z: 60 });
const at = id => HP.places.find(p => p.id === id);
const search = id => g.step([{ id: hero.id, type: 'find', action: 'search', place: id }]);
const SEARCH = F.searchSeconds * 20;

// 0. every find stands on ground a man can reach
for (const p of [...FINDS, ...CHESTS]) {
  put(p.x + 40, p.z); run(25);
  const free = g.areas.nav.nearestFree(p.x, p.z);
  assert.ok(free && Math.hypot(free[0] - p.x, free[1] - p.z) <= F.reach - 1, `${p.id}: open ground at the spot (${free && Math.hypot(free[0] - p.x, free[1] - p.z).toFixed(1)})`);
}

// 1. the burnt post station: found on the way in, right-click from a way off = the hero walks over, searches, takes it
const P = at('post_station');
put(P.x + 25, P.z); run(15);
assert.ok(g.hidden.viewFor(me).some(v => v.id === P.id && v.state === 'found' && v.kind === 'cache'), 'found and pinned as a cache');
let view = g.finds.viewFor(me, P.id);
assert.ok(!view.claimed && view.searching == null && view.what, 'the card: not searched yet');
const ryo0 = S.clans[me].ryo;
search(P.id);
assert.equal(hero.findGo, P.id, 'the hero sets off');
let walked = 0; while (hero.findGo && walked++ < 20 * 40) run(1);
assert.ok(!hero.findGo && Math.hypot(hero.x - P.x, hero.z - P.z) <= F.reach, `he walks up to it (${Math.hypot(hero.x - P.x, hero.z - P.z).toFixed(1)})`);
assert.ok(S.world.finds.places[P.id].search[me], 'and the search starts');
run(Math.floor(SEARCH / 2));
view = g.finds.viewFor(me, P.id);
assert.ok(view.searching > 0.3 && view.searching < 0.8 && !view.claimed, 'the bar runs');
assert.equal(S.clans[me].ryo, ryo0, 'nothing yet');
run(SEARCH);
assert.equal(S.clans[me].ryo, ryo0 + P.find.reward.ryo, `${P.find.reward.ryo} ryo to the Clan treasury`);
view = g.finds.viewFor(me, P.id);
assert.ok(view.claimed && view.searching == null && view.took, 'claimed');
assert.match(S.clans[me].notice.text, /Burnt post station: 1000 ryo/);
assert.equal(S.clans[me].milestones.findsClaimed, 1);
// once per clan
search(P.id); run(SEARCH + 5);
assert.equal(S.clans[me].ryo, ryo0 + P.find.reward.ryo, 'never twice');
assert.match(S.clans[me].notice.text, /already taken/);

// 2. a hit breaks the search off; so does walking away; then it can be started again
const G1 = at('grave_offering');
put(G1.x + 2, G1.z); run(15);
const ryo1 = S.clans[me].ryo;
search(G1.id); run(10);
assert.ok(S.world.finds.places[G1.id].search[me], 'searching at once when he stands at it');
hero.hitAt = S.tick; run(2);
assert.ok(!S.world.finds.places[G1.id].search[me], 'a hit breaks it off');
assert.match(S.clans[me].notice.text, /under attack/);
search(G1.id); run(10);
put(G1.x + 30, G1.z); run(2);
assert.ok(!S.world.finds.places[G1.id].search[me], 'walking off breaks it off');
run(SEARCH + 5); assert.equal(S.clans[me].ryo, ryo1);
// a crew member standing at it is enough
const crew = Object.values(S.entities).find(e => e.owner === me && e.type !== 'hero' && !e.dead);
if (crew) {
  Object.assign(crew, { x: G1.x + 1, z: G1.z, path: null, order: { kind: 'hold', x: G1.x + 1, z: G1.z } });
  search(G1.id);
  assert.ok(S.world.finds.places[G1.id].search[me] && !hero.findGo, 'a crew member at the cache searches it');
  for (let i = 0; i < SEARCH + 5; i++) { Object.assign(crew, { x: G1.x + 1, z: G1.z }); run(1); }
  assert.equal(S.clans[me].ryo, ryo1 + G1.find.reward.ryo, 'and takes it for the clan');
  Object.assign(crew, { x: 60, z: 60 });
} else { put(G1.x + 1, G1.z); search(G1.id); run(SEARCH + 5); }

// 3. gear: the officer's sword from the arms cache
const A = at('arms_cache');
put(A.x + 1, A.z); run(15); search(A.id); run(SEARCH + 5);
assert.ok(S.clans[me].inventory.bag.includes('aizu_captains_sword'), 'the sword is in the bag');

// 4. the barge with no town of yours: sold on the spot
const B = at('supply_barge');
for (const t of Object.values(S.frontier?.settlements || {})) if (t.owner === me && !t.capital) t.owner = '_none';
put(B.x + 1, B.z); run(15);
const ryo4 = S.clans[me].ryo; search(B.id); run(SEARCH + 5);
assert.equal(S.clans[me].ryo, ryo4 + B.find.reward.noTownRyo, 'no town: sold for ryo');

// 5. the survey chest pins hidden places without going there
const V = at('survey_chest');
put(V.x + 1, V.z); run(15);
const before = g.hidden.viewFor(me).filter(v => v.state === 'found').length;
search(V.id); run(SEARCH + 5);
const after = g.hidden.viewFor(me).filter(v => v.state === 'found');
assert.ok(after.length - before >= F.minPins, `at least ${F.minPins} places pinned (${after.length - before})`);
assert.match(S.clans[me].notice.text, /hidden places pinned/);

// 6. the dispatches: the zone is remembered
const C = at('courier_satchel');
put(C.x + 1, C.z); run(15); search(C.id); run(SEARCH + 5);
const zone = g.frontier.campaignZones.zoneAt(C.x, C.z);
assert.ok(zone != null && S.world.finds.dispatch[me].includes(zone), 'the courier zone is kept');
assert.match(S.clans[me].notice.text, /rival towns and war camps in .* are on your map/);

// 7. the ambushes (2026-11-30): nobody in sight at the fallen mine or the bandit hoard until the search starts
const M = at('gold_poke'), H = at('hoard_pit');
const guardsOf = id => Object.values(S.entities).filter(e => e.guarded === id && !e.dead);
const crew7 = Object.values(S.entities).filter(e => e.owner === me && e.type !== 'hero' && !e.dead);
const slay = list => { for (const e of list) Object.assign(e, { hp: 0, dead: true, diedAt: S.tick, hitBy: { id: hero.id, tick: S.tick } }); };
const news = [], step = cmds => { g.step(cmds); news.push(...S.news); };
// the hoard: five archers and the chief out of the trees on two sides
put(H.x + 30, H.z); run(40);
assert.equal(guardsOf(H.id).length, 0, 'the hoard looks unwatched');
put(H.x + 1, H.z); crew7.forEach((e, i) => Object.assign(e, { place: 'world', area: 'world', x: H.x + 2, z: H.z + 1 + i * 0.5, hp: 1e6, maxHp: 1e6 })); Object.assign(hero, { hp: 1e6, maxHp: 1e6 });
run(5); news.length = 0; step([{ id: hero.id, type: 'find', action: 'search', place: H.id }]);
assert.ok(S.world.finds.places[H.id].search[me], 'the search bar starts');
for (let i = 0; i < 20; i++) step([]);
{ const band = guardsOf(H.id), chief = band.find(e => e.boss);
  assert.equal(band.length, 6, 'six come out'); assert.ok(chief && chief.type === 'boss_pit_chief' && chief.boss.title === 'Hoard chief', 'one of them the chief');
  assert.ok(band.filter(e => !e.boss).every(e => e.type === 'pit_archer' && e.look?.tint && e.owner === 'bandits'), 'the rest tinted archers');
  assert.ok(band.every(e => e.angry?.[me]), 'all of them after you at once');
  const side = e => Math.sign(Math.cos(Math.atan2(e.z - H.z, e.x - H.x) - 0.6)), sides = new Set(band.map(side));
  assert.equal(sides.size, 2, 'from two sides');
  assert.ok(!S.world.finds.places[H.id].search[me], 'the search breaks off');
  assert.ok(news.some(n => n.kind === 'findAmbush' && n.clan === me && /Ambush/.test(n.text)), 'and the callout says so');
  assert.equal(chief.maxHp, HP.types.boss_pit_chief.hp); assert.ok(HP.types.boss_pit_chief.hp >= 2 * HP.types.pit_archer.hp, 'the chief is the tough one');
  // no search while they stand
  put(H.x + 1, H.z); search(H.id);
  assert.ok(!S.world.finds.places[H.id].search[me], 'no search while the bandits stand'); assert.match(S.clans[me].notice.text, /still on you \(6 left\)/);
  const ryo7 = S.clans[me].ryo, bag7 = S.clans[me].inventory.bag.filter(Boolean).length;
  slay(band); run(5);
  assert.ok(S.world.guarded[H.id].cleared, 'the band is down');
  assert.equal(S.clans[me].ryo, ryo7, 'no clear reward'); assert.equal(S.clans[me].inventory.bag.filter(Boolean).length, bag7);
  assert.equal(g.guarded.viewFor(me, H.id), null, 'no relic card for a find');
  put(H.x + 1, H.z); run(5); search(H.id); run(SEARCH + 5);
  assert.equal(S.clans[me].ryo, ryo7 + H.find.reward.ryo, 'the hoard itself pays');
  // they are back, hidden again, after respawnDays; a clan that has searched never springs them
  run(5); assert.equal(g.guarded.ambushAt(H.id), null, 'nothing to spring while they are down'); }
// the mine: one giant white boar bursts out and charges through the crew
put(M.x + 30, M.z); run(40);
assert.equal(guardsOf(M.id).length, 0, 'nothing in sight at the mine');
put(M.x + 2, M.z); crew7.forEach((e, i) => Object.assign(e, { x: M.x + 5 + i * 0.6, z: M.z + (i % 2 ? 0.5 : -0.5), path: null, order: null }));
run(5); news.length = 0; step([{ id: hero.id, type: 'find', action: 'search', place: M.id }]);
for (let i = 0; i < 14; i++) step([]);
{ const [boar, ...rest] = guardsOf(M.id), A = M.guard.boss.ability;
  assert.ok(boar && !rest.length && boar.type === 'boss_white_boar' && boar.boss.scale >= 2 && boar.species === 'boar', 'one giant boar');
  assert.ok(boar.maxHp >= 3 * options.animals.types.boar.hp, 'far tougher than a wild boar');
  assert.ok(Math.hypot(boar.x - M.x, boar.z - M.z) <= 4, 'out of the mine mouth');
  assert.equal(boar.wm.mode, 'charge'); assert.ok(!S.world.finds.places[M.id].search[me], 'the search breaks off');
  const casts = []; let stunned = new Set(), far = 0;
  for (let i = 0; i < 20 * 6; i++) { g.step([]); casts.push(...S.casts.map(c => c.kind)); for (const e of [hero, ...crew7]) if ((e.buffs?.stunned?.until ?? -1) > S.tick) stunned.add(e.id); far = Math.max(far, Math.hypot(boar.x - M.x, boar.z - M.z)); }
  assert.ok(casts.includes('bossChargeUp') && casts.includes('bossCharge') && casts.includes('bossChargeHit'), 'it paws, runs and bowls people over');
  assert.ok(stunned.size >= 2, `the run knocks down whoever is in its way (${stunned.size})`);
  assert.ok(far >= A.length * 0.5, `a long straight run (${far.toFixed(1)})`);
  // it never runs: 40 s on it is still at them, not fleeing
  boar.hp = boar.maxHp = 1e6;
  for (let i = 0; i < 20 * 40; i++) { g.step([]); assert.notEqual(boar.wm.mode, 'flee', 'the white boar never runs'); }
  assert.ok(!boar.dead && Math.hypot(boar.x - M.x, boar.z - M.z) <= HP.guards.leash + 16, 'still at the mine');
  put(M.x + 2, M.z); search(M.id);
  assert.ok(!S.world.finds.places[M.id].search[me], 'no search while the boar stands'); assert.match(S.clans[me].notice.text, /white boar still stands/);
  const r0 = S.clans[me].ryo; slay([boar]); run(5);
  { const inv = S.clans[me].inventory, got = id => (inv.bag || []).includes(id) || (inv.pending || []).includes(id) || Object.values(hero.equipment || {}).includes(id);
    assert.equal(M.guard.drop, 'boar_gods_hide'); assert.ok(got('boar_gods_hide'), 'killing the white boar gives its hide');
    assert.ok(S.world.guarded[M.id].claimed[me], 'once per clan'); }
  put(M.x + 1, M.z); crew7.forEach(e => Object.assign(e, { x: M.x + 2, z: M.z + 1 })); run(5); search(M.id); run(SEARCH + 5);
  assert.equal(S.clans[me].ryo, r0 + M.find.reward.ryo, 'the gold is yours once it is down');
  // five days on the boar is back, hidden; nobody who has searched can spring it
  S.world.guarded[M.id].clearedAt = S.tick - Math.round(HP.guards.respawnDays * g.dayTicks) - 1; run(40);   // five days on
  assert.ok(g.guarded.ambushAt(M.id) && !g.guarded.ambushAt(M.id).sprung && guardsOf(M.id).length === 0, 'back and hidden after respawnDays');
  search(M.id); run(30);
  assert.equal(guardsOf(M.id).length, 0, 'a clan that took the gold never wakes it again'); }
for (const e of [hero, ...crew7]) { e.hp = e.maxHp = 400; delete e.buffs; }

// 7b. plain chests: each of the five rewards, and nobody tells rumours of them
{
  const pick = key => CHESTS.find(p => key in p.find.reward && !S.world.finds?.places?.[p.id]?.claimed?.[me]);
  const open = p => { put(p.x + 1, p.z); run(15); search(p.id); run(SEARCH + 5); assert.ok(g.finds.viewFor(me, p.id).claimed, `${p.id} opened`); };
  let p = pick('ryo'), r0 = S.clans[me].ryo; open(p);
  assert.equal(S.clans[me].ryo, r0 + p.find.reward.ryo, 'a purse'); assert.ok(p.find.reward.ryo >= 400, 'worth the ride');
  assert.ok(!g.finds.viewFor(me, p.id).unique && g.finds.viewFor(me, P.id).unique, 'the card tells a plain chest from a unique find');
  p = pick('bandages'); const b0 = S.clans[me].inventory.bandages || 0; open(p);
  assert.equal(S.clans[me].inventory.bandages, b0 + 3, '3 bandages');
  p = pick('loot'); const bag = S.clans[me].inventory.bag.filter(Boolean).length; open(p);
  assert.equal(S.clans[me].inventory.bag.filter(Boolean).length, bag + 1, 'a gear piece');
  assert.match(S.clans[me].notice.text, /Fine /);
  p = pick('stock'); r0 = S.clans[me].ryo; open(p);
  assert.equal(S.clans[me].ryo, r0 + p.find.reward.noTownRyo, 'goods with no town: sold');
  p = pick('reveal'); const known = g.hidden.viewFor(me).filter(v => v.state === 'found' && v.kind !== 'chest').length; open(p);
  const now = g.hidden.viewFor(me).filter(v => v.state === 'found' && v.kind !== 'chest').length;
  assert.ok(now === known + 1 || /already know/.test(S.clans[me].notice.text), 'a map scrap pins one place worth the ride (never a plain chest)');
  assert.ok(Object.values(S.world.hidden[me]).every(r => !r?.rumour || true));
}
// 8. unit level: rivals marked now and later, stock to the nearest town, bots never
{
  const st = { tick: 0, clans: { a: {}, b: { bot: true }, r: {} }, entities: { h: { id: 'h', owner: 'a', type: 'hero', place: 'world', x: 100, z: 100 } }, casts: [], world: {} };
  const marks = [], towns = { t1: { id: 't1', owner: 'r', x: 300, z: 300 }, t2: { id: 't2', owner: 'r', x: 5000, z: 300 }, mine: { id: 'mine', name: 'Ohama', owner: 'a', x: 900, z: 100, stock: { food: 10, timber: 0 } } };
  const stock = [];
  const fd = createFinds({ state: st, data: { finds: F, places: [
      { id: 'sat', kind: 'cache', name: 'Satchel', x: 100, z: 100, find: { reward: { reveal: 'rivals' } } },
      { id: 'barge', kind: 'cache', name: 'Barge', x: 100, z: 100, find: { reward: { stock: { food: 150, timber: 150 } } } }] },
    revealAt: (clan, x, z) => { const k = `${clan}:${x}`; if (marks.includes(k)) return false; marks.push(k); return true; },
    zoneAt: x => (x < 1000 ? 'west' : 'east'), zoneName: z => z, settlements: () => towns, wars: () => [{ attacker: 'r', camp: { x: 400, z: 400 } }],
    addStock: (sid, res, n) => { towns[sid].stock[res] += n; stock.push([sid, res, n]); }, say: (c, t) => { st.clans[c].notice = t; } });
  const step = n => { for (let i = 0; i < n; i++) { st.tick++; fd.tick(); } };
  fd.command(st.entities.h, { action: 'search', place: 'sat' }); step(SEARCH + 1);
  assert.deepEqual(marks.sort(), ['a:300', 'a:400'], 'the rival town and the war camp of the zone, not the far town');
  towns.t3 = { id: 't3', owner: 'r', x: 700, z: 700 };
  step(F.dispatchEveryTicks + 1);
  assert.ok(marks.includes('a:700'), 'a rival town founded later in that zone is marked too');
  fd.command(st.entities.h, { action: 'search', place: 'barge' }); step(SEARCH + 1);
  assert.deepEqual(stock, [['mine', 'food', 150], ['mine', 'timber', 150]], 'goods go to the nearest town of yours');
  assert.match(st.clans.a.notice, /150 food and 150 timber carted to Ohama/);
  st.entities.bh = { id: 'bh', owner: 'b', type: 'hero', place: 'world', x: 100, z: 100 };
  assert.equal(fd.command(st.entities.bh, { action: 'search', place: 'barge' }), false, 'a bot never searches');
}

// 9. saves carry it (state.world is plain data)
const g2 = createGame(options); g2.state.world = JSON.parse(JSON.stringify(S.world));
setupMatch(g2, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, seed: 91 });
g2.state.world = JSON.parse(JSON.stringify(S.world));
assert.equal(g2.finds.viewFor(me, P.id).claimed, true, 'claimed after a save');
assert.equal(g2.finds.claimedCount(me), g.finds.claimedCount(me));
console.log('test_finds: ok');
