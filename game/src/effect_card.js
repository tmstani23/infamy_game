// Status effect hover card (2026-12-03): hovering any status effect icon (hero buff strip, passives like the campfire,
// the target frame's effects) shows a small aged paper slip just above the icon: name, one big line with the real number
// read from the live effect, and one or two short lines (cause, what ends it). Duration is NOT on the card: the icon shows
// the seconds left. A little see-through (the user). effectInfo/passiveInfo are plain functions (Node tests: test_effect_card.mjs).

const pct = k => `${Math.round(k * 100)}%`;
const BAD = new Set(['intimidated', 'snared', 'stunned', 'dusted', 'bleed', 'charmSnare']);
export const EFFECT_TITLES = { charming: 'Charming', rally: 'Rally', lantern: 'Red Lantern', intimidated: 'Intimidated', snared: 'Slowed', shroud: 'Smoke',
  ambush: 'Ambush', veil: 'Vanish', reprisal: 'Reprisal', pursuit: 'Reprisal speed', formation: 'Iron Formation', stunned: 'Stunned', bulwark: 'Bulwark',
  bossRage: 'Rage', bossMend: 'Mending', relicHeal: 'Pilgrim gourd', dusted: 'Dust in the eyes', bleed: 'Bleeding', charmSnare: 'Slowed', sweep: 'Sweep formation' };

// name: buff key; b: the live buff object (its extras hold the numbers, see addBuff calls in sim/); kit(kind): the
// hovered unit's clan hero ability of that kind (units.json), for numbers the buff itself does not carry
export function effectInfo(name, b = {}, kit = () => null) {
  const bad = BAD.has(name), title = b.hamstring ? 'Hamstring' : EFFECT_TITLES[name] || name;
  const out = (big, ...lines) => ({ title, bad, big, lines: lines.filter(Boolean) });
  switch (name) {
    case 'rally': { const a = kit('rally'); return out(`+${pct((b.boost || 1) - 1)} attack speed`, a?.heal ? `Heals ${pct(a.heal)} health over the cry.` : 'Heals a little over the cry.'); }
    case 'lantern': return out(`+${pct((b.damage || 1) - 1)} damage`, b.lifesteal ? `Heals ${pct(b.lifesteal)} of the damage dealt.` : '');
    case 'intimidated': return out(`${pct(1 - (b.damage ?? 1))} less damage dealt`, 'Shaken by an Intimidate.');
    case 'snared': case 'charmSnare':
      if (b.speed === 0) return out('Cannot move', b.net ? 'Caught in a net.' : 'Rooted in place.', 'Can still fight.');
      return out(`${pct(1 - (b.speed ?? 1))} slower`, b.hamstring ? 'From a hamstring shot.' : b.style === 'kuroda' ? 'From a Kuroda strike.' : 'Wears off on its own.');
    case 'stunned': return out('Cannot act', 'No moving or attacking until it ends.');
    case 'shroud': { const a = kit('smoke'); return out(a?.heal ? `+${pct(a.heal)} health/s` : 'Healing', 'Inside your own Smoke Bomb.'); }
    case 'ambush': return out(`+${pct(b.critChance || 0)} critical chance`, 'From an Assassinate.');
    case 'veil': return out('Hidden', 'Vanished as the smoke cleared.', 'Attacking reveals you.');
    case 'reprisal': return out(`${pct(b.splash || 0)} cleave`, b.radius ? `Hits spill onto foes within ${b.radius} steps.` : '', b.stunPending && b.stunSeconds ? `Next hit stuns for ${b.stunSeconds} s.` : '');
    case 'pursuit': return out(`+${pct((b.runSpeed || 1) - 1)} run speed`, 'Broke the brace to get away.');
    case 'formation': return out(`${pct(1 - (b.damageTaken ?? 1))} less damage taken`, 'While inside the Iron Formation.');
    case 'bulwark': return out(`${pct(1 - (b.taken ?? 1))} less damage taken`, 'Holding the line.');
    case 'sweep': return out(`${pct(1 - (b.taken ?? 1))} less damage taken`, 'Sweep formation.');
    case 'bossRage': return out(`+${pct((b.damage || 1) - 1)} damage`, b.speed && b.speed !== 1 ? `+${pct(b.speed - 1)} speed.` : '');
    case 'bossMend': case 'relicHeal': return out(`+${Math.round((b.perTick || 0) * 20)} health/s`, name === 'relicHeal' ? 'From the pilgrim gourd.' : 'Mending its wounds.');
    case 'dusted': return out(`${pct(b.miss || 0)} of hits miss`, b.sight ? 'Sight cut short in the dust.' : 'Blinded by dust.');
    case 'bleed': return out(`${pct(b.share || 0)} health lost/s`, 'From a flaming spear.');
    case 'charming': return out('Luring', 'Drawing eyes away.');
    default: return out(title);
  }
}

