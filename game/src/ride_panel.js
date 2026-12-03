// Vehicle and mount panel (2026-12-03, "it should adapt to whatever vehicle / mount youre in"). Always open; it
// replaced the collapsible Mount row under the crew commands (src/crew_bar.js). Mock: project files vehicle_panel/.
//   top plaque  what the hero is in or on: a ship (warship or transport), a rickshaw or omnibus, a horse, or on foot;
//               its picture, name, what it is doing, its health in numbers, its hold or seats, and its commands
//   horse tag   hangs under it: your horse (portrait, where she is) with Whistle (H), Stay here and To stable;
//               one line while you ride her (she is already on the plaque)
// Presentation and input only: every button sends the same command its key or the old buttons sent.
import { sprintOn, setSprint } from './input.js';
import { portrait } from './portraits.js';
import { sharedKeybinds } from './keybinds.js';
import { SPECIALS, specialsOf, specialView } from './sim/special_cast.js';
import { PAINTED } from './hud_icons.js';
const keybinds = sharedKeybinds();

// brass glyphs (masks, the same way as the crew command icons)
const svg = d => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill='#000' fill-rule='evenodd' d='${d}'/></svg>`)}")`;
const GLYPH = {
  anchor: svg('M12 1.5a2.6 2.6 0 0 1 1.2 4.9V8h3.3v2.2h-3.3v9.1c2.8-.4 4.9-2.3 5.5-4.8l-1.9.4 3.2-4.4 1.2 5.3-1.4-.9c-.9 3.9-4.3 6.6-7.8 6.6s-6.9-2.7-7.8-6.6l-1.4.9 1.2-5.3 3.2 4.4-1.9-.4c.6 2.5 2.7 4.4 5.5 4.8v-9.1H7.5V8h3.3V6.4A2.6 2.6 0 0 1 12 1.5Zm0 1.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z'),
  down: svg('M10 2h4v10h4.5L12 20.5 5.5 12H10Z M3 21h18v2H3Z'),
  up: svg('M10 22h4V12h4.5L12 3.5 5.5 12H10Z M3 1h18v2H3Z'),
  shoe: svg('M5 3h3.4v8.5a3.6 3.6 0 0 0 7.2 0V3H19v8.5a7 7 0 0 1-14 0Z M3.6 3h5.2v2.2H3.6Z M15.2 3h5.2v2.2h-5.2Z'),
  alloff: svg('M3 3h3.4v8H9L4.7 17 .4 11H3Z M10.3 3h3.4v8h2.6L12 17l-4.3-6h2.6Z M17.6 3H21v8h2.6l-4.3 6-4.3-6h2.6Z M0 20h24v2.5H0Z'),
  allon: svg('M3 17h3.4V9H9L4.7 3 .4 9H3Z M10.3 17h3.4V9h2.6L12 3 7.7 9h2.6Z M17.6 17H21V9h2.6l-4.3-6-4.3 6h2.6Z M0 20h24v2.5H0Z'),
  door: svg('M3 2h11v20H3Z M5.5 11.2a1.2 1.2 0 1 0 0 .1Z M15 10h4V7l5 5-5 5v-3h-4Z'),
  speed: svg('M2 4l7 8-7 8h4.5l7-8-7-8Z M10.5 4l7 8-7 8H15l7-8-7-8Z'),
  hold: svg('M8 2h8l6 6v8l-6 6H8l-6-6V8Z M6.5 10.5h11v3h-11Z'),
  pick: svg('M3 3h7v2.4H5.4V10H3Z M14 3h7v7h-2.4V5.4H14Z M3 14h2.4v4.6H10V21H3Z M18.6 14H21v7h-7v-2.4h4.6Z M9 9h6v6H9Z'),
  eye: svg('M12 5c5.5 0 9.5 4.6 10.5 7-1 2.4-5 7-10.5 7S2.5 14.4 1.5 12C2.5 9.6 6.5 5 12 5Zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'),
};
const MOUSE = svg('M12 1.5c3.9 0 7 3.1 7 7v7c0 3.9-3.1 7-7 7s-7-3.1-7-7v-7c0-3.9 3.1-7 7-7Zm-1 2.2c-2.4.5-4 2.5-4 4.8v1h4Z M13 3.7V9.5h4v-1c0-2.3-1.6-4.3-4-4.8Z');
const PAINT_ID = { board: 'boarding', breakoff: 'boarding', deckgun: 'gatling', bowcannon: 'bow_cannon', broadside: 'broadside' };
const PERSON = `<svg viewBox="0 0 12 12"><circle cx="6" cy="3.2" r="2.2" fill="currentColor"/><path d="M1.8 12c0-3.2 1.9-5 4.2-5s4.2 1.8 4.2 5z" fill="currentColor"/></svg>`;

