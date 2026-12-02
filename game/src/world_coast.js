// Biome bank ribbons follow shared terrain fillets: broad sea coast and smaller
// lake/river banks. Upright cliffs and crossing/harbor approaches stay separate.
import { terrainAt } from './sim/world_data.js';

import { oceanTopology, shorelineTopology } from './sim/shoreline.js';
export const seaContours = world => oceanTopology(world).loops;
const key = p => p.join(',');
const unit = (x, z) => { const d = Math.hypot(x, z) || 1; return [x / d, z / d]; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function sampleLoop(loop, cfg, corners) {
  // Shared circular fillets have enough radius for the bank. Unrounded corners
  // keep mitered offsets joined before subdivision so their bands cannot fold.
  const nodes = loop.filter((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.001;
  });
  let length = 0;
  const joined = [];
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i], prev = nodes[(i + nodes.length - 1) % nodes.length], next = nodes[(i + 1) % nodes.length];
    const incoming = unit(p[0] - prev[0], p[1] - prev[1]), outgoing = unit(next[0] - p[0], next[1] - p[1]);
    const corner = corners.get(key(p));
    if (corner) {
      const R = corner.radius, sign = corner.convex ? 1 : -1;
      const entry = [p[0] - incoming[0] * R, p[1] - incoming[1] * R];
      const center = [entry[0] - incoming[1] * sign * R, entry[1] + incoming[0] * sign * R];
      const angle = Math.atan2(entry[1] - center[1], entry[0] - center[0]);
      const count = Math.max(2, Math.ceil(Math.PI * R / (2 * cfg.sampleStep)));
      for (let j = 0; j <= count; j++) {
        const t = angle + sign * Math.PI / 2 * j / count, nx = -Math.cos(t) * sign, nz = -Math.sin(t) * sign;
        joined.push({ p: [center[0] + Math.cos(t) * R, center[1] + Math.sin(t) * R], offset: [nx, nz] });
      }
    } else {
      const tangent = unit(incoming[0] + outgoing[0], incoming[1] + outgoing[1]);
      const normal = [-tangent[1], tangent[0]];
      const miter = Math.min(cfg.miterLimit, 1 / Math.max(0.1, normal[0] * -outgoing[1] + normal[1] * outgoing[0]));
      joined.push({ p, offset: normal.map(v => v * miter) });
    }
  }
  const out = [];
  for (let i = 0; i < joined.length; i++) {
    const a = joined[i], b = joined[(i + 1) % joined.length], d = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
    const count = Math.max(1, Math.ceil(d / cfg.sampleStep));
    for (let j = 0; j < count; j++) {
      const t = j / count, offset = [0, 1].map(k => a.offset[k] + (b.offset[k] - a.offset[k]) * t);
      out.push({ p: [0, 1].map(k => a.p[k] + (b.p[k] - a.p[k]) * t), normal: unit(...offset), miter: Math.hypot(...offset), s: length + d * t });
    }
    length += d;
  }
  // An integer number of repeats closes each island without a texture phase jump.
  return { points: out, length, period: length / Math.max(1, Math.round(length / cfg.length)) };
}

