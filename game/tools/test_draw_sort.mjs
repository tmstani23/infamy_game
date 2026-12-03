// Checks that the per-frame draw sorter (render/draw_order.js createSorter) gives exactly the same
// draw order as the plain sortThings, with moving units, appearing banners and overlap cycles:
// node game/tools/test_draw_sort.mjs
import assert from 'node:assert/strict';
import { sortThings, createSorter } from '../src/render/draw_order.js';

let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function thing(x, z, r, h) {
  const t = { mesh: { renderOrder: 0 }, extras: [{ renderOrder: 0 }], foot: null, screen: null, depth: 0 };
  place(t, x, z, r, h);
  return t;
}
// a rough stand-in for Thing.updateScreen: iso screen box from the footprint
function place(t, x, z, r, h = 2) {
  t.foot = { minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r };
  const sx = (x - z) * 0.7, sy = (x + z) * 0.4;
  t.screen = { x0: sx - r, x1: sx + r, y0: sy - r * 0.5, y1: sy + h };
  t.depth = x + z;
}
const orders = list => list.map(t => [t.mesh.renderOrder, t.extras[0].renderOrder]);

for (const [nStatic, nMovers, frames] of [[30, 6, 30], [400, 60, 15], [900, 120, 4]]) {
  const statics = Array.from({ length: nStatic }, () => thing(rand() * 120 - 60, rand() * 120 - 60, 0.3 + rand() * (rand() < 0.1 ? 6 : 1.5), 1 + rand() * 6));
  const banners = [];
  const movers = Array.from({ length: nMovers }, () => thing(rand() * 80 - 40, rand() * 80 - 40, 0.45, 2));
  const sorter = createSorter();
  for (let f = 0; f < frames; f++) {
    for (const m of movers) place(m, m.foot.minX + 0.45 + (rand() - 0.5) * 2, m.foot.minZ + 0.45 + (rand() - 0.5) * 2, 0.45, 2);
    if (f % 5 === 2) banners.push(thing(rand() * 60 - 30, rand() * 60 - 30, 0.5, 3));        // a banner goes up
    if (f % 7 === 6 && banners.length) banners.splice(0, 1);                                // one comes down
    const fixed = [...statics, ...banners];
    sortThings([...fixed, ...movers]);
    const want = orders([...fixed, ...movers]);
    sorter.sort(fixed, movers);
    assert.deepEqual(orders([...fixed, ...movers]), want, `frame ${f} with ${nStatic} statics, ${nMovers} movers`);
  }
}

