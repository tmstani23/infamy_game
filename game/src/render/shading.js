import { RUNE_GLSL } from './rune_patterns.js';
// Shaders for painted art: day/night grading, lantern light and the see-through cutaway.
// All colour math is done on the painted (sRGB) values, like a 2D paint program.
import * as THREE from 'three';
import { VIEW_DIR, CAM_UP, CAM_RIGHT } from './iso.js';
import { SPRITE_SAMPLE } from './packed_sheets.js';
import { WATER_SAMPLE_GLSL, WATER_SURFACE_GLSL, WATER_WINDOW } from './water_sampling.js';
import { waterSurfaceUniforms } from '../water_surface.js';

export const MAX_LIGHTS = 24;

// Shared by every material, so changing a value here changes the whole scene
export const shared = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  // perf 2026-12-02: flat number lists (x, y, z, w per light), not lists of Vector4. three.js sends these again for every
  // thing it draws, and a list of vectors was copied out number by number each time (2,400 props in a wide view).
  uLightPos: { value: new Float32Array(MAX_LIGHTS * 4) },
  uLightCol: { value: new Float32Array(MAX_LIGHTS * 4) },
  uLightCount: { value: 0 },
  // fog of war (render/fog.js): per world cell r = in sight, g = explored; off until fog.js turns it on
  uFog: { value: new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1) },
  uFogRect: { value: new THREE.Vector4(0, 0, 1, 1) },   // minX, minZ, width, depth of the grid
  uFogOn: { value: 0 },
};
shared.uFog.value.needsUpdate = true;

// Fog of war: (in sight, explored) at a ground point; rooms (far east, x 300+) have no fog
const FOG = /* glsl */`
uniform sampler2D uFog;
uniform vec4 uFogRect;
uniform float uFogOn;
vec2 fogAt(vec2 p) {
  if (uFogOn < 0.5 || p.x > 200.0 || p.y > 200.0) return vec2(1.0);   // rooms (x > 200) and the island (render/world_ground.js) have no fog shading
  vec2 uv = (p - uFogRect.xy) / uFogRect.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec2(0.0);
  return texture2D(uFog, uv).rg;
}
// never explored: near black; explored but out of sight: dimmed and greyed
vec3 fogged(vec3 col, vec2 p) {
  vec2 f = fogAt(p);
  vec3 dim = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 0.55) * 0.5 + vec3(0.015, 0.02, 0.04);
  return mix(mix(vec3(0.027, 0.031, 0.043), dim, f.g), col, f.r);
}
// how much of an additive glow shows through the fog
float fogGlow(vec2 p) { vec2 f = fogAt(p); return mix(f.g * 0.35, 1.0, f.r); }
`;
// for glows, flames and door rings: the ground point under the quad's centre, along the view direction
const v0 = VIEW_DIR;
export const FOG_QUAD = `${FOG}
const vec3 VIEW_DIR_FOG = vec3(${v0.x.toFixed(6)}, ${v0.y.toFixed(6)}, ${v0.z.toFixed(6)});
uniform mat4 modelMatrix;
vec2 fogGround() { vec3 q = modelMatrix[3].xyz; return q.xz - VIEW_DIR_FOG.xz * (q.y / VIEW_DIR_FOG.y); }`;

const v = VIEW_DIR, u = CAM_UP, r = CAM_RIGHT;
const LIGHTING = /* glsl */`
#define MAX_LIGHTS ${MAX_LIGHTS}
const vec3 VIEW_DIR = vec3(${v.x.toFixed(6)}, ${v.y.toFixed(6)}, ${v.z.toFixed(6)});
const vec3 CAM_UP = vec3(${u.x.toFixed(6)}, ${u.y.toFixed(6)}, ${u.z.toFixed(6)});
const vec3 CAM_RIGHT = vec3(${r.x.toFixed(6)}, ${r.y.toFixed(6)}, ${r.z.toFixed(6)});
uniform float uNight;
uniform float uTime;
uniform vec4 uLightPos[MAX_LIGHTS];   // xyz, radius
uniform vec4 uLightCol[MAX_LIGHTS];   // rgb, strength
uniform int uLightCount;
${FOG}

// upright = painted sprite standing up facing the camera; otherwise the ground
vec3 lanternLight(vec3 P, bool upright) {
  vec3 lit = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 d = uLightPos[i].xyz - P;
    float dist;
    if (upright) {
      // distance across the screen, with less light from lamps far behind the sprite
      float dz = dot(d, VIEW_DIR);
      // and less on what sits high above the lamp (roofs), since lamps light walls and ground
      float above = max(0.0, -dot(d, CAM_UP) - 0.5);
      dist = length(d - VIEW_DIR * dz) + max(0.0, -dz - 1.5) * 0.7 + max(0.0, dz - 5.0) * 0.3 + above * 0.9;
    } else {
      dist = length(d);
    }
    float a = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
    lit += uLightCol[i].rgb * (a * a * uLightCol[i].a);
  }
  return lit;
}

uniform float uIndoor;   // 1 = inside a building: always lamp-lit, whatever the time of day

vec3 grade(vec3 base, vec3 P, bool upright, vec3 selfLight) {
  float night = max(uNight, uIndoor);
  // day: slightly cool and muted, never bright
  vec3 day = mix(vec3(dot(base, vec3(0.299, 0.587, 0.114))), base, 0.9) * vec3(0.95, 0.97, 1.0);
  if (night < 0.001) return day;
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  // painted lamps, lit windows and fires keep glowing at night
  float emis = smoothstep(0.45, 0.8, lum) * smoothstep(0.06, 0.28, base.r - base.b);
  vec3 moon = vec3(0.19, 0.24, 0.37) + selfLight;
  vec3 tint = mix(vec3(lum), base, 0.6);
  vec3 lit = tint * (moon + lanternLight(P, upright)) + base * emis * 1.15;
  return mix(day, lit, night);
}
`;

export const SPRITE_VERT = /* glsl */`
const vec3 VIEW_DIR = vec3(${v.x.toFixed(6)}, ${v.y.toFixed(6)}, ${v.z.toFixed(6)});
uniform vec4 uFrame;   // uv offset (xy) and scale (zw) for spritesheets
uniform vec4 uDepthAt; // xyz: ground point the sprite stands on; w > 0: test depth against 3D rooms, pulled this far toward the camera
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uFrame.xy + uv * uFrame.zw;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  if (uDepthAt.w > 0.0) {
    // depth as if the sprite were an upright card standing on its ground point,
    // so it passes in front of and behind 3D walls and furniture correctly
    vec3 n = normalize(vec3(VIEW_DIR.x, 0.0, VIEW_DIR.z));
    vec3 F = uDepthAt.xyz + n * uDepthAt.w;
    vec3 q = w.xyz - VIEW_DIR * (dot(w.xyz - F, n) / dot(VIEW_DIR, n));
    vec4 c = projectionMatrix * viewMatrix * vec4(q, 1.0);
    gl_Position.z = c.z / c.w * gl_Position.w;
  }
}`;

