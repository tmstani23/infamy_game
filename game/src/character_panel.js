import { createItemGrid } from './inventory_ui.js';
import { createHeroPreview } from './render/hero_preview.js';
import { effectOf } from './item_detail.js';
import { createItemCard, gearPreview, itemCardHtml } from './item_card.js';
import { hudIcon } from './hud_icons.js';
import { ITEMS, EQUIPMENT_SLOTS } from './sim/inventory.js';
import { GROUND_ITEMS } from './sim/gear_catalog.js';
// Character page formats authoritative snapshots; it owns no stat formulas.
import { formatStat, modifierDisplay } from './character_stat_format.js';
import { sharedKeybinds, SLOT_ACTION } from './keybinds.js';
const keybinds = sharedKeybinds();
// Character sheet (2026-11-30): one fixed-size window, no scrolling. Every attribute shows on a two-column ledger with
// fixed-height rows, so the hover preview only changes the numbers (it used to grow the rows and shake the bag).
const FIGHT_ROWS = ['normalHit', 'attackInterval', 'range', 'critChance', 'critMultiplier', 'lifesteal'];   // left column; every other row goes in Body
const STAT_ICONS = {   // small drawn marks beside each attribute (svg paths, no text glyphs)
  normalHit: '<path d="M3 17 15 5l2-3-3 2L2 16z"/>', attackInterval: '<circle cx="10" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 11V6" stroke="currentColor" stroke-width="2"/>',
  range: '<path d="M2 10h16M14 6l4 4-4 4" stroke="currentColor" stroke-width="2" fill="none"/>', critChance: '<path d="M10 1l2.5 6.5L19 10l-6.5 2.5L10 19l-2.5-6.5L1 10l6.5-2.5z"/>',
  critMultiplier: '<path d="M2 18 9 11M11 9l7-7M4 4l12 12" stroke="currentColor" stroke-width="2.4"/>', lifesteal: '<path d="M10 2c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z"/>',
  health: '<path d="M10 18 2.5 10.5A4.5 4.5 0 0 1 10 5a4.5 4.5 0 0 1 7.5 5.5z"/>', regen: '<path d="M8 3h4v5h5v4h-5v5H8v-5H3V8h5z"/>', damageTaken: '<path d="M10 1 17 4v6c0 4-3 7-7 9-4-2-7-5-7-9V4z"/>',
  dodge: '<path d="M3 15c5 0 9-4 10-11 2 4 3 8 1 11-2 3-7 3-11 0z"/>', walk: '<ellipse cx="7" cy="12" rx="3" ry="5"/><ellipse cx="14" cy="8" rx="3" ry="5"/>',
  run: '<path d="M2 6h9M1 10h8M3 14h7" stroke="currentColor" stroke-width="2"/><ellipse cx="15" cy="10" rx="3" ry="5"/>',
};
const LOW_HP = 0.4;   // same as the action bar's low health warning: the bar turns red and pulses under 40%
export { formatStat, modifierDisplay };

