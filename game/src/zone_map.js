// Campaign zones on the World map (Z3, 2026-11-19; labels reworked 2026-12-01, mock zone_labels_mock_r6.jpg): hand-inked
// borders between the six zones, a held zone washed and edged in its holder's colour, each zone's name as painted map
// lettering with the holder's crest stamped on a paper seal under it (an empty ring when nobody holds it), the castles
// you know and the goal row. The zone's status (holder, your towns of the cap) is in the map's hover plaque. A rival's part shows only what your clan has discovered: a rival town counts once
// its ground is discovered, a rival castle likewise. A zone where you have a town uses the true holder (you know
// whether you hold it). Pure helpers first (Node tested, tools/test_zone_map.mjs); drawing needs a canvas.
import { createCampaignZones } from './sim/campaign_zones.js';
import { mapTint } from './rail_map.js';

export const ZONE_YOU = '#e2b84a';
const STEP = 50;

// what the player's clan knows of each zone
//   -> { rows: [{ id, name, holder, mine, cap, status, text, color, faction, at }], castles: [{ x, z, mine, name, color }], zoneAt(x, z), goal: { held, need, near, text } }
export function zoneMapState({ rules, world, settlements, clans, clan, castleSpots = null, known = () => true }) {
  if (!rules?.zones?.length || !world) return null;
  const live = id => !!clans?.[id];
  const all = createCampaignZones({ rules, world, settlements: () => settlements, isClan: live });
  const cap = rules.townCap ?? 2, nameOf = id => clans?.[id]?.name || 'a rival clan';
  const rows = all.zones().map(z => {
    const towns = all.townsIn(z.id).filter(s => s.owner != null && live(s.owner));
    const mine = towns.filter(s => s.owner === clan).length;
    const seen = towns.filter(s => s.owner === clan || known(s.x, s.z));
    const owners = mine ? new Set(towns.map(s => s.owner)) : new Set(seen.map(s => s.owner));   // with a town there you know the truth
    const holder = owners.size === 1 ? [...owners][0] : null;
    const status = holder === clan ? 'you' : holder ? 'rival' : owners.size > 1 ? 'contested' : zoneKnown(world, all, z.id, known) ? 'free' : 'unknown';
    const text = status === 'you' ? 'Held by you' : status === 'rival' ? `Held by the ${nameOf(holder)}` : status === 'contested' ? 'Contested' : status === 'free' ? 'Free' : 'No towns known';
    return { id: z.id, name: z.name, holder, mine, cap, status, text, color: status === 'you' ? ZONE_YOU : status === 'rival' ? clans?.[holder]?.color || '#888888' : null, faction: holder ? clans?.[holder]?.faction || null : null, at: z.labelAt || null };
  });
  // castles: the spots where a clan's castle stands (a settlement with castle), yours always, a rival's once discovered
  const castles = Object.values(settlements || {}).filter(s => s.castle && Number.isFinite(s.x) && s.owner != null && (s.owner === clan || known(s.x, s.z)))
    .map(s => ({ x: s.x, z: s.z, mine: s.owner === clan, zone: all.zoneAt(s.x, s.z), name: s.owner === clan ? 'Your castle' : `${nameOf(s.owner).replace(/ clan$/, '')} castle`, color: s.owner === clan ? ZONE_YOU : clans?.[s.owner]?.color || '#888888' }));
  const need = rules.siege?.zonesNeeded ?? 4, held = all.held(clan);
  const near = castles.some(c => !c.mine && held.some(z => z === c.zone || all.touches(z, c.zone)));
  return { rows, castles, zoneAt: all.zoneAt, goal: { held: held.length, need, near, total: rows.length, text: `Hold ${need} of ${rows.length} zones, one next to a rival castle` } };
}
// has the clan seen a fair part of a zone (a third of its sampled land)? Then no known town reads as Free
function zoneKnown(world, zones, id, known) {
  let n = 0, k = 0;
  for (let z = 250; z < world.size.h; z += 500) for (let x = 250; x < world.size.w; x += 500) if (zones.zoneAt(x, z) === id) { n++; if (known(x, z)) k++; }
  return n > 0 && k * 3 >= n;
}

