// P7 swing bridges (sim/frontier/swing_bridges.js, plan war_build/world_variety/p7_water_plan.md, 2026-12-01): every
// road bridge swings. Peace: a big ship opens it by itself, it shuts again after the ship has gone. Open: big ships
// sail through, walkers are stopped, anyone on the deck is pushed to a bank. War: only the winch turns it (a unit at
// the hut, winchSeconds, the side with more units there works it, even = it waits); holds; the general's orders give way to a hold. Save and load keep it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { loadSave, makeSave } from '../src/sim/save.js';
import { build } from './make_dev_save.mjs';
import { waterGrid, sailable, crossingCells, shipPath, nearestSailable } from '../src/sim/frontier/water_nav.js';
import { bridgeSweeps } from '../src/sim/frontier/swing_bridges.js';

const data = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const options = () => ({ district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'),
  police: data('data/police.json'), settings: data('data/settings.json'), world: data('data/world.json'), worldChunks: data('data/world_chunks.json'),
  frontier: { ...data('data/frontier.json'), railways: data('data/railways.json'), castleBlueprint: data('data/castle_default.json'), campaignZones: data('data/campaign_zones.json') } });
const opts = options();
const file = build('ship_test', { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, shipTest: true });
let bots = [];
const fresh = () => { const g = createGame(opts); bots = loadSave(g, JSON.parse(JSON.stringify(file))) || []; return g; };
let g = fresh(), S = g.state;
const SB = opts.frontier.war.swingBridge, sec = s => Math.round(s * 20);
let pin = null;   // a ship kept where the test put it (the ship_test fleet otherwise sails off)
const run = n => { for (let i = 0; i < n; i++) { if (pin && S.entities[pin.id]) { pin.x = pin.px; pin.z = pin.pz; pin.sorder = { kind: 'stay' }; } g.step([]); } };
const swing = () => g.frontier.swing;
assert.ok(swing(), 'the frontier has swing bridges');
const all = swing().list();
assert.equal(all.length, opts.world.fords.filter(f => f.kind === 'bridge').length, 'every road bridge swings');
assert.ok(all.every(b => b.turn === 0 && !b.open), 'all shut at the start');
const bridge = all.find(b => !b.inWar) || all[0], geo = swing().bridges().find(b => b.id === bridge.id);
const wg = waterGrid(opts.world), cells = crossingCells(wg, geo.index);
assert.ok(cells.length > 0, 'the bridge has crossing cells');
const cellMid = k => [(k % wg.W + 0.5) * wg.cell, (Math.floor(k / wg.W) + 0.5) * wg.cell];
assert.ok(cells.every(k => !sailable(wg, ...cellMid(k), 'big')), 'shut: big ships stop at the bridge');
assert.ok(cells.every(k => sailable(wg, ...cellMid(k), 'small')), 'fishing boats pass under');

// P7 step 1 (2026-12-04): the island route map follows the deck; across the river by this bridge while it is shut
const acrossA = [geo.x + geo.nx * (geo.half + 60), geo.z + geo.nz * (geo.half + 60)], acrossB = [geo.x - geo.nx * (geo.half + 60), geo.z - geo.nz * (geo.half + 60)];
const viaDeck = r => r && r.points.some(([x, z], k) => { const [px, pz] = k ? r.points[k - 1] : acrossA;
  for (let t = 0; t <= 1; t += 0.05) { const qx = px + (x - px) * t, qz = pz + (z - pz) * t; if (swing().onDeck(bridge.id, qx, qz, 4)) return true; } return false; });
const shutRoute = g.areas.route(...acrossA, ...acrossB);
assert.ok(viaDeck(shutRoute), 'shut: the island route crosses on the deck');

