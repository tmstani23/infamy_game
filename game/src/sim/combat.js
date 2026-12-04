// Combat: targets, crew attack sync, swings, hits, heat and carrying off the downed.
// Moved out of sim/game.js (phase 7 split, 2026-10-29); game.js passes in what it shares.
import { charmProtected } from './charm_rules.js';
import { dirIndex } from './geometry.js';
import { stunned } from './kuroda.js';
import { DT } from './game.js';
import { ownerIndex, spatialIndex } from './util.js';
import { castWanted, autoOn } from './special_cast.js';
import { scatterSpot, landBall } from './cannon_ball.js';   // 2026-12-04: cannonballs on troops scatter and splash   // war checkpoint 7-1: auto switch and a cast the player asked for
export function createCombat({ knockouts = null, options, decide=(k,e,search)=>search(), BACKUP_RANGE, LOCK_RANGE, RETALIATE_SECONDS, AGGRO, LEASH, atHome, attackAllowed, bandits, civ, clans, contracts, cop, diversion, fair, fight, freeSlot, heatFor, hostile, intents, kuroda, leader, moveTo, nav, paths, police, reachOf, rewards, rifleman, secs, sees, state, stats, stealth, territory, units, wild, clearShot=()=>true, onDefeat=()=>{}, shelter=()=>false, cannonBall=()=>null }) {
  state.projectiles||=[];
  function launch(e,t,unit){
    const r=unit.projectile,hamstring=!!r.hamstring&&(e.hamstringReadyAt||0)<=state.tick&&!t.cop&&t.type!=='civilian'&&(autoOn(e)||!!castWanted(state,e));
    if(hamstring){e.hamstringReadyAt=state.tick+r.hamstring.cooldownTicks;delete e.castReq;}
    const duration=Math.max(2,Math.ceil(Math.hypot(t.x-e.x,t.z-e.z)/r.speed*20)),crit=rng()<stats.criticalChance(e);
    // 2026-12-04: a cannonball at a troop (not a ship or siege gun) flies to a scattered spot and hits whoever is there
    // (sim/cannon_ball.js, war.cannonBall); at a siege gun it still homes in for unitShare of its damage (2026-11-14:
    // half); buildings take it whole (frontier/structures.js)
    const CB=unit.siege&&!t.ship&&!units?.types?.[t.type]?.siege?cannonBall():null,spot=CB?scatterSpot(CB,e,t,unit.attackRange??30,rng):null;
    const p={kind:r.kind,a:e.id,t:t.id,x:e.x,z:e.z,tx:spot?spot.x:t.x,tz:spot?spot.z:t.z,place:e.place,at:state.tick,until:state.tick+duration,damage:Math.round(stats.damage(e)*(crit?unit.critMultiplier||2:1)*(unit.siege&&!spot?unit.unitShare??1:1)),crit,hamstring,...(spot?{ball:true}:{})};
    state.projectiles.push(p);state.casts.push({...p,kind:r.kind,flightTicks:duration});stealth.reveal(e,true);
    if(unit.siege)state.casts.push({kind:'cannonFire',a:e.id,x:e.x,z:e.z,place:e.place,dir:e.dir||0,brass:!!unit.brass});   // war cannon (7-2): the salute's flash and boom
  }
  function projectileTick(){
    const due=state.projectiles.filter(p=>p.until<=state.tick);state.projectiles=state.projectiles.filter(p=>p.until>state.tick);
    for(const p of due){const a=state.entities[p.a],t=state.entities[p.t];
      if(p.ball){if(!a||a.place!==p.place)continue;   // a scattered cannonball (2026-12-04): lands on its spot whatever became of its target
        landBall({state,cfg:cannonBall(),x:p.tx,z:p.tz,place:p.place,damage:p.damage,radiusOf:o=>units?.types?.[o.type]?.radius,
          foe:o=>o.owner!==a.owner&&!o.ship&&!o.garrison&&!o.aboard&&!o.jailed&&o.type!=='horse'&&o.type!=='civilian'&&attackAllowed(a,o),
          hit:(o,d)=>hit(a,o,d,p.crit&&o.id===p.t,p.kind)});
        continue;}
      if(!a||a.dead||a.downed||a.jailed||!t||a.place!==p.place||t.place!==p.place||!attackAllowed(a,t)||!sees(a,t)||!clearShot(a,t))continue;
      if(rng()<(stats.evade?stats.evade(a,t):stats.dodgeChance(t))){state.dodges.push({a:a.id,t:t.id,x:t.x,z:t.z});continue;}
      const hp=t.hp;hit(a,t,p.damage,p.crit,p.kind);
      // a fire bomb (war checkpoint 7-2): everyone hostile around the target takes a share; bombs stack
      const area=stats.base(a).projectile?.area;
      if(area){state.casts.push({kind:'firebombBurst',a:a.id,x:t.x,z:t.z,place:p.place,radius:area.radius});
        for(const o of Object.values(state.entities)){if(o===t||o.dead||o.downed||o.place!==p.place||o.owner===a.owner||Math.hypot(o.x-t.x,o.z-t.z)>area.radius||!attackAllowed(a,o))continue;hit(a,o,Math.round(p.damage*(area.share??0.5)),false,p.kind);}}
      if(p.hamstring&&t.hp<hp&&!t.dead&&!t.downed){const r=stats.base(a).projectile.hamstring,old=t.buffs?.snared;
        (t.buffs||={}).snared={until:Math.max(old?.until||0,state.tick+r.durationTicks),speed:Math.min(old?.until>state.tick?old.speed??1:1,r.speed),hamstring:true};
        state.casts.push({kind:'hamstringHit',a:a.id,t:t.id,x:t.x,z:t.z,place:t.place});
      }
    }
  }
  const mates = ownerIndex(state);
  const where = spatialIndex(state);   // who is where, once a tick (speed pass 5b-5)   // units (all, or a clan's), listed once a tick (lag 2026-11-08)
  function nearestEnemy(e, x, z, range, only = null) {
    // speed pass (war collision checkpoint 5b-5): the same pick as before (the nearest that passes every check, the
    // earlier unit on a tie), but the dear hostile and sight checks now run nearest first and stop at the first pass,
    // in place of running for every unit that was nearer than the best so far. Own units, the fallen and units in
    // another place can never be hostile, so they drop out on the cheap checks.
    // first the nearest by the cheap checks alone: it nearly always passes, and then nothing else is needed
    // Only the units in the ground squares round the point are looked at (sim/util.js spatialIndex).
    // (squared distances: Math.hypot was the dearest line of a big fight)
    // Units with no clan that are not a town's workers (riderless war horses, scenery) can never pass hostile(), so they
    // drop out on the cheap checks too (lag 2026-11-21: a horse was the nearest unit in most searches of a big battle).
    const all = where.all(), ks = where.nearOthers(x, z, range, e.owner), count = ks ? ks.length : all.length;
    const owner = e.owner, place = e.place, r2 = range * range;
    let first = null, fd = r2, fk = -1;
    for (let n = 0; n < count; n++) {
      const k = ks ? ks[n] : n, t = all[k];
      if (t.owner === owner || t.dead || t.downed || t.place !== place || (!t.owner && !t.worker)) continue;
      const dx = t.x - x, dz = t.z - z, d = dx * dx + dz * dz;
      if (d < fd || (d === fd && first && k < fk)) { fd = d; first = t; fk = k; }
    }
    if (!first) return null;
    // (ships S4: a ship on the water is a target only for units that reach it from where they stand: no melee chases it)
    const ok = t => state.entities[t.id] === t && (!only || only(t)) && !unreach(e, t) && hostile(e, t) && sees(e, t) && !(cop(t) && !cop(e) && !t.wave) && !(t.ship && reachOf(e, t) < 8);
    if (ok(first)) return first;
    const near = [];
    for (let n = 0; n < count; n++) {
      const k = ks ? ks[n] : n, t = all[k];
      if (t === first || t.owner === owner || t.dead || t.downed || t.place !== place || (!t.owner && !t.worker)) continue;
      const dx = t.x - x, dz = t.z - z, d = dx * dx + dz * dz;
      if (d < r2) near.push({ t, d, k });
    }
    near.sort((a, b) => a.d - b.d || a.k - b.k);
    for (const { t } of near) if (ok(t)) return t;
    return null;
  }

  // Where a crew member is tied to: its hero, its station, or where it is going
  function anchorOf(e) {
    const o = e.order || {};
    if (o.kind === 'follow') { const h = state.entities[o.target]; return h && !h.dead && h.place === e.place ? [h.x, h.z] : [e.x, e.z]; }
    if (o.kind === 'station' || o.kind === 'move' || o.kind === 'attackmove') return [o.x, o.z];
    return [e.x, e.z];
  }

  // the order a T attack goes back to afterwards: follow, hold / station / move spot, passive stop,
  // or one still on its way (attack-move, going into a business, off to the clinic)
  function resumable(u) {
    const o = u.order?.kind === 'attack' ? u.order.prev : u.order;
    return o && ['follow', 'move', 'station', 'stop', 'attackmove', 'enter', 'heal'].includes(o.kind) ? { ...o } : null;
  }
  // A finished attack holds at the last combat position. Calling an attack off
  // explicitly (a second T) still restores the previous order.
  function endAttack(u, cancelled = false) {
    const p = u.order?.prev;
    const resume = cancelled || !!state.clans?.[u.owner]?.bot;
    if (resume && p?.kind === 'follow') p.slot = freeSlot(p.target, u.id);
    if (!cancelled && u.order?.assist) {
      const h = state.entities[u.order.assist];
      if (h?.assistCrew) h.assistCrew = h.assistCrew.filter(id => id !== u.id);
    }
    u.order = resume && p ? p : { kind: 'move', x: u.x, z: u.z, arrived: true };
    delete paths[u.id];
  }

  // Right-click/Tab assistance follows the leader's changing target. Manual attack
  // orders (T or Ctrl-right-click) and deliberate duties stay independent.
  function setAssistCrew(hero, ids) {
    hero.assistCrew = [...new Set(Array.isArray(ids) ? ids : [])].filter(id => {
      const u = state.entities[id];
      return u && u.owner === hero.owner && u.type !== 'hero' && !u.guard && !u.dead && !u.downed && !u.jailed && u.place === hero.place;
    });
    // A new selection must leave the previous squad doing its existing attack.
    for (const u of Object.values(state.entities)) if (u.order?.assist === hero.id && !hero.assistCrew.includes(u.id)) delete u.order.assist;
  }
  function syncCrewAttacks() {
    const heroes = Object.values(state.entities).filter(e => e.type === 'hero');
    for (const u of Object.values(state.entities)) if (u.order?.assist) {
      const h = state.entities[u.order.assist], t = h && state.entities[h.attackTarget];
      if (!h?.assistCrew?.includes(u.id) || h.dead || h.downed || h.jailed || !fair(h, t) || !sees(h, t)
        || u.place !== h.place || Math.hypot(t.x - h.x, t.z - h.z) > LOCK_RANGE) {
        delete u.swing; endAttack(u);
      }
    }
    for (const h of heroes) {
      const t = state.entities[h.attackTarget];
      if (!h.assistCrew?.length || h.dead || h.downed || h.jailed || !fair(h, t) || !sees(h, t)
        || Math.hypot(t.x - h.x, t.z - h.z) > LOCK_RANGE) continue;
      for (const u of Object.values(state.entities)) {
        if (!h.assistCrew.includes(u.id) || u.owner !== h.owner || u.type === 'hero' || u.guard || u.dead || u.downed || u.jailed || u.smokePassive || u.revive || u.place !== h.place || !fair(u, t)) continue;   // a reviver keeps at it (2026-12-01)
        const o = u.order;
        if (o?.kind === 'move' && !o.arrived) continue; // finish a deliberate move before joining the hero
        if (o?.kind === 'attack' && o.assist !== h.id) continue;
        if ((o?.kind === 'station' && !o.garrison) || ['stop', 'heal', 'enter', 'loot'].includes(o?.kind) || u.execute) continue;
        if (o?.assist === h.id && o.target === t.id) continue;
        const prev = resumable(u);
        if (prev?.garrison) {
          delete prev.garrison; delete prev.patrol; delete u.patrol;
          if (u.indoorDuty) u.indoorDuty.resume = false;
        }
        delete u.swing; delete u.holdFire; delete paths[u.id];
        if (fight[u.id]) delete fight[u.id].target;
        u.order = { kind: 'attack', target: t.id, assist: h.id, prev, followLeader: h.id };
      }
    }
  }

  // P7 step 4 (2026-12-04, troops "run back ... if they chase you to an impassable area"): an enemy this unit found
  // no walking way to (across a river, out on the water, behind an open swing bridge) is left alone for 5 seconds; the
  // unit goes back to its order (its post, its attack-move point) instead of standing at the bank searching
  const unreach = (e, t) => { const n = fight[e.id]?.noReach; return !!n && !!t && (n[t.id] ?? -1) > state.tick; };
  // Who this crew member should be fighting right now, if anyone
  function crewTarget(e) {
    const o = e.order || {};
    // passive (Z): never picks a fight. On the island only a real Z is passive (2026-11-25): a stop the game itself
    // gives (pulled back at the war circle edge, a ceasefire, off an omnibus, queued to board a ship) is a plain hold
    if (o.kind === 'stop' && (e.place !== 'world' || o.z || e.boardShip)) return null;
    if (e.holdFire || e.smokePassive) return null;        // smoke escort stays passive until an explicit combat order
    if (o.kind === 'attack') {
      const t = state.entities[o.target];
      // A deliberate order keeps tracking a visible-at-order-time enemy across fog and screens.
      // Stealth still breaks the lock; a recall or new order replaces it.
      if (attackAllowed(e, t) && !(t.hidden && t.owner !== e.owner && !(t.detectedBy?.[e.owner] > state.tick))) return t;
      endAttack(e);                                    // target gone: back to the old order, or stand there
      return null;
    }
    // a plain move ignores enemies until it arrives (RTS rule); everything else fights back
    if (o.kind === 'move' && !o.arrived) return null;
    if ((o.kind === 'heal' || o.kind === 'enter') && Math.hypot(o.x - e.x, o.z - e.z) > 0.6) return null;
    // the search itself runs at a lower rate while no player is in the city (game.js decide)
    const t = decide('crewTarget', e, () => searchTarget(e, o), t => t.place === e.place && !unreach(e, t) && hostile(e, t) && sees(e, t));
    return t && unreach(e, t) ? null : t;
  }
  function searchTarget(e, o) {
    // first stop anyone finishing off one of our downed crew nearby
    { const all = where.all(), ks = where.near(e.x, e.z, AGGRO), count = ks ? ks.length : all.length;
      let found = null, fk = Infinity;
      for (let n = 0; n < count; n++) {
        const k = ks ? ks[n] : n, t = all[k];
        if (t.execute && k < fk && state.entities[t.id] === t && hostile(e, t) && !cop(t)
          && state.entities[t.execute.target]?.owner === e.owner && Math.hypot(t.x - e.x, t.z - e.z) < AGGRO) { found = t; fk = k; }
      }
      if (found) return found; }
    const [ax, az] = anchorOf(e);
    const attacker = u => {
      const by = u.hitBy && state.tick - u.hitBy.tick < secs(RETALIATE_SECONDS) && state.entities[u.hitBy.id];
      // (speed pass 5b-5: the cheap checks first; the same answer)
      return by && u.hitBy.tick > (o.recalledAt ?? -1) && (!cop(by) || by.wave) && Math.hypot(by.x - ax, by.z - az) < (e.leash ?? LEASH) && hostile(e, by) && sees(e,by) ? by : null;
    };
    // Standing duties must answer a shot from outside their acquisition radius,
    // still within their normal leash and sector/visibility restrictions.
    const own = attacker(e);
    if (own) return own;
    const group=e.deployment?.group,task=state.deployment?.clans[e.owner]?.sectors[group];
    if(task&&!e.deployment.transfer&&!e.deployment.duty?.manual)for(const u of mates(e.owner)){
      if(u===e||state.entities[u.id]!==u||u.owner!==e.owner||u.dead||u.downed||u.jailed||u.place!==e.place||u.deployment?.group!==group||u.deployment.transfer)continue;
      const by=attacker(u);if(by)return by;
    }
    // crew of every clan, bots too, only pick fights on an attack-move, while stationed in a business, or
    // inside a business being raided or attacked (2026-10-19/20). Otherwise they swing back at whoever
    // hit them, or at whoever hit their boss or a mate within BACKUP_RANGE. House guards keep auto-aggro
    const raidRoom = e.place !== 'street' && Object.values(state.attacks || {}).some(a => a.room === e.place && a.phase !== 'over');
    // on the island (2026-11-13) a unit standing or following attacks any enemy that comes in range unless told Z (stop);
    // only a move it is still walking (and heal, enter, loot) keeps it from turning off its way
    // (only against the other side of a war its clan is in: rival clans out on the island are not picked on sight)
    // 2026-11-25: within war.spot.range (not the 6 step AGGRO), and it keeps the chase out to war.spot.leash
    const islandReady = e.place === 'world' && (!o.kind || o.kind === 'follow' || o.kind === 'stop' || (o.kind === 'move' && o.arrived));
    if (!e.guard && o.kind !== 'attackmove' && o.kind !== 'station' && !raidRoom && !islandReady) {
      // the first mate (in unit order) near enough who was hit lately by someone this unit may fight
      const all = where.all(), ks = where.near(e.x, e.z, BACKUP_RANGE), count = ks ? ks.length : all.length;
      let pick = null, pk = Infinity;
      for (let n = 0; n < count; n++) {
        const k = ks ? ks[n] : n, u = all[k];
        if (k > pk || u === e || !u.hitBy || u.owner !== e.owner || u.dead || u.place !== e.place || (u.x - e.x) ** 2 + (u.z - e.z) ** 2 > BACKUP_RANGE * BACKUP_RANGE || state.entities[u.id] !== u) continue;
        const by = attacker(u);
        if (by) { pick = by; pk = k; }
      }
      return pick;
    }
    const f = fight[e.id];
    const old = f && state.entities[f.target];
    // e.aggro / e.leash: a unit's own, wider ranges (train guards, sim/frontier/rail_robbery.js); a train guard drops a
    // target that went into hiding and takes the next one it can see (2026-11-21)
    // the wider spot range also for a post (station) and an attack-move out on the island
    const island = e.place === 'world' && !e.guard && (islandReady || o.kind === 'station' || o.kind === 'attackmove'), SPOT = options?.frontier?.war?.spot || {};
    const atWar = t => { const foe = t.owner || t.workerOwner; return Object.values(state.frontier?.wars?.list || {}).some(w => (w.attacker === e.owner && w.defender === foe) || (w.defender === e.owner && w.attacker === foe)); };
    if (hostile(e, old) && (!cop(old) || old.wave) && Math.hypot(old.x - ax, old.z - az) < (e.leash ?? (island ? SPOT.leash ?? LEASH : LEASH)) && (!e.trainGuard || sees(e, old))) return old;
    // (only enemies of a war its clan is in: rival clans out on the island are not picked on sight)
    // 2026-12-03 (the user): out on the island crew go for anyone attacking the hero or a mate within spot range, and for any
    // wild animal or bandit that is after the clan (hostile() already asks that it is angry at them): wolves, a charging boar
    if (island && islandReady) {
      const R = e.aggro ?? Math.max(AGGRO, SPOT.range ?? AGGRO), L = e.leash ?? SPOT.leash ?? LEASH;
      const all = where.all(), ks = where.near(e.x, e.z, R), count = ks ? ks.length : all.length;
      let pick = null, pd = Infinity;
      for (let n = 0; n < count; n++) {
        const u = all[ks ? ks[n] : n];
        if (!u || u === e || u.owner !== e.owner || u.dead || u.place !== e.place || state.entities[u.id] !== u || !u.hitBy || state.tick - u.hitBy.tick >= secs(RETALIATE_SECONDS)) continue;
        const by = state.entities[u.hitBy.id];
        if (!by || (cop(by) && !by.wave) || Math.hypot(by.x - ax, by.z - az) >= L || !hostile(e, by) || !sees(e, by)) continue;
        const d = Math.hypot(by.x - e.x, by.z - e.z);
        if (d < pd) { pd = d; pick = by; }
      }
      if (pick) return pick;
    }
    if (island) return nearestEnemy(e, e.x, e.z, e.aggro ?? Math.max(AGGRO, SPOT.range ?? AGGRO), islandReady ? t => atWar(t) || wild(t) : null);
    return nearestEnemy(e, e.x, e.z, e.aggro ?? AGGRO);
  }

  // Close in on the target, then swing at it every attackSpeed seconds. A swing has a
  // wind-up and the damage lands on the strike (STRIKE of the way through), Dota-style;
  // e.swing is in the state so the renderer can time the animation to it.
  const STRIKE = 0.4, CHASE_SLACK = 2.5;
  const swingTicks = unit => Math.max(4, Math.round(Math.min(unit.attackSpeed * 0.85, unit.swingSeconds || 0.7) / DT));
  function engage(e, unit, t, chase = true) {
    if(!attackAllowed(e,t)){delete e.swing;if(fight[e.id])delete fight[e.id].target;return;}
    if (stunned(e, state.tick)) { delete e.swing; e.anim = 'idle'; return; }
    const f = fight[e.id] ||= { cd: 0 };
    // never chase into another place (2026-10-28: ambush ninja kept running into a building's wall after a target who went inside)
    if (t.place !== e.place) { delete f.target; if (!e.swing) e.anim = 'idle'; return; }
    f.target = t.id; if (onAt === state.tick) putOn(e.id, t.id);
    if (e.swing) return;                                   // mid-swing: finish it (see swingStep)
    const d = Math.hypot(t.x - e.x, t.z - e.z);
    // a townsperson running away gets away during the wind-up: get right up close first
    const running = chase && civ(t) && t.flee;
    if (d > reachOf(e, t) * (running ? 0.5 : 1)||(unit.projectile&&!clearShot(e,t))) {
      if (chase) {
        // close in on a spot round the target so several attackers surround it instead of queueing
        const [sx, sz] = running || (unit.projectile&&!clearShot(e,t)) ? [t.x, t.z] : surroundSpot(e, t, unit);
        if (moveTo(e, unit, sx, sz, false)) return;
        // no walking way to it (step 4 above): drop it, unless it was an order to attack that one
        if (paths[e.id]?.failed && e.place === 'world' && e.order?.kind !== 'attack') {
          const n = f.noReach ||= {};
          for (const k in n) if (n[k] <= state.tick) delete n[k];
          n[t.id] = state.tick + 100; delete f.target; delete paths[e.id];
          if (!e.swing) e.anim = 'idle';
          return;
        }
      }
      e.anim = 'idle';
      return;
    }
    delete paths[e.id];
    // turn toward the target one eighth per tick instead of snapping round
    const want = dirIndex(t.x - e.x, t.z - e.z), diff = (want - e.dir + 8) % 8;
    if (diff) { e.dir = (e.dir + (diff <= 4 ? 1 : 7)) % 8; if (diff !== 1 && diff !== 7) { e.anim = 'idle'; return; } }
    if (f.cd > 0) { e.anim = 'idle'; return; }
    const speed = stats.attackInterval(e);
    const len = swingTicks({ ...unit, attackSpeed: speed });
    e.swing = { start: state.tick, len, strike: state.tick + Math.round(len * (unit.strikeFraction ?? STRIKE)), target: t.id, chase };
    e.anim = 'attack';
    f.cd = speed;
  }

  // Where an attacker should stand round its target: spread out by how many are on it
  // Who is on whom (lag 2026-11-21): engage is the only place a fight target is set, so the attackers of a target are the
  // ones engage put on it this tick plus everyone with that target at the start of the tick (load included); each is
  // checked live, so the list is the same as scanning every unit.
  let onAt = -1; const onIndex = new Map();
  const putOn = (id, tid) => { let s = onIndex.get(tid); if (!s) onIndex.set(tid, s = new Set()); s.add(id); };
  function attackersOf(t) {
    if (onAt !== state.tick) { onAt = state.tick; onIndex.clear(); for (const id in fight) { const ft = fight[id]?.target; if (ft != null) putOn(state.entities[id]?.id ?? id, ft); } }
    const on = [];
    for (const id of onIndex.get(t.id) || []) { const u = state.entities[id]; if (u && u.id === id && u.type !== 'hero' && !u.dead && fight[u.id]?.target === t.id) on.push(u.id); }
    return on.sort();
  }
  function surroundSpot(e, t, unit) {
    const on = attackersOf(t);
    const n = on.length, k = Math.max(0, on.indexOf(e.id));
    const r = reachOf(e, t) * (unit?.projectile ? 0.95 : 0.8), a = Math.atan2(e.z - t.z, e.x - t.x) + (n > 1 ? (k - (n - 1) / 2) * 0.9 : 0);   // ranged stop at 95% of their reach (2026-12-01; was 80% for all)
    const spot = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r];
    return t.place === 'street' ? nav.nearestFree(...spot) || [t.x, t.z] : spot;
  }

  // Swings in progress: land the hit on the strike tick (if the target is still in reach), end the swing
  function swingStep(e, unit) {
    if (stunned(e, state.tick)) { delete e.swing; e.anim = 'idle'; return true; }
    const w = e.swing;
    if (!w) return false;
    // a melee swing at a target that runs on (a fleeing deer, a mounted hero riding alongside; 2026-11-26) keeps after it
    // through the wind-up, so the strike lands if the attacker keeps pace; before, he stood still and the target was out of reach
    if (w.chase && !unit.projectile && state.tick <= w.strike) {
      const t = state.entities[w.target];
      if (t && t.place === e.place && Math.hypot(t.x - e.x, t.z - e.z) > reachOf(e, t) * 0.8 && moveTo(e, unit, t.x, t.z, false)) e.anim = 'attack';
    }
    if (state.tick === w.strike) {
      const t = state.entities[w.target];
      // a chase swing that started in reach lands even if the target ran a step out during the wind-up (2026-11-26: "it should hit")
      const slack = w.chase && !unit.projectile ? CHASE_SLACK : 0.6;
      if (t && attackAllowed(e, t) && sees(e, t) && Math.hypot(t.x - e.x, t.z - e.z) <= reachOf(e, t) + slack && (!unit.projectile||clearShot(e,t))) {
        if(unit.projectile){launch(e,t,unit);}
        else {
        const dodge = stats.evade ? stats.evade(e, t) : stats.dodgeChance(t);
        if (dodge && rng() < dodge) {
          stealth.reveal(e, true); // attempting an attack still consumes the attacker's veil
          state.dodges.push({ a: e.id, t: t.id, x: t.x, z: t.z });
        } else {
          const crit = rng() < stats.criticalChance(e);
          const damage = Math.round(stats.damage(e) * (crit ? unit.critMultiplier || 2 : 1));
          hit(e, t, damage, crit);
          kuroda.weaponHit(e, t, damage);
        }
        }
      }
    }
    if (state.tick >= w.start + w.len) { delete e.swing; return false; }
    e.anim = 'attack';
    return true;
  }

  // Small seeded random numbers, so a game replays the same way from the same seed
  let seed = (options.seed ?? 12345) >>> 0;
  function rng() {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let x = seed;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  }

  // Heat: a number per clan for trouble caused in the street (townsfolk hurt or killed),
  // cooling by 1 every heatCoolSeconds. Nothing reacts to it yet.
  // state.heatGains = this tick's rises ({ clan, amount, reason }), for the heat pop-ups
  // c.infamy = lifetime heat (stand-in until the infamy board); the top-infamy clan gains more (police.heatScale)
  function addHeat(owner, n, reason, scale = true) {
    const c = state.clans?.[owner];
    if (!c || !n) return;
    c.infamy = (c.infamy || 0) + n;
    n = Math.round(n * (scale ? police?.heatScale(owner) ?? 1 : 1));
    c.heat = (c.heat || 0) + n;
    state.heatGains.push({ clan: owner, amount: n, reason });
  }
  function coolHeat() {
    const every = secs(units?.rules?.heatCoolSeconds || 10);
    if (!state.clans) return;
    // laying low: with the boss inside the hideout heat cools heatCoolFactor times as fast
    const f = units?.rules?.hideout?.heatCoolFactor ?? 1, fast = Math.max(1, Math.round(every / f));
    for (const c of Object.values(state.clans)) {
      if (!(c.heat > 0)) continue;
      const boss = Object.values(state.entities).find(e => e.owner === c.id && e.type === 'hero');
      // in your own territory it cools every territory.heatCoolSeconds (sim/territory.js)
      const turf = territory.inOwn(boss) ? Math.max(1, Math.min(every, secs(territory.rules.heatCoolSeconds))) : every;
      if (state.tick % (atHome(boss) ? Math.min(fast, turf) : turf) === 0) c.heat = Math.max(0, c.heat - 1);
    }
  }

  // how a hit's number was made, for the combat log (src/combat_log.js): weapon base, the attacker's factors, then what the
  // blow itself added (a critical or an ability's multiplier) as the rest of the number that arrived here
  function hitWhy(a, t, damage, crit, kind) {
    if (!a || !stats.damageParts) return null;
    const p = stats.damageParts(a), full = p.base * p.mods.reduce((m, [, f]) => m * f, 1), mods = p.mods.slice();
    if (!(p.base > 0)) return { base: damage, mods };
    const rest = Math.round(damage / full * 100) / 100;
    if (Math.abs(rest - 1) > 0.01) mods.push([crit ? 'Critical' : kind ? String(kind).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() : 'This blow', rest]);
    return { base: p.base, mods };
  }
  function hit(a, t, damage, crit = false, kind = null) {
    if(t.shopkeeper||t.animal||t.untouchable||charmProtected(a,t,state))return;   // town dogs can't be hit either (sim/civilians.js); nor a rail repair crew (train robbery R1)
    if ((t.garrison || t.aboard || t.ship) && shelter(t, damage, a)) return;   // ships S4: a hit on a ship goes to its hull (sim/frontier/ships.js)   // inside a stockade, an omnibus or a rickshaw: it takes the hit (2026-11-06; vehicles fixed 2026-11-09)
    // Assassinate's explicit current-health rule stays exact inside a formation.
    const why = hitWhy(a, t, damage, crit, kind);   // the combat log's breakdown; read-only, changes no number
    { const amb = stealth.ambush?.(a, t); if (amb) { damage = Math.round(damage * amb); why?.mods.push(['Ambush', amb]); } }   // a kunoichi's first hit from hiding (war checkpoint 7-5)
    if (kind !== 'assassinate') { damage = Math.round(damage * stats.damageTaken(t)); if (why) why.mods.push(...stats.takenParts(t)); }
    stealth.reveal(a, true); stealth.reveal(t);   // outgoing hits consume the smoke veil; incoming hits cannot reveal it
    t.hp = Math.max(0, t.hp - damage);
    t.hitAt = state.tick; a.struckAt = state.tick;   // struckAt: Unstuck waits after a fight (sim/unstuck.js)
    contracts?.interruptScrub(t);
    diversion.interrupted(t);
    rifleman.interrupted(t);
    t.hitBy = { id: a.id, tick: state.tick };   // a hero only swings back at whoever hit him (below)
    if (damage > 0) kuroda.damaged(t, a);
    delete t.execute;                // a hit breaks an execute channel
    // this tick's hits, for damage numbers and effects (cleared every tick)
    state.hits.push({ a: a.id, t: t.id, damage, crit, kill: t.hp <= 0, x: t.x, z: t.z, dir: a.dir, weapon: a.model, ...(kind ? { kind } : {}), ...(why ? { why: { base: why.base, mods: why.mods.filter(m => m[1] !== 1) } } : {}) });
    // Red Lantern: heal part of the damage dealt
    const steal = stats.lifesteal(a);
    if (steal && !a.dead && a.maxHp) a.hp = Math.min(a.maxHp, a.hp + damage * steal);
    // townsfolk out on the island raise no city heat: the city police stop at the gate (2026-11-08, heat climbed
    // to 1487 from frontier fights; frontier heat is a later phase)
    if (civ(t) && t.place !== 'world') addHeat(a.owner, heatFor('hit'), 'Assault');
    if (civ(t) && t.place !== 'world' && t.hp <= 0) addHeat(a.owner, heatFor('down'), 'Townsperson beaten down');
    if (civ(t)) police?.witnessAssault(a, t);
    if (wild(t)) bandits.provoke(t, a.owner);
    if (cop(a)) t.copHitAt = state.tick;     // the police box won't take a bribe right after (sim/police.js)
    // who fought where, for the police (a patrol goes to a clan's last fight, and for units seen fighting)
    if (state.clans?.[a.owner]) {
      a.foughtAt = state.tick;
      if (a.place === 'street') state.clans[a.owner].lastFight = { x: a.x, z: a.z, tick: state.tick };
      // officers defending a business you attack (e.wave) give attack.hitHeat instead: the attack already costs heat when won
      if (cop(t)) { addHeat(a.owner, t.wave ? units?.rules?.attack?.hitHeat ?? 0 : police.rules.hitPoliceHeat, 'Assaulting police'); police.provoke(t, a.owner); }
    }
    if (t.hp > 0) return;
    if (t.type === 'hero') {
      delete t.assistCrew;
      for (const u of Object.values(state.entities)) if (u.owner === t.owner && u.order?.kind === 'follow' && u.order.target === t.id) {
        u.order = { kind: 'move', x: u.x, z: u.z, arrived: true };
        delete paths[u.id];
      }
    }
    delete t.swing;
    delete t.dash;
    delete t.buffs;
    kuroda.cancel(t);
    delete paths[t.id];
    delete fight[t.id];
    t.anim = 'death';
    // Bandits leave their money on the body for whoever loots it.
    if (wild(t)) { onDefeat(a,t); t.dead = true; t.diedAt = state.tick; bandits.killed(a, t); return; }
    // an officer knocked out is taken away (the HQ sends another)
    if (cop(t)) { t.dead = true; t.diedAt = state.tick; police.knockedOut(t); return; }
    // house guards (sim/businesses.js) die outright; the business sends a new one later
    if (t.guard || t.type === 'settler' || t.warTroop || t.worker) { t.dead = true; t.diedAt = state.tick; return; }   // settlers who fall are gone for good (frontier E1); a frontier worker too, and he falls and lies there like the rest (2026-11-13)
    // crew go down, not dead: an enemy can finish them with an execute (see executeStep)
    if (t.type !== 'hero') { t.downed = true; t.downedAt = state.tick; leader.downed(a, t); return; }
    // the police knock the hero down instead, and an officer arrests him (a channel only his crew can break)
    state.news.push({ kind: 'bossDown', clan: t.owner, hero: t.id, by: a.owner || null, x: t.x, z: t.z });
    if (cop(a) && police) { t.downed = true; t.downedAt = state.tick; return; }
    onDefeat(a,t);
    rewards.leaderDown(a, t);
    leader.downed(a, t);
    t.dead = true;
    t.anim = 'death';
    t.diedAt = state.tick;
    delete paths[t.id];
    delete fight[t.id];
  }

  // Downed units remain executable/arrestable for the configured window. An
  // already-started execution or arrest may finish before the body is carried.
  function carryOffDowned() {
    const r = units?.rules || {};
    for (const e of Object.values(state.entities)) {
      if (!e.downed || e.dead) continue;
      e.downedAt ??= state.tick;
      if (knockouts?.holds(e)) continue;   // a player's crew down on the island lie there 45 s, or until Release or a revive (sim/knockouts.js)
      if (!e.released && state.tick - e.downedAt < secs(r.downedMinSeconds ?? 20)) continue;
      if (Object.values(state.entities).some(o => o.execute?.target === e.id && Number.isFinite(o.execute.start))) continue;
      // a hero the police knocked down but nobody arrested: knocked out as usual (up at the clinic)
      if (e.type === 'hero') { delete e.downed; e.dead = true; e.diedAt = state.tick; continue; }
      if (!civ(e) && !clans?.carryOff(e)) continue;      // townsfolk are helped home (sim/civilians.js sends a new one out later)
      delete state.entities[e.id];
      delete intents[e.id];
      for (const u of Object.values(state.entities)) if (u.order?.target === e.id && u.order.kind === 'attack') endAttack(u);
    }
  }
  return { addHeat, anchorOf, carryOffDowned, coolHeat, crewTarget, endAttack, engage, hit, nearestEnemy, resumable, rng, setAssistCrew, swingStep, syncCrewAttacks, projectileTick,
    saveState: () => ({ seed }), loadState: d => { if (d) seed = d.seed; } };
}
