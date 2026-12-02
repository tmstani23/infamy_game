import { RICH_NAME } from './sim/resource_spots.js';
import { RELICS } from './sim/gear_catalog.js';
import { modeRules } from './sim/modes/index.js';
import { createRailLedger } from './rail_ledger.js';
// The full game map (M, 2026-10-20, docs/territory_plan.md): the whole district over the
// screen with the same fog of war, territory (sim/territory.js) and switches for its layers.
// The game keeps running underneath (no pause, as in multiplayer). Hover a business for its
// owner and payout; click anywhere (a business: its door) to look there and close the map.
// Drawn by src/minimap.js in its big mode. Only reads the state.
import { hoverCard } from './frontier_report.js';
import { createMinimap } from './minimap.js';
import { shoreWanted, shoreLine } from './landing_shore.js';   // ships S6b
import { robberyMarks } from './minimap_icons.js';
import { createDeploymentMapData } from './deployment_map_data.js';
import { createDeploymentMapOverlay } from './deployment_map_overlay.js';
import { portrait } from './portraits.js';
import { zoneMapState } from './zone_map.js';
import { isDiscovered } from './world_map.js';
import { createWorldMap, canvasToWorld, gridLabel, WORLD_LAYERS as ATLAS_LAYERS, worldFeatureName as atlasFeatureName, richKeyImg } from './world_map.js';
import { ATLAS_DEV_LAYERS, ATLAS_MARKERS, HIDDEN_KEY, atlasGlyphSVG } from './world_atlas.js';
import { spotInfo } from './resource_spot_props.js';
import { siteReport, placeNo, featureTip } from './world_features.js';

const NAMES = { pawnshop: 'Pawnshop', bathhouse: 'Bathhouse', sake_brewery: 'Sake brewery', manor: 'Manor', customs_house: 'Customs house', warehouse: 'Warehouse', teahouse: 'Teahouse', shop: 'Shop', tenements: 'Nagaya tenements', gambling_den: 'Gambling den', clinic: 'Clinic', police_box: 'Police box',
  police_hq: 'Police HQ', moneylender: "Moneylender's house", hideout: 'Hideout', dojo: 'Village dojo', contract_board: 'Contract board' };
const LAYERS = [['deployment', 'Sectors'], ['territory', 'Territory'], ['businesses', 'Businesses'], ['police', 'Police'], ['units', 'Units']];

