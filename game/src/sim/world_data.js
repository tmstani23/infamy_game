// World data (frontier W1): read-only helpers and the validator for game/data/world.json.
// Pure module: no DOM, no three.js, no randomness. Coordinates: x east, z south, world units.
// Rule numbers (spacing, route counts, choke radii, road costs) live in world.rules.

import { shorelineTopology } from './shoreline.js';

const BLOCKED = new Set(['m', 'w']);        // never walkable
const UNBUILDABLE = new Set(['m', 'w', 'r', 'k']);

function grid(world) {
  const t = world.terrain;
  return { cell: t.cell, rows: t.rows, nz: t.rows.length, nx: t.rows[0]?.length || 0 };
}

// Terrain code letter at a world point ('p', 'f', ...). Off the grid counts as sea ('w').
export function terrainAt(world, x, z) {
  const g = grid(world);
  const i = Math.floor(z / g.cell), j = Math.floor(x / g.cell);
  if (i < 0 || j < 0 || i >= g.nz || j >= g.nx) return 'w';
  const code = g.rows[i][j];
  return world.terrain.shoreline?.radius ? shorelineTopology(world).codeAt(x, z, code) : code;
}

export function terrainName(world, x, z) {
  return world.terrain.codes[terrainAt(world, x, z)] || 'unknown';
}