const CSS = `
#ridepanel { position: fixed; left: 16px; top: 250px; width: 300px; z-index: 13; font-family: var(--ln-font, Georgia, serif); color: #ecdcbc; }
.map-active #ridepanel, .prematch #ridepanel { display: none; }
#ridepanel * { font-family: var(--ln-font, Georgia, serif) !important; box-sizing: border-box; }
#ridepanel .rp-main { position: relative; padding: 6px; border: 10px solid transparent; border-image: url(../art/ui/lantern_frame.png) 36 round; background-clip: padding-box;
  background-color: #1a0f0b; background-image: radial-gradient(ellipse 70% 55% at 8% 0%, rgba(255,165,70,.30), transparent 72%), linear-gradient(180deg, rgba(26,12,8,.45), rgba(6,3,2,.92)), var(--ln-grain);
  box-shadow: 0 10px 26px rgba(0,0,0,.85); }
#ridepanel .rp-stamp { position: absolute; right: -16px; top: -16px; width: 32px; height: 32px; transform: rotate(6deg); border-radius: 3px; z-index: 3;
  background: radial-gradient(circle at 35% 30%, #c4462c, #7a1f12 75%); box-shadow: 0 0 0 2px #2a0806, 0 3px 6px rgba(0,0,0,.7), inset 0 0 0 2px rgba(255,210,180,.25);
  font: 800 20px/32px var(--ln-font); color: #fbe9d0; text-align: center; }
#ridepanel .rp-head { display: flex; gap: 8px; align-items: center; }
#ridepanel .rp-pic { width: 52px; height: 52px; flex: none; border-radius: 2px; background: #0a0604 center/cover no-repeat; display: grid; place-items: center;
  box-shadow: inset 0 2px 6px #000, 0 0 0 1px #0a0604, 0 0 0 2px #c99a52; font: 800 26px var(--ln-font); color: #f0cd84; cursor: pointer; }
#ridepanel .rp-info { flex: 1; min-width: 0; }
#ridepanel .rp-name { display: block; font: 800 17px/1.1 var(--ln-font); color: #f7e6c2; text-shadow: 0 1px 0 #000, 0 0 10px rgba(255,170,80,.25); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ridepanel .rp-stat { display: block; font: 700 13.5px/1.3 var(--ln-font); color: #f0dcb2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ridepanel .rp-hp { position: relative; height: 15px; margin-top: 3px; border-radius: 2px; background: #120b07; box-shadow: inset 0 2px 3px #000, 0 0 0 1px #5a4430, 0 0 0 2px #0a0604; overflow: hidden; }
#ridepanel .rp-hp[hidden] { display: none; }
#ridepanel .rp-hp .f { position: absolute; inset: 0 auto 0 0; background: linear-gradient(180deg, #a4c26a, #5d7a2c 60%, #3e5520); }
#ridepanel .rp-hp .f.mid { background: linear-gradient(180deg, #e0b65a, #9c7426 60%, #6b4c16); }
#ridepanel .rp-hp .f.low { background: linear-gradient(180deg, #e0704a, #9c3520 60%, #6b1e10); animation: rpPulse 1s ease-in-out infinite alternate; }
@keyframes rpPulse { to { filter: brightness(1.45); } }
#ridepanel .rp-hp::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), rgba(0,0,0,.5) calc(10% - 1px) 10%); }
#ridepanel .rp-hp span { position: absolute; inset: 0; z-index: 1; text-align: center; font: 800 11.5px/15px var(--ln-font); color: #fff6e2; text-shadow: -1px 0 #000, 1px 0 #000, 0 -1px #000, 0 1px #000; }
#ridepanel .rp-seats { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 5px; align-items: center; min-height: 16px; }
#ridepanel .rp-seats .l { font: 700 12.5px var(--ln-font); color: #e3cfa6; margin-right: 3px; white-space: nowrap; }
#ridepanel .rp-seats .s { width: 15px; height: 15px; border-radius: 2px; background: #2e2218; color: #e9d6a8; box-shadow: inset 0 1px 2px #000, 0 0 0 1px #0a0604; }
#ridepanel .rp-seats .s svg { width: 11px; height: 11px; margin: 2px; display: block; }
#ridepanel .rp-seats .s.h { background: linear-gradient(180deg, #d9a84e, #8a6424); color: #2a1a0a; }
#ridepanel .rp-seats .s.e { background: #120b07; box-shadow: inset 0 1px 3px #000, 0 0 0 1px #3a2616; }
#ridepanel .rp-cmds { display: grid; grid-template-columns: repeat(auto-fit, minmax(62px, 1fr)); gap: 5px; margin-top: 7px; }
#ridepanel .rc { position: relative; height: 66px; border-radius: 3px; cursor: pointer; user-select: none;
  background: radial-gradient(ellipse 90% 70% at 50% 0%, rgba(255,200,140,.10), transparent 70%), linear-gradient(180deg, #2a1810, #120a07 60%, #0a0504);
  box-shadow: 0 0 0 1px #050302, 0 0 0 2px #3a2414, inset 0 1px 0 rgba(255,210,160,.22), inset 0 -3px 0 rgba(0,0,0,.6), 0 3px 4px rgba(0,0,0,.6); }
#ridepanel .rc:hover { box-shadow: 0 0 0 1px #050302, 0 0 0 2px rgba(201,154,82,.8), inset 0 1px 0 rgba(255,210,160,.25); }
#ridepanel .rc.on { box-shadow: inset 0 0 12px rgba(255,170,80,.4), 0 0 0 1px #050302, 0 0 0 2px #f0c060, 0 0 12px rgba(255,180,80,.5); }
#ridepanel .rc.off { opacity: .5; cursor: default; }
#ridepanel .rc.press { box-shadow: 0 0 0 1px #050302, 0 0 0 2px #ffd34d, 0 0 8px rgba(255,190,60,.7); }
#ridepanel .rc .k { position: absolute; left: 3px; top: 3px; z-index: 2; padding: 1px 3px; font: 800 10.5px/1.1 var(--ln-font); white-space: nowrap; color: #fbe9d0;
  background: linear-gradient(180deg, #b23a24, #7a1f12); box-shadow: 0 0 0 1px #2a0806, inset 0 1px 0 rgba(255,200,170,.3); border-radius: 2px; }
#ridepanel .rc .k.unbound { background: #3a2616; color: #c2a983; }
#ridepanel .mk { position: absolute; left: 4px; top: 4px; width: 13px; height: 13px; background: #c9a46a; -webkit-mask: ${MOUSE} center/contain no-repeat; mask: ${MOUSE} center/contain no-repeat; }
#ridepanel .rc .on-word { position: absolute; right: 4px; top: 3px; font: 800 11px var(--ln-font); color: #ffd890; text-shadow: 0 0 6px rgba(255,170,60,.9); }
#ridepanel .med { position: absolute; left: 50%; top: 6px; width: 36px; height: 36px; transform: translateX(-50%); border-radius: 50%; overflow: hidden;
  background: radial-gradient(circle at 50% 35%, #2a1a10, #080403); box-shadow: 0 0 0 1.5px #0a0604, 0 0 0 3px #b08440, inset 0 2px 5px #000; }
#ridepanel .med img { position: absolute; inset: 0; width: 100%; height: 100%; }
#ridepanel .med .gi { position: absolute; left: 50%; top: 7px; width: 22px; height: 22px; transform: translateX(-50%); background: linear-gradient(180deg, #ffe7ae, #e0b66a 45%, #9c7432);
  -webkit-mask: var(--i) center/contain no-repeat; mask: var(--i) center/contain no-repeat; }
#ridepanel .med .sweep { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(rgba(0,0,0,0) 0 var(--p, 0%), rgba(0,0,0,.72) var(--p, 0%) 100%); }
#ridepanel .med .big { position: absolute; inset: 0; display: grid; place-items: center; font: 800 15px var(--ln-font); color: #fff2d2; text-shadow: 0 0 4px #000, 0 0 2px #000; }
#ridepanel .rc .n { position: absolute; left: 0; right: 0; bottom: 5px; text-align: center; font: 700 13px/1 var(--ln-font); color: #ecdcbc; text-shadow: 0 1px 2px #000; white-space: nowrap; }
#ridepanel .rp-util { display: flex; gap: 2px; margin: 7px -6px -6px; padding: 4px 6px; background: linear-gradient(180deg, #0a0604, #130c08); box-shadow: inset 0 3px 6px #000; border-top: 1px solid #3a2414; }
#ridepanel .rp-util:empty { display: none; }
#ridepanel .ru { position: relative; flex: 1; padding: 4px 0 3px 22px; text-align: center; font: 700 12.5px var(--ln-font); color: #e6d4ad; white-space: nowrap; cursor: pointer; border-radius: 2px; }
#ridepanel .ru:hover { color: #ffe2a8; background: rgba(255,190,110,.06); }
#ridepanel .ru.off { opacity: .45; cursor: default; }
#ridepanel .ru .k { position: absolute; left: 3px; top: 50%; transform: translateY(-50%); padding: 1px 3px; font: 800 9.5px/1.1 var(--ln-font); color: #fbe9d0; background: linear-gradient(180deg, #b23a24, #7a1f12); border-radius: 2px; }
#ridepanel .ru .mk { top: 50%; transform: translateY(-50%); }
#ridepanel .ru .gi { display: inline-block; width: 12px; height: 12px; margin-right: 5px; vertical-align: -1px; background: linear-gradient(180deg, #ffe7ae, #c9a050); -webkit-mask: var(--i) center/contain no-repeat; mask: var(--i) center/contain no-repeat; }
#ridepanel .rp-tagwrap { position: relative; margin: 0 18px; padding-top: 11px; }
#ridepanel .rp-tagwrap::before, #ridepanel .rp-tagwrap::after { content: ""; position: absolute; top: -2px; width: 3px; height: 15px; background: linear-gradient(#8a6a3c, #5a4024); border-radius: 2px; box-shadow: 0 1px 2px #000; }
#ridepanel .rp-tagwrap::before { left: 22px; } #ridepanel .rp-tagwrap::after { right: 22px; }
#ridepanel .rp-tag { padding: 7px 8px 8px; border-radius: 4px; background-color: #24170e; background-image: linear-gradient(180deg, rgba(255,180,90,.10), transparent 50%), var(--ln-grain), linear-gradient(180deg, #3a281a, #24170e);
  box-shadow: 0 0 0 2px #0a0604, 0 0 0 3px #6b4c2c, 0 8px 16px rgba(0,0,0,.8), inset 0 1px 0 rgba(255,220,170,.2); }
#ridepanel .rp-tag .row { display: flex; gap: 8px; align-items: center; }
#ridepanel .rp-tag .sp { width: 36px; height: 36px; flex: none; border-radius: 2px; background: #0a0604 center/cover no-repeat; box-shadow: inset 0 2px 5px #000, 0 0 0 1px #c99a52;
  display: grid; place-items: center; color: #f0cd84; font-size: 16px; cursor: pointer; }
#ridepanel .rp-tag .tx { flex: 1; min-width: 0; }
#ridepanel .rp-tag b { display: block; font: 800 14px var(--ln-font); color: #f2e2c0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ridepanel .rp-tag i { display: block; font: 700 12.5px var(--ln-font); font-style: normal; color: #e3cfa6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ridepanel .rp-tag i.g { color: #b9d98a; } #ridepanel .rp-tag i.a { color: #f0cd84; }
#ridepanel .rp-tag .who { align-self: flex-start; font: italic 700 12px var(--ln-font); color: #f0cd84; text-shadow: 0 0 6px rgba(255,170,60,.4); white-space: nowrap; }
#ridepanel .rp-tag.one .sp { display: none; }
#ridepanel .rp-tag.one .tx { display: flex; gap: 6px; align-items: baseline; }
#ridepanel .rp-tag.one .tx b { flex: none; }
#ridepanel .rp-btns { display: flex; gap: 4px; margin-top: 6px; }
#ridepanel .rp-btns button { position: relative; flex: 1; padding: 5px 0 4px 18px; border: none; border-radius: 3px; cursor: pointer; white-space: nowrap; font: 700 12px var(--ln-font); color: #ecdcbc;
  background: linear-gradient(180deg, #2a1810, #120a07); box-shadow: 0 0 0 1px #050302, inset 0 1px 0 rgba(255,210,160,.2), inset 0 -2px 0 rgba(0,0,0,.6); }
#ridepanel .rp-btns button:hover:not(:disabled) { box-shadow: 0 0 0 1px #050302, 0 0 0 2px rgba(201,154,82,.8); }
#ridepanel .rp-btns button:disabled { cursor: default; color: #7a6650; background: linear-gradient(180deg, #140d09, #0e0906); box-shadow: inset 0 2px 4px #000, 0 0 0 1px #4a3322; }
#ridepanel .rp-btns button .k { position: absolute; left: 4px; top: 50%; transform: translateY(-50%); padding: 0 3px; font: 800 9.5px/1.3 var(--ln-font); color: #fbe9d0; background: linear-gradient(180deg, #b23a24, #7a1f12); border-radius: 2px; }
#ridepanel .rp-btns button:disabled .k { filter: grayscale(1) brightness(.6); }
#ridepanel .rp-btns button .mk { left: 5px; top: 50%; transform: translateY(-50%); width: 11px; height: 11px; }
#ridepanel .rp-btns button[hidden] { display: none; }`;