export const SPRITE_FRAG = /* glsl */`
${LIGHTING}
${SPRITE_SAMPLE}
uniform float uOpacity;
uniform float uVeil;         // smoke's brief optical camouflage, not ordinary stealth
uniform vec4 uFrame;
uniform float uCut;          // 0..1, see-through hole around the hero
uniform vec3 uCutCenter;
uniform float uCutRadius;
uniform vec3 uSelfLight;
uniform vec3 uTint;          // multiplies the art (recolours a shared piece to match a room)
uniform float uGrey;         // 0..1 takes some colour out before the tint (wild animals' coats, data/wildlife.json animals.grey); unset = 0
uniform float uFlash;        // 0..1 white hit flash
uniform vec4 uClip;          // near interior walls: ground point xyz on the wall, w = height to keep
uniform float uClipSlope;    // screen slope of the wall's foot
uniform vec4 uFogAt;         // w > 0: darken by the fog of war at ground point xy (scenery)
uniform vec4 uSea;           // w > 0: a waterline through xyz (ships S6: a ship going under, a man drowning); w = the wet band
uniform float uSeaSlope;     // its slope on screen
uniform vec4 uFill;          // ships S8: w > 0: a flat silhouette in rgb at alpha x w (the boarding fighters' clan outline)
uniform vec4 uSail;          // ships S8: w > 0: the sails take the clan's colour (rgb: a tint, kept to the cloth's own brightness)
uniform vec4 uSailKey;       // which pixels are sail cloth: blue over red from x to y, brightness from z to w
uniform vec4 uWipe;          // a caught wild horse (render/tame_fx.js): w != 0 keeps only one side of a line through xyz across uWipeAxis (w > 0 the side ahead, w < 0 behind; |w| = soft edge)
uniform vec3 uWipeAxis;
uniform vec4 uSweep;         // its band of warm light at that line: rgb colour, w = band length (0 = off)
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vec4 t = spriteTex(vUv);
  if (t.a < 0.02) discard;
  float veilEdge = 0.0, veilRipple = 0.0;
  if (uVeil > 0.0) {
    vec2 local = (vUv - uFrame.xy) / uFrame.zw;
    veilRipple = 0.5 + 0.5 * sin(local.y * 49.0 + uTime * 8.0 + sin(local.x * 23.0 - uTime * 3.0));
    vec2 offset = vec2(sin(local.y * 35.0 + uTime * 6.0), cos(local.x * 31.0 - uTime * 4.0)) * 0.007;
    vec2 warp = uFrame.xy + clamp(local + offset, vec2(0.001), vec2(0.999)) * uFrame.zw;
    t.rgb = spriteTex(warp).rgb;
    // A broken blue-silver contour gives a watery silhouette without filling the body.
    vec2 lo = uFrame.xy + uFrame.zw * 0.001, hi = uFrame.xy + uFrame.zw * 0.999;
    vec2 d = uFrame.zw * 0.012;
    float inner = min(min(spriteTex(clamp(vUv + vec2(d.x, 0.0), lo, hi)).a,
                          spriteTex(clamp(vUv - vec2(d.x, 0.0), lo, hi)).a),
                      min(spriteTex(clamp(vUv + vec2(0.0, d.y), lo, hi)).a,
                          spriteTex(clamp(vUv - vec2(0.0, d.y), lo, hi)).a));
    veilEdge = max(0.0, t.a - inner) * (0.35 + 0.65 * veilRipple);
  }
  t.rgb = mix(t.rgb, vec3(dot(t.rgb, vec3(0.3, 0.59, 0.11))), uGrey);
  t.rgb *= uTint;
  if (uSail.w > 0.0) {
    float l = dot(t.rgb, vec3(0.3, 0.59, 0.11));
    float k = smoothstep(uSailKey.x, uSailKey.y, t.b / max(t.r, 0.004)) * smoothstep(uSailKey.z, uSailKey.w, l);
    vec3 c2 = t.rgb * uSail.rgb;
    c2 *= l * 0.9 / max(dot(c2, vec3(0.3, 0.59, 0.11)), 0.004);
    t.rgb = mix(t.rgb, c2, k * uSail.w);
  }
  float edge = 0.0;
  if (uClip.w > 0.0) {
    vec3 s = vWorld - uClip.xyz;
    float h = (dot(s, CAM_UP) - uClipSlope * dot(s, CAM_RIGHT)) / ${Math.cos(Math.atan(0.5)).toFixed(6)};
    if (h > uClip.w) discard;
    edge = smoothstep(uClip.w - 0.08, uClip.w, h);   // dark cut line along the top
  }
  float wet = 0.0;
  if (uSea.w > 0.0) {
    vec3 sw = vWorld - uSea.xyz;
    float sx = dot(sw, CAM_RIGHT), hw = dot(sw, CAM_UP) - uSeaSlope * sx + 0.05 * sin(sx * 3.1 + uTime * 2.3) + 0.03 * sin(sx * 7.7 - uTime * 3.1);   // a little swell along it
    if (hw < 0.0) discard;
    wet = hw < 0.0 ? 1.0 : 1.0 - smoothstep(0.0, uSea.w, hw);
  }
  float under = 0.0, lip = 0.0;
  if (uSea.w < 0.0) {   // afloat (2026-11-23): the hull below the waterline sinks from sight into the sea, a broken foam lip at the line
    vec3 sw = vWorld - uSea.xyz;
    float sx = dot(sw, CAM_RIGHT), hw = dot(sw, CAM_UP) - uSeaSlope * sx + 0.04 * sin(sx * 2.3 + uTime * 1.7) + 0.025 * sin(sx * 6.1 - uTime * 2.6);
    under = 1.0 - smoothstep(uSea.w, 0.03, hw);
    float l = hw / 0.09; lip = exp(-l * l) * (0.55 + 0.45 * sin(sx * 4.7 + uTime * 1.3 + sin(sx * 1.9) * 2.0));
  }
  float a = t.a * uOpacity;
  float sweepS = uWipe.w != 0.0 || uSweep.w > 0.0 ? dot(vWorld - uWipe.xyz, uWipeAxis) : 0.0;
  if (uWipe.w != 0.0) { a *= smoothstep(-abs(uWipe.w), abs(uWipe.w), sign(uWipe.w) * sweepS); if (a < 0.01) discard; }
  if (uCut > 0.0) {
    vec3 d = vWorld - uCutCenter;
    d -= VIEW_DIR * dot(d, VIEW_DIR);
    float k = smoothstep(uCutRadius * 0.45, uCutRadius, length(d));
    a *= mix(1.0, mix(0.12, 0.88, k), uCut);
  }
  vec3 c = grade(t.rgb, vWorld, true, uSelfLight) * (1.0 - edge * 0.7);
  if (uSweep.w > 0.0) {   // light leading sharp, trailing long; strongest on the silhouette's edge, and on lighter coat more than black
    float band = sweepS > 0.0 ? exp(-pow(sweepS / (0.3 * uSweep.w), 2.0)) : exp(-pow(-sweepS / (1.3 * uSweep.w), 1.5));
    vec2 lo = uFrame.xy + uFrame.zw * 0.001, hi = uFrame.xy + uFrame.zw * 0.999, d = uFrame.zw * 0.012;
    float inner = min(min(spriteTex(clamp(vUv + vec2(d.x, 0.0), lo, hi)).a, spriteTex(clamp(vUv - vec2(d.x, 0.0), lo, hi)).a),
                      min(spriteTex(clamp(vUv + vec2(0.0, d.y), lo, hi)).a, spriteTex(clamp(vUv - vec2(0.0, d.y), lo, hi)).a));
    float rim = clamp(t.a - inner, 0.0, 1.0), lum = dot(t.rgb, vec3(0.333));
    c += uSweep.rgb * clamp(band * (0.12 + 0.55 * rim), 0.0, 0.45) * (0.35 + 1.6 * lum);
  }
  if (uVeil > 0.0) {
    c = mix(c, vec3(0.09, 0.16, 0.3), 0.5) + vec3(0.3, 0.46, 0.68) * veilEdge;
    a = max(a * (0.65 + 0.5 * veilRipple), veilEdge * 0.36);
  }
  if (uFogAt.w > 0.0) c = fogged(c, uFogAt.xy);
  if (wet > 0.0) { c = mix(c, vec3(0.08, 0.16, 0.24), wet * 0.7); }   // dark and wet just above the waterline
  if (uSea.w < 0.0) { c = mix(c, vec3(0.05, 0.11, 0.17), under * 0.85); a *= 1.0 - under * 0.92; c = mix(c, vec3(0.78, 0.84, 0.86), lip * 0.42 * (1.0 - under * 0.6)); }
  if (uFill.w > 0.0) { c = uFill.rgb; a *= uFill.w; }
  gl_FragColor = vec4(mix(c, vec3(1.0, 0.97, 0.9), uFlash), a);
}`;

// The parts of a sprite that something solid hides, drawn as a faint silhouette
export function hiddenMaterial(uniforms, packed = false) {
  return new THREE.ShaderMaterial({
    defines: packed ? {PACKED_SPRITE: 1} : {},
    uniforms,
    vertexShader: SPRITE_VERT,
    fragmentShader: /* glsl */`
      ${SPRITE_SAMPLE}
      uniform float uVeil;
      varying vec2 vUv;
      void main() {
        float a = spriteTex(vUv).a;
        if (a < 0.4) discard;
        gl_FragColor = mix(vec4(0.85, 0.78, 0.64, 0.16), vec4(0.18, 0.3, 0.5, 0.05), uVeil);
      }`,
    transparent: true, depthTest: true, depthWrite: false,
    depthFunc: THREE.GreaterDepth,
  });
}

// A thin glowing edge round a sprite's silhouette (2026-11-25: the dog handler's loosed dogs, easy to spot): every
// screen pixel just outside the picture (1 px, fwidth) takes the colour, a little see-through; shares the frame uniforms.
// spread widens it (the capturable hall's soft gold edge uses about 2.5)
export function outlineMaterial(uniforms, color, packed = false, alpha = 0.6, spread = 1) {
  return new THREE.ShaderMaterial({
    defines: packed ? {PACKED_SPRITE: 1} : {},
    uniforms: { ...uniforms, uEdge: { value: new THREE.Color(color) }, uEdgeAlpha: { value: alpha }, uSpread: { value: spread } },
    vertexShader: SPRITE_VERT,
    fragmentShader: /* glsl */`
      ${SPRITE_SAMPLE}
      uniform vec3 uEdge; uniform float uEdgeAlpha, uOpacity, uSpread;
      varying vec2 vUv;
      void main() {
        if (spriteTex(vUv).a >= 0.4) discard;
        vec2 px = fwidth(vUv);
        float m1 = 0.0, m2 = 0.0;
        for (int i = 0; i < 8; i++) {
          vec2 d = vec2(cos(float(i) * 0.7853982), sin(float(i) * 0.7853982)) * px * uSpread;
          m1 = max(m1, spriteTex(vUv + d * 1.2).a);
          m2 = max(m2, spriteTex(vUv + d * 2.6).a);
        }
        float k = m1 >= 0.4 ? 1.0 : m2 >= 0.4 ? 0.35 : 0.0;   // a 1 px edge and a fainter halo just outside it
        if (k <= 0.0) discard;
        gl_FragColor = vec4(uEdge, k * uEdgeAlpha * uOpacity);
      }`,
    transparent: true, depthTest: true, depthWrite: false,
  });
}

