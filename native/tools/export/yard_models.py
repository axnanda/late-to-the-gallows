"""python3 tools/export/yard_models.py OUT CACHE : fetches the scanned furniture of the compound (Poly Haven, CC0) at 1k and packs each into one small glb with webp pictures.
OUT = .../models/yard. Which ones: BIG get colours of 1024 points, the rest 512; relief and surface are smaller still. The list is the one place where a piece of furniture is added."""
import sys, os, json, struct, io, urllib.request, concurrent.futures as cf
from PIL import Image
BIG = 'covered_car metal_office_desk vintage_day_bed portable_welding_cart old_drill_press metal_tool_chest standing_chalkboard_01 sofa_03 overhead_crane old_military_compressor'.split()
SMALL = ('barrel_stove electric_stove wooden_picnic_table steel_frame_shelves_01 steel_frame_shelves_03 exterior_aircon_unit utility_box_02 power_box_01 propane_tank vintage_radio_transceiver mounted_fluorescent_lights hanging_industrial_lamp '
         'industrial_storage_cart concrete_road_barrier_02 plastic_crate_02 plastic_crate_01 medical_box ammo_box plastic_monobloc_chair_01 metal_stool_02 painted_wooden_bench painted_wooden_shelves Television_01 boombox classic_laptop hand_truck '
         'metal_trash_can compost_bag_02 seeding_tray_01 planter_box_01 potted_plant_04 watering_can_metal_01 worn_metal_rack bench_vice_01 korean_fire_extinguisher_01 dartboard drawer_cabinet portable_searchlight wooden_crate_02 metal_toolbox '
         'hanging_picture_frame_01 trashbag vintage_microwave modified_thermos painted_wooden_chair_01 round_wooden_table_01 wooden_military_crate rusted_wheel_rim_01 wooden_bookshelf_worn office_notepads clipboard wall_clock old_gas_mask modular_airduct_circular_01').split()
def get(u):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-tool'}), timeout=60).read()
        except Exception as e: err = e
    raise err
def one(n, out, cache):
    if os.path.exists(f'{out}/{n}.glb'): return n, 'there'
    d = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']; g = json.loads(get(d['url'])); files = {k: get(v['url']) for k, v in d['include'].items()}; big = n in BIG
    blob = bytearray(); views = g['bufferViews']; off = {}
    for i, b in enumerate(g['buffers']): off[i] = len(blob); blob += files[b['uri']]; blob += b'\0' * (-len(blob) % 4)
    for v in views: v['byteOffset'] = v.get('byteOffset', 0) + off[v.get('buffer', 0)]; v['buffer'] = 0
    role = {}
    for m in g.get('materials', []):
        p = m.get('pbrMetallicRoughness', {}); T = lambda t: g['textures'][t['index']]['source']
        if 'baseColorTexture' in p: role[T(p['baseColorTexture'])] = 'c'
        if 'normalTexture' in m: role.setdefault(T(m['normalTexture']), 'n')
        if 'metallicRoughnessTexture' in p: role.setdefault(T(p['metallicRoughnessTexture']), 's')
    for i, im in enumerate(g.get('images', [])):
        a = Image.open(io.BytesIO(files[im.pop('uri')])); k = role.get(i, 's'); s = {'c': 1024 if big else 512, 'n': 512, 's': 512 if big else 256}[k]; f = s / max(a.size); a = a.resize((max(4, round(a.width * f)), max(4, round(a.height * f))), Image.LANCZOS) if f < 1 else a; b = io.BytesIO(); a.save(b, 'WEBP', quality=88 if k == 'c' else 92, method=6); b = b.getvalue()
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(b))); blob += b; blob += b'\0' * (-len(blob) % 4); im['bufferView'] = len(views) - 1; im['mimeType'] = 'image/webp'
    g['buffers'] = [dict(byteLength=len(blob))]; j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(f'{out}/{n}.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)); return n, 28 + len(j) + len(blob)
if __name__ == '__main__':
    out, cache = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''; os.makedirs(out, exist_ok=True)
    with cf.ThreadPoolExecutor(6) as ex:
        for f in [ex.submit(one, n, out, cache) for n in BIG + SMALL]:
            try: print(*f.result(), flush=True)
            except Exception as e: print('ERROR', repr(e)[:200], flush=True)
