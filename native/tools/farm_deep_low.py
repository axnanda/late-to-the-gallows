"""The lowest level: what had nothing of its own yet (stair, ice tunnel, crawl, the climb to the brook) and what makes the flooded hall large: a boat, a chain hoist, cables in the depth, small lights along the ways over the water.
Called last by farm_deep_dress.dress(d). Places are world coordinates here: every structure is pushed back to the world's own frame."""
import math
from farm_yard import h01, turn, X, Y, Z, DARK, YELLOW
PI = math.pi; L3, WATER = 272.5, 272.0
class World:
    """the hut of a structure, written in world coordinates"""
    def __init__(s, d, of): s.H = d.hut(of)
    def __enter__(s): x, y, z = s.H.at; s.H.f, s.was = [(-x, -y, -z, 0.)], s.H.f; return s.H
    def __exit__(s, *_): s.H.f = s.was
FIX = ['in', 'dry', 'foot']
def wood(H, age=.7, *t): return H.look(0, ['dry', 'foot', 'bed', *t], 0, age)
def led(H, at, s, colour='#53d8ff', tag='led'): H.add('box', 'electronics', H.look(colour, [*FIX, tag, 'fine'], 0, .05), at, s, on=[])
def rope(H, pts, r=.022, colour='#7d6f55'): [H.rod('pipe', 'rope', H.look(colour, [*FIX, 'fine'], .3, .6), a, b, r, on=[]) for a, b in zip(pts, pts[1:])]
def hang(a, b, sag, n=6): return [tuple(a[i] + (b[i] - a[i]) * k / n - (sag * 4 * (k / n) * (1 - k / n) if i == 1 else 0) for i in range(3)) for k in range(n + 1)]
def words(d, name, side, u, y, t, h=.14, colour='#c9c4b2', worn=.4, z=None):
    """painted on the wall of a passage that climbs: the room is a slice of it"""
    from farm_deep_dress import Room
    v = d.by[name]; r = Room(d, name, (v.x0, v.x1, z - 1.6, z + 1.6), v.at(z)) if z is not None else Room(d, name); r.text(side, u, y, t, h, colour, worn); r.done()
def frame_(H, m, w, y, z, h, tilt=0.):
    """a set of timbers in a passage along z"""
    for u in (-1, 1): H.add('beam', 'wood', wood(H), (m + u * (w / 2 - .09), y + h / 2 - .06, z), (.17, h, .16), turn(X, tilt * u), on=[])
    H.add('beam', 'wood', wood(H), (m, y + h - .04, z), (w + .1, .17, .18), turn(X, tilt), on=[])
