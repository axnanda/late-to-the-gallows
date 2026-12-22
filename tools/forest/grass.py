# Ground plant atlas (2048 x 2048): fern fronds, single grass blades bleached to October straw, and whole tuft cards baked from those blades.
# python grass.py <scratch> <repo>
import bpy, sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
B, R = sys.argv[1:3]; S = 2048; rng = np.random.default_rng(5)
def load(n, box=None, size=(1024, 1024)):
    d = Image.open(f'{B}/lib/{n}_Diffuse.jpg').convert('RGB'); a = Image.fromarray((np.asarray(Image.open(f'{B}/lib/{n}_Alpha.png')).astype(np.float32) / 257).astype(np.uint8))
    if box: d, a = d.crop(box), a.crop(box)
    return np.dstack([np.asarray(d.resize(size, Image.LANCZOS)), np.asarray(a.resize(size, Image.LANCZOS))]).astype(np.float32) / 255
def bleed(c, w):
    k = w > .55; out = np.where(k[..., None], c, 0); m = k.astype(np.float32)
    for r in (1.2, 3, 8, 24): g = gaussian_filter(m, r); f = np.dstack([gaussian_filter(out[..., i] * m, r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; n = (m < .5) & (g > 1e-3); out = np.where(n[..., None], f, out); m = np.maximum(m, n)
    return out
A = np.zeros((S, S, 4), np.float32)
f = load('fern_02'); A[:1024, :1024] = np.dstack([bleed(f[..., :3], f[..., 3]), f[..., 3]])
g = load('grass_medium_02'); l = (g[..., :3] @ [.3, .59, .11])[..., None]; m = l[g[..., 3] > .6].mean(); y = np.linspace(0, 1, 1024)[:, None, None]
straw = np.array([.73, .63, .455]) * (.45 + .55 * l / m); keep = g[..., :3] * np.array([1.05, 1.0, .85]); c = np.clip(straw * .82 + keep * .18, 0, 1); A[:1024, 1024:] = np.dstack([bleed(c, g[..., 3]), g[..., 3]])
s = load('grass_medium_01', (1660, 20, 2048, 1140), (388, 1120)); l = s[..., :3].mean(-1, keepdims=True)
Image.fromarray((np.clip(A[:1024, 1024:], 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{B}/blades.png')
# blades in the sheet, as fractions of its size: x0, y0, x1, y1
BL = [(20, 10, 112, 615), (95, 105, 192, 520), (232, 148, 262, 465), (290, 38, 392, 488), (352, 285, 405, 515), (430, 108, 528, 572), (508, 167, 546, 397), (555, 15, 630, 638)]; BL = np.array(BL) / 640
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 64; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; sc.render.resolution_x = sc.render.resolution_y = 512
mat = bpy.data.materials.new('m'); mat.use_nodes = True; N = mat.node_tree.nodes; N.clear(); L = mat.node_tree.links; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{B}/blades.png'); vc = N.new('ShaderNodeVertexColor'); vc.layer_name = 'c'; mu = N.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY'; em = N.new('ShaderNodeEmission'); tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader'); o = N.new('ShaderNodeOutputMaterial')
L.new(t.outputs[0], mu.inputs[0]); L.new(vc.outputs[0], mu.inputs[1]); L.new(mu.outputs[0], em.inputs[0]); L.new(t.outputs[1], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
def tuft(seed, n, H, spread, lean, tint):      # n blades rooted in a clump, fanning and bending over
    r = np.random.default_rng(seed); P = []; U = []; C = []; T = []; k = 7
    for i in range(n):
        x0, y0, x1, y1 = BL[r.integers(len(BL))]; h = H * r.uniform(.45, 1.05); w = h * (x1 - x0) / (y1 - y0) * r.uniform(.22, .46) * r.choice([-1, 1]); b = np.array([r.normal(0, spread), 0, r.normal(0, .12)]); d = np.array([r.normal(0, lean) + b[0] * .5, 1, r.normal(0, .2)]); bend = r.normal(0, .35) + d[0] * .9; col = np.array(tint) * r.uniform(.7, 1.15) * np.array([1, r.uniform(.93, 1.03), r.uniform(.8, 1.05)]); z = .75 + .25 * np.clip(b[2] * 5 + .5, 0, 1); o0 = len(P); p = b.copy()
        for j in range(k):
            v = j / (k - 1); dd = d + np.array([bend, -abs(bend) * .8, 0]) * v * v * 1.3; dd /= np.linalg.norm(dd)
            if j: p = p + dd * h / (k - 1)
            sd = np.array([dd[1], -dd[0], 0]) * w / 2; P += [p - sd, p + sd]; U += [(x0, 1 - (y1 + (y0 - y1) * v)), (x1, 1 - (y1 + (y0 - y1) * v))]; C += [np.r_[col * z * (.30 + .70 * min(1, v * 2.6 + .05)), 1]] * 2
            if j: a = o0 + j * 2 - 2; T += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    return P, U, C, T
CARD = [(1, 300, .95, .17, .15, (1, .97, .90)), (2, 210, .9, .16, .24, (.98, .93, .84)), (3, 380, .52, .21, .3, (.98, 1.0, .82)), (4, 170, .96, .12, .1, (1.05, 1, .92))]
for i, (seed, n, H, sp, le, ti) in enumerate(CARD):
    P, U, C, T = tuft(seed, n, H, sp, le, ti); me = bpy.data.meshes.new('t'); me.from_pydata([tuple(p) for p in P], [], T); me.uv_layers.new(name='u').data.foreach_set('uv', np.array([U[v] for t in T for v in t], np.float32).ravel()); a = me.attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array(C, np.float32).ravel()); me.materials.append(mat); ob = bpy.data.objects.new('t', me); sc.collection.objects.link(ob)
    cam.data.ortho_scale = 1.0; cam.location = (0, .495, 5); sc.render.filepath = f'{B}/tuft.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'; q = np.empty(512 * 512 * 4, np.float32); im.pixels.foreach_get(q); q = q.reshape(512, 512, 4)[::-1]; bpy.data.images.remove(im); bpy.data.objects.remove(ob)
    al = np.clip(q[..., 3], 0, 1); rgb = q[..., :3] / np.maximum(q[..., 3:], 1e-3); rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055); e = np.minimum(np.arange(512), np.arange(512)[::-1])[None]; al = al * np.clip((e - 3) / 6, 0, 1); al[:6] = 0; A[1024:1536, i * 512:i * 512 + 512] = np.dstack([bleed(np.clip(rgb, 0, 1), al), al])
A[1536:1536 + 512, :177] = np.asarray(Image.fromarray((np.dstack([np.clip(np.array([.78, .66, .46]) * (.4 + .9 * l), 0, 1), s[..., 3]]) * 255).astype(np.uint8), 'RGBA').resize((177, 512), Image.LANCZOS)) / 255
Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{R}/assets/tex/forest-ground.webp', quality=86, alpha_quality=80, method=6, exact=True)
