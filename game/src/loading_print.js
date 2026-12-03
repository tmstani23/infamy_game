// Woodblock loading screen (2026-12-01): while the game loads, a woodblock print is "printed" plate by plate.
// Black key lines press first, then four colour plates are rubbed in through painted rub patches
// (assets/environment/patchsheet.png). Several prints (2026-12-03): each load shows the next print in turn,
// each in its own painted colours (plate inks and the margin test rubs come from that painting).
// The status line sits on a strip in the bottom margin. Art is baked by tools/bake_loading_print.py into
// art/ui/loading/ (prints.json + per print: finished print and plate data atlas).
// Presentation only: it reads nothing from the sim. Own tiny WebGL shader, never the shared sprite shader.

export const PLATES = ['key', 'grey', 'warm', 'red', 'teal'];
export const TOTAL_SECONDS = 6.9;   // one steady clock (6 s, then 15 % slower) from first key line to last colour (2026-12-01: "draw it evenly")
const SOFT = 0.8;                 // past 80 % the clock slows toward the end unless loading is done
const START = 0.17, LEN = 0.32;   // each plate starts at i * 17 % of the clock and runs for 32 %, so they overlap
// Overheard voices beside the print (2026-12-01: keep the lore, as voices with a speaker, on a paper slip, left side only).
const VOICES = [
  ['The steamer brings rifles on Tuesdays. Nobody asks for papers.', 'a dock clerk'],
  ['Pay the harbour police in silver. They spit on paper money.', 'a rice broker'],
  ['Three clans and one harbour. Somebody has to drown.', 'a ferryman'],
  ['Saw a man fished out by the warehouses. Tattoos down to the wrists.', 'a night porter'],
  ['The governor dines at eight. Whoever owns the docks dines at midnight.', 'a teahouse maid'],
  ['Ryo talks louder than a sword now. Both still work.', 'an old ronin'],
  ['If the telegraph wire goes quiet, lock your shutters.', 'a lamplighter'],
  ['Bandits on the island road again. Take the train or take a gun.', 'a rickshaw puller'],
  ['The land office sells permits by day. The clans collect on them by night.', 'a surveyor'],
  ['Wolves keep to the hills by day. After dark they come down hungry.', 'a charcoal burner'],
  ['When the war lantern is lit, shut the shop and count your sons.', 'a noodle seller'],
  ['The night train carries clan silver. Everyone knows. Nobody tries twice.', 'a station hand'],
  ['A white boar walks the far ridge. The hunters who went up stayed up.', 'a trapper'],
  ['A warship in the bay is a quiet week. A warship leaving is not.', 'a fisherman'],
  ['The bail was forty ryo. The bribe was twenty. He paid the bribe.', 'a police clerk'],
  ['Never trust a quiet rooftop in this town.', 'a tile layer'],
];

// Pure pacing (tested in tools/test_loading_print.mjs). The loading steps never gate the plates; they only
// decide whether the very end may finish (finishing) or keeps easing toward it.
export function clockStep(t, dt, finishing) {
  const T = TOTAL_SECONDS;
  if (finishing || t + dt <= SOFT * T) return Math.min(T, t + dt);
  return Math.max(t, Math.min(0.97 * T, t + (0.97 * T - t) * Math.min(1, dt * 0.35)));
}
export const platesAt = t => t >= TOTAL_SECONDS ? PLATES.map(() => 1) : PLATES.map((_, i) => Math.min(1, Math.max(0, (t / TOTAL_SECONDS - i * START) / LEN)));

