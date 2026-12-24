"""python3 tools/export/yard_models.py OUT [CACHE] [--list=NAME] : fetches the scanned furniture of the compound (Poly Haven, CC0) at 1k and packs each into one small glb with webp pictures.
OUT = .../models/yard. Which ones: BIG get colours of 1024 points, the rest 512; relief and surface are smaller still. The list is the one place where a piece of furniture is added.
--list=NAME takes one list out of HALLS (what the halls underneath and the rest of the compound are furnished with); what has more than FEW triangles is thinned out once, points that nobody uses go, and OUT/../../CREDITS.md gets a line for each. What this file leaves behind is all that is needed: nothing raw stays."""
import sys, os, json, struct, io, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
BIG = 'covered_car metal_office_desk vintage_day_bed portable_welding_cart old_drill_press metal_tool_chest standing_chalkboard_01 sofa_03 overhead_crane old_military_compressor'.split()
SMALL = ('barrel_stove electric_stove wooden_picnic_table steel_frame_shelves_01 steel_frame_shelves_03 exterior_aircon_unit utility_box_02 power_box_01 propane_tank vintage_radio_transceiver mounted_fluorescent_lights hanging_industrial_lamp '
         'industrial_storage_cart concrete_road_barrier_02 plastic_crate_02 plastic_crate_01 medical_box ammo_box plastic_monobloc_chair_01 metal_stool_02 painted_wooden_bench painted_wooden_shelves Television_01 boombox classic_laptop hand_truck '
         'metal_trash_can compost_bag_02 seeding_tray_01 planter_box_01 potted_plant_04 watering_can_metal_01 worn_metal_rack bench_vice_01 korean_fire_extinguisher_01 dartboard drawer_cabinet portable_searchlight wooden_crate_02 metal_toolbox '
         'hanging_picture_frame_01 trashbag vintage_microwave modified_thermos painted_wooden_chair_01 round_wooden_table_01 wooden_military_crate rusted_wheel_rim_01 wooden_bookshelf_worn office_notepads clipboard wall_clock old_gas_mask modular_airduct_circular_01').split()
FEW = 42000
HALLS = {
 'machines': 'tool_cart utility_box_01 modular_industrial_pipes_01 modular_pipes modular_electric_cables modular_airduct_rectangular_01 modular_pipes_plastic_01 steel_frame_shelves_02 Barrel_02 metal_jerrycan plastic_jerrycan plastic_container industrial_pastic_container plastic_crate_03 wooden_crate_01 small_lpg_tank ladder_sectioned_01 drill_press_01 vintage_spacecraft_instrument retro_multimeter circuit_board water_manhole_cover fire_alarm rollershutter_door modular_fire_escape',
 'shelter': 'old_bed_frame Shelf_01 korean_public_payphone_01 vintage_telephone_wall_clock television_02 filmstrip_projector_8mm projector_screen vintage_video_camera cassette_player SchoolDesk_01 SchoolChair_01 metal_stool_01 metal_stool_03 painted_wooden_table painted_wooden_cabinet painted_wooden_cabinet_02 painted_wooden_nightstand painted_wooden_stool wooden_table_02 dining_table dining_chair_02 folding_wooden_stool sofa_02 GreenChair_01 modern_arm_chair_01 wheelchair_01 vintage_crutches_01 medical_tape',
 'lamps': 'caged_hanging_light industrial_caged_sconce industrial_pipe_lamp industrial_wall_lamp industrial_wall_sconce security_light security_camera_02 desk_lamp_arm_01 ceiling_fan street_lamp_02 vintage_oil_lamp Lantern_01 wooden_lantern_01 vintage_flashlight pastic_torch_6v industrial_microscope chemistry_set bunsen_burner binoculars Megaphone_01 metal_detector rubber_boots garden_gloves_01 life_jacket lifebuoy',
 'house': 'WetFloorSign_01 plunger plastic_broom wooden_broom dustpan multi_cleaner_5_litre book_encyclopedia_set_01 binder_notebook cardboard_box_01 alarm_clock_01 vintage_suitcase vintage_stapler stationery_supplies pot_enamel_01 brass_pan_01 brass_pot_01 russian_food_cans_01 can_rusted vintage_electric_kettle jug_01 metal_jug wooden_cutting_board wooden_bowl_01 tea_set_01 plastic_thermos chess_set throw_pillows_01 mousetrap street_rat',
 'tools': 'oil_tin small_oil_can_01 lubricant_spray cement_bag bolt_cutters_01 crowbar_01 pipe_wrench adjustable_wrench sledgehammer_01 handsaw_wood rusted_hacksaw rusted_spade_01 picke_dirty_01 hatchet cross_pein_hammer screwdrivers_02 pliers vintage_hand_drill Drill_01 propane_torch tire_pump rusted_wheel_rim_02 trowel_01',
 'outside': 'wooden_barrels_01 wine_barrel_01 wooden_bucket_01 wooden_bucket_02 wicker_basket_01 planter_box_02 planter_pot_clay ceramic_pot garden_sprinkler_01 garden_gnome outdoor_table_chair_set_01 stone_fire_pit spinning_wheel_01 Rockingchair_01 brass_candleholders wooden_candlestick bull_head lantern_chandelier_01 vintage_grandfather_clock_01 dirty_football baseball_bat fire_hydrant concrete_road_barrier large_iron_gate scandinavian_masonry_heater wooden_ladder_02',
 'rocks': 'namaqualand_boulder_02 namaqualand_boulder_03 namaqualand_boulder_04 namaqualand_boulder_05 namaqualand_boulder_06 namaqualand_boulders_01 namaqualand_rocks_01 namaqualand_stones_01 namaqualand_cliff_01 rock_face_01 rock_face_02 rock_07 boulder_01'}
