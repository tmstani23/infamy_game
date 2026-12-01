# Walk blockers for the relic places' dressing (world_paint.json dress, 2026-11-30, "they should all have
# collision boxes", nobody may walk into a painting or behind it out of sight).
# For each place, on a 0.5 grid around it, a spot is blocked when
#   - it is on the foot of the centre painting or of a solid ring piece (huts, rocks, walls, wells, crates), or
#   - a unit standing there would be drawn behind that piece (render/draw_order.js behind()) while its feet or
#     body land on painted (opaque) pixels of it: it would be hidden inside the picture.
# Trees block only their trunk; grass, ferns, reeds, scrub and drifts stay walk-through.
# The blocked cells are merged into boxes and written as each place's "solid" (relative to the place).
# Run from game/:  python3 tools/finds/dress_solids.py   (then node tools/test_relic_dress.mjs)
import json, math, re, sys
from PIL import Image

ROOT = '.'
PPU, S, E = 160 / 3, math.sqrt(0.5), math.atan(0.5)
CELL, UNIT_R, BODY = 0.5, 0.35, (0.25, 1.1)   # unit foot half size; screen heights checked on a unit (feet, body)
ALPHA = 128
SOFT = ('grass', 'fern', 'reeds', 'scrub', 'tussock', 'drift', 'bush', 'driftwood', 'orchard', 'cemetery')
TREES = ('pine_tree', 'dead_tree', 'cherry_tree', 'broadleaf_tree', 'leaning_willow', 'dead_snag', 'snow_cedar', 'snow_pine')

paint_path = f'{ROOT}/data/world_paint.json'
paint = json.load(open(paint_path))
items = json.load(open(f'{ROOT}/data/art.json'))['items']
cuts = json.load(open(f'{ROOT}/art/cutouts.json'))
images = {}

def img(name):
    if name not in images:
        images[name] = Image.open(f'{ROOT}/art/props/{name}.png').convert('RGBA').split()[3].load()
    return images[name]

def piece(name, x, z, s=1, flip=0):
    it, m = items[name], cuts[f"props/{name}"]
    k = it['scale'] / PPU
    fa, fb = it['foot']
    if it.get('artAnchor'): cx, cy = it['artAnchor']
    elif it.get('anchor'): cx, cy = (m['w'] - it['anchor'][0], it['anchor'][1]) if flip else it['anchor']
    else:
        cx = m['bottomX'] + S * (fb - fa) / 2 / k if it.get('corner') else m['w'] / 2
        cy = m['bottomY'] - (fa + fb) / 2 * S * math.sin(E) / k
        if flip: cx = m['w'] - cx
    if flip: fa, fb = fb, fa
    fa, fb = fa * s, fb * s
    return dict(name=name, x=x, z=z, s=s, flip=flip, w=m['w'], h=m['h'], cx=cx, cy=cy, px=PPU / (it['scale'] * s),
                foot=(x - fa / 2, x + fa / 2, z - fb / 2, z + fb / 2), solid=it.get('solid', 0))

def behind(a, b):   # draw_order.js behind(): is foot a drawn before foot b
    e = 0.01
    xs = -1 if a[1] <= b[0] + e else 1 if b[1] <= a[0] + e else 0
    zs = -1 if a[3] <= b[2] + e else 1 if b[3] <= a[2] + e else 0
    da, db = sum(a) / 2, sum(b) / 2
    if xs and zs and xs != zs: return da < db
    if xs: return xs < 0
    if zs: return zs < 0
    return da < db

def hidden(p, gx, gz):
    u = (gx - UNIT_R, gx + UNIT_R, gz - UNIT_R, gz + UNIT_R)
    if not behind(u, p['foot']): return False
    al = img(p['name'])
    dx, dz = gx - p['x'], gz - p['z']
    for t in BODY:
        ux = p['cx'] + (dx - dz) * S * p['px']   # where it is drawn; a mirrored piece shows pixel w - x there
        vy = p['cy'] + ((dx + dz) * S * math.sin(E) - t) * p['px']
        if p['flip']: ux = p['w'] - ux
        if 0 <= ux < p['w'] and 0 <= vy < p['h'] and al[int(ux), int(vy)] >= ALPHA: return True
    return False

def inside(f, gx, gz, pad=0): return f[0] - pad <= gx <= f[1] + pad and f[2] - pad <= gz <= f[3] + pad

def boxes(cells, n, R):
    used, out = set(), []
    for i in range(n):
        for j in range(n):
            if (i, j) not in cells or (i, j) in used: continue
            j2 = j
            while (i, j2 + 1) in cells and (i, j2 + 1) not in used: j2 += 1
            i2 = i
            while all((i2 + 1, q) in cells and (i2 + 1, q) not in used for q in range(j, j2 + 1)): i2 += 1
            for a in range(i, i2 + 1):
                for q in range(j, j2 + 1): used.add((a, q))
            out.append([round(-R + j * CELL, 1), round(-R + i * CELL, 1), round(-R + (j2 + 1) * CELL, 1), round(-R + (i2 + 1) * CELL, 1)])
    return out

report = {}
for d in paint['dress']['places']:
    X, Z = d['x'], d['z']
    pieces, trunks = [], []
    cx, cz = d.get('centreAt', [0, 0])
    pieces.append(piece(d['centre'], X + cx, Z + cz))
    for it in d.get('items', []):
        name, dx, dz = it[0], it[1], it[2]
        s = it[3] if len(it) > 3 else 1
        flip = it[4] if len(it) > 4 else 0
        if any(w in name for w in SOFT): continue
        if any(name.endswith(w) for w in TREES): trunks.append((X + dx, Z + dz, 0.35 * s)); continue
        pieces.append(piece(name, X + dx, Z + dz, s, flip))
    R = d.get('r', paint['dress'].get('r', 22)) + 8
    n = int(2 * R / CELL)
    cells = set()
    for i in range(n):
        for j in range(n):
            gx, gz = X - R + (j + 0.5) * CELL, Z - R + (i + 0.5) * CELL
            if any(abs(gx - tx) <= r + CELL / 2 and abs(gz - tz) <= r + CELL / 2 for tx, tz, r in trunks) or \
               any(inside(p['foot'], gx, gz, CELL / 2) or hidden(p, gx, gz) for p in pieces):
                cells.add((i, j))
    d['_solid'] = boxes(cells, n, R)
    report[d['id']] = len(cells)

if '--dry' in sys.argv:
    for d in paint['dress']['places']:
        print(d['id'], 'cells', report[d['id']], 'boxes', len(d['_solid']), 'place point blocked', any(b[0] <= 0 <= b[2] and b[1] <= 0 <= b[3] for b in d['_solid']))
    json.dump({d['id']: d['_solid'] for d in paint['dress']['places']}, open('/tmp/dress_solids.json', 'w'))
    sys.exit()

# write: only each place's "solid": [...] on its own line in the hand-formatted dress block
text = open(paint_path, encoding='utf-8').read()
for d in paint['dress']['places']:
    pat = re.compile(r'(\{ "id": "%s",[^\n]*?"solid": )\[\[.*?\]\](, "items")' % re.escape(d['id']))
    new = json.dumps(d['_solid'], separators=(',', ':'))
    text, k = pat.subn(lambda m: m.group(1) + new + m.group(2), text)
    if k != 1: sys.exit(f"no solid line for {d['id']}")
open(paint_path, 'w', encoding='utf-8', newline='\n').write(text)
json.load(open(paint_path))
for d in paint['dress']['places']: print(d['id'], 'cells', report[d['id']], 'boxes', len(d['_solid']))
