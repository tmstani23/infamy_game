// The Boar god's hide (2026-11-30): the white boar's item drop (data/hidden_places.json gold_poke guard.drop).
// Heirloom armor, a keepsake; stuns, knock-downs and rifle staggers on the hero wearing it last BOAR_HIDE_CUT shorter.
// The drop itself (once per clan, on killing Shirokiba) is checked in test_finds.mjs section 7.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/sim/game.js';
import { setupMatch } from '../src/sim/setup_match.js';
import { RIFLE } from '../src/sim/rifleman.js';
import { ITEMS, RARITIES, BOAR_HIDE_CUT, merchantPays } from '../src/sim/gear_catalog.js';
import { gearMultiplier } from '../src/sim/inventory.js';
import { bossGuideData } from '../src/field_guide.js';
const read = p => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url))), units = read('data/units.json'), hidden = read('data/hidden_places.json');
for (const t of Object.values(units.types)) { t.dodgeChance = 0; t.critChance = 0; }

// the item
const H = ITEMS.boar_gods_hide;
assert.ok(H && H.slot === 'armor' && H.rarity === 'heirloom' && H.keepsake && RARITIES[H.rarity], 'heirloom armor, a keepsake');
assert.ok(BOAR_HIDE_CUT > 0 && BOAR_HIDE_CUT < 1 && Math.abs(H.modifiers.controlTime - (1 - BOAR_HIDE_CUT)) < 1e-9, 'its cut is the one number in gear_catalog.js');
assert.equal(merchantPays('boar_gods_hide'), 0, 'never sold');
assert.match(H.about, /rifle staggers/); assert.match(H.about, new RegExp(`${Math.round(BOAR_HIDE_CUT * 100)}% shorter`), 'the card says the real number');
assert.ok(H.modifiers.maxHpFlat >= ITEMS.reinforced_coat.modifiers.maxHpFlat, 'not bare: at least the shop coat\'s health');
assert.equal(gearMultiplier({ type: 'thug', equipment: { armor: 'boar_gods_hide' } }, 'controlTime'), 1, 'heroes only');
assert.equal(gearMultiplier({ type: 'hero', equipment: { armor: 'boar_gods_hide' } }, 'controlTime'), 1 - BOAR_HIDE_CUT);
// the place that drops it, and the field guide line
const mine = hidden.places.find(p => p.guard?.drop === 'boar_gods_hide');
assert.ok(mine && mine.guard.token && mine.guard.boss.type === 'boss_white_boar', 'the white boar drops it');
const row = bossGuideData(hidden, read('data/wildlife.json').animals || read('data/wildlife.json')).find(b => b.id === mine.id);
assert.match(row.drop, /Boar god.s hide/, 'the field guide names the drop');

// a rifle stagger on a hero: bare, then in the hide
const R = { ...RIFLE, ...units.types.kuroda_rifleman.rifle };
const g = createGame({ district: read('data/port_town.json'), catalog: read('data/art.json'), cutouts: read('art/cutouts.json'), interiors: read('data/interiors.json'), parts: read('data/interior_parts.json'), recipes: read('data/room_recipes.json'), units, settings: { ...read('data/settings.json') } });
const { heroId } = setupMatch(g, { clan: 'kuroda', difficulty: 'easy', bots: read('data/bots.json') });
const st = g.state, me = st.entities[heroId].owner, rival = Object.keys(st.clans).find(id => id !== me && st.clans[id].kind !== 'ninja');
for (const e of Object.values(st.entities)) { e.holdFire = true; if (e.type !== 'hero') e.order = { kind: 'stop' }; if (e.id === heroId) e.x += 80; }
const sector = st.deployment.sectors[0], ax = sector.anchor.x, az = sector.anchor.z;
const rifle = st.entities[g.spawn('kuroda_rifleman', 'mercenary', ax, az, { owner: me, deployment: { group: sector.id }, order: { kind: 'stop' } })];
const boss = Object.values(st.entities).find(e => e.type === 'hero' && e.owner === rival);
function stagger() {
  delete boss.buffs; rifle.rifle.readyAt = 0; delete rifle.rifle.aim;
  for (let i = 0; i < R.aimTicks + 60; i++) {
    Object.assign(boss, { x: ax + 6, z: az, place: rifle.place, area: rifle.area, hp: boss.maxHp, order: { kind: 'stop' }, holdFire: true }); delete boss.dead; delete boss.downed;
    g.step();
    const until = boss.buffs?.stunned?.until;
    if (until > st.tick) return until - st.tick;
  }
  assert.fail('the rifleman never shot the rival hero');
}
boss.equipment = { ...(boss.equipment || {}), armor: null };
const bare = stagger();
boss.equipment = { ...boss.equipment, armor: 'boar_gods_hide' };
const worn = stagger();
assert.ok(bare >= Math.round(R.staggerTicks / 2) - 1, `a hero staggers for half the rifle's time (${bare})`);
assert.ok(Math.abs(worn - bare * (1 - BOAR_HIDE_CUT)) <= 1, `the hide cuts the stagger by ${BOAR_HIDE_CUT} (${bare} -> ${worn} ticks)`);
console.log('boar hide ok', { about: H.about.split('. ')[0], bare, worn, guide: row.drop });