// Faint weapon glow over a character: the exporter's _glow sheet (weapon alone, white halo)
// tinted per weapon type and added on top; shares the sprite's frame, depth and opacity uniforms
// shimmerColor: hero weapons only (2026-10-28): a band of light that sweeps up the blade (uShimmer = band position, < -0.5 off)
export function weaponGlowMaterial(spriteUniforms, map, color, strength, { void: isVoid = false, dark = false, coreColor = color, coreStrength = 0, shimmerColor = [1, 1, 1], packed = false } = {}) {
  return new THREE.ShaderMaterial({
    defines: packed ? {PACKED_SPRITE: 1} : {},
    uniforms: {
      uMap: { value: map },
      uFrame: spriteUniforms.uFrame,
      uSampleBounds: spriteUniforms.uSampleBounds,
      uDepthAt: spriteUniforms.uDepthAt,
      uOpacity: spriteUniforms.uOpacity,
      uColor: { value: new THREE.Color(...color) },
      uStrength: { value: strength },
      uCoreColor: { value: new THREE.Color(...coreColor) },
      uCoreStrength: { value: coreStrength },
      uVoid: { value: isVoid ? 1 : 0 },
      uDark: { value: dark ? 1 : 0 },
      uShimmer: { value: -1 },
      uShimmerColor: { value: new THREE.Color(...shimmerColor) },
    },
    vertexShader: SPRITE_VERT,
    fragmentShader: /* glsl */`
      ${SPRITE_SAMPLE}
      uniform float uOpacity;
      uniform vec3 uColor;
      uniform float uStrength;
      uniform vec3 uCoreColor;
      uniform float uCoreStrength;
      uniform float uVoid;
      uniform float uDark;
      uniform float uShimmer;
      uniform vec3 uShimmerColor;
      uniform vec4 uFrame;
      varying vec2 vUv;
      void main() {
        float mask = spriteTex(vUv).a;
        if (uVoid > 0.0) {
          float fade = uStrength * uOpacity;
          if (uDark > 0.0) {
            gl_FragColor = vec4(0.02, 0.027, 0.043, min(1.0, mask * 0.784 * fade));
          } else {
            float edge = pow(max(0.0, mask - 0.78) / 0.22, 4.0);
            gl_FragColor = vec4(uColor * edge * fade, 1.0);
          }
          return;
        }
        float g = mask * uStrength * uOpacity;
        float shine = 0.0;
        if (uShimmer > -0.5) {
          vec2 local = (vUv - uFrame.xy) / uFrame.zw;
          float s = local.y + 0.3 * local.x;   // bottom to top, slightly diagonal: hilt to tip on most poses
          float k = (s - uShimmer) / 0.07;
          shine = exp(-k * k) * pow(mask, 1.5) * uOpacity;
        }
        if (g < 0.01 && shine < 0.01) discard;
        float core = pow(mask, 3.0) * uCoreStrength * uStrength * uOpacity;
        gl_FragColor = vec4(uColor * g + uCoreColor * core + uShimmerColor * shine * 1.6, 1.0);
      }`,
    transparent: true, depthTest: true, depthWrite: false,
    blending: dark ? THREE.NormalBlending : THREE.AdditiveBlending,
  });
}

