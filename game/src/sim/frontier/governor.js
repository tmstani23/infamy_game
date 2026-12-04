// Frontier governor (frontier plan F2.7). A fixed rule list, checked top to bottom every
// data.governor.reviewTicks economy ticks (same style as sim/bot.js). Players, bots and the
// governor share one set of commands; the governor never orders armies or attacks.
//
// The governor MAINTAINS, it does not expand (2026-11-02): rules 1-5 only write suggestions
// (settlement.suggestions, at most 3, each with a reason) that wait for the player's OK. On its own it
// always: repairs damaged buildings and rebuilds ruined ones on the same spot, keeps mood decent with
// auto taxes (rule 6), and writes report.doing / report.next. With settlement.autoBuild = true a suggestion
// within budget is queued and authorized by itself. Never more than one governor project at a time.
// Every rule fires only when its cause is the real limit, so it never loops.
// createGovernor({ state, data, world, economy, construction }) -> { review, run, approve }
import { residents } from './people.js';
import { placedRoom, upgradeCheck, startUpgrade, tierOf, nextTier, zoneCells, cellCap } from './tiers.js';
import { isFull, storageCap } from './storage.js';
import { workerCount } from './people.js';
import { inCore, centreCell, hallRoadCell, worldToCell, cellToWorld } from './town_grid.js';
import { streets, laneCells, townAims } from './streets.js';
import { createMilitaryPlot } from './military_plot.js';
import { supportsWorkers } from '../resource_spots.js';
const EPS = 1e-9;
const TAX_STEPS = ['low', 'normal', 'high'];
// one-off or surplus flows that say nothing about the town's running goods balance
const ONCE_FLOW = new Set(['build', 'train', 'upgrade', 'refund', 'market', 'test']);

