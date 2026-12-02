// Swing bridges (world variety P7e, 2026-12-01; plan war_build/world_variety/p7_water_plan.md).
// Every road bridge swings (sim/frontier/swing_bridges.js keeps state.frontier.bridges[id].turn, 0 shut .. 1 open =
// turned a quarter round). 2026-12-02 (the user chose "two halves fold to banks"; before, one deck turned on a stone pier in
// mid river and lay across most of a bent river when open): two leaves, one per bank, each turning on a pivot just past
// its shore (LEAF_ONTO of the width) and folding along its bank the way the sim's geometry says (span.fold), so the
// middle of the river opens. This draws the whole bridge from the spans of src/world_features.js bridgeSpans (the
// winch hut stays an ordinary prop, crossingPropsInChunk).
// 2026-12-02 ("they look like single pieces blown up to massive scale"): the bridge stays 21 wide (walkable deck,
// 2026-11-20), but it is built from small repeating pieces at human scale instead of whole painted pieces stretched:
//  - boards (art/props/bridge_boards.png, the dock deck turned so they run across the road), BOARD_TILE units a copy;
//  - a railing (bridge_rail.png, the old span's rail band) along each outer edge of the fixed parts only;
//  - a cobbled stone landing at each bank (art/props/bridge_landing.png, 2026-12-02: "not so straight edged"): one
//    painted decal LAND_L x LAND_W, solid at the deck end, breaking into ragged patches and loose stones into the shore;
//  - each turning leaf: the same boards, dark iron end beams and edges, the iron turntable ring (swing_ring.png) at its
//    pivot and the upright iron truss sides (truss_side.png, the painted panel, TRUSS_TILE units of deck a copy).
// Each slab has a dark copy just under it (its thickness) and a soft one further out (its shadow on the water), both
// offset toward the camera. Everything over the water draws at ABOVE_WATER: over the water and the boats under it,
// under every sorted sprite (units on the bridge, renderOrder 10 and up). render/view.js drops boats under the bridge
// below it (underDeck), so fishing boats pass under. Fixed parts lie in the span's frame, each leaf in its own frame
// turned about its pivot. Reads the frontier state only; never changes the sim.
// Lantern posts (2026-12-02, "lanterns all the way down the bridge"): the city's lantern_post every LAMP_STEP units
// along both edges of each leaf, made with world_ground's artThing (so they sort, glow and light the ground like any
// prop) and carried round with the leaf as it turns; their lights go in view.js's light list.
// createSwingBridgeFx({ scene, spans, artThing, lights }) -> { update(frontier, show, dt), underDeck(x, z), things(), dispose() }
import * as THREE from 'three';
import { spriteMaterial } from './shading.js';

const ABOVE_WATER = 9.5, SIDE = 0.7, SHADOW = 2.6, EASE = 8;
const LEAF_ONTO = 0.25, TRUSS_H = 2, TRUSS_TILE = TRUSS_H * 871 / 514;   // truss_side.png: two bays post to post
const BOARD_TILE = 12, RAIL_W = 1.5, RAIL_TILE = RAIL_W * 605 / 62, STONE_TILE = 4, STONE_ASPECT = 240 / 368;
const LAMP_STEP = 12, LAMP_IN = 1;   // lantern posts along each leaf edge: spacing, and how far in from the edge
const RING = 9, BEAM = 0.8, LAND_L = 16, LAND_W = 31;   // turntable ring across, iron end beam width, landing decal size as painted (units)

const loadTex = (url, wrap = null) => {
  const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (wrap) t.wrapS = t.wrapT = wrap;
  return t;
};

