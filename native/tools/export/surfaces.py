"""Surfaces of what people built, put together from CC0 scans of polyhaven.com (development tool, not part of the build; what comes out lies in assets/surface):   python3 tools/export/surfaces.py RAW OUT [name ...]
RAW: folder with <scan>.<c n r o d>.jpg (colour, normal y up, roughness, occlusion, height; 2k). OUT: assets/surface/<name>_c.webp  colour (sRGB), _n.webp  normal x y and height, _s.webp  occlusion, roughness, metal (half size)
Boards: eight real boards side by side, each cut out between its gaps, all at one scale, grain along v, both ways seamless. tools/cook_farm.py gives every board of a wall a column and a place of its own (BOARDS there has the borders of the columns)."""
import sys
import numpy as np
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2]); T = 2048; GREY = np.array([.25, .65, .10], np.float32)
lin = lambda c: np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32); srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
def read(n, k, grey=False):
    p = next((RAW / f'{n}.{k}.{e}' for e in ('jpg', 'png') if (RAW / f'{n}.{k}.{e}').exists()), None)
    if p is None: return None
    im = Image.open(p); return np.asarray(im).astype(np.float32) / 65535 if im.mode.startswith('I') else np.asarray(im.convert('L' if grey else 'RGB'), np.float32) / 255
def scan(n, turn=False):
    """dict c (linear) n (x, y slopes) r o h; turn: a quarter to the left, so that boards lying down stand up"""
    c = lin(read(n, 'c')); nn = read(n, 'n')[..., :2] * 2 - 1; one = np.ones(c.shape[:2], np.float32); r, o, h = (read(n, k, True) for k in 'rod'); s = dict(c=c, n=nn, r=one * .85 if r is None else r, o=one if o is None else o, h=one * .5 if h is None else h)
    if turn: s = {k: np.rot90(v).copy() for k, v in s.items()}; s['n'] = np.dstack([-s['n'][..., 1], s['n'][..., 0]])
    return s
def size(a, w, h):
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.LANCZOS if w < a.shape[1] else Image.BICUBIC))
    return np.dstack([size(a[..., k], w, h) for k in range(a.shape[2])])