// River water is walkable only on the crossing art (2026-11-20): a ford's gravel bar or a bridge deck.
// Each crossing is a strip across its river: `along` = half its size along the flow (ford: the bounding box of
// the gravel bar's oval, see below; 2026-12-01 replaced the old rules.fordAlong rectangle; bridge: rules.bridgeHalfWidth, half the
// plank strip's width in world_crossings.json bridge.width), `lo..hi` = across the river from bank to bank
// (river terrain cells, plus a margin). passable() tests the exact point; crossingCell() says whether a
// 50-unit river cell holds part of a crossing, so the route graph keeps it and chunk_gen rasterizes it finely.
const crossCache = new WeakMap();
function crossingBands(world) {
  let list = crossCache.get(world);
  if (list) return list;
  const rules = world.rules || {};
  list = (world.fords || []).map(f => {
    const r = (world.rivers || []).find(r => r.id === f.river);
    let tx = 1, tz = 0;
    if (r) {
      let best = Infinity;
      for (let i = 0; i < r.points.length - 1; i++) {
        const [a, b] = [r.points[i], r.points[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((f.x - a[0]) * dx + (f.z - a[1]) * dz) / l));
        const d = Math.hypot(a[0] + t * dx - f.x, a[1] + t * dz - f.z);
        if (d < best) { best = d; const n = Math.sqrt(l); tx = dx / n; tz = dz / n; }
      }
    }
    const nx = -tz, nz = tx, edge = (sign, u = 0) => { const ox = f.x + tx * u, oz = f.z + tz * u; let s = 0; while (s < 400 && rawCode(world, ox + nx * (s + 5) * sign, oz + nz * (s + 5) * sign) === 'r') s += 5; return (s + 15) * sign; };
    // Bridge band reaches the furthest river edge across the whole deck width (centre and both deck sides), so a slanted bank does not cut the walkways short
    if (f.kind === 'bridge') { const along = rules.bridgeHalfWidth ?? 10.5, us = [-along, 0, along];
      return { x: f.x, z: f.z, tx, tz, along, lo: Math.min(...us.map(u => edge(-1, u))), hi: Math.max(...us.map(u => edge(1, u))) }; }
    // Ford (2026-12-01, "still passable quite a ways beyond the ford"): walk the painted gravel bar's own oval,
    // not a rectangle across the whole river. Mirrors world_paint.js fordAt / world_crossings.json fordBed:
    // barAlong = fordBed.along, across = painted water half-width + fordBed.bankMargin (at least acrossMin).
    // Walkable inside the oval out to rules.fordBarEdge (0.78 = where the bar is about half shown), plus a
    // neck rules.fordNeck units each side of the centre line so both banks always connect to the bar.
    const barAlong = rules.fordBarAlong ?? 105, barEdge = rules.fordBarEdge ?? 0.78, neck = rules.fordNeck ?? 20;
    let half = 0;
    for (const sign of [-1, 1]) { let last = 0, dry = 0; for (let s = 0; s <= 150; s += 2) { if (drawnWet(world, f.x + nx * s * sign, f.z + nz * s * sign)) { last = s; dry = 0; } else if ((dry += 2) > 12 && s > 12) break; } half = Math.max(half, last); }
    const across = Math.max(rules.fordAcrossMin ?? 14, half + (rules.fordBankMargin ?? 5));
    // at a bend the bar can reach river water past the straight bank-to-bank scan, so the band covers the oval too
    const c = across * barEdge;
    return { x: f.x, z: f.z, tx, tz, along: Math.max(barAlong * barEdge, neck), lo: Math.min(edge(-1), -c), hi: Math.max(edge(1), c), oval: { a: barAlong * barEdge, c, neck } };
  });
  crossCache.set(world, list);
  return list;
}
function rawCode(world, x, z) {
  const g = grid(world), i = Math.floor(z / g.cell), j = Math.floor(x / g.cell);
  return (i < 0 || j < 0 || i >= g.nz || j >= g.nx) ? 'w' : g.rows[i][j];
}
// drawn water (shoreline fillets included), as world_paint.js waterAt > 0.5 (also the swing bridges' leaves)
export function drawnWet(world, x, z) {
  const raw = rawCode(world, x, z);
  return 'wr'.includes(world.terrain.shoreline?.radius ? shorelineTopology(world).codeAt(x, z, raw, true) : raw);
}
const inBand = (f, x, z, grow) => {
  const dx = x - f.x, dz = z - f.z, u = dx * f.tx + dz * f.tz, v = -dx * f.tz + dz * f.tx;
  return Math.abs(u) <= f.along + grow && v >= f.lo - grow && v <= f.hi + grow;
};
// exact walk test: bridge = its deck strip; ford = the bar's oval plus the bank-to-bank neck
const onCrossing = (f, x, z) => {
  if (!inBand(f, x, z, 0)) return false;
  const o = f.oval;
  if (!o) return true;
  const dx = x - f.x, dz = z - f.z, u = dx * f.tx + dz * f.tz, v = -dx * f.tz + dz * f.tx;
  return Math.abs(u) <= o.neck || (u / o.a) ** 2 + (v / o.c) ** 2 <= 1;
};
function nearFord(world, x, z) {
  return crossingBands(world).some(f => onCrossing(f, x, z));
}
// The 50-unit river cell around (x, z) holds part of a ford bar or bridge deck.
export function crossingCell(world, x, z) {
  if (rawCode(world, x, z) !== 'r') return false;
  const T = world.terrain.cell, h = T / 2, cx = (Math.floor(x / T) + 0.5) * T, cz = (Math.floor(z / T) + 0.5) * T;
  return crossingBands(world).some(f => inBand(f, cx, cz, h * (Math.abs(f.tx) + Math.abs(f.tz))));
}

// The river cells of one crossing (world.fords[index]), as [i, j] terrain cells: the cells crossingCell() keeps in the
// island route graph for it (P7 2026-12-04: an open swing bridge takes its cells out of the graph again).
export function crossingCellsOf(world, index) {
  const f = crossingBands(world)[index], T = world.terrain.cell, out = [];
  if (!f) return out;
  const reach = Math.hypot(f.along, Math.max(Math.abs(f.lo), Math.abs(f.hi))) + T;
  for (let i = Math.floor((f.z - reach) / T); i <= Math.floor((f.z + reach) / T); i++) for (let j = Math.floor((f.x - reach) / T); j <= Math.floor((f.x + reach) / T); j++) {
    const x = (j + 0.5) * T, z = (i + 0.5) * T;
    if (rawCode(world, x, z) === 'r' && inBand(f, x, z, T / 2 * (Math.abs(f.tx) + Math.abs(f.tz)))) out.push([i, j]);
  }
  return out;
}