def icetunnel(d):
    v = d.by['deep.icetunnel']; m, w = (v.x0 + v.x1) / 2, v.x1 - v.x0; a = math.atan2(v.y1 - v.y0, v.z1 - v.z0); tilt = turn(X, -a)
    with World(d, v.of) as H:
        n = int((v.z1 - v.z0 - 1.6) / .82)
        for k in range(n):                                                     # planks laid across the ice, one gone here and there: one sees at once where the way is
            z = v.z0 + 1. + .82 * k
            if h01('plank', k) < .10: continue
            H.add('plank', 'wood', wood(H, .5 + .4 * h01('pa', k)), (m - .22 + .08 * h01('px', k), v.at(z) + .022, z), (1.34 + .2 * h01('pw', k), .044, .20), turn(Y, .10 * (h01('pt', k) - .5)), on=[])
        for u in (-.62, .20): [H.add('beam', 'wood', wood(H), (m + u, v.at(z) + .004, z), (.07, .03, 2.72), tilt, on=[]) for z in [v.z0 + 1.6 + 2.66 * k for k in range(int((v.z1 - v.z0 - 3) / 2.66) + 1)]]
        P = []
        for k in range(15):                                                    # iron pins and a rope to hold on to, on the west side; a cloth on every third
            z = v.z0 + 1.6 + 3.92 * k; x = v.x0 + .20; y = v.at(z); H.add('pipe', 'steel', H.look('#5a4a40', ['dry', 'foot', 'bed'], .3, .8), (x, y + .48, z), (.035, 1.02, .035), on=[]); P.append((x, y + .92, z))
            if k % 3 == 1: H.add('cloth', 'cloth', H.look('#a03028', [*FIX, 'fine'], .6, .5), (x + .02, y + .80, z + .05), (.015, .22, .13), turn(X, .15), on=[])
        for p, q in zip(P, P[1:]): rope(H, hang(p, q, .16))
        for k in range(8):                                                     # sets of timber, bent by the ice, and what hangs down behind them
            z = v.z0 + 4.2 + 7.1 * k; frame_(H, m, w - .04, v.at(z), z, v.h - .06, .03 * (h01('tb', k) - .5) * 2)
        for k in range(46):
            z = v.z0 + 1.2 + (v.z1 - v.z0 - 2) * h01('ic', k); l = .12 + .55 * h01('ic', k, 1) ** 2; e = 1 if h01('ic', k, 2) < .5 else -1; H.add('cone', 'ice', H.look(0, [*FIX, 'fine'], 0, .2), (m + e * (w / 2 - .12 - .35 * h01('ic', k, 3) ** 2), v.at(z) + v.h - l / 2 + .02, z), (.05 + l * .16, l, .05 + l * .16), turn(Z, PI), on=[])
        for k in range(26):                                                    # ice that came down, swept to the sides
            z = v.z0 + 2 + (v.z1 - v.z0 - 4) * h01('ch', k); s = .10 + .26 * h01('ch', k, 1) ** 2; e = 1 if k % 3 else -1; H.add('chunk', 'ice', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .3), (m + e * (w / 2 - .14 - .1 * h01('ch', k, 2)), v.at(z) + s * .25, z), (s * 1.3, s * .8, s), turn(Y, k), on=[])
        for u, r in ((.08, .055), (.16, .035)): [H.rod('pipe', 'rubber', H.look('#0d0f10', ['dry', 'foot', 'bed'], .05, .3), (v.x1 - u, v.at(p) + 1.55 + u, p), (v.x1 - u, v.at(q) + 1.55 + u, q), r, on=[]) for p, q in zip([v.z0 + .4 + 5.2 * k for k in range(12)], [v.z0 + .4 + 5.2 * k for k in range(1, 12)])]      # two cables down the east wall
        z = 413.4; x = v.x1 - .30; y = v.at(z); H.push(x, y, z, PI / 2); H.prop('robot/hand', 0, .06, -.02, 0.); H.pop(); H.boxnav(x - .34, x + .4, z - .55, z + .55, y, y + 2., 0)      # halfway, in the dead lamp's dark: one of them, grown into the wall
        for k in range(9): s = .34 + .4 * h01('gr', k); H.add('rock', 'ice', H.look(0, ['dry', 'foot'], 0, .1), (x + .16 + .12 * h01('gr', k, 1), y + .10 + .22 * k, z + .9 * (h01('gr', k, 2) - .5)), (s, s * 1.1, s * 1.1), turn(Y, k), on=[])
        for z, x, yaw, n in ((v.z0 + 2.2, v.x1 - .42, .3, 'Lantern_01'), (431., v.x1 - .4, .8, 'wooden_bucket_01'), (404.2, v.x1 - .38, 1.2, 'picke_dirty_01')): H.prop(n, x, v.at(z) + .02, z, yaw)
    for z, t in ((390., '2 M DOWN'), (411., '6 M DOWN'), (433., '10 M DOWN')): words(d, 'deep.icetunnel', 'e', 0, 1.15, t, .15, '#c9a227', .45, z)
    words(d, 'deep.icetunnel', 'w', 0, 1.35, 'HOLD THE ROPE', .13, '#c9c4b2', .4, 385.2); words(d, 'deep.icetunnel', 'w', 0, 1.35, 'IT WAS HERE BEFORE THE ICE', .10, '#6d1f18', .35, 417.)
