// Crows (src/crow_flock.js, wildlife W1, visual only, 2026-11-24).
// Run: node tools/test_crow_flock.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createCrowFlocks, crowOutline, CROW_DEFAULTS, cellRoll } from '../src/crow_flock.js';

const dataCfg = JSON.parse(readFileSync(new URL('../data/wildlife.json', import.meta.url))).crows;
for (const k of Object.keys(dataCfg)) assert.ok(k in CROW_DEFAULTS, `wildlife.json crows.${k} is a known setting`);
const cfg = { ...dataCfg, patches: null };   // the flock tests below run with crows everywhere; patches tested at the end

// the outline keeps the same polygons at every wingbeat, so the flying mesh's buffer never changes size
const size = o => o.map(([p]) => p.length).join(',');
const base = size(crowOutline(0, false));
for (const ph of [0.1, 0.37, 0.5, 0.8]) assert.equal(size(crowOutline(ph, false, 0.3)), base);
assert.equal(size(crowOutline(0, true)), base);

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const trees = Array.from({ length: 12 }, (_, i) => ({ x: 30 + (i % 4), y: 4, z: 30 + Math.floor(i / 4), tree: true, key: `t${i}` }));
function env(over = {}) {
  return {
    cam: { x: 0, z: 0, r: 40 }, night: 0, groundY: () => 0, scatters: [], people: [], battles: [], armies: [],
    spots(kind, x, z, r, n) {
      if (kind === 'tree') return trees.filter(t => Math.hypot(t.x - x, t.z - z) < r + 40).slice(0, n);
      if (kind !== 'ground') return [];
      return Array.from({ length: n }, (_, i) => ({ x: x + (rnd() - 0.5) * r, y: 0, z: z + (rnd() - 0.5) * r, ground: true, key: null }));
    },
    ...over,
  };
}
const run = (f, e, s) => { for (let t = 0; t < s; t += 0.05) f.update(e, 0.05); };

// by day flocks come in, sized and capped as set
{
  const f = createCrowFlocks(cfg, rnd);
  run(f, env(), 120);
  // (2026-11-30) any size from 1 up, small groups common, and never more crows in all than flocksDay average flocks
  const budget = Math.round(cfg.flocksDay * (cfg.flockSize[0] + cfg.flockSize[1]) / 2);
  assert.ok(f.flocks().length >= 1, `flocks ${f.flocks().length}`);
  assert.ok(f.birds().length <= Math.min(cfg.maxBirds, budget), `birds ${f.birds().length} of ${budget}`);
  for (const fl of f.flocks()) assert.ok(fl.birds.length >= 1 && fl.birds.length <= cfg.flockSize[1]);
  // many fresh starts: groups of 1 to 5 are the usual ones, a big one now and then
  const sizes = [];
  for (let k = 0; k < 60; k++) { const g = createCrowFlocks(cfg, rnd); run(g, env(), 3); sizes.push(...g.flocks().map(fl => fl.birds.length)); }
  const small = sizes.filter(n => n <= 5).length / sizes.length;
  assert.ok(small > 0.5 && sizes.some(n => n > 5) && sizes.some(n => n <= 2), `small groups ${small.toFixed(2)} of ${sizes.length}: ${sizes.join(',')}`);
  // over a few minutes some crows come down to sit, and flying ones keep near crow height and pace
  let sat = 0;
  for (let t = 0; t < 200; t += 0.05) { f.update(env(), 0.05); sat = Math.max(sat, f.birds().filter(b => b.mode === 'sit').length); }
  assert.ok(sat > 0, 'some crows sit');
  for (const b of f.birds().filter(b => b.mode === 'fly')) assert.ok(b.y > 0.5 && b.y < 10, `height ${b.y}`);
}

// a gunshot by sitting crows: they all burst up and move away, and the scatter is reported for its sound
{
  const f = createCrowFlocks(cfg, rnd);
  let tries = 0;
  while (!f.flocks().some(fl => fl.birds.every(b => b.mode === 'sit')) && tries++ < 4000) f.update(env(), 0.05);
  const fl = f.flocks().find(fl => fl.birds.every(b => b.mode === 'sit'));
  assert.ok(fl, 'a flock settles');
  const c = () => ({ x: fl.birds.reduce((a, b) => a + b.x, 0) / fl.birds.length, z: fl.birds.reduce((a, b) => a + b.z, 0) / fl.birds.length });
  const at = c(), out = f.update(env({ scatters: [{ x: at.x + 2, z: at.z, r: 22 }] }), 0.05);
  assert.equal(out.scattered.length, 1);
  assert.equal(fl.goal.kind, 'flee');
  run(f, env(), 2);
  assert.ok(fl.birds.every(b => b.mode === 'fly' || b.mode === 'takeoff'), 'all up');
  run(f, env(), 4);   // (2026-12-02: 4 s, the flee pace varies with the seed)
  const now = c();
  assert.ok(now.x < at.x - 6, `flew away from the shot: ${at.x} -> ${now.x}`);
}