// Narrow pale-hot channels surrounded by crimson emission. Ribbon UVs run
// across each branch, so the core stays thin instead of becoming a red outline.
export function weaponLightningMaterial(spriteUniforms) {
  return new THREE.ShaderMaterial({
    uniforms:{uFrame:spriteUniforms.uFrame,uDepthAt:spriteUniforms.uDepthAt,uOpacity:spriteUniforms.uOpacity,uPower:{value:0}},
    vertexShader:SPRITE_VERT,
    fragmentShader:/* glsl */`
      uniform vec4 uFrame;
      uniform float uOpacity;
      uniform float uPower;
      varying vec2 vUv;
      void main(){
        float side=2.0*(vUv.x-uFrame.x)/uFrame.z-1.0;
        float halo=exp(-side*side*4.5);
        float core=exp(-side*side*100.0);
        vec3 color=vec3(1.0,0.006,0.045)*halo*0.75+vec3(1.0,0.68,0.65)*core*1.9;
        gl_FragColor=vec4(color*uPower*uOpacity,1.0);
      }`,
    transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
}

// Shadow blade ribbons: a dark translucent centre with a soft glowing violet edge and a slow pulse
// (2026-11-21: he likes the dark look, but the old hard violet outline read as a flat texture).
// Premultiplied blend: the centre darkens what is behind it, the rim adds light. Scaled by the
// character's opacity, so it never shows more than the body does.
export function weaponShadowMaterial(spriteUniforms) {
  return new THREE.ShaderMaterial({
    uniforms:{uFrame:spriteUniforms.uFrame,uDepthAt:spriteUniforms.uDepthAt,uOpacity:spriteUniforms.uOpacity,uTime:{value:0}},
    vertexShader:SPRITE_VERT,
    fragmentShader:/* glsl */`
      uniform vec4 uFrame;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main(){
        float side=abs(2.0*(vUv.x-uFrame.x)/uFrame.z-1.0);
        float fade=(vUv.y-uFrame.y)/uFrame.w;
        float grain=sin(vWorld.x*48.0+vWorld.y*36.0-uTime*3.0)*0.07
          +sin(vWorld.x*93.0-vWorld.y*65.0+uTime*5.0)*0.03;
        float edge=max(0.0,side+grain);
        float k=fade*uOpacity*(1.0-smoothstep(0.75,1.0,edge));
        float dark=exp(-edge*edge*5.0)*0.8*k;
        float pulse=0.8+0.2*sin(uTime*2.3+vWorld.x*2.0+vWorld.z*1.5);
        float rim=exp(-pow((edge-0.55)/0.22,2.0));
        vec3 glow=vec3(0.45,0.14,0.85)*rim*1.1*pulse*k;
        gl_FragColor=vec4(vec3(0.01,0.004,0.02)*dark+glow,dark);
      }`,
    transparent:true,depthTest:true,depthWrite:false,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
  });
}

// Hero running trails (render/run_trail.js): soft-edged additive streaks in one colour, sharing the
// character's opacity and depth like the shadow blade.
export function runTrailMaterial(spriteUniforms, color, electric=false) {
  return new THREE.ShaderMaterial({
    uniforms:{uFrame:spriteUniforms.uFrame,uDepthAt:spriteUniforms.uDepthAt,uOpacity:spriteUniforms.uOpacity,uColor:{value:new THREE.Color(...color)},uElectric:{value:electric?1:0}},
    vertexShader:SPRITE_VERT,
    fragmentShader:/* glsl */`
      uniform vec4 uFrame;
      uniform float uOpacity;
      uniform vec3 uColor;
      uniform float uElectric;
      varying vec2 vUv;
      void main(){
        float side=abs(2.0*(vUv.x-uFrame.x)/uFrame.z-1.0);
        float fade=(vUv.y-uFrame.y)/uFrame.w;
        float a=(1.0-smoothstep(0.35,1.0,side))*fade*uOpacity;
        vec3 color=mix(uColor,vec3(1.0,.7,.65),uElectric*.75*exp(-side*side*70.0));
        gl_FragColor=vec4(color*a,1.0);
      }`,
    transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
}

export function spriteMaterial(map, extra = {}, packed = false) {
  return new THREE.ShaderMaterial({
    defines: packed ? {PACKED_SPRITE: 1} : {},
    uniforms: {
      ...shared,
      uMap: { value: map },
      uFrame: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSampleBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      uOpacity: { value: 1 },
      uVeil: { value: 0 },
      uCut: { value: 0 },
      uCutCenter: { value: new THREE.Vector3() },
      uCutRadius: { value: 3.4 },
      uSelfLight: { value: new THREE.Color(0, 0, 0) },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uGrey: { value: 0 },
      uFlash: { value: 0 },
      uIndoor: { value: 0 },
      uClip: { value: new THREE.Vector4(0, 0, 0, 0) },
      uClipSlope: { value: 0 },
      uDepthAt: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFogAt: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSea: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSeaSlope: { value: 0 },
      uFill: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSail: { value: new THREE.Vector4(1, 1, 1, 0) },
      uSailKey: { value: new THREE.Vector4(0.6, 0.68, 0.3, 0.42) },
      uWipe: { value: new THREE.Vector4(0, 0, 0, 0) },
      uWipeAxis: { value: new THREE.Vector3(1, 0, 0) },
      uSweep: { value: new THREE.Vector4(0, 0, 0, 0) },
      ...extra,
    },
    vertexShader: SPRITE_VERT,
    fragmentShader: SPRITE_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}

// ---------- ground: several tiled textures blended by a painted weight map ----------
const GROUND_VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GROUND_FRAG = /* glsl */`
${LIGHTING}
uniform sampler2D uSplatA;   // r paving, g gravel, b planks, a grass
uniform sampler2D uSplatB;   // r sand, g mud, b water, a dry grass
uniform sampler2D tDirt, tPaving, tGravel, tPlanks, tGrass, tSand, tMud, tWater, tDryGrass;
uniform vec4 uBounds;        // minX, minZ, sizeX, sizeZ of the weight map
uniform vec2 uTile;          // world size of one texture tile
varying vec3 vWorld;

vec3 tex(sampler2D t, vec2 uv) { return texture2D(t, uv).rgb; }

void main() {
  vec2 p = vWorld.xz;
  vec2 uv = p / uTile;
  vec3 dirt = tex(tDirt, uv);
  // roughen the borders between ground types with the dirt texture
  vec2 jitter = (dirt.rg - 0.35) * 0.012;
  vec2 suv = (p - uBounds.xy) / uBounds.zw + jitter;
  vec4 A = texture2D(uSplatA, suv);
  vec4 B = texture2D(uSplatB, suv);

  // water: two drifting layers, dark and a little glossy
  vec2 w1 = uv * 0.6 + vec2(uTime * 0.012, uTime * 0.02);
  vec2 w2 = uv * 0.9 - vec2(uTime * 0.017, -uTime * 0.008);
  vec3 water = (tex(tWater, w1) + tex(tWater, w2)) * 0.5;
  water = mix(water, vec3(0.04, 0.07, 0.09), 0.35);

  // weights add up to at most 1; whatever is left over is dirt
  float rest = max(0.0, 1.0 - dot(A, vec4(1.0)) - dot(B, vec4(1.0)));
  vec3 col = dirt * rest
    + tex(tPaving, uv * 1.5) * A.r + tex(tGravel, uv * 1.2) * A.g
    + tex(tPlanks, vec2(uv.y, uv.x) * vec2(1.0, 0.8)) * A.b + tex(tGrass, uv) * A.a
    + tex(tSand, uv) * B.r + tex(tMud, uv * 0.9) * B.g + water * B.b + tex(tDryGrass, uv * 1.1) * B.a;

  vec3 g = grade(col, vWorld, false, vec3(0.0));
  // lantern light shimmers on the water at night
  float ripple = 0.6 + 0.4 * sin(p.x * 3.1 + uTime * 1.7) * sin(p.y * 2.3 - uTime * 1.3);
  g += B.b * (1.0 - A.b) * uNight * lanternLight(vWorld, false) * 0.35 * ripple;
  gl_FragColor = vec4(fogged(g, p), 1.0);
}`;

export function groundMaterial(textures, splatA, splatB, bounds, tile) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uSplatA: { value: splatA }, uSplatB: { value: splatB },
      uBounds: { value: new THREE.Vector4(...bounds) },
      uTile: { value: new THREE.Vector2(...tile) },
      ...Object.fromEntries(Object.entries(textures).map(([k, t]) => [k, { value: t }])),
    },
    vertexShader: GROUND_VERT,
    fragmentShader: GROUND_FRAG,
    depthWrite: false,
  });
}

// ---------- castle terraces (Z4h): raised ground drawn as real 3D (render/world_ground.js, src/castle_height.js) ----------
// Opaque and writing depth, so what is depth tested in a castle (units, buildings, decals) hides behind a cliff.
// fade: the piece carries a per-corner alpha attribute (the castle footing's soft outer edge, castle_height.js) and is
// drawn see-through, without writing depth
export function terraceMaterial(map, tint = '#ffffff', { fade = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: fade, depthWrite: !fade, defines: fade ? { FADE: 1 } : {},
    uniforms: { ...shared, uMap: { value: map }, uTint: { value: new THREE.Color(tint).convertLinearToSRGB() } },   // the painted (sRGB) tint as written, like every colour here
    vertexShader: /* glsl */`
attribute float shade;
varying vec2 vUv;
varying vec3 vWorld;
varying float vShade;
#ifdef FADE
attribute float alpha;
varying float vAlpha;
#endif
void main() {
  vUv = uv; vShade = shade;
#ifdef FADE
  vAlpha = alpha;
#endif
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */`
${LIGHTING}
uniform sampler2D uMap;
uniform vec3 uTint;
varying vec2 vUv;
varying vec3 vWorld;
varying float vShade;
#ifdef FADE
varying float vAlpha;
#endif
float terraceHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float terraceNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(terraceHash(i), terraceHash(i + vec2(1.0, 0.0)), f.x), mix(terraceHash(i + vec2(0.0, 1.0)), terraceHash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec3 col = texture2D(uMap, vUv).rgb * uTint * vShade;
  // slow light and dark patches over the paving, so the repeating texture does not read as a grid from far off
  vec2 q = vWorld.xz + vWorld.y * 0.37;
  col *= 0.86 + 0.28 * (0.65 * terraceNoise(q / 19.0) + 0.35 * terraceNoise(q / 6.5));
  float a = 1.0;
#ifdef FADE
  a = smoothstep(0.0, 1.0, vAlpha) * (0.75 + 0.25 * terraceNoise(vWorld.xz * 0.9));   // a soft, broken edge
#endif
  gl_FragColor = vec4(fogged(grade(col, vWorld, false, vec3(0.0)), vWorld.xz), a);
}`,
    side: THREE.DoubleSide,
  });
}

// ---------- island ground (frontier W3.10): a material mosaic instead of fixed channels ----------
// Up to 16 materials per chunk (each spot mixes at most 4) live in one texture array. Per pixel: the chunk's weight maps say how much of each;
// every material is sampled with random tiling (each 10-unit cell gets its own offset and 90-degree turn,
// neighbouring cells blend smoothly), and the materials are not cross-faded but compared by height: score =
// weight + brightness * gain, and only those within `band` of the best show. Slow noise drifts brightness and warmth.
const ISLAND_FRAG = /* glsl */`
${LIGHTING}
precision highp sampler2DArray;
uniform sampler2DArray tMats;
uniform sampler2D uSplatA, uSplatB, uSplatC, uSplatD, uSplatE, uSplatF, uOver, tWater;   // 24 weight slots (W3.11 P4)
uniform sampler2D uDepth;   // sea look step 2: water distance from its bank, 0..1 of uWaterDepth.x units
uniform vec4 uWaterDepth;   // max units, shallows end, deep starts, shore foam strength
uniform vec3 uWaterShallow, uWaterFoam;
uniform vec4 uWaterGlow;   // sea look step 3: lamp streak strength, length scale
uniform vec3 uWetCoastColor, uDryCoastColor, uSnowCoastColor;
${WATER_SAMPLE_GLSL}
${WATER_SURFACE_GLSL}
uniform vec4 uBounds;
uniform float uLayer[24];
uniform float uTileSize[24];
uniform vec4 uMosaic;   // height gain, band, random-tiling cell size, 0
uniform vec4 uMacro;    // scale, brightness drift, warmth drift, 0
varying vec3 vWorld;

uint ihash(uvec2 v) {
  v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u;
  v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  return v.x;
}
float rnd(vec2 c, uint s) { return float(ihash(uvec2(ivec2(c)) + uvec2(s, s * 7u)) & 65535u) / 65535.0; }
float vnz(vec2 p, uint s) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rnd(i, s), rnd(i + vec2(1, 0), s), f.x), mix(rnd(i + vec2(0, 1), s), rnd(i + vec2(1, 1), s), f.x), f.y);
}
vec2 turn(vec2 v, float k) {
  if (k < 0.5) return v;
  if (k < 1.5) return vec2(-v.y, v.x);
  if (k < 2.5) return -v;
  return vec2(v.y, -v.x);
}
// Sea look step 3: each lamp near the water drops a broken, wobbling warm streak down the screen, where its
// mirror image (below the water line) shows from this fixed camera. Additive and soft, so the water stays visible.
vec3 lanternStreaks(vec3 P, vec3 n) {
  vec2 down = normalize(VIEW_DIR.xz), across = normalize(CAM_RIGHT.xz);
  vec3 lit = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec4 L = uLightPos[i];
    vec2 q = L.xz + VIEW_DIR.xz * (L.y / VIEW_DIR.y);   // the lamp's mirror image, seen on the water
    vec2 d = P.xz - q;
    float len = clamp(L.w * 0.35, 1.5, 6.0) * uWaterGlow.y;
    float s = dot(d, down), t = dot(d, across);
    if (abs(t) > 2.0 || s < -len || s > len * 1.6) continue;
    t += sin(s * 3.1 + uTime * 2.1 + L.x) * 0.12 + n.x * 0.9;
    float w = 0.22 + 0.12 * clamp((s + len) / (2.0 * len), 0.0, 1.0);
    float sd = max(0.0, s) / len, su = min(0.0, s) / (len * 0.45);
    float body = exp(-t * t / (w * w)) * exp(-sd * sd - su * su);
    float dash = smoothstep(0.15, 0.75, 0.5 + 0.5 * sin(s * 6.5 + n.z * 14.0 + uTime * 1.3 + L.z));
    lit += uLightCol[i].rgb * uLightCol[i].a * body * (0.35 + 0.65 * dash);
  }
  return lit;
}
// 2026-12-02 fps hunt: this shader was nine tenths of the graphics card's frame at 4K. The graphics card ran the
// material loop's texture reads for all 24 slots at every pixel, whatever the "if" around them said (96 reads a pixel).
// Now: the random tiling of a spot (its four cells' weight, turn and offset) is the same for every material, so it is
// worked out once per pixel; the ISLAND_MIX heaviest materials of the spot are picked first with plain arithmetic
// and only those are read, with no "if" around the reads. A spot mixes 4 materials nearly everywhere, never more
// than 8 in practice, so the picture is the same.
#define ISLAND_MIX 8
float gTileW[4], gTileK[4]; vec2 gTileOff[4], gDpx, gDpy;
void tiling(vec2 p) {
  gDpx = dFdx(p); gDpy = dFdy(p);   // taken from the smooth world position: the picked material changes from pixel to pixel
  vec2 q = p / uMosaic.z - 0.5, i0 = floor(q), f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  for (int c = 0; c < 4; c++) {
    vec2 o = vec2(float(c & 1), float(c >> 1)), ci = i0 + o;
    gTileW[c] = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);
    gTileK[c] = floor(rnd(ci, 3u) * 4.0);
    gTileOff[c] = vec2(rnd(ci, 1u), rnd(ci, 2u));
  }
}
vec3 stoch(float layer, float tile, vec2 p) {
  vec2 uv0 = p / tile, dx = gDpx / tile, dy = gDpy / tile;
  vec3 acc = vec3(0.0);
  for (int c = 0; c < 4; c++) {
    float k = gTileK[c];
    vec2 uv = turn(uv0, k) + gTileOff[c];
    acc += textureGrad(tMats, vec3(uv, layer), turn(dx, k), turn(dy, k)).rgb * gTileW[c];
  }
  return acc;
}

