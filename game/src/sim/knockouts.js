// Frontier knockouts (fix list group E 2026-11-30): a player's hero or crew knocked out on the island lies where they
// fell for rules.knockout.seconds (45) instead of being taken away at once. The hero's bar shows the countdown and a
// Release button; Release or the clock running out sends them where they went before (the hero up at the nearest town hall,
// crew round at a town or the capital, sim/island_respawn.js and clans.carryOff). While they lie there:
//   - Shift + right-click a downed ally (crew_input.js) sends the selected crew, or the hero, to revive them: walk over,
//     kneel reviveSeconds (5), and they get up with reviveHp (30%) of their health. Any hit on the reviver or the
//     one being revived breaks it off. A revive under way when the clock runs out still finishes (2026-11-30).
//   - Crew out of combat (no enemy within calmRange, not hit for calmSeconds) revive the hero and each other on their own.
//   - Enemies can still finish a downed crew member (execute), as before.
// The hero lying there keeps the island awake around him (sim/areas.js), so bosses, bandits and animals stay and go on
// with what they were doing (fix list: they used to vanish the moment he fell). Bots keep the old rules.
// Down state: a hero is e.dead with diedAt; crew are e.downed with downedAt. e.ko = { until } marks a held knockout.
export function createKnockouts({ state, rules = {}, tickRate = 20, moveTo, nearestEnemy, say = () => {}, dismount = () => {} }) {
  const R = { seconds: 45, reviveSeconds: 5, reviveHp: 0.3, reach: 1.6, autoRange: 20, calmRange: 12, calmSeconds: 5, ...(rules || {}) };
  const ticks = s => Math.round(s * tickRate);
  const down = e => !!e && (e.type === 'hero' ? !!e.dead : !!e.downed && !e.dead);
  const player = e => { const c = state.clans?.[e?.owner]; return !!c && !c.bot; };
  // who this applies to: a player's hero or crew on the island (not war troops, guards, workers or settlers, who fall for good)
  const applies = e => !!e && e.place === 'world' && player(e) && (e.type === 'hero' || (!e.warTroop && !e.guard && !e.worker && e.type !== 'settler' && !e.wild && !e.cop));
  const since = e => state.tick - (e.type === 'hero' ? e.diedAt : e.downedAt);
  const reviving = t => Object.values(state.entities).some(u => u.revive?.target === t.id && Number.isFinite(u.revive.start) && !down(u));
  // true while the body stays where it fell (the normal respawn and carry-off wait)
  function holds(e) {
    if (!applies(e) || !down(e) || e.released) return false;
    if (!e.ko) e.ko = { until: (e.type === 'hero' ? e.diedAt : (e.downedAt ?? state.tick)) + ticks(R.seconds) };
    return state.tick < e.ko.until || reviving(e);
  }
  const left = e => e?.ko ? Math.max(0, (e.ko.until - state.tick) / tickRate) : 0;

  function raise(t, by) {
    Object.assign(t, { hp: Math.max(1, Math.round(t.maxHp * R.reviveHp)), anim: 'idle' });
    delete t.dead; delete t.downed; delete t.diedAt; delete t.downedAt; delete t.ko; delete t.released; delete t.hitBy;
    t.revivedAt = state.tick;
    state.news.push({ kind: 'revived', clan: t.owner, id: t.id, by: by.id, x: t.x, z: t.z });
    state.casts?.push({ kind: 'revived', id: t.id, x: t.x, z: t.z, place: t.place });   // the getting-up effect (render/boss_fx.js revived)
    if (t.type === 'hero') say(state.clans[t.owner], 'Back on your feet');
  }
  // one revive step for a unit with e.revive = { target, start }; false when it is over (done, broken or impossible)
  function step(e, unit) {
    const r = e.revive, t = r && state.entities[r.target];
    if (!t || t.owner !== e.owner || !down(t) || t.place !== e.place || (!holds(t) && !Number.isFinite(r.start))) { delete e.revive; return false; }
    if (e.order !== r.order) { delete e.revive; return false; }   // a new order given meanwhile takes over
    // any hit on either breaks it off (2026-11-30)
    // (2026-12-01: every refusal or break says why on the notice line)
    if (Number.isFinite(r.start) && ((e.hitBy?.tick ?? -1) >= r.start || (t.hitBy?.tick ?? -1) >= r.start)) {
      delete e.revive; e.anim = 'idle';
      if (player(e)) say(state.clans[e.owner], (e.hitBy?.tick ?? -1) >= r.start ? 'Revive broken, the reviver was hit' : 'Revive broken, they were hit again');
      return false;
    }
    if (Math.hypot(t.x - e.x, t.z - e.z) > R.reach) {
      r.start = null;
      // run there like any move order, never walk (2026-12-03)
      if (!moveTo(e, unit, t.x, t.z, false)) { delete e.revive; if (player(e)) say(state.clans[e.owner], 'No way through to revive them'); return false; }
      return true;
    }
    delete e.swing;
    e.anim = 'idle';
    if (!Number.isFinite(r.start)) {
      r.start = state.tick; r.len = ticks(R.reviveSeconds);
      if (e.mounted) dismount(e);
      if (player(e)) say(state.clans[e.owner], `${t.type === 'hero' ? (r.auto ? 'Your crew are reviving you' : 'Reviving the boss') : 'Reviving'}, ${R.reviveSeconds} s, any hit breaks it`);
    }
    if (state.tick - r.start >= ticks(R.reviveSeconds)) { delete e.revive; raise(t, e); if (r.prev) e.order = r.prev; return false; }
    return true;
  }
  // on horseback is fine: they get off to kneel (2026-12-01: a mounted hero was refused, why a revive did nothing)
  const able = u => !!u && !u.dead && !u.downed && !u.jailed && !u.aboard && !u.inShip && u.type !== 'horse' && !u.ship && !u.cavalry;
  // Shift + right-click a downed ally: { type: 'knockout', action: 'revive', target, units } (the nearest selected
  // crew member goes, else the hero); { action: 'release', target } lets one of your own go now
  function command(e, c) {
    const t = state.entities[c.target ?? e.id];
    if (!t || t.owner !== e.owner) return;
    if (c.action === 'release') { if (down(t) && applies(t)) { t.released = true; for (const u of Object.values(state.entities)) if (u.revive?.target === t.id) delete u.revive; } return; }
    if (c.action !== 'revive' || !down(t)) return;
    if (!holds(t)) { say(state.clans[e.owner], t.released ? 'Released, too late to revive' : 'Too late to revive them'); return; }
    const pool = (Array.isArray(c.units) && c.units.length ? c.units : [e.id]).map(id => state.entities[id])
      .filter(u => able(u) && u.owner === e.owner && u.place === t.place && u.id !== t.id);
    const by = pool.sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
    if (!by) { say(state.clans[e.owner], 'Nobody free to revive them (aboard, down or elsewhere)'); return; }
    for (const u of Object.values(state.entities)) if (u !== by && u.revive?.target === t.id) delete u.revive;
    delete by.execute; delete by.lootTarget; delete by.swing; delete by.attackTarget;
    if (by.mounted) dismount(by);
    // crew drop what they were doing (an attack order ending, or the hero's assist call, used to cancel the revive
    // silently, 2026-12-01); a follow order comes back once they are done
    const prev = by.order?.kind === 'follow' ? by.order : null;
    if (by.type !== 'hero') by.order = { kind: 'move', x: by.x, z: by.z, arrived: true };
    by.revive = { target: t.id, start: null, order: by.order, prev };
    say(state.clans[e.owner], `${by.type === 'hero' ? 'You go' : 'Sending crew'} to revive them`);
  }
  // crew out of combat revive downed friends on their own: the hero first, then the nearest
  function auto() {
    if (state.tick % 10) return;
    const downs = Object.values(state.entities).filter(t => down(t) && holds(t));
    if (!downs.length) return;
    const taken = new Set(Object.values(state.entities).filter(u => u.revive).map(u => u.revive.target));
    for (const t of downs.sort((a, b) => (b.type === 'hero') - (a.type === 'hero'))) {
      if (taken.has(t.id)) continue;
      const calm = u => able(u) && u.type !== 'hero' && applies(u) && u.owner === t.owner && !u.revive && !u.swing && !u.execute && !u.lootTarget
        && Math.hypot(u.x - t.x, u.z - t.z) <= R.autoRange
        && state.tick - (u.hitBy?.tick ?? -Infinity) >= ticks(R.calmSeconds) && state.tick - (t.hitBy?.tick ?? -Infinity) >= ticks(R.calmSeconds)
        && !nearestEnemy(u, u.x, u.z, R.calmRange) && !nearestEnemy(u, t.x, t.z, R.calmRange)
        && !['attack', 'attackmove', 'raze'].includes(u.order?.kind);
      const by = Object.values(state.entities).filter(calm).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
      if (by) { by.revive = { target: t.id, start: null, auto: true, order: by.order }; taken.add(t.id); }
    }
  }
  return { holds, left, step, command, auto, applies, rules: R };
}
