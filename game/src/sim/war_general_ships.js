// Ships S9 (plan war_build/ships/ships_plan.md 1.11, war_build/ships/s9/plan.md): the general's ships. A part of the
// general's brain (sim/war_general_brain.js): it only reads the state and sends the commands a player sends.
// Numbers: frontier.json war.general.ships (placeholders). Per war and side, in the brain's memory (saved): m.sea =
// { look, worth, party: { shipId: [ids] }, land: { stage, ship, ids, at, rest } }.
// - worth(w, side): is there anything for ships to do in this war (looked at every lookSeconds): enemy targets within
//   gun range of water its ships can reach in the circle, enemy ships, or (attacker) a landing past the walls or much
//   nearer the town hall than the camp.
// - yard: the slipway goes into the camp's plan once a barracks stands (slipWanted, slipSpot); a rival's town at war
//   builds a shipyard by its harbour (yardWanted, yardCell). A player's town at war builds nothing new (2026-11-22).
// - train: byStrategy ships, one at a time, once the army has `after` troops.
// - use: warships mend at their yard, board, go at enemy ships, shell, else lie at the yard; transports land troops.
// - detached(): troops in a boarding or landing party, which the land army leaves alone.
import { waterGrid, nearestSailable, landingFor, shipPath } from './frontier/water_nav.js';
import { ringRadius, cellToWorld } from './frontier/town_grid.js';
import { crossingCellsOf } from './world_data.js';

