import { RICH_NAME, RICH_GIVES } from './sim/resource_spots.js';
import { bridgeGeometry } from './sim/frontier/swing_bridges.js';
import { SCREEN_RIGHT } from './sim/geometry.js';
// Basic camp dressing, read from authored locations. Decorative only; no navigation changes.
export function campPropsInChunk(world,x0,z0,size) {
  return (world.camps || []).filter(c=>c.kind==='bandit' && c.x>=x0 && c.z>=z0 && c.x<x0+size && c.z<z0+size)
    .map(c=>({kind:'campfire',art:'campfire',x:c.x,z:c.z,light:true,feature:c.id}));
}

// Ruins and caches: every one of these spots now holds a find with its own painted piece (world variety P5,
// data/hidden_places.json, drawn by render/finds_fx.js). The old stand-ins (a ruined granary on each ruin, a cairn on
// each cache) stood on top of those pieces (2026-11-30: a granary on the Samurai's grave), so nothing is put here now.
export function findPropsInChunk() { return []; }
// The relic places' hand-set look (2026-11-30): a centrepiece and a ring of props around it, from world_paint.json
// dress (x,z of each place in data/hidden_places.json). The props are drawn only, like the camp props; the painting stands at centreAt and its solid boxes are walk blockers (sim/chunk_gen.js). Items are [art, dx, dz, scale?, flip?].
export function dressPropsInChunk(dress,x0,z0,size) {
  const out=[];
  for(const d of dress?.places||[]) for(const [art,dx,dz,s=1,flip=0] of [[d.centre,...(d.centreAt||[0,0])],...(d.items||[])]) {
    const x=d.x+dx,z=d.z+dz;
    if(art&&x>=x0&&x<x0+size&&z>=z0&&z<z0+size) out.push({kind:'site_dress',art,x,z,s,flip:!!flip,feature:d.id});
  }
  return out;
}

// Loop 1 crossings: the river's unit direction at a ford or bridge, from its authored river line.
export function riverDirection(world,f) {
  const r=(world.rivers||[]).find(r=>r.id===f.river);if(!r)return {tx:1,tz:0,width:100};
  let best=Infinity,tx=1,tz=0;
  for(let i=0;i<r.points.length-1;i++){
    const [a,b]=[r.points[i],r.points[i+1]],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1;
    const t=Math.max(0,Math.min(1,((f.x-a[0])*dx+(f.z-a[1])*dz)/l)),d=Math.hypot(a[0]+t*dx-f.x,a[1]+t*dz-f.z);
    if(d<best){best=d;const n=Math.sqrt(l);tx=dx/n;tz=dz/n;}
  }
  return {tx,tz,width:r.width||100};
}