export function createGameMap({ openTown = () => {}, viewTown = null, openGoal = () => {}, root, deploymentRoot, game, district, world = null, resourceSpots = null, spotConfig = null, paintConfig = null, atlasConfig = null, view, fog, heroId, clan = 'player', units, catalog, selected, send, devTravel = false, onManageSector, onSelectSector = () => {}, onSelectCrew = () => {}, onSelectTarget = () => {}, onReturnToDuty = null, onClose = () => {} }) {
  if(deploymentRoot)root.appendChild(deploymentRoot);
  const canvas = root.querySelector('canvas'), tip = root.querySelector('.maptip'), bar = root.querySelector('.maplayers'), side = root.querySelector('.mapside');
  const layers = { deployment: true, territory: true, businesses: true, police: true, units: true };
  const deploymentData = createDeploymentMapData({ game, clan });
  const deploymentSide = root.querySelector('.mapdeployment');
  const layerButtons = new Map(), sectorButtons = new Map();
  let selectedSector = game.state.deployment.sectors[0]?.id;
  let pointPicker = null, destinationPicker = null, flashUntil = 0;
  // one map (2026-10-27): managing a sector docks the Deployment menu beside the open map
  const selectSector = id => {
    if (destinationPicker) { destinationPicker(id);return; }
    selectedSector = id; flashUntil=performance.now()+1200; onSelectSector(id); drawDeployment(); map?.invalidate();
  };
  const manage = id => { selectedSector = id; onManageSector?.(id); map?.invalidate(); };
  const overlay = createDeploymentMapOverlay({ game, clan, data: deploymentData,
    selectedSector: () => selectedSector, flashing: () => performance.now()<flashUntil, onPick: (id, p) => {
      if (!pointPicker) return selectSector(id);
      if (game.deployment.sectorAt(p.x, p.z) !== pointPicker.sector) return;
      const callback = pointPicker.callback; pointPicker = null; callback(p); map?.invalidate();
    }, onHover: hoverSector, onContact: onSelectTarget });
  let map = null;
  for (const [k, label] of LAYERS) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.addEventListener('click', e => {
      layers[k] = !layers[k];
      syncLayers(); tip.hidden = true; e.currentTarget.blur(); deploymentData.update(true, true); map?.invalidate(); drawSide();
    });
    bar.appendChild(b); layerButtons.set(k, b);
  }
  function syncLayers() {
    for (const [id, b] of layerButtons) { b.className = layers[id] ? 'on' : ''; b.setAttribute('aria-pressed', String(layers[id])); }
    root.classList.toggle('deployment', layers.deployment);
    deploymentSide.hidden = !layers.deployment || root.classList.contains('docked');
    root.querySelector('h3').textContent = 'MAP';
  }
  deploymentSide.innerHTML = '<h4>YOUR SECTORS</h4><div class="sector-list"></div><div class="sector-detail" role="status"></div><button class="manage-sector" type="button">Manage sector</button><div class="deployment-key">Borders identify sectors. Divided tints show known clan presence.<br>Hollow squares: last seen (10 s). Arrows: last observed heading.<br>Dashed links: your transfer destinations.</div>';
  const controls = document.createElement('div'); controls.className = 'sector-actions';
  controls.innerHTML = '<label>Duty <select class="quick-task"></select></label><label>Staffing goal <input class="staffing" type="number" min="0" step="1" value="3"></label><button class="staffing-save" type="button">Set goal</button><button class="quick-return" type="button">Back to duty</button><small class="sector-notice" role="status"></small>';
  deploymentSide.querySelector('.manage-sector').before(controls);
  const quickTask = controls.querySelector('.quick-task'), staffing = controls.querySelector('.staffing');
  const tray = document.createElement('div'); tray.className = 'map-crew-tray'; tray.title = 'Select a command group. Use Transfer selected crew in Deployment to transfer.'; controls.after(tray);
  const portraits = new Map();
  for (const task of game.state.clans[clan].kind === 'ninja' ? ['watch', 'ambush'] : ['patrol', 'guard']) quickTask.add(new Option(task.replaceAll('_', ' '), task));
  const recent = document.createElement('div'); recent.className = 'recent-targets'; controls.after(recent);
  if (game.state.clans[clan].kind === 'ninja') {
    const next = document.createElement('button'); next.textContent = 'Ambush next enemy'; next.type = 'button';
    next.addEventListener('click', () => send({ id: heroId, type: 'deployment', action: 'armAmbush', sector: selectedSector })); controls.appendChild(next);
    const cancel = document.createElement('button'); cancel.textContent = 'Cancel target'; cancel.type = 'button';
    cancel.addEventListener('click', () => send({ id: heroId, type: 'deployment', action: 'cancelAmbush', sector: selectedSector })); controls.appendChild(cancel);
  }
  quickTask.addEventListener('change', () => {
    const business = Object.values(game.state.businesses).find(b => b.owner === clan && b.room && game.deployment.sectorAt(...b.ring) === selectedSector);
    send({ id: heroId, type: 'deployment', action: 'assignment', sector: selectedSector, task: quickTask.value, ...(quickTask.value === 'guard' ? { business: business?.id } : {}) });
  });
  controls.querySelector('.staffing-save').addEventListener('click', () => { if (staffing.value !== '' && staffing.checkValidity()) send({ id: heroId, type: 'deployment', action: 'staffing', sector: selectedSector, value: Number(staffing.value) }); });
  controls.querySelector('.quick-return').addEventListener('click', () => {
    const ids = game.deployment.members(clan, selectedSector).map(e => e.id);
    if (onReturnToDuty) onReturnToDuty(ids);
    else send({ id: heroId, type: 'deployment', action: 'return', units: ids });
  });
  for (const s of overlay.sectors) {
    const b = document.createElement('button'), name = document.createElement('span'), status = document.createElement('small');
    b.type = 'button'; b.className = 'sector-select'; b.style.setProperty('--sector-color', s.color); name.textContent = s.name;
    b.append(name, status); deploymentSide.querySelector('.sector-list').appendChild(b);
    b.addEventListener('click', () => selectSector(s.id));
    sectorButtons.set(s.id, { button: b, status });
  }
  deploymentSide.querySelector('.manage-sector').addEventListener('click', () => manage(selectedSector));
  function drawDeployment() {
    if(deploymentSide.hidden)return;
    const snapshot = deploymentData.get();
    for (const s of snapshot.sectors) {
      const row = sectorButtons.get(s.id);
      row.status.textContent = `${s.taskLabel}, ${s.count}/${s.desired}, ${s.status}${s.missing ? `, needs ${s.missing}` : ''}`;
      row.button.setAttribute('aria-pressed', String(s.id === selectedSector));
      row.button.classList.toggle('sector-alert', game.state.tick - (s.alertAt ?? -Infinity) < 100);
    }
    const s = snapshot.sectors.find(s => s.id === selectedSector);
    if (!s) return;
    {
      const crew = game.deployment.members(clan).filter(e => !e.downed), ids = new Set(crew.map(e => e.id));
      for (const [id, b] of portraits) if (!ids.has(id)) { b.remove(); portraits.delete(id); }
      for (const e of crew) {
        let b = portraits.get(e.id);
        if (!b) {
          b = document.createElement('button'); b.type = 'button';
          b.addEventListener('click', () => onSelectCrew(e.id));
          tray.appendChild(b); portraits.set(e.id, b);
        }
        const image = catalog && portrait(catalog, e.model);
        if (image) { b.style.backgroundImage = `url(${image})`; b.textContent = ''; }
        else b.textContent = (units?.types[e.type]?.name || e.type).slice(0, 2);
        b.title = `${units?.types[e.type]?.name || e.type} #${e.id}, ${e.deployment.group}, ${Math.ceil(e.hp)}/${e.maxHp} HP. Select group.`;
        b.classList.toggle('selected', selected().includes(e.id));
      }
    }
    quickTask.value = s.task;
    const targets = game.shinobiIntelligence?.targets(clan) || [], hunt = game.state.deployment.clans[clan].hunt;
    const targetKey = targets.map(t => `${t.id}:${t.live}:${Math.floor(t.age)}`).join(',') + ':' + hunt?.target;
    if (recent.dataset.key !== targetKey) {
      recent.dataset.key = targetKey; recent.replaceChildren();
      for (const t of targets) {
        const row = document.createElement('div'), inspect = document.createElement('button'), arm = document.createElement('button');
        inspect.type = arm.type = 'button'; inspect.textContent = `${units?.types[t.type]?.name || units?.models[t.model]?.name || t.type}, ${t.tracked ? 'tracked' : t.live ? 'in sight' : `${Math.floor(t.age)}s ago`}, ${t.sector || 'town'}`;
        inspect.addEventListener('click', () => onSelectTarget(t.id));
        arm.textContent = hunt?.target === t.id ? 'Armed, Cancel' : 'Ambush';
        arm.addEventListener('click', () => send({ id: heroId, type: 'deployment', action: hunt?.target === t.id ? 'cancelAmbush' : 'armAmbush', target: t.id }));
        row.append(inspect, arm); recent.appendChild(row);
      }
    }
    if (document.activeElement !== staffing) staffing.value = s.desired;
    const notice = game.state.clans[clan]?.notice;
    controls.querySelector('.sector-notice').textContent = notice && game.state.tick - notice.tick < 160 ? notice.text : '';
    const presence = s.presence.map(c => `${c.owner === clan ? 'Your crew' : c.name}: ${c.count}`).join(', ');
    const lost = snapshot.contacts.filter(c => !c.live && c.sector === s.id).length;
    deploymentSide.querySelector('.sector-detail').textContent = `${s.name}\nSaved task: ${s.taskLabel}\n${s.living} available, ${s.incoming} incoming${s.assigned > s.living ? `, ${s.assigned - s.living} downed` : ''}\n${Math.ceil(s.hp)} / ${s.maxHp} HP, ${s.status}${presence ? `\nSpotted presence: ${presence}` : ''}${lost ? `\n${lost} last-known contact${lost === 1 ? '' : 's'}` : ''}`;
  }
  function positionTip(e) {
    const r = root.querySelector('.mapbox').getBoundingClientRect(), width=tip.offsetWidth, height=tip.offsetHeight;
    tip.style.left = `${Math.max(4, Math.min(r.width - width - 8, e.clientX - r.left + 14))}px`;
    tip.style.top = `${Math.max(4, Math.min(r.height - height - 8, e.clientY - r.top + 10))}px`;
  }
  function hoverSector(s, e) {
    if (!s) { tip.hidden = true; return; }
    const presence = s.presence.map(c => `${c.owner === clan ? 'Your crew' : c.name}: ${c.count}`).join(', ');
    const text = `${s.name}\n${s.taskLabel} (saved), ${s.count}/3, ${s.status}${presence ? `\n${presence}` : ''}\n${pointPicker ? 'Choose a point inside the selected sector' : 'Click to manage your crew'}`;
    if(tip.textContent!==text)tip.textContent=text;
    tip.hidden = false; positionTip(e);
  }
  syncLayers();
  // clicks on the map screen never reach the crew controls underneath (they listen on the window)
  for (const type of ['mousedown', 'mouseup', 'click', 'contextmenu', 'pointerdown', 'pointerup']) root.addEventListener(type, e => { e.stopPropagation(); if (type === 'contextmenu') e.preventDefault(); });
  root.querySelector('.mapclose').textContent='Close map';
  root.querySelector('.mapclose').addEventListener('click', e => { close(); e.currentTarget.blur(); });

  // hover: what is known about that business (a rival's owner once you have seen it)
  function hover(b, e, quarter) {
    if (!b && quarter) return hoverQuarter(quarter, e);
    if (!b) { tip.hidden = true; return; }
    const st = game.state, vg = game.vision.grid(clan), seen = b.owner === clan || vg.explored[game.vision.cellOf(b.x, b.z)] === 1;
    const R = units?.rules?.businesses?.[b.kind], q = game.territory?.quarters.find(q => q.businesses.includes(b.id));
    const owner = !b.owner ? (R ? 'Unclaimed' : '') : seen ? (b.owner === clan ? 'Yours' : st.clans[b.owner]?.name || 'A rival clan') : 'Owner unknown';
    const lines = [`<b>${NAMES[b.kind] || b.kind}</b>`];
    if (b.kind === 'bandit_camp') {
      const cell = game.vision.cellOf(b.x, b.z), visible = !fog.isOn() || (cell >= 0 && vg.visible[cell]);
      const loot = b.members.reduce((n, kind) => n + (game.settings.bandits?.types?.[kind]?.ryo || 0), 0);
      lines[0] = `<b>${b.name}</b>`;
      lines.push(`${b.members.length} bandits, ${loot} ryo to loot`);
      lines.push(visible ? `${b.units.filter(id => st.entities[id] && !st.entities[id].dead).length} remaining` : 'Not in sight');
      lines.push('Cleared camps return at dawn');
    }
    if (b.hideout) lines.push(b.owner === clan ? 'Your hideout' : `${st.clans[b.owner]?.name || 'Rival'} hideout`);
    else if (owner) lines.push(owner);
    if (R?.payout) lines.push(`Pays ${R.payout} ryo at dawn, ${R.score || 0} season point${R.score === 1 ? '' : 's'}`);
    if (q) lines.push(q.name);
    if (b.owner && seen && R) {
      const guards = Object.values(st.entities).filter(g => g.guard === b.id && !g.dead).length;
      lines.push(`${guards} house guard${guards === 1 ? '' : 's'}`);
    }
    const html=lines.join('<br>');if(tip.innerHTML!==html)tip.innerHTML=html;
    tip.hidden = false; positionTip(e);
  }

  // hover a quarter: who holds it (2026-10-20: just that)
  function hoverQuarter(q, e) {
    const st = game.state, t = game.territory;
    const o = map?.shownHolder(q);
    const lines = [`<b>${q.name}</b>`, o ? `Held by ${o === clan ? 'you' : st.clans[o]?.name || 'a rival'} (+${Math.round(t.rules.quarterBonus * 100)}% payout)` : 'Not held by one clan'];
    const html=lines.join('<br>');if(tip.innerHTML!==html)tip.innerHTML=html;
    tip.hidden = false; positionTip(e);
  }
  // a clan's score, spelled out (hover): "Teahouse 1 + Gambling den 3 = 4"
  const why = id => { const p = game.territory.breakdown(id); return p.length ? `${p.map(x => `${x.label} ${x.points}`).join(' + ')} = ${game.territory.score(id)}` : 'No businesses yet = 0'; };

  // the side panel: season day and every clan's score (sim/territory.js), quarters held
  function drawSide() {
    if (layers.deployment) drawDeployment();
    const st = game.state, s = st.season, t = game.territory;
    if (!t || !s) { side.innerHTML = ''; return; }
    const rows = t.standings().map(r => {
      const c = st.clans[r.clan];
      return `<div class="row" title="${why(r.clan)}"><i style="background:${c.color}"></i><span>${r.clan === clan ? 'You' : c.name}</span><b>${r.score}</b></div>`;
    }).join('');
    const quarters = !layers.territory ? '' : '<details class="quarter-summary"><summary>Quarter ownership</summary>' + t.quarters.map(q => {
      const o = t.heldBy(q);
      return `<div class="row q"><span>${q.name}</span><em>${!o ? 'nobody holds it all' : o === clan ? 'yours (+payout)' : `held by ${st.clans[o]?.name}`}</em></div>`;
    }).join('')+'</details>';
    // a short key (2026-10-20: just these three)
    const legend = `<h4>Key</h4><div class="key">B, Bandit camp</div><div class="key">Q, Pawnshop, A, Bathhouse</div><div class="key">K, Sake brewery, R, Manor</div><div class="key">U, Customs house</div><div class="key"><i class="k-turf"></i>Territory</div>`
      + `<div class="key"><i class="k-quarter"></i>Quarter: hold it all for +${Math.round(t.rules.quarterBonus * 100)}% payout</div>`
      + `<div class="key"><i class="k-cam"></i>Camera view</div>`;
    const html = `<h4>${!modeRules(st).seasonEnds ? `Campaign, day ${s.day}` : `Season, day ${Math.min(s.day, s.cycles)} of ${s.cycles}`}</h4>${rows}${quarters}${legend}`;
    if (side.innerHTML !== html) side.innerHTML = html;
  }

  // World atlas: full geography, discovered features and own pins. Reads the clan snapshot;
  // live units and camera geometry belong to the minimap/City view.
  let tab = 'city', worldMap = null, worldCanvas = null, pinDraft = null, picked = null;
  let travelTo = null;   // dev-only instant travel (2026-11-02): click empty ground on the World tab, then confirm
  const canTravel = () => devTravel && modeRules(game.state).island && ['street', 'world'].includes(game.state.entities[heroId]?.place);
  const tabs = document.createElement('div'), worldSide = document.createElement('div');
  tabs.className = 'maptabs'; worldSide.className = 'worldside'; worldSide.hidden = true;
  if (world) {
    tabs.innerHTML = '<button type="button" data-tab="city" class="on">City</button><button type="button" data-tab="world">World</button>';
    root.querySelector('h3').after(tabs); root.appendChild(worldSide);
    tabs.addEventListener('click', e => { const t = e.target.closest('button')?.dataset.tab; if (t) { setTab(t); e.target.blur(); } });
  }
  let zoneKey = '', zoneState = null;
  let goalSites = [], goalSitesAt = 0;
  const worldState = () => {
    const w = game.state.world, h = game.state.entities[heroId];
    const told = game.state.clans?.[clan]?.knownSites || [], R = game.frontier?.data?.founding?.traits?.nodeRadius ?? 600;
    // the old surveyor's rival town marks (goals pass): { x, z, r, clan, name, founded }
    const rivalHints = (game.state.clans?.[clan]?.rivalHints || []).map(r => ({ ...r, name: game.state.clans?.[r.clan]?.name || 'A rival clan',
      founded: Object.values(game.state.frontier?.settlements || {}).some(s => s.owner === r.clan && s.founded && !s.capital) }));
    // campaign zones (Z3): what your clan knows of each zone, worked out again only when towns or discovery change
    const zr = game.frontier?.data?.campaignZones, grid = w?.discovered?.[clan] ?? '0';
    if (zr) { const all = !!worldMap?.layers.revealAll, key = `${all}:${grid}:${Object.values(game.state.frontier?.settlements || {}).map(s => `${s.id}${s.owner}${s.founded ?? ''}`).join()}:${game.state.day ?? Math.floor((game.state.tick ?? 0) / 2400)}`;
      if (key !== zoneKey) { zoneKey = key;  const towns = game.state.frontier?.settlements; zoneState = zoneMapState({ rules: zr, world, settlements: all && game.state.devCastles ? { ...towns, ...Object.fromEntries(game.state.devCastles.map(c => [c.id, { ...towns?.[c.id], ...c }])) } : towns, clans: game.state.clans, clan, known: all ? () => true : (x, z) => isDiscovered(world, grid, x, z) }); } }   // Show everything shows every castle (2026-11-23)
    // the Found card's site picks (2026-11-20), read twice a second
    if (!goalSitesAt || performance.now() - goalSitesAt > 500) { goalSitesAt = performance.now(); goalSites = game.goals?.current?.(clan)?.sites || []; }
    const campsCleared = Object.fromEntries(Object.entries(w?.camps || {}).filter(([, c]) => c?.cleared).map(([id]) => [id, true]));   // cleared camps drawn faded
    return { campsCleared, zones: zr ? zoneState : null, zoneRules: zr, rivalHints, goalSites, discovered: w?.discovered?.[clan] ?? '0', scoutedSites: w?.scouted?.[clan] || [], pins: w?.pins?.[clan] || [], hidden: game.hidden?.viewFor?.(clan) || [], hiddenAll: worldMap?.layers.revealAll ? game.hidden?.all?.() || [] : [],
      knownSites: told, knownAt: told.map(id => siteXZ[id]).filter(Boolean).map(t => ({ x: t.x, z: t.z, r: R })), highlight: tourStop,
      hero: h && game.discovery?.worldPos ? game.discovery.worldPos(h) : null, shore: shoreWanted(game, h?.owner).flatMap(w => shoreLine(world, w.box, w.water)), towns: townsOnMap(), robbery: robberyMarks(game.state, clan),
      rail: { links: game.state.frontier?.rail?.links || {}, trains: game.state.frontier?.rail?.trains || {}, highlight: ledgerOpen ? ledger.train() : null, seconds: game.frontier?.data?.railways?.link?.seconds ?? 600, wars: game.state.frontier?.wars?.list, me: clan, clans: game.state.clans } };
  };
  // Frontier towns to draw and hover (F4.4d): your own, plus rival towns on ground you have discovered
  // (the snapshot only carries those). Placed where the town hall actually stands (2026-11-05);
  // records without a position (old fixture towns, rival name-only records) fall back to their world site.
  // Rail ledger (rail shipments S5, 2026-11-08): a docked panel on the World tab
  const ledger = createRailLedger({ game });
  let ledgerOpen = false, ledgerEl = null, ledgerHtml = '';
  function drawLedger() {
    if (!ledgerEl) { ledgerEl = document.createElement('div'); ledgerEl.id = 'railledger'; ledgerEl.hidden = true; root.append(ledgerEl);
      ledgerEl.addEventListener('mousedown', e => e.stopPropagation());
      ledgerEl.addEventListener('click', e => { const b = e.target.closest('button[data-ledger]'); if (!b) return; const id = b.dataset.ledger;
        if (id === 'close') { ledgerOpen = false; drawWorldSide(); } else { const r = ledger.click(id); if (r?.cancel) send({ id: heroId, type: 'frontier', action: 'ship', mode: 'cancel', order: r.cancel }); } ledgerHtml = ''; drawLedger(); worldMap?.invalidate(); b.blur(); }); }
    ledgerEl.hidden = !(ledgerOpen && tab === 'world' && isOpen());
    if (ledgerEl.hidden) return;
    // 2026-11-09: sit below the map's layer buttons, not over them
    const bar = root.querySelector('.atlas-layers')?.getBoundingClientRect();
    if (bar?.bottom > 0) ledgerEl.style.top = Math.round(bar.bottom + 10) + 'px';
    const h = ledger.html(); if (h !== ledgerHtml) { ledgerEl.innerHTML = h; ledgerHtml = h; }
  }
  let tourStop = null;   // the surveyor's tour (src/surveyor_talk.js): { x, z, r } ringed on the World tab
  const siteXZ = Object.fromEntries((world?.sites || []).map(t => [t.id, t]));
  function townsOnMap() {
    const f = game.state.frontier; if (!f) return [];
    const at = t => Number.isFinite(t.x) && Number.isFinite(t.z) ? { x: t.x, z: t.z } : siteXZ[t.site ?? ''] ? { x: siteXZ[t.site].x, z: siteXZ[t.site].z } : null;
    // owner colour on the marker (2026-11-21): yours ringed, a rival's in its clan colour
    return Object.values(f.settlements || {}).filter(t => !t.capital && at(t)).map(t => ({ ...t, ...at(t), mine: t.owner === clan, color: game.state.clans?.[t.owner]?.color }));
  }
  const TRAIT = v => '<i class="tdot on"></i>'.repeat(v) + '<i class="tdot"></i>'.repeat(Math.max(0, 3 - v));   // drawn dots, no glyphs
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // World map hover scroll (2026-12-02, replaces the bottom plaque): a small hanging scroll in the right margin.
  // Nothing hovered: it is rolled up to its top rod, which says where your hero is. Hovering: it unrolls, always the
  // same size, so it never jumps. Ink colours on the paper are the clan and biome colours mixed toward dark ink.
  const darken = (hex, t) => { const n = parseInt(String(hex).slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255], m = [28, 15, 6];
    return `rgb(${c.map((v, i) => Math.round(v + (m[i] - v) * t)).join(',')})`; };
  // a biome colour as dark ink that reads on the scroll's brown paper (2026-12-02: pale biomes were hard to
  // read): same hue, lightness pinned low, saturation raised; near-grey colours (snow) become a cold slate ink
  const biomeInk = hex => {
    const n = parseInt(String(hex).slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l0 = (mx + mn) / 2, s0 = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0;
    let h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    let s = Math.max(s0, 0.7), l = 19; if (s0 < 0.25 && l0 > 0.75) { h = 3.6; s = 0.45; l = 22; }   // near white (snow): slate blue
    if (h >= 0.85 && h < 1.3) l = 16;   // yellow greens (grassland) go darker to stand off the paper
    if (h >= 0.3 && h < 0.85) { h = 0.3; l = 22; }   // tan and orange (drylands, hills) as rust red, apart from the paper's own brown
    return `hsl(${Math.round(h * 60)} ${Math.round(Math.min(s, 0.85) * 100)}% ${l}%)`;
  };
  // Row 2 holds a hovered mark's details (a ford's river, a site's soil, a spot); plaqueDetail is set by the map's
  // mousemove handler below.
  let plaqueDetail = '';
  const SCROLL_CORD = '<svg class="sc-cord" viewBox="0 0 64 16" aria-hidden="true"><path d="M4 16 L32 2 L60 16" fill="none" stroke="#6a2416" stroke-width="2"/><circle cx="32" cy="2.5" r="2.5" fill="#a8843f"/></svg>';
  const SCROLL_KNOT = '<svg class="sc-knot" width="128" height="10" viewBox="0 0 128 10" aria-hidden="true"><path d="M2 5 C 30 4, 50 6, 58 5" stroke="#7a2416" stroke-width="1.6" fill="none"/><path d="M70 5 C 80 4, 100 6, 126 5" stroke="#7a2416" stroke-width="1.6" fill="none"/>'
    + '<path d="M58 5 C 60 0, 68 0, 70 5 C 68 10, 60 10, 58 5 Z M58 5 C 62 3, 66 7, 70 5" stroke="#7a2416" stroke-width="1.6" fill="#8e2c1a"/><circle cx="64" cy="5" r="1.6" fill="#c69a50"/></svg>';
  // rough paper edge and stamped-ink filters, used by the scroll's CSS
  const SCROLL_FILTERS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="sc-ragged" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.09 0.03" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter>'
    + '<filter id="sc-ink"><feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="2" seed="9" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.7 1.25" result="m"/><feComposite in="d" in2="m" operator="in"/></filter></svg>';
  // the scroll's text: [paper html, bottom rod line]
  const hoverHtml = info => {
    const z = info.campaignZone, feat = info.feature ? String(info.feature).replace(' · ', ' ') : '', long = feat.length > 38;
    const title = feat && !long ? feat : info.zone || info.biome;
    const region = feat && !long && info.zone ? info.zone : '';   // a mark's title on top, so its region goes on the details row
    const detail = [long ? feat : plaqueDetail, region].filter(Boolean).join(', ');
    const who = !z ? '' : z.status === 'rival' ? `held by the <b style="color:${darken(z.color || '#888888', 0.35)}">${esc(z.text.replace(/^Held by the /, ''))}</b>`
      : z.status === 'you' ? `<b style="color:${darken(z.color || '#e2b84a', 0.55)}">held by you</b>` : z.status === 'contested' ? '<b style="color:#8a2414">contested</b>'
      : z.status === 'free' ? 'free' : 'no towns known';
    const crest = z?.faction ? `<span class="sc-seal" style="--sc:${darken(z.color || '#888888', 0.4)}"><i style="--pc:url(../assets/ui/crests/${esc(z.faction)}_96.png)"></i></span>` : '';
    const coords = Number.isFinite(info.x) ? `, x ${Math.round(info.x).toLocaleString('en-US')} z ${Math.round(info.z).toLocaleString('en-US')}` : '';
    const html = `<div class="sc-head">${crest}<div class="sc-title">${esc(title).replace(/ (\S+)$/, '&nbsp;$1')}</div></div><div class="sc-detail">${esc(detail)}</div>${SCROLL_KNOT}`
      + `<div class="sc-line sc-zone">${z ? esc(z.name) : ''}</div><div class="sc-line">${who}</div><div class="sc-line">${z ? `your towns ${z.mine}&nbsp;of&nbsp;${z.cap}` : ''}</div>`
      + `<div class="sc-line sc-bio" style="color:${biomeInk(info.biomeColor || '#a9b9a0')}">${esc(info.biome)}</div>`;
    return [html, `${esc(info.grid)}${coords}`];
  };
  // W4.4: scouting report lines (nodes within 600 units, nearest bandit camp)
  function siteReportHtml(site) {
    const r = siteReport(world, site), parts = Object.entries(r.nodes).map(([k, n]) => `${n} ${esc(k)}`).join(', ');
    return `<div class="key">Within 600: ${parts || 'no resource nodes'}</div>` + (r.camp ? `<div class="key">Nearest bandit camp ${placeNo(r.camp.id)} (tier ${r.camp.tier}), ${r.camp.distance} away</div>` : '');
  }
  function drawWorldSide() {
    if (pinDraft) pinDraft.note=worldSide.querySelector('.pinnote')?.value ?? pinDraft.note ?? '';
    const st = worldState(), scouted = new Set(st.scoutedSites);
    let box = '<span class="atlas-hint">Click a marked feature for details.</span>';
    if (picked?.kind === 'site') {
      const region = world.regions.find(r => r.id === picked.region);
      box = `<h4>Site ${placeNo(picked.id)}</h4><div class="key">${esc(region?.name || 'Region ' + picked.region)}, ${picked.tags.includes('coast') ? 'coast' : 'inland'}</div>`
        + (scouted.has(picked.id) || worldMap.layers.revealAll ? Object.entries(picked.traits).map(([k, v]) => `<div class="row"><span>${esc(k)}</span><b>${TRAIT(v)}</b></div>`).join('')
          + `<div class="key">${picked.routesToCapital} routes to the capital${picked.harbor ? ', harbor' : ''}</div>` + siteReportHtml(picked) : '<div class="key">Not scouted: walk your hero close to learn its traits.</div>');
    } else if (picked?.kind === 'capital') box = `<h4>The Capital</h4><div class="key">Your home port city.</div>`;
    else if (picked?.kind === 'camp') box = `<h4>${picked.featureKind === 'bandit' ? 'Bandit camp' : picked.featureKind === 'ruin' ? 'Ruin' : 'Cache'} ${placeNo(picked.id)}</h4><div class="key">Tier ${picked.tier}${game.state.world?.camps?.[picked.id]?.cleared ? ', Cleared on day '+game.state.world.camps[picked.id].clearedDay : ''}</div>`;
    else if (picked?.kind === 'hidden' && game.guarded?.viewFor?.(clan, picked.id)) {   // a guarded place (P4): guards, their return, the relic
      const g = game.guarded.viewFor(clan, picked.id), r = RELICS[g.relic], d = g.dayTicks || 12000;
      const back = g.backInTicks == null ? '' : g.backInTicks >= d ? `${Math.floor(g.backInTicks / d)} d ${Math.round(g.backInTicks % d / d * 24)} h` : `${Math.max(1, Math.round(g.backInTicks / d * 24))} h`;
      box = `<h4>${esc(atlasFeatureName(picked))}</h4>`
        + `<div class="row"><span>Guards</span><b>${g.cleared ? 'Cleared, back in ' + back : esc(g.bossTitle + ', ' + g.boss) + ' and his band'}</b></div>`
        + `<div class="row"><span>Relic</span><b>${esc(r?.name || g.relic)}${g.held ? ', yours' : ''}</b></div>`
        + `<div class="key">${g.held ? 'Clearing it again pays ' + (game.guarded.rules?.repeatRyo ?? 350) + ' ryo.' : esc(r?.about || '')}</div>`
        + (g.clears ? `<div class="key">Cleared ${g.clears} ${g.clears === 1 ? 'time' : 'times'}</div>` : '');
    }
    else if (picked?.kind === 'hidden' && game.finds?.viewFor?.(clan, picked.id)) {   // a cache (P5): what it is, searched or not, what you took
      const f = game.finds.viewFor(clan, picked.id);
      box = `<h4>${esc(atlasFeatureName(picked))}</h4><div class="key">${esc(f.what)}</div>`
        + `<div class="row"><span>${f.unique ? 'Cache' : 'Chest'}</span><b>${f.claimed ? 'Searched' : 'Not searched yet'}</b></div>`
        + `<div class="key">${f.claimed ? 'You took: ' + esc(f.took) : 'Right-click it out in the world: your hero walks over and searches it for ' + f.seconds + ' seconds. A hit breaks the search off.' + (f.token ? ' It is watched.' : '')}</div>`;
    }
    else if (picked?.kind === 'pin') box = `<h4>Your pin</h4><div class="key">${esc(picked.note || '(no note)')}</div><div class="key">Right-click it to remove.</div>`;
    else if (picked) box = `<h4>${esc(atlasFeatureName(picked))}</h4>` + (picked.kind === 'resource' ? `<div class="key">${esc(picked.featureKind)}, richness ${esc(picked.richness)}</div>` : '');
    if (picked) box += `<div class="key">${esc(gridLabel(picked.x,picked.z))}, x ${Math.round(picked.x).toLocaleString('en-US')} z ${Math.round(picked.z).toLocaleString('en-US')}, ${esc(worldMap.biomeAt(picked.x,picked.z).name)}</div>`;
    const form = pinDraft ? `<h4>New pin</h4><input class="pinnote" maxlength="40" placeholder="Note (optional)" value="${esc(pinDraft.note)}"><div class="atlas-actions"><button type="button" class="pinsave">Save pin</button><button type="button" class="pincancel">Cancel</button></div>` : '';
    const travel = travelTo ? `<h4>${travelTo.city ? 'Travel back to the city? (test)' : 'Travel here? (test)'}</h4><div class="key">${travelTo.city ? 'The Capital' : `${gridLabel(travelTo.x,travelTo.z)}, x ${travelTo.x.toLocaleString('en-US')} z ${travelTo.z.toLocaleString('en-US')}`}, Hero and following or selected crew</div><div class="atlas-actions"><button type="button" class="travelgo">Travel</button><button type="button" class="travelcancel">Cancel</button></div>` : '';
    const zoom = '<div class="atlas-navigation"><button type="button" data-locate title="Center on your location">Your location</button><button type="button" data-zoom="0.714" aria-label="Zoom out">-</button><button type="button" data-zoom="1.4" aria-label="Zoom in">+</button><button type="button" data-fit>Fit island</button></div>';
    const toggles = [...ATLAS_LAYERS, ...(devTravel ? ATLAS_DEV_LAYERS : [])].map(l => `<button type="button" data-atlas-layer="${l.id}" aria-pressed="${!!worldMap.layers[l.id]}">${l.label}</button>`).join('')
      + `<button type="button" data-rail-ledger aria-pressed="${ledgerOpen}" title="Your rail shipments: open, delivered and lost">Rail ledger</button>`;
    worldSide.innerHTML = `<div class="atlas-rail">${zoom}<div class="atlas-layers" aria-label="Atlas layers">${toggles}</div></div><div class="atlas-detail" ${!travelTo && !picked && !pinDraft ? 'hidden' : ''}>${travel}${picked && !travelTo?.city ? box : ''}${form}</div>`;
    updateWorldLocation(); updateWorldLegend();
    if (travelTo) {
      worldSide.querySelector('.travelgo').addEventListener('click', () => { send({ id: heroId, type: 'travel', ...travelTo, units: selected() }); travelTo = null; picked = null; drawWorldSide(); close(); });
      worldSide.querySelector('.travelcancel').addEventListener('click', () => { travelTo = null; drawWorldSide(); });
    }
    if (pinDraft) {
      const note = worldSide.querySelector('.pinnote'); note.focus();
      const save = () => { send({ id: heroId, type: 'world', action: 'pin', x: pinDraft.x, z: pinDraft.z, note: note.value.trim() }); pinDraft = null; drawWorldSide(); };
      note.addEventListener('keydown', e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { e.stopPropagation(); pinDraft = null; drawWorldSide(); } });
      worldSide.querySelector('.pinsave').addEventListener('click', save);
      worldSide.querySelector('.pincancel').addEventListener('click', () => { pinDraft = null; drawWorldSide(); });
    }
  }
  function updateWorldLocation() {
    const h = game.state.entities[heroId], p = h && game.discovery?.worldPos?.(h), el = root.querySelector('.atlas-hud .sc-where');
    if (!el) return;
    // the scroll's top rod (2026-12-02): your square on a small red seal
    const label = p ? `You are in <span class="sc-hanko">${esc(gridLabel(p.x, p.z))}</span>` : 'World map';
    if (el._label !== label) { el._label = label; el.innerHTML = label; }
  }
  // the railway key (2026-11-08): shown while the Railways switch is on and you have a line
  function railKey() {
    const links = Object.values(worldState().rail?.links || {});
    if (!worldMap.layers.rail || !links.length) return '';
    const laying = links.filter(l => !l.done).length;
    const laid = '<svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><line x1="1" y1="5" x2="21" y2="5" stroke="rgba(255,196,96,.9)" stroke-width="4.5" stroke-linecap="round"/><line x1="1" y1="5" x2="21" y2="5" stroke="rgba(52,34,20,.95)" stroke-width="1.6" stroke-linecap="round"/></svg>';
    const dash = '<svg viewBox="0 0 22 10" width="22" height="10" aria-hidden="true"><line x1="1" y1="5" x2="16" y2="5" stroke="rgba(28,18,10,.6)" stroke-width="4.5"/><line x1="1" y1="5" x2="16" y2="5" stroke="rgba(255,232,170,.98)" stroke-width="2" stroke-dasharray="4 3"/><circle cx="19" cy="5" r="2.6" fill="#ffd27a"/></svg>';
    return `<span title="Your railway lines">${laid}Railway <small>${links.length - laying} open</small></span>`
      + (laying ? `<span title="Track still to lay; the dot is the rail gang">${dash}Being laid <small>${laying}, dot: rail gang</small></span>` : '');
  }
  function updateWorldLegend() {
    const el=root.querySelector('.atlas-hud .atlas-legend'); if (!el || !worldMap) return;
    const counts = {};
    for (const it of worldMap.items()) counts[it.kind]=(counts[it.kind] || 0)+1;
    if (worldState().hero) counts.hero=1;
    const places = {}; for (const it of worldMap.items()) if (it.kind === 'hidden') places[it.placeKind] = (places[it.placeKind] || 0) + 1;   // relic sites, unique finds and plain chests each get a row
    const hiddenRows = Object.entries(HIDDEN_KEY).filter(([k]) => places[k]).map(([k, h]) => `<span title="${h.tip}">${atlasGlyphSVG(k)}${h.label} <small>${places[k]}</small></span>`).join('');
    const html=Object.entries(ATLAS_MARKERS).filter(([kind])=>counts[kind]).map(([kind,s])=>kind==='hidden' ? hiddenRows : `<span title="${kind==='site' ? 'Faded: not scouted. Walk close to learn its traits.' : kind==='camp' ? 'Crossed blades: a bandit camp. Faded: cleared.' : s.label}">${kind === 'resource' ? richKeyImg() : atlasGlyphSVG(kind)}${s.label} <small>${counts[kind]}</small></span>`).join('') + (counts.spot ? `<span>Spots <small>${counts.spot} in view, small symbols like the rich ones</small></span>` : '')
      + railKey();
    if (el._html !== html) { el._html = html; el.innerHTML = html; }   // last string: SVG re-serialises, so an innerHTML compare never matched
  }
  function ensureWorldMap() {
    if (worldMap) return;
    worldSide.addEventListener('click', e => {
      const b=e.target.closest('button'); if (!b || !worldMap) return;
      if (b.dataset.zoom) worldMap.zoomBy(+b.dataset.zoom);
      if (b.hasAttribute('data-fit')) worldMap.fit();
      if (b.hasAttribute('data-locate')) worldMap.centerOn(worldState().hero);
      if (b.hasAttribute('data-rail-ledger')) { ledgerOpen = !ledgerOpen; if (!ledgerOpen) ledger.clear(); b.setAttribute('aria-pressed', String(ledgerOpen)); ledgerHtml = ''; drawLedger(); worldMap.invalidate(); }
      if (b.dataset.atlasLayer) {
        const id=b.dataset.atlasLayer, on=!worldMap.layers[id]; worldMap.setLayer(id,on); b.setAttribute('aria-pressed',String(on));
        if (picked && (ATLAS_MARKERS[picked.kind]?.layer===id || picked.kind === 'spot' && id === 'spots') && !on) { picked=null; drawWorldSide(); }
        updateWorldLegend();
      }
      b.blur();
    });
    // the map's own overlay (2026-11-23): the hover line on a plaque at the bottom middle, a small key at the bottom left
    // that folds away with its button (remembered); the how-to line lives in the key button's hover
    const hud = document.createElement('div'); hud.className = 'atlas-hud';
    let keyShut = false; try { keyShut = localStorage.getItem('infamy.atlasKeyShut') === '1'; } catch {}
    hud.innerHTML = `${SCROLL_FILTERS}<div class="atlas-scroll rolled">${SCROLL_CORD}<div class="sc-rod sc-where"></div><div class="sc-sheet"><div class="sc-paper"></div><div class="sc-text"></div></div><div class="sc-rod sc-bot"></div></div>`
      + `<div class="atlas-keybox${keyShut ? ' shut' : ''}"><button type="button" class="atlas-keytoggle" aria-expanded="${!keyShut}" title="North up, 500-unit squares. Drag to pan, wheel to zoom, right-click to pin. Click to fold the key.">Key</button><div class="atlas-legend" aria-label="Map key"></div></div>`;
    root.querySelector('.mapbox').appendChild(hud);
    hud.addEventListener('mousedown', e => e.stopPropagation());
    hud.querySelector('.atlas-keytoggle').addEventListener('click', e => {
      const box = hud.querySelector('.atlas-keybox'), shut = !box.classList.contains('shut');
      box.classList.toggle('shut', shut); e.currentTarget.setAttribute('aria-expanded', String(!shut)); e.currentTarget.blur();
      try { localStorage.setItem('infamy.atlasKeyShut', shut ? '1' : '0'); } catch {}
    });
    worldCanvas = document.createElement('canvas'); worldCanvas.className = 'worldcanvas'; worldCanvas.setAttribute('aria-label', 'World map');
    canvas.after(worldCanvas);
    worldCanvas.width = worldCanvas.clientWidth || 1200; worldCanvas.height = worldCanvas.clientHeight || 686;
    worldMap = createWorldMap({ canvas: worldCanvas, world, resourceSpots, paintConfig, atlasConfig, getState: worldState, onHover: info => {
      const scroll=root.querySelector('.atlas-hud .atlas-scroll'); if (!scroll) return;
      // hover scroll (2026-12-02): unrolls while something is hovered, rolls up a moment after the cursor leaves
      clearTimeout(scroll._roll);
      if (!info) { scroll._roll = setTimeout(() => scroll.classList.add('rolled'), 250); return; }
      const [html, foot] = hoverHtml(info), text = scroll.querySelector('.sc-text'), bot = scroll.querySelector('.sc-bot');
      if (text._html !== html) { text._html = html; text.innerHTML = html; }
      if (bot.textContent !== foot) bot.textContent = foot;
      scroll.classList.remove('rolled');
    } }); worldMap.attach();
    const local = e => { const r = worldCanvas.getBoundingClientRect(); return [(e.clientX - r.left) * worldMap.view.w / r.width, (e.clientY - r.top) * worldMap.view.h / r.height]; };
    const scouted0 = () => worldState().scoutedSites || [];
    const card = document.createElement('div'); card.className = 'townhover'; card.hidden = true; root.appendChild(card);
    const esc2 = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    worldCanvas.addEventListener('mousemove', e => {
      const [px, py] = local(e), hit = worldMap.hit(px, py), hint = !hit && worldMap.hintAt(px, py);
      let c = hint ? { title: `${hint.name} town, roughly`, sub: 'Somewhere near here', lines: [['', hint.founded ? `The old surveyor says the ${hint.name} built near here.` : `The old surveyor says the ${hint.name} will build near here.`],
        ['', 'Ride close and you will find the town.'], ['', 'Click the mark to open your goal.']] } : null;
      const pick = !c && !hit && worldMap.goalSiteAt(px, py), ps = pick && game.landOffice?.sites?.(clan)?.find(s => s.id === pick.id);
      if (ps) { const n = Object.entries(ps.traits?.nodes || {}).filter(([, v]) => v).map(([k, v]) => `${v > 1 ? `${v} x ` : ''}${RICH_NAME[k] || k}`);
        c = { title: "The surveyor's pick", sub: ps.region || '', lines: [['', `Soil ${ps.traits.soil}, water ${ps.traits.water}, defence ${ps.traits.defense}`],
          ['', n.length ? `Close by: ${n.join(', ')}` : 'No rich ground close by'], ['', ps.campWarn ? `Bandit camp ${ps.campDistance} away: bring crew` : 'No bandit camp near'],
          ['', 'A suggestion only: you may found on any open ground']] }; }
      if (!c) c = hit?.kind === 'town' ? hoverCard(hit, { clan, clanName: id => game.state.clans?.[id]?.name || id, roads: game.state.frontier?.roads }) : null;
      // spots, sites, nodes, camps and crossings (same text as the minimap): their details go on row 2 of the plaque,
      // not a second card at the cursor (2026-12-01)
      let detail = '';
      if (hit?.kind === 'spot') detail = spotInfo({ ...hit, kind: hit.featureKind }, game.state.frontier?.spots?.[hit.id]).lines.filter(Boolean).join(', ');
      const tipKind = { site: 'site', resource: 'node', camp: 'camp', bridge: 'bridge', ford: 'ford', pass: 'pass' }[hit?.kind];
      if (!c && tipKind) {
        const w = game.state.world, t = featureTip(tipKind, { ...hit, kind: hit.featureKind }, { camps: w?.camps, scouted: worldMap.layers.revealAll ? world.sites.map(s => s.id) : [...scouted0()], rules: game.settings?.bandits?.worldCamps, rivers: world.rivers, world, bridges: game.state.frontier?.bridges });
        detail = t.lines.filter(Boolean).join(', ').replace(/ · /g, ', ');
      }
      if (detail !== plaqueDetail) { plaqueDetail = detail; worldMap.invalidate(); }
      if (!c) { card.hidden = true; return; }
      card.innerHTML = `<b>${esc2(c.title)}</b><i>${esc2(c.sub)}</i>` + c.lines.map(([k, v]) => `<div><span>${esc2(k)}</span>${esc2(v)}</div>`).join('');
      const r = root.getBoundingClientRect();
      card.style.left = `${e.clientX - r.left + 14}px`; card.style.top = `${e.clientY - r.top + 14}px`; card.hidden = false;
    });
    worldCanvas.addEventListener('mouseleave', () => { card.hidden = true; plaqueDetail = ''; });
    worldCanvas.addEventListener('click', e => {
      if (worldMap.wasDrag()) return;
      if (!worldMap.hit(...local(e)) && worldMap.hintAt(...local(e))) { card.hidden = true; close(); openGoal(); return; }   // a rival mark: the goal card
      picked = worldMap.hit(...local(e));
      const p=canvasToWorldPoint(...local(e));
      // clicking a marked place travels to it, landing about half a screen (26 units) away on the screen-lower side, never on top
      travelTo = !canTravel() ? null : picked?.kind === 'capital' ? { city: true } : !picked ? p : (Number.isFinite(picked.x) && Number.isFinite(picked.z) ? { x: Math.round(picked.x + 18), z: Math.round(picked.z + 18) } : null);
      // your town: a small View / Cancel confirm beside it (2026-11-25); if it cannot be viewed, the full panel (F4.4d)
      if (picked?.kind === 'town' && picked.owner === (game.state.entities[heroId]?.owner ?? clan) && picked.stock) { card.hidden = true; if (viewTown?.(picked.id, e.clientX, e.clientY)) { picked = null; return; } openTown(picked.id); return; }
      drawWorldSide();
    });
    worldCanvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      const [px, py] = local(e), hit = worldMap.hit(px, py);
      if (hit?.kind === 'pin') { send({ id: heroId, type: 'world', action: 'unpin', pin: hit.id }); picked = null; pinDraft = null; }
      else { const p = canvasToWorldPoint(px, py); if (!p) return; pinDraft = p; }
      drawWorldSide();
    });
  }
  const canvasToWorldPoint = (px, py) => { const p = canvasToWorld(px, py, worldMap.view); return px<24 || py<24 || p.x<0 || p.z<0 || p.x>=world.size.w || p.z>=world.size.h ? null : { x: Math.min(world.size.w-1,Math.round(p.x)), z: Math.min(world.size.h-1,Math.round(p.z)) }; };
  function setTab(t) {
    if (!world) t = 'city';
    tab = t; root.classList.toggle('world', t === 'world'); worldSide.hidden = t !== 'world';
    for (const b of tabs.querySelectorAll('button')) b.className = b.dataset.tab === t ? 'on' : '';
    if (t === 'world') {
      tip.hidden = true; ensureWorldMap();
      worldMap.resize();
      worldMap.invalidate(); drawWorldSide();
    } else map?.invalidate();
    drawLedger();
  }

  const isOpen = () => !root.hidden;
  function open() {
    root.hidden = false;
    // M opens straight to World while the hero is out on the island (W3 puts heroes there)
    // watching the city (2026-11-08): the city deployment map first instead
    if (world && game.state.entities[heroId]?.place === 'world') setTab(document.body.classList.contains('city-watching') ? 'city' : 'world');
    deploymentData.update(true, true);
    if (!map) {
      // made on first open, when the canvas has its size on screen
      map = createMinimap({ canvas, game, district, view, fog, heroId, clan, selected, send, big: true, layers, onHover: hover, onPick: close, overlay });
    }
    map.invalidate(); drawSide();
  }
  function close() { if(root.hidden)return;root.hidden = true; if (ledgerEl) ledgerEl.hidden = true; tip.hidden = true; travelTo=null;pinDraft=null;picked=null;pointPicker = null; destinationPicker=null;onClose(); }
  const toggle = () => (isOpen() ? close() : open());

  let shownData = null;
  let shownWorldRevision = null;
  function update() {
    if (isOpen() && tab === 'world' && worldMap) {
      const w = game.state.world?.pins?.[clan], revision = Math.floor(game.state.tick / 5) + ':' + (w?.length || 0);
      worldMap.frame(revision);
      if (revision !== shownWorldRevision) { shownWorldRevision = revision; updateWorldLocation(); updateWorldLegend(); drawLedger(); }
      return;
    }
    if (!isOpen() || !map) return;
    const data = deploymentData.update();
    const changed = data !== shownData;
    map.update(changed);
    if (changed) { shownData = data; drawSide(); }
  }
  // Deployment menu docked on the right of the map: Sectors on, the map's own sector list hidden
  function dock(on, sector) {
    root.classList.toggle('docked', on);
    if (sector && overlay.sectors.some(s => s.id === sector)) selectedSector = sector;
    if (on) { layers.deployment = true; if (!isOpen()) open();
      // the World tab hides the Deployment menu: in the city it docks on the City tab (2026-11-20: the lieutenant's
      // Show me opened the World tab, left there by the surveyor's tour, and showed nothing)
      if (tab === 'world' && game.state.entities[heroId]?.place !== 'world') setTab('city'); }
    else pointPicker = null;
    syncLayers(); drawSide(); map?.invalidate();
  }
  return { open, close, toggle, isOpen, update, dock, observe:()=>deploymentData.update(false),
    diagnostics:()=>({raster:map?.diagnostics(),overlay:overlay.diagnostics?.(),portraits:portraits.size}),
    focusSector: id => { if (overlay.sectors.some(s => s.id === id)) { selectedSector = id; flashUntil=performance.now()+1200; map?.invalidate(); } },
    pickDestination(callback) { pointPicker=null;destinationPicker=callback;layers.deployment=true;syncLayers();open(); },
    cancelPick() {pointPicker=null;destinationPicker=null;},
    // the surveyor's tour (2026-11-06 20:45): open the World tab on a site with sites and resources showing
    tourTo(id, span = 2600) {
      const t = siteXZ[id]; if (!world || !t) return false;
      if (!isOpen()) open(); setTab('world'); ensureWorldMap();
      worldMap.setLayer('sites', true); worldMap.setLayer('resources', true);
      tourStop = { x: t.x, z: t.z, r: game.frontier?.data?.founding?.traits?.nodeRadius ?? 600 }; worldMap.focus(t, span); worldMap.invalidate(); return true;
    },
    endTour() { tourStop = null; worldMap?.invalidate(); },
    // after the old surveyor's talk on rival towns (goals pass): the World tab on the whole island, marks showing
    showRivalHints() { if (!world) return false; if (!isOpen()) open(); setTab('world'); ensureWorldMap(); worldMap.fit(); worldMap.invalidate(); return true; },
    // war 8d-4: open the World tab on a point (the war alert's Show on map)
    showAt(x, z, span = 2600) { if (!world) return false; if (!isOpen()) open(); setTab('world'); ensureWorldMap(); worldMap.focus({ x, z }, span); worldMap.invalidate(); return true; },
    pickPoint(sector, callback) { selectedSector = sector; pointPicker = { sector, callback }; layers.deployment = true; syncLayers(); open(); }, picking: () => !!pointPicker, ping: (x, z) => map?.ping(x, z) };
}
