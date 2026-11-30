// Combat log (2026-11-30, plan /mnt/project-files/war_build/combat_log): the player's own record of what happened to
// his hero and troops, newest first, kept across saves. Presentation only: it reads the sim's per-tick events
// (state.hits, dodges, casts, ryoGains, ryoLosses, heatGains) plus the notice line and the callouts, and never sends
// commands. Pure module (no DOM) so Node tests load it; the window is combat_log_ui.js.
//
// Entry: { t: tick, d: day, nt: 1 at night, y: type, x: the line, h: the detail for the hover slip, me: 1 when the
// hero is in it }. Types: c combat, e effects, m money, n notices, w news.
// Troop hits (neither side a hero) by the same troop type on the same target type within BUNDLE ticks become one line
// ("Your Riflemen hit Kuroda Swordsmen 14 times for 230"); hits by or on a hero are always their own line.
// At most KEEP lines; the oldest go first.

export const TYPES = ['c', 'e', 'm', 'n', 'w'];
export const TYPE_NAME = { c: 'Combat', e: 'Effects', m: 'Money', n: 'Notices', w: 'News' };
export const KEEP = 20000, BUNDLE = 40, PER_PAGE = 12, SAVE_VERSION = 1;
// hits of these kinds are damage over time or burning: they count as effects, not blows
const EFFECT_HITS = { bleed: 'bleeding', fire: 'burning' };
// casts worth a line when they come from your side or from a boss; the rest are sounds and sparks
const CAST_SAY = { taunt: 'taunted nearby foes', ambush: 'struck from ambush', kunoichiVanish: 'vanished into smoke', diversion: 'set off a diversion',
  dynamiteThrow: 'threw dynamite', firebombBurst: 'set off a fire-bomb', hamstringHit: 'hamstrung its target', horseCaught: 'caught a wild horse',
  hidesSold: 'sold hides', wolfHowl: 'howled for the pack', dogsLoose: 'let the dogs loose' };
