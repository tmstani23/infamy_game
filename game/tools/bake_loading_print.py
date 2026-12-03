"""Bake the woodblock loading screen prints (2026-12-01; several prints 2026-12-03).

Input:  the prints listed in PRINTS (square, in assets/environment) and assets/environment/patchsheet.png
        (12 rub patches on flat magenta).
        The harbour print is recoloured to palette B (Teal night). Every other print keeps its own painted colours:
        its 4 colour plates are picked from the painting itself (light to dark), so the rub-ins and the margin
        test rubs print in that painting's own colours.
Output, per print id in game/art/ui/loading/:
        print_<id>.jpg       the finished print with paper margins
        print_<id>_data.png  2x2 atlas read by src/loading_print.js:
            top-left  RGB = plate weights: key, warm, red
            top-right RGB = plate weights: teal, grey, fresh-ink mottling
            bot-left  RGB = rub reveal times: key, grey, warm
            bot-right RGB = rub reveal times: red, teal, margin test-rub alpha
        prints.json          shared sheet layout + the list of prints with their 5 plate colours (key first)
Run:    python game/tools/bake_loading_print.py  (needs numpy and Pillow), from the project folder.
"""
import sys, numpy as np
from PIL import Image, ImageFilter
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
ENV = f'{ROOT}/assets/environment'
# id, source file in assets/environment, px cut off each side (a drawn border), recolour to palette B
PRINTS = [('harbour', 'harbor_woodblock.png', 0, True),
          ('canal_fire', 'Ukiyo-e Fire Along the Canal.png', 0, False),
          ('guns_snow', 'Winter Ukiyo-e Battlefield at Dawn.png', 0, False),
          ('bridge_gap', 'Lantern Sentinel at the Fogbound Swing Bridge.png', 0, False),
          ('den_shadow', 'shadowstamp.jpg', 48, False),
          ('ambush_rain', 'Stormy Mountain Road Ambush.png', 0, False)]
PATCHES = f'{ROOT}/assets/environment/patchsheet.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else f'{ROOT}/game/art/ui/loading'

PS = 900                       # print size in px (square)
M, MB = 20, 48                 # paper margin, bottom margin (test rubs live there)
CW, CH = PS + 2 * M, PS + M + MB
DS = .75                       # data atlas scale

paper = np.array([226, 214, 190]) / 255
rng = np.random.default_rng(7)
def blur(x, k):
    im = Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)); return np.asarray(im.filter(ImageFilter.GaussianBlur(k))).astype(np.float32) / 255
def noise(hh, ww_, sx, sy, oct=4):
    acc = np.zeros((hh, ww_), np.float32); amp = 1; tot = 0
    for o in range(oct):
        n = rng.random((max(2, int(sy * 2 ** o)), max(2, int(sx * 2 ** o)))).astype(np.float32)
        acc += amp * np.asarray(Image.fromarray(n).resize((ww_, hh), Image.BICUBIC)); tot += amp; amp *= .5
    acc /= tot; return (acc - acc.min()) / (acc.max() - acc.min())

