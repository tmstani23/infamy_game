// Rebuilds the dev test saves from the current code, so they never go stale (frontier F0.5).
//   node game/tools/make_dev_save.mjs            -> saves/war_test_yakuza.json, war_defend_yakuza.json, rail_rob_shinobi.json, ship_test.json, gear_test.json
//   node game/tools/make_dev_save.mjs war_test_yakuza   -> only the saves named
// Load them from the start screen (Load game) or Settings. Add a save only's OK (max 5).
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { makeBots, makeSave, loadSave, heroOf } from '../src/sim/save.js';
import { makeFile, validName } from '../src/save_store.js';
import { cellToWorld, zoneStructureAt, centreCell, setUse } from '../src/sim/frontier/town_grid.js';
import { createPlacement } from '../src/sim/frontier/placement.js';
import { militaryFor } from '../src/sim/frontier/town_military.js';
import { storageCap } from '../src/sim/frontier/storage.js';
import { addCastle } from '../src/sim/frontier/castle.js';
import { waterGrid, landingFor, nearestSailable } from '../src/sim/frontier/water_nav.js';
import { circleShore } from '../src/sim/frontier/shipyard.js';
import { ITEMS, FRONTIER_GEAR, HEIRLOOMS } from '../src/sim/gear_catalog.js';

const data = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const options = { hidden: data('data/hidden_places.json'), animals: data('data/wildlife.json').animals, district: data('data/port_town.json'), catalog: data('data/art.json'), cutouts: data('art/cutouts.json'),
  interiors: data('data/interiors.json'), parts: data('data/interior_parts.json'), recipes: data('data/room_recipes.json'),
  units: data('data/units.json'), civilians: data('data/civilians.json'), bandits: data('data/bandits.json'),
  police: data('data/police.json'), settings: data('data/settings.json'), world: data('data/world.json'), worldChunks: data('data/world_chunks.json'), frontier: { ...data('data/frontier.json'), railways: data('data/railways.json'), castleBlueprint: data('data/castle_default.json'), campaignZones: data('data/campaign_zones.json') } };   // railways, castle and zones as main.js gives them
const dir = new URL('../../saves/', import.meta.url);

const SAVES = {
  // Pre-frontier test (2026-11-20, replaces dev_classic): a fresh campaign still in the capital, the hero with 8 crew,
  // 300 Renown, 3 businesses and 3000 ryo, so the founding permit can be bought at the Land Office at once. Nothing else is
  // done: the goal cards, surveyor home pick, castle, ship, settlers and first town all follow the real way.
  // (pre_frontier_yakuza, the fresh campaign before the permit, was here: dropped 2026-11-22)
  // Castle test (2026-11-19, zones build Z4, replaces dev_frontier): a fresh campaign game, the hero alone on the island
  // in front of the drawbridge of his grey block castle on the East Plains cape, to walk round it.
  // (castle_test was here: dropped 2026-11-23, ; its castleTest/castleTour build options stay for test_castle.mjs)
  // War test (2026-11-11, replaces campaign_test_yakuza): Yakuza already at war on a rival Kuroda town out on the
  // island. The hero and his crew stand at the war camp, which has only its hall and the tier-2 pack. The defender
  // Kurogane has every military building, a station and line to the capital and average stock; the player owns a
  // small Village, Hamada, with a station and line, for the camp spur (2026-11-18).
  war_test_yakuza: { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, warTest: true },
  // Defend test (2026-11-17, replaces rail_test_kuroda): your Village-tier town Tetsumichi (founded the real way,
  // the old rail test town) with a railway station, a line to the capital, average stock and a few military
  // buildings, is under attack by a bot Kuroda camp whose camp station and spur are already linked by rail (the red
  // supply line sections stand). Pots as an average war: the camp brought the tier-2 pack, Tetsumichi put 1000 ryo
  // from its coffers in its war chest. The hero and four crew stand at the station.
  war_defend_yakuza: { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 8, railTown: true, warDefend: true },
  // Railway and upgrade test (2026-11-20, back from 2026-11-07): the Kuroda hero by the station of his town Tetsumichi,
  // laid out as before but at town hall tier 1 (Camp) with a ton of stock, coffers, clan ryo and people, so both hall
  // upgrades (and the tier art of the hall and stockade) can be tried at once.
  // (rail_test_kuroda, 2026-11-20, the tier 1 rich town for the hall upgrades, was here: railTown with railTier 1 and richTown)
  // Train robbery test (2026-11-21, replaces rail_test_kuroda): the Shinobi hero and his crew beside the middle of
  // a short line (the nearest town sites, 1000 to 1200 apart) between two Kuroda Villages, Kurohama and Kuromine, in peace. Standing orders
  // both ways (timber, stone, food, goods and coffers ryo) keep its train loaded, so it can be blown and robbed. A small
  // Shinobi Village, Kagemura, a little off the line, is where the stolen chest is cashed. His horse waits beside him.
  // Ship test (2026-11-23, ships plan S0, the 5th and last dev save): the Yakuza camp on the harbour side of a Kuroda
  // Village at a harbour site, both sides with a war chest (shipTest below).
  // 2026-12-02 (the user chose, P7 swing bridges): the river version: the war is on a Kuroda Village by the river with two swing
  // bridges in its circle, a warship on the river between them (shipTest: 'river'); shipTest: true is the sea version.
  ship_test: { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, shipTest: 'river' },
  rail_rob_shinobi: { clan: 'shinobi', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, robTest: true },
  // Gear test (2026-11-25, 5th of 6): the war test (camp, rival town to fight) with one of each frontier item and
  // castle heirloom in the hero's bag, to try their effects in a fight (render/gear_fx.js heirloomArc, fangDodge, clawStrike).
  // Boss test (2026-11-27, world variety P4, 6th of 6): the hero and 6 crew 24 off the Frozen shrine, in front of the
  // pale wolf and his pack, to see a guarded place boss, his sigil and his howl. bossTest names the place.
  boss_test: { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, crewMix: { swordsman: 4, archer: 2 }, bossTest: 'frozen_shrine' },   // 4 swordsmen + 2 archers (2026-11-28; was a full crew of 20)
  gear_test: { clan: 'yakuza', difficulty: 'medium', mode: 'campaign', ticks: 400, realGame: true, cityMix: true, ryo: 3000, renown: 300, crew: 6, crewMix: { swordsman: 3, archer: 3 }, gearTest: true, findTest: 'arms_cache' },   // 2026-11-29: starts beside the Boshin arms cache, to try the finds (world variety P5); no war (2026-11-30); 3 swordsmen + 3 archers (2026-12-01)
};