// Beside a bridge (2026-12-02, "i can still run up on the side here then up onto the bridge"): the drawn shore's
// rounded corners can paint water over cells the sim keeps as land (shoreline.js visual corners, every corner within
// rules.fordRadius of a crossing). Within BRIDGE_SIDE units of a bridge, drawn water counts as river; the deck strip
// itself never is cut. Later 2026-12-02 ("still run ... along the water side of the bridge"): those land cells were
// never cut finely, so the rule did nothing there; bridgeSideCell() names them for chunk_gen, and the reach covers
// every visual corner round the bridge.
const BRIDGE_SIDE = 200;
function besideBridgeWater(world, x, z) {
  for (const f of crossingBands(world)) {
    if (f.oval) continue;
    const dx = x - f.x, dz = z - f.z;
    if (dx * dx + dz * dz > BRIDGE_SIDE * BRIDGE_SIDE || Math.abs(dx * f.tx + dz * f.tz) <= f.along) continue;
    return drawnWet(world, x, z);
  }
  return false;
}
// The 50-unit land cell around (x, z) has drawn water beside a bridge in it (a rounded corner's tip): chunk_gen cuts
// it into fine rectangles like a crossing cell.
export function bridgeSideCell(world, x, z) {
  if ('wr'.includes(rawCode(world, x, z))) return false;
  const T = world.terrain.cell, x0 = Math.floor(x / T) * T, z0 = Math.floor(z / T) * T, cx = x0 + T / 2, cz = z0 + T / 2;
  if (!crossingBands(world).some(f => !f.oval && Math.hypot(cx - f.x, cz - f.z) < BRIDGE_SIDE + T)) return false;
  for (const [ax, sx] of [[x0, 1], [x0 + T, -1]]) for (const [az, sz] of [[z0, 1], [z0 + T, -1]]) for (const d of [1.5, 7, 13, 18]) {
    if (besideBridgeWater(world, ax + sx * d, az + sz * 1.5) || besideBridgeWater(world, ax + sx * 1.5, az + sz * d)) return true;
  }
  return false;
}

// Walkable on foot: not mountain or water; river only at a ford or bridge.
export function passable(world, x, z) {
  const c = terrainAt(world, x, z);
  if (BLOCKED.has(c)) return false;
  if (c === 'r') return nearFord(world, x, z);
  return !besideBridgeWater(world, x, z);
}

// How deep the drawn river water is under a walker (2026-12-01, wading look; render/wade_fx.js draws it): 0 = dry
// (no river, or a bridge deck), 0.15 on a ford's gravel bar (thin water over it, world_crossings.json fordBed.waterLevel)
// rising to 0.4 at its rim and 0.45 in the bank-to-bank neck, 1 = open river water
// (only the Ferryman's charm walks there). Purely a reading of the map; nothing in the sim uses it.
// P7f (2026-12-02): in a stream (world.streams, drawn as shallow water) 0.1 at its edge to 0.22 mid-stream.
export function wadeDepth(world, x, z) {
  if (rawCode(world, x, z) !== 'r') { const e = streamEdge(world, x, z); return e < 0 ? 0.1 + 0.12 * Math.min(1, -e / 3) : 0; }
  if (!drawnWet(world, x, z)) return 0;
  let d = 1;
  for (const f of crossingBands(world)) {
    if (!inBand(f, x, z, 0)) continue;
    const o = f.oval;
    if (!o) return 0;   // a bridge: on the deck
    const dx = x - f.x, dz = z - f.z, u = dx * f.tx + dz * f.tz, v = -dx * f.tz + dz * f.tx, r = Math.sqrt((u / o.a) ** 2 + (v / o.c) ** 2);
    d = Math.min(d, r <= 1 ? 0.15 + 0.25 * Math.max(0, (r - 0.55) / 0.45) : Math.abs(u) <= o.neck ? 0.45 : 1);
  }
  return d;
}

