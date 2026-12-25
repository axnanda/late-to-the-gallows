"""More furniture for the rooms of farm_yard.py and the ground between them: called by cook_farm.py right after farm_yard.extend(), adds rows to PROP and, for what one has to walk round, to WALL. The buildings themselves are not touched.
A list says what stands where roughly; the exact place is searched for: nothing goes through walls, benches, other furniture, doors, or the places where people stand, sit, find or read. What finds no place is left out (and said).
Sizes: tools/yard_sizes.json (python3 tools/cook_yard.py --sizes ASSETS ...). Models look along +z at yaw 0, their backs are at -z."""
import json, math
import numpy as np
from pathlib import Path
import farm_yard
from farm_yard import Hut, YARD0, h01
SIZES = json.loads((Path(__file__).parent / 'yard_sizes.json').read_text()); PI = math.pi
BACK = {'n': (0, 0, -1), 's': (PI, 0, 1), 'w': (PI / 2, -1, 0), 'e': (-PI / 2, 1, 0)}     # wall of a room: how a thing with its back to it is turned, and the way to the wall
FLAT = {'painted_wooden_nightstand', 'painted_wooden_stool', 'folding_wooden_stool', 'metal_stool_01', 'metal_stool_03'}
def turned(w, d, yaw): c, q = abs(math.cos(yaw)), abs(math.sin(yaw)); return (w * c + d * q) / 2, (w * q + d * c) / 2
class Room:
    """what is in the way inside one building, in its own frame"""
    def __init__(r, s):
        r.s = s; P = [p for p in s.P if p[3] is not None]; at = np.array([p[3:6] for p in P], float); half = np.array([p[6:9] for p in P], float) / 2; q = np.array([p[9:13] for p in P], float); x, y, z, w = q.T
        M = np.abs(np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1).reshape(-1, 3, 3)); h = np.einsum('nij,nj->ni', M, half); r.lo, r.hi = [at - h], [at + h]
        for n, X, Y, Z, a in s.props:
            if n in SIZES: w, t, d = SIZES[n]
            else: w, t, d = 1., 1., 1.
            hx, hz = turned(w, d, a); r.box((X - hx, Y, Z - hz), (X + hx, Y + t, Z + hz))
        r.keep = [(l['at'][0], l['at'][2], l['at'][1], 1.15) for l in s.b['links']]; r.stand = [(p[2], p[4], p[3], .42 if p[1] not in ('find', 'read', 'fx', 'switch') else .16) for p in s.spots]
    def box(r, lo, hi): r.lo.append(np.array([lo], float)); r.hi.append(np.array([hi], float))
    def free(r, x, y, z, hx, t, hz, skin=.012):
        lo, hi = np.concatenate(r.lo), np.concatenate(r.hi)
        if ((lo[:, 0] < x + hx + skin) & (hi[:, 0] > x - hx - skin) & (lo[:, 2] < z + hz + skin) & (hi[:, 2] > z - hz - skin) & (lo[:, 1] < y + t) & (hi[:, 1] > y + .035)).any(): return False
        if y < .3:
            for a, b, h, rad in r.keep:
                if h < y + 2.4 and math.hypot(max(0, abs(a - x) - hx), max(0, abs(b - z) - hz)) < rad: return False
        for a, b, h, rad in r.stand:
            if y - 1.1 < h < y + t + .5 and (rad < .2 or y < .3) and math.hypot(max(0, abs(a - x) - hx), max(0, abs(b - z) - hz)) < rad: return False
        return True
    def top(r, x, z, a, b):
        """the highest thing one can put something on between two heights"""
        lo, hi = np.concatenate(r.lo[:1]), np.concatenate(r.hi[:1]); k = (lo[:, 0] < x - .03) & (hi[:, 0] > x + .03) & (lo[:, 2] < z - .03) & (hi[:, 2] > z + .03) & (hi[:, 1] > a) & (hi[:, 1] < b) & (hi[:, 0] - lo[:, 0] > .25) & (hi[:, 2] - lo[:, 2] > .25); return float(hi[k, 1].max()) if k.any() else None