// --- drawing ----------------------------------------------------------------------------------------------------
const grids = new WeakMap();
// the zone of every STEP cell and the border segments between zones, worked out once per world;
// a segment is [x0, z0, x1, z1, zone index on one side, zone index on the other, normal x, normal z] (normal points to the other side)
function zoneGrid(world, rules) {
  if (grids.has(world)) return grids.get(world);
  const zones = createCampaignZones({ rules, world }), ids = zones.zones().map(z => z.id);
  const w = Math.ceil(world.size.w / STEP), h = Math.ceil(world.size.h / STEP), cells = new Int8Array(w * h).fill(-1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cells[j * w + i] = ids.indexOf(zones.zoneAt((i + 0.5) * STEP, (j + 0.5) * STEP));
  const segs = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = cells[j * w + i], e = i + 1 < w ? cells[j * w + i + 1] : -1, s = j + 1 < h ? cells[(j + 1) * w + i] : -1;
    if (a >= 0 && e >= 0 && a !== e) segs.push([(i + 1) * STEP, j * STEP, (i + 1) * STEP, (j + 1) * STEP, a, e, 1, 0]);
    if (a >= 0 && s >= 0 && a !== s) segs.push([i * STEP, (j + 1) * STEP, (i + 1) * STEP, (j + 1) * STEP, a, s, 0, 1]);
  }
  const g = { ids, w, h, cells, segs, wash: null, key: null };
  grids.set(world, g);
  return g;
}
// the map's darker inks for the clan colours (a held zone's wash and edge band); other colours are used as they are
const DEEP = { [ZONE_YOU]: '#9a6412', '#b02424': '#8e2418', '#7a3fb0': '#5a2c7e' };
const deep = c => DEEP[c] || c;
// borders wander a little like a hand-inked line: a smooth offset of every border point, the same for both sides
const wobble = (x, z) => [x + 38 * Math.sin(z * 0.0047 + x * 0.0011) + 18 * Math.sin(z * 0.013 + 1.7), z + 38 * Math.sin(x * 0.0043 + z * 0.0009 + 2.1) + 18 * Math.sin(x * 0.012 + 0.4)];
// under the map marks: a held zone's colour washing in from its edge, a band of that colour inside the border, and the
// inked border itself, clipped to the land
// plain: the old pale dashed line with no wobble (the dimmed home-choosing map)
export function drawZoneGround(ctx, world, rules, zs, project, { plain = false } = {}) {
  if (!zs || !world.coast?.length) return;
  const g = zoneGrid(world, rules);
  const col = g.ids.map(id => { const r = zs.rows.find(x => x.id === id); return r?.color ? deep(r.color) : null; });
  const key = col.join('|');
  if (g.key !== key) {   // the wash, worked out once per holder change on the coarse grid: each held zone's colour, eaten from the middle out
    g.wash ||= Object.assign(document.createElement('canvas'), { width: g.w, height: g.h });
    const wc = g.wash.getContext('2d'); wc.clearRect(0, 0, g.w, g.h);
    const one = Object.assign(document.createElement('canvas'), { width: g.w, height: g.h }), o = one.getContext('2d');
    const mask = Object.assign(document.createElement('canvas'), { width: g.w, height: g.h }), m = mask.getContext('2d');
    col.forEach((c, k) => {
      if (!c) return;
      m.clearRect(0, 0, g.w, g.h); m.fillStyle = '#000';
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) if (g.cells[j * g.w + i] === k) m.fillRect(i, j, 1, 1);
      o.clearRect(0, 0, g.w, g.h); o.globalCompositeOperation = 'source-over'; o.drawImage(mask, 0, 0);
      o.globalCompositeOperation = 'source-in'; o.fillStyle = c; o.fillRect(0, 0, g.w, g.h);
      o.globalCompositeOperation = 'destination-out'; o.filter = 'blur(6px)'; o.drawImage(mask, 0, 0); o.filter = 'none';
      o.globalCompositeOperation = 'source-over'; wc.drawImage(one, 0, 0);
    });
    g.key = key;
  }
  ctx.save();
  ctx.beginPath(); world.coast.forEach(([x, z], i) => { const p = project(x, z); i ? ctx.lineTo(p.px, p.py) : ctx.moveTo(p.px, p.py); }); ctx.closePath(); ctx.clip();
  if (col.some(Boolean)) {
    const a = project(0, 0), b = project(g.w * STEP, g.h * STEP);
    ctx.globalAlpha = 0.6; ctx.imageSmoothingEnabled = true; ctx.drawImage(g.wash, a.px, a.py, b.px - a.px, b.py - a.py); ctx.globalAlpha = 1;
  }
  if (plain) {
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(250,240,210,0.9)'; ctx.setLineDash([7, 5]); ctx.beginPath();
    for (const [x0, z0, x1, z1] of g.segs) { const p = project(x0, z0), q = project(x1, z1); ctx.moveTo(p.px, p.py); ctx.lineTo(q.px, q.py); }
    ctx.stroke(); ctx.setLineDash([]); ctx.restore(); return;
  }
  const pt = (x, z) => { const [u, v] = wobble(x, z); return project(u, v); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  col.forEach((c, k) => {   // the holder's band just inside the line
    if (!c) return;
    ctx.beginPath();
    for (const [x0, z0, x1, z1, A, B, nx, nz] of g.segs) {
      if (A !== k && B !== k) continue;
      const s = (A === k ? -1 : 1) * 4.5, p = pt(x0, z0), q = pt(x1, z1);
      ctx.moveTo(p.px + nx * s, p.py + nz * s); ctx.lineTo(q.px + nx * s, q.py + nz * s);
    }
    ctx.lineWidth = 6; ctx.strokeStyle = c; ctx.globalAlpha = 0.8; ctx.stroke(); ctx.globalAlpha = 1;
  });
  const trace = () => { ctx.beginPath(); for (const [x0, z0, x1, z1] of g.segs) { const p = pt(x0, z0), q = pt(x1, z1); ctx.moveTo(p.px, p.py); ctx.lineTo(q.px, q.py); } };
  trace(); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(238,222,184,.5)'; ctx.stroke();   // a pale paper edge under the ink
  ctx.setLineDash([12, 4, 2, 4]); trace(); ctx.lineWidth = 2.8; ctx.strokeStyle = 'rgba(30,17,8,.92)'; ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}