// Streams (P7f, 2026-12-02): each world.streams line is drawn as shallow wading water (world_paint.js, look in
// world_crossings.json streamBed). Streams sit on land cells, so walking is never blocked; boats: fishing only
// (sim/frontier/water_nav.js). The drawn line runs through the stream's points on a Catmull-Rom curve with a gentle
// meander (at most STREAM.wander units, fading out over the first and last 60 so it still meets its lake and river),
// and widens from STREAM.half[0] at its head to STREAM.half[1] at its mouth.
export const STREAM = { half: [5, 8], wander: 4, step: 6, bucket: 64, reach: 24 };
const streamCache = new WeakMap();
function streamIndex(world) {
  let c = streamCache.get(world);
  if (c) return c;
  const segs = [], buckets = new Map(), B = STREAM.bucket, key = (i, j) => i * 100003 + j;
  (world.streams || []).forEach((s, si) => {
    const P = s.points;
    if (!P || P.length < 2) return;
    const pts = [];
    for (let k = 0; k < P.length - 1; k++) {
      const p0 = P[Math.max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(P.length - 1, k + 2)];
      const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STREAM.step));
      for (let q = 0; q < n; q++) {
        const t = q / n, t2 = t * t, t3 = t2 * t, cr = i => 0.5 * (2 * p1[i] + (p2[i] - p0[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t3);
        pts.push([cr(0), cr(1)]);
      }
    }
    pts.push([P.at(-1)[0], P.at(-1)[1]]);
    const sL = [0];
    for (let k = 1; k < pts.length; k++) sL.push(sL[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const L = sL.at(-1) || 1, [h0, h1] = STREAM.half;
    const line = pts.map((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1, d = sL[k];
      const off = Math.max(0, Math.min(1, d / 60, (L - d) / 60)) * STREAM.wander * (0.7 * Math.sin(d / 26 + si * 1.7) + 0.3 * Math.sin(d / 9.5 + si * 4.1));
      return [p[0] - dz / n * off, p[1] + dx / n * off, h0 + (h1 - h0) * d / L];
    });
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], g = Math.max(a[2], b[2]) + STREAM.reach, sg = segs.push([a, b]) - 1;
      for (let j = Math.floor((Math.min(a[1], b[1]) - g) / B); j <= Math.floor((Math.max(a[1], b[1]) + g) / B); j++)
        for (let i = Math.floor((Math.min(a[0], b[0]) - g) / B); i <= Math.floor((Math.max(a[0], b[0]) + g) / B); i++) {
          const q = key(i, j); let l = buckets.get(q); if (!l) buckets.set(q, l = []); l.push(sg); }
    }
  });
  c = { segs, buckets, key };
  streamCache.set(world, c);
  return c;
}
// Signed distance from (x, z) to the nearest stream's drawn edge: below 0 in the water, above 0 on the bank.
// Exact up to STREAM.reach units out; anything farther (or no stream near) answers Infinity.
export function streamEdge(world, x, z) {
  const { segs, buckets, key } = streamIndex(world), list = buckets.get(key(Math.floor(x / STREAM.bucket), Math.floor(z / STREAM.bucket)));
  if (!list) return Infinity;
  let best = Infinity;
  for (const s of list) {
    const [a, b] = segs[s], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0;
    const e = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - (a[2] + (b[2] - a[2]) * t);
    if (e < best) best = e;
  }
  return best <= STREAM.reach ? best : Infinity;
}

export function buildable(world, x, z) {
  return !UNBUILDABLE.has(terrainAt(world, x, z));
}

// ---------- grid search helpers (validator and tools only) ----------

