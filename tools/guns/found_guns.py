# Which free model became which gun of ours, and what was changed on it. python found_guns.py m4 [pump ...]     (makers and licences: assets/CREDITS-guns.md)
import sys; from found import *
from solid import *
def pick(S, c, *ids): return S.take(np.isin(c, [i for q in ids for i in (q if hasattr(q, '__iter__') else [q])]))
def uvbox(t, x0, y0, x1, y1, bright=None, w=1024):
    'a box in the picture (in 1/1024), or only what is brighter than its surroundings in it'
    m = np.zeros((t.n, t.n), np.float32); s = t.n / w; k = np.s_[int(y0 * s):int(y1 * s), int(x0 * s):int(x1 * s)]
    if bright is None: m[k] = 1
    else: g = t.col[k].max(2); m[k] = (g > np.median(g) + bright)
    return m
def can(at, size=1.0, long=1.0, n=1024):
    'the free silencer: at = its back end'
    C = load('jed_suppressor/suppressor_tex.glb', size=n); C.turn(np.diag([size, size, size * long]), at); t = TEX[int(C.M[0])]; t.metal[:] = .85; return C
def walnut():
    'the wood of the old service rifle (Poly Haven, CC0): a clean strip of it'
    d = SRC + 'ph_bolt_action_rifle_7_62/textures/bolt_action_rifle_7_62_'; f = lambda n: np.array(Image.open(d + n + '_2k.jpg').convert('RGB'), np.float32) / 255; a = f('arm'); return Tex(2048, f('diff'), a[..., 1], a[..., 2], None, f('nor_gl')[..., :2] * 2 - 1)
STRIP = (30, 664, 1570, 800)
def gun_ar(id, texn=2048):
    'the short black rifle behind m4, hush and dmr: same measures as our old one (bore .047, rail .081, trigger -.055)'
    g = Gun(id); S = load('hk416_r4m/hk416_r4m.glb', size=texn); c = S.comps(1e-3); S.turn(rot('y', -90) * .01); S.shift(y=-.136, z=-.116); t = TEX[int(S.M[0])]
    where(int(S.M[0]), S)
    for b in ((592, 95, 662, 205, .10), (72, 322, 130, 368, .10), (452, 368, 505, 432, .06), (84, 548, 172, 578, .06)): heal(t, uvbox(t, *b), 1, 1.)   # maker's marks and his little bullet signs come off
    g.S, g.c, g.t = S, c, t; return g
def anodise(t, k=.17, r=.02): curve(t, 1, k, 1.0, (.97, 1, 1.03), .6); t.rough = np.clip(t.rough + r, .3, .95)
def corner(t, S, c):
    'the handle ends in a corner rubbed white where the other rifle covered it: on guns where it shows it is plain dark again'
    m = cv2.dilate(bycomp(t, S, c, [61]), np.ones((7, 7), np.uint8)) * (t.col.max(2) > .28); m = cv2.GaussianBlur(cv2.dilate(m.astype(np.float32), np.ones((3, 3), np.uint8)), (0, 0), 1)[..., None]; t.col = (t.col * (1 - m) + .15 * m).astype(np.float32); t.metal = t.metal * (1 - m[..., 0]); t.rough = t.rough * (1 - m[..., 0]) + .58 * m[..., 0]
def glasstube():
    'the free scope; the badge on its side knob goes, the plain knob beside it lends its face'
    Z = load('scope_nightforce/scope.glb'); t = TEX[int(Z.M[0])]; k = t.n / 1024; r = int(26.5 * k); y, x = np.mgrid[-r:r + 1, -r:r + 1]; m = x * x + y * y <= r * r; a = (int(563.1 * k) + y[m], int(591.3 * k) + x[m]); b = (int(569.4 * k) + y[m], int(679.2 * k) + x[m])
    for n in ('col', 'nrm', 'rough', 'metal', 'ao'): q = np.array(getattr(t, n)); q[a] = q[b]; setattr(t, n, q)
    return Z

def m4():
    g = gun_ar('m4'); S, c, t = g.S, g.c, g.t
    stock = list(range(83, 107)); S.P[np.isin(c, stock)] += [0, 0, -.061]; S.P[c == 81] += 0
    mag = pick(S, c, 26, 27); trig = pick(S, c, 55); car = pick(S, c, 34, 47); chg = pick(S, c, 76, 72, 73); saf = pick(S, c, 62, 63, 70, 71)
    off = [0, 3, 4, 5, 6, 7, 26, 27, 55, 34, 47, 76, 72, 73, 62, 63, 70, 71, 58, 59, 60, 67, 68, 69, 74]
    body = S.take(~np.isin(c, off)); C = can((0, .047, -.505), 1.12, 1.03)
    anodise(t)
    g.part('body', add(body, C, sling((-.0235, .020, -.330), (-.012, -.020, .205), .115)))
    g.part('mag', mag, (0, -.03, -.129)).part('trigger', trig, (0, .004, -.055)).part('carrier', car, (0, .047, -.118)).part('charge', chg, (0, .066, .012)).part('safety', saf, (0, .0115, -.0214))
    g.keep(old('m4', None, 'body|x_dot', comp=lambda lo, hi, l: hi[1] > .083 and lo[1] > .066 and lo[2] > -.185 and hi[2] < -.078 and hi[2] - lo[2] < .075), by=(0, .0048, 0), dark=.35)
    al = g.whole(); ti = int(S.M[0]); stamp(ti, al, words(['KEARSARGE ARMS', 'KA-15   5.56 MM']), (-.0215, -.002, -.125), (0, 0, 1), (0, 1, 0), .050, cut=.7, dark=-1.2)
    for i in (ti, int(C.M[0])): sky(i, al, 40)
    g.sockets(grip=(0, -.012, .012), fore=(0, .0145, -.3778), muzzle=(0, .047, -.704), sight=(0, .1183, -.088), eject=(.0172, .047, -.118), mag=(0, -.038, -.129), butt=(0, .017, .235), rail=(0, .081, -.098), barrel=(0, 0.047, -0.604), stock=(0, .047, .12), side=(.0205, .046, -.40), under=(0, .0145, -.390), charge=(0, .066, .02)); write(g)

def bolt():
    g = Gun('bolt'); S = load('ph_bolt_action_rifle_7_62/bolt_action_rifle_7_62.gltf', drop='scope|wrap'); S.turn(rot('y', 90)); S.shift(y=-.016, z=-.340); ti = int(S.M[0]); t = TEX[ti]
    k = .396 / .532; z = S.P[..., 2]; S.P[..., 2] = np.where(z < -.404, -.404 + (z + .404) * k, z)                       # sawn down to a woods carbine
    wood = np.clip((t.col[..., 0] / np.maximum(t.col[..., 2], .02) - 1.35) / .5, 0, 1) * (t.metal < .5); curve(t, wood, .30, 1.12, (.94, .82, .68), .80); curve(t, 1 - wood, .42, 1.05, (.96, 1, 1.02), .7); t.rough = np.clip(np.where(wood > .5, t.rough * .85 + .06, t.rough), .2, .95)
    where(ti, S); m = region(t, lambda x, y, z, n: (((x < -.007) & (y > .022) & (y < .046)) | (y > .0455)) & (z > -.262) & (z < -.040)); e = np.abs(t.nrm).max(2) * m; rub = cv2.dilate((e > .10).astype(np.uint8), np.ones((9, 9), np.uint8)); n_, lab, st, _ = cv2.connectedComponentsWithStats(rub); small = np.isin(lab, [i for i in range(1, n_) if st[i][2] < 220 and st[i][3] < 220 and min(st[i][2], st[i][3]) > 16]); heal(t, small, 1); [heal(t, uvbox(t, *q), 0) for q in ((242, 730, 280, 759), (357, 763, 384, 782), (553, 750, 582, 776), (846, 360, 903, 387))]; flat = cv2.GaussianBlur(uvbox(t, 815, 682, 924, 762) + uvbox(t, 62, 780, 143, 830), (0, 0), 6); t.nrm = t.nrm * (1 - flat[..., None]); ink = uvbox(t, 812, 690, 916, 760) * (lin(t.col).mean(2) < .75 * cv2.GaussianBlur(lin(t.col).mean(2), (0, 0), 25)); heal(t, ink, 2)     # foreign letters and stars come off
    r = S.take(S.named('bullet')); r.shift(0, .0925, .0095); b = S.take(S.named('bolt_a$|bolt_b$')); q = S.take(S.named('trigger')); body = S.take(~S.named('bullet|bolt_a$|bolt_b$|trigger'))
    lea = paintid('leather', (.036, .017, .0075), .52, 0, .5, .15); g.part('body', add(body, sling((0, -.012, -.372), (0, -.098, .205), .125, .028, lea, thick=.0030))).part('bolt', b, (0, .037, -.1)).part('trigger', q, (0, -.008, -.051)).part('round', r, (0, .022, -.13))
    al = add(*[p for n, p in g.parts.items() if n != 'round']); stamp(ti, al, words(['WENTWORTH & HALE  7.62x54', 'PORTSMOUTH N.H. 1943'], 'serif'), (0, .0490, -.215), (0, 0, 1), (1, 0, 0), .062, cut=.8, dark=.55); sky(ti, al, 40)
    g.sockets(under=(0, 0.012, -0.47), side=(0.004, 0.033, -0.49), grip=(0, .006, .012), fore=(0, -.008, -.345), muzzle=(0, .035, -.800), sight=(0, .0555, -.309), front=(0, .0555, -.770), eject=(.016, .040, -.13), load=(0, .046, -.133), mag=(0, .046, -.133), butt=(0, -.068, .295), rail=(0, .0500, -.135), barrel=(0, 0.035, -0.692), stock=(0, -.03, .16)); write(g)
