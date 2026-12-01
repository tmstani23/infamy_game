// Wading (2026-12-01: "it looks like im running on water"): anyone standing or moving in drawn river water (a
// ford's gravel bar, or open river on the Ferryman's charm) stands IN it. Purely visual; how deep comes from
// sim/world_data.js wadeDepth (0 dry, 0.15 on a ford gravel bar, 0.4 at its rim, 1 open river).
//  - The sprite sinks a little and everything below the waterline is not drawn (render/shading.js uSea, the same
//    waterline the drowning troops use), with the wet darkening just above it. Ankle deep on a ford, knee deep in open
//    river. A rider sinks with his horse; a cart or omnibus sits wheels-down in it; the coachman follows the cart.
//  - A broken collar of foam lies on the water round the legs or wheels, turning slowly.
//  - Standing: now and then a slow ring of ripples spreads out. Moving: rings come faster and trail behind as a wake,
//    two pale streaks open out behind in a V, and every stride throws up a painted splash and a few droplets.
//  - Stepping in throws one bigger splash.
//  Painted pieces only (render/painted_fx.js: ring_torn, splash_fire, gust, smear); all see-through.
//   createWadeFx({ scene, world }) -> { wade(e, s, dt), update(dt) }   wade() once a frame per sprite, after s.update
import { createPainted, rand, pick, outc, inq, GUSTS } from './painted_fx.js';
import { CAM_UP } from './iso.js';
import { wadeDepth } from '../sim/world_data.js';

const FOAM = [.46, .49, .49], FOAMHOT = [.7, .7, .64], SPRAY = [.5, .54, .55], SPRAYHOT = [.74, .73, .66], WAKE = [.5, .54, .54];   // dim, a little warm: night water, not cold white
const UPY = Math.max(0.3, CAM_UP.y);
// per kind: r = footprint radius on the water, sink = how far it goes down at depth 1 (screen units), splash = size,
// stride = splashes a second at full speed, wet = the darkened band above the line
const KIND = {
  man: { r: 0.42, sink: 0.45, splash: 1.0, stride: 3.2, wet: 0.22 },
  beast: { r: 0.85, sink: 0.75, splash: 1.45, stride: 4.2, wet: 0.26 },
  cart: { r: 1.5, sink: 0.32, splash: 1.1, stride: 5, wet: 0.2 },
  rider: { r: 0, sink: 0.75, splash: 0, stride: 0, wet: 0.2 },
};
const kindOf = e => e.mounted ? 'rider' : /omnibus|rickshaw|cart|cannon|gatling|wagon/.test(`${e.model || ''} ${e.type || ''}`) ? 'cart'
  : e.type === 'horse' || e.rider || e.mountKind || (e.wildlife && /bear|boar|stag|deer|horse/.test(e.type || '')) ? 'beast' : 'man';

