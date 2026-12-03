import { modeRules } from './sim/modes/index.js';
import { quietDom } from './dom_quiet.js';
quietDom();   // perf 2026-12-03: writes that change nothing are skipped (dom_quiet.js)
import {createShopUI} from './shop_ui.js';
import { createHQStash } from './inventory_ui.js';
import {watchCrewGroup} from './crew_watch.js';
import { createUtilityMenu } from './utility_menu.js';
import { createWarLanternButton } from './war_lantern_button.js';
import { createWarBanner } from './war_banner.js';
import { createWarCampPanel } from './war_camp_panel.js';
import { createTownWarPanel } from './town_war_panel.js';
import { createWarBar } from './war_bar.js';
import { createWarWatch } from './war_watch.js';
import { createWarTermsPanel } from './war_terms_panel.js';
import { createWarOutcomeMenu } from './war_outcome_menu.js';
import { createSimWorkerClient } from './sim_worker_client.js';
import { createStealthBadge } from './stealth_badge.js';
import { createStationClock } from './station_clock.js';
// Wires the game together: load data, run the rules at a fixed tick, draw every frame.
import { createGame, TICK_RATE } from './sim/game.js';
import { setupMatch } from './sim/setup_match.js';
import { loadSave, heroOf, decode } from './sim/save.js';
import { createCampaignEnd } from './campaign_end.js';   // Z6: the victory and defeat screens
import { chooseMatch } from './start_screen.js';
import { createView } from './render/view.js';
import { onKey, onAction, onKeyFirst, keybinds, moveCommand, panAxes, edgeAxes, setGameplayInput, setSprint, sprintOn } from './input.js';
import { createHireMenu } from './hire_menu.js';
import { interactionDoor as selectInteractionDoor } from './door_interaction.js';
import { createClinicMenu } from './clinic_menu.js';
import { createPoliceMenu } from './police_menu.js';
import { createLieutenantTalk } from './lieutenant_talk.js';
import { createSurveyorTalk } from './surveyor_talk.js';
import { createStationMenu } from './station_menu.js';
import { createStableMenu } from './stable_menu.js';
import { createVehiclesPanel } from './vehicles_panel.js';
import { createLandOfficeMenu } from './land_office_menu.js';
import { createGoalCard } from './goal_card.js';
import { createSiteMenu } from './site_menu.js';
import { createLieutenantPanel } from './lieutenant_panel.js';
import { createCityWatch } from './city_watch.js';
import { createTownView } from './town_view.js';
import { createInteriorPeek } from './interior_peek.js';
import { createContractMenu } from './contract_menu.js';
import { createHeatBadge } from './heat_badge.js';
import { createFps } from './fps.js';
import { frontierReport } from './frontier_report.js';
import { createFrontierPanel } from './frontier_panel.js';
import { createFrontierBuildUI } from './frontier_build_ui.js';
import { createFoundButton } from './found_button.js';
import {withWorkerPresentations,workerLocation} from './worker_details.js';
import { drawableTowns, drawableWarSites, townSignature, townProps } from './town_props.js';
import { createTownGrowthFx } from './town_growth_fx.js';
import { createTownHover } from './town_hover.js';
import { createStructureBars } from './structure_bars.js';
import { createAbilityRows } from './ability_rows.js';
import { createSiteFlash } from './site_flash.js';   // war 7c-4: a camp building site with no workers flashes
import { createGarrisonCard } from './garrison_card.js';
import { createWinchCard } from './winch_card.js';
import { createStructureCard } from './structure_card.js';
import { createFieldGuide } from './field_guide.js';   // 2026-11-25: weapons x targets page from the live tables
import { installDamageTip } from './damage_tip.js';   // 2026-11-25: damage taken hover on ship and building health bars   // 7c-3b: town building card, house garrisons
import { makeSpotIndex } from './sim/resource_spots.js';
import { visibleSpots, spotInfo } from './resource_spot_props.js';
import { isDiscovered } from './world_map.js';
import { createTownsOverview } from './towns_overview.js';
import { createRyoBadge } from './ryo_badge.js';
import { createLootNotice } from './loot_notice.js';
import { drawCrest } from './render/banners.js';
import { createCrewInput, bodyDistance } from './crew_input.js';
import { shoreWanted } from './landing_shore.js';   // ships S6b
import { createActionBar } from './action_bar.js';
import { createCrewBar } from './crew_bar.js';
import { createSelectionPanel, unitWhere, unitName } from './selection_panel.js';
import { createUnitFrames, frameTarget } from './unit_frames.js';
import { createRidePanel } from './ride_panel.js';   // Vehicle and mount panel (2026-12-03)
import { createBuildingPanel } from './building_panel.js';
import { createInteriorInfo } from './interior_info.js';
import { createSound } from './render/sound.js';
import { createFog } from './render/fog.js';
import { bindCrewNumberKeys } from './crew_hotkeys.js';
import { DEV, TEST } from './test_params.js';
import { createMinimap } from './minimap.js';
import { createGameMap } from './game_map.js';
import { createPresentationMode } from './presentation_mode.js';
import { createHudLayout, currentLayoutName, fetchLayout, DEFAULT_LAYOUT } from './hud_layout.js';
import { hqCampingNoticeVisit } from './hq_camping_notice.js';
import { bindFullscreen } from './fullscreen.js';
import { bindControlTooltips } from './control_tooltips.js';
import { createDeploymentPanel } from './deployment_panel.js';
import { createCharacterPanel } from './character_panel.js';
import { createGameSettings } from './game_settings.js';
import { createVideoSettings } from './video_settings.js';
import { createSaveStore, serverBackend, usable as usableSave } from './save_store.js';
import { saveLoadURL, saveFromURL } from './save_menu.js';
import { createGameMusic } from './game_music.js';
import { bindGameShell } from './game_shell.js';
import { createSelectionDock } from './selection_dock.js';
import { createNewsCallouts } from './news_callouts.js';
import { createTopBar } from './top_bar.js';
import { createStandingsPanel } from './standings_panel.js';
import { refreshKeyHints } from './key_hints.js';
import { createCombatLog } from './combat_log.js';
import { createCombatLogWindow } from './combat_log_ui.js';
import { createLoadingPrint } from './loading_print.js';
import { setText } from './set_text.js';