// A grown tier-2 town for the railway test: founded with the real command, then roads, buildings and zones are
// placed with the build-bar commands; projects are finished at once and the zones start grown.
function railTown(game, heroId, spec = {}) {
  const S = game.state, hero = S.entities[heroId], clan = S.clans[hero.owner], W = game.frontier.world, wd = options.world;
  const [gx, gz] = game.gate.island, far = s => Math.hypot(s.x - gx, s.z - gz);
  const sites = wd.sites.filter(s => far(s) > 1400 && far(s) < 2800).sort((a, b) => far(a) - far(b));
  clan.permit = true; clan.ryo = Math.max(clan.ryo, 5000);
  let town = null;
  for (const site of sites) {
    Object.assign(hero, { place: 'world', x: site.x, z: site.z }); delete hero.aboard;
    for (const u of Object.values(S.entities)) if (u.type === 'settler' && u.owner === clan.id) game.spawn && Object.assign(u, { place: 'world', x: site.x + 1, z: site.z + 1 });
    if (!Object.values(S.entities).some(u => u.type === 'settler' && u.owner === clan.id))
      for (let i = 0; i < 6; i++) game.spawn('settler', 'laborer', site.x + 1 + i * 0.7, site.z + 1.5, { owner: clan.id, place: 'world', holdFire: true, order: { kind: 'follow', target: hero.id } });
    game.areas.update(Object.values(S.entities));
    const ck = game.frontier.founding.check(hero);
    if (!ck.ok) continue;
    game.step([{ id: hero.id, type: 'frontier', action: 'found', name: 'Tetsumichi', ...ck.point }]);
    town = Object.values(S.frontier.settlements).find(t => t.owner === clan.id && t.founded);
    if (town) break;
  }
  if (!town) throw new Error('railTown: could not found a town');
  game.step([]);
  town.tier = spec.railTier ?? 2;
  const g = town.grid, n = g.n, cell = (r, c) => r * n + c;
  let hall = 0, best = Infinity;
  for (let i = 0; i < n * n; i++) { const [x, z] = cellToWorld(town, i), d = Math.hypot(x - town.x, z - town.z); if (d < best) { best = d; hall = i; } }
  const hr = Math.floor(hall / n), hc = hall % n;
  const rich = () => Object.assign(town.stock, { food: 3000, timber: 3000, stone: 3000, goods: 3000, ryo: 500 });
  const cmd = c => { rich(); game.step([{ id: hero.id, type: 'frontier', town: town.id, ...c }]); };
  // roads: a cross through the hall and two side streets
  for (let d = -9; d <= 9; d++) for (const [r, c] of [[hr, hc + d], [hr + d, hc], [hr - 5, hc + d], [hr + 5, hc + d]]) if (r >= 0 && c >= 0 && r < n && c < n) cmd({ action: 'place', kind: 'road', cells: [cell(r, c)] });
  const byDist = Array.from({ length: n * n }, (_, i) => i).sort((a, b) => Math.hypot(a / n - hr, a % n - hc) - Math.hypot(b / n - hr, b % n - hc) || a - b)
    .filter(i => Math.hypot(Math.floor(i / n) - hr, i % n - hc) >= 2);
  // the lumber camp and quarry go beside the nearest trees and rocks (they are drop-offs, so the workers' trips stay short)
  const WK = game.frontier.modules.find(m => m.name === 'workers').workers, spotKinds = game.frontier.data.workers.resources;
  const nearestSpot = res => [...WK.index.byId.values()].filter(p => spotKinds[p.kind] === res).sort((a, b) => Math.hypot(a.x - town.x, a.z - town.z) - Math.hypot(b.x - town.x, b.z - town.z))[0];
  const besideSpot = res => { const p = nearestSpot(res); if (!p) return byDist;
    const d = i => { const [x, z] = cellToWorld(town, i); return Math.hypot(x - p.x, z - p.z); };
    return Array.from({ length: n * n }, (_, i) => i).filter(i => d(i) > 14).sort((a, b) => d(a) - d(b)).slice(0, 400); };
  const at = { lumber_camp: besideSpot('timber'), quarry: besideSpot('stone') };
  for (const kind of ['station', 'storehouse', 'storehouse', 'market', 'stable', 'infirmary', 'lumber_camp', 'quarry']) {
    let tries = 0;   // a lower hall tier allows fewer buildings: give up on a kind after 60 refused spots (each try is a game step)
    for (const i of at[kind] || byDist) {
      if (g.use[i] !== '.' || g.zone[i] !== '.') continue;
      const before = (town.projects || []).length;
      cmd({ action: 'place', kind, cells: [i] });
      if ((town.projects || []).length > before || ++tries >= 60) break;
    }
  }
  for (const p of [...(town.projects || [])]) {
    town.buildings.push({ id: W.newId('b'), type: p.type, cell: p.cell, ...(p.cells ? { cells: p.cells } : {}), stage: 'built', workers: 0, paidCost: { ...p.cost } });
    town.projects.splice(town.projects.indexOf(p), 1);
  }
  W.recount(town.id);
  // zones, nearest the hall first: housing grown to houses, workshops and fields grown
  const want = { housing: [30, '2'], work: [10, '1'], farm: [20, '1'] };
  for (const [kind, [count, stage]] of Object.entries(want)) {
    let got = 0, misses = 0;
    for (const i of byDist) {
      if (got >= count || misses >= 60) break;   // the tier's cell cap or build ring is reached
      if (g.use[i] !== '.' || g.zone[i] !== '.') continue;
      cmd({ action: 'zone', kind, cells: [i] });
      if (g.zone[i] !== '.') { g.stage = g.stage.slice(0, i) + stage + g.stage.slice(i + 1); got++; misses = 0; } else misses++;
    }
  }
  town.pop = 45; town.autoBuild = true; town.focusSet = true;   // the governor has his orders (goal step)
  town.workerTraining = [...(town.workerTraining || []), ...Array.from({ length: 10 }, () => ({ id: W.newId('w'), readyAt: S.tick }))];
  (clan.milestones ||= {}).metGovernor = true;
  // stock about half full: well short of the storage caps, so no "store full" alerts and the workers have work
  const half = () => { for (const r of ['food', 'timber', 'stone', 'goods']) town.stock[r] = Math.round(Math.min(2000, storageCap(town, game.frontier.data, r) * 0.5)); town.stock.ryo = 500; };
  for (let t = 0; t < 60; t++) { rich(); game.step([]); }
  half();
  WK.assignIdle(town);
  for (let t = 0; t < 40; t++) game.step([]);
  // the hero stands by the station with four crew following
  const st = town.buildings.find(b => b.type === 'station'), [sx, sz] = game.frontier.stable.centre(town, st);
  // on open ground just outside the station's footprint (2026-11-07: he spawned inside the station), within its reach
  const open = Array.from({ length: g.n * g.n }, (_, i) => i).filter(i => !['B', 'w'].includes(g.use[i]) && g.ground?.[i] !== 'x' && !(st.cells || [st.cell]).includes(i) && !zoneStructureAt(town, i, game.frontier.data))
    .map(i => { const [x, z] = cellToWorld(town, i); return { i, x, z, d: Math.hypot(x - sx, z - sz) }; }).filter(c => c.d <= 18).sort((p, q) => p.d - q.d);
  if (!open.length) throw new Error('railTown: no open ground beside the station');
  Object.assign(hero, { place: 'world', x: open[0].x, z: open[0].z, anim: 'idle' });
  const crew = Object.values(S.entities).filter(u => u.owner === clan.id && ['thug', 'kuroda_rifleman', 'kuroda_enforcer', 'ninja'].includes(u.type) && !u.dead && game.settings.units.types[u.type] && !u.worker && !u.railGang).slice(0, 4);
  crew.forEach((u, k) => { const c = open[Math.min(k + 1, open.length - 1)]; Object.assign(u, { place: 'world', x: c.x + (k % 2 ? 1 : -1), z: c.z + 1, order: { kind: 'follow', target: hero.id } }); });
  game.areas.update(Object.values(S.entities));
  // richTown: plenty for both hall upgrades (stock above the storage cap stays, it only cannot grow)
  if (spec.richTown) { for (const r of ['food', 'timber', 'stone', 'goods']) town.stock[r] = 6000; town.stock.ryo = 5000; town.pop = Math.max(town.pop, 70); clan.ryo = Math.max(clan.ryo, spec.ryo || 0); }
  return town;
}

