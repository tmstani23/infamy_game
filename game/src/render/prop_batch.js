// Prop batching (2026-12-02, plan /mnt/project-files/war_build/prop_batcher/plan.md). The island's trees and
// props were one draw each (2,000+ at far zoom), and three.js spent about 5 microseconds of main-thread work on
// every one. Here the props in view are drawn as a few instanced runs instead, in the same order as before.
// - Each prop keeps its own Thing, mesh and material; those stay the truth. Fades, tints, the cutaway and the
//   fog point are read from its material every frame, so the code that sets them is unchanged.
// - A batched prop's mesh is parented to a group that is not in the scene, so three.js does not draw it.
// - A prop that needs anything the batch shader holds at rest (render/prop_batch_shader.js) goes back into the
//   scene and is drawn the old way while it does: castle props with their depth card, any special effect.
// - Runs never span anything else drawn in between (render/prop_runs.js), so units still pass between trees.
// - If the batch shader fails to build on this machine, batching turns itself off and every prop goes back.
// - Cost (the ride 2026-12-02: 3 ms for 1,000 props, nearly all of it reading each prop's 20 small uniform objects):
//   the tracked props' screen boxes and packed values sit in flat arrays, so a prop out of view costs one compare
//   and a prop in view is copied from its packed row. A prop's material is read again when it comes into view,
//   every frame while it is changing (and for HOT frames after), and otherwise every SLICE-th frame. So a change
//   made without telling the batch shows at most SLICE - 1 frames late; code that changes a prop's uniforms can
//   call touch(thing) to make it show at once (the cutaway and the gate fade do).
import * as THREE from 'three';
import { SPRITE_VERT, SPRITE_FRAG, spriteMaterial } from './shading.js';
import { CAM_RIGHT, CAM_UP } from './iso.js';
import { SPRITE_SAMPLE } from './packed_sheets.js';
import { buildRuns } from './prop_runs.js';
import { batchShaderSource, PER_PROP, ATTRIBUTES } from './prop_batch_shader.js';

const CAP = 1024;        // props per run (one instanced mesh)
const MARGIN = 24;       // world units around the view still batched, for the water reflection of things just off screen
const CUT_RADIUS = 3.4;  // spriteMaterial's own see-through radius; another radius is drawn the old way
const SLICE = 4;         // a prop at rest has its material read again every this many frames (a power of two)
const HOT = 30;          // frames a prop is read every frame after its last change
const DATA = 36;         // a record's packed values: matrix 16, frame 4, fog point 4, tint 3, self light 3, opacity cut flash grey, shear 2

