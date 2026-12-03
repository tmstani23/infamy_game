// Prop batching (2026-12-02): the batch shader is the sprite shader itself (render/shading.js SPRITE_VERT,
// SPRITE_FRAG), rewritten by exact text replacement so later edits there carry over. The shared sprite shader
// is never changed. The values that differ from prop to prop come in per instance instead of as uniforms, and
// the texture is picked from a small list. Everything else stays a uniform, held at rest by the batcher (a prop
// that needs one of those, such as a castle prop's depth card, is drawn the old way). No three.js here, so Node
// can check the text (game/tools/test_prop_batch.mjs); a missing line throws instead of drawing wrong.

// per-prop values: [uniform name, GLSL type, the instance attribute that carries it, how it is read from it]
export const PER_PROP = [
  ['uFrame', 'vec4', 'iFrame', 'iFrame'],
  ['uFogAt', 'vec4', 'iFogAt', 'iFogAt'],
  ['uTint', 'vec3', 'iTint', 'iTint'],
  ['uSelfLight', 'vec3', 'iSelf', 'iSelf'],
  ['uOpacity', 'float', 'iMisc', 'iMisc.x'],
  ['uCut', 'float', 'iMisc', 'iMisc.y'],
  ['uFlash', 'float', 'iMisc', 'iMisc.z'],
  ['uGrey', 'float', 'iMisc', 'iMisc.w'],
];
// iShape: x, y = bottom and top edge shear times the art's width over height (render/scenery.js spriteQuad), z = texture slot
export const ATTRIBUTES = { iFrame: 4, iFogAt: 4, iTint: 3, iSelf: 3, iMisc: 4, iShape: 3 };

function replaceOnce(text, from, to, where) {
  const at = text.indexOf(from);
  if (at < 0 || text.indexOf(from, at + 1) >= 0) throw new Error(`prop batch shader: expected exactly one "${from}" in ${where}`);
  return text.slice(0, at) + to + text.slice(at + from.length);
}

// vert, frag: SPRITE_VERT and SPRITE_FRAG; sample: SPRITE_SAMPLE (render/packed_sheets.js) as it appears in frag
export function batchShaderSource(vert, frag, sample, slots) {
  if (!(slots >= 1 && slots <= 16)) throw new Error('prop batch shader: slots must be 1 to 16');
  const varying = n => `vP_${n}`;
  // vertex: per-instance values in, passed on flat (one value for the whole quad)
  let v = replaceOnce(vert, 'uniform vec4 uFrame;', 'vec4 uFrame;', 'SPRITE_VERT');
  const attrs = Object.entries(ATTRIBUTES).map(([n, size]) => `attribute ${size === 1 ? 'float' : `vec${size}`} ${n};`).join('\n');
  const outs = PER_PROP.map(([n, type]) => `flat varying ${type} ${varying(n)};`).join('\n') + '\nflat varying float vP_slot;';
  v = `${attrs}\n${outs}\n${v}`;
  v = replaceOnce(v, 'void main() {', `void main() {
  uFrame = iFrame;
${PER_PROP.map(([n, , , read]) => `  ${varying(n)} = ${read};`).join('\n')}
  vP_slot = iShape.z;`, 'SPRITE_VERT');
  v = replaceOnce(v, 'vec4 w = modelMatrix * vec4(position, 1.0);', `vec3 shaped = position;
  shaped.y += (iShape.x + iShape.y * (shaped.y + 0.5)) * shaped.x;   // the sheared quad of render/scenery.js spriteQuad
  vec4 w = modelMatrix * instanceMatrix * vec4(shaped, 1.0);`, 'SPRITE_VERT');

  // fragment: the same names as globals, filled from the instance values first thing
  let f = frag;
  for (const [n, type] of PER_PROP) f = replaceOnce(f, `uniform ${type} ${n};`, `${type} ${n};`, 'SPRITE_FRAG');
  const pick = Array.from({ length: slots }, (_, i) => `  ${i ? 'else ' : ''}if (s == ${i}) t = texture2D(uMaps[${i}], p);`).join('\n');
  f = replaceOnce(f, sample, `uniform sampler2D uMaps[${slots}];
uniform vec4 uSampleBounds;
flat varying float vP_slot;
vec4 spriteTex(vec2 p) {
  int s = int(vP_slot + 0.5);
  vec4 t = vec4(0.0);
${pick}
  return t;
}`, 'SPRITE_FRAG');
  f = `${PER_PROP.map(([n, type]) => `flat varying ${type} ${varying(n)};`).join('\n')}\n${f}`;
  f = replaceOnce(f, 'void main() {', `void main() {
${PER_PROP.map(([n]) => `  ${n} = ${varying(n)};`).join('\n')}`, 'SPRITE_FRAG');
  return { vertexShader: v, fragmentShader: f };
}
