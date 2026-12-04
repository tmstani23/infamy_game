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
import { CAM_UP, CAM_QUAT, toScreen } from './iso.js';
import { Thing } from './scenery.js';

const ABOVE_WATER = 9.5, SIDE = 0.7, SHADOW = 2.6, EASE = 8;
const LEAF_ONTO = 0.25, TRUSS_H = 2, TRUSS_TILE = TRUSS_H * 871 / 514;   // truss_side.png: two bays post to post
// 2026-12-02 (the user, from a photo of Brunel's Cumberland Basin swing bridge: "4 sets of runner walls, bigger move space
// in the middle, 2 walkways on the side, chains going down the sides"): the deck is 31 wide (world.json
// rules.bridgeHalfWidth 15.5): the 21 road in the middle, a WALK wide walkway each side, four upright walls per leaf: a
// pale riveted iron girder wall with a hung chain on each outer edge (iron_wall_chain.png, WALL_H high, WALL_TILE units a
// copy) and the dark lattice grating (truss_side.png) between road and walkway. Walls are cut into SEG long pieces that
// sort with units and lanterns like any sprite (the near wall hides what stands behind it). An iron end post
// (bridge_post_pale / bridge_post_dark.png) stands at both ends of every wall so a wall never just stops where the
// halves part. Lantern posts stand on the road side of the grating.
const WALK = 5, WALL_IN = 0.4, WALL_H = 2.6, WALL_TILE = WALL_H * 795 / 234, SEG = 6, WALL_PAD = 0.25;
const POST_SCREEN = 1.5, POST_H = 3.2, POST_INNER = 0.85, POST_ASPECT = 339 / 665, POST_FOOT = 0.09, POST_IN = 0.6;
const BOARD_TILE = 12, RAIL_W = 1.5, RAIL_TILE = RAIL_W * 605 / 62, STONE_TILE = 4, STONE_ASPECT = 240 / 368;
// lantern posts along each leaf edge: spacing (2026-12-02 "half as many": 24, was 12), how far in from the edge, and
// how far and how strongly each one's light falls on the boards (the post's own reach of 7 only lit a small pool at the
// edge of a 21 wide deck)
const LAMP_ROAD = 0.6, LAMP_BIAS = 5, LAMP_STEP = 24, LAMP_REACH = 17, LAMP_GAIN = 1.5;
const RING = 9, BEAM = 0.8, LAND_L = 16, LAND_W = 31;   // turntable ring across, iron end beam width, landing decal size as painted (units)
// 2026-12-02 ("the ring should be moved a little closer to the middle so it is not overhanging the edge"; "the offramp
// one side still has a sharp edge"): the ring sits RING_IN in from the leaf's bank end; the landing picture's deck end
// is ragged too now (it shows when the leaf is folded away) and starts LAND_UNDER under the shut leaf.
const RING_IN = 2, LAND_UNDER = 5;

