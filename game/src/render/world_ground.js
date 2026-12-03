// The island on screen (frontier W3.4): ground and props of the chunks around the camera, drawn
// only while the followed hero is out on the island (e.place === 'world'). Reads world.json, never
// the game state, and never changes anything in the sim.
// - Ground: one plane per chunk, painted with the city's ground textures by terrain (render/shading.js
//   groundMaterial), blended softly across cell and chunk edges; corridors show as dirt trails.
// - Props: the same props the sim walks round (sim/chunk_gen.js, same seed), as painted sprites, but
//   only those near the camera get a sprite, so cost follows the view, not the island.
// - Chunks build one per frame, nearest first, with a prefetch ahead of the camera, and the least
//   recently used are dropped past a small cache (src/world_stream.js decides, Node-tested).
import * as THREE from 'three';
import { buildChunk, cityOnIsland } from '../sim/chunk_gen.js';
import {islandBiome} from '../sim/island_art.js';
import {spriteMaterial} from './shading.js';
import { terrainAt } from '../sim/world_data.js';
import { laidStretches } from '../sim/frontier/rail_route.js';
import { placePiece, ELEVATION } from '../sim/geometry.js';
import { groundMaterial } from './shading.js';
import { loadTex, cutoutThing, loadGroundTextures, GROUND_CHANNELS } from './scenery.js';
import { chunksToDraw, planChunks, propsInView } from '../world_stream.js';
import { createPaint } from '../world_paint.js';
import { createIslandPainter } from './island_ground.js';
import { createCoastlineRenderer } from './coastline.js';
import { createWaterEffects } from './water_effects.js';
import { campPropsInChunk, findPropsInChunk, dressPropsInChunk, crossingPropsInChunk, bridgeSpans, nodePropsInChunk, sitePropsInChunk } from '../world_features.js';
import { makeSpotIndex } from '../sim/resource_spots.js';
import { spotPiecesToProps, visibleSpots, coveredBySpot } from '../resource_spot_props.js';
import { isDiscovered } from '../world_map.js';
import { createSpotGlow } from './spot_glow.js';
import { terraceMaterial, roadStripMaterial } from './shading.js';
import { roadLines, buildStrip, buildFillets, linesNear } from '../road_strips.js';
import { createHeightField, setHeightField, terrainPieces, groundY, nearCastle } from '../castle_height.js';

// world prop kind -> art in data/art.json and a size factor (placeholders until the forest and
// mountain art is cut in, W3.4b)
const ART = {
  cedar: ['pine_tree', 0.76], pine: ['pine_tree', 1],   // W3.10 sizes: pine 5.5 units wide, cedar 4.2
  twisted_pine: ['dead_tree', 1], bush: ['bush', 1], ferns: ['bush', 0.55],
  stump: ['rotten_log', 0.5], fallen_log: ['rotten_log', 1], small_rocks: ['boulder', 0.4], boulder: ['boulder', 1],
  bamboo: ['bamboo', 1], cherry: ['cherry_tree', 1], mountain: ['boulder', 1], campfire: ['campfire', 1],
};
// terrain code -> ground weights (channels in render/scenery.js; what is left over is dirt)
const GROUND = {
  p: { grass: 1 }, f: { grass: 0.45, mud: 0.15 }, h: { dry_grass: 0.6, gravel: 0.2 }, m: { gravel: 0.8 },
  w: { water: 1 }, r: { water: 1 }, d: { sand: 0.5, dry_grass: 0.4 }, n: { sand: 0.7, gravel: 0.2 },
  b: { grass: 0.7 }, k: { mud: 0.7, water: 0.15 },
};
const SPLAT_RES = 0.5;   // weight-map pixels per world unit
const TRAIL = 3;         // half width of a corridor trail

