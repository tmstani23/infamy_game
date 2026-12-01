// Woodblock loading screen pacing (src/loading_print.js, 2026-12-01): one steady clock, plates overlap,
// the loading steps never make it jump; without "finish" it eases toward the end but never completes.
import assert from 'node:assert/strict';
import { clockStep, platesAt, PLATES, TOTAL_SECONDS } from '../src/loading_print.js';

const dt = 1 / 60;
let t = 0, prev = platesAt(0), maxJump = 0;
for (let i = 0; i < 60 * 30; i++) {
  t = clockStep(t, dt, false); const p = platesAt(t);
  for (let k = 0; k < PLATES.length; k++) { assert.ok(p[k] >= prev[k], 'plates never go back'); maxJump = Math.max(maxJump, p[k] - prev[k]); }
  prev = p;
}
assert.ok(t < TOTAL_SECONDS && prev[PLATES.length - 1] < 1, 'without finish the last plate never completes');
assert.ok(prev[0] === 1 && prev[3] === 1, 'early plates are done while waiting');
assert.ok(maxJump < 0.06, `no jumps (${maxJump.toFixed(3)} per frame)`);

// overlap: the next plate starts before the previous one ends
const mid = platesAt(0.3 * TOTAL_SECONDS); assert.ok(mid[0] > 0 && mid[0] < 1 && mid[1] > 0, 'plates overlap');

// finishing from the start takes the full steady clock
let u = 0, secs = 0; while (u < TOTAL_SECONDS && secs < 20) { u = clockStep(u, dt, true); secs += dt; }
assert.ok(Math.abs(secs - TOTAL_SECONDS) < 0.05, `steady ${TOTAL_SECONDS}s (took ${secs.toFixed(2)})`);
assert.deepEqual(platesAt(TOTAL_SECONDS), [1, 1, 1, 1, 1]);
console.log('test_loading_print: ok');