// Places a town building on the cell nearest `toward` (or the hall) that passes the real placement check, built at once.
function placeBuilt(game, t, kind, toward = null, worldData = null) {
  const F = options.frontier, S = game.state, P = createPlacement({ data: F, state: S, construction: {}, worldData }), n = t.grid.n, put = (s, i, ch) => s.slice(0, i) + ch + s.slice(i + 1);
  const px = toward ? toward.x : t.x, pz = toward ? toward.z : t.z;
  const order = [...Array(n * n).keys()].map(i => { const [x, z] = cellToWorld(t, i); return { i, d: Math.hypot(x - px, z - pz), h: Math.hypot(x - t.x, z - t.z) }; })
    .filter(c => c.h > 22).sort((a, b) => a.d - b.d || a.i - b.i);
  for (const { i } of order) {
    const r = P.check(t, { kind, cells: [i] });
    if (!r.ok) { if (/^(Needs|A town has|Your clan|town hall tier)/.test(r.reason)) return false; continue; }
    for (const c of r.cells) { t.grid.ground = put(t.grid.ground, c, 'c'); setUse(t, c, 'B'); t.grid.by = put(t.grid.by, c, 'g'); }
    t.buildings.push({ id: game.frontier.world.newId('b'), type: kind, cell: r.cells[0], cells: r.cells, ...(r.rot !== undefined ? { rot: r.rot } : {}), stage: 'built', workers: 0, paidCost: { ...((F.buildings[kind] || {}).cost || {}) } });
    game.frontier.world.recount?.(t.id);
    return true;
  }
  return false;
}
// Lays a done rail line from a town (or a camp node) the real way (ordered by the command), then finishes it at once.
function layLine(game, hero, from, to, payStock = null) {
  const S = game.state, links = () => Object.values(S.frontier.rail?.links || {});
  if (!from.startsWith('camp:')) { const s = S.frontier.settlements[from], keep = { ...s.stock }; Object.assign(s.stock, { timber: 9000, stone: 9000, goods: 9000 });
    game.step([{ id: hero.id, type: 'frontier', action: 'rail', mode: 'link', town: from, to }]); Object.assign(s.stock, keep); }
  else for (let i = 0; i < 40 && !links().some(l => l.from === from); i++) game.step([]);   // a camp orders its own spur (rail.js campSpurs)
  const l = links().find(x => x.owner === hero.owner && x.from === from && x.to === to && !x.done);
  if (!l) throw new Error(`layLine: no line ${from} to ${to}: ${S.clans[hero.owner]?.notice?.text || ''}`);
  if (payStock) { const per = options.frontier.railways.link.campCostPer100 || {}; l.spent = {}; for (const [r, n] of Object.entries(per)) { const k = Math.ceil(n * l.length / 100); l.spent[r] = k; payStock[r] = Math.max(0, (payStock[r] || 0) - k); } }
  l.paid = l.length; l.built = l.length - 0.01;
  for (let i = 0; i < 200 && !l.done; i++) game.step([]);
  if (!l.done) throw new Error(`layLine: ${from} to ${to} did not finish`);
  return l;
}
// The defend test: a bot Kuroda town with a station and line, its hero plants the banner by Tetsumichi with the
// tier-2 war pack; its camp gets a barracks and a camp station built with the real command, the spur laid and paid.
function warDefend(game, heroId) {
  const S = game.state, hero = S.entities[heroId], F = options.frontier, W = F.war, wd = options.world, war = game.frontier.war;
  const town = Object.values(S.frontier.settlements).find(t => t.owner === hero.owner && t.founded);
  // average town stock (as tools/soak_war.mjs SIZES.average) and a line to the capital
  const cap = r => storageCap(town, game.frontier.data, r);
  Object.assign(town.stock, { food: Math.min(3000, cap('food')), timber: Math.min(1500, cap('timber')), stone: Math.min(800, cap('stone')), goods: Math.min(300, cap('goods')), ryo: 2500 });
  layLine(game, hero, town.id, 'capital');
  for (const kind of ['barracks', 'rifle_range', 'watchtower', 'watchtower', 'supply_tents']) if (!placeBuilt(game, town, kind)) throw new Error('war_defend_yakuza: no room for a ' + kind);
  // the Kuroda attacker: a Village-tier town 1300 to 2000 off, with a railway station and a line to the capital
  const rival = Object.keys(S.clans).find(id => id !== hero.owner && S.clans[id].faction === 'kuroda') || Object.keys(S.clans).find(id => id !== hero.owner);
  const rh = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === rival);
  const gap = s => Math.min(...Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x) && t !== town).map(t => Math.hypot(t.x - s.x, t.z - s.z)), Infinity);
  const [gx, gz] = game.gate.island;
  const site = wd.sites.map(s => ({ s, d: Math.hypot(s.x - town.x, s.z - town.z) })).filter(o => o.d >= 1300 && o.d <= 2000 && gap(o.s) >= 900 && Math.hypot(o.s.x - gx, o.s.z - gz) > 900).sort((a, b) => a.d - b.d)[0]?.s;
  if (!site) throw new Error('war_defend_yakuza: no site for the Kuroda town');
  const rt = game.frontier.world.addTown({ id: 'war_defend_town', name: 'Kurosaki', region: null, owner: rival, x: site.x, z: site.z, site: site.id ?? null,
    traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 25, stock: { food: 2000, timber: 1500, stone: 900, goods: 300, ryo: 3000 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
  game.step([]);
  rt.tier = 2; rt.founded = (S.tick ?? 0) - 12000 * 4;
  if (!placeBuilt(game, rt, 'station', town)) throw new Error('war_defend_yakuza: no room for the Kurosaki station');
  layLine(game, rh, rt.id, 'capital');
  // the banner by Tetsumichi, on its Kurosaki side, with the pack a bot takes to a tier-2 town
  const pack = W.general.attack.packByTier?.[Math.min(2, Math.max(1, town.tier || 1)) - 1] || W.general.attack.pack;
  S.clans[rival].warPack = { ...pack };
  const [inner, outer] = war.band(town), mid = (inner + outer) / 2, base = Math.atan2(rt.z - town.z, rt.x - town.x);
  let rec = null;
  for (let a = 0; a < 24 && !rec; a++) {
    const ang = base + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI / 12, x = Math.round(town.x + Math.cos(ang) * mid), z = Math.round(town.z + Math.sin(ang) * mid);
    Object.assign(rh, { place: 'world', area: 'world', x: x + 3, z }); delete rh.aboard;
    if (!war.check(rh, town.id, { x, z }).ok) continue;
    game.step([{ id: rh.id, type: 'frontier', action: 'plantBanner', town: town.id, x, z }]);
    rec = war.warOn(town.id);
  }
  if (!rec) throw new Error('war_defend_yakuza: could not start the war');
  delete S.clans[rival].warPack;
  // the camp: a barracks and the camp station, paid from the pack and built at once; then the spur, paid from the camp stores
  const hall = rec.camp.buildings.find(b => b.type === 'camp_hall');
  const place = kind => {
    for (const d of [40, 60, 80, 100]) for (let a = 0; a < 24; a++) {
      const r = war.campCheck(rec.id, kind, { x: hall.x + Math.cos(a * Math.PI / 12) * d, z: hall.z + Math.sin(a * Math.PI / 12) * d });
      if (!r.ok) continue;
      game.step([{ id: rh.id, type: 'frontier', action: 'campPlace', war: rec.id, kind, ...r.point }]);
      const b = rec.camp.buildings.at(-1);
      if (b.type === kind && b.stage === 'site') { b.stage = 'built'; delete b.progress; delete b.need; return b; }
    }
    throw new Error(`war_defend_yakuza: no room for a camp ${kind} (${JSON.stringify(rec.camp.stock)}, chest ${rec.camp.chest})`);
  };
  // 2026-11-18: the camp starts from nothing (hall and the tier-2 pack only); the bot builds its own camp station and
  // spur to Kurosaki (was: barracks, camp station and a linked spur, 2026-11-17)
  void place;
  // 2026-12-01 (palisades): a Siege camp three quarters through its list (all but its camp station, which the bot
  // still lays with its spur), so its general puts up the palisade ring round it soon after loading
  S.clans[rival].warStrategy = 'siege';
  { const own = W.general.strategies.siege.attack.build, list = war.campBuildList(rec.id), BD = W.buildings || {};
    hall.tier = 2;   // the camp hall upgrade (supply tents, foundry and the like need it)
    rec.camp.chest = (rec.camp.chest || 0) + 20000; rec.camp.stock.timber = (rec.camp.stock.timber || 0) + 20000; rec.camp.stock.stone = (rec.camp.stock.stone || 0) + 20000;
    let built = 0; const want = Math.ceil(own.filter(t => list.some(x => x.type === t)).length * (W.general.strategies.siege.attack.palisade?.at ?? 0.75));
    for (const t of own) { if (built >= want) break; if (t === 'camp_station' || !list.some(x => x.type === t) || BD[t]?.line) continue; place(t); built++; }
    rec.camp.chest = 2400; rec.camp.stock.timber = 1200; rec.camp.stock.stone = 600; }
  // Tetsumichi puts 1000 ryo from its coffers in its war chest
  rec.defense = { ...(rec.defense || {}), chest: (rec.defense?.chest || 0) + 1000, put: (rec.defense?.put || 0) + 1000 };
  town.stock.ryo = Math.max(0, (town.stock.ryo || 0) - 1000);
  game.areas.update(Object.values(S.entities));
  return rec;
}

// The war test: a rival town on open ground far from the capital, the real banner planted next to it (the hero's
// war pack), then the camp buildings placed with the real command and finished at once.
function warTest(game, heroId) {
  const S = game.state, hero = S.entities[heroId], W = options.frontier.war, wd = options.world, war = game.frontier.war;
  const rival = Object.keys(S.clans).find(id => id !== hero.owner && S.clans[id].faction === 'kuroda') || Object.keys(S.clans).find(id => id !== hero.owner);
  const [gx, gz] = game.gate.island, far = s => Math.hypot(s.x - gx, s.z - gz);
  const sites = wd.sites.filter(s => far(s) > 1400 && far(s) < 2800).sort((a, b) => far(a) - far(b));
  let rec = null;
  for (const site of sites) {
    if (Object.values(S.frontier.settlements).some(t => Math.hypot(t.x - site.x, t.z - site.z) < 1600)) continue;
    const town = game.frontier.world.addTown({ id: 'war_test_town', name: 'Kurogane', region: null, owner: rival, x: site.x, z: site.z, site: site.id ?? null,
      traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 8, stock: { food: 300, timber: 300, stone: 300, goods: 200, ryo: 600 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
    game.step([]);   // the hub gives the town its grid
    const [inner, outer] = war.band(town), mid = (inner + outer) / 2;
    // 2026-11-18: a standard tier-2 pack (what a bot takes to a Village), replacing the 7c sandbox camp
    S.clans[hero.owner].warPack = { ...(W.general.attack.packByTier?.[1] || W.general.attack.pack) };
    for (let a = 0; a < 16 && !rec; a++) {
      const x = Math.round(town.x + Math.cos(a * Math.PI / 8) * mid), z = Math.round(town.z + Math.sin(a * Math.PI / 8) * mid);
      Object.assign(hero, { place: 'world', area: 'world', x: x + 3, z }); delete hero.aboard;
      if (!war.check(hero, town.id, { x, z }).ok) continue;
      game.step([{ id: hero.id, type: 'frontier', action: 'plantBanner', town: town.id, x, z }]);
      rec = war.warOn(town.id);
    }
    if (rec) break;
    delete S.frontier.settlements.war_test_town;
  }
  if (!rec) throw new Error('war_test_yakuza: could not start the war');
  // war 8a: a second small Kuroda town far off (Kuroiwa). A clan's last town can only be sacked, so with one more
  // the outcome picker at Kurogane offers Capture and Burn too.
  { const gap = s => Math.min(...Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x)).map(t => Math.hypot(t.x - s.x, t.z - s.z)));
    const other = wd.sites.filter(s => far(s) > 900 && gap(s) >= 700).sort((a, b) => gap(b) - gap(a))[0];
    if (!other) throw new Error('war_test_yakuza: no site for the second rival town');
    game.frontier.world.addTown({ id: 'war_test_town2', name: 'Kuroiwa', region: null, owner: rival, x: other.x, z: other.z, site: other.id ?? null,
      traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 25, stock: { food: 300, timber: 200, stone: 200, goods: 100, ryo: 300 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
    // 2026-11-18: Kuroiwa is a Village with a station, a line to the capital and average stock (mirrors Hamada),
    // so Kuroda can send its coffers to Kurogane by train
    game.step([]);
    const k2 = S.frontier.settlements.war_test_town2, rh2 = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === rival), cap2 = r => storageCap(k2, game.frontier.data, r);
    k2.tier = 2; k2.founded = (S.tick ?? 0) - 12000 * 4;
    if (!placeBuilt(game, k2, 'station')) throw new Error('war_test_yakuza: no room for the Kuroiwa station');
    for (const kind of ['storehouse', 'storehouse']) placeBuilt(game, k2, kind);
    layLine(game, rh2, k2.id, 'capital');
    Object.assign(k2.stock, { food: Math.min(3000, cap2('food')), timber: Math.min(1500, cap2('timber')), stone: Math.min(800, cap2('stone')), goods: Math.min(300, cap2('goods')), ryo: 2500 }); }
  // Kurogane gets grown houses and workshops, so the defender's archers have somewhere to garrison (7c-3b)
  { const G = S.frontier.settlements.war_test_town.grid, n = G.n, C = centreCell(n), put = (s, i, ch) => s.slice(0, i) + ch + s.slice(i + 1);
    const want = [['h', 2], ['h', 2], ['h', 3], ['h', 2], ['k', 1], ['k', 1]]; let k = 0;
    for (let r = 3; r <= 7 && k < want.length; r += 2) for (let a = 0; a < 8 && k < want.length; a++) {
      const dx = Math.round(Math.cos(a * Math.PI / 4) * r), dz = Math.round(Math.sin(a * Math.PI / 4) * r), i = C + dz * n + dx;
      if (G.ground[i] === 'x' || G.use[i] !== '.' || G.zone[i] !== '.') continue;
      G.ground = put(G.ground, i, 'c'); G.zone = put(G.zone, i, want[k][0]); G.stage = put(G.stage, i, String(want[k][1])); G.by = put(G.by, i, 'g'); k++;
    }
    if (k < want.length) throw new Error('war_test_yakuza: no room for Kurogane houses'); }
  // war 8b (2026-11-15): Kurogane gets everything a defending town can have at this point: tier 2 (Village), the
  // town hall war upgrade, a stockade and a stable, and every military building its clan may build up to the war
  // limits, all built; and 1500 ryo in the defender's war chest. (The Kuroda bot trains with them from 8d.)
  { const t = S.frontier.settlements.war_test_town, F = options.frontier, P = createPlacement({ data: F, state: S, construction: {} });
    t.tier = 2; t.warHall = true; t.pop = Math.max(t.pop || 0, 20);
    const C = centreCell(t.grid.n), n = t.grid.n, order = [...Array(n * n).keys()].sort((a, b) => Math.hypot(a % n - C % n, Math.floor(a / n) - Math.floor(C / n)) - Math.hypot(b % n - C % n, Math.floor(b / n) - Math.floor(C / n)) || a - b);
    const put = (s, i, ch) => s.slice(0, i) + ch + s.slice(i + 1);
    const build = kind => {
      for (const i of order) {
        const r = P.check(t, { kind, cells: [i] });
        if (!r.ok) { if (/^(Needs|A town has|Your clan|town hall tier)/.test(r.reason)) return false; continue; }
        for (const c of r.cells) { t.grid.ground = put(t.grid.ground, c, 'c'); setUse(t, c, 'B'); t.grid.by = put(t.grid.by, c, 'g'); }
        t.buildings.push({ id: game.frontier.world.newId('b'), type: kind, cell: r.cells[0], cells: r.cells, stage: 'built', workers: 0, paidCost: { ...(F.buildings[kind].cost || {}) } });
        return true;
      }
      return false;
    };
    const wanted = ['stockade', 'stable', ...['barracks', 'rifle_range', 'clan_hall', 'kennel', 'hidden_dojo', 'foundry', 'armory', 'field_clinic', 'supply_tents', 'watchtower'].filter(k => militaryFor(t, F, S).includes(k))];
    for (const kind of wanted) { const max = F.war.buildings[kind]?.max ?? 1; let k = 0; while (k < max && build(kind)) k++; if (!k) throw new Error(`war_test_yakuza: no room for a ${kind} in Kurogane`); }
    game.frontier.world.recount?.(t.id);
    rec.defense = { chest: 1500, put: 1500 }; }
  // 2026-11-18: a fair defender. Kurogane gets a railway station and a line to the capital (so the Kuroda treasury
  // can reach its war chest by train) and average stock as tools/soak_war.mjs SIZES.average.
  { const t = S.frontier.settlements.war_test_town, rh = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === rival), cap = r => storageCap(t, game.frontier.data, r);
    if (!placeBuilt(game, t, 'station')) throw new Error('war_test_yakuza: no room for the Kurogane station');
    layLine(game, rh, t.id, 'capital');
    Object.assign(t.stock, { food: Math.min(3000, cap('food')), timber: Math.min(1500, cap('timber')), stone: Math.min(800, cap('stone')), goods: Math.min(300, cap('goods')), ryo: 2500 }); }
  // 2026-11-18: the player's own small Village (Hamada) with a station and a line to the capital, on the camp's side
  // and outside the war circle, so the camp station can lay its spur to it (a camp never links to the capital, 8e-4).
  { const kt = S.frontier.settlements.war_test_town, R0 = W.circleRadius ?? 900;
    const gap = s => Math.min(...Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x)).map(t => Math.hypot(t.x - s.x, t.z - s.z)), Infinity);
    const site = wd.sites.map(s => ({ s, d: Math.hypot(s.x - rec.x, s.z - rec.z) })).filter(o => o.d >= 700 && gap(o.s) >= 900 && Math.hypot(o.s.x - kt.x, o.s.z - kt.z) > R0 + 300)
      .sort((a, b) => a.d - b.d)[0]?.s;
    if (!site) throw new Error('war_test_yakuza: no site for the player town');
    const t = game.frontier.world.addTown({ id: 'war_test_home', name: 'Hamada', region: null, owner: hero.owner, x: site.x, z: site.z, site: site.id ?? null,
      traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 25, stock: { food: 300, timber: 300, stone: 300, goods: 100, ryo: 300 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
    game.step([]);
    t.tier = 2; t.founded = (S.tick ?? 0) - 12000 * 4;
    if (!placeBuilt(game, t, 'station', rec)) throw new Error('war_test_yakuza: no room for the Hamada station');
    for (const kind of ['storehouse', 'storehouse']) placeBuilt(game, t, kind);
    layLine(game, hero, t.id, 'capital');
    const cap = r => storageCap(t, game.frontier.data, r);
    Object.assign(t.stock, { food: Math.min(3000, cap('food')), timber: Math.min(1500, cap('timber')), stone: Math.min(800, cap('stone')), goods: Math.min(300, cap('goods')), ryo: 2500 }); }
  delete S.clans[hero.owner].warPack;
  const hall = rec.camp.buildings.find(b => b.type === 'camp_hall');
  // the camp starts with only the camp hall (tier 1) and the tier-2 pack (2026-11-18; was the 7c sandbox of 2026-11-12)
  const place = kind => {
    for (const d of [40, 60, 80, 100, 120]) for (let a = 0; a < 24; a++) {
      const r = war.campCheck(rec.id, kind, { x: hall.x + Math.cos(a * Math.PI / 12) * d, z: hall.z + Math.sin(a * Math.PI / 12) * d });
      if (!r.ok) continue;
      game.step([{ id: hero.id, type: 'frontier', action: 'campPlace', war: rec.id, kind, ...r.point }]);
      const b = rec.camp.buildings.at(-1);
      if (b.type === kind && b.stage === 'site') { b.stage = 'built'; b.progress = b.need; return; }
    }
    throw new Error('war_test_yakuza: no room for ' + kind);
  };
  for (const kind of []) place(kind);   // buildings to start with, built at once (none: builds the camp himself)
  for (const w of rec.camp.workers) delete w.project;
  // the hero and his crew by the camp hall
  Object.assign(hero, { x: hall.x + 6, z: hall.z + 4 });
  let k = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && u.order?.kind === 'follow' && u.order.target === hero.id) {
    Object.assign(u, { place: 'world', area: 'world', x: hall.x + 8 + (k % 4) * 1.2, z: hall.z + 6 + Math.floor(k / 4) * 1.2 }); delete u.aboard; k++;
  }
  // 2026-11-14: the hero's horse (Black Beauty, H) and one for each of his crew (Mount up, Shift+H) wait by the hall
  { const n = 1 + k; for (let i = 0; i < n; i++) (S.frontier.bornHorses ||= []).push({ owner: hero.owner, kind: i ? 'calico' : 'black_beauty', x: hall.x + 4 + i * 2.6, z: hall.z + 11, stable: 'capital', town: 'capital' }); }
  game.areas.update(Object.values(S.entities));
  for (let i = 0; i < 20; i++) game.step([]);
}

// The train robbery test: two Kuroda Villages a short line apart with stations, the line laid the real way and
// standing orders on it both ways; a small Shinobi Village off the line; the hero, crew and horse beside the line.
// the hero and his crew on open ground about 12 from a find (data/hidden_places.json, sim/finds.js), the cache already on his maps
// open island ground near (x, z) with room round it: no tree, rock or wall box within `room` (else the nearest such spot on a ring, else near)
function clearSpot(game, x, z, near, room = 1.2) {
  const nav = game.areas.nav, open = q => q && !game.areas.blockersNear(q[0] - room, q[1] - room, q[0] + room, q[1] + room).some(b => q[0] + room > b.minX && q[0] - room < b.maxX && q[1] + room > b.minZ && q[1] - room < b.maxZ);
  for (let r = 0; r <= 6; r += 0.75) for (let i = 0; i < (r ? 12 : 1); i++) { const a = i / 12 * Math.PI * 2, q = nav.nearestFree(x + Math.cos(a) * r, z + Math.sin(a) * r); if (open(q)) return q; }
  return nav.nearestFree(x, z) || near;
}
function findTest(game, heroId, placeId, want = 6) {
  const S = game.state, hero = S.entities[heroId], p = data('data/hidden_places.json').places.find(q => q.id === placeId && q.find), nav = game.areas?.nav;
  if (!p || !nav) throw new Error('find test: no find ' + placeId);
  Object.assign(hero, { place: 'world', area: 'world', x: p.x + 12, z: p.z }); delete hero.aboard; delete hero.order; game.areas.update(Object.values(S.entities)); game.step([]);
  const f = nav.nearestFree(p.x + 12, p.z) && clearSpot(game, p.x + 12, p.z, null, 1.6); if (!f) throw new Error('find test: no open ground by ' + placeId);
  Object.assign(hero, { x: f[0], z: f[1], anim: 'idle' });
  let k = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && ['thug', 'ninja', 'swordsman', 'archer'].includes(u.type) && !u.dead && !u.warTroop && k < want) {
    const g = clearSpot(game, f[0] + (k % 3 - 1) * 2.2, f[1] + 2.5 + Math.floor(k / 3) * 2.2, f);   // spread out, clear of trees (2026-12-01: one stood in a tree)
    Object.assign(u, { place: 'world', area: 'world', x: g[0], z: g[1], order: { kind: 'follow', target: hero.id } }); delete u.aboard; delete u.room;
    if (u.deployment) { delete u.deployment.transfer; delete u.deployment.automatic; u.deployment.group = 'hero'; } k++;
  }
  game.areas.update(Object.values(S.entities));
  for (let i = 0; i < 20; i++) game.step([]);
  // and spread out again after those steps (following pulled them into a knot on the hero)
  let j = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && u.order?.kind === 'follow' && u.order.target === hero.id && u.place === 'world' && u.type !== 'hero') {
    const g = clearSpot(game, hero.x + (j % 3 - 1) * 2.2, hero.z + 2.5 + Math.floor(j / 3) * 2.2, [hero.x, hero.z]); j++;
    Object.assign(u, { x: g[0], z: g[1], anim: 'idle' }); delete u.path; delete u.swing;
  }
  game.areas.update(Object.values(S.entities));
  if (!game.hidden.viewFor(hero.owner).some(v => v.id === placeId && v.state === 'found')) throw new Error('find test: ' + placeId + ' is not on the maps');
  if (game.finds.viewFor(hero.owner, placeId).claimed) throw new Error('find test: already searched');
  console.log(`find test: hero ${Math.round(Math.hypot(hero.x - p.x, hero.z - p.z))} from ${p.name}, ${k} crew with him`);
}
// the hero and crew on open ground about 24 from a guarded place (data/hidden_places.json), just outside the guards' reach
function bossTest(game, heroId, placeId, want = 6) {
  const S = game.state, hero = S.entities[heroId], p = data('data/hidden_places.json').places.find(q => q.id === placeId), nav = game.areas?.nav;
  if (!p || !nav) throw new Error('boss_test: no place ' + placeId);
  Object.assign(hero, { place: 'world', area: 'world', x: p.x + 24, z: p.z }); delete hero.aboard; game.areas.update(Object.values(S.entities)); game.step([]);   // wake the chunk so its ground is known
  let spot = null;
  for (let i = 0; i < 16 && !spot; i++) { const a = i / 16 * Math.PI * 2, x = p.x + Math.cos(a) * 24, z = p.z + Math.sin(a) * 24, f = nav.nearestFree(x, z); if (f && Math.hypot(f[0] - x, f[1] - z) < 2) spot = { x: f[0], z: f[1] }; }
  if (!spot) throw new Error('boss_test: no open ground by ' + placeId);
  Object.assign(hero, { place: 'world', area: 'world', ...spot, anim: 'idle' }); delete hero.aboard; delete hero.order;
  let k = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && ['thug', 'ninja', 'swordsman', 'archer'].includes(u.type) && !u.dead && k < want) {   // his crew (readyClans), wherever they wandered off to
    const f = nav.nearestFree(spot.x + (k % 5 - 2) * 1.4, spot.z + 1.5 + Math.floor(k / 5) * 1.4) || [spot.x, spot.z];
    Object.assign(u, { place: 'world', area: 'world', x: f[0], z: f[1], order: { kind: 'follow', target: hero.id } }); delete u.aboard; delete u.room;
    // the hero stepping onto the island first sent his city crew home to HQ (deployment: boss out on the island); they are with him now
    if (u.deployment) { delete u.deployment.transfer; delete u.deployment.automatic; u.deployment.group = 'hero'; } k++;
  }
  game.areas.update(Object.values(S.entities));
  for (let i = 0; i < 20; i++) game.step([]);
  const near = Object.values(S.entities).filter(e => !e.dead && e.place === 'world' && Math.hypot(e.x - p.x, e.z - p.z) < 30 && (e.boss || e.guarded));
  if (!near.some(e => e.boss)) throw new Error('boss_test: the boss of ' + placeId + ' is not out');
  if (near.some(e => !(e.maxHp > 0))) throw new Error('boss_test: a guard has no health');
  if (k < want) throw new Error('boss_test: only ' + k + ' crew with the hero');
  const gone = Object.values(S.entities).filter(u => u.owner === hero.owner && u.order?.target === hero.id && (u.deployment?.transfer || u.place !== 'world'));
  if (gone.length) throw new Error('boss_test: ' + gone.length + ' crew are leaving the hero');
  console.log(`boss_test: ${near.find(e => e.boss).boss.title} and ${near.length - 1} guards out, hero ${Math.round(Math.hypot(hero.x - p.x, hero.z - p.z))} from the place`);
}

function robTest(game, heroId) {
  const S = game.state, hero = S.entities[heroId], wd = options.world, W = game.frontier.world;
  const rival = Object.keys(S.clans).find(id => id !== hero.owner && S.clans[id].faction === 'kuroda');
  if (!rival) throw new Error('rail_rob_shinobi: no Kuroda clan');
  const rh = Object.values(S.entities).find(e => e.type === 'hero' && e.owner === rival);
  const [gx, gz] = game.gate.island, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const towns = Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x));
  const clear = (s, r) => towns.every(t => dist(t, s) >= r) && Math.hypot(s.x - gx, s.z - gz) > 900;
  const free = wd.sites.filter(s => clear(s, 900));
  let best = null;
  for (const a of free) for (const b of free) {
    const d = dist(a, b);
    if (a === b || d > 1200) continue;   // island sites stand 1000+ apart, so the nearest pairs
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const c = wd.sites.filter(s => s !== a && s !== b && clear(s, 700) && dist(s, a) >= 900 && dist(s, b) >= 900).sort((p, q) => dist(p, mid) - dist(q, mid))[0];
    if (!c) continue;
    const score = d + dist(c, mid);
    if (!best || score < best.score) best = { a, b, c, score };
  }
  if (!best) throw new Error('rail_rob_shinobi: no sites for the two Kuroda towns and the player town');
  const make = (id, name, owner, site, stock) => {
    W.addTown({ id, name, region: null, owner, x: site.x, z: site.z, site: site.id ?? null, traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 25, stock, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
    game.step([]);   // the hub gives the town its grid
    const t = S.frontier.settlements[id];
    t.tier = 2; t.founded = (S.tick ?? 0) - 12000;   // a day old: bots war only from towns 3+ days old
    return t;
  };
  const A = make('rob_test_a', 'Kurohama', rival, best.a, { food: 300, timber: 2500, stone: 2500, goods: 100, ryo: 12000 });
  const B = make('rob_test_b', 'Kuromine', rival, best.b, { food: 2500, timber: 300, stone: 300, goods: 600, ryo: 3000 });
  for (const [t, o] of [[A, B], [B, A]]) {
    if (!placeBuilt(game, t, 'station', o)) throw new Error('rail_rob_shinobi: no room for the station in ' + t.name);
    for (const kind of ['storehouse', 'storehouse']) placeBuilt(game, t, kind);
  }
  const line = layLine(game, rh, A.id, B.id);
  // standing orders both ways (the queue cap allows about three trainloads into each town), and coffers ryo A to B
  const order = (to, from, resource, amount) => game.step([{ id: rh.id, type: 'frontier', action: 'ship', mode: 'order', town: to.id, resource, amount, pin: from.id }]);
  order(B, A, 'timber', 360); order(B, A, 'stone', 360); order(A, B, 'food', 480); order(A, B, 'goods', 240);
  game.step([{ id: rh.id, type: 'frontier', action: 'ship', mode: 'ryo', from: A.id, to: B.id, into: 'coffers', amount: 8000 }]);
  const open = Object.values(S.frontier.shipping?.orders || {}).filter(o => o.state === 'open' && o.owner === rival);
  if (open.length < 3) throw new Error('rail_rob_shinobi: orders refused: ' + (S.clans[rival].notice?.text || ''));
  // the player's small Village to cash the chest in
  const K = make('rob_test_home', 'Kagemura', hero.owner, best.c, { food: 600, timber: 400, stone: 300, goods: 100, ryo: 500 });
  for (const kind of ['storehouse']) placeBuilt(game, K, kind);
  // the hero and crew 8 off the middle of the line, on the Kagemura side, the horse beside him
  const pts = line.points, run = pts.map((p, i) => i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0).map((d, i, a) => (a[i] = d + (i ? a[i - 1] : 0)));
  const i0 = Math.min(pts.length - 2, Math.max(0, run.findIndex(d => d >= run.at(-1) / 2))), [mx, mz] = pts[i0], [qx, qz] = pts[Math.min(pts.length - 1, i0 + 1)], m = { x: mx, z: mz };
  const len = Math.hypot(qx - mx, qz - mz) || 1, tx = (qx - mx) / len, tz = (qz - mz) / len, nx = -tz, nz = tx, side = (K.x - mx) * nx + (K.z - mz) * nz >= 0 ? 1 : -1;
  const at = (k, o = 0) => ({ x: mx + nx * side * k + tx * o, z: mz + nz * side * k + tz * o });   // open ground: the line was routed clear of rock and water
  Object.assign(hero, { place: 'world', area: 'world', ...at(8) }); delete hero.aboard; delete hero.order;
  let k = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && u.order?.kind === 'follow' && u.order.target === hero.id) {
    Object.assign(u, { place: 'world', area: 'world', ...at(10 + Math.floor(k / 3) * 1.4, (k % 3 - 1) * 1.4) }); delete u.aboard; k++;
  }
  const hp = at(9, 3);
  (S.frontier.bornHorses ||= []).push({ owner: hero.owner, kind: 'black_beauty', x: hp.x, z: hp.z, stable: 'capital', town: 'capital' });
  game.areas.update(Object.values(S.entities));
  for (let i = 0; i < 20; i++) game.step([]);
  console.log(`rail_rob_shinobi: line ${Math.round(line.length)} long, ${open.length} orders, Kagemura ${Math.round(dist(K, m))} from the line middle`);
}