// --- peace: a big ship comes, the bridge opens, a walker on the deck goes to the bank, walkers are stopped ---
const rec = Object.values(S.frontier.wars.list)[0];
const hero = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === 'player');
const walker = Object.values(S.entities).find(e => e.owner === 'player' && e.type !== 'hero' && !e.ship && !e.dead && e.place === 'world' && e.type !== 'horse');
walker.x = geo.x; walker.z = geo.z; delete walker.order;
const ship = g.ships.spawn(rec, 'warship', geo.x + geo.tx * 60, geo.z + geo.tz * 60, 'player');
assert.ok(ship, 'a warship near the bridge');
pin = Object.assign(ship, { px: ship.x, pz: ship.z });
run(1);
assert.ok(S.frontier.bridges[bridge.id].open, 'peace: the ship opens it by itself');
assert.ok(!swing().onDeck(bridge.id, walker.x, walker.z, 0), 'the walker on the deck is pushed off');
assert.ok(Math.abs((walker.x - geo.x) * geo.nx + (walker.z - geo.z) * geo.nz) > geo.half, 'to a bank');
run(sec(SB.turnSeconds) + 2);
assert.equal(swing().view(bridge.id).turn, 1, `the deck turns in ${SB.turnSeconds} s`);
assert.ok(cells.every(k => sailable(wg, ...cellMid(k), 'big')), 'open: big ships sail through');
{ const r = g.areas.route(...acrossA, ...acrossB); assert.ok(!viaDeck(r), 'open: the island route no longer crosses on the deck' + (r ? ` (round by another crossing, cost ${Math.round(r.cost)} against ${Math.round(shutRoute.cost)})` : '')); }
{ const near = g.frontier.structures.gateBlockers({ place: 'world', owner: 'player' }); assert.ok(near && near(geo.x - 5, geo.z - 5, geo.x + 5, geo.z + 5).length, 'open: the deck stops walkers'); }
// the ship goes away: openSeconds later it shuts, and the water closes once it is fully shut
delete S.entities[ship.id];
run(sec(SB.peace.openSeconds) - 5);
assert.ok(S.frontier.bridges[bridge.id].open, 'it waits openSeconds after the last ship');
run(10 + sec(SB.turnSeconds) + 2);
assert.equal(swing().view(bridge.id).turn, 0, 'then shuts');
assert.ok(viaDeck(g.areas.route(...acrossA, ...acrossB)), 'shut again: the island route crosses on the deck again');
assert.ok(cells.every(k => !sailable(wg, ...cellMid(k), 'big')), 'shut again: big ships stop');
assert.ok(!g.frontier.structures.gateBlockers({ place: 'world', owner: 'player' }), 'shut: walkers cross');

