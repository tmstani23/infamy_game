// Load menu news sheets (2026-12-04): each save is shown as a small woodblock crime news sheet.
// Pure helpers, no DOM, so Node can test them. Pictures: art/ui/start/news/scene_01..12.jpg.
import { isAutosave } from './save_store.js';

// One headline per picture; {clan} is the save's clan name.
export const NEWS_SCENES = [
  { id: 1, headline: '{clan} men brawl in the back streets' },
  { id: 2, headline: 'Gambling house raided by the {clan}' },
  { id: 3, headline: '{clan} war camp raised on the island' },
  { id: 4, headline: '{clan} column marches in the rain' },
  { id: 5, headline: 'Warships trade fire off the port' },
  { id: 6, headline: 'A town gate burns in the night' },
  { id: 7, headline: 'A rival town falls to the {clan}' },
  { id: 8, headline: 'Masked men seen at the rail station' },
  { id: 9, headline: 'Hunters bring down a great boar' },
  { id: 10, headline: 'A duel on the bridge at dawn' },
  { id: 11, headline: 'Dawn breaks on a quiet port' },
  { id: 12, headline: 'A {clan} fighter falls in the rain' },
];
// Which pictures fit which stage of a game (scene ids). Classic is the city only.
const POOLS = {
  early: [11, 1, 2, 9, 10, 12],
  middle: [1, 2, 4, 8, 9, 10, 12],
  late: [3, 4, 5, 6, 7, 12],
  classic: [1, 2, 10, 11, 12],
};
const CLAN_NAMES = { yakuza: 'Yakuza', kuroda: 'Kuroda', shinobi: 'Shinobi', ninja: 'Shinobi' };
export const clanId = clan => (clan === 'ninja' ? 'shinobi' : CLAN_NAMES[clan] ? clan : 'yakuza');
export const clanName = clan => CLAN_NAMES[clan] ?? 'Clan';

// Small stable string hash, so a save always keeps the same picture.
function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// taken: scene ids already shown on this page; the next free picture in the pool is used so a page rarely repeats one.
export function sheetFor(h, taken = new Set()) {
  const day = Number(h.day) || 1;
  const pool = h.mode === 'classic' ? POOLS.classic : day <= 2 ? POOLS.early : day < 10 ? POOLS.middle : POOLS.late;
  const start = hash(h.name) % pool.length;
  let id = pool[start];
  for (let k = 0; k < pool.length; k++) { const c = pool[(start + k) % pool.length]; if (!taken.has(c)) { id = c; break; } }
  taken.add(id);
  const scene = NEWS_SCENES.find(s => s.id === id);
  const autosave = isAutosave(h.name) && !/^autosave/i.test(h.label ?? '');
  return {
    scene: scene.id,
    image: `art/ui/start/news/scene_${String(scene.id).padStart(2, '0')}.jpg`,
    headline: scene.headline.replace('{clan}', clanName(h.clan)),
    clan: clanId(h.clan),
    day,
    title: `${autosave ? 'Autosave, ' : ''}${h.label || h.name}`,
  };
}

// "saved 3 days ago"; the full date goes in the hover.
export function savedAgo(savedAt, now = Date.now()) {
  const t = Date.parse(savedAt); if (!Number.isFinite(t)) return '';
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 2) return 'saved just now';
  if (min < 60) return `saved ${min} minutes ago`;
  const hr = Math.round(min / 60); if (hr < 24) return `saved ${hr} hour${hr === 1 ? '' : 's'} ago`;
  const d = Math.round(hr / 24); if (d === 1) return 'saved yesterday';
  if (d < 60) return `saved ${d} days ago`;
  return `saved ${Math.round(d / 30)} months ago`;
}

// Six sheets per page (no scrolling); page 0 holds the newest.
export const PAGE_SIZE = 6;
export const pageCount = n => Math.max(1, Math.ceil(n / PAGE_SIZE));
export const pageOf = (list, page) => list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