export function buildGrids(world) {
  const g = grid(world), { cell, nx, nz, rows } = g;
  const pass = new Uint8Array(nx * nz);
  const choke = new Int16Array(nx * nz).fill(-1);   // index into chokes[]
  const cost = new Float32Array(nx * nz);
  const chokes = [];
  const cx = j => (j + 0.5) * cell, cz = i => (i + 0.5) * cell;
  const mark = (list, kind, radius, onlyCode) => {
    for (const p of list || []) {
      const k = chokes.push({ id: p.id, kind }) - 1;
      const rc = Math.ceil(radius / cell);
      const pi = Math.floor(p.z / cell), pj = Math.floor(p.x / cell);
      for (let i = Math.max(0, pi - rc); i <= Math.min(nz - 1, pi + rc); i++)
        for (let j = Math.max(0, pj - rc); j <= Math.min(nx - 1, pj + rc); j++) {
          if (onlyCode && rows[i][j] !== onlyCode) continue;
          if (Math.hypot(cx(j) - p.x, cz(i) - p.z) < radius && choke[i * nx + j] < 0) choke[i * nx + j] = k;
        }
    }
  };
  mark(world.passes, 'pass', world.rules.passRadius, null);
  mark(world.fords, 'ford', world.rules.fordRadius, 'r');
  const rc = world.rules.roadCost;
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const c = rows[i][j], k = i * nx + j;
    const ok = !BLOCKED.has(c) && (c !== 'r' || (choke[k] >= 0 && chokes[choke[k]].kind === 'ford'));
    pass[k] = ok ? 1 : 0;
    cost[k] = rc[c] ?? 99;
  }
  return { ...g, pass, choke, chokes, cost, cx, cz };
}

const cellOf = (G, x, z) => {
  const i = Math.floor(z / G.cell), j = Math.floor(x / G.cell);
  return (i < 0 || j < 0 || i >= G.nz || j >= G.nx) ? -1 : i * G.nx + j;
};

// Flood fill over passable cells from `start`, skipping cells whose choke is in `banned`.
function flood(G, start, banned) {
  const seen = new Uint8Array(G.nx * G.nz);
  if (start < 0 || !G.pass[start]) return seen;
  const stack = [start]; seen[start] = 1;
  while (stack.length) {
    const k = stack.pop(), i = (k / G.nx) | 0, j = k % G.nx;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a >= G.nz || b >= G.nx) continue;
      const n = a * G.nx + b;
      if (seen[n] || !G.pass[n] || (banned && G.choke[n] >= 0 && banned.has(G.choke[n]))) continue;
      seen[n] = 1; stack.push(n);
    }
  }
  return seen;
}

// Cheapest 8-way path by road cost from src to dst, avoiding banned chokes. Returns cell list or null.
function shortest(G, src, dst, banned) {
  const N = G.nx * G.nz, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const heap = [];   // [d, k] binary min-heap
  const push = (d, k) => { heap.push([d, k]); let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; let c = 0;
      for (;;) { const l = 2 * c + 1, r = l + 1; let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } }
    return top; };
  dist[src] = 0; push(0, src);
  const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];
  while (heap.length) {
    const [d, k] = pop();
    if (k === dst) break;
    if (d > dist[k]) continue;
    const i = (k / G.nx) | 0, j = k % G.nx;
    for (const [di, dj, m] of steps) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= G.nz || b >= G.nx) continue;
      const n = a * G.nx + b;
      if (!G.pass[n] || (G.choke[n] >= 0 && banned.has(G.choke[n]))) continue;
      const nd = d + G.cost[n] * m;
      if (nd < dist[n]) { dist[n] = nd; prev[n] = k; push(nd, n); }
    }
  }
  if (dist[dst] === Infinity) return null;
  const path = [dst];
  while (path[path.length - 1] !== src) path.push(prev[path[path.length - 1]]);
  return { cells: path.reverse(), cost: dist[dst] * G.cell };
}