def crawl(d):
    v = d.by['deep.crawl']; m = (v.z0 + v.z1) / 2; y = v.y0
    with World(d, v.of) as H:
        for k in range(5):                                                     # short props and boards that hold the roof where it wanted to come down too
            x = v.x0 + 1.1 + 1.55 * k; [H.add('beam', 'wood', wood(H), (x, y + .46, m + e * .64), (.11, .92, .10), turn(X, .07 * e * h01('cp', k, e)), on=[]) for e in (-1, 1)]; H.add('plank', 'wood', wood(H), (x, y + .945, m), (.24, .05, 1.36), turn(X, .03 * (h01('cq', k) - .5)), on=[])
        [H.add('plank', 'wood', wood(H, .8), (v.x0 + .9 + 1.7 * k, y + .015, m + .06 * (k % 2)), (1.62, .03, .40), turn(Y, .05 * (k % 3 - 1)), on=[]) for k in range(5)]
        for k in range(26): s = .06 + .16 * h01('cs', k) ** 2; e = 1 if h01('cs', k, 3) < .5 else -1; H.add('chunk', 'stone', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .5), (v.x0 + .2 + (v.x1 - v.x0 - .4) * h01('cs', k, 1), y + s * .3, m + e * (.44 + .20 * h01('cs', k, 2))), (s * 1.3, s * .8, s), turn(Y, k), on=[])
        for x, e in ((-143.9, .46), (-141.2, -.48), (-138.6, .44)): led(H, (x, y + .05, m + e), (.15, .018, .018), '#3dff8c', 'beacon')                 # light sticks: somebody marked the way through
        H.rod('rope', 'rope', H.look('#7d6f55', [*FIX, 'fine'], .3, .6), (v.x0 - .8, y + .03, m - .36), (v.x1 + .7, y + .03, m - .30), .022, on=[]); H.prop('garden_gloves_01', -140.2, y + .03, m + .30, .7); H.prop('pastic_torch_6v', -142.3, y + .03, m - .30, 1.9)
    words(d, 'deep.crawl', 'n', 1.2, .52, 'NO FLAME', .15, '#c9a227'); words(d, 'deep.crawl', 's', -1.5, .55, 'HOLD YOUR BREATH', .10)
def wayout(d):
    v = d.by['deep.wayout']; m, w = (v.x0 + v.x1) / 2, v.x1 - v.x0; a = math.atan2(v.y1 - v.y0, v.z1 - v.z0)
    with World(d, v.of) as H:
        for k in range(int((v.z1 - v.z0 - 1.) / .95)):                          # treads cut into the slope, held by round logs: the way up, by hand
            z = v.z0 + .7 + .95 * k; H.add('log', 'wood', wood(H, .8), (m + .04 * (h01('st', k) - .5), v.at(z) + .02, z), (.13, w - .34, .13), turn(Z, PI / 2), on=[]); h01('sp', k) < .8 and [H.add('stick', 'wood', wood(H, .8), (m + e * (w / 2 - .24), v.at(z) + .05, z + .08), (.045, .26, .045), on=[]) for e in (-1, 1)]
        for k in range(7): z = v.z0 + 3. + 5.7 * k; frame_(H, m, w - .02, v.at(z), z, v.h - .05, .05 * (h01('wo', k) - .5))
        for k in range(26):                                                    # the nearer the brook, the more roots come through the roof
            q = h01('rt', k) ** .6; z = v.z0 + 14 + (v.z1 - v.z0 - 14.5) * q; l = (.18 + .7 * h01('rt', k, 1)) * (.4 + .6 * q); x = m + (w - .3) * (h01('rt', k, 2) - .5); y = v.at(z) + v.h + .03; b = (x + .16 * (h01('rt', k, 3) - .5), y - l * .55, z + .14 * (h01('rt', k, 4) - .5)); c = H.look('#4a3826', [*FIX, 'fine'], 0, .8); H.rod('stick', 'wood', c, (x, y, z), b, .022, on=[]); H.rod('stick', 'wood', c, b, (b[0] + .2 * (h01('rt', k, 5) - .5), y - l, b[2] + .1), .012, on=[])
        for k in range(22): z = v.z0 + 1 + (v.z1 - v.z0 - 2) * h01('ws', k); s = .10 + .24 * h01('ws', k, 1) ** 2; e = 1 if k % 2 else -1; H.add('chunk', 'stone', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .5), (m + e * (w / 2 - .12 - .06 * h01('ws', k, 2)), v.at(z) + s * .25, z), (s * 1.2, s * .8, s), turn(Y, k), on=[])
        P = [(v.x0 + .15, v.at(z) + .95, z) for z in [v.z0 + 1. + 4.8 * k for k in range(9)]]; [H.add('pipe', 'steel', H.look('#5a4a40', ['dry', 'foot', 'bed'], .3, .8), (p[0] - .06, p[1], p[2]), (.03, .20, .03), turn(Z, PI / 2), on=[]) for p in P]; [rope(H, hang(p, q, .14)) for p, q in zip(P, P[1:])]
        for z, x, yaw, n in ((v.z0 + 2.4, m + .72, .4, 'Lantern_01'), (v.z0 + 21., m + .74, 1.1, 'vintage_suitcase__vintage_suitcase_01_bottom'), (v.z0 + 22., m + .70, .3, 'rubber_boots'), (v.z0 + 33., m - .72, 2., 'rusted_spade_01')): H.prop(n, x, v.at(z) + .02, z, yaw)
    words(d, 'deep.wayout', 'e', 0, 1.35, 'UP', .30, '#c9a227', .3, 462.6); words(d, 'deep.wayout', 'e', 0, 1.3, 'DO NOT RUN. IT HEARS FEET', .09, '#c9c4b2', .35, 475.); words(d, 'deep.wayout', 'w', 0, 1.35, 'I CAN SMELL THE RAIN', .10, '#c9c4b2', .3, 494.)
