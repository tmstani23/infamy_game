// Winch hut card (world variety P7d, 2026-12-01; plan war_build/world_variety/p7_water_plan.md). Every road bridge on the
// island swings (sim/frontier/swing_bridges.js); a left-click on its winch hut opens this card: what the bridge is doing,
// who stands at the winch, how far the turn has got, and in a war the hand orders: Open, Close, Hold open, Hold shut, and
// Let the general decide (auto). The orders go through the normal frontier command ({ type: 'frontier', action:
// 'bridgeWinch' }), which refuses them out of a war or with nobody of yours at the hut (the reason shows on the button).
// In peace the bridge opens by itself for a passing ship, so the card only reports. Reads the snapshot; presentation only.
// createWinchCard({ game, view, heroId, send, world }) -> { open(id), close(), isOpen() }
const CSS = `
#winchcard{position:fixed;left:380px;top:120px;width:300px;box-sizing:border-box;padding:14px 16px 14px;z-index:34;color:var(--ln-text,#ecdcbc);font:500 13px/1.4 var(--ln-font,serif);
 background-color:var(--ln-wood,#23170f);background-image:linear-gradient(180deg,rgba(255,200,140,.06),rgba(0,0,0,.35)),var(--ln-grain);
 border:2px solid #6b5332;outline:1px solid #000;box-shadow:inset 0 0 0 1px rgba(240,205,132,.18),inset 0 0 14px 4px rgba(0,0,0,.6),0 14px 34px rgba(0,0,0,.8)}
#winchcard[hidden]{display:none}
#winchcard .sub{font:700 11px var(--ln-font,serif);color:var(--ln-faint,#9c8564)}
#winchcard h1{margin:0 0 8px;font:800 22px/1.1 var(--ln-font,serif);color:var(--ln-num,#f3e2bf)}
#winchcard .state{display:flex;align-items:baseline;gap:10px;padding:8px 10px;margin:0 -4px 10px;background:rgba(0,0,0,.35);box-shadow:inset 0 1px 3px #000}
#winchcard .state b{font:800 20px/1 var(--ln-font,serif);color:var(--ln-gold,#f0cd84)}
#winchcard .state span{color:var(--ln-dim,#c2a983)}
#winchcard .row{margin:4px 0;color:var(--ln-dim,#c2a983)}#winchcard .row b{color:var(--ln-num,#f3e2bf)}
#winchcard .bar{height:7px;margin:4px 0 8px;background:#120c0a;box-shadow:inset 0 1px 2px #000;border:1px solid #4a3a26}#winchcard .bar i{display:block;height:100%;background:linear-gradient(#e2b765,#9a6f2c)}
#winchcard .orders{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}
#winchcard button{font:700 14px var(--ln-font,serif);color:#f3e2bf;cursor:pointer;padding:7px 4px;border:1px solid #1a110b;
 background:linear-gradient(180deg,#5a4128,#3a2816);box-shadow:inset 0 1px 0 rgba(255,220,160,.25),0 2px 0 #0b0705}
#winchcard button:hover:not(:disabled){background:linear-gradient(180deg,#6e5031,#47311c);color:#fff3d6}
#winchcard button.on{background:linear-gradient(180deg,#7a2a1a,#4e170d);box-shadow:inset 0 0 0 1px #e2b765}
#winchcard button:disabled{opacity:.45;cursor:default}
#winchcard .gen{grid-column:1/3}
#winchcard .note{margin-top:10px;font-size:12px;color:var(--ln-faint,#9c8564)}
#winchcard .x{position:absolute;top:8px;right:10px;padding:2px 8px;font-size:12px}
.winchcue{position:fixed;z-index:20;transform:translate(-18px,-100%) rotate(-4deg);transform-origin:18px 100%;pointer-events:none;padding:9px 16px 10px 34px;white-space:nowrap;text-align:left;
 font:italic 800 16px/1.15 var(--ln-font,serif);letter-spacing:.3px;color:#1c0c06;filter:drop-shadow(0 5px 6px rgba(0,0,0,.85));
 background:radial-gradient(90% 120% at 22% 55%,#c9a468 0%,#a37c45 50%,#5e4424 100%);
 clip-path:polygon(0 50%,16px 0,97% 2px,100% 14%,98% 50%,100% 88%,96% 100%,16px 98%);animation:winchcue 1.1s ease-in-out infinite alternate}
.winchcue small{display:block;margin-top:3px;font:italic 700 13px var(--ln-font,serif);letter-spacing:0;color:#2e160a}
.winchcue i{position:absolute;right:9px;top:7px;width:17px;height:17px;border-radius:50%;background:radial-gradient(circle,#b8301c 0 3px,transparent 3px 5px,#a52a18 5px 7.5px,transparent 7.5px);opacity:.85}
.winchcue b{position:absolute;left:13px;top:50%;width:7px;height:7px;margin-top:-4px;border-radius:50%;background:#0c0603;box-shadow:0 0 0 2px #6a4c26}
@keyframes winchcue{from{opacity:.8}to{opacity:1}}`;

