// Sets an element's text only when it differs (2026-12-03). Panels repaint every frame, and writing the same
// words again still replaces the text node, so the browser lays the page out again each frame.
// The result is the same as el.textContent = text: it skips only when the element already holds exactly that one text node.
export function setText(el, text) {
  const c = el.firstChild;
  if (c && c === el.lastChild && c.nodeType === 3 && c.data === text) return;
  el.textContent = text;
}