// Shares out the free businesses (the kinds that give crew room) between the clans that may hold them (the
// Shinobi clan holds none; its crew room comes from Renown). Biggest first, snake order, so the shares stay even.
// The ship test (2026-11-23, ships plan S0): the Yakuza at war on a Kuroda Village by the sea. The town (Kurominato)
// stands at a harbour site (world.json site.harbor) with the town hall war upgrade, a barracks, a rifle range and two
// watchtowers, and 1500 ryo in its war chest; the hero's banner is planted on the harbour side of the town with the
// tier-2 pack, so the camp has its own chest and the shore is near. The hero, his crew and their horses wait by the camp hall;
// a warship and a transport lie at the shore nearest the camp (ships plan S2).
// River version (2026-12-02, the user chose, P7 swing bridges): the town (Kurokawa) stands at the river site with the most
// swing bridges inside its war circle, the banner on the side toward the nearest one, no shipyard if the town has no
// shore for one; the warship lies on the river between the two bridges (else beside the nearest), the transport at the
// shore nearest the camp.
function shipTest(game, heroId, mode = 'sea') {
  const river = mode === 'river';
  const S = game.state, hero = S.entities[heroId], F = options.frontier, W = F.war, wd = options.world, war = game.frontier.war;
  const rival = Object.keys(S.clans).find(id => id !== hero.owner && S.clans[id].faction === 'kuroda') || Object.keys(S.clans).find(id => id !== hero.owner);
  const [gx, gz] = game.gate.island, far = s => Math.hypot(s.x - gx, s.z - gz);
  const gap = s => Math.min(...Object.values(S.frontier.settlements).filter(t => Number.isFinite(t.x)).map(t => Math.hypot(t.x - s.x, t.z - s.z)), Infinity);
  const ring2 = F.tiers?.list?.[1]?.ring ?? 300;   // ships S3: the circle also has shore outside a tier 2 ring, for a slipway (none such within 3200 of the gate: 4500)
  const R = W.circleRadius ?? 900, bridgesIn = s => (wd.fords || []).filter(f => f.kind === 'bridge' && Math.hypot(f.x - s.x, f.z - s.z) <= R - 250);
  const nearBridge = s => Math.min(...(wd.fords || []).filter(f => f.kind === 'bridge').map(f => Math.hypot(f.x - s.x, f.z - s.z)));
  const sites = river
    ? wd.sites.filter(s => far(s) > 1400 && gap(s) >= 900 && bridgesIn(s).length && circleShore(wd, s, R, ring2, W.buildings?.slipway)).sort((a, b) => bridgesIn(b).length - bridgesIn(a).length || nearBridge(a) - nearBridge(b))
    : wd.sites.filter(s => s.harbor && far(s) > 1400 && far(s) < 4500 && gap(s) >= 1600 && circleShore(wd, s, R, ring2, W.buildings?.slipway)).sort((a, b) => far(a) - far(b));
  let rec = null, town = null;
  for (const site of sites) {
    town = game.frontier.world.addTown({ id: 'ship_test_town', name: river ? 'Kurokawa' : 'Kurominato', region: null, owner: rival, x: site.x, z: site.z, site: site.id ?? null,
      traits: { soil: 1, water: 1, defense: 1, nodes: {} }, pop: 20, stock: { food: 2000, timber: 1500, stone: 800, goods: 300, ryo: 2500 }, buildings: [{ type: 'town_hall', stage: 'built', cell: 0 }] });
    game.step([]);   // the hub gives the town its grid
    const toward = river ? bridgesIn(site).sort((a, b) => Math.hypot(a.x - site.x, a.z - site.z) - Math.hypot(b.x - site.x, b.z - site.z))[0] : site.harbor;
    const [inner, outer] = war.band(town), mid = (inner + outer) / 2, toSea = Math.atan2(toward.z - town.z, toward.x - town.x);
    S.clans[hero.owner].warPack = { ...(W.general.attack.packByTier?.[1] || W.general.attack.pack) };
    for (let a = 0; a < 24 && !rec; a++) {   // nearest the harbour side first
      const ang = toSea + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI / 12;
      for (const r of [mid, inner + 10, outer - 10]) {
        const x = Math.round(town.x + Math.cos(ang) * r), z = Math.round(town.z + Math.sin(ang) * r);
        Object.assign(hero, { place: 'world', area: 'world', x: x + 3, z }); delete hero.aboard;
        if (!war.check(hero, town.id, { x, z }).ok) continue;
        game.step([{ id: hero.id, type: 'frontier', action: 'plantBanner', town: town.id, x, z }]);
        rec = war.warOn(town.id); if (rec) break;
      }
    }
    if (rec) break;
    delete S.frontier.settlements.ship_test_town; town = null;
  }
  if (!rec) throw new Error(`ship_test: could not start a war on a ${river ? 'river' : 'harbour'} town`);
  delete S.clans[hero.owner].warPack;
  town.tier = 2; town.warHall = true; town.founded = (S.tick ?? 0) - 12000 * 4;
  for (const kind of ['barracks', 'rifle_range', 'watchtower', 'watchtower']) if (!placeBuilt(game, town, kind)) throw new Error('ship_test: no room for a ' + kind);
  { const h = wd.sites.find(s => s.id === town.site)?.harbor; if (!placeBuilt(game, town, 'shipyard', h, wd) && !river) throw new Error('ship_test: no room for a shipyard'); }   // ships S3 (river: only if the town has shore for one)
  const cap = r => storageCap(town, game.frontier.data, r);
  Object.assign(town.stock, { food: Math.min(3000, cap('food')), timber: Math.min(1500, cap('timber')), stone: Math.min(800, cap('stone')), goods: Math.min(300, cap('goods')), ryo: 2500 });
  rec.defense = { ...(rec.defense || {}), chest: 1500, put: 1500 };
  for (const w of rec.camp.workers) delete w.project;
  const hall = rec.camp.buildings.find(b => b.type === 'camp_hall');
  // ships S3: a built slipway on the shore nearest the camp hall, and timber in the camp for a ship or two
  { const wg = waterGrid(wd), reach = W.buildings.slipway.shoreReach ?? 30; let best = null;
    rec.camp.stock.timber = Math.max(rec.camp.stock.timber || 0, 900); rec.camp.stock.stone = Math.max(rec.camp.stock.stone || 0, 300);
    for (let x = town.x - 900; x <= town.x + 900; x += 6) for (let z = town.z - 900; z <= town.z + 900; z += 6) {
      const d = Math.hypot(x - hall.x, z - hall.z); if (best && d >= best.d) continue;
      if (!nearestSailable(wg, x, z, 'big', reach) || !war.campCheck(rec.id, 'slipway', { x, z }).ok) continue;
      best = { x, z, d }; }
    if (!best) throw new Error('ship_test: no shore for a slipway');
    rec.camp.buildings.push({ id: `${rec.id}:slipway${S.frontier.nextId++}`, type: 'slipway', stage: 'built', x: best.x, z: best.z, progress: W.buildings.slipway.buildTicks, need: W.buildings.slipway.buildTicks });
    for (let t = 0; t < 2; t++) { let spot = null;   // two supply tents, so the camp has troop places for a ship or two
      for (let r = 20; r < 110 && !spot; r += 6) for (let a = 0; a < 24; a++) { const x = Math.round(hall.x + Math.cos(a * Math.PI / 12) * r), z = Math.round(hall.z + Math.sin(a * Math.PI / 12) * r); if (war.campCheck(rec.id, 'supply_tents', { x, z }).ok) { spot = { x, z }; break; } }
      if (!spot) throw new Error('ship_test: no room for supply tents');
      rec.camp.buildings.push({ id: `${rec.id}:supply_tents${S.frontier.nextId++}`, type: 'supply_tents', stage: 'built', x: spot.x, z: spot.z, progress: 1, need: 1 }); }
  }
  Object.assign(hero, { x: hall.x + 6, z: hall.z + 4 });
  let k = 0;
  for (const u of Object.values(S.entities)) if (u.owner === hero.owner && u.order?.kind === 'follow' && u.order.target === hero.id) {
    Object.assign(u, { place: 'world', area: 'world', x: hall.x + 8 + (k % 4) * 1.2, z: hall.z + 6 + Math.floor(k / 4) * 1.2 }); delete u.aboard; k++;
  }
  for (let i = 0; i <= k; i++) (S.frontier.bornHorses ||= []).push({ owner: hero.owner, kind: i ? 'calico' : 'black_beauty', x: hall.x + 4 + i * 2.6, z: hall.z + 11, stable: 'capital', town: 'capital' });
  // ships plan S2: a warship and a transport lie at the shore nearest the camp, to try sailing, landing and boarding
  { const wg = waterGrid(wd), circle = { x: town.x, z: town.z, r: W.circleRadius ?? 900 }, L = landingFor(wg, hall.x, hall.z, 'big', { box: circle, maxR: 600 });
    if (!L?.berth || !game.ships) throw new Error('ship_test: no landable shore for the ships');
    let wx = L.berth.x, wz = L.berth.z;
    if (river) {   // the warship on the river between the two bridges in the circle (else 150 off the nearest, toward the camp)
      const bs = bridgesIn(town).sort((a, b) => Math.hypot(a.x - hall.x, a.z - hall.z) - Math.hypot(b.x - hall.x, b.z - hall.z));
      const aim = bs.length > 1 ? { x: (bs[0].x + bs[1].x) / 2, z: (bs[0].z + bs[1].z) / 2 } : { x: bs[0].x + (hall.x - bs[0].x) * 150 / Math.hypot(hall.x - bs[0].x, hall.z - bs[0].z), z: bs[0].z + (hall.z - bs[0].z) * 150 / Math.hypot(hall.x - bs[0].x, hall.z - bs[0].z) };
      const at = nearestSailable(wg, aim.x, aim.z, 'big', 300, circle); if (!at) throw new Error('ship_test: no river water by the bridges');
      wx = at.x; wz = at.z;
    }
    game.ships.spawn(rec, 'warship', wx, wz, hero.owner);
    const t2 = nearestSailable(wg, L.berth.x + 25, L.berth.z + 25, 'big', 80, circle); if (t2) game.ships.spawn(rec, 'transport', t2.x, t2.z, hero.owner); }
  game.areas.update(Object.values(S.entities));
  for (let i = 0; i < 20; i++) game.step([]);
  return { rec, town, harbor: wd.sites.find(s => s.id === town.site)?.harbor };
}