// Swing road bridges (P7, 2026-12-01; was a plain plank strip). Every road bridge is a deck turning on a stone pier in
// mid river (sim/frontier/swing_bridges.js). bridgeSpans = each bridge's drawn line: its length follows the painted
// water (wetAt(x,z) -> 0..1, world_paint.js waterAt), not the authored river width, so it only overhangs each bank a
// little; mid = the middle of the water there (the pier), n = across the river, t = along the flow, end = length of
// each stone landing at a bank (ABUT, mostly on land), deck = length of the turning deck, with at least FIXED_MIN of
// fixed boards each side between it and the landing. render/swing_bridge_fx.js draws the whole bridge from small
// repeating pieces (2026-12-02); crossingPropsInChunk only places the winch hut (a standing prop at the sim's hut
// spot, flipped so its chain runs toward the bridge). Fords have no prop: world_paint.js paints their gravel bed.
const ABUT = 8, FIXED_MIN = 4;
const DECK_MAX = 96;   // the turning deck's longest; a longer crossing (V1-F3 over a lake corner) gets longer fixed parts
// 2026-12-04 ("the minimap should be exact"): where a crossing's map mark goes. A bridge's world.json point can sit
// well off the water's middle; its mark goes on the middle of the drawn deck (bridgeGeometry mid). Fords keep their point.
const crossMarks = new WeakMap();
export function crossingMark(world, f) {
  if (f?.kind !== 'bridge' || !world?.terrain) return { x: f.x, z: f.z };
  let m = crossMarks.get(world);
  if (!m) { m = new Map(bridgeGeometry(world).map(g => [g.id, g.mid])); crossMarks.set(world, m); }
  return m.get(f.id) || { x: f.x, z: f.z };
}
export function bridgeSpans(world, cfg = {}, wetAt = null) {
  const over = cfg.overhang ?? 6, w = cfg.width ?? 3, end = ABUT;
  const geo = new Map(bridgeGeometry(world).map(g => [g.id, g]));
  return (world.fords || []).filter(f => f.kind === 'bridge').map(f => {
    const { tx, tz, width } = riverDirection(world, f), nx = -tz, nz = tx;
    let lo = -width / 2, hi = width / 2;
    if (wetAt) {   // walk out from the crossing along each side until the water ends (a river mouth's sea never counts)
      const edge = sign => { let last = 0, dry = 0; for (let s = 0; s <= 200; s += 2) { if (wetAt(f.x + nx * s * sign, f.z + nz * s * sign) > 0.5) { last = s; dry = 0; } else if ((dry += 2) > 12 && s > 12) break; } return last * sign; };
      lo = edge(-1); hi = edge(1);
    }
    const mid = (lo + hi) / 2, len = hi - lo + over * 2, x = f.x + nx * mid, z = f.z + nz * mid;
    // shore = how far out from the middle each end must reach before the whole width is on land: the shore runs across
    // the bridge at a slant, so the edge lines (e = +-w/2) can meet it well after the centre line (2026-12-02)
    let shore = [hi - mid, hi - mid];
    if (wetAt) shore = [-1, 1].map(sign => Math.max(...[-w / 2, 0, w / 2].map(e => {
      let last = 0, dry = 0;
      for (let s = 0; s <= 260; s += 1) { if (wetAt(x + nx * s * sign + tx * e, z + nz * s * sign + tz * e) > 0.5) { last = s; dry = 0; } else if ((dry += 1) > 10 && s > (hi - mid)) break; }
      return last;
    })));
    return { id: f.id, f, x, z, tx, tz, nx, nz, len, w, end, shore, deck: Math.max(w, Math.min(DECK_MAX, len - 2 * end - 2 * FIXED_MIN)), angle: Math.atan2(tx, -tz), hut: geo.get(f.id)?.hut || null,
      fold: geo.get(f.id)?.leaves?.map(l => l.fold) || [1, -1] };   // 2026-12-02: each leaf's fold along the flow (sim/frontier/swing_bridges.js)
  });
}
export function crossingPropsInChunk(world,x0,z0,size,cfg={},wetAt=null) {
  const out = [], inChunk = (x, z) => x >= x0 && z >= z0 && x < x0 + size && z < z0 + size;
  for (const s of bridgeSpans(world, cfg, wetAt)) {
    if (!inChunk(s.f.x, s.f.z)) continue;
    if (s.hut) {   // the painted chain runs out to the lower left; flip when the bridge lies to the right on screen
      const dx = s.x - s.hut.x, dz = s.z - s.hut.z;
      out.push({ kind: 'winch_hut', art: 'winch_hut', x: s.hut.x, z: s.hut.z, flip: dx * SCREEN_RIGHT.x + dz * SCREEN_RIGHT.z > 0, feature: s.f.id });
    }
    // lantern posts (2026-12-02: "line the bridges with lantern posts"): a pair flanking the road at each bank end, just
    // past where a folded leaf lies (pivot shore + w/4, the leaf w/2 either side of it), so they never stand in its way
    for (const k of [-1, 1]) for (const side of [-1, 1]) {
      const d = k * ((s.shore?.[k < 0 ? 0 : 1] ?? s.len / 2) + s.w / 4 + s.w / 2 + 9), e = side * (s.w / 2 + 1.5);   // 2026-12-03 ("one is off the outside of the wall"): 9 past the folded leaf's outer wall, was 2
      out.push({ kind: 'lantern_post', art: 'lantern_post', x: s.x + s.nx * d + s.tx * e, z: s.z + s.nz * d + s.tz * e, feature: s.f.id });
    }
  }
  return out;
}

