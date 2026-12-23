"""The skins of the ground: twelve scans (data/land/tex, graded by tools/export/land_tex.py) and the crowns of far woods, as two stacks of pictures; and four kinds of soft noise in one small picture that repeats."""
import os, sys, struct, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf, cooklib as ck
S = int(os.environ.get('LAND_TEX', 1024)); N = 13
def layer(k, assets, data):
    if k == 12:
        g = os.path.join(assets, 'tex', 'g9_'); c = Image.open(g + 'c.jpg').convert('RGB').resize((S, S), Image.LANCZOS); m = np.asarray(Image.open(g + 'n.jpg').convert('RGB').resize((S, S), Image.LANCZOS)); return np.dstack([np.asarray(c), np.full((S, S), 240, 'u1')]), np.dstack([m, np.full((S, S), 255, 'u1')])
    d = os.path.join(data, 'land', 'tex', f'{k:02d}_'); c = Image.open(d + 'c.webp').convert('RGB'); m = Image.open(d + 'm.webp').convert('L'); q = m.width // 2; part = lambda x, y: np.asarray(m.crop((x * q, y * q, x * q + q, y * q + q)).resize((S, S), Image.LANCZOS) if q != S else m.crop((x * q, y * q, x * q + q, y * q + q)))
    c = np.asarray(c.resize((S, S), Image.LANCZOS) if c.width != S else c); return np.dstack([c, part(1, 1)]), np.dstack([part(0, 0), part(1, 0), part(0, 1), np.full((S, S), 255, 'u1')])
def move(out, *names):                                               # ground/, not tex/: land_draw.cpp loads these itself, all layers at once; res.cpp takes everything in tex/
    os.makedirs(os.path.join(out, 'ground'), exist_ok=True); [os.replace(os.path.join(out, 'tex', n + '.lft'), os.path.join(out, 'ground', n + '.lft')) for n in names]
def jobs(assets): return ['color', 'relief', 'noise']
def one(name, out, assets, data):
    if name == 'noise': p = os.path.join(out, 'tex'); os.makedirs(p, exist_ok=True); noise(p); return move(out, 'land.noise')
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as ex: a = list(ex.map(lambda k: layer(k, assets, data)[name == 'relief'], range(N)))
    ck.texture(out, 'land.' + name, a, 'color' if name == 'color' else 'plain', quality=0); return move(out, 'land.' + name)
def cook(out, assets, data): return [one(n, out, assets, data) for n in jobs(assets)]
def noise(p, n=256):
    g = np.random.default_rng(20311); f = np.fft.fftfreq(n) * n; k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1; out = []
    for lo, hi, slope in ((2, 24, 1.6), (3, 48, 1.5), (3, 90, 1.25), (0, 0, 0)):
        if hi: a = np.fft.ifft2(np.fft.fft2(g.normal(size=(n, n))) * k ** -slope * (k >= lo) * np.exp(-(k / hi) ** 2)).real; a = np.clip(.5 + a / a.std() * .19, 0, 1)
        else: a = g.random((n, n))
        out.append(a)
    m = lf.mip_chain(np.dstack(out)); lf.write_texture(os.path.join(p, 'land.noise.lft'), 'RGBA8', n, n, b''.join((np.clip(x, 0, 1) * 255 + .5).astype('u1').tobytes() for x in m), 1, len(m)); return 'noise'
if __name__ == '__main__': a = sys.argv; print(cook(a[1], a[2], a[3]))
