import { modeRules } from './sim/modes/index.js';
// Minimap, top right: the district turned to match the screen, with the same fog of war,
// a letter on each business (W warehouse, T teahouse, D den, C clinic, P police, H hideout, J the Shinobi dojo; on its owner's colour once seen),
// dots for units your clan can see, your businesses outlined and a box for the camera's view.
// Left-click (or drag) moves the camera there; right-click sends the selected crew there
// (Ctrl: hold there), like right-clicking the ground. Only reads the state and sends commands.
// Territory (sim/territory.js) shows as a tint in each clan's colour (a rival's once you have seen
// its business), a whole held quarter as a box. The same code draws the full game map (M,
// src/game_map.js): big = true, with layer switches (layers), hover info (onHover) and a click
// that looks there and closes it (onPick).
import { mapTerrain, createMapRaster } from './map_raster.js';
import { drawWatchMarkers } from './watch_markers.js';
import { contractMapLocation } from './contract_map_marker.js';
import { featureTip, crossingMark } from './world_features.js';
import { drawRailLines } from './rail_map.js';
import { worldTerrainCache, worldToCanvas, gridLabel, isDiscovered, drawSpotMarker } from './world_map.js';
import { drawMapSymbol } from './map_symbols.js';
import { drawHiddenPlace, drawRumourWash, hiddenTip } from './hidden_marks.js';   // hidden places (world variety P3)
import { shoreWanted, shoreLine, drawShore } from './landing_shore.js';   // ships S6b
import { makeSpotIndex } from './sim/resource_spots.js';
import { visibleSpots, spotInfo } from './resource_spot_props.js';
import {workerLocation,workerDetails} from './worker_details.js';
import { tiredCamps, drawTiredCamp } from './tired_camps.js';
import { majorBuildings, drawBuildingBadge, CITY_NAMES, edgeArrow, drawGuideArrow, robberyMarks, drawRobberyMark } from './minimap_icons.js';

const MARK = { pawnshop: 'Q', bathhouse: 'A', sake_brewery: 'K', manor: 'R', customs_house: 'U', warehouse: 'W', teahouse: 'T', shop: 'S', tenements: 'N', gambling_den: 'D', clinic: 'C', police_box: 'P', police_hq: 'P', moneylender: 'M', hideout: 'H', dojo: 'J' };
const S = Math.SQRT1_2;

export function policeMapColor(officer, clan, state) {
  const target = state.entities[officer.swing?.target || officer.execute?.target || officer.attackTarget];
  return (officer.angry?.[clan] ?? -1) > state.tick || target?.owner === clan ? '#ff4632' : '#72aaff';
}

