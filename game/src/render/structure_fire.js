// Fires on torched war structures (war checkpoint 6). 2026-12-03 (the user): the fire stands at the building's base and is
// drawn from the painted flame pieces (render/building_fire.js), replacing the HQ-fire ground patch that sat at the
// footprint middle and so floated halfway up the front wall on screen. Reads state.frontier.structures (the snapshot
// lists the damaged or burning structures of the player's wars); drawing only.
// createStructureFire({ scene, lights, things }) -> { update(state, place), setRuins(list), updateSmoke(dt, place) }
//   things(): the drawn world-ground things (render/world_ground.js), to size the fire to the building as drawn
import { createBuildingFire, specOfThing, specOfFootprint } from './building_fire.js';
import { createParticles, SHAPE } from './vfx.js';
import * as THREE from 'three';
import { groundY } from '../castle_height.js';

export function createStructureFire({ scene, lights = null, things = () => [] }) {
  const fire = createBuildingFire({ scene, lights });
  const pools = new Map();
  // a warm light pool on the ground round each fire (added light, soft edge, 2026-11-13)
  let glowMap = null;
  const glowTex = () => { if (glowMap) return glowMap; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return glowMap = new THREE.CanvasTexture(cv); };
  function drop(key) { fire.drop(key); const p = pools.get(key); if (p) { scene.remove(p); p.geometry.dispose(); p.material.dispose(); pools.delete(key); } }
  // the drawn building at a structure: the biggest thing whose footprint middle lies within its radius
  function thingFor(s) {
    let best = null, size = 0;
    for (const t of things() || []) {
      if (!t?.mesh || t.decal) continue;
      const f = t.foot; if (!f) continue;
      const gx = (f.minX + f.maxX) / 2, gz = (f.minZ + f.maxZ) / 2;
      const w = Math.abs(t.mesh.scale.x);
      if ((gx - s.x) ** 2 + (gz - s.z) ** 2 < Math.max(2, (s.r || 4) * .6) ** 2 && w > size) { best = t; size = w; }
    }
    return best;
  }
  function update(state, place) {
    const list = place === 'world' ? (state.frontier?.structures || []).filter(s => s.fire) : [];
    const want = new Set(list.map(s => s.key));
    for (const key of fire.keys()) if (!want.has(key)) drop(key);
    for (const s of list) {
      if (fire.has(s.key)) continue;
      const r = Math.max(1.5, Math.min(9, s.r || 4)), t = thingFor(s);
      const spec = t ? specOfThing(t) : specOfFootprint(s.x, s.z, r * .8);
      if (!t) spec.a = Math.min(spec.a, r);   // a found building keeps its own footprint box
      fire.add(s.key, spec);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(spec.a * 2.4, 32), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xdb7a3d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(spec.x + (spec.ax ?? spec.a) * .5, 0.1 + groundY(spec.x, spec.z), spec.z + (spec.az ?? spec.a) * .5); pool.renderOrder = 99804; scene.add(pool); pools.set(s.key, pool);
    }
  }
  // 7c (2026-11-12): the smoke over a ruin moves. Slow grey puffs rise and drift from every ruined building in the
  // drawn towns and camps (setRuins: the ruin props from town_props.js; broken palisade and gate pieces give none).
  const smoke = createParticles(scene, { max: 700, additive: false });
  const GREY = [[0.2, 0.19, 0.18], [0.3, 0.29, 0.27], [0.4, 0.39, 0.37], [0.14, 0.13, 0.13]];
  let ruins = [], owed = 0;
  function setRuins(list) { ruins = list.slice(0, 60); }
  function updateSmoke(dt, place) {
    if (place === 'world' && ruins.length) {
      owed += Math.min(dt, 0.1) * 2.2 * ruins.length;   // about two puffs a second from each ruin
      while (owed >= 1) {
        owed--;
        const r = ruins[Math.floor(Math.random() * ruins.length)], w = r.w || 4;
        smoke.emit({ x: r.x + (Math.random() - 0.5) * w, y: 1 + Math.random() * 1.5, z: r.z + (Math.random() - 0.5) * w, vx: 0.35 + Math.random() * 0.3, vy: 0.9 + Math.random() * 0.7, vz: (Math.random() - 0.5) * 0.3,
          drag: 0.15, sway: 0.5, life: 3.5 + Math.random() * 2.5, size: 1.6 + Math.random() * 1.6, grow: 0.7, color: GREY[Math.floor(Math.random() * GREY.length)], alpha: 0.3 + Math.random() * 0.2, shape: SHAPE.dot, spin: (Math.random() - 0.5) * 0.6 });
      }
    } else owed = 0;
    smoke.update(dt);
    fire.update(dt, place === 'world');
  }
  return { update, setRuins, updateSmoke };
}