export function createWinchCard({ game, view, heroId, send, world = null }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'winchcard'; root.hidden = true; document.body.appendChild(root);
  let id = null, sig = '';
  const swing = () => game.frontier?.swing || null;
  const hero = () => game.state.entities[heroId];
  const reach = () => game.frontier?.data?.war?.swingBridge?.winchReach ?? 8;
  const river = v => { const w = world || game.frontier?.world, f = w?.fords?.find(c => c.id === v.id); return w?.rivers?.find(r => r.id === f?.river)?.name || 'river'; };   // world.json (main.js simOptions.world)
  function atHut(v) {   // the living people standing at the winch: yours and anyone else's
    const clan = hero()?.owner, R = reach(); let mine = 0, foes = 0;
    for (const e of Object.values(game.state.entities)) {
      if (e.place !== 'world' || e.dead || e.downed || e.aboard || !e.owner || Math.hypot(e.x - v.hut.x, e.z - v.hut.z) > R) continue;
      if (e.owner === clan) mine++; else foes++;
    }
    return { mine, foes };
  }
  function open(bridge) { id = bridge; sig = ''; render(); }
  function close() { id = null; root.hidden = true; sig = ''; }
  function render() {
    const v = id && swing()?.view(id), h = hero();
    if (!v || !h || h.place !== 'world') { if (id) close(); return; }
    const clan = h.owner, { mine, foes } = atHut(v), t = v.turn;
    const state = t <= 0 ? 'Shut' : t >= 1 ? 'Open' : v.open ? 'Opening' : 'Shutting';
    const what = t <= 0 ? 'Walkers cross, big ships wait' : t >= 1 ? 'Big ships pass, walkers wait' : 'Walkers and ships both wait';
    const ctl = v.inWar || v.test;   // v.test: TEST ONLY peace control (frontier.json war.swingBridge.peaceTest)
    const turning = ctl && v.want != null && v.want !== v.open && v.work > 0;
    const held = v.hold ? `Held ${v.hold} by ${v.holdBy === clan ? 'your hand' : 'the enemy'}` : 'Not held';
    const why = !ctl ? 'Only in a war, in peace it swings by itself for ships' : !mine ? 'Send someone to the winch hut first' : '';
    const on = m => (m === 'holdOpen' && v.hold === 'open' && v.holdBy === clan) || (m === 'holdShut' && v.hold === 'shut' && v.holdBy === clan) ? ' on' : '';
    const secs = game.frontier?.data?.war?.swingBridge?.winchSeconds ?? 5, left = Math.max(1, Math.ceil(secs * (1 - v.work)));
    const key = [id, state, what, mine, foes, turning && left, held, why].join('|');
    if (key === sig) return; sig = key;
    root.innerHTML = `<button class="x" data-act="close" title="Close (Esc)">Close</button>
<div class="sub">Swing bridge on the ${river(v)}</div><h1>Winch hut</h1>
<div class="state"><b>${state}</b><span>${what}</span></div>
${v.test ? '<div class="row">Test build, peace control on</div>' : ''}
${ctl ? `<div class="row">At the winch <b>${mine}</b> of yours and <b>${foes}</b> enemy${!mine && !foes ? '' : mine > foes ? ', yours work it' : mine < foes ? ', theirs work it' : ', even so it waits'}</div>
${turning ? `<div class="row">Winding it ${v.want ? 'open' : 'shut'}, <b>${left} s</b> left</div><div class="bar"><i style="width:${Math.round(v.work * 100)}%"></i></div>` : ''}
<div class="row">${held}</div>` : '<div class="row">In peace it opens by itself for a passing ship and shuts again after.</div>'}
<div class="orders">${[['open', 'Open'], ['shut', 'Close'], ['holdOpen', 'Hold open'], ['holdShut', 'Hold shut']].map(([m, l]) => `<button data-mode="${m}" class="${on(m).trim()}"${why ? ` disabled title="${why}"` : ''}>${l}</button>`).join('')}
<button class="gen" data-mode="auto"${why ? ` disabled title="${why}"` : ' title="Drop your hold: your general opens it for your ships and shuts it against the enemy"'}>Let the general decide</button></div>
${ctl && !mine ? '<div class="note">A unit of yours must stand at the hut to work the winch. The side with more units there works it.</div>' : ''}`;
    root.hidden = false;
  }
  root.addEventListener('click', ev => {
    if (ev.target.closest('[data-act=close]')) return close();
    const b = ev.target.closest('button[data-mode]'); if (!b || b.disabled || !id) return;
    send({ id: heroId, type: 'frontier', action: 'bridgeWinch', bridge: id, mode: b.dataset.mode });
    sig = ''; setTimeout(render, 120);
  });
  addEventListener('keydown', e => { if (id && e.code === 'Escape') close(); });
  // left-click (no drag) on a winch hut on the island: this card (capture: the crew's click handler still sees it)
  let down = null;
  const hutAt = (px, py) => {
    const h = hero(); if (!h || h.place !== 'world') return null;
    let best = null, bd = 46;
    for (const v of swing()?.list() || []) { const p = view.unitToScreen(v.hut.x, v.hut.z, 2.5), d = Math.hypot(p.x - px, p.y - py); if (d < bd) { bd = d; best = v; } }
    return best;
  };
  addEventListener('mousedown', e => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; }, { capture: true });
  addEventListener('mouseup', e => {
    if (e.button !== 0 || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    if (e.target?.closest?.('button, #winchcard, #bar, #selpanel, #controls')) return;
    const v = hutAt(e.clientX, e.clientY); if (v) open(v.id);
  }, { capture: true });
  setInterval(render, 250);
  // the winch ring (2026-12-04): the mouse on a winch hut, or its card open, shows the winch reach on the ground, tinted
  // for who works it now (render/swing_bridge_fx.js)
  let hover = null;
  addEventListener('mousemove', e => { hover = e.target?.closest?.('#winchcard, button, #bar, #selpanel, #controls') ? null : hutAt(e.clientX, e.clientY)?.id || null; }, { passive: true });
  function markFrame() {
    const bid = hover || id, v = bid && swing()?.view(bid);
    if (!v || !(v.inWar || v.test)) { view.setWinchMark?.(null); return; }   // (in peace nobody works it)
    const { mine, foes } = atHut(v);
    view.setWinchMark?.({ x: v.hut.x, z: v.hut.z, r: v.reach ?? reach(), tone: mine > foes ? 'yours' : foes > mine ? 'theirs' : 'even' });
  }
  setInterval(markFrame, 100);
  // 2026-12-03 ("ships shine red but bridge doesnt open"): in a war a shut bridge only opens by the winch, so while a
  // ship of yours waits at one with nobody of yours at its hut, a paper slip hangs over that hut saying what to do
  const cues = new Map();   // bridge id -> slip
  function cueFrame() {
    requestAnimationFrame(cueFrame);
    const h = hero(), clan = h?.owner, want = new Set();
    if (h && h.place === 'world' && swing()) for (const e of Object.values(game.state.entities)) if (e.ship && !e.dead && e.owner === clan && e.bridgeWait) want.add(e.bridgeWait);
    for (const bid of want) {
      const v = swing().view(bid); if (!v || v.open || !(v.inWar || v.test) || atHut(v).mine) { want.delete(bid); continue; }
      let el = cues.get(bid);
      if (!el) { el = document.createElement('div'); el.className = 'winchcue'; el.innerHTML = '<b></b>Ships waiting<small>Send a man to this winch hut</small><i></i>'; document.body.appendChild(el); cues.set(bid, el); }   // a luggage tag: eyelet, words, red seal
      const p = view.unitToScreen(v.hut.x, v.hut.z, 7);
      el.style.left = `${Math.round(p.x)}px`; el.style.top = `${Math.round(p.y)}px`;
    }
    for (const [bid, el] of cues) if (!want.has(bid)) { el.remove(); cues.delete(bid); }
  }
  requestAnimationFrame(cueFrame);
  return { open, close, isOpen: () => !!id };
}
