// Cannonballs on troops (2026-12-04, thread "Raise cannon damage to infantry"). Before: a ball fired at a troop
// always reached it and did unitShare (half) of its damage to that one troop. Now a ball fired at a troop (not a ship
// or a siege gun; those keep the old hit) flies to a spot: where the troop stood when it fired, scattered by up to
// scatterNear (point blank) to scatterFar (at the gun's full range). When it lands, the nearest enemy within hitZone of
// the spot (edge of its body) takes troopShare of the ball's damage, and every other enemy within splashRadius takes
// splashShare of it. Never the shooter's own side. Numbers: frontier.json war.cannonBall. Used by the field and wooden
// cannons (sim/combat.js), cannon towers (sim/frontier/structures.js) and aimed ship cannons (sim/frontier/ships.js).

// a landing spot for a ball aimed at (to) from (from); range = the gun's range; rng = the game's seeded random numbers
export function scatterSpot(cfg, from, to, range, rng) {
  const near = cfg?.scatterNear ?? 0, far = cfg?.scatterFar ?? 0;
  const d = Math.hypot(to.x - from.x, to.z - from.z), k = range > 0 ? Math.min(1, Math.max(0, d / range)) : 1;
  const R = near + (far - near) * k;
  if (!(R > 0) || !rng) return { x: to.x, z: to.z };
  const ang = rng() * Math.PI * 2, r = R * rng();
  return { x: to.x + Math.cos(ang) * r, z: to.z + Math.sin(ang) * r };
}

// a ball lands at (x, z): foe(e) says who may be hit (an enemy body that can take a hit), radiusOf(e) its body radius,
// hit(t, damage) deals it. Returns the number of bodies hit (0 = a clean miss).
export function landBall({ state, cfg, x, z, place = 'world', damage, foe, radiusOf, hit }) {
  const zone = cfg?.hitZone ?? 1.5, splash = cfg?.splashRadius ?? 0, near = [];
  let direct = null, dd = Infinity;
  for (const e of Object.values(state.entities)) {
    if (e.place !== place || e.dead || e.downed || !foe(e)) continue;
    const d = Math.hypot(e.x - x, e.z - z) - (radiusOf(e) ?? 0.5);
    if (d > Math.max(zone, splash)) continue;
    near.push(e);
    if (d <= zone && (d < dd || (d === dd && direct && e.id < direct.id))) { direct = e; dd = d; }
  }
  let n = 0;
  if (direct) { hit(direct, Math.round(damage * (cfg?.troopShare ?? 1))); n++; }
  const part = Math.round(damage * (cfg?.splashShare ?? 0));
  if (part > 0) for (const e of near) {
    if (e === direct || e.dead || e.downed) continue;
    if (Math.hypot(e.x - x, e.z - z) - (radiusOf(e) ?? 0.5) > splash) continue;
    hit(e, part); n++;
  }
  return n;
}
