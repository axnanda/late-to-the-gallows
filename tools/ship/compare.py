#!/usr/bin/env python3
"""compare.py GAME PACKAGE REPORT.json OUT.png name[@x,y] ...   pieces of pictures at twice their size: what the game has, what the package has, and the difference four times as strong. Prints sizes and dB.
Normal maps are shown as a lit surface (that is how they are seen)."""
import sys, json, io, zlib
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
game, pack, rep, out = sys.argv[1:5]; T = json.load(open(rep))['table']; S = 200
def lit(a):
    n = a[..., :2].astype(np.float32) / 127.5 - 1; z = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1)); l = np.array([.5, .45, .74]); v = np.clip(n[..., 0] * l[0] + n[..., 1] * l[1] + z * l[2], 0, 1); return (np.stack([v] * 3, -1) * 235).astype(np.uint8)
rows = []
for q in sys.argv[5:]:
    name, _, at = q.partition('@'); t = next(t for t in T if t['from'].endswith(name)); raw = open(f"{pack}/{t['name']}", 'rb').read(); b = zlib.decompress(raw, -15) if t['name'].endswith('.z.bin') else raw
    A = Image.open(f"{game}/{t['from']}"); B = Image.open(io.BytesIO(b)); w, h = B.size; k = A.size[0] / w
    if A.size != B.size: A = A.resize(B.size, Image.LANCZOS)
    x, y = [int(v) for v in at.split(',')] if at else (w // 3, h // 3 if h < 2 * w else w // 3); mode = 'RGBA' if 'A' in A.getbands() else 'RGB'; A = np.asarray(A.convert(mode)); B = np.asarray(B.convert(mode))
    m = A[..., 3] > 8 if mode == 'RGBA' else np.ones(A.shape[:2], bool); d = (A[..., :3].astype(np.float32) - B[..., :3]) ** 2; db = 10 * np.log10(65025 / max(d[m].mean(), 1e-6)); al = '' if mode == 'RGB' else ' alpha %.1f dB' % (10 * np.log10(65025 / max(((A[..., 3].astype(np.float32) - B[..., 3]) ** 2).mean(), 1e-6)))
    print(f"{name:28s} {w}x{h} {t['was'] / 1e3:7.0f}K -> {t['now'] / 1e3:6.0f}K  {db:.1f} dB{al}  {'same file' if t['was'] == t['now'] else ''}")
    a, b = A[y:y + S, x:x + S], B[y:y + S, x:x + S]; f = (lambda c: lit(c)) if '_n.' in name or '-n.' in name or 'normal' in name else (lambda c: c[..., :3] if mode == 'RGB' else (c[..., :3] * (c[..., 3:] / 255) + np.array([200, 90, 200]) * (1 - c[..., 3:] / 255)).astype(np.uint8))
    a, b = f(a), f(b); rows.append((name, [a, b, np.clip(128 + (b.astype(int) - a) * 4, 0, 255).astype(np.uint8)]))
n = (len(rows) + 1) // 2; im = Image.new('RGB', (2 * (3 * 2 * S + 12), n * (2 * S + 18))); D = ImageDraw.Draw(im)
for i, (name, c) in enumerate(rows):
    X, Y = i % 2 * (6 * S + 12), i // 2 * (2 * S + 18); D.text((X + 4, Y + 2), name + ':  game | package | difference x4', fill=(255, 255, 255))
    for j, p in enumerate(c): im.paste(Image.fromarray(p).resize((p.shape[1] * 2, p.shape[0] * 2), Image.NEAREST), (X + j * 2 * S, Y + 16))
im.save(out)