const loadTex = (url, wrap = null) => {
  // NoColorSpace (2026-12-02, "the halves go nearly black"): the sprite shader passes stored values straight through
  // (output is linear, as render/characters.js and scenery.js load theirs); marked sRGB the boards came out about a
  // quarter as bright as painted, by day too, and no lantern could light them
  const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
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
    m.position.y = y; m.renderOrder = order; m.frustumCulled = true; m.visible = false;   // culled (2026-12-02, frame-rate thread): about 200 draw calls a frame with no bridge on screen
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
  // a wall piece as a sorted thing: an upright plane along the leaf, d (along) and e (across) in the leaf's frame; its
  // footprint is a thin box round its ground line, its screen box from its four corners
  function wallThing(mesh, d, e, len, H) {
    const t = { mesh, extras: [], lights: [], d, e, len, H, foot: null, screen: null, depth: 0 };
    t.updateScreen = () => {
      const p = mesh.position, c = Math.cos(-mesh.rotation.y), s = Math.sin(-mesh.rotation.y), hx = c * len / 2, hz = s * len / 2;
      t.foot = { minX: p.x - Math.abs(hx) - WALL_PAD, maxX: p.x + Math.abs(hx) + WALL_PAD, minZ: p.z - Math.abs(hz) - WALL_PAD, maxZ: p.z + Math.abs(hz) + WALL_PAD };
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const a of [-1, 1]) for (const y of [0, H]) { const q = toScreen(new THREE.Vector3(p.x + a * hx, y, p.z + a * hz)); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      t.screen = { x0: x0 - POST_SCREEN, x1: x1 + POST_SCREEN, y0, y1: y1 + POST_SCREEN };   // room for an end post riding on it
      t.depth = (t.foot.minX + t.foot.maxX + t.foot.minZ + t.foot.maxZ) / 2;
    };
    return t;
  }
  // an end post: a camera-facing sprite (unit quad scaled), its foot POST_FOOT of its height up from the picture's bottom
  function postThing(tex, H, d, e, at) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), spriteMaterial(tex));
    mesh.material.depthTest = false; mesh.material.depthWrite = false; mesh.material.transparent = true;
    mesh.quaternion.copy(CAM_QUAT); mesh.scale.set(H * POST_ASPECT, H, 1); mesh.frustumCulled = true; mesh.visible = false;
    const u = mesh.material.uniforms; u.uFogAt.value.set(at.x, at.z, 0, 1); u.uTint.value.setRGB(1, 1, 1); u.uOpacity.value = 1; u.uFrame.value.set(0, 0, 1, 1);
    scene.add(mesh); meshes.push(mesh);
    const t = new Thing(mesh, { minX: 0, maxX: 0, minZ: 0, maxZ: 0 });
    t.d = d; t.e = e; t.H = H;
    return t;
  }
  function build() {
    T = {
      boards: loadTex('art/props/bridge_boards.png', THREE.RepeatWrapping), rail: loadTex('art/props/bridge_rail.png', THREE.RepeatWrapping),
      ring: loadTex('art/props/swing_ring.png'), truss: loadTex('art/props/truss_side.png', THREE.RepeatWrapping), wall: loadTex('art/props/iron_wall_chain.png', THREE.RepeatWrapping),
      postPale: loadTex('art/props/bridge_post_pale.png'), postDark: loadTex('art/props/bridge_post_dark.png'),
      stone: loadTex('art/ground/cobbles.jpg', THREE.MirroredRepeatWrapping), landing: loadTex('art/props/bridge_landing.png'),
    };
    return (spans() || []).map(s => {
      const at = s, w = s.w, fixed = [], leaves = [];
      // fixed parts, each side: stone landing on the bank, boards from the leaf's pivot end to the landing (none where
      // the pivot is already on land), railings, iron beam
      const reach = s.len / 2;
      for (const k of [-1, 1]) {
        // each end runs on until its whole width is on land (s.shore: the shore crosses the bridge at a slant); the leaf
        // reaches LEAF_ONTO of the width past it; the landing starts LAND_UNDER under the boards, solid to about the shore, ragged LAND_L in
        const sh = s.shore ? s.shore[k < 0 ? 0 : 1] : reach - s.end, inner = sh + w * LEAF_ONTO, outer = Math.max(reach - s.end + 1.5, sh + 2), Lf = Math.max(0, outer - inner);
        fixed.push(rect(T.landing, LAND_L, LAND_W, -0.47, 0.011, { at, tint: 0.85, flipX: k < 0, d: k * (outer - LAND_UNDER + LAND_L / 2) }));
        // the leaf: pivot on the centre line at its bank end, reaching back to the middle; its parts sit at d (toward the
        // middle, negative k) from the pivot in its own frame
        const L = inner, parts = [];
        slab(parts, T.boards, L, w, -k * L / 2, ABOVE_WATER, [L / BOARD_TILE, w / BOARD_TILE], at);
        for (const j of [0, 1]) parts.push(rect(T.boards, BEAM, w, ABOVE_WATER + 0.02, 0.02, { at, tint: 0.22, rep: [BEAM / BOARD_TILE, w / BOARD_TILE], d: -k * (j ? L - BEAM / 2 : BEAM / 2) }));
        for (const j of [-1, 1]) parts.push(rect(T.boards, L, BEAM, ABOVE_WATER + 0.02, 0.02, { at, tint: 0.22, rep: [L / BOARD_TILE, BEAM / BOARD_TILE], d: -k * L / 2, e: j * (w / 2 - BEAM / 2) }));
        parts.push(rect(T.ring, RING, RING, ABOVE_WATER + 0.03, 0.021, { at, tint: 0.9, d: -k * (RING / 2 + RING_IN) }));
        // walkways (a darker run of the same boards), then the walls: e across the leaf, outer first
        for (const j of [-1, 1]) parts.push(rect(T.boards, L, WALK - WALL_IN, ABOVE_WATER + 0.01, 0.019, { at, tint: 0.7, rep: [L / BOARD_TILE, (WALK - WALL_IN) / BOARD_TILE], d: -k * L / 2, e: j * (w / 2 - WALL_IN / 2 - WALK / 2) }));
        const truss = [], posts = [];
        for (const j of [-1, 1]) for (const [e, outer] of [[w / 2 - WALL_IN, true], [w / 2 - WALK, false]]) {
          const H = outer ? WALL_H : TRUSS_H, tile = outer ? WALL_TILE : TRUSS_TILE, n = Math.max(1, Math.round(L / SEG)), len = L / n;
          const pieces = [];
          for (let i = 0; i < n; i++) {   // piece i runs from i * len to (i + 1) * len out from the pivot
            const m = mk(outer ? T.wall : T.truss, new THREE.PlaneGeometry(len, H), ABOVE_WATER + 0.1, H / 2, { at, rep: [len / tile, 1], flat: false });
            m.material.side = THREE.DoubleSide; m.material.uniforms.uFrame.value.x = (i * len / tile) % 1;
            pieces.push(wallThing(m, -k * (i + 0.5) * len, j * e, len, H));
          }
          truss.push(...pieces);
          // an end post at the pivot end and at the tip of the wall. 2026-12-03 ("all the pillars need to be drawn
          // consistently in front of the walls"): each post rides as an extra of its end piece, so it is drawn right after
          // that piece (in front of its own wall) wherever the sorter puts the piece
          for (const [d, piece] of [[POST_IN, pieces[0]], [L - POST_IN, pieces[n - 1]]]) {
            const t = postThing(outer ? T.postPale : T.postDark, outer ? POST_H : POST_H * POST_INNER, -k * d, j * e, at);
            piece.extras.push(t.mesh); posts.push(t);
          }
        }
        // fold: +1 = along the flow t; the frame's across axis is -t, so the leaf turns by k * fold quarter rounds the
        // other way round (its tip, at -k L along the span, ends at +fold L along t)
        const fold = s.fold?.[k < 0 ? 0 : 1] ?? k;
        const lamps = [];   // [d, e] in the leaf's frame, from near the pivot to near the tip, both edges
        for (let d = 4; d <= L - 2; d += LAMP_STEP) for (const j of [-1, 1]) lamps.push({ d: -k * d, e: j * (w / 2 - WALK - LAMP_ROAD), line: j * (w / 2 - WALK), t: null });
        leaves.push({ k, L, parts, truss, posts, lamps, spin: k * fold, o: { x: s.x + Math.cos(s.angle) * L * k, z: s.z + Math.sin(s.angle) * L * k }, angle: s.angle });
        if (Lf <= 0) continue;
        const d = k * (inner + Lf / 2);
        slab(fixed, T.boards, Lf, w, d, ABOVE_WATER - 0.05, [Lf / BOARD_TILE, w / BOARD_TILE], at);
        for (const side of [-1, 1]) fixed.push(rect(T.rail, Lf, RAIL_W, ABOVE_WATER - 0.02, 0.019, { at, rep: [Lf / RAIL_TILE, 1], flipY: side > 0, d, e: side * (w / 2 - RAIL_W / 2) }));   // the picture's top (outer rail) faces out
        fixed.push(rect(T.boards, BEAM, w, ABOVE_WATER - 0.01, 0.019, { at, tint: 0.3, rep: [BEAM / BOARD_TILE, w / BOARD_TILE], d: k * (inner + BEAM / 2) }));
      }
      const b = { s, all: [...fixed.map(p => p.m), ...leaves.flatMap(l => [...l.parts.map(p => p.m), ...l.truss.map(t => t.mesh), ...l.posts.map(t => t.mesh)])], fixed, leaves, turn: null };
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
    for (const l of b.leaves) {
      const a = b.s.angle + b.turn * Math.PI / 2 * l.spin, c = Math.cos(a), sn = Math.sin(a), moved = l.posedAt !== a;
      l.posedAt = a;   // walls and posts only re-placed when the leaf turned (a new screen box makes the sorter start over)
      l.angle = a;
      pose(l.parts, l.o, a);
      if (moved) for (const t of l.truss) { const m = t.mesh; m.rotation.y = -a; m.position.x = l.o.x + c * t.d - sn * t.e; m.position.z = l.o.z + sn * t.d + c * t.e; t.updateScreen(); }
      if (moved) for (const t of l.posts) {
        const x = l.o.x + c * t.d - sn * t.e, z = l.o.z + sn * t.d + c * t.e, r = POST_ASPECT * t.H / 2 * 0.8;
        t.mesh.position.set(x, 0, z).addScaledVector(CAM_UP, t.H * (0.5 - POST_FOOT));
        t.foot = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r };
      }
      for (const p of l.lamps) {   // carried round with the leaf: shift the post, its glow and its light by how far it moved
        const x = l.o.x + c * p.d - sn * p.e, z = l.o.z + sn * p.d + c * p.e;
        if (!p.t) { p.t = artThing({ art: 'lantern_post', x, z }); if (!p.t) continue; scene.add(p.t.mesh, ...p.t.extras);
          p.piece = l.truss.find(t => Math.abs(t.e - p.line) < 0.01 && Math.abs(t.d - p.d) <= t.len / 2 + 1e-6) || null; for (const li of p.t.lights) { li.radius = Math.max(li.radius || 0, LAMP_REACH); li.color?.multiplyScalar?.(LAMP_GAIN); } lights.push(...p.t.lights); p.x = x; p.z = z; }
        // 2026-12-03 ("lanterns aren't consistent", "the grate fence needs to be in front of the lanterns on that side"):
        // a lantern stands on the road side of its grating; where the grating is between it and the camera it is drawn
        // just before the grating piece, else just after (the sorter's depth, LAMP_BIAS past the piece's)
        if (p.piece) { const out = Math.sign(p.line), near = (-sn * out + c * out) > 0; p.t.depth = p.piece.depth + (near ? -LAMP_BIAS : LAMP_BIAS); }
        const dx = x - p.x, dz = z - p.z; if (!dx && !dz) continue;
        const t = p.t; p.x = x; p.z = z;
        for (const o of [t.mesh, ...t.extras]) { o.position.x += dx; o.position.z += dz; }
        for (const li of t.lights) { li.pos.x += dx; li.pos.z += dz; }
        Object.assign(t.foot, { minX: t.foot.minX + dx, maxX: t.foot.maxX + dx, minZ: t.foot.minZ + dz, maxZ: t.foot.maxZ + dz });
        t.mesh.material?.uniforms?.uDepthAt?.value && (t.mesh.material.uniforms.uDepthAt.value.x += dx, t.mesh.material.uniforms.uDepthAt.value.z += dz);
        t.updateScreen?.();
        if (p.piece) { const out = Math.sign(p.line), near = (-sn * out + c * out) > 0; t.depth = p.piece.depth + (near ? -LAMP_BIAS : LAMP_BIAS); }
      }
    }
  }
  const lampThings = () => (list || []).flatMap(b => b.leaves.flatMap(l => l.lamps.map(p => p.t).filter(Boolean)));
  // everything the sorter orders: lanterns and wall pieces (with their end posts as extras) of the bridges on show
  const sortedThings = () => (list || []).flatMap(b => b.all[0]?.visible ? b.leaves.flatMap(l => [...l.lamps.map(p => p.t).filter(Boolean), ...l.truss]) : []);
  // The winch ring (2026-12-04, "a mouse hover ground effect so you know where you need to keep your troops to activate
  // the winch"): while the mouse is on a winch hut (or its card is open) the painted torn ring (art/fx/ring_torn.png, white
  // on black: its light is the ring's alpha) lies on the ground round the hut at the winch reach, tinted for who works it:
  // jade yours, red theirs, amber nobody or even. Somewhat see-through, turning slowly. Purely visual.
  let mark = null, ring = null, spin = 0;
  const TONES = { yours: 0x7dcda0, theirs: 0xd6583e, even: 0xe8b660 };
  function setMark(m) { mark = m || null; }
  function drawMark(dt) {
    if (!mark) { if (ring) ring.visible = false; return; }
    if (!ring) {
      const tex = loadTex('art/fx/ring_torn.png');
      ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: tex, transparent: true, depthTest: false, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.renderOrder = -0.3; ring.frustumCulled = false;   // over the ground and roads, under the hut and everyone
      scene.add(ring); meshes.push(ring);
    }
    spin += dt * 0.15;
    const d = (mark.r || 8) * 2.3;   // the painted ring's body sits a little inside the picture's edge
    ring.position.set(mark.x, 0.03, mark.z); ring.scale.set(d, d, 1); ring.rotation.z = spin;
    ring.material.color.setHex(TONES[mark.tone] ?? TONES.even);
    ring.material.opacity = 0.62 + 0.1 * Math.sin(spin * 9);
    ring.visible = true;
  }
  function update(frontier, show, dt) {
    if (show && !list) list = build();
    drawMark(show ? dt : 0); if (!show && ring) ring.visible = false;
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
    meshes.length = 0; ring = null; for (const t of Object.values(T || {})) t.dispose(); T = null; list = null;
  }
  return { update, underDeck, things: sortedThings, dispose, setMark };
}