const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision mediump float;
varying vec2 v;
uniform sampler2D uFinal,uData;
uniform float uP0,uP1,uP2,uP3,uP4,uCp;
uniform vec4 uPrint;
uniform vec2 uTexel;
uniform float uRub0,uRubStep,uFieldScale;
uniform vec3 uD0,uD1,uD2,uD3,uD4;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
vec3 at(vec2 uv,vec2 o){return texture2D(uData,clamp(uv,.002,.998)*.5+o).rgb;}
float field(int k,float p){
  vec2 sh=k==0?vec2(0.):vec2(-1.,1.)*uTexel*4.*(1.-smoothstep(.6,1.,p));   // colour plates land a few px off, then settle
  vec3 a=at(v+sh,vec2(0.,.5)),b=at(v+sh,vec2(.5,.5));
  float f=k==0?a.r:k==1?a.g:k==2?a.b:k==3?b.r:b.g;
  return f*uFieldScale;
}
void plate(int k,float p,float w,float blot,inout float A,inout float wet,inout float mk){
  if(p<=0.)return;
  float x=p*1.75-field(k,p);
  float m=smoothstep(0.,.3,x)*(1.-.35*blot*(1.-smoothstep(.55,1.,p)));   // pressure mottling while the ink is fresh
  float band=clamp(smoothstep(0.,.08,x)-smoothstep(.08,.35,x),0.,1.);
  A+=w*m;wet+=w*band;if(k==0)mk=m;
}
void main(){
  vec3 fin=texture2D(uFinal,v).rgb;
  vec2 q=(v-uPrint.xy)/uPrint.zw;
  vec3 col;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){
    col=fin;   // paper margin with one test rub per plate
    float dab=at(v,vec2(.5,.5)).b;
    float j=clamp(floor((v.x-uRub0)/uRubStep),0.,4.);
    float p=j<.5?uP0:j<1.5?uP1:j<2.5?uP2:j<3.5?uP3:uP4;
    vec3 dc=j<.5?uD0:j<1.5?uD1:j<2.5?uD2:j<3.5?uD3:uD4;   // this print's plate inks
    col=mix(col,dc,dab*smoothstep(0.,.25,p*1.3-(1.-dab))*.8);
  } else {
    vec3 w1=at(v,vec2(0.)),w2=at(v,vec2(.5,0.));
    float A=0.,wet=0.,mk=0.;
    plate(0,uP0,w1.r,w2.b,A,wet,mk);
    plate(1,uP1,w2.g,w2.b,A,wet,mk);
    plate(2,uP2,w1.g,w2.b,A,wet,mk);
    plate(3,uP3,w1.b,w2.b,A,wet,mk);
    plate(4,uP4,w2.r,w2.b,A,wet,mk);
    A=clamp(A,0.,1.);
    vec3 paper=vec3(226.,214.,190.)/255.*(.95+.07*vn(v*420.));
    col=mix(paper,fin,A)*(1.-.22*wet);                  // fresh ink sits darker on the leading edge
    float ko=mk*w1.r*.75*(1.-uCp);
    col=mix(col,vec3(18.,17.,20.)/255.,ko);            // bold sumi key lines until the colours cover them
    if(uP4>=.999)col=fin;
  }
  gl_FragColor=vec4(col,1.);
}`;

const CSS = `
#loading.print-loading{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;gap:clamp(16px,3vw,48px);
  background:radial-gradient(ellipse 55% 70% at 45% 38%,#2b1d13 0%,#140e0a 55%,#070505 100%);color:#c9b994;font-family:var(--ln-font,serif);transition:opacity .6s ease;}
#loading.print-loading[hidden]{display:none;}
#loading.print-loading.done{opacity:0;pointer-events:none;}
#loading .lp-sheet{position:relative;height:min(90vh,calc((100vw - 32px) * 968 / 940));aspect-ratio:940/968;box-shadow:0 18px 40px rgba(0,0,0,.75),0 4px 10px rgba(0,0,0,.6);}
#loading .lp-sheet canvas{display:block;width:100%;height:100%;}
#loading .lp-box{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
  font:700 clamp(10px,1.3vh,15px)/1.35 Georgia,'Times New Roman',serif;letter-spacing:.12em;line-height:1.35;color:#2a221c;text-transform:uppercase;}
#loading .lp-side{width:clamp(150px,18vw,300px);display:flex;flex-direction:column;align-items:center;text-align:center;}
#loading .lp-slip, #loading .lp-box{text-shadow:none;-webkit-font-smoothing:antialiased;}
#loading .lp-slip{box-sizing:border-box;width:100%;aspect-ratio:420/300;padding:11% 10% 16%;display:flex;flex-direction:column;justify-content:center;gap:.7em;
  background:center/100% 100% no-repeat;transform:rotate(-1.6deg);filter:drop-shadow(0 8px 10px rgba(0,0,0,.7));color:#2a221c;text-align:left;}
#loading .lp-voice{margin:0;font:italic 400 clamp(13px,1.25vw,18px)/1.45 Georgia,'Times New Roman',serif;}
#loading .lp-who{margin:0;font:700 clamp(10px,.8vw,12px)/1 Georgia,'Times New Roman',serif;letter-spacing:.16em;text-transform:uppercase;color:#5a4a3a;text-align:right;}
#loading .lp-error{position:absolute;left:50%;bottom:4vh;transform:translateX(-50%);padding:8px 14px;background:rgba(10,8,6,.9);color:#e7c9a0;font-size:15px;}
@media (max-aspect-ratio:5/4){#loading .lp-side{display:none;}}`;

// Compiles the shader and uploads the art. Shared by the worker (OffscreenCanvas) and the main-thread fallback.
export function startRenderer(gl, fin, data, lay, colors = HARBOUR_INKS) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aLoc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(prog, n);
  const tex = (img, unit, isData) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, isData ? gl.NONE : gl.BROWSER_DEFAULT_WEBGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  tex(fin, 0, false); tex(data, 1, true);
  gl.uniform1i(U('uFinal'), 0); gl.uniform1i(U('uData'), 1);
  gl.uniform4fv(U('uPrint'), lay.print); gl.uniform2f(U('uTexel'), 1 / lay.width, 1 / lay.height);
  const step = lay.rubs[1][0] - lay.rubs[0][0]; gl.uniform1f(U('uRub0'), lay.rubs[0][0] - step / 2); gl.uniform1f(U('uRubStep'), step);
  gl.uniform1f(U('uFieldScale'), lay.fieldScale);
  colors.forEach((c, i) => gl.uniform3f(U('uD' + i), c[0] / 255, c[1] / 255, c[2] / 255));
  const PU = PLATES.map((_, i) => U('uP' + i)), uCp = U('uCp');
  return (p, w, h) => {
    if (gl.canvas.width !== w || gl.canvas.height !== h) { gl.canvas.width = w; gl.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    p.forEach((v, i) => gl.uniform1f(PU[i], v));
    gl.uniform1f(uCp, (p[1] + p[2] + p[3] + p[4]) / 4);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}
export const GL_OPTS = { alpha: false, antialias: false, premultipliedAlpha: false };
const HARBOUR_INKS = [[22, 20, 24], [112, 118, 116], [196, 160, 112], [160, 52, 40], [28, 70, 76]];

// Which print this load shows (2026-12-03: "use the next one each load"): the one after last time's, in turn.
export const nextPrintIndex = (last, n) => (Number.isInteger(last) && last >= 0 ? (last + 1) % n : 0);
const PICK_KEY = 'infamy.loadingPrint';
function pickPrint(n) {
  let last = null;
  try { const v = localStorage.getItem(PICK_KEY); if (v !== null) last = parseInt(v, 10); } catch (e) { /* no storage */ }
  const i = nextPrintIndex(last, n);
  try { localStorage.setItem(PICK_KEY, String(i)); } catch (e) { /* no storage */ }
  return i;
}
// Loads one print's two images with load(url); if they are missing, falls back to the first print (the harbour).
export async function loadPrint(lay, i, load, base) {
  const get = p => Promise.all([load(base + p.final, false), load(base + p.data, true)]).then(([fin, data]) => ({ fin, data, colors: p.plateColors }));
  try { return await get(lay.prints[i]); } catch (e) { if (i === 0) throw e; console.warn('loading print:', e); return get(lay.prints[0]); }
}

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('missing ' + src)); i.src = src; });
}

