# Blender side: turn built meshes into objects, bake soft shadowing into vertex colours, simulate cloth, write glb.
import bpy, numpy as np, math, os
from PIL import Image, ImageDraw, ImageFont
V = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], -1)                    # game (x, y up, z) to Blender (x, y, z up)
def decals(tx):
    # one 1024x512 sheet of stencils and stickers; returns uv boxes
    W, H = 1024, 512; I = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(I); F = lambda s, b=True: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if b else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', s); D = {}
    def put(n, x, y, w, h): D[n] = (x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H, w / h)
    wh = (205, 200, 188, 235); d.text((14, 6), 'WARDEN', font=F(92), fill=wh); d.text((18, 108), 'AUTONOMOUS SITE SECURITY', font=F(27), fill=wh); put('warden', 0, 0, 480, 150)
    for x in (113, 196, 275, 352): d.rectangle([x, 20, x + 5, 98], fill=(0, 0, 0, 0))                   # stencil bridges
    x, y = 500, 0; d.rounded_rectangle([x, y, x + 250, y + 200], 10, fill=(196, 190, 176, 255)); d.rectangle([x + 8, y + 8, x + 242, y + 62], fill=(150, 26, 20, 255)); d.text((x + 34, y + 12), 'DANGER', font=F(42), fill=(235, 230, 220, 255)); d.multiline_text((x + 18, y + 72), 'MACHINES ON DUTY\nNO HUMAN CHECKS\nTURN BACK', font=F(20), fill=(24, 24, 24, 255), spacing=12); put('keepout', x, y, 250, 200)
    x, y = 770, 0; d.polygon([(x + 100, y + 6), (x + 194, y + 172), (x + 6, y + 172)], fill=(222, 170, 20, 255), outline=(20, 20, 20, 255), width=9); d.polygon([(x + 112, y + 48), (x + 78, y + 108), (x + 98, y + 108), (x + 86, y + 154), (x + 126, y + 90), (x + 104, y + 90)], fill=(20, 20, 20, 255)); put('volt', x, y, 200, 180)
    x, y = 0, 170; d.text((x + 8, y + 8), 'W-07', font=F(72), fill=wh); d.text((x + 10, y + 92), 'NODE 7  /  VALLEY', font=F(24), fill=wh); put('unit', x, y, 260, 130)
    x, y = 280, 170; r = np.random.default_rng(3); d.rectangle([x, y, x + 180, y + 180], fill=(214, 210, 200, 255)); 
    for i in range(8):
        for j in range(8):
            if i in (0, 7) or j in (0, 7) or r.random() < .5: d.rectangle([x + 10 + i * 20, y + 10 + j * 20, x + 29 + i * 20, y + 29 + j * 20], fill=(18, 18, 18, 255))
    put('fid', x, y, 180, 180)
    x, y = 480, 220; d.polygon([(x + 60, y), (x + 140, y), (x + 200, y + 60), (x + 200, y + 140), (x + 140, y + 200), (x + 60, y + 200), (x, y + 140), (x, y + 60)], fill=(160, 24, 18, 255), outline=(225, 220, 210, 255), width=7); d.text((x + 28, y + 70), 'STOP', font=F(54), fill=(232, 228, 218, 255)); put('stop', x, y, 201, 201)
    x, y = 700, 200; d.polygon([(x + 90, y + 6), (x + 174, y + 154), (x + 6, y + 154)], fill=(222, 170, 20, 255), outline=(20, 20, 20, 255), width=8); 
    for k in range(3): d.line([(x + 62 + k * 27 + 6 * math.sin(t / 5), y + 76 + t) for t in range(0, 54, 2)], fill=(20, 20, 20, 255), width=7)
    d.rectangle([x + 48, y + 134, x + 134, y + 140], fill=(20, 20, 20, 255)); put('hot', x, y, 180, 160)
    x, y = 700, 380; d.rectangle([x, y, x + 260, y + 110], fill=(200, 196, 184, 255)); d.text((x + 16, y + 12), 'DIESEL', font=F(48), fill=(130, 22, 18, 255)); d.text((x + 16, y + 74), 'UN 1202   NO SMOKING', font=F(18), fill=(24, 24, 24, 255)); put('diesel', x, y, 260, 110)
    x, y = 0, 380; d.text((x + 4, y + 6), 'NO STEP', font=F(28), fill=wh); d.text((x + 4, y + 46), 'ROTOR  KEEP CLEAR', font=F(20), fill=(190, 60, 40, 240)); put('nostep', x, y, 230, 76)
    x, y = 250, 390; [d.polygon([(x + k * 40, y + 60), (x + k * 40 + 20, y + 60), (x + k * 40 + 60, y), (x + k * 40 + 40, y)], fill=(214, 160, 20, 255)) for k in range(5)]; put('hazard', x, y, 220, 60)
    x, y = 0, 465; d.text((x + 4, y + 4), 'S/N 0417-W    CAL 09/31    MADE BY MACHINES', font=F(16, False), fill=wh); put('serial', x, y, 470, 28)
    a = np.asarray(I).astype(np.float32); g = np.random.default_rng(5).normal(size=(H, W)); from scipy.ndimage import gaussian_filter as gf
    n = gf(g, 1.1); n /= n.std(); n2 = gf(g, 9); n2 /= n2.std(); a[..., 3] *= np.clip(1.5 - np.clip(n * .7 + n2 * .9 - .7, 0, 2), 0, 1); a[..., :3] *= (.9 + .05 * n2)[..., None]; Image.fromarray(a.clip(0, 255).astype('u1')).save(tx + '/decal_d.png'); return D