// W4.3 resource nodes and unclaimed settlement sites, drawn from props that already exist.
// Art only: no navigation change. Offsets come from the id so every chunk and machine agrees.
const NODE_PROPS = {
  forest:  [['fallen_log', -1.4, 0.6], ['fallen_log', 1.1, -0.9], ['stump', 0.2, 1.8]],      // stacked logs
  quarry:  [['boulder', -1.2, 0.3], ['boulder', 1.3, -0.6], ['small_rocks', 0.1, 1.6]],      // stone outcrop
  ore:     [['boulder', 0, 0], ['small_rocks', -1.8, 1.1], ['small_rocks', 1.7, -1.2]],
  fertile: [['bush', -1.5, 0.4], ['bush', 1.3, -0.5], ['ferns', 0.1, 1.5]],
  fishing: [['bamboo', -1.6, 0], ['bamboo', 0, 0.5], ['bamboo', 1.6, 0.1]],                  // fishing posts
};
const hashId = id => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
export function nodePropsInChunk(world, x0, z0, size) {
  const out = [];
  for (const n of world.nodes || []) {
    if (n.x < x0 || n.z < z0 || n.x >= x0 + size || n.z >= z0 + size) continue;
    const turn = (hashId(n.id) % 628) / 100;
    for (const [kind, ox, oz] of NODE_PROPS[n.kind] || []) {
      const c = Math.cos(turn), s = Math.sin(turn);
      out.push({ kind, x: n.x + ox * c - oz * s, z: n.z + ox * s + oz * c, feature: n.id });
    }
  }
  return out;
}
// A survey flag with two stakes where a town could be founded. `claimed` ids (founded towns) get none.
export function sitePropsInChunk(world, x0, z0, size, claimed = []) {
  const out = [];
  for (const s of world.sites || []) {
    if (s.x < x0 || s.z < z0 || s.x >= x0 + size || s.z >= z0 + size || claimed.includes(s.id)) continue;
    out.push({ kind: 'clan_banner', x: s.x, z: s.z, feature: s.id }, { kind: 'bamboo', x: s.x - 1.6, z: s.z + 0.8, feature: s.id }, { kind: 'bamboo', x: s.x + 1.6, z: s.z + 0.8, feature: s.id });
  }
  return out;
}

// W4.4 scouting report: only what the world data already says, shown once the site is scouted.
export function siteReport(world, site, nodeRadius = 600) {
  const nodes = {};
  for (const n of world.nodes || []) if (Math.hypot(n.x - site.x, n.z - site.z) <= nodeRadius) nodes[n.kind] = (nodes[n.kind] || 0) + 1;
  let camp = null;
  for (const c of world.camps || []) {
    if (c.kind !== 'bandit') continue;
    const d = Math.hypot(c.x - site.x, c.z - site.z);
    if (!camp || d < camp.distance) camp = { id: c.id, tier: c.tier, distance: Math.round(d) };
  }
  return { nodes, camp, travelCost: site.travelCostToCapital ?? null };
}

