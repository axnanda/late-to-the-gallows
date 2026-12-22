# Mixes the outpost's own materials from Poly Haven photo textures. Usage: python -I textures.py <downloads/tex> <out>
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
S, O = sys.argv[1] + '/', sys.argv[2] + '/'
load = lambda n: np.asarray(Image.open(S + n + '_1k.jpg').convert('RGB'), dtype=np.float32) / 255
def save(n, a, size=None):
    i = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))
    if size: i = i.resize(size, Image.LANCZOS)
    i.save(O + n + '.png')
lum = lambda a: a @ np.array([.3, .59, .11], np.float32)
def noise(sx, sy, seed, n=1024):
    a = np.random.default_rng(seed).normal(size=(n, n)).astype(np.float32); a = gaussian_filter(a, (sy, sx), mode='wrap'); return a / a.std()
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a * (1 - k[..., None]) + b * k[..., None]

# Barn boards: left half still holds most of its red paint, right half has gone grey.
w = load('brown_planks_03_d'); g = lum(w); grey = g[..., None] * np.array([1.02, .98, .92]) * .55 + w * .42
grain = g - gaussian_filter(g, (30, 6), mode='wrap'); fl = noise(2.2, 26, 3) * .55 + noise(14, 60, 4) * .8 + noise(1, 4, 5) * .35
def paint(cover): return sm(-.25, .35, fl + cover + grain * 7)
def coat(col, cover):
    k = paint(cover); fade = .82 + .1 * noise(20, 90, 6)[..., None] + .05 * noise(1.2, 9, 7)[..., None]; c = np.array(col) * fade * (.55 + 1.05 * g[..., None]); edge = np.clip(gaussian_filter(k, 1.2) - k, 0, 1); return mix(grey, c, k * .93) * (1 - .35 * edge[..., None])
