// Finds (world variety P5, 2026-11-29; plan in project files war_build/world_variety/plan.md part C). A small set of
// unique caches out on the island: the hidden places of data/hidden_places.json that carry a `find` block. They are
// found like any hidden place (rumour, minimap flash, pin: sim/hidden_places.js); this file is the taking.
//   search  right-click the cache ({ type: 'find', action: 'search', place }): if your hero or one of his crew stands
//           within `reach` the search starts at once, else the hero walks over (e.findGo; WASD or another order ends
//           the walk). The search takes `searchSeconds`; it breaks off when nobody of yours is left within reach or
//           one of the searchers is hit, so a token guard (a bear, two bandits) has to be dealt with or dodged.
//   reward  once per clan, player clans only (rival bots never search). `find.reward`:
//             ryo      into the Clan treasury
//             item     a gear item into the bag (sim/item_services.js grant)
//             stock    { resource: amount } into the nearest town of yours (storage caps apply); with no town it is
//                      sold on the spot for noTownRyo
//             reveal   'rivals': every rival town, castle and war camp in the cache's campaign zone goes on your map,
//                      now and whenever one is founded later (the dispatches keep telling)
//                      'places': every hidden place in that zone you have not found is pinned, and at least minPins
//                      (the nearest ones beyond the zone make up the number)
//                      'nearest': the nearest one you have not found is pinned (a map scrap); none left = noPinRyo
//             loot     'fine': one Fine shop item, the same one for a clan at a spot every time
//             bandages field bandages for the hero (past the shop's carry limit)
// Plain chests (kind chest, 2026-11-29): the same taking with small rewards on the leftover ruin and cache spots of the
// world data. They flash on the minimap and get a pin, but nobody tells rumours of them (noRumour) and the survey
// chest and map scraps never point at one. `find.piece` names the painted piece (three cycle).
// Token guards: a `guard` block with token: true (no relic, no place card), put on the map by sim/guarded_places.js.
// Ambush (2026-11-30, the fallen mine's white boar and the hoard's archers): with guard.ambush nobody is in sight;
// the search bar starts, a moment later (ambushSeconds) the guards are sprung and the search breaks off, and no new
// search starts while one of them still stands. They are back, hidden again, respawnDays after they fall.
// Plain data in state.world.finds, so save/load and the worker carry it:
// The searcher nearest the cache carries e.findCast = { place, start, until } while the search runs.
//   state.world.finds = { places: { id: { claimed: { clan: tick }, search: { clan: { at } } } }, dispatch: { clan: [zoneId] } }
// Casts: findSearch (bar starts), findStop (broken off), findClaimed. Numbers: hidden_places.json `finds`.
import { canInteract } from './interactions.js';
import { SHOP_ITEM_IDS } from './gear_catalog.js';
const HZ = 20;

