// Mouse control of crew, RTS-style: left-click or drag a box to select your crew,
// right-click the ground to send them there, right-click your hero to have them follow,
// right-click an enemy for the hero and selected crew to attack it, X then left-click
// for attack-move. Ctrl + right-click assigns selected crew independently. The hero
// locks on without chasing; right-clicking a downed unit executes it instead.
// Townsfolk can be clicked to look at them (selection panel) and attacked like enemies (heat!).
// Left-click a building (where nothing else is) to look at it (building_panel.js), unless the fog
// has never shown it.
// Selection lives only on this screen; orders go to the rules as 'order' commands.
import { prisonerOf, POLICE } from './sim/police.js';
import { isRallyParticipant,crewCommandGroup } from './sim/deployment_rally.js';
import { landMark, SHORE_CURSOR } from './landing_shore.js';   // ships S6b
import { CURSOR } from './cursors.js';   // painted pointers (2026-11-23)
const PICK_PX = 22;     // how close a click must be to a unit's body (feet to head)
const CIV_PX = 16;      // ...and a townsperson's (a little tighter, so a move order in a crowd stays a move order)

// Page-pixel distance from a click to a unit's body, taken as the line from its feet to the
// top of its head. view.unitToScreen only gives the body centre (0.9 up); the camera is
// orthographic, so the feet are found by sliding that point back along the view ray
// (screenToGround of the centre lands as far beyond the feet as the feet are below it).
// Before 2026-10-17 only a small circle round the centre counted, so clicks on a running
// townsperson's head or legs missed (could not attack them).
function feetAndHead(view, e) {
  const c = view.unitToScreen(e.x, e.z), g = view.screenToGround(c.x, c.y);
  const f = g ? view.unitToScreen(2 * e.x - g.x, 2 * e.z - g.z) : { x: c.x, y: c.y + 30 };
  return [f, { x: c.x + (c.x - f.x) * 1.1, y: c.y + (c.y - f.y) * 1.1 }];   // head, about 1.9 up
}
export function bodyDistance(view, e, px, py) {
  const [f, { x: hx, y: hy }] = feetAndHead(view, e);
  const vx = hx - f.x, vy = hy - f.y, len2 = vx * vx + vy * vy || 1;
  const k = Math.max(0, Math.min(1, ((px - f.x) * vx + (py - f.y) * vy) / len2));
  return Math.hypot(px - (f.x + vx * k), py - (f.y + vy * k));
}
// A vehicle is long (horse in front, cart behind): the pointer's distance from a line down its whole length at
// waist height, front to back along its heading (2026-11-08: the rickshaw was hard to click)
export function vehicleDistance(view, e, px, py, length = 6) {
  const h = e.heading ?? ((e.dir ?? 0) * Math.PI / 4), dx = Math.sin(h) * length / 2, dz = Math.cos(h) * length / 2;
  const a = view.unitToScreen(e.x - dx, e.z - dz, 1), b = view.unitToScreen(e.x + dx, e.z + dz, 1);
  const vx = b.x - a.x, vy = b.y - a.y, len2 = vx * vx + vy * vy || 1;
  const k = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / len2));
  return Math.min(Math.hypot(px - (a.x + vx * k), py - (a.y + vy * k)), bodyDistance(view, e, px, py));
}

// Tab targeting: the hero's next enemy (another clan's standing unit, never police,
// townsfolk or downed ones) within TAB_RANGE and not hidden in the fog (`seen`), nearest first; pressing
// again moves on from `current`. Whoever is knocking down your War Lantern comes first (2026-10-20)
const TAB_RANGE = 14;
export function tabTarget(state, heroId, current, seen = () => true, place = null, origin = null) {
  const h = state.entities[heroId];
  if (!h) return null;
  place ||= h.place;
  origin ||= h;
  const list = Object.values(state.entities)
    .filter(e => e.owner && e.owner !== h.owner && e.owner !== POLICE && (!e.hidden || e.detectedBy?.[h.owner] > state.tick) && !e.dead && !e.downed && !e.jailed && e.place === place && Math.hypot(e.x - origin.x, e.z - origin.z) <= TAB_RANGE && seen(e))
    .sort((a, b) => Math.hypot(a.x - origin.x, a.z - origin.z) - Math.hypot(b.x - origin.x, b.z - origin.z) || (a.id < b.id ? -1 : 1));
  if (!list.length) return null;
  const knocker = list.find(e => Object.values(state.attacks || {}).some(a => a.clan === h.owner && a.knock?.by === e.id));
  if (knocker && current !== knocker.id) return knocker.id;
  const i = list.findIndex(e => e.id === current);
  return list[(i + 1) % list.length].id;
}

// Red: hero/Tab target. Blue: an independent crew target. Purple: crew sharing
// the hero's target, regardless of whether they joined automatically or by an order.
export function targetMarkers(state, heroId, tabbed, seen = () => true, place = null) {
  const h = state.entities[heroId], S = state.entities;
  if (!h) return [];
  place ||= h.place;
  const live = id => S[id] && !S[id].dead && !S[id].jailed && (!S[id].hidden || S[id].owner === h.owner || S[id].detectedBy?.[h.owner] > state.tick) && S[id].place === place && seen(S[id]);
  const heroT = h.place === place && !h.dead && !h.downed && !h.jailed ? [h.attackTarget, h.swing?.target].find(live) : null;
  const crewT = new Set(Object.values(S).filter(u => u.owner === h.owner && u.type !== 'hero' && !u.guard && !u.dead && !u.downed && !u.jailed && u.place === place)
    .map(u => u.order?.kind === 'attack' ? u.order.target : u.execute?.target || u.swing?.target).filter(live));
  const out = heroT ? [{ id: heroT, kind: crewT.has(heroT) ? 'shared' : 'hero' }] : [];
  if (live(tabbed) && tabbed !== heroT && !S[tabbed].downed) out.push({ id: tabbed, kind: crewT.has(tabbed) ? 'crew' : 'tab' });
  for (const id of crewT) if (id !== heroT && id !== tabbed) out.push({ id, kind: 'crew' });
  return out;
}