def stairs(d):
    from farm_deep_dress import Room
    v = d.by['deep.stairs']; mid = (291.5 + 284.5) / 2
    for y, t, u, s_ in ((291.5, '1 SHELTER', .4, .26), (284.5, '2 WORKS', .4, .26)): r = Room(d, 'deep.stairs', (v.x0, v.x1, 380., 382.2), y); r.text('e', .1, 1.75, t.split()[0], .55, '#c9a227'); r.text('n', -1.1, 1.72, t.split()[1], .17); r.done()
    r = Room(d, 'deep.stairs', (v.x0, v.x1, 387.8, 390.), mid); r.wall('s', -1.5, 'korean_fire_extinguisher_01', reach=.8); r.wall('s', 1.4, 'wooden_crate_01', reach=.8); r.text('s', .2, 1.7, 'COUNT THE STEPS. THEY CHANGE', .08, '#c9c4b2', .35); r.papers(.4, 0, 4, .5); r.fx('drip', .6, 5.6, .2); r.done()
    with World(d, v.of) as H:
        for u, c, r in ((-75.84, '#8a4a32', .12), (-75.62, '#59666b', .08)): H.rod('pipe', 'steel', H.look(c, ['dry', 'foot', 'bed'], .35, .6), (u, 284.5, 389.86), (u, 294.4, 389.86), r, on=[])
def boat(H, x, z, yaw):
    """a flat boat of boards: how one got to the island before there were bridges"""
    W = lambda c, a=.6: H.look(c, ['dry', 'foot', 'bed'], .5, a); H.push(x, WATER - .10, z, yaw); [H.add('plank', 'wood', W(0), (0, .02, u), (3.1, .035, .24), on=[]) for u in (-.36, -.12, .12, .36)]
    for e in (-1, 1): [H.add('plank', 'wood', W('#3f5a4a'), (0, .13 + .19 * j, e * (.49 + .035 * j)), (3.5 + .12 * j, .18, .028), turn(X, .16 * e), on=[]) for j in range(2)]; H.add('plate', 'wood', W('#3f5a4a'), (e * 1.72, .21, 0), (.03, .52, 1.02), turn(Z, -.55 * e), on=[])
    for u in (-.75, .55): H.add('plank', 'wood', W(0), (u, .30, 0), (.26, .035, 1.0), on=[])
    H.rod('stick', 'wood', W(0), (-1.1, .36, .15), (1.25, .40, .32), .045, on=[]); H.add('plank', 'wood', W(0), (1.45, .40, .34), (.50, .025, .15), turn(Y, -.07), on=[]); H.add('plate', 'glass', H.look('#0c1112', ['dry', 'foot', 'bed', 'fine'], 0, .05), (.1, .045, 0), (2.6, .004, .84), on=[]); H.pop()