const $ = id => document.getElementById(id);
bindFullscreen($('fullscreenbtn'));
bindGameShell();
const controlTips = bindControlTooltips($('controls'));
const loadingPrint = createLoadingPrint($('loading'));   // woodblock loading screen (2026-12-01)
const status = msg => loadingPrint.status(msg);
const getJSON = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}`);
  return r.json();
};

async function start() {
  setGameplayInput(false);
  status('Loading the district...');
  const [district, catalog, cutouts, interiors, parts, recipes, unitsFile, civilians, bandits, buildingInfo, police, settings, bots, world, frontier, worldChunksFile, worldPaint, crossings, biomeProps, coastline, worldAtlas, resourceSpots, resourceSpotRules] = await Promise.all([
    getJSON('data/port_town.json'), getJSON('data/art.json'),
    getJSON('art/cutouts.json'), getJSON('data/interiors.json'), getJSON('data/interior_parts.json'),
    getJSON('data/room_recipes.json'), getJSON('data/units.json'), getJSON('data/civilians.json'), getJSON('data/bandits.json'), getJSON('data/buildings.json'), getJSON('data/police.json'), getJSON('data/settings.json'), getJSON('data/bots.json'), getJSON('data/world.json'), getJSON('data/frontier.json'), getJSON('data/world_chunks.json'), getJSON('data/world_paint.json'), getJSON('data/world_crossings.json'), getJSON('data/biome_props.json'), getJSON('data/coastline.json'), getJSON('data/world_atlas.json'), getJSON('data/world_spots.json'), getJSON('data/resource_spots.json')]);

  const worldChunks = { ...worldChunksFile, paint: { ...worldPaint, ...crossings }, biomeProps, coastline };   // island art and painting settings

  // No sim, bot or game clock runs until Start is pressed. Test presets still boot directly.
  const startSaves = createSaveStore(serverBackend('/saves'));
  const bootSave = saveFromURL(location.href);
  const selected = bootSave ? { loadSave: bootSave } : ['ninja', 'bot', 'shakedown'].includes(TEST.setup)
    ? { clan: TEST.ninja ? 'shinobi' : 'yakuza' }
    : await chooseMatch({ root: $('startscreen'), loading: $('loading'),
      startRyo: settings.costs?.startRyo ?? unitsFile.rules.startRyo, cycles: settings.season?.cycles ?? 10, drawCrest, saves: startSaves });
  status('Preparing the city...');
  // Single player runs the rules here. In multiplayer the server runs them instead.
  // data/settings.json (the numbers picked before a game) is laid over the detail files inside the sim
  // Lean Classic (2026-11-05): the mode is fixed once here (start screen or the save), and a match
  // without the island never builds the island, its camps or the frontier, in the sim or the view.
  const bootFile = selected.loadSave ? await startSaves.read(selected.loadSave) : null;
  const combatLog = createCombatLog(); combatLog.load(bootFile?.combatLog);   // combat log (2026-11-30): kept in the save, read-only view of the sim's events
  const island = modeRules(bootFile ? decode(bootFile.state) : { match: selected }).island;
  const islandOnly = v => island ? v : null;
  const railways = await getJSON('data/railways.json').catch(() => null);   // train plan: railway rules
  const weatherCfg = await getJSON('data/weather.json').catch(() => null);
  const wildlifeCfg = await getJSON('data/wildlife.json').catch(() => null);
  const hiddenCfg = await getJSON('data/hidden_places.json').catch(() => null);   // hidden places and rumours (world variety P3)   // crows and animals, visual only so far (wildlife W1, 2026-11-24)   // frontier weather, visual only (2026-11-20)
  const castleBlueprint = await getJSON('data/castle_default.json').catch(() => null), campaignZones = await getJSON('data/campaign_zones.json').catch(() => null);   // Z4: castles and zones
  const simOptions = { district, catalog, cutouts, interiors, parts, recipes, units: unitsFile, civilians, bandits, police, settings, world: islandOnly(world), worldChunks: islandOnly(worldChunks), resourceSpots: islandOnly(resourceSpots), resourceSpotRules: islandOnly(resourceSpotRules), animals: islandOnly(wildlifeCfg?.animals), folk: islandOnly(wildlifeCfg?.folk), hidden: islandOnly(hiddenCfg), frontier: islandOnly(frontier && { ...frontier, railways, castleBlueprint, campaignZones, ...(DEV ? { dev: true } : {}), fixtureTowns: false }) };   // E6b: no fixture towns in real games   // the worker gets the same options, frontier included
  const matchOptions = { ...selected, bots, spawns: district.spawns, test: TEST, seed: Math.floor(Math.random() * 2147483646) + 1 };   // seed: per-game bot site picks (E6)
  // A read-only replica supplies existing UI queries and static geometry. Only
  // the worker advances the match, including while Map/Deployment is open.
  const game = createGame(simOptions);
  const units = game.settings.units;   // hire prices etc. as the settings made them
  // Continue / Load from the start screen: the display copy and the worker both boot from the file.
  let saveFile = null, heroId;
  if (selected.loadSave) {
    saveFile = bootFile;
    loadSave(game, saveFile, { bots });   // migrates the file in place; only the display copy uses the result
    heroId = heroOf(game);
    if (bootSave) history.replaceState(null, '', location.pathname);   // consume the one-shot load request
  } else ({ heroId } = setupMatch(game, matchOptions));
  { const c = game.state.clans?.[game.state.entities[heroId]?.owner]; document.body.dataset.clan = c?.faction || c?.kind || 'yakuza'; }   // menu accent colour per clan (menu_shell.css)
  const simClient = await createSimWorkerClient({game,options:simOptions,match:matchOptions,save:saveFile,
    onError:error=>{status(error.message);const banner=$('pausedbanner');banner.hidden=false;
      banner.textContent='Simulation stopped: '+error.message+', Reload to restart';console.error(error);}});
  // Prevent accidental browser-console calls from creating a second simulation.
  game.step = () => { throw new Error('Simulation runs in its worker; send commands instead'); };
  addEventListener('pagehide',()=>simClient.dispose(),{once:true});

  let view;
  try {
    view = await createView({
      canvas: $('view'), fxLayer: $('fx'), district, catalog, parts, scenery: game.scenery, rooms: game.rooms, world: simOptions.world, worldChunks: simOptions.worldChunks, cutouts, resourceSpots: simOptions.resourceSpots, spotConfig: frontier?.townArt?._spots, hallSeconds: frontier?.war?.channel?.seconds ?? 60, hiddenPlaces: simOptions.hidden?.places || null, weather: weatherCfg, wildlife: wildlifeCfg,
      doors: game.doors.filter(d => (!d.ninja || game.state.clans.player.kind === 'ninja') && (!d.gate || modeRules(game.state).island)), units, ships: campaignZones?.ship && castleBlueprint ? { bp: castleBlueprint, rules: campaignZones } : null, shore: () => shoreWanted(game, game.state.entities[heroId]?.owner),   // back windows: Shinobi only; the island gate: campaign only (W3.5)
    });
  } catch (e) {
    status('This browser could not start WebGL, which the game needs.');
    throw e;
  }
  // Video settings (Settings > Video, 2026-11-07): applied live and kept in this browser
  const video = createVideoSettings();
  view.setVideo(video.get());
  view.setHallChannels(warId => game.frontier?.warEnd?.view(warId) || null);   // the channel bar over a hero taking a hall
  video.subscribe(v => view.setVideo(v));

  // Fog of war: the screen shows only what your clan can see
  const fog = createFog({ vision: game.vision, clan: 'player', on: true });

  // the button flips day and night (Shift+N, test builds; N is the relic key, make camp moved to Shift+T, 2026-12-01); with the clock running it also shows the time to the next flip
  const label = () => {
    const c = game.state.clock, s = c ? Math.ceil(c.left / TICK_RATE) : 0;
    const left = c ? ` in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
    $('daynight').textContent = `${view.isNight() ? 'Day' : 'Night'}${left} (Shift+N)`;
    document.body.classList.toggle('night', view.isNight());
  };
  // Day and night belong to the sim (townsfolk follow it): Shift+N sends a 'time' command and
  // the screen follows the state after each tick
  const pending = [];
  const toggleNight = () => pending.push({ type: 'time' });
  // dev only (test_params.js DEV): flipping day and night by hand
  // first, because Shift+N would otherwise fall back to the bare N relic binding
  if (DEV) onKeyFirst(e => e.code === 'KeyN' && e.shiftKey && !e.ctrlKey && !e.altKey ? (toggleNight(), true) : false);
  $('daynight').addEventListener('click', e => { if (DEV) toggleNight(); e.currentTarget.blur(); });
  label();
  if (DEV) onKey('F3', () => view.toggleDebug());
  // Space at a door: go through it, or at the clinic's / police box's / HQ's ring open its menu (no interior)
  onAction('use', () => {
    if (stationMenu.calling()) { stationMenu.boardCall(); return; }   // All aboard called: Space boards now (2026-11-08)
    if (warOutcome.use()) return;   // at a ruined hall of your war: take it (war 8a-3)
    // train robbery (sim/frontier/rail.js prompt): cash the stolen chest, rob a stopped train, or set a charge on the line
    { const rp = game.frontier?.rail?.prompt?.(game.state.entities[heroId]); if (rp?.mode) { pending.push({ id: heroId, type: 'frontier', action: 'rail', mode: rp.mode }); return; } }
    if (game.groundItems?.nearest(game.state.entities[heroId])) { pending.push({ id: heroId, type: 'groundItem', action: 'pick' }); return; }   // a dropped bag item (sim/ground_items.js)
    if (game.wildAnimals?.sellPrompt(game.state.entities[heroId])) { pending.push({ id: heroId, type: 'sellHides' }); return; }   // sell the clan's hides at an own market (wildlife W5)
    if (game.wildAnimals?.catchPrompt(game.state.entities[heroId])) { pending.push({ id: heroId, type: 'catchHorse' }); return; }   // catch a wild horse (wildlife W6)
    // the ship between the city harbour pier and your castle dock (2026-11-19): board here, or skip the crossing
    { const sp = game.ferry?.prompt(game.state.entities[heroId]); if (sp) { pending.push({ id: heroId, type: 'frontier', action: 'ferry', mode: sp.riding ? 'skip' : 'board' }); return; } }
    // your war ship (sim/frontier/ships.js, ships S2): beside it at the shore All aboard, aboard at the shore everyone steps off
    if (game.ships?.prompt(game.state.entities[heroId])) { pending.push({ id: heroId, type: 'use', units: [] }); return; }
    if(game.itemServices.near(game.state.entities[heroId])||game.itemServices.merchantNear?.(game.state.entities[heroId])){shop.open();return;}   // the blacksmith, or your town's merchant stall (2026-11-26)
    // on the island at your omnibus station, or by your omnibus away from the gate: travel (2026-11-06)
    if (stableMenu.isOpen() || stableMenu.at()) { stableMenu.toggle(); return; }
    if (stationMenu.at()) { stationMenu.toggle(); return; }
    // at your town hall: talk to its governor (2026-11-07: no figure stands there any more)
    const gov = game.governorNear?.(heroId);
    if (gov) { pending.push({ id: heroId, type: 'lieutenant', guide: 'governor' }); townTalk(gov.governor); return; }
    // by a raider's War Lantern at your business: knock it down (checkpoint 5)
    const door0 = interactionDoor();
    const innerDoor = !door0 && game.interiorDoorNear(heroId);
    const lantern = !door0?.menu && raidOnMe(true);
    if (lantern) { pending.push({ id: heroId, type: 'business', action: 'knock', business: lantern.business }); return; }
    if (innerDoor) { pending.push({ id: heroId, type: 'interiorDoor' }); return; }
    // a Shinobi boss by a lantern at night, no door here: snuff it (sim/stealth.js)
    if (!door0 && game.stealth.snuffable(game.state.entities[heroId])) { pending.push({ id: heroId, type: 'snuff' }); return; }
    const menu = door0?.menu;
    if (menu === 'clinic') clinicMenu.toggle();
    else if (menu === 'police_box' || menu === 'police_hq') policeMenu.toggle(menu);
    else if (menu === 'contracts') contractMenu.toggle();
    else if (menu === 'land_office') landOfficeMenu.toggle();   // E1: founding permit and settlers
    else if (menu === 'surveyor') surveyorTalk.toggle();   // the old surveyor by the Land Office (2026-11-06 20:45)
    else if (menu === 'lieutenant') lieutenantTalk.toggle();   // goal steps: the lieutenant at the gate (2026-11-06)
    else if (menu === 'rail_station') {   // the city railway station by the gate (2026-11-07)
      // open to you once you hold (or have used) a founding permit (2026-11-07)
      const own = game.state.entities[heroId]?.owner, clan = game.state.clans?.[own];
      const founded = Object.values(game.state.frontier?.settlements || {}).some(t => t.owner === own && t.founded);
      if (clan?.permit || founded) stationMenu.toggle();
      else callout('The railway station is for permit holders: buy a founding permit at the Land Office first', 'news', 4000);
    }
    else if (menu === 'capital_stable') {   // the capital stable (2026-11-07): buy horses and vehicles for clan ryo, permit holders
      const own = game.state.entities[heroId]?.owner, clan = game.state.clans?.[own];
      const town = Object.values(game.state.frontier?.settlements || {}).some(t => t.owner === own && !t.capital);
      if (stableMenu.isOpen()) stableMenu.close();
      else if (clan?.permit || town) stableMenu.openCapital();
      else callout('The capital stable sells to permit holders: buy a founding permit at the Land Office first', 'news', 4000);
    }
    else if (door0?.gate && siteMenu.wanted()) siteMenu.toggle();   // the island gate menu when there is more than one way out (20:40)
    else { pending.push({ id: heroId, type: 'use', units: crewInput.selected() }); sound.cue('use_1', 0.45); }   // selected crew come in too
  });
  // a rival's raid on one of your businesses (the newest); near = only one whose lantern the hero can knock down now
  const raidOnMe = (near = false) => Object.values(game.state.attacks || {})
    .filter(a => a.mode === 'raid' && a.defender === game.state.entities[heroId]?.owner && (!near || (game.state.entities[heroId]?.place !== 'world' && game.businesses.canKnock(heroId, a.business).ok))).pop();   // near: no knock-down prompt or Space while the boss is on the island, even if crew stand by the lantern (2026-11-26)
  const alarmSeen = new Set();
  // big callouts at the top of the screen, queued so two at once don't overwrite each other
  const callouts = [];
  let calloutBusy = false;
  function callout(text, kind, ms = 2700) {   // ms: how long it stays (contract results linger 5 s, 2026-10-21)
    callouts.push({ text, kind, ms }); combatLog.note(game.state, text, 'w');   // every callout is kept in the combat log as News
    if (calloutBusy) return;
    const next = () => {
      const c = callouts.shift(), el = $('callout');
      if (!c) { calloutBusy = false; return; }
      calloutBusy = true;
      el.textContent = c.text; el.className = c.kind; el.hidden = false;
      el.style.animationDuration = `${(c.ms - 100) / 1000}s`;
      void el.offsetWidth; el.classList.add('show');
      setTimeout(next, c.ms);
    };
    next();
  }
  const contractCallout = (text, kind = 'news') => callout(text, `${kind} contract`, 5000);
  $('raidalarm').addEventListener('dblclick', () => { const a = raidOnMe(); if (a) { const p = a.lantern || a.spot; view.jumpTo(p.x, p.z); } });
  // Hero abilities aim at the mouse point on the ground
  let mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; });
  // no Get in / Step out label on hovering a vehicle any more (2026-11-08): a right-click pops the crew in, with a gold flash
  const busIcon = $('busicon'); if (busIcon) busIcon.hidden = true;
  // Shinobi (2026-10-20): a lit lantern under the mouse, within snuffReach of the boss at night,
  // says "Snuff"; a left-click on it snuffs it (before the crew clicks see it)
  let hoverLamp = null;
  function lampAt() {
    const h = game.state.entities[heroId], st = game.stealth;
    if (!st || !h || game.state.clans[h.owner]?.kind !== 'ninja' || (h.place==='street'&&!game.state.night)) return null;
    // measured from where the lantern glows on screen, not its foot (2026-10-21: it picked the wrong one)
    const off = new Set(game.state.lightsOut), near = l => Math.min(Infinity, ...view.lampScreen(l.prop).map(q => Math.hypot(q.x - mouse.x, q.y - mouse.y)));
    return st.lights.filter(l => l.place===h.place&&!off.has(l.prop) && Math.hypot(l.x - h.x, l.z - h.z) < st.rules.snuffReach && near(l) < 45).sort((a, b) => near(a) - near(b))[0] || null;
  }
  addEventListener('mousedown', e => {
    if (e.button !== 0 || !hoverLamp || e.target.closest('button, #bar, #hud, #partyframes, #crewcommands, #utilitymenu')) return;
    pending.push({ id: heroId, type: 'snuff', prop: hoverLamp.prop });
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  // the unit ability row over the bar (ability_rows.js): special1..4, by default Shift + Q, E, R, F
  for (let i = 0; i < 4; i++) onAction(`special${i + 1}`, () => { abilityRows?.key(i, view.screenToGround(mouse.x, mouse.y)); });
  // hero abilities: ability1..4 run the sim's slots Q, E, R, F (the slot names stay; the keys are rebindable)
  for (const [slotIndex, slot] of ['Q', 'E', 'R', 'F'].entries()) onAction(`ability${slotIndex + 1}`, () => {
    // the omnibus (sim/omnibus.js, 2026-11-06): Q inside steps everyone out; Q right by a parked one gets in
    if (slot === 'Q' && crewInput.omnibusKey()) return;
    const p = view.screenToGround(mouse.x, mouse.y);
    // Shinobi Q / F go for the unit in the target frame when there is one (2026-10-21)
    const h = game.state.entities[heroId], target = h && frameTarget(game.state, heroId, crewInput.looked?.() ? [crewInput.looked()] : [], crewInput.tabbed?.(), e => !game.vision || game.vision.canSee(h.owner, e));
    pending.push({ id: heroId, type: 'ability', slot, ...(p ? { x: p.x, z: p.z } : {}), ...(target ? { target } : {}) });
  });
  // Camera: arrow keys pan, Home or the button snaps back to the hero
  onAction('cameraHero', () => view.snapBack());
  $('snap').addEventListener('click', e => { view.snapBack(); e.currentTarget.blur(); });
  onAction('zoomIn', () => view.zoomBy(1.1));
  onAction('zoomOut', () => view.zoomBy(0.9));
  addEventListener('wheel', e => view.zoomBy(e.deltaY > 0 ? 0.9 : 1.1), { passive: true });

  const hqStash = createHQStash({game, heroId, send:c => pending.push(c),
    onOpen:() => {characterPanel.close();setGameplayInput(false);}, onClose:() => setGameplayInput(true)});
  const shop=createShopUI({game,heroId,view,send:c=>pending.push(c),hidden:()=>gameMap.isOpen()||hudLayout.isEditing(),onOpen:()=>{characterPanel.close();hqStash.close();setGameplayInput(false);},onClose:()=>setGameplayInput(true)});
  // Hire menu: only reads the state and sends 'hire' commands, like a bot would
  let townSig = '', townGrowthFx = null, gatesOpen = new Set(), gatesTick = -1;
  const spotIndex = makeSpotIndex(resourceSpots), spotConfig = frontier?.townArt?._spots;
  const spotTip = document.createElement('div'), twinkle = document.createElement('div');
  spotTip.className = 'townhover'; spotTip.hidden = twinkle.hidden = true;
  twinkle.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" fill="currentColor"/></svg>';   // drawn sparkle, no glyph
  twinkle.style.cssText = 'position:fixed;pointer-events:none;color:#fff0bd;z-index:12;line-height:1';
  document.body.append(spotTip, twinkle);
  let spotMouse = null;
  addEventListener('mousemove', e => { spotMouse = e.target?.closest?.('canvas#view') ? { x: e.clientX, y: e.clientY } : null; });
  addEventListener('blur', () => { spotMouse = null; });
  function updateSpotHover() {
    const hero = game.state.entities[heroId];
    spotTip.hidden = twinkle.hidden = true;
    if (!spotMouse || !spotConfig || hero?.place !== 'world' || gameMap.isOpen() || !$('controls').hidden) return;
    const point = view.screenToGround(spotMouse.x, spotMouse.y);
    if (!point) return;
    const candidates = visibleSpots(spotIndex, { ...point, radius: spotConfig.pieceReach,
      known: (x, z) => isDiscovered(world, game.state.world?.discovered?.[hero.owner] ?? '0', x, z) });
    let picked = null, best = spotConfig.hoverRadius;
    for (const spot of candidates) for (const [dx, dz] of spot.pieces) {
      const distance = Math.hypot(point.x - spot.x - dx, point.z - spot.z - dz);
      if (distance < best) { best = distance; picked = { spot, x: spot.x + dx, z: spot.z + dz }; }
    }
    if (!picked) return;
    const info = spotInfo(picked.spot, game.state.frontier?.spots?.[picked.spot.id]);
    spotTip.textContent = `${info.title}: ${info.lines.join(', ')}`;
    Object.assign(spotTip.style, { left: `${Math.min(innerWidth - 260, spotMouse.x + 16)}px`, top: `${Math.min(innerHeight - 110, spotMouse.y + 16)}px` });
    const screen = view.unitToScreen(picked.x, picked.z, 1);
    Object.assign(twinkle.style, { left: `${screen.x}px`, top: `${screen.y}px`, fontSize: `${spotConfig.twinkleSize * (1 + spotConfig.twinklePulse * Math.sin(performance.now() / spotConfig.twinklePeriodMs))}px` });
    spotTip.hidden = twinkle.hidden = false;
  }
  const foundButton = createFoundButton({ root: $('foundtown'), game, heroId, view, send: c => pending.push(c), onStart:()=>{frontierBuildUI?.cancel();crewInput.clear();}, blocked:()=>gameMap.isOpen() || !$('controls').hidden || hudLayout.isEditing() || gameSettings.isOpen() });
  const hireMenu = createHireMenu({ panel: $('hire'), money: $('money'), game, units, heroId, catalog, openStash:() => {hireMenu.close();hqStash.open({back:() => hireMenu.toggle()});}, send: c => pending.push(c) });
  // H: on the island it is your horse (ride, get off, call her; sim/mounts.js, 2026-11-06); in the city it hires
  // H: your horse; Shift+H: Mount up, you and your selected crew (else those following you) on horses (2026-11-07)
  // Shift on a horse or driving: sprint on / off (2026-11-07; on foot Shift still walks while held)
  // only a clean tap of Shift (2026-11-12): Shift held for an ability key or a Shift + click does not flip it
  { let cleanShift = false;
    addEventListener('keydown', e => { if (e.key === 'Shift') { if (!e.repeat) cleanShift = true; } else cleanShift = false; }, true);
    addEventListener('mousedown', () => { cleanShift = false; }, true);
    addEventListener('keyup', e => { if (e.key === 'Shift' && cleanShift) { cleanShift = false; if (!e.target?.closest?.('input, select, textarea') && game.state.entities[heroId]?.ride) setSprint(!sprintOn()); } }, true); }
  // H calls your horse and rides her, and H again gets you off (2026-11-15: Q on horseback is the ability, so the
  // dash and the rest work from the saddle; Q still steps out of an omnibus or rickshaw). Shift+H is Mount up / All off
  onAction('horse', () => { const h = game.state.entities[heroId]; if (h?.place === 'world') pending.push({ id: heroId, type: 'mount' }); else hireMenu.toggle(); });
  onAction('makeCamp', () => pending.push({ id: heroId, type: 'campfire', units: crewInput.selected() }));   // world variety P1 (sim/campfire.js); off the island the sim says why
  // camp news and refusals (sim/campfire.js marks its clan notice with camp) come up as a callout (2026-11-26: a refusal must say why)
  { let seen = null;
    setInterval(() => { const h = game.state.entities[heroId], n = h && game.state.clans?.[h.owner]?.notice;
      if (!n?.camp || n.tick === seen) return; seen = n.tick; if (game.state.tick - n.tick < 40) callout(n.text, n.camp === 'good' ? 'news' : 'loss'); }, 200); }
  onAction('mountGroup', () => { const h = game.state.entities[heroId]; if (h?.place === 'world') pending.push({ id: heroId, type: 'mount', group: true, units: crewInput.selected() }); else hireMenu.toggle(); });
  const clinicMenu = createClinicMenu({ panel: $('clinic'), game, heroId, catalog, selected: () => crewInput.selected(), send: c => pending.push(c) });
  // telegraph office hint (2026-11-06): once the hero's clan can buy a founding permit, the office
  // blinks gold in the street and on the maps, and a one-time callout says where to go. Read-only.
  // Every Goal card step with a place pings the same way (the minimap pulse and the street blink).
  let hintAt = 0, calloutShown = false, gateCallout = false, leaveSince = 0;
  let ordersSent = false, reportSent = false, lastPlace = null;   // While I'm away opened during the orders step: told to the sim once
  // Town goal flashes (2026-11-20): the town panel and the build bar redraw often, which wiped the gold flash
  // between checks; the panel calls this after every redraw too, and the build bar (#buildmini) counts as well
  let townStepFn = null, workerPicked = false;
  function applyTownFlash() {
    const roots = ['#townpanel', '#towninspect', '#buildmini', '#townwar'];   // #townwar: the General tab goal (2026-11-21)
    // '@timber' (2026-11-06): the nearest timber Look button on the Workers pane Spots tab (else the Spots tab flashes)
    const pick = sel => sel[0] === '@' ? [...document.querySelectorAll('#townpanel [data-act="build-worker-spot"]')].find(el => el.dataset.kind === sel.slice(1) && el.offsetParent !== null)
      : [...document.querySelectorAll(roots.map(r => `${r} ${sel}`).join(', '))].find(el => el.offsetParent !== null);
    let target = null;
    if (townStepFn) for (const sel of townStepFn()) { target = pick(sel); if (target) break; }
    // only the old target loses the class: taking it off and back on every check restarted the pulse, so it never showed (2026-11-20)
    for (const el of document.querySelectorAll(roots.map(r => `${r} .goal-flash`).join(', '))) if (el !== target) el.classList.remove('goal-flash');
    if (target && !target.classList.contains('goal-flash')) { target.style.animationDelay = `-${Math.round(performance.now() % 2600)}ms`; target.classList.add('goal-flash'); }
    return target;
  }
  function officeHint(now) {
    if (now - hintAt < 250) return;
    hintAt = now;
    const h = game.state.entities[heroId], L = game.landOffice, b = L?.office(), c = h && game.state.clans[h.owner];
    const goal = c && !c.bot ? game.goals?.current(h.owner) : null;
    const ready = !!(b && c && !c.bot && !c.permit && L.permitStatus(c.id).ok) && !landOfficeMenu.isOpen();
    // Leave the city goal (2026-11-06): the island gate gets the same gold blink and minimap pulse
    const leave = !ready && h?.place !== 'world' && !!goal?.gate && game.gate?.city;
    // Goal pings (2026-11-06): otherwise the first unfinished row of the Goal card that names a spot (shown when the hero is in that place)
    const row = goal?.rows.find(r => !r.done && r.where), where = row?.where && row.where.place === h?.place ? row.where : null;
    // 2026-11-06: when the last settler arrives, the HQ blinks for a few seconds first (they wait there), then the gate
    if (leave && !leaveSince) leaveSince = now; else if (!leave) leaveSince = 0;
    const hq = leave && now - leaveSince < 8000 && Object.values(game.state.businesses).find(x => x.hideout === h.owner && x.ring);
    const door = hq ? hq.ring : leave ? game.gate.city : ready ? b && (b.ring || b.door || [b.x, b.z]) : where && !landOfficeMenu.isOpen() ? [where.x, where.z] : null;
    view.setOfficeHint(door || null);
    game.officeHint = door ? { x: door[0], z: door[1], name: hq ? 'Your headquarters' : leave ? 'Gate to the island' : ready ? 'Land Office' : row?.label || 'Goal' } : null;   // name: the minimap arrow's hover
    // Shakedown / Sweep goal (2026-11-06): lead the player with gold flashes, one at a time:
    // the Deployment icon, then your sectors with crew on the map, then the Start Shakedown / Dispatch Sweep button
    const op = goal?.rows.find(r => !r.done && (r.label === 'Shakedown done' || r.label === 'Sweep done'));
    const ops = op && $('deploymentpanel').querySelector(op.label === 'Sweep done' ? '.sweep-ops' : '.shakedown-ops');
    const opsShown = !!ops && !ops.hidden && deploymentPanel.isOpen(), menuOpen = deploymentPanel.isOpen() || gameMap.isOpen();
    // lieutenant goal steps (2026-11-06): Deployment icon, then the While I'm away tab, then the budget slider
    const orders = goal?.key === 'orders', awayPage = $('deploymentpanel').dataset.page === 'away' && deploymentPanel.isOpen();
    $('deploymentbtn').classList.toggle('goal-flash', (!!op || orders) && !menuOpen);
    // 2026-11-20: a full hero group shows "Choose your first assignment zone" first: its zone buttons flash, then the tab
    const zoneBox = document.querySelector('#deploymentpanel .first-zone'), zoneFirst = orders && deploymentPanel.isOpen() && !awayPage && !!zoneBox && !zoneBox.hidden && !game.zonePicked;
    if (zoneBox && !zoneBox.dataset.goalHook) { zoneBox.dataset.goalHook = '1'; zoneBox.addEventListener('click', e => { if (e.target.closest('button')) game.zonePicked = true; }); }
    for (const b of document.querySelectorAll('#deploymentpanel .first-zone-options button')) b.classList.toggle('goal-flash', zoneFirst);
    document.querySelector('#deploymentpanel .show-away')?.classList.toggle('goal-flash', orders && deploymentPanel.isOpen() && !awayPage && !zoneFirst);
    // the whole While I'm away section lights up on its page: his orders (toggles) and the budget row (2026-11-20)
    for (const sel of ['.away-orders', '.away-budget-row', '.away-budget']) document.querySelector(`#deploymentpanel ${sel}`)?.classList.toggle('goal-flash', orders && awayPage);
    if (orders && awayPage && !goal.rows[0].done && !ordersSent) { ordersSent = true; pending.push({ id: heroId, type: 'lieutenant', guide: 'opened' }); }
    // Lieutenant's report (2026-11-06): the first time the boss walks back into the city, a callout and the log flashes until read
    const ms = c?.milestones || {};
    if (h && lastPlace === 'world' && h.place !== 'world' && !ms.reportDue && !ms.reportRead && game.state.lieutenants?.[c.id]) {
      pending.push({ id: heroId, type: 'lieutenant', guide: 'back' });
      callout('Report from your lieutenant: open Deployment, While I am away to read what he did while you were out', 'news', 8000);
    }
    if (h) lastPlace = h.place;
    const report = !!ms.reportDue && !ms.reportRead && !orders && !op;
    if (report) {
      if (!menuOpen) $('deploymentbtn').classList.add('goal-flash');
      document.querySelector('#deploymentpanel .show-away')?.classList.toggle('goal-flash', deploymentPanel.isOpen() && !awayPage);
      document.querySelector('#deploymentpanel .away-log')?.classList.toggle('goal-flash', awayPage);
      if (awayPage && !reportSent) { reportSent = true; setTimeout(() => pending.push({ id: heroId, type: 'lieutenant', guide: 'report' }), 4000); }
    } else if (!orders) document.querySelector('#deploymentpanel .away-log')?.classList.remove('goal-flash');
    for (const btn of $('deploymentpanel').querySelectorAll('.start-shakedown, .start-sweep')) btn.classList.toggle('goal-flash', opsShown && ops.contains(btn));
    game.goalGuide = op && menuOpen && !opsShown ? { sectors: (game.state.deployment?.sectors || []).map(s => s.id)
      .filter(id => Object.values(game.state.entities).some(e => e.owner === h.owner && e.type !== 'hero' && !e.dead && e.deployment?.group === id)) } : null;
    // Land Office menu (2026-11-06): the permit's Buy button flashes once it can be bought; Five settlers during the settlers goal
    for (const btn of $('landoffice').querySelectorAll('[data-pick]')) btn.classList.toggle('goal-flash',
      !btn.disabled && ((btn.dataset.pick === '0' && !!goal?.key?.startsWith('permit') && L.permitStatus(c.id).ok) || (btn.dataset.pick === '1' && !!goal?.key?.startsWith('settlers'))));
    // Town setup goals (2026-11-06): flash the next button in the town panel, or the Town icon while it is shut
    const TOOL = { 'Road cells': 'road', 'Housing cells': 'housing', 'Farm cells': 'farm', 'Work cells': 'work', Storehouse: 'storehouse', 'Lumber camp': 'lumber_camp', Quarry: 'quarry', 'Food camp': 'food_camp', People: 'housing', Infirmary: 'infirmary', 'Military zone painted': 'military' };
    game.goalKey = goal?.key;
    const workerSteps = kind => {
      const q = s => document.querySelector(`#townpanel ${s}`);
      if (!q('[data-act="build-worker-tab"]')) return ['[data-act="build-workers"]'];
      // the Spots tab shows no worker cards: remember whether one was selected on the roster (2026-11-20: Look never flashed)
      if (q('.wface')) workerPicked = !!q('.wface[aria-pressed="true"]');
      if (!workerPicked) return ['.wface', '[data-act="build-worker-tab"][data-id="roster"]'];
      return [`@${kind}`, '[data-act="build-worker-tab"][data-id="spots"]'];
    };
    if (!window.__goalLookHint) { window.__goalLookHint = true;   // pressing the flashing Look button: tell the player how to send him
      document.addEventListener('click', e => { const b = e.target.closest?.('#townpanel [data-act="build-worker-spot"]');
        if (b && (game.goalKey === 'workers' || game.goalKey === 'stone')) callout(`Now right-click the ${b.dataset.kind === 'stone' ? 'rocks' : 'trees'} to send your selected worker there`, 'news', 9000); }, true); }
    const toolSteps = () => [`[data-act="build-tool"][data-id="${TOOL[goal.rows.find(r => !r.done)?.label] || 'road'}"]`, '[data-act="build-toggle"].buildbig', '[data-build]'];   // the Workers button only flashes in the worker steps (2026-11-20)
    const step = goal && { layout: toolSteps, goods: toolSteps, storehouse: toolSteps, foodcamp: toolSteps, camps: toolSteps, people: toolSteps, infirmary: toolSteps,
      govorders: () => goal.rows[0].done ? ['[data-act="auto"][data-id="on"]', '[data-act="approve"]', '[data-act="tab"][data-id="governor"]'] : ['[data-act="priority"][data-id="grow"]', '[data-act="tab"][data-id="governor"]'],
      // 2026-11-20: one step at a time: Workers button, a worker card to select, the Spots tab, the node's Look button; then a callout says to right-click
      stone: () => workerSteps('stone'),
      workers: () => workerSteps('timber'), village: () => ['[data-upgrade]'],
      rail: goal.rows[0].done ? null : () => ['[data-act="build-tool"][data-id="station"]', '[data-act="build-toggle"]', '[data-build]'],
      shipping: goal.rows[0].done ? null : () => ['[data-act="ship"][data-id^="order:"]', '[data-act="tab"][data-id="ship"]'],
      market: () => goal.rows[0].done ? ['[data-act="keepinput"]', '[data-act="tab"][data-id="governor"]'] : ['[data-act="build-tool"][data-id="market"]', '[data-act="build-toggle"]', '[data-build]'],
      // the general's goals (2026-11-21): the fund box, the General tab of the town war window, a barracks when he is not on auto
      fund: () => ['[data-act="fundinput"]', '[data-act="tab"][data-id="governor"]'],
      strategy: () => ['[data-strategy]', '[data-tab="general"]', '[data-act="townwar"]'],
      quarter: goal.rows[0].label === 'Military zone painted' ? toolSteps : null,   // else the gold mark on the ground
      barracks: goal.auto ? null : () => ['[data-build="barracks"]', '[data-tab="military"]', '[data-act="townwar"]'] }[goal.key];
    townStepFn = step || null;
    const target = applyTownFlash();
    // war goals (goals pass, 2026-11-19): the War banner on the action bar flashes while packing, and at a rival town
    $('fieldguidebtn').classList.toggle('goal-flash', goal?.key === 'fieldguide' && !fieldGuide.isOpen());   // 2026-11-25
    document.getElementById('warbannerbtn')?.classList.toggle('goal-flash', goal?.key === 'warpack' || (goal?.key === 'war' && !(document.getElementById('warbannerbtn')?.disabled)));
    $('townbtn').classList.toggle('goal-flash', !!step && !target && h?.place === 'world' && !document.querySelector('#buildmini:not([hidden])') && !$('townpanel').getClientRects().length);
    if (leave && !gateCallout) { gateCallout = true; callout('Your settlers are all at your HQ (gold): they will join you outside the island gate. Walk to the gate (G on the minimap) and press Space', 'news', 7000); }
    if (ready && !calloutShown) { calloutShown = true; callout('You can buy a founding permit: go to the telegraph office (gold marker on the map)', 'news', 5000); }
  }
  // quest log (2026-11-06): the campaign's current goal; reads game.goals only
  const goalCard = createGoalCard({ root: $('goalcard'), button: $('goalbtn'), game, heroId, callout: (t, k, ms) => callout(t, k, ms), stamp: () => sound.cue('knockdown_thud_1', 0.25) });
  const stationMenu = createStationMenu({ panel: $('stationmenu'), game, heroId, send: c => pending.push(c) });
  const stableMenu = createStableMenu({ panel: $('stablemenu'), game, heroId, send: c => pending.push(c), data: frontier, openCavalry: (t, b) => townWar.show(t, b) });   // 2026-11-07: buy horses and vehicles (8b: its Cavalry tab during a war on the town)
  // the old surveyor's map tour runs on the World tab of the game map (made further down; called only after a click)
  const surveyorTalk = createSurveyorTalk({ panel: $('svtalk'), card: $('svtour'), game, heroId, send: c => pending.push(c), home: simOptions.world && campaignZones ? { world: simOptions.world, rules: campaignZones } : null,   // Z7: choosing your home
   
    map: { tourTo: (id, span) => gameMap.tourTo(id, span), endTour: () => gameMap.endTour(), isOpen: () => gameMap.isOpen(), close: () => gameMap.close(), showRivalHints: () => gameMap.showRivalHints() } });
  const lieutenantTalk = createLieutenantTalk({ panel: $('lttalk'), game, heroId, send: c => pending.push(c), showOrders: () => { if (!deploymentPanel.isOpen()) $('deploymentbtn').click(); setTimeout(() => document.querySelector('#deploymentpanel .show-away')?.click(), 0); } });
  const landOfficeMenu = createLandOfficeMenu({ panel: $('landoffice'), game, heroId, units, send: c => pending.push(c) });
  const siteMenu = createSiteMenu({ panel: $('sitemenu'), game, heroId, selected: () => crewInput.selected(), send: c => pending.push(c) });
  const policeMenu = createPoliceMenu({ panel: $('police'), game, heroId, catalog, selected: () => crewInput.selected(), send: c => pending.push(c) });
  const contractMenu = createContractMenu({ panel: $('contracts'), tracker: $('contract'), game, heroId, view, selected: () => crewInput.selected(), send: c => pending.push(c) });
  const heatBadge = createHeatBadge({ root: $('heat'), game, heroId });
  const ryoBadge = createRyoBadge({ root: $('ryo'), game, heroId, toScreen: (x, z) => view.unitToScreen(x, z, 3) });
  // your clan's crest and name in the top bar (picked at the start later, 2026-10-19)
  {
    const clan = game.state.clans.player, cv = $('clan').querySelector('canvas'), g = cv.getContext('2d');
    g.fillStyle = clan.color; g.beginPath(); g.arc(28, 28, 26, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d4aa5a'; g.lineWidth = 2; g.stroke();
    drawCrest(g, 28, 28, 15);
    $('clan').querySelector('em').textContent = clan.name;
  }
  // Crew: click / drag to select, right-click to move (Ctrl = station), right-click the hero to follow
  const crewInput = createCrewInput({ game, view, heroId, send: c => pending.push(c), box: $('selbox') });
  const characterPanel = createCharacterPanel({ game, heroId, catalog, button: $('characterbtn'), send:c => pending.push(c),
    onOpen: () => setGameplayInput(false), onClose: () => setGameplayInput(true) });
  onAction('character', () => characterPanel.toggle());
  onAction('inventory', () => characterPanel.showInventory());
  $('inventorybtn').addEventListener('click', () => characterPanel.showInventory());
  const lootNotice = createLootNotice({ game, heroId, view, button: $('inventorybtn') });
  const deploymentPanel = createDeploymentPanel({ root: $('deploymentpanel'), button: $('deploymentbtn'), game, units, catalog, heroId, crewInput, send: c => pending.push(c),
    onPickPoint: (sector, callback) => gameMap.pickPoint(sector, callback),
    onPickDestination: callback => gameMap.pickDestination(callback), onCancelPick: () => gameMap.cancelPick(),
    // docked beside the open game map with the Sectors layer on (2026-10-27)
    onOpen: id => gameMap.dock(true, id), onClose: () => { gameMap.dock(false); gameMap.close(); }, onFocus: id => gameMap.focusSector(id), onInspect:id=>unitFrames.inspect(id),
    onViewCrew:ids=>{gameMap.close();if(ids.length===1)jump(game.state.entities[ids[0]]);else watchGroup(null,ids);} });
  // Watch the city (2026-11-08): camera to the capital while the boss stays on the island; Home or the banner button return (Esc only closes menus, 2026-11-10)
  const cityWatch = createCityWatch({ game, view, heroId, send: c => pending.push(c), notify: (...a) => callout(...a), sound: { clip: (...a) => sound.clip(...a), bell: () => sound.bell() }, onStart: () => { warWatch.end(); townView.end(); deploymentPanel.close(); gameMap.close(); crewInput.clear(); } });
  // Interior view (2026-11-10): Inside / Outside button, End key, double-click a building with your crew inside
  const interiorPeek = createInteriorPeek({ game, view, heroId, crewInput, canvas: $('view') });
  onAction('interiorPeek', () => interiorPeek.toggle());
  const lieutenantPanel = createLieutenantPanel({ root: $('deploymentpanel'), game, heroId, cityWatch, send: c => pending.push(c), maxBudget: settings.campaignCity?.lieutenant?.maxBudget });   // C3: While I'm away
  $('rallybtn').addEventListener('click', e => { pending.push({ id: heroId, type: 'deployment', action: 'rally' }); e.currentTarget.blur(); });
  // Unstuck (sim/unstuck.js): Ctrl+U or the button; a refusal is shown here, the sim checks again
  const unstuck = () => { const h = game.state.entities[heroId], no = h?.unstuck ? null : game.unstuck.why(h); if (no) callout(no, 'loss'); else pending.push({ id: heroId, type: 'unstuck' }); };
  onAction('unstuck', unstuck);
  $('unstuckbtn').addEventListener('click', e => { unstuck(); e.currentTarget.blur(); });
  function interactionDoor() {
    return selectInteractionDoor(game, heroId, crewInput.selected());
  }
  onAction('selectAll', () => crewInput.selectAll());
  onAction('selectTroops', () => crewInput.selectTroops());
  onAction('followMe', () => crewInput.followMe());
  onAction('attackMove', () => crewInput.armAttackMove());
  onAction('stop', () => crewInput.stopSelected());   // stop + passive until the next order (2026-10-18)
  onAction('cycleTarget', () => crewInput.tab());
  $('knockbar').addEventListener('click', () => crewInput.target($('knockbar').dataset.by));   // target whoever knocks down your War Lantern
  onAction('crewAttack', () => crewInput.crewAttack());
  onAction('heal', () => crewInput.healSelected());
  let openTownHook = () => {};   // opens a town panel (F4.4d)
  let evacuateGarrison = () => {};   // Shift+K: everyone out of your stockades (2026-11-07)
  let townTalk = () => {};       // opens a town panel at the governor's talk (2026-11-06)
  let townAlertHook = () => {};   // set when the frontier town windows exist (F4.4c)
  let closeTown = () => {};   // set when the frontier town panel exists (F4.4)
  // opening it counts for the Learn what beats what goal
  const fieldGuide = createFieldGuide({ frontierData: simOptions.frontier, unitsFile: simOptions.units, hidden: simOptions.hidden, animals: simOptions.animals,
    onOpen: () => { const o = game.state.entities[heroId]?.owner; if (o && game.goals?.current(o)?.key === 'fieldguide') pending.push({ id: heroId, type: 'guide', read: 'fieldGuide' }); } });
  onKey('Escape', () => { fieldGuide.close(); combatLogWindow?.close(); warOutcome.close(); crewInput.cancelTarget(); crewInput.endAttackMode(); closeTown(); hireMenu.close(); clinicMenu.close(); policeMenu.close(); landOfficeMenu.close(); lieutenantTalk.close(); surveyorTalk.close(); stationMenu.close(); stableMenu.close(); vehiclesPanel?.close(); standingsPanel.close(); siteMenu.close(); contractMenu.close(); deploymentPanel.close(); crewInput.cancelAction(); crewInput.clear(); $('controls').hidden = true; controlTips.hide(); gameMap.close(); unitFrames.clearKnown(); });
  let abilityRows = null;   // war checkpoint 7: made after the action bar
  // left-click a quest figure (the old surveyor, your lieutenant, a town governor) or the Land Office to open its talk or
  // menu, as Space there does (2026-11-20). Out of reach: a callout to walk up first. Capture phase, so the
  // click does not also select or start a box.
  addEventListener('mousedown', e => {
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.target.id !== 'view') return;   // only clicks on the scene
    const h = game.state.entities[heroId]; if (!h) return;
    const guide = Object.values(game.state.entities).find(u => u.guide && !u.dead && u.place === h.place && (u.surveyor || u.owner === h.owner || !u.owner)
      && bodyDistance(view, u, e.clientX, e.clientY) < 22);
    let opened = null, far = '';
    if (guide?.surveyor) { far = 'Walk up to the old surveyor first'; if (surveyorTalk.at()) { if (!surveyorTalk.isOpen()) surveyorTalk.toggle(); opened = true; } }
    else if (guide?.captain && h.place === 'street') { far = 'Walk up to your lieutenant first'; if (!lieutenantTalk.isOpen()) lieutenantTalk.toggle(); opened = lieutenantTalk.isOpen(); }
    else if (guide && !guide.captain) { far = 'Walk up to the governor first'; const gov = game.governorNear?.(heroId);
      if (gov) { pending.push({ id: heroId, type: 'lieutenant', guide: 'governor' }); townTalk(gov.governor); opened = true; } }
    else if (h.place === 'street') { const i = view.buildingAt(e.clientX, e.clientY), lo = game.doors.find(d => d.menu === 'land_office');
      if (i !== null && lo && lo.business === `b${i}`) { far = 'Walk up to the Land Office door first'; if (!landOfficeMenu.isOpen()) landOfficeMenu.toggle(); opened = landOfficeMenu.isOpen(); } }
    if (!far) return;
    e.stopPropagation(); e.preventDefault();
    if (!opened) callout(far, 'news', 2500);
  }, { capture: true });
  bindCrewNumberKeys({ onAction, onKeyFirst, crewInput, menus: [clinicMenu, policeMenu, landOfficeMenu, surveyorTalk, siteMenu, stableMenu, stationMenu, contractMenu, hireMenu] });
  const sound = createSound();
  sound.setBridges(Object.fromEntries((simOptions.world?.fords || []).filter(f => f.kind === 'bridge').map(f => [f.id, { x: f.x, z: f.z }])));   // P7: where the swing bridges' sounds come from
  const music = createGameMusic({settings:sound.getSettings()});
  sound.subscribe(settings=>music.setSettings(settings));
  // Save files (frontier F1.6): Settings uses the same full startup path as the main menu,
  // rebuilding faction/mode-specific UI, doors, hero bindings and the authoritative worker.
  const saveStore=createSaveStore(serverBackend('/saves'));
  const saveMeta=()=>({day:game.state.clock?.day??null,clan:game.state.clans.player?.kind??'player',mode:game.state.match?.mode??'classic'});
  const saveMetaLog=()=>({...saveMeta(),combatLog:combatLog.toSave()});   // the combat log rides along in every save
  const saves={meta:saveMeta,list:()=>saveStore.list(),remove:n=>saveStore.remove(n),
    async save(name,label){await saveStore.write(name,await simClient.save(),{...saveMetaLog(),label});},
    async load(name){const file=await saveStore.read(name);
      const hero=Object.values(file.state?.entities||{}).find(e=>e.type==='hero'&&e.owner==='player')?.id;
      const check=usableSave(file);if(!check.ok)throw new Error(check.message);
      if(!hero||!file.state?.clans?.player)throw new Error('This save has no player hero');
      location.assign(saveLoadURL(name,location.href));}};
  const gameSettings=createGameSettings({button:$('settingsbtn'),sound,music,video,saves,keybinds,onOpen:()=>setGameplayInput(false),onClose:()=>setGameplayInput(true),onChooseLayout:name=>hudLayout.choose(name),onEditLayout:()=>{gameMap.close();shop.close();hqStash.close();characterPanel.close();$('controls').hidden=true;hudLayout.begin();}});
  const updateMute=s=>{$('mutebtn').textContent=(s.muted?'Unmute':'Mute')+keybinds.hint('mute');};
  sound.subscribe(updateMute);updateMute(sound.getSettings());
  // mute: K or the button (M opens the game map, 2026-10-20)
  const mute = () => { const m = sound.toggleMute(); $('mutebtn').textContent = (m ? 'Unmute' : 'Mute') + keybinds.hint('mute'); };
  onAction('mute', mute);
  onAction('evacuate', () => evacuateGarrison());
  $('mutebtn').addEventListener('click', e => { mute(); e.currentTarget.blur(); });
  // Pause (2026-10-27, single player): the sim stops stepping, drawing and menus keep going
  let paused = false;
  let gatePlace = null;   // the hero's place last frame, for the gate fade
  const togglePause = () => { paused = !paused; $('pausedbanner').hidden = !paused; $('pausebtn').textContent = (paused ? 'Resume' : 'Pause') + keybinds.hint('pause'); $('pausebtn').setAttribute('aria-pressed', String(paused)); };
  onAction('pause', togglePause);
  $('pausebtn').addEventListener('click', e => { togglePause(); e.currentTarget.blur(); });
  const fps = createFps({diagnostics:()=>view.graphicsStats(),sim:()=>simClient.diagnostics()});
  onAction('fps', () => fps.toggle());
  fps.show(video.get().showFps);
  video.subscribe(v => fps.show(v.showFps));
  // Controls panel: the button or ? opens it, Esc closes it
  const toggleControls = () => { controlTips.hide(); $('controls').hidden = !$('controls').hidden; };
  onAction('controls', toggleControls);
  onAction('fieldGuide', () => fieldGuide.toggle());
  const combatLogWindow = createCombatLogWindow({ root: $('combatlog'), log: combatLog, game });   // Shift+L (2026-11-30)
  onAction('combatLog', () => combatLogWindow.toggle());
  $('combatlogbtn').addEventListener('click', e => { combatLogWindow.toggle(); e.currentTarget.blur(); });
  $('fieldguidebtn').addEventListener('click', e => { fieldGuide.toggle(); e.currentTarget.blur(); });
  // key text on buttons and in the Controls panel follows rebinding (2026-11-12)
  const refreshKeys = () => { refreshKeyHints(); updateMute(sound.getSettings()); $('pausebtn').textContent = (paused ? 'Resume' : 'Pause') + keybinds.hint('pause'); };
  refreshKeys(); keybinds.subscribe(refreshKeys);
  $('ctlbtn').addEventListener('click', e => { toggleControls(); e.currentTarget.blur(); });
  const where = e => unitWhere(e, game.state, district, buildingInfo);   // "Teahouse, Waterfront"
  // where the camera should look for a unit: itself, or its building's door if it is inside one the hero isn't in
  const lookPoint = u => {
    const door = u.owner !== game.state.entities[heroId]?.owner && u.place !== 'street' && u.place !== game.state.entities[heroId]?.place && game.doors.find(d => d.to && d.place === u.place);
    return door ? { x: door.x, z: door.z,place:'street' } : { id:u.id,x: u.x, z: u.z,place:u.place };
  };
  const usable = u => u && !u.dead && !u.jailed;
  // double-click a crew name: the camera follows him (2026-10-28) until you pan, click the map or press Home
  const jump = u => {
    if (!u.id) { view.jumpTo(u.x, u.z); return; }
    view.watch(() => { const e = game.state.entities[u.id]; return usable(e) ? lookPoint(e) : null; });
  };
  // double-click a group header: follow the middle of the group's biggest cluster
  const watchGroup=(group,ids=null)=>view.watch(()=>watchCrewGroup(game.state,game.state.entities[heroId]?.owner,group,ids));
  const bar = createActionBar({ root: $('bar'), game, units, heroId, tickRate: TICK_RATE, crewInput, where, jump, watchGroup, crewRoot:$('partyframes'), send: c => pending.push(c), onInspect: id => unitFrames.inspect(id), onHeroFocus: () => view.snapBack() });
  createSiteFlash({ root: $('structbars'), game, view, heroId });
  abilityRows = createAbilityRows({ root: $('bar'), marks: $('structbars'), game, units, view, heroId, crewInput, tickRate: TICK_RATE, send: c => pending.push(c) });
  crewInput.onShiftRight(p => abilityRows.shiftRight(p));   // war checkpoint 7: special abilities of the selection (Torch)
  onAction('useItem', () => bar.useItem());   // usable-item slot
  onAction('relic', () => bar.useRelic());   // relic slot (P4)
  let nameplatesOn = false;
  onAction('nameplates', () => { nameplatesOn = !nameplatesOn; view.setNameplates(nameplatesOn); });
  // F2: hide every panel, bar and nameplate for screenshots, F2 again brings them back (2026-11-08)
  onAction('hideUi', () => { const on = document.body.classList.toggle('ui-hidden'); view.setUnitOverlays(!on); });
  const actionCommands=document.createElement('div');actionCommands.className='action-commands';
  const lanternButton=document.createElement('button');lanternButton.id='warlanternbtn';lanternButton.type='button';lanternButton.dataset.icon='lantern';
  $('rallybtn').dataset.icon='rally';actionCommands.append($('rallybtn'),lanternButton);$('bar').querySelector('.row').appendChild(actionCommands);
  const warLantern=createWarLanternButton({button:lanternButton,game,heroId,send:c=>pending.push(c)});
  // F6 war: one War banner button beside War Lantern (Pack for war at home, Plant banner near a rival town)
  const warBannerButton=document.createElement('button');actionCommands.append(warBannerButton);
  const warBlocked=()=>gameMap.isOpen() || !$('controls').hidden || hudLayout.isEditing() || gameSettings.isOpen();
  // F6 war checkpoint 4: the camp panel (build, train, hire, hall upgrade), opened from the war coin or a camp building
  const warCamp=createWarCampPanel({game,heroId,view,catalog,frontierData:simOptions.frontier,units,send:c=>pending.push(c),blocked:warBlocked,buildUI:()=>frontierBuildUI,openTerms:id=>warTerms.show(id),onStart:()=>{frontierBuildUI?.cancel();crewInput.clear();foundButton.cancel();warBanner?.cancel();townWar?.close();}});
  // war 8b: a defending town's war window (military buildings, war chest, hall war upgrade) and its building menus
  const townWar=createTownWarPanel({game,heroId,catalog,frontierData:simOptions.frontier,units,send:c=>pending.push(c),blocked:warBlocked,openTerms:id=>warTerms.show(id),onStart:()=>{frontierBuildUI?.cancel();crewInput.clear();foundButton.cancel();warBanner?.cancel();warCamp.close();stableMenu.close();closeTown();},placeTool:(id,k)=>!!frontierBuildUI?.placeTool(id,k)});
  // war 8d-4: the war-declared alert and Watch a war from afar (no orders while watching)
  const warWatch=createWarWatch({game,view,heroId,catalog,frontierData:simOptions.frontier,notify:(...a)=>callout(...a),sound:{clip:(...a)=>sound.clip(...a),bell:()=>sound.bell()},ping:(x,z)=>{minimap.ping(x,z);gameMap.ping(x,z);},showOnMap:(x,z)=>gameMap.showAt(x,z),
    busy:()=>warTerms.isOpen()||townWar.isOpen()||warCamp.isOpen()||gameMap.isOpen()||warBlocked(),onStart:()=>{cityWatch.end();townView.end();frontierBuildUI?.cancel();deploymentPanel.close();gameMap.close();crewInput.clear();warCamp.close();townWar.close();}});
  // View a town (2026-11-25): camera to one of your own towns from Your towns (Y) or a World map click, hero stays put
  const townView=createTownView({game,view,heroId,sites:simOptions.world?.sites,askHost:()=>gameMap.isOpen(),notify:(...a)=>callout(...a),sound:{clip:(...a)=>sound.clip(...a),bell:()=>sound.bell()},
    onStart:()=>{cityWatch.end();warWatch.end();frontierBuildUI?.cancel();deploymentPanel.close();gameMap.close();crewInput.clear();warCamp.close();townWar.close();}});
  const warBar=createWarBar({game,heroId,channelOf:id=>warOutcome?.channelOf(id)||null,watch:warWatch,openTerms:id=>warTerms.show(id)});   // war 8a-2: both sides' morale at the top of the screen
  // the capture moment (2026-11-25): a ruined hall your hero can take now pulses gold (render/hall_channel_fx.js)
  view.setHallTakeable?.(()=>{const me=game.state.entities[heroId]?.owner,MO=game.frontier?.warMorale,out=[];if(!MO||me==null)return out;
    for(const w of Object.values(game.state.frontier?.wars?.list||{})){if(w.channel||w.terms)continue;const side=w.attacker===me?'town':w.defender===me?'camp':null;if(side&&MO.ready(w.id,side))out.push({war:w.id,side});}
    return out;});
  const warTerms=createWarTermsPanel({game,heroId,send:c=>pending.push(c),blocked:warBlocked,onStart:()=>{frontierBuildUI?.cancel();warCamp.close();townWar.close();warOutcome.close();}});   // war 8c-3: the surrender terms window
  const warOutcome=createWarOutcomeMenu({game,heroId,send:c=>pending.push(c),blocked:warBlocked});   // war 8a-3: Use at a ruined hall takes it (the outcome picker for a town)
  const warBanner=createWarBanner({button:warBannerButton,game,heroId,view,catalog,send:c=>pending.push(c),onStart:()=>{frontierBuildUI?.cancel();crewInput.clear();foundButton.cancel();warCamp.cancel();},blocked:warBlocked,openCamp:id=>warCamp.show(id),defending:()=>townWar.defendingHere(),openDefense:id=>townWar.show(id)});
  const utilityMenu=createUtilityMenu({root:$('utilitymenu'),anchor:$('ryo'),buttons:['deploymentbtn','characterbtn','inventorybtn','settingsbtn','unstuckbtn','pausebtn','mutebtn','fullscreenbtn','townbtn','townsbtn','vehiclesbtn','goalbtn','ctlbtn','fieldguidebtn','combatlogbtn','daynight'].map($)});
  const crewCommands=document.createElement('div');crewCommands.id='crewcommands';document.body.appendChild(crewCommands);
  const crewBar = createCrewBar({ root: crewCommands, game, heroId, crewInput });
  const ridePanelEl=document.createElement('div');ridePanelEl.id='ridepanel';document.body.appendChild(ridePanelEl);
  const ridePanel = createRidePanel({ root: ridePanelEl, game, heroId, crewInput, catalog, units, jump, send: c => pending.push(c) });   // always open: what the hero rides and its commands, and his horse
  // a lone left-clicked enemy or townsperson shows in the target frame (top left), not the unit card
  const lone = ids => ids.length === 1 && game.state.entities[ids[0]]?.owner !== game.state.entities[heroId]?.owner;
  const selPanel = createSelectionPanel({ root: $('selpanel'), game, units, catalog, crewInput, where, skip: lone, hideOwnedBy:()=>game.state.entities[heroId]?.owner, onInspect:id=>unitFrames.inspect(id), workers:()=>frontierBuildUI?.isRosterOpen?.() && !$('townpanel').hidden ? [] : frontierBuildUI?.selectedWorkers?.()||[],   // 2026-11-11: hidden while the Workers pane shows the same cards
 pickWorker:wid=>frontierBuildUI?.pickWorker?.(wid) });
  const unitFrames = createUnitFrames({ game, units, catalog, crewInput, heroId, view, where, jump, workerTarget:()=>frontierBuildUI?.workerTarget(), send: c => pending.push(c) });
  const interiorInfo = createInteriorInfo({ root: $('interiorinfo'), game, district, info: buildingInfo, units, heroId, clan: 'player' });
  const bldPanel = createBuildingPanel({ root: $('bldpanel'), game, district, info: buildingInfo, units, scenery: game.scenery, crewInput, clan: 'player', heroId, send: c => pending.push(c), openService: menu => {
    if (menu === 'clinic' && !clinicMenu.isOpen()) clinicMenu.toggle();
    else if ((menu === 'police_box' || menu === 'police_hq') && !policeMenu.isOpen()) policeMenu.toggle(menu);
    else if (menu === 'contracts' && !contractMenu.isOpen()) contractMenu.toggle();
    else if (menu === 'land_office' && !landOfficeMenu.isOpen()) landOfficeMenu.toggle();
  } });
  const minimap = createMinimap({ canvas: $('minimapcanvas'), game, district, world: simOptions.world, resourceSpots: simOptions.resourceSpots, spotConfig, atlasConfig: worldAtlas, view, fog, heroId, selected: () => crewInput.selected(), send: c => pending.push(c) });
  const mapZoom = factor => {
    const level = minimap.zoomBy(factor);
    $('minimapout').disabled = level <= 1;
    $('minimapin').disabled = level >= 4;
  };
  $('minimapout').addEventListener('click', () => mapZoom(1 / 1.25));
  $('minimapin').addEventListener('click', () => mapZoom(1.25));
  mapZoom(1);

  const mapWatchBtn = document.createElement('button'); mapWatchBtn.type = 'button'; mapWatchBtn.className = 'mapwatch'; mapWatchBtn.textContent = 'Watch the city'; mapWatchBtn.hidden = true;
  mapWatchBtn.addEventListener('click', e => { cityWatch.start(); e.currentTarget.blur(); });
  $('gamemap').querySelector('.mapcol').insertBefore(mapWatchBtn, $('gamemap').querySelector('.mapclose'));
  // the full game map (M or the button): territory, businesses, police, units, the season score (src/game_map.js)
  const gameMap = createGameMap({ openTown: id => { gameMap.close(); openTownHook(id); }, viewTown: (id, x, y) => townView.canView(id) && townView.ask(id, x, y), openGoal: () => goalCard.show(), root: $('gamemap'), deploymentRoot:$('deploymentpanel'), game, district, world: simOptions.world, resourceSpots: simOptions.resourceSpots, spotConfig, paintConfig:worldPaint, atlasConfig:worldAtlas, view, fog, heroId, units, catalog, selected: () => crewInput.selected(), send: c => pending.push(c), devTravel: DEV,
    onSelectCrew: id => {crewInput.selectUnit(id);unitFrames.inspect(id);},
    onSelectTarget: id => unitFrames.showKnown(id),
    onReturnToDuty: ids => crewInput.returnToDutyAndSelectHero(ids),
    onManageSector: id => deploymentPanel.openGroup(id),
    onSelectSector: id => deploymentPanel.openGroup(id), onClose:()=>deploymentPanel.close() });
  onAction('map', () => { if(gameMap.isOpen())gameMap.close();else deploymentPanel.open(); });
  // the season is over: the results, then a new game (reload) or keep playing
  function showResults() {
    const s = game.state.season, el = $('seasonend');
    if (!s?.final) return;
    const me = 'player', win = s.winner === me;
    el.querySelector('h2').textContent = win ? 'You win the season!' : s.winner ? `${game.state.clans[s.winner]?.name || 'A rival'} wins the season` : 'The season ends in a draw';
    const points = Object.entries(units.rules.businesses).map(([kind, rule]) => `${kind.replace(/_/g, ' ')} ${rule.score || 0}`).join(', ');
    el.querySelector('.sub').textContent = `${s.cycles} days and nights. The clan with the most points wins.`; el.querySelector('.sub').title = `Points per business: ${points}`;
    el.querySelector('.list').innerHTML = s.final.map(r => `<div class="row"><i style="background:${game.state.clans[r.clan]?.color}"></i><span>${r.clan === me ? 'You' : game.state.clans[r.clan]?.name}</span><b>${r.score}</b></div>`).join('');
    el.hidden = false;
  }
  $('seasonend').querySelector('.again').addEventListener('click', () => location.reload());
  $('seasonend').querySelector('.keep').addEventListener('click', e => { $('seasonend').hidden = true; e.currentTarget.blur(); });
  // every HUD panel can be unlocked (its lock icon), moved and resized; Reset layout in the Controls panel.
  // data/ui_layout.json is the shipped Default layout; the player's own layouts are in saves/layouts (layouts_api.mjs,
  // 2026-11-16) and the one last chosen is loaded on top
  const uiFile = await fetch('data/ui_layout.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));   // Default HUD layout
  let layoutName = currentLayoutName(), layoutPanels = layoutName === DEFAULT_LAYOUT ? null : await fetchLayout(layoutName);
  if (layoutName !== DEFAULT_LAYOUT && !layoutPanels) layoutName = DEFAULT_LAYOUT;   // its file is gone: back to Default
  const stealthBadge = createStealthBadge({ root: $('stealth'), game, heroId, view });
  const stationClock = createStationClock({ game, heroId, view });   // when the next train comes in, over each station (2026-11-08)
  const hudLayout = createHudLayout({ fromFile: layoutPanels || uiFile.panels, defaults: uiFile.panels || {}, current: layoutName, onLayouts: l => gameSettings?.setLayouts?.(l),onBegin:()=>setGameplayInput(false),onEnd:()=>{setGameplayInput(true);$('settingsbtn').focus();} });
  const deploymentCards=document.createElement('section'),mapCards=document.createElement('section');
  deploymentCards.className=mapCards.className='selection-dock';
  deploymentCards.setAttribute('aria-label','Selected unit and transfer details');mapCards.setAttribute('aria-label','Selected unit and transfer details');
  deploymentCards.hidden=mapCards.hidden=true;
  $('deploymentpanel').querySelector('.workspace').before(deploymentCards);
  $('gamemap').querySelector('.mapcol').insertBefore(mapCards,$('gamemap').querySelector('.mapside'));
  const selectionDock=createSelectionDock({panels:[$('utarget'),$('selpanel')],
    visible:el=>el.id==='utarget'&&(!deploymentPanel.isOpen()||el.dataset.owner!==game.state.entities[heroId]?.owner),
    destination:()=>deploymentPanel.isOpen()?deploymentCards:gameMap.isOpen()?mapCards:null,onRestore:()=>unitFrames.clearInspection()});
  $('layoutreset').addEventListener('click', e => { hudLayout.reset(); e.currentTarget.blur(); });
  if (DEV) window.infamy = { game, view, fps };   // handy from the browser console
  let frontierBuildUI = null, vehiclesPanel = null, townMenuAt = () => false;   // townMenuAt: town_hover.js menuAt, set once the town hover exists
  const standingsPanel = createStandingsPanel({ root: $('standingspanel'), game, heroId });   // click a clan chip in the top bar
  // Town panel (frontier F4.4, replaces the F2.4b dev text box): key O. The console helper stays in the dev build.
  if (game.state.frontier) {
    let townPanel;
    frontierBuildUI = createFrontierBuildUI({ game, view, heroId, data: frontier, spotIndex, spotRules: resourceSpotRules,
      known: (x,z) => isDiscovered(world, game.state.world?.discovered?.[game.state.entities[heroId]?.owner] ?? '0', x,z),
      send: c => pending.push(c), crewInput, onBuild: id => townPanel.open(id), onMode: () => townPanel?.render(), onStable: id => stableMenu.openFor(id),
      menuAt: (x, y) => townMenuAt(x, y), blocked: () => foundButton.isPlacing() || gameMap.isOpen() || !$('controls').hidden || hudLayout.isEditing() || gameSettings.isOpen() || characterPanel.isOpen() || hqStash.isOpen() || shop.isOpen() });
    const nearTown = () => {
      if (townView.viewing()) return townView.viewing();   // viewing one of your towns: that town, as if the hero stood there
      const h = game.state.entities[heroId];
      if (h?.place !== 'world') return null;
      return Object.values(game.state.frontier.settlements).filter(s => s.owner === h.owner && !s.capital && Math.hypot(s.x-h.x,s.z-h.z) <= frontier.workers.range)
        .sort((a,b) => Math.hypot(a.x-h.x,a.z-h.z)-Math.hypot(b.x-h.x,b.z-h.z))[0]?.id || null;
    };
    townPanel = createFrontierPanel({ afterRender: () => applyTownFlash(), root: $('townpanel'), game, heroId, selected: () => crewInput.selected(), send: c => pending.push(c), buildUI: frontierBuildUI, miniRoot: $('buildmini'), focus:(x,z)=>view.jumpTo(x,z),
      nearbyTown: () => nearTown(), onStable: id => stableMenu.openFor(id), onTownWar: (id, tab) => townWar.show(id, null, tab) });
    const overview = createTownsOverview({ root: $('townsoverview'), game, heroId, send: c => pending.push(c), openTown: id => townPanel.open(id), viewButton: id => townView.rowButton(id), viewTown: id => townView.start(id) });
    onAction('townPanel', () => townPanel.toggle());
    // the Vehicles panel (2026-11-07): Shift+Y or its icon
    vehiclesPanel = createVehiclesPanel({ root: $('vehiclespanel'), game, heroId, send: c => pending.push(c), view, crewInput });
    onAction('overview', () => overview.toggle());
    onAction('vehicles', () => vehiclesPanel.toggle());
    for (const [id, f] of [['townbtn', () => townPanel.toggle()], ['townsbtn', () => overview.toggle()], ['vehiclesbtn', () => vehiclesPanel.toggle()]]) { $(id).hidden = false; $(id).addEventListener('click', e => { f(); e.currentTarget.blur(); }); }   // utility menu icons for the frontier windows
    openTownHook = id => townPanel.open(id);
    townTalk = id => townPanel.talk(id);
    installDamageTip(simOptions.frontier);
    createStructureCard({ game, view, heroId, frontierData: simOptions.frontier, catalog, units, send: c => pending.push(c), selected: () => crewInput.selected(), menuAt: (x, y) => townMenuAt(x, y), badgeRoot: $('garrisonbadges'), viewing: () => townView.viewing() });   // before the town hover: its right-click on a house wins
    const garrisonCard = createGarrisonCard({ game, heroId, frontierData: simOptions.frontier, units, catalog, send: c => pending.push(c), select: ids => crewInput.select(ids), selected: () => crewInput.selected(), viewing: () => townView.viewing() });
    createWinchCard({ game, view, heroId, send: c => pending.push(c), world: simOptions.world });   // P7d: left-click a swing bridge's winch hut (src/winch_card.js)
    const townHover = createTownHover({ game, view, heroId, tipEl: $('townhover'), flashEl: $('townflash'), openTown: id => townPanel.open(id), frontierData: simOptions.frontier,
      send: c => pending.push(c), selected: () => crewInput.selected(), badgeEl: $('garrisonbadges'), viewing: () => townView.viewing(),
      openCamp: (id, b) => warCamp.show(id, b),   // 7c-3: the clicked building's own menu
      openTownWar: (town, b) => townWar.show(town, b),   // 8b: your military buildings, and the hall or stable during a war on the town
      openGarrison: (town, id) => { const s = game.state.frontier?.settlements?.[town]; if (!garrisonCard.isGarrisonable(s, s?.buildings?.find(x => x.id === id))) return false; garrisonCard.open(town, id); return true; } });
    evacuateGarrison = () => townHover.evacuateAll();
    townMenuAt = (x, y) => townHover.menuAt(x, y);
    createStructureBars({ game, view, heroId, root: $('structbars') });   // war checkpoint 6: health bars over damaged structures
    closeTown = () => { townPanel.close(); overview.close(); };
    // F4.4c: clickable alert under the big callout (click opens that town), and a flag on its overview row
    // 2026-11-06: alerts from many towns must not spam. Urgent ones (attack, lost building, road
    // blocked) and alerts for the town you stand in show on their own; the rest fold into one
    // "Towns: N need attention" line. Every alert opens the all-towns window (Y), worst towns first.
    // At most 3 lines on screen.
    const folded = new Map(); let foldBtn = null, foldTimer = 0;
    const showLine = (b, ms) => { const box = $('townalerts'); box.append(b); while (box.children.length > 3) box.firstElementChild.remove(); setTimeout(() => b.remove(), ms); };
    townAlertHook = n => {
      overview.alert(n.settlement, n.event, n.urgent);
      const here = nearTown() === n.settlement;
      if (n.urgent || here) {
        const b = document.createElement('button'); b.textContent = n.text; b.className = n.urgent ? 'urgent' : ''; b.title = n.tip || n.text;
        b.addEventListener('click', () => { here && !n.urgent ? townPanel.open(n.settlement) : overview.showNeed(n.settlement); b.remove(); });
        return showLine(b, n.urgent ? 10000 : 6000);
      }
      folded.set(n.settlement, n.text);
      if (!foldBtn?.isConnected) {
        foldBtn = document.createElement('button'); foldBtn.className = 'fold';
        foldBtn.addEventListener('click', () => { overview.showNeed(); foldBtn.remove(); folded.clear(); });
        showLine(foldBtn, 600000);
      }
      foldBtn.textContent = (folded.size === 1 ? n.text : `Towns: ${folded.size} need attention`) + keybinds.hint('overview');
      foldBtn.title = [...folded.values()].join('\n');
      clearTimeout(foldTimer); foldTimer = setTimeout(() => { foldBtn?.remove(); folded.clear(); }, 8000);
    };
    if (DEV) window.infamy.blockRoad = (road = 'r1', st = 'blocked') => pending.push({ id: heroId, type: 'frontier', action: 'devRoadState', road, state: st });   // try the F4.4c alerts
    if (DEV) window.infamy.frontierReport = () => { const text = frontierReport(game.state.frontier); console.log(text); return text; };
  }
  loadingPrint.finish();   // the print finishes its last plates, then fades out and removes itself
  $('startscreen').remove();
  document.body.classList.remove('prematch');
  utilityMenu.update(true);
  setGameplayInput(true);

  // Fixed-tick loop: the rules advance TICK_RATE times a second, the screen
  // draws as often as it can and slides units between the last two ticks.
  // last tick's units, only what the view reads from it (render/view.js: sliding between ticks, heal pops);
  // a full copy of the state 20 times a second was wasted work (2026-10-26). Add a field here if the view needs more.
  const snapshot = state => { const entities = {}; for (const id in state.entities) { const e = state.entities[id]; entities[id] = { x: e.x, z: e.z, hp: e.hp, downed: e.downed }; }
    // sleeping workers are drawn from their trip records (withWorkerPresentations); keep their last spot too so they glide, not tick (2026-11-05)
    for (const s of Object.values(state.frontier?.settlements || {})) for (const w of s.workers || []) if (!state.entities[w.entity]) { const p = workerLocation(w, state.entities, state.workerAt); if (p) entities[`worker:${w.id}`] = { x: p[0], z: p[1] }; }
    return { tick: state.tick, entities }; };
  let prev = snapshot(game.state);
  const presentation=createPresentationMode({
    suspend(){document.body.classList.add('map-active');view.setPresentationActive(false);},
    resume(){document.body.classList.remove('map-active');prev=snapshot(game.state);view.setPresentationActive(true);fog.update(100);}
  });
  const clock = {alpha:()=>simClient.alpha(),diagnostics:()=>simClient.diagnostics()};
  if(DEV)window.infamy.mapPerformance=()=>({...presentation.diagnostics(),...gameMap.diagnostics(),clock:clock.diagnostics(),worldResources:{...view.renderer.info.memory}});
  const campaignEnd = createCampaignEnd({ game, view, hero: () => game.state.entities[heroId], root: document.body.appendChild(document.createElement('div')) });   // Z6
  const newsCallouts = createNewsCallouts({ game, heroId, $, TICK_RATE, callout, contractCallout, minimap, gameMap, view, presentation, showResults, townAlert: n => townAlertHook(n), warAlert: () => sound.bell(), watching: () => cityWatch.isOn() });
  const topBar = createTopBar({ game, heroId, $, TICK_RATE, heatBadge, ryoBadge, onClan: id => standingsPanel.open(id) });
  let last = performance.now() / 1000, labelTick = -Infinity, lostCops = false;
  function observeRaidAlarms() {
    const a = raidOnMe();
    if (a) { const key = `${a.business}:${a.opensAt}`; if (!alarmSeen.has(key)) { alarmSeen.add(key); sound.bell(); } }
    const mine = Object.values(game.state.attacks || {}).find(r => r.clan === game.state.entities[heroId]?.owner && r.knock);
    if (mine) { const key = `knock:${mine.business}:${mine.opensAt}`; if (!alarmSeen.has(key)) { alarmSeen.add(key); sound.bell(); } }
  }
  // combat log names (combat_log.js): your side as "Your ...", bosses and named folk by name, rivals by clan
  const abilityNames={};for(const m of Object.values(unitsFile.models||{}))for(const a of Object.values(m?.abilities||{}))if(a?.kind&&a.name)abilityNames[a.kind]=a.name;
  const combatNames={
    of(e){const me=game.state.entities[heroId]?.owner,u=unitName(unitsFile,e.type==='hero'?(e.model||'hero'):(e.civ||e.type));
      if(e.id===heroId)return 'Your hero';if(e.owner===me)return (e.name&&(e.worker||e.cannon))?e.name:`Your ${u}`;
      if(e.boss||(e.type==='hero'&&e.name))return e.name||u;const c=game.state.clans?.[e.owner]?.name;return c?`${c} ${u}`:u;},
    many(e){const n=this.of(e);return /man$/.test(n)?n.replace(/man$/,'men'):/s$/.test(n)?n:n+'s';},
    ability:k=>abilityNames[k]||String(k||'an ability').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase())};
  simClient.observe((stage,newTick)=>{
    if(stage==='before'){if(!presentation.map&&newTick)prev=snapshot(game.state);return;}
    gameMap.observe();observeRaidAlarms();
    combatLog.ingest({state:game.state,heroId,me:game.state.entities[heroId]?.owner,names:combatNames});   // every packet: its events are fresh each time ('after' carries no newTick)
    if(newTick&&game.state.dawn&&!game.state.test)simClient.save().then(sv=>saveStore.autosave(sv,saveMetaLog())).catch(()=>{});   // 3 rotating dawn autosaves
    if(game.state.policeNews.some(n=>n.kind==='lost'&&n.clan===game.state.entities[heroId]?.owner))lostCops=true;
    newsCallouts.update();
    if(!presentation.map){
      if(game.state.hits.length)view.addHits(fog.seenEvents(game.state.hits,game.state,'t'),game.state,heroId);
      if(game.state.dodges.length)view.addDodges(fog.seenEvents(game.state.dodges,game.state,'t'));
      if(game.state.casts.length)view.addCasts(fog.seenEvents(game.state.casts,game.state,'target'),game.state,heroId);
    }
    { const focus=view.audioFocus(game.state,heroId,crewInput.selected());   // 2026-12-03: sleeping workers drawn near the camera tap too (war camp gatherers)
      const drawn=focus?.place==='world'?Object.entries(withWorkerPresentations(game.state,frontier,{...focus,owner:game.state.entities[heroId]?.owner}).entities).filter(([id])=>id.startsWith('worker:')).map(([,e])=>e):null;
      sound.update(game.state,focus,drawn); }
    topBar.observe();
  });
  // Input publication is small and independent of render cadence. Movement is
  // latest-value; discrete commands stay ordered and are consumed exactly once.
  const inputTimer=setInterval(()=>simClient.input({movement:townView.movement(warWatch.movement(moveCommand(heroId))),commands:townView.filterCommands(warWatch.filterCommands(cityWatch.filterCommands(pending.splice(0)))),
    paused,map:gameMap.isOpen(),selected:[...crewInput.selected(),crewInput.looked?.(),crewInput.tabbed?.()].filter(Boolean)}),50);
  addEventListener('pagehide',()=>clearInterval(inputTimer),{once:true});
  let frameAt = 0, panelsTimed = false;
  view.renderer.setAnimationLoop(() => {
    // frame cap (Settings > Video): skip a screen refresh that comes too soon after the last drawn frame
    const cap = video.get().fpsCap, nowMs = performance.now();
    if (cap) { const step = 1000 / cap; if (nowMs < frameAt + step - 1) return; frameAt = nowMs - frameAt > 2 * step ? nowMs : frameAt + step; }
    else frameAt = nowMs;
    // P readout: time spent in each panel's update, to find the costly ones (2026-12-02). Wrapped once, on the first frame.
    if (!panelsTimed) { panelsTimed = true;
      for (const [k, get] of [['bar',()=>bar],['bldPanel',()=>bldPanel],['campaignEnd',()=>campaignEnd],['characterPanel',()=>characterPanel],['cityWatch',()=>cityWatch],['clinicMenu',()=>clinicMenu],['contractMenu',()=>contractMenu],['crewBar',()=>crewBar],['crewInput',()=>crewInput],['deploymentPanel',()=>deploymentPanel],['fog',()=>fog],['foundButton',()=>foundButton],['frontierBuildUI',()=>frontierBuildUI],['goalCard',()=>goalCard],['hireMenu',()=>hireMenu],['hqStash',()=>hqStash],['hudLayout',()=>hudLayout],['interiorInfo',()=>interiorInfo],['interiorPeek',()=>interiorPeek],['landOfficeMenu',()=>landOfficeMenu],['lieutenantPanel',()=>lieutenantPanel],['lieutenantTalk',()=>lieutenantTalk],['lootNotice',()=>lootNotice],['minimap',()=>minimap],['policeMenu',()=>policeMenu],['selPanel',()=>selPanel],['selectionDock',()=>selectionDock],['shop',()=>shop],['siteMenu',()=>siteMenu],['stableMenu',()=>stableMenu],['standingsPanel',()=>standingsPanel],['stationClock',()=>stationClock],['stationMenu',()=>stationMenu],['stealthBadge',()=>stealthBadge],['surveyorTalk',()=>surveyorTalk],['topBar',()=>topBar],['townGrowthFx',()=>townGrowthFx],['townView',()=>townView],['townWar',()=>townWar],['unitFrames',()=>unitFrames],['utilityMenu',()=>utilityMenu],['vehiclesPanel',()=>vehiclesPanel],['warBanner',()=>warBanner],['warBar',()=>warBar],['warCamp',()=>warCamp],['warLantern',()=>warLantern],['warOutcome',()=>warOutcome],['warTerms',()=>warTerms],['warWatch',()=>warWatch]]) { try { const o = get(); for (const m of ['update', 'updateHover']) { const f = o?.[m]; if (typeof f !== 'function') continue;
        o[m] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { fps.part(m === 'update' ? k : k + ' hover', performance.now() - t); } }; } } catch {} } }
    fps.frame();
    const frameT0 = performance.now();
    simClient.advance();   // ticks are shown on an even beat (sim_worker_client.js), taken up here before anything reads the state
    let frameT1 = performance.now(), frameT2 = 0, gpuWait = 0; fps.part('frame: sim update', frameT1 - frameT0); fps.part('frame: readout', frameT0 - nowMs);
    presentation.sync(gameMap.isOpen() || simClient.map);
    const now = performance.now() / 1000;
    const dt = Math.max(0, Math.min(now - last, 1.0));
    last = now;
    if (game.state.night !== view.isNight()) { view.toggleNight(); label(); labelTick = game.state.tick; }
    else if (game.state.tick - labelTick >= TICK_RATE) { label(); labelTick = game.state.tick; }
      // your attack on a business (sim/businesses.js): waves left, then the hold timer
      {
        const a = Object.values(game.state.attacks || {}).find(a => a.clan === game.state.entities[heroId]?.owner && a.phase !== 'over'), bar = $('attackbar');
        // the captain's raid on the island: no play-by-play unless watching the city (2026-11-25)
        bar.hidden = !a || (a.mode === 'raid' && game.state.entities[heroId]?.place === 'world' && !cityWatch.isOn());
        if (a) {
          const where = a.hq ? 'Shinobi HQ' : a.kind.replace(/_/g, ' ');
          bar.classList.toggle('hold', a.phase === 'hold');
          const wait = Math.ceil((a.startsAt - game.state.tick) / TICK_RATE), opens = Math.ceil((a.opensAt - game.state.tick) / TICK_RATE);
          // the boss is out on the island: his captain runs the raid, so report it and ask nothing of him (2026-11-10)
          const led = a.mode === 'raid' && game.state.entities[heroId]?.place === 'world';
          bar.textContent = led ? (a.phase === 'warmup' ? `Your captain is raiding the ${where}: the doors open in ${opens} s`
              : `Your captain is raiding the ${where}: ${a.holding ? `holding the back room, ${Math.ceil(a.holdLeft / TICK_RATE)} s` : a.away > 0 ? 'the crew are going in' : 'fighting for the back room'}`)
            : a.phase === 'warmup' ? `Raid on the ${where}: the doors open in ${opens} s`
            : wait > 0 ? `Attacking the ${where}: police arrive in ${wait} s, get inside` : a.phase === 'hold'
            ? a.mode === 'raid' && a.away > 0   // nobody of yours inside: get in before the raid fails (2026-10-20)
              ? `Get inside the ${where}: ${Math.max(0, Math.ceil(((game.businesses.raidRules.leaveSeconds || 10) * TICK_RATE - a.away) / TICK_RATE))} s or the raid fails`
              : `Hold the back room of the ${where}: ${Math.ceil(a.holdLeft / TICK_RATE)} s${a.holding ? '' : ' (stand in the gold ring)'}`
            : `Attacking the ${where}: police wave ${a.wave} of ${a.waves}`;
        }
      }
      // HQ camping: a small persistent notice accompanies the ground boundary.
      {
        const visit = hqCampingNoticeVisit(game.state, heroId);
        const el = $('campingnotice');
        el.hidden = !visit;
        if (visit) {
          const name = game.state.clans[visit.owner]?.name || 'Rival clan';
          el.classList.toggle('penalty', visit.active);
          el.querySelector('.label').textContent = visit.active ? visit.inside ? `Leave ${name}'s HQ area, camping adds infamy`
            : `Stay clear of ${name}'s HQ, reset in ${Math.ceil(visit.remaining)}s`
            : `Leave ${name}'s HQ area, camping penalty in ${Math.max(0, Math.ceil(game.hqCamping.rules.activateSeconds - visit.seconds))}s`;
          const decay = el.querySelector('.decay');
          decay.hidden = !visit.active;
          if (visit.active) {
            decay.querySelector('.fill').style.width = `${100 * Math.max(0, Math.min(1, visit.remaining / visit.clearSeconds))}%`;
            el.querySelector('.decaylabel').textContent = visit.inside ? `${visit.clearSeconds}s outside needed to reset`
              : `${Math.ceil(visit.remaining)}s remaining outside, re-entry restarts decay`;
          }
        }
      }
      // your business is being raided: bell once, red banner, a channel bar while knocking the lantern down
      {
        const a = game.state.entities[heroId]?.place === 'world' && !cityWatch.isOn() ? null : raidOnMe(), el = $('raidalarm');   // quiet on the island (2026-11-06): the lieutenant defends; shown while watching the city
        el.hidden = !a;
        if (a) {
          const where = a.hq ? 'Shinobi HQ' : a.kind.replace(/_/g, ' '), who = game.state.clans[a.clan]?.name || 'A rival clan';
          const s = Math.ceil((a.phase === 'warmup' ? a.opensAt - game.state.tick : a.holdLeft) / TICK_RATE);
          const b = `Your ${where} is being raided!`, t = a.phase === 'warmup' ? `${who} planted a War Lantern, doors open in ${s} s`
            : `${who} ${a.holding ? 'hold' : 'fight for'} the back room, ${s} s left${a.holding ? '' : ' (held off)'}`;
          if (el.querySelector('b').textContent !== b) el.querySelector('b').textContent = b;
          if (el.querySelector('span').textContent !== t) el.querySelector('span').textContent = t;
        }
        // ...or a rival knocking down your own War Lantern (2026-10-20): the same bar in red, a bell
        // when it starts, and a click on it targets him
        const mine = Object.values(game.state.attacks || {}).find(r => r.clan === game.state.entities[heroId]?.owner && r.knock);
        const foe = mine?.knock || null, k = a?.knock?.by === heroId ? a.knock : foe, kb = $('knockbar');
        kb.hidden = !k;
        kb.classList.toggle('foe', !!k && k === foe);
        if (k) {
          kb.querySelector('i').style.width = `${Math.min(100, (game.state.tick - k.start) / (k.ticks || (game.businesses.raidRules.knockSeconds || 4) * TICK_RATE) * 100)}%`;
          const u = game.state.entities[k.by], who = `${game.state.clans[u?.owner]?.name || 'A rival'}${u?.type === 'hero' ? ' boss' : ''}`;
          const txt = k === foe ? `${who} is knocking down your War Lantern, click to target` : 'Knocking down the War Lantern';
          if (kb.querySelector('span').textContent !== txt) kb.querySelector('span').textContent = txt;
          kb.dataset.by = k.by;
        }
      }
      { const n = game.state.clans.player?.lanterns || 0, el = $('lanterns'); el.hidden = !n; setText(el, `War Lantern ${n}`); }
      { const c = game.state.clans.player, el = $('renown'), t = `Renown ${c?.renown || 0}`; el.hidden = c?.kind !== 'ninja'; if (el.textContent !== t) el.textContent = t; }
    if (lostCops) {
      lostCops = false;
      const el = $('lostcops');
      el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    }
      const door = interactionDoor(), innerDoor = !door && game.interiorDoorNear(heroId), knockable = raidOnMe(true);
      const shut = door?.to && game.businesses.entryStatus(game.state.entities[heroId], door.place);
      const stablePrompt = !door && !innerDoor && !knockable && stableMenu.at() && !stableMenu.isOpen();
      const travel = !door && !innerDoor && !knockable && !stablePrompt && stationMenu.at() && !stationMenu.isOpen();
      const lamp = !door && !travel && game.stealth.snuffable(game.state.entities[heroId]), left = lamp ? game.stealth.snuffsLeft(game.state.entities[heroId].owner) : 0;
      const allAboard = stationMenu.callPrompt() || warOutcome.prompt() || game.ferry?.prompt(game.state.entities[heroId])?.text || game.ships?.prompt(game.state.entities[heroId])?.text || game.frontier?.rail?.prompt?.(game.state.entities[heroId])?.text || game.wildAnimals?.sellPrompt(game.state.entities[heroId])?.text || game.wildAnimals?.catchPrompt(game.state.entities[heroId])?.text;   // (or the ruined hall of a war: take it)
      // the world prompts name the Use key: whatever it is bound to now (2026-11-12)
      // 2026-11-20: the key is a gold keycap and the prompt flashes gold when a Use action comes up (index.html #prompt.act)
      const setPrompt = t => { t = t || ''; const el = $('prompt'), use = t.startsWith('Space  '), key = use ? keybinds.badge('use') : '', sig = key + '|' + t; if (el.dataset.sig === sig) return; el.dataset.sig = sig; el.textContent = '';
        if (use) { const k = document.createElement('kbd'); k.className = 'usekey'; k.textContent = key; el.append(k); }
        el.append(use ? t.slice(7) : t); el.classList.remove('act'); if (use) { void el.offsetWidth; el.classList.add('act'); } };   // a new Use action flashes again
      setPrompt(allAboard ? allAboard : knockable ? 'Space  Knock down the War Lantern' : shut && !shut.ok ? shut.why : door ? (door.menu === 'rail_station' && stationMenu.trainPrompt()) || `Space  ${door.gate && siteMenu.wanted() ? 'The island gate: walk out or ride' : door.label}`
        : innerDoor ? `Space  ${game.state.interiorDoors[innerDoor.id] ? 'Close' : 'Open'} sliding door`
        : stablePrompt ? 'Space  Stable: buy horses, rickshaws, omnibuses'
        : travel ? (stationMenu.riding() ? 'Space  Skip to the station' : stationMenu.trainPrompt() || 'Space  Station: trains and track')
        : lamp ? (game.state.entities[heroId].snuffing ? 'Snuffing the lantern...' : left ? `Space  Snuff the lantern (${left} left tonight)` : 'No more lanterns tonight') : '');
      $('prompt').hidden = !allAboard && !door && !innerDoor && !knockable && !lamp && !travel && !stablePrompt;
      stealthBadge.update(); stationClock.update();
      characterPanel.update(); hqStash.update(); shop.update(); lootNotice.update();
      hireMenu.update(); foundButton.update(); updateSpotHover();
      // a built camp gate with anyone at it stands open: drawn dark until open-gate art exists (2026-11-15); looked at every 5 ticks
      const openGates = shown => { if (game.state.tick === gatesTick || game.state.tick % 5) return gatesOpen; gatesTick = game.state.tick; const open = new Set(), gates = [];
        for (const s of shown) if (s.camp) for (const b of s.buildings || []) if (b.type === 'gate' && b.stage === 'built' && b.off) gates.push([s, b, s.x + b.off[0], s.z + b.off[1]]);
        if (gates.length) for (const e of Object.values(game.state.entities)) { if (e.place !== 'world' || e.dead || e.downed) continue; for (const [s, b, gx, gz] of gates) if (Math.abs(e.x - gx) < 3.5 && Math.abs(e.z - gz) < 3.5) open.add(`${s.id}:${b.id}`); }
        return gatesOpen = open; };
      { const towns = drawableTowns(game.state.frontier, game.state.entities[heroId]?.owner), shown = towns.concat(drawableWarSites(game.state.frontier, game.state.entities[heroId]?.owner)), sig = townSignature(shown) + '|' + [...openGates(shown)].join(',');   // E5: founded towns follow their records; F6: rival towns on discovered ground and war camps
        if (sig !== townSig) { townSig = sig; view.setTowns(townProps(shown, simOptions.frontier?.townArt || {}, simOptions.frontier?.townLights || {}, gatesOpen)); }
        if (simOptions.frontier) { townGrowthFx ||= createTownGrowthFx({ view, data: simOptions.frontier }); townGrowthFx.update(towns, game.state.tick, game.state.entities[heroId]?.place === 'world', game.state.clans); } }   // B7 growth effects
      clinicMenu.update();
      policeMenu.update();
      landOfficeMenu.update(); lieutenantTalk.update(); surveyorTalk.update(); stationMenu.update(); stableMenu.update(); vehiclesPanel?.update(); standingsPanel.update(); siteMenu.update();
      contractMenu.update();
      if (deploymentPanel.isOpen() && !gameMap.isOpen()) deploymentPanel.close();   // closing the map closes its docked menu
      deploymentPanel.update();
      lieutenantPanel.update();
      topBar.update();
      crewInput.update();
      selPanel.update();
      unitFrames.update();
      bldPanel.update();
      interiorInfo.update();
    if(!presentation.map){
    const pan = panAxes();
    // the mouse at the screen edge pans too (2026-10-20): only when the camera is off the hero
    // (not in hero follow; Home goes back to it), and not with the game map open
    const edge = !hudLayout.isEditing() && !gameSettings.isOpen() && !characterPanel.isOpen() && !hqStash.isOpen() && !shop.isOpen() && !gameMap.isOpen() && !deploymentPanel.isOpen() && view.isPanned() ? edgeAxes() : { right: 0, up: 0 };
    view.pan(Math.max(-1, Math.min(1, pan.right + edge.right)), Math.max(-1, Math.min(1, pan.up + edge.up)), dt);
    $('snap').hidden = !view.isPanned() || cityWatch.isOn() || warWatch.isOn() || townView.isOn();
    interiorPeek.update();
    cityWatch.update(); warWatch.update(); townView.update(); mapWatchBtn.hidden = !cityWatch.canWatch();
    fog.update(dt);
    // through the island gate (W3.5): a one-second fade from black
    { const place = game.state.entities[heroId]?.place;
      if (place !== gatePlace) { if (gatePlace && (place === 'world' || gatePlace === 'world')) { const f = $('gatefade'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); } gatePlace = place; } }
    fps.part('frame: before picture', performance.now() - frameT1);   // P readout (2026-12-02): where the frame's time outside the picture goes
    presentation.measure('world',()=>view.render(withWorkerPresentations(fog.seen(game.state),frontier,{...view.audioFocus(game.state,heroId),owner:game.state.entities[heroId]?.owner}), prev, clock.alpha(), dt, now, heroId));
    frameT2 = performance.now(); gpuWait = view.gpuWait();   // the readout's graphics card sample: not the game's work
    for (const [clip, v, p] of view.wildSounds?.() || []) sound.wild(clip, v, p);   // crows (render/crow_fx.js)
    crewInput.drawMarkers($('lock'));
    abilityRows?.aimPreview(mouse);   // Unload's cone (2026-11-21)
    unitFrames.updateHover(mouse, document.elementFromPoint(mouse.x, mouse.y) === $('view'));
    frontierBuildUI?.update();
    { hoverLamp = lampAt(); const el = $('snuffhint'), h = game.state.entities[heroId];
      el.hidden = !hoverLamp;
      if (hoverLamp) { const n = game.stealth.snuffsLeft(h.owner), t = n ? `Snuff (${n} left tonight)` : 'No snuffs left tonight';
        if (el.textContent !== t) el.textContent = t; el.style.left = `${mouse.x + 16}px`; el.style.top = `${mouse.y - 8}px`; } }
    officeHint(now * 1000); goalCard.update(now * 1000);   // both throttle in ms (now is in seconds here)
    minimap.update();
    }else{
      $('snuffhint').hidden=true;
      frontierBuildUI?.update();
      view.updateCamera(game.state, heroId, dt);   // live map footprint; scene painting stays suspended
      presentation.measure('map',()=>gameMap.update());
      officeHint(now * 1000);   // the goal flashes on the docked Deployment menu run with the map open too (2026-11-20)
    }
    if(!presentation.map){bar.update(game.state.tick - 1 + clock.alpha());crewBar.update();ridePanel.update();}
    selectionDock.update();
    warLantern.update();warBanner.update();
    { const away=game.state.entities[heroId]?.place==='world'?'none':'';if(lanternButton.style.display!==away){lanternButton.style.display=away;$('rallybtn').style.display=away;} }   // 2026-11-12: no Rally or War Lantern on the island
    campaignEnd.update();   // Z6: the victory or defeat screen once state.campaignEnd is set
    warCamp.update();townWar.update();warBar.update();warOutcome.update();warTerms.update();utilityMenu.update();   // the camp menu and utility menu redraw every frame (the comment above once swallowed this call)
    hudLayout.update();
    if (frameT2) fps.part('frame: after picture', performance.now() - frameT2);
    fps.work(performance.now()-nowMs-gpuWait);   // P readout: this frame's whole work on the main thread
  });
}

start().catch(e => { console.error(e); status(`Could not start: ${e.message}`); });
