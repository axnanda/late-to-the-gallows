# layers.py : what is laid over the bare heads: hair and beards (R the light and dark of the strands, G how much covers, B how high it stands), eyes, and the normals with the roughness -> tx/
import sys; sys.path.insert(0, sys.path[0]); from common import *
y, x = np.mgrid[0:S, 0:S] / S; ax = np.abs(x - .5); lum = lambda c: c @ np.array([.3, .59, .11], np.float32)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s) if s < 12 else cv2.resize(cv2.GaussianBlur(cv2.resize(a, (S // 4, S // 4), interpolation=cv2.INTER_AREA), (0, 0), s / 4), (S, S), interpolation=cv2.INTER_LINEAR)
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); rd = lambda f: np.asarray(Image.open(f'{H}/tx/{f}.png')).astype(np.float32) / 255
AVN = {**{k: v[0] for k, v in WHO.items()}, **DONORS}
def layer(k, mask, light=False, name=None):
    raw = cell(tex(AVN[k], 'head_color')).astype(np.float32); ba = rd(k + '_bare'); m = rd(k + mask); d = np.log((lum(ba) + .02) / (lum(raw) + .02)); 
    if light: q = raw[..., 0] - raw[..., 2]; e = ba[..., 0] - ba[..., 2]; core = cv2.erode(m, np.ones((15, 15))); a = np.clip(blur(core, 5) * 1.5, 0, 1); a = a * np.clip(.55 + .45 * ss(-.35, .25, (blur(np.abs(raw - ba).sum(-1), 2) - .16) * 4), 0, 1)
    else: a = ss(.10, .62, d) * np.clip(m * 2.2, 0, 1); a = np.maximum(a, ss(.35, .8, blur(d.astype(np.float32), 4)) * np.clip(m * 1.6, 0, 1))
    if mask == '_jaw': a = a * ss(0, .12, m); a = a * (1 - ss(.92, 1.0, 1 - np.hypot((x - .5) / .098, (y - .575) / .022)) * 0)
    ring = np.hypot(ax / .27, (y - .47) / .22); neck = .74 if WHO.get(k, (0, 0, 0))[2] else .70
    a = a * (ss(.80, .95, ring) * (1 - ss(neck, neck + .04, y)) if mask == '_hairmask' else ss(.41, .47, y) * (1 - ss(.75, .80, y)) * (1 - ss(.30, .325, ax)) * (1 - ss(.085, .12, ax) * (name == 'B_moustache')) * (1 - ss(.60, .64, y) * (name == 'B_moustache')) * (1 - ss(.115, .16, ax) * .8 * (name == 'B_goatee')))
    a = a.astype(np.float32); a[int(.872 * S):] = 0; l = lum(raw); w = blur(a.astype(np.float32), 18) + 1e-4; mean = blur((l * a).astype(np.float32), 18) / w; g = np.clip((l + .015) / (mean + .015), .3, 1.9); hp = l - blur(l, 3); sd = np.sqrt(blur((hp * hp * a).astype(np.float32), 18) / w) + 1e-3; h = np.clip(a * (.62 + .22 * np.clip(hp / sd, -1.8, 1.7)), 0, 1)
    col = [(raw[..., c][a > .7] ** 2.2).mean() for c in range(3)] if (a > .7).any() else [0, 0, 0]; save(f'{H}/tx/L_{name or k}.png', np.stack([g / 2, a, h], -1)); print(name or k, 'cover', round(float(a.mean()), 3), 'colour', np.round(col, 3).tolist(), flush=True); return np.stack([g / 2, a, h], -1)
def normals(k):
    n = tex(AVN[k], 'head_normal'); b = NB; s = tex(AVN[k], 'head_specular'); n = cell(n).astype(np.float32) if n is not None else b; s = lum(cell(s).astype(np.float32)) if s is not None else SB; m = np.maximum(rd(k + '_hairmask'), rd(k + '_jaw'))[..., None] if k != 'cole' else np.zeros((S, S, 1), np.float32); n = n * (1 - m) + b * m; s = s * (1 - m[..., 0]) + SB * m[..., 0]
    out = less(lum(cell(tex(AVN[k], 'head_color'))) < .02, 3) | (y > BOT - .01); n[out] = [.5, .5, 1]; n[..., :2] = .5 + (n[..., :2] - .5) * 1.1; q = s / (blur(s, 60) + .02); oil = np.exp(-((ax / .10) ** 2 + ((y - .30) / .13) ** 2)) + .8 * np.exp(-((ax / .035) ** 2 + ((y - .47) / .07) ** 2)); lip = 1 - ss(.8, 1.15, np.hypot(ax / .085, (y - .585) / .024)); r = np.clip(.60 - .085 * oil - .10 * lip - .16 * (q - 1), .33, .80); save(f'{H}/tx/{k}_nr.png', np.stack([n[..., 0], n[..., 1], r], -1)); print(k, 'spec', np.percentile(s, (5, 50, 95)).round(2), 'rough', np.percentile(r, (5, 50, 95)).round(2), flush=True)
less = lambda m, r: cv2.erode(m.astype(np.uint8), np.ones((2 * r + 1,) * 2)) > 0
def eyes():
    # Vitruvian (CC0), read from OpenEXR into tx/*.npy: iris and white, laid out with the iris over 60 % of the patch
    I, W, G = (np.load(f'{H}/tx/{n}.npy').astype(np.float32) for n in ('Iris_Color.1007', 'Sclera_Color.1005', 'Iris_Height.1007')); n = 128 * 4; yy, xx = (np.mgrid[0:n, 0:n] + .5) / n - .5; r = np.hypot(xx, yy); at = lambda im, q: cv2.remap(im, ((xx / np.maximum(r, 1e-6) * q + .5) * im.shape[1]).astype(np.float32), ((yy / np.maximum(r, 1e-6) * q + .5) * im.shape[0]).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    t = r / .30; q = .125 + np.clip((t - .34) / .66, 0, 1) * .345; g = at(G, q)[..., 0]; g = np.clip((g - .06) / .11, 0, 1)[..., None]; pic = at(I, q); pic = pic / pic.mean((0, 1)); white = np.clip(at(W, .235 + np.clip((r - .30) / .2, 0, 1) * .16), 0, 1); white = white * .55 + np.array([.52, .47, .43]) * .45 * 1.0; white *= np.array([.92, 1.12, 1.15]); o = []
    for name, dark, lit, warm in (('brown', (.030, .013, .006), (.15, .070, .028), .5), ('dark', (.012, .006, .004), (.055, .026, .013), .3), ('hazel', (.050, .034, .014), (.24, .16, .055), .8), ('green', (.045, .050, .026), (.23, .24, .12), .6), ('blue', (.042, .060, .078), (.21, .28, .34), .30), ('grey', (.055, .060, .060), (.235, .25, .245), .35)):
        c = np.array(dark) * (1 - g) + np.array(lit) * g; inner = np.exp(-((t - .42) / .16) ** 2)[..., None]; c = c * (.72 + .35 * np.clip(pic, .3, 2) * .8); c = c * (1 - inner * warm * .55) + np.array([.17, .085, .030]) * inner * warm * .55 * (.4 + g); c = c * (1 - .72 * ss(.80, 1.0, t)[..., None]); c = c * ss(.30, .37, t)[..., None] + .003 * (1 - ss(.30, .37, t)[..., None]); k = ss(.94, 1.07, t)[..., None]; c = c * (1 - k) + white * k; o.append(cv2.resize(c.astype(np.float32), (128, 128), interpolation=cv2.INTER_AREA))
    save(f'{H}/tx/eyes.png', np.clip(np.concatenate(o, 1), 0, 1) ** (1 / 2.2))
if __name__ == '__main__':
    NB = cell(tex('Business_Male_04', 'head_normal')).astype(np.float32); SB = lum(cell(tex('Business_Male_04', 'head_specular')).astype(np.float32)); what = sys.argv[1:] or ['hair', 'beard', 'normals', 'eyes']; o = []
    if 'hair' in what: o += [layer(k, '_hairmask', k in ('erik', 'kay', 'orrin', 'harlan')) for k in ('nick', 'dale', 'marcus', 'erik', 'gil', 'thib', 'orrin', 'harlan', 'jun', 'micah', 'swept', 'curly', 'ruth', 'reese', 'joy', 'dana', 'kay')]
    if 'beard' in what: o += [layer('wes', '_jaw', name='B_full'), layer('dale', '_jaw', True, 'B_grey'), layer('thib', '_jaw', name='B_moustache'), layer('nick', '_jaw', name='B_stubble'), layer('luis', '_jaw', name='B_goatee')]
    if o: o = [cv2.resize(q, (420, 420), interpolation=cv2.INTER_AREA) for q in o]; o += [o[0] * 0] * (-len(o) % 6); save(f'{H}/out/layers.jpg', np.concatenate([np.concatenate(o[i:i + 6], 1) for i in range(0, len(o), 6)], 0))
    if 'normals' in what: [normals(k) for k in WHO]
    if 'eyes' in what: eyes()
def line():
    """styles cut from pictures with a fringe get a real hairline (hers and his laid together); run after hair"""
    g, n = (np.asarray(Image.open(f'{H}/tx/L_{k}.png').convert('RGB'))[..., 1].astype(np.float32) / 255 for k in ('ruth', 'nick')); m = cv2.GaussianBlur((np.maximum(g, n) > .35).astype(np.float32), (0, 0), 3); m = np.clip((cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15))) - .25) / .5, 0, 1)
    for k in ('kay', 'dana', 'swept', 'curly', 'reese'): a = np.asarray(Image.open(f'{H}/tx/L_{k}.png').convert('RGB')).astype(np.float32); a[..., 1] *= m; a[..., 2] *= m; Image.fromarray(a.astype(np.uint8)).save(f'{H}/tx/L_{k}.png')
if 'line' in sys.argv: line()