import { logAct, aName } from './action_log.js';
import { militaryWhy } from './town_military.js';
export function createGovernor({ state, data, world, economy, construction, zones = null, workers = null, placement = () => null, ship = {}, spotRules = null }) {
  // the governor's log (action_log.js): what he placed himself
  const gPlace = (s, o) => {
    const r = placement().place(s, o);
    if (r?.ok) {
      if (o.kind === 'road') logAct(state, data, s, 'governor', 'land', 'Laid streets', `${o.cells.length} road cells, paid from town stock. He lays streets to his own buildings and out toward towns, railways, timber and stone, and keeps lanes free.`);
      else logAct(state, data, s, 'governor', 'build', `Placed ${aName(o.kind)}`, `${s.report?.doing ? `He was: ${s.report.doing}. ` : ''}Paid from town stock; town builders put it up.`); }
    return r;
  };
  const G = data.governor, f = () => state.frontier;

  function init(s) {
    if (s.gov) return;
    s.gov = { foodLast: s.stock.food, falling: 0, moodHigh: 0, window: 0, nBuilt: s.buildings.filter(b => b.stage === 'built').length };
    s.autoBuild = !!s.autoBuild;
    s.suggestions ||= [];
    s.budget = { ryo: s.budget?.ryo || 0, spent: s.budget?.spent || 0 };
  }

  const value = cost => Object.entries(cost).reduce((n, [r, v]) => n + v * (data.values[r] ?? 1), 0);
  const pending = (s, type) => s.projects.some(p => p.type === type && !p.replaces) || s.suggestions.some(x => x.type === type);
  const has = (s, type) => s.buildings.some(b => b.type === type);

  // L3.3: in grid towns house/farm/workshop are zones. The governor zones free untouched cells itself
  // (autoBuild) or suggests it; it waits while that kind is still growing, so it never over-zones.
  const zoneKind = (s, type) => (zones?.on(s) && data.zones.fromBuilding?.[type]) || null;
  function suggest(s, type, reason) {
    const zk = zoneKind(s, type);
    if (zk && zones.busy(s, zk)) return true;
    if (zk && s.autoBuild) {
      let r = zones.autoZone(s, zk, lane(s, zk));
      // 2026-11-05: with initiative the governor lays a short road out from its network when zones run out of road access
      if (!r.ok && /road/.test(r.reason) && roadSpur(s, zk)) r = { ok: true };
      if (!r.ok) s.report.next = `${reason} (${r.reason})`;
      return true;
    }
    if (pending(s, type) || s.suggestions.length >= G.maxSuggestions) return true;   // already on the list: this rule has fired
    if (!zk && placedRoom(s, type, data) < 1) { s.report.next = `${reason} (town hall tier limit)`; return true; }   // B3
    s.suggestions.push({ type, reason });
    return true;
  }

  // Organic streets (2026-11-21, streets.js): the paths his streets would take next, and the lane of
  // cells he keeps free of his own zones so the hall is never boxed in.
  const reachOf = kind => data.zones.kinds[kind]?.needs?.roadReach ?? 3;
  function streetPaths(s, kind) {
    if (!s.grid || !zones?.linkedRoads) return [];
    const spots = workers?.index?.spotsNear ? workers.index.spotsNear(s.x, s.z, data.workers?.range ?? 300) : [];
    return streets(s, data, { linked: zones.linkedRoads(s), aims: townAims(s, { towns: Object.values(f().settlements || {}), spots }), reach: reachOf(kind) });
  }
  // the lane also keeps the general's planned road to his military quarter free (military_plot.js)
  // cells within G.stationGap of a railway station stay open for its track (rail_town.js routes round houses and workshops)
  const stationSide = (s, set) => {
    const n = s.grid.n, gap = G.stationGap ?? 2;
    for (const b of s.buildings || []) if (b.type === 'station') for (const c0 of (b.cells?.length ? b.cells : [b.cell]).filter(Number.isInteger)) {
      const c = c0 % n, r = (c0 - c) / n;
      for (let rr = r - gap; rr <= r + gap; rr++) for (let cc = c - gap; cc <= c + gap; cc++) if (rr >= 0 && cc >= 0 && rr < n && cc < n) set.add(rr * n + cc);
    }
    return set;
  };
  const lane = (s, kind) => {
    if (!s.grid) return null;
    const set = new Set(laneCells(streetPaths(s, kind), s.grid, G.streetAhead ?? 6));
    for (const i of plot.pendingRoad(s)) set.add(i);
    return stationSide(s, set);
  };
  const plot = createMilitaryPlot({ state, data, world, zones, placement, resourceIndex: workers?.index || null, lane: s => s.grid ? stationSide(s, new Set(laneCells(streetPaths(s, 'housing'), s.grid, G.streetAhead ?? 6))) : null });

  // 2026-11-21: his first road is a ring round the town hall, on the outer row of its road-only reserve
  // (town.roadReserve cells), so every street and the general's military road branch off it. Cells the player
  // touched, and cells a road may not take (cliff, unbuildable), are left; it is laid as the town can pay.
  const campsFirst = s => ['lumber_camp', 'quarry'].every(t => !data.buildings?.[t] || placedRoom(s, t, data) < 1
    || s.buildings.some(b => b.type === t) || s.projects.some(p => p.type === t));

  function hallRing(s) {
    const pl = placement(), R = s.roadReserve || 0;
    if ((s.stock.timber || 0) < (G.streetKeep ?? 40)) return;   // saving timber
    if (!pl || !s.grid || !(R > 0)) return;
    const g = s.grid, n = g.n, hall = centreCell(n), hc = hall % n, hr = (hall - hc) / n, cells = [];
    for (let r = hr - R; r <= hr + R; r++) for (let c = hc - R; c <= hc + R; c++) {
      if (Math.max(Math.abs(r - hr), Math.abs(c - hc)) !== R || r < 0 || c < 0 || r >= n || c >= n) continue;
      const i = r * n + c;
      if (g.use[i] === '.' && g.by[i] !== 'p' && pl.check(s, { kind: 'road', cells: [i] }).ok) cells.push(i);
    }
    if (!cells.length) return;
    let run = cells;
    while (run.length > 1 && !pl.check(s, { kind: 'road', cells: run }).ok) run = run.slice(0, Math.ceil(run.length / 2));
    if (pl.check(s, { kind: 'road', cells: run }).ok) gPlace(s, { kind: 'road', cells: run, by: 'g' });
  }

  // 2026-11-21: once the hall ring is down he sends straight streets out from it (the town's lanes, streets.js),
  // a stretch of up to G.roadSpur cells per review, to the edge of the town ring, keeping G.streetKeep timber, so new
  // zones have road and later roads join them easily.
  function growStreets(s) {
    const pl = placement(); if (!pl || !s.grid || !zones?.linkedRoads) return;
    const g = s.grid, isRoad = i => g.use[i] === 'r' || g.use[i] === 'g', len = G.roadSpur ?? 6;
    const R = s.roadReserve || 0, n = g.n, hall = centreCell(n), hc = hall % n, hr = (hall - hc) / n;
    if (R > 0) for (let r = hr - R; r <= hr + R; r++) for (let c = hc - R; c <= hc + R; c++)   // the ring first
      if (Math.max(Math.abs(r - hr), Math.abs(c - hc)) === R && g.use[r * n + c] === '.' && g.by[r * n + c] !== 'p' && pl.check(s, { kind: 'road', cells: [r * n + c] }).ok) return;
    for (const p of streetPaths(s, 'housing')) {
      if (p.bld) continue;
      const at = p.findIndex(i => !isRoad(i)); if (at < 0) continue;
      const cells = [];
      for (let k = at; k < p.length && cells.length < len && !isRoad(p[k]) && inCore(s, p[k], data); k++) cells.push(p[k]);
      if (!cells.length) continue;
      const cost = cells.length * (data.placeCosts?.road?.timber ?? 1);
      if ((s.stock.timber || 0) - cost < (G.streetKeep ?? 40)) return;   // saving timber
      for (let m = cells.length; m >= 1; m--) if (pl.check(s, { kind: 'road', cells: cells.slice(0, m) }).ok) { if (gPlace(s, { kind: 'road', cells: cells.slice(0, m), by: 'g' }).ok) return; }
    }
  }

  // Lay the next stretch of a street (up to G.roadSpur cells) when zones run out of road access: a stretch
  // that reaches one of his buildings with no road, or else the one that opens the most free zonable cells
  // (at least G.roadSpurMinCells). Falls back to a straight spur. Same place() as the player, by = 'g'.
  function roadSpur(s, kind) {
    const pl = placement(); if (!pl || !s.grid) return false;
    const g = s.grid, n = g.n, reach = reachOf(kind), len = G.roadSpur ?? 6;
    const linked = zones.linkedRoads(s), hall = centreCell(n), isRoad = i => g.use[i] === 'r' || g.use[i] === 'g';
    const free = i => g.ground[i] !== 'x' && g.use[i] === '.' && g.zone[i] === '.' && g.by[i] === '.' && !hallRoadCell(s, i) && inCore(s, i, data);
    const open = new Uint8Array(n * n);   // free cells that have no road access yet
    for (let i = 0; i < n * n; i++) if (free(i) && !zones.roadNear(s, i, reach)) open[i] = 1;
    const gainOf = cells => {
      const seen = new Set();
      for (const i of cells) { const ic = i % n, ir = (i - ic) / n;
        for (let rr = Math.max(0, ir - reach); rr <= Math.min(n - 1, ir + reach); rr++) for (let cc = Math.max(0, ic - reach); cc <= Math.min(n - 1, ic + reach); cc++) { const j = rr * n + cc; if (open[j] && !cells.includes(j)) seen.add(j); } }
      return seen.size;
    };
    const minGain = G.roadSpurMinCells ?? 6, tries = [];
    for (const p of streetPaths(s, kind)) {
      const at = p.findIndex(i => !isRoad(i)); if (at < 0) continue;
      const cells = []; for (let k = at; k < p.length && cells.length < len && !isRoad(p[k]); k++) cells.push(p[k]);
      const gain = gainOf(cells);
      if (p.bld || gain >= minGain) tries.push({ cells, gain: p.bld ? Infinity : gain });
    }
    // fallback: a straight spur from a linked road or the hall
    if (!tries.length) {
      const seeds = [hall]; for (let i = 0; i < n * n; i++) if (linked[i]) seeds.push(i);
      for (const seed of seeds) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cells = []; let c = seed % n, r = (seed - c) / n;
        for (let k = 0; k < len; k++) {
          c += dc; r += dr; const i = r * n + c;
          if (c < 0 || r < 0 || c >= n || r >= n || g.use[i] !== '.' || g.zone[i] !== '.' || g.ground[i] === 'x' || !inCore(s, i, data)) break;
          cells.push(i);
        }
        if (cells.length < 2) continue;
        const gain = gainOf(cells);
        if (gain >= minGain) tries.push({ cells, gain });
      }
    }
    tries.sort((a, b) => b.gain - a.gain || a.cells.length - b.cells.length);
    for (const t of tries) for (let m = t.cells.length; m >= 1; m--) {   // shortened if the far end will not take a road
      const cells = t.cells.slice(0, m);
      if (!pl.check(s, { kind: 'road', cells }).ok) continue;
      const r = gPlace(s, { kind: 'road', cells, by: 'g' });
      if (r.ok) { s.report.next = 'Laying a road for new zones'; return true; }
    }
    return false;
  }

  // Self-running governor (2026-11-05): with initiative, a lumber camp / quarry beside the spot its workers use
  // most, once that spot is far from every drop-off (shorter trips = much more income). One per review.
  function campRule(s) {
    if (!s.autoBuild || s.projects.some(p => !p.replaces) || !workers?.index || !placement()) return false;
    const R = data.workers, hall = [s.x, s.z];
    for (const [type, res] of [['lumber_camp', 'timber'], ['quarry', 'stone'], ['food_camp', 'food']].filter(([t]) => data.buildings?.[t])) {
      if (placedRoom(s, type, data) < 1 || s.buildings.some(b => b.type === type)) continue;
      const use = {};
      for (const w of s.workers || []) { const sp = w.spot && workers.index.get(w.spot); if (sp && R.resources[sp.kind] === res) use[w.spot] = (use[w.spot] || 0) + 1; }
      const [top, n] = Object.entries(use).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0] || [];
      if (!top || n < (res === 'food' ? 1 : 2)) continue;   // a food camp as soon as one worker fishes or forages (2026-11-21)
      const sp = workers.index.get(top), drops = s.buildings.filter(b => b.stage === 'built' && R.dropoffs.includes(b.type));
      // far from every drop-off (a start quarry no longer blocks a lumber camp by being a second drop-off, 2026-11-06)
      const dropXZ = b => { const pts = (b.cells?.length ? b.cells : [b.cell]).filter(i => i !== null && i !== undefined).map(i => cellToWorld(s, i)); return pts.length ? pts[0] : hall; };
      if (Math.hypot(sp.x - hall[0], sp.z - hall[1]) < (G.campDistance ?? 70) || drops.some(b => { const [x, z] = dropXZ(b); return Math.hypot(sp.x - x, sp.z - z) < (G.campDistance ?? 70); })) continue;
      const cost = data.buildings[type].cost;
      // never blocks the other rules while saving; the workshops leave its cost in stock meanwhile (2026-11-21 soak:
      // a treeless start burned every log in the work zone and never had the lumber camp's 30 timber)
      if (!Object.entries(cost).every(([r, v]) => (s.stock[r] || 0) >= v)) { s.gov.inputKeep ||= cost; continue; }
      const g = s.grid, n2 = g.n, c0 = worldToCell(s, sp.x, sp.z);
      if (c0 < 0) continue;
      const cc = c0 % n2, cr = (c0 - cc) / n2, cand = [];
      for (let r = cr - 4; r <= cr + 4; r++) for (let c = cc - 4; c <= cc + 4; c++) if (r >= 0 && c >= 0 && r < n2 && c < n2) cand.push([(r - cr) ** 2 + (c - cc) ** 2, r * n2 + c]);
      cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [, i] of cand) {
        if (!placement().check(s, { kind: type, cells: [i] }).ok) continue;
        const r = gPlace(s, { kind: type, cells: [i], by: 'g' });
        if (r.ok && r.project) { construction.authorize(r.project); s.report.next = `Building a ${type.replace('_', ' ')} by the ${res}`; return true; }
      }
    }
    return false;
  }

  // 2026-11-06 22:33: rich deposits. Once the town's own spots are full (a governor worker has no spot with room)
  // and a camp slot is free, the governor puts a camp on the grid cell nearest the closest rich deposit it could then
  // reach (campReach), one per review, within the tier camp limit, so it never overextends. Ask first only reports it.
  function richCampRule(s) {
    if (!workers?.index || !placement() || s.projects.some(p => !p.replaces)) return false;
    const R = data.workers, reach = R.campReach || 0;
    if (!reach || !(s.workers || []).some(w => w.by !== 'p' && (w.wait || (!w.spot && !w.project && !w.order)))) return false;
    // a camp only reaches its own resource (workers.campTakes, 2026-11-07)
    const camps = [...s.buildings.filter(b => b.stage !== 'ruined'), ...s.projects].filter(b => (R.gatherBuildings || []).includes(b.type) && Number.isInteger(b.cell)).map(b => [...cellToWorld(s, b.cell), b.type]);   // planned ones too (2026-11-22)
    // the work camp that takes a spot kind's resource (lumber camp, quarry, food camp)
    const campFor = kind => (R.gatherBuildings || []).find(t => data.buildings?.[t] && R.campTakes?.[t]?.includes(R.resources[kind]));
    const fits = (type, kind) => !R.campTakes?.[type] || R.campTakes[type].includes(R.resources[kind]);
    const near = (x, z, kind) => Math.hypot(x - s.x, z - s.z) <= R.range || camps.some(([cx, cz, t]) => fits(t, kind) && Math.hypot(x - cx, z - cz) <= reach);
    const grid = (data.townGrid?.radius ?? 600) - 2 * (s.grid?.cell || 11);
    const deps = [...workers.index.byId.values()].filter(p => p.deposit && campFor(p.kind) && !near(p.x, p.z, p.kind) && !isFull(s, data, R.resources[p.kind]))
      .map(p => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) })).filter(o => o.d <= grid + reach).sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
    for (const { p, d } of deps) {
      const type = campFor(p.kind);
      if (placedRoom(s, type, data) < 1) continue;
      const cost = data.buildings[type].cost;
      if (!Object.entries(cost).every(([r, v]) => (s.stock[r] || 0) >= v)) continue;
      const k = Math.min(1, grid / d), tx = s.x + (p.x - s.x) * k, tz = s.z + (p.z - s.z) * k;   // grid cell toward the deposit
      if (Math.hypot(p.x - tx, p.z - tz) > reach) continue;
      if (!s.autoBuild) { s.report.next = `Rich deposit within camp reach: place a ${type.replace('_', ' ')} toward it`; return false; }
      if (placeNear(s, type, tx, tz, `Building a ${type.replace('_', ' ')} toward a rich deposit`)) return true;
    }
    return false;
  }
  // 2026-11-20: a work camp (lumber camp, quarry, food camp) the governor places goes out beside the nearest
  // matching spot a camp could reach, not on the next free town cell. Spots a built or planned camp of that type
  // already serves are skipped (a second camp goes to fresh ground). Returns the placed project id, or null (the
  // caller then falls back to the old nearest-free-cell queue). Shared by Initiative On towns and bot towns.
  function siteCamp(s, type) {
    const R = data.workers, res = R.campTakes?.[type]?.[0];
    if (!res || !workers?.index?.spotsNear || !placement() || !(R.gatherBuildings || []).includes(type)) return null;
    const reach = R.campReach || 0, grid = (data.townGrid?.radius ?? 600) - 2 * (s.grid?.cell || 11);
    const mine = sameCamps(s, type);
    const spots = workers.index.spotsNear(s.x, s.z, grid + reach).filter(p => R.resources[p.kind] === res && !mine.some(([x, z]) => Math.hypot(p.x - x, p.z - z) <= reach))
      .map(p => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) })).sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
    for (const { p, d } of spots.slice(0, G.campSiteTries ?? 4)) {
      const k = Math.min(1, grid / d), tx = s.x + (p.x - s.x) * k, tz = s.z + (p.z - s.z) * k;
      if (Math.hypot(p.x - tx, p.z - tz) > reach) continue;
      const g = s.grid, n2 = g.n, c0 = worldToCell(s, tx, tz);
      if (c0 < 0) continue;
      const cc = c0 % n2, cr = (c0 - cc) / n2, cand = [];
      for (let r = cr - 4; r <= cr + 4; r++) for (let c = cc - 4; c <= cc + 4; c++) if (r >= 0 && c >= 0 && r < n2 && c < n2) cand.push([(r - cr) ** 2 + (c - cc) ** 2, r * n2 + c]);
      cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [, i] of cand) {
        if (crowds(s, type, i) || !placement().check(s, { kind: type, cells: [i] }).ok) continue;
        const r = gPlace(s, { kind: type, cells: [i], by: 'g' });
        if (r.ok && r.project) return r.project;
      }
    }
    return null;
  }
  const isCamp = type => (data.workers?.gatherBuildings || []).includes(type);
  // 2026-11-22: never two work camps of one kind by the same resource. Where the town's camps of a type stand or
  // are planned (built, sites and projects), and whether a cell is too close to one (inside half a camp's reach)
  const sameCamps = (s, type) => [...s.buildings.filter(b => b.stage !== 'ruined'), ...s.projects].filter(b => b.type === type && Number.isInteger(b.cell)).map(b => cellToWorld(s, b.cell));
  const crowds = (s, type, i) => { const [x, z] = cellToWorld(s, i), r = (data.workers?.campReach || 0) * 0.5; return sameCamps(s, type).some(([cx, cz]) => Math.hypot(x - cx, z - cz) < r); };
  // a governor camp goes beside fresh ground (siteCamp); only the first of its kind may fall back to the nearest free cell
  const campPid = (s, type) => siteCamp(s, type) || (sameCamps(s, type).length ? null : construction.queue(s.id, type, null, { skip: lane(s, 'housing') }));

  // a camp on the free grid cell nearest a point, authorized at once
  function placeNear(s, type, tx, tz, text, fits = null) {
    const g = s.grid, n2 = g.n, c0 = worldToCell(s, tx, tz);
    if (c0 < 0) return false;
    const cc = c0 % n2, cr = (c0 - cc) / n2, cand = [];
    for (let r = cr - 4; r <= cr + 4; r++) for (let c = cc - 4; c <= cc + 4; c++) if (r >= 0 && c >= 0 && r < n2 && c < n2) cand.push([(r - cr) ** 2 + (c - cc) ** 2, r * n2 + c]);
    cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, i] of cand) {
      if (crowds(s, type, i) || (fits && !fits(i)) || !placement().check(s, { kind: type, cells: [i] }).ok) continue;
      const r = gPlace(s, { kind: type, cells: [i], by: 'g' });
      if (r.ok && r.project) { construction.authorize(r.project); s.report.next = text; return true; }
    }
    return false;
  }

  // 2026-11-22: his workers keep to the spots beside their camps (workers.campSide), so the extra ones wait in
  // the hall. While one waits he builds another camp beside a spot that has none: the scarcest resource first, a
  // rich deposit before an ordinary spot, then the nearest. The camp must end up serving that spot (within
  // workers.campNear, or as its nearest spot when the grid ends short of it). Within the tier camp limit; when he
  // cannot, s.report.spare says why. Ask first (Initiative off) only reports it.
  function moreCampRule(s, busy = false) {
    delete s.report.spare; s.gov.campsDone = false;
    const R = data.workers, near = R.campNear || 0, reach = R.campReach || 0;
    if (!near || !workers?.campSide || !workers.index?.spotsNear || !placement()) return false;
    const side = workers.campSide(s) || {}, grid = (data.townGrid?.radius ?? 600) - 2 * (s.grid?.cell || 11);
    // his workers waiting in the hall, and the ones still working away from the camps (they keep going meanwhile)
    const far = w => { const p = w.spot && workers.index.get(w.spot), set = p && side[R.resources[p.kind]]; return !!set && !set.has(p.id); };
    // or (2026-11-23) a worker rebalance wanted to move to the town's lowest resource found no camp spot with room
    const want = s.gov.campWant;
    const n = (s.workers || []).filter(w => w.by !== 'p' && (w.wait || far(w))).length;
    if (!n && !want) return false;
    const say = why => { s.report.spare = n ? `${n} worker${n > 1 ? 's have' : ' has'} no spot beside a camp: ${why}` : `No ${want} spot beside a camp for more workers: ${why}`; return false; };
    const kinds = [['lumber_camp', 'timber'], ['quarry', 'stone'], ['food_camp', 'food']].filter(([t, r]) => data.buildings?.[t] && side[r] && !isFull(s, data, r) && (n || r === want))
      .sort((a, b) => (s.stock[a[1]] || 0) - (s.stock[b[1]] || 0));
    if (!kinds.length) return say('the stores are full');
    // no more camps can be built: workers.assignIdle then lets a waiting worker take a far spot of what the town is short of
    if (!kinds.some(([t]) => placedRoom(s, t, data) >= 1)) { s.gov.campsDone = true; return say('no camp slot is free at this hall tier'); }
    if (!s.autoBuild) return say('build another work camp beside a free spot');
    if (busy || s.projects.some(p => !p.replaces)) return say('he builds another camp after the current project');
    // no ground found last time: look again only every few reviews (the search checks many cells)
    if (s.gov.campRetry > 0) { s.gov.campRetry--; s.gov.campsDone = true; return say('no free ground beside another spot'); }
    let short = null;
    for (const [type, res] of kinds) {
      if (placedRoom(s, type, data) < 1) continue;
      const cost = data.buildings[type].cost;
      const spots = workers.index.spotsNear(s.x, s.z, grid + reach).filter(p => R.resources[p.kind] === res && !side[res].has(p.id))
        .map(p => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) })).sort((a, b) => (b.p.deposit ? 1 : 0) - (a.p.deposit ? 1 : 0) || a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
      if (!spots.length) continue;
      if (!Object.entries(cost).every(([r, v]) => (s.stock[r] || 0) >= v)) { short ||= type; s.gov.inputKeep ||= cost; continue; }
      const same = workers.index.spotsNear(s.x, s.z, grid + 2 * reach).filter(p => R.resources[p.kind] === res);
      for (const { p, d } of spots.slice(0, G.campSiteTries ?? 4)) {
        const k = Math.min(1, grid / d), tx = s.x + (p.x - s.x) * k, tz = s.z + (p.z - s.z) * k;
        if (Math.hypot(p.x - tx, p.z - tz) > reach) continue;
        // the camp will serve this spot: beside it, or nothing nearer and none beside
        const fits = i => { const [x, z] = cellToWorld(s, i), dp = Math.hypot(p.x - x, p.z - z); return dp <= near || (dp <= reach && !same.some(q => q !== p && Math.hypot(q.x - x, q.z - z) < Math.max(near, dp))); };
        if (placeNear(s, type, tx, tz, `Building a ${type.replace('_', ' ')} by ${p.deposit ? 'a rich deposit' : `more ${res}`}: workers need a spot beside a camp`, fits)) return true;
      }
    }
    if (!short) { s.gov.campsDone = true; s.gov.campRetry = G.campRetryReviews ?? 12; }
    return say(short ? `saving for a ${short.replace('_', ' ')}` : 'no free ground beside another spot');
  }

  // 2026-11-11: no trees in worker reach (4 of the 60 sites) and the town can never earn timber: a bot town spent
  // its start timber on a quarry and sat at 5 people for good. With initiative the governor first puts a lumber camp
  // on the grid toward the nearest trees a camp reaches. true = placed; 'save' = wanted but not affordable yet (the
  // other camp rules wait, so they never spend its timber).
  function timberCampRule(s) {
    const R = data.workers, reach = R.campReach || 0;
    if (!s.autoBuild || !workers?.index?.spotsNear || !placement() || !data.buildings?.lumber_camp || !reach) return false;
    if (s.buildings.some(b => b.type === 'lumber_camp') || s.projects.some(p => p.type === 'lumber_camp')) return false;
    const grid = (data.townGrid?.radius ?? 600) - 2 * (s.grid?.cell || 11);
    const trees = workers.index.spotsNear(s.x, s.z, grid + reach).filter(p => R.resources[p.kind] === 'timber')
      .map(p => ({ p, d: Math.hypot(p.x - s.x, p.z - s.z) })).sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1));
    // (2026-11-21 camp-tier soak) trees in worker reach but away from the hall get the lumber camp first too: a town
    // whose workers took to stone spent its start timber on a quarry and never had a log again
    if (!trees.length || trees[0].d <= (G.campDistance ?? 70)) return false;
    if (placedRoom(s, 'lumber_camp', data) < 1) return false;
    if (s.projects.some(p => !p.replaces)) return 'save';
    const cost = data.buildings.lumber_camp.cost;
    if (!Object.entries(cost).every(([r, v]) => (s.stock[r] || 0) >= v)) { s.gov.inputKeep ||= cost; s.report.next = trees[0].d <= R.range ? 'Saving for a lumber camp by the nearest trees' : 'Saving for a lumber camp: no trees within reach of the town'; return 'save'; }
    for (const { p, d } of trees) {
      const k = Math.min(1, grid / d), tx = s.x + (p.x - s.x) * k, tz = s.z + (p.z - s.z) * k;
      if (Math.hypot(p.x - tx, p.z - tz) > reach) continue;
      if (placeNear(s, 'lumber_camp', tx, tz, 'Building a lumber camp toward the nearest trees')) return true;
    }
    return false;
  }

  // Grow focus (2026-11-21 fix list 3): food first. The food camp comes right after the lumber camp, before the
  // quarry, toward the nearest fish or forage spot away from the hall, with or without workers there yet.
  // true = placed; 'save' = wanted but not affordable yet (the quarry waits, the workshops leave its cost).
  const growing = s => s.autoBuild && (s.priority || 'grow') === 'grow';
  const hasType = (s, t) => s.buildings.some(b => b.type === t) || s.projects.some(p => p.type === t);
  function foodCampRule(s) {
    const R = data.workers, reach = R.campReach || 0;
    if (!growing(s) || !data.buildings?.food_camp || !workers?.index?.spotsNear || !placement() || hasType(s, 'food_camp')) return false;
    if (data.buildings.lumber_camp && !hasType(s, 'lumber_camp') && placedRoom(s, 'lumber_camp', data) >= 1) return false;   // timber first: nothing gets built without it
    if (placedRoom(s, 'food_camp', data) < 1) return false;
    const grid = (data.townGrid?.radius ?? 600) - 2 * (s.grid?.cell || 11);
    const food = workers.index.spotsNear(s.x, s.z, grid + reach).filter(p => R.resources[p.kind] === 'food')
      .map(p => Math.hypot(p.x - s.x, p.z - s.z)).sort((a, b) => a - b);
    if (!food.length || food[0] <= (G.campDistance ?? 70)) return false;
    if (s.projects.some(p => !p.replaces)) return 'save';
    const cost = data.buildings.food_camp.cost;
    if (!Object.entries(cost).every(([r, v]) => (s.stock[r] || 0) >= v)) { s.gov.inputKeep ||= cost; s.report.next = 'Saving for a food camp: food first while the town grows'; return 'save'; }
    const pid = siteCamp(s, 'food_camp');
    if (!pid) return false;
    construction.find(pid).project.byGov = true;
    construction.authorize(pid);
    s.report.next = 'Building a food camp by the nearest fish or forage';
    return true;
  }
  // Grow focus: while food holds growth back (or falls), one of his own workers per review goes from timber or
  // stone to the nearest food spot with room (spots by a food camp first). true = moved (no rebalance this review).
  function foodHands(s) {
    if (!growing(s) || !workers?.assign || !workers?.index?.spotsNear || !(s.workers || []).length) return false;
    if (!(s.growthBlock === 'food' || s.gov.falling > 0) || isFull(s, data, 'food')) return false;
    const R = data.workers, kindOf = w => w.spot && R.resources[workers.index.get(w.spot)?.kind];
    const mine = s.workers.filter(w => w.by !== 'p' && w.spot && !w.order && !w.project && !w.trip?.kind && !(w.carrying > 0));
    const onFood = s.workers.filter(w => kindOf(w) === 'food').length;
    if (onFood >= Math.floor(s.workers.length * (G.growFoodShare ?? 0.5))) return false;
    const count = r => s.workers.filter(w => kindOf(w) === r).length;
    const donor = mine.filter(w => kindOf(w) && kindOf(w) !== 'food').sort((a, b) => count(kindOf(b)) - count(kindOf(a)) || (a.id < b.id ? -1 : 1))[0];
    if (!donor) return false;
    const camps = s.buildings.filter(b => b.type === 'food_camp' && b.stage === 'built' && Number.isInteger(b.cell)).map(b => cellToWorld(s, b.cell));
    const near = new Map(workers.index.spotsNear(s.x, s.z, R.range).map(p => [p.id, p]));
    for (const [x, z] of camps) for (const p of workers.index.spotsNear(x, z, R.campReach || 0)) near.set(p.id, p);
    const per = {}; for (const t of Object.values(f().settlements || {})) for (const w of t.workers || []) if (w.spot) per[w.spot] = (per[w.spot] || 0) + 1;
    const room = p => { const n = spotRules?.stages ? supportsWorkers(p, spotRules.stages) : null; return n == null || (per[p.id] || 0) < n; };
    const drop = p => Math.min(Math.hypot(p.x - s.x, p.z - s.z), ...camps.map(([x, z]) => Math.hypot(p.x - x, p.z - z)));
    const side = workers.campSide?.(s)?.food;   // held to the food camps once there is one (2026-11-22)
    const spot = [...near.values()].filter(p => R.resources[p.kind] === 'food' && (!side || side.has(p.id)) && room(p)).sort((a, b) => drop(a) - drop(b) || (a.id < b.id ? -1 : 1))[0];
    if (!spot || !workers.assign(s, [donor.id], spot.id, 'g')?.ok) return false;
    return true;
  }

  // 2026-11-05: with initiative the governor trains a worker when every worker is busy, people are idle,
  // nobody is training and there is ryo and goods to spare (bots use the same rule).
  function trainWorker(s) {
    if (!s.autoBuild || !workers?.train || s.workerTraining?.length) return;
    const R = data.workers, idle = s.report.idle || 0;
    if (idle < 1 || (s.workers || []).some(w => w.wait || (!w.spot && !w.project && !w.order))) return;   // nor while one waits for a spot (2026-11-22)
    if ((s.stock.ryo || 0) < R.cost + (G.trainRyoKeep ?? 20) || (s.stock.goods || 0) < (R.goodsCost || 0) + (G.trainGoodsKeep ?? 10)) return;
    workers.train(s, 1);
    logAct(state, data, s, 'governor', 'work', 'Started training a worker', `Paid ${R.cost} ryo${R.goodsCost ? ` and ${R.goodsCost} goods` : ''} from town stock.`);
  }

  // Rules 1 to 5: returns true when one fired (checked top to bottom, the first that fires wins).
  function rules(s) {
    const idle = s.report.idle || 0, unfilled = s.report.unfilled || 0;
    // 1. food falling: a farm, but only if there are workers to run it
    if (s.gov.falling >= G.foodFallingReviews) {
      // more farm cells only help when the farms are healthy (short timber/workers make new cells useless too)
      const farmZone = s.zones?.farm, sick = farmZone && farmZone.cells > 0 && (farmZone.health ?? 1) < data.zones.healthyAt;
      if (idle >= G.idleNeeded && !sick) return suggest(s, 'farm', 'Farm: food falling');
      s.report.next = sick ? 'Food falling: farms are short of upkeep or hands' : 'Food falling, need workers';
    }
    // 1d. (2026-12-04) a rival (bot) clan's town puts up its railway station first once it is a Village, ahead of
    // everything but falling food, so its rail lines (rail.js botLines) can join its towns up
    if (state.clans?.[s.owner]?.bot && s.autoBuild && (s.tier || 1) >= 2 && data.buildings?.station && !has(s, 'station') && !pending(s, 'station') && placedRoom(s, 'station', data) >= 1)
      return suggest(s, 'station', 'Railway station: join our rail network');
    // 1a. (2026-11-21 max-stage soak) food flat, so the town cannot grow: a farm too (a store at foodPlentyShare is fine)
    if (s.growthBlock === 'food' && s.gov.falling === 0 && idle >= G.idleNeeded) {
      const cap = storageCap(s, data, 'food'), farmZone = s.zones?.farm;
      const plenty = isFull(s, data, 'food') || (Number.isFinite(cap) && s.stock.food >= cap * (G.foodPlentyShare ?? 0.5));
      if (!plenty && !(farmZone && farmZone.cells > 0 && (farmZone.health ?? 1) < data.zones.healthyAt)) return suggest(s, 'farm', 'Farm: food not rising');
    }
    // 1c. Grow focus (2026-11-21 fix list 3): farm cells up to the tier limit early, while food is not plenty
    if (growing(s) && idle >= G.idleNeeded && zones?.on(s) && !zones.busy(s, 'farm')) {
      const fk = zoneKind(s, 'farm'), fch = fk && data.zones.kinds[fk]?.char, cap = storageCap(s, data, 'food'), farmZone = s.zones?.farm;
      const plenty = isFull(s, data, 'food') || (Number.isFinite(cap) && s.stock.food >= cap * (G.foodPlentyShare ?? 0.5));
      if (fch && zoneCells(s, fch) < cellCap(s, fk, data) && !plenty && !(farmZone && farmZone.cells > 0 && (farmZone.health ?? 1) < data.zones.healthyAt)) return suggest(s, 'farm', 'Farm: grow the town');
    }
    // 1b goods target (2026-11-06 soak fix): at least goodsProfitPerMin, and while the next hall tier's goods cost is
    // not yet in stock, enough to save it up within upgradeGoalMinutes
    const goodsTarget = s => {
      const need = nextTier(s, data)?.upgrade?.cost?.goods || 0, short = need - (s.stock.goods || 0);
      return Math.max(G.goodsProfitPerMin ?? 3, short > 0 && G.upgradeGoalMinutes ? short / G.upgradeGoalMinutes : 0);
    };
    // 1b. goods not growing (2026-11-05: the governor runs the town at a slight profit so the hall upgrade
    // comes within reach): more work cells while there is room, idle people and no input shortage
    if (zones?.on(s) && !zones.busy(s, 'work')) {
      const k = data.zones.kinds.work, net = Object.entries(s.flow?.goods || {}).filter(([why]) => !ONCE_FLOW.has(why)).reduce((n, [, v]) => n + v, 0);
      const room = k && zoneCells(s, k.char) < cellCap(s, 'work', data);
      // workshops burn timber and stone: only add them while those are stocked and still rising,
      // or already sitting at half their cap or more (a full store shows no rise but has plenty to burn)
      const rising = r => Object.values(s.flow?.[r] || {}).reduce((n, v) => n + v, 0) > 0
        || (s.stock[r] || 0) >= (G.inputFullShare ?? 0.5) * storageCap(s, data, r), stocked = r => (s.stock[r] || 0) >= (G.inputBuffer ?? 60);
      if (room && idle >= G.idleNeeded && net < goodsTarget(s) && (zoneCells(s, k.char) === 0 || stocked('timber') && stocked('stone') && rising('timber') && rising('stone')) && !isFull(s, data, 'goods'))
        return suggest(s, 'workshop', 'Workshop: goods not growing');
    }
    // 2. housing full and food not falling: a house
    if (residents(s) >= s.housing && s.gov.falling === 0) {
      // (2026-11-21 max-stage soak) farms at their tier cap and food not rising: one more house only starves the town
      const fk = zoneKind(s, 'farm'), fch = fk && data.zones.kinds[fk]?.char;
      if (fch && zoneCells(s, fch) >= cellCap(s, fk, data) && !((s.gov.foodNet ?? 0) > 1) && !isFull(s, data, 'food')) {
        s.suggestions = s.suggestions.filter(x => x.type !== 'house');
        s.report.next = 'House: farms at the town hall tier limit (upgrade the hall for more farm cells)';
        return true;
      }
      // Economy pass 2 fix (2026-11-05): at the tier's housing cell cap the limit is the hall, not free land.
      const zk = zoneKind(s, 'house'), char = zk && data.zones.kinds[zk]?.char;
      if (char && zoneCells(s, char) >= cellCap(s, zk, data)) {
        s.suggestions = s.suggestions.filter(x => x.type !== 'house');
        s.report.next = 'House: town hall tier limit (upgrade the hall for more housing cells)';
        return true;
      }
      return suggest(s, 'house', 'House: no free housing');
    }
    const spare = idle >= G.idleNeeded && unfilled === 0;
    // 3. priority produce: the building for the scarcest of timber, stone and goods
    if (s.priority === 'produce' && spare) {
      const low = [['lumber_camp', 'timber'], ['quarry', 'stone'], ['workshop', 'goods']].sort((a, b) => s.stock[a[1]] - s.stock[b[1]])[0];
      return suggest(s, low[0], `${low[0].replace('_', ' ')}: ${low[1]} is low`);
    }
    // 4. priority fortify: a stockade if none
    if (s.priority === 'fortify' && !has(s, 'stockade')) return suggest(s, 'stockade', 'Stockade: fortify');
    // 5. priority trade: a workshop if none
    if (s.priority === 'trade' && spare && !has(s, 'workshop')) return suggest(s, 'workshop', 'Workshop: trade goods');
    // 6-8 (2026-11-06), with initiative only: a storehouse when stock nears its cap, a market once goods pass the keep
    // level, an infirmary once the town has people to look after (so bot towns and Initiative On towns use them)
    if (s.autoBuild) {
      const room = t => data.buildings?.[t] && placedRoom(s, t, data) >= 1 && !pending(s, t);
      if (room('storehouse') && data.resources.some(r => r !== 'ryo' && (s.stock[r] || 0) >= 0.8 * storageCap(s, data, r))) return suggest(s, 'storehouse', 'Storehouse: stock near its cap');
      if (room('market') && !has(s, 'market') && (s.stock.goods || 0) >= (data.market?.keep ?? 400)) return suggest(s, 'market', 'Market: goods to sell');
      if (room('infirmary') && !has(s, 'infirmary') && residents(s) >= 20) return suggest(s, 'infirmary', 'Infirmary: look after our people');
      // 9 (2026-11-06): a stable once the town is a Village
      if (room('stable') && !has(s, 'stable') && (s.tier || 1) >= 2) return suggest(s, 'stable', 'Stable: horses for the boss');
      // 10 (2026-11-06): an omnibus station once the town is a Village
      if (room('station') && !has(s, 'station') && (s.tier || 1) >= 2) return suggest(s, 'station', 'Railway station: trains between our towns');
    }
    return false;
  }

  // Rebuilds ruins on the same spot, at normal cost; materials may be short, construction waits.
  // 7c-4 (2026-11-12): only a governor set to build on its own, and a bot clan's town, give the Rebuild order
  // themselves. Otherwise the owner orders each ruin rebuilt (frontier command 'rebuild').
  function maintain(s) {
    if (s.projects.length) return;
    if (!s.autoBuild && !state.clans?.[s.owner]?.bot) return;
    // not while a war is on the town: there ruins come back by the owner's Rebuild order or the general's plan
    // (2026-11-17, war_general_brain.js rebuildTown), never all at once
    if (Object.values(state.frontier?.wars?.list || {}).some(w => w.town === s.id)) return;
    // (a ruin whose type is at its limit again, a new one placed in the war, stays a ruin: 2026-11-24)
    const b = s.buildings.find(x => x.stage !== 'built' && !s.projects.some(p => p.replaces === x.id) && !militaryWhy(s, x.type, data, state) && placedRoom(s, x.type, data) >= 1);
    if (!b) return;
    construction.authorize(construction.queue(s.id, b.type, b.cell, { replaces: b.id }));
  }

  // no budget set (the town panel has no budget control): initiative spends up to governor.initiativeBudget per window (2026-11-06)
  // Fix (2026-11-09, storehouse stuck "waiting for OK" forever): a project dearer than the whole budget may start
  // at the top of a fresh window (nothing spent yet) when you set no budget, and his own project left waiting is retried
  // every review.
  function tryAuthorize(s, pid) {
    const cost = value(construction.find(pid).project.cost), cap = s.budget.ryo || (G.initiativeBudget ?? 400);
    if (s.budget.spent + cost <= cap + EPS || (!s.budget.ryo && s.budget.spent <= EPS)) { construction.authorize(pid); s.budget.spent += cost; }
  }
  function promote(s) {
    if (!s.autoBuild) return;
    // any project left waiting for an OK (his own, or one from an older save / the first project) is his to start
    const waiting = s.projects.find(p => !p.authorized);
    if (waiting) { tryAuthorize(s, waiting.id); return; }
    if (s.projects.length || !s.suggestions.length) return;
    const sg = s.suggestions.shift();
    const zk = zoneKind(s, sg.type);
    if (zk) { zones.autoZone(s, zk, lane(s, zk)); return; }
    const pid = isCamp(sg.type) ? campPid(s, sg.type) : construction.queue(s.id, sg.type, null, { skip: lane(s, 'housing') });
    if (!pid) return;
    construction.find(pid).project.byGov = true;
    tryAuthorize(s, pid);
  }

  // Rule 6: mood keeper, only on auto taxes. The player's locked level is never touched.
  function moodKeeper(s) {
    if (s.taxLocked) return;
    const i = TAX_STEPS.indexOf(s.taxLevel);
    s.gov.moodHigh = s.mood > G.moodHigh ? s.gov.moodHigh + 1 : 0;
    if (s.mood < G.moodLow && i > 0) { economy.setAutoTax(s.id, TAX_STEPS[i - 1]); s.gov.moodHigh = 0; }
    else if (s.gov.moodHigh >= G.moodHighReviews && i < TAX_STEPS.length - 1) { economy.setAutoTax(s.id, TAX_STEPS[i + 1]); s.gov.moodHigh = 0; }
  }

  function review(s) {
    init(s);
    // a bot clan's towns run themselves: its governor always takes initiative (2026-11-06)
    if (s.owner && state.clans?.[s.owner]?.bot) s.autoBuild = true;
    if (s.autoBuild) { workers?.assignIdle(s); if (!foodHands(s)) workers?.rebalance?.(s); }
    const gov = s.gov;
    // a building finished or came back since the last review: give it time before judging food again
    const nBuilt = s.buildings.filter(b => b.stage === 'built').length;
    // Economy pass 2 fix (2026-11-05): a full or well stocked store is never "food falling".
    const foodCap = storageCap(s, data, 'food'), plenty = isFull(s, data, 'food') || (Number.isFinite(foodCap) && s.stock.food >= foodCap * (G.foodPlentyShare ?? 0.5));
    gov.falling = !plenty && nBuilt === gov.nBuilt && s.stock.food < gov.foodLast - EPS ? gov.falling + 1 : 0;
    gov.nBuilt = nBuilt;
    gov.foodLast = s.stock.food;
    // food per minute, smoothed over reviews (worker deliveries come in lumps): the housing rule at the farm cap reads it
    const foodNow = Object.entries(s.flow?.food || {}).filter(([why]) => !ONCE_FLOW.has(why)).reduce((n, [, v]) => n + v, 0);
    gov.foodNet = Number.isFinite(gov.foodNet) ? gov.foodNet * 0.8 + foodNow * 0.2 : foodNow;
    if(gov.falling===0 && (plenty || (s.report.rate?.food || 0)>0))s.suggestions=s.suggestions.filter(x=>!(x.type==='farm' && x.reason==='Farm: food falling'));
    if (++gov.window >= G.budgetWindowReviews) { gov.window = 0; s.budget.spent = 0; }
    s.report.next = '';
    gov.inputKeep = null;   // campRule sets it again while it saves for a camp
    // roads wait for the lumber camp and quarry (each placed or sited), so the start timber goes to them first
    if (s.autoBuild && campsFirst(s)) { hallRing(s); growStreets(s); }
    if (s.autoBuild) plot.run(s);   // the general's military quarter has first pick of new ground (2026-11-21)
    maintain(s);
    trainWorker(s);
    const timber = timberCampRule(s), food = timber ? false : foodCampRule(s);
    const more = moreCampRule(s, !!(timber || food));
    if (timber === 'save' || food === 'save' || (!timber && !food && !more && !campRule(s) && !richCampRule(s))) rules(s);
    promote(s);
    moodKeeper(s);
    const p = s.projects.find(x => x.authorized) || s.projects[0];
    s.report.doing = p ? `${p.replaces ? 'Rebuilding' : 'Building'} ${p.type.replace('_', ' ')}${p.paid ? ` (${p.progress}/${p.need})` : p.authorized ? ' (waiting for materials)' : ' (waiting for OK)'}` : 'Keeping the town running';
    if (!s.report.next && s.report.spare) s.report.next = s.report.spare;
    if (!s.report.next && s.suggestions.length) s.report.next = s.suggestions[0].reason;
    upgradeHint(s);
    if (s.autoBuild) ship.clerk?.(s);   // rail shipments S3: the rail clerk works only while the governor is on auto (2026-11-09)
  }

  // B3: when the town presses on a tier limit and can afford the next tier, say so. The upgrade itself is
  // the player's choice (town panel); towns owned by a bot clan with autoBuild upgrade on their own.
  function upgradeHint(s) {
    if (!data.tiers?.list || !upgradeCheck(s, data, state).ok) return;
    const t = tierOf(s, data), atLimit = (zones?.on(s) && Object.entries(t.cells || {}).some(([k, cap]) => zoneCells(s, data.zones.kinds[k]?.char) >= cap))
      || workerCount(s) >= t.workers || data.resources.some(r => isFull(s, data, r));
    if (!atLimit && !growing(s)) return;   // on Grow as soon as he can (2026-11-21 fix list 3)
    if (s.autoBuild && s.owner && s.owner !== 'player') {
      startUpgrade(s, data, world, state);
      s.report.next = 'Upgrading the town hall';
    } else s.report.next = `Upgrade the town hall to ${nextTier(s, data).name}: ${atLimit ? 'the town is at its tier limits' : 'the town can afford it and grows faster after'}`;
  }

  // The player's OK on a suggestion (also used by the F2.8 command): queue it and authorize it.
  function approve(sid, index) {
    const s = world.settlement(sid);
    if (!s) return false;
    init(s);
    const sg = s.suggestions[index];
    if (!sg) return false;
    const zk = zoneKind(s, sg.type);
    if (zk) { if (!zones.autoZone(s, zk, lane(s, zk)).ok) return false; s.suggestions.splice(index, 1); return true; }
    const pid = isCamp(sg.type) ? campPid(s, sg.type) : construction.queue(s.id, sg.type, null, { skip: lane(s, 'housing') });
    if (!pid) return false;
    construction.authorize(pid);
    s.suggestions.splice(index, 1);
    return pid;
  }

  // Lag fix (2026-11-23): towns are reviewed in turns, not all on the same economy tick (13 towns at once was a
  // 70-100 ms hitch every 5 s). Each town keeps its own phase (s.govPhase, 0 to reviewTicks - 1, the least used one
  // when first seen) and is still reviewed every reviewTicks economy ticks. The first town gets phase 0.
  function run() {
    const R = G.reviewTicks, towns = Object.values(f().settlements).filter(s => !s.capital);
    for (const s of towns) if (!(Number.isInteger(s.govPhase) && s.govPhase >= 0 && s.govPhase < R)) {
      const used = Array(R).fill(0);
      for (const t of towns) if (Number.isInteger(t.govPhase) && t.govPhase >= 0 && t.govPhase < R) used[t.govPhase]++;
      s.govPhase = used.indexOf(Math.min(...used));
    }
    const at = f().econTick % R;
    for (const s of towns) if (s.govPhase === at) review(s);
  }

  return { review, run, approve };
}