function shareCity(game) {
  const room = game.settings.units.rules.capPerBusiness, ids = Object.keys(game.state.clans).filter(id => game.state.clans[id].kind !== 'ninja');
  const free = Object.values(game.state.businesses).filter(b => !b.owner && room[b.kind]).sort((a, b) => room[b.kind] - room[a.kind] || a.id.localeCompare(b.id));
  free.forEach((b, i) => { const lap = Math.floor(i / ids.length), k = i % ids.length; game.clans.setOwner(b.id, ids[lap % 2 ? ids.length - 1 - k : k]); });
}

// Tops every clan up to the spec's ryo, Renown and crew (crew spawn by the hero, following him).
function readyClans(game, spec, playerClan) {
  for (const clan of Object.values(game.state.clans)) {
    clan.ryo = Math.max(clan.ryo || 0, spec.ryo); clan.renown = Math.max(clan.renown || 0, spec.renown);
    const hero = Object.values(game.state.entities).find(e => e.owner === clan.id && e.type === 'hero');
    const type = clan.kind === 'ninja' ? 'ninja' : 'thug', sprite = game.settings.units.types[type].sprite;
    if (spec.crewMix && clan.id === playerClan) {   // the player's crew by type (boss_test: 4 swordsmen, 2 archers)
      for (const u of Object.values(game.state.entities)) if (u.owner === clan.id && ['thug', 'ninja'].includes(u.type)) delete game.state.entities[u.id];   // the starting crew makes way (before any step, so nothing else holds it)
      for (const [t, n] of Object.entries(spec.crewMix)) for (let k = 0; k < n; k++) {
        const spot = game.nav.nearestFree(hero.x + 1 + k * 0.7, hero.z + 1 + Object.keys(spec.crewMix).indexOf(t));
        if (spot) game.spawn(t, game.settings.units.types[t].sprite, ...spot, { owner: clan.id, order: { kind: 'follow', target: hero.id } });
      }
      continue;
    }
    for (let k = game.clans.crewCount(clan.id); k < spec.crew; k++) {
      const spot = game.nav.nearestFree(hero.x + 1 + k * 0.7, hero.z + 1);
      if (spot) game.spawn(type, sprite, ...spot, { owner: clan.id, order: { kind: 'follow', target: hero.id } });
    }
  }
}

