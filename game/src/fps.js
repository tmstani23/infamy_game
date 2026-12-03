// FPS readout, top left, toggled with P: frames a second over the last half second,
// plus the slowest frame in that time (a spike shows up there before the average drops)
export function createFps({diagnostics=()=>null,sim=()=>null}={}) {
  let prevSim=null;   // sim worker totals at the last readout, for per-window rates
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:50;padding:3px 7px;border-radius:4px;background:rgba(0,0,0,.6);color:#9f9;font:700 12px/1.3 monospace;pointer-events:none';
  el.hidden = true;
  document.body.appendChild(el);
  let frames = 0, worst = 0, since = performance.now(), last = since;
  let parts = {};   // ms per panel update over the readout window
  let lastParts = {};   // the last window's ms per frame for every part (console: infamy.fps.panelParts())
  let late = 0, lateWork = 0, lastWork = 0;   // frames that came late (2026-12-03): over 25 ms since the one before, a missed refresh on a 60 Hz screen; lateWork: the game's own work filled the refresh (over 15 ms)
  const lateLog = [];   // the last 16 readout windows (8 s): [frames, late, lateWork]
  let workMs = 0, workWorst = 0;   // main-thread work per frame (2026-12-02): far under the frame time means the graphics card is the limit
  return {
    toggle() { el.hidden = !el.hidden; },
    part(k, ms) { parts[k] = (parts[k] || 0) + ms; },
    panelParts: () => lastParts,
    work(ms) { workMs += ms; workWorst = Math.max(workWorst, ms); lastWork = ms; },
    show(v) { el.hidden = !v; },
    frame() {
      const now = performance.now();
      if (now - last > 25) { late++; if (lastWork > 15) lateWork++; }
      worst = Math.max(worst, now - last); last = now; frames++;
      if (now - since < 500) return;
      lateLog.push([frames, late, lateWork]); if (lateLog.length > 16) lateLog.shift();
      if (!el.hidden) {
        // trimmed 2026-12-02 (bloated): seven lines; the batcher and the chunk worker only show when they are off
        const mem = performance.memory ? `  ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : '';
        const d = diagnostics(), ms = (v, n = 1) => v.toFixed(n);
        el.style.whiteSpace = 'pre-line';
        let text = `${Math.round(frames * 1000 / (now - since))} fps  worst ${Math.round(worst)} ms${mem}`;
        if (d) {
          const sp = d.spritePages, off = (name, x) => x && !x.on ? ` · ${name} off${x.failed ? ` (${x.failed})` : ''}` : '';
          text += `\n${d.width}×${d.height} · draw ${ms(d.drawMs)} ms · ${d.calls} calls${sp ? ` · sprite pages ${sp.pages} (${sp.full} full) ${Math.round(sp.bytes / 1048576)} MB` : ''}${off('prop batch', d.batch)}${d.ground?.failed ? ` · chunk worker off (${d.ground.failed})` : ''}`;
          if (d.parts) text += `\nFrame ms: ${Object.entries(d.parts).map(([k, v]) => `${k} ${ms(v)}`).join(' · ')}`;
          if (d.peaks) text += `\nWorst frame, last 8 s: ${Object.entries(d.peaks).filter(([, v]) => v >= 1).map(([k, v]) => `${k} ${ms(v, 0)}`).join(' · ')}`;
        }
        if (frames) {
          const w = workMs / frames, t = (now - since) / frames, g = d?.gpu;
          text += `\nWhole frame: ${ms(t)} ms · late, last 8 s: ${lateLog.reduce((a, r) => a + r[1], 0)} of ${lateLog.reduce((a, r) => a + r[0], 0)} frames (${lateLog.reduce((a, r) => a + r[2], 0)} from work) · work ${ms(w)} (worst ${ms(workWorst, 0)})${d ? ` · panels and the rest ${ms(Math.max(0, w - d.drawMs))}` : ''}`
            + (d ? ` · graphics card ${!g || g.ms < 0 ? 'measuring' : `${g.sampled ? 'about ' : ''}${ms(g.ms)} (worst ${ms(g.worst, 0)})`}` : '');
          const top = Object.entries(parts).sort((a, b) => b[1] - a[1]).slice(0, 6).filter(([, v]) => v / frames >= 0.05);
          if (top.length) text += `\nPanels ms: ${top.map(([k, v]) => `${k} ${ms(v / frames)}`).join(' · ')}`;
        }
        el.textContent = text;
      }
      lastParts = Object.fromEntries(Object.entries(parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / frames).toFixed(3)]));
      parts = {};
      const sd=sim();
      if(sd && !el.hidden) {
        const p=prevSim || sd, steps=(sd.clock?.steps ?? 0)-(p.clock?.steps ?? 0), secs=(now-since)/1000;
        el.textContent+=`\nSim ${Math.round(steps/secs)} ticks/s (want 20) · ${steps?((sd.simMs-p.simMs)/steps).toFixed(1):'-'} ms/tick · ${Math.round(((sd.packets ?? 0)-(p.packets ?? 0))/secs)} updates/s · dropped ${sd.clock?.droppedSteps ?? 0}`;
      }
      prevSim=sd;
      frames = 0; worst = 0; since = now; workMs = 0; workWorst = 0; late = 0; lateWork = 0;
    },
  };
}
