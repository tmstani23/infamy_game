// Warships and transports as RTS units (ships plan S2, 2026-11-22). A ship is a war troop (war.units warship or
// transport: e.warTroop, e.warUnit, troop places by slots) with e.ship = true, sailing on the water grid
// (sim/frontier/water_nav.js: big water, inside its war circle). It takes the crew order kinds (move, station,
// attack-move; stop = Z holds it still and holds fire) through the normal 'order' command: order() takes the ships out
// of the list before the land units get it. A move to a spot on land is a landing: the ship sails to the water beside
// the nearest landable shore and everyone aboard steps off there, one every unload.secondsEach. Loading is the same in
// reverse: units sent to a ship at the shore walk over and step aboard one at a time, or the hero calls All aboard
// (Use beside his ship at the shore: a ring for unload.ringSeconds, then everyone of his in it goes aboard).
// Riders carry e.aboard = e.inShip = the ship's id; they sit inside (not drawn, cannot fight, not targets) and a hit on
// one goes to the hull (shelter, as the omnibus and the stockade). A ship at 0 health sinks: plain troops aboard are lost,
// the hero and crew wash ashore downed at the nearest landable shore (the S4 effects come later).
// Ship orders live on e.sorder = { kind: 'stay' | 'move' | 'attackmove' | 'land' | 'unload', pts, x, z, land, berth }.
// Commands: { id: <hero>, type: 'ship', action: 'board', ship, units } | { action: 'unload', ships } | { action: 'call' }
// S4: hits on the hull count by the attacker's kind (war.ships.hullDamage: arrows, rifles, melee, Gatling almost nothing;
// siege guns, cannon towers and ship cannons the damage); ships fire their guns on their own (guns below); a sinking
// is news ('shipSunk') for the alert.
// createShips({ state, data, types, world, war, navOf, followOffset, forget, dismount, say, down, structures, hit })
//   -> { isShip, of, riders, order, command, use, prompt, spawn, tick, shelter, holdOf, sink }
import { steer } from '../vehicle_steer.js';
import { scatterSpot, landBall } from '../cannon_ball.js';   // 2026-12-04: aimed cannon balls on troops scatter and splash
import { waterGrid, sailable, landingFor, shipPath, nearestSailable } from './water_nav.js';
import { yardBerth } from './shipyard.js';
import { terrainAt } from '../world_data.js';
import { shorelineTopology, rawTerrain } from '../shoreline.js';
import { cellToWorld } from './town_grid.js';
import { dirIndex } from '../geometry.js';
import { createBoarding } from './boarding.js';
import { bridgeGeometry, bridgeSweeps, inLeaf } from './swing_bridges.js';
import { gunWanted, gunAuto, gunDone } from '../special_cast.js';