export function build(name, spec) {
  // the rail save needs the island's resource spots (as main.js loads them) so workers have work and camps sit by them
  const spots = spec.railTown || spec.warDefend || spec.robTest ? { resourceSpots: data('data/world_spots.json'), resourceSpotRules: data('data/resource_spots.json') } : {};
  const game = createGame(spec.realGame ? { ...options, ...spots, frontier: { ...options.frontier, fixtureTowns: false } } : options);   // E6b: real games have no fixture towns
  const m = setupMatch(game, { clan: spec.clan, difficulty: spec.difficulty, mode: spec.mode, home: spec.home, bots: data('data/bots.json'),   // home 'pick': chosen with the surveyor (2026-11-20)
    spawns: options.district.spawns, test: { playerRyo: spec.playerRyo } });
  game.civilians.populate();
  if (spec.cityMix) shareCity(game);
  if (spec.crew) readyClans(game, spec, game.state.entities[m.heroId]?.owner);
  const bots = makeBots(game, m.rivals);
  for (let i = 0; i < spec.ticks; i++) game.step(bots.flatMap(b => b.tick()));
  if (spec.railTown) railTown(game, m.heroId, spec);
  if (spec.warTest) warTest(game, m.heroId);
  if (spec.warDefend) warDefend(game, m.heroId);
  if (spec.robTest) robTest(game, m.heroId);
  if (spec.bossTest) bossTest(game, m.heroId, spec.bossTest, spec.crew);
  if (spec.shipTest) shipTest(game, m.heroId, spec.shipTest === 'river' ? 'river' : 'sea');
  if (spec.gearTest) { const bag = game.state.clans.player?.inventory?.bag; if (!bag) throw new Error('gear_test: no inventory');
    const ids = Object.keys(FRONTIER_GEAR).filter(id => id !== 'aizu_captains_sword').concat(Object.keys(HEIRLOOMS).map(f => `heirloom_${f}`));
    ids.forEach((id, i) => { if (!ITEMS[id]) throw new Error('gear_test: no item ' + id); bag[i] = id; }); }
  if (spec.findTest) findTest(game, m.heroId, spec.findTest, spec.crew);
  if (spec.castleTest) { const h = game.state.entities[m.heroId], p = game.castles?.approach('player'); if (!h || !p) throw new Error('castle_test: no castle');
    // Z4f (2026-11-19): the rail hub is the castle; a town with a station and a finished line to it, to see and ride
    { const t = Object.values(game.state.frontier.settlements).find(x => x.owner === h.owner && x.founded !== undefined); if (t) layLine(game, h, t.id, 'capital'); }
    Object.assign(h, { place: 'world', x: p.x, z: p.z }); delete h.order;
    // 2026-11-19: his horse (Black Beauty, H) waits beside him, to ride round the castle
    (game.state.frontier.bornHorses ||= []).push({ owner: h.owner, kind: 'black_beauty', x: p.x + 3, z: p.z + 2, stable: 'capital', town: 'capital' });
    game.areas.update(Object.values(game.state.entities)); for (let i = 0; i < 20; i++) game.step([]); }
  // castle tour (2026-11-19, test only, to be taken out again): a castle at every castle spot (the two spots no clan
  // holds this game get an empty one), all of them seen and pinned on the map, so World map dev travel visits each
  if (spec.castleTour) {
    const S = game.state, ROT = { north: 0, east: 1, south: 2, west: 3 }, F = options.frontier, cellOf = F.townGrid?.cellSize || 11;
    for (const c of game.castles.spots()) if (!Object.values(S.frontier.settlements).some(t => t.castle && Math.hypot(t.x - c.x, t.z - c.z) < 50))
      addCastle({ world: game.frontier.world, worldData: options.world, data: F, bp: F.castleBlueprint, id: `castle_${c.zone}`, name: `${F.campaignZones.zones.find(z => z.id === c.zone)?.name || c.zone} castle (empty)`, owner: null, x: c.x, z: c.z, rot: ROT[c.sea] ?? 0 });
    const W = S.world, R = options.world.rules?.discovery?.cell ?? 250, cols = Math.ceil(options.world.size.w / R), rows = Math.ceil(options.world.size.h / R);
    let grid = (W.discovered.player || '0'.repeat(cols * rows)).split('');
    const pins = (W.pins ||= {}).player ||= [];
    for (const t of Object.values(S.frontier.settlements).filter(t => t.castle)) {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (Math.hypot((i + 0.5) * R - t.x, (j + 0.5) * R - t.z) <= 700) grid[j * cols + i] = '1';
      if (t.owner !== 'player') { const n = t.grid.n, b = {}; for (const x of t.buildings) { const { queue, workers, paidCost, ...r } = x; b[x.id] = r; }
        ((S.sightings ||= {}).player ||= {})['town:' + t.id] = { m: '1'.repeat(Math.ceil(n / 3) ** 2), b }; }
      pins.push({ id: `pin_${t.id}`, x: Math.round(t.x), z: Math.round(t.z), note: t.owner === 'player' ? 'Your castle' : t.name });
    }
    W.discovered.player = grid.join('');
    for (let i = 0; i < 5; i++) game.step([]);
  }
  if (spec.frontier) game.frontier.world.assignStartOwners({ player: 'player', bot: m.rivals[0]?.clan });
  // E2: settlers waiting round the hero, following him (dev travel on the World map takes them along), so founding can be tried at once.
  if (spec.settlers) game.state.clans.player.permit = true;   // E1: founding needs a permit (Land Office); the dev save holds one
  if (spec.settlers) { const h = game.state.entities[m.heroId]; for (let i = 0; i < spec.settlers; i++) game.spawn('settler', 'laborer', h.x + 1.5 + i * 0.7, h.z + 1.5, { owner: 'player', holdFire: true, order: { kind: 'follow', target: h.id } }); }
  const save = makeSave(game, { bots });
  return makeFile(save, { clan: game.state.clans.player?.kind ?? spec.clan, mode: game.state.match.mode, label: `Dev: ${name}`, day: game.state.clock?.day });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('make_dev_save.mjs')) {
  mkdirSync(dir, { recursive: true });
  const only = process.argv.slice(2);
  for (const [name, spec] of Object.entries(SAVES)) {
    if (only.length && !only.includes(name)) continue;
    if (!validName(name)) throw new Error('Bad save name ' + name);
    const file = build(name, spec), path = new URL(name + '.json', dir), tmp = new URL(name + '.json.tmp', dir);
    writeFileSync(tmp, JSON.stringify(file)); renameSync(tmp, path);
    // proves the F1 loader accepts it, as the Load menu would
    const g = createGame(options); loadSave(g, JSON.parse(readFileSync(path, 'utf8')));
    if (heroOf(g) == null) throw new Error(name + ' has no hero');
    console.log(`${name}: ok (tick ${file.tick}, hero ${heroOf(g)})`);
  }
}
