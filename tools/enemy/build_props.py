# Trims Poly Haven scans to game weight and puts them in one file. Usage: python build_props.py <downloads/model> <out.glb>
import bpy, sys, os, math, mathutils, numpy as np
S, OUT = sys.argv[1], sys.argv[2]
# name: (asset, object name filter or None, triangle target, turn about up in degrees, scale)
P = {
 'drum': ('Barrel_01', None, 1300, 0, 1), 'drum2': ('barrel_03', None, 1100, 0, 1), 'crate': ('wooden_military_crate', None, 3600, 0, 1), 'crate2': ('old_military_crate', None, 2600, 0, .75),
 'barrier': ('concrete_road_barrier_02', None, 2600, 0, 1), 'tyre': ('old_tyre', None, 1700, 0, 1), 'floodstand': ('flood_lights', ['standing_double_b_'], 6200, 180, 1.35), 'floodwall': ('flood_lights', ['wall_base', 'wall_light'], 1700, 0, 1.5),
 'covered': ('covered_car', None, 7000, 0, 1.04), 'rack': ('worn_metal_rack', None, 3600, 0, 1), 'ladder': ('wooden_ladder', None, 2600, 0, 1.25), 'utility': ('utility_box_02', None, 3000, 0, 1),
 'jerry': ('metal_jerrycan_green', None, 1800, 0, 1), 'camera': ('security_camera_01', None, 3000, 0, 1.15), 'smallgen': ('portable_generator', None, 5000, 0, 1),
}
only = sys.argv[3:]; bpy.ops.wm.read_factory_settings(use_empty=True)
for name, (asset, filt, tris, turn, sc) in P.items():
    if only and name not in only: continue
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{S}/{asset}/{asset}.gltf'); new = [o for o in bpy.data.objects if o not in before]; obs = [o for o in new if o.type == 'MESH' and (not filt or any(f in o.name for f in filt)) and 'collision' not in o.name.lower()]
    for o in new:
        if o not in obs and o.type != 'EMPTY' : bpy.data.objects.remove(o)
    for o in obs: m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m; o.data = o.data.copy()
    [a.animation_data_clear() for a in obs]
    for o in bpy.data.objects: o.select_set(o in obs)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for m in list(obs[0].modifiers): obs[0].modifiers.remove(m)
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; [o.modifiers.remove(m) for m in list(o.modifiers)]; o.vertex_groups.clear()
    v = np.array([q.co[:] for q in o.data.vertices]); lo, hi = v.min(0), v.max(0); c = (lo + hi) / 2; o.data.transform(mathutils.Matrix.Translation((-c[0], -c[1], -lo[2]))); o.data.transform(mathutils.Matrix.Rotation(math.radians(turn), 4, 'Z') @ mathutils.Matrix.Scale(sc, 4))
    o.data.calc_loop_triangles(); n = len(o.data.loop_triangles)
    if n > tris: 
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth = True
    for m in o.data.materials: m.name = f'{name}_{m.name.split(".")[0]}'[:40] if not m.name.startswith('flood') else m.name.split('.')[0]
    # one material per texture set
    o.data.calc_loop_triangles(); print(name, n, '->', len(o.data.loop_triangles), [m.name for m in o.data.materials], [round(x, 2) for x in (hi - lo) * sc], flush=True); o.select_set(False)
for o in list(bpy.data.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_animations=False, export_tangents=False, export_image_format='AUTO'); print(os.path.getsize(OUT) // 1024, 'KB')