red = coat([.40, .115, .078], .35); bare = coat([.36, .12, .085], -1.75); save('barn_d', np.concatenate([red, bare], 1))
n, a = load('brown_planks_03_n'), load('brown_planks_03_a'); save('barn_n', n); a = a.copy(); a[..., 1] = np.clip(a[..., 1] * .9 + .12, 0, 1); a[..., 2] = 0; save('barn_a', a, (512, 512))
# Clapboard: the green photo repainted as old white lead paint, chips showing grey wood.
c = load('green_rough_planks_d'); sat = c.max(-1) - c.min(-1); L = lum(c); chip = sm(.05, .012, sat) * sm(.35, .6, L); dark = sm(.16, .05, L); white = (np.array([.66, .65, .61]) * (.62 + .9 * gaussian_filter(L, 1.0) / .32 * .42)[..., None]) * (1 - .07 * (noise(60, 40, 8)[..., None].clip(-1, 2)))
wood = np.array([.33, .30, .265]) * (.55 + L * .8)[..., None]; more = sm(1.35, 2.2, noise(18, 2.4, 9) + noise(3, 1, 10) * .5); out = mix(white, wood, np.clip(chip * sm(.1, 1.6, noise(70, 26, 30)) * .8 + more * .7, 0, 1)); out = out * (1 - .75 * dark[..., None]); drip = sm(.6, 2.6, noise(9, 60, 11)); out = mix(out, out * np.array([.86, .83, .76]), drip * .5); save('clap_d', out)
save('clap_n', load('green_rough_planks_n')); a = load('green_rough_planks_a'); a[..., 2] = 0; a[..., 1] = np.clip(a[..., 1] * .8 + .22, 0, 1); save('clap_a', a, (512, 512))
# Barn roof: galvanised corrugated iron, rust creeping down from the laps and the nails.
c = load('corrugated_iron_03_d'); L = lum(c); zinc = L[..., None] * np.array([.98, 1.0, 1.0]) * .95; r = load('rusty_corrugated_iron_d'); r2 = load('rusty_metal_04_d'); rust = r * .5 + lum(r)[..., None] * np.array([.42, .34, .28]) + np.array([.10, .06, .035]) * (.5 + L)[..., None]; rust *= (.75 + .25 * noise(5, 60, 12).clip(-1.5, 1.5))[..., None]
y = np.arange(1024)[:, None] / 1024; k = sm(.15, 2.1, noise(5, 90, 13) * .7 + noise(40, 60, 14) * .8 + noise(1.5, 3, 15) * .25 + .55); save('iron_d', mix(zinc, rust, k * .94)); a = load('corrugated_iron_03_a'); a[..., 1] = a[..., 1] * .55 * (1 - k) + k * .9 + .1; a[..., 2] = (1 - k) * .75; save('iron_a', a, (512, 512)); save('iron_n', load('corrugated_iron_03_n'))
# Shingles, fieldstone, granite, rough timber, hay, mud: small colour corrections only.
c = load('grey_roof_01_d'); save('shingle_d', c * np.array([.86, .84, .82]) + noise(50, 50, 16)[..., None].clip(0, 2) * np.array([.012, .02, .004])); save('shingle_n', load('grey_roof_01_n')); a = load('grey_roof_01_a'); a[..., 2] = 0; save('shingle_a', a, (512, 512))
c = load('rock_wall_08_d'); save('field_d', c * .55 + lum(c)[..., None] * .75); save('field_n', load('rock_wall_08_n')); a = load('rock_wall_08_a'); a[..., 2] = 0; save('field_a', a, (512, 512))
c = load('rock_boulder_dry_d'); L = lum(c); gr = L[..., None] * np.array([.70, .69, .66]) * .92 + c * .1; li = sm(.6, 1.6, noise(9, 9, 17) + noise(2, 2, 18) * .5); gr = mix(gr, np.array([.42, .44, .34]) * (.5 + L)[..., None], li * .45); mo = sm(1.1, 1.9, noise(24, 24, 19) + noise(3, 3, 20) * .4); gr = mix(gr, np.array([.13, .15, .06]) * (.5 + L)[..., None], mo * .7); save('granite_d', gr * .8, (512, 512)); save('granite_n', load('rock_boulder_dry_n'), (512, 512)); a = load('rock_boulder_dry_a'); a[..., 2] = 0; save('granite_a', a, (256, 256))
c = load('rough_wood_d'); save('timber_d', c * .92); save('timber_n', load('rough_wood_n')); a = load('rough_wood_a'); a[..., 2] = 0; save('timber_a', a, (512, 512))
c = load('reed_roof_04_d')[80:1000, 40:1000]; c = np.asarray(Image.fromarray((c * 255).astype('u1')).resize((512, 512), Image.LANCZOS)) / 255.; save('hay_d', c * np.array([.86, .82, .72])); save('hay_n', load('reed_roof_04_n')[80:1000, 40:1000], (512, 512)); a = load('reed_roof_04_a')[80:1000, 40:1000]; a[..., 2] = 0; save('hay_a', a, (256, 256))
c = load('brown_mud_03_d'); save('mud_d', c * .82); save('mud_n', load('brown_mud_03_n')); a = load('brown_mud_03_a'); save('mud_a', a, (512, 512))
# Painted steel: neutral, so the model's vertex colours decide the paint; chips and rust stay.
c = load('green_metal_rust_d'); L = lum(c); base = gaussian_filter(L, 60, mode='wrap'); f = L / base; hue = c[..., 1] - c[..., 0]; bare_ = sm(.045, -.01, hue); st = sm(1.0, 2.2, noise(2.5, 60, 21)); wear = sm(2.3, 2.9, noise(5, 9, 22) + noise(1.3, 1.3, 23) * .55 + noise(60, 60, 24) * .4); p = (.78 * f[..., None]) * np.ones(3); p *= (1 - .10 * st)[..., None]; dirt = sm(.0, 2., noise(40, 30, 25)); p = mix(p, p * np.array([.80, .74, .64]), dirt * .6); ru = np.array([.30, .145, .07]) * (.6 + .6 * f)[..., None]; k = np.clip(bare_ + wear, 0, 1); p = mix(p, ru, k * .9); save('paint_d', p); save('paint_n', load('green_metal_rust_n')); a = load('green_metal_rust_a'); a[..., 1] = np.clip(.52 + .22 * dirt + .1 * noise(3, 3, 26) * .4 + .3 * k, .3, 1); a[..., 2] = .0; save('paint_a', a, (512, 512))
# Dull galvanised or gunmetal steel: same map, metallic.
a = a.copy(); a[..., 1] = np.clip(.42 + .16 * dirt + .05 * noise(2, 30, 27) + .4 * k, .3, 1); a[..., 2] = 1 - k * .9; save('steel_a', a, (512, 512))
print('ok')
# Chain-link: 6 x 6 diamonds, wires passing over and under, with a soft shaded edge.
n = 768; y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n * 6; best = np.zeros((n, n)); col = np.zeros((n, n, 3)); 
for s in (1, -1):
    d = (x + s * y) % 1; d = np.minimum(d, 1 - d) * .7071; w = .032; h = np.sqrt(np.clip(1 - (d / w) ** 2, 0, 1)); over = h + .4 * np.sin((x - s * y) * np.pi) * s * (h > 0); k = (h > 0) & (over > best); side = ((x + s * y) % 1 > .5) * 1.; sh = .30 + .42 * h + .16 * side * (h > 0); col[k] = (sh[..., None] * np.array([.93, .95, .97]))[k]; best = np.where(k, over + .01, best)
al = (best > 0).astype(np.float32); al = gaussian_filter(al, .6, mode='wrap'); bg = np.array([.45, .46, .47]); col = np.where(best[..., None] > 0, col, bg); r = noise(40, 40, 31, n); col = col * (1 - .35 * sm(.4, 1.6, r))[..., None] + np.array([.12, .05, .0]) * sm(.6, 1.6, r)[..., None]
Image.fromarray((np.clip(np.dstack([col, al]), 0, 1) * 255).astype('u1')).resize((512, 512), Image.LANCZOS).save(O + 'wire_d.png')
