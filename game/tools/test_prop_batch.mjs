// Prop batching (2026-12-02, plan /mnt/project-files/war_build/prop_batcher/plan.md): the run builder
// (render/prop_runs.js) and the batch shader text (render/prop_batch_shader.js).
// node game/tools/test_prop_batch.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRuns } from '../src/render/prop_runs.js';
import { batchShaderSource, PER_PROP, ATTRIBUTES } from '../src/render/prop_batch_shader.js';
import { SPRITE_SAMPLE } from '../src/render/packed_sheets.js';

// ---- runs ----
const items = (...list) => list.map(([order, tex]) => ({ order, tex }));
const shape = runs => runs.map(r => r.items);
const trees = items([10, 'a'], [14, 'b'], [18, 'a'], [22, 'c']);
assert.deepEqual(shape(buildRuns(trees, [])), [[0, 1, 2, 3]], 'nothing between: one run');
assert.deepEqual(buildRuns(trees, [])[0].slots, [0, 1, 0, 2], 'one slot per texture');
assert.deepEqual(buildRuns(trees, [])[0].textures, ['a', 'b', 'c']);
assert.deepEqual(shape(buildRuns(trees, [15])), [[0, 1], [2, 3]], 'a unit drawn between splits');
assert.deepEqual(shape(buildRuns(trees, [1, 5, 99000])), [[0, 1, 2, 3]], 'before the first or after the last: no split');
assert.deepEqual(shape(buildRuns(trees, [11, 12, 13])), [[0], [1, 2, 3]], "a prop's glow closes its run");
assert.deepEqual(shape(buildRuns(trees, [14])), [[0], [1], [2, 3]], 'a breaker at exactly a prop order isolates that prop');
assert.deepEqual(shape(buildRuns(trees, [], { maxTextures: 2 })), [[0, 1, 2], [3]], 'texture limit splits');
assert.deepEqual(buildRuns(trees, [], { maxTextures: 2 })[1].slots, [0], 'slots start again in the next run');
assert.deepEqual(shape(buildRuns(trees, [], { maxInstances: 3 })), [[0, 1, 2], [3]], 'instance cap splits');
assert.deepEqual(shape(buildRuns([], [10])), [], 'no props: no runs');
// random check: no run ever spans a breaker, every prop is drawn once, in order
let seed = 3; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let k = 0; k < 200; k++) {
  const n = Math.floor(rand() * 60), list = Array.from({ length: n }, (_, i) => ({ order: 10 + i * 4, tex: 't' + Math.floor(rand() * 20) }));
  const br = Array.from({ length: Math.floor(rand() * 30) }, () => Math.floor(rand() * (n * 4 + 20))).sort((a, b) => a - b);
  const runs = buildRuns(list, br, { maxTextures: 1 + Math.floor(rand() * 12), maxInstances: 1 + Math.floor(rand() * 40) });
  assert.deepEqual(runs.flatMap(r => r.items), list.map((_, i) => i));
  for (const r of runs) {
    const lo = list[r.items[0]].order, hi = list[r.items.at(-1)].order;
    if (r.items.length > 1) assert.ok(!br.some(b => b >= lo && b <= hi), 'run spans a breaker');
    r.items.forEach((i, j) => assert.equal(r.textures[r.slots[j]], list[i].tex));
  }
}
console.log('Prop runs passed');

// ---- shader text, from render/shading.js as written ----
const src = readFileSync(new URL('../src/render/shading.js', import.meta.url), 'utf8');
const template = name => { const start = src.indexOf(`const ${name} = /* glsl */\``) >= 0 ? src.indexOf(`const ${name} = /* glsl */\``) : src.indexOf(`export const ${name} = /* glsl */\``);
  assert.ok(start >= 0, name); const open = src.indexOf('`', start) + 1; return src.slice(open, src.indexOf('`;', open)); };
const lighting = template('LIGHTING').replace('${FOG}', template('FOG'));
const vert = template('SPRITE_VERT'), frag = template('SPRITE_FRAG').replace('${LIGHTING}', lighting).replace('${SPRITE_SAMPLE}', SPRITE_SAMPLE);
const { vertexShader: v, fragmentShader: f } = batchShaderSource(vert, frag, SPRITE_SAMPLE, 12);
for (const [n, type] of PER_PROP) {
  assert.ok(!f.includes(`uniform ${type} ${n};`), `${n} is no longer a uniform`);
  assert.ok(f.includes(`${n} = vP_${n};`), `${n} is filled per prop`);
}
assert.ok(!v.includes('uniform vec4 uFrame;') && v.includes('uFrame = iFrame;'));
for (const [n, size] of Object.entries(ATTRIBUTES)) assert.ok(v.includes(`attribute vec${size} ${n};`), n);
assert.ok(v.includes('modelMatrix * instanceMatrix * vec4(shaped, 1.0)'), 'instances placed');
assert.ok(f.includes('uniform sampler2D uMaps[12];') && f.includes('if (s == 11) t = texture2D(uMaps[11], p);'));
assert.ok(!f.includes('uniform sampler2D uMap;'), 'single map gone');
// every uniform still declared in the batch fragment is one the batcher holds at rest or shares
const left = [...f.matchAll(/uniform \w+ (\w+)/g)].map(m => m[1]).sort();
assert.deepEqual(left, ['uClip', 'uClipSlope', 'uCutCenter', 'uCutRadius', 'uFill', 'uFog', 'uFogOn', 'uFogRect', 'uIndoor', 'uLightCol', 'uLightCount', 'uLightPos',
  'uMaps', 'uNight', 'uSail', 'uSailKey', 'uSampleBounds', 'uSea', 'uSeaSlope', 'uSweep', 'uTime', 'uVeil', 'uWipe', 'uWipeAxis'].sort(),
  'a new per-prop uniform in SPRITE_FRAG needs a decision: per prop (PER_PROP) or held at rest (render/prop_batch.js)');
assert.throws(() => batchShaderSource(vert.replace('void main() {', 'void main(){'), frag, SPRITE_SAMPLE, 12), /exactly one/);
assert.throws(() => batchShaderSource(vert, frag.replace('uniform float uGrey;', ''), SPRITE_SAMPLE, 12), /uGrey/);
console.log('Prop batch shader text passed');