export function createCharacterPanel({ game, heroId, catalog, button, send, onOpen = () => {}, onClose = () => {} }) {
  const root = document.createElement('section'); root.id = 'characterpage'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Hero character');
  root.classList.add('sheet');
  root.innerHTML = '<div class="character-window"><header><span class="sheet-crest"></span><h2>Character</h2><button type="button" class="character-close" aria-label="Close character page" title="Close (Esc)">Esc</button></header>'
    + '<div class="character-layout"><aside><div class="hero-art"><canvas class="hero-preview" aria-label="Hero preview with equipped effects"></canvas></div><span class="hero-clan"></span><h3 class="hero-name"></h3>'
    + '<div class="hp-row"><div class="character-health"><div></div></div><span class="character-hp"></span></div>'
    + '<div class="character-equipment"><h3>Worn</h3><div class="equipment-grid"></div></div><div class="character-passives"></div></aside>'
    + '<main><div class="sheet-tabs" role="tablist"><button type="button" role="tab" class="sheet-tab on" data-page="gear" aria-selected="true">Gear</button><button type="button" role="tab" class="sheet-tab" data-page="abilities" aria-selected="false">Abilities</button></div>'
    + '<div class="sheet-page page-gear"><div class="stat-ledger"><div class="stat-col"><h4>Fighting</h4><div class="character-stats fight-stats"></div></div><div class="stat-col"><h4>Body</h4><div class="character-stats body-stats"></div></div></div>'
    + '<section class="character-inventory"><h3>Bag <span class="inventory-count"></span></h3><div class="gear-grid"></div></section>'
    + '<section class="character-supplies"><h3>Field supplies</h3><div class="supply-row">'
    + '<button type="button" class="sup use-bandage"><img src="../assets/items/bandage.png" alt=""><span><b>Bandage</b><small class="sup-line"></small></span><kbd class="sup-key"></kbd></button>'
    + '<button type="button" class="sup use-lantern"><img src="art/props/war_lantern.png" alt=""><span><b class="sup-name">War Lantern</b><small class="sup-line"></small></span></button>'
    + '<div class="sup stolen-chest" hidden tabindex="0"><span class="chest-art"><img src="art/props/iron_chest.png" alt=""><i></i><i></i><i></i><i></i></span><span><b>Stolen chest</b><small class="chest-loot"></small></span></div>'
    + '<div class="sup hide-stock" hidden tabindex="0"><svg viewBox="4 6 48 44" aria-hidden="true"><path d="M12 13c5-5 27-5 32 0l5 9-6 5 3 15c-9 4-27 4-36 0l3-15-6-5z" fill="#8a6440" stroke="#2b1a0c" stroke-width="2"/><path d="M16 20c7 3 17 3 24 0M20 34c5 2 11 2 16 0" stroke="#5b3f24" stroke-width="2" fill="none"/></svg><span><b class="hide-head">Hides</b><small class="hide-list"></small></span></div>'
    + '</div></section></div>'
    + '<div class="sheet-page page-abilities" hidden><div class="character-abilities"></div></div></main></div>'
    + '<footer><span class="foot-hints"><span><b>Click</b> wear</span><span><b>Right-click</b> wear or drop</span><span><b>Drag out</b> drop</span><span><b>Right-click worn gear</b> take off</span></span><span class="inventory-notice" role="status"></span><span class="foot-close"></span></footer></div>';
  document.body.appendChild(root);
  const $ = s => root.querySelector(s), rows = new Map(), abilities = new Map(), passiveRows = new Map();
  const command = (action, detail) => send({id:heroId, type:'inventory', action, ...detail});
  // hovering an item: the item card beside it and the Attributes rows show what wearing it (or taking it off) would change (2026-11-24)
  const card = createItemCard(); let hovered = null;   // { key, button, worn }
  const hover = worn => (key, button) => { if (button && !slip.hidden) return; hovered = button ? { key, button, worn } : null; if (!button) card.hide(); update(); };
  // a bag item (2026-11-26): click wears it; right-click opens a slip, Wear or Drop; dragged out of the window it is dropped
  const drop = index => send({id:heroId, type:'groundItem', action:'drop', index});
  const slip = document.createElement('div'); slip.className = 'bag-slip'; slip.hidden = true; slip.setAttribute('role', 'menu');
  slip.innerHTML = '<b class="slip-name"></b><button type="button" role="menuitem" data-do="wear">Wear</button><button type="button" role="menuitem" data-do="drop">Drop on the ground</button><small class="slip-why"></small>';
  $('.character-window').appendChild(slip); let slipAt = null;
  const closeSlip = () => { slip.hidden = true; slipAt = null; };
  slip.addEventListener('click', e => { const act = e.target.closest('[data-do]')?.dataset.do; if (!act || slipAt == null) return;
    e.stopPropagation(); if (act === 'wear') command('equip', {index: slipAt}); else drop(slipAt); closeSlip(); });
  function openSlip(index, button, event) {
    const hero = game.state.entities[heroId], id = game.inventory.status(hero).bag?.[index]; if (!ITEMS[id]) return;
    slipAt = index; hovered = null; card.hide();
    // a relic never leaves the clan (sim/ground_items.js refuses it, 2026-11-27): Drop is greyed out with the reason (2026-12-01)
    const relic = !!ITEMS[id].relic, can = !relic && game.groundItems?.canDrop(hero), mins = Math.round(GROUND_ITEMS.lifeSeconds / 60);
    slip.querySelector('.slip-name').textContent = ITEMS[id].name;
    const d = slip.querySelector('[data-do="drop"]'); d.disabled = !can;
    d.title = can ? `It lies there as a small bundle for ${mins} minutes, then is gone. Anyone can pick it up with Space, rivals too.` : relic ? 'A relic stays with your clan: it cannot be dropped' : 'Only outdoors: on a street or out on the island';
    slip.querySelector('.slip-why').textContent = can ? '' : relic ? 'A relic stays with your clan' : 'Drop outdoors only';
    const box = $('.character-window').getBoundingClientRect(); slip.hidden = false;
    const w = slip.getBoundingClientRect();
    slip.style.left = `${Math.min(event.clientX - box.left, box.width - w.width - 8)}px`; slip.style.top = `${Math.min(event.clientY - box.top, box.height - w.height - 8)}px`;
    slip.querySelector('[data-do="wear"]').focus();
  }
  root.addEventListener('pointerdown', e => { if (!slip.hidden && !slip.contains(e.target)) closeSlip(); }, true);
  const bag = createItemGrid($('.gear-grid'), {activate:index => command('equip', {index}), hover: hover(false), menu: openSlip, frame: '#characterpage .character-window',
    dragOut: drop });   // indoors the sim refuses with a notice
  const equipment = createItemGrid($('.equipment-grid'), {equipment:true, activate:slot => command('unequip', {slot}), hover: hover(true)});
  let open = false, previousFocus = null;
  // animated front view with the real weapon glow and gear auras (render/hero_preview.js)
  const preview = createHeroPreview({ canvas: $('.hero-preview'), catalog });
  [...$('.equipment-grid').children].forEach((button, i) => {
    const fx = document.createElement('span'); fx.className = 'slot-effect'; button.appendChild(fx);
    button.addEventListener('mouseenter', () => preview.focus(i)); button.addEventListener('mouseleave', () => preview.focus(null));
    button.addEventListener('focus', () => preview.focus(i)); button.addEventListener('blur', () => preview.focus(null));
  });
  // Gear / Abilities tabs: two pages in the same fixed window (no scrolling)
  let page = 'gear';
  function showPage(name) {
    page = name; root.querySelectorAll('.sheet-tab').forEach(t => { const on = t.dataset.page === name; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); });
    $('.page-gear').hidden = name !== 'gear'; $('.page-abilities').hidden = name !== 'abilities';
    if (name !== 'gear') { hovered = null; card.hide(); closeSlip(); }
  }
  root.querySelectorAll('.sheet-tab').forEach(t => t.addEventListener('click', () => showPage(t.dataset.page)));
  $('.use-bandage').addEventListener('click',()=>{send({id:heroId,type:'item',action:'bandage'});setOpen(false);});
  // horse whistles were taken out (2026-11-08): H calls your mount from anywhere, the Vehicles panel's Call picks another
  let raidTarget;$('.use-lantern').addEventListener('click',()=>{if(raidTarget){send({id:heroId,type:'business',action:'raid',business:raidTarget});setOpen(false);}});
  function setOpen(on) {
    if (open === on) return;
    open = on; root.hidden = !on; button?.setAttribute('aria-expanded', String(on));
    if (on) { previousFocus = document.activeElement; onOpen(); update(); $('.character-close').focus(); }
    else { hovered = null; card.hide(); closeSlip(); preview.focus(null); preview.pause(); onClose(); previousFocus?.focus?.(); }
  }
  $('.character-close').addEventListener('click', () => setOpen(false));
  root.addEventListener('click', e => { if (e.target === root && !bag.justDragged()) setOpen(false); });
  root.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' && !slip.hidden) { e.preventDefault(); closeSlip(); return; }
    if (e.key === 'Escape' || ['character', 'inventory'].includes(keybinds.lookup(e))) { e.preventDefault(); setOpen(false); }
    if (e.key === 'Tab') {
      const stops = [...root.querySelectorAll('button:not(:disabled), summary, [tabindex="0"]')].filter(el => el.getClientRects().length), first = stops[0], last = stops.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }
  });
  for (const type of ['mousedown', 'mouseup', 'contextmenu', 'wheel']) root.addEventListener(type, e => { e.stopPropagation(); if (type === 'contextmenu') e.preventDefault(); });
  button?.addEventListener('click', () => setOpen(!open));
  function update() {
    if (!open) return;
    const hero = game.state.entities[heroId], snapshot = game.stats.snapshot(hero); if (!snapshot) return;
    const inv = game.inventory.status(hero);
    const supply=game.state.clans[hero.owner],cooldown=Math.max(0,Math.ceil(((inv.bandageReadyAt||0)-game.state.tick)/20));
    { const b = $('.use-bandage'), line = `${inv.bandages||0} of 2${hero.bandaging?', healing':cooldown?', ready in '+cooldown+' s':', stand still 6 s'}`;
      if (b.querySelector('.sup-line').textContent !== line) b.querySelector('.sup-line').textContent = line;
      const key = keybinds.badge('useItem'); if (b.querySelector('.sup-key').textContent !== key) b.querySelector('.sup-key').textContent = key;
      b.title = 'Bandage: heals over 6 s while you stand still. Moving, attacking or taking damage interrupts it.'; }
    $('.use-bandage').disabled=!inv.available||!(inv.bandages>0)||cooldown>0||!!hero.bandaging||hero.hp>=hero.maxHp;
    raidTarget=Object.values(game.state.businesses).find(b=>game.businesses.canRaid(heroId,b.id).ok)?.id;
    { const l = $('.use-lantern'), name = `War Lantern, ${supply.lanterns||0}`, line = raidTarget ? `Raid ${game.state.businesses[raidTarget].name||'this business'}` : 'Night only, no rival near';
      if (l.querySelector('.sup-name').textContent !== name) l.querySelector('.sup-name').textContent = name;
      if (l.querySelector('.sup-line').textContent !== line) l.querySelector('.sup-line').textContent = line;
      l.title = 'War Lantern: approach a rival business at night, then click here to raid it.'; }
    $('.use-lantern').disabled=!raidTarget;
    bag(inv.bag, inv.available); equipment(inv.equipment, inv.available && inv.bag?.includes(null), 'Remove to inventory');
    // train robbery (2026-11-21): the stolen chest the hero carries, with what is inside (hover for the rules)
    { const el = $('.stolen-chest'), loot = hero.chest?.loot, text = loot ? Object.entries(loot).filter(([, n]) => n >= 1).map(([r, n]) => `${Math.round(n)} ${r}`).join(', ') || 'Empty' : '';
      el.hidden = !loot;
      if (loot && el.dataset.loot !== text) { el.dataset.loot = text; el.querySelector('.chest-loot').textContent = text;
        el.title = `Stolen chest: ${text}. Take it to one of your town halls or your war camp banner and press Space to cash it in. If your hero is knocked out, the chest drops where they fall, and any hero can pick it up.`; el.setAttribute('aria-label', el.title); } }
    // hides and gall from the hunt (wildlife W5): sold with Space at a built market in one of your towns
    { const el = $('.hide-stock'), have = Object.entries(game.state.clans?.[hero.owner]?.hides || {}).filter(([, n]) => n > 0);
      const prices = game.wildAnimals?.prices?.() || {}, worth = Math.round(have.reduce((v, [k, n]) => v + n * (prices[k] || 0), 0));
      const text = have.map(([k, n]) => `${n} ${k.replace(/_/g, ' ')}${n > 1 ? 's' : ''}`).join(', ');
      el.hidden = !have.length;
      if (have.length && el.dataset.list !== text) { el.dataset.list = text; el.querySelector('.hide-list').textContent = `${text}, ${worth} ryo`;
        el.title = `Hides: ${text}, worth ${worth} ryo. Take them to a built market in one of your towns and press Space to sell them.`; el.setAttribute('aria-label', el.title); } }
    { const t = `${inv.bag?.filter(Boolean).length || 0} of ${inv.bag?.length || 24}`; if ($('.inventory-count').textContent !== t) $('.inventory-count').textContent = t; }
    { const t = `${keybinds.badge('inventory')} or ${keybinds.badge('character')} close`; if ($('.foot-close').textContent !== t) $('.foot-close').textContent = t; }
    const notice = game.state.clans[hero.owner]?.notice;
    $('.inventory-notice').textContent = notice && game.state.tick - notice.tick < 100 ? notice.text : '';
    root.dataset.clan = snapshot.faction || snapshot.kind;
    $('.hero-name').textContent = snapshot.name; $('.hero-clan').textContent = snapshot.clan;
    { const k = snapshot.maxHp ? snapshot.hp / snapshot.maxHp : 0, t = `${Math.ceil(snapshot.hp)} of ${snapshot.maxHp}`;
      if ($('.character-hp').textContent !== t) $('.character-hp').textContent = t;
      $('.character-health div').style.width = `${Math.max(0, Math.min(100, k * 100))}%`; $('.hp-row').classList.toggle('low', k < LOW_HP); }
    preview.draw(hero);
    [...$('.equipment-grid').children].forEach((button, i) => {
      const fx = effectOf(ITEMS[inv.equipment?.[EQUIPMENT_SLOTS[i]]]), el = button.querySelector('.slot-effect'), text = fx ? fx.short : '';
      if (el.textContent !== text) { el.textContent = text; el.style.setProperty('--fx', fx?.color || 'transparent'); }
    });
    // the hovered item: what it would change, for the card and the Attributes rows
    let changes = new Map();
    if (hovered) {
      const id = hovered.worn ? inv.equipment?.[hovered.key] : inv.bag?.[hovered.key], item = ITEMS[id];
      if (!item || !inv.available) card.hide();
      else {
        const slot = item.slot, rows = gearPreview(game, hero, slot, hovered.worn ? null : id), now = ITEMS[inv.equipment?.[slot]];
        changes = new Map(rows.map(r => [r.key, r]));
        card.show(hovered.button, itemCardHtml(id, { worn: hovered.worn, rows, replaces: !hovered.worn && now ? now.name : null,
          action: hovered.worn ? (inv.bag?.includes(null) ? 'Right-click to take off' : 'Bag full') : item.relic ? 'Click to wear; a relic cannot be dropped' : 'Click to wear, right-click to drop' }));
      }
    }
    for (const row of snapshot.rows) {
      let record = rows.get(row.key);
      if (!record) {   // icon, name, dot leader, value: one fixed-height line
        const el = document.createElement('div'); el.className = 'character-stat'; el.tabIndex = 0;
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); icon.setAttribute('viewBox', '0 0 20 20'); icon.setAttribute('aria-hidden', 'true'); icon.innerHTML = STAT_ICONS[row.key] || '<circle cx="10" cy="10" r="3"/>';
        const label = document.createElement('span'), dots = document.createElement('span'), current = document.createElement('strong');
        label.className = 'stat-label'; dots.className = 'stat-dots'; el.append(icon, label, dots, current); $(FIGHT_ROWS.includes(row.key) ? '.fight-stats' : '.body-stats').appendChild(el);
        record = { el, label, current, shown: '' }; rows.set(row.key, record);
      }
      const change = modifierDisplay(row), next = changes.get(row.key);
      if (record.label.textContent !== row.label) record.label.textContent = row.label;
      record.el.classList.toggle('item-preview', !!next); record.el.classList.toggle('item-worse', next?.kind === 'bad');
      // the hovered item: old value, arrow, new value and the change, in the same line (nothing grows)
      const html = next ? `<small class="stat-was">${next.from}</small><i></i><u>${next.to}</u> <em>${next.delta}</em>` : formatStat(row, row.value);
      if (record.shown !== html) { record.shown = html; if (next) record.current.innerHTML = html; else record.current.textContent = html; }
      record.current.className = next ? `preview ${next.kind}` : change.changed ? `modified ${change.kind}` : '';
      const detail = `Base ${formatStat(row, row.base)}, change ${change.text}, now ${formatStat(row, row.value)}. ${[...row.sources, row.note].filter(Boolean).join(', ') || 'No active modifiers.'}`;
      if (record.el.title !== detail) { record.el.title = detail; record.el.setAttribute('aria-label', `${row.label}: ${detail}`); }
    }
    for (const passive of snapshot.passives) {
      let el = passiveRows.get(passive.id);
      if (!el) { el = document.createElement('div'); el.className = 'character-passive'; el.tabIndex = 0; el.innerHTML = '<span class="passive-seal" aria-hidden="true"><svg viewBox="0 0 30 30"><g fill="none" stroke="currentColor" stroke-width="2.6"><path d="M4 22a6 6 0 0 1 12 0M14 22a6 6 0 0 1 12 0M9 15a6 6 0 0 1 12 0"/><path d="M7 22a3 3 0 0 1 6 0M17 22a3 3 0 0 1 6 0M12 15a3 3 0 0 1 6 0"/></g></svg></span><span><b></b><small></small></span>'; $('.character-passives').appendChild(el); passiveRows.set(passive.id, el); }
      el.querySelector('b').textContent = passive.name; el.querySelector('small').textContent = passive.status; el.title = passive.description; el.classList.toggle('active', passive.active);   // long text in the hover
    }
    for (const a of snapshot.abilities) {   // the Abilities page keeps every ability open
      let el = abilities.get(a.key);
      if (!el) { el = document.createElement('details'); el.innerHTML = '<summary><i class="ab-ico"></i><kbd></kbd><b></b><span></span></summary><p></p>'; el.querySelector('.ab-ico').innerHTML = hudIcon(a.kind); el.open = true; el.querySelector('summary').addEventListener('click', e => e.preventDefault()); $('.character-abilities').appendChild(el); abilities.set(a.key, el); }
      { const kb = el.querySelector('kbd'), t = SLOT_ACTION[a.key] ? keybinds.badge(SLOT_ACTION[a.key]) : a.key; kb.textContent = t; kb.classList.toggle('unbound', t === 'Unbound'); } el.querySelector('b').textContent = a.name;
      el.querySelector('span').textContent = a.remaining > 0 ? `${Math.ceil(a.remaining)}s remaining` : `${a.cooldown}s cooldown`;
      el.querySelector('p').textContent = a.about;
    }
  }
  // I / Inventory button: open at the bag (closes if it is already open)
  function showInventory() { if (open) return setOpen(false); setOpen(true); showPage('gear'); }
  return { update, showInventory, toggle: () => setOpen(!open), close: () => { if (open) setOpen(false); }, isOpen: () => open };
}
