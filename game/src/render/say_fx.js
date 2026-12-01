// Speech bubbles over heads anywhere (cast 'say': { a: entity id, text, place }), 2026-11-28 (the shakedown
// crew, owner and hostages talk, English lines in bubbles like the wandering folk's, render/folk_fx.js 'folkSay').
// The same look: a dark slip with a brass edge and cream letters, a little see-through, a small tail down to the
// speaker. It rides on the speaker's sprite, so it shows only where he is drawn (street, room or island), holds a few
// seconds and fades. One at a time per speaker; at most max at once (the oldest goes).
// createSayFx({ scene, spriteOf, zoom }) -> { cast(c), update(dt, state), clear() }
import * as THREE from 'three';

// Readable zoomed out (fix list 2026-11-29): below refZoom the slip grows so it keeps the size it has at refZoom on
// screen (the camera's zoom 1 close .. 0.175 furthest on the island); the head height it sits at stays in world units.
// The wandering folk's bubbles (render/folk_fx.js) use the same slip and the same rule.
const SAY = { seconds: 2.8, fade: 0.5, rise: 0.25, up: 3.05, pxPerUnit: 105, font: '600 24px Lantern, Georgia, serif', opacity: 0.9, max: 6, refZoom: 0.6 };
export const sayGrow = zoom => Math.max(1, SAY.refZoom / Math.max(0.05, zoom || 1));
export function sizeSay(m, w, h, zoom) { const f = sayGrow(zoom); m.scale.set(w / SAY.pxPerUnit * f, h / SAY.pxPerUnit * f, 1); }
export function sayTexture(text) {
  const probe = document.createElement('canvas').getContext('2d'); probe.font = SAY.font;
  const w = Math.ceil(Math.min(420, probe.measureText(text).width) + 30), h = 52, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(14,12,10,.74)'; g.strokeStyle = 'rgba(190,150,84,.9)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(2, 2, w - 4, 36, 8); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 8, 38); g.lineTo(w / 2, 50); g.lineTo(w / 2 + 8, 38); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(w / 2 - 8, 38); g.lineTo(w / 2, 50); g.lineTo(w / 2 + 8, 38); g.stroke();
  g.fillStyle = 'rgba(14,12,10,1)'; g.fillRect(w / 2 - 7, 35, 14, 4);
  g.font = SAY.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f1e4c7'; g.shadowColor = '#000'; g.shadowBlur = 3;
  g.fillText(text, w / 2, 21, w - 22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { t, w, h };
}

export function createSayFx({ scene, spriteOf = () => null, zoom = () => 1 }) {
  const says = [];
  const drop = b => { scene.remove(b.m); b.m.material.map?.dispose(); b.m.material.dispose(); const i = says.indexOf(b); if (i >= 0) says.splice(i, 1); };
  function cast(c) {
    if (c.kind !== 'say' || !c.text || c.a == null) return;
    for (const b of says.filter(b => b.id === c.a)) drop(b);
    if (says.length >= SAY.max) drop(says[0]);
    const { t, w, h } = sayTexture(String(c.text));
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, opacity: 0, depthTest: false }));
    m.renderOrder = 99870; m.center.set(0.5, 0); sizeSay(m, w, h, zoom()); m.visible = false;
    scene.add(m);
    says.push({ m, id: c.a, age: 0, w, h });
  }
  function update(dt, state) {
    for (const b of [...says]) {
      b.age += Math.min(dt, 0.1);
      const e = state?.entities?.[b.id], s = spriteOf(b.id);
      if (b.age >= SAY.seconds || !e || e.dead || e.downed) { drop(b); continue; }
      const shown = !!s?.pos && s.thing?.mesh?.visible !== false;
      b.m.visible = shown;
      if (!shown) continue;
      const a = Math.min(1, b.age / 0.15, (SAY.seconds - b.age) / SAY.fade);
      b.m.position.set(s.pos.x, s.pos.y + SAY.up * (e.tiny ? 0.6 : 1) + SAY.rise * Math.min(1, b.age / 0.3), s.pos.z);
      b.m.material.opacity = SAY.opacity * a;
      sizeSay(b.m, b.w, b.h, zoom());
    }
  }
  return { cast, update, clear: () => { for (const b of [...says]) drop(b); } };
}