def cloth(boxes, w, l, nx, nz):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; col = s.collection
    def add(P, F, n): me = bpy.data.meshes.new(n); me.from_pydata([tuple(p) for p in P], [], [tuple(int(i) for i in f) for f in F]); o = bpy.data.objects.new(n, me); col.objects.link(o); return o
    for c, z in boxes: b = add([(c[0] + z[0] / 2 * i, -(c[2] + z[2] / 2 * k), c[1] + z[1] / 2 * j) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], 'b'); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = .02; b.collision.cloth_friction = 12
    g = add([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)], 'g'); g.modifiers.new('c', 'COLLISION'); g.collision.thickness_outer = .02; g.collision.cloth_friction = 25
    P = [((i / nx - .5) * w + .05, (j / nz - .5) * l, 1.32 + .02 * math.sin(i * 1.7) * math.cos(j * 1.3)) for j in range(nz + 1) for i in range(nx + 1)]; F = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(nz) for i in range(nx)]
    o = add(P, F, 'cloth'); m = o.modifiers.new('cl', 'CLOTH'); q = m.settings; q.quality = 7; q.mass = .5; q.bending_stiffness = 1.2; q.tension_stiffness = 25; q.compression_stiffness = 25; m.collision_settings.distance_min = .012; m.collision_settings.use_self_collision = False
    s.frame_end = 70
    for f in range(1, 71): s.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); Q = np.array([v.co[:] for v in e.data.vertices]); return np.stack([Q[:, 0], np.maximum(Q[:, 2], .006), -Q[:, 1]], -1), np.array(F), np.array([(i / nx * w / 1.2, j / nz * l / 1.2) for j in range(nz + 1) for i in range(nx + 1)])
