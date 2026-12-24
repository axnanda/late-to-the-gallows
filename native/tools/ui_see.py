#!/usr/bin/env python3
"""Draws what the interface sent, without a chip:  livefree --nogpu --see=8 --press=A,A,RB ...  writes see-00008.quads;  ui_see.py OUT.png FILE.quads ... [--behind=picture.jpg] [--wide=640] [--cols=3]  makes one sheet. The same rules as shaders/ui.ps.hlsl."""
import sys, os, struct, numpy as np
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__)); data = os.path.join(here, '..', 'data', 'ui')
font = np.asarray(Image.open(f'{data}/font.png')).astype(np.float32) / 255; chain = [font]
while len(chain) < 4: p = chain[-1]; chain.append(p.reshape(p.shape[0] // 2, 2, p.shape[1] // 2, 2).mean((1, 3)))
cache = {}
def pic(n):
    if n not in cache:
        f = f'{data}/{n}.jpg'; f = next((p for p in (f, os.path.join(here, '..', '..', 'assets', 'ui', n + '.jpg'), os.path.join(os.environ.get('OLD', ''), 'assets/ui', n + '.jpg')) if os.path.exists(p)), f); cache[n] = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255 if os.path.exists(f) else np.full((4, 4, 3), .5, np.float32)
    return cache[n]
def arms():                                                                 # the outlines of src/ui/arms.inc, put together as src/ui/arms.cpp does it: how much is covered
    import re; ABC = {c: i for i, c in enumerate([chr(k) for k in range(35, 126) if chr(k) not in '\\"?~'])}; t = open(os.path.join(here, '..', 'src', 'ui', 'arms.inc')).read(); cells = []
    for m in re.finditer(r'\{"(\w+)",((?:\s*"[^"]*")+)\}', t):
        o, on = [], 0
        for c in ''.join(re.findall(r'"([^"]*)"', m[2])): o += [on] * (88 if c == '~' else ABC[c]); on = on if c == '~' else 1 - on
        cells.append(np.array((o + [0] * 49152)[:49152], np.float32).reshape(64, 2, 192, 2).mean((1, 3)))
    cells += [cells[0] * 0] * (-len(cells) % 4); return np.concatenate([np.concatenate(cells[i:i + 4], 1) for i in range(0, len(cells), 4)])
def tap(a, u, v):
    h, w = a.shape[:2]; x = np.clip(u * w - .5, 0, w - 1.001); y = np.clip(v * h - .5, 0, h - 1.001); i = x.astype(int); j = y.astype(int); fx, fy = x - i, y - j; k = min(1, h - 1), min(1, w - 1)
    if a.ndim == 3: fx, fy = fx[..., None], fy[..., None]
    return (a[j, i] * (1 - fx) + a[j, i + k[1]] * fx) * (1 - fy) + (a[j + k[0], i] * (1 - fx) + a[j + k[0], i + k[1]] * fx) * fy
sat = lambda x: np.clip(x, 0, 1)
def rnd(mx, my, hx, hy, r): qx, qy = np.abs(mx) - hx + r, np.abs(my) - hy + r; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def draw(path, behind=None):
    b = open(path, 'rb').read(); assert b[:4] == b'LFQ1'; W, H, n, np_ = struct.unpack('4I', b[4:20]); at = 20; names = {}
    for _ in range(np_): t = b[at:at + 40].split(b'\0')[0].decode(); names[struct.unpack('I', b[at + 40:at + 44])[0]] = t; at += 44
    out = np.full((H, W, 3), (.30, .33, .30), np.float32)
    if behind: out[:] = np.asarray(Image.open(behind).convert('RGB').resize((W, H))).astype(np.float32) / 255
    for k in range(n):
        q = b[at + k * 64:at + k * 64 + 64]; bx = struct.unpack('4f', q[:16]); uv = struct.unpack('4f', q[16:32]); c0 = np.frombuffer(q[32:36], np.uint8) / 255.; c1 = np.frombuffer(q[36:40], np.uint8) / 255.; kt, = struct.unpack('I', q[40:44]); p = struct.unpack('3f', q[44:56]); cl = struct.unpack('4H', q[56:64]); kind, tex = kt >> 24, kt & 0xffffff
        if kind == 4: g = p[0] + 2; x0, x1, y0, y1 = min(bx[0], bx[2]) - g, max(bx[0], bx[2]) + g, min(bx[1], bx[3]) - g, max(bx[1], bx[3]) + g
        else: g = p[1] * 2.5 if kind == 6 else 1; x0, y0, x1, y1 = bx[0] - g, bx[1] - g, bx[0] + bx[2] + g, bx[1] + bx[3] + g
        x0, y0, x1, y1 = max(0, int(x0), cl[0]), max(0, int(y0), cl[1]), min(W, int(np.ceil(x1)), cl[2]), min(H, int(np.ceil(y1)), cl[3])
        if x1 <= x0 or y1 <= y0: continue
        x, y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); hx, hy = bx[2] * .5, bx[3] * .5; mx, my = x - bx[0] - hx, y - bx[1] - hy; col = np.broadcast_to(c0[:3], x.shape + (3,)); al = np.full(x.shape, c0[3])
        if kind == 2:
            s = (uv[2] - uv[0]) * font.shape[1] / max(bx[2], 1e-3); l = int(np.clip(round(np.log2(max(s, 1))), 0, 3)); d = tap(chain[l], uv[0] + (uv[2] - uv[0]) * (x - bx[0]) / bx[2], uv[1] + (uv[3] - uv[1]) * (y - bx[1]) / bx[3]) - .5; a = sat(d * p[1] + .5 + p[0])
        elif kind == 0:
            if p[1] > 0: t = sat((x - bx[0]) / bx[2] if p[1] == 1 else (y - bx[1]) / bx[3]); t = (t * t * (3 - 2 * t))[..., None]; m = c0 * (1 - t) + c1 * t; col, al = m[..., :3], m[..., 3]
            a = sat(.5 - rnd(mx, my, hx, hy, p[0]))
        elif kind == 1: d = rnd(mx, my, hx, hy, p[0]); a = sat(.5 - d) * sat(d + p[1] + .5)
        elif kind == 3 and names.get(tex) == 'arms': cache.setdefault('arms', arms()) if 'arms' not in cache else 0; a = tap(cache['arms'], uv[0] + (uv[2] - uv[0]) * (x - bx[0]) / bx[2], uv[1] + (uv[3] - uv[1]) * (y - bx[1]) / bx[3])
        elif kind == 3: col = tap(pic(names.get(tex, '')), uv[0] + (uv[2] - uv[0]) * (x - bx[0]) / bx[2], uv[1] + (uv[3] - uv[1]) * (y - bx[1]) / bx[3]) * c0[:3]; a = sat(.5 - rnd(mx, my, hx, hy, p[0]))
        elif kind == 4:
            dx, dy = bx[2] - bx[0], bx[3] - bx[1]; L = max(np.hypot(dx, dy), 1e-4); dx /= L; dy /= L; rx, ry = x - bx[0], y - bx[1]; t = rx * dx + ry * dy; c = np.clip(t, 0, L); a = sat(p[0] + .5 - np.hypot(rx - dx * c, ry - dy * c))
            if p[1] > 0: s = np.fmod(np.maximum(t, 0), p[1] + p[2]); a = a * sat(p[1] - s + .5) * sat(s + .5)
        elif kind == 5:
            rx, ry = x - uv[0], y - uv[1]; l = np.hypot(rx, ry); g = np.arctan2(ry, rx) - p[0]; g = np.abs(g - 2 * np.pi * np.round(g / (2 * np.pi))); a = sat(uv[3] + .5 - np.abs(l - uv[2])) * sat((p[1] - g) * l + .5)
            if p[2] > 0: t = sat((p[1] - g) / p[2]); a = a * t * t * (3 - 2 * t)
        else: d = rnd(mx, my, hx, hy, p[0]); t = sat((d + p[1]) / (p[1] * 3.2)); a = (1 - t * t * (3 - 2 * t)) ** 2
        a = sat(al * a)[..., None]; out[y0:y1, x0:x1] = out[y0:y1, x0:x1] * (1 - a) + col * a
    return Image.fromarray((sat(out) * 255 + .5).astype(np.uint8)), n
if __name__ == '__main__':
    o = {a[2:].split('=')[0]: a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--')}; f = [a for a in sys.argv[1:] if not a.startswith('--')]; wide, cols = int(o.get('wide', 960)), int(o.get('cols', 2)); ims = [draw(p, o.get('behind')) for p in f[1:]]; w, h = ims[0][0].size; hh = round(wide * h / w); s = Image.new('RGB', (wide * min(cols, len(ims)), hh * ((len(ims) + cols - 1) // cols)))
    for i, (im, n) in enumerate(ims): s.paste(im.resize((wide, hh), Image.LANCZOS), (i % cols * wide, i // cols * hh)); print(f[1 + i], n, 'quads')
    s.save(f[0])