LARGE = set('modular_industrial_pipes_01 modular_pipes modular_airduct_rectangular_01 modular_fire_escape rollershutter_door old_bed_frame sofa_02 painted_wooden_cabinet_02 wheelchair_01 tool_cart steel_frame_shelves_02 vintage_grandfather_clock_01 large_iron_gate scandinavian_masonry_heater wooden_barrels_01 drill_press_01 outdoor_table_chair_set_01'.split()) | set(HALLS['rocks'].split())
WIPE = {'rubber_boots': [(.43, .045, .50, .075), (.625, .39, .695, .42)], 'lubricant_spray': [(.41, .11, .60, .31)], 'propane_torch': [(.22, .38, .30, .50)], 'multi_cleaner_5_litre': [(.09, .64, .25, .73)], 'metal_detector': [(.57, .44, .64, .68), (.85, .42, .93, .67), (.43, .755, .56, .86)],
        'vintage_video_camera': [(0, .37, .15, .44), (.12, .66, .35, .72)], 'cassette_player': [(.30, .735, .50, .79)]}     # names on things, shares of the picture: painted over with what is beside them. Whole things that were nothing but a label are not in the lists
def wipe(a, n):
    q = np.asarray(a.convert('RGB'), np.float32).copy(); h, w = q.shape[:2]
    for x0, y0, x1, y1 in WIPE.get(n, ()):
        a_, b_, c_, d_ = max(0, int(x0 * w)), min(w - 1, int(x1 * w)), int(y0 * h), int(y1 * h); t = np.linspace(0, 1, b_ - a_)[None, :, None]; l, r = (np.median(q[c_:d_, k:k + 3], (0, 1)) for k in (max(0, a_ - 3), min(w - 3, b_))); l = r if a_ == 0 else l; q[c_:d_, a_:b_] = l * (1 - t) + r * t + np.random.default_rng(3).normal(0, 2.5, (d_ - c_, b_ - a_, 1))
    return Image.fromarray(np.clip(q, 0, 255).astype('u1'))
