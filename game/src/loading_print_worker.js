// Woodblock loading screen worker (2026-12-01): draws the print on an OffscreenCanvas so it keeps a steady
// pace while the main thread is busy building the city. Messages from src/loading_print.js:
// init {canvas, base, w, h, hidden}, size {w, h}, hidden {hidden}, finish. Replies: printed, fail {error}.
import { startRenderer, clockStep, platesAt, TOTAL_SECONDS, GL_OPTS } from './loading_print.js';

let draw = null, w = 1, h = 1, hidden = false, finishing = false, t = 0, last = 0, printed = false;
const raf = typeof self.requestAnimationFrame === 'function' ? f => self.requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);
const bitmap = (url, isData) => fetch(url).then(r => { if (!r.ok) throw new Error('missing ' + url); return r.blob(); })
  .then(b => createImageBitmap(b, { colorSpaceConversion: isData ? 'none' : 'default', premultiplyAlpha: 'none' }));

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!hidden) {
    t = clockStep(t, dt, finishing); draw(platesAt(t), w, h);
    if (finishing && t >= TOTAL_SECONDS && !printed) { printed = true; postMessage({ type: 'printed' }); }
  }
  if (!printed || !hidden) raf(frame);
}

self.onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    ({ w, h, hidden } = m);
    try {
      const gl = m.canvas.getContext('webgl', GL_OPTS);
      if (!gl) throw new Error('no WebGL in worker');
      const [fin, data, lay] = await Promise.all([bitmap(m.base + 'print_final.jpg', false), bitmap(m.base + 'print_data.png', true),
        fetch(m.base + 'print_layout.json').then(r => r.json())]);
      draw = startRenderer(gl, fin, data, lay);
      last = performance.now(); raf(frame);
    } catch (e) { postMessage({ type: 'fail', error: String(e?.message || e) }); }
  } else if (m.type === 'size') { w = m.w; h = m.h; }
  else if (m.type === 'hidden') hidden = m.hidden;
  else if (m.type === 'finish') finishing = true;
};
