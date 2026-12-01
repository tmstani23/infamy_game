import { canInteract } from './interactions.js';
import { noticeFor } from './util.js';

import { INVENTORY_SLOTS, EQUIPMENT_SLOTS, CURRENT_ITEM_IDS, ITEMS } from './gear_catalog.js';
export { INVENTORY_SLOTS, EQUIPMENT_SLOTS, ITEMS };
export function gearMultiplier(e, key) {
  if (e?.type !== 'hero') return 1;
  return EQUIPMENT_SLOTS.reduce((n, slot) => n * (ITEMS[e.equipment?.[slot]]?.slot === slot ? ITEMS[e.equipment[slot]].modifiers[key] ?? 1 : 1), 1);
}
export function gearSources(e, key) {
  if (e?.type !== 'hero') return [];
  return EQUIPMENT_SLOTS.flatMap(slot => {
    const item = ITEMS[e.equipment?.[slot]], value = item?.slot === slot ? item.modifiers[key] : null;
    return value == null ? [] : [`${item.name} ×${value}`];
  });
}
export function gearFlat(e,key) {
  if(e?.type!=='hero')return 0;
  return EQUIPMENT_SLOTS.reduce((n,s)=>n+(ITEMS[e.equipment?.[s]]?.modifiers[key]||0),0);
}
export function createInventory({state,baseHp}) {
  const say = noticeFor(state);
  const atHQ = e => !!e && e.place !== 'street' && Object.values(state.businesses).some(b => b.hideout === e.owner && b.owner === e.owner && b.room === e.place);
  function initialize(e) {
    const clan = state.clans[e.owner];
    if (e.type !== 'hero' || !clan) return;
    // Clan storage survives recovery. Heroes start with no gear (2026-11-01): buy it or win it.
    clan.inventory ||= { bag: Array(INVENTORY_SLOTS).fill(null),
      stash: Array(INVENTORY_SLOTS).fill(null), equipment: Object.fromEntries(EQUIPMENT_SLOTS.map(s => [s, null])) };
    for (const s of EQUIPMENT_SLOTS) if (!(s in clan.inventory.equipment)) clan.inventory.equipment[s] = null;   // a save from before the Relic slot
    grow(clan.inventory);
    e.equipment = clan.inventory.equipment;
  }
  // a save from when the bag and stash held 12: the lists grow to today's size, nothing moves
  const grow = inv => { for (const k of ['bag', 'stash']) { inv[k] ||= []; while (inv[k].length < INVENTORY_SLOTS) inv[k].push(null); } };
  const status = e => ({ atHQ: atHQ(e), available: canInteract(e) && e.type === 'hero', ...state.clans[e?.owner]?.inventory });
  function command(e, c) {
    if (!canInteract(e) || e.type !== 'hero') return;
    const clan = state.clans[e.owner], inv = clan?.inventory;
    if (!inv) return;
    if (c.action === 'unequip') {
      if (!EQUIPMENT_SLOTS.includes(c.slot) || !inv.equipment[c.slot]) return;
      const empty = inv.bag.indexOf(null);
      if (empty < 0) return say(clan, 'Personal inventory is full');
      inv.bag[empty] = inv.equipment[c.slot]; inv.equipment[c.slot] = null;
    } else {
      const index = c.index;
      if (!Number.isInteger(index) || index < 0 || index >= INVENTORY_SLOTS) return;
      if (c.action === 'equip') {
        const item = ITEMS[inv.bag[index]]; if (!item) return;
        const old = inv.equipment[item.slot]; inv.equipment[item.slot] = inv.bag[index]; inv.bag[index] = old;
      } else if (['deposit', 'withdraw'].includes(c.action)) {
        if (!atHQ(e)) return say(clan, 'Visit your HQ to use its stash');
        const [from, to] = c.action === 'deposit' ? [inv.bag, inv.stash] : [inv.stash, inv.bag];
        if (!from[index]) return;
        const empty = to.indexOf(null);
        if (empty < 0) return say(clan, c.action === 'deposit' ? 'HQ stash is full' : 'Personal inventory is full');
        to[empty] = from[index]; from[index] = null;
      } else return;
    }
    e.equipment = inv.equipment;
    if(baseHp){e.maxHp=baseHp(e)+gearFlat(e,'maxHpFlat');e.hp=Math.min(e.hp,e.maxHp);}
  }
  // after a load (sim/save.js): each hero's equipment is its clan inventory's own object again
  function relink() {
    for (const e of Object.values(state.entities)) { const inv = state.clans[e.owner]?.inventory; if (e.type === 'hero' && inv) { grow(inv); for (const s of EQUIPMENT_SLOTS) if (!(s in inv.equipment)) inv.equipment[s] = null; e.equipment = inv.equipment; } }
  }
  return { initialize, command, status, atHQ, relink };
}
