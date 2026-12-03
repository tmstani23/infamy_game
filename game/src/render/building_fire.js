// Painted building fire (2026-12-03, "fires need to start at the base of buildings" + use the painted fire art).
// One look for every burning building: torched war structures (render/structure_fire.js), and later the HQ raid fire
// and the hall burn. Drawing only. Mock and critic rounds: /mnt/project-files/building_fire/.
//  - Base: many thin painted flames (art/fx flame1/2/4) stand on the two footprint edges that face the camera, so
//    they rise from the ground in front of the walls. Heights follow an envelope: tallest at the front corner (the
//    middle of the burning front on screen), a second peak along the longer edge, low licks everywhere else.
//  - Roof: a few small licks in two uneven clusters on the roof, each with a faint glow.
//  - Each flame is two cards that loop out of phase: ease in, grow, then dissolve through noise (never a flat fade);
//    on each loop a card takes a new flame piece, width, lean and flip, so no two loops match.
//  - Dark see-through smoke drifts off the roof with the wind (warm from below near the fire), sparks rise, and one
//    flickering firelight goes into the light list (walls and ground take the orange).
// the fire rules: small thin flames only, never a wide blob; a big fire is many small flames, tallest in the
// middle; biggest at the base, smaller on the roof; somewhat see-through.
// createBuildingFire({ scene, lights }) -> { add(key, spec), drop(key), has(key), keys(), setLevel(key, k), setPower(key, k),
//   update(dt, show) }   dt: seconds since the last call, or null to take it from the clock
//   spec: { x, z, a: footprint half side (world units, square, grid aligned), roof: { x, y, z } (world point at the
//   roof on screen), w: screen width of the building, level: 0..1 (optional; how far the fire has grown) }
import * as THREE from 'three';
import { CAM_QUAT, CAM_RIGHT, CAM_UP, VIEW_DIR } from './iso.js';
import { createPainted, rand, pick, clamp } from './painted_fx.js';
import { SHAPE } from './vfx.js';
import { groundY } from '../castle_height.js';

