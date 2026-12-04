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