void main() {
  vec2 p = vWorld.xz, suv = (p - uBounds.xy) / uBounds.zw;
  vec4 over = texture2D(uOver, suv);
  vec4 A = texture2D(uSplatA, suv), B = texture2D(uSplatB, suv), C = texture2D(uSplatC, suv), D = texture2D(uSplatD, suv), E = texture2D(uSplatE, suv), F = texture2D(uSplatF, suv);
  tiling(p);
  // the ISLAND_MIX heaviest slots, heaviest first. Each slot's weight gets a tiny share of its own number so no two
  // are ever equal; the largest is found with vector maxima, its number read back with dot products, then it is struck out.
  const vec4 I0 = vec4(0.0, 1.0, 2.0, 3.0), I1 = I0 + 4.0, I2 = I0 + 8.0, I3 = I0 + 12.0, I4 = I0 + 16.0, I5 = I0 + 20.0;
  const float TIE = 0.00002;
  vec4 a0 = A + I0 * TIE, a1 = B + I1 * TIE, a2 = C + I2 * TIE, a3 = D + I3 * TIE, a4 = E + I4 * TIE, a5 = F + I5 * TIE;
  vec3 col[ISLAND_MIX]; float sc[ISLAND_MIX], lay[ISLAND_MIX]; float best = -1.0;
  for (int j = 0; j < ISLAND_MIX; j++) {
    vec4 m4 = max(max(max(a0, a1), max(a2, a3)), max(a4, a5));
    float m = max(max(m4.x, m4.y), max(m4.z, m4.w));
    vec4 s0 = step(m, a0), s1 = step(m, a1), s2 = step(m, a2), s3 = step(m, a3), s4 = step(m, a4), s5 = step(m, a5);
    float n = dot(s0, I0) + dot(s1, I1) + dot(s2, I2) + dot(s3, I3) + dot(s4, I4) + dot(s5, I5);
    int slot = min(int(n + 0.5), 23);
    float wt = m - n * TIE;
    a0 -= s0 * 4.0; a1 -= s1 * 4.0; a2 -= s2 * 4.0; a3 -= s3 * 4.0; a4 -= s4 * 4.0; a5 -= s5 * 4.0;
    lay[j] = uLayer[slot];
    vec3 c = stoch(lay[j], uTileSize[slot], p);
    bool on = wt > 0.03;
    col[j] = on ? c : vec3(0.0);
    sc[j] = on ? wt + dot(c, vec3(0.3, 0.5, 0.2)) * uMosaic.x : -1.0;
    best = max(best, sc[j]);
  }
  vec3 ground = vec3(0.0), meanGround = vec3(0.0); float tot = 0.0;
  for (int j = 0; j < ISLAND_MIX; j++) if (sc[j] >= 0.0) {
    float a = clamp((sc[j] - (best - uMosaic.y)) / uMosaic.y, 0.0, 1.0);
    ground += col[j] * a; tot += a;
    if (over.g > 0.001) meanGround += textureLod(tMats, vec3(0.5, 0.5, lay[j]), 9.0).rgb * a;
  }
  ground /= max(tot, 0.0001);
  if (over.g > 0.001) {
    meanGround /= max(tot, 0.0001);
    vec3 coastTone = uWetCoastColor * max(0.0, 1.0 - over.b - over.a) + uDryCoastColor * over.b + uSnowCoastColor * over.a;
    vec3 detail = clamp(ground / max(meanGround, vec3(0.06)), vec3(0.45), vec3(1.8));
    ground = mix(ground, coastTone * detail, over.g);
  }
  float n1 = vnz(p / uMacro.x, 11u), n2 = vnz(p / (uMacro.x * 1.7), 12u);
  ground *= 1.0 + (n1 - 0.5) * 2.0 * uMacro.y;
  ground *= vec3(1.0 + (n2 - 0.5) * uMacro.z, 1.0, 1.0 - (n2 - 0.5) * uMacro.z);

  // water (lakes, rivers, sea): the drifting dark layers of the city ground; the shore is the weight map's 0.5 line
  float wm = smoothstep(0.455, 0.545, over.r);
  // Gradients are evaluated outside the water-only branch. Explicit texture
  // gradients avoid undefined mip selection at mask edges and fract tile wraps.
  vec2 baseUv = p / vec2(5.6, 3.6) * 0.6;
  vec2 worldDx = dFdx(p), worldDy = dFdy(p), waterPixel = fwidth(p);
  vec2 waterDx = worldDx / vec2(5.6, 3.6) * 0.6, waterDy = worldDy / vec2(5.6, 3.6) * 0.6;
  vec3 water = vec3(0.0), waterNormal = vec3(0.0, 1.0, 0.0);
  if (wm > 0.001) {
    if (uWaterMotion.x > 0.5) {
      waterNormal = waterSurfaceNormal(p, waterPixel, worldDx, worldDy);
      vec2 uv = baseUv + uWaterMotion.yz * uTime + waterNormal.xz * uWaterMotion.w;
      vec3 painted = continuousWater(uv, waterDx * 4.0, waterDy * 4.0);
      // Color art supplies restrained variation, not repeated white foam curls.
      vec3 base = uWaterDeep * mix(vec3(1.0), vec3(0.6) + painted * 2.0, uWaterOptics.x);
      if (uWaterPaint.x > 0.0) {
        // Painted sea (sea look step 1, Look A): slow swell bands + baked directional chop + broad patches,
        // posterized into ink troughs, mid water and lit faces; rare soft flecks ride the lit crests.
        float sw = sin(dot(p, uWaterPaint2.xy) * 6.2832 / uWaterPaint.y + (vnz(p / 9.0, 31u) + vnz(p / 23.0, 32u) - 1.0) * 3.0 - uTime * uWaterPaint.z);
        float chop = (gWaterH * 2.0 - 1.0) * 3.0;
        float v = 0.75 * sw + 0.45 * chop + 0.85 * (vnz(p / 26.0, 33u) - 0.5);
        float aa = fwidth(v) * 0.5;
        vec3 pc = mix(uWaterDeep * uWaterPaint2.w, uWaterDeep, smoothstep(-0.6 - aa, -0.1 + aa, v));
        pc = mix(pc, uWaterLit, smoothstep(0.5 - aa, 1.0 + aa, v) * 0.6);
        pc *= 1.0 + uWaterPaint2.z * sw * 0.5;
        float fleck = smoothstep(1.9, 2.8, chop) * smoothstep(0.5, 1.3, sw) * smoothstep(0.3, 0.8, vnz(p * 2.5, 34u));
        pc = mix(pc, uWaterLit * 2.6, fleck * uWaterPaint.w);
        base = mix(base, pc, uWaterPaint.x);
      }
      // shallow water near banks (from the coast-transition map, 0 deep .. 1 at the bank): clearer and greener, with faint caustics
      float shallow = clamp(over.g * 1.45, 0.0, 1.0); shallow *= shallow;
      base = mix(base, mix(vec3(0.16, 0.40, 0.42), vec3(0.09, 0.16, 0.16), clamp(uWaterPaint.x, 0.0, 1.0)), shallow * 0.55);
      // Sea look step 2: shallows near the bank are lighter and greener, open water sinks to ink, a darker wet band
      // sits just off the foam. dU: units from the bank (baked per chunk); nd: the sharper near-bank distance from the water mask.
      float dU = texture2D(uDepth, suv).r * uWaterDepth.x, nd = (over.r - 0.5) * 8.0;
      // The mask distance nd is exact at the bank but flattens toward its 4 unit limit (2.5 unit map pixels), and the baked
      // dU is only right away from the bank, so the two are blended over 1.5 to 3.5 units. A hard switch left a step in
      // the distance there, which cut the foam and the shallows off along a line (2026-11-23 23:33Z).
      // Where the mask dips with no bank near (water against a cliff: dU stays large), the baked distance wins outright.
      float dB = mix(nd, max(dU, nd), smoothstep(1.5, 3.5, max(nd, dU - 0.7))), dW = dB;
      if (uWaterDepth.w > 0.0) {
        base = mix(base, base * 0.55 + uWaterShallow * 0.75, (1.0 - smoothstep(1.0, uWaterDepth.y, dB)) * 0.7);
        base *= 1.0 - 0.3 * smoothstep(uWaterDepth.y, uWaterDepth.z, dB);
        // 23:07Z: never a straight edge. The bank distance the wet band and the foam read is wobbled at three scales,
        // so neither runs parallel to a straight stretch of coast (dB itself stays true for the shallows).
        dW = dB + (vnz(p / 7.0, 47u) - 0.5) * 2.2 + (vnz(p / 2.3, 48u) - 0.5) * 1.1 + (vnz(p / 0.9, 49u) - 0.5) * 0.45;
        float wb = (dW - 2.2) / 1.2; base *= 1.0 - 0.2 * exp(-wb * wb);
      }
      water = waterSurfaceLight(base, waterNormal);
      if (uWaterDepth.w > 0.0) {
        // soft broken lapping foam: a line at the bank that breathes in and out, and a fainter one a little way out; never opaque
        // 2026-11-23: not uniform. Width swings from a thin rim to a wide wash along the coast (two noise scales),
        // and whole stretches of shore have no foam at all (slow presence noise); the outer line comes and goes on its own.
        // 23:06Z: it goes with the waves. Each wave rolling in along the wind (half the swell length) pushes the foam
        // out and lets it slide back, travelling along the coast; the foam breaks up on the same drifting chop as the water.
        float along = vnz(p / 3.0, 41u);
        float gaps = smoothstep(0.3, 0.75, 0.6 * gWaterH + 0.4 * vnz(p / 1.4 + uWaterPaint2.xy * uTime * 0.06, 42u));
        float wide = vnz(p / 16.0, 43u) * 0.65 + vnz(p / 6.0, 44u) * 0.35; wide *= wide;
        float here = smoothstep(0.38, 0.62, vnz(p / 24.0 + vec2(uTime * 0.004, 0.0), 45u));
        float surge = dot(p, uWaterPaint2.xy) * 6.2832 / (uWaterPaint.y * 0.55) + (vnz(p / 9.0, 31u) - 0.5) * 2.5 - uTime * 0.8;
        float lap = 0.5 + 0.5 * sin(surge); lap = lap * lap * (3.0 - 2.0 * lap);
        float edgeF = (1.0 - smoothstep(0.0, 0.15 + (0.3 + 2.6 * wide) * (0.45 + 0.9 * lap), max(dW, dB * 0.35))) * (0.3 + 0.7 * gaps) * here * (0.75 + 0.25 * lap);
        float rr = (dW - (1.4 + 3.6 * wide + 1.6 * (1.0 - lap))) / (0.3 + 0.4 * wide);   // the outer line is left behind as the wash slides back
        float ring = exp(-rr * rr) * gaps * 0.55 * smoothstep(0.45, 0.7, vnz(p / 13.0, 46u));
        water = mix(water, uWaterFoam, clamp((edgeF * 0.75 + ring) * uWaterDepth.w, 0.0, 0.6));
      }
      // 2026-12-01 ("kelpy things that all follow the same pattern"): the shallows' light was a sine lattice, the same
      // squiggle every few units. Now soft light drifting over the bed: three noise layers at unrelated scales and
      // angles, stretched along the flow and multiplied, so it thins into broken strands and fades with no edges or repeats.
      float caus = 0.0;
      if (shallow > 0.01) {
        vec2 cq = p * 1.3 + waterNormal.xz * 2.4, fl = vec2(uTime * 0.10, uTime * 0.04);
        float dA = vnz(vec2(cq.x * 0.6, cq.y * 1.4) + fl, 52u);
        float dB = vnz(mat2(0.8, 0.6, -0.6, 0.8) * cq * 1.9 - fl * 0.7, 53u);
        float dC = vnz(mat2(0.6, -0.8, 0.8, 0.6) * cq * 3.1 + fl * 1.3, 59u);
        float dap = smoothstep(0.18, 0.75, dA * dB * (0.6 + 0.8 * dC) * 2.0);
        caus = dap * dap * (0.35 + 0.65 * smoothstep(0.2, 0.8, vnz(p / 11.0 + vec2(uTime * 0.01, 0.0), 56u))) * 0.4;
      }
      water += vec3(0.45, 0.75, 0.78) * caus * shallow * 0.16;
    } else {
      // Comparison fallback: the accepted seam-safe P3 color-flow appearance.
      vec2 warp = (vec2(vnz(p / 23.0, 21u), vnz(p / 23.0, 22u)) - 0.5) * 0.84;
      water = mix(continuousWater(baseUv + warp + vec2(uTime * 0.012, uTime * 0.02), waterDx, waterDy), vec3(0.04, 0.07, 0.09), 0.35);
    }
  }
  vec3 col0 = mix(ground, water, wm);

  vec3 g = grade(col0, vWorld, false, vec3(0.0));
  if (wm > 0.001 && uWaterMotion.x > 0.5) {
    vec4 reflection = waterSceneReflection(vWorld, waterNormal);
    g = mix(g, reflection.rgb, reflection.a * wm);
  }
  float ripple = clamp(0.5 + abs(dot(waterNormal.xz, vec2(0.7, 0.3))) * 2.0, 0.5, 1.0);
  if (wm > 0.0 && uNight > 0.0) g += wm * uNight * lanternLight(vWorld, false) * 0.35 * ripple * (1.0 - 0.6 * step(0.001, uWaterGlow.x));   // only water at night: no lamp loop for land or by day
  if (uWaterGlow.x > 0.0 && wm > 0.001 && uNight > 0.01) g += wm * uNight * min(lanternStreaks(vWorld, waterNormal) * uWaterGlow.x, vec3(0.6));
  gl_FragColor = vec4(fogged(g, p), 1.0);
}`;

// no depth map (older callers): every water pixel counts as far from its bank
const BLANK_DEPTH = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
export function islandGroundMaterial({ mats, water, splats, over, depth, bounds, layers, tiles, mosaic, coastTransition, waterSurface, waterEffects }) {
  const surface = waterSurfaceUniforms(waterSurface);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      tMats: { value: mats }, tWater: { value: water },
      uWaterWindow: { value: new THREE.Vector4(...WATER_WINDOW) },
      ...(waterEffects || {
        uWaterNormal0: { value: water }, uWaterNormal1: { value: water }, uWaterReflection: { value: water },
        uWaterNormalCfg: { value: new THREE.Vector4(8, 0, 0.045, 0.18) },
        uWaterReflectionMatrix: { value: new THREE.Matrix4() }, uWaterReflectionCfg: { value: new THREE.Vector4(0, 0, 0, 0) },
      }),
      uWaterWaves: { value: surface.waves.map(w => new THREE.Vector4(...w)) },
      uWaterMotion: { value: new THREE.Vector4(...surface.motion) },
      uWaterOptics: { value: new THREE.Vector4(...surface.optics) },
      uWaterDeep: { value: new THREE.Vector3(...surface.deep) },
      uWaterSky: { value: new THREE.Vector3(...surface.sky) },
      uWaterLight: { value: new THREE.Vector3(...surface.light) },
      uWaterLit: { value: new THREE.Vector3(...surface.lit) },
      uDepth: { value: depth || BLANK_DEPTH },
      uWaterDepth: { value: new THREE.Vector4(...surface.depth) },
      uWaterShallow: { value: new THREE.Vector3(...surface.shallow) },
      uWaterFoam: { value: new THREE.Vector3(...surface.foam) },
      uWaterGlow: { value: new THREE.Vector4(...surface.glow) },
      uWaterPaint: { value: new THREE.Vector4(...surface.paint) },
      uWaterPaint2: { value: new THREE.Vector4(...surface.paint2) },
      uWetCoastColor: { value: new THREE.Vector3(...(coastTransition?.wetColor || [0.38, 0.39, 0.30])) },
      uDryCoastColor: { value: new THREE.Vector3(...(coastTransition?.dryColor || [0.56, 0.49, 0.37])) },
      uSnowCoastColor: { value: new THREE.Vector3(...(coastTransition?.snowColor || [0.68, 0.70, 0.69])) },
      uSplatA: { value: splats[0] }, uSplatB: { value: splats[1] }, uSplatC: { value: splats[2] }, uSplatD: { value: splats[3] }, uSplatE: { value: splats[4] }, uSplatF: { value: splats[5] }, uOver: { value: over },
      uBounds: { value: new THREE.Vector4(...bounds) },
      uLayer: { value: layers }, uTileSize: { value: tiles },
      uMosaic: { value: new THREE.Vector4(mosaic.gain, mosaic.band, mosaic.cell, 0) },
      uMacro: { value: new THREE.Vector4(mosaic.macroScale, mosaic.macroBright, mosaic.macroWarm, 0) },
    },
    vertexShader: GROUND_VERT,
    fragmentShader: ISLAND_FRAG,
    depthWrite: false,
  });
}

// Flat coastline material. Along-shore UVs follow arc length; cross-shore UVs
// are signed world distance, positive inland. Blend two repeat phases in
// premultiplied colour so unverified source tile ends cannot leave a hard seam.
export function coastlineMaterial({ textures, available, rows, bounds, cfg }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uCoastWet: textures.wet, uCoastDry: textures.dry, uCoastSnow: textures.snow,
      uAvailable: { value: available },
      uWetRows: { value: new THREE.Vector3(...rows.wet) },
      uDryRows: { value: new THREE.Vector3(...rows.dry) },
      uSnowRows: { value: new THREE.Vector3(...rows.snow) },
      uCoastBounds: { value: new THREE.Vector4(...bounds) },
      uCoastWidth: { value: new THREE.Vector4(cfg.landWidth, cfg.waterWidth, cfg.landFade, cfg.waterFade) },
    },
    vertexShader: /* glsl */`
      attribute vec3 coastWeights;
      attribute float coastClear;
      attribute vec2 coastSize;
      varying vec2 vCoastUv;
      varying vec3 vCoastWeights;
      varying float vCoastClear;
      varying vec2 vCoastSize;
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vCoastUv = uv;
        vCoastWeights = coastWeights; vCoastClear = coastClear;
        vCoastSize = coastSize;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${LIGHTING}
      uniform sampler2D uCoastWet, uCoastDry, uCoastSnow;
      uniform vec3 uAvailable, uWetRows, uDryRows, uSnowRows;
      uniform vec4 uCoastBounds, uCoastWidth;
      varying vec2 vCoastUv;
      varying vec3 vCoastWeights;
      varying float vCoastClear;
      varying vec2 vCoastSize;
      varying vec3 vWorld;
      vec4 coastSample(sampler2D tex, vec3 rows) {
        float d = vCoastUv.y;
        float y = d >= 0.0 ? mix(rows.y, rows.x, clamp(d / vCoastSize.x, 0.0, 1.0))
                           : mix(rows.y, rows.z, clamp(-d / vCoastSize.y, 0.0, 1.0));
        vec4 a = texture2D(tex, vec2(vCoastUv.x, 1.0 - y));
        vec4 b = texture2D(tex, vec2(vCoastUv.x + 0.5, 1.0 - y));
        a.rgb *= a.a; b.rgb *= b.a;
        float k = sin(fract(vCoastUv.x) * 3.14159265);
        return mix(b, a, k * k);
      }
      void main() {
        vec2 p = vWorld.xz;
        // Each chunk owns its exact rectangle. Halo geometry has matching UVs
        // but is never blended twice across a streaming boundary.
        if (p.x < uCoastBounds.x || p.y < uCoastBounds.y ||
            p.x >= uCoastBounds.x + uCoastBounds.z || p.y >= uCoastBounds.y + uCoastBounds.w) discard;
        vec3 weights = max(vCoastWeights, vec3(0.0)) * uAvailable;
        vec4 ink = vec4(0.0);
        if (weights.x > 0.001) ink += coastSample(uCoastWet, uWetRows) * weights.x;
        if (weights.y > 0.001) ink += coastSample(uCoastDry, uDryRows) * weights.y;
        if (weights.z > 0.001) ink += coastSample(uCoastSnow, uSnowRows) * weights.z;
        float fade = (1.0 - smoothstep(vCoastSize.x * (1.0 - uCoastWidth.z / uCoastWidth.x), vCoastSize.x, vCoastUv.y)) *
                     smoothstep(-vCoastSize.y, -vCoastSize.y * (1.0 - uCoastWidth.w / uCoastWidth.y), vCoastUv.y);
        float alpha = ink.a * fade * vCoastClear;
        vec3 col = ink.rgb / max(ink.a, 0.0001);
        // soft lapping foam on the water side of the bank: a thin band that breathes in and out along the shore, no art
        float wd = -vCoastUv.y;
        if (wd > 0.0) {
          float lap = 0.5 + 0.5 * sin(uTime * 1.1 + vCoastUv.x * 37.0 + sin(vCoastUv.x * 91.0) * 1.3);
          // 23:07Z: never a straight edge: the rim's reach swings with world noise and its outer edge is ragged
          float rag = 0.5 + 0.3 * sin(p.x * 1.7 + sin(p.y * 1.3) * 2.0) * sin(p.y * 1.9 + sin(p.x * 1.1) * 2.0) + 0.2 * sin(p.x * 4.3 - p.y * 3.7);
          float reach = vCoastSize.y * (0.12 + 0.5 * lap * rag + 0.25 * (0.5 + 0.5 * sin(p.x * 0.41 + sin(p.y * 0.33) * 2.0)));
          float foam = (1.0 - smoothstep(reach * 0.1, reach, wd)) * (0.55 + 0.45 * sin(vCoastUv.x * 143.0 + uTime * 0.7));
          // sea look (2026-11-23): the bank rim also comes and goes along the coast instead of one even line
          foam *= smoothstep(0.35, 0.65, 0.5 + 0.25 * sin(p.x * 0.27 + sin(p.y * 0.19) * 2.0) + 0.25 * sin(p.y * 0.23 + sin(p.x * 0.17) * 2.0));
          foam = clamp(foam, 0.0, 1.0) * 0.55 * vCoastClear;
          col = mix(col, vec3(0.82, 0.88, 0.88), foam / max(foam + alpha, 0.0001));
          alpha = max(alpha, foam);
        }
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(fogged(grade(col, vWorld, false, vec3(0.0)), p), alpha);
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

// ---------- additive light glow and animated flames ----------
const QUAD_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function glowMaterial(color, seed, indoor = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uSeed: { value: seed }, uIndoor: { value: indoor ? 1 : 0 } },
    vertexShader: QUAD_VERT,
    fragmentShader: /* glsl */`
      uniform float uNight; uniform float uTime; uniform vec3 uColor; uniform float uSeed; uniform float uIndoor;
      ${FOG_QUAD}
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float flicker = 0.88 + 0.12 * sin(uTime * 7.0 + uSeed * 13.0) * sin(uTime * 3.1 + uSeed);
        float a = pow(max(0.0, 1.0 - d), 2.2) * max(uNight, uIndoor) * flicker;
        gl_FragColor = vec4(uColor * a * fogGlow(fogGround()), 1.0);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

export function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uSeed: { value: seed } },
    vertexShader: QUAD_VERT,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uSeed; uniform float uNight;
      ${FOG_QUAD}
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 uv = vUv;
        float t = uTime * 2.2 + uSeed * 7.0;
        float n = noise(vec2(uv.x * 5.0, uv.y * 4.0 - t * 1.6)) * 0.6 + noise(vec2(uv.x * 11.0, uv.y * 9.0 - t * 2.7)) * 0.4;
        // teardrop that narrows toward the top and sways
        float x = (uv.x - 0.5 - (uv.y * uv.y) * 0.12 * sin(t * 1.3)) / (0.36 * (1.0 - uv.y * 0.85) + 0.02);
        float body = (1.0 - x * x) * (1.0 - uv.y);
        float f = clamp(body * 1.6 + (n - 0.55) * 1.2 * uv.y - 0.15, 0.0, 1.0);
        vec3 col = mix(vec3(0.9, 0.22, 0.03), vec3(1.0, 0.78, 0.35), f * f);
        float a = smoothstep(0.0, 0.5, f) * (0.75 + 0.25 * uNight);
        gl_FragColor = vec4(col * a * fogGlow(fogGround()), 1.0);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// Stationary threshold marks share the action-circle vocabulary and existing fog.
const doorRingMaterial = (color, style=0, occupied=false) => new THREE.ShaderMaterial({
  uniforms: {uTime:shared.uTime,uFog:shared.uFog,uFogRect:shared.uFogRect,uFogOn:shared.uFogOn},
  vertexShader:QUAD_VERT,
  fragmentShader:/* glsl */`
    uniform float uTime; varying vec2 vUv;
    ${FOG_QUAD}
    ${RUNE_GLSL}
    void main(){
      vec2 p=(vUv-.5)*2.0/.9663;
      vec2 mark=runePattern(p,${style.toFixed(1)},-1.0);
      ${occupied ? 'mark.x=max(mark.x,runePattern(p*.95,6.0,-1.0).x*.65);' : ''}
      float alpha=mark.x*(.66+.06*sin(uTime*2.0));
      vec3 color=vec3(${color})*fogGlow(fogGround());
      gl_FragColor=vec4(color,alpha);
    }`,
  transparent:true,depthTest:false,depthWrite:false,blending:THREE.NormalBlending,
});
export const doorMaterial=doorRingMaterial('1.0,.83,.53');
export const windowDoorMaterial=doorRingMaterial('.71,.57,1.0',1);
export const crewDoorMaterial=doorRingMaterial('.42,.88,.88',0,true);
export const crewWindowDoorMaterial=doorRingMaterial('.42,.88,.88',1,true);

export const shadowMaterial = new THREE.ShaderMaterial({
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      float ring = smoothstep(0.1, 0.0, abs(d - 0.82)) * 0.45;   // faint marker so the hero reads on dark ground
      gl_FragColor = vec4(vec3(0.95, 0.72, 0.38) * ring, max(0.42 * smoothstep(0.9, 0.15, d), ring));
    }`,
  transparent: true, depthTest: true, depthWrite: false,   // hidden under 3D furniture; nothing else writes depth
});

