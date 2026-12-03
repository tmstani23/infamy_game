// Draw order of everything drawn as a flat sprite (buildings, props, banners, units).
// No three.js here, so Node tests can check it (game/tools/test_draw_sort.mjs).

// Should A be drawn before (behind) B? The camera looks from +x, +z.
export function behind(A, B) {
  const a = A.foot, b = B.foot, e = 0.01;
  const xs = a.maxX <= b.minX + e ? -1 : b.maxX <= a.minX + e ? 1 : 0;
  const zs = a.maxZ <= b.minZ + e ? -1 : b.maxZ <= a.minZ + e ? 1 : 0;
  if (xs && zs && xs !== zs) return A.depth < B.depth;
  if (xs) return xs < 0;
  if (zs) return zs < 0;
  return A.depth < B.depth;
}

const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const setOrder = (t, order) => {
  t.mesh.renderOrder = 10 + order * 4;
  const ex = t.extras;
  for (let i = 0; i < ex.length; i++) ex[i].renderOrder = 11 + order * 4 + i % 3;
};

// Topological sort of everything that overlaps on screen; ties go back to front
export function sortThings(things) {
  const n = things.length;
  const after = Array.from({ length: n }, () => []);
  const pending = new Array(n).fill(0);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (!overlaps(things[i].screen, things[j].screen)) continue;
    if (behind(things[i], things[j])) { after[i].push(j); pending[j]++; } else { after[j].push(i); pending[i]++; }
  }
  const done = new Array(n).fill(false);
  for (let order = 0; order < n; order++) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && pending[i] === 0 && (best < 0 || things[i].depth < things[best].depth)) best = i;
    if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || things[i].depth < things[best].depth)) best = i; // cycle: break it
    done[best] = true;
    for (const j of after[best]) pending[j]--;
    setOrder(things[best], order);
  }
}

// The same order as sortThings(statics.concat(movers)), made cheaper for every frame (2026-10-26).
// Buildings, props and banners never move, so the overlaps among them are worked out once (and again
// only when that list or one of their screen boxes changes). Each frame only the movers (units) are
// checked, against the statics near them on screen and against each other, and a heap picks the
// next thing to draw instead of scanning everything.
const BUCKET = 4;   // screen units per cell of the statics lookup grid
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768);