TEX = {'barn': 'barn', 'clap': 'clap', 'iron': 'iron', 'shingle': 'shingle', 'field': 'field', 'granite': 'granite', 'timber': 'timber', 'hay': 'hay', 'paint': 'paint', 'steel': 'paint', 'concrete': 'granite', 'plaster': 'paint', 'canvas': 'paint'}
FLAT = {'rubber': ((.022, .022, .023), .72, 0), 'rope': ((.22, .18, .12), .95, 0), 'shadow': ((.006, .006, .006), 1, 0), 'glass': ((.10, .12, .12), .08, 0), 'led_g': ((.1, .9, .3), .4, 0), 'led_r': ((.9, .06, .03), .4, 0), 'led_w': ((.9, .85, .7), .4, 0), 'screen': ((.02, .03, .035), .15, 0), 'lens': ((.01, .01, .014), .05, 0), 'carbon': ((.03, .031, .033), .42, 0), 'blur': ((.05, .05, .05), .6, 0)}
def material(n, tx, cache={}):
    if n in bpy.data.materials: return bpy.data.materials[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; m.use_backface_culling = n not in ('iron', 'canvas', 'glass', 'hay', 'wire', 'decal')
    def img(f, srgb): im = bpy.data.images.get(f) or bpy.data.images.load(tx + '/' + f); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; x = t.nodes.new('ShaderNodeTexImage'); x.image = im; return x
    if n in TEX or n in ('wire', 'decal'):
        k = TEX.get(n, n); d = img(k + '_d.png', True); vc = t.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; t.links.new(d.outputs[0], mx.inputs[6]); t.links.new(vc.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], b.inputs['Base Color'])
        if n in ('wire', 'decal'): t.links.new(d.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .6; b.inputs['Metallic'].default_value = .7 if n == 'wire' else 0; m.blend_method = 'CLIP'; return m
        a = img(('steel' if n == 'steel' else k) + '_a.png', False); sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0], sp.inputs[0]); t.links.new(sp.outputs[1], b.inputs['Roughness']); t.links.new(sp.outputs[2], b.inputs['Metallic']); q = img(k + '_n.png', False); nm = t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0], nm.inputs[1]); t.links.new(nm.outputs[0], b.inputs['Normal'])
    else: c, r, me = FLAT.get(n, ((.5, .5, .5), .6, 0)); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me
    return m
def make(name, M, tx, merge=True):
    P, N, UV, C, F, MI = [], [], [], [], [], []; o = 0; mats = list(M.m)
    for i, k in enumerate(mats):
        d = M.m[k]; P += d[0]; N += d[1]; UV += d[2]; C += d[3]
        for f in d[4]: F += (f + o).tolist(); MI += [i] * len(f)
        o += d[5]
    P, N, UV, C = map(np.concatenate, (P, N, UV, C)); A = [np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) @ N[f].sum(0) for f in F]; F = [f[::-1] if a < 0 else f for f, a in zip(F, A)]; keep = [i for i, f in enumerate(F) if len(set(f)) == len(f)]; F = [F[i] for i in keep]; MI = [MI[i] for i in keep]
    me = bpy.data.meshes.new(name); me.from_pydata(V(P).tolist(), [], F); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for k in mats: me.materials.append(material(k, tx))
    me.polygons.foreach_set('material_index', MI); li = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', li); u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', UV[li].ravel()); col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.c_[C, np.ones(len(C))].ravel()); me.polygons.foreach_set('use_smooth', [True] * len(F)); me.normals_split_custom_set(V(N)[li].tolist()); me.update(); return ob
def bake(ob, samples=48, dist=3.5, floor=True, strength=.9):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = False; s.render.threads_mode = 'FIXED'; s.render.threads = 2; w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w'); s.world = w; w.light_settings.distance = dist; me = ob.data; g = None
    if floor: gm = bpy.data.meshes.new('gr'); gm.from_pydata([(-30, -30, -.02), (30, -30, -.02), (30, 30, -.02), (-30, 30, -.02)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('gr', gm); s.collection.objects.link(g)
    a = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a; [o.select_set(False) for o in s.objects]; ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); n = len(me.vertices); q = np.zeros(n * 4); me.color_attributes['AO'].data.foreach_get('color', q); c = np.zeros(n * 4); me.color_attributes['Col'].data.foreach_get('color', c); q, c = q.reshape(-1, 4), c.reshape(-1, 4); k = np.clip(q[:, :1], 0, 1) ** .8; c[:, :3] *= 1 - strength + strength * k; me.color_attributes['Col'].data.foreach_set('color', c.ravel()); me.color_attributes.remove(me.color_attributes['AO'])
    if g: bpy.data.objects.remove(g)
def export(made, tx, out, ao=1, extra=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); obs = []
    for n, m in made:
        o = make(n, m, tx); obs.append(o)
        if ao: bake(o, 40, 3.0 if n in ('barn', 'house', 'shed', 'genshed') else 1.2, n not in ('rail',) and not n.startswith('stone_')); o.hide_render = True; print('baked', n, flush=True)
    for o in obs: o.data.color_attributes.active_color = o.data.color_attributes['Col']; o.hide_render = False
    if extra: extra(obs)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_tangents=False, export_materials='EXPORT', export_image_format='AUTO', export_animations=False); print('wrote', out, os.path.getsize(out) // 1024, 'KB')