// Count routes from a site to the capital that share no pass or ford (chokes within
// rules.siteChokeIgnore of the site don't count: every route leaves through them).
// A route that crosses no choke at all can't be cut, so it counts as enough.
export function countRoutes(world, x, z, G = buildGrids(world)) {
  const need = world.rules.minRoutes, cap = cellOf(G, world.capital.x, world.capital.z);
  const src = cellOf(G, x, z), banned = new Set();
  let n = 0, first = null;
  while (n < need) {
    const r = shortest(G, src, cap, banned);
    if (!r) break;
    first ||= r; n++;
    const used = new Set();
    for (const k of r.cells) {
      const c = G.choke[k]; if (c < 0) continue;
      const i = (k / G.nx) | 0, j = k % G.nx;
      if (Math.hypot(G.cx(j) - x, G.cz(i) - z) >= world.rules.siteChokeIgnore) used.add(c);
    }
    if (!used.size) { n = need; break; }
    for (const c of used) banned.add(c);
  }
  return { routes: n, travelCost: first ? Math.round(first.cost) : null };
}

function insidePoly(poly, x, z) {
  let inside = false;
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, za] = poly[a], [xb, zb] = poly[b];
    if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) inside = !inside;
  }
  return inside;
}

export function onIsland(world, x, z) {
  return insidePoly(world.coast, x, z) || (world.islets || []).some(s => Math.hypot(s.x - x, s.z - z) <= s.r);
}

