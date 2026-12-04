// Frontier hub (frontier plan F2.3). Owns the frontier world records (world.js) and the F2 rule
// modules, and is what sim/game.js talks to: tick() once per sim tick, command(e, c) for
// { type: 'frontier' } commands. The economy runs only every data.cadenceTicks sim ticks;
// state.frontier.econTick counts economy ticks. All state lives in state.frontier (plain data).
// Later F2 steps add their module to `modules` below; each may define econTick(ctx) and
// command(e, c, ctx) (ctx = { state, data, world }) and returns true when it handled the command.
import { createFrontierWorld } from './world.js';
import { createEconomy } from './economy.js';
import { createConstruction } from './construction.js';
import { createGovernor } from './governor.js';
import { createCommands } from './commands.js';
import { createAlerts } from './alerts.js';
import { createFounding } from './founding.js';
import { createCampaignZones } from '../campaign_zones.js';
import { createRivalCampaign } from './rival_campaign.js';
import { ensureGrid, townBlockersIn, townBlockersTick, townBlockersVersion } from './town_grid.js';
import { createGarrison } from './garrison.js';
import { createInfirmary } from './infirmary.js';
import { createStable } from './stable.js';
import { createRail } from './rail.js';
import { createShipments } from './shipments.js';
import { livingWorldUnits } from './building_safety.js';
import { createPlacement } from './placement.js';
import { createZones } from './zones.js';
import { createWorkers, ensureWorkers } from './workers.js';
import { createArrivals } from './arrivals.js';
import { createTownsfolk } from './townsfolk.js';
import { createWar } from './war.js';
import { createStructures } from './structures.js';
import { createWarMorale } from './war_morale.js';
import { createWarEnd } from './war_end.js';
import { createWarTerms } from './war_terms.js';
import { createWarOutcomes } from './war_outcomes.js';
import { createEmptyTowns } from './empty_towns.js';
import { createWarGeneral } from './war_general.js';
import { createSwingBridges } from './swing_bridges.js';

