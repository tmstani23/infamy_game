// Prop batching (2026-12-02, plan /mnt/project-files/war_build/prop_batcher/plan.md): which props can be drawn
// together in one draw call without changing the picture. No three.js here, so Node tests can check it
// (game/tools/test_prop_batch.mjs).
//
// items: props in view, sorted by draw order: [{ order, tex }] (tex: any key naming the prop's texture)
// breakers: draw orders of everything else drawn in the same pass (units, glows, unbatched props), sorted
// Returns runs: [{ items: [index into items], textures: [tex], slots: [slot of each item's tex] }].
// A run never spans a breaker: nothing else may be drawn between its first and last prop. A breaker with
// exactly a prop's order may go either side of it, so that prop gets a run of its own.
export function buildRuns(items, breakers, { maxTextures = 12, maxInstances = 1024 } = {}) {
  const runs = [];
  let run = null, slotOf = null, b = 0;
  for (let i = 0; i < items.length; i++) {
    const { order, tex } = items[i];
    let split = false;
    while (b < breakers.length && breakers[b] < order) { split = true; b++; }
    if (b < breakers.length && breakers[b] === order) split = true;
    if (run && !split && run.items.length < maxInstances && (slotOf.has(tex) || run.textures.length < maxTextures)) {
      if (!slotOf.has(tex)) { slotOf.set(tex, run.textures.length); run.textures.push(tex); }
      run.items.push(i); run.slots.push(slotOf.get(tex));
      continue;
    }
    run = { items: [i], textures: [tex], slots: [0] };
    slotOf = new Map([[tex, 0]]);
    runs.push(run);
  }
  return runs;
}