export function createFinds({ state, data, hidden = null, moveTo = null, grant = () => false, itemName = id => id, say = () => {},
  revealAt = () => false, zoneAt = () => null, zoneName = id => id, settlements = () => ({}), wars = () => [], addStock = null, guarded = null }) {
  const defs = (data?.places || []).filter(p => p.find && Number.isFinite(p.x) && Number.isFinite(p.z));
  if (!defs.length) return { tick() {}, command: () => false, goStep: () => false, viewFor: () => null, viewAll: () => ({}), enabled: false, places: [] };
  const R = { reach: 4, searchSeconds: 3, ambushSeconds: 0.6, noTownRyo: 200, noPinRyo: 150, minPins: 3, dispatchEveryTicks: 100, ...(data.finds || {}) };
  const byId = Object.fromEntries(defs.map(p => [p.id, p]));
  const book = () => { state.world ||= {}; const b = (state.world.finds ||= {}); b.places ||= {}; b.dispatch ||= {}; return b; };
  const rec = id => (book().places[id] ||= { claimed: {}, search: {} });
  const player = clan => !!state.clans?.[clan] && !state.clans[clan].bot;
  const claimed = (clan, id) => state.world?.finds?.places?.[id]?.claimed?.[clan] != null;
  // who may search: the hero and the crew with him, on the island, on their feet or in the saddle (never war troops or workers)
  const fit = e => e && !e.dead && !e.downed && !e.jailed && e.place === 'world' && !e.warTroop && !e.worker && !e.garrison && !e.cart && !e.aboard && !e.vehicle && Number.isFinite(e.x);
  const near = (clan, p) => Object.values(state.entities).filter(e => e.owner === clan && fit(e) && Math.hypot(e.x - p.x, e.z - p.z) <= R.reach);

  function start(clan, p) {
    const r = rec(p.id);
    if (r.search[clan]) return true;
    const amb = guarded?.ambushAt?.(p.id);
    if (amb?.sprung && amb.left > 0) { say(clan, `${p.name}: ${p.guard.ambush.busy || 'deal with its guards first'} (${amb.left} left)`); return false; }
    r.search[clan] = { at: state.tick };
    state.casts?.push({ kind: 'findSearch', clan, place: p.id, x: p.x, z: p.z, seconds: R.searchSeconds });
    return true;
  }
  // the bar over the head of whoever is at it (e.findCast, drawn like the camp fire cast: render/abilityfx.js)
  const uncast = (clan, id) => { for (const e of Object.values(state.entities)) if (e.owner === clan && e.findCast?.place === id) delete e.findCast; };
  function stop(clan, p, why) {
    delete rec(p.id).search[clan]; uncast(clan, p.id);
    say(clan, why);
    state.casts?.push({ kind: 'findStop', clan, place: p.id, x: p.x, z: p.z });
  }
  function command(e, c) {
    if (c.action !== 'search') return false;
    const p = byId[c.place], clan = e?.owner;
    if (!p || !player(clan) || e.type !== 'hero') return false;
    if (claimed(clan, p.id)) { say(clan, `${p.name}: you have already taken what was here`); return false; }
    if (near(clan, p).length) { delete e.findGo; return start(clan, p); }
    if (!canInteract(e) || e.place !== 'world' || e.aboard || e.garrison) return false;
    delete e.lootTarget; delete e.fetchBundle; e.findGo = p.id;
    return true;
  }
  // one tick of the hero's walk to the cache; true while still walking
  function goStep(e, unit) {
    const p = byId[e.findGo];
    if (!p || claimed(e.owner, p.id) || !canInteract(e) || e.place !== 'world') { delete e.findGo; return false; }
    if (Math.hypot(e.x - p.x, e.z - p.z) <= R.reach * 0.75) { delete e.findGo; e.anim = 'idle'; start(e.owner, p); return false; }
    if (!moveTo?.(e, unit, p.x, p.z, false)) { delete e.findGo; if (Math.hypot(e.x - p.x, e.z - p.z) <= R.reach) start(e.owner, p); return false; }
    return true;
  }

  // the dispatches: rival towns, castles and war camps of the zone, marked on the clan's map. Returns how many were new.
  function tellRivals(clan, zone) {
    let n = 0;
    for (const t of Object.values(settlements() || {})) {
      if (!t || t.owner === clan || !state.clans?.[t.owner] || !Number.isFinite(t.x) || zoneAt(t.x, t.z) !== zone) continue;
      if (revealAt(clan, t.x, t.z)) n++;
    }
    for (const w of wars() || []) {
      const c = w.camp; if (!c || w.attacker === clan || !Number.isFinite(c.x) || zoneAt(c.x, c.z) !== zone) continue;
      if (revealAt(clan, c.x, c.z)) n++;
    }
    return n;
  }
  const hash = (str, n = 0) => { let h = 2166136261 ^ n; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return ((h >>> 0) % 100000) / 100000; };
  const worthPinning = (clan, p) => (hidden?.places || []).filter(q => q.id !== p.id && q.kind !== 'chest' && hidden.isOpen(clan, q.id));
  function pinNearest(clan, p) {
    if (!hidden?.pin) return null;
    const d = q => Math.hypot(q.x - p.x, q.z - p.z);
    const q = worthPinning(clan, p).sort((a, b) => d(a) - d(b) || (a.id < b.id ? -1 : 1))[0];
    return q && hidden.pin(clan, q.id) ? q : null;
  }
  function pinPlaces(clan, p) {
    if (!hidden?.pin) return 0;
    const zone = zoneAt(p.x, p.z), open = worthPinning(clan, p);
    const d = q => Math.hypot(q.x - p.x, q.z - p.z);
    const inZone = open.filter(q => zone != null && zoneAt(q.x, q.z) === zone);
    const rest = open.filter(q => !inZone.includes(q)).sort((a, b) => d(a) - d(b) || (a.id < b.id ? -1 : 1));
    const picks = [...inZone, ...rest.slice(0, Math.max(0, R.minPins - inZone.length))];
    return picks.filter(q => hidden.pin(clan, q.id)).length;
  }
  function nearestTown(clan, p) {
    let best = null, bd = Infinity;
    for (const t of Object.values(settlements() || {})) {
      if (!t || t.owner !== clan || t.capital || t.castle || !t.stock || !Number.isFinite(t.x)) continue;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < bd || (d === bd && t.id < best.id)) { bd = d; best = t; }
    }
    return best;
  }
  function claim(clan, p) {
    const r = rec(p.id), c = state.clans[clan], W = p.find.reward || {}, got = [], brief = [];   // got: the full notice line; brief: the short callout (2026-11-30: the long one was hard to read)
    r.claimed[clan] = state.tick; delete r.search[clan]; uncast(clan, p.id);
    const items = [], pay = (amount, reason) => { c.ryo = (c.ryo || 0) + amount; (state.ryoGains ||= []).push({ clan, amount, reason, place: p.id, fly: true, from: { x: p.x, z: p.z } }); };   // fly: coins fly from the find into the ryo badge (ryo_badge.js)
    if (W.ryo > 0) { pay(W.ryo, 'Cache found'); got.push(`${W.ryo} ryo to the Clan treasury`); brief.push(`+${W.ryo} ryo`); }
    if (W.item) { const ok = grant(clan, W.item); if (ok === true) items.push(W.item); got.push(ok === true ? itemName(W.item) : ok ? `${itemName(W.item)} (bag full: on the ground beside you)` : `${itemName(W.item)} (bag full: waiting at the shop)`); brief.push(ok === true ? itemName(W.item) : ok ? `${itemName(W.item)} (on the ground)` : `${itemName(W.item)} (waiting at the shop)`); }
    if (W.stock) {
      const town = addStock && nearestTown(clan, p);
      if (town) {
        const parts = [];
        for (const [res, n] of Object.entries(W.stock)) { if (!(res in town.stock)) continue; const before = town.stock[res]; addStock(town.id, res, n); parts.push(`${Math.round(town.stock[res] - before)} ${res}`); }
        got.push(`${parts.join(' and ')} carted to ${town.name}`); brief.push(`${parts.join(' and ')} to ${town.name}`);
      } else { const n = W.noTownRyo ?? R.noTownRyo; pay(n, 'Cache goods sold'); got.push(`no town of yours to cart it to, sold for ${n} ryo`); brief.push(`Goods sold, +${n} ryo`); }
    }
    if (W.reveal === 'rivals') {
      const zone = zoneAt(p.x, p.z), list = (book().dispatch[clan] ||= []);
      if (zone != null && !list.includes(zone)) list.push(zone);
      const n = zone != null ? tellRivals(clan, zone) : 0;
      got.push(`rival towns and war camps in ${zoneName(zone)} are on your map from now on (${n} marked now)`); brief.push(`Rival towns in ${zoneName(zone)} now show on your map`);
    }
    if (W.loot === 'fine') { const id = `${SHOP_ITEM_IDS[Math.floor(hash(p.id + clan, 7) * SHOP_ITEM_IDS.length)]}_green`, ok = grant(clan, id); if (ok === true) items.push(id); got.push(ok === true ? itemName(id) : ok ? `${itemName(id)} (bag full: on the ground beside you)` : `${itemName(id)} (bag full: waiting at the shop)`); brief.push(ok === true ? itemName(id) : ok ? `${itemName(id)} (on the ground)` : `${itemName(id)} (waiting at the shop)`); }
    if (W.bandages > 0 && c.inventory) { c.inventory.bandages = (c.inventory.bandages || 0) + W.bandages; got.push(`${W.bandages} field bandages`); brief.push(`${W.bandages} bandages`); }
    if (W.reveal === 'nearest') {
      const q = pinNearest(clan, p);
      if (q) { got.push(`a map scrap: ${q.name} is pinned on your maps`); brief.push(`Map scrap: ${q.name} marked`); } else { pay(R.noPinRyo, 'Cache found'); got.push(`an old map of places you already know, sold for ${R.noPinRyo} ryo`); brief.push(`Old map sold, +${R.noPinRyo} ryo`); }
    }
    if (W.reveal === 'places') { const n = pinPlaces(clan, p); got.push(`${n} hidden ${n === 1 ? 'place' : 'places'} pinned on your maps`); brief.push(`${n} hidden ${n === 1 ? 'place' : 'places'} marked on your map`); }
    say(clan, `${p.name}: ${got.join('; ')}.`);
    (c.milestones ||= {}).findsClaimed = (c.milestones.findsClaimed || 0) + 1;
    (state.news ||= []).push({ kind: 'findClaimed', clan, place: p.id, x: p.x, z: p.z, text: `${p.name}\n${brief.join(', ')}`, items });   // items: what flies into the character icon (news_callouts.js)
    state.casts?.push({ kind: 'findClaimed', clan, place: p.id, x: p.x, z: p.z });
  }
  function tick() {
    const b = state.world?.finds;
    for (const [id, r] of Object.entries(b?.places || {})) {
      const p = byId[id]; if (!p) continue;
      for (const [clan, s] of Object.entries(r.search)) {
        if (!player(clan)) { delete r.search[clan]; continue; }
        const mine = near(clan, p);
        if (!mine.length) { stop(clan, p, `${p.name}: search broken off, nobody of yours is at it`); continue; }
        if (mine.some(e => (e.hitAt ?? -1) >= s.at)) { stop(clan, p, `${p.name}: search broken off, you are under attack`); continue; }
        if (!s.safe && state.tick - s.at >= Math.round(R.ambushSeconds * HZ)) {   // an ambush is sprung a moment into the search
          const amb = guarded?.ambushAt?.(id), d = e => Math.hypot(e.x - p.x, e.z - p.z);
          const n = amb && !amb.sprung ? guarded.spring(id, clan, mine.reduce((a, e) => (d(e) < d(a) ? e : a))) : 0;
          if (n) {
            const text = p.guard.ambush.notice || 'Ambush!';
            stop(clan, p, `${p.name}: ${text}`);
            (state.news ||= []).push({ kind: 'findAmbush', clan, place: id, x: p.x, z: p.z, text });
            continue;
          }
          s.safe = true;
        }
        if (state.tick - s.at >= Math.round(R.searchSeconds * HZ)) { claim(clan, p); continue; }
        const d = e => Math.hypot(e.x - p.x, e.z - p.z), who = mine.reduce((a, e) => (d(e) < d(a) || (d(e) === d(a) && e.id < a.id) ? e : a));
        for (const e of mine) if (e !== who && e.findCast?.place === id) delete e.findCast;
        who.findCast = { place: id, start: s.at, until: s.at + Math.round(R.searchSeconds * HZ) };
      }
    }
    if (b && state.tick % R.dispatchEveryTicks === 0) for (const [clan, zones] of Object.entries(b.dispatch || {})) for (const z of zones) tellRivals(clan, z);
  }
  // for the place card, the hover and the search bar: what one clan knows of one find
  function viewFor(clan, id) {
    const p = byId[id]; if (!p) return null;
    const r = state.world?.finds?.places?.[id], s = r?.search?.[clan], at = r?.claimed?.[clan];
    return { id, what: p.find.what || '', took: at != null ? p.find.took || '' : '', claimed: at != null, claimedTick: at ?? null,
      searching: s ? Math.min(1, (state.tick - s.at) / Math.round(R.searchSeconds * HZ)) : null, seconds: R.searchSeconds, reach: R.reach, token: !!p.guard?.token,
      unique: p.kind !== 'chest', piece: p.find.piece || p.id };
  }
  // every find the clan has reached (found on its maps), by id, for the snapshot
  const viewAll = clan => Object.fromEntries(defs.filter(p => state.world?.hidden?.[clan]?.[p.id]?.found != null).map(p => [p.id, viewFor(clan, p.id)]));
  const claimedCount = clan => defs.filter(p => claimed(clan, p.id)).length;
  return { tick, command, goStep, viewFor, viewAll, claimedCount, enabled: true, places: defs, rules: R, total: defs.length };
}
