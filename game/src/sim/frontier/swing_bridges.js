// Swing bridges (P7, plan war_build/world_variety/p7_water_plan.md, 2026-12-01). Every road bridge on the island
// (world.json fords, kind 'bridge') is a deck that turns about 90 degrees on a stone pier in mid river. Shut (the
// normal state) it carries walkers and stops big ships; open it lets big ships through and stops walkers.
// - Peace (no war circle holds the bridge): it opens by itself when a big ship comes within peace.reach, and shuts
//   peace.openSeconds after the last one has gone.
// - War (a war circle holds the winch hut): only the winch turns it. A unit of a war side standing within
//   winchReach of the hut works it for winchSeconds, then the deck turns over turnSeconds. 2026-12-04 ("let the side
//   with more troops in it work the winch. yea this is best way"): the side with more units in that ring works it;
//   even numbers wait; nobody of the asking side there starts it again. (Before: any enemy in the ring stopped it.) Orders: open, shut, holdOpen, holdShut (a hold keeps the general's hands off for that
//   clan), auto (the general's default again). The general opens for its own ships and shuts against the enemy's.
// - A deck that starts to turn pushes anyone standing on it to the nearer bank; a deck that starts to shut pushes
//   big ships out from under it. It cannot be destroyed.
// State: state.frontier.bridges[id] = { turn (0 shut .. 1 open), open (where it is turning to), want, wantBy,
// hold, holdBy, work, peaceUntil, auto }. Plain data, saved with the frontier.
import { waterGrid, setCrossingOpen, crossingCells, nearestSailable } from './water_nav.js';
import { passable, terrainAt, drawnWet, crossingCellsOf } from '../world_data.js';