export function createWorldGround({ scene, renderer, world, cfg, catalog, cutouts, bounds, gate, railZ = null, resourceSpots, spotConfig, batch = null }) {
  const S = cfg.chunk, seed = world.seed ?? 1, city = cityOnIsland(world, bounds);
  const cols = Math.ceil(world.size.w / S), rows = Math.ceil(world.size.h / S);
  const loaded = new Map();     // 'cx,cz' -> { gen, mesh, used }
  const sprites = new Map();    // prop key -> Thing
  const textures = new Map();   // art file -> texture (or a pending promise)
  const spotIndex = resourceSpots ? makeSpotIndex(resourceSpots) : null;
  let shownSpots = [];   // the resource spots in view, for render/fishing_fx.js moorings
  let spotRevision = '', snapshot = null, spotAppliedAt = -Infinity, spotKey = '', lastDiscovered = undefined;
  const glowCfg = spotConfig?.glow, glow = glowCfg ? createSpotGlow({ scene, cfg: glowCfg }) : null, glowItems = [];
  const sigs = new WeakMap(), sigOf = p => { let v = sigs.get(p); if (v === undefined) sigs.set(p, v = JSON.stringify(p)); return v; };
  const coastline = createCoastlineRenderer({ world, cfg, renderer });
  const waterEffects = createWaterEffects({ world, cfg, renderer, scene });
  const reflectionFrustum = new THREE.Frustum(), reflectionProjection = new THREE.Matrix4(), waterBox = new THREE.Box3();
  let towns = [];   // founded towns' things (src/town_props.js), set by setTowns
  let painter = null, groundTex = null, frame = 0, last = null, list = [], shown = false, propAt = null, spritesVer = 0;
  loadGroundTextures(renderer).then(async t => {
    if(cfg.islandArt?.enabled){const tops=await Promise.all(['forest','snow','dry'].map(b=>loadTex(`art/ground/top_${b}.png`)));tops.forEach(tex=>{tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();});t={...t,tTopForest:tops[0],tTopSnow:tops[1],tTopDry:tops[2]};}
    if (cfg.paint?.enabled) painter = createIslandPainter({ world, cfg, renderer, groundTex: t, waterEffects });
    groundTex=t;
  }).catch(e=>console.error('Island ground textures:',e));
  // W3.10: the walled city seen from the island. Its box is a walk blocker (sim/chunk_gen.js), so a line of
  // stone wall pieces marks its edges, open at the gate and left out over water (data: world_paint.json cityWall).
  const CW = cfg.paint?.cityWall, wall = [];
  // the gate stands in the wall line (2026-11-10), not out at the gate ring: the wall's gap is as wide as the gate art
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gateAt = gate && CW ? { x: clamp(gate.x, city.minX - CW.out, city.maxX + CW.out), z: clamp(gate.z, city.minZ - CW.out, city.maxZ + CW.out) } : gate;
  if (CW && gate) {
    // railZ: the city station's track goes out through its own opening in the east wall (2026-11-10)
    const rz = railZ === null ? null : city.minZ - bounds.minZ + railZ, RH = CW.railHalf ?? 2.7, onRail = (x, z) => rz !== null && x > city.maxX && Math.abs(z - rz) < RH + CW.step / 2;
    const o = CW.out, add = (x, z, flip) => { if (terrainAt(world, x, z) !== 'w' && !onRail(x, z) && Math.hypot(x - gateAt.x, z - gateAt.z) > (CW.gateHalf ?? CW.gap)) wall.push({ art: CW.art, x, z, flip }); };
    for (let x = city.minX + CW.step / 2; x < city.maxX; x += CW.step) { add(x, city.minZ - o, false); add(x, city.maxZ + o, false); }
    for (let z = city.minZ + CW.step / 2; z < city.maxZ; z += CW.step) { add(city.minX - o, z, true); add(city.maxX + o, z, true); }
    // the wall grid rarely lands on the railway gate's ends: one extra piece butts against each end of the gate
    // (it overlaps the next grid piece), so no gap is left (2026-11-10)
    if (rz !== null) for (const s of [-1, 1]) wall.push({ art: CW.art, x: city.maxX + o, z: rz + s * (RH + CW.step / 2 - (CW.railLap ?? 0.15)), flip: true });
  }
  // fog behind the wall (2026-11-10): the city is not drawn from the island, so its box is dark, not open grass
  const cityFog = CW ? new THREE.Mesh(new THREE.PlaneGeometry(city.maxX - city.minX + CW.out * 2, city.maxZ - city.minZ + CW.out * 2),
    new THREE.MeshBasicMaterial({ color: 0x06080c, transparent: true, opacity: CW.fog ?? 0.94, depthTest: false, depthWrite: false })) : null;
  if (cityFog) { cityFog.rotation.x = -Math.PI / 2; cityFog.position.set((city.minX + city.maxX) / 2, 0.04, (city.minZ + city.maxZ) / 2); cityFog.renderOrder = -0.3; cityFog.visible = false; scene.add(cityFog); }
  // built-in roads as textured strips (src/road_strips.js, 2026-11-21): built per road when the camera comes near
  const RS = cfg.paint?.enabled ? cfg.paint.trail?.strips : null, roadMeshes = new Map();
  const roads = RS ? roadLines(world, cfg.paint.paths?.list, RS) : [];
  let roadMat = null, roadAt = null;
  if (RS) loadTex(RS.art).then(t => { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); roadMat = roadStripMaterial(t, RS.tone); }).catch(e => console.error('Road strips:', e));
  // a road as up to three meshes: its body; its branch / crossing ends drawn over every road body (tip), so a branch
  // lies over the road it meets and fades into it; and the rounded corners of the junctions it owns (src/road_strips.js)
  function roadMesh(line) {
    const paint = createPaint(world, cfg.paint), r = buildStrip(line, paint, RS), p = new Float32Array(r.n * 6), wA = new Float32Array(r.n * 6), wB = new Float32Array(r.n * 6), f = new Float32Array(r.n * 2), body = [], tips = [];
    for (let i = 0; i < r.n; i++) {
      for (let s = 0; s < 2; s++) {
        const x = r.pos[i * 4 + s * 2], z = r.pos[i * 4 + s * 2 + 1], v = i * 2 + s;
        p.set([x, groundY(x, z) + RS.lift, z], v * 3);
        wA.set(r.types.subarray(i * 6, i * 6 + 3), v * 3); wB.set(r.types.subarray(i * 6 + 3, i * 6 + 6), v * 3); f[v] = r.fade[i] * r.side[v];
      }
      if (i) (r.tip[i] || r.tip[i - 1] ? tips : body).push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const attrs = { position: new THREE.BufferAttribute(p, 3), uv: new THREE.BufferAttribute(r.uv, 2), wA: new THREE.BufferAttribute(wA, 3), wB: new THREE.BufferAttribute(wB, 3), fade: new THREE.BufferAttribute(f, 1) };
    const group = new THREE.Group();
    for (const [idx, order] of [[body, -0.9], [tips, -0.89]]) {   // over the island ground (-1), under town dirt patches and fields (-0.45 .. -0.4)
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
      g.setIndex(idx); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, roadMat);
      mesh.renderOrder = order;
      group.add(mesh);
    }
    const fl = buildFillets(line, paint, RS);
    if (fl.n) {
      const fp = new Float32Array(fl.n * 3), fA = new Float32Array(fl.n * 3), fB = new Float32Array(fl.n * 3);
      for (let v = 0; v < fl.n; v++) {
        const x = fl.pos[v * 2], z = fl.pos[v * 2 + 1];
        fp.set([x, groundY(x, z) + RS.lift, z], v * 3); fA.set(fl.types.subarray(v * 6, v * 6 + 3), v * 3); fB.set(fl.types.subarray(v * 6 + 3, v * 6 + 6), v * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(fp, 3)); g.setAttribute('uv', new THREE.BufferAttribute(fl.uv, 2));
      g.setAttribute('wA', new THREE.BufferAttribute(fA, 3)); g.setAttribute('wB', new THREE.BufferAttribute(fB, 3)); g.setAttribute('fade', new THREE.BufferAttribute(fl.fade, 1));
      g.setIndex(fl.idx); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, roadMat);
      mesh.renderOrder = -0.88;   // the corners over both road ends
      group.add(mesh);
    }
    return group;
  }
  function updateRoads(x, z, show) {
    if (!roadMat) return;
    if (!show) { for (const m of roadMeshes.values()) m.visible = false; roadAt = null; return; }
    if (roadAt && Math.hypot(x - roadAt[0], z - roadAt[1]) < 40) return;
    roadAt = [x, z];
    const want = new Set(linesNear(roads, x, z, RS.drawRadius).map(l => l.id));
    for (const [id, m] of roadMeshes) if (!want.has(id) && !linesNear([roads.find(l => l.id === id)], x, z, RS.drawRadius * 2).length) { scene.remove(m); m.children.forEach(c => c.geometry.dispose()); roadMeshes.delete(id); }
    let built = 0;
    for (const l of roads) {
      if (!want.has(l.id)) continue;
      let m = roadMeshes.get(l.id);
      if (!m && built++ < 2) { m = roadMesh(l); roadMeshes.set(l.id, m); scene.add(m); }   // at most two new roads a frame
      if (m) m.visible = true;
      else roadAt = null;   // more to build next frame
    }
  }
  const segs = [];
  for (const c of world.corridors || []) for (let k = 1; k < c.points.length; k++) segs.push([c.points[k - 1], c.points[k]]);

  function weightsAt(x, z) {
    const w = Object.fromEntries(GROUND_CHANNELS.map(c => [c, 0]));
    // a soft blend: the average of nine samples around the point
    for (const dx of [-9, 0, 9]) for (const dz of [-9, 0, 9]) for (const [c, v] of Object.entries(GROUND[terrainAt(world, x + dx, z + dz)] || {})) w[c] += v / 9;
    return w;
  }
  function groundMesh(gen) {
    if (painter) return painter.mesh(gen);   // W3.10 painted ground (render/island_ground.js)
    const n = Math.round(S * SPLAT_RES), A = new Uint8Array(n * n * 4), B = new Uint8Array(n * n * 4), M = new Uint8Array(n * n * 4);
    const near = segs.filter(([a, b]) => Math.max(a[0], b[0]) > gen.x0 - 10 && Math.min(a[0], b[0]) < gen.x0 + S + 10 && Math.max(a[1], b[1]) > gen.z0 - 10 && Math.min(a[1], b[1]) < gen.z0 + S + 10);
    const tc=world.terrain.cell,topBiomes=gen.cells.map((row,j)=>[...row].map((code,i)=>code==='m'?['forest','snow','dry'].indexOf(islandBiome(world,gen.x0+(i+.5)*tc,gen.z0+(j+.5)*tc)):-1));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = gen.x0 + (i + 0.5) / SPLAT_RES, z = gen.z0 + (j + 0.5) / SPLAT_RES;
      const w = weightsAt(x, z);
      const top=topBiomes[Math.floor((z-gen.z0)/tc)]?.[Math.floor((x-gen.x0)/tc)];
      if(cfg.islandArt?.enabled&&top>=0)M[(j*n+i)*4+top]=255;
      // corridors: a dirt trail fading out at its edge (not over water)
      let trail = 0;
      for (const [a, b] of near) {
        const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0;
        trail = Math.max(trail, 1 - Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) / TRAIL);
      }
      const keep = w.water > 0.5 ? 1 : 1 - Math.max(0, trail) * 0.85;
      const k = (j * n + i) * 4;
      GROUND_CHANNELS.forEach((c, ch) => { (ch < 4 ? A : B)[k + ch % 4] = Math.round(Math.min(1, w[c] * keep) * 255); });
    }
    const tex = d => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(S, S), groundMaterial(groundTex, tex(A), tex(B), [gen.x0, gen.z0, S, S], [5.6, 3.6]));
    if(cfg.islandArt?.enabled){
      const mat=mesh.material;mat.uniforms.uIslandTop={value:tex(M)};mat.uniforms.uTopTile={value:cfg.islandArt.topTile};
      mat.fragmentShader=mat.fragmentShader.replace('varying vec3 vWorld;', 'uniform sampler2D uIslandTop,tTopForest,tTopSnow,tTopDry; uniform float uTopTile; varying vec3 vWorld;').replace('  vec3 g = grade(col', '  vec3 top = texture2D(uIslandTop,(p-uBounds.xy)/uBounds.zw).rgb; col = col*(1.0-min(1.0,top.r+top.g+top.b)) + tex(tTopForest,p/uTopTile)*top.r + tex(tTopSnow,p/uTopTile)*top.g + tex(tTopDry,p/uTopTile)*top.b;\n  vec3 g = grade(col');
    }
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(gen.x0 + S / 2, 0, gen.z0 + S / 2);
    mesh.renderOrder = -1;   // under the city's own ground where they overlap
    mesh.frustumCulled = false;
    return mesh;
  }
  // perf 2026-12-03: a new ground chunk took 60 to 160 ms to generate and paint, in one frame (the hitch while
  // riding). Chunks the view cannot reach yet are built by a worker (render/chunk_worker.js) and only turned into
  // a mesh here; a chunk the view already reaches is still built at once, as before. cfg.chunkWorker false: no worker.
  const chunkStats = { worker: 0, main: 0, mainWorst: 0, showWorst: 0, failed: null };
  let chunkWorker = null, workerEpoch = 0, extraWater = [];
  const asked = new Map(), arrived = [];   // 'cx,cz' -> epoch it was asked in; built chunks waiting to be shown
  function chunkWorkerOff(e) {
    chunkStats.failed = String(e?.message || e || 'error').slice(0, 200);
    console.warn('Ground chunk worker off:', chunkStats.failed);
    try { chunkWorker?.terminate(); } catch { /* already gone */ }
    chunkWorker = null; asked.clear(); arrived.length = 0;
  }
  function startChunkWorker() {
    if (chunkWorker || chunkStats.failed || cfg.chunkWorker === false || typeof Worker !== 'function') return;
    try {
      chunkWorker = new Worker(new URL('./chunk_worker.js', import.meta.url), { type: 'module' });
      chunkWorker.onerror = chunkWorkerOff; chunkWorker.onmessageerror = chunkWorkerOff;
      chunkWorker.onmessage = ({ data: m }) => { if (m.type === 'built') { asked.delete(`${m.a},${m.b}`); arrived.push(m); } else if (m.type === 'fail') chunkWorkerOff(m.error); };
      chunkWorker.postMessage({ type: 'init', world, cfg, seed, city, water: extraWater });
    } catch (e) { chunkWorkerOff(e); }
  }
  function showChunk(a, b, gen, mesh) {
    gen.props.push(...campPropsInChunk(world,gen.x0,gen.z0,gen.size),...findPropsInChunk(world,gen.x0,gen.z0,gen.size),...crossingPropsInChunk(world,gen.x0,gen.z0,gen.size,cfg.paint?.bridge,cfg.paint?.enabled?createPaint(world,cfg.paint).waterAt:null),...nodePropsInChunk(world,gen.x0,gen.z0,gen.size),...sitePropsInChunk(world,gen.x0,gen.z0,gen.size),...dressPropsInChunk(cfg.paint?.dress,gen.x0,gen.z0,gen.size));
    scene.add(mesh);
    const coastMesh = coastline?.mesh(gen);
    if (coastMesh) scene.add(coastMesh);
    loaded.set(`${a},${b}`, { gen, mesh, coastMesh, used: frame });
    propAt = null;   // new props may be in view
  }
  function dropChunk(key) {
    const c = loaded.get(key);
    if (!c) return;
    scene.remove(c.mesh);
    if (c.coastMesh) { scene.remove(c.coastMesh); coastline.dispose(c.coastMesh); }
    c.mesh.geometry.dispose();
    c.mesh.material.uniforms.uSplatA.value.dispose(); c.mesh.material.uniforms.uSplatB.value.dispose();
    c.mesh.material.uniforms.uIslandTop?.value.dispose(); c.mesh.material.uniforms.uOver?.value.dispose();
    c.mesh.material.uniforms.uSplatC?.value.dispose(); c.mesh.material.uniforms.uSplatD?.value.dispose();
    c.mesh.material.dispose();
    loaded.delete(key);
  }

  function textureFor(file) {
    const t = textures.get(file);
    if (t && !(t instanceof Promise)) return t;
    if (!t) textures.set(file, loadTex(file).then(x => { x.anisotropy = renderer.capabilities.getMaxAnisotropy(); textures.set(file, x); }).catch(() => textures.set(file, null)));
    return null;
  }
  function makeThing(p) {
    if (p.dirt) {   // E5: an unbuilt project is a flat patch of trodden dirt (island ground texture, lit like the ground)
      const tex = textureFor(p.texture || 'art/ground/island/dirt_trail.jpg');
      if (!tex) return undefined;
      const B = p.blob, pad = B ? B.pad : 0;   // a soft blob cell is drawn pad wider on every side (its feathered rim lies outside the cell)
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(p.width + 2 * pad, p.height + 2 * pad), spriteMaterial(tex));
      if (p.tile || p.cornerRadius) {
        if (p.tile && tex.wrapS !== THREE.MirroredRepeatWrapping) {
          tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.needsUpdate = true;
        }
        const mat = mesh.material;
        Object.assign(mat.uniforms, {
          uGroundTile: { value: p.tile }, uGroundSize: { value: new THREE.Vector2(p.width + 2 * pad, p.height + 2 * pad) },
          uBlobNb: { value: new THREE.Matrix3().set(...(B ? B.nb : new Array(9).fill(0))) }, uBlobCell: { value: new THREE.Vector2(p.width, p.height) }, uBlobPad: { value: pad }, uBlobCfg: { value: new THREE.Vector4(B ? B.blur : 0, B ? B.lo : 0, B ? B.hi : 1, B ? B.wobble : 0) },
          uGroundEdges: { value: new THREE.Vector4(...(p.edges || [0, 0, 0, 0])) }, uGroundFade: { value: p.edgeFade || 0.01 },
          uCornerRadius:{value:p.cornerRadius || 0},uCornerEdges:{value:new THREE.Vector4(...(p.edges || [1,1,1,1]))}
        });
        mat.uniforms.uGroundTile.value ||= 1;
        mat.fragmentShader = mat.fragmentShader.replace('varying vec2 vUv;',
          'uniform float uGroundTile, uGroundFade, uCornerRadius, uBlobPad; uniform vec2 uGroundSize, uBlobCell; uniform vec4 uGroundEdges,uCornerEdges,uBlobCfg; uniform mat3 uBlobNb; varying vec2 vUv;')
          .replace('vec4 t = spriteTex(vUv);', `vec4 t = ${p.tile?'texture2D(uMap, vWorld.xz / uGroundTile)':'spriteTex(vUv)'};
            vec4 distanceToEdge = vec4(vUv.x, 1.0-vUv.x, 1.0-vUv.y, vUv.y) * uGroundSize.xxyy;
            float roughness = 0.15 * sin(vWorld.x * 3.1 + sin(vWorld.z * 2.7));
            vec4 fade = mix(vec4(1.0), smoothstep(vec4(0.0), vec4(uGroundFade), distanceToEdge + roughness), uGroundEdges);
            float radius=uCornerRadius*(vUv.x<0.5?uCornerEdges.x:uCornerEdges.y)*(vUv.y>0.5?uCornerEdges.z:uCornerEdges.w);
            vec2 q=abs((vUv-0.5)*uGroundSize)-uGroundSize*0.5+radius;
            float rounded=length(max(q,vec2(0.0)))+min(max(q.x,q.y),0.0)-radius;
            ${B?`// soft blob: box-blur coverage of the drawn cells round this one (3x3, row-major, z south), thresholded wide and soft
            vec2 lp = vec2(vUv.x - 0.5, 0.5 - vUv.y) * uGroundSize;
            float bw = uBlobCfg.x, own = 1e3; int ownK = 4; float cov = 0.0;
            for (int k = 0; k < 9; k++) {
              if (k != 4 && uBlobNb[k - (k / 3) * 3][k / 3] < 0.5) continue;
              vec2 cc = vec2(float(k - (k / 3) * 3 - 1), float(k / 3 - 1)) * uBlobCell;
              vec2 q = max(abs(lp - cc) - 0.5 * uBlobCell, 0.0);
              float bd = max(q.x, q.y) + 0.001 * float(k);
              if (bd < own) { own = bd; ownK = k; }
              vec2 lo = max(lp - bw, cc - 0.5 * uBlobCell), hi = min(lp + bw, cc + 0.5 * uBlobCell);
              vec2 ov = max(hi - lo, 0.0) / (2.0 * bw);
              cov += ov.x * ov.y;
            }
            float wob = sin(vWorld.x * 1.3 + sin(vWorld.z * 0.9) * 2.0) * sin(vWorld.z * 1.1 + sin(vWorld.x * 0.7) * 2.0)
              + 1.3 * sin(vWorld.x * 0.37 + vWorld.z * 0.21 + sin(vWorld.z * 0.31) * 2.5) * sin(vWorld.z * 0.43 - vWorld.x * 0.17 + sin(vWorld.x * 0.27) * 2.5);
            cov += uBlobCfg.w * wob;
            float blobA = ownK == 4 ? smoothstep(uBlobCfg.y, uBlobCfg.z, cov) : 0.0;
            t.a *= blobA;`:`t.a *= fade.x * fade.y * fade.z * fade.w * (1.0-smoothstep(0.0,0.15,rounded));`}`)
          .replace('grade(t.rgb, vWorld, true, uSelfLight)', 'grade(t.rgb, vWorld, false, uSelfLight)');
      }
      if (p.opacity !== undefined) mesh.material.uniforms.uOpacity.value = p.opacity;
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(p.x, 0.02, p.z);
      mesh.renderOrder = p.key?.includes(':crop:') ? -0.4 : p.key?.includes(':road') || p.key?.endsWith(':field') ? -0.42 : -0.45;
      mesh.material.uniforms.uFogAt.value.set(p.x, p.z, 0, 1);
      if (p.tint) mesh.material.uniforms.uTint.value.set(p.tint);
      mesh.position.y = p.key?.includes(':crop:') ? 0.026 : p.key?.includes(':road') || p.key?.endsWith(':field') ? 0.024 : 0.02;
      return { mesh, extras: [], lights: [], decal: true };
    }
    const [name, f] = p.art ? [p.art, 1] : ART[p.kind] || (catalog.items[p.kind] ? [p.kind, 1] : []);
    if (!name) return null;
    if(p.decal){
      const tex=textureFor(`art/props/${name}.png`);if(!tex)return undefined;
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(p.width,p.height),spriteMaterial(tex));mesh.rotation.x=-Math.PI/2;mesh.rotation.z=-(p.angle||0);mesh.position.set(p.x,.015,p.z);mesh.renderOrder=-.5;
      mesh.material.uniforms.uFogAt.value.set(p.x,p.z,0,1);
      return {mesh,extras:[],lights:[],decal:true};
    }
    const piece = placePiece({ name, x: p.x, z: p.z, flip: p.art ? !!p.flip : !cfg.biomeProps?.noMirror?.kinds?.includes(p.kind) && Math.floor(p.x * 7 + p.z * 3) % 2 === 0 }, catalog, cutouts);
    if (!piece) return null;
    // drawn in front of what stands on the same line (a castle gatehouse over its wall, src/town_props.js)
    if (p.depthBias) piece.foot = { minX: piece.foot.minX + p.depthBias, maxX: piece.foot.maxX + p.depthBias, minZ: piece.foot.minZ + p.depthBias, maxZ: piece.foot.maxZ + p.depthBias };
    let fenceWidth=1;
    if(p.fenceHeading) {
      let [dx,dz]=p.fenceHeading;const length=Math.hypot(dx,dz);
      if(dx-dz<0){dx=-dx;dz=-dz;}
      // Reproject the existing fence's ground edge; its posts remain upright.
      piece.shear=Math.sin(ELEVATION)*(1-(dx+dz)/length);
      fenceWidth=Math.max(p.fenceMinWidth || 0,(dx-dz)/length);
    }
    const tex = textureFor(piece.item.file);
    if (!tex) return undefined;   // still loading: try next pass
    const fit = p.maxFootprint ? Math.min(1, p.maxFootprint / (2 * Math.max(piece.fa, piece.fb))) : 1;
    const s = (p.s || 1) * f * (cfg.biomeProps?.visualScaleByKind?.[p.art || p.kind] ?? 1) * fit;
    if (s !== 1) {   // scale the art and its footprint about the prop's spot
      piece.k *= s;
      const sc = r => ({ minX: p.x + (r.minX - p.x) * s, maxX: p.x + (r.maxX - p.x) * s, minZ: p.z + (r.minZ - p.z) * s, maxZ: p.z + (r.maxZ - p.z) * s });
      piece.foot = sc(piece.foot);
    }
    const thing = cutoutThing(piece, tex);
    thing.art = name;   // which art it is (render/crow_fx.js: roofs, trees and walls crows sit on)
    if(p.fenceHeading)thing.mesh.scale.x*=fenceWidth;
    if (p.lightRadius) for (const light of thing.lights) light.radius = p.lightRadius;
    if (p.tint) thing.mesh.material.uniforms.uTint.value.set(p.tint);
    if (p.noLights) { for (const e of thing.extras) e.material.dispose(); thing.extras = []; thing.lights = []; }
    if (p.opacity !== undefined && thing?.mesh.material.uniforms?.uOpacity) thing.mesh.material.uniforms.uOpacity.value = p.opacity;
    return thing;
  }
  // how far a sprite's depth card is pulled toward the camera: half its footprint's diagonal (its front corner) and a bit
  const pullOf = t => { const f = t.foot; return f ? Math.max(0.45, ((f.maxX - f.minX) + (f.maxZ - f.minZ)) * Math.SQRT1_2 / 2 + 0.3) : 0.45; };
  function removeThing(key) {
    const t = sprites.get(key);
    if (!t) return;
    scene.remove(t.mesh, ...t.extras);
    batch?.untrack(t);
    t.mesh.material.dispose();
    for (const e of t.extras) e.material.dispose();
    if(t.decal)t.mesh.geometry.dispose();
    sprites.delete(key); spritesVer++;
  }

  // 2026-11-07: grass and other props must not grow over laid track. A set of 1.5-unit cells within ~2 units of
  // the laid part of every rail link (rebuilt when a link grows by 10 units or changes), checked in `cleared`.
  let railKey = '', railSet = new Set();
  function railMask(fr) {
    const links = Object.values(fr?.rail?.links || {});
    const key = links.map(l => `${l.id}:${Math.floor((l.built || 0) / 10)}:${l.length}`).join('|');
    if (key === railKey) return railSet;
    railKey = key; railSet = new Set(); propAt = null;
    for (const l of links) {
      const p = l.points, dist = l.dist;
      if (!p || p.length < 2) continue;
      for (const [start, end] of laidStretches(l)) for (let i = 1; i < p.length && dist[i - 1] < end; i++) {   // each crew's stretch (2026-11-22)
        if (!(end > start) || dist[i] < start) continue;
        const [ax, az] = p[i - 1], [bx, bz] = p[i], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len));
        for (let k = 0; k <= n; k++) {
          if (dist[i - 1] + len * k / n < start) continue;
          if (dist[i - 1] + len * k / n > end) break;
          const cx = Math.floor((ax + (bx - ax) * k / n) / 1.5), cz = Math.floor((az + (bz - az) * k / n) / 1.5);
          for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) railSet.add((cx + dx) * 100003 + cz + dz);
        }
      }
    }
    return railSet;
  }
  // Each frame: (camera x, z), whether the followed hero is on the island, frame time
  function update(x, z, active, dt, frontier, discovered, viewScale = 1) {
    // perf 2026-11-07: the spots are only re-read when a new frontier view or discovery arrives (4 Hz), not every frame
    if (frontier !== snapshot || discovered !== lastDiscovered) { spotKey = `${JSON.stringify(frontier?.spots || {})}|${discovered}`; lastDiscovered = discovered; }
    snapshot = frontier;
    const revision = spotKey;
    // Harvest stage changes are batched (max ~2/s) so many workers can't force a full prop + draw-order rebuild every tick
    const nowMs = performance.now();
    if (revision !== spotRevision && nowMs - spotAppliedAt >= 500) { spotRevision = revision; propAt = null; spotAppliedAt = nowMs; }
    glow?.update(glowItems, active, viewScale);
    if (!active) {
      updateRoads(x, z, false);
      if (shown) { for (const k of [...sprites.keys()]) removeThing(k); for (const c of loaded.values()) { c.mesh.visible = false; if (c.coastMesh) c.coastMesh.visible = false; } for (const m of terrain) m.visible = false; list = []; shown = false; last = null; propAt = null; if (cityFog) cityFog.visible = false; }
      return;
    }
    if (!shown) { for (const c of loaded.values()) { c.mesh.visible = true; if (c.coastMesh) c.coastMesh.visible = true; } for (const m of terrain) m.visible = !!m.material.uniforms.uMap.value; shown = true; if (cityFog) cityFog.visible = true; }
    frame++;
    updateRoads(x, z, true);
    const vx = last && dt > 0 ? (x - last[0]) / dt : 0, vz = last && dt > 0 ? (z - last[1]) / dt : 0;
    last = [x, z];
    const wanted = chunksToDraw(x, z, vx, vz, { chunk: S, drawRadius: cfg.drawRadius ?? 1, cols, rows });
    for (const [a, b] of wanted) { const c = loaded.get(`${a},${b}`); if (c) c.used = frame; }
    if (painter?.failed()) painter = null;   // textures missing: fall back to the city ground
    if (groundTex && (!painter || painter.ready())) {
      const plan = planChunks(loaded, wanted, { limit: cfg.drawCache ?? 16, perFrame: 1 });
      for (const k of plan.drop) dropChunk(k);
      if (painter) startChunkWorker();
      // a chunk the worker finished: shown (one a frame) if it is still wanted
      while (arrived.length) {
        const m = arrived.shift();
        if (!painter || m.epoch !== workerEpoch || loaded.has(`${m.a},${m.b}`) || !wanted.some(([a, b]) => a === m.a && b === m.b)) continue;
        const t0 = performance.now();
        showChunk(m.a, m.b, m.gen, painter.mesh(m.gen, m.painted));
        chunkStats.worker++; chunkStats.showWorst = Math.max(chunkStats.showWorst, performance.now() - t0);
        break;
      }
      // missing chunks, nearest first: one the view reaches is built here at once (one a frame, as before); the
      // others are asked of the worker, a few at a time
      const reach = (cfg.propRadius ?? 55) * viewScale + 22;
      let built = false;
      for (const [a, b] of wanted) {
        const key = `${a},${b}`;
        if (loaded.has(key)) continue;
        if (chunkWorker && painter && Math.hypot(Math.max(a * S - x, 0, x - (a + 1) * S), Math.max(b * S - z, 0, z - (b + 1) * S)) > reach) {
          if (!asked.has(key) && asked.size < 3) { asked.set(key, workerEpoch); try { chunkWorker.postMessage({ type: 'build', a, b, epoch: workerEpoch }); } catch (e) { chunkWorkerOff(e); } }
          continue;
        }
        if (built) continue;
        built = true;
        const t0 = performance.now();
        const gen = buildChunk(world, cfg, a, b, seed, { city });
        showChunk(a, b, gen, groundMesh(gen));
        chunkStats.main++; chunkStats.mainWorst = Math.max(chunkStats.mainWorst, performance.now() - t0);
      }
    }
    // props: refresh when the camera has moved a few units (or a chunk came in)
    // perf 2026-11-07 (worse while moving): props are gathered a margin wider and refreshed every MOVE units
    // instead of every 4, so panning rebuilds the prop set about a third as often without props popping in
    const MOVE = 12, R = (cfg.propRadius ?? 55) * viewScale + MOVE;
    if (propAt && Math.hypot(x - propAt[0], z - propAt[1]) < MOVE && Math.abs(R - propAt[2]) < 1) return;
    propAt = [x, z, R];
    const want = new Map();
    const spots = spotConfig ? visibleSpots(spotIndex, { x, z, radius: R + spotConfig.pieceReach, known: (sx, sz) => isDiscovered(world, discovered ?? '0', sx, sz) }) : [];
    shownSpots = spots;
    if (glow) {   // resource glow: spots and nodes within a wider radius so they show at far zoom
      const known = (sx, sz) => isDiscovered(world, discovered ?? '0', sx, sz), GR = R * (glowCfg.reach ?? 1.6) + spotConfig.pieceReach;
      glowItems.length = 0;
      for (const s of visibleSpots(spotIndex, { x, z, radius: GR, known })) glowItems.push({ key: s.id, kind: s.kind, x: s.x, z: s.z, big: !!s.deposit, deposit: s.deposit, node: s.deposit ? s.nodeKind : null,
        r: Math.max(glowCfg.minRadius ?? 4, ...s.pieces.map(([a, b]) => Math.hypot(a, b) + (glowCfg.pad ?? 3))) });
      const hasSpot = new Set(glowItems.map(i => i.deposit).filter(Boolean));   // a node and its deposit spot share one glow
      for (const n of world.nodes || []) if (!hasSpot.has(n.id) && Math.hypot(n.x - x, n.z - z) < GR && known(n.x, n.z)) glowItems.push({ key: n.id, kind: n.kind, x: n.x, z: n.z, r: glowCfg.nodeRadius ?? 9, big: true, node: n.kind });
    }
    const patches = towns.filter(p => p.dirt && Math.hypot(p.x - x, p.z - z) < R + p.width);
    const rail = railMask(snapshot);
    const cleared = p => rail.has(Math.floor(p.x / 1.5) * 100003 + Math.floor(p.z / 1.5)) || patches.some(t => Math.abs(p.x - t.x) < t.width / 2 && Math.abs(p.z - t.z) < t.height / 2);
    for (const spot of spots) for (const p of spotPiecesToProps(spot, snapshot?.spots?.[spot.id], catalog.spotArt, spotConfig))
      if (Math.hypot(p.x - x, p.z - z) < R && !cleared(p)) want.set(p.key, p);
    if(gate&&cfg.islandArt?.enabled&&Math.hypot(gate.x-x,gate.z-z)<R+30)want.set('city-gate',{art:'city_gate_se',x:gateAt.x,z:gateAt.z});
    // the railway gate in the east wall, where the capital's lines go in (2026-11-10, art rail_gate)
    if(CW&&gate&&railZ!==null&&cfg.islandArt?.enabled){const gx=city.maxX+CW.out,gz=city.minZ-bounds.minZ+railZ;if(Math.hypot(gx-x,gz-z)<R+30)want.set('rail-gate',{art:'rail_gate',x:gx,z:gz});}
    for (const p of towns) if (Math.hypot(p.x - x, p.z - z) < R + 10) want.set(`town:${p.key}`, p);
    wall.forEach((p, i) => { if (Math.hypot(p.x - x, p.z - z) < R + 10) want.set(`city-wall:${i}`, p); });
    // perf 2026-12-03: every prop in view was measured against every piece of every resource spot in view at each refresh.
    // A prop farther from a spot than its farthest piece plus the clearance cannot be covered by it, so those are passed by first.
    const spotReach = spotConfig ? spots.map(s => { let r = 0; for (const [dx, dz] of s.pieces) r = Math.max(r, Math.hypot(dx, dz)); return r + spotConfig.clearance + 0.01; }) : [];
    const nearSpot = p => { for (let i = 0; i < spots.length; i++) { const s = spots[i], ex = p.x - s.x, ez = p.z - s.z, rr = spotReach[i]; if (ex * ex + ez * ez < rr * rr) return true; } return false; };
    for (const c of loaded.values()) {
      if (Math.abs(c.gen.x0 + S / 2 - x) > S / 2 + R + 40 + 120 || Math.abs(c.gen.z0 + S / 2 - z) > S / 2 + R + 40 + 120) continue;
      const near = propsInView(c.gen.props, x, z, R);
      for(const [i,p]of (c.gen.art||[]).entries())if(Math.hypot(p.x-x,p.z-z)<R+60)want.set(`${c.gen.id}:art:${i}`,p);
      for (const p of near) {
        // Authored camp/site props stay; only generated decorative props are covered by resource pieces.
        if (cleared(p) || (spotConfig && !p.art && !p.feature && nearSpot(p) && coveredBySpot(p, spots, spotConfig.clearance))) continue;
        want.set(p._k ??= `${c.gen.id}:${p._i ??= c.gen.props.indexOf(p)}`, p);   // the name is made once and kept on the prop
      }
    }
    let changed = false, pending = false;
    for (const k of [...sprites.keys()]) if (!want.has(k)) { removeThing(k); changed = true; }
    for (const [k, p] of want) {
      if (sprites.has(k) && sprites.get(k).drawSignature !== sigOf(p)) { removeThing(k); changed = true; }
      if (sprites.has(k)) continue;
      const t = makeThing(p);
      if (t === undefined) { pending = true; continue; }
      if (!t) continue;
      liftThing(t, p.x, p.z, t.decal ? 0 : pullOf(t));
      scene.add(t.mesh, ...t.extras);
      if (!t.decal) batch?.track(t);   // drawn in a batch when it can be (render/prop_batch.js, 2026-12-02)
      t.drawSignature = sigOf(p);
      t.at = [p.x, p.z];
      sprites.set(k, t); changed = true; spritesVer++;
    }
    if (pending) propAt = null;
    if (changed) list = [...sprites.values()].filter(t=>!t.decal);
  }

  function captureWater(camera, time) {
    if (!waterEffects) return;
    let waterVisible = false;
    // perf 2026-11-07 (lag riding past water): the box around all water in view, so the reflection
    // pass can skip everything standing too far from it to show in it
    let w0x = Infinity, w0z = Infinity, w1x = -Infinity, w1z = -Infinity;
    if (shown && painter) {
      camera.updateMatrixWorld(); reflectionProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      reflectionFrustum.setFromProjectionMatrix(reflectionProjection);
      const T = world.terrain.cell, pad = world.terrain.shoreline?.radius || 0;
      // perf 2026-11-07: each chunk's water cells are listed once, not rescanned every frame
      for (const c of loaded.values()) {
        if (!c.water) { c.water = []; for (let j = 0; j < c.gen.cells.length; j++) for (let i = 0; i < c.gen.cells[j].length; i++) if ('wr'.includes(c.gen.cells[j][i])) c.water.push(c.gen.x0 + i * T, c.gen.z0 + j * T); }
        for (let k = 0; k < c.water.length; k += 2) {
          const x = c.water[k], z = c.water[k + 1];
          waterBox.min.set(x - pad, -0.1, z - pad); waterBox.max.set(x + T + pad, 0.1, z + T + pad);
          if (reflectionFrustum.intersectsBox(waterBox)) { waterVisible = true; w0x = Math.min(w0x, x - pad); w0z = Math.min(w0z, z - pad); w1x = Math.max(w1x, x + T + pad); w1z = Math.max(w1z, z + T + pad); }
        }
      }
    }
    const hidden = [];
    for (const c of loaded.values()) { hidden.push(c.mesh); if (c.coastMesh) hidden.push(c.coastMesh); }
    for (const t of sprites.values()) if (t.decal) hidden.push(t.mesh);
    if (waterVisible) {   // small things (sprites, props, units) farther than REACH from that water are left out of the reflection
      const REACH = 45;
      for (const o of scene.children) {
        if (!o.visible || !o.geometry || !o.isMesh || o.userData.propRun) continue;   // prop batches (render/prop_batch.js) hold props from everywhere in view
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 30) continue;
        const { x, z } = o.position;
        if (x < w0x - REACH || x > w1x + REACH || z < w0z - REACH || z > w1z + REACH) hidden.push(o);
      }
    }
    waterEffects.capture(camera, time, waterVisible, hidden);
  }
  // castle terraces (Z4h): the raised tops, cliff rims, land bridges and cliff faces of every drawn castle as real 3D
  // (src/castle_height.js); built again only when a castle's levels change. Things standing in a castle are lifted to
  // the ground height under them and depth tested, so a cliff hides what is behind it.
  let terrain = [], heightSig = '';
  const terrainTex = new Map();
  const CASTLE_NEAR = 30;   // units round a castle's box where things are depth tested against its terraces
  function buildTerrain(cw, art) {
    for (const m of terrain) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    terrain = [];
    const H = art?.levelHeight ?? 6, field = createHeightField(cw, { levelHeight: H });
    setHeightField(field);
    for (const c of field.list) {
      const pieces = terrainPieces(c, H);
      for (const [kind, quads] of Object.entries(pieces)) {
        if (!quads.length) continue;
        const P = art?.pieces?.[kind] || {}, tile = P.tile || 8;
        const pos = new Float32Array(quads.length * 12), uv = new Float32Array(quads.length * 8), shade = new Float32Array(quads.length * 4), idx = [];
        const fade = quads.some(f => f.alpha), alpha = fade ? new Float32Array(quads.length * 4) : null;   // see-through edges (footFade)
        quads.forEach((f, k) => {
          const sh = (P.gain ?? 1) * (f.shade ?? (kind !== 'face' && kind !== 'rampFace' ? 1 : f.side === 'E' ? (P.shadeEast ?? 0.7) : (P.shadeSouth ?? 0.88)));   // gain: lifts a dark texture
          f.q.forEach(([x, y, z], v) => {
            pos.set([x, y, z], k * 12 + v * 3);
            // tops tile by ground position; faces by their run along the edge and height
            // (a cliff face, pieces.face.span: one painted cliff strip every span units along the edge, mirrored on east faces
            // like the island's cliff art, and once up each level)
            // uvw: a piece's own texture position in world units (land bridge steps and parapets, castle_height.js)
            uv.set(f.uvw ? [f.uvw[v][0] / (tile * (P.aspect ?? 1)), f.uvw[v][1] / tile] : f.side ? (P.span ? [(f.side === 'E' ? -z : x) / P.span, y / H] : [(f.side === 'E' ? z : x) / tile, y / tile]) : [x / (tile * (P.aspect ?? 1)), z / tile], k * 8 + v * 2);
            shade[k * 4 + v] = sh;
            if (alpha) alpha[k * 4 + v] = f.alpha ? f.alpha[v] : 1;
          });
          const b = k * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.setAttribute('shade', new THREE.BufferAttribute(shade, 1));
        if (alpha) geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
        geo.setIndex(idx);
        const file = P.texture || 'art/ground/dirt.jpg';
        // the mesh joins the scene once its texture is in (never drawn black with an empty one)
        const cached = terrainTex.get(file);
        const ready = cached instanceof Promise ? cached : cached ? Promise.resolve(cached) : loadTex(file).then(t => { t.wrapS = P.span || P.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.wrapT = P.mirror ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; terrainTex.set(file, t); return t; });
        if (!cached) terrainTex.set(file, ready);
        const tex = cached && !(cached instanceof Promise) ? cached : null;
        const mesh = new THREE.Mesh(geo, terraceMaterial(tex, P.tint || '#ffffff', { fade }));
        mesh.renderOrder = fade ? -0.85 : -0.9;   // after the island ground (-1), before the town decals and every sprite
        mesh.frustumCulled = false;
        mesh.visible = shown && !!tex;
        scene.add(mesh); terrain.push(mesh);
        if (!tex) ready.then(t => { mesh.material.uniforms.uMap.value = t; if (terrain.includes(mesh)) mesh.visible = shown; }).catch(e => console.error('Castle ground texture:', file, e));
      }
    }
    propAt = null;
  }
  // a thing in a castle: lifted to the ground height at its spot and depth tested against the terraces (with its depth
  // taken as an upright card at its feet, pulled toward the camera by pull so its own bottom edge is not cut)
  function liftThing(t, x, z, pull) {
    if (!t || !nearCastle(x, z, CASTLE_NEAR)) return t;
    const h = groundY(x, z), mat = t.mesh.material;
    if (h) { t.mesh.position.y += h; for (const e of t.extras) e.position.y += h; for (const l of t.lights) l.pos.y += h; }
    if (mat?.uniforms?.uDepthAt) {
      mat.depthTest = true;
      if (t.decal) mat.uniforms.uDepthAt.value.set(x, h, z, 0);   // flat on the ground: its own depth is right
      else mat.uniforms.uDepthAt.value.set(x, h, z, pull);
    }
    if (!t.decal) t.updateScreen?.();
    t.lift = h;
    return t;
  }
  let waterSig = '';
  function setTowns(list) {
    towns = list; propAt = null;
    const hs = (list.castleWater || []).map(g => `${g.id}:${g.x},${g.z}:${g.level}:${g.use}`).join('|') + JSON.stringify(list.castleArt || null);
    if (hs !== heightSig) { heightSig = hs; buildTerrain(list.castleWater || [], list.castleArt); for (const k of [...sprites.keys()]) if (k.startsWith('town:')) removeThing(k); }
    // castle moats (Z4): painted as real water; the ground chunks under a castle are painted again when they change
    const cw = list.castleWater || [], sig = cw.map(g => `${g.id}:${g.x},${g.z}:${g.use.length}:${[...g.use].filter(ch => ch === 'm').length}`).join('|');
    if (sig === waterSig || !cfg.paint?.enabled) return;
    waterSig = sig;
    createPaint(world, cfg.paint).setExtraWater(cw);
    extraWater = cw; workerEpoch++; asked.clear();   // the worker paints with the same moats; what it was building is stale
    if (chunkWorker) try { chunkWorker.postMessage({ type: 'water', list: cw }); } catch (e) { chunkWorkerOff(e); }
    for (const [key, c] of [...loaded]) if (cw.some(g => { const h = (g.n / 2 + 1) * g.cell; return c.gen.x0 < g.x + h && c.gen.x0 + S > g.x - h && c.gen.z0 < g.z + h && c.gen.z0 + S > g.z - h; })) dropChunk(key);
  }
  // war 8a (render/hall_channel_fx.js): the thing drawing a prop by its key ('town:' + town_props key), and a new
  // thing for an art name the caller owns (added to the scene and disposed by the caller)
  const thingAt = key => sprites.get(key) || null, artThing = p => { const t = makeThing(p) || null; return t ? liftThing(t, p.x, p.z, t.decal ? 0 : pullOf(t)) : t; };
  // 2026-11-19: a gatehouse a train runs through goes see-through black while a car is under it, with the wall that runs
  // on through its gate cells (castle gates, the city's railway gate). cars: [[x, z]] from render/rail_track.js carSpots
  const GATE_FADE = { reach: 9, opacity: 0.5, dark: 1, rate: 6 }, white = new THREE.Color(1, 1, 1), black = new THREE.Color(0, 0, 0);
  // perf 2026-12-03: the gates are picked out once per change of the things (it read the name of every thing on the
  // island each frame). spritesVer counts every thing added or removed.
  let gatesVer = -1; const gates = [];
  function fadeGates(cars, dt) {
    if (gatesVer !== spritesVer) { gatesVer = spritesVer; gates.length = 0; for (const [k, t] of sprites) if (k.endsWith(':cgate') || k.includes(':cwg:') || k === 'rail-gate') gates.push(t); }
    for (const t of gates) {
      if (!t.at || !t.mesh?.material?.uniforms?.uOpacity) continue;
      const near = cars.some(([x, z]) => Math.hypot(x - t.at[0], z - t.at[1]) < GATE_FADE.reach);
      const f = t.gateFade = Math.max(0, Math.min(1, (t.gateFade || 0) + (near ? 1 : -1) * GATE_FADE.rate * dt));
      if (!f && !t.gateFaded) continue;
      t.gateFaded = f > 0;
      const u = t.mesh.material.uniforms;
      batch?.touch(t);   // a batched gate shows the fade at once (render/prop_batch.js)
      u.uOpacity.value = 1 - (1 - GATE_FADE.opacity) * f;
      u.uTint.value.copy(white).lerp(black, GATE_FADE.dark * f);
    }
  }
  let spans = null;   // P7 swing bridges: each bridge's drawn line (render/swing_bridge_fx.js draws the pier and the turning deck on it)
  const bridges = () => spans ||= bridgeSpans(world, cfg.paint?.bridge, cfg.paint?.enabled ? createPaint(world, cfg.paint).waterAt : null);
  return { update, bridges, spotsInView: () => shownSpots, setTowns, captureWater, thingAt, fadeGates, artThing, waterStats: () => waterEffects?.stats(), chunkStats: () => ({ ...chunkStats, on: !!chunkWorker, waiting: asked.size }), things: () => list, lights: () => list.flatMap(t => t.lights), chunks: () => loaded.size };
}
