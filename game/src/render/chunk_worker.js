// Island ground chunks built off the main thread (2026-12-03, plan /mnt/project-files/war_build/prop_batcher/plan.md).
// Generating and painting one 250-unit chunk takes 60 to 160 ms; done in the frame loop that was the hitch
// while riding. render/world_ground.js asks this worker for chunks the view cannot reach yet and only turns
// the answer into a mesh. No three.js and no page here.
// Messages in: init { world, cfg, seed, city, water }, water { list } (castle moats, world_paint setExtraWater),
// build { a, b, epoch }. Out: built { a, b, epoch, gen, painted }, fail { error }.
import { buildChunk } from '../sim/chunk_gen.js';
import { createPaint } from '../world_paint.js';
import { paintGround } from './chunk_paint.js';

let world = null, cfg = null, seed = 1, city = null, paint = null;
self.onmessage = ({ data: m }) => {
  try {
    if (m.type === 'init') {
      ({ world, cfg, seed, city } = m);
      paint = createPaint(world, cfg.paint);
      paint.setExtraWater(m.water || []);
    } else if (m.type === 'water') paint.setExtraWater(m.list || []);
    else if (m.type === 'build') {
      const gen = buildChunk(world, cfg, m.a, m.b, seed, { city });
      const painted = paintGround(world, cfg.paint, paint, gen);
      postMessage({ type: 'built', a: m.a, b: m.b, epoch: m.epoch, gen, painted }, [...painted.maps.filter(Boolean).map(d => d.buffer), painted.O.buffer, painted.D.buffer]);
    }
  } catch (e) { postMessage({ type: 'fail', error: String(e?.stack || e) }); }
};
