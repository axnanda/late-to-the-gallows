#!/usr/bin/env python3
"""The picture judge: the game at 18 fixed places and hours, one sheet, and numbers beside what photographs of the same things measure.
   tools/tour.py OUT --game=PATH --data=DIR [--only=hill,road] [--size=960x540] [--frames=32] [--sheet]      (without --only: all, one after the other)
   --limit=170: seconds for all together; what is ready then is kept
   tools/tour.py --measure a.png b.jpg ...                                                                 numbers only, for any picture
Every place: OUT/<name>.jpg (full size), OUT/<name>.json (numbers), OUT/log/<name>.txt; --sheet joins what is there into OUT/sheet.jpg and prints the table.
Numbers: far = how far outside the middle 80 % of 40 daylight photographs (0 = inside, 1 = one half width outside): tone, fine detail, coarse detail, colour, sky.
  L 1/50/99 = darkest hundredth, middle, brightest hundredth of the ground part (CIE L*); C = mean strength of colour; hue = mean direction (photographs of this country 60 to 95); bare = share of 12-pixel squares without any detail;
  lux = mean light of the whole picture (linear, 1 = white); r/g b/g = balance; black, white = share at the ends; noise = mean change of L* between two pictures without movement (over 1 is seen as crawling)."""
import sys, os, json, subprocess, time, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
PLACES = {   # name: (hour, options, what it is). Camera: x, metres above the ground, z, yaw (0 north, 90 west), pitch, degrees upward
 'hill':     (16.0, ['--cam=30,1.7,-329,150,-4,55'], 'van on the hill'),
 'valley':   (15.0, ['--cam=-8,1.7,-262,172,-3,60'], 'down the old slope'),
 'road':     (15.3, ['--cam=254,1.6,77,95,-3,55'], 'road in the oak wood'),
 'wood':     (12.6, ['--cam=-120,1.6,40,175,2,60'], 'hardwood, noon, shafts'),
 'hemlock':  (13.5, ['--cam=196,1.6,-98,60,-4,60'], 'hemlock hollow'),
 'brook':    (13.0, ['--cam=161,1.5,-52,-150,-12,60'], 'gully brook'),
 'edge':     (15.8, ['--cam=-128,1.6,352,20,-2,55'], 'field edge'),
 'farm':     (14.0, ['--cam=-24,1.7,362,113,0,55'], 'farm by day'),
 'dusk':     (18.1, ['--cam=-58,1.7,372,110,2,55'], 'farm at dusk, lamps'),
 'barn':     (15.5, ['--cam=-99,1.9,380.4,-136,2,65'], 'inside the barn'),
 'tack':     (15.5, ['--cam=-91.5,1.9,389.2,60,-6,65'], 'corner of the barn (stalls)'),
 'trailer':  (15.5, ['--cam=-38.4,2.45,396.3,-46,-8,70'], 'trailer with chairs'),
 'mast':     (16.4, ['--cam=-116,1.7,414,48,22,60'], 'mast'),
 'cab':      (15.0, ['--start=game', '--at=240,77,1.6', '--script=@cab'], 'cab of the van, driving'),
 'aim':      (14.5, ['--meet=man,0,40,0', '--script=@aim'], 'rifle at a man, 40 m'),
 'face':     (14.5, ['--by=man,0,1.0,25,1.6,30'], 'a face at 1 m'),
 'robot':    (14.5, ['--by=robot,0,4,30,1.4,45'], 'a robot at 4 m'),
 'night':    (21.5, ['--cam=-58,1.7,372,110,2,55'], 'farm at night'),
}
SCRIPTS = {'cab': '0 L 0 0\n0.2 RT 0.7\n', 'aim': '0.1 LT 1\n'}
# middle 80 % of the photographs, measured by this same file
RANGE = {"L1": [1.05, 13.75], "L5": [2.92, 20.06], "L50": [27.36, 52.5], "L95": [60.29, 87.88], "L99": [76.18, 98.77], "dark": [5.08, 32.62], "black": [0.4, 14.8], "Lsd": [13.62, 24.92], "b0": [1.46, 4.53], "b1": [1.66, 3.74], "b2": [1.95, 3.86], "flat": [0.0, 10.25], "flatLow": [0.0, 11.81], "loc": [3.55, 10.06], "edge": [1.42, 2.28], "b3": [1.98, 4.11], "b4": [1.99, 4.26], "b5": [2.29, 4.51], "b6": [2.39, 5.34], "slope": [0.81, 1.54], "C": [8.07, 25.29], "C95": [19.06, 46.65], "hue": [68.07, 121.98], "hues": [4.42, 16.13], "Cd": [5.6, 16.23], "Cm": [9.41, 28.6], "Cl": [7.94, 31.97], "cloc": [1.23, 4.05], "skyHi": [78.0, 100.0], "skyLo": [46.33, 88.35], "skyC": [2.03, 21.84], "skyDet": [1.48, 3.54]}
M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]], np.float32); WP = np.array([.9505, 1, 1.089], np.float32)
def lin(s): s = s.astype(np.float32) / 255; return np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
def lab(rgb): x = (rgb @ M.T) / WP; f = np.where(x > .008856, np.cbrt(np.maximum(x, 0)), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def load(p):
    im = Image.open(p).convert('RGB') if isinstance(p, str) else p; return np.asarray(im if im.size == (960, 540) else im.resize((960, 540), Image.LANCZOS))
def skymask(L):   # what hangs together from the upper edge, bright, and smooth
    ok = (nd.gaussian_gradient_magnitude(L, 1.0) < 2.2) & (L > 45); lb, _ = nd.label(ok); top = np.unique(lb[:3]); top = top[top > 0]; m = np.isin(lb, top); big = m.sum(); m = nd.binary_closing(m, iterations=2); m[int(m.shape[0] * .8):] = False; return m if big > .01 * m.size else np.zeros_like(m)
def bands(L, w):  # strength of detail by size: rms of L* in octaves
    o = []; w = w.astype(np.float32); last = np.where(w > 0, L, 0); P = last
    for s in (.7, 1.4, 2.8, 5.6, 11.2, 22.4, 44.8): b = nd.gaussian_filter(P * w, s) / np.maximum(nd.gaussian_filter(w, s), 1e-3); d = (last - b)[w > .5]; o.append(float(np.sqrt((d ** 2).mean()))); last = b
    return o
def slope(L):
    h, w = L.shape; n = 512; r = []; win = np.hanning(n)[:, None] * np.hanning(n)[None]
    for x in (0, (w - n) // 2, w - n): p = L[h - n - 4:h - 4, x:x + n]; p = (p - p.mean()) * win; F = np.abs(np.fft.fftshift(np.fft.fft2(p))) ** 2; y, xx = np.indices(F.shape); k = np.hypot(y - n // 2, xx - n // 2).astype(int); r.append(np.bincount(k.ravel(), F.ravel()) / np.maximum(np.bincount(k.ravel()), 1))
    a = np.sqrt(np.mean(r, 0)); f = np.arange(len(a)); return float(-np.polyfit(np.log(f[40:160]), np.log(a[40:160] + 1e-9), 1)[0])
def edge(L):      # width in pixels of the strongest edges
    gx = np.abs(np.diff(L, axis=1)); st = np.abs(L[:, 8:] - L[:, :-8]); g = nd.maximum_filter1d(gx, 7, axis=1)[:, 4:-3]; n = min(st.shape[1], g.shape[1]); st = st[:, :n]; g = g[:, :n]; loc = (nd.maximum_filter1d(gx, 9, axis=1)[:, 3:3 + n] == gx[:, 3:3 + n]) & (st > 25); return float(np.median((st / np.maximum(g, .1))[loc])) if loc.sum() > 200 else None
def measure(p, before=None):
    A = load(p); R = lin(A); X = lab(R); L, a, b = X[..., 0], X[..., 1], X[..., 2]; C = np.hypot(a, b); H = np.degrees(np.arctan2(b, a)) % 360; sk = skymask(L); G = ~sk; q = np.percentile(L[G], [1, 5, 50, 95, 99]); o = dict(L1=q[0], L5=q[1], L50=q[2], L95=q[3], L99=q[4])
    o['black'] = (L[G] < 8).mean() * 100; o['dark'] = (L[G] < 20).mean() * 100; o['white'] = (L > 97).mean() * 100; o['Lsd'] = L[G].std(); w = C[G]; o['C'] = w.mean(); o['C95'] = np.percentile(w, 95); z = (w * np.exp(1j * np.radians(H[G]))).sum() / max(w.sum(), 1e-3); o['hue'] = np.degrees(np.angle(z)) % 360
    h, _ = np.histogram(H[G], 36, (0, 360), weights=w + 1e-6); h = h / h.sum(); o['hues'] = np.exp(-(h[h > 0] * np.log(h[h > 0])).sum())
    for n, l, u in (('Cd', 5, 25), ('Cm', 25, 55), ('Cl', 55, 90)): m = G & (L >= l) & (L < u); o[n] = C[m].mean() if m.sum() > 500 else None
    for i, v in enumerate(bands(L, G)): o[f'b{i}'] = v
    o['slope'] = slope(L); o['edge'] = edge(L); v = np.sqrt(np.maximum(0, nd.uniform_filter((L - nd.uniform_filter(L, 12)) ** 2, 12)))[6::12, 6::12]; g = G[6::12, 6::12]; k = int(v.shape[0] * .6); o['flat'] = (v[g] < 1.5).mean() * 100; o['flatLow'] = (v[k:] < 1.5).mean() * 100; o['loc'] = np.median(v[g])
    c = np.sqrt(np.maximum(0, nd.uniform_filter((a - nd.uniform_filter(a, 12)) ** 2 + (b - nd.uniform_filter(b, 12)) ** 2, 12)))[6::12, 6::12]; o['cloc'] = np.median(c[g]); o['sky'] = sk.mean() * 100
    if sk.sum() > 4000: s = L[sk]; o['skyLo'], o['skyHi'] = np.percentile(s, [5, 95]); o['skyC'] = C[sk].mean(); inner = nd.binary_erosion(sk, iterations=30); o['skyDet'] = (L - nd.gaussian_filter(L, 24))[inner].std() if inner.sum() > 2000 else None
    m = R.reshape(-1, 3).mean(0); o['lux'] = float(m @ M[1]); o['rg'], o['bg'] = m[0] / max(m[1], 1e-6), m[2] / max(m[1], 1e-6)
    if before is not None: o['noise'] = float(np.abs(lab(lin(load(before)))[..., 0] - L).mean())
    return {k: None if v is None else round(float(v), 3) for k, v in o.items()}
GROUPS = {'tone': ['L1', 'L5', 'L50', 'L95', 'L99', 'dark', 'black', 'Lsd'], 'fine': ['b0', 'b1', 'b2', 'flat', 'flatLow', 'loc', 'edge'], 'coarse': ['b3', 'b4', 'b5', 'b6', 'slope'], 'colour': ['C', 'C95', 'hue', 'hues', 'Cd', 'Cm', 'Cl', 'cloc'], 'sky': ['skyHi', 'skyLo', 'skyC', 'skyDet']}
def far(o):
    r = {}
    for g, ks in GROUPS.items(): z = [min(3, max(0, RANGE[k][0] - o[k], o[k] - RANGE[k][1]) / ((RANGE[k][1] - RANGE[k][0]) / 2)) for k in ks if o.get(k) is not None]; r[g] = float(np.mean(z)) if z else None
    r['all'] = float(np.mean([v for v in r.values() if v is not None])); return r
def line(n, o): f = far(o); s = lambda v, k='%5.2f': '    -' if v is None else k % v; return f"{n:9s} far {s(f['all'])} | tone{s(f['tone'])} fine{s(f['fine'])} coarse{s(f['coarse'])} col{s(f['colour'])} sky{s(f['sky'])} | L {o['L1']:4.0f}{o['L50']:4.0f}{o['L99']:4.0f} C{o['C']:5.1f} hue{o['hue']:4.0f} bare{o['flat']:4.0f}% | lux {o['lux']:.3f} r/g {o['rg']:.2f} b/g {o['bg']:.2f} black{o['black']:4.0f}% white{o['white']:4.0f}% noise{s(o.get('noise'))}"
def run(out, tag, args, t, names=()):   # runs the game; pictures of `names` are measured as they come, so a run that is cut short still gives what it made
    for n in names or (tag,):
        for q in (f'{n}.png', f'{n}-1.png'):
            if os.path.exists(f'{out}/log/{q}'): os.remove(f'{out}/log/{q}')   # never judge the picture of an earlier run
    f = f'{out}/log/{tag}.txt'; p = subprocess.Popen(args, stdout=open(f, 'w'), stderr=subprocess.STDOUT); end = time.time() + t; left = list(names)
    def take():
        for n in left[:]:
            later = left.index(n) + 1 < len(left) and os.path.exists(f'{out}/log/{left[left.index(n) + 1]}-1.png') or p.poll() is not None
            if os.path.exists(f'{out}/log/{n}.png') and (later or time.time() - os.path.getmtime(f'{out}/log/{n}.png') > 1.5): left.remove(n); keep(out, n, '')
    while p.poll() is None and time.time() < end: time.sleep(.3); take()
    if p.poll() is None: p.kill(); p.wait(); open(f, 'a').write('\ntoo slow')
    take(); log = open(f, errors='replace').read(); [keep(out, n, log) for n in left]; return log
def keep(out, name, log):
    shot, prev = f'{out}/log/{name}.png', f'{out}/log/{name}-1.png'
    if not os.path.exists(shot): print(f'{name:9s} NO PICTURE: ' + (log.strip().splitlines() or ['?'])[-1][:200], flush=True); return
    o = measure(shot, prev if os.path.exists(prev) else None); Image.open(shot).save(f'{out}/{name}.jpg', quality=93); json.dump(o, open(f'{out}/{name}.json', 'w')); [os.remove(f) for f in (shot, prev) if os.path.exists(f)]; print(line(name, o), flush=True)
def shoot(out, names, game, data, size, frames, more, limit):   # places with a camera of their own: one run of the game for all; those that need the player: one run each
    began = time.time(); os.makedirs(out + '/log', exist_ok=True); base = [game, '--data=' + data, '--write=' + out + '/log/w', f'--size={size}', '--lines=' + size.split('x')[1], '--times'] + more; still = [n for n in names if len(PLACES[n][1]) == 1 and PLACES[n][1][0][:5] in ('--cam', '--by=')]
    if still:
        f = f'{out}/log/places.txt'; open(f, 'w').write(''.join(f'{out}/log/{n}.png {frames} {PLACES[n][0]} {PLACES[n][1][0][2:]}\n' for n in still)); run(out, 'still', base + ['--start=play', '--places=' + f], limit - (time.time() - began), still)
    for n in names:
        if n in still: continue
        hour, opt, _ = PLACES[n]; args = base + [f'--hour={hour}', f'--frames={frames}', f'--shot={out}/log/{n}.png', '--every=1', f'--from={frames - 2}']
        for a in opt:
            if '=@' in a: k, v = a.split('=@'); open(f'{out}/log/{n}.in', 'w').write(SCRIPTS[v]); a = f'{k}={out}/log/{n}.in'
            args.append(a)
        log = run(out, n, args + ([] if any(a.startswith('--start=') for a in opt) else ['--start=play']), max(5, limit - (time.time() - began))); p = f'{out}/log/{n}-{frames - 2:05d}.png'
        if os.path.exists(p): os.replace(p, f'{out}/log/{n}-1.png')
        keep(out, n, log)
def sheet(out):
    names = [n for n in PLACES if os.path.exists(f'{out}/{n}.jpg')]; cols = 3; w, h = 640, 360; rows = (len(names) + cols - 1) // cols; im = Image.new('RGB', (cols * w, rows * (h + 34)), (18, 18, 18)); d = ImageDraw.Draw(im); alls = []
    for i, n in enumerate(names):
        o = json.load(open(f'{out}/{n}.json')); f = far(o); alls.append(f['all']); x, y = i % cols * w, i // cols * (h + 34); im.paste(Image.open(f'{out}/{n}.jpg').resize((w - 4, h), Image.LANCZOS), (x, y)); d.text((x + 4, y + h + 3), f"{n}: {PLACES[n][2]}, {PLACES[n][0]} h.  far {f['all']:.2f}  tone {f['tone']:.2f} fine {f['fine']:.2f} colour {f['colour']:.2f}", fill=(230, 230, 230)); d.text((x + 4, y + h + 17), f"L {o['L1']:.0f} {o['L50']:.0f} {o['L99']:.0f}  C {o['C']:.0f} hue {o['hue']:.0f}  bare {o['flat']:.0f}%  lux {o['lux']:.3f} rgb {o['rg']:.2f} 1 {o['bg']:.2f}  black {o['black']:.0f}% white {o['white']:.0f}%  noise {o.get('noise') or 0:.2f}", fill=(170, 170, 170)); print(line(n, o))
    im.save(out + '/sheet.jpg', quality=88); print(f'mean far {np.mean(alls):.3f} over {len(alls)} pictures' if alls else 'nothing')
if __name__ == '__main__':
    o = {a[2:].split('=', 1)[0]: (a.split('=', 1) + ['1'])[1] for a in sys.argv[1:] if a.startswith('--')}; rest = [a for a in sys.argv[1:] if not a.startswith('--')]
    if 'measure' in o: [print(line(os.path.basename(p)[:9], measure(p))) for p in rest]; sys.exit()
    out = os.path.abspath(rest[0]); os.makedirs(out, exist_ok=True); mine = ('game', 'data', 'only', 'size', 'frames', 'sheet', 'limit'); more = [f'--{k}={v}' for k, v in o.items() if k not in mine]
    if 'game' in o:
        shoot(out, o['only'].split(',') if 'only' in o else list(PLACES), o['game'], o['data'], o.get('size', '960x540'), int(o.get('frames', 32)), more, float(o.get('limit', 3000)))
    if 'sheet' in o: sheet(out)