def oiled(t, m, slope=0., tone=(.115, .052, .022), seed=0.):
    'oiled walnut along the gun: the grain of two veneers (Poly Haven, CC0), finer than on the board, our own tone; slope = how the grain falls towards the butt'
    pic = lambda n: lin(np.array(Image.open(SRC + 'ph_walnut/' + n + '.jpg').convert('RGB'), np.float32) / 255).mean(2); A, B = pic('european_walnut_veneer_04'), pic('natural_walnut_veneer'); P, N = t.pos, t.nor; z = P[..., 2] + seed; y = P[..., 1] - slope * P[..., 2]; x = P[..., 0]; around = np.where(np.abs(N[..., 0]) > .6, y, x * .9 + .031); wob = .0022 * np.sin(z * 23) + .0012 * np.sin(z * 61 + around * 40)
    s = lambda im, k, v: cv2.remap(im, ((z * k * 2048) % 2048).astype(np.float32), ((v * k * 2048) % 2048).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); a = s(A, 3.2, around + wob); b = s(B, 2.2, around * .8 + wob * 2 + .13); a = a / a[m > .5].mean(); b = cv2.GaussianBlur(b, (0, 0), .8); b = b / b[m > .5].mean(); g = np.clip(a ** 2.6 * b ** .62, .25, 1.9); k = noise(t.n, ((1.5, 1.), (4, .6), (60, .4)), 21)
    col = np.array(tone, np.float32) * g[..., None] * (1 + .16 * k[..., None]); col[..., 0] *= 1 + .10 * (g - 1); t.col = srgb(np.clip(lin(t.col) * (1 - m[..., None]) + col * m[..., None], 0, 1)).astype(np.float32); t.rough = (t.rough * (1 - m) + np.clip(.40 + .10 * (1 - g) + .05 * k, .24, .7) * m).astype(np.float32); t.metal = (t.metal * (1 - m)).astype(np.float32); return g