export function createWadeFx({ scene, world, texBase = 'art/fx/' }) {
  const P = createPainted({ scene, texBase, pieces: ['ring_torn', 'splash_fire', 'smear2', 'ink1', 'ink2', ...GUSTS], glowMax: 50, softMax: 50 });
  const { spr, set, run, drop, onGround, fling, kicks, gy } = P;
  const st = new Map();   // id -> { d, raw, cx, cz, px, pz, ring, step, foot, collar, seen }
  let clock = 0;

  // a ring of ripples lying on the water: spreads and thins away through noise
  function ripple(x, z, r0, r1, life, alpha, dvx = 0, dvz = 0) {
    const m = spr('ring_torn', 1, { ground: true, color: FOAM, hot: FOAMHOT, hotK: .45, flow: 1.4, order: 4 }), sq = rand(.62, .9), dx = rand(-.25, .25) + dvx, dz = rand(-.25, .25) + dvz;
    run(life, t => { const k = t / life; onGround(m, x + dx * t, z + dz * t, .035); m.scale.set(1, 1, 1).multiplyScalar(2 * (r0 + (r1 - r0) * outc(k))); m.scale.y *= sq; m.rotation.z += .004; set(m, alpha * Math.min(1, k / .12) * (1 - k * .5), k > .45 ? inq((k - .45) / .55) * 1.05 : 0); }, () => drop(m));
  }
  // water thrown up from a foot or wheel: the painted splash on a camera card rising and falling back, a few droplets
  function splash(x, z, size, vx = 0, vz = 0, alpha = .55) {
    const y = gy(x, z), m = spr('splash_fire', size, { color: SPRAY, hot: SPRAYHOT, hotK: .55, flow: .4, rot: rand(-.35, .35) });
    const life = rand(.38, .5);
    run(life, t => { const k = t / life; m.position.set(x + vx * t, y + size * (.32 + .22 * Math.sin(Math.min(1, k * 1.4) * Math.PI)), z + vz * t);
      m.scale.set(size * (.55 + .55 * outc(k / .5)), size * (.45 + .5 * outc(k / .4)), 1); set(m, alpha * Math.min(1, k / .1), k > .4 ? inq((k - .4) / .6) * 1.05 : 0); }, () => drop(m));
    P.later(.42, () => { for (let i = 0; i < 2; i++) ripple(x + vx * .4 + rand(-.6, .6) * size, z + vz * .4 + rand(-.4, .4) * size, .08, .35 * size, .6, .12); });
    kicks(x, z, Math.round(3 + size * 2), { speed: [1, 2.6 * size], y: .15, vy: [1.8, 3.2 * Math.sqrt(size)], gravity: 11, life: [.3, .5], len: [.08, .34], w: .26, color: SPRAYHOT, alpha: .5, drag: 1 });
  }

  function dry(s, W) { const u = s.material?.uniforms; if (u?.uSea && W?.wet) u.uSea.value.w = 0; if (W) W.wet = false; }

  function wade(e, s, dt) {
    const m = s?.thing?.mesh;
    if (!m) return;
    let W = st.get(e.id);
    if (!world || e.place !== 'world' || e.dead || e.ship || e.shipRide || e.aboard || e.garrison || e.stored || e.drowned || !m.visible) { if (W) { dry(s, W); W.d = 0; } return; }
    const x = s.pos.x, z = s.pos.z;
    if (!W) { W = { d: 0, raw: 0, cx: Infinity, cz: 0, px: x, pz: z, ring: 0, step: 0, foot: 1, collar: null, wet: false }; st.set(e.id, W); }
    W.seen = clock;
    if (Math.abs(x - W.cx) + Math.abs(z - W.cz) > 0.35) { W.raw = wadeDepth(world, x, z); W.cx = x; W.cz = z; }
    const was = W.d;
    W.d += (W.raw - W.d) * Math.min(1, dt * 7);
    if (W.raw === 0 && W.d < 0.03) W.d = 0;
    const vx = dt > 0 ? (x - W.px) / dt : 0, vz = dt > 0 ? (z - W.pz) / dt : 0; W.px = x; W.pz = z;
    if (W.d <= 0) { dry(s, W); return; }
    const K = KIND[kindOf(e)], d = W.d, u = s.material?.uniforms;
    // down into the water, the part under the line not drawn
    m.position.y -= d * K.sink / UPY;
    if (u?.uSea) { u.uSea.value.set(x, s.pos.y, z, K.wet); u.uSeaSlope.value = 0; W.wet = true; }
    if (!K.r) return;   // a rider: his horse makes the water's marks
    const sp = Math.min(Math.hypot(vx, vz), 30), moving = sp > 0.6, fast = Math.min(1, sp / 7), dk = 0.55 + 0.45 * d;
    // the collar of foam round the legs or wheels
    if (!W.collar) W.collar = spr('ring_torn', 1, { ground: true, color: FOAM, hot: FOAMHOT, hotK: .4, flow: .9, order: 4 });
    onGround(W.collar, x, z, .04); W.collar.rotation.z += dt * (.25 + fast * .6);
    W.collar.scale.set(K.r * 2.3 * (1 + fast * .15), K.r * 2.1, 1); set(W.collar, (.16 + .1 * fast) * Math.min(1, d * 2.5));
    // the water broken round the legs or wheels, right on the waterline, in front of the sprite: hides the hard cut
    if (!W.churn) W.churn = spr(Math.random() < .5 ? 'ink1' : 'ink2', 1, { color: FOAM, hot: FOAMHOT, hotK: .5, flow: 1.2, h: .32 });
    W.churn.position.set(x, s.pos.y + .02, z).addScaledVector(CAM_UP, -.04); W.churn.scale.set(K.r * 2.6 * (1 + fast * .25), K.r * .9 * (1 + fast * .3), 1);
    W.churn.renderOrder = m.renderOrder + 1; set(W.churn, (.2 + .16 * fast) * Math.min(1, d * 2.5));
    // stepping in
    if (was < 0.05 && d >= 0.05 && clock > 0.5) { splash(x, z, K.splash * 1.4 * dk, vx * .2, vz * .2, .5); ripple(x, z, K.r * .8, K.r * 3.6, 1.2, .3); }
    // rings: slow and lazy standing, quick and trailing behind when moving
    if (clock >= W.ring) {
      W.ring = clock + (moving ? rand(.4, .55) / (0.6 + fast * .5) : rand(.9, 1.4));
      const back = moving ? K.r * .7 / Math.max(sp, .01) : 0;
      ripple(x - vx * back, z - vz * back, K.r * (moving ? .9 : .7), K.r * (moving ? 2.2 : 3) * dk, moving ? .8 : 1.5, (moving ? .13 : .16) * dk);
    }
    if (!moving) return;
    // the V of the wake: soft broken streaks opening out behind on both sides
    if (Math.random() < dt * (1.5 + fast * 2.5)) {
      const h = Math.atan2(vz, vx);
      for (const side of [-1, 1]) { const a = h + Math.PI + side * rand(.6, .85), c = Math.cos(a), sn = Math.sin(a);
        fling(pick(GUSTS), x + c * K.r * .8, gy(x, z) + .04, z + sn * K.r * .8, c * (1 + sp * .25), 0, sn * (1 + sp * .25), { size: K.r * 1.8, life: .9, color: WAKE, alpha: .1 * dk, grow: 2.1, flow: .8, drag: 2.4, hotK: .45, ground: true }); }
    }
    // a bow wave piling up on the leading side, and clumps of churned foam left behind that break up as they age
    const l0 = Math.hypot(vx, vz), hx = vx / l0, hz = vz / l0;
    if (Math.random() < dt * (6 + fast * 8)) {
      const o = K.r * rand(.5, .8), sd = rand(-.5, .5) * K.r;
      fling(Math.random() < .5 ? 'ink1' : 'ink2', x + hx * o - hz * sd, s.pos.y + .08, z + hz * o + hx * sd, vx * .55 - hz * sd * 2, .2, vz * .55 + hx * sd * 2,
        { size: K.r * rand(.6, 1), life: rand(.25, .4), color: FOAM, alpha: .2 * dk, grow: 1.5, flow: 1.2, drag: 3, hotK: .6, turn: false });
    }
    if (Math.random() < dt * (2 + fast * 4)) {
      const b = K.r * rand(.6, 1.2), sd = rand(-.7, .7) * K.r;
      fling(Math.random() < .5 ? 'ink1' : 'ink2', x - hx * b - hz * sd, gy(x, z) + .04, z - hz * b + hx * sd, -hz * sd * .6, 0, hx * sd * .6,
        { size: K.r * rand(1, 1.8), life: rand(1, 1.6), color: FOAM, alpha: .2 * dk, grow: 1.6, flow: 1, drag: 1.5, hotK: .4, ground: true });
    }
    // splashes at each stride, left and right feet (or wheels) in turn
    W.step -= dt * K.stride * (0.45 + 0.55 * fast);
    if (W.step <= 0) {
      W.step = rand(.85, 1.15); W.foot = -W.foot;
      const l = Math.hypot(vx, vz), nx = -vz / l, nz = vx / l, o = K.r * .45 * W.foot;
      splash(x + nx * o + vx / l * K.r * .3, z + nz * o + vz / l * K.r * .3, K.splash * dk * (.8 + .4 * fast), vx * .15, vz * .15);
    }
  }

  function update(dt) {
    clock += dt;
    for (const [id, W] of st) {
      if (W.collar && (W.d <= 0 || clock - W.seen > .2)) { drop(W.collar); W.collar = null; if (W.churn) { drop(W.churn); W.churn = null; } }
      if (clock - W.seen > 3) st.delete(id);
    }
    P.update(dt);
  }
  return { ready: P.ready, wade, update };
}
