import { sharedKeybinds } from './keybinds.js';
const keybinds = sharedKeybinds();   // key text follows rebinding (2026-11-12)
// Independent crew command panel; wraps buttons into the chosen width,
// styled like the ability slots with the key in the corner (2026-10-19).
// Each button does exactly what its key does (through crewInput); greyed out when it would do nothing.
// Only reads the state; orders go out as the same commands the keys send.
const CMDS = [
  { key: '↩', name: 'Duty', tip: 'Return selected sector crew to their saved duty, deselect them and select your hero group. Escape also returns released manual sector crew to duty while clearing selection.', act: c => c.returnToDutyAndSelectHero(), need: 'sector' },
  { key: 'V', action: 'followMe', name: 'Follow', tip: 'Selected crew follow the hero; outdoor crew enter your building. Tell them to Follow while inside and keep them selected to bring them out with you. Follow from outside never recalls indoor crew; an explicit street move can bring them out.', act: c => c.followMe(), need: 'follow' },
  { key: 'T', action: 'crewAttack', name: 'Attack', tip: 'Attack the selected target with the current command group. Tab selects only. Right-click a target portrait, enemy nameplate or enemy body also attacks.', act: c => c.crewAttack(), need: 'sel' },
  { key: 'Z', action: 'stop', name: 'Stop', tip: 'Selected crew stand still and stay passive (no attacking, even when hit) until their next order.', act: c => c.stopSelected(), need: 'sel' },
  { key: 'X', action: 'attackMove', name: 'A-move', tip: 'Attack-move: then left-click the ground; selected crew walk there and fight anything on the way.', act: c => c.armAttackMove(), need: 'sel' },
  { key: 'G', action: 'heal', name: 'Clinic', tip: 'Selected outdoor crew walk to the clinic to heal (for ryo). Move indoor crew outside first.', act: c => c.healSelected(), need: 'street' },
  { key: 'C', action: 'selectAll', name: 'Hero', tip: 'Select your hero group, replacing the current selection (out on the island the hero too). During Rally, select the active Rally force. Ctrl+1–4 assigns a shortcut; 1–4 recalls it.', act: c => c.selectAll(), need: 'crew' },
  { key: 'Shift+C', action: 'selectTroops', name: 'Troops', tip: 'Select all your war troops where your hero is, replacing the current selection. Your hero group is left out (C selects it); out on the island the hero is selected too.', act: c => c.selectTroops(), need: 'troops' },
];
// The mount controls moved to the always-open Vehicle and mount panel (src/ride_panel.js, 2026-12-03).

const CSS = `
  #crewcommands .crewcmds { display: grid; grid-template-columns:repeat(auto-fit,minmax(min(58px,100%),1fr)); gap: 4px; padding: 5px 6px; background: linear-gradient(#14171d, #0b0d11);
    border: 1px solid rgba(233,194,122,.28); border-radius: 8px; box-shadow: 0 4px 14px rgba(0,0,0,.5); }
  #crewcommands .ccmd { position: relative; width: auto; min-height: 48px; height: auto; border-radius: 5px; border: 1px solid #5c4a2c; cursor: pointer;
    background: radial-gradient(circle at 50% 40%, #2b2f38, #101216); box-shadow: inset 0 0 6px rgba(0,0,0,.8); }
  #crewcommands .ccmd:hover { border-color: #ffd34d; }
  #crewcommands .ccmd .key { position: absolute; left: 3px; top: 2px; font: 700 12px/1 system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px #000; }
  #crewcommands .ccmd .nm { position: absolute; left: 0; right: 0; bottom: 5px; text-align: center; font: 700 13px/1 system-ui, sans-serif; color: #f1e6cb; text-shadow: 0 1px 2px #000; }
  #crewcommands .ccmd.off { filter: grayscale(1) brightness(.5); cursor: default; }
  #crewcommands .ccmd.on { border-color: #ffd34d; box-shadow: 0 0 6px rgba(255,190,60,.6); }
  #crewcommands .ccmd.press { border-color: #ffd34d; box-shadow: 0 0 8px rgba(255,190,60,.7); }`;

export function createCrewBar({ root, game, heroId, crewInput }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const strip = document.createElement('div');
  strip.className = 'crewcmds';
  root.appendChild(strip);
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  // key badges follow rebinding; Unbound shows red (2026-11-12)
  const keyOf = cmd => cmd.action ? keybinds.badge(cmd.action) : cmd.key;
  const keyEls = [];
  const paintKeys = () => { for (const [n, cmd] of keyEls) { if (!n) continue; const t = keyOf(cmd); n.textContent = t; n.classList.toggle('unbound', t === 'Unbound'); } };
  const buttons = CMDS.map(cmd => {
    const b = document.createElement('div');
    b.className = 'ccmd';
    b.innerHTML = `<span class="key"></span><span class="nm">${cmd.name}</span>`;
    keyEls.push([b.querySelector('.key'), cmd]);
    b.addEventListener('mousedown', e => {
      if (e.button !== 0 || b.classList.contains('off')) return;
      e.stopPropagation();
      cmd.act(crewInput);
      b.classList.add('press');
      setTimeout(() => b.classList.remove('press'), 150);
    });
    b.addEventListener('mouseenter', () => {
      const k = keyOf(cmd);
      tip.innerHTML = `<b>${cmd.name}</b><i${k === 'Unbound' ? ' class="unbound"' : ''}>${k}</i><p>${cmd.tip}</p>`;
      tip.hidden = false;
      const r = b.getBoundingClientRect();
      tip.style.left = `${Math.min(innerWidth - 270, Math.max(10, r.left + r.width / 2 - 130))}px`;
      if (r.top < 170) { tip.style.top = `${r.bottom + 10}px`; tip.style.bottom = 'auto'; }   // near the top of the screen the tip opens below
      else { tip.style.top = 'auto'; tip.style.bottom = `${innerHeight - r.top + 10}px`; }
    });
    b.addEventListener('mouseleave', () => { tip.hidden = true; });
    strip.appendChild(b);
    return { b, cmd };
  });
  paintKeys(); keybinds.subscribe(paintKeys);

  function update() {
    const S = game.state.entities, h = S[heroId];
    const usable = e => e && e.owner === h?.owner && e.type !== 'hero' && !e.guard && !e.dead;
    const crew = Object.values(S).some(usable);
    const outdoor = h?.place === 'street' && Object.values(S).some(e => usable(e) && e.place === 'street' && !e.downed && !e.jailed);
    const sel = crewInput.selected().some(id => usable(S[id]));
    const follow = crewInput.selected().some(id => usable(S[id]) && ['street', h?.place].includes(S[id].place));
    const street = crewInput.selected().some(id => usable(S[id]) && S[id].place === 'street');
    const sector = crewInput.selected().some(id => { const e = S[id]; return usable(e) && !e.downed && !e.jailed && !e.deployment?.transfer && game.state.deployment?.clans[h?.owner]?.sectors[e.deployment?.group]; });
    const troops = Object.values(S).some(e => usable(e) && e.warTroop && !e.downed);
    const available = { sel, follow, street, outdoor, crew, sector, troops };
    for (const { b, cmd } of buttons) { b.classList.toggle('off', !available[cmd.need]); if (cmd.need === 'troops') b.hidden = !troops; }   // the Troops button shows only while you have war troops
  }
  return { update };
}