def hall(d):
    with World(d, 'd3-hall') as H:
        boat(H, -104.6, 443.4, .22); rope(H, hang((-106.2, 272.42, 443.0), (-107.38, 273.2, 442.2), .25, 5), .028)
        for a, b, c in ((-88.72, 422.7, 433.9), (-87.28, 422.7, 433.9)):        # small blue lights at the edge of the bridges, every two metres: the way over the water
            [led(H, (a, L3 + .10, b + .9 + 2. * k), (.03, .025, .10)) for k in range(6)]
        for x0, x1 in ((-107.3, -95.1), (-80.9, -68.7)): [led(H, (x0 + 1.1 + 2. * k, L3 + .10, z), (.10, .025, .03)) for k in range(6) for z in (439.28, 440.72)]
        # a chain hoist over the water west of the island: a rail under the roof, a hook, and what it was lifting when the current went: a cabinet on its side, half in the water
        S = lambda c: H.look(c, ['dry', 'foot', 'bed'], .4, .6); H.add('beam', 'steel', S('#4a5153'), (-101.5, 286.9, 431.), (17., .34, .18), on=[]); [H.rod('pipe', 'steel', S('#4a5153'), (x, 286.9, 431.), (x, 287.75, 431.), .05, on=[]) for x in (-109, -104, -99, -94)]; H.add('box', 'painted', S(YELLOW), (-101., 286.45, 431.), (.9, .55, .6), on=[])
        for e in (-.10, .10): H.rod('pipe', 'steel', S('#2d3133'), (-101. + e, 286.2, 431.), (-101. + e, 274.75, 431.), .028, on=[])
        H.add('box', 'steel', S(YELLOW), (-101., 274.6, 431.), (.34, .36, .22), on=[]); H.add('ring', 'iron', S('#2d3133'), (-101., 274.25, 431.), (.34, .06, .34), turn(X, PI / 2), on=[])
        for e in (-1, 1): H.rod('pipe', 'steel', S('#2d3133'), (-101., 274.12, 431.), (-101. + .75 * e, 273.1 + .18 * e, 431. + .1 * e), .02, on=[])
        H.add('box', 'steel', S('#1a1d1f'), (-101., 272.62, 431.), (2.3, .95, .90), turn(Z, .24), on=[]); [led(H, (-101. + .3 * k - .6, 273.115 + .072 * k, 431.462), (.05, .02, .01), '#ff4a3d' if k % 2 else '#ffb13d') for k in range(4)]
        for k, (x, z) in enumerate(((-99.2, 425.3), (-83.1, 428.8), (-74.4, 447.2), (-97.4, 449.4), (-78.9, 431.6), (-90.2, 450.9))):          # what floats
            q = h01('fl', k); yaw = 6 * q
            if k % 3 == 0: H.add('can', 'steel', H.look(('#35506a', '#7a4a2c')[k % 2], ['dry', 'foot', 'bed'], .4, .7), (x, WATER + .03, z), (.58, .88, .58), turn((math.cos(yaw), 0, math.sin(yaw)), PI / 2), on=[])
            else: [H.add('plank', 'wood', wood(H, .9), (x + .3 * j, WATER + .0, z + .22 * j), (1.9 - .5 * j, .05, .20), turn(Y, yaw + .5 * j), on=[]) for j in range(3)]
        for k in range(3):                                                     # cables that leave the island over the water and go down into the dark
            x = -93.8 + 5.6 * k; P = [(x, L3 + .05, 445.7), (x + .1, L3 + .02, 446.15), (x + .3 * k, WATER - .3, 447.2), (x + .5 * k - .4, WATER - 2.2, 450.5)]; [H.rod('pipe', 'rubber', H.look('#0c0e0f', ['dry', 'foot', 'bed'], .05, .2), p, q, .12, on=[]) for p, q in zip(P, P[1:])]
        for x, z, l in ((-97.6, 436.5, 2.4), (-78.2, 443.5, 3.1), (-104., 452., 4.), (-72.2, 434.5, 3.5), (-91., 429., 5.), (-84.5, 453., 3.)): H.rod('pipe', 'steel', S('#2d3133'), (x, 287.7, z), (x + .2, 287.7 - l, z), .035, on=[]); H.add('box', 'steel', S('#3a4042'), (x + .2, 287.6 - l, z), (.18, .26, .10), on=[])     # chains from the roof
def low(d):
    for f in (icetunnel, crawl, wayout, stairs, hall): f(d)
