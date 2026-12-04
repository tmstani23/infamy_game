// Blowing up a rival's rail line (2026-12-04). Once a rival's railway station (a town's, or a war camp's) is a ruin
// during a war with that clan, a hero on foot at its railhead (where a line leaves the ruined station) can blow up
// the line: { type: 'frontier', action: 'rail', mode: 'demolish' }. He wires the charges for railways.demolish.seconds
// (20 s, e.demolish = { node, start, until, x, z }); any hit, moving more than moveCancel or going down breaks it off.
// Then a chain of blasts runs out along every line at that station (blasts of them, blastGap apart along the track,
// one each blastSeconds, the painted rail blast of the train robbery), and once the last has gone off the lines are
// torn up for good, nothing back. The owner gets rail there again only by rebuilding the station and laying the
// lines again at full cost (a war camp lays its spur again by itself once its station stands: rail.js campSpurs).
// Pending chains: rail record .demolitions = [{ links, by, node, blasts: [{ at, x, z, heading }] }].
export function createRailDemolish({ state, data, rec, pointAt, say, placeName, isCamp, warOfNode, tear }) {
  const D = () => data.railways?.demolish || {};
  const now = () => state.tick ?? 0;
  const town = id => state.frontier?.settlements?.[id] || null;
  const atWar = (a, b) => a && b && a !== b && Object.values(state.frontier?.wars?.list || {}).some(w => w.state === 'active' && ((w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a)));
  // the ruined station at a rail node and its owner, or null while it stands
  function ruin(id) {
    if (isCamp(id)) {
      const w = warOfNode(id), b = w?.camp?.buildings?.find(x => x.type === 'camp_station');
      return b && b.stage === 'ruined' ? { owner: w.attacker } : null;
    }
    const s = town(id), st = (s?.buildings || []).filter(b => b.type === 'station');
    return s && st.length && st.every(b => b.stage === 'ruined') ? { owner: s.owner } : null;
  }
  // the railhead: the first stretch of track out of the station (head units), so the ruin's own footprint never keeps
  // the hero out of reach; returns the nearest point of it to (x, z)
  function nearHead(l, id, x, z) {
    const len = l.length ?? l.dist?.[l.dist.length - 1] ?? 0, head = Math.min(len, D().head ?? 40);
    let best = null;
    for (let a = 0; a <= head + 0.01; a += 2) {
      const q = pointAt(l, l.from === id ? a : len - a), d = Math.hypot(q.x - x, q.z - z);
      if (!best || d < best.d) best = { x: q.x, z: q.z, d };
    }
    return best;
  }
  const busy = id => (rec().demolitions || []).some(c => c.node === id);
  // where e could blow up a line now: { node, owner, links, x, z }, or why not (a string)
  function check(e) {
    if (e?.type !== 'hero' || e.place !== 'world' || e.aboard || e.mounted || e.dead || e.downed) return 'Only your hero, on foot on the island, can blow up a line';
    const reach = D().reach ?? 6;
    let pick = null;
    for (const l of Object.values(rec().links)) {
      if (!l.points?.length || l.owner === e.owner) continue;
      for (const id of [l.from, l.to]) {
        if (id === 'capital') continue;
        const p = l.points.length > 1 ? nearHead(l, id, e.x, e.z) : null, d = p?.d ?? Infinity;
        if (d > reach || (pick && d >= pick.d)) continue;
        const r = ruin(id);
        if (r && r.owner === l.owner) pick = { node: id, owner: l.owner, x: p.x, z: p.z, d };
      }
    }
    if (!pick) return 'Stand at the railhead of a ruined rival station';
    if (!atWar(e.owner, pick.owner)) return 'Only in a war with that clan';
    if (busy(pick.node)) return 'The charges are already going off';
    pick.links = Object.values(rec().links).filter(l => l.owner === pick.owner && (l.from === pick.node || l.to === pick.node)).map(l => l.id);
    return pick;
  }
  function start(e) {
    const p = check(e);
    if (typeof p === 'string') return say(e.owner, p);
    e.demolish = { node: p.node, start: now(), until: now() + Math.round((D().seconds ?? 20) * 20), x: e.x, z: e.z };
    return say(e.owner, 'Wiring the charges. Hold still!');
  }
  function holdTick(e) {
    const h = e.demolish;
    const hurt = (e.hitAt ?? -1) >= h.start;
    const moved = Math.hypot(e.x - h.x, e.z - h.z) > (D().moveCancel ?? 1.5);
    if (hurt || moved || e.dead || e.downed || e.place !== 'world' || e.mounted || e.aboard || !ruin(h.node)) {
      delete e.demolish;
      return say(e.owner, hurt ? 'Hit! The charges were left unwired' : 'The charges were left unwired');
    }
    if (now() < h.until) return;
    delete e.demolish;
    const p = check(e);
    if (typeof p === 'string') return say(e.owner, p);
    // the chain: blasts out along each line from the ruined station, one a blastSeconds, all lines at once
    const n = Math.max(1, D().blasts ?? 5), gap = D().blastGap ?? 12, every = Math.round((D().blastSeconds ?? 1) * 20), blasts = [];
    for (const id of p.links) {
      const l = rec().links[id];
      if (!l?.points?.length) continue;
      const len = l.length ?? l.dist?.[l.dist.length - 1] ?? 0;
      for (let k = 0; k < n; k++) {
        const along = Math.min(len, (k + 0.5) * gap), d = l.from === p.node ? along : Math.max(0, len - along);
        const q = pointAt(l, d);
        blasts.push({ at: now() + k * every, x: Math.round(q.x * 10) / 10, z: Math.round(q.z * 10) / 10, heading: q.heading || 0 });
      }
    }
    (rec().demolitions ||= []).push({ links: p.links, by: e.owner, node: p.node, owner: p.owner, blasts });
    return say(e.owner, 'Get clear!');
  }
  function tick() {
    for (const e of Object.values(state.entities || {})) if (e.demolish) holdTick(e);
    const list = rec().demolitions;
    if (!list?.length) return;
    for (const c of [...list]) {
      for (const b of c.blasts) if (!b.done && now() >= b.at) {
        b.done = true;
        (state.casts ||= []).push({ kind: 'railBlast', x: b.x, z: b.z, heading: b.heading, place: 'world', link: `demolish:${c.node}`, by: c.by });
      }
      if (c.blasts.some(b => !b.done)) continue;
      list.splice(list.indexOf(c), 1);
      const gone = tear(c.links, c.node);
      const name = placeName(c.node);
      if (gone) say(c.owner, `Your railway ${gone === 1 ? 'line' : 'lines'} at ${name} ${gone === 1 ? 'was' : 'were'} blown up. Rebuild the station and lay ${gone === 1 ? 'it' : 'them'} again.`);
      say(c.by, gone ? `Rail destroyed at ${name}: ${gone} ${gone === 1 ? 'line' : 'lines'} torn up` : 'Nothing left to blow up');
    }
  }
  // what Space offers e here (rail.js prompt)
  const prompt = e => typeof check(e) === 'string' ? null : { mode: 'demolish', text: 'Space  Blow up the line' };
  return { check, start, tick, prompt };
}
