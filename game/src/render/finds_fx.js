// Finds on the island (world variety P5, 2026-11-29; sim/finds.js): the painted piece of each cache the clan has
// found, standing in the world like any prop (render/world_ground.js artThing, so it sorts and lifts with the ground).
// Unique finds have their own piece (data/hidden_places.json find.art), plain chests one of three. Only pieces near
// the camera are kept.
// Effects (2026-11-30, painted pieces from render/painted_fx.js, never code-drawn rings; blind critic 5 rounds, best 5.5):
//   unique find, not yet searched: the shimmer only the nine have: a faint haze of gold motes over the piece and, about
//     three times a second, a small clump of painted gold specks that comes up and is eaten away through noise.
//   plain chest, not yet searched: the same specks, smaller and about once every two seconds.
//   searched (cast findClaimed): unique = clumps of gilt specks thrown up and drifting off with the wind, a soft lift
//     of light off the piece and ochre dust; plain chest = a smaller version. The shimmer then thins away for good.
//   The specks are kept out of the glow pass (it blurred them into a lamp).
// createFindsFx({ scene, artThing, places, footOf }) -> { update(state, show, clan, at), tick(dt), cast(c, clan), things(), shown() }
import { createPainted, rand, pick, outc, inq, ramp } from './painted_fx.js';
import { CAM_QUAT } from './iso.js';
import { FX_LAYER } from './bloom.js';
const KEEP = 260;   // world units from the camera point; farther pieces are dropped
const GOLD = [.8, .48, .13], GOLDHOT = [.95, .76, .44], GILT = [.62, .45, .18], OCHRE = [.5, .38, .2], DUST = [.56, .5, .38];
const FX = {
  unique: { motes: 3, cycle: 7, alpha: .07, wisp: true, glints: 3.4 },
  chest: { motes: 1, cycle: 6, alpha: 0, wisp: false, glints: .6 },
};
export function createFindsFx({ scene, artThing = () => null, places = [], footOf = () => null, texBase = 'art/fx/' }) {
  const defs = places.filter(p => p.find && Number.isFinite(p.x)), byId = new Map(defs.map(p => [p.id, p]));
  const active = new Map();   // place id -> thing
  const glows = new Map();    // place id -> shimmer
  const P = createPainted({ scene, texBase, pieces: ['motes', 'wisp1', 'wisp2', 'dust1', 'dust2'], glowMax: 400, softMax: 60 });
  const { spr, set, run, drop, fling, gy } = P;
  const add = t => { scene.add(t.mesh, ...t.extras); return t; };
  const remove = t => { scene.remove(t.mesh, ...t.extras); t.mesh.material?.dispose?.(); for (const m of t.extras) m.material?.dispose?.(); };
  const unique = p => p.kind !== 'chest';
  // how wide the piece stands on screen, in world units (from its footprint in the art catalog)
  const wide = p => { const f = footOf(p.find.art); return f ? (f[0] + f[1]) * Math.SQRT1_2 : unique(p) ? 5 : 3; };

  function shimmer(p) {
    const cfg = unique(p) ? FX.unique : FX.chest, W = wide(p), parts = [];
    for (let i = 0; i < cfg.motes; i++) parts.push({ m: spr('motes', 1, { color: GOLD, hot: GOLDHOT, add: true, flow: .5, hotK: .55 }), ph: i / cfg.motes + rand(0, .1), cycle: cfg.cycle * rand(.9, 1.15), ox: 0, oy: 0, lap: -1, size: W * (unique(p) ? .5 : .6), al: cfg.alpha });
    if (cfg.wisp) parts.push({ m: spr(pick(['wisp1', 'wisp2']), 1, { color: GOLD, hot: GOLDHOT, add: true, flow: 1, hotK: .5 }), ph: rand(0, 1), cycle: 5.5, ox: 0, oy: 0, lap: -1, size: W * .3, al: .07, wisp: true });
    return { p, W, cfg, parts, k: 0, t: rand(0, 5), glint: rand(0, 1) };
  }
  function place(s, dt, on) {
    s.k += ((on ? 1 : 0) - s.k) * (1 - Math.exp(-dt * (on ? 1.5 : 1.2))); s.t += dt;
    const { p, W } = s, y0 = gy(p.x, p.z), fade = on ? 0 : (1 - s.k) * .9;
    for (const a of s.parts) {
      const u = s.t / a.cycle + a.ph, lap = Math.floor(u), c = u - lap;
      if (lap !== a.lap) { a.lap = lap; a.ox = rand(-.22, .22) * W; a.oy = rand(0, .08) * W; a.rot = a.wisp ? rand(-.25, .25) : rand(0, 6.283); a.m.material.uniforms.uSeed.value = rand(0, 40); }
      // the screen's right is world (+x, -z); cards slide along it so the motes stay over the piece
      const sx = a.ox + Math.sin(s.t * .4 + a.ph * 9) * .04 * W, rise = W * (a.wisp ? .3 : .2) * c;
      a.m.position.set(p.x + sx * Math.SQRT1_2, y0 + W * (a.wisp ? .3 : .2) + a.oy + rise, p.z - sx * Math.SQRT1_2);
      a.m.quaternion.copy(CAM_QUAT); a.m.rotateZ(a.rot + (a.wisp ? 0 : s.t * .05));
      const sc = a.size * (.8 + .35 * c); a.m.scale.set(a.wisp ? sc * .5 : sc, sc, 1);
      set(a.m, a.al * s.k * ramp(c, 1, .3, .4), Math.max(fade, c > .55 ? inq((c - .55) / .45) * .85 : 0));
    }
    if (on && s.k > .5 && (s.glint -= dt * s.cfg.glints) <= 0) { s.glint = rand(.9, 1.1); const u = unique(p), sx = rand(-.3, .3) * W * (u ? 1 : .45);
      glint(p.x + sx * Math.SQRT1_2, y0 + W * (u ? rand(.05, .3) : rand(.12, .24)), p.z - sx * Math.SQRT1_2, u ? rand(2.4, 3.6) : rand(1.4, 1.8), u ? rand(1.1, 1.7) : rand(1.3, 1.8), u ? .5 : .32); }
  }
  // one glint: a small clump of painted gold specks (a corner of the motes piece, amber with pale pinpoints) that comes
  // up, holds a moment and is eaten away through noise, as if metal in the pile caught the light
  function glint(x, y, z, size, life = rand(1.1, 1.7), alpha = .75) {
    const m = spr('motes', size, { color: GILT, hot: GOLDHOT, add: true, hotK: 1, flow: .2, rot: rand(0, 6.283) });
    m.layers.disable(FX_LAYER);   // crisp specks: kept out of the glow pass, which would blur them into a lamp
    m.position.set(x, y, z);
    run(life, t => { const k = t / life; m.scale.setScalar(size * (.85 + .25 * k)); set(m, alpha * Math.min(1, k / .25), k > .45 ? inq((k - .45) / .55) * .95 : 0); }, () => drop(m));
  }
  // the moment a find is searched
  function burst(p) {
    const W = wide(p), x = p.x, z = p.z, g0 = gy(x, z), y = g0 + W * .14, big = unique(p), S = Math.SQRT1_2;
    const wind = Math.random() < .5 ? 1 : -1;   // the dust leans off to one side of the screen
    const crisp = m => { m.layers.disable(FX_LAYER); return m; };
    // the first kick: a soft warm lift of specks off the find (the motes piece, not streaks)
    const k0 = crisp(spr('motes', 1, { color: GILT, hot: GOLDHOT, add: true, hotK: .8, flow: .3, rot: rand(0, 6.283) })), L0 = .7, s0 = W * (big ? .55 : .35);
    run(L0, t => { const k = t / L0; k0.position.set(x, y + W * (.06 + .16 * outc(k)), z); k0.scale.setScalar(s0 * (.6 + .6 * outc(k))); set(k0, (big ? .45 : .3) * Math.min(1, k / .12), k > .3 ? inq((k - .3) / .7) : 0); }, () => drop(k0));
    // the gilt dust itself: uneven clumps of fine specks thrown up one after another, drifting off with the wind and sinking
    const n = big ? 9 : 2;
    for (let i = 0; i < n; i++) P.later(i * rand(.03, .08), () => { const a = rand(-.7, .7) + wind * .35, v = rand(2, 4) * W * .17, sx = Math.sin(a) * v + wind * W * .1;
      crisp(fling('motes', x + rand(-.12, .12) * W * S, y + rand(0, .08) * W, z, sx * S, Math.cos(a) * v * 1.25, -sx * S, { size: W * rand(.18, .32), life: rand(1.5, 2.3), color: i % 3 ? GILT : OCHRE, add: true, alpha: big ? rand(.35, .55) : .35, grow: 1.5, flow: .5, drag: 1.1, gravity: W * .09, hotK: 1, turn: false })); });
    // a little pale dust off the ground, thin and ragged
    for (let i = 0; i < (big ? 3 : 1); i++) { const v = rand(.8, 2) * wind * W * .18;
      fling(pick(['dust1', 'dust2']), x + rand(-.1, .1) * W, y + rand(-.08, .04) * W, z, v * S, rand(.6, 1.4), -v * S, { size: W * rand(.14, .2), life: rand(1.1, 1.6), color: OCHRE, alpha: .24, grow: 2.2, flow: .8, drag: .9, hotK: .3, turn: false }); }
  }
  const dropGlow = s => { for (const a of s.parts) drop(a.m); };

  let book = null, taken = null;
  function update(state, show, clan, at) {
    book = show && clan ? state.world?.hidden?.[clan] : null; taken = id => state.world?.finds?.places?.[id]?.claimed?.[clan] != null;
    const want = new Set();
    if (book && at) for (const p of defs) {
      if (book[p.id]?.found == null || Math.hypot(p.x - at.x, p.z - at.z) > KEEP) continue;
      want.add(p.id);
      if (!glows.has(p.id) && !taken(p.id)) glows.set(p.id, shimmer(p));
      if (active.has(p.id)) continue;
      const t = artThing({ art: p.find.art || 'iron_chest', x: p.x, z: p.z, ...(p.find.s ? { s: p.find.s } : {}), noLights: true });
      if (t) active.set(p.id, add(t));   // art still loading: next frame
    }
    for (const [id, t] of active) if (!want.has(id)) { remove(t); active.delete(id); }
    for (const [id, s] of glows) if (!want.has(id)) { dropGlow(s); glows.delete(id); }
  }
  function tick(dt) {
    for (const [id, s] of glows) {
      const on = !taken?.(id);
      place(s, dt, on);
      if (!on && s.k < .02) { dropGlow(s); glows.delete(id); }
    }
    P.update(dt);
  }
  // casts from the sim: the burst when this clan searches a find it can see
  function cast(c, clan) { if (c.kind === 'findClaimed' && c.clan === clan && active.has(c.place)) burst(byId.get(c.place)); }
  return { update, tick, cast, burst, things: () => [...active.values()], shown: () => [...active.keys()] };
}