export function createSwingBridgeFx({ scene, spans, artThing = () => null, lights = [] }) {
  let T = null, list = null;
  const meshes = [];
  function mk(tex, geo, order, y, { tint = 1, opacity = 1, at, rep = [1, 1], flipY = false, flipX = false, flat = true } = {}) {
    const m = new THREE.Mesh(geo, spriteMaterial(tex));
    m.material.depthTest = false; m.material.depthWrite = false; m.material.transparent = true;
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.y = y; m.renderOrder = order; m.frustumCulled = false; m.visible = false;
    const u = m.material.uniforms;
    u.uFogAt.value.set(at.x, at.z, 0, 1); u.uTint.value.setRGB(tint, tint, tint); u.uOpacity.value = opacity;
    u.uFrame.value.set(flipX ? 1 : 0, flipY ? 1 : 0, flipX ? -rep[0] : rep[0], flipY ? -rep[1] : rep[1]);
    scene.add(m); meshes.push(m);
    return m;
  }
  // a flat rectangle len (along the span) x wid (along the flow), its centre d units along the span and e across it
  const rect = (tex, len, wid, order, y, o = {}) => ({ m: mk(tex, new THREE.PlaneGeometry(len, wid), order, y, o), d: o.d || 0, e: o.e || 0, off: o.off || 0 });
  function slab(parts, tex, len, wid, d, order, rep, at) {   // a top with its thickness and shadow
    parts.push(rect(tex, len, wid, -0.55, 0.014, { tint: 0, opacity: 0.4, at, rep, d, off: SHADOW }));
    parts.push(rect(tex, len, wid, order - 0.1, 0.016, { tint: 0.28, at, rep, d, off: SIDE }));
    parts.push(rect(tex, len, wid, order, 0.018, { at, rep, d }));
  }
  function build() {
    T = {
      boards: loadTex('art/props/bridge_boards.png', THREE.RepeatWrapping), rail: loadTex('art/props/bridge_rail.png', THREE.RepeatWrapping),
      ring: loadTex('art/props/swing_ring.png'), truss: loadTex('art/props/truss_side.png', THREE.RepeatWrapping),
      stone: loadTex('art/ground/cobbles.jpg', THREE.MirroredRepeatWrapping), landing: loadTex('art/props/bridge_landing.png'),
    };
    return (spans() || []).map(s => {
      const at = s, w = s.w, fixed = [], leaves = [];
      // fixed parts, each side: stone landing on the bank, boards from the leaf's pivot end to the landing (none where
      // the pivot is already on land), railings, iron beam
      const reach = s.len / 2;
      for (const k of [-1, 1]) {
        // each end runs on until its whole width is on land (s.shore: the shore crosses the bridge at a slant); the leaf
        // reaches LEAF_ONTO of the width past it; the landing starts 3 under the boards, solid to about the shore, ragged LAND_L in
        const sh = s.shore ? s.shore[k < 0 ? 0 : 1] : reach - s.end, inner = sh + w * LEAF_ONTO, outer = Math.max(reach - s.end + 1.5, sh + 2), Lf = Math.max(0, outer - inner);
        fixed.push(rect(T.landing, LAND_L, LAND_W, -0.47, 0.011, { at, tint: 0.85, flipX: k < 0, d: k * (outer - 3 + LAND_L / 2) }));
        // the leaf: pivot on the centre line at its bank end, reaching back to the middle; its parts sit at d (toward the
        // middle, negative k) from the pivot in its own frame
        const L = inner, parts = [];
        slab(parts, T.boards, L, w, -k * L / 2, ABOVE_WATER, [L / BOARD_TILE, w / BOARD_TILE], at);
        for (const j of [0, 1]) parts.push(rect(T.boards, BEAM, w, ABOVE_WATER + 0.02, 0.02, { at, tint: 0.22, rep: [BEAM / BOARD_TILE, w / BOARD_TILE], d: -k * (j ? L - BEAM / 2 : BEAM / 2) }));
        for (const j of [-1, 1]) parts.push(rect(T.boards, L, BEAM, ABOVE_WATER + 0.02, 0.02, { at, tint: 0.22, rep: [L / BOARD_TILE, BEAM / BOARD_TILE], d: -k * L / 2, e: j * (w / 2 - BEAM / 2) }));
        parts.push(rect(T.ring, RING, RING, ABOVE_WATER + 0.03, 0.021, { at, tint: 0.9, d: -k * (RING / 2 - 0.5) }));
        const truss = [-1, 1].map(j => { const t = mk(T.truss, new THREE.PlaneGeometry(L, TRUSS_H), ABOVE_WATER + 0.1, TRUSS_H / 2, { at, rep: [L / TRUSS_TILE, 1], flat: false });
          t.material.side = THREE.DoubleSide; return { m: t, j }; });
        // fold: +1 = along the flow t; the frame's across axis is -t, so the leaf turns by k * fold quarter rounds the
        // other way round (its tip, at -k L along the span, ends at +fold L along t)
        const fold = s.fold?.[k < 0 ? 0 : 1] ?? k;
        const lamps = [];   // [d, e] in the leaf's frame, from near the pivot to near the tip, both edges
        for (let d = 4; d <= L - 2; d += LAMP_STEP) for (const j of [-1, 1]) lamps.push({ d: -k * d, e: j * (w / 2 - LAMP_IN), t: null });
        leaves.push({ k, L, parts, truss, lamps, spin: k * fold, o: { x: s.x + Math.cos(s.angle) * L * k, z: s.z + Math.sin(s.angle) * L * k }, angle: s.angle });
        if (Lf <= 0) continue;
        const d = k * (inner + Lf / 2);
        slab(fixed, T.boards, Lf, w, d, ABOVE_WATER - 0.05, [Lf / BOARD_TILE, w / BOARD_TILE], at);
        for (const side of [-1, 1]) fixed.push(rect(T.rail, Lf, RAIL_W, ABOVE_WATER - 0.02, 0.019, { at, rep: [Lf / RAIL_TILE, 1], flipY: side > 0, d, e: side * (w / 2 - RAIL_W / 2) }));   // the picture's top (outer rail) faces out
        fixed.push(rect(T.boards, BEAM, w, ABOVE_WATER - 0.01, 0.019, { at, tint: 0.3, rep: [BEAM / BOARD_TILE, w / BOARD_TILE], d: k * (inner + BEAM / 2) }));
      }
      const b = { s, all: [...fixed.map(p => p.m), ...leaves.flatMap(l => [...l.parts.map(p => p.m), ...l.truss.map(t => t.m)])], fixed, leaves, turn: null };
      pose(b.fixed, s, s.angle);
      return b;
    });
  }
  // lay parts in a frame turned by angle a: along = (cos a, sin a) (across the flow when shut), across = (-sin a, cos a)
  function pose(parts, o, a) {
    const c = Math.cos(a), sn = Math.sin(a);
    for (const p of parts) { p.m.rotation.z = -a; p.m.position.x = o.x + c * p.d - sn * p.e + p.off; p.m.position.z = o.z + sn * p.d + c * p.e + p.off; }
  }
  function poseDeck(b) {
    const h = b.s.w / 2 - 0.4;
    for (const l of b.leaves) {
      const a = b.s.angle + b.turn * Math.PI / 2 * l.spin, c = Math.cos(a), sn = Math.sin(a), mx = l.o.x - c * l.k * l.L / 2, mz = l.o.z - sn * l.k * l.L / 2;
      l.angle = a;
      pose(l.parts, l.o, a);
      for (const { m, j } of l.truss) { m.rotation.y = -a; m.position.x = mx - sn * h * j; m.position.z = mz + c * h * j; }
      for (const p of l.lamps) {   // carried round with the leaf: shift the post, its glow and its light by how far it moved
        const x = l.o.x + c * p.d - sn * p.e, z = l.o.z + sn * p.d + c * p.e;
        if (!p.t) { p.t = artThing({ art: 'lantern_post', x, z }); if (!p.t) continue; scene.add(p.t.mesh, ...p.t.extras); lights.push(...p.t.lights); p.x = x; p.z = z; }
        const dx = x - p.x, dz = z - p.z; if (!dx && !dz) continue;
        const t = p.t; p.x = x; p.z = z;
        for (const o of [t.mesh, ...t.extras]) { o.position.x += dx; o.position.z += dz; }
        for (const li of t.lights) { li.pos.x += dx; li.pos.z += dz; }
        Object.assign(t.foot, { minX: t.foot.minX + dx, maxX: t.foot.maxX + dx, minZ: t.foot.minZ + dz, maxZ: t.foot.maxZ + dz });
        t.mesh.material?.uniforms?.uDepthAt?.value && (t.mesh.material.uniforms.uDepthAt.value.x += dx, t.mesh.material.uniforms.uDepthAt.value.z += dz);
        t.updateScreen?.();
      }
    }
  }
  const lampThings = () => (list || []).flatMap(b => b.leaves.flatMap(l => l.lamps.map(p => p.t).filter(Boolean)));
  function update(frontier, show, dt) {
    if (show && !list) list = build();
    for (const b of list || []) {
      const want = frontier?.bridges?.[b.s.id]?.turn ?? 0;
      b.turn = b.turn == null ? want : b.turn + (want - b.turn) * Math.min(1, dt * EASE);   // the sim moves in ticks: glide
      if (Math.abs(b.turn - want) < 1e-3) b.turn = want;
      poseDeck(b);
      for (const m of b.all) m.visible = !!show;
      for (const l of b.leaves) for (const p of l.lamps) if (p.t) { p.t.mesh.visible = !!show; for (const m of p.t.extras) m.visible = !!show; for (const li of p.t.lights) li.off = !show; }
    }
  }
  // is (x, z) under the bridge as it lies now? each leaf in its own frame, the fixed parts in the span's
  function underDeck(x, z, pad = 2) {
    for (const b of list || []) {
      if (!b.all[0].visible) continue;
      for (const [o, a, mid, len] of [...b.leaves.map(l => [l.o, l.angle ?? b.s.angle, -l.k * l.L / 2, l.L]), [b.s, b.s.angle, 0, b.s.len - 2 * b.s.end]]) {
        const dx = x - o.x, dz = z - o.z, c = Math.cos(a), s = Math.sin(a), along = dx * c + dz * s - mid, across = -dx * s + dz * c;
        if (Math.abs(along) <= len / 2 + pad && Math.abs(across) <= b.s.w / 2 + pad) return true;
      }
    }
    return false;
  }
  function dispose() {
    for (const t of lampThings()) { scene.remove(t.mesh, ...t.extras); for (const li of t.lights) { const i = lights.indexOf(li); if (i >= 0) lights.splice(i, 1); } t.mesh.material?.dispose?.(); for (const m of t.extras) m.material?.dispose?.(); }
    for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    meshes.length = 0; for (const t of Object.values(T || {})) t.dispose(); T = null; list = null;
  }
  return { update, underDeck, things: lampThings, dispose };
}