// --- war: the bridge sits in a war circle (the test puts this war's circle over it); only the winch turns it ---
const realAt = g.frontier.war.warsAt;
g.frontier.war.warsAt = (x, z) => Math.hypot(x - geo.x, z - geo.z) < 300 ? [rec] : realAt(x, z);
const me = rec.attacker === 'player' ? 'player' : rec.defender, foe = me === rec.attacker ? rec.defender : rec.attacker;
const order = (mode, by = null) => g.step([{ id: hero.id, type: 'frontier', action: 'bridgeWinch', bridge: bridge.id, mode, ...(by ? { by } : {}) }]);
const last = () => S.frontier.receipts.at(-1);
const ship2 = g.ships.spawn(rec, 'warship', geo.x + geo.tx * 60, geo.z + geo.tz * 60, me); pin = Object.assign(ship2, { px: ship2.x, pz: ship2.z });
run(5);
assert.ok(!S.frontier.bridges[bridge.id].open, 'war: a ship does not open it by itself');
order('open');
assert.ok(!last().ok && /winch/.test(last().reason), 'nobody at the hut: refused');
walker.x = geo.hut.x + 2; walker.z = geo.hut.z; delete walker.order; delete walker.path;
order('open');
assert.ok(last().ok, 'someone at the hut: the order is taken');
run(sec(SB.winchSeconds) - 3);
assert.ok(!S.frontier.bridges[bridge.id].open, `the winch takes ${SB.winchSeconds} s`);
// an enemy at the hut: it waits
const enemy = S.entities[g.frontier.war.spawnTroop(rec, 'grunt', geo.hut.x - 2, geo.hut.z, foe)];   // (2026-12-04: a new one, put at the hut below)
if (enemy) {
  enemy.x = geo.hut.x - 2; enemy.z = geo.hut.z; delete enemy.order; delete enemy.warTroop;   // (not sent home: this hut lies outside the real war circle)
  const holdTarget = enemy.holdFire; enemy.holdFire = true;
  const work = S.frontier.bridges[bridge.id].work; run(10);
  assert.equal(S.frontier.bridges[bridge.id].work, work, 'even numbers at the hut: the winch waits');
  // 2026-12-04: the side with more units in the ring works it
  const mate = S.entities[g.frontier.war.spawnTroop(rec, 'grunt', geo.hut.x + 1, geo.hut.z + 1, walker.owner)];
  if (mate) { mate.x = geo.hut.x + 1; mate.z = geo.hut.z + 1; delete mate.order; delete mate.warTroop; }
  if (mate) {
    mate.holdFire = true;
    run(10);
    const R2 = S.frontier.bridges[bridge.id];
    assert.ok(R2.work > work || (R2.open && R2.want == null), 'more of the asking side at the hut: the winch turns');
    console.log('ok the side with more units at the hut works the winch');
    mate.x = geo.hut.x + 200; mate.z = geo.hut.z + 200;
  }
  enemy.x = geo.hut.x + 220; enemy.z = geo.hut.z + 220; enemy.holdFire = holdTarget;   // off out of the way
}
run(sec(SB.winchSeconds) + 2);
assert.ok(S.frontier.bridges[bridge.id].open, 'the winch turns it open');
// a hold by hand: the general's orders give way
order('holdOpen');
assert.equal(swing().view(bridge.id).hold, 'open', 'held open');
order('shut', 'general');
assert.ok(!last().ok && /held/.test(last().reason), 'the general does not undo a hold by hand');
order('auto');
assert.equal(swing().view(bridge.id).hold, null, 'auto hands it back to the general');
// save and load keep the bridge
run(sec(SB.turnSeconds) + 2);
// the general (the bot side): its ships and none of ours, so it sends a troop to the winch and opens the bridge
run(sec(SB.turnSeconds) + 2);
for (const o of Object.values(S.entities)) if (o.ship) delete S.entities[o.id];
order('shut'); run(sec(SB.winchSeconds) + sec(SB.turnSeconds) + 4);
assert.equal(swing().view(bridge.id).turn, 0, 'shut by hand again');
walker.x = hero.x; walker.z = hero.z;
const bot = foe, botShip = g.ships.spawn(rec, 'warship', geo.x + geo.tx * 60, geo.z + geo.tz * 60, bot); pin = Object.assign(botShip, { px: botShip.x, pz: botShip.z });
const guards = [0, 1].map(i => S.entities[g.frontier.war.spawnTroop(rec, 'grunt', geo.hut.x + 20 + i * 2, geo.hut.z + 20, bot)]);
assert.ok(guards.every(Boolean), 'troops of the bot side');
let keeper = null; const sent = [];
const runBots = n => { for (let i = 0; i < n; i++) { if (pin && S.entities[pin.id]) { pin.x = pin.px; pin.z = pin.pz; pin.sorder = { kind: 'stay' }; } const c = bots.flatMap(b => b.tick()); sent.push(...c.filter(x => x.by === 'general')); g.step(c); } };
// (the test's war circle is only pretended, so the order system would hold the troop inside the real one: the test
// looks for the general's order, then puts that troop at the hut)
for (let i = 0; i < 400 && !keeper; i++) { runBots(1); const o = sent.find(x => x.kind === 'station' && Math.hypot(x.x - geo.hut.x, x.z - geo.hut.z) < 2); if (o) keeper = S.entities[o.units[0]]; }
assert.ok(keeper, 'the general sends a troop to the winch hut');
// the troop at the hut: the general orders the winch open, and the winch works for its side. (Only the bridges tick
// here: a full step would pull the troop back into the real war circle.)
keeper.x = geo.hut.x; keeper.z = geo.hut.z + 1;
for (let i = 0; i < 300 && !sent.some(x => x.action === 'bridgeWinch'); i++) { keeper.x = geo.hut.x; keeper.z = geo.hut.z + 1; runBots(1); keeper.x = geo.hut.x; keeper.z = geo.hut.z + 1; }
const wc = sent.find(x => x.action === 'bridgeWinch');
assert.ok(wc && wc.mode === 'open' && wc.bridge === bridge.id, 'the general orders the winch open for its own ships');
keeper.x = geo.hut.x; keeper.z = geo.hut.z + 1;
for (let i = 0; i < sec(SB.winchSeconds) + sec(SB.turnSeconds) + 4; i++) { S.tick++; swing().tick(); }
assert.equal(swing().view(bridge.id).turn, 1, 'its troop at the hut turns it open');
g.frontier.war.warsAt = realAt; pin = null;
{ const before = JSON.stringify(S.frontier.bridges[bridge.id]); const sv = JSON.parse(JSON.stringify(makeSave(g))); g = createGame(opts); loadSave(g, sv); S = g.state;
  assert.equal(JSON.stringify(S.frontier.bridges[bridge.id]), before, 'save and load keep the bridge'); }