// Vehicles: a soft rounded-box shadow, stretched to the vehicle's footprint and turned with it
// (art.json characterFraming shadow: [length, width]). No hero ring.
export const footShadowMaterial = new THREE.ShaderMaterial({
  vertexShader: QUAD_VERT,
  fragmentShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vec2 p = abs(vUv - 0.5) * 2.0;
      float d = pow(pow(p.x, 4.0) + pow(p.y, 4.0), 0.25);
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.38 * smoothstep(1.0, 0.45, d));
    }`,
  transparent: true, depthTest: true, depthWrite: false,
});

// ---------- 3D interiors: textured shapes lit by the same lamps ----------
const SOLID_VERT = /* glsl */`
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// Lamp light on a surface facing N, plus the cool indoor shadow light
const SOLID_LIGHT = /* glsl */`
vec3 roomLight(vec3 P, vec3 N) {
  vec3 lit = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= uLightCount) break;
    vec3 d = uLightPos[i].xyz - P;
    float dist = length(d);
    float a = clamp(1.0 - dist / uLightPos[i].w, 0.0, 1.0);
    float facing = 0.3 + 0.7 * max(dot(N, d / max(dist, 1e-3)), 0.0);
    lit += uLightCol[i].rgb * (a * a * uLightCol[i].a * facing);
  }
  // tops catch more light than sides; of the two sides you see, +x is a little lighter
  float face = 0.74 + 0.26 * N.y + 0.08 * N.x;
  return vec3(0.33, 0.35, 0.43) * face + lit * (0.85 + 0.15 * face);
}
vec3 roomGrade(vec3 base, vec3 P, vec3 N, float glow) {
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  return mix(vec3(lum), base, 0.65) * roomLight(P, N) + base * glow;
}`;