// Returns a list of problems: [{ code, id, msg }]. Empty list = valid.
export function validateWorld(world) {
  const out = [], bad = (code, id, msg) => out.push({ code, id, msg: `${id ? id + ': ' : ''}${msg}` });
  if (!world?.rules) { bad('no_rules', null, 'world.rules missing'); return out; }
  const g = grid(world), R = world.rules;
  if (!g.nz || g.rows.some(r => r.length !== g.nx)) bad('grid', null, 'terrain rows missing or uneven');
  if (g.nx * g.cell !== world.size.w || g.nz * g.cell !== world.size.h) bad('grid', null, 'terrain grid does not match size');
  for (const r of g.rows) for (const c of r) if (!world.terrain.codes[c]) { bad('grid', null, `unknown terrain code '${c}'`); return out; }
  if (!world.capital) { bad('no_capital', null, 'capital missing'); return out; }

  const G = buildGrids(world);
  const pts = [['capital', [{ id: 'capital', ...world.capital }]], ['site', world.sites], ['node', world.nodes],
    ['camp', world.camps], ['pass', world.passes], ['ford', world.fords]];
  for (const [kind, list] of pts) for (const p of list || []) {
    if (!onIsland(world, p.x, p.z)) bad('off_island', p.id, `${kind} is outside the coast`);
  }
  for (const s of world.sites || []) {
    const c = terrainAt(world, s.x, s.z);
    if (UNBUILDABLE.has(c)) bad('bad_ground', s.id, `site on ${world.terrain.codes[c]}`);
  }
  for (const [kind, list] of [['node', world.nodes], ['camp', world.camps]]) for (const p of list || []) {
    const c = terrainAt(world, p.x, p.z);
    if (c === 'w' && kind === 'node' && R.waterNodeKinds?.includes(p.kind)) continue;
    if (BLOCKED.has(c)) bad('bad_ground', p.id, `${kind} on ${world.terrain.codes[c]}`);
  }
  const sites = world.sites || [];
  for (let a = 0; a < sites.length; a++) for (let b = a + 1; b < sites.length; b++) {
    const d = Math.hypot(sites[a].x - sites[b].x, sites[a].z - sites[b].z);
    if (d < R.minSiteSpacing) bad('too_close', sites[a].id, `${Math.round(d)} u from ${sites[b].id} (min ${R.minSiteSpacing})`);
  }

  // reachability, and no single pass seals any site off
  const cap = cellOf(G, world.capital.x, world.capital.z);
  if (cap < 0 || !G.pass[cap]) bad('capital_blocked', 'capital', 'capital cell is not passable');
  const reach = flood(G, cap, null);
  const siteCell = s => cellOf(G, s.x, s.z);
  for (const s of sites) if (!reach[siteCell(s)]) bad('unreachable', s.id, 'no land route to the capital');
  G.chokes.forEach((c, k) => {
    if (c.kind !== 'pass') return;
    const r = flood(G, cap, new Set([k]));
    const pt = (world.passes || []).find(q => q.id === c.id);
    const cut = sites.filter(s => reach[siteCell(s)] && !r[siteCell(s)]
      && Math.hypot(pt.x - s.x, pt.z - s.z) >= R.siteChokeIgnore);   // a pass at the site's door is its own exit, not a seal
    if (cut.length) bad('pass_seals', c.id, `blocking this pass cuts off ${cut.map(s => s.id).join(', ')}`);
  });
  for (const s of sites) {
    if (!reach[siteCell(s)]) continue;
    const { routes } = countRoutes(world, s.x, s.z, G);
    if (routes < R.minRoutes) bad('few_routes', s.id, `${routes} independent route(s) to the capital (min ${R.minRoutes})`);
  }

  // unbuildable share of land (unreachable buildable pockets count as unbuildable)
  let land = 0, unb = 0;
  for (let k = 0; k < G.nx * G.nz; k++) {
    const c = g.rows[(k / G.nx) | 0][k % G.nx];
    if (c === 'w') continue;
    land++;
    if (UNBUILDABLE.has(c) || !reach[k]) unb++;
  }
  if (land && unb / land > R.maxUnbuildableShare)
    bad('too_unbuildable', null, `${Math.round(100 * unb / land)}% of land unbuildable (max ${Math.round(100 * R.maxUnbuildableShare)}%)`);

  // harbors and sea lanes
  const isWater = (x, z) => terrainAt(world, x, z) === 'w';
  const nextToWater = (x, z) => [[g.cell, 0], [-g.cell, 0], [0, g.cell], [0, -g.cell]].some(([dx, dz]) => isWater(x + dx, z + dz));
  const ports = { capital: world.capital.port || null };
  for (const s of sites) if (s.harbor) {
    ports[s.id] = s.harbor;
    if (isWater(s.harbor.x, s.harbor.z) || !nextToWater(s.harbor.x, s.harbor.z)) bad('bad_harbor', s.id, 'harbor is not a shore cell');
  }
  if (world.capital.port && (isWater(world.capital.port.x, world.capital.port.z) || !nextToWater(world.capital.port.x, world.capital.port.z)))
    bad('bad_harbor', 'capital', 'capital port is not a shore cell');
  for (const l of world.seaLanes || []) {
    const a = ports[l.from], b = ports[l.to];
    if (!a || !b || l.from === l.to) { bad('bad_lane', l.id, 'must join two harbors'); continue; }
    const p = l.points, end = R.laneEndSlack;
    if (Math.hypot(p[0][0] - a.x, p[0][1] - a.z) > end || Math.hypot(p.at(-1)[0] - b.x, p.at(-1)[1] - b.z) > end) {
      bad('bad_lane', l.id, 'ends are not at its harbors'); continue;
    }
    let dry = null;
    for (let q = 0; q + 1 < p.length && !dry; q++) {
      const L = Math.hypot(p[q + 1][0] - p[q][0], p[q + 1][1] - p[q][1]), n = Math.max(1, Math.ceil(L / (g.cell / 2)));
      for (let t = 0; t <= n; t++) {
        const x = p[q][0] + (p[q + 1][0] - p[q][0]) * t / n, z = p[q][1] + (p[q + 1][1] - p[q][1]) * t / n;
        if (Math.hypot(x - a.x, z - a.z) < end || Math.hypot(x - b.x, z - b.z) < end) continue;
        if (!isWater(x, z)) { dry = [Math.round(x), Math.round(z)]; break; }
      }
    }
    if (dry) bad('bad_lane', l.id, `crosses land at ${dry.join(', ')}`);
  }
  return out;
}
