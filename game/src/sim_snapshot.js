// Presentation protocol, not a save game. Never copies paths, AI planners or RNG.
import { groundItemsFor } from './sim/ground_items.js';
import { ringRadius } from './sim/frontier/town_grid.js';
export const EVENT_KEYS = ['hits','dodges','casts','heatGains','ryoGains','ryoLosses','policeNews','news'];
const ROOTS = ['tick','night','dawn','dusk','clock','businesses','interiorDoors','clans','season','deployment',
  'contracts','attacks','banditCamps','lightsOut','hqCamping','hqRaids','shakedowns','raidWindow',
  'formations','smokes','projectiles','campfires','catchCasts'];   // campfires: made camps (sim/campfire.js, render/campfire_fx.js)
const MARKER_FIELDS = ['id','type','model','owner','x','z','place','hp','maxHp','dead','downed','jailed',
  'hidden','cop','wild','guard','name','dir','attackTarget','swing','execute','angry','aboard','garrison','omnibusOwner','mounted','horseOwner','rider','guide','surveyor','anim','cannon','gat','robbing','demolish','wildlife','species','coat','sitting','campfire','campRest','campCast','findCast','catchCast','folk','sitAt','crowFriend','tiny','peddlerShop','shopkeeper','merchantOf','bridgeWait'];   // folk: wandering folk (no ring, no bar, minimap dot)
const pick = (value, keys) => Object.fromEntries(keys.filter(k => value[k] !== undefined).map(k => [k,value[k]]));

// Recursive replacement retains object identities captured by read-only sim helpers.
export function reconcile(target, source) {
  for (const key of Object.keys(target)) if (!(key in source)) delete target[key];
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && !ArrayBuffer.isView(value)) {
      if (!target[key] || typeof target[key] !== 'object' || Array.isArray(target[key])) target[key] = {};
      reconcile(target[key], value);
    } else target[key] = value;
  }
  return target;
}

