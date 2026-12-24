#!/usr/bin/env python3
"""Gives a found gun its pictures back at the size its maker painted them:  python3 tools/guns/fine_found.py OLD.glb PICTURES/NAME NEW.glb [--size=4096] [--keep=x0,y0,x1,y1;...]
OLD.glb is our own gun (assets/models/guns-bolt.glb, guns-pistol.glb): shape, moving parts, names and points stay. PICTURES/NAME + _diff_*.jpg, _nor_gl_*.jpg, _arm_*.jpg are those of the same model at Poly Haven (CC0): https://polyhaven.com/a/bolt_action_rifle_7_62 , https://polyhaven.com/a/service_pistol .
--keep: places (0..1 of the picture) that stay as they are in OLD.glb, where marks and names were taken off."""
import glob, io, json, struct, sys, numpy as np
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1])); from cooklib import glb
Image.MAX_IMAGE_PIXELS = None
arg = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--')); size = int(opt.get('size', 4096))
old = glb(arg[0]); m = old.materials[0]; p = m['pbrMetallicRoughness']; tex = lambda i: (lambda t: t.get('source', (t.get('extensions', {}).get('EXT_texture_webp') or {}).get('source')))(old.j['textures'][i])
pic = lambda k: Image.open(glob.glob(arg[1] + f'_{k}_*.jpg')[0]).convert('RGB').resize((size, size), Image.LANCZOS)
col = np.array(pic('diff')); metal = np.asarray(pic('arm').getchannel(2)).copy(); was = old.picture(p['baseColorTexture']['index']).convert('RGB')          # bytes only, worked on in strips: 200 MB, not 3 GB
for k in filter(None, opt.get('keep', '').split(';')):
    x0, y0, x1, y1 = (int(float(v) * size) for v in k.split(',')); f = was.size[0] / size; q = np.asarray(was.crop((int(x0 * f), int(y0 * f), int(x1 * f), int(y1 * f))).resize((x1 - x0, y1 - y0), Image.BICUBIC)).astype(np.float32); h, w = q.shape[:2]; e = 40
    r = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / e, 0, 1).astype(np.float32); a = (r(h)[:, None] * r(w)[None])[..., None]; now = col[y0:y1, x0:x1].astype(np.float32); edge = a[..., 0] < .5; q *= now[edge].mean(0) / np.maximum(q[edge].mean(0), 1); col[y0:y1, x0:x1] = np.clip(now * (1 - a) + q * a, 0, 255)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
# the wood: the painter's rings are orange beside near black. An oiled birch or walnut stock is one brown with grain in it
if 'bolt' in arg[0]:
    G = np.array([.3, .59, .11], np.float32); mid = np.log(.062)
    for y in range(0, size, 256):
        c = lin(col[y:y + 256].astype(np.float32) / 255); mx, mn = c.max(2), c.min(2); wood = (np.clip(((mx - mn) / np.maximum(mx, 1e-3) - .42) / .2, 0, 1) * np.clip((.45 - metal[y:y + 256] / 255.) / .2, 0, 1))[..., None].astype(np.float32)
        l = np.log(np.maximum(c @ G, .004)); l2 = mid + (l - mid) * .42; own = np.exp(l2)[..., None] * np.array([1.36, .90, .54], np.float32); c = c * (1 - wood) + (own * .72 + c * np.exp(l2 - l)[..., None] * .28) * wood; col[y:y + 256] = np.clip(srgb(np.clip(c, 0, 1)) * 255 + .5, 0, 255)
new = {tex(p['baseColorTexture']['index']): (lambda: Image.fromarray(col), 90), tex(m['normalTexture']['index']): (lambda: pic('nor_gl'), 92), tex(p['metallicRoughnessTexture']['index']): (lambda: pic('arm'), 88)}
b = open(arg[0], 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); g = b[28 + n:]; view = {}
for i, im in enumerate(j['images']):
    if i in new: a, q = new[i]; f = io.BytesIO(); a().save(f, 'WEBP', quality=q, method=4); view[im['bufferView']] = f.getvalue(); im['mimeType'] = 'image/webp'
out = b''
for i, v in enumerate(j['bufferViews']):
    e = (v.get('extensions') or {}).get('EXT_meshopt_compression') or (v.get('extensions') or {}).get('KHR_meshopt_compression'); t = e or v
    if (t.get('buffer', 0) != 0): continue
    d = view.get(i) or g[t.get('byteOffset', 0):t.get('byteOffset', 0) + t['byteLength']]; out += b'\0' * (-len(out) % 4); t['byteOffset'] = len(out); t['byteLength'] = len(d); out += d
out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
Path(arg[2]).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(out)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(out), b'BIN\0') + out); print(arg[2], len(out) >> 10, 'KB')