// Harvest/regrowth replaces static sprites while workers keep moving. Preserve exact
// ordering for clipped bucket boundaries, broad trees and streamed-in/out scenery.
{
  const fixed=Array.from({length:100},(_,i)=>thing(i%10*4-20,Math.floor(i/10)*4-20,i%11===0?12:1,i%7+1));
  const workers=Array.from({length:12},(_,i)=>thing(i-6,0,.45,2)),sorter=createSorter();
  for(let frame=0;frame<8;frame++) {
    fixed[frame]=thing(frame-4,0,frame%2?1:8,frame%2?.4:7);
    if(frame===3)fixed.push(thing(-4,4,16,12));
    if(frame===5)fixed.splice(10,1);
    sortThings([...fixed,...workers]);const expected=orders([...fixed,...workers]);sorter.sort(fixed,workers);
    assert.deepEqual(orders([...fixed,...workers]),expected,'static harvest-stage refresh preserves draw order');
  }
}
// A changed prop must not restart all-pairs comparisons over distant scenery.
{
  let reads=0;
  const fixed=Array.from({length:1000},(_,i)=>{
    const t=thing(i*10,0,.5,1),screen=t.screen;
    Object.defineProperty(t,'screen',{get(){reads++;return screen;}});return t;
  });
  createSorter().sort(fixed,[]);
  assert.ok(reads<fixed.length*20,`spatial rebuild bounded screen reads: ${reads}`);
}
// With a view box (2026-12-02): only the things touching the box are ordered, exactly as sortThings orders just those;
// the rest keep their numbers. The box moves each frame, units move, scenery streams in and out.
{
  const inBox = (t, b) => !(t.screen.x1 < b.x0 || t.screen.x0 > b.x1 || t.screen.y1 < b.y0 || t.screen.y0 > b.y1);
  for (const [nStatic, nMovers, frames, half] of [[300, 40, 40, 12], [1500, 150, 25, 20], [1500, 150, 6, 500]]) {
    const fixed = Array.from({ length: nStatic }, () => thing(rand() * 160 - 80, rand() * 160 - 80, 0.3 + rand() * (rand() < 0.1 ? 6 : 1.5), 1 + rand() * 6));
    const units = Array.from({ length: nMovers }, () => thing(rand() * 80 - 40, rand() * 80 - 40, 0.45, 2));
    const sorter = createSorter();
    let most = 0;
    for (let f = 0; f < frames; f++) {
      for (const m of units) place(m, m.foot.minX + 0.45 + (rand() - 0.5) * 2, m.foot.minZ + 0.45 + (rand() - 0.5) * 2, 0.45, 2);
      if (f % 6 === 3) fixed.push(thing(rand() * 60 - 30, rand() * 60 - 30, 0.5 + rand() * 4, 3));
      if (f % 9 === 8) fixed.splice(Math.floor(rand() * fixed.length), 1);
      const cx = f * 3 - 30, cy = f * 2 - 10, box = { x0: cx - half, x1: cx + half, y0: cy - half * 0.6, y1: cy + half * 0.6 };
      const shown = [...fixed, ...units].filter(t => inBox(t, box)), rest = [...fixed, ...units].filter(t => !inBox(t, box));
      const kept = orders(rest);
      sorter.sort(fixed, units, box);
      const got = orders(shown);
      assert.deepEqual(orders(rest), kept, `view box frame ${f}: things outside the box keep their numbers`);
      sortThings(shown);
      assert.deepEqual(got, orders(shown), `view box frame ${f} with ${nStatic} statics, ${nMovers} movers, half ${half}`);
      most = Math.max(most, shown.length);
      if (f % 4 === 1) { sortThings([...fixed, ...units]); const want = orders([...fixed, ...units]); sorter.sort(fixed, units); assert.deepEqual(orders([...fixed, ...units]), want, `whole sort still exact after view box frames (${f})`); }
    }
    assert.ok(most > 5, `view box test saw things (${most})`);
  }
  // an island-sized scene: 4,000 props and buildings, 60 units, 400 on show
  const fixed = Array.from({ length: 4000 }, () => thing(rand() * 600 - 300, rand() * 600 - 300, 0.3 + rand() * 2, 1 + rand() * 5));
  const units = Array.from({ length: 60 }, () => thing(rand() * 40 - 20, rand() * 40 - 20, 0.45, 2));
  const sorter = createSorter(), box = { x0: -45, x1: 45, y0: -25, y1: 25 };
  sorter.sort(fixed, units); sorter.sort(fixed, units, box);
  let t0 = performance.now();
  for (let f = 0; f < 50; f++) sorter.sort(fixed, units);
  const whole = (performance.now() - t0) / 50;
  t0 = performance.now();
  for (let f = 0; f < 50; f++) sorter.sort(fixed, units, box);
  const part = (performance.now() - t0) / 50;
  console.log(`draw sort, island scene: whole ${whole.toFixed(2)} ms, view box ${part.toFixed(2)} ms (${[...fixed, ...units].filter(t => inBox(t, box)).length} on show)`);
}
// speed on a port-town-sized scene (695 props + 43 buildings + banners, ~120 units)
const statics = Array.from({ length: 760 }, () => thing(rand() * 200 - 100, rand() * 150 - 50, 0.3 + rand() * 2, 1 + rand() * 5));
const movers = Array.from({ length: 120 }, () => thing(rand() * 100 - 50, rand() * 100 - 50, 0.45, 2));
const sorter = createSorter();
sorter.sort(statics, movers);
let t0 = performance.now();
for (let f = 0; f < 30; f++) sortThings([...statics, ...movers]);
const oldMs = (performance.now() - t0) / 30;
t0 = performance.now();
for (let f = 0; f < 30; f++) sorter.sort(statics, movers);
const newMs = (performance.now() - t0) / 30;
console.log(`draw sort per frame: old ${oldMs.toFixed(2)} ms, new ${newMs.toFixed(2)} ms`);
console.log('draw sort OK');
