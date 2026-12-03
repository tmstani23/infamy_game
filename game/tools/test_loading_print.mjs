// Woodblock loading screen pacing (src/loading_print.js, 2026-12-01): one steady clock, plates overlap,
// the loading steps never make it jump; without "finish" it eases toward the end but never completes.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { clockStep, platesAt, PLATES, TOTAL_SECONDS, nextPrintIndex, loadPrint } from '../src/loading_print.js';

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

// several prints (2026-12-03): each load shows the next print in turn, starting with the first
assert.equal(nextPrintIndex(null, 6), 0); assert.equal(nextPrintIndex(NaN, 6), 0);
assert.equal(nextPrintIndex(0, 6), 1); assert.equal(nextPrintIndex(5, 6), 0); assert.equal(nextPrintIndex(9, 6), 4);
const art = new URL('../art/ui/loading/', import.meta.url);
const lay = JSON.parse(readFileSync(new URL('prints.json', art), 'utf8'));
assert.ok(lay.prints.length >= 2 && lay.prints[0].id === 'harbour', 'harbour first, more prints after it');
for (const p of lay.prints) {
  assert.ok(existsSync(new URL(p.final, art)) && existsSync(new URL(p.data, art)), `files for ${p.id}`);
  assert.equal(p.plateColors.length, PLATES.length, `${p.id} has one ink per plate`);
}
const [bx, by, bw, bh] = lay.titleBox, [, py, , ph] = lay.print;
assert.ok(by >= py + ph && by + bh <= 1 && bx + bw <= 1, 'status strip sits in the bottom margin, off the art');
// a missing print falls back to the harbour
const loaded = await loadPrint(lay, 2, async src => { if (!src.includes(lay.prints[0].id)) throw new Error('missing'); return src; }, '');
assert.deepEqual(loaded.colors, lay.prints[0].plateColors);
console.log('test_loading_print: ok');
