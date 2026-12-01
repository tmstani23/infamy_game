// Camp palisade shapes and broken pieces (2026-12-01): an L and a closed ring placed as one site, the corners meet,
// a run cancels as one, broken pieces of a run are laid again at once, and a building may go over a ruin.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
const data = f => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const world = data('data/world.json');
const o = { district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'), police: data('data/police.json'),
  settings: data('data/settings.json'), world, worldChunks: data('data/world_chunks.json'), resourceSpots: data('data/world_spots.json'), resourceSpotRules: data('data/resource_spots.json'),
  frontier: { ...data('data/frontier.json'), fixtureTowns: false, dev: true } };
const g = createGame(o);
const m = setupMatch(g, { clan: 'yakuza', difficulty: 'easy', mode: 'campaign', bots: data('data/bots.json'), spawns: o.district.spawns, test: { playerRyo: 5000 }, seed: 47 });
const S = g.state, hero = S.entities[m.heroId], rival = Object.keys(S.clans).find(c => c !== 'player');
const sites = world.sites.filter(s => Math.hypot(s.x - g.gate.island[0], s.z - g.gate.island[1]) > 700);
const far = sites.find(s => Math.hypot(s.x - sites[0].x, s.z - sites[0].z) > 2200);
g.frontier.world.addTown({ id: 'tR', name: 'tR', owner: rival, x: far.x, z: far.z, pop: 14, founded: true, stock: { food: 5000, ryo: 3000, timber: 6000, stone: 6000, goods: 500 }, buildings: [{ type: o.frontier.founding.townHall, stage: 'built', cell: 0 }] });
const War = g.frontier.war, BD = o.frontier.war.buildings, L = BD.palisade.length;
// a war camp of the player's next to the rival town (dev start), plenty of timber
Object.assign(hero, { place: 'world', x: far.x + 400, z: far.z });
const cmd = c => { g.step([{ id: hero.id, type: 'frontier', ...c }]); return S.frontier.receipts.findLast(r => r.action === c.action); };
const rs = cmd({ action: 'devStartWar', town: 'tR' });
const w = Object.values(S.frontier.wars.list).find(x => x.attacker === 'player');
assert.ok(w, `a dev war (${rs?.reason})`);
w.camp.stock.timber = 5000; w.camp.chest = 5000;
const hall = w.camp.buildings.find(b => b.type === 'camp_hall') || w.camp;
const pal = () => w.camp.buildings.filter(b => b.type === 'palisade');
// a closed ring round the hall: four runs, one line (one site), corners meet, the last run meets the first
const ringAt = (cx, cz) => { const x0 = Math.round(cx - 20), z0 = Math.round(cz - 15), x1 = Math.round(cx + 20), z1 = Math.round(cz + 15); return { x0, z0, x1, z1, path: [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }, { x: x0, z: z0 }] }; };
let spot = null;
for (let r = 50; r <= 100 && !spot; r += 10) for (let k = 0; k < 16 && !spot; k++) { const q = ringAt(hall.x + Math.cos(k * Math.PI / 8) * r, hall.z + Math.sin(k * Math.PI / 8) * r); if (War.campPathCheck(w.id, q.path).ok) spot = q; }
assert.ok(spot, 'somewhere near the camp a ring fits');
const { x0, z0, x1, z1, path } = spot;
const chk = War.campPathCheck(w.id, path);
assert.ok(chk.ok, `the ring can go down (${chk.reason})`);
const t0 = w.camp.stock.timber, r = cmd({ action: 'campLine', war: w.id, path });
assert.ok(r.ok, r.reason);
const ps = pal();
assert.equal(ps.length, chk.points.length);
assert.equal(new Set(ps.map(b => b.line)).size, 1, 'the whole ring is one site (one line)');
assert.equal(t0 - w.camp.stock.timber, ps.length * BD.palisade.cost.timber, 'paid for every piece');
// closed: every piece end meets another piece end (no loose ends)
const ends = []; for (const b of ps) { const ax = Math.abs(Math.cos(b.rot)) >= Math.abs(Math.sin(b.rot)), h = L / 2; ends.push([b.x - (ax ? h : 0), b.z - (ax ? 0 : h)], [b.x + (ax ? h : 0), b.z + (ax ? 0 : h)]); }
const loose = ends.filter(([x, z]) => ends.filter(([u, v]) => Math.hypot(u - x, v - z) < 0.2).length < 2);
if (loose.length) console.log(JSON.stringify(loose), JSON.stringify(path), JSON.stringify(chk.runs.map(r=>[r.points[0], r.points.at(-1), r.points.length])));
assert.equal(loose.length, 0, `the ring is closed: ${loose.length} loose ends`);
console.log('ok closed ring', ps.length, 'pieces');
// cancel the run: every piece still to build goes, paid back
const t1 = w.camp.stock.timber;
assert.ok(cmd({ action: 'campCancel', war: w.id, line: ps[0].line }).ok);
assert.equal(pal().length, 0, 'the run is cancelled as one'); assert.equal(w.camp.stock.timber, t1 + ps.length * BD.palisade.cost.timber, 'and paid back');
// an L: two runs, one site, the corner meets
const lp = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }];
assert.ok(cmd({ action: 'campLine', war: w.id, path: lp }).ok);
const ls = pal(); assert.equal(new Set(ls.map(b => b.line)).size, 1);
assert.ok(ls.some(b => Math.abs(b.z - z0) < 0.01) && ls.some(b => Math.abs(b.x - x1) < 0.01 || Math.abs(b.x - (x0 + Math.round((x1 - x0) / L) * L)) < 0.01), 'both legs of the L');
console.log('ok L-shaped wall', ls.length, 'pieces');
// broken pieces of a run are laid again at once, full price
for (const b of ls) { b.stage = 'built'; delete b.progress; delete b.need; }
ls[0].stage = 'ruined'; ls[3].stage = 'ruined';
const rb = War.campLineRebuildCheck(w.id, ls[0].line);
assert.ok(rb.ok && rb.count === 2, `two broken pieces (${rb.reason})`);
const t2 = w.camp.stock.timber;
assert.ok(cmd({ action: 'campLineRebuild', war: w.id, line: ls[0].line }).ok);
assert.equal(ls[0].stage, 'site'); assert.equal(ls[3].stage, 'site'); assert.equal(t2 - w.camp.stock.timber, 2 * BD.palisade.cost.timber);
console.log('ok broken pieces laid again');
// a ruin does not stand in the way of a new building, and is cleared by it
const p5 = ls[5]; p5.stage = 'ruined';
const near = { x: p5.x, z: p5.z + 0.5 };
const ck = War.campCheck(w.id, 'watchtower', near);
assert.notEqual(ck.reason, 'Erase the ruin first');
console.log('test_palisade_shapes: ok');