def write(name, c, n, h, o, r, m=None):
    OUT.mkdir(parents=True, exist_ok=True); q = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); w = c.shape[1]; m = np.zeros_like(r) if m is None else m; p = lambda k: OUT / f'{name}_{k}.webp'
    q(srgb(np.clip(c, 0, 1))).save(p('c'), quality=90, method=4); q(np.dstack([n * .5 + .5, h])).save(p('n'), quality=90, method=4); s = np.dstack([o, r, m]); s = size(s, w // 2, w // 2) if w > 1024 else s; q(s).save(p('s'), quality=88, method=4)
    print(name, [round(p(k).stat().st_size / 1e6, 2) for k in 'cns'], 'mean', np.round(c.reshape(-1, 3).mean(0), 3), 'rough %.2f' % r.mean(), flush=True)
def plain(name, n, tone, sat, turn=False, px=T, soft=0., contrast=1., rough=(.6, .4), bend=1., ribs=False):
    """one scan, its colour brought to a measured mean (linear); soft: share of the big light and dark that goes; rough: added, times the scan's"""
    s = scan(n, turn); c = s['c']; l = c @ GREY; c = c / l.mean()
    if ribs: s['n'] = s['n'] - s['n'].mean(0); s['o'] = np.ones_like(s['o']); c = c / (c.mean(0) / c.mean())          # the waves of the sheet are made of points in the game
    if soft: low = nd.gaussian_filter(c @ GREY, T / 12, mode='wrap'); c = c / (1 + soft * (low[..., None] - 1))
    g = (c @ GREY)[..., None]; hue = c.reshape(-1, 3).mean(0); hue = hue / (hue @ GREY); c = g + (c - g * hue) * sat; c = np.maximum(c, .02) ** contrast; c = c / c.reshape(-1, 3).mean(0) * np.array(tone); h = s['h']; h = h - nd.gaussian_filter(h, T / 24, mode='wrap'); h = np.clip(h / max(4 * h.std(), 1e-4) * .5 + .5, 0, 1); r = np.clip(rough[0] + rough[1] * s['r'], .25, .97)
    if px != T: c, n2, h, o, r = (size(x, px, px) for x in (c, s['n'], h, s['o'], r))
    else: n2, o = s['n'], s['o']
    write(name, c, np.clip(n2 * bend, -1, 1), h, o, r)
def cloth(name, n, tone=None, sat=1., px=512, soft=1.):
    """a weave: its own pattern stays, only the big light and dark go"""
    s = scan(n); c = s['c']; l = c @ GREY; low = nd.gaussian_filter(l, len(l) / 5, mode='wrap'); c = c / (1 + soft * (low[..., None] / low.mean() - 1)); g = (c @ GREY)[..., None]; c = g + (c - g) * sat; c = c if tone is None else c / c.reshape(-1, 3).mean(0) * np.array(tone); h = np.clip((s['h'] - s['h'].mean()) / max(4 * s['h'].std(), 1e-4) * .5 + .5, 0, 1)
    c, n2, h, o, r = (size(x, px, px) for x in (c, s['n'], h, s['o'], s['r'])); write(name, c, np.clip(n2, -1, 1), h, o, np.clip(r, .6, .97))
def paper():
    """wallpaper of a farmhouse, our own drawing: narrow stripes and small sprigs, sixty years in the sun, the joints of the rolls lifting. A tile is 1.06 m, two rolls wide"""
    N = 1024; r = np.random.default_rng(31); y, x = np.mgrid[0:N, 0:N] / N; wave = lambda c, k: sum(nd.zoom(np.pad(r.random((c << j, c << j)), 2, mode='wrap'), N / (c << j), order=3)[int(2 * N / (c << j)):][:N, int(2 * N / (c << j)):][:, :N] * .5 ** j for j in range(k)) / sum(.5 ** j for j in range(k)); q = wave(4, 5); q = (q - q.mean()) / q.std(); fine = r.normal(size=(N, N)); fine = nd.gaussian_filter(fine, .8, mode='wrap'); fine /= fine.std()
    base = np.array([.50, .455, .36]); c = np.ones((N, N, 3)) * base; st = (x * 12) % 1; line = np.clip(1.6 - np.abs(st - .5) * 40, 0, 1) + .6 * np.clip(1.2 - np.abs(np.abs(st - .5) - .09) * 60, 0, 1); ink = np.zeros((N, N)); red = np.zeros((N, N))
    for i in range(12):                                                 # between two stripes a sprig: stalk, leaves, three small flowers
        for j in range(8):
            cx, cy = (i + 1.0) / 12, (j + (.5 if i % 2 else 0)) / 8; dx = (x - cx + .5) % 1 - .5; dy = (y - cy + .5) % 1 - .5; near = (np.abs(dx) < .04) & (np.abs(dy) < .05)
            u, v = dx[near] * 25, dy[near] * 25; bend = .18 * np.sin(v * 3 + i); a = np.clip(1.5 - np.abs(u - bend) * 16, 0, 1) * (np.abs(v) < .62)
            for s_, t in ((1, -.25), (-1, .05), (1, .32)): a = np.maximum(a, np.clip(1.6 - np.hypot((u - bend - s_ * .20) * 1.0 + (v - t) * s_ * .5, (v - t) * 2.2) * 10, 0, 1))
            f = np.zeros_like(a)
            for fx, fy in ((.02, -.68), (.24, -.48), (-.20, -.44)): f = np.maximum(f, np.clip(1.7 - np.hypot(u - fx, v - fy) * 14, 0, 1))
            ink[near] = np.maximum(ink[near], a * (1 - f)); red[near] = np.maximum(red[near], f)
    fade = np.clip(.62 + .18 * q + .05 * fine, .25, 1)[..., None]; c = c * (1 - line[..., None] * fade * .5) + np.array([.30, .20, .13]) * line[..., None] * fade * .5; c = c * (1 - ink[..., None] * fade * .95) + np.array([.115, .15, .085]) * ink[..., None] * fade * .95; c = c * (1 - red[..., None] * fade * .95) + np.array([.34, .10, .075]) * red[..., None] * fade * .95
    c *= (1 + .05 * q + .035 * fine)[..., None]
    seam = np.abs((x * 2 + .5) % 1 - .5) / 2; torn = np.clip((wave(16, 3) - .56) * 14, 0, 1) * np.clip(1.5 - seam * 70, 0, 1); c = c * (1 - torn[..., None]) + np.array([.42, .37, .30]) * torn[..., None]; c *= (1 - .35 * np.clip(1 - seam * 900, 0, 1))[..., None]
    h = .5 + .10 * nd.gaussian_filter(fine, 2, mode='wrap') + .05 * q + .25 * np.clip(1 - seam * 120, 0, 1) * (.5 + .5 * np.sin(y * 37)) - .25 * torn; g = lambda a, ax: (np.roll(a, -1, ax) - np.roll(a, 1, ax)); n = np.dstack([-g(h, 1) * 2.2, g(h, 0) * 2.2]); write('paper', c, np.clip(n, -1, 1), np.clip(h, 0, 1), np.ones((N, N)), np.clip(.80 + .05 * q - .06 * red, .6, .95))
def rustskin():
    """what grows on tin and under paint: rgb the rust itself, alpha how early it comes (1 = first), both from scans"""
    c = scan('rust_coarse_01')['c']; c = c / nd.gaussian_filter(c @ GREY, T / 10, mode='wrap')[..., None]; g = (c @ GREY)[..., None]; c = np.maximum(c, .02) ** 1.25; c = c / c.reshape(-1, 3).mean(0) * np.array([.150, .070, .036]); m = scan('rusty_metal_02')['c']; a = np.clip(1 - m[..., 2] / np.maximum(m[..., 0], .02), 0, 1); rank = np.sort(a.ravel()[::16]); a = np.searchsorted(rank, a.ravel()).reshape(a.shape) / len(rank)
    q = np.dstack([size(srgb(np.clip(c, 0, 1)), 1024, 1024), size(a, 1024, 1024)]); im = Image.fromarray((np.clip(q, 0, 1) * 255 + .5).astype('u1'), 'RGBA'); im.save(OUT / 'rustskin.webp', quality=90, method=4); print('rustskin', round((OUT / 'rustskin.webp').stat().st_size / 1e6, 2))
def boards(name, strips, tone, sat, spread=.25):
    """strips: (scan, metres of its tile, lying down, x0, x1, times it repeats along the board, flip); tone: mean colour, linear"""
    have = {}; w = [((x1 - x0) / T * m) for s, m, d, x0, x1, k, f in strips]; full = sum(w); C = np.zeros((T, T, 3), np.float32); N = np.zeros((T, T, 2), np.float32); R, O, H = (np.zeros((T, T), np.float32) for _ in range(3)); at = 0.; border = [0]; tone = np.array(tone)
    for (s, m, d, x0, x1, k, f), wi in zip(strips, w):
        if s not in have: have[s] = scan(s, d)
        S = have[s]; a, b = int(round(at / full * T)), int(round((at + wi) / full * T)); at += wi; border.append(b); idx = np.arange(x0 + 7, x1 - 7) % T; W = b - a; hh = T // k; q = {}
        for key, v in S.items():
            v = v[:, idx]; v = v[::-1, ::-1] if f else v; v = size(v, W, hh); q[key] = np.concatenate([v] * k) if k > 1 else v
        if f: q['n'] = -q['n']
        c = q['c']; l = c @ GREY; low = nd.gaussian_filter(l, (T / 9, W / 3.), mode=('wrap', 'nearest')); c = c / low[..., None]          # light and dark over a hand's width and more goes: the game lays its own weather on; what a finger covers stays
        grey = c @ GREY; hue = c.reshape(-1, 3).mean(0); hue = hue / hue.mean(); c = grey[..., None] + (c - grey[..., None] * hue) * sat + grey[..., None] * (hue - 1) * .35; mean = c.mean(); lift = float(np.clip(low.mean() / .12, .3, 3) ** spread); c = np.maximum(c / mean, .02) ** 1.3; C[:, a:b] = c / c.mean() * tone * lift
        N[:, a:b] = q['n'] - nd.gaussian_filter(q['n'], (60, 30, 0), mode=('wrap', 'nearest', 'nearest')); R[:, a:b] = np.clip(q['r'], 0, 1); O[:, a:b] = q['o']; h = q['h'] - nd.gaussian_filter(q['h'], (60, 30), mode=('wrap', 'nearest')); H[:, a:b] = np.clip(h / max(4 * h.std(), 1e-4) * .5 + .5, 0, 1)
    print(name, 'borders', border, 'metres', round(full, 3)); write(name, C, N, H, O, np.clip(R * .5 + .47, .6, .97))
def all_():
    g, d, b7, b9, dw, wp, op = 'wood_planks_grey', 'wood_planks_dirt', 'brown_planks_07', 'brown_planks_09', 'dark_wooden_planks', 'weathered_planks', 'old_planks_02'; wb = 'weathered_brown_planks'; hp = 'hinoki_planks'
    return {
     'boards': lambda: boards('boards', [(g, 1.5, 0, 408, 818, 1, 0), (b7, 1., 1, 551, 996, 2, 0), (g, 1.5, 0, 818, 1228, 1, 1), (wb, 1.8, 1, 394, 552, 1, 0), (b9, 1., 1, 690, 1005, 2, 0), (g, 1.5, 0, 1638, 2046, 1, 0), (b9, 1., 1, 1005, 1310, 2, 1), (wb, 1.8, 1, 1338, 1495, 1, 0), (b7, 1., 1, 996, 1419, 2, 1)], (.178, .165, .147), .5),
     'boardsin': lambda: boards('boardsin', [(dw, 2., 1, 115, 330, 1, 0), (wp, 2., 0, 343, 573, 1, 0), (dw, 2., 1, 1022, 1256, 1, 0), (op, 2., 0, 334, 642, 1, 0), (d, 2., 0, 594, 832, 1, 0), (dw, 2., 1, 330, 550, 1, 0), (dw, 2., 1, 780, 1022, 1, 1), (wp, 2., 0, 1032, 1262, 1, 0), (dw, 2., 1, 1256, 1485, 1, 0)], (.150, .112, .076), .8, spread=.35),
     'pine': lambda: boards('pine', [(hp, 1.92, 1, a, a + 157, 1, i % 2) for i, a in enumerate(range(0, 2040, 157))], (.36, .245, .150), .75, spread=0.),
     'oldwood': lambda: plain('oldwood', 'rough_wood', (.180, .163, .143), .6, px=1024, soft=.6, contrast=1.15, rough=(.62, .33)),
     'plywood': lambda: plain('plywood', 'plywood', (.40, .27, .155), .8, turn=True, px=1024, soft=.7, rough=(.5, .42)),
     'galv': lambda: plain('galv', 'corrugated_iron', (.41, .41, .40), .25, px=1024, soft=.9, contrast=1.7, rough=(.30, .38), ribs=True),
     'rust': lambda: plain('rust', 'rust_coarse_01', (.150, .072, .040), .8, soft=.85, contrast=1.2, rough=(.72, .25)),
     'granite': lambda: plain('granite', 'rock_boulder_dry', (.245, .235, .215), .45, soft=.45, contrast=1.1, rough=(.70, .27)),
     'concrete': lambda: plain('concrete', 'concrete_wall_007', (.30, .29, .265), .6, soft=.4, contrast=1.15, rough=(.62, .35)),
     'steelpaint': lambda: plain('steelpaint', 'green_metal_rust', (.72, .72, .72), .10, px=1024, soft=.7, contrast=.8, rough=(.34, .45)),
     'plaster': lambda: plain('plaster', 'plastered_wall', (.62, .60, .56), .5, px=1024, soft=.6, rough=(.66, .3)),
     'shingle': lambda: plain('shingle', 'clean_asphalt', (.105, .102, .097), .6, px=1024, soft=.3, contrast=1.6, rough=(.75, .22)),
     'brick': lambda: plain('brick', 'red_brick_03', (.150, .082, .062), .85, px=1024, soft=.5, rough=(.70, .27)),
     'plaid': lambda: cloth('plaid', 'fabric_pattern_07'), 'gingham': lambda: cloth('gingham', 'gingham_check', sat=.8), 'linen': lambda: cloth('linen', 'rough_linen', (.60, .60, .60), 0.), 'paper': paper,
     'rustskin': rustskin}
# ---- the halls underneath: scans as they are (only the big light and dark goes, and what is wet gets darker and smoother). tools/cook_farm.py, SKINS: a part with the tag 'skin:<name>' wears one. name: scan, points, soft, how wet
HALLS = {'quarry': ('quarry_wall', 2048, .5, 0), 'quarrywet': ('dark_rock', 2048, .5, .55), 'rawrock': ('rock_face_03', 2048, .5, 0), 'concraw': ('concrete_layers_02', 1024, .4, 0), 'concfloor': ('hangar_concrete_floor', 1024, .4, 0), 'concwet': ('concrete_floor_worn_001', 1024, .3, .5), 'concgreen': ('painted_concrete', 1024, .4, 0), 'concbroken': ('rebar_reinforced_concrete', 1024, .3, 0),
 'tilefloor': ('interior_tiles', 1024, .4, 0), 'tilered': ('dirty_tiles', 1024, .4, 0), 'tilewhite': ('white_bricks', 1024, .4, 0), 'rustplate': ('metal_plate_02', 1024, .5, 0), 'steelblue': ('rusty_metal_sheet', 1024, .5, 0), 'pipeskin': ('rusty_metal_04', 1024, .5, 0), 'tread': ('metal_plate', 1024, .4, 0), 'dirt': ('dirt', 1024, .5, 0), 'mud': ('brown_mud_03', 1024, .5, .4), 'rubble': ('concrete_debris', 1024, .4, 0), 'frost': ('snow_floor', 1024, .5, 0)}
def fetch(n):
    import json, urllib.request; get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-tool'}), timeout=90).read(); d = json.loads(get(f'https://api.polyhaven.com/files/{n}')); RAW.mkdir(parents=True, exist_ok=True)
    for k, q in (('c', 'Diffuse'), ('n', 'nor_gl'), ('r', 'Rough'), ('o', 'AO'), ('d', 'Displacement')):
        if q in d: (RAW / f'{n}.{k}.jpg').write_bytes(get(d[q]['2k']['jpg']['url']))
def asis(name):
    n, px, soft, wet = HALLS[name]; fetch(n); s = scan(n); c = s['c']; low = nd.gaussian_filter(c @ GREY, len(c) / 8, mode='wrap'); c = c / (1 + soft * (low[..., None] / low.mean() - 1)); h = s['h'] - nd.gaussian_filter(s['h'], len(c) / 20, mode='wrap'); h = np.clip(h / max(4 * h.std(), 1e-4) * .5 + .5, 0, 1); r = s['r']
    if wet: k = np.clip(1.25 - h, 0, 1) * wet; c = c * (1 - .5 * k[..., None]); r = r * (1 - k) + .12 * k      # water stands in the low places
    c, n2, h, o, r = (size(x, px, px) for x in (c, s['n'], h, s['o'], r)); write(name, c, np.clip(n2, -1, 1), h, o, np.clip(r, .05, 1)); [f.unlink() for f in RAW.glob(n + '.*.jpg')]
if __name__ == '__main__':
    A = all_(); L = list(HALLS) if sys.argv[3:] == ['halls'] else sys.argv[3:]
    for n in L or A: A[n]() if n in A else asis(n) if not (OUT / f'{n}_s.webp').exists() else None