export function createGeneralShips(game, { clan, memory, rules, strategy, campHall, pickTarget, attackA, sortieTarget = () => null }) {
  const state = game.state, F = () => game.frontier, W = () => F().data.war || {};
  const SH = () => rules().ships || {};
  const on = () => !!game.ships?.world?.terrain;
  const grid = () => waterGrid(game.ships.world);
  const now = () => state.tick ?? 0;
  const town = id => state.frontier?.settlements?.[id] || null;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const foeOf = w => w.attacker === clan ? w.defender : w.attacker;
  const live = s => !!s && s.ship && !s.dead && (s.hp ?? 1) > 0 && !s.leave && !s.rout;
  const shipsOf = (w, owner) => Object.values(state.entities).filter(s => live(s) && s.owner === owner && s.warTroop === w.id);
  const riders = s => game.ships.riders(s);
  const coming = s => Object.values(state.entities).some(u => u.boardShip === s.id && !u.dead);
  const boxOf = w => { const t = town(w.town); return t ? { x: t.x, z: t.z, r: (W().circleRadius ?? 900) - 10 } : null; };
  const range = () => (W().ships?.guns?.broadside?.range ?? 32) - (SH().shellMargin ?? 6);
  const wantOf = side => SH().byStrategy?.[strategy()]?.[side === 'attacker' ? 'attack' : 'defend'] || {};
  const sea = (w, side) => (memory(w, side).sea ||= {});
  // where a side's army starts from on land (attacker: its camp hall, defender: its town) and whether it wants to cross
  // now (the defender only while its army is out on a sortie at the camp)
  const startOf = (w, side) => side === 'attacker' ? campHall(w) : town(w.town);
  const sortie = w => memory(w, 'defender').mode === 'sortie';
  // once troops of the crossing are aboard or ashore it is seen through (the deck shut, or all of them gone), even when
  // the sortie itself is called off meanwhile: else those already over would stand cut off
  const committed = w => sortie(w) || carried(w, 'defender').size > 0 || [...(sea(w, 'defender').hut?.ids || []), ...(sea(w, 'defender').hut?.load || [])].some(id => state.entities[id] && !state.entities[id].dead);   // (a small hut party too)

  // the side's yard: the camp's built slipway, the town's built shipyard ({ x, z, b }) or null
  function yardOf(w, side) {
    if (side === 'attacker') { const b = w.camp?.buildings?.find(x => x.type === 'slipway' && x.stage === 'built'); return b ? { x: b.x, z: b.z, b } : null; }
    const t = town(w.town), b = t?.owner === clan && (t.buildings || []).find(x => x.type === 'shipyard' && x.stage === 'built');
    if (!b) return null;
    const pts = (b.cells?.length ? b.cells : [b.cell]).map(i => cellToWorld(t, i));
    return { x: pts.reduce((n, p) => n + p[0], 0) / pts.length, z: pts.reduce((n, p) => n + p[1], 0) / pts.length, b };
  }
  // where the side's ships start from: its yard, else the camp hall (attacker) or the harbour (defender)
  function baseOf(w, side) {
    const y = yardOf(w, side); if (y) return y;
    if (side === 'attacker') return campHall(w);
    const t = town(w.town), h = game.ships.world.sites?.find(x => x.id === t?.site)?.harbor;
    return h ? { x: h.x, z: h.z } : t;
  }
  // the water a ship lies at beside a point of the base (its berth), or null
  const berthBy = (w, p) => { const L = p && landingFor(grid(), p.x, p.z, 'big', { box: boxOf(w), maxR: 400 }); return L?.berth ? L : null; };

  // what the enemy has within gun range of water: [{ st, at }] nearest the base first
  function targets(w, side) {
    const S = F().structures, weights = W().morale?.weights || {}, g = grid(), box = boxOf(w), R = range();
    const mine = side === 'attacker'
      ? st => st.town === w.town && !st.camp && st.kind === 'building' && (st.type === 'town_hall' || st.military || st.type === 'shipyard' || weights[st.type])
      : st => st.camp && st.war === w.id && st.kind === 'building' && (st.type === 'camp_hall' || st.type === 'slipway' || st.military || weights[st.type]);
    const out = [];
    for (const st of S.list()) {
      if (!mine(st) || S.hpOf(st) <= 0) continue;
      const at = nearestSailable(g, st.x, st.z, 'big', R + (st.r || 0), box);
      if (at) out.push({ st, at });
    }
    const b = baseOf(w, side) || town(w.town);
    return out.sort((a, c) => dist(a.at, b) - dist(c.at, b) || (a.st.key < c.st.key ? -1 : 1));
  }
  // can ships from the base reach water spot p (cached per war and side for a lookSeconds)
  function reach(w, side, p) {
    const m = sea(w, side), key = `${Math.round(p.x)},${Math.round(p.z)}`;
    m.reach ||= {};
    if (key in m.reach) return m.reach[key];
    const from = berthBy(w, baseOf(w, side))?.berth;
    return (m.reach[key] = !!from && !!shipPath(grid(), [from.x, from.z], [p.x, p.z], { box: boxOf(w) }));
  }
  // the attacker's landing: the shore nearest the town on the side away from the camp (else the nearest at all), when
  // it lands past the walls (inside the ring) or nearer the hall than landShorter times the camp hall's distance
  function landing(w) {
    const t = town(w.town), hall = campHall(w); if (!t || !hall) return null;
    const g = grid(), box = boxOf(w), ring = ringRadius(t, F().data), d = dist(t, hall) || 1;
    const away = { x: t.x + (t.x - hall.x) / d * ring * 0.7, z: t.z + (t.z - hall.z) / d * ring * 0.7 };
    const tries = [landingFor(g, away.x, away.z, 'big', { box, maxR: ring }), landingFor(g, t.x, t.z, 'big', { box, maxR: ring + (SH().landReach ?? 250) })];
    for (const L of tries) {
      if (!L?.berth) continue;
      const near = dist(L.land, t), walled = F().structures.list().some(st => st.town === w.town && !st.camp && (st.kind === 'wall' || st.kind === 'gate'));
      if ((walled && near < ring - 10) || near < (SH().landShorter ?? 0.6) * d) return L;
    }
    return null;
  }
  // is there anything for ships to do in this war: { shell, land, foes, any }; looked at every lookSeconds
  function worth(w, side) {
    if (!on()) return { any: false };
    const m = sea(w, side), every = Math.round((SH().lookSeconds ?? 30) * 20);
    if (m.worth && now() - (m.look ?? -1e9) < every) return m.worth;
    m.look = now(); m.reach = {};
    const shell = targets(w, side).filter(o => reach(w, side, o.at)).slice(0, 8).map(o => o.st.key);
    const L = side === 'attacker' ? landing(w) : null, land = L && reach(w, side, L.berth) ? { land: L.land, berth: L.berth } : null;
    const foes = shipsOf(w, foeOf(w)).length, hut = hutAcross(w, side);
    return (m.worth = { shell, land, foes, hut, any: !!(shell.length || land || foes || hut) });
  }

  // ---- yards --------------------------------------------------------------------------------------------------------
  // the camp's plan takes a slipway (after a barracks stands) while ships have work and the strategy trains any
  function slipWanted(w) {
    if (!w.camp?.buildings?.some(b => b.type === 'barracks' && b.stage === 'built')) return false;
    if (w.camp.buildings.some(b => b.type === 'slipway')) return false;   // (a ruin is rebuilt in place by the plan's ruin rule)
    return Object.values(wantOf('attacker')).some(n => n > 0) && worth(w, 'attacker').any;
  }
  // a spot for it: on the shore nearest the camp hall (rings round the nearest landable shore), never in the town ring
  function slipSpot(w) {
    const War = F().war, hall = campHall(w), t = town(w.town), g = grid(), box = boxOf(w);
    const starts = [hall, { x: (hall.x + t.x) / 2, z: (hall.z + t.z) / 2 }].map(p => landingFor(g, p.x, p.z, 'big', { box, maxR: 600 })?.land).filter(Boolean);
    for (const p of starts) for (const r of [0, 8, 16, 24, 32]) for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = k * Math.PI / 6, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (War.campCheck(w.id, 'slipway', { x, z })?.ok) return { x: Math.round(x), z: Math.round(z) };
    }
    return null;
  }
  // a rival's town at war: a shipyard while ships have work (one; the town must have water for it)
  function yardWanted(s, w) {
    if (!state.clans[clan]?.bot || w.defender !== clan || s.id !== w.town) return false;
    if ((s.buildings || []).some(b => b.type === 'shipyard') || (s.projects || []).some(p => p.type === 'shipyard')) return false;
    return Object.values(wantOf('defender')).some(n => n > 0) && worth(w, 'defender').any;
  }
  // the town grid cell for it, nearest the harbour (as the dev save places one)
  const yardMiss = new Map();   // town id -> tick of a search that found no cell (a 400-cell search is not run again for yardRetrySeconds)
  function yardCell(s) {
    const P = F().modules.find(x => x.name === 'placement')?.placement; if (!P || !s.grid) return null;
    if (now() - (yardMiss.get(s.id) ?? -1e9) < Math.round((SH().yardRetrySeconds ?? 300) * 20)) return null;
    const h = game.ships.world.sites?.find(x => x.id === s.site)?.harbor || s, n = s.grid.n;
    const cells = [...Array(n * n).keys()].map(i => { const [x, z] = cellToWorld(s, i); return { i, d: Math.hypot(x - h.x, z - h.z) }; }).sort((a, b) => a.d - b.d || a.i - b.i).slice(0, 400);
    for (const { i } of cells) if (P.check(s, { kind: 'shipyard', cells: [i] }).ok) return i;
    yardMiss.set(s.id, now());
    return null;
  }

  // ---- training -----------------------------------------------------------------------------------------------------
  // one ship at a time at the yard, up to the strategy's count of each, once the army has `after` troops
  function train(out, cmd, w, side, army) {
    const y = yardOf(w, side); if (!y || !worth(w, side).any || army < (SH().after ?? 6)) return;
    if ((y.b.queue || []).length) return;
    const want = { ...wantOf(side) }, have = {}, m = sea(w, side);
    // crossing by strategy (2026-12-04): a whole-army landing wants a hold for every troop, armyShipsMost at most, transports first
    const wholeArmy = !!worth(w, side).hut && crossing(w, side, m) === 'army';
    if (wholeArmy) want.transport = Math.max(want.transport || 0, Math.min(SH().armyShipsMost ?? 3, Math.ceil(army / (W().ships?.kinds?.transport?.hold ?? 12))));
    for (const s of shipsOf(w, clan)) have[s.warUnit] = (have[s.warUnit] || 0) + 1;
    const UD = W().units || {}, War = F().war;
    if (side === 'defender' && worth(w, side).hut) want.transport = Math.max(want.transport || 0, strategy() === 'raider' ? 2 : 1);   // the defender's crossing (2026-12-04)
    const order = Object.keys(want).filter(u => (have[u] || 0) < want[u] && (u !== 'transport' || (side === 'attacker' && worth(w, side).land) || worth(w, side).hut))
      .sort((a, b) => (wholeArmy ? (a === 'transport' ? -1 : 0) - (b === 'transport' ? -1 : 0) : 0) || (have[a] || 0) / want[a] - (have[b] || 0) / want[b] || (a === 'warship' ? -1 : 1));
    const unit = order[0]; if (!unit) return;
    const cost = War.ryoOf(clan, unit), wood = UD[unit]?.timber || 0, slots = UD[unit]?.slots ?? 1;
    if (side === 'attacker') {
      const tv = War.troopView(w.id); if (!tv || tv.cap - tv.troops - tv.queued < slots) return;
      if ((w.camp.chest || 0) < cost || (w.camp.stock?.timber || 0) < wood) return;
      out.push(cmd({ action: 'campTrain', war: w.id, building: y.b.id, unit, count: 1 }));
    } else {
      const v = War.defense.view(w.id), t = town(w.town); if (!v || v.cap - v.troops - v.queued < slots) return;
      if (v.chest < cost || (t.stock?.timber || 0) < wood) return;
      out.push(cmd({ action: 'townTrain', war: w.id, building: y.b.id, unit, count: 1 }));
    }
  }

  // ---- parties -------------------------------------------------------------------------------------------------------
  // troops in a boarding or landing party of this clan (the land army leaves them alone)
  function detached(mem) {
    const out = new Set();
    for (const sides of Object.values(mem.wars || {})) for (const m of Object.values(sides || {})) {
      for (const ids of Object.values(m.sea?.party || {})) for (const id of ids) out.add(id);
      for (const id of m.sea?.land?.ids || []) out.add(id);
      for (const id of Object.values(m.sea?.keeper || {})) out.add(id);   // P7: the troop at a swing bridge's winch
      for (const ids of Object.values(m.sea?.guard || {})) for (const id of ids) out.add(id);   // P7 step 3: a winch hut's guard
      for (const id of [...(m.sea?.hut?.ids || []), ...(m.sea?.hut?.keep || []), ...(m.sea?.hut?.load || [])]) out.add(id);   // rung B: the hut landing party (its load too: one just stepped ashore is no other hut's guard)
      for (const id of m.sea?.ferry || []) out.add(id);   // troops carried over, fighting from their landing
      for (const o of m.sea?.fleet?.ships || []) for (const id of o.load || []) out.add(id);   // a whole-army landing's loads
    }
    return out;
  }
  const fitsHold = (u, w) => { const N = W().ships?.notAboard || {}; return u.warTroop === w.id && u.owner === clan && !u.dead && !u.downed && !u.ship && !u.aboard && !u.boardShip && !u.garrison && u.place === 'world' && u.type !== 'hero' && !(N.types || []).includes(u.type) && !(N.groups || []).includes(W().units?.[u.warUnit]?.group); };
  // pick up to n troops of the land army nearest p (not already in a party)
  function pick(w, n, p, taken) {
    return Object.values(state.entities).filter(u => fitsHold(u, w) && !taken.has(u.id)).sort((a, b) => dist(a, p) - dist(b, p) || (a.id < b.id ? -1 : 1)).slice(0, n);
  }
  // the land army's troops a landing may take: all of them while it gathers, else those not in the push's wave
  const free = (w, army, taken) => Object.values(state.entities).filter(u => fitsHold(u, w) && !taken.has(u.id) && !(army.mode === 'push' && army.wave?.includes(u.id)));
  const shoreOf = s => game.ships.shoreOf(s);
  const goTo = (out, order, s, p, kind = 'move') => {
    const o = s.sorder || {};
    if (dist(s, p) < 12 && (o.kind || 'stay') === 'stay') return;   // there already
    if (Number.isFinite(o.x) && Math.hypot(o.x - p.x, o.z - p.z) < 12 && ['move', 'attackmove', 'land'].includes(o.kind)) return;
    out.push(order({ kind, units: [s.id], x: Math.round(p.x), z: Math.round(p.z) }));
  };

  // ---- use ------------------------------------------------------------------------------------------------------------
  // each review: every ship of the side its order. army: the land army's state for the landing ({ mode, count })
  function use(out, cmd, order, w, side, mem, army = {}) {
    if (!on()) return;
    bridges(out, cmd, order, w, side, mem);   // P7 swing bridges
    const mine = shipsOf(w, clan);
    if (!mine.length) {   // no ships left: what they carried is over, the landed fight on
      const m0 = sea(w, side);
      if (!m0.hutAim) {   // nothing to cross for any more: everyone carried over is the army's again
        m0.ferry = []; delete m0.raidLed;
        if (m0.fleet) Object.assign(m0.fleet, { landed: [], wave: 0 });
        if (m0.hut) Object.assign(m0.hut, { ids: [], keep: [] });
      } else if (m0.ferry?.length) fight(out, order, w, m0.ferry, side);
      if (m0.land?.stage === 'ashore') fight(out, order, w, m0.land.ids || [], side);
      if (m0.fleet) Object.assign(m0.fleet, { stage: 'none', ships: [], back: [] });
      if (m0.hut?.ship) { const sunk = ['load', 'sail'].includes(m0.hut.stage);   // its last ship went down with the party: the try counts
        Object.assign(m0.hut, { stage: m0.hut.stage === 'ashore' ? 'ashore' : 'none', ship: null, load: [] }); if (sunk) m0.hut.tries = (m0.hut.tries || 0) + 1; }
      if (m0.land?.ship) Object.assign(m0.land, { ship: null, stage: m0.land.stage === 'ashore' ? 'ashore' : 'none' });
      return;
    }
    const m = sea(w, side), val = worth(w, side), foe = foeOf(w), G = SH();
    const base = baseOf(w, side), home = berthBy(w, base);
    const foes = shipsOf(w, foe);
    const taken = detached(mem);
    m.party ||= {};
    for (const [id, ids] of Object.entries(m.party)) { const s = state.entities[id]; m.party[id] = live(s) ? ids.filter(u => state.entities[u] && !state.entities[u].dead && (state.entities[u].aboard === s.id || state.entities[u].boardShip === s.id)) : []; if (!m.party[id].length) delete m.party[id]; }
    {   // crossing a river by the strategy (the defender: while its army is out on a sortie, 2026-12-04)
      const way = crossing(w, side, m);
      // Raider: the diversion is the landing (landStep) while the hut is wanted; the hut party waits for it
      const raid = way === 'raid' && m.hutAim ? raidSpot(w, side, m, m.hutAim) : null, L0 = m.land?.stage;
      // m.raidLed: when this crossing's diversion stood ashore (its own mark: the landing's own times outlive a crossing)
      if (!m.hutAim) delete m.raidLed;
      const lead = !raid || (m.raidLed != null && now() - m.raidLed >= Math.round((SH().raidLeadSeconds ?? 30) * 20));   // (whether or not the diversion still stands: it drew them off)
      hutStep(out, cmd, order, w, m, mine, home, val, taken, way, lead);
      // (a fleet under way when the way changes, the strategy set anew or the tries forgotten, is let go and put off, not left)
      if (way === 'army' || m.fleet) armyStep(out, cmd, order, w, side, m, mine, home, val, side === 'attacker' ? army.mode === 'push' || !!army.spent : sortie(w), taken, way === 'army');
      for (const id of [...(m.hut?.ids || []), ...(m.hut?.load || []), ...(m.ferry || []), ...(m.fleet?.ships || []).flatMap(o => o.load || [])]) taken.add(id);
      if (raid) { landStep(out, cmd, order, w, m, mine, home, { ...val, land: raid }, { mode: 'push', party: SH().raidParty ?? 6 }, taken, side); if (m.land?.stage === 'ashore') m.raidLed ??= now(); }
      else if (side === 'attacker' || m.land?.stage && m.land.stage !== 'none') landStep(out, cmd, order, w, m, mine, home, side === 'attacker' ? val : { ...val, land: null }, army, taken, side);
      // the diversion was lost (ashore, or its ship on the way) and the deck is not shut
      if (raid && ['wait', 'sail', 'ashore'].includes(L0) && m.land?.stage === 'none') m.raidFails = (m.raidFails || 0) + 1;
    }
    if (m.ferry?.length) fight(out, order, w, m.ferry, side);
    // warships go with a whole-army landing while it sails, and lie off its shore while the landed troops fight
    const escort = m.fleet?.stage === 'sail' ? m.fleet.ships.find(o => o.to)?.to : null, beach = (m.ferry?.length && m.fleet?.to) || null;
    const escortAt = escort && berthBy(w, escort)?.berth, beachAt = !escortAt && beach && berthBy(w, beach)?.berth;
    const loadTicks = Math.round((G.loadSeconds ?? 60) * 20);
    m.mend ||= {}; m.partyAt ||= {};
    for (const id of Object.keys(m.mend)) if (!live(state.entities[id])) delete m.mend[id];
    for (const id of Object.keys(m.partyAt)) if (!m.party[id]) delete m.partyAt[id];
    for (const s of mine) {
      if (s.locked || s.board || s.sorder?.kind === 'unload') continue;   // in a boarding, or unloading
      if (coming(s) && now() - (m.partyAt[s.id] ?? now()) <= loadTicks) continue;   // taking its party on (a late one is left behind when it sails)
      if (m.land?.ship === s.id || m.hut?.ship === s.id || inFleet(m, s.id)) continue;   // the landing ships (landStep, hutStep, armyStep)
      const hurt = (s.hp ?? 1) < (s.maxHp ?? 1) * (G.mendBelow ?? 0.5), healed = (s.hp ?? 1) >= (s.maxHp ?? 1) * (G.mendTo ?? 0.9);
      if (hurt && yardOf(w, side)) m.mend[s.id] = true; else if (healed) delete m.mend[s.id];
      if (m.mend[s.id] && home) { if (dist(s, home.berth) > 15) goTo(out, order, s, home.berth); continue; }   // it lies at the yard and mends
      if (s.warUnit !== 'warship') { if (home && dist(s, home.berth) > 40) goTo(out, order, s, home.berth); continue; }
      // board a weakened enemy ship when its hold is clearly stronger (plan 1.7: generals board only so)
      const Bd = game.ships.boarding, edge = W().ships?.boarding?.generalEdge ?? 1.5;
      if (riders(s).length && Bd.canBoard(s)) {
        const t = foes.filter(x => { const p = Bd.preview(s, x); return p && p.weakened && p.room && p.ours >= edge * Math.max(1, p.theirs); }).sort((a, b) => dist(a, s) - dist(b, s) || (a.id < b.id ? -1 : 1))[0];
        if (t) { out.push(cmd({ type: 'special', ability: 'board', units: [s.id], x: Math.round(t.x * 100) / 100, z: Math.round(t.z * 100) / 100 })); continue; }
      }
      // a boarding party aboard while the enemy has ships: taken on at the yard's shore
      if (foes.length && !riders(s).length && !m.party[s.id] && shoreOf(s)) {
        const p = pick(w, Math.min(G.boardParty ?? 3, game.ships.holdOf(s)), shoreOf(s), taken);
        if (p.length) { m.party[s.id] = p.map(u => u.id); m.partyAt[s.id] = now(); p.forEach(u => taken.add(u.id)); out.push(cmd({ type: 'ship', action: 'board', ship: s.id, units: m.party[s.id] })); continue; }
      }
      // enemy ships: go at the nearest (the guns fire on their own, ships first)
      const f = foes.sort((a, b) => dist(a, s) - dist(b, s) || (a.id < b.id ? -1 : 1))[0];
      if (f) { goTo(out, order, s, f, 'attackmove'); continue; }
      if (escortAt) { goTo(out, order, s, escortAt, 'attackmove'); continue; }
      // shell: the nearest target in range of water (the yard and the towers that can sink it are on that list too)
      const S = F().structures, list = val.shell.map(k => S.find?.(k)).filter(st => st && S.hpOf(st) > 0);
      const tg = list.map(st => ({ st, at: nearestSailable(grid(), st.x, st.z, 'big', range() + (st.r || 0), boxOf(w)) })).filter(o => o.at).sort((a, b) => dist(a.at, s) - dist(b.at, s) || (a.st.key < b.st.key ? -1 : 1))[0];
      if (tg) { goTo(out, order, s, tg.at, 'attackmove'); continue; }
      if (beachAt) { goTo(out, order, s, beachAt, 'attackmove'); continue; }   // off the landing while its troops fight
      if (home && dist(s, home.berth) > 40) goTo(out, order, s, home.berth);   // else it lies by the yard
    }
  }

  // ---- swing bridges (P7, sim/frontier/swing_bridges.js) ----------------------------------------------------------------
  // While ships are in play, one troop stands at the winch hut of each swing bridge in the war circle. The general
  // opens it for its own ships and shuts it against the enemy's (both have ships: open while it has at least as many).
  // A hold the player set by hand is left alone (the swing module refuses the general's order too).
  // Step 3 rung A (2026-12-04, "prioritize holding the winch hut while/if they are staging an attack"): an
  // attacker whose army's walking way from its camp to the town crosses a bridge, or who has no walking way at all,
  // keeps that bridge shut (walkable) and guards its hut with ships.hutGuard troops that can walk there; its army comes
  // over when the deck is shut. This wins over letting its own ships through.
  const onWay = (pts, from, v) => { let p = from; for (const q of pts) { const dx = q[0] - p.x, dz = q[1] - p.z, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((v.x - p.x) * dx + (v.z - p.z) * dz) / l2));
    if (Math.hypot(p.x + dx * t - v.x, p.z + dz * t - v.z) <= (SH().hutWayReach ?? 60)) return true; p = { x: q[0], z: q[1] }; } return false; };
  // 2026-12-04 ("we dont want them traipsing half way around the map to get to me"): for a general a walking way
  // counts only while it stays inside the war circle (its coarse route points, circleRadius plus circleSlack)
  const inCircle = (w, r) => { const t = w && town(w.town), R = (W().circleRadius ?? 900) + (SH().circleSlack ?? 50); return !!r && (!t || (r.points || []).every(([x, z]) => Math.hypot(x - t.x, z - t.z) <= R || (F().war?.warsAt?.(x, z) || []).includes(w))); };
  // 2026-12-04 (asked "count a long way round inside the war circle as a walking way?", answered "cap it by length"):
  // while a swing bridge the army needs is not shut (shut, it would give a way or a much shorter one: wayNeeds), a
  // general's walking way longer than wayDetourMost times the straight distance plus wayDetourSlack does not count
  // either. So it holds or takes that bridge, or crosses by ship, and does not walk round by another crossing. With no
  // such bridge every way inside the circle counts as before (a long way that is simply the land's is still walked).
  const capMemo = new Map();
  function capOn(w) {
    const SW = F().swing; if (!SW || !game.areas?.route) return false;
    const c = capMemo.get(w.id); if (c && now() - c.at < 40) return c.on;
    capMemo.set(w.id, { at: now(), on: false });   // (wayNeeds asks routes itself: no cap while it does)
    const list = SW.list().filter(v => v && (F().war?.warsAt?.(v.hut.x, v.hut.z) || []).includes(w)), open = list.filter(v => v.turn > 0);
    const on = open.length > 0 && (need => open.some(v => need.has(v.id)))(wayNeeds(w, list));
    capMemo.set(w.id, { at: now(), on });
    return on;
  }
  // does the way r from a to b count as a walking way for this war's generals? (the war circle, then the length cap;
  // an end that is itself outside the circle is not held to the circle: it could never walk back in)
  function counts(w, r, a, b) {
    if (!r) return false;
    const t = w && town(w.town); if (!t) return true;
    const R = (W().circleRadius ?? 900) + (SH().circleSlack ?? 50), inside = (x, z) => Math.hypot(x - t.x, z - t.z) <= R || (F().war?.warsAt?.(x, z) || []).includes(w);
    if (inside(a.x, a.z) && inside(b.x, b.z) && !(r.points || []).every(([x, z]) => inside(x, z))) return false;
    if (!capOn(w)) return true;
    let len = 0, p = [a.x, a.z]; for (const q of r.points || []) { len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
    return len <= Math.hypot(b.x - a.x, b.z - a.z) * (SH().wayDetourMost ?? 2.5) + (SH().wayDetourSlack ?? 200);
  }
  const walkTo = (u, p, w = null) => { if (!game.areas?.route) return true; const r = game.areas.route(u.x, u.z, p.x, p.z); return !!r && (!w || counts(w, r, u, p)); };
  const armyNeeds = (w, side, list) => side === 'attacker' ? wayNeeds(w, list) : new Set();
  // the bridges the attacker's walking way from its camp to the town needs (either general asks: the attacker to hold
  // them shut, the defender to keep them swung away)
  function wayNeeds(w, list) {
    if (!game.areas?.route) return new Set();
    const from = campHall(w), to = town(w.town); if (!from || !to) return new Set();
    const A = game.areas, r0 = A.route(from.x, from.z, to.x, to.z, true), r = inCircle(w, r0) ? r0 : null, need = new Set(), geo = F().swing.bridges();   // fresh: the costs are compared
    for (const v of list) {
      if (!(v.turn > 0)) { if (r && onWay(r.points, from, v)) need.add(v.id); continue; }   // shut: needed when its way crosses it
      // not shut: would the way be there, or much shorter, with it shut? (the route map is asked with it shut, then put back)
      const b = geo.find(x => x.id === v.id), cells = b && A.setCrossing ? crossingCellsOf(game.ships.world, b.index) : null;
      if (!cells?.length) { if (!r) need.add(v.id); continue; }
      const opened = A.setCrossing(cells, true);   // only what was taken out goes back out
      let r2 = null; try { r2 = A.route(from.x, from.z, to.x, to.z, true); if (!inCircle(w, r2)) r2 = null; } finally { if (opened) A.setCrossing(cells, false); }
      if (r2 && (!r || r2.cost < r.cost * (SH().hutDetour ?? 0.7))) need.add(v.id);
    }
    return need;
  }
  // Retaking a held hut (2026-12-04, "he tries to send attackers to take it back if they are holding it?"): the
  // enemy stands at a hut the army needs. The guard grows to hutEdge times their number (a hero counts three; at least
  // hutGuard, at most hutGuardMost), gathers hutRallyOut back along the way from the camp, and goes in together once
  // most of it is there and it is at least as many as they are (or after hutRallySeconds, if it is). Cut down to under
  // half, the rest fall back and it gathers again. Before, it sent hutGuard at a time whatever stood there.
  const foesAt = (w, p) => { const foe = foeOf(w), R = SH().hutFoeReach ?? 25; let n = 0;
    for (const u of Object.values(state.entities)) if (u.owner === foe && !u.dead && !u.downed && u.place === 'world' && !u.ship && !u.inShip && !u.garrison && !u.worker && u.type !== 'horse' && Math.hypot(u.x - p.x, u.z - p.z) <= R) n += u.type === 'hero' ? 3 : 1;
    return n; };
  // a spot hutRallyOut short of the hut on the walking way from the camp hall (null: no such way, they go straight in)
  function rallyPoint(w, hut, side = 'attacker') {
    const hall = side === 'attacker' ? campHall(w) : town(w.town), r = hall && game.areas?.route?.(hall.x, hall.z, hut.x, hut.z); if (!r) return null;
    const back = SH().hutRallyOut ?? 60, pts = [[hall.x, hall.z], ...(r.points || []), [hut.x, hut.z]];
    // the spot d back along the way (the way's points are coarse, so each try is asked for a real walk to the hut and
    // must lie out of the holders' sight: idle troops spot 20); further back each try, the camp hall at the last
    const along = d => { let left = d; for (let i = pts.length - 1; i > 0; i--) { const [ax, az] = pts[i], [bx, bz] = pts[i - 1], l = Math.hypot(bx - ax, bz - az); if (l >= left) return { x: ax + (bx - ax) * left / (l || 1), z: az + (bz - az) * left / (l || 1) }; left -= l; } return { x: hall.x, z: hall.z }; };
    const c = [1, 1.5, 2, 3, 1e9].map(k => along(back * k)).find(q => Math.hypot(q.x - hut.x, q.z - hut.z) >= back * 0.75 && walkTo(q, hut, w));
    return c ? { x: Math.round(c.x), z: Math.round(c.z) } : null;
  }
  // The defender's hut plan (2026-12-04, "do defenders also have an overall strategy?"; a hut on the attacker's
  // bank is left alone: "it cant really run all the way around"): a bridge the attacker's army needs whose winch hut is
  // on the town's own bank (a walk from the town to the hut with that deck swung away, not a long way round) is kept swung away, so the
  // army cannot walk over, and its hut is guarded by hutGuard troops. It is shut only while the town's own army is out on
  // a sortie at the camp, and hutHomeSeconds after, so they can come home. The enemy at the hut: a retake as the
  // attacker's (hutEdge times their number, gathered short of it on the way from the town), with at most hutDefendShare
  // of its troops in the field; when that is fewer than stand there it does not contest the hut.
  function ownBank(w, m, v) {
    const t = town(w.town), A = game.areas; if (!t || !A?.route) return false;
    const B = (m.bank ||= {}), c = B[v.id];
    if (c && now() - c.at < Math.round((SH().lookSeconds ?? 30) * 20)) return c.ok;
    // the town's walk to the hut with the deck swung away (away) and with it shut (over): its own bank when there is a
    // walk without the deck and the deck would not make it much shorter (hutDetour; a long way round is the far bank)
    const b = F().swing.bridges().find(x => x.id === v.id), cells = b && A.setCrossing ? crossingCellsOf(game.ships.world, b.index) : null;
    let ok = false;
    if (cells?.length) {
      const h0 = A.route(t.x, t.z, v.hut.x, v.hut.z, true), here = inCircle(w, h0) ? h0 : null, flip = A.setCrossing(cells, !(v.turn > 0) ? false : true);
      let other = null; try { other = A.route(t.x, t.z, v.hut.x, v.hut.z, true); if (!inCircle(w, other)) other = null; } finally { if (flip) A.setCrossing(cells, v.turn > 0 ? false : true); }
      const away = v.turn > 0 ? here : other, over = v.turn > 0 ? other : here;
      ok = !!away && !(over && over.cost < away.cost * (SH().hutDetour ?? 0.7));
    }
    B[v.id] = { at: now(), ok };
    return ok;
  }
  function bridges(out, cmd, order, w, side, mem) {
    const SW = F().swing; if (!SW) return;
    const t = town(w.town); if (!t) return;
    const m = sea(w, side), reach = W().swingBridge?.winchReach ?? 8;
    const mine = shipsOf(w, clan).length, foes = shipsOf(w, foeOf(w)).length;
    m.keeper ||= {}; m.guard ||= {}; m.rally ||= {};
    const list = SW.list().filter(v => v && (F().war?.warsAt?.(v.hut.x, v.hut.z) || []).includes(w));   // bridges whose winch is in this war's circle
    const need = armyNeeds(w, side, list);
    const deny = new Set(); let field = 0, away = false;
    if (side === 'defender') {
      for (const id of wayNeeds(w, list)) { const v = list.find(x => x.id === id); if (!v) continue; if (ownBank(w, m, v)) deny.add(id); else if (committed(w)) need.add(id); }   // a far-bank hut: taken on a sortie (crossing by strategy)
      if (deny.size) {
        for (const u of Object.values(state.entities)) if (fitsHold(u, w)) field++;
        if (memory(w, side).mode === 'sortie') m.homeBy = now() + Math.round((SH().hutHomeSeconds ?? 90) * 20);
        away = now() < (m.homeBy || 0);
      }
    }
    m.hutAim = null;
    const walks = new Map();
    for (const v of list) {
      const id = v.id;
      const held = v.hold && v.holdBy === clan, block = deny.has(id), army = need.has(id) || block;
      if (!mine && !foes && !army) { delete m.keeper[id]; delete m.guard[id]; delete m.rally[id]; continue; }
      const want = held ? v.hold === 'open' : block ? !away : army ? false : mine && !foes ? true : foes && !mine ? false : mine >= foes;
      // the guard: troops of the land army that can walk to the hut, sent there and kept there (1 for the ships alone)
      delete m.keeper[id];
      const H = m.hut, landed = H?.bridge === id ? (H.ids || []).length : 0;   // a hut landing party all stays at the hut
      const holders = army ? foesAt(w, v.hut) : 0;   // the enemy standing at the hut
      const most = block ? Math.max(1, Math.min(SH().hutGuardMost ?? 16, Math.floor(field * (SH().hutDefendShare ?? 0.5)))) : Math.max(SH().hutGuardMost ?? 16, landed);
      let size = army ? Math.min(most, Math.max(1, SH().hutGuard ?? 3, landed, Math.ceil(holders * (SH().hutEdge ?? 1.5)))) : 1;
      if (holders) { const R = m.rally[id] ||= { at: now() }; size = R.n = Math.max(R.n || 0, size); } else delete m.rally[id];   // it does not shrink while they still stand there
      if (block) { size = Math.min(size, most); if (holders > most) { size = 0; delete m.rally[id]; } }   // the defender: never more than its share, and no fight it cannot match
      let g = (m.guard[id] || []).map(i => state.entities[i]).filter(k => k && !k.dead && !k.downed && fitsHold(k, w));
      if (g.length < size) {
        const taken = detached(mem), more = [];   // the nearest that can walk there (asked once per 16-unit square, not per troop)
        for (const u of Object.values(state.entities).filter(u => fitsHold(u, w) && !taken.has(u.id) && !g.includes(u)).sort((a, b) => dist(a, v.hut) - dist(b, v.hut) || (a.id < b.id ? -1 : 1))) {
          if (more.length >= size - g.length) break;
          const k = `${id}:${Math.floor(u.x / 16)},${Math.floor(u.z / 16)}`;
          if (!walks.has(k)) walks.set(k, walkTo(u, v.hut, w));
          if (walks.get(k)) more.push(u);
        }
        g = [...g, ...more];
      } else g = g.slice(0, size);
      if (g.length) m.guard[id] = g.map(k => k.id); else delete m.guard[id];
      if (army && !block && v.turn > 0 && !m.hutAim && startOf(w, side) && !walkTo(startOf(w, side), v.hut, w)) m.hutAim = { id, x: Math.round(v.hut.x), z: Math.round(v.hut.z) };   // rung B: no walking there from the camp, a hut landing
      // where they stand: at the hut, or (the enemy holds it) gathered short of it until they go in together
      let at = v.hut;
      if (holders && g.length && m.rally[id]) {
        let R = m.rally[id];
        if (R.go) { const left = (R.ids || []).filter(i => { const k = state.entities[i]; return k && !k.dead && !k.downed; }).length; if (left * 2 < (R.ids || []).length) R = m.rally[id] = { at: now(), n: R.n }; }   // cut down: fall back, gather again
        if (!R.go) {
          if (!('p' in R)) R.p = rallyPoint(w, v.hut, side);
          const ready = R.p ? g.filter(k => dist(k, R.p) <= 12 || dist(k, v.hut) <= reach * 2).length : g.length;
          const enough = g.length >= Math.min(holders, most), late = now() - R.at > Math.round((SH().hutRallySeconds ?? 60) * 20);
          if (!R.p || (enough && (late || ready >= Math.ceil(g.length * 0.8)))) { R.go = true; R.ids = g.map(k => k.id); }
        }
        if (!R.go) at = R.p;
      }
      const ring = g.length > 6 ? 5 : 3;
      g.forEach((k, i) => {
        const a = i / Math.max(1, g.length) * Math.PI * 2, x = Math.round((at.x + (i ? Math.cos(a) * ring : 0)) * 10) / 10, z = Math.round((at.z + (i ? Math.sin(a) * ring : 0)) * 10) / 10;
        if (Math.hypot(k.x - x, k.z - z) > reach * 0.6 && (!Number.isFinite(k.order?.x) || Math.hypot(k.order.x - x, k.order.z - z) > 2)) out.push(order({ kind: 'station', units: [k.id], x, z }));
      });
      if (!g.length || !g.some(k => dist(k, v.hut) <= reach)) continue;   // it winds only with its own man at the hut
      if (held || v.open === want) continue;
      if (v.want === want && (v.wantBy === clan || SW.atWinch(id, v.wantBy))) continue;   // being wound already (the other side asked the same and walked off: it takes the winch over)
      out.push(cmd({ action: 'bridgeWinch', bridge: id, mode: want ? 'open' : 'shut' }));
    }
  }

  // a bridge the attacker's army needs, not shut, whose winch hut nobody can walk to from the camp: { id } (worth looks)
  function hutAcross(w, side) {
    const SW = F().swing, hall = startOf(w, side); if (!SW || !hall || !game.areas?.route) return null;
    if (side === 'defender' && !committed(w)) return null;   // the defender crosses only to go for the camp
    const list = SW.list().filter(v => v && v.turn > 0 && (F().war?.warsAt?.(v.hut.x, v.hut.z) || []).includes(w));
    if (!list.length) return null;
    const need = wayNeeds(w, list), m = sea(w, side);
    for (const v of list) {
      if (!need.has(v.id) || walkTo(hall, v.hut, w) || (side === 'defender' && ownBank(w, m, v))) continue;
      const at = hutLanding(w, side, v.hut);
      if (at) return { id: v.id, ...at };
    }
    return null;
  }
  // the shore a ship lands a hut party on: on the hut's own bank (a walking way from there to the hut) and on water the
  // side's ships can reach; the nearest such shore to the hut, or null
  const hutLanding = (w, side, hut) => { const p = hutLandings(w, side, hut, 1)[0]; return p ? { x: p.x, z: p.z } : null; };
  // up to n such shores, nearest the hut first, at least 12 apart (a whole-army landing gives each ship its own)
  function hutLandings(w, side, hut, n) {
    const g = grid(), box = boxOf(w), seen = new Set(), out = [];
    for (const r of [0, 25, 50]) for (let k = 0; k < (r ? 8 : 1) && out.length < n; k++) {
      const a = k * Math.PI / 4, L = landingFor(g, hut.x + Math.cos(a) * r, hut.z + Math.sin(a) * r, 'big', { box, maxR: 120 });
      if (!L?.berth) continue;
      const key = `${Math.round(L.land.x)},${Math.round(L.land.z)}`; if (seen.has(key)) continue; seen.add(key);
      if (out.some(p => Math.hypot(p.x - L.land.x, p.z - L.land.z) < 12)) continue;
      // a berth near one already found lies on the same water: no new ship path is searched for it (a smooth step)
      if (walkTo(L.land, hut, w) && (out.some(p => Math.hypot(p.bx - L.berth.x, p.bz - L.berth.z) < 40) || reach(w, side, L.berth))) out.push({ x: Math.round(L.land.x), z: Math.round(L.land.z), bx: L.berth.x, bz: L.berth.z });
    }
    return out;
  }
  // Step 3 rungs B to D (2026-12-04, "send troops by ship to take the hut, make the bridge walkable, bring the
  // bigger force over"; "if the player retakes the hut first: try again or a larger transport invasion"). The army needs
  // a bridge that is not shut and nobody can walk to its winch hut: a transport takes hutParty troops to the shore by
  // the hut; they stay there as its guard, and the winch is turned shut once one stands at it (bridges()). The party is
  // lost (or its ship) before the deck is shut: the next try waits hutRestSeconds and takes hutPartyStep more (rung C).
  // From the hutTries-th try on it carries the army over (rung D): full holds, trip after trip; who lands past the
  // hut's guard fights from there. Shut at last: everyone is the army's again (the hut keeps its guard); the tries are
  // forgotten hutCalmSeconds later. A party the bridge no longer needs while still aboard is put off at the camp shore
  // (stage 'back': the ship stays this step's until it is empty, so no other order sails it off with them inside).
  // the party may come out of a push's wave too (that wave cannot walk to the town while the deck is not shut)
  const pool = (w, taken) => Object.values(state.entities).filter(u => fitsHold(u, w) && !taken.has(u.id));
  function hutStep(out, cmd, order, w, m, mine, home, val, taken, way = 'party', lead = true) {
    const G = SH(), H = m.hut ||= { stage: 'none', tries: 0, ids: [] }, T = k => Math.round(k * 20);
    const alive = id => state.entities[id] && !state.entities[id].dead;
    const need = m.hutAim, spot = need && val.hut?.id === need.id ? val.hut : null;   // the bridge that wants a landing; its shore (worth looks)
    m.ferry = (m.ferry || []).filter(alive);
    H.ids = (H.ids || []).filter(alive);
    let s = state.entities[H.ship];
    const rest = () => now() + T(G.hutRestSeconds ?? 60);
    const lost = () => Object.assign(H, { stage: 'none', ship: null, ids: [], load: [], keep: [], tries: H.tries + 1, rest: rest() });
    // a party still aboard goes back to the camp shore and steps off there; the ship stays this step's until it is empty
    const homeward = () => { if (home) out.push(order({ kind: 'move', units: [s.id], x: Math.round(home.land.x), z: Math.round(home.land.z), unload: true })); };
    const back = () => { Object.assign(H, { stage: 'back', load: [], keep: [], at: now() }); homeward(); };
    if (H.ship && !live(s)) { if (H.stage === 'back' || H.stage === 'ashore' || H.stage === 'none') Object.assign(H, { ship: null, stage: H.stage === 'back' ? 'none' : H.stage }); else lost(); s = null; }
    // a ship let go while someone was still walking up to it: whoever steps aboard later is put off again at the camp shore
    if (H.stray) {
      const x = state.entities[H.stray];
      if (!live(x) || (!riders(x).length && !coming(x))) delete H.stray;
      else if (home && riders(x).length && x.id !== H.ship && x.id !== m.land?.ship && !x.locked && !x.board && !['land', 'unload'].includes(x.sorder?.kind)) out.push(order({ kind: 'move', units: [x.id], x: Math.round(home.land.x), z: Math.round(home.land.z), unload: true }));
    }
    if (H.stage === 'back' && !s) Object.assign(H, { stage: 'none', ship: null });
    if (H.stage === 'back') {
      if (riders(s).length) { if (home && !['land', 'unload'].includes(s.sorder?.kind)) homeward(); return; }
      if (coming(s) && now() - H.at <= T(G.loadSeconds ?? 60)) return;   // some still walking up to it: it takes them on and puts them off again
      if (coming(s)) H.stray = s.id;
      Object.assign(H, { stage: 'none', ship: null }); return;
    }
    if (!need) {   // the deck is shut, or the army no longer needs it: the party and the carried troops are the army's again (the hut keeps its guard, bridges())
      const riding = s && ['load', 'sail'].includes(H.stage) && (riders(s).length || coming(s));
      Object.assign(H, { ids: [], keep: [] }); m.ferry = []; H.calm ??= now();
      if (riding) back(); else Object.assign(H, { stage: 'none', ship: null, load: [] });
      return;
    }
    // the tries are remembered for hutCalmSeconds after the deck was shut (the hut retaken soon after: the bigger party comes back, rung C)
    if (H.calm != null) { if (now() - H.calm > T(G.hutCalmSeconds ?? 600)) { H.tries = 0; m.raidFails = 0; if (m.fleet) m.fleet.tries = 0; } delete H.calm; }
    // the whole army crosses instead (armyStep): a party on its way goes home, one ashore stays the hut's guard
    if (way === 'army') { if (['dock', 'load', 'sail'].includes(H.stage)) { if (s && (riders(s).length || coming(s))) back(); else Object.assign(H, { stage: 'none', ship: null, load: [] }); } return; }
    if (H.stage === 'ashore') {
      if (!H.ids.length) { lost(); return; }   // the party is gone and the deck is not shut
      // ashore a long while and none of them near the hut (cut off from it): the try counts, they stay its guard
      if (now() - (H.at ?? now()) > T(G.hutSailSeconds ?? 240) && !H.ids.some(id => dist(state.entities[id], need) <= 40)) lost();
      return;
    }
    if (H.stage === 'none') {
      if (now() < (H.rest ?? 0) || !home || !spot || !lead) return;   // (a Raider's hut party waits for its diversion)
      s = mine.filter(x => x.warUnit === 'transport' && x.id !== m.land?.ship && !inFleet(m, x.id) && !x.locked && !x.board && !riders(x).length).sort((a, b) => dist(a, home.berth) - dist(b, home.berth) || (a.id < b.id ? -1 : 1))[0];
      if (!s || pool(w, taken).length < 2) return;
      if (H.bridge !== spot.id) H.ids = [];   // another bridge now: the old party is the army's again
      Object.assign(H, { stage: 'dock', ship: s.id, bridge: spot.id, to: { x: spot.x, z: spot.z }, at: now(), keep: [], load: [] });
    }
    if (H.stage === 'dock') {
      if (!shoreOf(s)) { if (now() - H.at > T(G.landWaitSeconds ?? 120)) Object.assign(H, { stage: 'none', ship: null, rest: rest() }); else goTo(out, order, s, home?.berth || s); return; }
      const hold = game.ships.holdOf(s), n = Math.min(hold, (G.hutParty ?? 4) + H.tries * (G.hutPartyStep ?? 2));
      const p = pool(w, taken).sort((a, b) => dist(a, shoreOf(s)) - dist(b, shoreOf(s)) || (a.id < b.id ? -1 : 1)).slice(0, n);
      if (p.length < 2) { Object.assign(H, { stage: 'none', ship: null }); return; }
      H.load = p.map(u => u.id); H.stage = 'load'; H.at = now();
      out.push(cmd({ type: 'ship', action: 'board', ship: s.id, units: H.load }));
      return;
    }
    if (H.stage === 'load') {
      const aboard = H.load.filter(id => state.entities[id]?.aboard === s.id), walking = H.load.filter(id => state.entities[id]?.boardShip === s.id);
      if (walking.length && now() - H.at <= T(G.loadSeconds ?? 60)) return;
      H.load = aboard;   // those who did not make it go back to the army
      if (!aboard.length) { Object.assign(H, { stage: 'none', ship: null, rest: rest() }); return; }
      H.stage = 'sail'; H.at = now();
      out.push(order({ kind: 'move', units: [s.id], ...H.to, unload: true }));   // a spot on land: it sails to the shore there and they step off
      return;
    }
    if (H.stage === 'sail') {
      if (riders(s).length) {
        if (now() - H.at > T(G.hutSailSeconds ?? 240)) { const id = H.ship; lost(); H.ship = id; back(); return; }   // no way there by water: home again, and the try counts
        if (!['land', 'unload'].includes(s.sorder?.kind)) out.push(order({ kind: 'move', units: [s.id], ...H.to, unload: true }));
        return;
      }
      // ashore: they are the hut's guard
      H.ids = (H.load || []).filter(alive);
      m.guard ||= {}; m.guard[H.bridge] = [...new Set([...(m.guard[H.bridge] || []), ...H.ids])];   // bridges() stations them round the hut
      for (const k of Object.keys(m.guard)) if (k !== H.bridge) m.guard[k] = m.guard[k].filter(id => !H.ids.includes(id));   // (one hut's guard only)
      Object.assign(H, { stage: 'ashore', ship: null, load: [], keep: [], at: now() });
      if (home) goTo(out, order, s, home.berth);   // back to the camp shore for the next
    }
  }

  // ---- crossing by strategy (2026-12-04, "make lots of transports and move all the troops by transport then take the
  // hut and attack the city"; "idk if its good to always have it do one thing") -------------------------------------
  // How a general crosses to a hut it cannot walk to: Siege the whole army by transports ('army'); Rush the small hut
  // party (hutStep, 'party'); any of them the whole army once hutTries parties are lost (this replaced the single-ship
  // ferry, rung D).
  function crossing(w, side, m) {
    const most = SH().hutTries ?? 3;
    if (strategy() === 'siege' || (m.hut?.tries || 0) >= most || (m.raidFails || 0) >= most) return 'army';
    return strategy() === 'raider' ? 'raid' : 'party';
  }
  // Raider (2026-12-04): a diversion lands away from the hut first, at what the Raider goes for on that bank (its
  // targets: the station, workers); the hut party follows raidLeadSeconds after it is ashore. The shore: on the hut's
  // bank, at least raidAway from the hut, reachable by water, nearest the target (rings round it). null: no diversion.
  function raidSpot(w, side, m, hut) {
    const R = m.raidAt; if (R && R.hut === `${hut.x},${hut.z}` && now() - R.at < Math.round((SH().lookSeconds ?? 30) * 20)) return R.spot;
    const g = grid(), box = boxOf(w), away = SH().raidAway ?? 150, t = town(w.town);
    let p = null;
    if (side === 'attacker') { const tg = t && pickTarget(w, attackA(), t); p = tg?.st || tg?.unit || null; }
    else { const S = F().structures, line = S.list().filter(st => st.camp && st.war === w.id && (st.type === 'rail_section' || st.type === 'camp_station') && S.hpOf(st) > 0);   // the defender: the camp's supply line (as its line raid), else the camp hall
      p = line.sort((a, b) => (a.type === 'rail_section' ? 0 : 1) - (b.type === 'rail_section' ? 0 : 1) || dist(a, t) - dist(b, t) || (a.key < b.key ? -1 : 1))[0] || campHall(w); }
    let spot = null;
    if (p) for (const r of [0, 40, 80]) { for (let k = 0; k < (r ? 8 : 1) && !spot; k++) {
      const a = k * Math.PI / 4, L = landingFor(g, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 'big', { box, maxR: 120 });
      if (L?.berth && dist(L.land, hut) >= away && walkTo(L.land, hut, w) && reach(w, side, L.berth)) spot = { land: { x: Math.round(L.land.x), z: Math.round(L.land.z) }, berth: L.berth };
    } if (spot) break; }
    m.raidAt = { hut: `${hut.x},${hut.z}`, at: now(), spot };
    return spot;
  }
  const inFleet = (m, id) => !!m.fleet && ((m.fleet.ships || []).some(o => o.id === id) || (m.fleet.back || []).includes(id));
  // troops of a whole-army landing that are aboard or ashore, as a Set of ids (the brain keeps them in its push)
  function carried(w, side) {
    const m = sea(w, side), F = m.fleet, out = new Set(); if (!F) return out;
    for (const id of [...(F.ships || []).flatMap(o => o.load || []), ...(m.ferry || []), ...(F.landed || [])]) { const u = state.entities[id]; if (u && !u.dead) out.add(id); }
    return out;
  }
  // The whole-army landing: once the army is ready (attacker: pushing or spent), every idle transport docks at the
  // yard's shore and takes a full hold, they sail together (each to its own shore by the hut where there are enough,
  // warships alongside), and on landing the first hutGuard are the hut's guard (bridges() winds the deck shut) while
  // the rest fight from there. More troops at the camp: the ships go back for them, trip after trip. Everyone landed
  // is lost before the deck is shut: a try counts and the next waits hutRestSeconds. Deck shut or no longer needed:
  // loads still aboard are put off at the yard's shore and everyone is the army's again.
  function armyStep(out, cmd, order, w, side, m, mine, home, val, ready, taken, active = true) {
    const G = SH(), T = k => Math.round(k * 20), F = m.fleet ||= { stage: 'none', ships: [], back: [], landed: [], tries: 0 };
    const alive = id => state.entities[id] && !state.entities[id].dead;
    // ships let go with someone aboard or walking up: put off at the yard's shore, held until empty
    F.back = (F.back || []).filter(id => { const s = state.entities[id]; if (!live(s)) return false;
      if (riders(s).length) { if (home && !['land', 'unload'].includes(s.sorder?.kind)) out.push(order({ kind: 'move', units: [id], x: Math.round(home.land.x), z: Math.round(home.land.z), unload: true })); return true; }
      return coming(s); });
    F.ships = (F.ships || []).filter(o => live(state.entities[o.id]));   // a ship sunk on the way takes its load with it
    F.landed = (F.landed || []).filter(alive);
    const need = active ? m.hutAim : null, spot = need && val.hut?.id === need.id ? val.hut : null;
    const letGo = () => { for (const o of F.ships) { const s = state.entities[o.id]; if (!o.done && (riders(s).length || coming(s))) F.back.push(o.id); } Object.assign(F, { stage: 'none', ships: [] }); };
    if (!need) { letGo(); Object.assign(F, { landed: [], wave: 0 }); return; }   // the deck is shut (the hut keeps its guard) or not needed
    if (F.bridge && F.bridge !== need.id) { letGo(); Object.assign(F, { landed: [], wave: 0 }); }
    // the hut's guard keeps hutGuard while landed troops are there to fill it (the nearest of those fighting)
    if (F.bridge === need.id && F.landed.length && m.ferry?.length) {
      m.guard ||= {}; const gd = (m.guard[F.bridge] || []).filter(id => alive(id) && !state.entities[id].downed), lack = (G.hutGuard ?? 3) - gd.length;
      if (lack > 0) { const add = m.ferry.map(id => state.entities[id]).filter(u => u && !u.dead && !u.downed && !u.aboard).sort((a, b) => dist(a, F.hut) - dist(b, F.hut) || (a.id < b.id ? -1 : 1)).slice(0, lack).map(u => u.id);
        if (add.length) { m.guard[F.bridge] = [...gd, ...add]; m.ferry = m.ferry.filter(id => !add.includes(id)); } }
    }
    // everyone landed is gone and the deck is not shut: a lost try
    if (F.stage === 'none' && F.wave && !F.landed.length) { Object.assign(F, { wave: 0, tries: (F.tries || 0) + 1, rest: now() + T(G.hutRestSeconds ?? 60) }); }
    if (F.stage === 'none') {
      if (!spot || !home || !ready || now() < (F.rest ?? 0)) return;
      const free = mine.filter(x => x.warUnit === 'transport' && x.id !== m.land?.ship && x.id !== m.hut?.ship && !inFleet(m, x.id) && !x.locked && !x.board && !riders(x).length);
      if (!free.length || pool(w, taken).length < 2) return;
      Object.assign(F, { stage: 'dock', bridge: need.id, hut: { x: need.x, z: need.z }, to: { x: spot.x, z: spot.z }, at: now(), ships: free.map(s => ({ id: s.id, load: [] })) });
    }
    if (F.stage === 'dock') {
      const P = pool(w, taken), given = new Set(F.ships.flatMap(o => o.load));
      let waiting = false;
      for (const o of F.ships) {
        if (o.load.length) continue;
        const s = state.entities[o.id], sh = shoreOf(s);
        if (!sh) { waiting = true; goTo(out, order, s, home.berth); continue; }
        const p = P.filter(u => !given.has(u.id)).sort((a, b) => dist(a, sh) - dist(b, sh) || (a.id < b.id ? -1 : 1)).slice(0, game.ships.holdOf(s));
        if (!p.length) { o.none = true; continue; }
        o.load = p.map(u => u.id); p.forEach(u => given.add(u.id));
        out.push(cmd({ type: 'ship', action: 'board', ship: s.id, units: o.load }));
      }
      F.ships = F.ships.filter(o => !o.none);
      if (waiting && now() - F.at <= T(G.landWaitSeconds ?? 120)) return;
      F.ships = F.ships.filter(o => o.load.length);   // a ship that never came in sits this trip out
      if (!F.ships.length) { Object.assign(F, { stage: 'none', rest: now() + T(G.hutRestSeconds ?? 60) }); return; }
      F.stage = 'load'; F.at = now(); return;
    }
    if (F.stage === 'load') {
      const walking = F.ships.some(o => o.load.some(id => state.entities[id]?.boardShip === o.id));
      if (walking && now() - F.at <= T(G.loadSeconds ?? 60)) return;
      for (const o of F.ships) { o.load = o.load.filter(id => state.entities[id]?.aboard === o.id); if (!o.load.length && coming(state.entities[o.id])) F.back.push(o.id); }
      F.ships = F.ships.filter(o => o.load.length);   // those who did not make it are the army's again
      if (!F.ships.length) { Object.assign(F, { stage: 'none', rest: now() + T(G.hutRestSeconds ?? 60) }); return; }
      const spots = hutLandings(w, side, F.hut, F.ships.length).map(p => ({ x: p.x, z: p.z })); if (!spots.length) spots.push(F.to);
      F.ships.forEach((o, i) => { o.to = spots[i % spots.length]; out.push(order({ kind: 'move', units: [o.id], ...o.to, unload: true })); });
      F.stage = 'sail'; F.at = now(); F.wave = (F.wave || 0) + 1;
      return;
    }
    if (F.stage === 'sail') {
      const late = now() - F.at > T(G.hutSailSeconds ?? 240);
      for (const o of F.ships) {
        if (o.done) continue;
        const s = state.entities[o.id];
        if (riders(s).length) {
          if (late) { o.done = 'back'; F.back.push(o.id); continue; }   // no way there by water: home again
          if (!['land', 'unload'].includes(s.sorder?.kind)) out.push(order({ kind: 'move', units: [o.id], ...o.to, unload: true }));
          continue;
        }
        // empty at its shore: the first are the hut's guard (bridges() stations them and winds the deck shut), the rest fight
        o.done = 'landed';
        const landed = o.load.filter(alive); m.guard ||= {};
        const gd = (m.guard[F.bridge] || []).filter(alive), add = landed.slice(0, Math.max(0, (G.hutGuard ?? 3) - gd.length));
        m.guard[F.bridge] = [...gd, ...add];
        for (const k of Object.keys(m.guard)) if (k !== F.bridge) m.guard[k] = m.guard[k].filter(id => !add.includes(id));   // (one hut's guard only)
        m.ferry = [...new Set([...(m.ferry || []), ...landed.filter(id => !add.includes(id))])];
        F.landed = [...new Set([...F.landed, ...landed])];
        if (home) goTo(out, order, s, home.berth);   // back to the yard's shore for the next trip
      }
      if (F.ships.some(o => !o.done)) return;
      Object.assign(F, { stage: 'none', ships: [] });   // the next trip goes as soon as two or more wait at the camp
      if (!F.landed.length) F.wave = F.wave || 1;   // nobody got ashore: counted as lost at the next look
    }
  }

  // the attacker's landing (transports, else nothing): load at the camp shore while the army gathers, sail when it
  // pushes, land on the far shore, the party fights from there, then the ship comes back for the next
  function landStep(out, cmd, order, w, m, mine, home, val, army, taken, side = 'attacker') {
    const G = SH(), L = m.land ||= { stage: 'none' };
    let s = state.entities[L.ship];
    if (L.ship && !live(s)) { Object.assign(L, { stage: 'none', ship: null, ids: (L.ids || []).filter(id => { const u = state.entities[id]; return u && !u.dead && !u.aboard; }), rest: now() + Math.round((G.landRestSeconds ?? 60) * 20) }); if (L.ids.length) L.stage = 'ashore'; s = null; }
    L.ids = (L.ids || []).filter(id => state.entities[id] && !state.entities[id].dead);
    if (L.stage === 'ashore') { fight(out, order, w, L.ids, side); if (!L.ids.length) Object.assign(L, { stage: 'none', rest: now() + Math.round((G.landRestSeconds ?? 60) * 20) }); if (L.stage === 'ashore' && !L.ship) return; }
    if (L.stage === 'none') {
      if (!val.land || now() < (L.rest ?? 0) || !home) return;
      s = mine.filter(x => x.warUnit === 'transport' && x.id !== m.hut?.ship && !inFleet(m, x.id) && !x.locked && !x.board && !riders(x).length).sort((a, b) => dist(a, home.berth) - dist(b, home.berth) || (a.id < b.id ? -1 : 1))[0];
      // while it gathers: any of the army, the army keeping landLeast; while it pushes: the reserve gathering at the camp
      const keepBack = army.mode === 'push' ? 0 : G.landLeast ?? 6;
      if (!s || free(w, army, taken).length < keepBack + 2) return;
      Object.assign(L, { stage: 'dock', ship: s.id, ids: [], at: now() });
    }
    if (L.stage === 'dock') {
      if (!shoreOf(s)) { if (now() - L.at > Math.round((G.landWaitSeconds ?? 120) * 20)) Object.assign(L, { stage: 'none', ship: null }); else goTo(out, order, s, home.berth); return; }
      const pool = free(w, army, taken), n = Math.min(army.party ?? G.landParty ?? 8, game.ships.holdOf(s), pool.length - (army.mode === 'push' ? 0 : G.landLeast ?? 6));   // the army keeps landLeast to gather
      const p = n >= 2 ? pool.sort((a, b) => dist(a, shoreOf(s)) - dist(b, shoreOf(s)) || (a.id < b.id ? -1 : 1)).slice(0, n) : [];
      if (!p.length) { Object.assign(L, { stage: 'none', ship: null }); return; }
      L.ids = p.map(u => u.id); L.stage = 'load'; L.at = now();
      out.push(cmd({ type: 'ship', action: 'board', ship: s.id, units: L.ids }));
      return;
    }
    if (L.stage === 'load') {
      const aboard = L.ids.filter(id => state.entities[id]?.aboard === s.id), walking = L.ids.filter(id => state.entities[id]?.boardShip === s.id);
      const late = now() - L.at > Math.round((G.loadSeconds ?? 60) * 20);
      if (walking.length && !late) return;
      L.ids = aboard;   // those who did not make it go back to the army
      if (!aboard.length) { Object.assign(L, { stage: 'none', ship: null, rest: now() + Math.round((G.landRestSeconds ?? 60) * 20) }); return; }
      L.stage = 'wait'; L.at = now();
    }
    if (L.stage === 'wait') {
      if (army.mode !== 'push' && !army.spent && now() - L.at < Math.round((G.landWaitSeconds ?? 120) * 20)) return;
      const to = val.land?.land || home?.land || s;   // (no landing any more: they step off at the camp shore and walk)
      L.stage = 'sail'; L.at = now(); L.to = { x: Math.round(to.x), z: Math.round(to.z) };
      out.push(order({ kind: 'move', units: [s.id], ...L.to, unload: true }));   // a spot on land: it sails to the shore there and they step off
      return;
    }
    if (L.stage === 'sail') {
      if (riders(s).length) {
        // too long on the way (a way that cannot be sailed): they land at the camp shore instead and walk
        const late = now() - L.at > Math.round((G.landWaitSeconds ?? 120) * 60) && home;
        if (late) { L.to = { x: Math.round(home.land.x), z: Math.round(home.land.z) }; L.at = now(); }
        if (late || !['land', 'unload'].includes(s.sorder?.kind)) out.push(order({ kind: 'move', units: [s.id], ...L.to, unload: true }));
        return;
      }
      L.stage = 'ashore'; L.ship = null; L.ashoreAt = now();
      if (home) goTo(out, order, s, home.berth);   // back to the camp shore
      fight(out, order, w, L.ids, side);
    }
  }
  // the landed party goes for the strategy's targets from where it stands
  function fight(out, order, w, ids, side = 'attacker') {
    const list = ids.map(id => state.entities[id]).filter(u => u && !u.dead && !u.downed && !u.aboard);
    if (!list.length) return;
    const cx = list.reduce((n, u) => n + u.x, 0) / list.length, cz = list.reduce((n, u) => n + u.z, 0) / list.length;
    const tg = side === 'attacker' ? pickTarget(w, attackA(), { x: cx, z: cz }) : (st => st ? { st } : { unit: campHall(w) })(sortieTarget(w));   // landed defenders go for the camp as a sortie does
    const far = (u, x, z) => Math.hypot((u.order?.x ?? 1e9) - x, (u.order?.z ?? 1e9) - z) > 12;
    if (tg?.st) { const go = list.filter(u => u.order?.kind !== 'attack' && (u.order?.kind !== 'raze' || u.order.structure !== tg.st.key)).map(u => u.id); if (go.length) out.push(order({ kind: 'raze', units: go, structure: tg.st.key, fallback: 'attackmove', x: Math.round(tg.st.x), z: Math.round(tg.st.z) })); return; }
    const p = tg?.unit || town(w.town); if (!p) return;
    const go = list.filter(u => u.order?.kind !== 'attack' && (u.order?.kind !== 'attackmove' || far(u, p.x, p.z))).map(u => u.id);
    if (go.length) out.push(order({ kind: 'attackmove', units: go, x: Math.round(p.x), z: Math.round(p.z) }));
  }

  return { worth, slipWanted, slipSpot, yardWanted, yardCell, train, use, detached, yardOf, carried, counts, crossing: (w, side) => crossing(w, side, sea(w, side)) };
}