export function createMinimap({ canvas, game, district, view, fog, heroId, clan = 'player', selected, send, big = false, world = null, resourceSpots = null, spotConfig = null, atlasConfig = null,
  layers = { territory: true, businesses: true, police: true, units: true }, onHover = null, onPick = null, overlay = null }) {
  const g = game.vision.grid(clan);
  const midX = g.minX + g.w / 2, midZ = g.minZ + g.h / 2;
  let size = canvas.clientWidth || 180, zoom = Math.max(1, size / 180);   // big map: letters and dots grow a little
  let baseScale = size / ((g.w + g.h) * S) * 1.02;
  let mapZoom = 1, islandZoom = 1, k = baseScale;   // the turned district fills the box
  let dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d');

  // the island view while the boss is out there, except in Watch the city (then the capital map, with the camera's box)
  const onIsland = () => !!world && ((game.state.entities[heroId]?.place === 'world' && !view.isCityWatch?.()) || !!view.isWarWatch?.());
  // world point <-> minimap pixel (screen right = x - z, screen down = x + z)
  // the town map's middle: the district's middle, but zoomed in it follows the camera (hero follow, pans, Home), frozen while dragging
  let cenX = midX, cenZ = midZ, dragging = false;
  const toMap = (x, z) => [size / 2 + (x - cenX - (z - cenZ)) * S * k, size / 2 + (x - cenX + (z - cenZ)) * S * k];
  const toWorld = (u, v) => {
    const a = (u - size / 2) / (S * k), b = (v - size / 2) / (S * k);
    return { x: cenX + (a + b) / 2, z: cenZ + (b - a) / 2 };
  };
  function followCamera() {
    // indoors the camera point is the room, not the street: hold the map where it was
    const cam = view.cameraXZ?.(), place = view.commandPlace?.(game.state, heroId);
    if (big || mapZoom <= 1 || !cam || dragging || (place && place !== 'street')) { if (mapZoom <= 1) { cenX = midX; cenZ = midZ; } return; }
    cenX = Math.max(g.minX, Math.min(g.minX + g.w, cam.x)); cenZ = Math.max(g.minZ, Math.min(g.minZ + g.h, cam.z));
  }

  // the map itself, one pixel per cell: ground, then buildings
  const base = mapTerrain(game,district,g);
  const img = new ImageData(g.w, g.h), cells = document.createElement('canvas');
  cells.width = g.w; cells.height = g.h;
  const cctx = cells.getContext('2d'), raster = createMapRaster(base,img.data);
  const metrics={draws:0,cellPaints:0,drawMs:0,maxDrawMs:0};

  // the same fog as the screen: never explored near black, explored dimmed and greyed
  // territory tint per cell ([r, g, b, alpha] or null), rebuilt when owners or what you have seen change
  const turfBuffer=new Float32Array(g.w*g.h*4);
  let turf = null, turfKey = null;
  const rgb = hex => { const v = parseInt(String(hex).replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  function territoryTint() {
    const t = game.territory, st = game.state;
    if (!t || !layers.territory) { const changed=turf!==null;turf=null;turfKey=null;return changed; }
    const tg = t.cellGrid(), vg = game.vision.grid(clan);
    // a rival's area shows once you have seen its business (2026-10-19 rule for owner colours)
    const shown = tg.areas.map(a => a.clan === clan || !fogOn() || vg.explored[game.vision.cellOf(a.x, a.z)] === 1);
    const key = tg.areas.map((a, i) => `${a.business}:${a.clan}:${shown[i]}`).join(',');
    if (key === turfKey) return;
    turfKey = key;
    turf = turfBuffer;
    turf.fill(0);
    const cols = tg.areas.map(a => rgb(st.clans?.[a.clan]?.color || '#888888'));
    const at = n => { const c = tg.cells[n]; return c && shown[c - 1] ? tg.areas[c - 1].clan : null; };
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
      const n = j * g.w + i, c = tg.cells[n];
      if (!c || !shown[c - 1]) continue;
      const own = tg.areas[c - 1].clan;
      // the edge of a clan's territory drawn stronger
      const edge = i === 0 || j === 0 || i === g.w - 1 || j === g.h - 1 || at(n - 1) !== own || at(n + 1) !== own || at(n - g.w) !== own || at(n + g.w) !== own;
      const k=n*4,col=cols[c-1];turf[k]=col[0];turf[k+1]=col[1];turf[k+2]=col[2];turf[k+3]=edge?.7:.22;
    }
    return true;
  }
  function paintCells() {
    const changed=territoryTint();
    if(raster.paint(g.visible,g.explored,fogOn(),turf,changed)){
      cctx.putImageData(img,0,0);metrics.cellPaints++;
    }
  }
  const fogOn = () => fog.isOn();

  // the clan holding a quarter whole, if you can tell (yours, or all its businesses seen)
  function shownHolder(q) {
    const o = game.territory.heldBy(q), vg = game.vision.grid(clan);
    return o && (o === clan || !fogOn() || q.businesses.every(id => vg.explored[game.vision.cellOf(game.state.businesses[id].x, game.state.businesses[id].z)] === 1)) ? o : null;
  }
  function dot(x, z, color, r) {
    const [u, v] = toMap(x, z);
    r *= Math.sqrt(zoom);
    ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.stroke();
  }

  // clan colours on the map (2026-12-04): everything of yours (troops, mounts, carts, ships, workers) in your clan colour,
  // rivals in theirs; colours are lifted to full brightness so a dark clan red reads on the painted map
  const tintMemo = new Map();
  function bright(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(String(hex))) return hex;   // not a plain #rrggbb: as it is
    if (!tintMemo.has(hex)) { const n = parseInt(String(hex).slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255], k = 255 / Math.max(1, ...c);
      tintMemo.set(hex, '#' + c.map(v => Math.min(255, Math.round(v * k)).toString(16).padStart(2, '0')).join('')); }
    return tintMemo.get(hex);
  }
  const clanTint = id => { const c = game.state.clans?.[id]?.color; return c ? bright(c) : null; };
  const ownerOf = e => e.owner ?? e.workerOwner ?? e.horseOwner ?? e.omnibusOwner ?? e.cartOwner;
  const reddish = hex => { if (!/^#[0-9a-f]{6}$/i.test(String(hex))) return false; const n = parseInt(String(hex).slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return r > 150 && g < 110 && b < 110; };
  // hostiles with no clan (bandits, enemy-less fallbacks): red, or amber when your own clan is red (Kuroda)
  const hostile = me => reddish(clanTint(me) || '#50d2c8') ? '#ffb020' : '#ff4632';
  function colorOf(e, me) {
    if (e.id === heroId) return ['#ffcd50', 3.4];
    const o = ownerOf(e);
    if (o === me) return [clanTint(me) || '#50d2c8', 2.4];
    if (e.worker && o && game.state.clans?.[o]?.color) return [clanTint(o), 2.2];   // a rival's worker (a civilian by type): its clan colour, not a townsman's white
    if (e.type === 'civilian' && e.folk) return ['#ffe9b0', 2.6];   // wandering folk (sim/wandering_folk.js): bigger warm paper dots, so a scene near you is noticed (2026-11-26)
    if (e.type === 'civilian') return ['#ebe8dc', 1.5];
    if (e.cop || e.owner === 'police') { const c = policeMapColor(e, me, game.state); return [c === '#ff4632' ? hostile(me) : c, 2.4]; }   // after you: the hostile colour
    if (o && o !== 'police' && o !== me && game.state.clans?.[o]?.color && !e.cop) return [clanTint(o), e.worker ? 2.2 : 2.6];   // a rival clan's units, workers and mounts
    if (e.wildlife) return (e.angry?.[me] ?? -1) > game.state.tick ? [hostile(me), 2.2] : ['#c9b48a', 1.3];   // wild animals: small tan dots, red while a boar charges you
    if (e.wild) return (e.angry?.[me] ?? -1) > game.state.tick ? [hostile(me), 2.4] : ['#ff9a46', 2.2];
    return [hostile(me), 2.6];
  }

  // Island: turned to match the camera like the city map (2026-11-19); the World map (M) stays north up.
  let islandImg = null, islandHits = [];
  // the painted atlas illustration (same file as the World map) replaces the flat terrain drawing once loaded
  let illustration = null;
  if (world && atlasConfig?.image && atlasConfig.size?.w === world.size.w && atlasConfig.size?.h === world.size.h && typeof Image !== 'undefined') {
    const img = new Image(); img.onload = () => { illustration = img; }; img.src = atlasConfig.image;
  }
  // hover text on the island markers
  const tipBox = document.createElement('div');
  tipBox.style.cssText = 'position:fixed;z-index:50;pointer-events:none;background:rgba(10,20,27,.94);color:#f3dfae;border:1px solid #6b5a38;border-radius:4px;padding:5px 8px;font:12px sans-serif;max-width:230px;display:none';
  document.body.appendChild(tipBox);
  const plain = t => String(t ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  canvas.addEventListener('mousemove', e => {
    {   // the gold edge arrows say what they point to, on both minimaps
      const r = canvas.getBoundingClientRect(), mx = (e.clientX - r.left) * size / r.width, my = (e.clientY - r.top) * size / r.height;
      const g = guideHits.find(h => (h[0] - mx) ** 2 + (h[1] - my) ** 2 < h[2] * h[2]);
      if (g) {
        tipBox.innerHTML = `<b>${plain(g[3])}</b>` + (g[4] ? `<div>${plain(g[4])}</div>` : '') + '<div>This way</div>';
        tipBox.style.left = `${e.clientX - 250}px`; tipBox.style.top = `${e.clientY + 14}px`; tipBox.style.display = 'block'; return;
      }
    }
    const island = onIsland();
    if (!island && onHover) { tipBox.style.display = 'none'; return; }   // the big map has its own hover card
    if (!island) {   // city minimap: a building's name
      const b = businessAt(e), nm = b && (b.kind === 'bandit_camp' ? 'Bandit camp' : CITY_NAMES[b.kind]);
      if (!nm) { tipBox.style.display = 'none'; return; }
      const own = b.owner && b.owner === clan ? 'Yours' : '';
      tipBox.innerHTML = `<b>${nm}</b>${own ? `<div>${own}</div>` : ''}`;
      tipBox.style.left = `${e.clientX - 250}px`; tipBox.style.top = `${e.clientY + 14}px`; tipBox.style.display = 'block'; return;
    }
    const r = canvas.getBoundingClientRect(), mx = (e.clientX - r.left) * size / r.width, my = (e.clientY - r.top) * size / r.height;
    let best = null, bd = Infinity;
    for (const h of islandHits) { const d = (h[0] - mx) ** 2 + (h[1] - my) ** 2; if (d < h[2] * h[2] && d < bd) { bd = d; best = h; } }
    if (!best) { tipBox.style.display = 'none'; return; }
    const w=best[3]==='worker'?best[4]:null,detail=w?workerDetails(w,spotIndex):null;
    const bld=best[3]==='building'?best[4]:null;
    const t = bld ? {title:bld.name,lines:[bld.town,bld.owner&&bld.owner===clan?'Yours':'']} : w ? {title:`Worker ${w.id}`,lines:[detail.cargo?`Carrying ${detail.cargo} ${detail.resource}`:detail.harvesting?`Harvesting ${detail.resource}, ${detail.left}s remaining`:'Working / travelling',w.status || '']} : best[3] === 'spot' ? spotInfo(best[4], game.state.frontier?.spots?.[best[4].id]) : featureTip(best[3], best[4], best[5]);
    tipBox.innerHTML = `<b>${t.title}</b>` + t.lines.map(l => `<div>${l}</div>`).join('');
    tipBox.style.left = `${e.clientX - 250}px`; tipBox.style.top = `${e.clientY + 14}px`; tipBox.style.display = 'block';
  });
  canvas.addEventListener('mouseleave', () => { tipBox.style.display = 'none'; });
  const ISLAND_SPAN = 450;   // units from the middle of the minimap to its edge
  // the island window pages (2026-11-10): it stays put until the camera nears an edge, then recentres on the camera
  let islandC = null;
  function islandCentre() {
    const me = game.state.entities[heroId], cam = view.cameraXZ?.() || me, half = ISLAND_SPAN / islandZoom;
    if (!islandC || Math.abs(cam.x - islandC.x) > half * 0.85 || Math.abs(cam.z - islandC.z) > half * 0.85) {
      const w = world.size || {}, m = half * 0.5;   // keep the window within half a window of the island
      islandC = { x: Math.max(-m, Math.min((w.w ?? cam.x) + m, cam.x)), z: Math.max(-m, Math.min((w.h ?? cam.z) + m, cam.z)) };
    }
    return islandC;
  }
  const spotIndex = resourceSpots ? makeSpotIndex(resourceSpots) : null;
  // castles (2026-11-20): the real castle ground from its town grid (sim/frontier/castle.js), one pixel a cell:
  // moat and harbour water, the yard, inner and keep terraces, land bridges, walls, gates, the dock and buildings.
  // Kept per castle and redrawn only when its grid changes (a wall broken or rebuilt)
  const CASTLE_COL = { water: [52, 92, 118], wall: [52, 46, 40], gate: [128, 88, 50], pier: [160, 122, 72], building: [92, 74, 56], ramp: [138, 122, 92], level: [[150, 140, 118], [176, 166, 140], [202, 192, 162]] };
  const castleImgs = new Map();
  function castleImage(s, color) {
    const g = s.grid, old = castleImgs.get(s.id);
    if (old && old.use === g.use && old.color === color) return old.cv;
    const n = g.n, cv = old?.cv || document.createElement('canvas');
    cv.width = cv.height = n;
    const cx = cv.getContext('2d'), im = cx.createImageData(n, n), pier = new Set(s.castle.pier || []), hall = (n * n - 1) / 2, own = color ? rgb(color) : null;
    for (let i = 0; i < n * n; i++) {
      const u = g.use[i], lv = g.level?.[i];
      const col = pier.has(i) ? CASTLE_COL.pier : u === 'm' ? CASTLE_COL.water : u === 'w' || u === 'k' ? CASTLE_COL.wall : u === 'g' ? CASTLE_COL.gate
        : i === hall && own ? own : u === 'B' ? CASTLE_COL.building : !lv || lv === '.' ? null : g.slope?.[i] && g.slope[i] !== '.' ? CASTLE_COL.ramp : CASTLE_COL.level[Math.min(2, +lv || 0)];
      if (!col) continue;
      im.data.set([col[0], col[1], col[2], 255], i * 4);
    }
    cx.putImageData(im, 0, 0);
    castleImgs.set(s.id, { cv, use: g.use, color });
    return cv;
  }
  // every spot that should guide you: the goal ping (game.officeHint, set by main.js), the surveyor's site picks of the
  // Found card and your world map pins (island only), each pulsing in the box and an arrow on the edge outside it
  let goalSites = [], goalSitesAt = 0, guideHits = [];
  const nearSeen = new Map(); let nearPrimed = false;   // hidden places: when each first showed near (the flash plays then; not for ones already near on load)
  function guideTargets(island) {
    const out = [];
    if (game.officeHint) out.push([game.officeHint.x, game.officeHint.z, game.officeHint.name || 'Goal']);
    if (!island) return out;
    const t = performance.now();
    if (t - goalSitesAt > 500) { goalSitesAt = t; goalSites = game.goals?.current?.(clan)?.sites || []; }
    for (const s of goalSites) out.push([s.x, s.z, 'Town site the surveyor picked']);
    for (const p of game.state.world?.pins?.[clan] || []) out.push([p.x, p.z, 'Your map pin', p.note]);
    // hidden places (P3): an edge arrow toward a rumoured area or a place that flashed but is off the box; no pulse in the box (they draw their own)
    for (const h of game.hidden?.viewFor?.(clan) || []) {
      if (h.state === 'found') continue;
      const at = h.state === 'near' ? h : h.smudge, tip = hiddenTip(h);
      out.push([at.x, at.z, tip.name, tip.note, 'hidden']);
    }
    return out;
  }
  function drawGuides(list, project, ps) {
    const q = (performance.now() / 1000) % 1.5 / 1.5, arrows = [];
    guideHits = [];   // hover: what each edge arrow points to (2026-11-26)
    for (const [x, z, name, note, kind] of list) {
      const [u, v] = project(x, z), ar = edgeArrow(u, v, size, 11 * ps);
      if (ar) { arrows.push(ar); guideHits.push([ar.u, ar.v, 10 * ps, name, note]); continue; }
      if (kind === 'hidden') continue;
      ctx.beginPath(); ctx.arc(u, v, (4 + q * 12) * ps, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,205,80,${(1 - q) * 0.95})`; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(u, v, 3.2 * ps, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,205,80,.95)'; ctx.fill();
    }
    for (const ar of arrows) drawGuideArrow(ctx, ar, ps);
  }
  function paintIsland(state) {
    const me = game.state.entities[heroId], ic = islandCentre();
    if (!islandImg) islandImg = worldTerrainCache(world);
    const kk = size / 2 / ISLAND_SPAN * islandZoom;   // + / - zoom in on the island too
    // turned like the camera (2026-11-19): screen right = x - z, screen down = x + z, so running down the screen moves down the minimap
    const at = (x, z) => [size / 2 + ((x - ic.x) - (z - ic.z)) * S * kk, size / 2 + ((x - ic.x) + (z - ic.z)) * S * kk];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, size, size);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.transform(S * kk, S * kk, -S * kk, S * kk, 0, 0);
    ctx.translate(-ic.x, -ic.z);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(illustration || islandImg, 0, 0, world.size.w, world.size.h);
    // castles near the window and seen (all of them once explored, yours always): drawn over the painted ground, cells sharp
    ctx.imageSmoothingEnabled = false;
    const castleReach = ISLAND_SPAN * Math.SQRT2 / islandZoom * 1.25, seenGrid = game.state.world?.discovered?.[clan] ?? '0';
    for (const c of Object.values(game.state.frontier?.settlements || {})) {
      if (!c.castle || !c.grid?.use || Math.abs(c.x - ic.x) > castleReach || Math.abs(c.z - ic.z) > castleReach) continue;
      if (c.owner !== clan && !isDiscovered(world, seenGrid, c.x, c.z)) continue;
      const span = c.grid.n * c.grid.cell;
      ctx.drawImage(castleImage(c, c.owner ? state.clans?.[c.owner]?.color : null), c.x - span / 2, c.z - span / 2, span, span);
    }
    ctx.restore();
    // corridors as faint trails, the city as an outline
    ctx.strokeStyle = 'rgba(90,70,45,.8)'; ctx.lineWidth = 1.2;
    for (const c of world.corridors) { ctx.beginPath(); c.points.forEach(([x, z], i) => { const [u, v] = at(x, z); if (i) ctx.lineTo(u, v); else ctx.moveTo(u, v); }); ctx.stroke(); }
    // your railway lines (2026-11-07): laid track glows; the railhead is a dot
    drawRailLines(ctx, game.state.frontier?.rail?.links, at, { width: 1.6, label: false, wars: game.state.frontier?.wars?.list, me: clan, clans: game.state.clans });
    for (const w of shoreWanted(game, game.state.entities[heroId]?.owner)) drawShore(ctx, shoreLine(world, w.box, w.water), at, 1.1 * Math.sqrt(islandZoom), 4.5);   // ships S6b: landable shore while your people are afloat
    const o = world.capital.cityOffset || {}, b = district.bounds, cx = world.capital.x + (o.x || 0), cz = world.capital.z + (o.z || 0);
    ctx.strokeStyle = '#e8d8a8'; ctx.lineWidth = 1.5; ctx.beginPath();
    [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]].forEach(([x, z], i) => { const [u, v] = at(cx + x, cz + z); if (i) ctx.lineTo(u, v); else ctx.moveTo(u, v); });
    ctx.closePath(); ctx.stroke();
    // camps, ruins, caches, sites and nodes appear once you are close (within the minimap's reach)
    const reach = ISLAND_SPAN * Math.SQRT2 / islandZoom * 1.25, camps = state.world?.camps || {};
    // fog of war (2026-11-10): other clans' units, camps and buildings show only where you currently see or have revealed
    const grid = game.state.world?.discovered?.[clan] ?? '0';   // enemy units are already cut to what you see by fog.seen (data/world_chunks.json sight)
    const revealed = f => (f.owner && f.owner === clan) || isDiscovered(world, grid, f.x, f.z);
    const nearAll = list => list.filter(f => Math.abs(f.x - ic.x) < reach && Math.abs(f.z - ic.z) < reach), near = list => nearAll(list).filter(revealed);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    islandHits = []; const tipCtx = { camps, scouted: state.world?.scouted?.[clan] || [], rules: game.settings?.bandits?.worldCamps, rivers: world.rivers, world, bridges: state.frontier?.bridges };
    if (spotConfig) for (const spot of visibleSpots(spotIndex, { x: ic.x, z: ic.z, radius: ISLAND_SPAN / islandZoom * Math.SQRT2, zoom: islandZoom, minZoom: 0,
      known: (x, z) => isDiscovered(world, game.state.world?.discovered?.[clan] ?? '0', x, z) })) {
      const [u, v] = at(spot.x, spot.z);
      if (u < 0 || v < 0 || u > size || v > size) continue;
      drawSpotMarker(ctx, u, v, spot.deposit ? spot.nodeKind || spot.kind : spot.kind, !!spot.deposit); islandHits.push([u, v, 6, 'spot', spot, tipCtx]);
    }
    for (const n of nearAll(world.nodes || [])) { const [u, v] = at(n.x, n.z); islandHits.push([u, v, 8, 'node', n, tipCtx]); drawSpotMarker(ctx, u, v, n.kind, true); }
    for (const t of near(world.sites || [])) { const [u, v] = at(t.x, t.z); islandHits.push([u, v, 8, 'site', t, tipCtx]); drawMapSymbol(ctx, 'site', u, v, { scale: 0.9, faded: !tipCtx.scouted.includes(t.id) }); }
    // 2026-12-04 (workers found a bridge with no mark): bridges and fords always show, as on the World map (geography,
    // not something to discover); a bridge's mark on the middle of its deck
    for (const f of nearAll((world.fords || []).map(f => ({ ...f, ...crossingMark(world, f) })))) {
      const [u, v] = at(f.x, f.z); islandHits.push([u, v, 8, f.kind === 'bridge' ? 'bridge' : 'ford', f, tipCtx]);
      drawMapSymbol(ctx, f.kind === 'bridge' ? 'bridge' : 'ford', u, v, { scale: 0.9 });   // ink chart symbols (2026-11-23)
    }
    for (const p of nearAll(world.passes || [])) {   // mountain passes (the chart sign for a pass)
      const [u, v] = at(p.x, p.z); islandHits.push([u, v, 8, 'pass', p, tipCtx]);
      drawMapSymbol(ctx, 'pass', u, v, { scale: 0.9 });
    }
    for (const c of near(world.camps || [])) {
      if (c.kind !== 'bandit') continue;   // ruin and cache spots are the finds: hidden_marks.js draws those
      const [u, v] = at(c.x, c.z), done = camps[c.id]?.cleared; islandHits.push([u, v, 9, 'camp', c, tipCtx]);
      drawMapSymbol(ctx, ['ruin', 'cache'].includes(c.kind) ? c.kind : 'bandit', u, v, { scale: 0.95, faded: !!done });
    }
    // major buildings of the towns (2026-11-07): lettered badges, name on hover; they show once you are close enough to tell
    if (islandZoom >= 0.6) for (const b of near(majorBuildings(game.state.frontier))) {
      const [u, v] = at(b.x, b.z); if (u < 0 || v < 0 || u > size || v > size) continue;
      drawBuildingBadge(ctx, u, v, b.letter, b.owner ? state.clans?.[b.owner]?.color : null, 8 + Math.min(4, (islandZoom - 1) * 2), b.military);
      islandHits.push([u, v, 8, 'building', b]);
    }
    for (const e of Object.values(state.entities)) {
      if (e.place !== 'world' || e.dead) continue;
      if(e.worker && e.workerOwner === me.owner)continue;   // yours are drawn below from the worker records
      const [col, r] = colorOf(e, me.owner), [u, v] = at(e.x, e.z);   // an enemy worker in sight: a dot in its clan colour (2026-12-04, was red since 2026-11-12)
      if (e.folk && e.type === 'civilian') {   // wandering folk: a soft halo that breathes about once a second, so the scene catches the eye (2026-11-26)
        const k = 0.5 + 0.5 * Math.sin(performance.now() / 180);
        ctx.beginPath(); ctx.arc(u, v, (r + 3 + 5 * k) * Math.sqrt(zoom), 0, Math.PI * 2); ctx.fillStyle = `rgba(255,233,176,${(0.22 + 0.4 * k).toFixed(3)})`; ctx.fill();   // 2026-11-27: bigger and brighter ()
        ctx.beginPath(); ctx.arc(u, v, (r + 4 + 6 * k) * Math.sqrt(zoom), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,226,150,${(0.35 + 0.4 * k).toFixed(3)})`; ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(u, v, r * Math.sqrt(zoom), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = e.warTroop && e.owner === me.owner ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,.8)'; ctx.stroke();   // your war troops: a white rim (2026-11-12)
    }
    // your workers: town workers and war camp workers (2026-11-12: camp workers were missing)
    const workerSites = [...Object.values(game.state.frontier?.settlements || {}).filter(s => s.owner === clan), ...Object.values(game.state.frontier?.wars?.list || {}).filter(w => w.attacker === clan && w.camp).map(w => w.camp)];
    for(const s of workerSites)for(const w of s.workers || []) {
      const p=workerLocation(w,game.state.entities);if(!p)continue;
      const [u,v]=at(...p);if(u<0 || v<0 || u>size || v>size)continue;
      ctx.beginPath();ctx.arc(u,v,2.5,0,Math.PI*2);ctx.fillStyle=clanTint(clan)||'#60ddd0';ctx.fill();ctx.stroke();
      islandHits.push([u,v,6,'worker',w]);
    }
    // train robbery: your last down spot and your dropped chest, always shown (hover names them)
    for (const m of robberyMarks(game.state, clan)) { const [u, v] = at(m.x, m.z); if (u < 0 || v < 0 || u > size || v > size) continue; drawRobberyMark(ctx, m, u, v); islandHits.push([u, v, 8, 'building', { name: m.name }]); }
    // your work camps over their max (2026-11-22): a numbered red diamond with a pulsing glow, as in the Workers view
    { const t = performance.now(); for (const c of tiredCamps(game.state.frontier, clan)) { const [u, v] = at(c.x, c.z); if (u < 0 || v < 0 || u > size || v > size) continue; drawTiredCamp(ctx, u, v, c.num, t); islandHits.push([u, v, 9, 'building', { name: `${c.name}, ${c.townName}: ${c.extra} too many workers (${c.n} working, max ${c.max})` }]); } }
    // hidden places (world variety P3, src/hidden_marks.js): rumour washes, then places near (glow, the flash the moment one comes near) and found (seal)
    { const now = performance.now(), list = game.hidden?.viewFor?.(clan) || [];
      for (const h of list) {
        if (h.state === 'found' || h.state === 'near') { if (!nearSeen.has(h.id)) nearSeen.set(h.id, nearPrimed ? now : -Infinity); }
        if (h.state !== 'rumour') continue;
        const [u, v] = at(h.smudge.x, h.smudge.z), r = h.smudge.r * kk;
        if (u < -r || v < -r || u > size + r || v > size + r) continue;
        drawRumourWash(ctx, h.id, u, v, r);
      }
      for (const h of list) {
        if (h.state === 'rumour') continue;
        const [u, v] = at(h.x, h.z); if (u < -20 || v < -20 || u > size + 20 || v > size + 20) continue;
        drawHiddenPlace(ctx, h, u, v, { now, nearAt: nearSeen.get(h.id) });
        const tip = hiddenTip(h); islandHits.push([u, v, 10, 'building', { name: `${tip.name}. ${tip.note}` }]);
      }
      nearPrimed = true; }
    // goal pings and pins (2026-11-06 / 2026-11-20): gold pulse when in the box, a gold edge arrow when not
    drawGuides(guideTargets(true), at, 1);
    // what the camera sees (island coordinates)
    const corners = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => view.screenToGround(x, y));
    if (corners.every(Boolean)) {
      ctx.beginPath();
      corners.forEach((p, i) => { const [u, v] = at(p.x, p.z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); });
      ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1; ctx.stroke();
    }
    // north arrow: north is -z, which the turned view puts up and to the right
    { const ox = size - 26, oy = 26, nx = S, ny = -S, r = 17;
      ctx.beginPath(); ctx.arc(ox, oy, r + 5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(10,20,27,.8)'; ctx.fill(); ctx.strokeStyle = '#6b5a38'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox + nx * r, oy + ny * r); ctx.lineTo(ox - ny * 6 - nx * 7, oy + nx * 6 - ny * 7); ctx.lineTo(ox + ny * 6 - nx * 7, oy - nx * 6 - ny * 7); ctx.closePath(); ctx.fillStyle = '#f3dfae'; ctx.fill();
      ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f3dfae'; ctx.fillText('N', ox + nx * (r + 11), oy + ny * (r + 11)); }
    ctx.font = '700 13px Lantern, Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(26,17,11,.88)'; ctx.fillRect(4, size - 24, 100, 20);   // lantern style wood plate (2026-11-23)
    ctx.fillStyle = '#f3dfae'; ctx.fillText(`World, ${gridLabel(ic.x, ic.z)}`, 10, size - 10);
  }

  function paintMap() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if ((canvas.clientWidth && canvas.clientWidth !== size) || ratio !== dpr) {
      size = canvas.clientWidth || size; dpr = ratio; zoom = Math.max(1, size / 180);
      baseScale = size / ((g.w + g.h) * S) * 1.02; k = baseScale * mapZoom;
      canvas.width = canvas.height = Math.round(size * dpr);
    }
    const nowMs = performance.now();metrics.draws++;
    const state = fog.seen(game.state);
    if (onIsland()) { paintIsland(state); return; }
    islandC = null;
    followCamera();
    paintCells();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, size, size);
    // the grid image, turned 45 degrees
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.transform(S * k, S * k, -S * k, S * k, 0, 0);
    ctx.translate(g.minX - cenX, g.minZ - cenZ);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cells, 0, 0);
    ctx.restore();
    if (layers.deployment) overlay?.ground({ ctx, toMap, size, zoom, now: nowMs, dpr });
    // every business, as a letter, even under the fog so you can find them (W warehouse, T teahouse, D den, C clinic, P police)
    // quarters (sim/territory.js, 2026-10-20): a white dotted outline round each, its name in the middle
    // (big map); once one clan holds every business in it (and you can tell) the outline is in its colour
    if (game.territory && layers.territory) for (const q of game.territory.quarters) {
      const o = shownHolder(q), [x0, z0, x1, z1] = q.box;
      ctx.beginPath();
      [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const [u, v] = toMap(x, z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); });
      ctx.closePath();
      ctx.strokeStyle = o ? state.clans?.[o]?.color || '#888' : 'rgba(255,255,255,.7)'; ctx.lineWidth = (o ? 1.6 : 1) * Math.sqrt(zoom); ctx.setLineDash([1.5 * zoom, 3 * zoom]); ctx.stroke(); ctx.setLineDash([]);
      if (!big) continue;
      const [cu, cv] = toMap((x0 + x1) / 2, (z0 + z1) / 2), f = Math.sqrt(zoom);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)';
      ctx.font = `600 ${Math.round(12 * f)}px system-ui, sans-serif`;
      ctx.strokeText(q.name, cu, cv); ctx.fillStyle = '#f4ecd8'; ctx.fillText(q.name, cu, cv);
    }
    const fs = Math.round(8 * Math.sqrt(zoom)), bs = 9 * Math.sqrt(zoom);
    ctx.font = `bold ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const b of Object.values(game.state.businesses)) {
      const letter = MARK[b.kind];
      if (!letter) continue;
      if (b.kind.startsWith('police') ? !layers.police : !layers.businesses) continue;
      const [u, v] = toMap(b.x, b.z);
      // once you have seen it, an owned business shows in its owner's colour (2026-10-19)
      const vg = game.vision.grid(clan), cell = game.vision.cellOf(b.x, b.z);
      const ownerColor = b.owner && (b.owner === clan || (cell >= 0 && vg.explored[cell])) ? state.clans?.[b.owner]?.color : null;
      ctx.fillStyle = ownerColor || 'rgba(0,0,0,.65)'; ctx.fillRect(u - bs / 2, v - bs / 2, bs, bs);
      ctx.fillStyle = ownerColor ? '#fff4dc' : b.kind.startsWith('police') ? '#8fb4ff' : b.kind === 'clinic' ? '#8fe08f' : '#ffe2a0';
      ctx.fillText(letter, u, v + 0.5);
    }
    // Camp locations are public; remaining bandits are shown only while in sight.
    if (layers.businesses) for (const camp of game.state.banditCamps || []) {
      const [u, v] = toMap(camp.x, camp.z);
      const scale = camp.members.length > 2 ? 1.5 : 1, boxSize = bs * scale;
      ctx.save(); ctx.font = `bold ${Math.round(fs * scale)}px sans-serif`;
      ctx.fillStyle = '#56331d'; ctx.fillRect(u - boxSize / 2, v - boxSize / 2, boxSize, boxSize);
      ctx.fillStyle = '#ffb46e'; ctx.fillText('B', u, v + 0.5);
      ctx.restore();
    }
    // the island gate (W3.5, campaign only): a G at the end of the east trail
    if (layers.businesses && game.gate && modeRules(game.state).island) {
      const [u, v] = toMap(game.gate.city[0], game.gate.city[1]);
      ctx.save(); ctx.font = `bold ${Math.round(fs * 1.3)}px sans-serif`;
      ctx.fillStyle = '#2c3a2a'; ctx.fillRect(u - bs * 0.65, v - bs * 0.65, bs * 1.3, bs * 1.3);
      ctx.fillStyle = '#ffd58a'; ctx.fillText('G', u, v + 0.5);
      ctx.restore();
    }
    // your businesses
    ctx.strokeStyle = '#ffcd50'; ctx.lineWidth = 1.2;
    if (layers.businesses) for (const b of Object.values(game.state.businesses)) {
      if (b.owner !== clan) continue;
      const [u, v] = toMap(b.x, b.z);
      ctx.strokeRect(u - bs / 2 + 0.5, v - bs / 2 + 0.5, bs - 1, bs - 1);
    }
    // pings (a rival walking into your territory, src/main.js): an orange ring pulsing out
    for (let i = pings.length - 1; i >= 0; i--) {
      const p = pings[i], q = (nowMs - p.t) / 1600;
      if (q >= 3) { pings.splice(i, 1); continue; }
      const [u, v] = toMap(p.x, p.z), f = q % 1;
      ctx.beginPath(); ctx.arc(u, v, (4 + f * 12) * Math.sqrt(zoom), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,150,50,${(1 - f) * 0.9})`; ctx.lineWidth = 1.6; ctx.stroke();
    }
    // your business under a raid: a red ping pulsing out from it (checkpoint 5)
    for (const a of Object.values(game.state.attacks || {})) {
      if (a.mode !== 'raid' || a.defender !== clan) continue;
      const b = game.state.businesses[a.business], [u, v] = toMap(b.x, b.z), p = (performance.now() / 1600) % 1;
      for (const k of [0, 0.5]) {
        const q = (p + k) % 1;
        ctx.beginPath(); ctx.arc(u, v, 5 + q * 12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,70,50,${(1 - q) * 0.9})`; ctx.lineWidth = 1.6; ctx.stroke();
      }
    }
    // your active Shinobi contract (2026-10-27): a violet diamond on the target; when it is off
    // the map's edge, an arrow on the edge points toward it
    const job = game.state.contracts?.active?.[clan];
    if (job) {
      const p = contractMapLocation(game, clan);
      if (p) {
        const [u, v] = toMap(p.x, p.z), m = 9, pulse = 0.6 + 0.4 * Math.sin(nowMs / 260);
        ctx.fillStyle = `rgba(190,140,255,${pulse})`; ctx.strokeStyle = 'rgba(20,10,30,.9)'; ctx.lineWidth = 1.2;
        if (u >= m && u <= size - m && v >= m && v <= size - m) {
          const r = 5 * Math.sqrt(zoom);
          ctx.beginPath(); ctx.moveTo(u, v - r); ctx.lineTo(u + r, v); ctx.lineTo(u, v + r); ctx.lineTo(u - r, v); ctx.closePath();
          ctx.fill(); ctx.stroke();
        } else {
          const c = size / 2, a = Math.atan2(v - c, u - c), d = Math.min((c - m) / Math.abs(Math.cos(a) || 1e-6), (c - m) / Math.abs(Math.sin(a) || 1e-6));
          const x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, r = 7 * Math.sqrt(zoom);
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.lineTo(x + Math.cos(a + 2.5) * r * 0.8, y + Math.sin(a + 2.5) * r * 0.8); ctx.lineTo(x + Math.cos(a - 2.5) * r * 0.8, y + Math.sin(a - 2.5) * r * 0.8);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        // and a small arrow just off your hero's dot, pointing the way
        const h = game.state.entities[heroId];
        if (h && h.place === 'street' && !big) {
          const [hu, hv] = toMap(h.x, h.z), a = Math.atan2(v - hv, u - hu), gap = 11 * Math.sqrt(zoom), r = 5 * Math.sqrt(zoom);
          if (Math.hypot(u - hu, v - hv) > gap * 2) {
            const x = hu + Math.cos(a) * gap, y = hv + Math.sin(a) * gap;
            ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
            ctx.lineTo(x + Math.cos(a + 2.5) * r * 0.8, y + Math.sin(a + 2.5) * r * 0.8); ctx.lineTo(x + Math.cos(a - 2.5) * r * 0.8, y + Math.sin(a - 2.5) * r * 0.8);
            ctx.closePath(); ctx.fill(); ctx.stroke();
          }
        }
      }
    }
    // telegraph office and other goal spots: gold pulse, or an edge arrow when off the box
    drawGuides(guideTargets(false), toMap, Math.sqrt(zoom));
    // units on the street that you can see (yours on top)
    const list = Object.values(state.entities).filter(e => e.place === 'street' && !e.dead)
      .sort((a, b) => (a.owner === clan) - (b.owner === clan) || (a.id === heroId) - (b.id === heroId));
    for (const e of list) {
      if (e.cop ? !layers.police : !layers.units && e.id !== heroId) continue;
      const [c, r] = colorOf(e, clan);
      ctx.globalAlpha = e.downed ? 0.45 : 1;
      dot(e.x, e.z, c, r);
    }
    ctx.globalAlpha = 1;
    drawWatchMarkers({ ctx, toMap, state: game.state, clan, scale: big ? 1.25 : 1 });
    if (layers.deployment) overlay?.markers({ ctx, toMap, size, zoom, now: nowMs });
    // what the camera sees
    const corners = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => view.screenToGround(x, y));
    if (corners.every(Boolean) && !(game.state.entities[heroId]?.place !== 'street' && !view.isPanned())) {
      ctx.beginPath();
      corners.forEach((p, i) => { const [u, v] = toMap(p.x, p.z); i ? ctx.lineTo(u, v) : ctx.moveTo(u, v); });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  // clicks: keep them away from the crew controls underneath (they listen on the window)
  // (scaled to the minimap's size on screen, which the movable HUD can change)
  let dirty = false;
  const draw=()=>{dirty=false;const start=performance.now();paintMap();const ms=performance.now()-start;metrics.drawMs+=ms;metrics.maxDrawMs=Math.max(metrics.maxDrawMs,ms);};
  const at = e => { const r = canvas.getBoundingClientRect(),u=(e.clientX-r.left)*size/r.width,v=(e.clientY-r.top)*size/r.height;
    if(onIsland()) {
      const ic=islandC||islandCentre(),scale=size/2/ISLAND_SPAN*islandZoom;
      const a=(u-size/2)/(S*scale),b=(v-size/2)/(S*scale);   // inverse of the turned island view
      return {x:ic.x+(a+b)/2,z:ic.z+(b-a)/2};
    }
    return toWorld(u,v);
  };
  // the business under a map point (for the big map's hover and click), within a few pixels
  const pxAt = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * size / r.width, (e.clientY - r.top) * size / r.height]; };
  const businessAt = e => {
    const [u, v] = pxAt(e);
    let best = null, bd = Infinity;
    for (const b of [...Object.values(game.state.businesses), ...(game.state.banditCamps || [])]) {
      if (b.kind === 'bandit_camp' ? !layers.businesses : !MARK[b.kind] || (b.kind.startsWith('police') ? !layers.police : !layers.businesses)) continue;
      const [bu, bv] = toMap(b.x, b.z), d = (bu - u) ** 2 + (bv - v) ** 2;
      const radius = 10 * Math.sqrt(zoom) * (b.kind === 'bandit_camp' && b.members.length > 2 ? 1.5 : 1);
      if (d < radius * radius && d < bd) { bd = d; best = b; }
    }
    return best;
  };
  if (onHover) {
    // a business under the mouse, else the quarter it is in (big map hover)
    const quarterAt = e => { const p = at(e); return game.territory?.quarters.find(q => p.x >= q.box[0] && p.z >= q.box[1] && p.x <= q.box[2] && p.z <= q.box[3]) || null; };
    canvas.addEventListener('mousemove', e => {
      if (layers.deployment && overlay?.hover(at(e), e)) return;
      const b = businessAt(e); onHover(b, e, b ? null : quarterAt(e));
    });
    canvas.addEventListener('mouseleave', e => { overlay?.hover(null, e); onHover(null, e); });
  }
  canvas.addEventListener('mousedown', e => {
    e.stopPropagation();
    e.preventDefault();
    if (onIsland()) {if(e.button===0){dragging=true;const p=at(e);view.lookAt(p.x,p.z);}return;}
    const p = at(e);
    if (e.button === 0 && layers.deployment && overlay?.pick(p, e)) return;
    // big map: a click looks there (a business: its door) and closes the map
    if (e.button === 0 && onPick) { const b = businessAt(e); const q = b?.ring ? { x: b.ring[0], z: b.ring[1] } : b || p; view.lookAt(q.x, q.z); onPick(); return; }
    if (e.button === 0) { dragging = true; view.lookAt(p.x, p.z); }
    if (e.button === 2) {
      const units = selected();
      if (units.length) send({ id: heroId, type: 'order', units, kind: e.ctrlKey ? 'station' : 'move', place: 'street', x: p.x, z: p.z });
    }
  });
  addEventListener('mousemove', e => { if (dragging) { const p = at(e);view.lookAt(p.x,p.z); } });
  addEventListener('mouseup', () => { dragging = false; });

  let frame = 0;
  const pings = [];
  return { worldAt: at, zoomBy(factor) { if (onIsland()) { islandZoom = Math.max(0.3, Math.min(4, islandZoom * factor)); draw(); return islandZoom; } mapZoom = Math.max(1, Math.min(4, mapZoom * factor)); k = baseScale * mapZoom; draw(); return mapZoom; }, update(changed = false) { if (big ? changed || dirty || (canvas.clientWidth && canvas.clientWidth !== size) : frame++ % 3 === 0) draw(); }, draw, invalidate() { dirty=true; },
    ping(x,z){const t=performance.now();while(pings.length&&(pings.length>=64||t-pings[0].t>=4800))pings.shift();pings.push({x,z,t});dirty=true;},
    diagnostics:()=>({...metrics,pings:pings.length,terrainBytes:base.byteLength,rasterBytes:img.data.byteLength}), layers, size, shownHolder: q => shownHolder(q) };
}