// at night they roost in the trees and sleep; with no trees about they fly off and are gone
{
  const f = createCrowFlocks(cfg, rnd);
  run(f, env(), 30);
  run(f, env({ night: 1 }), 240);
  assert.ok(f.flocks().length >= 1);
  assert.ok(f.flocks().every(fl => fl.sleeping && fl.birds.every(b => b.mode === 'sit' && b.spot?.tree)), 'asleep in the trees');
  run(f, env({ night: 0 }), 20);
  assert.ok(f.flocks().every(fl => !fl.sleeping), 'up at dawn');

  const g = createCrowFlocks(cfg, rnd), bare = env({ spots: (k, ...a) => k === 'tree' ? [] : env().spots(k, ...a) });
  run(g, bare, 30);
  run(g, { ...bare, night: 1 }, 400);
  assert.ok(g.birds().every(b => b.mode !== 'sit'), 'nothing to roost on: none sit at night');
}

// a fight nearby: a flock circles over it while it goes on
{
  const f = createCrowFlocks(cfg, rnd);
  run(f, env(), 20);
  run(f, env({ battles: [{ x: 5, z: 5, active: true, kills: [] }] }), 40);
  assert.ok(f.flocks().some(fl => fl.goal?.kind === 'circle'), 'circling the fight');
}
// troops walking under a tree: a few birds burst out of it and fly off away from them, for good
{
  const f = createCrowFlocks(cfg, rnd);
  const out = f.flush({ x: 10, y: 4, z: 10, fx: 6, fz: 10 });
  const fl = f.flocks()[0];
  assert.equal(out.scattered.length, 1);
  assert.ok(fl.birds.length >= cfg.flush.size[0] && fl.birds.length <= cfg.flush.size[1]);
  run(f, env({ cam: { x: 10, z: 10, r: 40 } }), 6);
  const c = fl.birds.reduce((a, b) => a + b.x, 0) / fl.birds.length;
  assert.ok(c > 20, `flew off away from the troops: ${c.toFixed(1)}`);
  assert.ok(fl.birds.every(b => b.mode === 'fly'));
  run(f, env({ cam: { x: 10, z: 10, r: 40 } }), 40);
  assert.ok(!f.flocks().includes(fl), 'gone');
}
// patchy crows (2026-12-02): fixed squares, about none of them empty, woods and towns lean to crow spots, quiet spells
{
  const P = { ...CROW_DEFAULTS.patches, ...dataCfg.patches };
  assert.equal(cellRoll(3, -7), cellRoll(3, -7));
  const f = createCrowFlocks(dataCfg, rnd), at = (cover, x, z) => f.patchScale({ cover: () => cover }, x, z);
  const levels = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) levels.push(at({ trees: 0, town: false }, i * P.cell + 5, j * P.cell + 5));
  const share = k => levels.filter(l => l === k).length / levels.length;
  assert.ok(Math.abs(share(0) - P.none) < 0.05, `empty squares ${share(0).toFixed(2)}`);
  assert.ok(Math.abs(share(P.spotScale) - P.spot) < 0.05, `crow spots ${share(P.spotScale).toFixed(2)}`);
  assert.equal(at({ trees: 1, town: true }, 5, 5), levels[0], 'a square keeps its level once seen');
  const g = createCrowFlocks(dataCfg, rnd), lv = [];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) lv.push(g.patchScale({ cover: () => ({ trees: 1, town: true }) }, i * P.cell + 5, j * P.cell + 5));
  const wooded = k => lv.filter(l => l === k).length / lv.length;
  assert.ok(wooded(0) < share(0) - 0.3 && wooded(P.spotScale) > share(P.spotScale) + 0.3, `woods and towns: empty ${wooded(0).toFixed(2)}, spots ${wooded(P.spotScale).toFixed(2)}`);
  // an empty square: no crows come; a crow square: they come, and once they have all gone a quiet spell follows
  let empty = 0, busy = 0;
  for (let i = 0; i < 40 && !(empty && busy); i++) for (let j = 0; j < 40; j++) { const l = levels[i * 40 + j]; if (!empty && l === 0) empty = [i, j]; if (!busy && l === P.spotScale) busy = [i, j]; }
  const camAt = ([i, j]) => ({ x: i * P.cell + 5, z: j * P.cell + 5, r: 40 });
  const h = createCrowFlocks(dataCfg, rnd), plain = { trees: 0, town: false };
  run(h, env({ cam: camAt(empty), cover: () => plain }), 60);
  assert.equal(h.birds().length, 0, 'no crows in an empty square');
  run(h, env({ cam: camAt(busy), cover: () => plain }), 30);
  assert.ok(h.birds().length > 0, 'crows in a crow spot');
  let t = 0;
  while (h.flocks().length && t < 600) { h.update(env({ cam: camAt(empty), cover: () => plain }), 0.05); t += 0.05; }
  assert.equal(h.flocks().length, 0, 'flocks leave an empty square');
  h.update(env({ cam: camAt(busy), cover: () => plain }), 0.05);
  assert.ok(h.quiet() >= P.quiet[0] - 1 && h.quiet() <= P.quiet[1], `quiet spell ${h.quiet().toFixed(1)}`);
  run(h, env({ cam: camAt(busy), cover: () => plain }), P.quiet[0] - 2);
  assert.equal(h.birds().length, 0, 'none during the quiet spell');
  run(h, env({ cam: camAt(busy), cover: () => plain }), P.quiet[1] + 10);
  assert.ok(h.birds().length > 0, 'back after it');
}
console.log('crow flock ok');