// opts: { map, tile: [w, h] world size of one repeat (or none: use the mesh's own uv),
//   tint, detail (0 = flat average colour, 1 = full texture), glow (paper and coals light themselves),
//   uvRect: [u0, v0, u1, v1] part of the texture to use, alphaTest, side }
export function solidMaterial(opts) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uMap: { value: opts.map },
      uTile: { value: new THREE.Vector2(...(opts.tile || [0, 0])) },
      uTint: { value: new THREE.Color(opts.tint || '#ffffff') },   // may go above 1 (see gain)
      uDetail: { value: opts.detail ?? 1 },
      uGlow: { value: opts.glow || 0 },
      uUvRect: { value: new THREE.Vector4(...(opts.uvRect || [0, 0, 1, 1])) },
      uAlphaTest: { value: opts.alphaTest || 0 },
      uShadeLow: { value: opts.shadeLow ?? 1 },
      uSwap: { value: opts.swap ? 1 : 0 },
      uOpacity: { value: opts.opacity ?? 1 },
    },
    vertexShader: SOLID_VERT,
    fragmentShader: /* glsl */`
      ${LIGHTING}
      ${SOLID_LIGHT}
      uniform sampler2D uMap; uniform vec2 uTile; uniform vec3 uTint; uniform float uDetail; uniform float uGlow;
      uniform vec4 uUvRect; uniform float uAlphaTest; uniform float uShadeLow; uniform float uSwap; uniform float uOpacity;
      varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv;
      void main() {
        vec3 N = normalize(vNormal);
        if (!gl_FrontFacing) N = -N;
        vec2 uv;
        if (uTile.x > 0.0) {
          // world-space texturing: every surface shows the texture at the same size
          vec3 a = abs(N);
          uv = a.y > 0.5 ? vWorld.xz : a.x > 0.5 ? vec2(vWorld.z, vWorld.y) : vWorld.xy;
          if (uSwap > 0.5) uv = uv.yx;   // grain along horizontal beams
          uv /= uTile;
        } else {
          uv = mix(uUvRect.xy, uUvRect.zw, vUv);
        }
        vec4 t = texture2D(uMap, uv);
        if (t.a < uAlphaTest) discard;
        vec3 avg = texture2D(uMap, uv, 12.0).rgb;
        vec3 base = mix(avg, t.rgb, uDetail) * uTint;
        // walls darken toward the floor (soft contact shadow)
        base *= mix(uShadeLow, 1.0, smoothstep(0.0, 0.7, vWorld.y));
        gl_FragColor = vec4(roomGrade(base, vWorld, N, uGlow), uOpacity);
      }`,
    side: opts.side ?? THREE.FrontSide,
    transparent: !!opts.transparent,
    depthWrite: !opts.transparent,
  });
}

