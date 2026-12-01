// Camp palisade ring (2026-12-01): a rival camp rings itself at 3/4 of its list, gates, rebuilds ruined pieces
// (sim/frontier/war_general.js, sim/war_general_brain.js, save.js makeBots)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { makeBots, makeSave, loadSave } from '../src/sim/save.js';

const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json'), U = data('data/units.json');
const frontierData = () => ({ ...data('data/frontier.json'), fixtureTowns: false, dev: true });
const options = () => ({ district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: U, civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), resourceSpots: data('data/world_spots.json'), resourceSpotRules: data('data/resource_spots.json'), frontier: frontierData() });

// the general builds only from a town's safety fund (2026-11-21, fund.js); scene towns have no income, so a test fills it (his look trims it to his list)
const fill = s => { s.fund = { pct: 10, timber: 6000, stone: 6000, ryo: 3000, cap: { timber: 6000, stone: 6000, ryo: 3000 }, next: '' }; };
function scene(seed = 47, tune = null) {
  const o = options(); tune?.(o.frontier);
  const g = createGame(o);
  const m = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: o.district.spawns, test: { playerRyo: 5000 }, seed });
  const S = g.state, hero = S.entities[m.heroId];
  const rivals = Object.keys(S.clans).filter(c => c !== 'player');
  const sites = world.sites.filter(s => Math.hypot(s.x - g.gate.island[0], s.z - g.gate.island[1]) > 700);
  const addTown = (id, owner, site, ryo) => g.frontier.world.addTown({ id, name: id, owner, x: site.x, z: site.z, pop: 14, founded: true,
    stock: { food: 5000, ryo, timber: 6000, stone: 6000, goods: 500 }, buildings: [{ type: o.frontier.founding.townHall, stage: 'built', cell: 0 }] });
  const far = sites.find(s => Math.hypot(s.x - sites[0].x, s.z - sites[0].z) > 2200);
  addTown('tP', 'player', sites[0], 4000); addTown('tR', rivals[0], far, 3000);
  fill(g.state.frontier.settlements.tR);   // the rival's general pays from it (no income here)
  Object.assign(hero, { place: 'world', x: sites[0].x + 60, z: sites[0].z });
  g.step([]);
  let bots = makeBots(g, m.rivals).filter(b => b.config?.general);
  const cmd = c => { g.step([{ id: hero.id, type: 'frontier', ...c }]); return S.frontier.receipts.findLast(r => r.action === c.action); };
  const run = n => { for (let i = 0; i < n; i++) g.step(bots.flatMap(b => b.tick())); };
  return { g, S, hero, rivals, sites, far, cmd, run, m, o, get bots() { return bots; }, set bots(v) { bots = v; } };
}

const tune = f => { const G = f.war.general; f.war.town.musterSeconds = 5; G.launchTownDays = 0.5; G.attack.planSeconds = 5; G.attack.fortify.afterSeconds = 1e6; G.buildOn = [];
  G.strategies.siege.attack.build = ['barracks', 'rifle_range', 'watchtower', 'supply_tents']; G.strategies.siege.attack.mix = { grunt: 1 }; G.strategies.siege.attack.pushAt = 99; G.strategies.siege.attack.pushLeast = 99; };
const t = scene(47, tune), { S, g } = t, rival = t.rivals[0], tR = S.frontier.settlements.tR, tP = S.frontier.settlements.tP, War = g.frontier.war;
S.clans[rival].warStrategy = 'siege'; tR.founded = -6000 - 1; t.hero.x = tP.x + 1500;
const rh = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === rival); Object.assign(rh, { place: 'world', x: tR.x + 30, z: tR.z });
let n = 0; while (!War.warOn('tP') && n++ < 40) t.run(1000);
const w = War.warOn('tP'); assert.ok(w && w.attacker === rival, 'the banner is planted');
const brain = t.bots.find(b => b.config.clan === rival), mem = () => brain.view().wars[w.id]?.attacker || {};
const BD = t.o.frontier.war.buildings, pieces = () => w.camp.buildings.filter(b => b.type === 'palisade'), gates = () => w.camp.buildings.filter(b => b.type === 'gate');
const own = ['barracks', 'rifle_range', 'watchtower', 'supply_tents'], builtOwn = () => own.filter(ty => w.camp.buildings.some(b => b.type === ty && b.stage === 'built')).length;
let atFirst = null;
n = 0;
while (!(mem().wall && pieces().every(b => b.stage === 'built') && gates().length) && War.warOn('tP') && n++ < 400) {
  w.camp.chest = Math.max(w.camp.chest || 0, 3000); w.camp.stock.timber = Math.max(w.camp.stock.timber || 0, 1500); w.camp.stock.stone = Math.max(w.camp.stock.stone || 0, 800);
  t.run(100);
  if (atFirst === null && pieces().length) atFirst = builtOwn();
}
assert.ok(atFirst >= 3, `the ring starts once 3/4 of its list stands (${atFirst} of 4)`);
const R = mem().ring; assert.ok(R && mem().wall, 'the ring is done');
const inner = w.camp.buildings.filter(b => !BD[b.type]?.line && !['lumber_camp', 'quarry', 'rail_section', 'slipway'].includes(b.type) && Number.isFinite(b.x));
assert.ok(inner.every(b => b.x > R.x0 && b.x < R.x1 && b.z > R.z0 && b.z < R.z1), 'every camp building is inside it');
const onSide = { n: 0, e: 0, s: 0, w: 0 };
for (const p of [...pieces(), ...gates()]) { if (Math.abs(p.z - R.z0) < 0.5) onSide.n++; else if (Math.abs(p.z - R.z1) < 0.5) onSide.s++; else if (Math.abs(p.x - R.x0) < 0.5) onSide.w++; else if (Math.abs(p.x - R.x1) < 0.5) onSide.e++; }
assert.ok(Object.values(onSide).every(v => v > 3), `pieces on all four sides ${JSON.stringify(onSide)}`);
assert.equal(gates().length, 2, 'a gate toward the town and one at the back');
const full = R.sides.reduce((a, sd) => a + sd.n, 0);
console.log('ok ring', JSON.stringify({ pieces: pieces().length, gates: gates().length, of: full, sides: onSide, startedAt: atFirst }));
// a ruined piece is laid again (no enemy near): the ruin is cleared by the new piece
const p0 = pieces().find(b => b.stage === 'built'), at = { x: p0.x, z: p0.z };
p0.stage = 'ruined';
n = 0; while (w.camp.buildings.some(b => b.id === p0.id) && n++ < 40) { w.camp.stock.timber = Math.max(w.camp.stock.timber || 0, 500); t.run(100); }
assert.ok(!w.camp.buildings.some(b => b.id === p0.id), 'the ruin is cleared');
assert.ok(pieces().some(b => Math.hypot(b.x - at.x, b.z - at.z) < 0.5 && b.stage !== 'ruined'), 'and a new piece stands there');
console.log('ok ruined piece laid again');
// any camp building may go over a ruin (2026-12-01): no Eraser first
const p1 = pieces().find(b => b.stage === 'built'); p1.stage = 'ruined';
const r = War.campCheck(w.id, 'watchtower', { x: p1.x, z: p1.z });
assert.ok(r.reason !== 'Erase the ruin first', `a ruin does not stand in the way (${r.reason})`);
console.log('test_camp_ring: ok');