export function createShips({ state, data, types, world, war, navOf, followOffset, forget, dismount, say, down, structures = () => null, hit = null, rng = null }) {
  const S = () => data?.war?.ships || {}, U = () => data?.war?.units || {};
  const grid = () => waterGrid(world);
  const isShip = e => !!e?.ship && !e.dead;
  const kindOf = e => S().kinds?.[e?.warUnit] || {};
  const holdOf = e => kindOf(e).hold ?? 0;
  const waterOf = e => kindOf(e).water || 'big';
  const of = u => (u?.inShip && isShip(state.entities[u.inShip])) ? state.entities[u.inShip] : null;
  const riders = s => Object.values(state.entities).filter(u => u.inShip === s.id && !u.dead);
  const loading = s => (s.loadQueue || []).filter(id => state.entities[id]?.boardShip === s.id);
  const coming = s => Object.values(state.entities).filter(u => u.boardShip === s.id && !u.dead).length;
  const room = s => holdOf(s) - riders(s).length - coming(s);
  const each = () => Object.values(state.entities).filter(isShip);
  const unloadTicks = () => Math.max(1, Math.round((S().unload?.secondsEach ?? 1) * 20));
  const radiusOf = s => types?.[s.type]?.radius ?? 4;
  // P7 swing bridges (2026-12-02): while a deck is not fully open a big ship may not come nearer than the water the
  // deck sweeps as it turns (its sweep plus the hull and a little room); it lies there (s.bridgeWait = the bridge id: a
  // red outline, render/ship_fx.js) until the deck is fully open. A ship already inside may only move away. Ways are
  // found through swing bridges as if open (water_nav via), so an order past a shut bridge sails up to it and waits.
  let swingGeo = null;
  const swingBridges = () => swingGeo ||= leafWater(world?.terrain ? bridgeGeometry(world, data?.war?.swingBridge || {}) : []);
  // 2026-12-03 ("the ship cant sail into the bridge area once its open"): the water an open leaf lies on (folded along
  // its bank) is no water for big ships: its grid cells are taken out for good (a shut bridge is closed anyway, and a
  // waiting ship lies outside the sweep, which holds the folded leaf), unless that would close the river there; and a
  // hull never moves into a leaf (leafAt, in sail)
  const LEAF_GAP = 3;
  function leafWater(list) {
    if (!world?.terrain) return list;
    const g = grid();
    for (const b of list) for (const l of b.leaves || []) {
      const cells = [], R = Math.hypot(l.len, b.w) + g.cell;
      for (let x = l.x - R; x <= l.x + R; x += g.cell) for (let z = l.z - R; z <= l.z + R; z += g.cell) {
        const i = Math.floor(x / g.cell), j = Math.floor(z / g.cell); if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue;
        const k = j * g.W + i; if (g.cross?.[k] || !g.bigVia[k] || cells.includes(k)) continue;
        if (inLeaf({ ...b, leaves: [l] }, (i + 0.5) * g.cell, (j + 0.5) * g.cell, LEAF_GAP)) cells.push(k);
      }
      if (!cells.length) continue;
      const out = b.half + g.cell * 4, a = nearestSailable(g, b.x + b.tx * out, b.z + b.tz * out, 'big', 120), c = nearestSailable(g, b.x - b.tx * out, b.z - b.tz * out, 'big', 120);
      const way = () => !a || !c || !!shipPath(g, [a.x, a.z], [c.x, c.z], { via: true, water: 'big' });
      const had = way(), keep = cells.map(k => [k, g.big[k], g.bigVia[k]]);
      for (const k of cells) g.big[k] = g.bigVia[k] = 0;
      if (had && !way()) for (const [k, v, w2] of keep) { g.big[k] = v; g.bigVia[k] = w2; }   // it would close the river: left as it was
    }
    return list;
  }
  const leafAt = (x, z) => swingBridges().some(b => inLeaf(b, x, z, LEAF_GAP));
  function bridgeHold(s, nx, nz) {
    if (waterOf(s) !== 'big') return null;
    for (const b of swingBridges()) {
      const r = state.frontier?.bridges?.[b.id]; if (r?.open && (r.turn ?? 0) >= 1) continue;
      for (const c of bridgeSweeps(b)) { const R = c.r + radiusOf(s) + 2, d = Math.hypot(nx - c.x, nz - c.z);
        if (d < R && d < Math.hypot(s.x - c.x, s.z - c.z)) return { id: b.id, turning: (r?.turn ?? 0) > 0 || !!r?.open }; }
    }
    return null;
  }
  // the war circle a ship stays in (plan 1.2), a little inside its edge
  function boxOf(s) {
    const w = s.warTroop && war?.()?.byId?.(s.warTroop), t = w && state.frontier?.settlements?.[w.town];
    const r = data?.war?.circleRadius ?? 900;
    return t && Number.isFinite(t.x) ? { x: t.x, z: t.z, r: r - 10 } : w && Number.isFinite(w.x) ? { x: w.x, z: w.z, r: r - 10 } : null;
  }
  // may this unit go in a hold? (siege guns and horses never: plan 1.12; riders board on foot)
  function fits(u, owner) {
    const N = S().notAboard || {};
    if (!u || u.dead || u.downed || u.jailed || u.garrison || u.aboard || u.ship || u.owner !== owner || u.place !== 'world') return false;
    if (u.worker || u.guide || u.vehicle || u.railGang || u.type === 'settler' || (N.types || []).includes(u.type)) return false;
    if (u.warUnit && (N.groups || []).includes(U()[u.warUnit]?.group)) return false;
    return true;
  }

  // a war ship trained or placed (S3 trains them; the dev save and tests place them)
  function spawn(w, unit, x, z, owner) {
    [x, z] = clearSpot(x, z);   // a new ship lies on drawn water, clear of the shore (2026-11-23: one lay on the grass)
    const id = war().spawnTroop(w, unit, x, z, owner), s = state.entities[id];
    if (!s) return null;
    Object.assign(s, { ship: true, sorder: { kind: 'stay' }, heading: s.heading ?? 0 });
    s.hold = holdOf(s);   // places aboard, for the plate (render/ship_marks.js)
    delete s.order;
    return s;
  }

  // S3: a ship trained at a shipyard or slipway at x, z comes out on the water beside it; null while none is found
  function launch(w, unit, x, z, owner) {
    const at = world?.terrain ? yardBerth(world, x, z, S().launchReach ?? 80) : { x, z };
    if (!at) return null;
    const k = Object.values(state.entities).filter(s => isShip(s) && Math.hypot(s.x - at.x, s.z - at.z) < 10).length;   // a second one a little aside
    // (on drawn water: 2026-11-23 saw a new ship sit on the grass by the slipway)
    for (let j = k; j < k + 8; j++) { const x = at.x + Math.cos(j * 2.4) * 9 * Math.sign(j), z = at.z + Math.sin(j * 2.4) * 9 * Math.sign(j); if (clear(x, z)) return spawn(w, unit, x, z, owner); }
    return spawn(w, unit, at.x, at.z, owner);
  }
  // S3 dock repair: the built yards of the ship's own side in its war: the camp's slipway, the town's shipyard
  const centre = (t, b) => { const pts = (b.cells?.length ? b.cells : [b.cell]).map(i => cellToWorld(t, i)); return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]; };
  function yardsOf(s) {
    const w = s.warTroop && war?.()?.byId?.(s.warTroop), B = data?.war?.buildings || {};
    if (!w) return [];
    if (s.owner === w.attacker) return (w.camp?.buildings || []).filter(b => b.type === 'slipway' && b.stage === 'built').map(b => ({ x: b.x, z: b.z, r: B.slipway?.radius ?? 12 }));
    const t = state.frontier?.settlements?.[w.town];
    if (!t?.grid || t.owner !== s.owner) return [];
    return (t.buildings || []).filter(b => b.type === 'shipyard' && b.stage === 'built').map(b => { const [x, z] = centre(t, b); return { x, z, r: B.shipyard?.radius ?? 12 }; });
  }
  // stopped within repair.dockReach of its own yard it mends to full in repair.fullSeconds, paused repair.pauseSeconds
  // after it is hit or fires (hitAt, firedAt: S4); nowhere else. s.mending is set while it mends (S6 draws it).
  function mend(s, every) {
    const R = S().repair || {}, now = state.tick ?? 0, k = s.sorder?.kind;
    const ok = s.hp != null && s.hp < s.maxHp && (k === 'stay' || k === 'unload') && now - Math.max(s.hitAt ?? -Infinity, s.firedAt ?? -Infinity) >= (R.pauseSeconds ?? 10) * 20
      && yardsOf(s).some(y => Math.hypot(y.x - s.x, y.z - s.z) <= y.r + radiusOf(s) + (R.dockReach ?? 20));
    if (!ok) { delete s.mending; return; }
    s.hp = Math.min(s.maxHp, Math.round((s.hp + s.maxHp * every / Math.max(1, (R.fullSeconds ?? 60) * 20)) * 100) / 100);
    s.mending = true;
  }

  // ---- orders ----
  // Takes the hero's ships out of an 'order' command and gives them their own; returns the command for the rest.
  function order(hero, c) {
    if (!Array.isArray(c?.units) || !c.units.length) return c;
    const list = c.units.map(id => state.entities[id]).filter(s => isShip(s) && s.owner === hero.owner);
    if (!list.length) return c;
    const ids = new Set(list.map(s => s.id));
    // several to one spot: a row across the way there, each its own room (as vehicles, 2026-11-07)
    const cx = list.reduce((n, s) => n + s.x, 0) / list.length, cz = list.reduce((n, s) => n + s.z, 0) / list.length;
    list.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z) || (a.id < b.id ? -1 : 1));
    let ux = c.x - cx, uz = c.z - cz; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L;
    list.forEach((s, k) => {
      const side = (k - (list.length - 1) / 2) * (radiusOf(s) * 2 + (S().spacing ?? 6));
      give(hero, s, c, Number.isFinite(c.x) ? { x: c.x - uz * side, z: c.z + ux * side } : null, list.length === 1);
    });
    return { ...c, units: c.units.filter(id => !ids.has(id)) };
  }
  function give(hero, s, c, at, alone) {
    // a right-click on an enemy (2026-11-24): the ship does not sail at it; in gun range it lies where it is, turns
    // in place to bring its guns to bear and fires; out of range it sails only until it is in range (engage)
    let foe = null;
    if (c.kind === 'attack') { const t = state.entities[c.target]; if (t && t.owner !== s.owner && !t.dead) foe = { t: t.id }; else return; }
    if (c.kind === 'raze') { const st = Number.isFinite(c.x) ? (c.structure ? structures?.()?.find?.(c.structure) : structures?.()?.at?.(s.owner, c.x, c.z, c.slack ?? 3)) : null;
      if (st) foe = { key: st.key }; else c = { ...c, kind: c.fallback || 'move' }; }   // bare ground or water: ships sail there
    if (s.locked) { if (alone) say(hero.owner, s.board?.role === 'a' ? 'Locked in a boarding: Break off first' : 'Held fast by boarders'); return; }   // S8
    if (foe || ['stop', 'move', 'station', 'attackmove'].includes(c.kind)) delete s.board;
    if (c.kind === 'stop') { s.sorder = { kind: 'stay' }; s.holdFire = true; delete s.loadQueue; return; }   // Z: hold still, hold fire
    if (c.kind === 'resume' || c.kind === 'follow') { delete s.holdFire; return; }
    if (foe) { delete s.holdFire; delete s.loadQueue; s.sorder = { kind: 'engage', ...foe, pts: [] }; return; }
    if (!['move', 'station', 'attackmove'].includes(c.kind) || !at) return;
    delete s.holdFire;
    const g = grid(), water = waterOf(s), box = boxOf(s);
    if (sailable(g, at.x, at.z, water)) {
      const pts = shipPath(g, [s.x, s.z], [at.x, at.z], { via: true, water, box });
      if (!pts) { if (alone) say(hero.owner, 'No way there by water'); return; }
      s.sorder = { kind: c.kind === 'attackmove' ? 'attackmove' : 'move', x: at.x, z: at.z, pts: pts.slice(1) };
      return;
    }
    // a spot on land: land at the shore nearest it (a click on cliff or mountain coast goes to the nearest landable shore)
    const L = landingFor(g, at.x, at.z, water, { box, maxR: S().landReach ?? (data?.war?.circleRadius ?? 900) * 2 });   // any distance in the circle (plan 1.5)
    if (!L?.berth) { if (alone) say(hero.owner, 'No landable shore near there'); return; }
    const pts = shipPath(g, [s.x, s.z], [L.berth.x, L.berth.z], { via: true, water, box });
    if (!pts) { if (alone) say(hero.owner, 'No way there by water'); return; }
    // 2026-11-24: sent to the shore it lands and waits; nobody steps off until told (Q, Unload all, a seat). unload: the general's landings
    s.sorder = { kind: 'land', x: L.berth.x, z: L.berth.z, land: L.land, pts: pts.slice(1), blocked: L.blocked, ...(c.unload === true ? { unload: true } : {}) };
  }

  // the ship sails in to the landable shore nearest a spot (to take people aboard there, or to let them off)
  function comeIn(hero, s, x, z) {
    const g = grid(), water = waterOf(s), box = boxOf(s);
    const L = landingFor(g, x, z, water, { box, maxR: S().landReach ?? (data?.war?.circleRadius ?? 900) * 2 });
    if (!L?.berth) return say(hero.owner, 'No landable shore near there'), false;
    const pts = shipPath(g, [s.x, s.z], [L.berth.x, L.berth.z], { via: true, water, box });
    if (!pts) return say(hero.owner, 'No way there by water'), false;
    delete s.board;   // (a ship told to hold fire keeps holding it when it comes in to load or unload, 2026-11-24)
    s.sorder = { kind: 'land', x: L.berth.x, z: L.berth.z, land: L.land, pts: pts.slice(1), blocked: L.blocked };
    return true;
  }

  // ---- loading and unloading ----
  // the shore a ship at rest lies at: its landing spot, or null when it is out on the water
  function shoreOf(s) {
    if (!['stay', 'unload'].includes(s.sorder?.kind || 'stay')) return null;
    const L = landingFor(grid(), s.x, s.z, waterOf(s), { maxR: radiusOf(s) + (S().unload?.reach ?? 6) + 20 });
    return L && Math.hypot(L.land.x - s.x, L.land.z - s.z) <= radiusOf(s) + (S().unload?.reach ?? 6) + 20 ? L.land : null;
  }
  function seat(u, s) {
    if (u.mounted) dismount?.(u);   // the horse stays ashore
    delete u.order; delete u.attackTarget; delete u.swing; delete u.execute; delete u.boardShip; forget?.(u.id);
    Object.assign(u, { aboard: s.id, inShip: s.id, x: s.x, z: s.z, place: 'world', anim: 'idle' });
  }
  function stepOff(u, s, k, land) {
    const [ox, oz] = followOffset?.(k % 36) || [0, 0], n = navOf?.('world');
    const [x, z] = n?.nearestFree?.(land.x + ox * 0.9, land.z + oz * 0.9) || [land.x, land.z];
    delete u.aboard; delete u.inShip;
    Object.assign(u, { x, z, anim: 'idle' }); forget?.(u.id);
    if (u.type !== 'hero') u.order = { kind: 'move', x, z };
  }
  // units sent to the ship: they walk to its shore and step aboard there, one at a time
  function board(hero, c) {
    const s = state.entities[c.ship];
    if (!isShip(s) || s.owner !== hero.owner) return false;
    // as the omnibus (2026-11-23): no ring; a ship out on the water or at another shore comes in to the shore nearest them
    let land = shoreOf(s);
    const want = (c.units || []).map(id => state.entities[id]).filter(u => fits(u, hero.owner));
    if (!want.length) return false;
    if (!land || Math.min(...want.map(u => Math.hypot(u.x - land.x, u.z - land.z))) > (S().boardWalk ?? 60)) {
      if (s.locked) return false;
      const cx = want.reduce((n, u) => n + u.x, 0) / want.length, cz = want.reduce((n, u) => n + u.z, 0) / want.length;
      if (!comeIn(hero, s, cx, cz)) return false;
      land = s.sorder.land;
    }
    let free = room(s), sent = 0;
    const able = (c.units || []).map(id => state.entities[id]).filter(u => fits(u, hero.owner) && u.boardShip !== s.id)
      .sort((a, b) => Math.hypot(a.x - land.x, a.z - land.z) - Math.hypot(b.x - land.x, b.z - land.z));
    for (const u of able) {
      if (free <= 0) break;
      if (u.type === 'hero' && Math.hypot(u.x - land.x, u.z - land.z) > (S().unload?.ringRadius ?? 20)) { say(hero.owner, 'Walk to the shore by the ship to board it'); continue; }
      u.boardShip = s.id; free--; sent++;
      if (u.type === 'hero') { if (u.mounted || u.ride?.kind === 'horse') dismount?.(u); (s.loadQueue ||= []).push(u.id); }   // the hero by the shore steps aboard from where he stands; he gets off his horse at once, as the crew do (2026-12-03)
      if (u.type !== 'hero') { if (u.mounted) dismount?.(u); u.order = { kind: 'move', x: land.x, z: land.z }; forget?.(u.id); }
    }
    if (free <= 0 && able.length > sent) say(hero.owner, `Room for ${sent} more aboard`);
    return sent > 0;
  }
  // Q with ships selected, or Unload all on a ship's card: everyone steps off; a ship out on the water sails in to the
  // nearest shore first. only = one rider's id: just he steps off (right-click his seat on the card, 2026-11-24)
  function unload(hero, ids, only) {
    let any = false;
    for (const s of (ids || []).map(id => state.entities[id]).filter(s => isShip(s) && s.owner === hero.owner)) {
      if (s.locked) continue;   // S8: not while a boarding holds it
      if (!riders(s).length) continue;
      const land = shoreOf(s) && s.sorder?.kind === 'stay' && s.sorder.land ? s.sorder.land : shoreOf(s);
      if (only != null) { const u = riders(s).find(r => r.id === only); if (!u) continue;
        if (!land) { if (comeIn(hero, s, s.x, s.z)) { s.sorder.only = only; any = true; } continue; }   // 2026-11-24: it comes in, then only he steps off
        stepOff(u, s, 1, land); state.casts?.push({ kind: 'shipStep', a: s.id, t: u.id, x: land.x, z: land.z, place: 'world', off: true }); any = true; continue; }
      if (!land) {
        if (s.sorder?.kind === 'land') { s.sorder.unload = true; delete s.sorder.only; any = true; continue; }   // already coming in
        if (comeIn(hero, s, s.x, s.z)) { s.sorder.unload = true; any = true; }
        continue;
      }
      s.sorder = { kind: 'unload', land, next: state.tick ?? 0 }; any = true;
    }
    return any;
  }
  // the hero's own ship at the shore within the ring of him, the nearest
  function shipBy(hero) {
    let best = null, bd = Infinity;
    for (const s of each()) {
      if (s.owner !== hero.owner) continue;
      const land = shoreOf(s); if (!land) continue;
      const d = Math.hypot(land.x - hero.x, land.z - hero.z); if (d <= (S().unload?.ringRadius ?? 20) && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  // All aboard (Use beside your ship at the shore, as the trains and the ferry): a ring round the landing spot
  function call(hero) {
    if (hero.shipBoard) return allAboard(hero);
    const s = shipBy(hero); if (!s) return false;
    const land = shoreOf(s), ticks = Math.max(1, Math.round((S().unload?.ringSeconds ?? 10) * 20));
    hero.shipBoard = { ship: s.id, x: land.x, z: land.z, place: 'world', r: S().unload?.ringRadius ?? 20, until: (state.tick ?? 0) + ticks, ticks };
    say(hero.owner, `All aboard the ${(types?.[s.type]?.name || 'ship').toLowerCase()}! Get your men into the ring (Space boards now)`);
    return true;
  }
  const inRing = (hero, c = hero.shipBoard) => !c ? [] : Object.values(state.entities).filter(u => u !== hero && fits(u, hero.owner) && !u.boardShip && Math.hypot(u.x - c.x, u.z - c.z) <= c.r)
    .sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z) || (a.id < b.id ? -1 : 1));
  function allAboard(hero) {
    const c = hero.shipBoard; delete hero.shipBoard;
    const s = c && state.entities[c.ship];
    if (!isShip(s) || !shoreOf(s)) return say(hero.owner, 'Boarding called off: the ship left the shore'), true;
    const group = [...(fits(hero, hero.owner) && Math.hypot(hero.x - c.x, hero.z - c.z) <= c.r ? [hero] : []), ...inRing(hero, c)];
    let free = room(s), n = 0;
    for (const u of group) { if (free-- <= 0) break; u.boardShip = s.id; (s.loadQueue ||= []).push(u.id); if (u.type !== 'hero') { u.order = { kind: 'stop' }; forget?.(u.id); } n++; }
    say(hero.owner, n ? `${n} going aboard${group.length > n ? ` (${group.length - n} could not fit)` : ''}` : 'Nobody in the ring');
    return true;
  }
  function use(hero) {
    return false;   // 2026-11-23: no Space and no ring for war ships; they load and unload as the omnibus (right-click, Q)
  }
  function command(hero, c) {
    if (c.action === 'board') return board(hero, c);
    if (c.action === 'unload') return unload(hero, c.ships, c.only);
    return false;
  }
  // for the Use prompt (main.js)
  function prompt() { return null; }   // no hint banner aboard (2026-11-24)

  // ---- sailing ----
  function speedOf(s) {
    const base = types?.[s.type]?.walk ?? 5, slow = S().slow || {};
    return base * ((s.hp ?? 1) < (s.maxHp ?? 1) * (slow.below ?? 0.5) ? slow.factor ?? 0.5 : 1);
  }
  function sail(s, dt) {
    const o = s.sorder, g = grid(), water = waterOf(s);
    if (!o?.pts?.length) { delete s.bridgeWait; s.anim = 'idle'; return; }
    const [tx, tz] = o.pts[0], dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz), last = o.pts.length === 1;
    if (d <= (last ? 0.6 : Math.min(8, radiusOf(s) * 1.5))) {
      o.pts.shift();
      // a landing's last stretch (2026-11-23: as close as the shore lets it, the same everywhere): from the berth
      // straight in toward the landing spot until the bow meets the drawn shore
      if (!o.pts.length && o.kind === 'land' && o.land && !o.creep) { o.creep = true; o.pts = [[o.land.x, o.land.z]]; return; }
      if (!o.pts.length) arrive(s);
      return;
    }
    const r = steer(s, Math.atan2(dx, dz), { turnDegrees: kindOf(s).turnDegrees ?? 90, turnSlow: 0.5 }, dt);
    const ease = last ? Math.min(1, 0.25 + d / (radiusOf(s) * 2)) : 1, step = Math.min(d, speedOf(s) * dt * r.slow * ease);
    let nx = s.x + r.hx * step, nz = s.z + r.hz * step;
    const held = bridgeHold(s, nx, nz);   // P7: a swing bridge not fully open: lie outside its sweep and wait
    if (held) { if (s.bridgeWait !== held.id || (!held.turning && state.tick % 200 === 0)) { s.bridgeWait = held.id; say(s.owner, held.turning ? 'Ship waiting for the bridge to open' : 'Ship waiting at a shut bridge: send someone to the winch hut'); } s.anim = 'idle'; return; }   // 2026-12-03: said again every 10 s while it waits
    delete s.bridgeWait;
    // the swing of the turn would touch land: straight at the way point instead (narrow rivers)
    if (!sailable(g, nx, nz, water)) { nx = s.x + dx / d * step; nz = s.z + dz / d * step; }
    // still not open water: a river's steps meet corner to corner (water_nav), passed within half a cell of the water;
    // anything else (a bank swung into): look for the way again, at most once a second, and wait
    const h = g.cell / 2, nearWater = [[0, 0], [h, 0], [-h, 0], [0, h], [0, -h]].some(([a, b]) => sailable(g, nx + a, nz + b, water));
    if (!o.creep && !sailable(g, nx, nz, water) && !nearWater) {
      if ((state.tick ?? 0) - (o.replanned ?? -99) >= 20) { o.replanned = state.tick ?? 0; const pts = shipPath(g, [s.x, s.z], [o.x, o.z], { via: true, water, box: boxOf(s) }); if (pts) o.pts = pts.slice(1); else { s.sorder = { kind: 'stay' }; } }
      s.anim = 'idle'; return;
    }
    // the drawn shore (2026-11-23: ships sailed up onto the grass): the grid's 20 unit cells let a hull ride up to a
    // cell's width onto land, so a step must also keep the hull on drawn water: its middle and its bow (a little short of
    // the stem, the way it moves); else it slides along the shore, and a way point it cannot reach is passed over after a
    // second (the last one, or a landing's run in: it stops there)
    const mx = nx - s.x, mz = nz - s.z, ml = Math.hypot(mx, mz) || 1, bow = radiusOf(s) * BOW;
    const leafFree = water !== 'big' || leafAt(s.x, s.z) ? () => true : (x, z) => !leafAt(x, z) && !leafAt(x + mx / ml * bow, z + mz / ml * bow);   // P7: never into an open leaf (one lying in it may sail out)
    const afloat = (x, z) => clear(x, z) && wetNear(x + mx / ml * bow, z + mz / ml * bow) && leafFree(x, z);
    if (o.creep && !afloat(nx, nz)) { arrive(s); return; }   // the run in stops at the shore, wherever it began
    // still coming about (the step points away from its way point) with the shore in the way: it turns where it lies
    if (!o.creep && !afloat(nx, nz) && (mx * dx + mz * dz) / (ml * (d || 1)) < 0.5 && clear(s.x, s.z)) { s.anim = 'idle'; return; }
    // (a ship too near or up on land, from before this rule, may sail off it: never deeper in)
    if (!afloat(nx, nz) && !clear(s.x, s.z)) { if (wetCount(nx, nz) < wetCount(s.x, s.z)) { if (last) arrive(s); else { o.stuck = (o.stuck ?? 0) + 1; s.anim = 'idle'; if (o.stuck >= 20) { o.stuck = 0; o.pts.shift(); } } return; } }
    else if (!afloat(nx, nz)) {
      const far = (x, z) => Math.hypot(x - s.x, z - s.z) >= step * 0.3;   // a slide that barely moves is no slide
      if (afloat(nx, s.z) && far(nx, s.z)) nz = s.z; else if (afloat(s.x, nz) && far(s.x, nz)) nx = s.x;
      else if (last) { arrive(s); return; }   // the shore is in the way of its last way point: it is there
      else { o.stuck = (o.stuck ?? 0) + 1; s.anim = 'idle'; if (o.stuck >= 20) { o.stuck = 0; o.pts.shift(); } return; }
    }
    o.stuck = 0; s.x = nx; s.z = nz; s.anim = 'walk';
  }
  // drawn water: sea or river; a river's bends meet corner to corner, so there a point within BEAM of the river counts
  const WET = { w: 1, r: 1 }, BEAM = 2, BOW = 0.8;
  // the shore as it is drawn (2026-11-23): beside harbours and fords the drawn shore is rounded where the walking
  // cells stay square (sim/shoreline.js visual corners), so a ship there lay on drawn land
  const terr = (x, z) => !world?.terrain ? 'w' : world.terrain.shoreline?.radius ? shorelineTopology(world).codeAt(x, z, rawTerrain(world, x, z), true) : terrainAt(world, x, z);
  const wetAt = (x, z) => !!WET[terr(x, z)];
  // clear = the hull's middle on drawn water with HULL_GAP of it on every side (a river: BEAM as before)
  const HULL_GAP = 2.5, RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  const wetCount = (x, z) => (wetAt(x, z) ? 1 : 0) + RING.filter(([a, b]) => wetAt(x + a * HULL_GAP, z + b * HULL_GAP)).length;
  const byRiver = (x, z) => terr(x, z) === 'r' || [[BEAM, 0], [-BEAM, 0], [0, BEAM], [0, -BEAM]].some(([a, b]) => terr(x + a, z + b) === 'r');
  const clear = (x, z) => byRiver(x, z) || wetCount(x, z) === 9;
  function clearSpot(x, z) {
    if (clear(x, z)) return [x, z];
    for (let r = 2; r <= 40; r += 2) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * Math.PI * 2) * r, pz = z + Math.sin(a / 16 * Math.PI * 2) * r; if (clear(px, pz) && sailable(grid(), px, pz, 'big')) return [px, pz]; }
    return [x, z];
  }
  const wetNear = (x, z) => wetAt(x, z) || [[BEAM, 0], [-BEAM, 0], [0, BEAM], [0, -BEAM]].some(([a, b]) => terr(x + a, z + b) === 'r');
  // engage: lie still in gun range of the target, turned to bring the guns to bear (a broadside ship side on, a bow gun
  // bow on), each gun aimed at it as it comes ready; out of range, sail the shortest way into range first. Ends when the
  // target is gone.
  const mainGun = s => (kindOf(s).guns || []).map(k => [k, GUN()[k]]).find(([, g]) => g && !g.from) || [];
  function engageStep(s, dt) {
    const o = s.sorder, now = state.tick ?? 0, t = o.t != null ? state.entities[o.t] : null, st = o.key ? structures?.()?.find?.(o.key) : null;
    const tg = t && alive(t) && t.owner !== s.owner ? { x: t.x, z: t.z, r: types?.[t.type]?.radius ?? 0.5 } : st && (structures().hpOf?.(st) ?? 1) > 0 ? { x: st.x, z: st.z, r: st.r ?? 3 } : null;
    if (!tg) { s.sorder = { kind: 'stay' }; s.anim = 'idle'; return; }
    const [key, g] = mainGun(s), R = (g?.range ?? 30) - 1.5, d = Math.hypot(tg.x - s.x, tg.z - s.z) - tg.r;
    if (d > R) {   // sail into range, no further
      if (!o.pts.length && now - (o.planned ?? -99) >= 20) {
        o.planned = now;
        const grd = grid(), water = waterOf(s), box = boxOf(s), at = nearestSailable(grd, tg.x, tg.z, water, R + tg.r - 4, box);
        const pts = at && shipPath(grd, [s.x, s.z], [at.x, at.z], { via: true, water, box });
        if (!pts) { say(s.owner, 'No water in gun range of that'); s.sorder = { kind: 'stay' }; s.anim = 'idle'; return; }
        Object.assign(o, { x: at.x, z: at.z, pts: pts.slice(1) });
      }
      if (o.pts.length) { sail(s, dt); if (s.sorder !== o) { if (s.sorder.kind !== 'stay') return; o.pts = []; s.sorder = o; } } else s.anim = 'idle';
      return;
    }
    o.pts = []; s.anim = 'idle';
    const bear = Math.atan2(tg.x - s.x, tg.z - s.z), h = s.heading ?? 0;
    const side = key === 'broadside' ? (Math.sin(bear - h) >= 0 ? -1 : 1) * Math.PI / 2 : 0;   // side on: the nearer of its two sides
    steer(s, bear + side, { turnDegrees: kindOf(s).turnDegrees ?? 90 }, dt);
    if (now % 5 === 0) for (const k of kindOf(s).guns || []) { const slot = GUN_SLOT[k] || (k === 'deckGatling' ? 'deckgun' : null), gg = GUN()[k];
      if (!slot || !gg) continue;
      if (k === 'deckGatling') { if (s.gat || d > (gg.range ?? 13) || (!t && !gg.buildingShot)) continue; }
      else if (now < (s.gunAt?.[k] ?? 0)) continue;
      (s.gunReq ||= {})[slot] = { x: tg.x, z: tg.z, until: now + 10 }; }
  }
  // 2026-12-03 ("if its out of range the ship moves into range and casts it"): an aimed gun (req.sail, special_cast.js)
  // whose spot is out of its range: the ship sails the shortest way into range and fires there. Any other order drops it.
  const slotGun = slot => slot === 'deckgun' ? GUN().deckGatling : GUN()[Object.keys(GUN_SLOT).find(k => GUN_SLOT[k] === slot)];
  function gunSail(s, now) {
    for (const [slot, req] of Object.entries(s.gunReq || {})) {
      if (!req.sail || req.until <= now) continue;
      if (req.going) { if (s.sorder?.kind !== 'gunsail' || s.sorder.slot !== slot) gunDone(s, slot); continue; }
      const g = slotGun(slot); if (!g) continue;
      if (Math.hypot(req.x - s.x, req.z - s.z) <= (g.range ?? 30) - 2) continue;   // in range: it fires from here
      req.going = true; req.until = now + 1800;
      delete s.board; delete s.loadQueue;
      s.sorder = { kind: 'gunsail', slot, x: req.x, z: req.z, pts: [] };
      return;
    }
  }
  function gunSailStep(s, dt) {
    const o = s.sorder, now = state.tick ?? 0, req = s.gunReq?.[o.slot], g = slotGun(o.slot);
    if (!req || !g) { s.sorder = { kind: 'stay' }; s.anim = 'idle'; return; }
    const R = (g.range ?? 30) - 4;
    if (Math.hypot(req.x - s.x, req.z - s.z) <= R) { delete req.sail; delete req.going; req.until = Math.max(now + 60, (s.gunAt?.[Object.keys(GUN_SLOT).find(k => GUN_SLOT[k] === o.slot)] ?? 0) + 25); s.sorder = { kind: 'stay' }; s.anim = 'idle'; return; }
    if (!o.pts.length && now - (o.planned ?? -99) >= 20) {
      o.planned = now;
      const grd = grid(), water = waterOf(s), box = boxOf(s), at = nearestSailable(grd, req.x, req.z, water, R - 2, box);
      const pts = at && shipPath(grd, [s.x, s.z], [at.x, at.z], { via: true, water, box });
      if (!pts) { say(s.owner, 'No water in gun range of that'); gunDone(s, o.slot); s.sorder = { kind: 'stay' }; s.anim = 'idle'; return; }
      Object.assign(o, { gx: at.x, gz: at.z, pts: pts.slice(1) });
    }
    if (o.pts.length) { sail(s, dt); if (s.sorder !== o) { if (s.sorder.kind !== 'stay') return; o.pts = []; s.sorder = o; } } else s.anim = 'idle';
  }
  function arrive(s) {
    const o = s.sorder;
    s.anim = 'idle';
    if (o.kind === 'board') { o.pts = []; return; }   // S8: alongside, it keeps with the target (boarding.js)
    if (o.kind === 'land' && o.only != null) { const u = riders(s).find(r => r.id === o.only); s.sorder = { kind: 'stay' };
      if (u && o.land) { stepOff(u, s, 1, o.land); state.casts?.push({ kind: 'shipStep', a: s.id, t: u.id, x: o.land.x, z: o.land.z, place: 'world', off: true }); } return; }
    if (o.kind === 'land' && o.unload) { s.sorder = { kind: 'unload', land: o.land, next: state.tick ?? 0 }; if (!riders(s).length) s.sorder = { kind: 'stay' }; return; }
    s.sorder = o.kind === 'land' && o.land ? { kind: 'stay', land: o.land } : { kind: 'stay' };   // landed and waiting: it remembers its landing for the unload
  }
  function unloadStep(s) {
    const o = s.sorder, now = state.tick ?? 0;
    if (now < (o.next ?? now)) return;
    const list = riders(s).filter(u => !s.leave || !u.warTroop).sort((a, b) => (a.type === 'hero' ? -1 : 0) - (b.type === 'hero' ? -1 : 0) || (a.id < b.id ? -1 : 1));   // S7: a leaving ship keeps its troops
    if (!list.length) { s.sorder = { kind: 'stay' }; return; }
    o.k = (o.k ?? 0) + 1;
    stepOff(list[0], s, o.k, o.land);
    state.casts?.push({ kind: 'shipStep', a: s.id, t: list[0].id, x: o.land.x, z: o.land.z, place: 'world', off: true });
    o.next = now + unloadTicks();
    if (list.length === 1) s.sorder = { kind: 'stay' };
  }
  function loadStep(s) {
    const now = state.tick ?? 0;
    // walkers that reached the shore by the ship join the queue
    const reach = radiusOf(s) + (S().unload?.reach ?? 6) + 20, land = shoreOf(s);
    for (const u of Object.values(state.entities)) {
      if (u.boardShip !== s.id) continue;
      if (u.dead || u.downed || u.jailed || !fits({ ...u, aboard: null }, s.owner) || !land || riders(s).length >= holdOf(s)) { delete u.boardShip; s.loadQueue = (s.loadQueue || []).filter(id => id !== u.id); continue; }
      if (!(s.loadQueue || []).includes(u.id) && Math.hypot(u.x - land.x, u.z - land.z) <= Math.min(reach, 12)) { (s.loadQueue ||= []).push(u.id); if (u.type !== 'hero') u.order = { kind: 'stop' }; }
      // the ship came in a little way along the shore from where they were sent: they walk to where it lies now
      else if (!(s.loadQueue || []).includes(u.id) && u.type !== 'hero' && !(u.order?.kind === 'move' && u.order.x === land.x && u.order.z === land.z)) { u.order = { kind: 'move', x: land.x, z: land.z }; forget?.(u.id); }
    }
    const q = loading(s); s.loadQueue = q;
    if (!q.length || !land || now < (s.loadNext ?? 0)) { if (!q.length) delete s.loadQueue; return; }
    const u = state.entities[q.shift()];
    if (u && riders(s).length < holdOf(s)) { seat(u, s); state.casts?.push({ kind: 'shipStep', a: s.id, t: u.id, x: land.x, z: land.z, place: 'world', off: false }); }
    s.loadNext = now + unloadTicks();
  }

  // ---- hull ----
  // a hit on a ship or on someone aboard: the hull takes it (true when absorbed), times war.ships.hullDamage for the
  // attacker's kind (S4); with no attacker given (tests, scripted damage) in full
  function shelter(u, damage, a = null) {
    const s = u?.ship ? u : of(u); if (!s) return false;
    if (s.dead) return true;
    const k = a ? hullKind(a) : null, n = Math.max(0, (damage || 0) * (k ? S().hullDamage?.[k] ?? 1 : 1));
    s.hp = Math.max(0, Math.round(((s.hp ?? 0) - n) * 100) / 100); s.hitAt = state.tick ?? 0;
    if (a && n > 0) state.hits?.push({ a: a.id, t: s.id, damage: Math.round(n * 10) / 10, crit: false, kill: s.hp <= 0, x: s.x, z: s.z, dir: a.dir ?? 0, weapon: a.model, kind: 'hull' });
    if (s.hp <= 0) sink(s, a);
    return true;
  }

  // ---- S4 guns (frontier.json war.ships.guns, kinds[].guns) ----
  // Cannons (broadside, bowCannon) fire on their own at the nearest target in range of their war's enemy, ships first,
  // then siege guns, then buildings: balls x ballDamage per volley every reloadTicks; the balls fly at speed and land
  // as frontier.shipShots (a ship takes it times hullDamage.siege, a siege gun unitShare of it, a building the siege
  // factor of war.structures.damage). The deck Gatling (warship) fires as the land Gatling crew (units.json from.gatling:
  // spin up, burst, cone) at enemy troops in range. Z (holdFire), a ceasefire or no war: no fire. Firing sets s.firedAt.
  const GUN = () => S().guns || {};
  const warOf = s => (s?.warTroop && war?.()?.byId?.(s.warTroop)) || null;
  const foeOf = s => { const w = warOf(s); return !w || w.terms || w.state === 'ended' ? null : s.owner === w.attacker ? w.defender : s.owner === w.defender ? w.attacker : null; };
  const alive = t => t && !t.dead && !t.downed && !t.jailed && !t.garrison && !t.aboard && t.place === 'world';
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  const isSiege = t => !!types?.[t?.type]?.siege;
  // 2026-12-03 ("all other ships should instantly stop shelling/attacking it"): an enemy ship one of owner's ships is
  // going to board or is boarding takes no fire from that owner's guns (ships here; towers in structures.js)
  const spared = (owner, t) => !!t?.ship && Object.values(state.entities).some(o => o.ship && o.owner === owner && !o.dead && o.board?.t === t.id && o.board.role !== 'd');
  // where the balls of a volley land round the aim point: [across, along] the line of fire (the first and last stray: splashes)
  const SPREAD = [[-0.8, -10], [2.4, -0.8], [-1.6, 0.3], [0.6, -0.2], [-2.6, 0.6], [1.5, 1], [-0.4, 1.5], [1.2, 7.4]];
  // what a gun of s may hit within range: { t: entity } or { st: structure }, nearest of the first kind on the list
  function aim(s, g, foe) {
    const R = g.range ?? 30, list = g.targets || [], ents = Object.values(state.entities);
    const best = test => { let b = null, bd = Infinity; for (const t of ents) { if (t.owner !== foe || !alive(t) || !test(t) || spared(s.owner, t)) continue; const d = Math.sqrt(dist2(s, t)) - (types?.[t.type]?.radius ?? 0.5); if (d <= R && (d < bd || (d === bd && t.id < b.id))) { b = t; bd = d; } } return b; };
    if (list.includes('ship')) { const t = best(isShip); if (t) return { t }; }
    if (list.includes('siege')) { const t = best(t => !t.ship && isSiege(t)); if (t) return { t }; }
    if (list.includes('building')) { const st = structures?.()?.near?.(s.owner, s.x, s.z, R); if (st) return { st }; }
    return null;
  }
  // a gun aimed by the player (2026-11-23): the enemy ship, siege gun or troop nearest the click (within 6), else the
  // enemy building under it, if within the gun's range; null = keep waiting for it
  function aimAt(s, g, foe, req) {
    const R = g.range ?? 30, ents = Object.values(state.entities), list = g.targets || [];
    let b = null, bd = 6;
    for (const t of ents) {
      if (t.owner !== foe || !alive(t) || t.type === 'horse' || t.type === 'civilian' || spared(s.owner, t)) continue;
      const d = Math.hypot(t.x - req.x, t.z - req.z) - (types?.[t.type]?.radius ?? 0.5);
      if (d < bd && Math.sqrt(dist2(s, t)) - (types?.[t.type]?.radius ?? 0.5) <= R) { b = t; bd = d; }
    }
    if (b) return { t: b };
    if (list.includes('building')) { const st = structures?.()?.at?.(s.owner, req.x, req.z, 3); if (st && Math.hypot(st.x - s.x, st.z - s.z) - (st.r ?? 3) <= R) return { st }; }
    // 2026-12-03 ("click an area the ship/s all selected shell that area"): nothing there: the volley goes at the spot
    // itself and hits what is there when it lands (shotsLand)
    if (Math.hypot(req.x - s.x, req.z - s.z) <= R) return { spot: { x: req.x, z: req.z, r: 3 } };
    return null;
  }
  const GUN_SLOT = { broadside: 'broadside', bowCannon: 'bowcannon' };   // gun key -> its slot (sim/special_cast.js)
  function cannons(s, now) {
    const foe = foeOf(s);
    if (!foe) { delete s.fighting; return; }
    if (s.sorder?.kind === 'engage' && s.sorder.t != null && spared(s.owner, state.entities[s.sorder.t])) s.sorder = { kind: 'stay' };   // its target is being boarded
    // s.fighting: a gun on auto has a target in reach, loaded or not (the ship's card says Attacking, its gun slots flash; 2026-11-24)
    if (!((now + (s.id?.length ?? 0)) % 10)) { const on = !s.holdFire && (kindOf(s).guns || []).some(key => { const g = GUN()[key], slot = GUN_SLOT[key]; return g && !g.from && (!slot || gunAuto(s, slot)) && !!aim(s, g, foe); });
      if (on || s.gat || s.sorder?.kind === 'engage') s.fighting = true; else delete s.fighting; }
    for (const key of kindOf(s).guns || []) {
      const g = GUN()[key], slot = GUN_SLOT[key], req = slot ? gunWanted(state, s, slot) : null;
      if (!g || g.from || now < (s.gunAt?.[key] ?? 0) || (now + key.length) % 5) continue;   // look for a target every 5 ticks
      if (!req && (s.holdFire || (slot && !gunAuto(s, slot)))) continue;   // Z or auto off: only an aimed shot
      const a = req ? aimAt(s, g, foe, req) : aim(s, g, foe); if (!a) continue;
      const tg = a.t || a.st || a.spot;
      if (g.runOutTicks && (s.runOut?.key !== key || now > s.runOut.at + 20)) {   // S8 (2026-11-23): the guns run out first, then the broadside fires
        s.runOut = { key, at: now + g.runOutTicks };
        state.casts?.push({ kind: 'shipRunOut', gun: key, a: s.id, x: s.x, z: s.z, tx: tg.x, tz: tg.z, heading: s.heading ?? 0, balls: g.balls ?? 1, place: 'world' });
        continue;
      }
      if (s.runOut?.key === key && now < s.runOut.at) continue;
      delete s.runOut;
      const d = Math.sqrt(dist2(s, tg)), flight = Math.max(2, Math.ceil(d / (g.speed ?? 52) * 20));
      // 2026-12-04: at a troop or a bare spot each ball lands on its own scattered spot and hits whoever is there
      // (sim/cannon_ball.js, war.cannonBall); ships, siege guns and buildings keep the old whole-volley hit
      const CB = (a.t && !a.t.ship && !isSiege(a.t)) || a.spot ? data.war?.cannonBall : null;
      const spots = CB ? Array.from({ length: g.balls ?? 1 }, () => scatterSpot(CB, s, tg, g.range ?? 30, rng)) : null;
      (state.frontier.shipShots ||= []).push({ a: s.id, by: s.owner, unit: s.warUnit, ...(a.t ? { t: a.t.id } : a.st ? { key: a.st.key } : { area: true, x: tg.x, z: tg.z }), damage: (g.balls ?? 1) * (g.ballDamage ?? 0), unitShare: g.unitShare ?? 0.5, at: now + flight,
        ...(spots ? { balls: spots, ballDamage: g.ballDamage ?? 0, foe } : {}) });
      (s.gunAt ||= {})[key] = now + (g.reloadTicks ?? 300); s.firedAt = now; (s.gunFired ||= {})[key] = now;   // gunFired: for the slot's flash (ability_rows)
      if (slot) gunDone(s, slot);
      const n = g.balls ?? 1, hitR = spots ? (CB.scatterFar ?? 4) + 1 : a.t ? types?.[a.t.type]?.radius ?? 1 : tg.r ?? 3;   // scattered balls on land all show as ground hits (render/ship_fx.js), not water splashes
      const fx = tg.x - s.x, fz = tg.z - s.z, FL = Math.hypot(fx, fz) || 1, fu = fx / FL, fw = fz / FL;   // scattered balls drawn where they land: [across, along]
      const spread = spots ? spots.map(o => [-fw * (o.x - tg.x) + fu * (o.z - tg.z), fu * (o.x - tg.x) + fw * (o.z - tg.z)]) : n > 1 ? SPREAD.slice(0, n) : [[0, 0]];
      state.casts?.push({ kind: key === 'broadside' ? 'shipBroadside' : 'shipCannon', gun: key, a: s.id, t: a.t?.id ?? null, key: a.st?.key ?? null, x: s.x, z: s.z, tx: tg.x, tz: tg.z, heading: s.heading ?? 0, balls: n, spread, hitR, flightTicks: flight, place: 'world' });
      { const dx = tg.x - s.x, dz = tg.z - s.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;   // the balls in flight (drawing only: an 'a' that is no unit never hits, combat.js)
        spread.forEach(([p, q], k) => (state.projectiles ||= []).push({ kind: 'cannonball', a: `ship:${s.id}:${k}`, t: null, tower: true, ship: true, x: s.x, z: s.z, tx: tg.x - uz * p + ux * q, tz: tg.z + ux * p + uz * q, place: 'world', at: now, until: now + flight + k, damage: 0 })); }
      if (key === 'broadside') s.broadAt = now;
    }
  }
  function shotsLand(now) {
    const list = state.frontier?.shipShots; if (!list?.length) return;
    const due = list.filter(o => o.at <= now); if (!due.length) return;
    state.frontier.shipShots = list.filter(o => o.at > now); if (!state.frontier.shipShots.length) delete state.frontier.shipShots;
    for (const o of due) {
      const src = state.entities[o.a], by = { id: `ship:${o.a}`, type: types?.[src?.type] ? src.type : 'warship', owner: o.by, x: src?.x ?? 0, z: src?.z ?? 0, place: 'world', dir: src?.dir ?? 0, model: src?.model || 'ship_war', shipGun: true };
      if (o.balls) {   // 2026-12-04: scattered balls, each on its own spot (sim/cannon_ball.js); a bare-spot volley that hits nobody falls on a building there
        let n = 0;
        for (const b of o.balls) n += landBall({ state, cfg: data.war?.cannonBall, x: b.x, z: b.z, damage: o.ballDamage, radiusOf: t => types?.[t.type]?.radius,
          foe: t => t.owner === o.foe && alive(t) && !t.ship && t.type !== 'horse' && t.type !== 'civilian' && !spared(o.by, t), hit: (t, d) => hit?.(by, t, d, false, 'cannon') });
        if (n || !o.area) continue;
        const st = structures?.()?.at?.(o.by, o.x, o.z, 3); if (st && structures().damage(o.by, st, o.damage, 'siege')) (state.structureHits ||= []).push({ a: by.id, key: st.key, x: st.x, z: st.z, kind: 'siege', ship: true });
        continue;
      }
      if (o.area) {   // an area shot: the enemy nearest the spot (within 6) takes it, else an enemy building on it
        const foe = src ? foeOf(src) : null; let b = null, bd = 6;
        if (foe) for (const t of Object.values(state.entities)) { if (t.owner !== foe || !alive(t) || t.type === 'horse' || t.type === 'civilian' || spared(o.by, t)) continue;
          const d = Math.hypot(t.x - o.x, t.z - o.z) - (types?.[t.type]?.radius ?? 0.5); if (d < bd) { b = t; bd = d; } }
        if (b) o.t = b.id; else { const st = structures?.()?.at?.(o.by, o.x, o.z, 3); if (st) o.key = st.key; else continue; }
      }
      if (o.key) { const st = structures?.()?.find?.(o.key); if (st && structures().damage(o.by, st, o.damage, 'siege')) (state.structureHits ||= []).push({ a: by.id, key: st.key, x: st.x, z: st.z, kind: 'siege', ship: true }); continue; }
      const t = state.entities[o.t]; if (!t || t.dead || t.downed || t.place !== 'world') continue;
      if (t.ship) { if (!spared(o.by, t)) shelter(t, o.damage, by); }
      else if (!t.aboard && !t.garrison) hit?.(by, t, Math.round(o.damage * o.unitShare), false, 'cannon');
    }
  }
  function deckGun(s, now) {
    if (!(kindOf(s).guns || []).includes('deckGatling')) return;
    const g = GUN().deckGatling || {}, R = types?.[g.from]?.gatling; if (!R) return;
    const foe = foeOf(s), stop = () => { if (s.gat?.firing != null) state.casts?.push({ kind: 'gatlingStop', a: s.id, x: s.x, z: s.z, place: 'world', deck: true }); delete s.gat; };
    const req = gunWanted(state, s, 'deckgun');   // aimed by the player (2026-11-23): fire toward the click
    if (!foe || (s.holdFire && !req && !s.gat?.spot)) { stop(); return; }
    const range = g.range ?? R.range ?? 13, min = R.minRange ?? 0;
    const reachOf = () => s.gat?.spot ? range + (g.spotRadius ?? 5) : range;
    const wl = navOf?.('world')?.wallLine, open = t => !wl || wl(s.x, s.z, t.x, t.z, g.deckSkip ?? 3);   // 2026-11-25: palisades, walls and buildings stop it, as for the land Gatling
    const foes = () => Object.values(state.entities).filter(t => t.owner === foe && alive(t) && !t.ship && t.type !== 'horse' && t.type !== 'civilian' && dist2(s, t) <= reachOf() ** 2 && dist2(s, t) >= min * min && open(t));
    if (req) { gunDone(s, 'deckgun'); const ang = Math.atan2(req.z - s.z, req.x - s.x), spot = { x: req.x, z: req.z };
      if (s.gat) Object.assign(s.gat, { ang, spot }); else { s.gat = { state: 'spin', until: now + (R.spinTicks ?? 20), ang, spot }; return; } }
    if (!s.gat) {
      if ((now + 2) % 5 || !gunAuto(s, 'deckgun')) return;
      const l = foes(); if (!l.length) return;
      const n = l.reduce((b, t) => !b || dist2(s, t) < dist2(s, b) || (dist2(s, t) === dist2(s, b) && t.id < b.id) ? t : b, null);
      s.gat = { state: 'spin', until: now + (R.spinTicks ?? 20), ang: Math.atan2(n.z - s.z, n.x - s.x) }; return;
    }
    const G = s.gat;
    if (G.state === 'spin') { if (now < G.until) return; Object.assign(G, { state: 'fire', firing: now, end: now + (R.burstTicks ?? 100) }); }
    if (now >= G.end) { stop(); return; }
    const k = now - G.firing, every = R.everyTicks ?? 4;
    if (k % 2 && k % every) return;
    // aimed (2026-11-23): enemy ships in its cone take the burst too, at the hull table's gatling share
    const l = [...foes(), ...(G.spot ? Object.values(state.entities).filter(t => t.ship && !t.dead && t.owner === foe && dist2(s, t) <= reachOf() ** 2) : [])];
    if (!l.length && !G.spot) { stop(); return; }
    // aimed at a spot (2026-11-23, as the land Gatling's Unload): it sweeps the spot for the whole burst, enemies there or not
    if (G.spot) G.ang = Math.atan2(G.spot.z - s.z, G.spot.x - s.x);   // it keeps facing the spot while the ship moves (2026-11-23)
    else if (k % (R.turnTicks ?? 10) === 0) { const n = l.reduce((b, t) => !b || dist2(s, t) < dist2(s, b) ? t : b, null); G.ang = Math.atan2(n.z - s.z, n.x - s.x); }
    // aimed (2026-11-23): it fires into the circle cast on (spotRadius round the spot), and winds down once the ship
    // has sailed out of range of it; on its own it sweeps a cone
    const half = (R.coneDeg ?? 30) * Math.PI / 360, cx = Math.cos(G.ang), cz = Math.sin(G.ang), sr = g.spotRadius ?? 5;
    if (G.spot && dist2(s, G.spot) > (range + sr) * (range + sr)) { stop(); return; }
    const cone = G.spot ? l.filter(t => dist2(G.spot, t) <= sr * sr) : l.filter(t => { const d = Math.sqrt(dist2(s, t)) || 1; return ((t.x - s.x) * cx + (t.z - s.z) * cz) / d >= Math.cos(half); });
    if (!cone.length && !G.spot) return;
    const reach = G.spot ? Math.max(3, Math.sqrt(dist2(s, G.spot))) : null;
    if (k % 2 === 0) state.casts?.push({ kind: 'gatlingShot', a: s.id, x: s.x, z: s.z, place: 'world', dir: dirIndex(Math.cos(G.ang), Math.sin(G.ang)), deck: true, ang: G.ang, heading: s.heading ?? 0, reach: reach ?? Math.sqrt(Math.min(...cone.map(t => dist2(s, t)))), ...(G.spot ? { spread: sr } : {}) });
    if (k % every === 0) {
      const dmg = Math.round((R.damage ?? 0) * (g.damageMul ?? 1));
      const gunner = { id: s.id, type: g.from, owner: s.owner, x: s.x, z: s.z, place: 'world', dir: s.dir ?? 0, model: s.model };   // a hull takes it as a Gatling's
      for (const t of cone) if (t.ship) shelter(t, dmg, gunner); else hit?.(s, t, dmg, false, 'bullet');
      // aimed (2026-11-23): an enemy building in the circle takes buildingShot a shot as melee (light: about one grunt hitting it)
      const st = G.spot && g.buildingShot ? structures?.()?.near?.(s.owner, G.spot.x, G.spot.z, sr) : null;
      if (st && structures().damage(s.owner, st, g.buildingShot, 'melee')) (state.structureHits ||= []).push({ a: s.id, key: st.key, x: st.x, z: st.z, kind: 'ranged', ship: true });
      s.firedAt = now;
    }
  }
  // the kind of hit a hull takes from an attacker (war.ships.hullDamage): ship and siege guns are siege
  function hullKind(a) {
    if (a?.shipGun || a?.ship || a?.siegeTower) return 'siege';
    const u = types?.[a?.type];
    return u?.gatling ? 'gatling' : u?.siege ? 'siege' : u?.projectile?.bomb ? 'bomb' : u?.projectile ? 'ranged' : 'melee';
  }
  // a hero or crew off a lost ship: downed at the landing L (the nearest landable shore in the circle)
  function ashore(u, L, k = 0) {
    const [ox, oz] = followOffset?.(k % 36) || [0, 0], n = navOf?.('world'), at = L?.land || { x: u.x, z: u.z };
    const [x, z] = n?.nearestFree?.(at.x + ox * 0.9, at.z + oz * 0.9) || [at.x, at.z];
    delete u.aboard; delete u.inShip; delete u.boardShip;
    Object.assign(u, { x, z, hp: 0, washed: state.tick ?? 0 }); forget?.(u.id); down?.(u);
  }
  // S8: one who fell in a boarding fight washes ashore (as from a wreck), with the alert the wreck gives
  function wash(u, s, k = 0) {
    const L = landingFor(grid(), s.x, s.z, waterOf(s), { box: boxOf(s), maxR: (data?.war?.circleRadius ?? 900) * 2 });
    ashore(u, L, k);
    state.casts?.push({ kind: 'boardWashed', a: s.id, t: u.id, x: s.x, z: s.z, place: 'world', ashore: L?.land || null, owner: u.owner, hero: u.type === 'hero' });
    if (u.type === 'hero') state.news?.push({ kind: 'boardWashed', clan: u.owner, hero: true, x: s.x, z: s.z, ashore: L?.land || null });
  }
  // plan 1.6: plain troops aboard drown; the hero and crew wash ashore downed at the nearest landable shore in the circle
  function sink(s, by = null) {
    const g = grid(), box = boxOf(s), L = landingFor(g, s.x, s.z, waterOf(s), { box, maxR: (data?.war?.circleRadius ?? 900) * 2 });
    const list = riders(s), [hx, hz] = [Math.sin(s.heading ?? 0), Math.cos(s.heading ?? 0)], half = s.warUnit === 'transport' ? 3.6 : 4.4;
    let dk = 0;
    list.forEach((u, k) => {
      delete u.aboard; delete u.inShip; delete u.boardShip;
      if (u.warTroop) {   // S6: they drown in the sea round the wreck (render/ship_fx.js draws them half under, then gone)
        const t = ((dk % 5) / 4 - 0.5) * 1.5 * half, sd = dk & 1 ? 1 : -1, off = 1.8 + (dk++ % 3) * 0.8;
        Object.assign(u, { dead: true, diedAt: state.tick ?? 0, hp: 0, anim: 'idle', drowned: s.id, x: s.x + hx * t + hz * sd * off, z: s.z + hz * t - hx * sd * off }); return; }
      ashore(u, L, k);
    });
    for (const u of Object.values(state.entities)) if (u.boardShip === s.id) delete u.boardShip;
    state.casts?.push({ kind: 'shipSunk', a: s.id, x: s.x, z: s.z, place: 'world', ashore: L?.land || null, berth: L?.berth || null, washed: list.filter(u => !u.warTroop).length, owner: s.owner, hero: list.some(u => u.type === 'hero') });
    // S4: news for the alert (src/news_callouts.js): the owner's camera follows his hero ashore when he was aboard, else an alert and a ping
    state.news?.push({ kind: 'shipSunk', clan: s.owner, by: by?.owner ?? null, unit: s.warUnit, x: s.x, z: s.z, ashore: L?.land || null, hero: list.some(u => u.type === 'hero'), lost: list.filter(u => u.warTroop).length });
    Object.assign(s, { dead: true, diedAt: state.tick ?? 0, hp: 0, anim: 'idle', sorder: { kind: 'stay' } });
    delete s.loadQueue;
  }

  // ---- S7 war end (plan 1.9): when a war ends (war_end.js rout calls leave before the war record goes), each ship of
  // that war (of one clan when only it gives up) with the hero or crew aboard first sails to its landing and puts only
  // them off: the defender at its town's harbour (a river town: the shore nearest the hall), the attacker at the shore by
  // its slipway, else the shore nearest its camp hall. Then it sails away from the town, fades over war.rout.seconds
  // and leaves the map (war_end.js removes routed units); troops in the hold go with it. s.leave = { from, landBy, off }.
  function leave(w, clan = null) {
    boarding.stop(w.id);   // S8: a boarding in that war stops where it stands
    const now = state.tick ?? 0, t = state.frontier?.settlements?.[w.town], from = { x: t?.x ?? w.x ?? 0, z: t?.z ?? w.z ?? 0 }, g = grid();
    for (const s of Object.values(state.entities)) {
      if (!s.ship || s.dead || s.leave || s.warTroop !== w.id || (clan != null && s.owner !== clan)) continue;
      delete s.loadQueue; s.holdFire = true; delete s.gat;
      s.leave = { from, landBy: now + Math.round((S().leaveLandSeconds ?? 90) * 20) };
      if (!riders(s).some(u => !u.warTroop)) { goOff(s); continue; }
      delete s.rout;   // not fading yet: it lands its people first
      const camp = w.camp, slip = camp?.buildings?.find(b => b.type === 'slipway' && b.stage === 'built'), hall = camp?.buildings?.find(b => b.type === 'camp_hall');
      const harbour = world?.sites?.find(x => x.id === t?.site)?.harbor;
      const p = s.owner === w.defender ? harbour ? { x: harbour.x ?? harbour[0], z: harbour.z ?? harbour[1] } : from : slip || hall || from;
      const water = waterOf(s), L = landingFor(g, p.x, p.z, water, { maxR: 2000 });
      const pts = L?.berth && shipPath(g, [s.x, s.z], [L.berth.x, L.berth.z], { water });
      if (!pts) { goOff(s); continue; }
      s.sorder = { kind: 'land', x: L.berth.x, z: L.berth.z, land: L.land, pts: pts.slice(1), blocked: L.blocked, unload: true };
    }
  }
  // sail away from the town and fade (war_end.js removes it when its rout runs out; anyone still aboard is set ashore)
  function goOff(s) {
    const now = state.tick ?? 0, R = data?.war?.rout || {}, g = grid(), water = waterOf(s), f = s.leave?.from || { x: s.x, z: s.z };
    s.leave = { ...(s.leave || {}), off: true };
    s.rout = { start: now, until: now + Math.round((R.seconds ?? 6) * 20), x: s.x, z: s.z };
    const d = Math.hypot(s.x - f.x, s.z - f.z) || 1, run = R.run ?? 70;
    const to = nearestSailable(g, s.x + (s.x - f.x) / d * run, s.z + (s.z - f.z) / d * run, water, 60);
    const pts = to && shipPath(g, [s.x, s.z], [to.x, to.z], { water });
    s.sorder = pts ? { kind: 'move', x: to.x, z: to.z, pts: pts.slice(1) } : { kind: 'stay' };
  }
  // a leaving ship: once its hero and crew are off (or it waited too long), away it goes
  function leaving(s) {
    const L = s.leave;
    if (!L || L.off) return;
    const keep = riders(s).some(u => !u.warTroop), k = s.sorder?.kind;
    if (!keep || (state.tick ?? 0) >= L.landBy || (k !== 'land' && k !== 'unload')) goOff(s);
  }

  function strand(u) {
    const L = landingFor(grid(), u.x, u.z, 'big', { maxR: 2000 }), at = L?.land || { x: u.x, z: u.z }, n = navOf?.('world');
    const [x, z] = n?.nearestFree?.(at.x, at.z) || [at.x, at.z];
    delete u.aboard; delete u.inShip; delete u.boardShip;
    Object.assign(u, { x, z, anim: 'idle' }); forget?.(u.id);
    if (u.type !== 'hero') u.order = { kind: 'move', x, z };
  }
  function tick(dt = 1 / 20) {
    const now = state.tick ?? 0;
    for (const u of Object.values(state.entities)) {   // All aboard calls that ran out
      if (u.shipBoard && (u.dead || u.downed || u.jailed || u.aboard)) delete u.shipBoard;
      else if (u.shipBoard && now >= u.shipBoard.until) allAboard(u);
      // a rider whose ship is gone without sinking (a war that ended took it: S7 lands them first): set ashore
      if (u.inShip && !state.entities[u.inShip]) strand(u);
    }
    shotsLand(now);   // S4: cannon balls in flight land
    for (const s of Object.values(state.entities)) {
      if (!s.ship) continue;
      if (s.dead) { if (riders(s).length) sink(s); continue; }
      if ((s.hp ?? 1) <= 0) { sink(s); continue; }
      s.sorder ||= { kind: 'stay' };
      if (s.order) delete s.order;   // land orders never reach a ship (order() takes it out); a stray one is dropped
      if (s.gunReq && !s.locked) gunSail(s, now);
      const k = s.sorder.kind;
      if (s.locked) s.anim = 'idle';   // S8: locked in a boarding: no sailing, loading, mending or firing
      else if (k === 'move' || k === 'attackmove' || k === 'land' || k === 'board') sail(s, dt);
      else if (k === 'engage') engageStep(s, dt);
      else if (k === 'gunsail') gunSailStep(s, dt);
      else if (k === 'unload') { s.anim = 'idle'; unloadStep(s); }
      else s.anim = 'idle';
      if (s.leave) leaving(s);   // S7: the war is over
      else if (!s.locked && (s.sorder.kind === 'stay' || s.sorder.kind === 'unload')) loadStep(s);
      if (now % 10 === 0 && !s.locked) mend(s, 10);   // S3 dock repair, every half second
      if (!s.dead && s.hp > 0 && !s.leave && !s.locked) { cannons(s, now); deckGun(s, now); }   // S4 guns
      if (s.anim === 'idle' && now - (s.broadAt ?? -1e9) < 30) s.anim = 'attack';   // lying still after a volley: the broadside clip
      for (const u of riders(s)) {   // riders sit inside
        if (u.jailed) { delete u.aboard; delete u.inShip; continue; }
        Object.assign(u, { x: s.x, z: s.z, place: 'world', anim: 'idle' });
        delete u.order; delete u.attackTarget; delete u.swing; forget?.(u.id);
      }
    }
    boarding.tick();   // S8 boarding (boarding.js)
  }

  const boarding = createBoarding({ state, data, grid, kindOf, radiusOf, waterOf, boxOf, foeOf, riders, wash, say });
  return { isShip, of, riders, order, command, use, prompt, ringCount: hero => inRing(hero).length, spawn, launch, yardsOf, tick, shelter, sink, holdOf, room, boxOf, shoreOf, leave, boarding, get world() { return world; } };
}