let sorters = 0;
export function createSorter() {
  let cached = [], cachedScreens = [], base = null;
  let pending = new Int32Array(0), done = new Uint8Array(0), seen = new Int32Array(0), heap = new Int32Array(0);
  const dynAfter = [], touched = [], all = [];
  let stamp = 0;
  const act = [];   // with a view box: the things on show this frame (indices into all, statics first)
  let inView = new Int32Array(0), viewStamp = 0;
  // perf 2026-12-03: plain number lists for the every-frame passes (reading each thing's screen box and depth
  // through its object was most of the sort's time). boxes: the statics' screen boxes (x0, x1, y0, y1), filled when
  // the statics are worked out (a static's box is a new object whenever it changes, which changed() catches);
  // depthOf: the depth of each thing being ordered this frame.
  let boxes = new Float64Array(0), depthOf = new Float64Array(0);

  function changed(statics) {
    if (statics.length !== cached.length) return true;
    for (let i = 0; i < statics.length; i++) if (statics[i] !== cached[i] || statics[i].screen !== cachedScreens[i]) return true;
    return false;
  }

  // Most rebuilds are a few props coming and going as the view moves (perf 2026-12-03: every one was a full rebuild,
  // about 8 ms on the island, a hitch each time the prop set refreshed at a gallop). Things still in the list with
  // the same screen box keep what was worked out between them; only pairs with a new thing are compared. The result
  // is the same as a full rebuild. Returns null (do the full rebuild) when under half the list is kept, when the
  // kept things changed order (ties go by place in the list), or when a thing is listed twice.
  const AT = `sortAt${sorters++}`;   // each thing notes its place in cached under this name (a Map lookup per thing cost more than the rest)
  function carryOver(statics) {
    const n = statics.length, old = cached.length;
    if (!old) return null;
    const to = new Int32Array(old).fill(-1), fresh = [];
    let kept = 0, last = -1;
    for (let k = 0; k < n; k++) {
      const t = statics[k], i = t[AT];
      if (!(i >= 0) || cached[i] !== t || cachedScreens[i] !== t.screen) { fresh.push(k); continue; }
      if (i <= last) return null;
      last = i; to[i] = k; kept++;
    }
    if (kept * 2 < n) return null;
    const after = new Array(n), pend = new Int32Array(n), isFresh = new Uint8Array(n);
    for (const k of fresh) { after[k] = []; isFresh[k] = 1; }
    for (let i = 0; i < old; i++) {
      const k = to[i];
      if (k < 0) continue;
      const a = [];
      for (const j of base.after[i]) { const kj = to[j]; if (kj >= 0) { a.push(kj); pend[kj]++; } }
      after[k] = a;
    }
    const cells = base.cells;   // the lookup grid, renumbered in place
    for (const [key, list] of cells) {
      let w = 0;
      for (let r = 0; r < list.length; r++) { const k = to[list[r]]; if (k >= 0) list[w++] = k; }
      if (w) list.length = w; else cells.delete(key);
    }
    for (const k of fresh) {
      const s = statics[k].screen;
      for (let i = Math.floor(s.x0 / BUCKET); i <= Math.floor(s.x1 / BUCKET); i++)
        for (let j = Math.floor(s.y0 / BUCKET); j <= Math.floor(s.y1 / BUCKET); j++) {
          const key = cellKey(i, j), list = cells.get(key);
          if (list) list.push(k); else cells.set(key, [k]);
        }
    }
    const visited = new Int32Array(n);
    let mark = 0;
    for (const k of fresh) {
      const s = statics[k].screen;
      mark++;
      for (let x = Math.floor(s.x0 / BUCKET); x <= Math.floor(s.x1 / BUCKET); x++)
        for (let y = Math.floor(s.y0 / BUCKET); y <= Math.floor(s.y1 / BUCKET); y++)
          for (const j of cells.get(cellKey(x, y))) {
            if (j === k || visited[j] === mark) continue;
            visited[j] = mark;
            if (isFresh[j] && j < k) continue;   // two new things: compared when the first of them was done
            if (!overlaps(s, statics[j].screen)) continue;
            const lo = k < j ? k : j, hi = k < j ? j : k;   // asked the same way round as the full rebuild: earlier in the list first
            if (behind(statics[lo], statics[hi])) { after[lo].push(hi); pend[hi]++; } else { after[hi].push(lo); pend[lo]++; }
          }
    }
    return { after, pending: pend, cells };
  }
  function keep(statics) {
    cached = statics.slice(); cachedScreens = statics.map(t => t.screen);
    for (let k = 0; k < statics.length; k++) statics[k][AT] = k;
    seen = new Int32Array(statics.length); stamp = 0;
  }

  function build(statics) {
    const carried = base ? carryOver(statics) : null;
    if (carried) { keep(statics); return carried; }
    const n = statics.length, after = Array.from({ length: n }, () => []), pend = new Int32Array(n);
    const cells = new Map();
    for (let k = 0; k < n; k++) {
      const s = statics[k].screen;
      for (let i = Math.floor(s.x0 / BUCKET); i <= Math.floor(s.x1 / BUCKET); i++)
        for (let j = Math.floor(s.y0 / BUCKET); j <= Math.floor(s.y1 / BUCKET); j++) {
          const key = cellKey(i, j);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(k);
        }
    }
    // Harvest stages and camera streaming change the static list. Reuse its spatial
    // buckets for rebuilds too, rather than comparing every city/tree pair again.
    const visited=new Int32Array(n);
    for(let i=0;i<n;i++) {
      const s=statics[i].screen,candidates=[];
      for(let x=Math.floor(s.x0/BUCKET);x<=Math.floor(s.x1/BUCKET);x++)
        for(let y=Math.floor(s.y0/BUCKET);y<=Math.floor(s.y1/BUCKET);y++)
          for(const j of cells.get(cellKey(x,y)) || [])if(j>i && visited[j]!==i+1){visited[j]=i+1;candidates.push(j);}
      // Preserve the reference sort's pair order, including cycle-breaking ties.
      candidates.sort((a,b)=>a-b);
      for(const j of candidates) {
        if(!overlaps(statics[i].screen,statics[j].screen))continue;
        if(behind(statics[i],statics[j])){after[i].push(j);pend[j]++;}else{after[j].push(i);pend[i]++;}
      }
    }
    keep(statics);
    return { after, pending: pend, cells };
  }

  function link(i, j) {   // i < j, both overlapping on screen
    let a = i, b = j;
    if (!behind(all[i], all[j])) { a = j; b = i; }
    if (!dynAfter[a]) dynAfter[a] = [];
    if (!dynAfter[a].length) touched.push(a);
    dynAfter[a].push(b);
    pending[b]++;
  }

  // min-heap of indices by (depth, index): the same pick as sortThings' scan
  let size = 0;
  const less = (a, b) => depthOf[a] < depthOf[b] || (depthOf[a] === depthOf[b] && a < b);
  function push(x) {
    let i = size++;
    while (i > 0) { const p = (i - 1) >> 1; if (!less(x, heap[p])) break; heap[i] = heap[p]; i = p; }
    heap[i] = x;
  }
  function pop() {
    const top = heap[0], x = heap[--size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= size) break;
      if (c + 1 < size && less(heap[c + 1], heap[c])) c++;
      if (!less(heap[c], x)) break;
      heap[i] = heap[c]; i = c;
    }
    if (size) heap[i] = x;
    return top;
  }

  const release = j => { if (--pending[j] === 0 && !done[j]) push(j); };

  // Only the things whose screen box touches `box` (2026-12-02 fps hunt): the same order as
  // sortThings() of just those, statics first. Things outside it keep their old numbers, which nothing reads
  // while they are off screen. Out on the island this is a few hundred of several thousand things.
  function sortInView(ns, n, b) {
    viewStamp++; act.length = 0;
    const bx0 = b.x0, bx1 = b.x1, by0 = b.y0, by1 = b.y1;
    for (let k = 0, o = 0; k < ns; k++, o += 4) {
      if (boxes[o + 1] < bx0 || boxes[o] > bx1 || boxes[o + 3] < by0 || boxes[o + 2] > by1) continue;
      inView[k] = viewStamp; pending[k] = 0; done[k] = 0; depthOf[k] = all[k].depth; act.push(k);
    }
    const firstMover = act.length;
    for (let k = ns; k < n; k++) {
      const s = all[k].screen;
      if (s.x1 < bx0 || s.x0 > bx1 || s.y1 < by0 || s.y0 > by1) continue;
      inView[k] = viewStamp; pending[k] = 0; done[k] = 0; depthOf[k] = all[k].depth; act.push(k);
    }
    const count = act.length;
    for (let a = 0; a < firstMover; a++) for (const j of base.after[act[a]]) if (inView[j] === viewStamp) pending[j]++;
    for (let a = firstMover; a < count; a++) {
      const m = act[a], s = all[m].screen;
      stamp++;
      for (let i = Math.floor(s.x0 / BUCKET); i <= Math.floor(s.x1 / BUCKET); i++)
        for (let j = Math.floor(s.y0 / BUCKET); j <= Math.floor(s.y1 / BUCKET); j++) {
          const list = base.cells.get(cellKey(i, j));
          if (list) for (const k of list) {
            if (seen[k] === stamp) continue;
            seen[k] = stamp;
            if (inView[k] === viewStamp && overlaps(all[k].screen, s)) link(k, m);
          }
        }
      for (let a2 = a + 1; a2 < count; a2++) if (overlaps(s, all[act[a2]].screen)) link(m, act[a2]);
    }
    size = 0;
    for (let a = 0; a < count; a++) if (pending[act[a]] === 0) push(act[a]);
    for (let order = 0; order < count; order++) {
      let best = -1;
      while (size) { const x = pop(); if (!done[x]) { best = x; break; } }
      if (best < 0) for (let a = 0; a < count; a++) { const i = act[a]; if (!done[i] && (best < 0 || all[i].depth < all[best].depth)) best = i; } // cycle: break it
      done[best] = 1;
      if (best < ns) for (const j of base.after[best]) if (inView[j] === viewStamp) release(j);
      if (dynAfter[best]) for (const j of dynAfter[best]) release(j);
      setOrder(all[best], order);
    }
  }

  function sort(statics, movers, box = null) {
    const ns = statics.length, n = ns + movers.length;
    if (!base || changed(statics)) {
      base = build(statics);
      all.length = 0;
      for (const t of statics) all.push(t);
      if (boxes.length < ns * 4) boxes = new Float64Array(ns * 8);
      for (let k = 0, o = 0; k < ns; k++, o += 4) { const s = statics[k].screen; boxes[o] = s.x0; boxes[o + 1] = s.x1; boxes[o + 2] = s.y0; boxes[o + 3] = s.y1; }
    } else all.length = ns;   // the statics are still in place from when they were worked out
    for (const t of movers) all.push(t);
    if (pending.length < n) { pending = new Int32Array(n * 2); done = new Uint8Array(n * 2); heap = new Int32Array(n * 2); inView = new Int32Array(n * 2); depthOf = new Float64Array(n * 2); }
    for (const a of touched) dynAfter[a].length = 0;
    touched.length = 0;
    if (box) return sortInView(ns, n, box);
    pending.set(base.pending); pending.fill(0, ns, n); done.fill(0, 0, n);
    for (let i = 0; i < n; i++) depthOf[i] = all[i].depth;

    for (let m = ns; m < n; m++) {
      const s = all[m].screen;
      stamp++;
      for (let i = Math.floor(s.x0 / BUCKET); i <= Math.floor(s.x1 / BUCKET); i++)
        for (let j = Math.floor(s.y0 / BUCKET); j <= Math.floor(s.y1 / BUCKET); j++) {
          const list = base.cells.get(cellKey(i, j));
          if (list) for (const k of list) {
            if (seen[k] === stamp) continue;
            seen[k] = stamp;
            if (overlaps(all[k].screen, s)) link(k, m);
          }
        }
      for (let m2 = m + 1; m2 < n; m2++) if (overlaps(s, all[m2].screen)) link(m, m2);
    }

    size = 0;
    for (let i = 0; i < n; i++) if (pending[i] === 0) push(i);
    for (let order = 0; order < n; order++) {
      let best = -1;
      while (size) { const x = pop(); if (!done[x]) { best = x; break; } }
      if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || all[i].depth < all[best].depth)) best = i; // cycle: break it
      done[best] = 1;
      if (best < ns) for (const j of base.after[best]) release(j);
      if (dynAfter[best]) for (const j of dynAfter[best]) release(j);
      setOrder(all[best], order);
    }
  }

  return { sort };
}