const words = k => String(k || '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

// names: { of(e) -> 'Your hero' | 'Isogai' | 'Kuroda Swordsman', many(e) -> plural form, ability(kind) -> 'Rally' }
export function createCombatLog({ keep = KEEP, bundle = BUNDLE } = {}) {
  let rows = [];                 // newest first
  const open = new Map();        // bundle key -> { row, until, n, tot, max, crits, kills }
  let lastNotice = null;
  const push = (state, y, x, h = '', me = 0) => {
    const row = { t: state?.tick ?? 0, d: state?.clock?.day ?? state?.season?.day ?? 1, nt: state?.night ? 1 : 0, y, x, ...(h ? { h } : {}), ...(me ? { me: 1 } : {}) };
    rows.unshift(row); if (rows.length > keep) rows.length = keep;
    return row;
  };
  const isHero = e => e?.type === 'hero';

  // one sim tick: ctx = { state, heroId, me (clan id), names }
  function ingest({ state, heroId, me, names }) {
    if (!state || !me) return;
    const E = state.entities || {}, tick = state.tick ?? 0;
    for (const [k, b] of open) if (tick > b.until) open.delete(k);
    const mine = e => e && e.owner === me;
    for (const h of state.hits || []) {
      const a = E[h.a], t = E[h.t];
      if (!mine(a) && !mine(t)) continue;
      const heroIn = h.a === heroId || h.t === heroId, dmg = Math.round(h.damage || 0);
      const A = a ? names.of(a) : 'Something', T = t ? obj(names.of(t)) : 'something';
      const why = h.why ? breakdown(h.why, dmg) : '';
      if (EFFECT_HITS[h.kind]) {
        push(state, 'e', `${t ? names.of(t) : 'Someone'} is ${EFFECT_HITS[h.kind]}, took ${dmg}${h.kill ? ' and fell' : ''}`, a ? `From ${A}.` : '', heroIn ? 1 : 0); continue;
      }
      if (!isHero(a) && !isHero(t) && a && t) {   // troop against troop: bundle
        const key = `h|${a.owner}|${a.type}|${a.model || ''}|${t.owner}|${t.type}|${t.model || ''}`;
        let b = open.get(key);
        if (!b) { b = { n: 0, tot: 0, max: 0, crits: 0, kills: 0, a, t }; b.row = push(state, 'c', '', '', 0); open.set(key, b); b.until = tick + bundle; }
        b.n++; b.tot += dmg; b.max = Math.max(b.max, dmg); if (h.crit) b.crits++; if (h.kill) b.kills++;
        b.row.x = b.n === 1 ? hitLine(A, T, dmg, h) : `${names.many(a)} hit ${obj(names.many(t))} ${b.n} times for ${b.tot}${b.kills ? `, felled ${b.kills}` : ''}`;
        b.row.h = b.n === 1 ? why : `Biggest hit ${b.max}${b.crits ? `, ${b.crits} critical` : ''}. Hits within ${Math.round(bundle / 20)} seconds are counted together.`;
        if (!b.row.h) delete b.row.h;
        continue;
      }
      push(state, 'c', hitLine(A, T, dmg, h), why, heroIn ? 1 : 0);
    }
    for (const d of state.dodges || []) {
      const a = E[d.a], t = E[d.t]; if (!mine(a) && !mine(t)) continue;
      const heroIn = d.a === heroId || d.t === heroId;
      if (!heroIn && a && t) {
        const key = `d|${a.owner}|${a.type}|${t.owner}|${t.type}`; let b = open.get(key);
        if (!b) { b = { n: 0 }; b.row = push(state, 'c', ''); open.set(key, b); b.until = tick + bundle; }
        b.n++; b.row.x = b.n === 1 ? `${names.of(t)} dodged ${obj(names.of(a))}` : `${names.many(t)} dodged ${obj(names.many(a))} ${b.n} times`;
        continue;
      }
      push(state, 'c', `${t ? names.of(t) : 'Someone'} dodged ${a ? obj(names.of(a)) : 'a blow'}`, '', heroIn ? 1 : 0);
    }
    for (const c of state.casts || []) {
      const a = E[c.a]; if (!a) continue;
      const boss = !!a.boss, ours = mine(a);
      if (c.slot != null && (ours || boss || isHero(a))) {
        if (!ours && !boss && !nearMine(state, c, me)) continue;
        push(state, 'e', `${names.of(a)} used ${names.ability(c.kind)}`, '', a.id === heroId ? 1 : 0); continue;
      }
      if (CAST_SAY[c.kind] && (ours || boss)) push(state, 'e', `${names.of(a)} ${CAST_SAY[c.kind]}`, '', a.id === heroId ? 1 : 0);
    }
    for (const g of state.ryoGains || []) if (g.clan === me && g.amount) push(state, 'm', `Plus ${Math.round(g.amount)} ryo${g.reason ? `, ${lower(g.reason)}` : ''}`);
    for (const g of state.ryoLosses || []) if (g.clan === me && g.amount) push(state, 'm', `Minus ${Math.round(g.amount)} ryo${g.reason ? `, ${lower(g.reason)}` : ''}`);
    for (const g of state.heatGains || []) if (g.clan === me && g.amount) push(state, 'm', `Heat up ${Math.round(g.amount)}${g.reason ? `, ${lower(g.reason)}` : ''}`, 'Police heat on your clan.');
    const n = state.clans?.[me]?.notice;
    if (n?.text && n.tick !== lastNotice) { lastNotice = n.tick; if (tick - n.tick < 40) note(state, n.text); }
  }
  // the notice line and the callouts; the same line again within 2 seconds is not repeated
  function note(state, text, y = 'n') {
    text = plain(text); if (!text) return;
    const top = rows.find(r => r.y === y);
    if (top && top.x === text && (state?.tick ?? 0) - top.t < 40) return;
    push(state, y, text);
  }
  // lines for the window: filter { types: Set, mine: bool } -> array (newest first)
  function list({ types = null, mine = false } = {}) {
    if (!types && !mine) return rows;
    return rows.filter(r => (!types || types.has(r.y)) && (!mine || r.me || (r.y !== 'c' && r.y !== 'e')));
  }
  // the page that holds the newest line at least `seconds` older than the newest one
  function pageBack(lines, page, seconds) {
    const from = lines[page * PER_PAGE]?.t ?? lines[0]?.t ?? 0, goal = from - seconds * 20;
    const i = lines.findIndex(r => r.t <= goal);
    return i < 0 ? Math.max(0, Math.ceil(lines.length / PER_PAGE) - 1) : Math.floor(i / PER_PAGE);
  }
  const toSave = () => ({ v: SAVE_VERSION, rows: rows.map(r => [r.t, r.d, r.nt, r.y, r.x, r.h || '', r.me || 0]) });
  function load(saved) {
    rows = []; open.clear();
    if (!saved || saved.v !== SAVE_VERSION || !Array.isArray(saved.rows)) return;
    rows = saved.rows.slice(0, keep).filter(a => Array.isArray(a) && TYPES.includes(a[3]))
      .map(([t, d, nt, y, x, h, me]) => ({ t, d, nt, y, x: String(x), ...(h ? { h } : {}), ...(me ? { me: 1 } : {}) }));
  }
  return { ingest, note, list, pageBack, toSave, load, get size() { return rows.length; } };
}

// "Your hero" after a verb reads "your hero"
const obj = s => String(s).replace(/^Your /, 'your ');
const lower = s => { s = plain(s); return s.charAt(0).toLowerCase() + s.slice(1); };
// game UI rule: plain words, no symbol characters
export function plain(s) {
  return String(s ?? '').replace(/\s*\n\s*/g, ': ').replace(/[\u2018\u2019]/g, "'").replace(/[\u2014\u2013\u00b7\u2022]/g, ',').replace(/[^\x20-\x7e]/g, ' ').replace(/([A-Za-z0-9])\+(\d)/g, '$1, plus $2').replace(/\+(\d)/g, 'plus $1').replace(/\s+/g, ' ').replace(/\s,/g, ',').replace(/,+/g, ',').trim();
}
function hitLine(A, T, dmg, h) {
  if (h.kill) return `${A} felled ${T} with a hit for ${dmg}${h.crit ? ', critical' : ''}`;
  return `${A} hit ${T} for ${dmg}${h.crit ? ', critical' : ''}`;
}
// h.why (combat.js): { base, crit, mods: [[label, factor]] } -> "Base 51, critical times 2, armor takes off 15 percent. Dealt 41."
export function breakdown(why, dmg) {
  const out = [`Base ${Math.round(why.base)}`];
  if (why.crit && why.crit !== 1) out.push(`critical times ${trim(why.crit)}`);
  for (const [label, f] of why.mods || []) {
    if (f === 1) continue;
    out.push(f < 1 ? `${label} takes off ${Math.round((1 - f) * 100)} percent` : f >= 2 ? `${label} times ${trim(f)}` : `${label} adds ${Math.round((f - 1) * 100)} percent`);
  }
  return `${out.join(', ')}. Dealt ${dmg}.`;
}
const trim = f => String(Math.round(f * 100) / 100);
function nearMine(state, c, me) {
  for (const e of Object.values(state.entities || {})) if (e.owner === me && e.type === 'hero' && Math.hypot((e.x ?? 0) - (c.x ?? 0), (e.z ?? 0) - (c.z ?? 0)) < 30) return true;
  return false;
}