// Hover text for a marker on the island minimap (and anywhere else a feature is named).
// kind: 'camp' | 'site' | 'node'. ctx: { camps: state.world.camps view, scouted: [site ids], rules: bandits.json worldCamps }.
const KIND_NAME = { bandit: 'Bandit camp', ruin: 'Ruin', cache: 'Cache', ...RICH_NAME };   // ruin and cache spots are the finds now and no longer get a mark of their own (2026-11-30)
export function featureTip(kind, f, ctx = {}) {
  if (kind === 'camp') {
    const rec = ctx.camps?.[f.id], sizes = ctx.rules?.membersByTier, guards = sizes?.[Math.max(1, Math.min(sizes.length, f.tier || 1)) - 1]?.length;
    if (f.kind !== 'bandit') return { title: `${KIND_NAME[f.kind] || f.kind} ${placeNo(f.id)}`, lines: ['One-time find (reward not built yet)'] };
    return { title: `${KIND_NAME.bandit} ${placeNo(f.id)}`, lines: [`Tier ${f.tier}${guards ? ` · ${guards} guards` : ''}`,
      rec?.cleared ? `Cleared on day ${rec.clearedDay}; returns after ${ctx.rules?.respawnDays ?? 5} days` : 'Guarded',
      ctx.world ? `${Math.round(Math.hypot(f.x - ctx.world.capital.x, f.z - ctx.world.capital.z))} units from the capital` : '',
      ctx.rules ? `Reward: ${(rec?.claimed ? ctx.rules.repeatClearRyo : ctx.rules.firstClearRyo) * (f.tier || 1)} ryo${rec?.claimed ? '' : ' (first clear)'}` : ''].filter(Boolean) };
  }
  if (kind === 'site') {
    const known = ctx.scouted?.includes(f.id);
    return { title: `Site ${placeNo(f.id)}`, lines: known ? [`Soil ${f.traits.soil} · Water ${f.traits.water} · Defence ${f.traits.defense}`, `${f.routesToCapital} routes to the capital${f.harbor ? ' · harbor' : ''}`, ...(ctx.world ? (() => { const r = siteReport(ctx.world, f); return [`Within 600: ${Object.entries(r.nodes).map(([k, n]) => `${n} ${k}`).join(', ') || 'no resource nodes'}`, r.camp ? `Nearest bandit camp ${placeNo(r.camp.id)} (tier ${r.camp.tier}), ${r.camp.distance} away` : '']; })() : [])].filter(Boolean) : ['A place to found a town', 'Not scouted: walk close to learn its traits'] };
  }
  if (kind === 'node') {
    let near = null;
    for (const t of ctx.world?.sites || []) { const d = Math.hypot(t.x - f.x, t.z - f.z); if (!near || d < near.d) near = { id: t.id, d: Math.round(d) }; }
    return { title: KIND_NAME[f.kind] || f.kind, lines: [`Gives ${RICH_GIVES[f.kind] || f.kind} · richness ${f.richness} of 3`, near ? `Nearest site ${placeNo(near.id)}, ${near.d} away${near.d <= 600 ? ' (a town there could work it)' : ''}` : '', 'Gathering comes with town building'].filter(Boolean) };
  }
  if (kind === 'bridge') {   // P7: every road bridge swings; ctx.bridges = state.frontier.bridges
    const t = ctx.bridges?.[f.id]?.turn ?? 0, how = t <= 0 ? 'Swing bridge, shut, walkers cross' : t >= 1 ? 'Swing bridge, open, big ships pass' : 'Swing bridge, turning';
    return { title: `Bridge ${f.id}`, lines: [`Crosses the ${(ctx.rivers || []).find(r => r.id === f.river)?.name || 'river'}`, how] };
  }
  if (kind === 'ford') return { title: `Ford ${f.id}`, lines: [`Crosses the ${(ctx.rivers || []).find(r => r.id === f.river)?.name || 'river'}`] };
  if (kind === 'pass') return { title: `Mountain pass ${f.id}`, lines: ['A way through the range'] };
  return { title: String(f.id || kind), lines: [] };
}

// Display number for camps and sites. Their ids (K12, S07) look like map grid squares (E12), so people see "no. 12".
export const placeNo = id => `no. ${parseInt(String(id).replace(/\D+/g, ''), 10) || id}`;
