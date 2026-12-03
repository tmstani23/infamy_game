// Node check for the status effect hover card text (game/src/effect_card.js, 2026-12-03): real numbers from the live
// buff, no duration on the card (the icon shows it), plain ASCII only (no special characters in the UI)
import assert from 'node:assert/strict';
import { effectInfo, passiveInfo, effectCardHtml } from '../src/effect_card.js';

const ascii = info => assert.ok(/^[\x20-\x7e]*$/.test([info.title, info.big, ...info.lines].join(' ')), `plain text: ${JSON.stringify(info)}`);
const noTime = info => assert.ok(!/\b\d+ ?s left|remaining/i.test([info.big, ...info.lines].join(' ')), 'no duration on the card');

let i = effectInfo('snared', { speed: 0.5, until: 99 });
assert.equal(i.title, 'Slowed'); assert.equal(i.bad, true); assert.equal(i.big, '50% slower'); ascii(i); noTime(i);
i = effectInfo('snared', { speed: 0, net: true });
assert.equal(i.big, 'Cannot move'); assert.ok(i.lines.includes('Caught in a net.'));
i = effectInfo('snared', { speed: 0.6, hamstring: true });
assert.equal(i.title, 'Hamstring'); assert.equal(i.big, '40% slower');
i = effectInfo('rally', { boost: 1.3 }, k => k === 'rally' ? { heal: 0.15 } : null);
assert.equal(i.bad, false); assert.equal(i.big, '+30% attack speed'); assert.equal(i.lines[0], 'Heals 15% health over the cry.');
i = effectInfo('lantern', { damage: 1.5, lifesteal: 0.2 }); assert.equal(i.big, '+50% damage'); assert.ok(i.lines[0].includes('20%'));
i = effectInfo('intimidated', { damage: 0.75 }); assert.equal(i.big, '25% less damage dealt'); assert.equal(i.bad, true);
i = effectInfo('relicHeal', { perTick: 2.5 }); assert.equal(i.big, '+50 health/s');
i = effectInfo('shroud', {}, k => k === 'smoke' ? { heal: 0.03 } : null); assert.equal(i.big, '+3% health/s');
i = effectInfo('reprisal', { splash: 0.5, radius: 3, stunPending: true, stunSeconds: 1.5 }); assert.equal(i.lines.length, 2);
for (const n of ['rally', 'lantern', 'intimidated', 'snared', 'shroud', 'ambush', 'veil', 'reprisal', 'pursuit', 'formation', 'stunned', 'bulwark', 'sweep',
  'bossRage', 'bossMend', 'relicHeal', 'dusted', 'bleed', 'charming', 'charmSnare', 'unknownThing']) { const x = effectInfo(n, {}); ascii(x); noTime(x); assert.ok(x.big); }

const p = passiveInfo({ id: 'campfire', name: 'Resting by the fire', status: 'Healing', card: { big: '+2% health/s', lines: ['Full in about 45 s.'] } });
assert.equal(p.big, '+2% health/s'); assert.equal(p.title, 'Resting by the fire');
assert.equal(passiveInfo({ name: 'X', status: 'Ready' }).big, 'Ready');
const html = effectCardHtml(effectInfo('snared', { speed: 0.5 }), '<img>');
assert.ok(html.includes('paper bad') && html.includes('50% slower') && html.includes('class="tab"'));
assert.ok(!effectCardHtml({ title: '<b>', big: 'a', lines: [] }).includes('<b>'), 'text escaped');
console.log('test_effect_card: ok');
