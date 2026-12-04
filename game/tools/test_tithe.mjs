// 2026-12-04: town coffers to the Clan treasury by train (shipments.js into 'treasury') and the governor's tithe
// (ship.tithe: share above the town's keep each review, one open per town, paused only for a town defending in a war).
// Run: node game/tools/test_tithe.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json'), frontier = data('data/frontier.json'), railways = data('data/railways.json');
railways.ship.keepShare = 0;
railways.train.stopSeconds = 5;
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), frontier: { ...frontier, railways, fixtureTowns: false } };
const g = createGame(options);
const m = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 41 });
const S = g.state, F = S.frontier, hero = S.entities[m.heroId], hall = frontier.founding.townHall;
const mk = (id, i, stock, owner = 'player') => g.frontier.world.addTown({ id, name: id, owner, x: world.sites[i].x, z: world.sites[i].z, pop: 3, stock, buildings: [{ type: hall, stage: 'built', cell: 0 }] });
mk('tA', 3, { food: 200, timber: 300, stone: 20, goods: 50, ryo: 500 });
mk('tB', 4, { food: 200, timber: 300, stone: 20, goods: 50, ryo: 5000 });
mk('tC', 5, { food: 200, timber: 300, stone: 20, goods: 50, ryo: 5000 });
g.step([]);
const sh = g.frontier.shipments, clan = S.clans.player, T = g.frontier.data.railways.ship.tithe;
const line = (id, from, to, owner = 'player') => { F.rail.links[id] = { id, owner, from, to, done: true, length: 100, points: [[0, 0], [100, 0]], dist: [0, 100] }; };
const cmd = c => g.step([{ id: hero.id, type: 'frontier', action: 'ship', ...c }]);
const note = () => clan.notice?.text || '';
const run = (ticks, until) => { for (let i = 0; i < ticks; i++) { g.step([]); if (until?.()) return true; } return !until; };
const up = () => Object.values(F.shipping?.orders || {}).filter(o => o.kind === 'ryo' && o.into === 'treasury');
const last = () => up().at(-1);
const coffers = id => F.settlements[id].stock.ryo;
assert.ok(T && T.share > 0 && T.keep >= 0, 'ship.tithe in data');

// --- manual send -------------------------------------------------------------------------------------------
cmd({ mode: 'ryo', from: 'tA', into: 'treasury', amount: 200 });
assert.match(note(), /rail line to the capital/i, 'needs a line to the capital');
line('r0', 'capital', 'tA'); line('r1', 'tA', 'tB');
cmd({ mode: 'ryo', from: 'treasury', into: 'treasury', amount: 200 });
assert.match(note(), /from a town/i, 'the treasury cannot send to itself');
cmd({ mode: 'ryo', from: 'tA', into: 'treasury', amount: 9999 });
assert.match(note(), /only/i, 'not more than the coffers');
cmd({ mode: 'ryo', from: 'tA', into: 'treasury', amount: 5 });
assert.match(note(), /at least/i, 'minimum');
cmd({ mode: 'ryo', from: 'tA', into: 'treasury', amount: -50 });
assert.equal(up().length, 0, 'negative amount sends nothing');
const a0 = coffers('tA');
cmd({ mode: 'ryo', from: 'tA', into: 'treasury', amount: 200 });
const o1 = last();
assert.ok(o1 && o1.to === 'capital' && !o1.auto, 'order to the capital');
assert.equal(Math.round(a0 - coffers('tA')), 200, 'coffers pay at once');
cmd({ mode: 'cancel', order: o1.id });
assert.equal(Math.round(coffers('tA')), Math.round(a0), 'cancel before loading refunds the coffers');
cmd({ mode: 'ryo', from: 'tB', into: 'treasury', amount: 300 });
const o2 = last(), t0 = clan.ryo;
assert.ok(run(40000, () => o2.state === 'done'), 'delivered (two hops)');
assert.equal(Math.round(clan.ryo - t0), 300, 'arrives in the Clan treasury');

// --- tithe -------------------------------------------------------------------------------------------------
const B = F.settlements.tB;
B.stock.ryo = 9000; B.autoBuy = false;   // no auto-buy budget held back, so the sum is plain
const hold = sh.titheKeep(B);
const due = sh.titheDue(B);
assert.ok(due > 0, 'tithe due above the keep');
assert.ok(due <= Math.floor((9000 - hold) * T.share) && due <= (railways.ship.ryoPerTrain ?? 2000), 'share of what is above, at most a train of ryo');
sh.clerk(B);
const ot = up().find(o => o.auto && o.from === 'tB' && o.state === 'open');
assert.ok(ot && ot.amount === due, 'clerk places the tithe');
sh.clerk(B);
assert.equal(up().filter(o => o.auto && o.from === 'tB' && o.state === 'open').length, 1, 'one open tithe per town');
assert.equal(sh.titheDue(B), 0, 'nothing more due while one is open');
cmd({ mode: 'cancel', order: ot.id });