// the drawn shore as sampled points { p, normal (toward the land), s } per loop, fillets and all (ships S6b: the landable
// shore line, src/landing_shore.js, lies on the same edge the beach strips do)
export function coastSamples(world, cfg = { sampleStep: 3, miterLimit: 1.5, inland: { enabled: true } }) {
  const topology = cfg.inland?.enabled ? shorelineTopology(world) : oceanTopology(world);
  return topology.loops.map(loop => sampleLoop(loop, cfg, topology.corners));
}
export function createCoastline(world, cfg, paint, chunkSize) {
  const topology = cfg.inland?.enabled ? shorelineTopology(world) : oceanTopology(world);
  const loops = topology.loops.map(loop => sampleLoop(loop, cfg, topology.corners)), bins = new Map();
  function sizes(v) {
    if (!cfg.inland?.enabled || !topology.inland) return [cfg.landWidth, cfg.waterWidth];
    let sea = 0, wet = 0;
    // Local tangent samples feather the sea-to-river width at mouths. Samples
    // that land on shore are ignored so convex sea corners retain full width.
    for (const offset of [-30, -15, 0, 15, 30]) {
      const body = topology.waterKindAt(v.p[0] - v.normal[0] * 3 - v.normal[1] * offset, v.p[1] - v.normal[1] * 3 + v.normal[0] * offset);
      if (body === 'land') continue;
      wet++; if (body === 'sea') sea++;
    }
    const k = wet ? sea / wet : 1;
    return [cfg.inland.landWidth + (cfg.landWidth - cfg.inland.landWidth) * k, cfg.inland.waterWidth + (cfg.waterWidth - cfg.inland.waterWidth) * k];
  }
  for (const loop of loops) for (const v of loop.points) v.sizes = sizes(v);
  const reach = Math.max(cfg.landWidth, cfg.waterWidth) * cfg.miterLimit;
  for (const loop of loops) for (let i = 0; i < loop.points.length; i++) {
    const a = loop.points[i], next = loop.points[(i + 1) % loop.points.length];
    const b = i + 1 === loop.points.length ? { ...next, s: loop.length } : next;
    const segment = { a, b, period: loop.period };
    const loX = Math.floor((Math.min(a.p[0], b.p[0]) - reach) / chunkSize), hiX = Math.floor((Math.max(a.p[0], b.p[0]) + reach) / chunkSize);
    const loZ = Math.floor((Math.min(a.p[1], b.p[1]) - reach) / chunkSize), hiZ = Math.floor((Math.max(a.p[1], b.p[1]) + reach) / chunkSize);
    for (let z = loZ; z <= hiZ; z++) for (let x = loX; x <= hiX; x++) {
      const k = `${x},${z}`; if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push(segment);
    }
  }
  const harbors = [...(world.sites || []).filter(s => s.harbor).map(s => s.harbor), ...(world.capital?.port ? [world.capital.port] : [])];
  const crossings = cfg.inland?.enabled && topology.inland ? (world.fords || []) : [];
  const streamClear = cfg.inland?.enabled && topology.inland && paint?.streamAt && cfg.inland.streamClear != null;
  const F = paint ? new Float32Array(paint.NB) : null;
  function weights(p, normal) {
    const x = p[0] + normal[0] * cfg.biomeSample, z = p[1] + normal[1] * cfg.biomeSample;
    const code = terrainAt(world, x, z);
    if (paint) {
      paint.fieldAt(x, z, F);
      const dry = F[paint.B.dry], snow = F[paint.B.snow];
      return [Math.max(0, 1 - dry - snow), dry, snow];
    }
    return code === 'n' ? [0, 0, 1] : code === 'd' ? [0, 1, 0] : [1, 0, 0];
  }
  return {
    stats: { loops: loops.length, segments: loops.reduce((n, l) => n + l.points.length, 0), coastalChunks: bins.size },
    meshData(cx, cz) {
      const segments = bins.get(`${cx},${cz}`);
      if (!segments) return null;
      const positions = [], uvs = [], colors = [], alpha = [], indices = [], bankSizes = [];
      const x0 = cx * chunkSize, z0 = cz * chunkSize;
      const nearbyHarbors = harbors.filter(h => h.x >= x0 - reach - cfg.harborClear - cfg.clearFeather && h.x <= x0 + chunkSize + reach + cfg.harborClear + cfg.clearFeather && h.z >= z0 - reach - cfg.harborClear - cfg.clearFeather && h.z <= z0 + chunkSize + reach + cfg.harborClear + cfg.clearFeather);
      for (const { a, b, period } of segments) {
        const mid = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2], normal = unit(a.normal[0] + b.normal[0], a.normal[1] + b.normal[1]);
        const land = terrainAt(world, mid[0] + normal[0] * cfg.biomeSample, mid[1] + normal[1] * cfg.biomeSample);
        if (land === 'm' || land === 'r' || land === 'w') continue;
        const base = positions.length / 3;
        for (let row = 0; row < 3; row++) for (const v of [a, b]) {
          const d = row === 0 ? v.sizes[0] : row === 1 ? 0 : -v.sizes[1];
          const x = v.p[0] + v.normal[0] * d * v.miter, z = v.p[1] + v.normal[1] * d * v.miter;
          positions.push(x, cfg.height, z); uvs.push(v.s / period, d); bankSizes.push(...v.sizes); colors.push(...weights(v.p, v.normal));
          let clear = 1;
          for (const h of nearbyHarbors) clear = Math.min(clear, smooth(cfg.harborClear, cfg.harborClear + cfg.clearFeather, Math.hypot(h.x - x, h.z - z)));
          for (const f of crossings) clear = Math.min(clear, smooth(cfg.inland.crossingClear, cfg.inland.crossingClear + cfg.clearFeather, Math.hypot(f.x - x, f.z - z)));
          // P7 streams (2026-12-02): no beach strip where a stream's mouth cuts through the bank (inland.streamClear units
          // beyond its water edge, fading out over inland.streamFeather)
          if (streamClear) clear = Math.min(clear, smooth(cfg.inland.streamClear, cfg.inland.streamClear + (cfg.inland.streamFeather ?? cfg.clearFeather), paint.streamAt(x, z)));
          // a castle's dock and moat take over the shore they stand on (Z4): no beach strip inside a castle's box or within
          // castleClear units of it (world.castleClear, sim/castles.js)
          for (const c of world.castleClear || []) { const m = cfg.castleClear ?? 30;
            clear = Math.min(clear, smooth(m, m + cfg.clearFeather, Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ)))); }
          alpha.push(clear);
        }
        // Both faces are enabled by the material; orientation is irrelevant to lighting.
        for (let row = 0; row < 2; row++) { const j = base + row * 2; indices.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
      }
      return indices.length ? { positions: new Float32Array(positions), uvs: new Float32Array(uvs), colors: new Float32Array(colors), alpha: new Float32Array(alpha), bankSizes: new Float32Array(bankSizes), indices: new Uint32Array(indices) } : null;
    },
  };
}
