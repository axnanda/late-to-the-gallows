#!/usr/bin/env python3
"""The interface's files: font atlas (BC4 with small copies), the still of the hill, the paper map, credits.  def cook(out_folder, assets, data) writes them; run alone it makes the pack: cook_ui.py OUT.pack ASSETS DATA"""
import os, sys, struct, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import lf
try: import etcpak
except ImportError:
    sys.path.append(os.path.join(os.environ.get('NX', ''), 'py/ui'))
    try: import etcpak
    except ImportError: etcpak = None
def bc4(a):
    """one channel, 8 values between the ends of each block: enough for distances and quick with numpy alone"""
    h, w = a.shape; b = a.reshape(h // 4, 4, w // 4, 4).transpose(0, 2, 1, 3).reshape(-1, 16).astype(np.int32); hi, lo = b.max(1), b.min(1); d = np.maximum(hi - lo, 1)[:, None]; t = ((hi[:, None] - b) * 7 + d // 2) // d; code = np.where(t == 0, 0, np.where(t == 7, 1, t + 1)).astype(np.uint64); code[hi == lo] = 0
    bits = np.zeros(len(b), np.uint64)
    for i in range(16): bits |= code[:, i] << np.uint64(3 * i)
    out = np.zeros((len(b), 8), np.uint8); out[:, 0] = hi; out[:, 1] = lo
    for i in range(6): out[:, 2 + i] = (bits >> np.uint64(8 * i)) & np.uint64(255)
    return out.tobytes()
def write_colour(path, img, mips=1):
    """RGB(A) picture, sRGB; sizes multiples of 4 in every step that is written"""
    a = np.asarray(img.convert('RGBA'), np.float32) / 255; steps = lf.mip_chain(a, srgb=True)[:mips]; data = b''
    for s in steps:
        q = np.clip(np.round(s * 255), 0, 255).astype(np.uint8); h, w = q.shape[:2]; data += etcpak.compress_bc7(q.tobytes(), w, h) if etcpak else q.tobytes()
    lf.write_texture(path, 'BC7s' if etcpak else 'RGBA8s', img.width, img.height, data, mips=len(steps))
def cook(out, assets, data):
    o = os.path.join(out, 'ui'); os.makedirs(o, exist_ok=True); f = np.asarray(Image.open(f'{data}/ui/font.png')).astype(np.float32); m, d = [f], b''
    while len(m) < 4: p = m[-1]; m.append(p.reshape(p.shape[0] // 2, 2, p.shape[1] // 2, 2).mean((1, 3)))
    for a in m: d += bc4(np.round(a).astype(np.uint8))
    lf.write_texture(f'{o}/font.lft', 'BC4', f.shape[1], f.shape[0], d, mips=len(m)); open(f'{o}/font.bin', 'wb').write(open(f'{data}/ui/font.bin', 'rb').read())
    still = f'{data}/ui/hill.jpg' if os.path.exists(f'{data}/ui/hill.jpg') else f'{assets}/ui/hill.jpg'; write_colour(f'{o}/hill.lft', Image.open(still))
    for n in ('map.jpg', 'map.png'):
        if os.path.exists(f'{data}/ui/{n}'): write_colour(f'{o}/map.lft', Image.open(f'{data}/ui/{n}'), 4)
    for n in ('credits.txt', 'licences.txt', 'map.txt'):
        if os.path.exists(f'{data}/ui/{n}'): open(f'{o}/{n}', 'wb').write(open(f'{data}/ui/{n}', 'rb').read())
if __name__ == '__main__':
    import tempfile, subprocess
    with tempfile.TemporaryDirectory() as t: cook(t, sys.argv[2], sys.argv[3]); subprocess.check_call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pack.py'), sys.argv[1], t])
