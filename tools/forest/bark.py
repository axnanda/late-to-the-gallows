# Packs the eight bark scans into one strip (a texture array at run time): paper birch, maple, white pine, hemlock and spruce, dead wood, beech, yellow birch, oak.
# python bark.py <scratch> <ez-tree folder> <out folder>
import sys, json, subprocess, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
B, E, O = sys.argv[1:4]; os.makedirs(f'{B}/bark', exist_ok=True)
def get(n, key):
    f = f'{B}/bark/{n}_{key}.jpg'
    if not os.path.exists(f):
        j = f'{B}/api/{n}.json'
        if not os.path.exists(j): subprocess.run(['curl', '-sf', f'https://api.polyhaven.com/files/{n}', '-o', j], check=True)
        subprocess.run(['curl', '-sf', json.load(open(j))[key]['2k']['jpg']['url'], '-o', f], check=True)
    return Image.open(f).convert('RGB')
def tone(im, mean, sat, con=1.0, flat=.5):     # even out broad light, set mean colour (sRGB) and saturation
    a = np.asarray(im.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255; l = a @ [.3, .59, .11]; b = gaussian_filter(l, 160, mode='wrap'); a = a * (1 - flat + flat * l.mean() / b)[..., None]
    l = (a @ [.3, .59, .11])[..., None]; a = l + (a - l) * sat; m = a.mean((0, 1)); return np.clip((a / m - 1) * con + 1, 0, 9) * np.array(mean) / 255
L = [(tone(Image.open(f'{E}/birch_color_1k.jpg').convert('RGB'), (190, 184, 176), .8, 1.05, .3), Image.open(f'{E}/birch_normal_1k.jpg').convert('RGB')),            # 1 paper birch
     (tone(get('bark_brown_02', 'Diffuse'), (108, 102, 93), .5, 1.05), get('bark_brown_02', 'nor_gl')),       # 2 maple
     (tone(get('pine_bark', 'Diffuse'), (92, 82, 73), .5, 1.1), get('pine_bark', 'nor_gl')),                   # 3 white pine
     (tone(get('bark_brown_01', 'Diffuse'), (84, 73, 63), .55, 1.05), get('bark_brown_01', 'nor_gl')),         # 4 hemlock, spruce, fir
     (tone(get('bark_willow_02', 'Diffuse'), (132, 126, 118), .35, 1.0), get('bark_willow_02', 'nor_gl')),     # 5 dead, bare wood
     (tone(get('japanese_sycamore', 'Diffuse'), (134, 133, 126), .42, .72, .5), get('japanese_sycamore', 'nor_gl')),   # 6 beech: smooth, pale, blotched
     (tone(get('sakura_bark', 'Diffuse'), (128, 109, 84), 1.05, 1.15, .5), get('sakura_bark', 'nor_gl')),      # 7 yellow birch: bronze, peeling round the trunk
     (tone(get('tree_bark_03', 'Diffuse'), (106, 101, 92), .38, 1.0, .6), get('tree_bark_03', 'nor_gl'))]      # 8 oak, ash, old maple: deep ridges
Image.fromarray((np.clip(np.vstack([c for c, _ in L]), 0, 1) * 255).astype(np.uint8)).save(f'{O}/forest-bark2.webp', quality=80, method=6)
Image.fromarray(np.vstack([np.asarray(n.convert('RGB').resize((512, 512), Image.LANCZOS)) for _, n in L])).save(f'{O}/forest-bark2-n.webp', quality=84, method=6)