export function createPropBatcher({ scene, renderer, on = false }) {
  const holder = new THREE.Group();   // never added to the scene
  const shapes = new WeakMap();
  const slots = Math.max(1, Math.min(12, (renderer.capabilities.maxTextures || 16) - 2));
  const { vertexShader, fragmentShader } = batchShaderSource(SPRITE_VERT, SPRITE_FRAG, SPRITE_SAMPLE, slots);
  // the uniforms the batch keeps: shared ones (light, time, fog) and the rest values of spriteMaterial
  const rest = (() => { const m = spriteMaterial(null), u = { ...m.uniforms }; m.dispose();
    for (const [n] of PER_PROP) delete u[n]; delete u.uMap; return u; })();
  const pool = [];
  let enabled = on, failed = null, used = 0, held = false;   // held: some prop sits in the holder
  const stats = { props: 0, runs: 0, unbatched: 0 };

  // the tracked props, as rows of flat arrays (row i is things[i], Thing.batchIndex = i)
  const things = [], screens = [], texs = [];   // the Thing, the Thing.screen its box was read from, its texture as last read
  let count = 0, room = 256, frame = 0;
  let box = new Float32Array(room * 4);          // screen box: x0, x1, y0, y1
  let store = new Float32Array(room * DATA);     // packed values
  let hot = new Uint8Array(room), ok = new Uint8Array(room), seenAt = new Int32Array(room);   // frames left of reading every frame; batchable; frame last in view
  function grow() {
    room *= 2;
    const b = new Float32Array(room * 4), s = new Float32Array(room * DATA), h = new Uint8Array(room), o = new Uint8Array(room), a = new Int32Array(room);
    b.set(box); s.set(store); h.set(hot); o.set(ok); a.set(seenAt);
    box = b; store = s; hot = h; ok = o; seenAt = a;
  }
  function loadBox(i) {
    const b = things[i].screen, o = i * 4;
    screens[i] = b;
    if (b) { box[o] = b.x0; box[o + 1] = b.x1; box[o + 2] = b.y0; box[o + 3] = b.y1; }
    else { box[o] = box[o + 2] = -Infinity; box[o + 1] = box[o + 3] = Infinity; }   // no box: always taken as in view
  }

  // the quad's two edge shears (render/scenery.js spriteQuad), or null if the geometry is not such a quad
  function shapeOf(g) {
    if (shapes.has(g)) return shapes.get(g);
    let r = null;
    const p = g.attributes.position, uv = g.attributes.uv, near = (a, b) => Math.abs(a - b) < 1e-5;
    if (p?.count === 4 && uv?.count === 4) {
      const s = 2 * (p.getY(3) + 0.5), t = 2 * (p.getY(1) - 0.5) - s;
      const ok = [[-0.5, 0.5 - (s + t) / 2, 0, 1], [0.5, 0.5 + (s + t) / 2, 1, 1], [-0.5, -0.5 - s / 2, 0, 0], [0.5, -0.5 + s / 2, 1, 0]]
        .every(([x, y, u, v], i) => near(p.getX(i), x) && near(p.getY(i), y) && near(p.getZ(i), 0) && near(uv.getX(i), u) && near(uv.getY(i), v));
      if (ok) r = [s, t];
    }
    shapes.set(g, r);
    return r;
  }
  // a prop's record: its uniform holders ({ value }), looked up once and kept while it has the same material and
  // geometry (reading them through the material's big uniforms object for every prop was slow)
  const NONE = { value: 0 };
  function recOf(t) {
    const m = t.mesh, mat = m.material, g = m.geometry;
    let r = t.batchRec;
    if (r && r.mat === mat && r.geo === g && r.uniforms === mat?.uniforms) return r;
    const u = mat?.uniforms, shape = u && g ? shapeOf(g) : null;
    const sprite = !!u && mat.fragmentShader === SPRITE_FRAG && mat.vertexShader === SPRITE_VERT && !!shape && !!u.uMap;
    r = t.batchRec = { mat, geo: g, uniforms: u, sprite, s: shape?.[0] || 0, t: shape?.[1] || 0 };
    if (sprite) Object.assign(r, { map: u.uMap, veil: u.uVeil, clip: u.uClip, sea: u.uSea, fill: u.uFill, sail: u.uSail, wipe: u.uWipe, sweep: u.uSweep,
      indoor: u.uIndoor, depthAt: u.uDepthAt, cutRadius: u.uCutRadius, frame: u.uFrame, fogAt: u.uFogAt, tint: u.uTint, self: u.uSelfLight,
      opacity: u.uOpacity, cut: u.uCut, cutCenter: u.uCutCenter, flash: u.uFlash || NONE, grey: u.uGrey || NONE });
    return r;
  }
  function batchable(m, r) {
    const mat = r.mat;
    return r.sprite && mat.fragmentShader === SPRITE_FRAG && mat.vertexShader === SPRITE_VERT && !mat.defines?.PACKED_SPRITE
      && mat.transparent && !mat.depthTest && mat.blending === THREE.NormalBlending && mat.side === THREE.FrontSide && !mat.onBeforeCompile?.length
      && m.layers.mask === 1 && !m.children.length && !!r.map.value
      && !r.veil.value && !r.clip.value.w && !r.sea.value.w && !r.fill.value.w && !r.sail.value.w && !r.wipe.value.w && !r.sweep.value.w
      && !r.indoor.value && !r.depthAt.value.w && r.cutRadius.value === CUT_RADIUS;
  }
  // read prop i's material and place into its row; sets ok[i] (it can be drawn in a batch) and keeps it hot while it changes
  const put = (d, i, v) => { v = Math.fround(v); if (d[i] === v) return 0; d[i] = v; return 1; };
  const set = (d, i, v) => { if (d[i] === v) return 0; d[i] = v; return 1; };   // a run's buffer value: 1 when it changed (both sides are 32-bit floats already)
  function verify(i, t) {
    const m = t.mesh, r = recOf(t);
    if (!(ok[i] = batchable(m, r) ? 1 : 0)) return;
    m.updateMatrix();   // the holder sits at the origin, so this is the prop's place in the world
    const d = store, o = i * DATA, e = m.matrix.elements, f = r.frame.value, g = r.fogAt.value, c = r.tint.value, l = r.self.value;
    let ch = 0;
    for (let k = 0; k < 16; k++) ch |= put(d, o + k, e[k]);
    ch |= put(d, o + 16, f.x) | put(d, o + 17, f.y) | put(d, o + 18, f.z) | put(d, o + 19, f.w)
      | put(d, o + 20, g.x) | put(d, o + 21, g.y) | put(d, o + 22, g.z) | put(d, o + 23, g.w)
      | put(d, o + 24, c.r) | put(d, o + 25, c.g) | put(d, o + 26, c.b) | put(d, o + 27, l.r) | put(d, o + 28, l.g) | put(d, o + 29, l.b)
      | put(d, o + 30, r.opacity.value) | put(d, o + 31, r.cut.value) | put(d, o + 32, r.flash.value || 0) | put(d, o + 33, r.grey.value || 0)
      | put(d, o + 34, r.s) | put(d, o + 35, r.t);
    const tex = r.map.value;
    if (tex !== texs[i]) { texs[i] = tex; ch = 1; }
    if (ch) hot[i] = HOT; else if (hot[i] > 0) hot[i]--;
  }
  function makeRun() {
    const g = new THREE.PlaneGeometry(1, 1), attrs = {};
    for (const [n, size] of Object.entries(ATTRIBUTES)) {
      attrs[n] = new THREE.InstancedBufferAttribute(new Float32Array(CAP * size), size).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, attrs[n]);
    }
    const mat = new THREE.ShaderMaterial({ uniforms: { ...rest, uMaps: { value: [] }, uCutCenter: { value: new THREE.Vector3() } },
      vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false });
    const mesh = new THREE.InstancedMesh(g, mat, CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.userData.propRun = true;
    scene.add(mesh);
    return { mesh, attrs, mat, uploads: [mesh.instanceMatrix, ...Object.values(attrs)] };
  }
  const park = mesh => { holder.add(mesh); held = true; };
  function restore() {
    for (let i = 0; i < count; i++) { const m = things[i].mesh; if (m.parent === holder) { scene.add(m); m.updateMatrixWorld(); } }
    for (let i = 0; i < used; i++) pool[i].mesh.visible = false;
    used = 0; held = false; stats.props = stats.runs = 0;
  }
  // a broken batch program (a driver that rejects it): off for this session, every prop drawn the old way again
  function checkProgram() {
    for (let i = 0; i < used; i++) {
      const d = renderer.properties.get(pool[i].mat).currentProgram?.diagnostics;
      if (d && d.runnable === false) { failed = 'the batch shader did not build here'; console.warn(`Prop batching off: ${failed}`, d); restore(); return false; }
    }
    return true;
  }

  const items = [], itemPool = [], breakers = [];
  let view = new Int32Array(256), orders = new Float64Array(256), keys = new Float64Array(256), sorted = new Int32Array(256);   // props in view: row, draw order, sort key; rows in draw order
  function update(camera) {
    if (!enabled || failed) { if (used || held) restore(); return; }
    if (!checkProgram()) return;
    stats.unbatched = 0;
    // the view as a box in screen units (render/scenery.js Thing.screen), a little wider for the water reflection
    const cx = camera.position.dot(CAM_RIGHT), cy = camera.position.dot(CAM_UP);
    const hw = (camera.right - camera.left) / 2 / camera.zoom + MARGIN, hh = (camera.top - camera.bottom) / 2 / camera.zoom + MARGIN;
    const x0 = cx - hw, x1 = cx + hw, y0 = cy - hh, y1 = cy + hh;
    if (view.length < count) { const n = Math.max(count, view.length * 2); view = new Int32Array(n); orders = new Float64Array(n); keys = new Float64Array(n); sorted = new Int32Array(n); }
    frame++;
    let n = 0, plain = count <= 65536;
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      if (box[o + 1] < x0 || box[o] > x1 || box[o + 3] < y0 || box[o + 2] > y1) {
        // out of view: not drawn whoever holds it, so it is left alone (its box is checked for a change now and then)
        if (((i + frame) & 15) === 0 && things[i].screen !== screens[i]) loadBox(i);
        continue;
      }
      const t = things[i], mesh = t.mesh;
      if (t.screen !== screens[i]) loadBox(i);
      if (!mesh.visible) continue;   // hidden (off the island): left where it is
      if (seenAt[i] !== frame - 1 || hot[i] > 0 || ((i + frame) & (SLICE - 1)) === 0) verify(i, t);
      seenAt[i] = frame;
      // anything the batch cannot draw goes back into the scene while it is in view
      if (!ok[i]) { if (mesh.parent !== scene) { scene.add(mesh); mesh.updateMatrixWorld(); } stats.unbatched++; continue; }
      if (mesh.parent !== holder) park(mesh);
      const ord = mesh.renderOrder;
      if (plain && ord >= 0 && ord < 1e9 && Number.isInteger(ord)) keys[n] = ord * 65536 + n; else plain = false;
      view[n] = i; orders[n] = ord; n++;
    }
    // by draw order, ties in the order found. Sorted as plain numbers (order * 65536 + place found), which is far
    // quicker than a compare function; draw orders are small whole numbers (render/draw_order.js)
    if (plain) { const k = keys.subarray(0, n).sort(); for (let j = 0; j < n; j++) sorted[j] = k[j] % 65536; }
    else { const idx = Array.from({ length: n }, (_, j) => j).sort((a, b) => orders[a] - orders[b] || a - b); for (let j = 0; j < n; j++) sorted[j] = idx[j]; }
    items.length = 0;
    for (let j = 0; j < n; j++) {
      const it = itemPool[j] ||= { order: 0, tex: null }, v = sorted[j], i = view[v];
      it.order = orders[v]; it.tex = texs[i]; items.push(it);
      sorted[j] = i;   // from here on: the prop's row
    }
    // everything else drawn in the same pass between the first and last prop
    breakers.length = 0;
    if (n) {
      const lo = items[0].order, hi = items[n - 1].order;
      // perf: three's frustum test on 1,800 objects cost 1.3 ms, so this is a rough screen test of where each object
      // is (wider than the view by its size and a margin); a child goes with its parent. Being too generous here only
      // splits a run more; anything big or never culled always counts.
      const near = o => {
        if (!o.frustumCulled || o.isSprite || !o.geometry) return true;
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const e = o.matrixWorld.elements, r = g.boundingSphere.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
        if (r > 30) return true;
        const x = e[12] * CAM_RIGHT.x + e[13] * CAM_RIGHT.y + e[14] * CAM_RIGHT.z, y = e[12] * CAM_UP.x + e[13] * CAM_UP.y + e[14] * CAM_UP.z;
        return Math.abs(x - cx) < hw + r + 8 && Math.abs(y - cy) < hh + r + 8;
      };
      const walk = (o, shown) => {
        if (!o.visible || o.userData.propRun) return;
        const drawn = o.isMesh || o.isPoints || o.isLine || o.isSprite;
        if (drawn && o.layers.test(camera.layers) && o.renderOrder >= lo && o.renderOrder <= hi) {
          const mt = o.material, see = Array.isArray(mt) ? mt.some(x => x.transparent) : mt?.transparent;
          if (see && (shown ??= near(o))) breakers.push(o.renderOrder);
        }
        if (drawn && shown === undefined && o.children.length) shown = near(o);
        for (const c of o.children) walk(c, shown);
      };
      walk(scene);
      breakers.sort((a, b) => a - b);
    }
    const runs = buildRuns(items, breakers, { maxTextures: slots, maxInstances: CAP });
    const d = store;
    for (let r = 0; r < runs.length; r++) {
      const run = runs[r], P = pool[r] ||= makeRun(), A = P.attrs, im = P.mesh.instanceMatrix.array, m = run.items.length;
      const fr = A.iFrame.array, fo = A.iFogAt.array, ti = A.iTint.array, se = A.iSelf.array, mi = A.iMisc.array, sh = A.iShape.array;
      let cutFrom = null;
      // perf 2026-12-03: every run's seven buffers went to the card every frame (about 180 uploads), changed or not.
      // Each value is now compared with what the buffer already holds, and only the rows that differ are sent
      // (none when the same props stand in the same order as last frame).
      let lo = m, hi = -1;
      for (let j = 0; j < m; j++) {
        const i = sorted[run.items[j]], o = i * DATA, j4 = j * 4, j3 = j * 3, j16 = j * 16;
        let ch = 0;
        for (let k = 0; k < 16; k++) ch |= set(im, j16 + k, d[o + k]);
        ch |= set(fr, j4, d[o + 16]) | set(fr, j4 + 1, d[o + 17]) | set(fr, j4 + 2, d[o + 18]) | set(fr, j4 + 3, d[o + 19])
          | set(fo, j4, d[o + 20]) | set(fo, j4 + 1, d[o + 21]) | set(fo, j4 + 2, d[o + 22]) | set(fo, j4 + 3, d[o + 23])
          | set(ti, j3, d[o + 24]) | set(ti, j3 + 1, d[o + 25]) | set(ti, j3 + 2, d[o + 26])
          | set(se, j3, d[o + 27]) | set(se, j3 + 1, d[o + 28]) | set(se, j3 + 2, d[o + 29])
          | set(mi, j4, d[o + 30]) | set(mi, j4 + 1, d[o + 31]) | set(mi, j4 + 2, d[o + 32]) | set(mi, j4 + 3, d[o + 33])
          | set(sh, j3, d[o + 34]) | set(sh, j3 + 1, d[o + 35]) | set(sh, j3 + 2, run.slots[j]);
        if (ch) { if (j < lo) lo = j; hi = j; }
        if (!cutFrom && d[o + 31] > 0) cutFrom = things[i].batchRec.cutCenter.value;   // the hero's place, the same for every prop
      }
      // ranges add up until three.js has sent them (it clears them then), so a frame that is not drawn loses nothing
      if (hi >= lo) for (const a of P.uploads) {
        if (a.updateRanges.length > 8) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); }
        else a.addUpdateRange(lo * a.itemSize, (hi - lo + 1) * a.itemSize);
        a.needsUpdate = true;
      }
      const maps = P.mat.uniforms.uMaps.value;
      for (let k = 0; k < slots; k++) maps[k] = run.textures[k] || run.textures[0];
      if (cutFrom) P.mat.uniforms.uCutCenter.value.copy(cutFrom);
      P.mesh.count = m; P.mesh.renderOrder = items[run.items[0]].order; P.mesh.visible = true;
    }
    for (let r = runs.length; r < used; r++) pool[r].mesh.visible = false;
    used = runs.length; stats.props = n; stats.runs = runs.length;
  }
  return {
    track(t) {
      if (t.batchIndex >= 0 && things[t.batchIndex] === t) return;
      if (count === room) grow();
      const i = count++;
      things[i] = t; t.batchIndex = i; texs[i] = null; hot[i] = ok[i] = 0; seenAt[i] = -9;
      loadBox(i);
      if (enabled && !failed) park(t.mesh);   // held from the start; back into the scene if it comes into view and cannot be batched
    },
    untrack(t) {
      const i = t.batchIndex;
      if (!(i >= 0) || things[i] !== t) return;
      if (t.mesh.parent === holder) holder.remove(t.mesh);
      const last = --count;
      if (i !== last) {   // the last row moves into the gap
        const u = things[i] = things[last]; u.batchIndex = i; screens[i] = screens[last]; texs[i] = texs[last];
        box.copyWithin(i * 4, last * 4, last * 4 + 4); store.copyWithin(i * DATA, last * DATA, (last + 1) * DATA);
        hot[i] = hot[last]; ok[i] = ok[last]; seenAt[i] = seenAt[last];
      }
      things.length = screens.length = texs.length = count;
      t.batchIndex = -1;
    },
    touch(t) { const i = t?.batchIndex; if (i >= 0 && things[i] === t) hot[i] = HOT; },   // this prop's material was just changed: read it every frame for a while
    update,
    setEnabled(v) {
      v = !!v; if (v === enabled) return;
      enabled = v;
      if (!enabled) restore(); else if (!failed) { frame += 2; for (let i = 0; i < count; i++) park(things[i].mesh); }   // frame: every prop is read again
    },
    stats: () => ({ ...stats, on: enabled && !failed, failed, slots }),
  };
}