def own_plates(a, key, h, C, hw, sat):
    """Colour plates from the painting itself (2026-12-03), the same way the harbour's palette B plates work:
    one neutral plate plus the 3 strongest hue families in the painting (a chroma-weighted hue histogram,
    peaks at least 40 degrees apart). Each plate's ink is the most saturated tenth of its own pixels.
    Hues are read after taking out the warm paper cast (divide by the paper tone), so a navy coat on aged
    paper still counts as blue; the inks themselves are the painted colours.
    Returns 4 ink colours (neutral first, then hues light to dark) and the 4 plate weights."""
    L = a @ np.array([.299, .587, .114]); pw = a[L >= np.percentile(L, 95)].mean(0)
    n = np.clip(a / pw * pw.mean(), 0, 1)
    mx = n.max(2); C = mx - n.min(2); r, g, b = n[..., 0], n[..., 1], n[..., 2]; d = np.where(C > 1e-5, C, 1)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    hw = lambda c, wd: np.clip(1 - np.abs((h - c + 180) % 360 - 180) / wd, 0, 1)
    sat = np.clip(C * 5, 0, 1)
    m = (key < .3) & (C > .05)
    hist = np.bincount((h[m] // 10).astype(int) % 36, weights=C[m], minlength=36)
    hist = (hist + np.roll(hist, 1) * .5 + np.roll(hist, -1) * .5)
    peaks = []
    for _ in range(3):
        k = int(hist.argmax()); peaks.append(k * 10 + 5)
        for dk in range(-3, 4): hist[(k + dk) % 36] = 0
    def ink(sel):
        px, ch = a[sel], C[sel]
        if len(px) < 30: return np.array([.5, .5, .5])
        return px[ch >= np.percentile(ch, 90)].mean(0)
    hue_w = [hw(c, 30) * sat for c in peaks]
    inks = [ink((hw(c, 20) > .5) & (C > .05) & (key < .3)) for c in peaks]
    order = np.argsort([-(c @ np.array([.299, .587, .114])) for c in inks])
    inks = [inks[o] for o in order]; hue_w = [hue_w[o] for o in order]
    grey = np.clip(1 - sum(hue_w) * 1.6, 0, 1)
    nm = (sat < .35) & (key < .3)
    lo, hi = np.percentile(L[nm], [30, 70]) if nm.sum() > 30 else (0, 1)
    neutral = ink(nm & (L >= lo) & (L <= hi))
    return [neutral] + inks, [grey ** 3] + [w ** 3 for w in hue_w]

# rub patches
pa_ = np.asarray(Image.open(PATCHES).convert('RGB')).astype(np.float32)
RUB = 1 - np.clip((np.minimum(pa_[..., 0], pa_[..., 2]) - pa_[..., 1]) / 180, 0, 1); RUB[RUB < .08] = 0
def runs(p, th):
    on = p > th; out = []; st = None
    for i, v in enumerate(on):
        if v and st is None: st = i
        if not v and st is not None:
            if i - st > 20: out.append((st, i))
            st = None
    if st is not None and len(p) - st > 20: out.append((st, len(p)))
    return out
patches = [RUB[y0:y1][:, x0:x1] for (y0, y1) in runs(RUB.mean(1), .03) for (x0, x1) in runs(RUB[y0:y1].mean(0), .03)]
assert len(patches) >= 6, f'found only {len(patches)} rub patches'
def stamp(F, pa, cx, cy, sc, rot, t0, hh, ww_):
    im = Image.fromarray((pa * 255).astype(np.uint8)).rotate(rot, expand=True, resample=Image.BICUBIC)
    im = im.resize((max(4, int(im.width * sc * 1.3)), max(4, int(im.height * sc))), Image.BICUBIC)
    al = np.asarray(im).astype(np.float32) / 255; ph, pw = al.shape; x0, y0 = cx - pw // 2, cy - ph // 2
    xa, ya, xb, yb = max(x0, 0), max(y0, 0), min(x0 + pw, ww_), min(y0 + ph, hh)
    if xb <= xa or yb <= ya: return
    sub = al[ya - y0:yb - y0, xa - x0:xb - x0]
    F[ya:yb, xa:xb] = np.where(sub > .05, np.minimum(F[ya:yb, xa:xb], t0 + (1 - sub) * .22), F[ya:yb, xa:xb])

def bake(PID, FILE, CROP, RECOLOUR):
    global rng
    rng = np.random.default_rng(7)
    src = Image.open(f'{ENV}/{FILE}').convert('RGB')
    if CROP: src = src.crop((CROP, CROP, src.width - CROP, src.height - CROP))
    src = src.resize((PS, PS), Image.LANCZOS)
    a = np.asarray(src).astype(np.float32) / 255
    L = a @ np.array([.299, .587, .114]); mx = a.max(2); C = mx - a.min(2)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; d = np.where(C > 1e-5, C, 1)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    hw = lambda c, wd: np.clip(1 - np.abs((h - c + 180) % 360 - 180) / wd, 0, 1)
    sat = np.clip(C * 5, 0, 1)
    wb = hw(220, 45) * sat; ww = hw(35, 30) * sat; wr = hw(5, 18) * (C > .25) * sat
    def tint(c):
        c = np.array(c) / 255; return c / max(c @ np.array([.299, .587, .114]), 1e-3)
    fin = np.repeat(L[..., None], 3, 2)
    for col, wt, amt in (((26, 72, 78), wb, .9), ((206, 168, 118), ww, .85), ((168, 52, 40), wr, 1)):
        w = (wt * amt)[..., None]; fin = fin * (1 - w) + np.clip(L[..., None] * tint(col), 0, 1) * w
    glow = (ww * np.clip((L - .45) / .2, 0, 1))[..., None] * .35          # warm the lit windows a touch
    fin = fin * (1 - glow) + np.clip(L[..., None] * tint((235, 180, 105)), 0, 1) * glow
    if not RECOLOUR: fin = a                                              # other prints keep their painted colours

    # key block: crisp dark lines only (no grey speckle from the paper texture)
    lc = blur(L, 3) - L
    key = np.clip((lc - .05) * 9, 0, 1) * np.clip((.28 - L) / .14, 0, 1) + np.clip((.07 - L) / .04, 0, 1)
    key = np.clip(key, 0, 1); key = np.where(key < .12, 0, key)
    rest = 1 - key
    if RECOLOUR:
        grey = np.clip(1 - (wb + ww + wr) * 1.6, 0, 1)
        cls = [grey ** 3, ww ** 3, wr ** 3, (wb * 1.3) ** 3]
        COLS = [(22, 20, 24), (112, 118, 116), (196, 160, 112), (160, 52, 40), (28, 70, 76)]
    else:
        cents, cls = own_plates(a, key, h, C, hw, sat)
        COLS = [(22, 20, 24)] + [tuple(int(round(x * 255)) for x in c) for c in cents]
    tot = sum(cls) + 1e-4
    W = {'key': key, 'grey': rest * cls[0] / tot, 'warm': rest * cls[1] / tot, 'red': rest * cls[2] / tot, 'teal': rest * cls[3] / tot}

    yy, xx = np.mgrid[0:PS, 0:PS].astype(np.float32) / PS
    sweeps = {'key': xx * .7 + yy * .3, 'grey': 1 - yy, 'warm': 1 - xx * .6 - yy * .4, 'red': xx, 'teal': yy * .5 + (1 - xx) * .5}
    F = {}
    for i, (name, s) in enumerate(sweeps.items()):
        s = (s - s.min()) / (s.max() - s.min()); rr = np.random.default_rng(100 + i)
        f = np.full((PS, PS), 1.15, np.float32); pts = rr.random((70, 2))
        tt = np.array([s[int(py * (PS - 1)), int(px * (PS - 1))] for px, py in pts]) * .85 + rr.random(70) * .15
        for (px, py), t0 in sorted(zip(pts, tt), key=lambda z: -z[1]):
            stamp(f, patches[rr.integers(len(patches))], int(px * PS), int(py * PS), .32 * PS * (.7 + .6 * rr.random()) / 220, rr.uniform(-25, 25), t0, PS, PS)
        F[name] = .85 * f + .15 * noise(PS, PS, 3, 60, 3)
        F[name] = blur(F[name] / 1.2, 1.5) * 1.2           # soft rub edges

    # canvas with margins
    def canvas(x, fill):
        out = np.full((CH, CW) + x.shape[2:], fill, np.float32); out[M:M + PS, M:M + PS] = x; return out
    mt = noise(CH, CW, 30, 30, 2)
    final = canvas(fin, 0)
    margin = np.ones((CH, CW), bool); margin[M:M + PS, M:M + PS] = False
    final[margin] = (paper * .86 * (.95 + .08 * mt[..., None]))[margin]
    # margin test rubs: one per plate, in a loose row bottom-left
    dab = np.zeros((CH, CW), np.float32)
    for j in range(5):
        f = np.full((CH, CW), 9, np.float32)
        stamp(f, patches[(j * 5 + 2) % len(patches)], M + 26 + j * 44 + (j * 7) % 11, M + PS + 22 + (j * 5) % 7, 46 / 220, j * 23 - 40, 0, CH, CW)
        dab = np.maximum(dab, np.where(f < 9, 1 - (f / .22), 0))
    blot = noise(CH, CW, 14, 14, 2)
    q = lambda x: canvas(x, 0) if x.shape[0] == PS else x
    quad = [np.stack([q(W['key']), q(W['warm']), q(W['red'])], 2),
            np.stack([q(W['teal']), q(W['grey']), blot], 2),
            np.stack([canvas(F['key'], 1.15), canvas(F['grey'], 1.15), canvas(F['warm'], 1.15)], 2) / 1.2,
            np.stack([canvas(F['red'], 1.15), canvas(F['teal'], 1.15), dab], 2) * np.array([1 / 1.2, 1 / 1.2, 1])]
    dw, dh = int(CW * DS), int(CH * DS)
    atlas = Image.new('RGB', (dw * 2, dh * 2))
    for i, qq in enumerate(quad):
        atlas.paste(Image.fromarray((np.clip(qq, 0, 1) * 255).astype(np.uint8)).resize((dw, dh), Image.BILINEAR), ((i % 2) * dw, (i // 2) * dh))
    atlas.save(f'{OUT}/print_{PID}_data.png', optimize=True)
    Image.fromarray((np.clip(final, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/print_{PID}.jpg', quality=92)
    return {'id': PID, 'final': f'print_{PID}.jpg', 'data': f'print_{PID}_data.png', 'plateColors': [list(c) for c in COLS]}

import os, json; os.makedirs(OUT, exist_ok=True)
# status line (2026-12-03): a strip in the bottom margin, right of the test rubs, the same for every print
SB = [(M + PS * .42) / CW, (M + PS + 5) / CH, PS * .58 / CW, (MB - 10) / CH]
# voice slip (2026-12-01): a torn scrap of the same paper for the overheard line beside the print
# (baked once; delete voice_slip.png to bake it again)
if not os.path.exists(f'{OUT}/voice_slip.png'):
    SW, SH = 420, 300
    sy, sx = np.mgrid[0:SH, 0:SW].astype(np.float32)
    # three knife-cut sides with only a slight wobble, and one torn edge along the bottom
    cut = np.minimum.reduce([sx, SW - 1 - sx, sy]) - (noise(SH, SW, 6, 6, 2) * 5 + 3)
    torn = (SH - 1 - sy) - (noise(SH, SW, 26, 4, 3) * 16 + noise(SH, SW, 90, 4, 1) * 5 + 3)
    edge = np.minimum(cut, torn)
    alpha = np.clip(edge / 1.5 + .5, 0, 1)
    age = np.clip(1 - edge / 34, 0, 1) * .6                                # edges a little darker and warmer
    fibre = noise(SH, SW, 50, 50, 2)
    slip = paper * (0.93 + .08 * fibre[..., None]) * (1 - .18 * age[..., None]) + np.array([.05, .03, 0]) * age[..., None] * .4
    rgba = np.dstack([np.clip(slip, 0, 1), alpha])
    Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/voice_slip.png', optimize=True)
prints = [bake(*p) for p in PRINTS]
json.dump({'width': CW, 'height': CH, 'print': [M / CW, M / CH, PS / CW, PS / CH], 'titleBox': SB,
           'rubs': [[(M + 26 + j * 44 + (j * 7) % 11) / CW, 0] for j in range(5)], 'fieldScale': 1.2, 'prints': prints},
          open(f'{OUT}/prints.json', 'w'), indent=1)
for p in prints: print('baked', p['id'], p['plateColors'])
