// Combat log window (2026-11-30, mock /mnt/project-files/war_build/combat_log/combat_log_mock.png): the lines from
// combat_log.js, newest first, twelve a page (no scrollbars), each type in its own colour, filter plaques per type and
// Mine only, a paper slip under the list that explains the line under the mouse (damage breakdown), and Later, Newest,
// 5 min back and Earlier. Shift+L or the scroll icon beside Ryo opens it; drag it by its title; Esc closes it.
// Presentation only.
import { TYPES, TYPE_NAME, PER_PAGE } from './combat_log.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLOR = { c: '#e4553a', e: '#7088e0', m: '#e8bd55', n: '#7fb055', w: '#b88a62' };
// game time from sim ticks (20 a second): 1:04:09 or 4:09
export function clockText(tick) {
  const s = Math.max(0, Math.floor((tick || 0) / 20)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
const ago = (t, now) => { const s = Math.max(0, Math.round(((now ?? t) - t) / 20)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min ago`; };
// the line with its verb in the type colour and its numbers bright
const VERB = /\b(hit|felled|dodged|used|is bleeding|is burning|Plus|Minus|Heat up|taunted nearby foes|struck from ambush|vanished into smoke|threw dynamite|caught a wild horse)\b/;
export const lineHtml = x => esc(x).replace(VERB, '<span class="v">$1</span>').replace(/\b(\d+)\b/g, '<b class="n">$1</b>');

const CSS = `
#combatlog{position:fixed;right:24px;top:110px;width:min(640px,calc(100vw - 32px));z-index:38;color:#eadfc6;font-family:var(--ln-font,Georgia,serif);
 background:linear-gradient(180deg,#2e1d13,#1d130c 40%,#170f0a);border:2px solid #3a2414;box-shadow:0 0 0 1px #6b4a2a inset,0 0 0 4px #120b07,0 0 0 5px #5a3e22,0 18px 50px #000d;border-radius:3px;user-select:none}
#combatlog[hidden]{display:none}
#combatlog .hd{position:relative;margin:12px 12px 0;padding:10px 18px 9px 18px;background:linear-gradient(90deg,#5a1712,#3a100d 70%,#2a0d0a);clip-path:polygon(0 0,100% 2%,99% 100%,1% 96%);cursor:move}
#combatlog .hd h2{margin:0;font-weight:800;font-size:28px;color:#f3e6c8;text-shadow:0 2px 0 #000}
#combatlog .hd .sub{font-size:14px;color:#d9b9a0}
#combatlog button{font:700 14px var(--ln-font,Georgia,serif);cursor:pointer;border:none;border-radius:0}
#combatlog .x{position:absolute;right:14px;top:14px;color:#e8dcc0;background:linear-gradient(#3a2a1c,#22170f);box-shadow:inset 0 0 0 1px #6b4c2c,0 2px 0 #000;padding:5px 11px;font-weight:500}
#combatlog .filt{display:flex;align-items:center;gap:4px;margin:14px 14px 0}
#combatlog .pl{--c:#a08060;padding:7px 11px 8px;color:#fbf0d8;text-shadow:0 1px 0 #000a;white-space:nowrap;
 background:linear-gradient(color-mix(in srgb,var(--c) 55%,#1a0f08),color-mix(in srgb,var(--c) 35%,#100a06));box-shadow:inset 0 0 0 1px #0008,inset 0 1px 0 #fff3,0 3px 0 #000a;clip-path:polygon(0 0,100% 0,100% 88%,92% 100%,8% 100%,0 88%)}
#combatlog .pl:hover{filter:brightness(1.15)}
#combatlog .pl.all.on,#combatlog .mine.on{background:linear-gradient(#8a6a3a,#5a4020);box-shadow:inset 0 0 0 1px #0008,inset 0 0 12px #ffd98a88,0 0 16px #ffb34a66,0 3px 0 #000a}
#combatlog .pl.off,#combatlog .mine{background:#120c08;color:#6e6150;box-shadow:inset 0 3px 6px #000,inset 0 0 0 1px #2a1e14;text-shadow:none}
#combatlog .mine{margin-left:auto;padding:7px 12px 8px;white-space:nowrap}
#combatlog .mine.on{color:#f6e8cf;text-shadow:0 1px 0 #000a}
#combatlog .rows{margin:10px 18px 0;padding:4px 0;min-height:${PER_PAGE * 29 + 34}px;background:#0c0806aa;box-shadow:inset 0 0 0 1px #3a2616,inset 0 4px 10px #000a}
#combatlog .day{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#c9a46a;margin:6px 12px 4px}
#combatlog .r{--rc:#888;position:relative;display:grid;grid-template-columns:70px 1fr;align-items:baseline;gap:6px;padding:5px 10px 5px 0;font-size:15.5px;color:#e6dac0;
 background:linear-gradient(90deg,color-mix(in srgb,var(--rc) 18%,transparent),transparent 45%);white-space:nowrap;overflow:hidden}
#combatlog .r:nth-of-type(odd){background-color:#ffffff07}
#combatlog .r:before{content:"";position:absolute;left:0;top:3px;bottom:3px;width:14px;background:var(--rc);clip-path:polygon(0 0,100% 10%,85% 45%,100% 70%,75% 100%,0 94%)}
#combatlog .r.hov{background:radial-gradient(ellipse at 30% 50%,#ffb34a30,transparent 70%)}
#combatlog .r .t{color:#c2ad84;font-size:13px;text-align:right}
#combatlog .r .tx{overflow:hidden;text-overflow:ellipsis}
#combatlog .r .v{font-weight:800;color:var(--rc)}
#combatlog .r .n{font-weight:800;color:#fff3dc}
#combatlog .none{padding:14px 18px;color:#9c8a6e}
#combatlog .slip{margin:12px 18px 0;padding:10px 16px 11px;min-height:52px;background:linear-gradient(#cdbb94,#b9a57c);color:#2a1a10;box-shadow:0 3px 0 #0008,inset 0 0 0 1px #8a7048,inset 0 0 30px #5a3e2266;clip-path:polygon(0 3%,100% 0,99.5% 100%,0.5% 97%)}
#combatlog .slip .h{display:flex;justify-content:space-between;gap:10px;font-size:15px;font-weight:800}
#combatlog .slip .h em{font-style:normal;font-weight:500;font-size:13px;color:#5b4430;white-space:nowrap}
#combatlog .slip .d{margin-top:5px;font-size:14px;color:#3f2c1c}
#combatlog .ft{display:flex;align-items:center;gap:6px;margin:12px 18px 16px}
#combatlog .arw{color:#f0e2c4;background:linear-gradient(#4a3420,#2a1c10);box-shadow:inset 0 0 0 1px #a07a46,0 3px 0 #000a;padding:7px 16px 8px;white-space:nowrap}
#combatlog .arw.al{clip-path:polygon(12px 0,100% 0,100% 100%,12px 100%,0 50%);padding-left:22px}
#combatlog .arw.ar{clip-path:polygon(0 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,0 100%);padding-right:22px}
#combatlog .j{color:#cdbb98;padding:7px 10px;background:#1a110b;box-shadow:inset 0 0 0 1px #4a3422;white-space:nowrap}
#combatlog .ft button:disabled{opacity:.45;cursor:default}
#combatlog .when{flex:1;text-align:center;font-size:15px;color:#e8bd55;font-weight:700;white-space:nowrap}
#combatlog .when small{display:block;font-size:12px;color:#9c8a6e;font-weight:500}
`;

export function createCombatLogWindow({ root, log, game, onOpen = () => {} }) {
  if (!document.getElementById('combatlogcss')) { const st = document.createElement('style'); st.id = 'combatlogcss'; st.textContent = CSS; document.head.appendChild(st); }
  const on = new Set(TYPES);
  let mine = false, page = 0, lines = [], rows = [], hov = -1, seen = 0, frozen = null;   // frozen: the list as it was when you paged back, so new lines do not shift it
  const now = () => game.state?.tick ?? 0;
  root.innerHTML = `<div class="hd"><h2>Combat log</h2><div class="sub">Your hero and troops, newest first</div><button class="x" data-x="1" title="Close (Esc)">Esc</button></div>
    <div class="filt"></div><div class="rows"></div><div class="slip"></div><div class="ft"></div>`;
  const $ = s => root.querySelector(s);
  function draw() {
    const all = on.size === TYPES.length;
    $('.filt').innerHTML = `<button class="pl all${all ? ' on' : ''}" data-all="1" title="Show every type">All</button>`
      + TYPES.map(y => `<button class="pl${on.has(y) ? '' : ' off'}" style="--c:${COLOR[y]}" data-y="${y}" title="Show or hide ${TYPE_NAME[y]} lines">${TYPE_NAME[y]}</button>`).join('')
      + `<button class="mine${mine ? ' on' : ''}" data-mine="1" title="Only fights your hero is in. Money, notices and news stay.">Mine only</button>`;
    if (!page || !frozen) { lines = log.list({ types: all ? null : on, mine }); frozen = page ? lines.slice() : null; } else lines = frozen;
    const pages = Math.max(1, Math.ceil(lines.length / PER_PAGE)); page = Math.min(Math.max(0, page), pages - 1);
    rows = lines.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    let head = null;
    $('.rows').innerHTML = rows.length ? rows.map((r, i) => { const k = `${r.d}|${r.nt}`, hd = k !== head ? `<div class="day">Day ${esc(r.d)}, ${r.nt ? 'night' : 'day'}</div>` : ''; head = k;
      return `${hd}<div class="r${i === hov ? ' hov' : ''}" style="--rc:${COLOR[r.y]}" data-i="${i}"><span class="t">${clockText(r.t)}</span><span class="tx">${lineHtml(r.x)}</span></div>`; }).join('')
      : `<div class="none">${log.size ? 'No lines of the chosen kinds.' : 'Nothing has happened yet.'}</div>`;
    slip();
    const first = rows[0], last = rows[rows.length - 1], fresh = page > 0 ? log.size - seen : 0;
    $('.ft').innerHTML = `<button class="arw al" data-p="-1"${page ? '' : ' disabled'} title="Newer lines">Later</button>`
      + `<button class="j" data-new="1"${page ? '' : ' disabled'} title="Back to the newest line">${fresh > 0 ? `Newest, ${fresh} new` : 'Newest'}</button>`
      + `<span class="when" title="Page ${page + 1} of ${pages}, ${lines.length} lines">${first ? `${clockText(last.t)} to ${clockText(first.t)}` : 'No lines'}<small>Page ${page + 1} of ${pages}</small></span>`
      + `<button class="j" data-back="300"${page < pages - 1 ? '' : ' disabled'} title="Jump five minutes further back">5 min back</button>`
      + `<button class="arw ar" data-p="1"${page < pages - 1 ? '' : ' disabled'} title="Older lines">Earlier</button>`;
    if (!page) seen = log.size;
  }
  function slip() {
    const r = rows[hov] || rows[0];
    $('.slip').innerHTML = r ? `<div class="h"><span>${esc(r.x)}</span><em>Day ${esc(r.d)}, ${clockText(r.t)}, ${ago(r.t, now())}</em></div>${r.h ? `<div class="d">${esc(r.h)}</div>` : ''}`
      : '<div class="d">Point at a line to read more about it.</div>';
  }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.x) return close();
    if (b.dataset.all) { TYPES.forEach(y => on.add(y)); page = 0; }
    else if (b.dataset.y) { const y = b.dataset.y; if (on.size === TYPES.length) { on.clear(); on.add(y); } else if (on.has(y)) { on.delete(y); if (!on.size) TYPES.forEach(t => on.add(t)); } else on.add(y); page = 0; }
    else if (b.dataset.mine) { mine = !mine; page = 0; }
    else if (b.dataset.p) page += Number(b.dataset.p);
    else if (b.dataset.new) page = 0;
    else if (b.dataset.back) page = Math.max(page + 1, log.pageBack(lines, page, Number(b.dataset.back)));
    if (!page || b.dataset.all || b.dataset.y || b.dataset.mine) frozen = null;
    if (!frozen && page) { lines = log.list({ types: on.size === TYPES.length ? null : on, mine }); frozen = lines.slice(); }
    hov = -1; draw(); b.blur?.();
  });
  root.addEventListener('mouseover', e => { const r = e.target.closest('.r'); const i = r ? Number(r.dataset.i) : -1; if (i === hov || i < 0) return;
    root.querySelector('.r.hov')?.classList.remove('hov'); r.classList.add('hov'); hov = i; slip(); });
  root.addEventListener('mouseleave', () => { hov = -1; root.querySelector('.r.hov')?.classList.remove('hov'); slip(); });
  // clicks, wheel turns and right-clicks on the window stay in it: no crew orders, box selection or camera zoom underneath
  for (const ev of ['mousedown', 'mouseup', 'wheel', 'dblclick']) root.addEventListener(ev, e => e.stopPropagation());
  // drag by the title band
  $('.hd').addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    const r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = m => { root.style.right = 'auto'; root.style.transform = 'none';
      root.style.left = `${Math.max(0, Math.min(innerWidth - 80, m.clientX - dx))}px`; root.style.top = `${Math.max(0, Math.min(innerHeight - 40, m.clientY - dy))}px`; };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); e.preventDefault();
  });
  let timer = null, lastSize = -1;
  function open() { root.hidden = false; page = 0; hov = -1; draw(); onOpen(); frozen = null; timer ||= setInterval(() => { if (hov < 0 && log.size !== lastSize) { lastSize = log.size; draw(); } }, 500); }
  function close() { root.hidden = true; clearInterval(timer); timer = null; }
  return { open, close, toggle: () => root.hidden ? open() : close(), isOpen: () => !root.hidden };
}
