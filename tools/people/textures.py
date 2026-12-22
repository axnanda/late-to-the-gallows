"""Step 2. Edits the Rocketbox textures (removes army and police markings, recolours cloth and gear),
packs every texture island of one person into a single atlas, and writes
  <out>/<look>_c.png   colour
  <out>/<look>_n.png   normal x, normal y, roughness (metal parts are the ones under 0.4 roughness)
  <out>/<look>.pack    new uvs and per-vertex masks for step 3
Usage: python -I textures.py <avatars dir> <raw dir> <out dir> [look ...]"""
import sys, json, struct, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
AV, RAW, OUT = sys.argv[1:4]; ONLY = sys.argv[4:]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-8, None) ** (1 / 2.4) - .055)
S = lambda *c: lin(np.array(c, np.float32) / 255)          # colour given as sRGB bytes
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)

def load_raw(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n
    T = dict(Float32Array=np.float32, Uint16Array=np.uint16, Uint8Array=np.uint8)
    return h, {k: np.frombuffer(b, T[t], c, o + s).copy() for k, (t, s, c) in h['arrays'].items()}
def tex(d, name):
    m = Image.open(os.path.join(d, name + '.tga')); return np.asarray(m.convert('RGB'), np.float32) / 255

def poly(shape, pts, feather=0):
    k = shape[1] / 2048; m = np.zeros(shape[:2], np.float32); cv2.fillPoly(m, [np.round(np.array(pts, np.float32) * k).astype(np.int32)], 1.)
    return blur(m, feather * k) if feather else m
rect = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

def fill(img, mask):
    """Replace the masked area with a smooth membrane from its edge (removes a badge, keeps the shape of the cloth)."""
    m = cv2.dilate((mask > .5).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    ys, xs = np.where(m); y0, y1, x0, x1 = max(ys.min() - 4, 0), ys.max() + 5, max(xs.min() - 4, 0), xs.max() + 5
    a = img[y0:y1, x0:x1].copy(); mm = m[y0:y1, x0:x1]; a[mm] = a[~mm].mean(0)
    for s in (24, 12, 6, 3, 1.5, 1):
        for _ in range(60):
            b = blur(a, s); a[mm] = b[mm]
    img[y0:y1, x0:x1] = a

def cavity(n):
    """Fold shading from the normal map, so cloth keeps its creases once the camouflage print is gone."""
    x, y = n[..., 0] * 2 - 1, n[..., 1] * 2 - 1; out = 0
    for s, w in ((1.2, .5), (4, 1.), (10, 1.6)):
        d = cv2.Sobel(blur(x, s), cv2.CV_32F, 1, 0, scale=.125) - cv2.Sobel(blur(y, s), cv2.CV_32F, 0, 1, scale=.125); out = out - d * w * s
    return np.clip(1 + out * 1.1, .45, 1.35)

def cloth(c, n, mask, col, keep=.28, big=26, noise=.05, cav=1.):
    """Dye: throw the print away, keep a hint of it, the seams and the folds."""
    L = lum(c) + .004; d = L / blur(L, big * c.shape[1] / 2048)
    cv = 1 + (cavity(n) - 1) * cav; rng = np.random.default_rng(7); g = rng.normal(0, 1, L.shape).astype(np.float32); g = blur(g, .7) + blur(rng.normal(0, 1, L.shape).astype(np.float32), 30) * 14
    out = col[None, None] * (np.clip(d, .15, 3) ** keep * cv * (1 + noise * g))[..., None]
    c[:] = c + (out - c) * mask[..., None]

def text(c, at, s, size, ang, col, font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'):
    k = c.shape[1] / 2048; f = ImageFont.truetype(font, int(size * k)) if os.path.exists(font) else ImageFont.load_default(int(size * k))
    m = Image.new('L', (c.shape[1], c.shape[0])); d = Image.new('L', (int(600 * k), int(200 * k))); ImageDraw.Draw(d).text((d.width // 2, d.height // 2), s, 255, font=f, anchor='mm')
    d = d.rotate(ang, expand=True); m.paste(d, (int(at[0] * k) - d.width // 2, int(at[1] * k) - d.height // 2)); a = blur(np.asarray(m, np.float32) / 255, .8)[..., None]
    c[:] = c + (np.array(col, np.float32) - c) * a * .85

HELMET_NAME = [(1238, 1165), (1352, 1112), (1376, 1162), (1256, 1214)]
BLACK, CHAR, RANGER, BOOT, GLOVE = S(40, 40, 39), S(66, 67, 66), S(84, 87, 70), S(48, 42, 37), S(52, 53, 52)

def hue_skin(c):
    s = srgb(c); r, g, b = s[..., 0], s[..., 1], s[..., 2]; return ((r > .3) & (r > g * 1.12) & (g > b * 1.05) & (r - b > .13)).astype(np.float32)

def army(t, shirt, trousers, helmet, pouch, sleeves):
    """The two soldiers: digital camouflage to solid contractor colours."""
    b, bn, bs = t['body']; one = np.ones(b.shape[:2], np.float32)
    for p in sleeves: fill(bn, poly(b.shape, p)); fill(b, poly(b.shape, p)); fill(bs, poly(b.shape, p))
    skin = np.zeros_like(one)
    if t['rolled']:
        for r in (rect(0, 1318, 545, 1760), rect(1480, 1318, 2048, 1760)): skin = np.maximum(skin, poly(b.shape, r))
        skin = blur(cv2.morphologyEx(skin * hue_skin(b), cv2.MORPH_CLOSE, np.ones((25, 25))), 1.5)
    vest = np.maximum.reduce([poly(b.shape, r, 1) for r in t['vest']]); boots = np.maximum.reduce([poly(b.shape, r) for r in t['boots']])
    tan = blur(((srgb(b)[..., 0] - srgb(b)[..., 2] > .07)).astype(np.float32), 9) > .5; tan = cv2.morphologyEx(tan.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (141, 141))); boots = blur(boots * tan, 2)
    glove = np.maximum.reduce([poly(b.shape, r) for r in t['gloves']]); knee = np.maximum.reduce([poly(b.shape, r, 2) for r in t['knees']])
    legs = np.maximum.reduce([poly(b.shape, r, 1) for r in t['legs']])
    src = b.copy(); rest = np.clip(1 - skin, 0, 1)
    cloth(b, bn, rest, shirt); layer = src.copy(); cloth(layer, bn, one, trousers); b += (layer - b) * (legs * rest)[..., None]
    for m, col, keep, big in ((vest, BLACK, .4, 40), (boots, BOOT, .8, 60), (glove, GLOVE, .75, 40), (knee, BLACK, .8, 60)):
        layer = src.copy(); cloth(layer, bn, one, col, keep, big, .03, .8); b += (layer - b) * (m * rest)[..., None]
    h, hn, hs = t['helmet']; m = poly(h.shape, HELMET_NAME); [fill(x, m) for x in (h, hn, hs)]
    shell = poly(h.shape, [(0, 545), (700, 500), (780, 560), (1030, 960), (1290, 560), (1400, 470), (2048, 700), (2048, 1320), (0, 1320)], 2) * (lum(blur(h, 6)) > .03); cap = poly(h.shape, rect(0, 1320, 560, 2048), 2) * (lum(blur(h, 3)) > .05)
    src = h.copy(); cloth(h, hn, blur(np.maximum(shell, cap).astype(np.float32), 1.5), helmet, .3, 30)
    e, en, es = t['equipment']; bright = blur((lum(blur(e, 5)) > .045).astype(np.float32), 3); cloth(e, en, bright, pouch, .32, 26)
    return skin

def make(look, src, S0, prefix):
    """Load one avatar's textures: {part: [linear colour, normal, specular]}"""
    d = os.path.join(AV, src); t = {}
    for p in S0:
        c = [f for f in os.listdir(d) if f.startswith(prefix + '_' + p + '_color')][0][:-4]
        t[p] = [lin(tex(d, c)).astype(np.float32), tex(d, f'{prefix}_{p}_normal'), tex(d, f'{prefix}_{p}_specular')]
    return t

def edit(look):
    drop = {}  # triangles thrown away, by texture area
    if look == 'you':
        t = make(look, 'Delivery_Male_01', ('body', 'head'), 'm112'); b, bn, bs = t['body']; s = srgb(b)
        red = blur(((s[..., 0] > s[..., 1] * 1.6) & (s[..., 0] - s[..., 2] > .1)).astype(np.float32), 1)
        shirt = np.zeros(b.shape[:2], np.float32)
        for r in (rect(660, 0, 1400, 1625), rect(0, 830, 625, 1735), rect(1420, 830, 2048, 1735)): shirt = np.maximum(shirt, poly(b.shape, r, 1))
        # the loud red check becomes an old brown and olive wool shirt: red threads to rust brown, pale lines to oatmeal, black kept
        L = lum(b); r = b[..., 0]; rust, dark, pale = S(96, 62, 44), S(33, 32, 28), S(150, 135, 108)
        k = np.clip((r - .06) / .42, 0, 1)[..., None]; w = np.clip((np.minimum(b[..., 1], b[..., 2]) - .06) / .28, 0, 1)[..., None]
        wool = (dark + (rust - dark) * k) * (1 - w) + pale * w; wool *= (.82 + .3 * (cavity(bn) - .9))[..., None]
        b += (wool - b) * shirt[..., None]
        jeans = np.maximum(poly(b.shape, rect(0, 0, 620, 835), 1), poly(b.shape, rect(1428, 0, 2048, 860), 1)); L = lum(b)
        work = S(92, 80, 62) * (np.clip(L / blur(L, 60), .3, 2.2) ** .75 * cavity(bn) ** .6 * (.75 + 1.1 * np.clip(blur(L, 60), .02, .4)))[..., None]   # brown duck canvas trousers
        b += (work - b) * jeans[..., None]
        tee = poly(b.shape, rect(860, 1740, 1190, 1950)); b *= (1 - .75 * tee)[..., None]
        boots = np.clip(poly(b.shape, rect(480, 1440, 1570, 2048)) - tee - poly(b.shape, rect(0, 1720, 500, 2048)) - poly(b.shape, rect(1545, 1720, 2048, 2048)), 0, 1); b += (b * 1.9 * np.array([1.25, 1, .8]) + S(26, 21, 17) - b) * (boots * (1 - shirt))[..., None]
        skin = {'body': hue_skin(b) * np.maximum(poly(b.shape, rect(0, 1715, 505, 2048)), poly(b.shape, rect(1540, 1715, 2048, 2048))), 'head': None}
        h, hn, hs = t['head']; cap = np.clip(1 - blur((hue_skin(h) > 0).astype(np.float32), 3) * 2, 0, 1) * poly(h.shape, [(0, 0), (2048, 0), (2048, 780), (1560, 770), (1330, 520), (1020, 365), (700, 520), (480, 770), (0, 780)], 6)
        h *= (1 + cap[..., None] * (np.array([.95, 1.25, 1.0]) * 1.15 - 1))
    elif look in ('guard', 'guard2'):
        g2 = look == 'guard2'; t = make(look, 'Military_Male_03' if g2 else 'Military_Male_04', ('body', 'head', 'helmet', 'equipment') + (('pistol',) if g2 else ()), 'sm004' if g2 else 'sm005')
        t['rolled'] = g2; t['vest'] = [[(560, 230), (820, 230), (1220, 230), (1460, 230), (1460, 700), (1480, 1140), (1470, 1470), (560, 1470), (560, 1140), (600, 700)]]
        t['legs'] = [rect(0, 0, 640, 880), rect(1450, 0, 2048, 880), rect(690, 0, 1400, 225), rect(690, 1470, 1360, 1790)]
        t['boots'] = [rect(0, 0, 700, 130), rect(1450, 0, 2048, 130), rect(400, 1420, 860, 2048), rect(1180, 1420, 1640, 2048), rect(90, 840, 520, 1010), rect(1550, 830, 2000, 1010)]
        t['gloves'] = [rect(0, 1705 if g2 else 1755, 520, 2048), rect(1540, 1705 if g2 else 1755, 2048, 2048)]; t['knees'] = [rect(345, 425, 545, 635), rect(1540, 425, 1725, 635)] if g2 else [rect(345, 460, 505, 620)]
        sl = [[(322, 1068), (346, 1022), (438, 1066), (408, 1200), (288, 1196)], [(1604, 1078), (1712, 1016), (1732, 1058), (1772, 1186), (1662, 1206)], rect(962, 825, 1082, 860), rect(1138, 1916, 1202, 1974)] if g2 else \
             [[(312, 1092), (412, 1112), (384, 1282), (278, 1256)], [(1640, 1120), (1742, 1088), (1766, 1258), (1662, 1284)], rect(960, 730, 1078, 768), rect(1138, 1893, 1202, 1952), rect(1300, 1255, 1400, 1425)]
        fit = (CHAR, S(60, 60, 58), S(58, 60, 57), S(52, 53, 50), sl) if g2 else (RANGER, S(80, 80, 68), S(74, 77, 63), S(56, 58, 48), sl)
        skin = {'body': army(t, *fit), 'head': None}
        for x in t['equipment']: pass
        t = {k: v for k, v in t.items() if isinstance(v, list) and k in ('body', 'head', 'helmet', 'equipment', 'pistol')}
    elif look == 'guard3':
        t = make(look, 'Police_Male_02', ('body', 'head', 'helmet', 'equipment', 'pistol', 'opacity'), 'm158'); b, bn, bs = t['body']
        for r in (rect(898, 538, 1146, 632), [(818, 876), (978, 898), (974, 946), (814, 928)]): m = poly(b.shape, r); fill(b, m); fill(bs, m); fill(bn, m)
        text(b, (1022, 586), 'WARDEN', 44, 180, S(118, 118, 112)); text(b, (896, 912), 'WARDEN', 27, -7, S(118, 118, 112))
        skin = {'body': cv2.morphologyEx(hue_skin(b), cv2.MORPH_OPEN, np.ones((7, 7))) * np.maximum(poly(b.shape, rect(0, 1690, 510, 2048)), poly(b.shape, rect(1540, 1690, 2048, 2048))), 'head': None}
        k = (1 - skin['body'])[..., None]; b += (b * 1.7 * np.array([1.0, 1.02, .98]) + .006 - b) * k       # near-black photographs crush at dusk: lift to worn charcoal
        for p in ('equipment', 'helmet'): t[p][0] = t[p][0] * 1.5 + .005
        h = t['head'][0]; balaclava = 1 - np.maximum(hue_skin(h), poly(h.shape, rect(560, 0, 1500, 260))); h += (h * 1.4 + .004 - h) * blur(balaclava, 2)[..., None]
    elif look == 'officer':
        t = make(look, 'Police_Male_04', ('body', 'head', 'equipment', 'pistol'), 'm173'); b, bn, bs = t['body']
        tags = [rect(258, 938, 342, 978), rect(1716, 932, 1804, 966), [(790, 1048), (930, 1026), (936, 1064), (800, 1082)], rect(694, 1078, 766, 1164), rect(1276, 1078, 1346, 1158), rect(1140, 1150, 1236, 1240)]
        for r in tags: m = poly(b.shape, r); fill(b, m); fill(bs, m); fill(bn, m)
        skin = {'body': cv2.morphologyEx(hue_skin(b), cv2.MORPH_OPEN, np.ones((9, 9))) * np.maximum(poly(b.shape, rect(0, 1255, 625, 2048)), poly(b.shape, rect(1440, 1255, 2048, 2048))), 'head': None}
        k = blur(1 - skin['body'], 1)[..., None]; shirt = np.maximum.reduce([poly(b.shape, r, 1) for r in (rect(640, 140, 1420, 1500), rect(0, 840, 620, 1262), rect(1430, 840, 2048, 1262))])[..., None]
        b += ((b * 2.3 + .007) * (1 + shirt * (np.array([.95, 1.0, 1.04]) - 1)) * (1 + .35 * shirt) - b) * k; text(b, (862, 1055), 'WARDEN', 21, 8, S(140, 140, 134))
        h = t['head'][0]; s = srgb(h); ber = poly(h.shape, [(850, 1470), (1130, 1470), (1400, 1290), (2048, 1290), (2048, 2048), (850, 2048)]) * (blur((s[..., 0] > s[..., 1] * 1.8).astype(np.float32), 3)); L = lum(h) + .003
        h += (S(52, 55, 52) * (np.clip(L / blur(L, 40), .3, 2) ** .8)[..., None] - h) * np.clip(ber * 1.5, 0, 1)[..., None]
        e = t['equipment'][0]; e *= 1.6; drop['equipment'] = [rect(1440, 1440, 2048, 1925)]
    return t, skin, drop

SRC = dict(you='Delivery_Male_01', guard='Military_Male_04', guard2='Military_Male_03', guard3='Police_Male_02', officer='Police_Male_04')
SIZE = dict(you=(3072, 2048))
DENS = dict(body=1., head=1., helmet=.62, equipment=.66, pistol=.45, opacity=.8)

def rough(part, spec, colour, skin):
    s = spec.mean(-1); base = dict(body=.9, head=.86, helmet=.8, equipment=.84, pistol=.62, opacity=.12)[part]
    r = base - np.clip(s - .07, 0, .12) * 2.2; r = np.where(s > .38, .36 - .16 * np.clip((s - .38) / .5, 0, 1), np.maximum(r, .47))
    if skin is not None: r = r + (np.clip(.66 - s * 1.3, .46, .66) - r) * skin
    return r

for look in SRC:
    if ONLY and look not in ONLY: continue
    t, skins, drop = edit(look); h, a = load_raw(os.path.join(RAW, SRC[look] + '.raw')); parts = [m.split('_', 1)[1] for m in h['materials']]
    uv = a['uv'].reshape(-1, 3, 2).astype(np.float64); uv[..., 1] = 1 - uv[..., 1]; mat = a['mat'].reshape(-1, 3)[:, 0]; T = len(uv); W, H = SIZE.get(look, (2048, 2048))
    keep = np.ones(T, bool); isl = np.full(T, -1); boxes = []
    for mi, p in enumerate(parts):
        c, n, s = t[p]; hh, ww = c.shape[:2]; ids = np.where(mat == mi)[0]
        if not len(ids): continue
        px = uv[ids] * [ww, hh]; base = np.floor(uv[ids].mean(1)); px -= base[:, None] * [ww, hh]; uv[ids] -= base[:, None]   # tiles back to 0..1
        for r in drop.get(p, []): q = px.mean(1) * 2048 / ww; keep[ids[(q[:, 0] > r[0][0]) & (q[:, 0] < r[2][0]) & (q[:, 1] > r[0][1]) & (q[:, 1] < r[2][1])]] = False
        cov = np.zeros((hh, ww), np.uint8)
        for k, tri in zip(ids, px):
            if keep[k]: cv2.fillPoly(cov, [np.round(tri).astype(np.int32)], 1); cv2.polylines(cov, [np.round(tri).astype(np.int32)], True, 1)
        g = max(2, ww // 512); cov = cv2.dilate(cov, np.ones((2 * g + 1,) * 2, np.uint8)); nl, lab, st, _ = cv2.connectedComponentsWithStats(cov, connectivity=8); off = len(boxes)
        for i in range(1, nl): x, y, w, hgt, _ = st[i]; boxes.append(dict(p=p, x=x, y=y, w=w, h=hgt, m=lab[y:y + hgt, x:x + w] == i, d=DENS[p] * (.74 if p == 'head' and look != 'you' else 1) * 2048 / max(ww, hh) * (max(ww, hh) / 2048)))
        for k, tri in zip(ids, px):
            if keep[k]: q = np.clip(np.round(tri.mean(0)).astype(int), 0, [ww - 1, hh - 1]); isl[k] = off + lab[q[1], q[0]] - 1
    if 'head' in parts:   # the mouth cavity and teeth are never seen: small
        for b in boxes:
            if b['p'] == 'head' and look != 'guard3' and b['x'] + b['w'] < 760 and b['y'] > 1100: b['d'] *= .35 if b['x'] < 380 else .6
    order = sorted(range(len(boxes)), key=lambda i: -boxes[i]['w'] * boxes[i]['h'] * boxes[i]['d'] ** 2); G = 8
    def pack(sc):
        occ = np.zeros((H // G, W // G), np.uint8); at = {}
        for i in order:
            b = boxes[i]; k = sc * b['d']; w, hg = int(np.ceil(b['w'] * k / G)) + 1, int(np.ceil(b['h'] * k / G)) + 1
            if w > W // G or hg > H // G: return None
            m = np.zeros((hg, w), np.uint8); ys, xs = np.where(b['m'][::2, ::2]); m[(ys * 2 * k / G).astype(int), (xs * 2 * k / G).astype(int)] = 1; m = cv2.dilate(m, np.ones((2, 2), np.uint8))
            if k > .5: m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
            r = cv2.filter2D(occ.astype(np.float32), -1, m.astype(np.float32), anchor=(0, 0), borderType=cv2.BORDER_CONSTANT)[:H // G - hg + 1, :W // G - w + 1]; free = np.argwhere(r < .5)
            if not len(free): return None
            y, x = free[np.argmin(np.maximum(free[:, 0] + hg, 0) * 3 + free[:, 1])] if W > H else free[np.argmin(np.maximum(free[:, 0] + hg, free[:, 1] + w) * 1000 + free.sum(1))]; occ[y:y + hg, x:x + w] |= m; at[i] = (x * G, y * G)
        return at
    lo, hi, best = .2, 1.3, None
    for _ in range(9):
        mid = (lo + hi) / 2; r = pack(mid)
        if r: lo, best, bs = mid, r, mid
        else: hi = mid
    C = np.zeros((H, W, 3), np.float32); N = np.zeros((H, W, 3), np.float32); have = np.zeros((H, W), bool); K = np.zeros((H, W), np.float32)
    N[:] = (.5, .5, .85); wrap = {}
    for p, (c, n, s) in t.items():
        sk = skins.get(p); sk = np.zeros(c.shape[:2], np.float32) if sk is None else sk
        if p == 'head': sk = np.ones_like(sk) * blur(hue_skin(c), 2)
        wrap[p] = np.dstack([c, n[..., :2], rough(p, s, c, sk)[..., None], sk[..., None]]).astype(np.float32)
    for i, (x, y) in best.items():
        b = boxes[i]; k = bs * b['d']; w, hg = int(np.ceil(b['w'] * k)) + 1, int(np.ceil(b['h'] * k)) + 1; M = np.float32([[k, 0, 0], [0, k, 0]])
        im = wrap[b['p']][b['y']:b['y'] + b['h'], b['x']:b['x'] + b['w']]
        im = blur(im, .45 / k) if k < .8 else im
        out = np.dstack([cv2.warpAffine(im[..., j:j + 3] if j < 6 else im[..., 6:7], M, (w, hg), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for j in (0, 3, 6)])
        mk = cv2.dilate(cv2.warpAffine(b['m'].astype(np.uint8), M, (w, hg), flags=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8)) > 0; ye, xe = min(y + hg, H), min(x + w, W); mk = mk[:ye - y, :xe - x]; out = out[:ye - y, :xe - x]
        C[y:ye, x:xe][mk] = out[mk][:, :3]; N[y:ye, x:xe][mk] = out[mk][:, 3:6]; K[y:ye, x:xe][mk] = out[mk][:, 6]; have[y:ye, x:xe] |= mk
    # bleed the island edges outward so mip levels stay clean
    miss = ~have; idx = cv2.distanceTransformWithLabels(miss.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; yy, xx = np.where(have); lut = np.zeros((idx.max() + 1, 2), int); lut[idx[yy, xx]] = np.c_[yy, xx]; src = lut[idx]
    C = C[src[..., 0], src[..., 1]]; N = N[src[..., 0], src[..., 1]]
    Image.fromarray((np.clip(srgb(np.clip(C, 0, 1)), 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{look}_c.png'); Image.fromarray((np.clip(N, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{look}_n.png')
    # new uvs and masks
    nuv = np.zeros((T, 3, 2), np.float32); mask = np.zeros((T, 3, 4), np.uint8)   # skin, eye, part, spare
    eye = {'you': rect(400, 1700, 730, 2048), 'guard3': rect(850, 0, 1190, 250)}.get(look, rect(400, 1700, 730, 2048))
    for k in range(T):
        if not keep[k]: continue
        b = boxes[isl[k]]; ww, hh = wrap[b['p']].shape[1::-1]; sc = bs * b['d']; x, y = best[isl[k]]; px = uv[k] * [ww, hh]; nuv[k] = ((px - [b['x'], b['y']]) * sc + [x, y]) / [W, H]
        q = np.clip(((px * .9 + px.mean(0) * .1)).astype(int), 0, [ww - 1, hh - 1]); mask[k, :, 0] = np.clip(wrap[b['p']][q[:, 1], q[:, 0], 6] * 255, 0, 255)
        if b['p'] == 'head': cx = px.mean(0) * 2048 / ww; e = eye[0][0] < cx[0] < eye[2][0] and eye[0][1] < cx[1] < eye[2][1]; mask[k, :, 1] = 255 if e else 0; mask[k, :, 0] = 0 if e else mask[k, :, 0]
        mask[k, :, 2] = ['body', 'head', 'helmet', 'equipment', 'pistol', 'opacity'].index(b['p'])
    head = json.dumps(dict(tris=T)).encode(); head += b' ' * (-len(head) % 4); open(f'{OUT}/{look}.pack', 'wb').write(struct.pack('<I', len(head)) + head + nuv.tobytes() + mask.tobytes() + keep.astype(np.uint8).tobytes())
    print(look, 'islands', len(boxes), 'scale %.2f' % bs, 'fill %.2f' % have.mean(), 'dropped', int((~keep).sum()))