// Room floor: tatami laid in a running bond (or boards), with soft shadows along the
// far walls and under furniture. shadows: up to 24 world rects [minX, minZ, maxX, maxZ, strength]
export function roomFloorMaterial(map, { origin, size, pattern = 'tatami', tint = '#ffffff', shadows = [] }) {
  const MAX = 24;
  const rects = Array.from({ length: MAX }, (_, i) => new THREE.Vector4(...(shadows[i] ? shadows[i].slice(0, 4) : [0, 0, 0, 0])));
  const strength = Array.from({ length: MAX }, (_, i) => shadows[i]?.[4] ?? 0);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uMap: { value: map }, uOrigin: { value: new THREE.Vector2(origin.x, origin.z) },
      uSize: { value: new THREE.Vector2(...size) }, uTint: { value: new THREE.Color(tint) },
      uShadow: { value: rects }, uShadowK: { value: strength },
    },
    vertexShader: SOLID_VERT,
    fragmentShader: /* glsl */`
      ${LIGHTING}
      ${SOLID_LIGHT}
      #define MAX_SHADOWS ${MAX}
      uniform sampler2D uMap; uniform vec2 uOrigin; uniform vec2 uSize; uniform vec3 uTint;
      uniform vec4 uShadow[MAX_SHADOWS]; uniform float uShadowK[MAX_SHADOWS];
      varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv;
      float hash(float n) { return fract(sin(n * 91.345) * 47453.12); }
      void main() {
        vec2 p = vWorld.xz - uOrigin;
        vec3 col;
        ${pattern === 'tatami' ? `
        // 2 x 1 cell mats in 2 x 2 blocks, turned a quarter in every other block
        vec2 b = floor(p / 2.0), q = p - b * 2.0;
        if (mod(b.x + b.y, 2.0) > 0.5) q = q.yx;
        vec2 m = vec2(q.x, fract(q.y));
        float id = dot(b, vec2(7.0, 13.0)) + floor(q.y);
        col = texture2D(uMap, vec2(m.x / 2.0, m.y)).rgb * (0.9 + 0.12 * hash(id));
        // a thin muted border (heri) along the long sides, a faint seam at the short ends
        float heri = 1.0 - smoothstep(0.025, 0.04, min(m.y, 1.0 - m.y));
        col = mix(col, col * vec3(0.62, 0.55, 0.46), heri);
        col *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.025, min(m.x, 2.0 - m.x)));` : `
        // boards 0.5 wide running along x, with staggered ends
        float row = floor(p.y * 2.0);
        float cx = p.x + hash(row) * 3.0;
        vec2 m = vec2(mod(cx, 3.0), fract(p.y * 2.0));
        col = texture2D(uMap, vec2(m.y * 0.25 + hash(row) * 0.7, m.x / 3.0)).rgb * (0.85 + 0.2 * hash(floor(cx / 3.0) + row * 7.0));
        col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.04, min(m.y, 1.0 - m.y)));
        col *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.03, min(m.x, 3.0 - m.x)));`}
        col *= uTint;
        // contact shadow along the two tall walls
        float wall = min(p.x, p.y);
        col *= mix(0.8, 1.0, smoothstep(0.0, 0.7, wall));
        // soft shadows under furniture
        for (int i = 0; i < MAX_SHADOWS; i++) {
          if (uShadowK[i] <= 0.0) continue;
          vec4 r = uShadow[i];
          vec2 d = max(max(r.xy - vWorld.xz, vWorld.xz - r.zw), 0.0);
          col *= 1.0 - uShadowK[i] * (1.0 - smoothstep(0.0, 0.35, length(d)));
        }
        gl_FragColor = vec4(roomGrade(col, vWorld, vec3(0.0, 1.0, 0.0), 0.0), 1.0);
      }`,
    depthWrite: false,
  });
}

// Built-in island roads (src/road_strips.js, 2026-11-21): a ribbon textured from the six-road strip atlas, the
// road type blended per vertex (wA = plains, hills, forest; wB = marsh, dry, snow), lit and fogged like the ground.
export function roadStripMaterial(map, tone) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uMap: { value: map }, uToneA: { value: new THREE.Vector3(...tone.slice(0, 3)) }, uToneB: { value: new THREE.Vector3(...tone.slice(3, 6)) } },
    vertexShader: /* glsl */`
      attribute vec3 wA, wB;
      attribute float fade;
      varying vec3 vWorld, vA, vB;
      varying vec2 vUv;
      varying float vFade;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz; vUv = uv; vA = wA; vB = wB; vFade = fade;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
${LIGHTING}
      uniform sampler2D uMap;
      uniform vec3 uToneA, uToneB;
      varying vec3 vWorld, vA, vB;
      varying vec2 vUv;
      varying float vFade;
      vec4 strip(float k) {   // premultiplied; u kept inside its column so neighbours never bleed in
        vec4 t = texture2D(uMap, vec2((k + 0.5 + (vUv.x - 0.5) * 0.98) / 6.0, vUv.y));
        return vec4(t.rgb * t.a, t.a);
      }
      void main() {
        float w[6] = float[6](vA.x, vA.y, vA.z, vB.x, vB.y, vB.z), tone[6] = float[6](uToneA.x, uToneA.y, uToneA.z, uToneB.x, uToneB.y, uToneB.z);
        vec4 acc = vec4(0.0); float tot = 0.0;
        for (int k = 0; k < 6; k++) if (w[k] > 0.02) { vec4 c = strip(float(k)); acc += vec4(c.rgb * tone[k], c.a) * w[k]; tot += w[k]; }
        acc /= max(tot, 0.0001);
        float a = acc.a * vFade;
        if (a < 0.004) discard;
        vec3 g = grade(acc.rgb / max(acc.a, 0.0001), vWorld, false, vec3(0.0));
        gl_FragColor = vec4(fogged(g, vWorld.xz), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