SIZE = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; MANY = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def thin(g, blob):
    """the same nets with fewer triangles and without points nobody uses: only place, normal and picture place stay; -> new bytes, triangles before and after"""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); from cooklib import L, P, Z, F; import ctypes
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(SIZE[a['componentType']]); n = MANY[a['type']]; st = v.get('byteStride') or t.itemsize * n; at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.lib.stride_tricks.as_strided(np.frombuffer(blob, 'u1')[at:], (a['count'], t.itemsize * n), (st, 1)).copy().view(t).reshape(a['count'], n)
    prims = [p for m in g['meshes'] for p in m['primitives']]; full = sum(g['accessors'][p['indices']]['count'] for p in prims) // 3; share = min(1., FEW / max(1, full)); out = bytearray(); views, accs, tris = [], [], 0
    def put(a, kind, target, **more): views.append(dict(buffer=0, byteOffset=len(out), byteLength=a.nbytes, target=target)); out.extend(a.tobytes()); out.extend(b'\0' * (-len(out) % 4)); accs.append(dict(bufferView=len(views) - 1, componentType={'f': 5126, 'u': 5125}[a.dtype.kind] if a.dtype.itemsize == 4 else 5123, count=a.size if kind == 'SCALAR' else len(a), type=kind, **more)); return len(accs) - 1
    for p in prims:
        idx = np.ascontiguousarray(acc(p['indices']).ravel(), np.uint32); at = {k: np.ascontiguousarray(acc(v), np.float32) for k, v in p['attributes'].items() if k in ('POSITION', 'NORMAL', 'TEXCOORD_0') and g['accessors'][v]['componentType'] == 5126}; pos = at['POSITION']
        if share < 1 and len(idx) > 900:
            at_ = np.ascontiguousarray(np.concatenate([at.get('NORMAL', pos * 0), at.get('TEXCOORD_0', pos[:, :2] * 0)], 1), np.float32); w = np.array([.3] * 3 + [.06] * 2, np.float32); r = np.empty(len(idx), np.uint32); e = F(0); k = L().mesh_simplify(P(r), P(idx), Z(len(idx)), P(pos), Z(len(pos)), P(at_), P(w), Z(5), None, Z(int(len(idx) * share) // 3 * 3), F(.03), 0, 0, ctypes.byref(e)); idx = r[:k].copy()
        used, idx = np.unique(idx, return_inverse=True); idx = idx.ravel().astype('<u2' if len(used) < 65535 else '<u4'); tris += len(idx) // 3
        p['attributes'] = {k: put(v[used], {3: 'VEC3', 2: 'VEC2'}[v.shape[1]], 34962, **(dict(min=[float(x) for x in v[used].min(0)], max=[float(x) for x in v[used].max(0)]) if k == 'POSITION' else {})) for k, v in at.items()}; p['indices'] = put(idx, 'SCALAR', 34963); p.pop('targets', None)
    g['bufferViews'], g['accessors'] = views, accs; g.pop('animations', None); g.pop('skins', None); [n.pop('skin', None) for n in g['nodes']]; return out, full, tris
def credit(names, path):
    """one line for each, from the site's own list"""
    A = json.loads(get('https://api.polyhaven.com/assets?type=models')); old = open(path).read() if os.path.exists(path) else '## Furniture of the halls and more for the compound (models/yard, pack yard.pack)\n\nScanned and modelled things from Poly Haven, all CC0 1.0 (public domain, https://polyhaven.com/license). Changed: pictures made smaller and packed as webp into one glb each, triangles thinned out (tools/export/yard_models.py --list=...), sets taken apart, fewer triangles further away (tools/cook_yard.py).\n\n| File | Name | Made by | Source |\n|---|---|---|---|\n'
    for n in names:
        if f'| {n} |' not in old: old += f"| {n} | {A[n]['name']} | {', '.join(A[n]['authors'])} | https://polyhaven.com/a/{n} |\n"
    open(path, 'w').write(old)
def get(u):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-tool'}), timeout=60).read()
        except Exception as e: err = e
    raise err
def one(n, out, cache, lean=False):
    if os.path.exists(f'{out}/{n}.glb'): return n, 'there'
    d = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']; g = json.loads(get(d['url'])); files = {k: get(v['url']) for k, v in d['include'].items()}; big = n in BIG or n in LARGE
    blob = bytearray(); views = g['bufferViews']; off = {}
    for i, b in enumerate(g['buffers']): off[i] = len(blob); blob += files[b['uri']]; blob += b'\0' * (-len(blob) % 4)
    for v in views: v['byteOffset'] = v.get('byteOffset', 0) + off[v.get('buffer', 0)]; v['buffer'] = 0
    if lean: blob, t0, t1 = thin(g, blob); views = g['bufferViews']
    role = {}
    for m in g.get('materials', []):
        p = m.get('pbrMetallicRoughness', {}); T = lambda t: g['textures'][t['index']]['source']
        if 'baseColorTexture' in p: role[T(p['baseColorTexture'])] = 'c'
        if 'normalTexture' in m: role.setdefault(T(m['normalTexture']), 'n')
        if 'metallicRoughnessTexture' in p: role.setdefault(T(p['metallicRoughnessTexture']), 's')
    for i, im in enumerate(g.get('images', [])):
        a = Image.open(io.BytesIO(files[im.pop('uri')])); k = role.get(i, 's'); a = wipe(a, n) if n in WIPE and k == 'c' else a; s = {'c': 1024 if big else 512, 'n': 512, 's': 512 if big else 256}[k]; f = s / max(a.size); a = a.resize((max(4, round(a.width * f)), max(4, round(a.height * f))), Image.LANCZOS) if f < 1 else a; b = io.BytesIO(); a.save(b, 'WEBP', quality=88 if k == 'c' else 92, method=6); b = b.getvalue()
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b))); blob += b; blob += b'\0' * (-len(blob) % 4); im['bufferView'] = len(views) - 1; im['mimeType'] = 'image/webp'
    g['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(f'{out}/{n}.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)); return n, 28 + len(j) + len(blob)
if __name__ == '__main__':
    arg = [a for a in sys.argv[1:] if not a.startswith('--')]; pick = next((a[7:] for a in sys.argv if a.startswith('--list=')), None); out, cache = arg[0], arg[1] if len(arg) > 1 else ''; os.makedirs(out, exist_ok=True); names = HALLS[pick].split() if pick else BIG + SMALL
    with cf.ThreadPoolExecutor(5) as ex:
        for f in [ex.submit(one, n, out, cache, bool(pick)) for n in names]:
            try: print(*f.result(), flush=True)
            except Exception as e: print('ERROR', repr(e)[:200], flush=True)
    if pick: credit([n for n in names if os.path.exists(f'{out}/{n}.glb')], os.path.join(out, '../../CREDITS.md'))