export function createCrewInput({ game, view, heroId, send, box }) {
  let selected = [];
  const groups = new Map(); // Local selection shortcuts; assignment never changes orders.
  let drag = null;
  let attackMove = false;     // X pressed: the next left-click on the ground is an attack-move
  let shiftRight = null;      // ability_rows.js: fn({ x, z }) -> true when it took a Shift + right-click on the ground
  let targetPick = null;      // an ability waiting for its target (ability_rows.js): { fn, id }; the next left-click on the ground goes to fn
  let tabbed = null;          // the Tab (or left-click) target: red, purple when sharing the hero's attack
  let lastClick = { id: null, t: 0 };   // for double-click to follow with the camera
  let looked = null;          // a townsperson (or other non-enemy) left-clicked to look at in the target frame
  let building = null;        // the selected building (index in the district's buildings), or null
  const hero = () => game.state.entities[heroId];
  const commandPlace = () => view.commandPlace?.(game.state, heroId) || hero()?.place;
  const order = c => send({ id: heroId, type: 'order', place: commandPlace(), ...c });
  const myCrew = () => Object.values(game.state.entities)
    .filter(e => e.owner === hero()?.owner && e.type !== 'hero' && !e.guard && !e.guide && e.place === commandPlace());   // guides (town governor, city captain) are not crew
  // your loaded rickshaws and omnibuses on the island select and take orders like crew (2026-11-07)
  const myVehicles = () => Object.values(game.state.entities).filter(e => game.omnibus?.isVehicle(e) && e.omnibusOwner === hero()?.owner && !e.dead
    && e.place === commandPlace() && game.omnibus.riders(e).length && !e.driver);
  const outdoors = () => commandPlace() === 'street';
  // units hidden in the fog of war (sim/vision.js) can't be clicked, tabbed or sent for
  // a rival inside a building (stockade, garrisoned house) is not drawn and cannot be clicked: the click goes to the building (2026-11-13)
  const seen = e => !!e && !(e.garrison && e.owner !== hero()?.owner) && (!e.hidden || e.owner === hero()?.owner || e.detectedBy?.[hero()?.owner] > game.state.tick) && (!game.vision || game.vision.canSee(hero()?.owner, e));
  function pruneTargets() {
    const gone=id=>!game.state.entities[id]||(seen(game.state.entities[id])&&(game.state.entities[id].dead||game.state.entities[id].jailed));
    if (tabbed && gone(tabbed)) tabbed = null;
    if (looked && gone(looked)) looked = null;
  }
  const enemies = () => Object.values(game.state.entities)
    .filter(e => e.owner && e.owner !== hero()?.owner && !e.dead && e.place === commandPlace() && seen(e));
  const townsfolk = () => Object.values(game.state.entities)
    .filter(e => e.type === 'civilian' && !e.dead && e.place === commandPlace() && seen(e));
  // bandit bodies with ryo on them: right-click to loot (2026-10-19)
  // your own knocked out on the island, still lying there (frontier knockouts, sim/knockouts.js)
  const downedAllies = () => Object.values(game.state.entities)
    .filter(e => e.owner === hero()?.owner && e.ko && !e.released && (e.type === 'hero' ? e.dead : e.downed && !e.dead) && e.place === 'world');
  const bodies = () => Object.values(game.state.entities)
    .filter(e => e.dead && (e.loot > 0 || e.gearItem) && seen(e) && e.place === commandPlace());

  // has the hero's clan ever seen any of building i's footprint (centre or corners)?
  const explored = i => {
    const s = game.scenery.find(t => t.building === i), g = game.vision?.grid(hero()?.owner);
    if (!s || !g) return !!s;
    const { minX, maxX, minZ, maxZ } = s.foot;
    return [[s.x, s.z], [minX, minZ], [minX, maxZ], [maxX, minZ], [maxX, maxZ]].some(([x, z]) => g.explored[game.vision.cellOf(x, z)] === 1);
  };
  // the selected units orders go to (a selected townsperson takes none)
  const mine = () => selected.filter(id => { const e = game.state.entities[id]; return e && ((e.owner === hero()?.owner && !e.guide) || (e.omnibusOwner === hero()?.owner && game.omnibus?.riders(e).length)); });
  // the hero goes with an attack order only when he is selected himself, whatever else is selected with him; a selection
  // of crew or war troops without him leaves him be (2026-12-02; was: any of his own crew pulled him in, 2026-11-15)
  const heroJoins = () => { const h = hero(); if (!h || h.place !== commandPlace()) return false; return mine().includes(heroId); };
  const bodyJobUnits=()=>mine().length?mine():myCrew().filter(e=>!e.dead&&!e.downed&&!e.jailed&&!e.deployment?.transfer&&['hero','rally'].includes(commandGroup(e))).map(e=>e.id);
  // C and Shift+C take the hero too, first in the selection, in the city and on the island (2026-11-20; was island only)
  const heroOut = () => { const h = hero(); return h && !h.dead && !h.downed && !h.jailed && h.place === commandPlace() && !h.aboard ? [heroId] : []; };
  const groupable = id => {
    const u = game.state.entities[id];
    return u && u.owner === hero()?.owner && u.type !== 'hero' && u.type !== 'civilian' && !u.guard && !u.guide && !u.wild && !u.cop && !u.dead;
  };
  function pruneGroups() {
    for (const [number, ids] of groups) {
      const live = ids.filter(groupable);
      if (live.length) groups.set(number, live);
      else groups.delete(number);
    }
  }
  function setSelected(ids, returnPrevious = false, alreadyReturned = []) {
    // crew sitting in one of your rickshaws or omnibuses (not one the hero drives) select as that vehicle, so C, a group
    // header, a crew name or 1-4 pick up the vehicle they ride in and it takes the orders (2026-11-07)
    const S = game.state.entities;
    let next = [...new Set(ids.map(id => { const v = S[id]?.aboard && S[S[id].aboard]; return v && game.omnibus?.isVehicle(v) && v.omnibusOwner === hero()?.owner && !v.driver ? v.id : id; }))];
    const group = id => commandGroup(game.state.entities[id]);
    // one command group at a time is a city rule; on the island a drag box takes crew and war troops together (2026-11-12)
    if (game.state.deployment?.restrictionsEnabled && commandPlace() !== 'world') {
      const first = next.map(id=>game.state.entities[id]).find(e=>groupable(e?.id));
      if(first)next=next.filter(id=>!groupable(id)||commandGroup(game.state.entities[id])===commandGroup(first));
    }
    const oldGroups = new Set(selected.map(group).filter(Boolean)), newGroups = new Set(next.map(group).filter(Boolean));
    const switched = returnPrevious || (newGroups.size && [...newGroups].some(g => !oldGroups.has(g)) && selected.some(id => !next.includes(id)));
    if (switched) {
      const units = selected.filter(id => !next.includes(id) && !alreadyReturned.includes(id) && game.state.deployment?.clans[hero()?.owner]?.sectors[group(id)]);
      if (units.length) send({ id: heroId, type: 'deployment', action: 'release', units });
    }
    selected = next;
    view.setSelected(selected);
    if (next.length) for (const f of picks) f(next);   // a new crew or troop selection: the worker selection goes (frontier_build_ui.js, 2026-11-19)
  }
  const picks = [];
  const commandGroup=e=>crewCommandGroup(game.state,e);
  // 7c: war troops of one type near a clicked one (TYPE_REACH world units). Already the selection: the camera centres on the clicked one.
  const TYPE_REACH = 100;
  function selectType(u) {
    const S = game.state.entities;
    const same = Object.values(S).filter(e => groupable(e.id) && e.warTroop && e.type === u.type && !e.downed && e.place === u.place && Math.hypot(e.x - u.x, e.z - u.z) <= TYPE_REACH).map(e => e.id);
    const already = same.every(id => id === u.id || selected.includes(id)) && selected.every(id => id === u.id || S[id]?.type === u.type);
    setSelected(same);
    if (already) view.jumpTo?.(u.x, u.z);
  }
  function selectUnit(id, individual=false) {
    const e=game.state.entities[id];
    if(!e){setSelected([id]);return;}
    if(individual || !game.state.deployment?.restrictionsEnabled){setSelected([id]);return;}
    const group=commandGroup(e);
    setSelected(Object.values(game.state.entities).filter(u=>groupable(u.id)&&!u.downed&&!u.jailed&&!u.deployment?.transfer&&commandGroup(u)===group).map(u=>u.id));
  }
  // the unit under a page pixel (closest within PICK_PX), from a list
  function unitAt(px, py, list, range = PICK_PX) {
    const plate=view.nameplateAt?.(px,py,list.map(e=>e.id));
    if(plate)return list.find(e=>e.id===plate)||null;
    let best = null, bd = range;
    for (const e of list) {
      const d = bodyDistance(view, e, px, py);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // your own omnibus under a page pixel (sim/omnibus.js; it is bigger than a person, so a wider reach)
  function omnibusAt(px, py) {
    const h = hero();
    if (!h) return null;
    const list = Object.values(game.state.entities).filter(b => (b.type === 'omnibus' || b.type === 'rickshaw') && b.omnibusOwner === h.owner && b.place === commandPlace());
    let best = null, bd = 45;
    for (const b of list) { const d = vehicleDistance(view, b, px, py, b.type === 'omnibus' ? 7 : 5.5); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  const busRiders = b => Object.values(game.state.entities).some(u => u.aboard === b.id);
  // your own ship under a page pixel (sim/frontier/ships.js): long, so a line down its length, as the vehicles (ships S2)
  function shipAt(px, py) {
    const h = hero();
    if (!h) return null;
    let best = null, bd = 50;
    for (const s of Object.values(game.state.entities)) { if (!s.ship || s.dead || s.owner !== h.owner || s.place !== commandPlace()) continue; const d = vehicleDistance(view, s, px, py, 12); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  // the dropped bundle under the pointer (sim/ground_items.js): within 26 px of its picture on screen
  function bundleAt(px, py) {
    const h = hero(); if (!h) return null;
    let best = null, bd = 26;
    for (const b of Object.values(game.state.groundItems?.items || {})) { if (b.place !== h.place) continue;
      const p = view.unitToScreen(b.x, b.z, 0.35), d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  // a cache your clan has found and not yet searched, under the pointer (sim/finds.js): within 44 px of its piece on screen
  function findAt(px, py) {
    const h = hero(); if (!h || h.place !== 'world' || !game.finds?.enabled) return null;
    const book = game.state.world?.hidden?.[h.owner]; if (!book) return null;
    let best = null, bd = 44;
    for (const p of game.finds.places) { if (book[p.id]?.found == null || game.state.world?.finds?.places?.[p.id]?.claimed?.[h.owner] != null) continue;
      if (Math.abs(p.x - h.x) > 120 || Math.abs(p.z - h.z) > 120) continue;
      const s = view.unitToScreen(p.x, p.z, 0.6), d = Math.hypot(s.x - px, s.y - py); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  // your own camp fire under the pointer (sim/campfire.js): within 34 px of it on screen
  function fireAt(px, py) {
    const h = hero(); if (!h || h.place !== 'world') return null;
    let best = null, bd = 34;
    for (const f of Object.values(game.state.campfires || {})) { if (f.owner !== h.owner) continue;
      const p = view.unitToScreen(f.x, f.z, 0.3), d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  function horseAt(px, py) {
    const h = hero();
    if (!h || h.place !== 'world') return null;
    return unitAt(px, py, Object.values(game.state.entities).filter(b => b.type === 'horse' && b.horseOwner === h.owner && !b.rider && b.place === 'world'), 40);
  }
  // no browser menu on right-click (capture phase, before anything else sees it)
  addEventListener('contextmenu', e => {if(!e.target?.closest?.('input,textarea,[contenteditable="true"]'))e.preventDefault();}, { capture: true });
  // the hero goes for the unit at a page pixel: attack it, or finish it off if it is down
  function heroAt(px, py) {
    const foe = unitAt(px, py, enemies()) || unitAt(px, py, townsfolk(), CIV_PX);
    if(foe)attackTarget(foe.id);
  }
  function attackTarget(id,crewOnly=false){
    const foe=game.state.entities[id],h=hero();if(!foe||foe.dead||foe.owner===h?.owner||foe.place!==commandPlace()||!seen(foe))return;
    tabbed=foe.id;looked=null;
    const units=mine(),heroGroup=!units.length||heroJoins();
    const useHero=!crewOnly&&heroGroup&&foe.place===h?.place;
    if(foe.downed){const jobs=bodyJobUnits();send({id:heroId,type:'execute',target:id,units:jobs,crewJob:!!jobs.length,crewOnly:!useHero,preferHeroInRange:useHero});return;}
    if(useHero)send({id:heroId,type:'attack',target:id});
    if(units.length)order({units,kind:'attack',target:id});
  }
  addEventListener('mousedown', e => {
    if (e.target.closest('button, #hire, #clinic, #partyframes, #crewcommands, #utilitymenu, #bar, #selpanel, #bldpanel, #controls, #deploymentpanel, #knockbar')) return;   // indoors too (rooms sit on the same ground plane)
    const target = () => unitAt(e.clientX, e.clientY, enemies()) || unitAt(e.clientX, e.clientY, townsfolk(), CIV_PX);
    // right-click on a unit: the hero's auto attack (2026-10-17); Ctrl + right-click on a
    // unit sends the selected crew instead (below). On the ground both stay crew orders.
    // Shift + right-click a downed ally (frontier knockouts 2026-11-30): the nearest selected crew member, or the
    // hero with nothing selected, walks over and revives them in 5 s; any hit breaks it off
    if (e.button === 2 && e.shiftKey) { const ally = unitAt(e.clientX, e.clientY, downedAllies(), 40); if (ally) { send({ id: heroId, type: 'knockout', action: 'revive', target: ally.id, units: mine().filter(id => id !== ally.id) }); return; } }   // a body lying flat: a wider reach (2026-12-01)
    const pointed = e.button === 2 && target();
    const body = e.button === 2 && (!pointed || pointed.downed) && unitAt(e.clientX, e.clientY, bodies());
    if (body) {
      const jobs=bodyJobUnits(),useHero=!e.ctrlKey&&(!jobs.length||jobs.every(id=>['hero','rally'].includes(commandGroup(game.state.entities[id]))));
      send({id:heroId,type:'loot',target:body.id,units:jobs,crewJob:!!jobs.length,preferHeroInRange:useHero,crewOnly:!useHero});return;
    }
    if (e.button === 2 && !e.ctrlKey && pointed) { heroAt(e.clientX, e.clientY); return; }
    // right-click a dropped bundle (2026-11-26): the hero walks over and picks it up
    { const b = e.button === 2 && !e.ctrlKey && bundleAt(e.clientX, e.clientY); if (b) { send({ id: heroId, type: 'groundItem', action: 'fetch', bundle: b.id }); return; } }
    // right-click a cache (2026-11-29): the hero walks over and searches it; with him or crew already at it the search starts at once
    { const p = e.button === 2 && !e.ctrlKey && findAt(e.clientX, e.clientY); if (p) { send({ id: heroId, type: 'find', action: 'search', place: p.id }); return; } }
    // right-click your camp fire (2026-11-26): the hero walks back, sits down, and the fire keeps going
    { const f = e.button === 2 && !e.ctrlKey && fireAt(e.clientX, e.clientY); if (f) { send({ id: heroId, type: 'campfire', action: 'back', fire: f.id }); return; } }
    // right-click your omnibus (2026-11-06): everyone steps out, or a parked one takes the hero and the selected crew in
    // right-click one of your horses: ride her (she comes over if she is not beside you)
    let horse = e.button === 2 && horseAt(e.clientX, e.clientY);
    // a horse standing by a vehicle: the click goes to whichever is nearer the pointer (2026-11-08: crew sent at a rickshaw got horses)
    { const v = horse && omnibusAt(e.clientX, e.clientY); if (v && vehicleDistance(view, v, e.clientX, e.clientY) < bodyDistance(view, horse, e.clientX, e.clientY)) horse = null; }
    // with crew selected (2026-11-07): they ride, the nearest on this horse, the rest on your other free horses
    const riders = horse ? mine().filter(id => { const u = game.state.entities[id]; return u && u.type !== 'hero' && !game.omnibus?.isVehicle(u) && u.type !== 'horse' && !u.aboard && u.place === horse.place && !u.dead && !u.downed && !u.jailed && !u.garrison; }) : [];
    if (horse) { send({ id: heroId, type: 'mount', horse: horse.id, ...(riders.length ? { units: riders } : {}) }); return; }
    // right-click your ship (ships S2): the selected crew and troops walk to its shore and go aboard; nothing selected, the hero
    const ship = e.button === 2 && shipAt(e.clientX, e.clientY);
    if (ship) { const boarders = mine().filter(id => { const u = game.state.entities[id]; return u && !u.ship && !u.aboard && !game.omnibus?.isVehicle(u) && u.type !== 'horse' && u.place === ship.place && !u.dead && !u.downed && !u.jailed && !u.garrison; });
      if (!boarders.length && !mine().length && !hero()?.aboard) boarders.push(heroId);
      if (boarders.length) send({ id: heroId, type: 'ship', action: 'board', ship: ship.id, units: boarders });
      return; }
    const bus = e.button === 2 && omnibusAt(e.clientX, e.clientY);
    // selected crew walk over and get in on their own (2026-11-07), the rickshaw (2 seats) the same as the omnibus,
    // also into one that already has crew aboard; only with the hero right beside an empty one does he get in with them.
    // (2026-11-08: right-click never lets them out any more; Q or the crew-panel card does)
    const crewSel = bus ? mine().filter(id => { const u = game.state.entities[id]; return u && u.type !== 'hero' && !game.omnibus?.isVehicle(u) && !u.aboard && u.place === bus.place && !u.dead && !u.downed && !u.jailed && !u.garrison; }) : [];   // only crew who could walk over (C also selects crew left in the capital or riding elsewhere)
    const heroBeside = bus && !busRiders(bus) && !hero()?.mounted && Math.hypot(bus.x - (hero()?.x ?? 0), bus.z - (hero()?.z ?? 0)) <= 6;
    const aboardOrComing = bus ? Object.values(game.state.entities).filter(u => u.aboard === bus.id || u.boardBus === bus.id).length : 0;
    const full = bus && aboardOrComing >= (game.omnibus?.seatsOf?.(bus) ?? (bus.type === 'rickshaw' ? 2 : 8));   // full: right-click lets them out
    // a right-click on a vehicle only ever loads (2026-11-08: adding one to a full rickshaw let the others out);
    // a full one says so on the vehicle. Unloading: Q, or right-click its card in the crew panel
    const crewOnly = bus && !bus.driver && crewSel.length > 0 && !heroBeside;
    if (bus) { if (crewOnly || !busRiders(bus)) send(crewOnly ? { id: heroId, type: 'omnibus', action: 'board', omnibus: bus.id, units: crewSel, crewOnly: true }
      : { id: heroId, type: 'omnibus', action: 'board', omnibus: bus.id, units: mine(), crewOnly: false });
      // a loaded one with a seat free and the hero right beside it, no crew selected to get in: he gets in too (2026-11-10)
      else if (!full && !bus.driver && !hero()?.aboard && !hero()?.mounted && Math.hypot(bus.x - (hero()?.x ?? 0), bus.z - (hero()?.z ?? 0)) <= 6) send({ id: heroId, type: 'omnibus', action: 'board', omnibus: bus.id, units: [], crewOnly: false });
      return; }   // a loaded one: nothing. Getting off is only Q or a right-click on the card in the crew panel (2026-11-10)
    // Shift + right-click (ability_rows.js): Torch on an enemy structure, when the selection can
    if (e.button === 2 && e.shiftKey && shiftRight) { const p = view.screenToGround(e.clientX, e.clientY); if (p && shiftRight(p)) { targetPick = null; document.body.style.cursor = ''; return; } }
    if (targetPick) {
      const pick = targetPick;
      targetPick = null; document.body.style.cursor = '';
      if (e.button === 0) { const p = view.screenToGround(e.clientX, e.clientY); if (p) pick.fn(p, e); }
      return;   // any other button only cancels the aim
    }
    if (e.button === 0 && attackMove) {
      attackMove = false;
      document.body.style.cursor = '';
      const p = view.screenToGround(e.clientX, e.clientY);
      if (p && mine().length) order({ units: heroJoins() && commandPlace() === 'world' ? [...new Set([...mine(), heroId])] : mine(), kind: 'attackmove', x: p.x, z: p.z });
      return;
    }
    if (e.button === 0) drag = { x: e.clientX, y: e.clientY };
    if (e.button === 2) {
      // crew orders: Ctrl + right-click a unit to attack it or finish it off (the nearest
      // selected crew member does that); right-click the ground to go there (Ctrl: hold it),
      // or the hero to follow
      // with nothing selected at war, a right-click on an enemy house, wall or gate sends the hero at it (2026-11-12)
      // the hero aboard his ship with nothing selected: a right-click sails it there, or to the shore nearest a click on land (ships S2)
      { const hs = hero()?.inShip && game.state.entities[hero().inShip]; if (!mine().length && hs?.ship && !hs.dead) { const p = view.screenToGround(e.clientX, e.clientY); if (p) order({ units: [hs.id], kind: e.ctrlKey ? 'station' : 'move', x: p.x, z: p.z }); return; } }
      if (!mine().length) { const p = !e.ctrlKey && commandPlace() === 'world' && view.screenToGround(e.clientX, e.clientY); if (p && Object.values(game.state.frontier?.wars?.list || {}).some(w => w.attacker === hero()?.owner || w.defender === hero()?.owner)) send({ id: heroId, type: 'order', kind: 'raze', x: p.x, z: p.z, slack: 3, units: [], hero: true, place: 'world' }); return; }
      const foe = target();
      if (foe?.downed) { send({ id: heroId, type: 'execute', target: foe.id, units: mine(),crewJob:true, crewOnly: true }); return; }
      if (foe) { order({ units: mine(), kind: 'attack', target: foe.id }); return; }
      if (hero()?.place === commandPlace() && unitAt(e.clientX, e.clientY, [hero()])) { order({ units: mine(), kind: 'follow' }); return; }
      // right-click your own business: they walk to its door, go in and hold it (checkpoint 5)
      const i = !e.ctrlKey && outdoors() ? view.buildingAt(e.clientX, e.clientY) : null, biz = i !== null && game.state.businesses[`b${i}`];
      // also the hideout your Shinobi have a Steal job on: the crew climb in by its back window (2026-10-21)
      if (biz && biz.room && (biz.owner === hero()?.owner || game.contracts?.mayClimb(hero(), biz.room))) { if (mine().length) view.flashBuilding(i); order({ units: mine(), kind: 'enter', business: biz.id }); return; }
      const p = view.screenToGround(e.clientX, e.clientY);
      // at war out on the island (checkpoint 6): a right-click on an enemy wall, gate or house sends them to attack it; the sim
      // looks under the point and falls back to the plain move when nothing is there
      // the hero goes at it with them when the selection is his own group, as with a right-click on an enemy unit (2026-11-15)
      const atWar = p && commandPlace() === 'world' && Object.values(game.state.frontier?.wars?.list || {}).some(w => w.attacker === hero()?.owner || w.defender === hero()?.owner);
      if (atWar) { send({ id: heroId, type: 'order', kind: 'raze', x: p.x, z: p.z, units: mine().filter(id => game.state.entities[id]?.type !== 'hero'), slack: 3, hero: heroJoins(), fallback: e.ctrlKey ? 'station' : 'move', place: 'world' }); return; }
      if (p) order({ units: mine(), kind: e.ctrlKey ? 'station' : 'move', x: p.x, z: p.z });
    }
  });
  addEventListener('mousemove', e => {
    if (!drag) return;
    const x0 = Math.min(drag.x, e.clientX), y0 = Math.min(drag.y, e.clientY);
    const w = Math.abs(e.clientX - drag.x), h = Math.abs(e.clientY - drag.y);
    box.hidden = w < 6 && h < 6;
    Object.assign(box.style, { left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${h}px` });
  });
  // the pointer says what a right-click would do (2026-11-23): attack over an enemy unit, ship or (at war) building;
  // with your units or ship to command, move over ground or water, and over shore a ship can land at the anchor
  // (ships S6b: struck through on blocked coast). Armed cursors (X attack-move, an aimed ability) are set when armed.
  let curNow = null, curAt = 0;
  const setCur = c => { if (c !== curNow) { document.body.style.cursor = c; curNow = c; } };
  addEventListener('mousemove', e => {
    if (targetPick || attackMove) { curNow = null; return; }
    if (drag || performance.now() - curAt < 50) return;
    curAt = performance.now();
    if (e.target && e.target !== document.body && e.target.tagName !== 'CANVAS') { setCur(''); return; }   // over the UI
    const h = hero(); if (!h) { setCur(''); return; }
    const hs = h.inShip && game.state.entities[h.inShip], sel = mine().map(id => game.state.entities[id]).find(s => s?.ship && !s.dead);
    const ship = mine().length ? sel : hs?.ship && !hs.dead ? hs : null;
    if (unitAt(e.clientX, e.clientY, enemies())) { setCur(CURSOR.attack); return; }
    if (fireAt(e.clientX, e.clientY)) { setCur(CURSOR.use); return; }   // your camp fire: right-click to sit back down (sim/campfire.js)
    const p = view.screenToGround(e.clientX, e.clientY), world = commandPlace() === 'world';
    const atWar = p && world && Object.values(game.state.frontier?.wars?.list || {}).some(w => w.attacker === h.owner || w.defender === h.owner);
    if (atWar && game.frontier?.structures?.at?.(h.owner, p.x, p.z)) { setCur(CURSOR.attack); return; }
    const w = game.ships?.world;
    const m = ship && p && w && world ? landMark(w, p.x, p.z, game.frontier?.data?.war?.ships?.kinds?.[ship.warUnit]?.water || 'big', game.ships.boxOf(ship)) : null;
    if (m) { setCur(SHORE_CURSOR[m]); return; }
    setCur(p && (mine().length || ship) ? CURSOR.move : '');
  });
  addEventListener('mouseup', e => {
    if (!drag || e.button !== 0) return;
    const { x, y } = drag;
    drag = null;
    box.hidden = true;
    // the crew selection sticks (2026-10-19): a click on one of your crew toggles it, a drag box picks exactly the crew in it,
    // and clicking anything else (an enemy, a townsperson, a building, the ground) leaves it alone;
    // only Esc, clicking them off here or on their name on the bar unselects (2026-10-20: only Esc)
    let picked = [];
    if (Math.abs(e.clientX - x) < 6 && Math.abs(e.clientY - y) < 6) {
      // a left-click on an enemy makes it the Tab target (MMO-style) and shows its card
      // vehicles are bigger than people: a wider reach so a click on a loaded one of yours selects it (2026-11-07)
      const mate = unitAt(e.clientX, e.clientY, myCrew().filter(u => !u.aboard && !u.ship)) || shipAt(e.clientX, e.clientY) || unitAt(e.clientX, e.clientY, Object.values(game.state.entities).filter(v => game.omnibus?.isVehicle(v) && v.omnibusOwner === hero()?.owner && !v.dead && !v.stored && v.place === commandPlace()), 45)   // any of your vehicles, loaded or empty (2026-11-10); crew inside a vehicle: the click is on the vehicle || (game.state.deployment?.restrictionsEnabled&&hero()?.place===commandPlace()&&unitAt(e.clientX,e.clientY,[hero()]));
      const foe = !mate && unitAt(e.clientX, e.clientY, enemies().filter(f => !f.downed));
      if (foe) {tabbed = foe.id;looked=null;}
      const civ = !mate && !foe && unitAt(e.clientX, e.clientY, townsfolk(), CIV_PX);
      // any rickshaw or omnibus in sight (yours empty or driven, or someone else's) shows in the target frame (2026-11-07)
      const ride = !mate && !foe && !civ && unitAt(e.clientX, e.clientY, Object.values(game.state.entities).filter(v => game.omnibus?.isVehicle(v) && !v.dead && v.place === commandPlace() && seen(v)), 45);
      // any of your horses or empty vehicles (2026-11-10): a click selects it (ring and card; it takes no crew orders)
      const horse = !mate && !foe && !civ && !ride && unitAt(e.clientX, e.clientY, Object.values(game.state.entities).filter(v => v.type === 'horse' && v.horseOwner === hero()?.owner && !v.dead && !v.stored && v.place === commandPlace()), 40);
      // a horse one of your crew rides: the click picks her rider, who takes the orders
      const horseman = horse && horse.rider && horse.rider !== heroId ? game.state.entities[horse.rider] : null;
      const own = horseman || (ride && ride.omnibusOwner === hero()?.owner ? ride : horse || null);
      looked = civ ? civ.id : mate ? mate.id : ride ? ride.id : horseman ? horseman.id : horse ? horse.id : null;
      // a lone selected vehicle stays in the target frame while it is selected (2026-11-08: selection sticks until Esc)
      if (!looked && selected.length === 1 && (game.omnibus?.isVehicle(game.state.entities[selected[0]]) || game.state.entities[selected[0]]?.type === 'horse')) looked = selected[0];
      // double-click a crew member or vehicle: the camera follows it until you pan, click the map or press Home
      const clicked = mate || ride || horse, now = performance.now();
      const dbl = !!clicked && lastClick.id === clicked.id && now - lastClick.t < 400;
      // 7c (2026-11-12), war troops only: a double-click selects every troop of that type in a wide area; again centres the camera on it
      const typeDbl = dbl && !!mate?.warTroop && !game.omnibus?.isVehicle(mate);
      if (dbl && !typeDbl) { const id = clicked.id; view.watch?.(() => { const u = game.state.entities[id]; return u && !u.dead && !u.jailed ? { id, x: u.x, z: u.z, place: u.place } : null; }); }
      lastClick = { id: clicked?.id ?? null, t: now };
      if (mate) picked = [mate.id];
      if (own) { picked = [own.id]; setSelected([own.id]); }
      // nothing there but a building: look at the building
      const b = mate || foe || civ || ride || !outdoors() ? null : view.buildingAt(e.clientX, e.clientY);
      building = b !== null && explored(b) ? b : null;
      // a click on your ship picks that ship alone; with only ships selected it adds or drops it (2026-11-23: the crew stayed in the selection)
      if (mate?.ship) { const ships = selected.length && selected.every(id => game.state.entities[id]?.ship); setSelected(!ships ? [mate.id] : selected.includes(mate.id) ? (selected.length > 1 ? selected.filter(id => id !== mate.id) : selected) : [...selected, mate.id]); }
      else if (mate && game.omnibus?.isVehicle(mate)) setSelected([mate.id]);   // a vehicle: always selected by a click, never toggled off (2026-11-10)
      else if (typeDbl) selectType(mate);
      else if (mate) {
        if(game.state.deployment?.restrictionsEnabled)selectUnit(mate.id, true);   // a click picks just that one (2026-11-10: it took his whole group); the group header in the crew panel picks the group
        else setSelected(selected.includes(mate.id) ? selected.filter(id => id !== mate.id) : [...selected, mate.id]);
      }
      if (foe) picked = [foe.id];
    } else {
      const [x0, x1] = [Math.min(x, e.clientX), Math.max(x, e.clientX)], [y0, y1] = [Math.min(y, e.clientY), Math.max(y, e.clientY)];
      const h0 = hero(), heroIn = h0 && h0.place === commandPlace() && !h0.dead && !h0.jailed && !h0.aboard ? [h0] : [];   // the hero is in every drag box he stands in, mounted or not (2026-11-20)
      // a ship is in the box when any of its hull is (2026-11-23: only a box over its middle picked it)
      const hull = u => { const h = u.heading ?? 0, L = 7; return [1, 4.5, 8].flatMap(up => [-1, -0.5, 0, 0.5, 1].map(k => view.unitToScreen(u.x + Math.sin(h) * L * k, u.z + Math.cos(h) * L * k, up))); };   // 2026-12-03 ("sometimes i have to do it 2-3 times"): the whole drawn ship counts, hull ends and masts, not only 4.4 either side of its middle at the waterline
      const boxed = [...heroIn, ...myCrew(), ...myVehicles()].filter(u => (u.ship ? hull(u) : [view.unitToScreen(u.x, u.z)]).some(s => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1));
      picked = boxed.filter(u => !u.dead).map(u => u.id);
      building = null;
      if (picked.length) { setSelected(picked); looked = null; }   // 2026-11-25: a drag box never opens a unit's card, even round one unit (only a left-click does)   // a drag picks exactly the crew in the box (2026-10-20); an empty box keeps the selection; a group goes to crew select only, not the target box (2026-11-07)
    }
    // a left-click (or drag) anywhere but the hero's locked target drops it and cancels his auto
    // attack (2026-10-18); clicking the target itself keeps it
    const locked = hero()?.attackTarget;
    if (locked && !(picked.length === 1 && picked[0] === locked)) {
      send({ id: heroId, type: 'stopattack', units: mine() });
    }
  });

  return {
    cancelPointer() { drag = null; box.hidden = true; },
    // Tab changes the selected target only; explicit attack input is separate.
    tab() {
      const place = commandPlace(), focus = mine().map(id => game.state.entities[id]).find(e => e?.place === place) || (place === hero()?.place ? hero() : view.audioFocus(game.state, heroId));
      tabbed = tabTarget(game.state, heroId, tabbed, seen, place, focus) || null;
      looked=null;
    },
    // a given unit becomes the hero's target and he attacks it (a click on the lantern channel bar)
    target(id) {
      attackTarget(id);
    },
    attackTarget,
    // T: outdoor crew (selected or not) attack the marked unit (left-click, its card showing),
    // else the hero's current target; a downed one they finish off (2026-10-19)
    crewAttack() {
      const h=hero(),id=[looked,tabbed,h?.attackTarget,h?.swing?.target].find(id=>{const t=game.state.entities[id];return t&&!t.dead&&t.owner!==h?.owner;});
      if(id)attackTarget(id);
    },
    // Shared attacks take purple priority; separate crew assignments stay blue.
    markers() { pruneTargets(); return targetMarkers(game.state, heroId, tabbed, seen, commandPlace()); },
    tabbed() { pruneTargets(); return tabbed; },   // for the target frame (src/unit_frames.js)
    looked() { pruneTargets(); return looked; },
    look(id) { looked = id || null; },
    // the camera follows this unit until you pan, click the map or press Home (a double-click on its crew panel card, 2026-11-10)
    watch(id) { view.watch?.(() => { const u = game.state.entities[id]; return u && !u.dead && !u.jailed ? { id, x: u.x, z: u.z, place: u.place } : null; }); },   // show this unit in the target frame (a vehicle picked in the crew menu, 2026-11-08)
    inspect(id) { looked=game.state.entities[id]?id:null; },
    // Q for the omnibus (also the Mount controls button): step out, or get in a parked one right beside the hero
    mountKey() { if (!hero()) return false; send({ id: heroId, type: 'mount' }); return true; },
    mountUpKey() { if (!hero()) return false; send({ id: heroId, type: 'mount', group: true, units: mine() }); return true; },
    omnibusKey() { const h = hero(); if (!h) return false; const sel = mine().filter(id => game.omnibus?.isVehicle(game.state.entities[id]));
      // your ships work as the omnibus (2026-11-23): Q lets everyone off the selected ships
      { const ships = mine().filter(id => game.state.entities[id]?.ship && game.ships?.riders(game.state.entities[id]).length), own = [];   // 2026-11-24: only the selected ships, never the hero's own unasked
        const ids = ships.length ? ships : own; if (ids.length) { send({ id: heroId, type: 'ship', action: 'unload', ships: ids }); if (!sel.length) return true; } }   // ships and vehicles selected together: Q empties both (2026-11-24)
      if ((h.aboard && !h.inShip) || sel.length) { send({ id: heroId, type: 'omnibus', action: 'deploy', vehicles: sel }); return true; }
      if (h.inShip) return false;
      // on horseback Q is the ability key (2026-11-15: Q took the hero and selected riders off their horses when he
      // meant to dash); H gets the hero off, Shift+H or a right-click on the mount card the crew
      if (h.mounted) return false;
      if (h.place === 'world' && game.omnibus?.near(h, 4).some(b => !b.driver && game.omnibus.riders(b).length < game.omnibus.seatsOf(b))) { send({ id: heroId, type: 'omnibus', action: 'board', units: mine() }); return true; } return false; },
    omnibusAt(px, py) { const b = omnibusAt(px, py); return b ? { id: b.id, x: b.x, z: b.z, full: busRiders(b) } : null; },
    hovered(px, py) {
      const h = hero();
      if (!h || drag) return null;
      return unitAt(px, py, Object.values(game.state.entities)
        .filter(e => !e.dead && e.place === commandPlace() && seen(e)))?.id || null;
    },
    drawMarkers(root) {
      pruneTargets();
      const list = targetMarkers(game.state, heroId, tabbed, seen, commandPlace());
      while (root.children.length < list.length) root.appendChild(document.createElement('i'));
      [...root.children].forEach((el, k) => {
        const m = list[k], t = m && game.state.entities[m.id];
        el.hidden = !t;
        if (!t) return;
        const [, head] = feetAndHead(view, t);
        el.className = m.kind;
        el.style.transform = `translate(${head.x}px, ${head.y}px)`;
      });
    },
    selectAll() {
      // only crew where the hero is (2026-11-10): out on the island the island crew, in the capital the capital crew
      const island=commandPlace()==='world',here=e=>(e?.place==='world')===island;
      // 7c (2026-11-12): C is the hero group only, never the war troops (they have their own button, selectTroops)
      if(!game.state.deployment?.restrictionsEnabled){setSelected([...heroOut(),...Object.keys(game.state.entities).filter(id=>groupable(id)&&!game.state.entities[id].warTroop&&here(game.state.entities[id]))]);return;}
      setSelected([...heroOut(),...Object.values(game.state.entities).filter(e=>groupable(e.id)&&!e.warTroop&&here(e)&&!e.downed&&!e.jailed&&!e.deployment?.transfer&&['hero','rally'].includes(commandGroup(e))).map(e=>e.id)]);
    },
    // 7c: every war troop where the hero is, the hero group left out
    // a double-click on a troop's card (selection pane, target frame) does what one on the troop does (2026-11-12)
    selectTypeOf(id) { const u = game.state.entities[id]; if (u?.warTroop && u.owner === hero()?.owner && !u.dead) { selectType(u); return true; } return false; },
    selectTroops() { const island=commandPlace()==='world'; setSelected([...heroOut(),...Object.values(game.state.entities).filter(e=>groupable(e.id)&&e.warTroop&&!e.downed&&(e.place==='world')===island).map(e=>e.id)]); },
    selectUnit,
    assignGroup(number) {
      if (![1, 2, 3, 4].includes(number)) return;
      pruneGroups();
      const ids = selected.filter(groupable), old = groups.get(number) || [];
      if (!ids.length) return;
      if (ids.length === old.length && ids.every(id => old.includes(id))) { groups.delete(number); return; }
      // Membership is exclusive: assigning another number transfers these crew.
      for (const [key, members] of groups) groups.set(key, members.filter(id => !ids.includes(id)));
      groups.set(number, ids);
      pruneGroups();
    },
    selectGroup(number) {
      pruneGroups();
      const ids = groups.get(number);
      if (ids?.length) { setSelected(ids, true); building = null; }
    },
    groupOf(id) { pruneGroups(); return [...groups].find(([, ids]) => ids.includes(id))?.[0] || null; },
    onPick(f) { picks.push(f); },
    clear() {
      const units=selected.filter(id=>game.state.deployment?.clans[hero()?.owner]?.sectors[game.state.entities[id]?.deployment?.group]);
      if(units.length)send({id:heroId,type:'deployment',action:'return',units,selectionChange:true});
      setSelected([]); looked = null; tabbed=null; building = null; attackMove = false; targetPick = null; document.body.style.cursor = '';
    },
    returnToDutyAndSelectHero(ids = mine()) {
      const S = game.state.entities, owner = hero()?.owner, sectors = game.state.deployment?.clans[owner]?.sectors || {};
      const units = [...new Set(ids)].filter(id => {
        const e = S[id];
        return e?.owner === owner && sectors[e.deployment?.group] && !e.deployment.transfer && !e.dead && !e.downed && !e.jailed;
      });
      if (units.length) send({ id: heroId, type: 'deployment', action: 'return', units });
      const heroCrew = Object.values(S).filter(e => e.owner === owner && groupable(e.id) && e.deployment?.group === 'hero'
        && !e.deployment.transfer && !e.downed && !e.jailed).map(e => e.id);
      setSelected(heroCrew, true, units);
      looked = null; building = null; attackMove = false; targetPick = null; document.body.style.cursor = '';
    },
    cancelAction() { send({ id: heroId, type: 'cancel', units: mine() }); },
    armAttackMove() { if (mine().length) { attackMove = true; document.body.style.cursor = CURSOR.attackMove; } },
    // an ability that needs a target: the next left-click on the ground calls fn({ x, z }); right-click or Escape cancels
    armTarget(fn, id = true) { attackMove = false; targetPick = { fn, id }; document.body.style.cursor = CURSOR.attack; },
    targetArmed() { return targetPick?.id || null; },
    onShiftRight(fn) { shiftRight = fn; },
    cancelTarget() { if (!targetPick) return false; targetPick = null; document.body.style.cursor = ''; return true; },
    // Z: selected crew stop and go passive until their next order (sim 'order' kind 'stop')
    stopSelected() { if (mine().length) order({ units: mine(), kind: 'stop' }); this.endAttackMode(); },
    // Esc or Z: the hero leaves frontier attack mode (2026-11-15)
    endAttackMode() { if (!hero()?.attackMode) return false; send({ id: heroId, type: 'attackmode', on: false }); return true; },
    followMe() { const units = mine().filter(id => ['street', hero()?.place].includes(game.state.entities[id]?.place)); if (units.length) order({ units, kind: 'follow' }); },
    // hurt selected crew walk to the clinic to heal (for ryo)
    healSelected() { if (mine().length) order({ units: mine(), kind: 'heal' }); },
    select(ids, options = {}) { setSelected(ids, !!options.returnPrevious); building = null; },
    selected: () => selected,
    building: () => building,
    // drop units that are gone (killed, or carried to the clinic) from the selection; downed
    // ones stay so the selection panel can show them (the rules ignore orders to them), and so do
    // jailed crew picked on the action bar (prisoner ids, only shown, never sent orders)
    update() { pruneGroups(); if (!outdoors()) building = null; const alive = selected.filter(id => game.state.entities[id] ? !game.state.entities[id].dead : !!prisonerOf(game.state, id)); if (alive.length !== selected.length) setSelected(alive); },
  };
}