def fill(more, doc, data, log=print):
    out, walls, lost, n0 = [], [], [], len(more['props'])
    def world(s, x, y, z, a): X, Y, Z = s.at; c, q = math.cos(s.yaw), math.sin(s.yaw); return X + x * c + z * q, Y + y, Z - x * q + z * c, a + s.yaw
    def put(r, n, x, y, z, a):
        w, t, d = SIZES[n]; hx, hz = turned(w, d, a); r.box((x - hx, y, z - hz), (x + hx, y + t, z + hz)); X, Y, Z, A = world(r.s, x, y, z, a); out.append((n, X, Y, Z, A))
        if y < .4 and t > .3 and max(w, d) > .28: walls.append((X, Z, A, w / 2, d / 2, Y - YARD0, max(Y + t - YARD0, .8) if t > .4 else Y + t - YARD0, 4))
    def wall(r, room, side, u, *names, y=0., reach=2.2, gap=.02, twist=0.):
        """with the back to a wall; u: where along it (x or z). Several names: one after the other"""
        q = next(k for k in r.s.rooms if k[0] == room); a, dx, dz = BACK[side]; lim = [(q[1] - q[3], q[1] + q[3]), (q[2] - q[4], q[2] + q[4])]
        for n in names:
            if n not in SIZES: lost.append((r.s.id, n)); continue
            w, t, d = SIZES[n]; b = a + twist; hx, hz = turned(w, d, b); y1 = y + q[5]; done = False
            for k in range(int(reach / .08) * 2 + 1):
                v = u + (k + 1) // 2 * .08 * (1 if k % 2 else -1)
                for back in (0, .06, .14, .25):
                    x, z = (v, (lim[1][0] + hz + gap + back) if dz < 0 else (lim[1][1] - hz - gap - back)) if dz else ((lim[0][0] + hx + gap + back) if dx < 0 else (lim[0][1] - hx - gap - back), v); i = 0 if dz else 1; h = hx if dz else hz
                    if (lim[i][0] + .05 < v - h) and (v + h < lim[i][1] - .05) and r.free(x, y1, z, hx, t, hz, .004): done = True; break
                if done: break
            if done: put(r, n, x, y1, z, b); u = v + (hx if dz else hz) * 2 + .06
            else: lost.append((r.s.id, n))
    def near(r, n, x, z, yaw=0., y=0., reach=.9):
        if n not in SIZES: lost.append(('-', n)); return False
        w, t, d = SIZES[n]; hx, hz = turned(w, d, yaw)
        for rad in np.arange(0, reach, .09):
            for k in range(1 if rad == 0 else 12):
                a = k / 12 * 2 * PI + rad; X_, Z_ = x + math.cos(a) * rad, z + math.sin(a) * rad
                if r.free(X_, y, Z_, hx, t, hz): put(r, n, X_, y, Z_, yaw); return True
        lost.append((r.s.id, n)); return False
    def on(r, n, x, z, yaw=0., a=.6, b=1.15, reach=1.1):
        """on a bench or a table"""
        if n not in SIZES: lost.append(('-', n)); return False
        w, t, d = SIZES[n]; hx, hz = turned(w, d, yaw)
        for rad in np.arange(0, reach, .07):
            for k in range(1 if rad == 0 else 14):
                q = k / 14 * 2 * PI + rad; X_, Z_ = x + math.cos(q) * rad, z + math.sin(q) * rad; e = .8; H = [r.top(X_ + i * hx * e, Z_ + j * hz * e, a, b) for i, j in ((0, 0), (1, 1), (1, -1), (-1, 1), (-1, -1))]
                if None in H or max(H) - min(H) > .02: continue
                if r.free(X_, H[0], Z_, hx, t, hz, .006): put(r, n, X_, H[0] + .001, Z_, yaw); return True
        lost.append((r.s.id, n)); return False
    H = {k: Room(Hut.ALL[k]) for k in ('hangar', 'motorpool', 'workshop', 'coldhouse', 'chapel', 'bunkhouse', 'kennel', 'greenhouse', 'silo_a')}
    # ---- the hangar: people work here day and night
    r = H['hangar']; wall(r, 'hangar', 'e', 3.4, 'steel_frame_shelves_02', 'metal_jerrycan', 'plastic_jerrycan'); wall(r, 'hangar', 's', -6.4, 'tool_cart', 'plastic_container'); wall(r, 'hangar', 'n', 5.8, 'utility_box_01'); wall(r, 'hangar', 'w', 3.6, 'Barrel_02', 'Barrel_02', 'cardboard_box_01', 'cardboard_box_01'); wall(r, 'hangar', 'n', 4.6, 'fire_alarm', y=1.6)
    on(r, 'retro_multimeter', -1.2, -11.2, .3); on(r, 'desk_lamp_arm_01', 3.1, -11.3); on(r, 'oil_tin', -2.4, -11.2, .4); on(r, 'circuit_board', -1.9, -11.1, .2); near(r, 'metal_stool_01', -2.2, -10.3, .5); near(r, 'ladder_sectioned_01', -4.6, -10.9, PI / 2, reach=1.6)
    # ---- where the cars are mended
    r = H['motorpool']; wall(r, 'motorpool', 'n', -3.4, 'Barrel_02', 'metal_jerrycan', 'metal_jerrycan'); wall(r, 'motorpool', 'n', 1.2, 'rusted_wheel_rim_02', 'cement_bag'); wall(r, 'motorstore', 's', -10., 'small_lpg_tank', 'plastic_container'); wall(r, 'motorstore', 'n', -7.4, 'wooden_crate_01'); near(r, 'tire_pump', -1.4, 1.4, .8); near(r, 'crowbar_01', -4.2, 1.6, .4); near(r, 'sledgehammer_01', -4.6, 2.4, 1.); near(r, 'tool_cart', 4.6, 2.4, 1.9)
    on(r, 'small_oil_can_01', -7.8, 3.6, .3); on(r, 'propane_torch', -6.7, 3.6, 1.); on(r, 'pipe_wrench', -7.4, 3.5, 1.4); on(r, 'lubricant_spray', -8.3, 3.6)
    # ---- robots are mended here
    r = H['workshop']; wall(r, 'workshop', 'e', .8, 'steel_frame_shelves_02', 'plastic_crate_03'); wall(r, 'workshop', 'w', -5.4, 'Barrel_02', 'industrial_pastic_container'); wall(r, 'workshop', 'n', -3.6, 'utility_box_01'); on(r, 'Drill_01', -4.4, -1.6, .8); on(r, 'vintage_hand_drill', -4.4, 2.8, 1.2); on(r, 'pliers', -4.4, 3.2, .4); on(r, 'retro_multimeter', -4.5, 4., PI / 2)
    on(r, 'desk_lamp_arm_01', -4.5, -2.9, PI / 2); on(r, 'circuit_board', 1.2, -6.4, .3); on(r, 'cassette_player', 2.9, -6.4, .3); on(r, 'plastic_thermos', .6, -6.5); on(r, 'screwdrivers_02', -4.4, -.9, 1.1); wall(r, 'workshop', 'e', 5.0, 'fire_alarm', y=1.55)
    # ---- the cold house: nobody lives here, somebody comes to look
    r = H['coldhouse']; wall(r, 'coldfront', 'w', 6.8, 'plastic_container'); wall(r, 'coldfront', 'e', 6.0, 'ladder_sectioned_01'); on(r, 'plastic_thermos', -3.0, 7.4); on(r, 'binder_notebook', -3.4, 7.3, .2); wall(r, 'coldfront', 'n', -1.0, 'fire_alarm', y=1.55); wall(r, 'coldhouse', 's', 4.2, 'cardboard_box_01'); wall(r, 'coldfront', 'n', -3.6, 'WetFloorSign_01')
    # ---- the meeting house: candles and old benches beside radios
    r = H['chapel']; wall(r, 'chapel', 'w', 5.6, 'painted_wooden_cabinet'); wall(r, 'chapel', 'e', 5.4, 'old_bed_frame' if 0 else 'spinning_wheel_01'); wall(r, 'chapel', 'n', -3.4, 'vintage_grandfather_clock_01'); wall(r, 'chapel', 'e', -1.6, 'SchoolDesk_01'); on(r, 'brass_candleholders', -.4, -6.1, 0., reach=1.6); on(r, 'binoculars', 1.0, -.3, .5); on(r, 'Megaphone_01', -2., -.4, .7); on(r, 'binder_notebook', -1.4, -.9, .3); on(r, 'stationery_supplies', 1.9, -.9, .2)
    near(r, 'wooden_candlestick', -2.6, -6.6, 0.); near(r, 'Rockingchair_01', -3.0, 6.0, 2.2); near(r, 'dining_chair_02', -1.6, .7, PI); near(r, 'dining_chair_02', 1.9, .7, PI + .3); near(r, 'vintage_suitcase__vintage_suitcase_01_bottom', 3.4, 3.4, .4)
    # ---- where they sleep, eat and wash
    r = H['bunkhouse']; wall(r, 'bunks', 'e', -4.6, 'painted_wooden_nightstand'); wall(r, 'bunks', 'w', -4.6, 'painted_wooden_nightstand'); near(r, 'rubber_boots', 1.3, -8.6, .3); near(r, 'vintage_suitcase__vintage_suitcase_01_bottom', -1.7, -9.2, 1.2); near(r, 'dirty_football', .6, -3.0); near(r, 'baseball_bat', 3.3, -.5, .6); wall(r, 'bunks', 's', 2.4, 'cardboard_box_01')
    on(r, 'pot_enamel_01', 3.5, 2.1, .5); on(r, 'vintage_electric_kettle', 3.5, 2.8, -PI / 2); on(r, 'wooden_cutting_board', 3.5, 2.4, .1); on(r, 'chess_set', -.9, 2.8, .2); on(r, 'jug_01', -.9, 3.6); on(r, 'plastic_thermos', -.9, 2.2); on(r, 'metal_jug', -.9, 4.0, .4); wall(r, 'mess', 'w', 4.0, 'plastic_crate_03', 'wooden_broom'); near(r, 'metal_stool_03', 1.6, 2.0, .4); near(r, 'throw_pillows_01', 1.9, 5.3, .5)
    wall(r, 'wash', 'w', 8.6, 'plastic_broom'); wall(r, 'wash', 'e', 9., 'multi_cleaner_5_litre', 'dustpan'); wall(r, 'wash', 'n', 1.8, 'plunger'); near(r, 'wooden_bucket_01', -.4, 9.4); near(r, 'WetFloorSign_01', .2, 7.7, .4)
    # ---- dogs, plants, corn
    r = H['kennel']; wall(r, 'kennel', 'w', -1.4, 'metal_stool_03', 'wooden_bucket_01'); on(r, 'garden_gloves_01', -3.6, -3.3, .4); on(r, 'brass_pot_01', -2.6, -3.3); on(r, 'medical_tape', -3.0, -3.2); near(r, 'wooden_bucket_02', 1.6, -1.6); near(r, 'dirty_football', -.6, -.6, .4); wall(r, 'kennel', 'n', -4.2, 'plastic_container', 'dustpan'); near(r, 'wooden_broom', 3.2, -3.5)
    r = H['greenhouse']; near(r, 'rusted_spade_01', -.9, 6.6, .8); near(r, 'planter_pot_clay', .9, -6.4); near(r, 'planter_pot_clay', 1.2, -5.9, 1.); near(r, 'ceramic_pot', 1.6, 7.2); near(r, 'plastic_jerrycan', -.6, -7.3); near(r, 'garden_sprinkler_01', .4, 6.8, .4); on(r, 'trowel_01', 2.7, 2.6, .6, reach=2.4); on(r, 'garden_gloves_01', -2.7, 1.2, .8, reach=2.4)
    r = H['silo_a']; near(r, 'wicker_basket_01', -1.4, -1.6, .8); near(r, 'wooden_bucket_02', .4, 2.2); near(r, 'street_rat', 1.8, .8, 2.)
    # ---- on the ground between them
    g = farm_yard.heights(data); T = [(t['x'], t['z']) for t in doc['things'] if t['kind'] not in ('house', 'fence')]; big = [(s.at[0], s.at[2], s.yaw, s.more.get('w', 5) / 2 + .35, s.more.get('l', 5) / 2 + .35) for s in Hut.ALL.values() if s.kind == 'house' and s.id not in ('catwalks', 'roofplank')]; have = [(p[1], p[3]) for p in more['props']] + [(w[0], w[1]) for w in more['walls']]
    def ground(n, x, z, yaw=0., sink=0., reach=2.4):
        if n not in SIZES: lost.append(('-', n)); return False
        w, t, d = SIZES[n]; R = math.hypot(w, d) / 2
        for rad in np.arange(0, reach, .3):
            for k in range(1 if rad == 0 else 10):
                a = k / 10 * 2 * PI; x1, z1 = x + math.cos(a) * rad, z + math.sin(a) * rad
                if any(math.hypot(p - x1, q - z1) < R + .55 for p, q in T + have): continue
                if any(abs((x1 - X) * math.cos(yw) - (z1 - Z) * math.sin(yw)) < hx + R and abs((x1 - X) * math.sin(yw) + (z1 - Z) * math.cos(yw)) < hz + R for X, Z, yw, hx, hz in big): continue
                c, q = math.cos(yaw), math.sin(yaw); y = min(g(x1 + i * w / 2 * c + j * d / 2 * q, z1 - i * w / 2 * q + j * d / 2 * c) for i in (-1, 1) for j in (-1, 1)) - sink; have.append((x1, z1)); out.append((n, x1, y, z1, yaw)); more['clear'].append((x1, z1, yaw, w / 2 + .6, d / 2 + .6))
                if t > .4 and max(w, d) > .5: walls.append((x1, z1, yaw, w / 2, d / 2, y - YARD0, max(y + t - YARD0, .8), 4))
                return
        lost.append(('ground', n))
    for q in (('stone_fire_pit', -16.5, 413.6, 0, .03), ('outdoor_table_chair_set_01', -33.6, 424.6, .8), ('garden_gnome', -22.6, 427.4, 2.2), ('wine_barrel_01', 4.6, 358.6, .3), ('ceramic_pot', -10.4, 357.6, .5), ('planter_box_02', -20.6, 417.0, 1.), ('planter_box_03' if 'planter_box_03' in SIZES else 'planter_box_02', -5.0, 412.6, .5),
              ('fire_hydrant__fire_hydrant_aged', -98.6, 326.0, .4), ('concrete_road_barrier', 1.6, 333.4, .3), ('concrete_road_barrier', -17.6, 348.6, .9), ('cement_bag', -80.6, 330.8, .4), ('cement_bag', -81.4, 331.2, 1.6), ('Barrel_02', -104.2, 326.8, 0), ('Barrel_02', -105.0, 327.0, 1), ('metal_jerrycan', -85.2, 324.6, .4), ('wooden_bucket_02', 4.8, 404.4, 0), ('wheelchair_01', -14.0, 440.6, 2.4), ('metal_detector', -101.6, 447.6, 1.2), ('picke_dirty_01', -104.8, 451.4, .6), ('vintage_oil_lamp', -7.0, 356.4, 0)): ground(*q)
    more['props'] += out; more['walls'] += walls; log(f'farm_fill: {len(out)} more pieces of {len({p[0] for p in out})} kinds, no place for {len(lost)}: {" ".join(a + ":" + b for a, b in lost)}'); return more