// The bridges' shapes from the world data (pure, shared with the drawing: src/world_features.js): middle, flow
// direction (t), across (n), deck half length, deck half width, and the winch hut (past one deck end, beside the road,
// on the first side with walkable ground).
export function bridgeGeometry(worldData, SB = {}, rules = worldData?.rules || {}) {
  const out = [];
  (worldData?.fords || []).forEach((c, index) => {
    if (c.kind !== 'bridge') return;
    const r = (worldData.rivers || []).find(v => v.id === c.river); if (!r?.points?.length) return;
    let best = Infinity, tx = 1, tz = 0;
    for (let k = 0; k < r.points.length - 1; k++) { const a = r.points[k], b = r.points[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1,
      u = Math.max(0, Math.min(1, ((c.x - a[0]) * dx + (c.z - a[1]) * dz) / l)), d = Math.hypot(a[0] + u * dx - c.x, a[1] + u * dz - c.z);
      if (d < best) { best = d; const n = Math.sqrt(l); tx = dx / n; tz = dz / n; } }
    const nx = -tz, nz = tx, half = (r.width ?? 100) / 2 + (SB.overhang ?? 6), w = rules.bridgeHalfWidth ?? 10.5;
    const H = SB.hut || {}, beyond = half + (H.beyond ?? 3), aside = H.aside ?? 27;   // defaults = frontier.json (world_features.js, chunk_gen.js and wandering_folk.js call without SB, so keep these equal)
    // 2026-12-02 (huts "50% closer"): `beyond` counts from the real bank (the last river cell out from the deck middle),
    // not from the river's listed width, which is far wider than the water at narrow crossings
    const bank = side => { for (let s = 0; s <= 300; s += 2) if (terrainAt(worldData, c.x + nx * s * side, c.z + nz * s * side) !== 'r') return s; return half; };
    let hut = null;
    for (const side of [1, -1]) for (const a of [aside, -aside]) for (let more = 0; more <= 30 && !hut; more += 2) {
      const d = (worldData.terrain ? bank(side) + (H.beyond ?? 3) : beyond) + more, x = c.x + nx * d * side + tx * a, z = c.z + nz * d * side + tz * a;
      if (!worldData.terrain || passable(worldData, x, z)) hut = { x, z, side };
    }
    hut ||= { x: c.x + nx * beyond, z: c.z + nz * beyond, side: 1 };
    // 2026-12-02 (the user chose "two halves fold to banks": one turning deck on a mid-river pier lay across most of a bent
    // river when open): two leaves, one per bank. Each turns a quarter round on a pivot just past its shore, on the road's
    // centre line, and folds along its bank (mostly over the bank, leafOnto over the water), so the whole middle of the
    // river opens for ships at any angle. As render/swing_bridge_fx.js draws them from world_features bridgeSpans: middle
    // = the middle of the drawn water, shore = how far each end must reach before the whole width is on land; fold = the
    // way along the flow it folds (+1 = along t), the side with more open ground and never onto the winch hut.
    let leaves = null, mid = { x: c.x, z: c.z };   // mid: the middle of the drawn deck (the ford point can sit off the water's middle)
    const HUT_CLEAR = 16;   // 2026-12-03 ("the winch hut needs to be clear of the bridge ... where its end rotation state is"): a leaf never folds within this of the hut
    if (worldData.terrain) {
      const wet = (x, z) => drawnWet(worldData, x, z), onto = SB.leafOnto ?? w / 2;
      const edge = sign => { let last = 0, dry = 0; for (let s = 0; s <= 200; s += 2) { if (wet(c.x + nx * s * sign, c.z + nz * s * sign)) { last = s; dry = 0; } else if ((dry += 2) > 12 && s > 12) break; } return last * sign; };
      const lo = edge(-1), hi = edge(1), m = (lo + hi) / 2, mx = c.x + nx * m, mz = c.z + nz * m;
      mid = { x: mx, z: mz };
      const shore = sign => Math.max(...[-w, 0, w].map(e => { let last = 0, dry = 0;
        for (let s = 0; s <= 260; s += 1) { if (wet(mx + nx * s * sign + tx * e, mz + nz * s * sign + tz * e)) { last = s; dry = 0; } else if ((dry += 1) > 10 && s > (hi - m)) break; }
        return last; }));
      leaves = [-1, 1].map(k => {
        const len = shore(k) + onto, x = mx + nx * len * k, z = mz + nz * len * k;
        const room = f => { let n = 0; for (let d = len - w; d <= len + w; d += 3) for (let u = 3; u <= len; u += 3) {
          const px = mx + nx * d * k + tx * u * f, pz = mz + nz * d * k + tz * u * f;
          if (wet(px, pz) || passable(worldData, px, pz)) n++; if (Math.hypot(px - hut.x, pz - hut.z) < HUT_CLEAR) n -= 50; } return n; };
        return { k, x, z, len, fold: room(1) >= room(-1) ? 1 : -1 };
      });
    }
    out.push({ id: c.id, index, x: c.x, z: c.z, mid, tx, tz, nx, nz, half, w, hut, leaves });
  });
  return out;
}

// the water a deck sweeps as it turns, as circles round each leaf's pivot (ships stay out of them until the deck is fully
// open: ships.js); a leaf's far corner is its length and half the width from the pivot
// 2026-12-03 ("the ship cant sail into the bridge area once its open"): where a fully open leaf lies, folded along its
// bank: from its pivot the leaf's length along the flow (the way it folds), the deck's half width to each side.
// inLeaf: is (x, z) within m of an open leaf of b (the leaf it is in, or null)
export const inLeaf = (b, x, z, m = 0) => (b.leaves || []).find(l => { const dx = x - l.x, dz = z - l.z, a = (dx * b.tx + dz * b.tz) * l.fold, n = Math.abs(dx * b.nx + dz * b.nz);
  return a >= -b.w - m && a <= l.len + m && n <= b.w + m; }) || null;
export const bridgeSweeps = b => b.leaves ? b.leaves.map(l => ({ x: l.x, z: l.z, r: Math.hypot(l.len, b.w) })) : [{ x: b.x, z: b.z, r: b.half }];

export function createSwingBridges({ state, data, worldData, war = () => null, areas = () => null }) {
  const B = () => data?.war?.swingBridge || {}, R = () => worldData?.rules || {};
  const f = () => state.frontier;
  let geo = null;
  const bridges = () => geo ||= bridgeGeometry(worldData, data?.war?.swingBridge || {});
  const byId = id => bridges().find(b => b.id === id) || null;
  function rec(id) {
    const fr = f(); if (!fr) return null;
    fr.bridges ||= {};
    return fr.bridges[id] ||= { turn: 0, open: false };
  }
  const turnOf = id => f()?.bridges?.[id]?.turn ?? 0;
  // where a point sits on the deck: u along the flow, v across the river (0 = the middle)
  const local = (b, x, z) => { const dx = x - b.x, dz = z - b.z; return [dx * b.tx + dz * b.tz, dx * b.nx + dz * b.nz]; };
  const onDeck = (b, x, z, pad = 0) => { const [u, v] = local(b, x, z); return Math.abs(u) <= b.w + pad && Math.abs(v) <= b.half + pad; };

  // walkers' blockers: the shut deck's footprint over the water, as small boxes, for every deck not fully shut.
  // 2026-12-02 ("a big invisible collision box" round the hut): only boxes over river cells; the authored half
  // reaches well onto the banks where the river is narrow, and those banks stay walkable.
  function deckBoxes() {
    const out = [];
    for (const b of bridges()) {
      if (!(turnOf(b.id) > 0)) continue;
      const step = b.w;
      for (let v = -b.half + step; v <= b.half - step + 1e-6; v += step) {
        const x = b.x + b.nx * v, z = b.z + b.nz * v;
        if (worldData?.terrain && terrainAt(worldData, x, z) !== 'r') continue;
        out.push({ minX: x - b.w, maxX: x + b.w, minZ: z - b.w, maxZ: z + b.w, bridge: b.id });
      }
    }
    return out;
  }
  // the clans whose units stand at a bridge's winch (living, on the island, not aboard)
  // how many units of each side stand in the winch ring (Map clan -> count)
  function countsAt(b, sides) {
    const reach = B().winchReach ?? 8, out = new Map();
    for (const e of Object.values(state.entities || {})) {
      if (e.dead || e.downed || e.jailed || e.place !== 'world' || e.ship || e.inShip || e.garrison || e.worker || e.cannon) continue;
      if (!sides.has(e.owner) || Math.hypot(e.x - b.hut.x, e.z - b.hut.z) > reach) continue;
      out.set(e.owner, (out.get(e.owner) || 0) + 1);
    }
    return out;
  }
  const atWinch = (b, sides) => new Set(countsAt(b, sides).keys());
  // the war sides that may work a bridge's winch (the sides of every war whose circle holds the hut)
  function sidesAt(b) {
    const s = new Set();
    for (const w of war()?.warsAt?.(b.hut.x, b.hut.z) || []) { s.add(w.attacker); s.add(w.defender); }
    return s;
  }
  const inWar = b => sidesAt(b).size > 0;
  // TEST ONLY (2026-12-02, frontier.json war.swingBridge.peaceTest; set false to reverse): out of a war, whoever has a
  // unit at the hut works the winch as in a war, and a hand hold keeps passing ships from swinging it
  const ctlSides = (b, clan) => { const s = sidesAt(b); return s.size || !B().peaceTest || clan == null ? s : new Set([clan]); };
  const bigShips = () => Object.values(state.entities || {}).filter(e => e.ship && !e.dead && (data?.war?.ships?.kinds?.[e.warUnit]?.water || 'big') === 'big');

  // push walkers on the deck to the nearer bank end
  function clearDeck(b) {
    for (const e of Object.values(state.entities || {})) {
      if (e.dead || e.place !== 'world' || e.ship || e.inShip || !onDeck(b, e.x, e.z, 1)) continue;
      // 2026-12-02: to the first dry walkable ground past the deck end (the authored half can fall short of the bank)
      const [, v] = local(b, e.x, e.z), first = v >= 0 ? 1 : -1;
      let to = null;
      for (const side of [first, -first]) { for (let d = b.half + 3; d <= b.half + 160 && !to; d += 2) { const x = b.x + b.nx * d * side, z = b.z + b.nz * d * side;
        if ((!worldData?.terrain || passable(worldData, x, z)) && !onDeck(b, x, z, 1)) to = [x, z]; } if (to) break; }
      to ||= [b.x + b.nx * (b.half + 3) * first, b.z + b.nz * (b.half + 3) * first];
      e.x = to[0]; e.z = to[1];
      if (e.path) delete e.path;
    }
  }
  // push big ships out from under a deck that starts to shut (and out of the water its leaves sweep)
  function clearWater(b) {
    if (!worldData?.terrain) return;
    const g = waterGrid(worldData), cells = new Set(crossingCells(g, b.index));
    for (const s of bigShips()) {
      const k = Math.floor(s.z / g.cell) * g.W + Math.floor(s.x / g.cell);
      const sweeps = bridgeSweeps(b), inSweep = sweeps.some(c => Math.hypot(s.x - c.x, s.z - c.z) < c.r + 4);
      if (!cells.has(k) && !onDeck(b, s.x, s.z, 4) && !inSweep) continue;
      const [u] = local(b, s.x, s.z), side = u >= 0 ? 1 : -1, out = Math.max(b.w + g.cell * 2, ...sweeps.map(c => c.r + 8));   // out of the leaves' way too
      const to = nearestSailable(g, b.x + b.tx * out * side, b.z + b.tz * out * side, 'big', 200);
      if (to) { s.x = to.x; s.z = to.z; }
    }
  }
  // the water grid follows the decks: a fully open deck's crossing cells are big ships' water
  function syncWater() {
    if (!worldData?.terrain) return;
    const g = waterGrid(worldData);
    for (const b of bridges()) setCrossingOpen(g, b.index, turnOf(b.id) >= 1);
  }

  // the island route graph follows the decks too (2026-12-04, armies ordered across a river with the bridge open
  // froze the game; "the fix should apply for all such scenarios"): only a fully shut deck is a way over in route()
  const routeSeen = new WeakMap();   // areas object -> Map(bridge id -> walkable as last told)
  function syncRoutes() {
    const A = areas?.(); if (!A?.setCrossing || !worldData?.terrain) return;
    const seen = routeSeen.get(A) || (routeSeen.set(A, new Map()), routeSeen.get(A));
    for (const b of bridges()) {
      const walk = turnOf(b.id) === 0;
      if ((seen.get(b.id) ?? true) === walk) continue;
      seen.set(b.id, walk);
      A.setCrossing(crossingCellsOf(worldData, b.index), walk);
    }
  }
  const walkable = id => turnOf(id) === 0;

  function tick() {
    if (!f() || !bridges().length) return;
    const now = state.tick ?? 0, T = B(), turnStep = 1 / Math.max(1, (T.turnSeconds ?? 3) * 20);
    for (const b of bridges()) {
      const r = rec(b.id), sides = sidesAt(b);
      if (sides.size) {   // war: the winch
        r.auto = false;
        if (r.want != null && r.want !== r.open) {
          const n = countsAt(b, sides), mine = n.get(r.wantBy) || 0, most = Math.max(0, ...[...n].filter(([c]) => c !== r.wantBy).map(([, k]) => k));
          if (mine > most) {   // more of them in the ring than of anyone else: they work it
            r.work = (r.work || 0) + 1;
            if (r.work >= (T.winchSeconds ?? 5) * 20) { r.open = r.want; r.want = null; r.work = 0; }
          } else if (!mine) r.work = 0;   // even or fewer: it waits; walked away: start again
        } else if (r.want === r.open) { r.want = null; r.work = 0; }
      } else {   // peace: big ships open it by themselves
        const P = T.peace || {}, reach = P.reach ?? 60;
        if (T.peaceTest && r.want != null) {   // TEST ONLY: the winch by hand in peace
          if (r.want === r.open) { r.want = null; r.work = 0; }
          else if (atWinch(b, new Set([r.wantBy])).has(r.wantBy)) { r.work = (r.work || 0) + 1; if (r.work >= (T.winchSeconds ?? 5) * 20) { r.open = r.want; r.want = null; r.work = 0; r.auto = false; } }
          else r.work = 0;
        }
        if (T.peaceTest && r.hold) { /* held by hand: ships wait */ }
        else if (bigShips().some(s => Math.hypot(s.x - b.x, s.z - b.z) <= reach + b.half)) { r.open = true; r.auto = true; r.peaceUntil = now + (P.openSeconds ?? 6) * 20; }
        else if (r.auto && r.open && now >= (r.peaceUntil ?? 0)) { r.open = false; r.auto = false; }
        if (!T.peaceTest) { r.want = null; r.work = 0; }
      }
      const was = r.turn || 0;
      if (r.open && was < 1) { if (was === 0) clearDeck(b); r.turn = Math.min(1, was + turnStep); }
      else if (!r.open && was > 0) { if (was === 1) clearWater(b); r.turn = Math.max(0, was - turnStep); }
    }
    syncWater();
    syncRoutes();
  }

  function receipt(e, c, ok, reason = '') {
    const fr = f(); fr.receiptSeq = (fr.receiptSeq || 0) + 1;
    (fr.receipts ||= []).push({ seq: fr.receiptSeq, tick: state.tick ?? 0, clan: e.owner ?? null, action: c.action, ok, reason });
    if (!ok && reason && state.clans?.[e.owner] && c.by !== 'general') state.clans[e.owner].notice = { tick: state.tick, text: reason };
    return true;
  }
  // { type: 'frontier', action: 'bridgeWinch', bridge, mode: 'open' | 'shut' | 'holdOpen' | 'holdShut' | 'auto' }
  function command(e, c) {
    if (c.action !== 'bridgeWinch') return false;
    const b = byId(c.bridge); if (!b) return receipt(e, c, false, 'No such bridge');
    const clan = e.owner, sides = ctlSides(b, clan);
    if (!sides.has(clan)) return receipt(e, c, false, 'Only the sides of a war work this winch');
    if (!atWinch(b, sides).has(clan)) return receipt(e, c, false, 'Send someone to the winch hut first');   // 2026-12-04: the general too
    const r = rec(b.id), m = c.mode;
    if (!['open', 'shut', 'holdOpen', 'holdShut', 'auto'].includes(m)) return receipt(e, c, false, 'Unknown winch order');
    if (c.by === 'general' && r.hold && r.holdBy === clan) return receipt(e, c, false, 'The bridge is held by hand');
    if (m === 'auto') { if (r.holdBy === clan) { r.hold = null; r.holdBy = null; } return receipt(e, c, true); }
    const open = m === 'open' || m === 'holdOpen';
    if (m === 'holdOpen' || m === 'holdShut') { r.hold = open ? 'open' : 'shut'; r.holdBy = clan; }
    else if (c.by !== 'general' && r.holdBy === clan) { r.hold = null; r.holdBy = null; }
    // 2026-12-04 ("bridge wont close", 0 enemies at the hut): a general asking for what is already being wound
    // (by anyone) leaves it alone; it used to take the winch over each review and restart the hand at the hut
    // (bug check the same night: only while that side still stands at the winch. It asked and walked off: the general,
    // whose own man is there, takes the winch over, else the deck would wait for ever on a hand that is gone)
    if (c.by === 'general' && r.want === open && (r.wantBy === clan || atWinch(b, sides).has(r.wantBy))) return receipt(e, c, true);
    if (r.want !== open || r.wantBy !== clan) r.work = 0;
    r.want = open; r.wantBy = clan;
    return receipt(e, c, true);
  }
  // for the general and the card: what a bridge is doing
  function view(id) {
    const b = byId(id); if (!b) return null;
    const r = f()?.bridges?.[id] || { turn: 0, open: false };
    return { id, x: b.x, z: b.z, hut: { ...b.hut }, turn: r.turn || 0, open: !!r.open, want: r.want ?? null, wantBy: r.wantBy ?? null, hold: r.hold || null, holdBy: r.holdBy ?? null,
      work: (r.work || 0) / Math.max(1, (B().winchSeconds ?? 5) * 20), inWar: inWar(b), test: !inWar(b) && !!B().peaceTest, reach: B().winchReach ?? 8 };
  }
  const list = () => bridges().map(b => view(b.id));
  return { bridges, list, view, tick, command, deckBoxes, walkable, syncRoutes, onDeck: (id, x, z, pad) => { const b = byId(id); return !!b && onDeck(b, x, z, pad); }, atWinch: (id, clan) => { const b = byId(id); return !!b && atWinch(b, ctlSides(b, clan)).has(clan); } };
}