// --- TEST ONLY peace control (frontier.json war.swingBridge.peaceTest, the user 2026-12-02, to reverse later) ---
{ const keep = SB.peaceTest; g = fresh(); S = g.state; pin = null;
  const v0 = swing().list().find(b => !b.inWar), G = swing().bridges().find(b => b.id === v0.id);
  const u = Object.values(S.entities).find(e => e.owner === 'player' && e.type !== 'hero' && !e.ship && !e.dead && e.place === 'world' && e.type !== 'horse');
  const send = mode => g.step([{ id: u.id, type: 'frontier', action: 'bridgeWinch', bridge: v0.id, mode }]), stand = () => { u.x = G.hut.x + 2; u.z = G.hut.z; delete u.order; delete u.path; };
  SB.peaceTest = false; stand(); send('open');
  assert.ok(!S.frontier.receipts.at(-1).ok, 'peace control off: the winch is for wars only');
  SB.peaceTest = true; send('holdOpen'); assert.ok(S.frontier.receipts.at(-1).ok, 'peace control on: a unit at the hut works it');
  for (let i = 0; i < sec(SB.winchSeconds + SB.turnSeconds) + 10; i++) { stand(); g.step([]); }
  assert.equal(swing().view(v0.id).turn, 1, 'peace control: wound open by hand');
  run(sec(SB.peace.openSeconds) * 3);
  assert.equal(swing().view(v0.id).turn, 1, 'peace control: a hand hold stays open');
  SB.peaceTest = keep; }
// --- two leaves (2026-12-02, "two halves fold to banks"): one per bank, pivots on the road line past the shore ---
for (const b of swing().bridges()) {
  assert.equal(b.leaves?.length, 2, `${b.id}: two leaves`);
  const [A, B] = b.leaves, gap = Math.hypot(A.x - B.x, A.z - B.z);
  assert.ok(Math.abs(gap - A.len - B.len) < 0.5, `${b.id}: the leaves meet in the middle`);
  assert.ok(b.leaves.every(l => Math.hypot(l.x - b.hut.x, l.z - b.hut.z) > 4), `${b.id}: no pivot on the hut`);
}
// --- ships wait outside the water the leaves sweep until the deck is fully open (2026-12-02), and a way is found
// through a shut bridge (it sails up and waits) ---
{ g = fresh(); S = g.state; pin = null;
  const G = swing().bridges().find(b => b.id === bridge.id), wg2 = waterGrid(opts.world);
  const A = nearestSailable(wg2, G.x + G.tx * 170, G.z + G.tz * 170, 'big', 60), Bp = nearestSailable(wg2, G.x - G.tx * 170, G.z - G.tz * 170, 'big', 60);
  assert.ok(A && Bp, 'water both sides of the bridge');
  g.step([]);   // the shared water grid follows this game's (shut) bridges
  assert.equal(shipPath(wg2, [A.x, A.z], [Bp.x, Bp.z]), null, 'shut: no way through for sailing');
  const pts = shipPath(wg2, [A.x, A.z], [Bp.x, Bp.z], { via: true });
  assert.ok(pts, 'a way is found through the swing bridge as if open');
  for (const o of Object.values(S.entities)) if (o.ship) delete S.entities[o.id];
  const sh = g.ships.spawn(rec, 'warship', A.x, A.z, 'player');
  const sweeps = bridgeSweeps(G), inside = () => sweeps.some(c => Math.hypot(sh.x - c.x, sh.z - c.z) < c.r + 4 + 2 - 0.6);
  const sail = () => { sh.sorder = { kind: 'move', x: Bp.x, z: Bp.z, pts: pts.slice(1) }; };
  // war over the bridge, nobody at the winch: the ship sails up, stops outside the sweep and waits
  g.frontier.war.warsAt = (x, z) => Math.hypot(x - G.x, z - G.z) < 300 ? [rec] : realAt(x, z);
  // (only the bridges and ships tick: a full step pulls war troops back into the real war circle, far from here)
  const st = () => { S.tick++; swing().tick(); g.ships.tick(0.05); };
  sail(); let waited = false;
  for (let i = 0; i < sec(60); i++) { st(); if (S.entities[sh.id]?.bridgeWait === G.id) waited = true; assert.ok(!inside(), 'shut: the ship never enters the sweep'); }
  assert.ok(waited && sh.bridgeWait === G.id, 'shut in a war: the ship waits at the bridge');
  assert.ok(/winch/.test(S.clans.player.notice?.text || ''), 'the waiting ship says to work the winch');
  // the bridge turns: still waits while it turns, then sails through once fully open
  const r = S.frontier.bridges[G.id]; r.open = true; let through = false;
  for (let i = 0; i < sec(90) && !through; i++) { st(); if ((r.turn ?? 0) < 1) assert.ok(!inside(), 'turning: the ship stays out of the sweep');
    const u = (sh.x - G.x) * G.tx + (sh.z - G.z) * G.tz; if (u < -60) through = true; }
  assert.ok(through, 'fully open: the ship sails through');
  assert.ok(!sh.bridgeWait, 'moving again: no longer waiting');
  g.frontier.war.warsAt = realAt; }
console.log('test_swing_bridges: ok');
