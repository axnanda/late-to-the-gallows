#!/usr/bin/env python3
"""pic.py IN OUT '{"avif": 64, "full": true, "a": 30, "size": 2048}'   one picture, made smaller (needs Pillow 11.3 or newer, with AVIF).
avif: quality 0..100, full: colour at full size (normals, masks), a: 0..63 how coarse the alpha may be (0 exact), size: longest side; webp: quality, alpha: quality of its alpha."""
import sys, json
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, dst, o = sys.argv[1], sys.argv[2], json.loads(sys.argv[3]); im = Image.open(src); im.load()
if im.mode not in ('RGB', 'RGBA', 'L'): im = im.convert('RGBA' if 'transparency' in im.info else 'RGB')
if o.get('size') and max(im.size) > o['size']:
    k = o['size'] / max(im.size); im = im.resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS)
if 'avif' in o:
    kw = dict(quality=o['avif'], subsampling='4:4:4' if o.get('full') else '4:2:0', speed=o.get('speed', 8), codec='aom', max_threads=3, range='full')
    if im.mode == 'RGBA': kw['advanced'] = {'a:end-usage': 'q', 'a:cq-level': str(o.get('a', 20))}
    im.save(dst, 'AVIF', **kw)
else: im.save(dst, 'WEBP', quality=o['webp'], method=6, exact=True, **({'alpha_quality': o.get('alpha', 95)} if im.mode == 'RGBA' else {}))