// What one clan may know of the frontier (plan F4.2): full records for its own towns, only
// { id, name, owner, region, site } for towns on discovered ground, roads with their state, its own
// shipments, its own receipts. Never the 500-entry ledger, totals or rival stock.
export const FRONTIER_EVERY = 5;
// Walk up to a rival town and you see everything (2026-11-10): its stores and people while one of
// your living units out on the frontier is within its build ring plus war.scoutRange of the hall.
function scoutedBy(game, clan) {
  return st => {
    const data = game.frontier?.data, range = data?.war?.scoutRange ?? 250;
    const mine = Object.values(st.entities || {}).filter(e => e.owner === clan && e.place === 'world' && !e.dead && !e.downed);
    if (!mine.length || !data) return null;
    return s => { const r = ringRadius(s, data) + range; return mine.some(e => Math.hypot(e.x - s.x, e.z - s.z) <= r); };
  };
}
// a camp worker as the screen needs it: no navigation paths (they belong to saves), plus where it is now
function campWorker(w, camp, workerPosition) {
  const { trip, ...record } = w;
  const summary = trip && Object.fromEntries(Object.entries(trip).filter(([k]) => !['outPath', 'backPath'].includes(k)));
  return { ...record, ...(trip ? { trip: summary } : {}), ...(workerPosition ? { location: workerPosition(w) || w.departure || [camp.x, camp.z] } : {}) };
}
import { maskGrid } from './sim/sightings.js';
export function frontierFor(f, clan, discovery, recent, spotIndex, workerPosition, scouted = null, structures = null, sightings = null) {
  const settlements = {};
  for (const [id, s] of Object.entries(f.settlements || {})) {
    if (s.owner === clan) settlements[id] = {...s,workers:(s.workers || []).map(w=>{
      const {trip,...record}=w;
      // Navigation paths belong to saves/simulation, never the 4 Hz presentation protocol.
      const summary=trip && Object.fromEntries(Object.entries(trip).filter(([k])=>!['outPath','backPath'].includes(k)));
      return {...record,...(trip?{trip:summary}:{}),...(workerPosition?{location:workerPosition(w) || w.departure || [s.x,s.z]}:{})};
    })};
    else if (s.capital || discovery?.siteDiscovered?.(clan, s.site) || Number.isFinite(s.x) && discovery?.isDiscovered?.(clan, s.x, s.z)) {
      settlements[id] = { id: s.id, name: s.name, owner: s.owner, region: s.region, site: s.site };
      // F6 war: a rival town on discovered ground is drawn in the world and can be attacked, so it carries what
      // drawing and the banner rules need (position, tier, grid, buildings), never stock, workers or orders
      // 2026-11-18 remembered sight (sim/sightings.js): only the blocks your units have seen, buildings as last seen
      const mask = sightings?.seenMask?.(clan, id), seenCell = c => { if (!sightings) return true; if (!mask || !Number.isInteger(c)) return false; const n = s.grid?.n || 1, B = sightings.BLOCK, nb = Math.ceil(n / B); return mask[Math.floor(Math.floor(c / n) / B) * nb + Math.floor((c % n) / B)] === '1'; };
      const blds = sightings ? Object.values(sightings.remembered(clan, id)) : (s.buildings || []);
      // a rival castle (Z4, castle.js) is a capital with a place on the island: drawn once its ground is discovered
      if ((!s.capital || s.castle && discovery?.isDiscovered?.(clan, s.x, s.z)) && Number.isFinite(s.x)) Object.assign(settlements[id], { x: s.x, z: s.z, tier: s.tier || 1, grid: sightings ? maskGrid(s.grid, mask, sightings.BLOCK, s.castle ? 'mkwg' : 'mk') : s.grid,
        buildings: blds.map(({ id, type, cell, cells, stage, rot }) => ({ id, type, cell, cells, stage, rot })), ...(s.castle ? { castle: s.castle } : {}), ...(s.breaches ? { breaches: s.breaches } : {}),
        projects: (s.projects || []).filter(p => seenCell(p.cell ?? p.cells?.[0])).map(({ id, type, cell, cells, phase, paid, progress, need }) => ({ id, type, cell, cells, phase, paid, progress, need })),
        zones: Object.fromEntries(Object.entries(s.zones || {}).map(([k, z]) => [k, { abandoned: !!z.abandoned }])), tierUpgrade: s.tierUpgrade || null, ...(s.captured ? { captured: s.captured } : {}) });
      // walked up to it (2026-11-10): one of your units near the town sees everything there, stores and people included
      if (!s.capital && Number.isFinite(s.x) && scouted?.(s)) Object.assign(settlements[id], { scouted: true, stock: { ...s.stock }, pop: s.pop, housing: s.housing, workerCount: (s.workers || []).length + (s.workerTraining || []).length });
    }
  }
  const spots = Object.fromEntries(Object.entries(f.spots || {}).filter(([id]) => {
    const p = spotIndex?.get(id);
    return p && discovery?.isDiscovered?.(clan, p.x, p.z);
  }));
  // F6 war: declared wars are public; a camp's chest and stores only to its own side
  // history = wars that ended in the last minute (render/hall_channel_fx.js: a sacked hall's fires die down)
  // 8c: a surrender is public to its two sides, but the suggested ransom only to the side that surrendered and the fair
  // range only to the other; what each side has spotted of the other (spotted) stays in the sim
  const termsFor = w => {
    if (!w.terms && !w.spotted) return w;
    const { spotted, ...rest } = w, side = w.attacker === clan ? 'attacker' : w.defender === clan ? 'defender' : null;
    if (!w.terms) return rest;
    const { suggest, fair, ...t } = w.terms;
    return { ...rest, terms: { ...t, ...(side === t.by ? { suggest } : side ? { fair } : {}) } };
  };
  // 8b-2: the defender's war chest only to the defender
  const wars = f.wars && { cooldown: f.wars.cooldown || {}, list: Object.fromEntries(Object.entries(f.wars.list || {}).map(([id, w]) => [id, termsFor(w)]).map(([id, w0]) => [id, w0.defender === clan || !w0.defense ? w0 : (({ defense, ...rest }) => rest)(w0)]).map(([id, w]) => [id,
    w.attacker === clan ? (w.camp ? { ...w, camp: { ...w.camp, workers: (w.camp.workers || []).map(k => campWorker(k, w.camp, workerPosition)) } } : w) : { ...w, camp: w.camp && { x: w.camp.x, z: w.camp.z, buildings: (sightings ? Object.values(sightings.campRemembered(clan, w.id)) : w.camp.buildings || []).map(({ queue, ...b }) => b) } }])),
    history: (f.wars.history || []).slice(-4).map(({ id, town, attacker, defender, result, ended }) => ({ id, town, attacker, defender, result, ended })) };
  return { version: f.version, econTick: f.econTick, settlements, spots, ...(wars ? { wars } : {}), ...(structures?.length ? { structures } : {}),   // structures: damaged or burning ones of this clan's wars (checkpoint 6)
    roads: f.roads || {}, townOrder: f.townOrder?.[clan] || [],
    bridges: f.bridges || {},   // P7 swing bridges (2026-12-02): every bridge's turn, open, want and hold are public (the deck is in plain sight); the card and render/swing_bridge_fx.js read them
    shipments: Object.fromEntries(Object.entries(f.shipments || {}).filter(([, h]) => h.owner === clan)),
    // rail shipments (S1-S4): this clan's orders
    shipping: { orders: Object.fromEntries(Object.entries(f.shipping?.orders || {}).filter(([, o]) => o.owner === clan)),
      // 8e-3: this clan's cargo waiting in station yards (where a ryo order is: "waiting at Ohama station")
      yards: Object.fromEntries(Object.entries(f.shipping?.yards || {}).map(([at, y]) => [at, (y || []).filter(c => f.shipping?.orders?.[c.order]?.owner === clan)]).filter(([, y]) => y.length)) },
    receipts: recent || (f.receipts || []).filter(r => r.clan === clan),
    siteClaims: f.siteClaims || {},   // E1: claimed sites are shut in everyone's Choose site menu
    // train plan: this clan's railway links (track drawn up to `built`)
    // 8e-6: a defender also sees the enemy camp spur of a war on its town (its supply line to cut), and its train
    // Train robbery (2026-11-21): a rival's finished line is seen once any stretch of it lies on discovered ground, with
    // its trains (their cargo stays hidden: no freight) and the dropped stolen chests on discovered ground (no loot list)
    rail: (() => { const onGround = l => l.done && (l.points || []).some((p, i, a) => (i % 6 === 0 || i === a.length - 1) && discovery?.isDiscovered?.(clan, p[0], p[1]));
      const seen = l => l.owner === clan || (l.camp && f.wars?.list?.[l.camp]?.defender === clan) || onGround(l), links = Object.fromEntries(Object.entries(f.rail?.links || {}).filter(([, l]) => seen(l)));
      const trains = Object.fromEntries(Object.entries(f.rail?.trains || {}).filter(([, t]) => t.owner === clan || links[t.link]).map(([id, t]) => [id, t.owner === clan ? t : { ...t, freight: [] }]));
      const chests = Object.fromEntries(Object.entries(f.rail?.chests || {}).filter(([, c]) => c.by === clan || discovery?.isDiscovered?.(clan, c.x, c.z)).map(([id, c]) => [id, c.by === clan ? c : { id: c.id, x: c.x, z: c.z, at: c.at, from: c.from }]));
      return { links, trains, chests, tick: f.econTick }; })() };
}