import { logAct, generalLine } from './action_log.js';
export function createFrontier({ state, data, world: worldData = null, spotData = null, spotRules = null, removeUnit = () => {}, capitalYard = null, civilians = null, dayTicks = 12000 }) {
  let world = createFrontierWorld({ state, data });
  const cadence = Math.max(1, data.cadenceTicks || 20);
  const ctx = { state, data, world };
  let runtime=null, recovered=null;
  // A save from before the frontier existed has no state.frontier: loading it deletes ours, so
  // rebuild fresh records from the data (save.js patch keeps the object when the save has one).
  function ensure() {
    if (state.frontier !== world.frontier) ctx.world = world = createFrontierWorld({ state, data });
    // L3.1: every positioned town gets its grid (old saves and addTown towns migrate here; spiral slots become grid cells)
    for (const s of Object.values(state.frontier.settlements)) {
      if (!s.grid) ensureGrid(s, worldData, data); ensureWorkers(s);
      if(s.founded!==undefined)s.roadReserve ??= data.townGrid?.hallRoadReserve || 0;
    }
    return world;
  }
  // modules follow the current world records even after a save load swaps them (ensure)
  const live = new Proxy({}, { get: (_, k) => ensure()[k] });
  const workers = createWorkers({state,data,world:live,spotData,spotRules});
  const zones = createZones({ state, data, world: live,resourceIndex:workers.index });
  const trade = {};   // C4 Influence hooks (export price, trade volume), filled by attach()
  const economy = createEconomy({ state, data, world: live, zones, workers, trade });
  const construction = createConstruction({ state, data, world: live,resourceIndex:workers.index });
  const shipRef = {};   // filled once shipments exist (the rail clerk)
  const governor = createGovernor({ state, data, world: live, economy, construction, zones, workers, placement: () => placement, ship: shipRef, spotRules });
  const modules = [{ name: 'workers', workers, econTick: () => workers.econTick() }, { name: 'economy', econTick: () => economy.run() }, { name: 'construction', econTick: () => construction.run() },
    { name: 'governor', econTick: () => governor.run() }, { name: 'alerts', econTick: () => alerts.econTick() }];
  const alerts = createAlerts({ state, data });
  const arrivals = createArrivals({ state, data });
  const townsfolk = createTownsfolk({ state, data, civilians });   // 2026-11-07: citizens wandering your towns in peacetime
  // Z2 (2026-11-19): the campaign zones (who has towns where, the two towns a zone cap) and the rivals' campaign
  const campaignZones = data.campaignZones ? createCampaignZones({ rules: data.campaignZones, world: worldData, settlements: () => state.frontier?.settlements, isClan: id => !!state.clans?.[id] }) : null;
  const founding = data.founding ? createFounding({ state, data, world: worldData, removeUnit, resourceIndex:workers.index, zones: campaignZones }) : null;
  const rivalCampaign = campaignZones && founding ? createRivalCampaign({ state, data, worldData, zones: campaignZones, founding, world: () => live, construction, dayTicks }) : null;
  const placement = createPlacement({ state, data, world: live, construction, resourceIndex:workers.index, worldData });
  modules.push({ name: 'placement', placement }, { name: 'zones', zones });
  const commandHooks = {};   // .rail once it exists (a removed station tears up its lines)
  const commands = createCommands({ state, data, world: live, economy, construction, governor, founding, worldData, placement, zones, workers, hooks: commandHooks });
  const garrison = createGarrison({ state, data, world: live, dismount: e => runtime?.dismount?.(e), atWar: (clan, s) => { const w = war.warOn(s.id); return !!w && w.attacker === clan; } });
  const infirmary = createInfirmary({ state, data });   // 2026-11-06: heals nearby units, revives the island's fallen
  const stable = createStable({ state, data, world: live, capitalYard });   // capitalYard: the island side of the city gate (the capital stable)   // 2026-11-06: horses and omnibuses, made by hand
  modules.push({ name: 'garrison', command: (e, c) => garrison.command(e, c) });
  modules.push({ name: 'stable', command: (e, c) => stable.command(e, c) });
  const rail = createRail({ state, data, world: live, worldData, stable, dayTicks });   // train plan: railway links between stations
  commandHooks.rail = rail;
  modules.push({ name: 'rail', rail, econTick: () => rail.econTick(), command: (e, c) => rail.command(e, c) });
  const shipments = createShipments({ state, data, world: live, dayTicks });   // rail shipments S1: orders, keep amounts, reserved stock
  rail.setShipping(shipments.arrive, shipments.load, shipments.tearDown, shipments.trainGone, shipments.campCut);
  shipRef.clerk = shipments.clerk;
  modules.push({ name: 'shipments', shipments, econTick: () => shipments.econTick(), command: (e, c) => shipments.command(e, c) });
  const war = createWar({ state, data, world: live, worldData, resourceIndex: workers.index, dayTicks, zones: campaignZones });   // F6 checkpoint 1: war records, planting the banner declares war
  modules.push({ name: 'war', war, econTick: () => war.econTick(), command: (e, c) => war.command(e, c) });
  rail.setRobbery({ war: () => war, shipments: () => shipments, world: () => live });   // train robbery: guards' armory, the loot, cashing chests
  zones.setFrozen(s => !!war.warOn(s.id));   // 7c: zone cells do not grow or grow back while a war is on the town
  const swing = createSwingBridges({ state, data, worldData, war: () => war, areas: () => runtime?.areas });   // P7: road bridges that swing open for big ships
  modules.push({ name: 'swing', swing, command: (e, c) => swing.command(e, c) });
  const structures = createStructures({ state, data, world: live, war, garrison, workers, bridges: swing });   // F6 checkpoint 6: structure health, attacks, ruins
  modules.push({ name: 'hallShelter', command: (e, c) => structures.shelterCommand(e, c) });   // 2026-11-19: workers into the town hall by hand
  const warMorale = createWarMorale({ state, data, war });   // F6 checkpoint 8a-1: the morale bar of each side of a war
  const warEnd = createWarEnd({ state, data, war, world: live, morale: warMorale, garrison });   // F6 checkpoint 8a-3: the hall channel and the end of a war
  const warOutcomes = createWarOutcomes({ state, data, war, world: live, rail, garrison });
  warEnd.setOutcomes(warOutcomes);   // 8a-4: capture, sack, burn
  const emptyTowns = campaignZones ? createEmptyTowns({ state, data, world: live, zones: campaignZones, hallPoint: (w, side) => warEnd.hallPoint(w, side), dayTicks }) : null;   // Z6d: a fallen clan's towns, claimed or left to decay
  if (emptyTowns) modules.push({ name: 'emptyTowns', emptyTowns, command: (e, c) => emptyTowns.command(e, c) });
  modules.push({ name: 'warEnd', warEnd, command: (e, c) => warEnd.command(e, c) });
  const warGeneral = createWarGeneral({ state, data, war, dayTicks }); war.setGeneral(warGeneral);   // F6 checkpoint 8d: the bot general (strategy, who runs a side, the keep line)
  modules.push({ name: 'warGeneral', warGeneral, command: (e, c) => warGeneral.command(e, c) });
  const warTerms = createWarTerms({ state, data, war, world: live, morale: warMorale, warEnd, general: warGeneral });   // F6 checkpoint 8c: surrender and terms
  modules.push({ name: 'warTerms', warTerms, command: (e, c) => warTerms.command(e, c) });
  garrison.setStructures(structures); war.setGarrison(garrison);   // 7c-3b: garrisons in houses, workshops and farmhouses
  modules.push({ name: 'commands', command: (e, c) => commands.command(e, c) });   // F2.4+ economy modules, run in this order each economy tick

  // collision checkpoint 5b: a unit standing where a house grows or a war camp building is finished steps to the
  // nearest open ground (checked only when something solid appears or goes)
  let nudgedAt=-1,nudgedFor=null;
  function nudgeOut() {
    const v=townBlockersVersion(state.frontier,data);
    if(v===nudgedAt && nudgedFor===state.frontier)return;
    nudgedAt=v;nudgedFor=state.frontier;
    const solid=(x,z,pad=0)=>townBlockersIn(state.frontier,x-pad,z-pad,x+pad,z+pad,data).length>0;
    for(const e of livingWorldUnits(state)) {
      if(e.garrison || e.worker || e.cart || e.townsfolk || !solid(e.x,e.z))continue;   // workers, carts and townsfolk follow their own routes
      search: for(let r=0.5;r<=20;r+=0.5)for(let k=0;k<16;k++) {
        const x=e.x+Math.cos(k*Math.PI/8)*r,z=e.z+Math.sin(k*Math.PI/8)*r;
        if(solid(x,z,0.4) || runtime?.areas && runtime.areas.nav?.free && !runtime.areas.nav.free(x,z))continue;
        e.x=x;e.z=z;
        for(const s of Object.values(state.frontier.settlements)){const w=s.workers?.find(w=>w.entity===e.id);if(w){w.departure=[x,z];delete w.retryAt;}}
        break search;
      }
    }
  }
  function tick() {
    townBlockersTick();
    ensure();
    nudgeOut();
    // Older collision checkpoints could save a unit inside a finished hall. Repair only
    // actual overlap once on load; use the same terrain-aware navigation as worker trips.
    if(runtime?.areas && recovered!==state.frontier) {
      recovered=state.frontier;
      for(const e of livingWorldUnits(state))if(townBlockersIn(state.frontier,e.x,e.z,e.x,e.z).length) {
        const route=runtime.areas.nav.workerPath(e.x,e.z,e.x,e.z),point=route?.at(-1);
        if(point && !townBlockersIn(state.frontier,...point,...point).length) {
          [e.x,e.z]=point;
          for(const s of Object.values(state.frontier.settlements)) {
            const w=s.workers?.find(w=>w.entity===e.id);if(w){w.departure=[...point];delete w.retryAt;}
          }
        }
      }
    }
    commands.clearOldReceipts();   // receipts live one tick
    world.syncCapital();           // the capital's ryo mirrors the clan treasury
    garrison.tick();               // stockade garrison: sheltered units stand at the stockade
    infirmary.tick();              // units near their own infirmary heal faster
    stable.tick();                 // the stable's production bar
    rail.tick();                   // the rail gang at each railhead
    workers.tick();                // integer sim ticks, independent of economy cadence and the camera
    war.tick();                    // F6: camp training queues
    swing.tick();                  // P7: swing bridges turn, winches, the water grid under open decks
    structures.tick();             // F6: fires on torched structures
    warMorale.tick();              // F6 8a: morale drops as counted buildings fall
    warEnd.tick();                 // F6 8a: hall channels, the end of a war, routed troops
    warTerms.tick();               // F6 8c: surrender, offers, answers and the bots' part in them
    emptyTowns?.tick();            // Z6d: claims on empty towns, and unclaimed ones decay
    rivalCampaign?.tick();         // Z2: rival settlers on their way to a new town
    arrivals.tick();               // B7: cosmetic newcomers walking in, level-up effects
    townsfolk.tick();              // townsfolk wander the town by day, go in at night or when enemies come
    // keyed off state.tick (not a counter of our own), so a loaded save keeps the same rhythm
    if ((state.tick ?? 0) % cadence !== cadence - 1) return;
    state.frontier.econTick++;
    for (const m of modules) m.econTick?.(ctx);
  }

  // [{ id, type: 'frontier', action, ... }] from a player, bot or governor (same path for all)
  function command(e, c) {
    ensure();
    const fr = state.frontier, seq = fr?.receiptSeq || 0;
    for (const m of modules) if (m.command?.(e, c, ctx)) { if (c.by === 'general') logGeneral(c, seq); return true; }
    return false;
  }
  // the general's log (action_log.js): a command of his that went through
  function logGeneral(c, seq) {
    const r = (state.frontier?.receipts || []).find(x => x.seq > seq && x.action === c.action);
    if (!r?.ok) return;
    const w = c.war ? state.frontier.wars?.list?.[c.war] : null, s = !w ? state.frontier.settlements?.[c.town ?? c.settlement] : null;
    const line = generalLine(c, s, w); if (line) logAct(state, data, w || s, 'general', ...line);
  }

  function attach(services) {runtime=services;Object.assign(trade,services.trade||{});workers.attach(services);arrivals.attach(services);townsfolk.attach(services);rail.attach(services);founding?.attach(services);rivalCampaign?.attach(services);war.attach(services);structures.attach(services);warEnd.attach(services);warTerms.attach(services);warOutcomes.attach(services);}
  return { get world() { return ensure(); }, tick, command, modules, data, founding, campaignZones, rivalCampaign, warOutcomes, emptyTowns, clanOut: (clan, by) => warOutcomes.clanOut(clan, by), garrison, infirmary, stable, rail, shipments, war, structures, warMorale, warEnd, warTerms, warGeneral, swing, attach };
}