// The wall of sheets (2026-12-04, shared by the start screen Load menu and the in-game Save menu): two poles of
// three sheets on the 1920 x 1080 stage. Sheets hang at slightly different drops and tilts, and the light falls
// from the upper left, so the right-hand sheets are a little darker (lit = brightness).
export const SHEET_SLOTS = [470, 860, 1250];             // sheet centres on each pole
export const SHEET_TILT = [-3.2, 2.1, -1.4, 1.8, -2.6, 3.4];
export const SHEET_DROP = [0, 16, 8, 12, 0, 18];
export const SHEET_LIT = [1.06, 0.92, 0.76, 0.93, 0.8, 0.66];
const POLE_TILT = [-0.5, 0.4];
export const escHTML = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// items: the saves on this page; first: index of items[0] in the whole list; overwrite: add an Overwrite button (in game).
export function wallHTML(items, { first = 0, overwrite = false, now = Date.now() } = {}) {
  const esc = escHTML; let html = ''; const taken = new Set();
  for (const row of [0, 1]) {
    const T = 194 + row * 418, pc = T + 35, cards = items.slice(row * 3, row * 3 + 3);
    if (!cards.length) continue;
    html += `<div class="sp-pole" style="left:270px;top:${T}px;width:1180px;transform:rotate(${POLE_TILT[row]}deg)" aria-hidden="true"><i></i><b></b><i></i></div>`;
    cards.forEach((h, j) => {
      const i = row * 3 + j, s = sheetFor(h, taken), cx = SHEET_SLOTS[j], top = pc + 46 + SHEET_DROP[i];
      const when = h.savedAt ? new Date(h.savedAt).toLocaleString() : '';
      html += `<div class="sp-rope" style="left:${cx - 6}px;top:${pc}px;height:${top + 22 - pc}px"></div>
        <img class="sp-knot" src="art/ui/start/knot.png" alt="" style="left:${cx - 16}px;top:${T + 12}px">
        <div class="sp-sheet${first + i === 0 ? ' sp-fresh' : ''}" data-name="${esc(h.name)}" style="left:${cx - 160}px;top:${top}px;--tilt:${SHEET_TILT[i]}deg;--lit:${SHEET_LIT[i]}">
          <button type="button" class="sp-sheet-pick" aria-label="Load ${esc(s.title)}"></button>
          <span class="sp-pic" style="background-image:url(${s.image})"></span>
          <span class="sp-day"><small>DAY</small>${s.day}</span>
          <span class="sp-headline">${esc(s.headline)}</span>
          <span class="sp-seal-crest sp-crest-${s.clan}" style="background-image:url(../assets/ui/crests/${s.clan}.png)"></span>
          <span class="sp-meta" title="${esc(when)}">${esc(s.title)} &nbsp; ${esc(savedAgo(h.savedAt, now))}</span>
          ${overwrite ? '<button type="button" class="sp-over" title="Replace this save with the current match">Overwrite</button>' : ''}
          <button type="button" class="sp-tear" title="Tear down this sheet (the save is kept in saves/_trash)">Tear down</button>
          <span class="sp-hole"></span><img class="sp-hole-knot" src="art/ui/start/knot.png" alt="">
          <span class="sp-shade"></span>
        </div>`;
    });
  }
  return html;
}
// Newer / Older boards on their own short pole, the page count on a paper tag and the hint slip under them.
export const PAGING_HTML = `<div class="sp-paging">
        <div class="sp-pole sp-pole-paging" style="left:1610px;top:194px;width:260px" aria-hidden="true"><i></i><b></b><i></i></div>
        <img class="sp-knot" src="art/ui/start/knot.png" alt="" style="left:1724px;top:206px">
        <div class="sp-rope" style="left:1734px;top:229px;height:40px"></div>
        <div class="sp-boards sp-boards-paging">
          <button type="button" class="sp-board sp-newer"><span>Newer</span></button>
          <button type="button" class="sp-board sp-older"><span>Older</span></button>
        </div>
        <p class="sp-count"></p>
      </div>`;