// castle mark (2026-11-23, replaces the black box): an engraved keep in the sea-chart manner of the capital's wheel, ink
// with brass edges on a stone base, a pennant in the clan's colour, the name in the map serif beside it
function castleMark(ctx, px, py, c) {
  const u = 1, BRASS = '#d9b56a', INK = 'rgba(18,11,7,.95)';
  ctx.save(); ctx.translate(px, py); ctx.lineJoin = 'round';
  const roof = (y0, hw, h) => { ctx.beginPath();
    for (let i = 0; i <= 12; i++) { const t = i / 12, lift = Math.abs(t - 0.5) ** 3 * 8 * 1.2 * u; ctx.lineTo(-hw + 2 * hw * t, y0 - lift); }
    ctx.lineTo(hw * 0.45, y0 - h); ctx.lineTo(-hw * 0.45, y0 - h); ctx.closePath(); ctx.fillStyle = BRASS; ctx.fill(); ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = INK; ctx.strokeStyle = BRASS; };
  ctx.shadowColor = 'rgba(8,5,3,.7)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
  ctx.fillStyle = INK; ctx.strokeStyle = BRASS; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-8, 7); ctx.lineTo(8, 7); ctx.lineTo(6, 2.5); ctx.lineTo(-6, 2.5); ctx.closePath(); ctx.fill(); ctx.stroke();   // stone base
  ctx.shadowColor = 'transparent';
  ctx.fillRect(-4.6, -1, 9.2, 3.6); ctx.strokeRect(-4.6, -1, 9.2, 3.6); roof(-0.8, 7.2, 2);
  ctx.fillRect(-3.2, -5, 6.4, 3); ctx.strokeRect(-3.2, -5, 6.4, 3); roof(-4.8, 5.2, 1.8);
  ctx.fillRect(-1.9, -8.6, 3.8, 2.6); roof(-8.4, 3.6, 1.8);
  ctx.fillStyle = 'rgba(255,200,110,.9)'; ctx.fillRect(-0.6, 0, 1.2, 1.6); ctx.fillRect(-0.5, -4, 1, 1.2);   // lit windows
  // pennant in the clan colour
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -19); ctx.stroke();
  ctx.fillStyle = mapTint(c.color, 0.28); ctx.strokeStyle = INK; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(0.5, -19.5); ctx.lineTo(15, -17.6); ctx.lineTo(11, -15.6); ctx.lineTo(15, -13.4); ctx.lineTo(0.5, -12.8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.font = '600 12px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,17,14,0.9)'; ctx.strokeText(c.name, 13, 0.5);
  ctx.fillStyle = '#f3e9cf'; ctx.fillText(c.name, 13, 0.5);
  ctx.restore();
}
// --- zone names: painted lettering and crest seals ---
// a clan's painted crest (assets/ui/crests/<faction>_96.png), loaded once; onReady redraws the map when one arrives
const crestImgs = {}, cache = new Map();
function crestImg(faction, onReady) {
  if (!faction || typeof Image === 'undefined') return null;
  if (!(faction in crestImgs)) { const i = new Image(); crestImgs[faction] = null; i.onload = () => { crestImgs[faction] = i; cache.clear(); onReady?.(); }; i.src = `../assets/ui/crests/${faction}_96.png`; }
  return crestImgs[faction];
}
// the crest's own shape in one ink colour
function stamp(img, color) {
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}
let grain = null;   // speckles eaten out of the ink, so names and seals look printed and worn
function grainPattern(x) {
  if (!grain) {
    grain = Object.assign(document.createElement('canvas'), { width: 160, height: 160 });
    const g = grain.getContext('2d'), d = g.createImageData(160, 160);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 3; i < d.data.length; i += 4) { const v = rnd(); d.data[i] = v > 0.86 ? 200 : v > 0.7 ? 70 : 0; }
    g.putImageData(d, 0, 0);
  }
  return x.createPattern(grain, 'repeat');
}
// paint w x h css pixels on a fresh canvas at the map's pixel ratio, wear it, and keep it under key
function inked(key, dpr, w, h, paint) {
  const k = `${key}|${dpr}|${w}|${h}`;
  if (cache.has(k)) return cache.get(k);
  const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * dpr), height: Math.ceil(h * dpr) }), s = c.getContext('2d');
  s.setTransform(dpr, 0, 0, dpr, 0, 0); paint(s);
  s.globalCompositeOperation = 'destination-out'; s.fillStyle = grainPattern(s); s.fillRect(0, 0, w, h);
  if (cache.size > 80) cache.clear();
  cache.set(k, c);
  return c;
}
// over the map marks: each zone's name, its seal, and the castles you know
// The seal sits at the left end of the name; a name and its seal fade almost out under the cursor so marks beneath show.
export function drawZoneLabels(ctx, zs, project, { scale = 0.08, onReady, hover = null } = {}) {
  if (!zs) return;
  const dpr = ctx.getTransform().a || 1, size = Math.round(Math.max(17, Math.min(34, 300 * scale)));
  ctx.save();
  for (const r of zs.rows) {
    if (!r.at) continue;
    const p = project(r.at[0], r.at[1]), text = r.name.toUpperCase(), ls = size * 0.2, font = `700 ${size}px Lantern, Georgia, serif`;
    ctx.font = font; ctx.letterSpacing = `${ls.toFixed(1)}px`;
    const tw = ctx.measureText(text).width, bw = Math.ceil(tw + size * 1.4), bh = Math.ceil(size * 2);
    ctx.letterSpacing = '0px';
    const R = Math.round(size * 0.78), gap = 3, nx = p.px + (R + gap) / 2, sx = nx - tw / 2 - gap - R;   // name centre, seal centre
    const near = hover && hover.px > sx - R - 6 && hover.px < nx + tw / 2 + 6 && hover.py > p.py - Math.max(R, size * 0.6) - 6 && hover.py < p.py + Math.max(R, size * 0.6) + 6;
    ctx.globalAlpha = near ? 0.15 : 1;
    const name = inked(`name:${text}:${size}`, dpr, bw, bh, s => {   // spaced capitals in sumi ink on a tight paper knockout, struck twice a hair apart
      const x = bw / 2 + ls / 2, y = bh / 2;
      s.font = font; s.letterSpacing = `${ls.toFixed(1)}px`; s.textAlign = 'center'; s.textBaseline = 'middle'; s.lineJoin = 'round';
      s.save(); s.filter = 'blur(2px)'; s.strokeStyle = 'rgba(236,218,176,.75)'; s.lineWidth = size * 0.38; s.strokeText(text, x, y); s.restore();
      s.strokeStyle = 'rgba(238,220,178,.95)'; s.lineWidth = Math.max(2, size * 0.12); s.strokeText(text, x, y);
      s.fillStyle = '#1e1008'; s.fillText(text, x, y);
      s.globalAlpha = 0.5; s.fillStyle = '#3a1d0c'; s.fillText(text, x + 0.7, y + 0.6);
    });
    ctx.drawImage(name, nx - bw / 2, p.py - bh / 2, bw, bh);
    const cy = p.py, img = crestImg(r.faction, onReady);
    if (img) {   // the holder's mon stamped in its ink on a paper seal
      const ink = deep(r.color || '#444'), d = R * 2 + 12;
      const seal = inked(`seal:${r.faction}:${ink}:${R}`, dpr, d, d, s => {
        const c = R + 6, st = stamp(img, ink);
        s.save(); s.shadowColor = 'rgba(12,7,3,.7)'; s.shadowBlur = 5; s.shadowOffsetY = 2;
        s.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * Math.PI * 2, rr = R * (1 + 0.035 * Math.sin(i * 7.3) + 0.02 * Math.sin(i * 3.1)); s.lineTo(c + Math.cos(t) * rr, c + Math.sin(t) * rr); }
        s.closePath(); s.fillStyle = '#e9d8ad'; s.fill(); s.restore();
        s.strokeStyle = 'rgba(90,60,30,.6)'; s.lineWidth = 1; s.stroke();
        s.globalAlpha = 0.3; s.filter = 'blur(1px)'; s.drawImage(st, c - R * 0.86, c - R * 0.86, R * 1.72, R * 1.72);
        s.filter = 'none'; s.globalAlpha = 0.95; s.drawImage(st, c - R * 0.8, c - R * 0.8, R * 1.6, R * 1.6);
      });
      ctx.drawImage(seal, sx - d / 2, cy - d / 2, d, d);
    } else {   // nobody holds it (or a crest still loading): an empty ring, red-brown when contested
      ctx.save(); ctx.setLineDash([4, 3]); ctx.lineWidth = 2.2; ctx.strokeStyle = r.status === 'contested' ? 'rgba(140,36,20,.9)' : 'rgba(30,16,8,.8)';
      ctx.shadowColor = 'rgba(238,220,178,.9)'; ctx.shadowBlur = 3;
      ctx.beginPath(); ctx.arc(sx, cy, R * 0.75, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  for (const c of zs.castles) { const p = project(c.x, c.z); castleMark(ctx, p.px, p.py, c); }
  ctx.restore();
}
// fixed on the map's corner: the goal row with its bar
export function drawZoneGoal(ctx, zs, gx, gy) {
  if (!zs) return;
  const g = zs.goal, prog = `${Math.min(g.held, g.need)} of ${g.need}`;
  ctx.save();
  ctx.font = '600 13px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const gw = ctx.measureText(g.text).width + 120;
  ctx.fillStyle = 'rgba(20,17,14,0.9)'; ctx.strokeStyle = 'rgba(214,180,90,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(gx, gy, gw, 44, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f3e9cf'; ctx.fillText(g.text, gx + 12, gy + 18); ctx.fillStyle = ZONE_YOU; ctx.textAlign = 'right'; ctx.fillText(prog, gx + gw - 12, gy + 18);
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(gx + 12, gy + 28, gw - 24, 6);
  ctx.fillStyle = ZONE_YOU; ctx.fillRect(gx + 12, gy + 28, (gw - 24) * Math.min(1, g.held / Math.max(1, g.need)), 6);
  ctx.restore();
}