export function createSnapshotEncoder(game, clan = 'player') {
  let previous = new Map(), previousGrid = null, sequence = 0, frontierView = null, frontierAt = -Infinity, recentReceipts = [], lastSeq = 0;
  // Receipts live one sim tick but the screen sees 4 Hz: keep this clan's last few so a rejection can be shown (called each tick).
  function observe() {
    for (const r of game.state.frontier?.receipts || []) if (r.clan === clan && r.seq > lastSeq) { lastSeq = r.seq; recentReceipts.push(r); }
    if (recentReceipts.length > 8) recentReceipts.splice(0, recentReceipts.length - 8);
  }
  function encode({map = false, selected = [], events = {}} = {}) {
    const st = game.state, detail = new Set(selected), roots = pick(st, ROOTS);
    // Island discovery (frontier W2.3): only this clan's fog, scouted sites and last-seen markers, never another clan's.
    if (st.world) roots.world = { discovered: {[clan]: st.world.discovered?.[clan] ?? null}, scouted: {[clan]: st.world.scouted?.[clan] || []}, lastSeen: {[clan]: st.world.lastSeen?.[clan] || {}}, pins: {[clan]: st.world.pins?.[clan] || []}, hidden: {[clan]: st.world.hidden?.[clan] || {}}, camps:game.worldCamps?.viewFor(clan) || {},
      guarded: Object.fromEntries(Object.entries(st.world.guarded || {}).map(([id, r]) => [id, { cleared: !!r.cleared, clearedAt: r.clearedAt, clears: r.clears || 0, claimed: r.claimed?.[clan] ? { [clan]: r.claimed[clan] } : {} }])),   // guarded places for the place card (P4)
      finds: { places: Object.fromEntries(Object.entries(st.world.finds?.places || {}).map(([id, r]) => [id, { claimed: r.claimed?.[clan] != null ? { [clan]: r.claimed[clan] } : {}, search: r.search?.[clan] ? { [clan]: r.search[clan] } : {} }])), dispatch: { [clan]: st.world.finds?.dispatch?.[clan] || [] } },   // the caches this clan has searched (P5, sim/finds.js)
      folk: { scenes: Object.fromEntries(Object.values(st.world.folk?.scenes || {}).filter(sc => sc.props?.length).map(sc => [sc.id, { id: sc.id, props: sc.props }])) } };   // wandering folk's logs and fires (render/folk_fx.js)
    // Frontier towns (F2.4b readout; F4.2 filters per owner): everything but the 500-entry display ledger.
    // F4.2: per clan and at 4 Hz (every 5th tick, the encoder keeps the last view between).
    { const g = groundItemsFor(st, clan, game.discovery); if (g) roots.groundItems = { items: g }; }   // dropped bag items (sim/ground_items.js)
    if (st.influence) roots.influence = st.influence;   // C4: every clan's Influence totals are public (Standings; 2026-11-20)
    if (st.lieutenants) roots.lieutenants = { [clan]: st.lieutenants[clan] || null };   // C3: own standing orders and log only
    if (st.frontier) {
      if (!frontierView || st.tick - frontierAt >= FRONTIER_EVERY || st.tick < frontierAt) { const workers=game.frontier?.modules?.find(m => m.name === 'workers')?.workers; frontierView = structuredClone(frontierFor(st.frontier, clan, game.discovery, recentReceipts, workers?.index,workers?.position, scoutedBy(game, clan)(st), game.frontier?.structures?.viewFor(clan), game.sightings)); frontierAt = st.tick; }
      roots.frontier = frontierView;
      // dev builds only (Show everything on the World map, 2026-11-23): where every clan's castle stands, past the fog
      if (game.frontier?.data?.dev) roots.devCastles = Object.values(st.frontier.settlements || {}).filter(s => s.castle && Number.isFinite(s.x)).map(s => ({ id: s.id, owner: s.owner, x: s.x, z: s.z, castle: true, capital: true }));
      // Sleeping workers move every tick but the frontier view is 4 Hz: send just their positions each tick so
      // they glide on screen instead of stepping 4 times a second (2026-11-05 "morse code" workers).
      if (!map) {
        const workers = game.frontier?.modules?.find(m => m.name === 'workers')?.workers, at = {};
        if (workers?.position) for (const s of Object.values(st.frontier.settlements || {})) if (s.owner === clan) for (const w of s.workers || [])
          { const e = st.entities[w.entity], p = e ? [e.x, e.z] : workers.position(w); if (p) at[w.id] = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]; }   // every worker, live or asleep, so the camera can follow any of them per tick
        for (const w of Object.values(st.frontier.wars?.list || {})) if (w.attacker === clan) for (const k of w.camp?.workers || [])
          { const e = st.entities[k.entity], p = e ? [e.x, e.z] : workers?.position?.(k) || k.departure; if (p) at[k.id] = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]; }
        roots.workerAt = at;
      }
    }
    if (map) {
      // No world VFX, rival orders or rival deployment records on the map.
      delete roots.formations; delete roots.smokes; delete roots.projectiles;
      roots.deployment = {...st.deployment, clans: {[clan]:st.deployment.clans[clan]}};
      roots.clans = Object.fromEntries(Object.entries(st.clans).map(([id,c])=>[id,id===clan?c:
        pick(c,['id','name','color','kind','faction','bot','renown','raidPoints'])]));
      if(st.contracts) roots.contracts = {board:st.contracts.board,active:{[clan]:st.contracts.active[clan]},
        readyAt:{[clan]:st.contracts.readyAt?.[clan]}};
    }
    // war 8d: a rival general's strategy stays hidden; a client only ever sees its own clan's
    if (Object.entries(roots.clans || {}).some(([id, c]) => id !== clan && c?.warStrategy)) roots.clans = Object.fromEntries(Object.entries(roots.clans).map(([id, c]) => { if (id === clan || !c?.warStrategy) return [id, c]; const { warStrategy, ...rest } = c; return [id, rest]; }));
    const records = new Map(Object.entries(roots).map(([k,v])=>['s:'+k,v]));
    for (const e of Object.values(st.entities)) {
      if (!map || e.owner === clan || e.workerOwner === clan || e.omnibusOwner === clan || e.horseOwner === clan || detail.has(e.id) && game.vision.canSee(clan,e)) records.set('e:'+e.id,e);
      else if (game.vision.canSee(clan,e)) records.set('e:'+e.id,pick(e,MARKER_FIELDS));
      // Contracts need rival hero identity, never their unobserved position.
      else if(e.type==='hero') records.set('e:'+e.id,pick(e,['id','type','model','owner','hidden','dead','downed','jailed']));
    }
    const set = [], remove = [], next = new Map();let recordChars=0;
    for(const [key,value] of records){
      const signature=JSON.stringify(value); next.set(key,signature);
      if(previous.get(key)!==signature){set.push([key,value]);recordChars+=signature?.length||0;}
    }
    for(const key of previous.keys())if(!next.has(key))remove.push(key);
    previous=next;
    const g=game.vision.grid(clan), changes=[];
    const initialGrid=!previousGrid;
    previousGrid ||= new Uint8Array(g.visible.length);
    for(let i=0;i<g.visible.length;i++){
      const packed=g.visible[i]|g.explored[i]<<1;
      if(initialGrid||previousGrid[i]!==packed)changes.push(i,packed);
      previousGrid[i]=packed;
    }
    const gridFull=changes.length*4>previousGrid.length;
    const grid=gridFull?previousGrid.slice():Uint32Array.from(changes);
    // full: the first packet of an encoder carries everything (a new match or a loaded save)
    return {sequence:++sequence,tick:st.tick,map,set,remove,grid,gridFull,events,recordChars,full:initialGrid};
  }
  return {encode,observe};
}

export function applySnapshot(game, packet) {
  // A full packet replaces the replica's units, so ones missing from a loaded save disappear.
  if(packet.full){const keep=new Set(packet.set.map(([k])=>k));for(const id of Object.keys(game.state.entities))if(!keep.has('e:'+id))delete game.state.entities[id];}
  for(const key of packet.remove){const [kind,id]=key.split(':');delete (kind==='e'?game.state.entities:game.state)[id];}
  for(const [key,value] of packet.set){
    const kind=key.slice(0,2),id=key.slice(2),root=kind==='e:'?game.state.entities:game.state;
    if(value&&typeof value==='object'&&!Array.isArray(value))root[id]=reconcile(root[id]||{},value);
    else root[id]=value;
  }
  for(const key of EVENT_KEYS)game.state[key]=packet.events[key]||[];
  const grid=game.vision.grid('player');
  if(packet.gridFull){
    for(let i=0;i<packet.grid.length;i++){grid.visible[i]=packet.grid[i]&1;grid.explored[i]=packet.grid[i]>>1;}
  }else for(let i=0;i<packet.grid.length;i+=2){const n=packet.grid[i],v=packet.grid[i+1];grid.visible[n]=v&1;grid.explored[n]=v>>1;}
  game.territory.refresh();
}