def pump():
    'the farm gun that is worked by hand: barrel, tube and trigger of the free one, a turned receiver with a real window, a stock with a comb, a wrist and a cut chequer, all one oiled walnut'
    g = Gun('pump'); S = load('jed_m870/m870_tex.glb', drop='World|BoltCarrier'); S.shift(y=.066, z=-.072); S.turn(rot('x', -.763), (0, .003, 0)); ti = int(S.M[0]); t = TEX[ti]
    p = S.take(S.named('Pump')); b = S.take(S.named('Body')); cb = b.comps(1e-4); body = b.take(np.isin(cb, [7, 8, 10, 14, 15, 17, 18, 20])); q = S.take(S.named('Trigger')); steel = paintid('steel', (.42, .41, .39), .28, 1, .5, .3); dark = paintid('park', (.03, .03, .031), .42, 1, .6, .4); brass = paintid('plain', (.62, .42, .17), .30, 1, .3, .2); rub = paintid('rubber', (.030, .013, .009), .80, 0, .45, .4)
    car = add(lathe([(0, 0), (.0100, 0), (.0108, .0008), (.0108, .0745), (.0100, .0755), (0, .0755)], (0, .0365, -.181), 'z', 32, steel), box((.0030, .0052, .034), (.0098, .0372, -.166), dark), lathe([(0, 0), (.0026, 0), (.0026, .0016), (0, .0016)], (.0102, .0318, -.122), 'x', 14, dark))
    def fr(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; top = np.interp(z, [-.240, -.046, -.030, -.016, .002], [.0555, .0555, .0535, .0480, .0400]); bot = np.interp(z, [-.240, -.206, -.198, -.030, .002], [.0060, .0060, .0025, .0025, .0050]); c = (top + bot) / 2; h = (top - bot) / 2; q = np.stack([np.abs(x) - (.0150 - .0118), np.abs(y - c + .0) - (h - .0118)], -1); r = np.where(y > c, .0118, .0040); q = np.stack([np.abs(x) - (.0150 - r), np.abs(y - c) - (h - r)], -1)
        d = np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r; d = smax(d, np.maximum(-.2365 - z, z - .0010), .0016)
        w = np.maximum(np.maximum(np.abs(z + .1560) - .0385, np.abs(y - .0385) - .0092), .0018 - x) ; d = smax(d, -w, .0010)                                     # the window
        w = np.maximum(np.maximum(np.abs(z + .1680) - .0400, np.abs(x) - .0092), y - .0150); d = smax(d, -w, .0012)                                              # the loading port
        w = np.maximum(np.hypot(x, y - .0365) - .0112, np.abs(z + .160) - .060); d = np.maximum(d, -w)                                                            # room for the bolt
        for y0, a, e in ((.0230, -.226, -.050),): w = np.hypot(np.abs(x) - .0154, np.hypot(y - y0, np.maximum(np.abs(z - (a + e) / 2) - (e - a) / 2, 0))) - .0010; d = smax(d, -w, .0005)   # a drawn line
        return d
    R, tr = solid(fr, (-.018, -.002, -.240), (.018, .060, .004), .0016, 9000, 1024, 'receiver', .00006)
    zs = np.array([-.012, .000, .012, .028, .045, .062, .080, .100, .125, .160, .200, .245, .292]); tp = np.array([.0375, .0370, .0325, .0225, .0150, .0128, .0140, .0145, .0128, .0092, .0045, -.0010, -.0070]); bt = np.array([.0060, .0045, -.0040, -.0205, -.0345, -.0455, -.0535, -.0562, -.0590, -.0680, -.0815, -.0980, -.1160]); wd = np.array([.0128, .0146, .0152, .0148, .0146, .0150, .0158, .0168, .0182, .0196, .0204, .0208, .0204])
    from scipy.interpolate import PchipInterpolator as Pc; Zf = np.linspace(-.02, .30, 640); Tf, Bf, Wf = [Pc(zs, v, extrapolate=True)(Zf) for v in (tp, bt, wd)]
    def fs(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; T, B, W = [np.interp(z, Zf, v) for v in (Tf, Bf, Wf)]; c = B + (T - B) * .54; h = np.where(y > c, T - c, c - B); u = np.abs(x) / W; v = np.abs(y - c) / h; n = 2.35; r = (u ** n + v ** n + 1e-9) ** (1 / n); d = (r - 1) * np.minimum(W, h) * np.clip(r, .6, 1.2)
        d = smax(d, np.maximum(-.0040 - z, z - .2915), .0008); return d
    K, tk = solid(fs, (-.026, -.122, -.012), (.026, .044, .296), .0021, 7000, 2048, 'stock', .00010)
    def fpad(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; zz = np.full(z.shape, .2915); T, B, W = [np.interp(zz, Zf, v) for v in (Tf, Bf, Wf)]; c = B + (T - B) * .54; h = np.where(y > c, T - c, c - B); u = np.abs(x) / W; v = np.abs(y - c) / h; n = 2.35; r = (u ** n + v ** n + 1e-9) ** (1 / n); d = (r - 1) * np.minimum(W, h) * np.clip(r, .6, 1.2) - .0002; return smax(d, np.maximum(.2935 - z, z - .3125), .0026)
    Pd, tq = solid(fpad, (-.026, -.122, .288), (.026, .006, .320), .0017, 3000, 512, 'pad', .00010)
    # paint
    where(ti, add(body, p, q)); on = (t.tri >= 0).astype(np.float32); wood = ((t.col[..., 0] / np.maximum(t.col[..., 2], .02) > 1.45) & (t.tri >= 0)).astype(np.float32); wood = cv2.GaussianBlur(cv2.morphologyEx(wood, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)), (0, 0), 1.); oiled(t, wood, 0, seed=.4); st = on * (1 - wood); k = noise(t.n, ((3, .4), (30, 1.), (90, 1.)), 5); paint(t, st, (.040, .043, .050), .33, 1., .30); t.rough = np.clip(t.rough + st * k * .05, .1, 1); worn(t, add(body, p, q), st, .55)
    r = where(tr, R); m = (r.tri >= 0).astype(np.float32); k = noise(r.n, ((1.5, .6), (5, .5), (40, 1.), (120, 1.)), 15); paint(r, m, (.036, .0375, .041), .36, 1., 0); r.rough = np.clip(r.rough + k * .06, .12, 1).astype(np.float32); r.col = np.clip(r.col * (1 + .09 * k[..., None]), 0, 1).astype(np.float32); worn(r, R, m, .40, (.22, .215, .20), .34)
    brush = np.random.default_rng(3).normal(0, 1, (r.n, 1)).astype(np.float32); hand_ = np.exp(-((r.pos[..., 2] + .120) / .055) ** 2 - ((r.pos[..., 1] - .012) / .020) ** 2) * m; r.col = np.clip(r.col + hand_[..., None] * np.array([.030, .024, .016], np.float32) * (1 + .5 * k[..., None]), 0, 1).astype(np.float32)      # brown where hands have carried it
    s = where(tk, K); m = (s.tri >= 0).astype(np.float32); gr = oiled(s, m, -.16); P, N = s.pos, s.nor; X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; c = np.interp(Z, Zf, Bf + (Tf - Bf) * .47); half = np.interp(Z, Zf, (Tf - Bf) * .33)
    inside = np.minimum(np.minimum(half - np.abs(Y - c), (Z - .0160 - .10 * np.abs(Y - c))), (.0780 + .30 * (Y - c) - Z)) * (np.abs(N[..., 0]) > .45); chk = np.clip(inside / .0004, 0, 1) * m; rim = np.clip(1 - np.abs(inside - .0009) / .0005, 0, 1) * (inside > 0) * m
    u1 = (Z * .87 + Y * .5) / .0017; u2 = (Z * .87 - Y * .5) / .0017; tri_ = lambda v: np.abs((v % 1) - .5) * 2; dia = np.minimum(tri_(u1), tri_(u2)); bumps(s, (chk * (1 - rim) * np.clip(dia, 0, .8) * .00042 - rim * .0003 + .00005 * (gr - 1)).astype(np.float32)); s.col = (s.col * (1 - .42 * (chk * (1 - np.clip(dia * 1.6, 0, 1)))[..., None]) * (1 - .4 * rim[..., None])).astype(np.float32); s.rough = np.clip(s.rough + chk * .14, 0, 1).astype(np.float32); k = noise(s.n, ((2, 1.), (7, .6), (50, .5)), 25)
    rub_ = np.exp(-((Z - .135) / .035) ** 2) * np.clip(N[..., 1], 0, 1) * m; s.rough = np.clip(s.rough - .10 * rub_, .15, 1).astype(np.float32); rng = np.random.default_rng(12)
    for i in range(26):                                                              # knocks and long scratches of thirty seasons, thin and few
        z0, y0, L_, a = rng.uniform(.05, .285), rng.uniform(-.10, .02), rng.choice([.003, .006, .014, .03]), rng.normal(0, .5); sd = rng.choice([-1, 1]); u = (Z - z0) * math.cos(a) + (Y - y0) * math.sin(a); v = -(Z - z0) * math.sin(a) + (Y - y0) * math.cos(a) + .0004 * np.sin(u * 700); w = np.clip(1 - np.abs(v) / .00028, 0, 1) * np.clip((L_ / 2 - np.abs(u)) / .001, 0, 1) * (N[..., 0] * sd > .4) * m; s.col = (s.col * (1 - .45 * w[..., None]) + np.array([.42, .30, .20], np.float32) * .45 * w[..., None]).astype(np.float32); s.rough = np.clip(s.rough + .2 * w, 0, 1).astype(np.float32)
    o = where(tq, Pd); m = (o.tri >= 0).astype(np.float32); k = noise(o.n, ((2, 1.), (30, 1.)), 6); paint(o, m, (.052, .020, .013), .82, 0, 0); gv = sum(np.exp(-((o.pos[..., 2] - z_) / .0007) ** 2) for z_ in (.2990, .3030, .3070)) * (np.abs(o.nor[..., 2]) < .6); bumps(o, (-.0007 * gv).astype(np.float32)); o.col = np.clip(o.col * (1 + .1 * k[..., None]) * (1 - .55 * gv[..., None]), 0, 1).astype(np.float32)
    H = [lathe([(0, -.0024), (.0012, -.0021), (.0021, -.0012), (.0024, 0), (.0021, .0012), (.0012, .0021), (0, .0024)], (0, .0598, -.6985), 'z', 16, brass, 60)]
    for z, y in ((-.034, .0110), (-.110, .0110)): H += [lathe([(0, 0), (.0030, 0), (.0034, .0004), (.0034, .0012), (0, .0012)], (s_ * .0146, y, z), 'x', 18, steel, 40) for s_ in (1,)] + [lathe([(0, 0), (.0030, 0), (.0034, -.0004), (.0034, -.0012), (0, -.0012)], (-.0146, y, z), 'x', 18, steel, 40)]
    H += [tube([(0, -.1010, .2450), (0, -.1110, .2380), (0, -.1240, .2400), (0, -.1290, .2470), (0, -.1240, .2550), (0, -.1110, .2560), (0, -.1010, .2500)], .0016, 8, dark), box((.0145, .0016, .0620), (0, .0200, -.1700), steel, .0006)]
    g.part('body', add(body, R, K, Pd, *H, sling((0, .020, -.700), (0, -.1285, .2470), .135, .032))).part('pump', p, (0, .0145, -.385)).part('trigger', q, (0, .002, -.07)).part('carrier', car, (0, .0365, -.152))
    al = g.whole(); stamp(tr, al, words(['PEMIGEWASSET ARMS CO', 'MODEL 37 - 12 GA - 2 3/4 IN'], 'serif'), (-.0150, .0350, -.150), (0, 0, 1), (0, 1, 0), .070, cut=.7, dark=.4)
    for i in (ti, tr, tk, tq): sky(i, al, 40)
    g.sockets(under=(0, 0.002, -0.547), grip=(0, -.004, .012), fore=(0, -0.005, -0.35), muzzle=(0, .0425, -.706), sight=(0, .0635, -.04), front=(0, .0600, -.698), eject=(.017, .037, -.145), load=(0, .0, -.146), mag=(0, .0, -.146), butt=(0, -.058, .312), rail=(0, .056, -.12), barrel=(0, 0.0425, -0.625), stock=(0, -.02, .15), side=(-0.004, 0.028, -0.547)); write(g)
def pistol():
    g = Gun('pistol'); S = load('ph_service_pistol/service_pistol.gltf', only='pistol_a|slide_a|hammer_a|trigger_a|magazine_loaded'); m = S.named('magazine'); S.P[m] += [.0945, -.0015, 0]; S.turn(rot('y', 90), (0, -.0285, 0)); ti = int(S.M[0]); t = TEX[ti]
    wood = np.clip((t.col[..., 0] / np.maximum(t.col[..., 2], .02) - 1.35) / .5, 0, 1) * (t.metal < .5); curve(t, wood, .42, 1.1, (1, .86, .72), .85); curve(t, 1 - wood, .34, 1.0, (.97, 1, 1.03), .6); C = can((0, .0335, -.1700), .76, 1.16)
    g.part('body', add(S.take(S.named('pistol_a|hammer_a') & ~S.named('slide|trigger|magazine')), C)).part('slide', S.take(S.named('slide_a')), (0, .0335, 0)).part('mag', S.take(m), (0, -.03, .01)).part('trigger', S.take(S.named('trigger_a')), (0, .010, -.053))
    al = g.whole(); stamp(ti, al, words('MERRIMACK ARMS  9 mm'), (-.0165, .0372, -.055), (0, 0, 1), (0, 1, 0), .046, cut=.7, dark=.4)
    for i in (ti, int(C.M[0])): sky(i, al, 40, .07)
    g.sockets(side=(0, 0.0335, -0.13), fore=(-0.012, -0.038, -0.03), grip=(0, -.026, .008), muzzle=(0, .0335, -.3222), sight=(0, .0495, .012), front=(0, .0495, -.162), eject=(.013, .042, -.060), mag=(0, -.081, .014), butt=(0, -.081, .014), rail=(0, .014, -.10), barrel=(0, 0.0335, -0.272), under=(0, .012, -.10)); write(g)

def lever():
    g = Gun('lever'); S = load('lever_henry_zverev/nlocktime.glb', size=2048); c = S.comps(1e-3); S.turn(rot('y', 180) * .01); S.shift(y=-.1434, z=-.172)
    lev = pick(S, c, 26, 33); ham = pick(S, c, 36); b = pick(S, c, 25, 31, 39); q = pick(S, c, 38); body = S.take(~np.isin(c, [26, 33, 36, 25, 31, 39, 38]))
    for ti in np.unique(S.M): t = TEX[ti]; wood = np.clip((t.col[..., 0] / np.maximum(t.col[..., 2], .02) - 1.35) / .5, 0, 1) * (t.metal < .5); print(t.name, t.n, 'rough', t.rough.mean(), 'wood', wood.mean(), 'col', t.col.mean((0, 1)))
    lea = paintid('leather', (.040, .019, .009), .52, 0, .5, .15); g.part('body', add(body, sling((0, .004, -.385), (0, -.110, .213), .12, .027, lea, thick=.0030))).part('lever', lev, (0, -.006, -.114)).part('hammer', ham, (0, .018, -.038)).part('bolt', b, (0, .0400, -.13)).part('trigger', q, (0, -.002, -.058))
    al = g.whole(); r = int(body.M[body.named('rifle')][0]); stamp(r, al, words(['OSSIPEE RIFLE CO', '.45-70'], 'serif'), (-.0205, .026, -.100), (0, 0, 1), (0, 1, 0), .052, cut=.7, dark=.5)
    for ti in np.unique(S.M): sky(int(ti), al, 40)
    g.sockets(grip=(0, .006, .012), fore=(0, .001, -.305), muzzle=(0, .040, -.6700), sight=(0, .0600, -.205), front=(0, .0590, -.650), eject=(.018, .043, -.13), mag=(.0195, .010, -.152), load=(.0195, .010, -.152), butt=(0, -.062, .315), rail=(0, .053, -.12), barrel=(0, 0.04, -0.64), stock=(0, -.03, .15)); write(g)
def revolver():
    g = Gun('revolver'); S = load('python_khosro/python_khosro.glb', size=2048); S.turn(rot('x', 15.81) @ rot('y', 180 - 3.71)); S.turn(np.eye(3) * .3286); cy = S.take(S.named('Cylinder')); b = cy.box(); q = S.take(S.named('Trigger')).mid().mean(0); S.shift(-(b[0][0] + b[1][0]) / 2, .0318 - (b[0][1] + b[1][1]) / 2, -.054 - q[2])
    for ti in np.unique(S.M): t = TEX[ti]; print(t.name, t.n, 'rough', t.rough.mean(), 'metal', t.metal.mean(), 'col', t.col.mean((0, 1)))
    ti = int(S.take(S.named('Revolver')).M[0]); t = TEX[ti]; heal(t, uvbox(t, 378, 133, 418, 170), 0); heal(t, uvbox(t, 812, 584, 850, 700), 0)      # the maker's beast and name come off
    wood = np.clip((t.col[..., 0] / np.maximum(t.col[..., 2], .02) - 1.5) / .5, 0, 1); g_ = t.col.mean(2, keepdims=True); t.col = np.where(wood[..., None] > .02, t.col * (1 - wood[..., None]) + wood[..., None] * g_ * np.array([1.45, .92, .60], np.float32) * .78, t.col).astype(np.float32); curve(t, wood, 1.3, 1, (1, 1, 1), 1); t.rough = np.clip(np.where(wood > .5, t.rough, t.rough * .8 + .16), .12, 1)
    g.part('body', S.take(S.named('Revolver'))).part('cylinder', S.take(S.named('Cylinder|Bullet')), (0, .0318, -.058)).part('crane', S.take(S.named('Extractor')), (-.004, .0100, -.095)).part('hammer', S.take(S.named('Hammer')), (0, .030, -.018)).part('trigger', S.take(S.named('Trigger')), (0, .004, -.054))
    al = g.whole(); ti = int(S.take(S.named('Revolver')).M[0]); stamp(ti, al, words(['UNCANOONUC .357'], 'serif'), (-.0085, .0440, -.165), (0, 0, 1), (0, 1, 0), .050, cut=.7, dark=.45)
    for ti in np.unique(S.M): sky(int(ti), al, 40, .07)
    g.sockets(fore=(-0.012, -0.04, -0.036), grip=(0, -.020, .008), muzzle=(0, .048, -.2360), sight=(0, .0635, -.040), front=(0, .0635, -.225), eject=(-0.012, 0.0318, -0.045), mag=(-0.02, 0.0318, -0.045), load=(-0.02, 0.0318, -0.045), butt=(0, -.07, .03), rail=(0, .060, -.12), barrel=(0, 0.048, -0.205)); write(g)
def ar_parts(g, drop, extra):
    S, c = g.S, g.c; mv = dict(mag=[26, 27], trigger=[55], carrier=[34, 47], charge=[76, 72, 73], safety=[62, 63, 70, 71]); off = sum(mv.values(), []) + drop + [3, 4, 5, 6, 7, 58, 59, 60, 67, 68, 69, 74, 0]; pv = dict(mag=(0, -.03, -.129), trigger=(0, .004, -.055), carrier=(0, .047, -.118), charge=(0, .066, .012), safety=(0, .0115, -.0214))
    g.part('body', add(S.take(~np.isin(c, off)), *extra)); [g.part(k, pick(S, c, v), pv[k]) for k, v in mv.items()]
def bycomp(t, S, c, ids): return ((t.tri >= 0) & np.isin(c[np.maximum(t.tri, 0)], ids)).astype(np.float32)
def hush():
    g = gun_ar('hush'); S, c, t = g.S, g.c, g.t; anodise(t); soft = bycomp(t, S, c, [9, 10, 11, 12, 25, 28, 80, 81]); paint(t, soft, (.024, .0245, .0235), .55, .3, .62)
    S.P[np.isin(c, list(range(83, 107)))] += [0, 0, -.061]; C = can((0, .047, -.400), 1.24, .92); curve(TEX[int(C.M[0])], 1, .6, 1, (1, 1, 1), .5); ar_parts(g, [1, 2, 8], [C, sling((-.0235, .020, -.330), (-.012, -.020, .205), .115)])
    g.keep(old('hush', None, 'body|x_dot', comp=lambda lo, hi, l: hi[1] > .083 and lo[1] > .066 and lo[2] > -.17 and hi[2] < -.045 and hi[2] - lo[2] < .075), by=(0, .0048, 0), dark=.45); al = g.whole(); ti = int(S.M[0]); stamp(ti, al, words(['KEARSARGE ARMS', 'KA-15 Q  .300']), (-.0215, -.002, -.125), (0, 0, 1), (0, 1, 0), .050, cut=.7, dark=-1.)
    for i in (ti, int(C.M[0])): sky(i, al, 40)
    g.sockets(grip=(0, -.012, .012), fore=(0, .0145, -.3437), muzzle=(0, .047, -.5965), sight=(0, .1183, -.055), eject=(.0172, .047, -.118), mag=(0, -.038, -.129), butt=(0, .017, .235), rail=(0, .081, -.098), barrel=(0, 0.047, -0.495), stock=(0, .047, .12), side=(.0205, .046, -.3742), under=(0, .0145, -.3625), charge=(0, .066, .02)); write(g)
def smart():
    g = gun_ar('smart'); S, c, t = g.S, g.c, g.t; anodise(t); soft = bycomp(t, S, c, [9, 10, 11, 12, 25, 28, 61] + list(range(83, 90))); rng = np.random.default_rng(4); k = sum(cv2.GaussianBlur(rng.normal(0, 1, (t.n, t.n)).astype(np.float32), (0, 0), q) * q * w for q, w in ((3, .5), (14, 1.))); k = np.clip(k / k.std() * .5 + 1.25, 0, 1); paint(t, soft * k, (.052, .055, .031), .74, 0, .8)    # a rattle can, years ago
    S.P[np.isin(c, list(range(83, 107)))] += [0, 0, -.075]; hider = pick(S, c, 0)
    hd = paintid('anod', (.030, .031, .030), .60, .3, .8, .25); rb = paintid('rubber', (.016, .016, .016), .82, 0, .3, .15); st = paintid('steel', (.30, .29, .28), .32, 1, .5, .3)      # the smart sight: a machined case, not a box
    H = [box((.0022, .0440, .0860), (.0236, .1130, -.0990), hd, .0007), box((.0014, .0300, .0560), (.0250, .1130, -.0890), hd, .0005), lathe([(0, .0232), (.0112, .0232), (.0118, .0240), (.0118, .0300), (.0108, .0312), (.0040, .0312), (.0036, .0304), (0, .0304)], (0, .1050, -.1290), 'x', 32, hd), tube([(.0230, .0920, -.0600), (.0275, .0880, -.0560), (.0278, .0760, -.0520), (.0205, .0665, -.0480)], .0017, 10, rb)]
    H += [box((.0014, .0016, .0070), (.0300 + .0008, .1050, -.1290), st, .0003)] + [box((.0350, .0030, .0034), (0, .1475, -.1500 + i * .0095), hd, .0008) for i in range(6)] + [box((.0060, .0050, .0360), (sx * .0195, .1470, -.0620), hd, .0014) for sx in (-1, 1)]
    H += [screw((sx * .0232, y, z), .0030, sx, st) for sx in (-1, 1) for y in (.0880, .1405) for z in (-.0440, -.1540)] + [lathe([(0, -.0232), (.0042, -.0232), (.0044, -.0238), (.0040, -.0256), (.0028, -.0262), (0, -.0262)][::-1], (0, .0990, z), 'x', 20, rb) for z in (-.0800, -.0930, -.1060)]
    ar_parts(g, [], H + [hider, sling((-.0235, .020, -.330), (-.012, -.020, .195), .115, web=paintid('web', (.050, .044, .028), .92, 0, .3, .12))])
    g.keep(old('smart', None, 'body|x_.*', comp=lambda lo, hi, l: hi[1] > .085 and lo[1] > .070 and lo[2] > -.20 and hi[2] < .02), by=(0, .0048, 0), dark=.6); al = g.whole(); ti = int(S.M[0]); stamp(ti, al, words(['KEARSARGE ARMS', 'KA-15   5.56 MM']), (-.0215, -.002, -.125), (0, 0, 1), (0, 1, 0), .050, cut=.7, dark=.4); sky(ti, al, 40)
    g.sockets(grip=(0, -.012, .012), fore=(0, .0145, -.3313), muzzle=(0, .047, -.5690), sight=(0, .1223, 0), eject=(.0172, .047, -.118), mag=(0, -.038, -.129), butt=(0, .017, .222), rail=(0, .081, -.098), barrel=(0, 0.047, -0.468), stock=(0, .047, .12), side=(.0205, .046, -.3593), under=(0, .0145, -.3485), charge=(0, .066, .02)); write(g)
def dmr():
    g = gun_ar('dmr'); S, c, t = g.S, g.c, g.t; anodise(t); tan = bycomp(t, S, c, [9, 10, 11, 12, 25, 28, 61, 80, 81] + list(range(83, 90))); paint(t, tan, (.165, .122, .078), .66, 0, .9)
    z = S.P[..., 2]; m = z < -.166; S.P[..., 2] = np.where(m, -.166 + (z + .166) * 1.35, z); C = can((0, .047, -.628), 1.30, 1.10); paint(TEX[int(C.M[0])], np.ones((1024, 1024)), (.10, .080, .055), .7, .1, .8)
    Z = glasstube(); Z.turn(np.eye(3) * .01, (0, .119, -.130)); zt = TEX[int(Z.M[0])]; curve(zt, 1, .28, 1.0, (1.02, 1, .98), .25)
    ar_parts(g, [2, 8], [C, Z, sling((-.0235, .020, -.45), (-.012, -.030, .26), .125, web=paintid('web', (.075, .058, .038), .92, 0, .3, .12))])
    g.keep(old('dmr', None, 'bipodL|bipodR'), by=(0, .002, .10), dark=.8); g.keep(old('dmr', lambda m, l, n: m[:, 2] > 0, 'x_lens'), by=(0, 0, .0)); g.keep(old('dmr', lambda m, l, n: m[:, 2] < 0, 'x_lens'), by=(0, 0, -.068))
    al = g.whole(); ti = int(S.M[0]); stamp(ti, al, words(['KEARSARGE ARMS', 'KA-10 LR  .308']), (-.0215, -.002, -.125), (0, 0, 1), (0, 1, 0), .050, cut=.7, dark=.6)
    for i in (ti, int(C.M[0]), int(Z.M[0])): sky(i, al, 40)
    g.sockets(grip=(0, -.012, .012), fore=(0, .0145, -.43), muzzle=(0, .047, -.8740), sight=(0, .119, .071), eject=(.0172, .047, -.118), mag=(0, -.038, -.129), butt=(0, .017, .296), rail=(0, .081, -.098), barrel=(0, 0.047, -0.773), stock=(0, .047, .12), side=(.0205, .046, -.48), under=(0, .0145, -.47), charge=(0, .066, .02)); write(g)
def screw(at, r=.0042, out=1, mat=-2, deep=.0016):
    'a dome screw with its slot turned some way, in the side of a gun (out: +1 right, -1 left)'
    q = lathe([(0, .0006), (r * .45, .0009), (r * .52, .0004), (r * .60, .0010), (r * .85, .0007), (r, 0), (r, -deep)][::-1], (0, 0, 0), 'x', 22, mat); q.turn(np.diag([out, 1, 1])) if out < 0 else q; q.shift(*at); return made(q.P, q.N, mat) if out < 0 else q
def gl():
    'our own forty: barrel, frame and hinge are ours, handle, trigger and stock come from the free rifle'
    g = gun_ar('gl'); S, c, t = g.S, g.c, g.t; anodise(t); corner(t, S, c); S.P[np.isin(c, list(range(83, 107)))] += [0, 0, -.046]; stock = pick(S, c, 80, 81, 82, list(range(83, 107))); stock.shift(y=-.007); grip = pick(S, c, 61); trig = pick(S, c, 55)
    anod = paintid('anod', (.020, .020, .021), .44, .6, .75, .3); park = paintid('park', (.030, .030, .032), .40, 1, .7, .4); steel = paintid('steel', (.36, .35, .34), .30, 1, .5, .3); od = paintid('anod', (.050, .053, .032), .52, .35, .85, .45); A = (0, .040, 0)
    fr = [lathe([(0, -.0575), (.0262, -.0575), (.0272, -.0560), (.0272, .0100), (.0262, .0135), (.0215, .0200), (.0185, .0225), (.0185, .0290), (0, .0290)], A, 'z', 56, anod), box((.0560, .0300, .0440), (0, .0370, -.0300), anod, .0030), box((.0300, .0420, .0640), (0, .0140, -.0260), anod, .0040), box((.0200, .0150, .0220), (0, -.0010, .0060), anod, .0040), box((.0160, .0070, .0560), (0, .0660, -.0290), anod, .0016)]
    for sx in (-1, 1):
        fr += [box((.0055, .0320, .0300), (sx * .0245, .0130, -.0720), anod, .0024), lathe([(0, 0), (.0052, 0), (.0060, .0006), (.0060, .0030), (.0052, .0036), (0, .0036)] if sx > 0 else [(0, -.0036), (.0052, -.0036), (.0060, -.0030), (.0060, -.0006), (.0052, 0), (0, 0)], (sx * .0272, .0070, -.0700), 'x', 24, steel), screw((sx * .0281, .0470, -.0150), .0040, sx, steel), screw((sx * .0281, .0290, -.0440), .0040, sx, steel), screw((sx * .0151, .0060, -.0080), .0032, sx, park), box((.0010, .0100, .0200), (sx * .0282, .0380, -.0290), park, .0004)]
    fr += [strap([(0, -.0060, -.0900), (0, -.0190, -.0905), (0, -.0330, -.0870), (0, -.0400, -.0760), (0, -.0420, -.0580), (0, -.0405, -.0400), (0, -.0330, -.0250), (0, -.0200, -.0170), (0, -.0060, -.0140)], .0110, .0030, anod), lathe([(.0205, .0225), (.0225, .0225), (.0225, .0275), (.0205, .0275)], A, 'z', 40, park)]
    rings = sum([[(.0240, z), (.0247, z + .0008), (.0247, z + .0042), (.0240, z + .0050)] for z in (-.1500, -.1405, -.1310)], [])
    tubeA = lathe([(.0203, -.0600), (.0203, -.3420), (.0222, -.3475), (.0258, -.3475), (.0266, -.3460), (.0266, -.3340), (.0258, -.3315), (.0240, -.3280)] + rings + [(.0240, -.1020), (.0262, -.0960), (.0268, -.0945), (.0268, -.0640), (.0262, -.0605), (.0203, -.0600)], A, 'z', 60, od)
    for z in (-.0690, -.0740, -.0790, -.0840, -.0890): tubeA = add(tubeA, lathe([(.0266, z - .0010), (.0272, z - .0006), (.0272, z + .0006), (.0266, z + .0010)], A, 'z', 48, od))
    g.part('body', add(stock, grip, *fr, sling((-.0190, -.004, -.100), (-.012, -.040, .216), .095, .028, web=paintid('web', (.040, .039, .026), .92, 0, .3, .12)))).part('trigger', trig, (0, .004, -.055)).part('breech', tubeA, (0, .007, -.07))
    g.keep(old('gl', None, 'breech', comp=lambda lo, hi, l: not (lo[1] < .015 and hi[1] > .064)), dark=.5); g.keep(old('gl', None, 'round')); g.keep(old('gl', None, 'latch'), dark=.6)
    al = g.whole(); sky(int(S.M[0]), al, 40); g.sockets(grip=(0, -.012, .012), fore=(0, .003, -.208), muzzle=(0, .040, -.348), sight=(0, .096, -.102), front=(0, .091, -.333), eject=(0, .040, -.048), mag=(0, .060, -.038), load=(0, .060, -.038), butt=(0, .010, .250), rail=(0, .0734, -.140), barrel=(0, .040, -.298), stock=(0, .040, .140)); write(g)
def at20():
    'the big one: our own long gun, now with a real glass, handle and trigger, and in a dark worn finish'
    g = gun_ar('at20'); S, c, t = g.S, g.c, g.t; anodise(t); corner(t, S, c); grip = pick(S, c, 61); trig = pick(S, c, 55); grip.turn(np.eye(3) * 1.12, (0, .010, -.004)); trig.shift(y=.012, z=.004)
    Z = glasstube(); Z.turn(np.eye(3) * .013, (0, .1815, -.131)); zt = TEX[int(Z.M[0])]; curve(zt, 1, .11, 1.0, (1.02, 1, .98), .25); steel = paintid('steel', (.36, .35, .34), .30, 1, .5, .3); park = paintid('park', (.030, .030, .032), .40, 1, .7, .4)
    more = [screw((sx * .0405, y, z), .0056, sx, steel) for sx in (-1, 1) for y, z in ((.0560, -.2100),)] + [box((.0015, .0160, .0620), (-.0402, .0720, .1900), park, .0005)]
    g.part('body', add(grip, Z, *more)).part('trigger', trig, (0, .016, -.051))
    g.keep(old('at20', None, 'body', comp=lambda lo, hi, l: not ((lo[1] > .155 and lo[2] > -.40) or (hi[1] < .140 and lo[1] > .120 and hi[2] - lo[2] < .04) or (lo[1] > .120 and hi[1] < .19 and hi[2] - lo[2] < .03) or (hi[1] > .22) or (lo[1] < -.10 and hi[1] < .02 and lo[2] < 0 and hi[2] > .05))), dark=.42)
    g.keep(old('at20', None, 'bolt|bipodL|bipodR'), dark=.55); g.keep(old('at20', None, 'mag'), dark=.85)
    g.keep(old('dmr', lambda m, l, n: m[:, 2] > 0, 'x_lens'), by=(0, .0268, .038), scale=1.3); g.keep(old('dmr', lambda m, l, n: m[:, 2] < 0, 'x_lens'), by=(0, .0268, .038 - .0884), scale=1.3)
    al = g.whole(); sky(int(S.M[0]), al, 40); sky(int(Z.M[0]), al, 40)
    g.sockets(grip=(0, -.020, .004), fore=(0, -.075, -.235), muzzle=(0, .078, -1.630), sight=(0, .1815, .130), eject=(.045, .086, -.165), mag=(0, -.050, -.180), butt=(0, .020, .540), bipod=(0, .030, -.745), rail=(0, .132, -.045), barrel=(0, .078, -1.200), stock=(0, .090, .400)); write(g)
def xbow():
    'our crossbow: limbs, wheels, strings and stock stay; a machined lock housing, a real handle, trigger and quieter colours'
    g = gun_ar('xbow'); S, c, t = g.S, g.c, g.t; anodise(t); corner(t, S, c); grip = pick(S, c, 61); grip.shift(y=-.005); trig = pick(S, c, 55); trig.shift(y=.004, z=.003)
    anod = paintid('anod', (.021, .021, .022), .44, .6, .8, .35); park = paintid('park', (.034, .034, .036), .40, 1, .7, .4); steel = paintid('steel', (.36, .35, .34), .30, 1, .5, .3); H = []
    H += [box((.0350, .0300, .0560), (0, .0570, .0270), anod, .0042), box((.0300, .0140, .0720), (0, .0745, .0180), anod, .0040), box((.0160, .0070, .0660), (0, .0800, .0180), park, .0012), lathe([(0, .0540), (.0120, .0540), (.0150, .0560), (.0150, .0600), (.0135, .0625), (0, .0625)], (0, .0600, 0), 'z', 32, park)]
    for sx in (-1, 1):
        H += [box((.0100, .0360, .0300), (sx * .0122, .0590, -.0080), anod, .0030), box((.0012, .0170, .0300), (sx * .0176, .0560, .0300), park, .0004), screw((sx * .0177, .0660, .0480), .0034, sx, steel), screw((sx * .0177, .0480, .0100), .0034, sx, steel), screw((sx * .0174, .0600, -.0100), .0042, sx, steel), screw((sx * .0183, .0560, .0300), .0026, sx, steel)]
        H += [box((.0009, .0016, .0220), (sx * .0177, .0705 - i * .0032, .0020), park, .0003) for i in range(3)]
    g.part('body', add(grip, *H)).part('trigger', trig, (0, .008, -.052))
    old_ = lambda f, d: g.keep(old('xbow', None, 'body', comp=f), dark=d); gone = lambda lo, hi, l: (hi[1] < .010 and lo[1] < -.085) or (abs(lo[2] + .022) < .002 and abs(hi[2] - .054) < .002) or (hi[2] - lo[2] < .008 and lo[2] > -.02 and hi[2] < .05 and hi[1] < .08 and hi[0] - lo[0] < .003)
    old_(lambda lo, hi, l: not gone(lo, hi, l) and l == 3 and hi[2] - lo[2] > .3 and hi[1] - lo[1] > .1, .50); old_(lambda lo, hi, l: not gone(lo, hi, l) and not (l == 3 and hi[2] - lo[2] > .3 and hi[1] - lo[1] > .1) and l != 13, .55); old_(lambda lo, hi, l: not gone(lo, hi, l) and l == 13, .5)
    g.keep(old('xbow', None, 'round|string0|string1'), dark=.55); g.keep(old('xbow', None, 'crank|safety'), dark=.6); g.keep(old('xbow', None, 'x_ledg'))
    al = g.whole(); sky(int(S.M[0]), al, 40)
    g.sockets(grip=(0, -.014, .006), fore=(0, -.006, -.240), muzzle=(0, .053, -.402), sight=(0, .118, .018), front=(0, .1175, -.368), nock=(0, .053, -.020), mag=(0, .056, -.120), load=(0, .056, -.120), butt=(0, .010, .274), rail=(0, .089, -.025), barrel=(0, .045, -.300), stock=(0, .030, .160), side=(.020, .020, -.250), under=(0, -.004, -.300), charge=(.056, .030, .118)); write(g)
def shell(x, y, z, hull, head, print_=None):
    'one shotgun shell standing on its open end: fluted hull with a folded crimp, a drawn steel head with its rim and cap'
    ribs = []; H = lathe([(0, -.0245), (.0040, -.0243), (.0068, -.0252), (.0090, -.0256), (.0099, -.0246), (.0102, -.0228), (.0102, .0190)], (x, y, z), 'y', 30, hull, 40)
    B = lathe([(.01035, .0110), (.01050, .0118), (.01050, .0268), (.0104, .0276), (.0113, .0282), (.0114, .0290), (.0112, .0298), (.0098, .0301), (.0048, .0300), (.0044, .0295), (.0030, .0293), (.0027, .0299), (0, .0299)], (x, y, z), 'y', 30, head, 28)
    C = add(*[box((.0014, .0009, .0066), (x + math.sin(k * math.pi / 3) * .0036, y - .0243, z + math.cos(k * math.pi / 3) * .0036), hull, .0003, rot('y', k * 60)) for k in range(6)]); return add(H, B, C)
def dshot():
    'the self-loader for wings: the free shotgun straightened, a longer barrel and tube, its butt pulled out, our own shells, dot, stamps and finish'
    g = Gun('dshot'); S = load('m1014_drcrazzie/m1014_drcrazzie.glb', size=1024); c = S.comps(1e-4); S.turn([[.998593, .000535, -.053024], [.003173, .997555, .069814], [.052932, -.069884, .996150]])
    P = S.P; ax = (.0375, .02854); far_ = P[..., 2] < -.50; r = np.hypot(P[..., 0] - ax[0], P[..., 1] - ax[1]); thin = (c == 2)[:, None] & (r < .0093) & (P[..., 1] > .0185); P[..., 0] = np.where(thin, ax[0] + (P[..., 0] - ax[0]) * 1.17, P[..., 0]); P[..., 1] = np.where(thin, ax[1] + (P[..., 1] - ax[1]) * 1.17, P[..., 1])
    P[..., 2] = np.where(far_, P[..., 2] - .100, P[..., 2]); m = np.isin(c, [24, 26, 30, 34])[:, None] | ((c == 27)[:, None] & (P[..., 2] > -.02)); P[..., 1] = np.where(m, P[..., 1] - .012, P[..., 1]); P[..., 2] = np.where(m, P[..., 2] + .033, P[..., 2]); S.shift(-.0375, .004, .078)
    F = S.P; plate = (c == 0) & (F[..., 0].max(1) < -.0166) & (F[..., 2].max(1) < -.07) & (F[..., 1].min(1) > -.03); saddle = np.isin(c, [1, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15]) | (plate & (F[..., 0].min(1) < -.0185))
    car = pick(S, c, 20); trig = pick(S, c, 31); body = S.take(~(np.isin(c, [20, 31, 25]) | saddle)); cb = c[~(np.isin(c, [20, 31, 25]) | saddle)]
    al0 = add(body, car, trig); lab = np.concatenate([cb, np.full(len(car), 20), np.full(len(trig), 31)])
    for ti in np.unique(al0.M):
        t = TEX[int(ti)]; where(int(ti), al0); own = lambda *ids: ((t.tri >= 0) & np.isin(lab[np.maximum(t.tri, 0)], ids)).astype(np.float32); X, Y, Z = t.pos[..., 0], t.pos[..., 1], t.pos[..., 2]
        grip = own(0) * ((Y < -.0085) & (Z > -.060)); poly = np.clip(grip + own(24, 26, 34) + own(30) * ((Z > .160) | (Y > -.02)) + own(16) * (Z > -.405), 0, 1); steel = own(20, 23, 33); metal = np.clip(1 - poly - steel, 0, 1); k = noise(t.n, ((2, .5), (12, 1.), (50, 1.)), 9)
        paint(t, metal, (.030, .0305, .032), .43, 1., .28); paint(t, poly, (.0165, .0168, .0165), .60, 0., .35); paint(t, steel, (.20, .195, .185), .30, 1., .3); t.rough = np.clip(t.rough + k * .035, .12, 1); t.col = np.clip(t.col * (1 + (k * .07)[..., None]), 0, 1).astype(np.float32); worn(t, al0, metal, .52, (.23, .225, .215), .36)
    anod = paintid('anod', (.021, .021, .022), .46, .6, .75, .3); park = paintid('park', (.032, .032, .034), .42, 1, .7, .35); steel = paintid('steel', (.34, .33, .32), .30, 1, .5, .3); rb = paintid('rubber', (.017, .017, .017), .78, 0, .4, .25); hull = paintid('hull', (.030, .044, .030), .46, 0, .35, .3); head = paintid('steel', (.52, .40, .20), .30, 1, .55, .35)
    H = [box((.0022, .0400, .1200), (-.0190, .0130, -.1420), anod, .0008)] + [screw((-.0201, y, z), .0032, -1, steel) for y, z in ((.0290, -.0900), (.0290, -.1940))]
    for i in range(5):
        z = -.0935 - i * .0242; H += [shell(-.0315, .0130 + (.0035 if i == 3 else 0), z, hull, head), lathe([(.0107, -.0095), (.0122, -.0090), (.0122, .0030), (.0107, .0035)], (-.0315, .0050, z), 'y', 26, rb), box((.0060, .0118, .0150), (-.0212, .0020, z), rb, .0012)]
    H += [screw((.0180, .0150, -.0480), .0038, 1, steel), screw((.0180, .0020, -.1560), .0030, 1, park), lathe([(0, 0), (.0046, 0), (.0050, .0005), (.0050, .0022), (.0043, .0028), (.0015, .0024), (0, .0024)], (.0174, .0060, -.1640), 'x', 22, park)]
    for sx in (-1, 1): H += [tube([(sx * .0100, .0020, -.6420), (sx * .0165, .0000, -.6430), (sx * .0170, -.0170, -.6440), (sx * .0100, -.0215, -.6440), (0, -.0220, -.6440)], .0014, 8, park)] if sx > 0 else []
    g.part('body', add(body, *H, sling((.0150, -.0180, -.6440), (0, -.0820, .2550), .120, .030))).part('carrier', car, (0, .030, -.165)).part('trigger', trig, (0, -.0020, -.0600))
    g.keep(old('dshot', None, 'body|x_dot', comp=lambda lo, hi, l: lo[1] > .066 and lo[2] > -.147 and hi[2] < -.090 and hi[1] > .074), by=(0, -.0166, 0), dark=.40)
    al = g.whole(); rt = int(car.M[0]); bt = int(trig.M[0]); stamp(bt, al, words(['ASHUELOT ARMS CO  KEENE NH', 'MODEL 9 W   12 GA  3 IN']), (.0178, .0060, -.1050), (0, 0, -1), (0, 1, 0), .062, cut=.7, dark=-1.)
    for i in np.unique(S.M): sky(int(i), al, 40)
    g.sockets(grip=(0, -.018, .012), fore=(0, -.010, -.300), muzzle=(0, .0325, -.7345), sight=(0, .0724, -.085), front=(0, .0724, -.085), eject=(.019, .030, -.152), mag=(0, -.013, -.120), load=(0, -.013, -.120), butt=(0, -.050, .287), rail=(0, .053, -.110), barrel=(0, .0325, -.640), stock=(0, -.022, .160), side=(-.012, .022, -.560), under=(0, -.012, -.600)); write(g)
def slingshot():
    'a forked branch, whittled where the hand is not, bark left at the end; cord round the handle, flat rubber tied on with thread, a leather pouch'
    g = Gun('sling'); rng = np.random.default_rng(4); ph = rng.random((14, 4)); hx = [(.0035, -.112, .0045), (.0005, -.088, .001), (-.0025, -.055, -.0025), (.0010, -.022, -.0015), (0, .004, .0015)]; L = [(0, .000, .0015), (-.0165, .0250, .0030), (-.0345, .0480, .0050), (-.0425, .0760, .0020), (-.0452, .1070, -.0035)]; R = [(0, -.002, .0015), (.0150, .0215, .0010), (.0350, .0440, -.0010), (.0432, .0740, .0000), (.0446, .1100, -.0040)]
    lump = lambda p, k=1.: .00055 * k * (np.sin(p[..., 0] * 210 + p[..., 1] * 95 + 1) * np.sin(p[..., 1] * 160 + p[..., 2] * 120) + .7 * np.sin(p[..., 2] * 310 + p[..., 1] * 45 + 2.1) * np.sin(p[..., 0] * 260 - p[..., 1] * 70))
    def f(p):
        a = limb(p, hx, [.0148, .0152, .0142, .0150, .0158], .010, (1, .90)); b = limb(p, L, [.0140, .0112, .0100, .0092, .0098], .008); c = limb(p, R, [.0136, .0118, .0096, .0093, .0096], .008); d = smin(smin(a, b, .009), c, .009)
        d = smin(d, ball(p, (.0135, -.030, .0045), .0052), .009); d = smin(d, ball(p, (-.0415, .058, .0085), .0042), .006)                                     # two cut-off twigs
        d = smax(d, p[..., 1] - np.where(p[..., 0] < 0, .1062, .1090) - (np.abs(p[..., 0]) - .045) * .22, .0016)                                         # sawn ends
        d = smax(d, -(p[..., 1] + .1125) + p[..., 0] * .12, .0016)
        w = np.clip((p[..., 1] - .004) / .012, 0, 1); fac = np.abs(np.sin(np.arctan2(p[..., 2], np.abs(p[..., 0]) - .040) * 3.5 + p[..., 1] * 55)) * .0006; return d + lump(p, 1.2) + w * (fac - .0003)
    S, ti = solid(f, (-.062, -.120, -.024), (.062, .118, .024), .0019, 9000, 1024, 'branch', .00012); t = where(ti, S); P = t.pos; m = t.tri >= 0
    # bark below, clean wood above, a ragged line of the knife between
    ang = np.arctan2(P[..., 0], P[..., 2]); edge = -.082 + .010 * np.sin(ang * 2 + .6) + .0035 * np.sin(ang * 7 + 1); bark = np.clip((edge - P[..., 1]) / .0012, 0, 1) * m; cambium = np.clip(1 - np.abs(P[..., 1] - edge - .0016) / .0022, 0, 1) * m
    pic = lambda n: np.array(Image.open(os.environ['NH'] + '/trees/barkdl/' + n).convert('RGB').resize((1024, 1024), Image.LANCZOS), np.float32) / 255; bk = pic('sakura_bark.jpg'); sm = lambda im, u, v: cv2.remap(im, ((u % 1) * 1024).astype(np.float32), ((v % 1) * 1024).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    kf = np.clip((P[..., 1] + .004) / .050, 0, 1); kf = kf * kf * (3 - 2 * kf); along = P[..., 1] + kf * .012; round_ = P[..., 0] - np.sign(P[..., 0]) * np.interp(P[..., 1], [-.004, .025, .048, .076, .108], [0, .0125, .0320, .0405, .0425]).astype(np.float32)
    W = walnut(); x0, y0, x1, y1 = STRIP; tri = lambda v, n: np.abs((v % (2 * n - 2)) - (n - 1)); side = np.where(np.abs(t.nor[..., 2]) > .55, round_, P[..., 2] + .05); wood = cv2.remap(W.col, (x0 + tri(along * 5200, x1 - x0)).astype(np.float32), (y0 + tri(side * 3600 + 40, y1 - y0)).astype(np.float32), cv2.INTER_LINEAR); g1 = lin(wood).mean(2, keepdims=True); g1 = g1 / max(1e-4, float(g1[m].mean())); n1 = noise(t.n, ((10, .6), (40, 1.), (120, .7)), 3)
    grime = np.clip(1 - np.abs(P[..., 1] - .012) / .050, 0, 1)[..., None] * .35; wc = np.array([.275, .165, .085], np.float32) * (.35 + .65 * g1 ** .7) * (1 + .12 * n1[..., None]) * (1 - grime); wc = np.clip(wc, 0, .5)
    knot = np.zeros(m.shape, np.float32)
    for c_, r_ in (((.0165, -.030, .0060), .0060), ((-.0425, .058, .0115), .0048)): q = np.linalg.norm(P - np.array(c_, np.float32), axis=2) / r_; knot = np.maximum(knot, np.clip(1.15 - q, 0, 1) * (.6 + .4 * np.sin(q * 26)))
    wc = wc * (1 - .55 * knot[..., None]); ends = np.clip((P[..., 1] - .1040) / .0012, 0, 1) * (t.nor[..., 1] > .75); cx = np.where(P[..., 0] < 0, -.0452, .0446); ring = np.hypot(P[..., 0] - cx, P[..., 2] + .0036); wc = wc * (1 - ends[..., None]) + ends[..., None] * np.array([.30, .195, .11], np.float32) * (.85 + .22 * np.sin(ring * 6500 + n1 * .8))[..., None]
    bc = sm(bk, ang / 6.283 * 1.0, P[..., 1] / .10); bl = lin(bc); bl = bl * np.array([.62, .60, .56], np.float32); cb = np.array([.17, .125, .055], np.float32)
    col = wc * (1 - bark[..., None]) + bl * bark[..., None]; col = col * (1 - .7 * cambium[..., None]) + cb * .7 * cambium[..., None]; t.col = srgb(np.clip(col, 0, 1)).astype(np.float32); t.rough = np.where(bark > .5, .86, np.clip(.50 + .16 * (1 - g1[..., 0]) + .05 * n1, .34, .8)).astype(np.float32)
    h = -.00022 * (1 - np.clip(g1[..., 0], 0, 1.4)) * -1 * (1 - bark) + bark * (.0006 + bl.mean(2) * .004) + .00007 * n1; bumps(t, cv2.GaussianBlur(h.astype(np.float32), (0, 0), .7))
    cord = paintid('web', (.060, .058, .046), .82, 0, .55, .5); band = paintid('rubber', (.060, .048, .034), .62, 0, .3, .3); thread = paintid('web', (.020, .019, .018), .7, 0, .3, .3); hide = paintid('leather', (.105, .058, .030), .62, 0, .6, .5); steel = paintid('steel', (.42, .42, .42), .28, 1, .4, .2)
    c0 = lambda y: (np.interp(y, [-.112, -.088, -.055, -.022, .004], [.0035, .0005, -.0025, .0010, 0]), np.interp(y, [-.112, -.088, -.055, -.022, .004], [.0045, .001, -.0025, -.0015, .0015]), np.interp(y, [-.112, -.088, -.055, -.022, .004], [.0148, .0152, .0142, .0150, .0158]))
    def out(c_, a, lift=.0010):
        u = np.array([math.cos(a), 0, math.sin(a)]); lo, hi = .004, .030
        for _ in range(22): q = (lo + hi) / 2; lo, hi = (q, hi) if f(np.array(c_) + u * q) < 0 else (lo, q)
        return tuple(np.array(c_) + u * (lo + lift))
    wrap = []
    for i in range(24 * 15 + 1): a = i / 24 * 2 * math.pi; y = -.076 + i / 24 * .00305; x_, z_, r_ = c0(y); wrap.append(out((x_, y, z_), a))
    tail = [wrap[-1], (.0165, -.0290, .0090), (.0185, -.0400, .0125), (.0175, -.0520, .0140)]; loop = [(.002 + math.cos(a) * .012, -.1235 - math.sin(a) * .016, .004 + .003 * math.sin(a * 2)) for a in np.linspace(-.7, 3.84, 16)]
    H = [tube(wrap, .00155, 6, cord), tube(tail, .00150, 6, cord), tube(loop, .00140, 6, cord)]
    for sx, yt in ((-1, .0965), (1, .0985)):
        x_ = sx * .0449; z_ = -.0030
        for k in range(5): H.append(tube([(x_ + math.cos(a) * .0113, yt - .0030 + k * .00115 + a * .00018, z_ + math.sin(a) * .0110) for a in np.linspace(0, 6.6, 20)], .00062, 5, thread))
        H.append(strap([(x_ - sx * .0010, yt + .0070, z_ + .0088), (x_ - sx * .0012, yt, z_ + .0106), (x_ - sx * .0012, yt - .0085, z_ + .0104)], .0125, .0012, band))
    g.part('body', add(S, *H))
    for sx, n in ((-1, 'bandL'), (1, 'bandR')): x = sx * .0448; g.part(n, add(strap([(x, .0985, -.004), (x * .985, .0983, .012), (x * .82, .0975, .030), (x * .56, .0968, .073), (x * .30, .0965, .115)], .0128, .0011, band), strap([(x * .998, .0998, .002), (x * .82, .0990, .030), (x * .30, .0972, .115)], .0100, .0009, band)), (x, .0985, -.004))
    fp = lambda p: smax(smax(np.abs(p[..., 2] - .1195 + (p[..., 0] / .030) ** 2 * .0055 * 1. - .0040) - .00085, np.sqrt((p[..., 0] / .0290) ** 2 + ((p[..., 1] - .0965) / np.maximum(.0135 - np.abs(p[..., 0]) * .20, .006)) ** 2) * .012 - .012, .0008), .0021 - np.hypot(np.abs(p[..., 0]) - .0225, p[..., 1] - .0965), .0005) + .00012 * np.sin(p[..., 0] * 900) * np.sin(p[..., 1] * 800)
    Po, tp = solid(fp, (-.034, .078, .108), (.034, .115, .130), .0011, 2600, 256, 'pouch', .0001); t2 = where(tp, Po); k2 = noise(t2.n, ((2, .6), (5, 1.), (14, 1.), (40, .5)), 8); worn_ = np.clip(1 - np.hypot(t2.pos[..., 0], t2.pos[..., 1] - .0965) / .012, 0, 1); t2.col = srgb(np.clip(np.array([.135, .070, .034], np.float32) * (1 + .22 * k2[..., None]) * (1 - .45 * worn_[..., None]), 0, 1)).astype(np.float32); t2.rough = np.clip(.62 + .08 * k2 - .16 * worn_, .3, .9).astype(np.float32); bumps(t2, .00010 * k2)
    ties = [tube([(sx * .0215 + math.cos(a) * .0030, .0965 + .0009 * k + .0065 * math.sin(a), .1165 + math.cos(a) * .0030) for a in np.linspace(0, 6.4, 16)], .0006, 5, thread) for sx in (-1, 1) for k in (-1, 1)]
    g.part('pouch', add(Po, *ties), (0, .0965, .120)).part('round', lathe([(0, -.0048), (.0018, -.00445), (.0034, -.0034), (.00445, -.0018), (.0048, 0), (.00445, .0018), (.0034, .0034), (.0018, .00445), (0, .0048)], (0, .0965, .1175), 'z', 22, steel, 60), (0, .0965, .1175))
    al = g.whole(); sky(ti, al, 48, .05); sky(tp, al, 32, .02)
    g.sockets(grip=(0, -.055, 0), fore=(0, .0965, .125), muzzle=(0, .0965, -.01), sight=(0, .125, .020), front=(.0445, .1160, -.006), mag=(0, .0965, .125), load=(0, .0965, .125), butt=(0, -.11, 0), rail=(0, .05, 0), barrel=(0, .02, 0)); write(g)
def jamgun():
    'the thing that talks over a drone: a moulded shell on a rifle handle, three covered aerials in a cast front plate, cooling ribs, a battery in the foot of the handle, ring and post on a short rail'
    curve_ = lambda P, n=6: [tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)) for Q in [np.array([P[0], *P, P[-1]], float)] for i in range(len(P) - 1) for a, b, c, d in [Q[i:i + 4]] for t in np.linspace(0, 1, n, endpoint=i == len(P) - 2)]
    g = Gun('jamgun'); A = load('hk416_r4m/hk416_r4m.glb', size=1024); ca = A.comps(1e-3); A.turn(rot('y', -90) * .01); A.shift(y=-.136, z=-.116); grip = A.take(np.isin(ca, [61])); trig = A.take(ca == 55).shift(y=.0085); ga = int(grip.M[0]); al0 = add(grip, trig); t = where(ga, al0)
    k = noise(t.n, ((2, .5), (12, 1.), (50, 1.)), 4); on = (t.tri >= 0).astype(np.float32); tr = ((t.tri >= 0) & (t.pos[..., 2] < -.046) & (np.abs(t.pos[..., 0]) < .0045)).astype(np.float32); paint(t, on * (1 - tr), (.0170, .0172, .0168), .62, 0, .4); paint(t, tr, (.10, .10, .10), .34, 1, .3); t.rough = np.clip(t.rough + k * .03, .12, 1)
    out = [(.104, .022), (.112, .040), (.110, .076), (.098, .090), (.050, .094), (-.118, .094), (-.140, .086), (-.152, .070), (-.152, .012), (-.140, .000), (-.100, -.002), (-.084, .010), (-.052, .013), (-.030, .012), (.030, .012), (.052, .012), (.080, .004), (.098, .008)]
    def f(p):
        d = plate(p, out, -.0285, .0285, .0085); d = smax(d, (np.abs(p[..., 0]) - .0285) + np.maximum(p[..., 1] - .066, 0) * .42, .004)                    # the roof slopes in
        d = d + .0011 * np.exp(-(p[..., 0] / .0011) ** 2)      # the line where the halves meet
        for z0, z1 in ((.052, .092),): q = np.maximum(np.abs(p[..., 2] - (z0 + z1) / 2) - (z1 - z0) / 2, np.abs(p[..., 1] - .050) - .018); d = smax(d, -np.maximum(q, .0262 - np.abs(p[..., 0])), .0016)    # the field for the plate at the side
        for i in range(7): z = .036 - i * .0125; w = np.hypot(np.maximum(np.abs(p[..., 1] - .046 - (z * .0)) - .017, 0), p[..., 2] - z - (p[..., 1] - .046) * .30) - .0032; d = smax(d, -smax(w, .0252 - np.abs(p[..., 0]), .0012), .0020)
        d = smin(d, plate(p, [(-.020, .016), (.024, .016), (.030, -.004), (.012, -.012), (-.012, -.004)], -.0150, .0150, .004), .008)                             # the neck that holds the handle
        d = smin(d, brick(p, (0, -.004, -.119), (.030, .024, .040), .006), .010); return d
    S, ti = solid(f, (-.034, -.020, -.158), (.034, .100, .118), .0016, 10500, 1024, 'shell', .00010)
    fp = lambda p: smin(smin(plate(np.stack([p[..., 2], p[..., 1], p[..., 0]], -1), [(-.056, .006), (-.050, -.004), (.050, -.004), (.056, .006), (.056, .038), (.030, .088), (.024, .092), (-.024, .092), (-.030, .088), (-.056, .038)], -.166, -.150, .0030), np.hypot(p[..., 0], p[..., 1] - .058) - .0265 + np.maximum(np.abs(p[..., 2] + .166) - .010, 0) * 4, .003), np.hypot(np.abs(p[..., 0]) - .0375, p[..., 1] - .0185) - .0175 + np.maximum(np.abs(p[..., 2] + .166) - .010, 0) * 4, .003)
    F, tf = solid(fp, (-.062, -.008, -.182), (.062, .096, -.146), .0021, 4200, 512, 'front', .00012)
    fb = lambda p: smax(smax(plate(p, [(.004, -.128), (.066, -.120), (.069, -.098), (.056, -.0905), (.014, -.0930), (.002, -.108)], -.0205, .0205, .0050), .0009 - np.abs(p[..., 1] + .1095 + (p[..., 2] - .035) * -.10), .0006), (np.abs(p[..., 0]) - .0205) + np.maximum(-.118 - p[..., 1], 0) * .5, .002)
    B, tb = solid(fb, (-.024, -.132, -.002), (.024, -.086, .074), .0019, 2600, 512, 'pack', .00012)
    for ti_, col, rgh, sd in ((ti, (.040, .042, .036), .60, 5), (tf, (.072, .073, .072), .46, 6), (tb, (.0185, .0188, .0182), .58, 7)):
        q = where(ti_, S if ti_ == ti else F if ti_ == tf else B); m = (q.tri >= 0).astype(np.float32); k = noise(q.n, ((1.2, 1.), (4, .5), (30, .7), (110, 1.)), sd); paint(q, m, col, rgh, .85 if ti_ == tf else 0., .0); q.col = np.clip(q.col * (1 + .05 * k[..., None]), 0, 1).astype(np.float32); q.rough = np.clip(q.rough + .05 * k, .2, .95).astype(np.float32); bumps(q, cv2.GaussianBlur(np.random.default_rng(sd).normal(0, 1, k.shape).astype(np.float32), (0, 0), 1.0) * (.00004 if ti_ != tf else .00006)); worn(q, S if ti_ == ti else F if ti_ == tf else B, m, .30 if ti_ != tf else .6, (.085, .086, .080) if ti_ != tf else (.30, .30, .29), .42)
        dust = np.clip(-q.nor[..., 1] * .0 + q.nor[..., 1] * .7, 0, 1) * (.5 + .5 * np.clip(k, -1, 1)) * .10; q.col = (q.col * (1 - dust[..., None]) + np.array([.40, .37, .32], np.float32) * dust[..., None]).astype(np.float32)
    rad = paintid('poly', (.052, .055, .044), .50, 0, .35, .35); cap = paintid('rubber', (.020, .020, .020), .70, 0, .5, .4); steel = paintid('steel', (.40, .39, .37), .28, 1, .45, .3); park = paintid('park', (.030, .030, .032), .44, 1, .6, .35); anod = paintid('anod', (.022, .022, .024), .44, .7, .7, .3); br = paintid('steel', (.46, .35, .15), .32, 1, .5, .4); rub = paintid('rubber', (.017, .017, .017), .78, 0, .4, .3); cab = paintid('rubber', (.015, .015, .015), .5, 0, .3, .3)
    H = []
    def aerial(x, y, z1, r):
        z0 = -.174; return [lathe([(r * .80, z0 + .004), (r * 1.12, z0 + .001), (r * 1.16, z0 - .001), (r * 1.16, z0 - .013), (r * 1.12, z0 - .015), (r * 1.005, z0 - .0155), (r, z0 - .018), (r * .985, z1 + .020), (r * .985, z1 + .0185)][::-1], (x, y, 0), 'z', 36, rad), lathe([(0, z1), (r * .55, z1 + .0006), (r * .90, z1 + .0022), (r * 1.03, z1 + .0060), (r * 1.045, z1 + .0100), (r * 1.045, z1 + .0220), (r * 1.01, z1 + .0232), (r * .97, z1 + .0232)], (x, y, 0), 'z', 36, cap)] + [lathe([(r * 1.17, z0 - .0045 - i * .0030), (r * 1.20, z0 - .0052 - i * .0030), (r * 1.20, z0 - .0062 - i * .0030), (r * 1.17, z0 - .0069 - i * .0030)], (x, y, 0), 'z', 36, park) for i in range(3)]
    H += aerial(0, .058, -.392, .0205) + aerial(-.0375, .0185, -.330, .0135) + aerial(.0375, .0185, -.330, .0135)
    for x, y in ((-.049, .036), (.049, .036), (-.049, .001), (.049, .001), (-.020, .0865), (.020, .0865)): H.append(lathe([(.0036, 0), (.0036, .0022), (.0030, .0029), (.0018, .0029), (.0016, .0014), (0, .0014)], (x, y, -.1658), 'z', 18, steel) if False else lathe([(0, -.0014), (.0016, -.0014), (.0018, -.0029), (.0030, -.0029), (.0036, -.0022), (.0036, .001)], (x, y, -.1660), 'z', 18, steel))
    for z, y in ((.100, .030), (.096, .080), (-.132, .078), (-.132, .012), (-.060, .024)):
        for s_ in (-1, 1): H.append(screw((s_ * (.0287 if y < .07 else .0232), y, z), .0030, s_, steel))
    # ribs of the cooler on the left, plate with the maker's words on the right, cable to the pack
    H += [box((.0045, .0300, .0016), (-.0275, .048, .0555 + i * .0042), anod, .0003) for i in range(9)]
    H += [tube(curve_([(.0190, .008, .0900), (.0225, -.012, .0960), (.0230, -.045, .0880), (.0215, -.075, .0760), (.0170, -.093, .0650), (.0120, -.1000, .0600)]), .0032, 10, cab), lathe([(.0042, -.006), (.0052, -.005), (.0052, .004), (.0042, .005)], (.0188, .0100, .0893), 'y', 18, rub), lathe([(.0042, -.006), (.0050, -.005), (.0050, .004), (.0042, .005)], (.0125, -.0985, .0605), 'y', 18, rub)]
    # butt pad, trigger guard, rail with ring and post, sling loop
    H += [box((.0480, .0260, .0100), (0, .0330, .1130), rub, .0036)] + [box((.0440, .0018, .0016), (0, .0245 + i * .0060, .1184), rub, .0004) for i in range(4)] + [box((.0500, .0016, .0060), (0, .0500, .1120), park, .0004)]
    H += [strap(curve_([(0, .0140, -.0800), (0, .0000, -.0830), (0, -.0125, -.0770), (0, -.0165, -.0600), (0, -.0150, -.0420), (0, -.0100, -.0280)]), .0110, .0028, park)]
    H += [box((.0212, .0052, .1500), (0, .0960, -.0100), anod, .0006)] + [box((.0212, .0032, .0052), (0, .0998, .0600 - i * .0100), anod, .0006) for i in range(15)]
    a = np.linspace(0, 2 * math.pi, 33); H += [box((.0230, .0070, .0160), (0, .1035, .0600), park, .0010), box((.0060, .0070, .0050), (0, .1080, .0600), park, .0008), lathe([(.0062, -.0018), (.0082, -.0018), (.0086, -.0012), (.0086, .0012), (.0082, .0018), (.0062, .0018), (.0058, .0010), (.0058, -.0010), (.0062, -.0018)], (0, .1180, .0600), 'z', 30, park)]
    H += [box((.0230, .0070, .0150), (0, .1035, -.0400), park, .0010), box((.0016, .0110, .0030), (0, .1125, -.0400), park, .0004)] + [box((.0022, .0190, .0120), (s_ * .0095, .1130, -.0400), park, .0008, rot('z', -s_ * 12)) for s_ in (-1, 1)] + [tube(curve_([(-.0240, .0790, .0880), (-.0345, .0800, .0880), (-.0370, .0700, .0880), (-.0350, .0610, .0880), (-.0250, .0610, .0880)]), .0016, 8, park)]
    # a moulded hold for the other hand
    fh = lambda p: smax(limb(p, [(0, -.010, -.119), (0, -.050, -.1165), (0, -.088, -.1130)], [.0172, .0158, .0172], .012, (.88, 1.12)) - np.maximum(0, np.sin((p[..., 1] + .010) * 260)) * .0011, -(p[..., 1] + .0935), .003)
    G_, tg = solid(fh, (-.024, -.100, -.144), (.024, .004, -.090), .0020, 2600, 512, 'hold', .00012); q = where(tg, G_); m = (q.tri >= 0).astype(np.float32); k = noise(q.n, ((1.2, 1.), (6, .5), (40, 1.)), 11); paint(q, m, (.0170, .0172, .0168), .64, 0, 0); q.rough = np.clip(q.rough + .05 * k, .3, .95).astype(np.float32); pp = np.sin(q.pos[..., 1] * 2600) * np.sin(np.arctan2(q.pos[..., 0], q.pos[..., 2] + .117) * 34); bumps(q, (np.clip(pp, 0, 1) * .00022).astype(np.float32))
    g.part('body', add(S, F, B, G_, grip, *H)).part('trigger', trig, (0, .0125, -.055))
    g.keep(old('jamgun', None, 'x_dial|x_led'), by=(0, .0010, .0036))
    al = g.whole()
    stamp(ti, al, words(['MERRIMACK FIELD LAB']), (.0290, .0730, -.0700), (0, 0, -1), (0, 1, 0), .062, cut=0, col=(.30, .30, .27), rough=.6); stamp(ti, al, words(['LINK BREAKER MK 3', 'NO.  0117']), (.0290, .0190, -.1000), (0, 0, -1), (0, 1, 0), .046, cut=.9, dark=-.4); stamp(ti, al, words(['HOLD IT ON THE MACHINE', 'UNTIL IT FORGETS YOU', '', 'KEEP OFF HEARTS WITH WIRES', 'PACK OUT WHEN WARM']), (.0262, .0500, .0720), (0, 0, -1), (0, 1, 0), .034, cut=0, col=(.34, .33, .29), rough=.6)
    for i in (ti, tf, tb, tg, ga): sky(i, al, 48, .07)
    g.sockets(grip=(0, -.014, .004), fore=(0, -.030, -.120), muzzle=(0, .058, -.392), sight=(0, .118, .060), front=(0, .118, -.040), mag=(0, -.121, .030), butt=(0, .049, .118), rail=(0, .099, .030), barrel=(0, .058, -.300)); write(g)
def main():
    import traceback
    for n in sys.argv[1:]:
        TEX.clear(); PAINTS.clear()
        try: globals()[{'sling': 'slingshot'}.get(n, n)]()
        except Exception: print('FAILED', n); traceback.print_exc()
if __name__ == '__main__': main()
