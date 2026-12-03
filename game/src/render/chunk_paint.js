// The painted weight maps of one island ground chunk (2026-12-03). No three.js and no page here, so the main
// thread (render/island_ground.js) and the chunk worker (render/chunk_worker.js) both use it.
import { trailSegments } from '../world_paint.js';

// gen: a chunk from sim/chunk_gen.js buildChunk; pc: world_paint.json; paint: createPaint(world, pc)
export function paintGround(world, pc, paint, gen) {
  const S = gen.size, margin = pc.trail.verge + pc.trail.wMax;
  const near = { segs: trailSegments(world, gen.x0, gen.z0, gen.x0 + S, gen.z0 + S, margin, pc.paths?.list, pc.trail.strips), stamps: paint.stampsIn(gen.x0, gen.z0, gen.x0 + S, gen.z0 + S) };
  return paint.paintChunk(gen.x0, gen.z0, S, near);
}
