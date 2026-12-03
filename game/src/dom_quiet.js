// Same-value writes to an element made quiet (2026-12-03). The HUD repaints every frame, and most panels write
// el.hidden, el.title, el.className, button.disabled or setAttribute(...) with the value the element already has
// (about 75 such writes a frame out on the island). Chromium-family browsers check the element's styles again after
// each one, which cost about 1.2 ms of page layout a frame. With this a write that would change nothing is skipped;
// any real change goes through untouched, so nothing looks or behaves differently.
// Called once by main.js before anything is drawn. dataset writes cannot be caught here: guard those by hand.
export function quietDom() {
  if (typeof HTMLElement === 'undefined' || HTMLElement.prototype.quietDom) return;
  const prop = (proto, name, same) => {
    const d = proto && Object.getOwnPropertyDescriptor(proto, name);
    if (!d?.get || !d.set || !d.configurable) return;
    Object.defineProperty(proto, name, { ...d, set(v) { if (!same(d.get.call(this), v)) d.set.call(this, v); } });
  };
  const flag = (now, v) => now === !!v, text = (now, v) => now === String(v);
  prop(HTMLElement.prototype, 'hidden', (now, v) => typeof v === 'string' ? now === v : now === !!v);   // hidden can also be 'until-found'
  prop(HTMLElement.prototype, 'title', text);
  prop(Element.prototype, 'className', text);
  for (const C of [globalThis.HTMLButtonElement, globalThis.HTMLInputElement, globalThis.HTMLSelectElement, globalThis.HTMLTextAreaElement]) prop(C?.prototype, 'disabled', flag);
  const set = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (arguments.length === 2 && this.getAttribute(name) === String(value)) return;
    return set.apply(this, arguments);
  };
  Object.defineProperty(HTMLElement.prototype, 'quietDom', { value: true });   // once only
}
