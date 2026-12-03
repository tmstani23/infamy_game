// Walk into range for an asked-for special (2026-12-03): when the player casts a crew or troop special at a
// target or spot that is out of the caster's range, the caster (the nearest ready one, sim/special_cast.js, one press
// one caster) runs up and casts as soon as it is in range: at its longest range for a ranged ability, in close for a
// short one. Any other order to that unit (move, attack, stop, follow...) calls the walk off (sim/crew_orders.js).
// While it walks it does nothing else: no auto attacks, no auto casts (special_cast.js castWanted/autoOn).
// Rules only: no DOM, no randomness.
import { CAST_WAIT_TICKS } from './special_cast.js';
import { DIVERSION } from './diversion.js';
import { RIFLE } from './rifleman.js';

export const CAST_WALK = { snap: 4, margin: 0.4, maxTicks: 600 };   // snap: an enemy this near the click is the target; margin: stop this far inside the range; maxTicks: 30 s at most

// the range each targeted special is cast from (null: it walks on its own already, or has no spot)
export function castRangeOf(ability, unit) {
  switch (ability) {
    case 'charm': return DIVERSION.radius;
    case 'aimed': return unit?.rifle?.range ?? RIFLE.range;
    case 'dogs': return unit?.dogs?.castRange ?? unit?.dogs?.range ?? null;
    case 'firebomb': return unit?.bomb?.range ?? null;
    case 'gatling': return unit?.gatling?.range ?? null;
    default: return null;   // taunt (around himself), hamstring (an attack order walks him), ship guns and Board (ships.js)
  }
}

// abilities that need a clear line of fire as well (walls and buildings stop them): he keeps walking until he has one
const NEEDS_LINE = new Set(['aimed', 'gatling', 'charm']);

export function createCastWalk({ state, moveTo, paths, foe = () => false, structureAt = () => null, clearLine = () => true }) {
  // where the caster must get within range of: the enemy nearest the click (within snap), an enemy structure under it, else the spot
  function goal(e, req) {
    let best = null, bd = CAST_WALK.snap;
    for (const t of Object.values(state.entities)) {
      if (t.place !== e.place || !foe(e, t)) continue;
      const d = Math.hypot(t.x - req.x, t.z - req.z);
      if (d < bd) { bd = d; best = t; }
    }
    if (best) return { x: best.x, z: best.z, r: 0 };
    const st = req.ability === 'firebomb' ? structureAt(e, req.x, req.z) : null;
    return st ? { x: st.x, z: st.z, r: st.r ?? 0 } : { x: req.x, z: req.z, r: 0 };
  }
  // true: the unit is walking to cast and its tick is done
  function step(e, unit) {
    const req = e.castReq, now = state.tick ?? 0;
    if (!req || !Number.isFinite(req.x) || req.until <= now) return false;
    const range = castRangeOf(req.ability, unit);
    if (!range) return false;
    const g = goal(e, req), d = Math.hypot(g.x - e.x, g.z - e.z) - g.r;
    if (d <= Math.max(0.5, range - CAST_WALK.margin) && (!NEEDS_LINE.has(req.ability) || clearLine(e, g))) {
      if (req.walking) {   // there: stop and let the ability cast this tick
        delete req.walking; delete paths[e.id];
        // a unit that was standing somewhere stays where it cast; a follow, duty or attack order goes on after
        if (['move', 'attackmove'].includes(e.order?.kind) && !e.order.duty) e.order = { kind: 'move', x: e.x, z: e.z, arrived: true };
        e.anim = 'idle';
      }
      return false;
    }
    req.walkFrom ??= now;
    if (now - req.walkFrom > CAST_WALK.maxTicks || !moveTo(e, unit, g.x, g.z, false)) { delete e.castReq; delete paths[e.id]; e.anim = 'idle'; return false; }
    req.walking = true;
    req.until = now + CAST_WAIT_TICKS;   // the asked cast waits while it walks
    delete e.swing; delete e.attackTarget;
    return true;
  }
  return { step };
}