// el: the #loading element. Returns { status(msg), finish() }. Falls back to plain text if WebGL or the art is missing.
// The print draws in a worker on an OffscreenCanvas where the browser allows it, so it keeps moving smoothly while
// the main thread is busy building the city; otherwise it draws here.
export function createLoadingPrint(el, { base = 'art/ui/loading/' } = {}) {
  const plain = { status: msg => { if (el.isConnected) el.textContent = msg; }, finish: () => el.remove() };
  if (typeof document === 'undefined' || !el) return plain;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  el.classList.add('print-loading'); el.textContent = '';
  el.innerHTML = `<div class="lp-side"><div class="lp-slip"><p class="lp-voice"></p><p class="lp-who"></p></div></div>
    <div class="lp-sheet"><canvas></canvas><div class="lp-box"></div></div>
    <div class="lp-side"></div>`;
  const canvas = el.querySelector('canvas'), box = el.querySelector('.lp-box');
  const url = new URL(base, location.href).href;
  { const [line, who] = VOICES[Math.floor(Math.random() * VOICES.length)];
    el.querySelector('.lp-voice').textContent = line; el.querySelector('.lp-who').textContent = who;
    el.querySelector('.lp-slip').style.backgroundImage = `url("${url}voice_slip.png")`; }
  let finishing = false, dead = false, errorEl = null, label = 'Pressing the key block';
  const setBox = text => { box.innerHTML = ''; const words = text.split(' '), half = Math.ceil(words.length / 2);
    for (const part of [words.slice(0, half), words.slice(half)]) if (part.length) { const s = document.createElement('span'); s.textContent = part.join(' '); box.appendChild(s); } };
  setBox(label);
  const fallback = e => { if (e) console.warn('loading print:', e); dead = true; worker?.terminate();
    if (!el.isConnected) return; el.classList.remove('print-loading'); el.textContent = finishing ? '' : label; if (finishing) el.remove(); };
  const close = () => { if (dead) return; setBox('The print is ready');
    setTimeout(() => { el.classList.add('done'); setTimeout(() => { dead = true; worker?.terminate(); el.remove(); style.remove(); }, 650); }, 600); };
  const size = () => [Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)), Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio))];
  let worker = null, mainFinish = null;
  fetch(url + 'prints.json').then(r => { if (!r.ok) throw new Error('missing prints.json'); return r.json(); }).then(lay => {
    if (dead) return;
    const [bx, by, bw, bh] = lay.titleBox;
    Object.assign(box.style, { left: bx * 100 + '%', top: by * 100 + '%', width: bw * 100 + '%', height: bh * 100 + '%' });
    const pick = pickPrint(lay.prints.length);
    if (canvas.transferControlToOffscreen && typeof Worker !== 'undefined') {
      try {
        worker = new Worker(new URL('./loading_print_worker.js', import.meta.url), { type: 'module' });
        const off = canvas.transferControlToOffscreen(); const [w, h] = size();
        worker.postMessage({ type: 'init', canvas: off, base: url, lay, pick, w, h, hidden: el.hidden, finishing }, [off]);
        worker.onmessage = ({ data: m }) => { if (m.type === 'printed') close(); else if (m.type === 'fail') fallback(m.error); };
        worker.onerror = e => fallback(e.message);
        new ResizeObserver(() => { const [w2, h2] = size(); worker?.postMessage({ type: 'size', w: w2, h: h2 }); }).observe(canvas);
        new MutationObserver(() => worker?.postMessage({ type: 'hidden', hidden: el.hidden })).observe(el, { attributes: true, attributeFilter: ['hidden'] });
        return;
      } catch (e) { worker = null; console.warn('loading print worker:', e); }
    }
    const gl = canvas.getContext('webgl', GL_OPTS);
    if (!gl) { fallback(); return; }
    let t = 0, last = performance.now(), draw = null, printed = false;
    loadPrint(lay, pick, src => loadImage(src), url)
      .then(({ fin, data, colors }) => { if (!dead) { draw = startRenderer(gl, fin, data, lay, colors); last = performance.now(); } })
      .catch(fallback);
    const frame = now => {
      if (dead) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (draw && !el.hidden) {
        t = clockStep(t, dt, finishing); draw(platesAt(t), ...size());
        if (finishing && t >= TOTAL_SECONDS && !printed) { printed = true; close(); }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    mainFinish = () => { if (!draw) fallback(); };
    if (finishing) mainFinish();
  }).catch(fallback);

  return {
    status(msg) {
      if (!el.isConnected || finishing || dead) return;
      if (STAGE_TEXT.has(msg)) { setBox(msg.replace(/\.+$/, '')); return; }
      if (!errorEl) { errorEl = document.createElement('div'); errorEl.className = 'lp-error'; el.appendChild(errorEl); }
      errorEl.textContent = msg;   // a failure: keep it plain and readable
    },
    // The game is ready: the print runs on to its end at the same steady pace, then fades out and removes itself.
    finish() {
      if (dead) { el.remove(); style.remove(); return; }
      finishing = true; worker?.postMessage({ type: 'finish' }); mainFinish?.();
    },
  };
}
const STAGE_TEXT = new Set(['Loading the district...', 'Preparing the city...']);
