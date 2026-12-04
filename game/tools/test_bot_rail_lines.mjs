// Rival (bot) clans lay town-to-town rail lines (sim/frontier/rail.js botLines, 2026-12-04): a bot town with a
// station links to its castle hub, else to the nearest town already on its network; one line at a time; only with
// the whole cost plus a reserve in stock; a torn-up line is laid again. Run: node game/tools/test_bot_rail_lines.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json'), frontier = data('data/frontier.json'), railways = data('data/railways.json');
railways.link.seconds = 30;
railways.botLines.lookSeconds = 5;
const options = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), frontier: { ...frontier, railways, fixtureTowns: false } };
const g = createGame(options);
setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: options.district.spawns, test: { playerRyo: 5000 }, seed: 41 });
const S = g.state, F = S.frontier, rail = g.frontier.rail;
const bot = Object.keys(S.clans).find(k => S.clans[k].bot);
assert.ok(bot, 'a bot clan');
const hasHub = Object.values(F.settlements).some(s => s.castle && s.owner === bot);
// three bot towns in a cluster, 700 to 1400 apart
let a = null; const near0 = (p, skip) => world.sites.filter(s => !skip.includes(s)).map(s => ({ s, d: Math.hypot(s.x - p.x, s.z - p.z) })).filter(o => o.d > 700 && o.d < 1400).sort((x, y) => x.d - y.d)[0]?.s;
let b, c;
for (const s0 of world.sites) { const n1 = near0(s0, [s0]); const n2 = n1 && near0(n1, [s0, n1]); if (n2) { a = s0; b = n1; c = n2; break; } }
const rich = () => ({ food: 500, goods: 400, timber: 600, stone: 200, ryo: 100 });
for (const [id, s] of [['bA', a], ['bB', b], ['bC', c]]) g.frontier.world.addTown({ id, name: id, owner: bot, x: s.x, z: s.z, pop: 3, stock: { food: 500, goods: 0, timber: 0, stone: 0 }, buildings: [{ type: frontier.founding.townHall, stage: 'built', cell: 0 }] });
g.step([]);
const nearCell = s => { let best = -1, bd = Infinity; s.grid.use.split('').forEach((ch, i) => { if (ch !== '.') return; const [x, z] = g.frontier.stable.centre(s, { cell: i }), d = Math.hypot(x - s.x, z - s.z); if (d > 25 && d < bd) { bd = d; best = i; } }); return best; };
for (const id of ['bA', 'bB', 'bC']) { const t = F.settlements[id]; t.tier = railways.link.minTier; t.buildings.push({ id: `${id}:st`, type: 'station', cell: nearCell(t), stage: 'built' }); }
const run = (n, until) => { for (let i = 0; i < n; i++) { g.step([]); if (until?.()) return true; } return !until; };
const mine = () => Object.values(F.rail.links).filter(l => l.owner === bot && !String(l.from).startsWith('camp:'));
const on = id => mine().some(l => l.from === id || l.to === id);

// no stock to spare: nothing ordered
run(20 * 30);
assert.equal(mine().length, 0, 'no line without the stock');
for (const id of ['bA', 'bB', 'bC']) F.settlements[id].stock = rich();
// one line at a time, until every town is on the network
let most = 0;
assert.ok(run(20 * 60 * 6, () => { most = Math.max(most, mine().filter(l => !l.done).length); return ['bA', 'bB', 'bC'].every(on) && mine().every(l => l.done); }), 'all three towns linked: ' + JSON.stringify(mine().map(l => [l.from, l.to, l.done])));
assert.equal(most, 1, 'one line at a time');
assert.equal(mine().length, hasHub ? 3 : 2, 'a tree: no extra loops');
if (hasHub) assert.ok(mine().every(l => l.to === 'capital' || mine().some(k => k !== l && (k.from === l.to || k.to === l.to))), 'joined to the castle');
assert.ok(Object.values(F.rail.trains).some(t => mine().some(l => l.id === t.link)), 'rival trains run');

// a town's lines torn up (as when blown up at its ruined station): laid again once its station stands
const gone = mine().filter(l => l.from === 'bB' || l.to === 'bB').map(l => l.id);
rail.tearUp(bot, 'bB');
assert.ok(!on('bB'), 'bB off the network');
for (const id of ['bA', 'bB', 'bC']) F.settlements[id].stock = rich();
assert.ok(run(20 * 60 * 4, () => on('bB') && mine().every(l => l.done)), 'bB laid again');
assert.ok(gone.length > 0);
// a rival Village with no station puts one up first (governor rule 1d)
const d = world.sites.find(s => ![a, b, c].includes(s) && [a, b, c].every(o => Math.hypot(o.x - s.x, o.z - s.z) > 500));
g.frontier.world.addTown({ id: 'bD', name: 'bD', owner: bot, x: d.x, z: d.z, pop: 3, stock: rich(), buildings: [{ type: frontier.founding.townHall, stage: 'built', cell: 0 }] });
g.step([]);
const tD = F.settlements.bD; tD.tier = 2; tD.autoBuild = true;
const wantsStation = () => (tD.suggestions || []).some(x => x.type === 'station') || (tD.projects || []).some(p => p.type === 'station') || tD.buildings.some(b => b.type === 'station');
assert.ok(run(20 * 60 * 5, wantsStation), 'bot Village goes for a station: ' + JSON.stringify({ next: tD.report?.next, sug: tD.suggestions }));
console.log('test_bot_rail_lines ok');