// a passive from game.stats.passives(): those carry their own card lines (sim/stats.js); others show their status
export function passiveInfo(p) {
  if (!p) return null;
  return { title: p.name, bad: false, big: p.card?.big || p.status, lines: p.card?.lines || [] };
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function effectCardHtml(info, icon = '') {
  return `<div class="paper ${info.bad ? 'bad' : 'good'}"></div>${icon ? `<span class="seal">${icon}</span>` : ''}<h4>${esc(info.title)}</h4>`
    + `<div class="big">${esc(info.big)}</div>${info.lines.length ? `<p>${info.lines.map(esc).join('<br>')}</p>` : ''}<i class="tab"></i>`;
}

const CSS = `
#fxcard { position: fixed; z-index: 150; width: 184px; box-sizing: border-box; padding: 9px 12px 10px; pointer-events: none; color: #24170b; font: 500 11px/1.3 var(--ln-font, Georgia, serif);
  filter: drop-shadow(0 4px 8px rgba(0,0,0,.85)) drop-shadow(0 0 14px rgba(255,150,60,.16)); }
#fxcard[hidden] { display: none; }
#fxcard .paper { position: absolute; inset: 0; z-index: -1; border-bottom: 2px solid #e8bd6c;
  background: radial-gradient(105% 85% at 50% 50%, transparent 45%, rgba(30,14,4,.8) 100%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.04 .9' numOctaves='3' seed='7'/><feColorMatrix values='0 0 0 0 .45 0 0 0 0 .32 0 0 0 0 .18 0 0 0 .28 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"),
    radial-gradient(90% 70% at 50% 115%, rgba(255,165,70,.3), transparent 70%), linear-gradient(175deg, rgba(143,119,84,.86), rgba(127,103,71,.86) 60%, rgba(106,83,56,.88));
  box-shadow: inset 0 0 10px rgba(60,25,8,.55), inset 0 0 2px rgba(40,15,5,.8);
  clip-path: polygon(0% 2px,5% 0px,10% 3px,15% 1px,20% 2px,25% 0px,30% 3px,35% 1px,40% 0px,45% 2px,50% 3px,55% 1px,60% 0px,65% 2px,70% 1px,75% 3px,80% 0px,85% 2px,90% 1px,95% 3px,100% 1px,calc(100% - 1px) 30%,calc(100% - 2px) 60%,100% 90%,100% calc(100% - 2px),90% 100%,80% calc(100% - 1px),70% 100%,60% calc(100% - 3px),50% 100%,40% calc(100% - 1px),30% 100%,20% calc(100% - 2px),10% 100%,0% calc(100% - 1px),1px 60%,0px 30%); }
#fxcard .paper.bad { border-bottom-color: #d9604a; }
#fxcard .seal { position: absolute; right: 8px; top: 8px; width: 22px; height: 22px; padding: 1.5px; box-sizing: border-box; background: #7a5a1c; transform: rotate(-4deg); box-shadow: 0 1px 2px rgba(0,0,0,.5); color: #f3e3bd; font-size: 15px; display: grid; place-items: center; }
#fxcard .paper.bad ~ .seal { background: #8e2416; }
#fxcard .seal img, #fxcard .seal svg { width: 100%; height: 100%; display: block; filter: sepia(.3) contrast(1.1); }
#fxcard h4 { margin: 0 28px 2px 0; font: 700 11.5px/1.2 var(--ln-font, Georgia, serif); color: #1c1107; letter-spacing: .02em; }
#fxcard .big { margin: 1px 24px 4px 0; font: 800 15.5px/1.1 var(--ln-font, Georgia, serif); color: #1f1204; }
#fxcard .paper.bad ~ .big { color: #7e1a0c; }
#fxcard p { margin: 0; font-weight: 700; line-height: 1.3; color: #24170b; }
#fxcard .tab { position: absolute; left: var(--tab, 86px); bottom: -9px; width: 12px; height: 9px; background: linear-gradient(rgba(106,83,56,.9), rgba(90,69,45,.9)); clip-path: polygon(0 0,100% 0,85% 100%,15% 100%); }
#fxcard.below .tab { bottom: auto; top: -9px; clip-path: polygon(15% 0,85% 0,100% 100%,0 100%); }
`;

// one shared card for every icon strip. watch(container, resolve): resolve(iconElement) gives { info, icon } or null;
// icons are matched by their data-fx attribute, so a strip that rebuilds its innerHTML keeps the card on the same effect
let card = null, current = null, timer = 0;
function ensure() {
  if (card || typeof document === 'undefined') return card;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  card = document.createElement('div'); card.id = 'fxcard'; card.hidden = true; document.body.appendChild(card);
  return card;
}
function hide() { if (card) card.hidden = true; current = null; clearInterval(timer); timer = 0; }
function show() {
  if (!current) return;
  const { container, key, resolve } = current;
  const el = container.querySelector(`[data-fx="${key}"]`);
  const got = el && el.isConnected ? resolve(el) : null;
  if (!got) return hide();
  const html = effectCardHtml(got.info, got.icon);
  if (card._html !== html) { card._html = html; card.innerHTML = html; }
  card.hidden = false;
  const r = el.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, gap = 10;
  const cx = r.left + r.width / 2, left = Math.max(6, Math.min(innerWidth - w - 6, cx - w / 2));
  const below = r.top - gap - h < 6;
  card.classList.toggle('below', below);
  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(below ? r.bottom + gap : r.top - gap - h)}px`;
  card.style.setProperty('--tab', `${Math.round(Math.max(6, Math.min(w - 18, cx - left - 6)))}px`);
}
export function watchEffectIcons(container, resolve) {
  if (!container || !ensure()) return;
  container.addEventListener('mouseover', ev => {
    const el = ev.target.closest?.('[data-fx]');
    if (!el || !container.contains(el)) return;
    current = { container, key: el.dataset.fx, resolve };
    show();
    if (!timer) timer = setInterval(show, 250);   // live numbers; hides itself when the effect ends
  });
  container.addEventListener('mouseout', ev => {
    const from = ev.target.closest?.('[data-fx]'), to = ev.relatedTarget?.closest?.('[data-fx]');
    if (from && from !== to && current?.container === container) hide();
  });
}
