import { CLAN_CHOICES, MODE_CHOICES, matchOptions } from './sim/match_options.js';
import { RULE_SETS } from './sim/modes/index.js';
import { createMenuMusic } from './menu_music.js';
import { sortSaves, newest } from './save_menu.js';
import { sheetFor, savedAgo, pageCount, pageOf } from './news_sheets.js';

const STORAGE = 'infamy.start-options';
export function requestGameExit({ windowRef = globalThis.window, timers = globalThis, onBlocked = () => {} } = {}) {
  try { windowRef?.close?.(); } catch {}
  timers.setTimeout(() => { if (windowRef && !windowRef.closed) onBlocked(); }, 250);
}

export function savedMatchOptions() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE));
    return matchOptions(saved || {});
  } catch { return matchOptions(); }
}

// Painted start screen (2026-12-04): clan war banners on a pole, wooden signboards, a red seal to start,
// and the Load menu as woodblock news sheets hung on poles. Art: art/ui/start/ (see start_paint.css).
// Everything sits on one 1920 x 1080 stage that is scaled to fit the window, so nothing scrolls.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BANNER_TILT = [-1.2, 0.6, -0.4];
const SHEET_SLOTS = [470, 860, 1250];             // sheet centres on each pole
const SHEET_TILT = [-2.2, 1.6, -1.2, 2.4, -1.8, 2.8];

function modeLabel(name) {   // "Campaign (early)" -> Campaign / early
  const m = /^(.*?)\s*\((.*)\)$/.exec(name);
  return m ? `${esc(m[1])}<small>${esc(m[2])}</small>` : esc(name);
}

