// A found item flying into the character icon (world variety P5, 2026-11-30): the item's own icon pops up off the
// find, arcs across the screen and shrinks into the Character button (J), which gives a small bump when it lands.
// If that button is hidden the item flies to the ryo badge instead (the utility menu opens from there).
//   flyItem({ from: {x, y}, icon, delay })
import { ITEMS } from './sim/gear_catalog.js';
const FLY_MS = 1100;
function target() {
  for (const id of ['characterbtn', 'ryo']) { const el = document.getElementById(id), r = el?.getBoundingClientRect(); if (r && r.width > 0 && r.height > 0) return { el, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  return { el: null, x: innerWidth - 60, y: innerHeight - 60 };
}
export function flyItem({ from, id, delay = 0 }) {
  const item = ITEMS[id]; if (!item) return;
  const to = target(), start = from && from.x > -50 && from.x < innerWidth + 50 && from.y > -50 && from.y < innerHeight + 50 ? from : { x: innerWidth / 2, y: innerHeight / 2 };
  const img = document.createElement('img');
  img.src = `../assets/items/${item.icon || item.id}.png`; img.alt = '';
  Object.assign(img.style, { position: 'fixed', left: '0', top: '0', width: '56px', height: '56px', zIndex: 9001, pointerEvents: 'none', filter: 'drop-shadow(0 0 6px rgba(232,178,26,.7)) drop-shadow(0 2px 2px #000)', willChange: 'transform, opacity' });
  document.body.appendChild(img);
  const ctrl = { x: (start.x + to.x) / 2 - 80, y: Math.min(start.y, to.y) - 220 }, frames = [];
  for (let f = 0; f <= 16; f++) {
    const t = f / 16, u = 1 - t, pop = t < .18 ? Math.sin(t / .18 * Math.PI / 2) : 1;
    const x = u * u * start.x + 2 * u * t * ctrl.x + t * t * to.x, y = u * u * start.y + 2 * u * t * ctrl.y + t * t * to.y - (t < .18 ? 30 * pop : 30 * (1 - (t - .18) / .82));
    frames.push({ transform: `translate(${x - 28}px, ${y - 28}px) scale(${(t < .18 ? .4 + .8 * pop : 1.2 - .75 * ((t - .18) / .82))})`, opacity: t === 0 ? 0 : t > .95 ? .5 : 1 });
  }
  const anim = img.animate(frames, { duration: FLY_MS, delay: 350 + delay, easing: 'cubic-bezier(.4,.05,.55,1)', fill: 'both' });
  anim.onfinish = () => { img.remove(); to.el?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)', filter: 'brightness(1.6)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' }); };
  setTimeout(() => img.remove(), FLY_MS + delay + 2500);
}