const SHIP_STATUS = { stay: 'Lying still', move: 'Sailing', attackmove: 'Attack-moving', land: 'Sailing in to land', unload: 'Letting everyone off', engage: 'Closing on a target', station: 'Holding station' };
const hpClass = f => f < 0.25 ? 'low' : f < 0.6 ? 'mid' : '';

export function createRidePanel({ root, game, heroId, crewInput, catalog = null, units = null, jump = () => {}, send = () => {} }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const make = (tag, cls, parent, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (parent) parent.appendChild(n); return n; };
  const main = make('div', 'rp-main', root);
  const stamp = make('span', 'rp-stamp', main);
  const head = make('div', 'rp-head', main);
  const pic = make('span', 'rp-pic', head);
  const info = make('div', 'rp-info', head);
  const nameEl = make('span', 'rp-name', info), statEl = make('span', 'rp-stat', info);
  const hpEl = make('div', 'rp-hp', info), hpFill = make('div', 'f', hpEl), hpTxt = make('span', '', hpEl);
  const seatsEl = make('div', 'rp-seats', main);
  const cmdsEl = make('div', 'rp-cmds', main);
  const utilEl = make('div', 'rp-util', main);
  const tagWrap = make('div', 'rp-tagwrap', root);
  const tag = make('div', 'rp-tag', tagWrap);
  const tagRow = make('div', 'row', tag);
  const tPic = make('span', 'sp', tagRow, '♞');
  const tTx = make('div', 'tx', tagRow), tName = make('b', '', tTx), tStat = make('i', '', tTx);
  make('span', 'who', tagRow, 'Your horse');
  const tBtns = make('div', 'rp-btns', tag);
  const mkBtn = (label, key, tipText, m) => { const b = make('button', '', tBtns); b.type = 'button'; b.dataset.m = m; b.title = tipText; b.innerHTML = `${key ? `<span class="k">${key}</span>` : '<span class="mk"></span>'}${label}`; return b; };
  const callBtn = mkBtn('Whistle', 'H', 'H: she comes to you, out of the stable or from wherever she is', 'call');
  const stayBtn = mkBtn('Stay here', '', 'She stays where she is: you get off if you ride her, and a call is off', 'stay');
  const stableBtn = mkBtn('To stable', '', 'Back to your nearest stable, where she is stored (H brings her out)', 'stable');
  for (const el of [main, tagWrap]) el.addEventListener('mousedown', e => e.stopPropagation());

  const tip = make('div', 'tip', document.body); tip.hidden = true;
  const showTip = (el, html) => {
    tip.innerHTML = html; tip.hidden = false;
    const r = el.getBoundingClientRect();
    tip.style.left = `${Math.min(innerWidth - 270, Math.max(10, r.right + 10))}px`;
    tip.style.top = `${Math.max(10, Math.min(innerHeight - 160, r.top))}px`; tip.style.bottom = 'auto';
  };

  const H = () => game.state.entities[heroId];
  const myHorse = () => { const h = H(); return h && game.mounts?.mountOf(h.owner); };
  const usable = (e, h) => e && e.owner === h?.owner && e.type !== 'hero' && !e.guard && !e.dead;
  const shipOf = h => { const s = h?.inShip && game.state.entities[h.inShip]; return s?.ship && !s.dead ? s : null; };
  const busOf = h => { const v = !h?.inShip && h?.aboard && game.state.entities[h.aboard]; return v && game.omnibus?.isVehicle(v) ? v : null; };
  const ridden = h => { if (!h?.mounted) return null; const m = game.state.entities[h.ride?.horse]; return m && !m.dead ? m : myHorse(); };
  const keyOf = action => keybinds.badge(action);

  tPic.addEventListener('dblclick', () => { const horse = myHorse(), h = H(); if (horse && !horse.stored && horse.place === h?.place) jump(horse); });
  tBtns.addEventListener('click', e => {
    const b = e.target.closest?.('button'), m = b?.dataset.m, horse = myHorse(); if (!m || !horse || b.disabled) return;
    if (m === 'call') send({ id: heroId, type: 'mount', whistle: horse.id });
    else if (m === 'stay') send({ id: heroId, type: 'mount', stay: true });
    else send({ id: heroId, type: 'garage', action: 'recall', unit: horse.id });
    b.blur();
  });
  pic.addEventListener('dblclick', () => { const v = cur?.vehicle; if (v) jump(v); });

  // ---- the commands of the thing the hero is in ------------------------------------------------------------------
  // a command: { id, name, key (text) | action (keybind id) | mouse, glyph | paint, tip, act, avail(), on(), cool(), util }
  function commandsFor(kind, v) {
    const h = H();
    const sel = () => crewInput.select([v.id]);
    if (kind === 'ship') {
      const guns = specialsOf(units, v).map(id => ({ id, name: SPECIALS[id].name.replace('Deck ', ''), mouse: true, paint: PAINT_ID[id] || id, special: id,
        tip: `${SPECIALS[id].targeted ? 'Click, then left-click the target. ' : ''}Right-click: auto on or off. With the ship selected the Shift key on the action bar does the same.` }));
      return [...guns,
        { id: 'land', name: 'Land all', mouse: true, glyph: 'anchor', tip: 'Everyone off: a ship on the water sails in to the nearest shore first (the same as Q with the ship selected).',
          act: () => send({ id: heroId, type: 'ship', action: 'unload', ships: [v.id] }), avail: () => (game.ships?.riders(v).length || 0) > 0 },
        { id: 'hold', name: 'Hold still', key: 'Z', glyph: 'hold', util: true, tip: 'The ship stops and holds fire (Z with the ship selected).',
          act: () => send({ id: heroId, type: 'order', place: v.place, units: [v.id], kind: 'stop' }) },
        { id: 'pick', name: 'Select ship', mouse: true, glyph: 'pick', util: true, tip: 'Select the ship: then right-click water to sail, and the Shift keys aim its guns.', act: sel }];
    }
    if (kind === 'bus') return [
      { id: 'out', name: 'Step out', action: 'ability1', glyph: 'door', tip: 'Everyone steps out and it parks (Q).', act: () => crewInput.omnibusKey() },
      { id: 'gallop', name: 'Full speed', key: 'Shift', glyph: 'speed', tip: 'Drive at full speed until you press Shift or click here again.', act: () => setSprint(!sprintOn()), avail: () => !!H()?.ride, on: () => sprintOn() },
      { id: 'pick', name: v.type === 'rickshaw' ? 'Select rickshaw' : 'Select omnibus', mouse: true, glyph: 'pick', util: true, tip: 'Select it: then right-click the ground to send it there.', act: sel }];
    const crewRiding = () => Object.values(game.state.entities).some(e => usable(e, H()) && e.mounted);
    const world = () => H()?.place === 'world';
    if (kind === 'horse') return [
      { id: 'off', name: 'Get off', action: 'horse', glyph: 'down', tip: 'Get off your horse (H).', act: () => crewInput.mountKey() },
      { id: 'gallop', name: 'Gallop', key: 'Shift', glyph: 'shoe', tip: 'Gallop at full speed (3.75x run) until you press Shift or click here again.', act: () => setSprint(!sprintOn()), on: () => sprintOn() },
      { id: 'group', name: crewRiding() ? 'All off' : 'Mount up', nameFn: () => crewRiding() ? 'All off' : 'Mount up', action: 'mountGroup', glyphFn: () => crewRiding() ? 'alloff' : 'allon',
        tip: 'Your selected crew (or the crew following you) get on horses; again: everyone off (Shift+H).', act: () => crewInput.mountUpKey() }];
    // on foot
    const busNear = () => world() && !!game.omnibus?.near(H(), 4).some(b => !game.omnibus.riders(b).length);
    return [
      { id: 'ride', name: 'Ride', action: 'horse', glyph: 'up', tip: 'On the island: ride your horse, or call her and she gallops to you (H). In the city H hires crew.', act: () => crewInput.mountKey(), avail: () => world() && !!myHorse() },
      { id: 'group', name: 'Mount up', nameFn: () => crewRiding() ? 'All off' : 'Mount up', action: 'mountGroup', glyphFn: () => crewRiding() ? 'alloff' : 'allon',
        tip: 'You and your selected crew (or the crew following you) get on horses; again: everyone off (Shift+H).', act: () => crewInput.mountUpKey(), avail: () => world() && !!myHorse() },
      { id: 'getin', name: 'Get in', action: 'ability1', glyph: 'door', tip: 'Right beside a parked omnibus or rickshaw: you and your followers get in (Q).', act: () => crewInput.omnibusKey(), avail: busNear }];
  }

  let cur = null;   // { sig, kind, vehicle, cmds: [{ c, el, ... }] }
  function build(kind, v) {
    cmdsEl.textContent = ''; utilEl.textContent = '';
    const list = commandsFor(kind, v).map(c => {
      const el = make('div', c.util ? 'ru' : 'rc', c.util ? utilEl : cmdsEl);
      const badge = c.mouse ? make('span', 'mk', el) : make('span', 'k', el);
      let med = null, gi = null, sweep = null, big = null, onWord = null;
      if (!c.util) {
        med = make('span', 'med', el);
        if (c.paint && PAINTED.has(c.paint)) { const img = make('img', '', med); img.src = `../assets/ui/abilities/${c.paint}.png`; img.alt = ''; img.draggable = false; }
        else { gi = make('span', 'gi', med); }
        if (c.special) { sweep = make('span', 'sweep', med); big = make('span', 'big', med); sweep.hidden = big.hidden = true; }
        onWord = make('span', 'on-word', el, 'ON'); onWord.hidden = true;
      } else if (c.glyph) { gi = make('span', 'gi', el); gi.style.setProperty('--i', GLYPH[c.glyph]); }
      const nm = make('span', c.util ? '' : 'n', el, c.name);
      if (gi && !c.util) gi.style.setProperty('--i', GLYPH[c.glyph] || GLYPH.pick);
      const cell = { c, el, badge, gi, sweep, big, onWord, nm, view: null, glyph: c.glyph };
      el.addEventListener('mousedown', e => {
        if (e.button !== 0 || el.classList.contains('off')) return;
        e.stopPropagation();
        if (c.special) fireSpecial(c.special); else c.act();
        el.classList.add('press'); setTimeout(() => el.classList.remove('press'), 150);
      });
      if (c.special && !SPECIALS[c.special].noAuto) el.addEventListener('contextmenu', e => {
        e.preventDefault(); const vw = cell.view; if (!vw?.have) return;
        send({ id: heroId, type: 'special', ability: c.special, units: [v.id], auto: !(vw.auto === vw.have) });
      });
      el.addEventListener('mouseenter', () => {
        const k = c.mouse ? 'Click' : c.action ? keyOf(c.action) : c.key;
        const vw = cell.view, auto = c.special && !SPECIALS[c.special].noAuto ? `<div><span>Auto</span>${vw?.auto ? 'on' : 'off'}</div>` : '';
        showTip(el, `<b>${cell.nm.textContent}</b><i>${k}</i>${auto}<p>${c.tip}</p>`);
      });
      el.addEventListener('mouseleave', () => { tip.hidden = true; });
      return cell;
    });
    return list;
  }
  function fireSpecial(id) {
    const v = cur?.vehicle; if (!v) return;
    const vw = specialView({ state: game.state, units }, id, [v.id]); if (!vw.ready) return;
    const go = p => send({ id: heroId, type: 'special', ability: id, units: [v.id], ...(p ? { x: p.x, z: p.z } : {}) });
    if (SPECIALS[id].targeted) crewInput.armTarget(q => go(q), id); else go(null);
  }

  let tagKey = '', headKey = '';
  function update() {
    const h = H(), S = game.state.entities;
    const ship = shipOf(h), bus = !ship && busOf(h), horseRide = !ship && !bus && ridden(h);
    const kind = ship ? 'ship' : bus ? 'bus' : horseRide ? 'horse' : 'foot';
    const v = ship || bus || horseRide || null;
    if (!h?.ride && sprintOn()) setSprint(false);   // off when he gets off (as the old Sprint button did)
    // rebuild the buttons when what he is in changes (a warship boarding swaps Board for Break off: the specials are in the key)
    const sig = `${kind}|${v?.id || ''}|${ship ? specialsOf(units, ship).join(',') : ''}`;
    if (!cur || cur.sig !== sig) { tip.hidden = true; cur = { sig, kind, vehicle: v, cmds: build(kind, v) }; headKey = ''; }
    cur.vehicle = v;

    // the plaque
    const maxHp = v ? (v.maxHp || units?.types?.[v.type]?.hp || 0) : 0;
    const status = kind === 'ship' ? (v.board ? 'Boarding' : v.fighting ? 'Fighting' : SHIP_STATUS[v.sorder?.kind] || 'Lying still')
      : kind === 'bus' ? (h.ride ? 'Driving' : 'Riding along')
      : kind === 'horse' ? (sprintOn() ? 'Galloping' : 'Trotting')
      : h?.place === 'world' ? 'Out on the island' : 'In the city';
    const crewCount = n => n === 1 ? '1 crew' : `${n} crew`;
    let seatsHtml = '', extra = '';
    if (kind === 'ship' || kind === 'bus') {
      const riders = kind === 'ship' ? game.ships?.riders(v) || [] : game.omnibus?.riders(v) || [];
      const room = kind === 'ship' ? game.ships?.holdOf?.(v) ?? riders.length : units?.rules?.[v.type]?.seats ?? (v.type === 'rickshaw' ? 2 : 8);
      const others = riders.filter(u => u.id !== heroId);
      seatsHtml = `<span class="l">${kind === 'ship' ? 'Hold' : 'Seats'} ${riders.length} / ${room}</span>` + [...riders.filter(u => u.id === heroId), ...others].slice(0, 16)
        .map(u => `<div class="s${u.id === heroId ? ' h' : ''}" title="${(u.name || u.type || '').replace(/"/g, '')}">${PERSON}</div>`).join('') + '<div class="s e"></div>'.repeat(Math.max(0, Math.min(16, room) - Math.min(16, riders.length)));
      extra = others.length ? `, ${others.length} aboard` : '';
    } else if (kind === 'horse') {
      const riding = Object.values(S).filter(e => usable(e, h) && e.mounted).length;
      seatsHtml = riding ? `<span class="l">Crew riding with you: ${riding}</span>` : '';
    }
    const hpNow = v ? Math.max(0, Math.round(v.hp ?? maxHp)) : 0;
    const name = kind === 'ship' ? (v.name || (v.warUnit === 'warship' ? 'Warship' : v.warUnit === 'transport' ? 'Transport' : 'Ship'))
      : kind === 'bus' ? (v.type === 'rickshaw' ? 'Rickshaw' : 'Omnibus') : kind === 'horse' ? (v.name || 'Your horse') : 'On foot';
    const url = v && catalog && v.model ? portrait(catalog, v.model, () => { headKey = ''; }, kind === 'horse' ? { x: 0.26, y: 0.26, w: 0.48 } : undefined) : null;
    const hk = `${kind}|${name}|${status}${extra}|${hpNow}/${maxHp}|${seatsHtml}|${url ? 1 : 0}`;
    if (hk !== headKey) {
      headKey = hk;
      stamp.textContent = kind === 'ship' ? '船' : kind === 'bus' ? '車' : kind === 'horse' ? '馬' : '徒';
      nameEl.textContent = name; statEl.textContent = status + extra;
      hpEl.hidden = !v || !maxHp;
      if (v && maxHp) { const f = Math.max(0, Math.min(1, hpNow / maxHp)); hpFill.style.width = `${f * 100}%`; hpFill.className = `f ${hpClass(f)}`; hpTxt.textContent = `${hpNow} / ${maxHp}`; }
      seatsEl.innerHTML = seatsHtml; seatsEl.hidden = !seatsHtml;
      if (url) { pic.style.backgroundImage = `url(${url})`; pic.textContent = ''; }
      else if (kind === 'ship') { const p = v.warUnit === 'warship' ? 'broadside' : 'boarding'; pic.style.backgroundImage = PAINTED.has(p) ? `url(../assets/ui/abilities/${p}.png)` : ''; pic.textContent = PAINTED.has(p) ? '' : '船'; }
      else { pic.style.backgroundImage = ''; pic.textContent = kind === 'bus' ? '乗' : kind === 'horse' ? '♞' : '徒'; }
      pic.title = v ? 'Double-click: the camera goes to it' : '';
    }
    // the buttons
    for (const cell of cur.cmds) {
      const { c, el } = cell;
      if (c.nameFn) { const t = c.nameFn(); if (cell.nm.textContent !== t) cell.nm.textContent = t; }
      if (c.glyphFn && cell.gi) { const g = c.glyphFn(); if (g !== cell.glyph) { cell.glyph = g; cell.gi.style.setProperty('--i', GLYPH[g]); } }
      if (!c.mouse) { const t = c.action ? keyOf(c.action) : c.key; if (cell.badge.textContent !== t) cell.badge.textContent = t; cell.badge.classList.toggle('unbound', t === 'Unbound'); }
      let avail = c.avail ? c.avail() : true, on = c.on ? c.on() : false;
      if (c.special && v) {
        const vw = cell.view = specialView({ state: game.state, units }, c.special, [v.id]);
        avail = vw.have > 0 && (vw.ready > 0 || vw.nextReadyAt > 0);
        on = !!vw.firing;
        const left = vw.ready ? 0 : Math.max(0, (vw.nextReadyAt - (game.state.tick ?? 0)) / 20);
        cell.sweep.hidden = cell.big.hidden = !(left > 0 && left < 600);
        if (left > 0) { cell.big.textContent = `${Math.ceil(left)}s`; cell.sweep.style.setProperty('--p', `${Math.max(0, 100 - left * 10)}%`); }
      }
      el.classList.toggle('off', !avail);
      el.classList.toggle('on', !!on && avail);
      if (cell.onWord) cell.onWord.hidden = !(on && avail) || !!c.special;
    }
    updateTag(h, kind);
  }

  // the horse tag, always there
  function updateTag(h, kind) {
    const horse = myHorse();
    const near = horse && h && horse.place === h.place && !horse.stored ? Math.hypot(horse.x - h.x, horse.z - h.z) : null;
    const status = !horse ? 'Raise or buy one at a stable' : horse.stored ? 'At the stable' : horse.recall ? 'Going to the stable'
      : horse.rider === heroId ? 'Under you' : horse.rider ? 'Ridden by your crew' : horse.called === heroId ? `Coming to you, ${Math.round(near ?? 0)} m`
      : horse.called ? 'Going to your crew' : near != null ? (near < 12 ? 'Beside you' : `Staying, ${Math.round(near)} m away`) : 'Staying';
    const tone = horse?.rider === heroId || (near != null && near < 12) ? 'g' : horse?.called === heroId ? 'a' : '';
    const one = !!horse && horse.rider === heroId && kind === 'horse';
    const url = horse && catalog ? portrait(catalog, horse.model, () => { tagKey = ''; }, { x: 0.26, y: 0.26, w: 0.48 }) : null;
    const key = `${horse?.id}|${horse?.name}|${status}|${one}|${url ? 1 : 0}|${h?.place}`;
    if (key === tagKey) return;
    tagKey = key;
    tag.classList.toggle('one', one);
    tName.textContent = horse ? horse.name || 'Your horse' : 'No horse';
    tStat.textContent = status; tStat.className = tone;
    tPic.style.backgroundImage = url ? `url(${url})` : ''; tPic.textContent = url ? '' : '♞';
    callBtn.hidden = one;
    callBtn.disabled = !horse || h?.place !== 'world' || horse.rider === heroId;
    stayBtn.disabled = !horse || !!horse.stored || horse.place !== 'world';
    stableBtn.disabled = !horse || !!horse.stored || !!horse.recall;
  }
  return { update };
}
