import { modeRules } from './modes/index.js';
import { canInteract } from './interactions.js';
import { debitRyo, creditRyo } from './treasury.js';
import { storedDeployment, restoredDeployment } from './deployment.js';
import { noticeFor, bossAway } from './util.js';
// Clans: money, the businesses they hold and their crew cap. Plain data inside the
// game state, so players and bot clans follow exactly the same rules.
// Numbers come from game/data/units.json (docs/crew_recruiting_plan.md).
export const DISMISS_REFUND_SHARE = 0.15;

// opts.clinicScale(clanId): price factor at the clinic (the police double it at Wanted and up)
export function createClans(state, units, opts = {}) {
  const rules = units.rules, types = units.types;
  const typeName = type => types[type]?.name || type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ');
  const scale = id => opts.clinicScale?.(id) ?? 1;
  state.clans = {};

  // clan colours (banners, badge): the first clan teal, then red, purple, amber... (picked at the start later)
  const COLORS = ['#24978c', '#b02424', '#7a3fb0', '#c08a1e', '#2f5fb0'];
  // kind: 'yakuza' (businesses) or 'ninja' (the Shinobi clan: contracts and Renown, no businesses; 2026-10-20)
  function addClan(id, { name = id, bot = false, ryo = rules.startRyo, aggression = rules.botAggression ?? 0.5, color = COLORS[Object.keys(state.clans).length % COLORS.length], kind = 'yakuza', faction = kind === 'ninja' ? 'shinobi' : 'yakuza' } = {}) {
    // queue: hires paid for and waiting, first one counting down; notice: last hire message;
    // aggression (bots): share of downed enemies they choose to finish off, 0 to 1
    // clinic: crew in hospital ({ unit, model, kind: 'recover' | 'heal', left, cost, hp })
    // heat: trouble caused in the street (sim/game.js addHeat), cools slowly
    state.clans[id] = { id, name, color, bot, ryo, heat: 0, queue: [], clinic: [], notice: null, kind, faction, ...(kind === 'ninja' ? { renown: 0 } : {}), ...(bot ? { aggression } : {}) };
    // the clan's home hideout (port_town.json "hideout": clan id) is its own from the start, for good.
    // The Shinobi clan lives in the forest village instead ("hideout": "ninja", the longhouse), so a
    // hideout kept for its id in town (the inn, when you play Shinobi) is just a building then.
    if (kind === 'ninja') {
      for (const b of Object.values(state.businesses)) if (b.hideout === id) delete state.businesses[b.id];
      const village = Object.values(state.businesses).find(b => b.hideout === 'ninja');
      if (village) village.hideout = id;
    }
    for (const b of Object.values(state.businesses)) if (b.hideout === id) b.owner = id;
    opts.onAddClan?.(state.clans[id]);
    return state.clans[id];
  }

  // Crew a clan has now (everything it owns except its hero and its house guards)
  const crewOf = id => Object.values(state.entities).filter(e => e.owner === id && e.type !== 'hero' && e.type !== 'settler' && !e.guard && !e.captain && !e.warTroop);   // F6 war troops belong to their war, not the crew   // the city captain (C2) is not crew
  // settlers (frontier E2) are not crew: no cap, no deployment, no clinic
  const settlersOf = id => Object.values(state.entities).filter(e => e.owner === id && e.type === 'settler' && !e.dead);
  // ...plus the ones in hospital or in jail (they still count for the cap and the hire price)
  const crewCount = id => crewOf(id).length + (state.clans[id]?.clinic.length || 0) + (state.clans[id]?.jail?.length || 0) + (state.clans[id]?.respawning?.length || 0);

  // Hero + baseCap crew, +capPerDawn for every dawn of the season so far (2026-10-28), plus slots for every business the clan holds
  // (Shinobi: for Renown). Phase 6 (2026-10-29): no clan passes maxCrew (maxBonusSlots, unset, would limit the slots).
  function crewCap(id) {
    const base = rules.baseCap + Math.max(0, (state.season?.day || 1) - 1) * (rules.capPerDawn || 0);
    // the Shinobi clan holds no businesses: its crew grows with Renown (renownPerCrew a head)
    const bonus = state.clans[id]?.kind === 'ninja' ? Math.floor((state.clans[id].renown || 0) / (rules.renownPerCrew || 100))
      : Object.values(state.businesses).filter(b => b.owner === id).reduce((n, b) => n + (rules.capPerBusiness[b.kind] || 0), 0);
    return Math.min(rules.maxCrew ?? Infinity, base + Math.min(rules.maxBonusSlots ?? Infinity, bonus));
  }

  // One-off price; each crew member you have or are waiting on makes the next one dearer
  function hirePrice(id, type, additional = 0) {
    const t = types[type];
    if (!t || t.later || !t.price) return null;
    if (t.campaignOnly && !modeRules(state).founding) return null;   // settlers: campaign only (E2)
    if (t.settler) return t.price;   // flat price, no crew-size step (E1)
    if ((t.clan || 'yakuza') !== (state.clans[id]?.kind || 'yakuza')) return null;   // ninja crew for the Shinobi clan only, and the other way round
    const faction = state.clans[id]?.faction;
    if ((t.faction && t.faction !== faction) || t.excludeFactions?.includes(faction)) return null;
    const have = crewCount(id) + (state.clans[id]?.queue.filter(q => !types[q.unit]?.settler).length || 0) + additional;
    return Math.round(t.price * (1 + rules.priceStepPerCrew * have) * (opts.priceFactor?.(id) ?? 1));   // underdog discount (sim/leader.js)
  }

  function setOwner(businessId, clanId) {
    const b = state.businesses[businessId];
    if (!b) return;
    // who it was taken from and when: the lieutenant's War Mode only raids to win such a business back (2026-11-19)
    if (b.lost && b.lost.clan === clanId) delete b.lost;   // won back
    else if (b.owner && clanId && b.owner !== clanId && !b.hideout) b.lost = { clan: b.owner, tick: state.tick ?? 0 };
    b.owner = clanId;
  }

  const say = noticeFor(state);
  // where a clan hires (besides its own hideout): teahouses, or the dojo for the Shinobi clan
  const hallOf = id => state.clans[id]?.kind === 'ninja' ? 'dojo' : 'teahouse';

  // Hire command from a hero standing inside a teahouse. Pays now; the recruit
  // arrives at the teahouse door when the timer runs out. Returns the message shown.
  function hire(hero, businessId, type, count = 1) {
    const clan = state.clans[hero.owner], b = state.businesses[businessId];
    if (!clan || (hero.type !== 'hero' && !hero.captain)) return null;   // C2: the city captain hires while the boss is away
    // in a teahouse (the Shinobi clan: the village dojo), or (slower) in your own hideout
    const home = b?.kind === 'hideout' && b.owner === clan.id;
    // Settlers are hired at the Land Office door (E1, 2026-11-05), and only there
    const office = b?.kind === 'land_office';
    if (office) {
      if (!types[type]?.settler) return say(clan, 'The Land Office hires settlers only');
      if (!clan.bot && !clan.permit) return say(clan, 'Buy a founding permit first: settlers sign up for a town');   // 2026-11-10
      if (hero.place !== 'street' || !b.ring || Math.hypot(hero.x - b.ring[0], hero.z - b.ring[1]) > (rules.buyReach ?? 2.5) + 0.5) return say(clan, 'Hire settlers at the Land Office door');
    } else if (types[type]?.settler) return say(clan, 'Hire settlers at the Land Office');
    if (!office && (!b || (b.kind !== hallOf(clan.id) && !home) || hero.place !== b.room)) return say(clan, clan.kind === 'ninja' ? 'Hire ninja inside the village dojo or your longhouse' : 'Hire crew inside a teahouse or your hideout');
    const price = hirePrice(clan.id, type);
    if (price === null) return say(clan, 'Nobody here for that job yet');
    if(!Number.isSafeInteger(count) || count<1 || count>Math.max(rules.maxQueue,rules.settlers?.maxQueue || 10))return say(clan,'Invalid hire quantity');
    const settler = !!types[type]?.settler, queued = n => clan.queue.filter(q => !!types[q.unit]?.settler === n).length;
    if (settler) {
      if (queued(true)+count > (rules.settlers?.maxQueue ?? 10)) return say(clan, 'Too many settlers waiting');
      // 2026-11-06: no more than a town takes (with you + waiting at the HQ + signing up)
      const cap = rules.settlers?.max ?? Infinity, have = settlersOf(clan.id).length + (clan.settlersWaiting || 0) + queued(true);
      if (have + count > cap) return say(clan, have >= cap ? `You have all ${cap} settlers a new town takes` : `Only ${cap - have} more settler${cap - have === 1 ? '' : 's'} needed`);
    }
    else if (crewCount(clan.id) + queued(false)+count > crewCap(clan.id)) return say(clan, crewCap(clan.id) >= (rules.maxCrew ?? Infinity) ? `Crew is full: ${rules.maxCrew} is the most a clan can have` : 'Crew is full: hold more buildings for more crew');
    if (!settler && queued(false)+count > rules.maxQueue) return say(clan, 'Too many hires waiting');
    const prices=Array.from({length:count},(_,i)=>hirePrice(clan.id,type,i)),total=prices.reduce((n,v)=>n+v,0);
    if (clan.ryo < total) return say(clan, `Not enough ryo (${total} needed)`);
    debitRyo(state, clan, total, 'Crew hired', { target: type });
    // a player's settlers sign up at once and wait at the HQ (2026-11-20: the goal card waited on each one)
    if (settler && !clan.bot && modeRules(state).founding) { clan.settlersWaiting = (clan.settlersWaiting || 0) + count;
      return say(clan, `${count === 1 ? 'A settler waits' : `${count} settlers wait`} safely at your HQ (${total} ryo)`); }
    const duration=types[type].hireSeconds * (home && !office ? rules.hideout?.hireTimeFactor ?? 1 : 1);
    for(let i=0;i<count;i++)clan.queue.push({ unit: type, business: b.id, left:duration, duration, paid: prices[i] });
    return say(clan, count===1?`Hired a ${types[type].name || type} for ${total} ryo`:`Queued ${count} ${types[type].name || type} for ${total} ryo`);
  }

  // Cancel one queued hire (index in clan.queue; 0 is the one in training) for the ryo paid for it (2026-11-08)
  function cancelHire(hero, index) {
    const clan = state.clans[hero?.owner];
    if (!clan || clan.bot || (hero.type !== 'hero' && !hero.captain)) return null;
    if (!Number.isInteger(index) || index < 0 || index >= clan.queue.length) return null;
    const [q] = clan.queue.splice(index, 1), refund = Math.max(0, Math.round(q.paid ?? types[q.unit]?.price ?? 0));
    if (refund) creditRyo(state, clan, refund, 'Hire cancelled', { target: q.unit });
    return say(clan, `${typeName(q.unit)} cancelled${refund ? ` · ${refund} ryo back` : ''}`);
  }

  // Dismiss crew from the clan's own hideout for a small refund. Any crewman, from any zone and in any state
  // (hurt, downed, jailed), and clinic patients too (patient = their index in clan.clinic) (2026-11-08:
  // no running over to fetch them first). unitId 'all' dismisses every crewman and patient at once.
  // prisoner: index in clan.jail (2026-11-10: jailed crew can be dismissed too, same refund, frees the slot)
  function dismiss(hero, unitId, businessId, patient = null, prisoner = null) {
    const clan = state.clans[hero?.owner], b = state.businesses[businessId];
    // the city captain lets a basic crewman go to make room for a better hire (sim/lieutenant.js, 2026-11-10), rivals too
    if (!clan || (clan.bot && !hero.captain) || !canInteract(hero)) return null;
    if (!b || b.kind !== 'hideout' || b.owner !== clan.id || !b.room || hero.place !== b.room)
      return say(clan, 'Dismiss crew inside your own hideout');
    const refundOf = type => Math.floor((types[type]?.price || 0) * DISMISS_REFUND_SHARE);
    const drop = u => {
      for (const h of Object.values(state.entities)) if (h.rider === u.id) { delete h.rider; h.anim = 'idle'; }   // off his horse
      delete state.entities[u.id];
      return refundOf(u.type);
    };
    if (unitId === 'all') {
      const list = crewOf(clan.id).filter(u => !u.dead), n = list.length + clan.clinic.length + (clan.jail?.length || 0);
      if (!n) return say(clan, 'No crew to dismiss');
      let refund = list.reduce((s, u) => s + drop(u), 0);
      for (const p of clan.clinic.splice(0)) refund += refundOf(p.unit);
      for (const p of (clan.jail || []).splice(0)) refund += refundOf(p.unit);
      clan.ryo += refund;
      return say(clan, `${n} crew dismissed${refund ? ` · ${refund} ryo refunded` : ''}`);
    }
    if (Number.isInteger(prisoner)) {
      if (prisoner < 0 || prisoner >= (clan.jail?.length || 0)) return null;
      const [p] = clan.jail.splice(prisoner, 1), refund = refundOf(p.unit);
      clan.ryo += refund;
      return say(clan, `${typeName(p.unit)} dismissed from jail${refund ? ` · ${refund} ryo refunded` : ''}`);
    }
    if (Number.isInteger(patient)) {
      if (patient < 0 || patient >= clan.clinic.length) return null;
      const [p] = clan.clinic.splice(patient, 1), refund = refundOf(p.unit);
      clan.ryo += refund;
      return say(clan, `${typeName(p.unit)} dismissed from the clinic${refund ? ` · ${refund} ryo refunded` : ''}`);
    }
    const unit = state.entities[unitId];
    if (!unit || unit.owner !== clan.id || unit.type === 'hero' || unit.type === 'settler' || unit.guard || unit.captain || unit.dead)
      return say(clan, 'Only your own crew can be dismissed');
    const refund = drop(unit);
    clan.ryo += refund;
    return say(clan, `${typeName(unit.type)} dismissed${refund ? ` · ${refund} ryo refunded` : ''}`);
  }

  // --- Hospital (bonesetter's clinic) ------------------------------------------------
  // Downed crew nobody finished are carried here: they recover over recoverSeconds and
  // walk out once the clan pays recoverCostShare of their hire price. Hurt crew sent with
  // a heal order pay healCostPerHp up front and heal healPerSecond.
  const clinicOf = () => Object.values(state.businesses).find(b => b.kind === 'clinic')
    || Object.values(state.businesses).find(b => b.kind === 'teahouse');
  function carryOff(e) {
    const clan = state.clans[e.owner], t = types[e.type];
    if (!clan || !t) return false;
    // sector and HQ crew are not carried to the clinic: they come round at their own HQ after
    // sectorRespawnSeconds and run back to their sector; hero-group crew still go to the clinic (2026-10-27)
    const saved = storedDeployment(e);
    if (opts.islandCarry?.(e, saved)) return true;   // on the island with a town: comes round at its hall (2026-11-06)
    // down on the island with no town (2026-11-30): back to the capital, free, in the Home group for the lieutenant to assign
    if (e.place === 'world' && hideoutOf(clan.id)) {
      (clan.respawning ||= []).push({ unit: e.type, model: e.model, deployment: saved && { ...saved, savedGroup: null }, left: (rules.sectorRespawnSeconds ?? 30) * (opts.respawnFactor?.(e.owner) ?? 1) });
      say(clan, `Your ${e.type} was carried back to the capital and comes round at your HQ in ${rules.sectorRespawnSeconds ?? 30} s`);
      return true;
    }
    if (state.deployment?.restrictionsEnabled && saved && saved.savedGroup !== 'hero' && hideoutOf(clan.id)) {
      (clan.respawning ||= []).push({ unit: e.type, model: e.model, deployment: saved, left: (rules.sectorRespawnSeconds ?? 30) * (opts.respawnFactor?.(e.owner) ?? 1) });
      say(clan, `Your ${e.type} will come round at your HQ in ${rules.sectorRespawnSeconds ?? 30} s`);
      return true;
    }
    // every clan's downed crew go to the clinic, bots too, and wait there until their boss comes
    // and pays to revive them (2026-10-19)
    clan.clinic.push({ unit: e.type, model: e.model, deployment: storedDeployment(e), kind: 'recover', left: t.recoverSeconds || 30,
      cost: Math.round((t.price || 0) * (rules.recoverCostShare ?? 0.25) * scale(clan.id)), hp: 0 });
    say(clan, `Your ${e.type} was carried to the clinic`);
    return true;
  }
  // a hurt crew member at the clinic door checks in; false when the clan cannot pay
  // seconds before a unit may use the clinic: none until it has gone clinicUnhitSeconds without a hit (2026-10-20)
  function hitWait(e) {
    return Math.max(0, (rules.clinicUnhitSeconds ?? 5) - (state.tick - (e?.hitAt ?? -Infinity)) / 20);
  }
  function checkIn(e) {
    const clan = state.clans[e.owner];
    if (hitWait(e) > 0) return false;
    const missing = e.maxHp - e.hp, cost = Math.ceil(missing * (rules.healCostPerHp ?? 0.2) * scale(e.owner));
    if (!clan || missing <= 0) return false;
    if (clan.ryo < cost) { say(clan, `Not enough ryo to heal (${cost} needed)`); return false; }
    debitRyo(state, clan, cost, 'Clinic healing');
    clan.clinic.push({ unit: e.type, model: e.model, deployment: storedDeployment(e), kind: 'heal', left: missing / (rules.healPerSecond || 8), cost: 0, hp: e.hp });
    say(clan, `Your ${e.type} is healing (${cost} ryo)`);
    return true;
  }
  // Clinic menu, from a hero standing at the clinic door (the 'clinic' command):
  // revive = a carried-off patient walks out now for reviveNowCostShare of its hire price
  // (instead of waiting out the timer and paying recoverCostShare);
  // heal = the hero and its crew within clinicHealRadius of the door back to full HP at
  // healCostPerHp, all or nothing. spawn(type, model, business, extra) as for hires.
  // reviving costs reviveNowCostShare of the hire price while still recovering, recoverCostShare once recovered
  const reviveCost = (c, clanId) => c.left > 0 ? Math.round((types[c.unit]?.price || 0) * (rules.reviveNowCostShare ?? 0.5) * scale(clanId)) : c.cost;
  function healCost(hero) {
    const b = clinicOf(), r = rules.clinicHealRadius ?? 8, [dx, dz] = b?.door || [hero.x, hero.z];
    const who = Object.values(state.entities).filter(e => e.owner === hero.owner && !e.dead && !e.downed && e.place === 'street'
      && e.maxHp && e.hp < e.maxHp && (e === hero || Math.hypot(e.x - dx, e.z - dz) < r) && hitWait(e) <= 0);   // nobody still in a fight
    return { who, cost: Math.ceil(who.reduce((n, e) => n + (e.maxHp - e.hp), 0) * (rules.healCostPerHp ?? 0.2) * scale(hero.owner)) };
  }
  function clinicMenu(hero, c, door, spawn) {
    const clan = state.clans[hero.owner], b = clinicOf();
    if (!clan || !canInteract(hero) || door?.menu !== 'clinic' || !b) return null;
    if (hitWait(hero) > 0) return say(clan, `You were hit: wait ${Math.ceil(hitWait(hero))} s`);
    if (c.action === 'release') return releasePatient(hero, c.patient);
    if (c.action === 'revive') {
      const p = clan.clinic[c.patient];
      if (!p || p.kind !== 'recover') return null;
      const cost = reviveCost(p, clan.id);
      if (clan.ryo < cost) return say(clan, `Not enough ryo (${cost} needed)`);
      debitRyo(state, clan, cost, 'Crew revived', { target: p.unit });
      clan.clinic.splice(c.patient, 1);
      const leader = Object.values(state.entities).find(e => e.owner === clan.id && e.type === 'hero');
      spawn(p.unit, p.model || types[p.unit].sprite, b, { owner: clan.id, hp: types[p.unit].hp, noGearLoot: true, deployment: restoredDeployment(p), ...(clan.bot && leader && !bossAway(leader) && !state.deployment?.restrictionsEnabled ? { order: { kind: 'follow', target: leader.id } } : {}) });
      return say(clan, `Your ${p.unit} is back on their feet (${cost} ryo)`);
    }
    if (c.action === 'heal') {
      const { who, cost } = healCost(hero);
      if (!who.length) return say(clan, 'Nobody nearby needs healing');
      if (clan.ryo < cost) return say(clan, `Not enough ryo to heal (${cost} needed)`);
      debitRyo(state, clan, cost, 'Group healing');
      for (const e of who) e.hp = e.maxHp;
      return say(clan, `Healed ${who.length} for ${cost} ryo`);
    }
    return null;
  }

  // Release a clinic patient without reviving them or taking payment, freeing the crew slot.
  function releasePatient(hero, patientIndex) {
    const clan = state.clans[hero?.owner];
    // the clinic's actor can be a selected crewman at the door, not only the hero (2026-11-08: Confirm release did nothing)
    if (!clan || clan.bot || !canInteract(hero)) return null;
    if (!Number.isInteger(patientIndex) || patientIndex < 0 || patientIndex >= clan.clinic.length) return null;
    const [patient] = clan.clinic.splice(patientIndex, 1);
    return say(clan, `${typeName(patient.unit)} released from the clinic`);
  }

  const hideoutOf = id => Object.values(state.businesses).find(b => b.hideout === id && b.owner === id);
  function clinicTick(dt, spawn) {
    const b = clinicOf();
    for (const clan of Object.values(state.clans)) {
      for (const r of [...(clan.respawning || [])]) {
        if (r.island) continue;   // knocked out on the island: sim/island_respawn.js brings them round at a town hall
        if ((r.left = Math.max(0, r.left - dt)) > 0) continue;
        const home = hideoutOf(clan.id);
        if (!home) continue;
        clan.respawning.splice(clan.respawning.indexOf(r), 1);
        spawn(r.unit, r.model || types[r.unit].sprite, home, { owner: clan.id, hp: types[r.unit].hp, noGearLoot: true, deployment: restoredDeployment(r) });
        say(clan, `Your ${r.unit} came round at your HQ`);
      }
      for (const c of [...clan.clinic]) {
        // downed crew never walk out on their own: the boss revives them at the clinic menu (2026-10-19)
        if (c.kind === 'recover') { c.left = Math.max(0, c.left - dt); continue; }
        if ((c.left = Math.max(0, c.left - dt)) > 0) continue;
        if (clan.ryo < c.cost) { if (!c.broke) { c.broke = true; say(clan, `Your ${c.unit} is ready: ${c.cost} ryo to leave the clinic`); } continue; }
        if (!b) continue;
        debitRyo(state, clan, c.cost, 'Clinic discharge', { target: c.unit });
        clan.clinic.splice(clan.clinic.indexOf(c), 1);
        const hero = Object.values(state.entities).find(e => e.owner === clan.id && e.type === 'hero');
        spawn(c.unit, c.model || types[c.unit].sprite, b,
          { owner: clan.id, hp: types[c.unit].hp, noGearLoot: true, deployment: restoredDeployment(c), ...(clan.bot && hero && !bossAway(hero) && !state.deployment?.restrictionsEnabled ? { order: { kind: 'follow', target: hero.id } } : {}) });
        say(clan, `Your ${c.unit} is back from the clinic`);
      }
    }
  }

  // One tick: the first hire in each clan's queue counts down, then steps out the door.
  // spawnOutside(type, model, business, extra) is given by the game and finds a free spot.
  function tick(dt, spawn) {
    clinicTick(dt, spawn);
    for (const clan of Object.values(state.clans)) {
      const h = clan.queue[0];
      if (!h || (h.left -= dt) > 1e-9) continue;
      clan.queue.shift();
      // settlers (2026-11-06) wait safely inside the HQ as a count, not as units in the street; they appear
      // beside the hero when he leaves the city through the island gate (game.js expedition)
      if (types[h.unit]?.settler && modeRules(state).founding) { clan.settlersWaiting = (clan.settlersWaiting || 0) + 1; say(clan, 'A settler is waiting safely at your HQ'); continue; }
      // Player recruits (settlers too: they wait outside the Land Office, E1) hold at the hiring site until explicitly ordered to Follow.
      // A bot's recruit follows its boss, unless the boss is out on the island: the lieutenant hired it for the city (2026-11-06).
      const hero = Object.values(state.entities).find(e => e.owner === clan.id && e.type === 'hero');
      spawn(h.unit, types[h.unit].sprite, state.businesses[h.business],
        { owner: clan.id, hp: types[h.unit].hp, ...(types[h.unit].settler ? { holdFire: true, order: hero && clan.bot ? { kind: 'follow', target: hero.id } : undefined } : {}), ...(!types[h.unit].settler && clan.bot && hero && hero.place !== 'world' && !state.deployment?.restrictionsEnabled ? { order: { kind: 'follow', target: hero.id } } : {}) });
      say(clan, `Your ${h.unit} is here`);
    }
  }

  return { addClan, hallOf, crewOf, settlersOf, crewCount, crewCap, hirePrice, setOwner, hire, cancelHire, dismiss, dismissRefund: type => Math.floor((types[type]?.price || 0) * DISMISS_REFUND_SHARE), tick, carryOff, checkIn, clinicOf, clinicMenu, releasePatient, reviveCost, healCost, hitWait };
}