const FLAMES = ['flame1', 'flame1', 'flame2', 'flame4'], SMOKES = ['smoke1', 'smoke2', 'smoke3'];
export const FIRE = {
  color: [.82, .22, .05], hot: [1, .8, .45], hotK: .34, flow: 1.3,
  spacing: [.45, .85],      // world units between base flames
  maxSlots: 26,             // base flames per building (draw calls: two cards each)
  height: [.35, 3.1],       // base flame height: low lick .. the peak at the front corner (times a 0.45..1.25 jitter)
  scaleWith: .22,           // heights grow with the building: times (1 + a * scaleWith) / 2
  width: [.2, .6],          // card width / height
  life: [.75, 1.15],        // seconds a card lives
  alpha: { base: .5, low: .42, roof: .48 },
  push: .15,                // base flames stand this far out from the wall
  roof: { clusters: 2, each: [2, 4], size: [.35, 1.1] },
  smoke: { cards: 5, life: [3.5, 5], size: [2.2, 5.5], alpha: .42, wind: [1.1, -0.35], rise: 3.2, near: [.36, .17, .08], far: [.13, .11, .1] },
  sparks: 4,                // a second
  light: { radius: [9, 16], color: [1, .38, .1], y: 1.6 },
};
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function createBuildingFire({ scene, lights = null }) {
  const P = createPainted({ scene, pieces: [...new Set([...FLAMES, ...SMOKES])], glowMax: 400, softMax: 10 });
  const fires = new Map();
  const card = (o = {}) => { const m = P.spr(FLAMES[0], 1, { color: FIRE.color, hot: FIRE.hot, add: true, flow: FIRE.flow, hotK: FIRE.hotK, ...o }); P.set(m, 0); return m; };

  function slotsOf(spec) {
    const { x, z } = spec, ax = Math.max(.8, spec.ax ?? spec.a), az = Math.max(.8, spec.az ?? spec.a), a = (ax + az) / 2, grow = (1 + a * FIRE.scaleWith) / 2, out = [];
    // the two camera-facing edges (the camera sits to the south-east: +x and +z), walked from the far corners
    // through the front corner; u runs 0..1 along that path, the front corner at 0.5
    const path = [[x + ax, z - az], [x + ax, z + az], [x - ax, z + az]];
    const e1 = 2 * az, len = 2 * az + 2 * ax, peaks = [[.5, 1, .2], [.22, .7, .13], [.8, .55, .1]];
    if (Math.random() < .5) peaks[1][0] = 1 - peaks[1][0], peaks[2][0] = 1 - peaks[2][0];
    const step = Math.max(FIRE.spacing[0], len / FIRE.maxSlots);
    for (let d = rand(.1, .4); d < len - .1; d += step * rand(1, FIRE.spacing[1] / FIRE.spacing[0])) {
      const u = d / len, half = d < e1, k = half ? d / e1 : (d - e1) / (2 * ax);
      const [sx, sz] = path[half ? 0 : 1], [ex, ez] = path[half ? 1 : 2];
      const env = Math.max(.12, ...peaks.map(([c, h, w]) => h * Math.exp(-(((u - c) / w) ** 2))));
      const px = sx + (ex - sx) * k + (half ? FIRE.push : 0), pz = sz + (ez - sz) * k + (half ? 0 : FIRE.push);
      const s = (FIRE.height[0] + (FIRE.height[1] - FIRE.height[0]) * env) * grow * rand(.45, 1.25);
      out.push({ kind: env > .35 ? 'base' : 'low', p: new THREE.Vector3(px, groundY(px, pz), pz), s, at: u });
    }
    // the roof: small licks in uneven clusters, each a little way down from the roof point
    const R = FIRE.roof, w = spec.w || a * 2.8;
    for (let c = 0; c < R.clusters; c++) {
      const cx = rand(-.32, .32) * w, n = Math.floor(rand(R.each[0], R.each[1] + 1));
      for (let i = 0; i < n; i++) {
        const p = new THREE.Vector3(spec.roof.x, spec.roof.y, spec.roof.z).addScaledVector(CAM_RIGHT, cx + rand(-.08, .08) * w).addScaledVector(CAM_UP, -rand(.05, .2) * w * .5);
        out.push({ kind: 'roof', p, s: rand(...R.size) * grow, at: .5 });
      }
    }
    return out;
  }

  function add(key, spec) {
    if (fires.has(key)) return fires.get(key);
    const slots = slotsOf(spec);
    for (const sl of slots) sl.cards = [0, 1].map(j => ({ m: card(), L: rand(...FIRE.life), ph: j * .5 + rand(-.1, .1), gen: -1 }));
    const smoke = Array.from({ length: FIRE.smoke.cards }, (_, i) => ({ m: P.spr(SMOKES[0], 1, { color: FIRE.smoke.far, hotK: 0, flow: .6 }), L: rand(...FIRE.smoke.life), ph: i / FIRE.smoke.cards, gen: -1 }));
    const light = { pos: new THREE.Vector3(spec.x + (spec.ax ?? spec.a) * .7, groundY(spec.x, spec.z) + FIRE.light.y, spec.z + (spec.az ?? spec.a) * .7), radius: clamp(spec.a * 2.2, ...FIRE.light.radius), color: new THREE.Color(...FIRE.light.color), fire: true, seed: rand(0, 10) };
    if (lights) lights.push(light);
    const f = { spec, slots, smoke, light, owed: 0, level: spec.level ?? 1, show: true };
    fires.set(key, f);
    return f;
  }
  function drop(key) {
    const f = fires.get(key); if (!f) return;
    for (const sl of f.slots) for (const c of sl.cards) P.drop(c.m);
    for (const s of f.smoke) P.drop(s.m);
    if (lights) { const i = lights.indexOf(f.light); if (i >= 0) lights.splice(i, 1); }
    fires.delete(key);
  }
  const setLevel = (key, k) => { const f = fires.get(key); if (f) f.level = clamp(k); };

  const setPower = (key, k) => { const f = fires.get(key); if (f) f.power = clamp(k, 0, 2); };
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  let last = null;
  const q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
  function update(dt = null, show = true) {
    const nowS = clock(); if (dt == null) dt = last == null ? 0 : Math.min(.1, nowS - last); last = nowS;
    P.update(dt);
    const t = P.now();
    for (const f of fires.values()) {
      const lv = f.level, pw = f.power ?? 1;
      f.light.off = !show || lv <= 0 || pw <= .03;
      for (const sl of f.slots) {
        // a growing fire (level < 1): the front corner first, then out along the walls, the roof last
        const on = sl.kind === 'roof' ? smooth(.6, 1, lv) : smooth(Math.abs(sl.at - .5) * 1.6, Math.abs(sl.at - .5) * 1.6 + .25, lv);
        for (const c of sl.cards) {
          const m = c.m;
          if (!show || on <= 0) { m.visible = false; continue; }
          m.visible = true;
          const ph = t / c.L + c.ph, k = ph % 1, gen = Math.floor(ph);
          if (c.gen !== gen) {   // a new flame on this spot
            c.gen = gen; P.U(m).uMap.value = P.TEX[pick(FLAMES)] || P.U(m).uMap.value; P.U(m).uSeed.value = rand(0, 40);
            c.w = rand(...FIRE.width); c.h = rand(.85, 1.3); c.flip = Math.random() < .5 ? -1 : 1; c.rot = rand(-.24, .24); c.sw = rand(-.12, .12);
            m.quaternion.copy(CAM_QUAT).multiply(q.setFromAxisAngle(zAxis, c.rot));
          }
          const s = sl.s * (.85 + .3 * k) * on * pw, hh = s * c.h;
          m.scale.set(s * c.w * c.flip, hh, 1);
          m.position.copy(sl.p).addScaledVector(CAM_UP, hh * .46 + sl.s * .06 * k).addScaledVector(CAM_RIGHT, c.sw * sl.s * k);
          P.set(m, FIRE.alpha[sl.kind] * Math.min(1, pw) * smooth(0, .15, k), k < .55 ? 0 : ((k - .55) / .45) ** 2 * 1.05);
        }
      }
      // smoke off the roof, drifting with the wind; dark, warm near the fire
      const S = FIRE.smoke, grow = (1 + f.spec.a * FIRE.scaleWith) / 2;
      for (const s of f.smoke) {
        const m = s.m;
        if (!show || lv <= .2) { m.visible = false; continue; }
        m.visible = true;
        const ph = t / s.L + s.ph, k = ph % 1, gen = Math.floor(ph);
        if (s.gen !== gen) { s.gen = gen; P.U(m).uMap.value = P.TEX[pick(SMOKES)] || P.U(m).uMap.value; P.U(m).uSeed.value = rand(0, 40); s.off = rand(-.3, .3) * (f.spec.w || 6); s.flip = Math.random() < .5 ? -1 : 1; }
        const size = (S.size[0] + (S.size[1] - S.size[0]) * k) * grow;
        m.scale.set(size * 1.3 * s.flip, size, 1);
        m.position.set(f.spec.roof.x + S.wind[0] * k * k * 4, f.spec.roof.y + S.rise * k * grow, f.spec.roof.z + S.wind[1] * k * k * 4).addScaledVector(CAM_RIGHT, s.off);
        const near = Math.max(0, 1 - k) ** 2;
        P.U(m).uColor.value.setRGB(...S.near.map((v, i) => v * near + S.far[i] * (1 - near)));
        P.set(m, S.alpha * lv * smooth(0, .12, k) * (1 - smooth(.55, 1, k)));
      }
      // sparks rising off the fire
      if (show && lv > 0) for (f.owed += FIRE.sparks * lv * Math.min(dt, .1); f.owed >= 1; f.owed--) {
        const sl = pick(f.slots);
        P.glow.emit({ x: sl.p.x + rand(-.2, .2), y: sl.p.y + sl.s * rand(.3, .8), z: sl.p.z + rand(-.2, .2), vx: S.wind[0] * .5 + rand(-.3, .3), vz: S.wind[1] * .5 + rand(-.3, .3), vy: rand(1.4, 2.8),
          drag: .5, sway: .9, life: rand(.9, 1.8), size: rand(.06, .11), color: [1, .6, .2], alpha: .9, shape: SHAPE.ember, twinkle: .6 });
      }
    }
  }
  return { add, drop, has: k => fires.has(k), keys: () => [...fires.keys()], setLevel, setPower, light: k => fires.get(k)?.light || null, update };
}