export function chooseMatch({ root, loading, startRyo = 200, cycles = 10, saves = null }) {
  const initial = savedMatchOptions();
  root.classList.add('sp');
  root.innerHTML = `<div class="start-art" aria-hidden="true"></div><div class="start-light" aria-hidden="true"></div>
    <div class="start-rain" aria-hidden="true"></div><div class="start-mist" aria-hidden="true"></div><div class="sp-dim" aria-hidden="true"></div>
    <div class="sp-stage">
    <form class="sp-page sp-main">
      <img class="sp-leader" alt="" aria-hidden="true">
      <h1 class="sp-title">INFAMY</h1>
      <p class="sp-tagline">From the back streets of a Meiji port town to the burning gates of your enemies.</p>
      <div class="sp-pole-banners" aria-hidden="true"></div>
      <div class="sp-banners" role="radiogroup" aria-label="Choose your clan">${CLAN_CHOICES.map((c, i) => `
        <label class="sp-banner sp-banner-${c.id}" style="left:${160 + i * 320}px;--tilt:${BANNER_TILT[i] ?? 0}deg" title="${esc(c.home)}">
          <input type="radio" name="clan" value="${c.id}" ${initial.clan === c.id ? 'checked' : ''} required>
          <span class="sp-cloth"><img class="sp-crest" src="../assets/ui/crests/${c.id}.png" alt=""><strong>${esc(c.name)}</strong></span></label>`).join('')}</div>
      <div class="sp-slip"><em class="sp-home"></em><span class="sp-about"></span><span class="sp-loadout" aria-live="polite"></span></div>
      <div class="sp-modes" role="radiogroup" aria-label="Mode"><span class="sp-modes-label">Mode</span>
        <div class="sp-pole-short" aria-hidden="true"><i></i><b></b><i></i></div>${MODE_CHOICES.map((m, i) => `
        <label class="sp-tag" style="left:${i * 160}px" title="${esc(m.about)}"><input type="radio" name="mode" value="${m.id}" ${initial.mode === m.id ? 'checked' : ''} required><span>${modeLabel(m.name)}</span></label>`).join('')}</div>
      <div class="sp-boards">
        <button type="button" class="sp-board sp-continue" hidden><span>Continue</span></button>
        <button type="button" class="sp-board sp-load" hidden><span>Load game</span></button>
        <button type="button" class="sp-board sp-exit"><span>Exit game</span></button>
      </div>
      <button class="sp-seal sp-start" type="submit"><span>Start<br>game</span></button>
      <p class="sp-note" role="status" aria-live="polite"></p>
      <div class="sp-music"><button class="sp-music-toggle" type="button">Play music</button>
        <input class="sp-volume" aria-label="Intro music volume" type="range" min="0" max="100" step="1"></div>
    </form>
    <section class="sp-page sp-loadpage" hidden aria-label="Load game">
      <h1 class="sp-title sp-title-small">INFAMY</h1>
      <div class="sp-slip sp-load-head"><strong>The news of your crimes</strong><span>Pick a sheet to take up that story again.</span></div>
      <div class="sp-sheets"></div>
      <div class="sp-paging">
        <div class="sp-pole sp-pole-paging" style="left:1610px;top:194px;width:260px" aria-hidden="true"><i></i><b></b><i></i></div>
        <img class="sp-knot" src="art/ui/start/knot.png" alt="" style="left:1724px;top:206px">
        <div class="sp-rope" style="left:1734px;top:229px;height:40px"></div>
        <div class="sp-boards sp-boards-paging">
          <button type="button" class="sp-board sp-newer"><span>Newer</span></button>
          <button type="button" class="sp-board sp-older"><span>Older</span></button>
        </div>
        <p class="sp-count"></p>
      </div>
      <button type="button" class="sp-seal sp-back"><span>Back</span></button>
      <p class="sp-note sp-load-note" role="status" aria-live="polite"></p>
    </section>
    </div>`;
  const $ = s => root.querySelector(s);
  const stage = $('.sp-stage');
  const fit = () => stage.style.setProperty('--s', Math.min(innerWidth / 1920, innerHeight / 1080));
  fit(); addEventListener('resize', fit);
  const note = $('.sp-main .sp-note');

  const musicButton = $('.sp-music-toggle'), musicVolume = $('.sp-volume');
  function renderMusic(s) {
    musicButton.textContent = s.unavailable ? 'Music unavailable' : s.playing ? 'Pause music' : 'Play music';
    musicButton.disabled = s.unavailable; musicButton.setAttribute('aria-pressed', String(s.playing));
    musicButton.title = s.track.title ?? ''; musicVolume.value = Math.round(s.volume * 100);
    musicVolume.style.setProperty('--v', musicVolume.value / 100);
  }
  const music = createMenuMusic({ onChange: renderMusic }); renderMusic(music.status());
  $('.sp-exit').addEventListener('click', () => {
    note.textContent = '';
    requestGameExit({ onBlocked: () => { note.textContent = 'This browser keeps the tab open. Close this tab to exit.'; } });
  });
  musicButton.addEventListener('click', () => music.toggle());
  musicVolume.addEventListener('input', () => { music.setVolume(Number(musicVolume.value) / 100); musicVolume.style.setProperty('--v', musicVolume.value / 100); });

  const form = $('form');
  const value = name => form.querySelector(`input[name="${name}"]:checked`).value;
  function update() {
    const clan = CLAN_CHOICES.find(c => c.id === value('clan'));
    $('.sp-home').textContent = clan.home;
    $('.sp-about').textContent = clan.about;
    const season = RULE_SETS[value('mode')].seasonEnds ? `${cycles}-day season, two rival clans.` : 'Open-ended campaign, two rival clans.';
    $('.sp-loadout').textContent = `${startRyo} ryo, 1 ${clan.kind === 'ninja' ? 'ninja' : 'crew member'}, HQ only. ${season}`;
    const leader = $('.sp-leader'); leader.src = `../assets/ui/leaders/${clan.id}.png`; leader.dataset.clan = clan.id;
  }
  update();
  root.hidden = false; loading.hidden = true;
  form.addEventListener('change', update);
  form.querySelector('input:checked').focus({ preventScroll: true });

  return new Promise(resolve => {
    const done = result => { removeEventListener('resize', fit); root.hidden = true; loading.hidden = false; music.stop(); resolve(result); };
    // Continue / Load (frontier F1.6b): boot a saved match of any clan instead of a new one.
    const begin = name => done({ loadSave: name });
    saves?.list().then(all => {
      if (!all.length) return;
      let sorted = sortSaves(all), page = 0;
      const cont = $('.sp-continue'), loadBtn = $('.sp-load');
      cont.hidden = loadBtn.hidden = false;
      // Loading needs a second click (2026-11-04): the first click arms it, any other click disarms it.
      let armed = null;
      const disarm = () => { if (armed) { armed.undo(); armed = null; } };
      const confirmed = (key, arm, undo, go) => { if (armed?.key === key) { go(); return; } disarm(); arm(); armed = { key, undo }; };
      cont.addEventListener('click', e => {
        e.stopPropagation();
        const span = cont.querySelector('span');
        confirmed('*', () => { span.textContent = 'Click again'; note.textContent = 'Continue loads your newest save.'; },
          () => { span.textContent = 'Continue'; note.textContent = ''; }, () => begin(newest(sorted).name));
      });
      root.addEventListener('click', () => disarm());

      const mainPage = $('.sp-main'), loadPage = $('.sp-loadpage'), sheetsEl = $('.sp-sheets'), loadNote = $('.sp-load-note');
      const show = load => { disarm(); mainPage.hidden = load; loadPage.hidden = !load; if (load) render(); };
      loadBtn.addEventListener('click', e => { e.stopPropagation(); show(true); });
      $('.sp-back').addEventListener('click', e => { e.stopPropagation(); show(false); });
      $('.sp-newer').addEventListener('click', e => { e.stopPropagation(); if (page > 0) { page--; render(); } });
      $('.sp-older').addEventListener('click', e => { e.stopPropagation(); if (page < pageCount(sorted.length) - 1) { page++; render(); } });

      function render() {
        disarm(); loadNote.textContent = '';
        page = Math.min(page, pageCount(sorted.length) - 1);
        const items = pageOf(sorted, page), first = page * 6;
        let html = ''; const taken = new Set();
        for (const row of [0, 1]) {
          const T = 194 + row * 418, pc = T + 35, cards = items.slice(row * 3, row * 3 + 3);
          if (!cards.length) continue;
          html += `<div class="sp-pole" style="left:270px;top:${T}px;width:1180px" aria-hidden="true"><i></i><b></b><i></i></div>`;
          cards.forEach((h, j) => {
            const i = row * 3 + j, s = sheetFor(h, taken), cx = SHEET_SLOTS[j], top = pc + 46;
            const when = h.savedAt ? new Date(h.savedAt).toLocaleString() : '';
            html += `<div class="sp-rope" style="left:${cx - 6}px;top:${pc}px;height:${top + 22 - pc}px"></div>
              <img class="sp-knot" src="art/ui/start/knot.png" alt="" style="left:${cx - 16}px;top:${T + 12}px">
              <div class="sp-sheet${first + i === 0 ? ' sp-fresh' : ''}" data-name="${esc(h.name)}" style="left:${cx - 160}px;top:${top}px;--tilt:${SHEET_TILT[i]}deg">
                <button type="button" class="sp-sheet-pick" aria-label="Load ${esc(s.title)}"></button>
                <span class="sp-pic" style="background-image:url(${s.image})"></span>
                <span class="sp-day"><small>DAY</small>${s.day}</span>
                <span class="sp-headline">${esc(s.headline)}</span>
                <span class="sp-seal-crest sp-crest-${s.clan}" style="background-image:url(../assets/ui/crests/${s.clan}.png)"></span>
                <span class="sp-meta" title="${esc(when)}">${esc(s.title)} &nbsp; ${esc(savedAgo(h.savedAt))}</span>
                <button type="button" class="sp-tear" title="Tear down this sheet (the save is kept in saves/_trash)">Tear down</button>
                <span class="sp-hole"></span><img class="sp-hole-knot" src="art/ui/start/knot.png" alt="">
              </div>`;
          });
        }
        sheetsEl.innerHTML = html;
        const n = sorted.length, pages = pageCount(n);
        $('.sp-count').textContent = `Sheets ${first + 1} to ${first + items.length} of ${n}`;
        $('.sp-newer').disabled = page === 0; $('.sp-older').disabled = page >= pages - 1;
        $('.sp-paging').hidden = pages < 2;
        for (const el of sheetsEl.querySelectorAll('.sp-sheet')) {
          const name = el.dataset.name;
          el.querySelector('.sp-sheet-pick').addEventListener('click', e => {
            e.stopPropagation();
            confirmed(name, () => { el.classList.add('sp-armed'); loadNote.textContent = 'Click the sheet again to load this save.'; },
              () => { el.classList.remove('sp-armed'); loadNote.textContent = ''; }, () => begin(name));
          });
          el.querySelector('.sp-tear').addEventListener('click', e => {
            e.stopPropagation(); disarm();
            if (el.querySelector('.sp-ask')) return;
            const ask = document.createElement('div'); ask.className = 'sp-ask';
            ask.innerHTML = '<span>Tear down this sheet?</span><button type="button" class="sp-yes">Tear it down</button><button type="button" class="sp-no">Keep</button>';
            ask.addEventListener('click', ev => ev.stopPropagation());
            ask.querySelector('.sp-no').addEventListener('click', () => ask.remove());
            ask.querySelector('.sp-yes').addEventListener('click', async () => {
              try { await saves.remove(name); } catch { ask.remove(); loadNote.textContent = 'Could not tear down that sheet.'; return; }
              sorted = sorted.filter(x => x.name !== name);
              if (!sorted.length) { cont.hidden = loadBtn.hidden = true; show(false); note.textContent = 'All sheets torn down.'; return; }
              render(); loadNote.textContent = 'Sheet torn down. The save is kept in saves/_trash.';
            });
            el.append(ask); ask.querySelector('.sp-no').focus();
          });
        }
      }
    }).catch(() => {});   // no save server: Continue and Load stay hidden
    form.addEventListener('submit', e => {
      e.preventDefault();
      const options = matchOptions({ clan: value('clan'), mode: value('mode'), home: 'pick' });   // Z7: the home is chosen in the game, with the old surveyor
      $('.sp-start').disabled = true;
      try { sessionStorage.setItem(STORAGE, JSON.stringify(options)); } catch {}
      done(options);
    }, { once: true });
  });
}
