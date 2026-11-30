// Node test for src/combat_log.js (combat log, 2026-11-30): lines, bundling, filters, paging, cap, save round trip.
import assert from 'node:assert/strict';
import { createCombatLog, breakdown, plain, PER_PAGE } from '../src/combat_log.js';

const names = { of: e => e.owner === 'p' ? (e.type === 'hero' ? 'Your hero' : `Your ${e.type}`) : e.name || `Kuroda ${e.type}`,
  many: e => e.owner === 'p' ? `Your ${e.type}s` : `Kuroda ${e.type}s`, ability: k => k === 'rally' ? 'Rally' : k };
const E = { h: { id: 'h', type: 'hero', owner: 'p' }, r1: { id: 'r1', type: 'rifleman', owner: 'p' }, r2: { id: 'r2', type: 'rifleman', owner: 'p' },
  s1: { id: 's1', type: 'swordsman', owner: 'k' }, s2: { id: 's2', type: 'swordsman', owner: 'k' }, b: { id: 'b', type: 'hero', owner: 'k', boss: true, name: 'Isogai' },
  w1: { id: 'w1', type: 'wolf', owner: 'wild' }, w2: { id: 'w2', type: 'wolf', owner: 'wild' } };
const st = (tick, ev = {}) => ({ tick, clock: { day: 3 }, night: true, entities: E, clans: { p: {} }, hits: [], dodges: [], casts: [], ryoGains: [], ryoLosses: [], heatGains: [], ...ev });
const L = createCombatLog();
const go = (tick, ev) => L.ingest({ state: st(tick, ev), heroId: 'h', me: 'p', names });

// hero hit: its own line, with the breakdown in the detail
go(1, { hits: [{ a: 'b', t: 'h', damage: 41, why: { base: 51, mods: [['Armor', 0.85], ['Armory', 0.95]] } }] });
let all = L.list();
assert.equal(all[0].x, 'Isogai hit your hero for 41');
assert.equal(all[0].h, 'Base 51, Armor takes off 15 percent, Armory takes off 5 percent. Dealt 41.');
assert.equal(all[0].me, 1); assert.equal(all[0].d, 3); assert.equal(all[0].nt, 1);

// troop hits bundle within 2 s; a kill counts; a new window starts a new line
go(2, { hits: [{ a: 'r1', t: 's1', damage: 10 }, { a: 'r2', t: 's2', damage: 12, crit: true }] });
go(20, { hits: [{ a: 'r1', t: 's1', damage: 8, kill: true }] });
all = L.list();
assert.equal(all.length, 2);
assert.equal(all[0].x, 'Your riflemans hit Kuroda swordsmans 3 times for 30, felled 1');
assert.match(all[0].h, /Biggest hit 12, 1 critical/);
go(100, { hits: [{ a: 'r1', t: 's1', damage: 9 }] });
assert.equal(L.list().length, 3);
assert.equal(L.list()[0].x, 'Your rifleman hit Kuroda swordsman for 9');

// wild hits on my troops log; rival on rival does not
go(101, { hits: [{ a: 'w1', t: 'r1', damage: 6 }, { a: 's1', t: 'w2', damage: 6 }] });
assert.equal(L.list()[0].x, 'Kuroda wolf hit your rifleman for 6');
assert.equal(L.size, 4);

// effects, money, notices, news; plain text
go(102, { hits: [{ a: 'b', t: 'h', damage: 6, kind: 'bleed' }], casts: [{ a: 'h', slot: 1, kind: 'rally' }], ryoGains: [{ clan: 'p', amount: 350, reason: 'Shrine cleared' }], ryoLosses: [{ clan: 'k', amount: 5 }] });
all = L.list();
assert.deepEqual(all.slice(0, 3).map(r => r.y), ['m', 'e', 'e']);
assert.equal(all[0].x, 'Plus 350 ryo, shrine cleared');
assert.equal(all[2].x, 'Your hero is bleeding, took 6');
const s = st(103); s.clans.p.notice = { tick: 103, text: 'Rally ended — crew returning' };
L.ingest({ state: s, heroId: 'h', me: 'p', names }); L.ingest({ state: { ...s, tick: 104 }, heroId: 'h', me: 'p', names });
assert.equal(L.list()[0].x, 'Rally ended, crew returning');
assert.equal(L.list({ types: new Set(['n']) }).length, 1);
L.note(st(105), 'SWEEP IN POSITION · Docks · +40 ryo', 'w'); L.note(st(106), 'SWEEP IN POSITION · Docks · +40 ryo', 'w');
assert.equal(L.list({ types: new Set(['w']) }).length, 1);
assert.equal(plain('a · b +40 ryo'), 'a, b plus 40 ryo');

// Mine only: troop combat without the hero drops, money and notices stay
const mineOnly = L.list({ mine: true });
assert.ok(mineOnly.every(r => r.me || !['c', 'e'].includes(r.y)));
assert.ok(!mineOnly.some(r => /riflemans/.test(r.x)));

// cap and paging
const C = createCombatLog({ keep: 50 });
for (let i = 0; i < 80; i++) C.note(st(i * 100), `line ${i}`);
assert.equal(C.size, 50); assert.equal(C.list()[0].x, 'line 79'); assert.equal(C.list()[49].x, 'line 30');
const lines = C.list();
assert.equal(C.pageBack(lines, 0, 60), Math.floor(12 / PER_PAGE));   // 60 s = 12 lines back at 5 s a line
assert.equal(C.pageBack(lines, 0, 99999), Math.ceil(50 / PER_PAGE) - 1);

// save round trip
const saved = JSON.parse(JSON.stringify(L.toSave()));
const R = createCombatLog(); R.load(saved);
assert.deepEqual(R.list(), L.list());
R.load({ v: 99, rows: [] }); assert.equal(R.size, 0);
assert.equal(breakdown({ base: 20, crit: 2, mods: [['Frontier hero', 2]] }, 80), 'Base 20, critical times 2, Frontier hero times 2. Dealt 80.');
console.log('test_combat_log: ok');