// keep and on/off
cmd({ mode: 'tithe', town: 'tB', keep: -5 });
assert.match(note(), /keep must/i, 'negative keep refused');
cmd({ mode: 'tithe', town: 'tB', keep: 8990 });
assert.equal(B.tithe.keep, 8990);
assert.equal(sh.titheDue(B), 0, 'too little above the keep (under min)');
cmd({ mode: 'tithe', town: 'tB', keep: 1000, on: false });
assert.equal(sh.titheKeep(B), 1000, 'a typed keep wins over the default');
assert.equal(sh.titheDue(B), 0, 'off sends nothing');
cmd({ mode: 'tithe', town: 'tB', on: true });
assert.ok(sh.titheDue(B) > 0, 'on again');
B.stock.ryo = 0; assert.equal(sh.titheDue(B), 0, 'empty coffers');
B.stock.ryo = -100; assert.equal(sh.titheDue(B), 0, 'negative coffers');
B.stock.ryo = 9000;
cmd({ mode: 'tithe', town: 'tX', on: false });
assert.match(note(), /not your town/i, 'unknown town');

// paused only for the town at war
const A = F.settlements.tA; A.stock.ryo = 9000; A.autoBuy = false;
F.wars.list.wQ = { id: 'wQ', attacker: 'bot1', defender: 'player', town: 'tB', x: 0, z: 0, defense: { chest: 0, put: 0 }, fake: true };
assert.equal(sh.titheDue(B), 0, 'paused for the defending town');
assert.ok(sh.titheDue(A) > 0, 'other towns keep tithing');
delete F.wars.list.wQ;
assert.ok(sh.titheDue(B) > 0, 'resumes after the war');

// a source town cut off from the capital before loading: ryo back to its coffers, the order ends, tithe free again
sh.clerk(B);
const oc = up().find(o => o.auto && o.from === 'tB' && o.state === 'open');
assert.ok(oc, 'tithe placed again');
const cb = coffers('tB'), paid = oc.amount;
delete F.rail.links.r1;
sh.tearDown('tB');
assert.equal(Math.round(coffers('tB') - cb), paid, 'cut off: the paid ryo goes back to the coffers');
assert.notEqual(oc.state, 'open', 'order ends');
line('r1', 'tA', 'tB');
assert.ok(sh.titheDue(B) > 0, 'tithe works again once the line is back');

// a town captured with its tithe still waiting: cancelled, the ryo to the old owner's treasury, new owner unblocked
sh.clerk(B);
const ok2 = up().find(o => o.auto && o.from === 'tB' && o.state === 'open'), tr1 = clan.ryo, amt2 = ok2.amount;
B.owner = 'bot1';
sh.econTick();
assert.notEqual(ok2.state, 'open', 'captured: order ends');
assert.equal(Math.round(clan.ryo - tr1), amt2, 'unloaded ryo goes to the old owner treasury');
B.owner = 'player';

// war starts with a tithe still waiting: it goes back to the coffers
sh.clerk(B);
const ow = up().find(o => o.auto && o.from === 'tB' && o.state === 'open'), cw = coffers('tB'), wamt = ow.amount;
F.wars.list.wR = { id: 'wR', attacker: 'bot1', defender: 'player', town: 'tB', x: 0, z: 0, defense: { chest: 0, put: 0 }, fake: true };
sh.econTick();
assert.notEqual(ow.state, 'open', 'war: waiting tithe ends');
assert.equal(Math.round(coffers('tB') - cw), wamt, 'war: the waiting tithe comes back to the coffers');
delete F.wars.list.wR;

// no line to the capital: nothing; bots default off
mk('tD', 6, { food: 10, timber: 10, stone: 5, goods: 5, ryo: 5000 });
assert.equal(sh.titheDue(F.settlements.tD), 0, 'no line, no tithe');
mk('tX', 7, { food: 10, timber: 10, stone: 5, goods: 5, ryo: 5000 }, 'bot1');
line('rx', 'capital', 'tX', 'bot1');
assert.equal(sh.titheKeep(F.settlements.tA), sh.titheKeep(F.settlements.tX), 'player and bot towns share the default keep');
if (S.clans.bot1) {
  S.clans.bot1.bot = true; assert.equal(sh.titheOn(F.settlements.tX), !!T.bots, 'bot towns use tithe.bots');
  const GA = g.frontier.data.war.general.attack, need = Math.max(...[...(GA.packByTier || []), GA.pack].map(p => p?.ryo || 0)) + (GA.keep?.ryo || 0);
  if (T.keepFrom === 'pack') {
    assert.equal(sh.titheKeep(F.settlements.tX), Math.max(T.keep, need), 'default keep covers the biggest war pack');
    F.settlements.tX.stock.ryo = need; F.settlements.tX.autoBuy = false;
    assert.equal(sh.titheDue(F.settlements.tX), 0, 'a bot town at its war pack sends nothing');
  }
}
console.log('test_tithe: all passed');
