// In-game Save menu (2026-12-04): the news-sheet wall of the start screen Load menu, over the paused game.
// Opened from Settings, Save and load. The paper slip names today's sheet, the red seal saves; a click on a sheet
// loads it (second click confirms), Overwrite and Tear down show on hover. Styles: start_paint.css (#savewall.sp).
import { defaultLabel, slug, sortSaves, willOverwrite } from './save_menu.js';
import { pageCount, pageOf, wallHTML, PAGING_HTML, sheetFor } from './news_sheets.js';

export function createSaveWall({ host, saves, onBack = () => {} }) {
  const root = document.createElement('div'); root.id = 'savewall'; root.className = 'sp'; root.hidden = true;
  root.innerHTML = `<div class="sp-stage"><section class="sp-page sp-wallpage" aria-label="Save and load">
      <div class="sp-save-slip"><strong>Print today's sheet</strong><label>Name<input class="sp-save-name" type="text" maxlength="40" placeholder="Save name"></label></div>
      <button type="button" class="sp-seal sp-save-seal" title="Save the match"><span>Save</span></button>
      <div class="sp-sheets"></div>
      ${PAGING_HTML}
      <button type="button" class="sp-seal sp-back" title="Back to Settings"><span>Back</span></button>
      <p class="sp-note sp-load-note" role="status" aria-live="polite"></p>
      <div class="sp-light" aria-hidden="true"></div>
    </section></div>`;
  host.appendChild(root);
  const $ = s => root.querySelector(s), stage = $('.sp-stage'), sheetsEl = $('.sp-sheets'), nameBox = $('.sp-save-name'), seal = $('.sp-save-seal');
  const fit = () => stage.style.setProperty('--s', Math.min(innerWidth / 1920, innerHeight / 1080));
  const note = t => { $('.sp-load-note').textContent = t; };
  let list = [], page = 0, armed = null;
  // Load, Overwrite and Save over an old name need a second click; any other click disarms.
  const disarm = () => { if (armed) { armed.undo(); armed = null; } };
  const confirmed = (key, arm, undo, go) => { if (armed?.key === key) { armed = null; go(); return; } disarm(); arm(); armed = { key, undo }; };
  root.addEventListener('click', () => disarm());

  async function refresh() {
    disarm();
    if (!saves) { seal.disabled = true; sheetsEl.innerHTML = ''; $('.sp-paging').hidden = true; note('Saving needs the game server.'); return; }
    const m = saves.meta(); nameBox.placeholder = defaultLabel(m.day, m.clan);
    try { list = sortSaves(await saves.list()); } catch (e) { note('Could not read saves: ' + e.message); return; }
    render();
  }
  function render() {
    page = Math.min(page, pageCount(list.length) - 1);
    const items = pageOf(list, page), first = page * 6, pages = pageCount(list.length);
    sheetsEl.innerHTML = wallHTML(items, { first, overwrite: true });
    $('.sp-count').textContent = list.length ? `Sheets ${first + 1} to ${first + items.length} of ${list.length}` : '';
    $('.sp-newer').disabled = page === 0; $('.sp-older').disabled = page >= pages - 1;
    $('.sp-paging').hidden = pages < 2;
    if (!list.length) note('No sheets yet. Name one on the slip and press Save.');
    for (const el of sheetsEl.querySelectorAll('.sp-sheet')) {
      const h = list.find(x => x.name === el.dataset.name), title = sheetFor(h).title;
      el.querySelector('.sp-sheet-pick').addEventListener('click', e => {
        e.stopPropagation();
        confirmed(h.name + 'L', () => { el.classList.add('sp-armed'); note('Click the sheet again to load it. This replaces the current match.'); },
          () => { el.classList.remove('sp-armed'); note(''); },
          async () => { el.classList.remove('sp-armed'); note('Loading the save, the page will reload...');
            try { await saves.load(h.name); } catch (err) { note(err.message); console.error('Load failed', err); } });
      });
      const over = el.querySelector('.sp-over');
      over.addEventListener('click', e => {
        e.stopPropagation();
        confirmed(h.name + 'O', () => { over.textContent = 'Sure?'; over.classList.add('sp-sure'); note(`Overwrite replaces "${title}" with the current match. Click Sure? to do it.`); },
          () => { over.textContent = 'Overwrite'; over.classList.remove('sp-sure'); note(''); },
          async () => { try { await saves.save(h.name, h.label || h.name); list = sortSaves(await saves.list()); page = 0; render(); note('Overwrote ' + h.name + '.'); }
            catch (err) { note('Overwrite failed: ' + err.message); } });
      });
      el.querySelector('.sp-tear').addEventListener('click', e => {
        e.stopPropagation(); disarm();
        if (el.querySelector('.sp-ask')) return;
        const ask = document.createElement('div'); ask.className = 'sp-ask';
        ask.innerHTML = '<span>Tear down this sheet?</span><button type="button" class="sp-yes">Tear it down</button><button type="button" class="sp-no">Keep</button>';
        ask.addEventListener('click', ev => ev.stopPropagation());
        ask.querySelector('.sp-no').addEventListener('click', () => ask.remove());
        ask.querySelector('.sp-yes').addEventListener('click', async () => {
          try { await saves.remove(h.name); } catch { ask.remove(); note('Could not tear down that sheet.'); return; }
          list = list.filter(x => x.name !== h.name); render(); note('Sheet torn down. The save is kept in saves/_trash.');
        });
        el.append(ask); ask.querySelector('.sp-no').focus();
      });
    }
  }
  $('.sp-newer').addEventListener('click', e => { e.stopPropagation(); if (page > 0) { page--; note(''); render(); } });
  $('.sp-older').addEventListener('click', e => { e.stopPropagation(); if (page < pageCount(list.length) - 1) { page++; note(''); render(); } });
  $('.sp-back').addEventListener('click', e => { e.stopPropagation(); onBack(); });
  nameBox.addEventListener('click', e => e.stopPropagation());
  nameBox.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); seal.click(); } });
  seal.addEventListener('click', async e => {
    e.stopPropagation(); if (!saves) return;
    const m = saves.meta(), label = nameBox.value.trim() || defaultLabel(m.day, m.clan), name = slug(label);
    const go = async () => { seal.disabled = true;
      try { await saves.save(name, label); nameBox.value = ''; list = sortSaves(await saves.list()); page = 0; render(); note('Saved as ' + name + '.'); }
      catch (err) { note('Save failed: ' + err.message); } finally { seal.disabled = false; } };
    if (!willOverwrite(list, name)) { disarm(); return go(); }
    confirmed(name + 'S', () => note(`"${name}" exists. Press Save again to print over it.`), () => note(''), go);
  });

  return {
    open() { root.hidden = false; fit(); addEventListener('resize', fit); note(''); page = 0; refresh(); nameBox.focus({ preventScroll: true }); },
    close() { if (root.hidden) return; disarm(); root.hidden = true; removeEventListener('resize', fit); },
    isOpen: () => !root.hidden,
  };
}
