// Shaders are compiled once a session (2026-12-03; the Iaido dash dropped to 5 fps for half a second).
// three.js forgets a shader as soon as the last material using it is disposed, and compiles it again the next time one
// is made. Every short effect with a shader of its own (the dash's after-images, ink decals) was therefore compiled
// again on each use, a stall of several frames. Here the first drawn material of each shader that gets disposed is kept
// instead (never drawn again, its uniforms let go), so the compiled shader stays; every later one is disposed as before.
import * as THREE from 'three';

const MOST = 300;   // a ceiling, in case some effect ever writes a new shader text for every instance

export function keepShaders(renderer) {
  const kept = new Map(), holders = [];   // fragment text -> vertex text -> Set of the other things a program depends on
  const dispose = THREE.Material.prototype.dispose;
  THREE.ShaderMaterial.prototype.dispose = function () {
    try {
      if (holders.length < MOST && renderer.properties.get(this).currentProgram) {   // drawn by this renderer: it holds a compiled program
        let byVert = kept.get(this.fragmentShader); if (!byVert) kept.set(this.fragmentShader, byVert = new Map());
        let seen = byVert.get(this.vertexShader); if (!seen) byVert.set(this.vertexShader, seen = new Set());
        const k = `${JSON.stringify(this.defines || {})}|${this.side}|${this.vertexColors}|${this.glslVersion || ''}|${this.alphaTest > 0}|${this.fog}|${this.clipping}`;
        if (!seen.has(k)) {
          seen.add(k); holders.push(this);
          // its uniforms are let go of: fresh entries (the old ones may be shared with live materials), textures dropped
          // so no sprite page is held in memory; a late write by its effect still finds every name
          this.uniforms = Object.fromEntries(Object.entries(this.uniforms || {}).map(([n, u]) => [n, { value: u?.value?.isTexture ? null : u?.value }]));
          return;
        }
      }
    } catch { /* fall through to a plain dispose */ }
    dispose.call(this);
  };
  return { count: () => holders.length };
}