// a building drawn as a world-ground thing (render/scenery.js Thing): its footprint box (thing.foot, world units) gives
// the base; the sprite's middle is not over the footprint middle (2026-12-03 fix: the art's footprint point sits low
// in the picture, so projecting the sprite middle to the ground put the base flames a third of the way up the walls).
export function specOfThing(thing, { roofDrop = .18 } = {}) {
  const c = thing.mesh.position, w = Math.abs(thing.mesh.scale.x), h = Math.abs(thing.mesh.scale.y), f = thing.foot;
  const roof = c.clone().addScaledVector(CAM_UP, h * (.5 - roofDrop));
  if (f && Number.isFinite(f.minX)) {
    const ax = (f.maxX - f.minX) / 2, az = (f.maxZ - f.minZ) / 2;
    return { x: (f.minX + f.maxX) / 2, z: (f.minZ + f.maxZ) / 2, ax, az, a: (ax + az) / 2, w, roof: { x: roof.x, y: roof.y, z: roof.z } };
  }
  const lift = thing.lift || 0, cy = c.y - lift, gx = c.x - VIEW_DIR.x * cy / VIEW_DIR.y, gz = c.z - VIEW_DIR.z * cy / VIEW_DIR.y;
  return { x: gx, z: gz, a: w / (2 * Math.SQRT2) * .92, w, roof: { x: roof.x, y: roof.y, z: roof.z } };
}
// no thing to measure: a square of half side a, its roof about 1.2 a above the middle
export const specOfFootprint = (x, z, a) => ({ x, z, a, w: a * 2.8, roof: { x, y: groundY(x, z) + a * 1.25, z } });
