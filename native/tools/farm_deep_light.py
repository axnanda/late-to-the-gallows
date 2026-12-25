"""Lamps of the halls under the farm, room by room and by hand: pools of light with dark between them, the next pool always in sight, a lamp at every place where one has to decide, and a few stretches one crosses with a torch (ringsouth, dorm2, the cistern, fallwest and the crawl, the middle of the ice tunnel and of the way out).
Upstairs somebody lives: warm bulbs over beds and tables. In the works tubes, many of them worn out. At the bottom a lamp here and there over black water. What each section burns like: src/farm/farm.cpp, lamps().
Each row: room: [(what, x, z), ...] in metres from the middle of the room. t a tube that burns, d one that does not, b a bulb under a shade (what, x, z, height over the floor).
RED: small lamps with a battery of their own over doors that matter. They stay when a section goes dark, so nobody stands without any sign where to go. Called by farm_deep.fittings()."""
import math
import farm_deep_stone as stone
PLAN = {
    'deep.pit': [('t', -1.6, 0)], 'deep.lockpass': [('t', 0, .6)], 'deep.lock': [('t', 0, -1.6), ('d', 0, 1.9)],
    'deep.ringwest': [('t', 0, -17.2), ('d', 0, -11), ('t', 0, -3.6), ('t', 0, 4.2), ('d', 0, 9), ('t', 0, 13.8), ('d', 0, 21.5)], 'deep.ringnorth': [('d', -22, 0), ('t', -16.5, 0), ('d', -8, 0), ('t', -.6, 0), ('d', 8, 0), ('t', 15.6, 0), ('t', 24.2, 0)],
    'deep.spine': [('t', -16.8, 0), ('d', -9, 0), ('t', -.6, 0), ('d', 5, 0), ('t', 11, 0), ('d', 19, 0)], 'deep.ringeast': [('d', 0, -16), ('t', 0, -8.4), ('d', 0, -1), ('t', 0, 7.0), ('d', 0, 14), ('t', 0, 22.6)], 'deep.ringsouth': [('d', -21, 0), ('t', -10.6, 0), ('d', -2, 0), ('d', 6, 0), ('t', 14.6, 0)],
    'deep.dorm1': [('t', -4.4, 0), ('d', 4, 0), ('b', 4.6, .1, 2.1), ('b', 0, 0, 2.1)], 'deep.dorm2': [('d', -4, 0), ('d', 4, 0), ('b', -4.6, .1, 2.1)], 'deep.canteen': [('t', -4.2, -4.4), ('d', 4.2, -4.4), ('b', 0, -.8, 1.95), ('b', 5, -.8, 1.95), ('b', -5, 2.8, 1.95), ('t', 4.4, 5.2)],
    'deep.kitchen': [('t', -4.2, 1.2), ('t', 4.4, 1.2)], 'deep.maproom': [('b', -1.1, 0, 2.15), ('b', 1.1, 0, 2.15), ('t', 3.4, -4.2), ('d', -3.4, -4.2), ('t', -4.6, 3.6)], 'deep.archive': [('t', 4.6, -.9), ('d', 0, -.9), ('b', -3.8, 2., 2.2)],
    'deep.generator': [('t', -5.6, -5.6), ('t', 6.2, 1.5), ('d', -.5, -5.6), ('t', -.5, 6.2)], 'deep.sickbay': [('t', -2.9, 0), ('t', 3., 0)], 'deep.washroom': [('t', 2.9, 0), ('d', -2.6, 0)], 'deep.radio': [('b', -1.2, -2.4, 2.1), ('b', 2.6, -2.4, 2.1), ('t', 0, 2.2)], 'deep.office': [('b', 0, -1.2, 2.1)],
    'deep.cistern': [('d', -5.6, 0), ('t', 6.2, 1.6), ('d', 0, 0)], 'deep.cellarfoot': [('t', 0, 0)], 'deep.coldpit': [('t', 1.4, 0)], 'deep.coldway': [('t', -7, 0), ('d', 0, 0), ('t', 7.4, 0)], 'deep.lobby1': [('t', .6, 0)],
    'deep.lobby2': [('t', .6, 0)], 'deep.lobby3': [('t', 0, 0)], 'deep.falleast': [('t', 1.7, 0)], 'deep.lowwest': [('t', 0, -13.2), ('d', 0, -7), ('t', 0, -1.6), ('d', 0, 4.5), ('t', 0, 10.8), ('d', 0, 16)],
    'deep.lowspine': [('t', -20.5, 0), ('t', -12.6, 0), ('d', -5, 0), ('t', 4, 0), ('t', 12.2, 0), ('d', 20, 0)], 'deep.loweast': [('t', 0, -12.4), ('d', 0, -6), ('t', 0, 1.2), ('d', 0, 6), ('t', 0, 12.2)],
    'deep.coldplant': [('t', -3.1, -2), ('d', 3.1, -2), ('t', 3.1, 7.6), ('d', -3.1, 7.6), ('t', 7.4, -6.6), ('t', -7.6, 4.6)], 'deep.assembly': [('t', -10.4, 0), ('d', -3, 0), ('t', 6.4, -8), ('d', 3.4, 8.2), ('t', 11, 4.6)],
    'deep.nursery': [('t', -9.6, -3.6), ('d', -3, 3.6), ('t', 1.6, 3.6), ('d', 2, -3.6), ('t', 10., -3.6), ('t', -10., 7.4)], 'deep.pumps': [('t', -8.6, -5), ('d', -2, -5), ('t', 3.4, -5), ('t', 9.6, 4.8), ('d', 2, 6), ('t', -6, 6.6)],
    'deep.gallery': [('t', -30.6, 0), ('d', -21, 0), ('t', -12, -.9), ('d', -3, 0), ('t', 7.4, -.9), ('d', 15, 0), ('t', 21.6, 0), ('t', 30.6, 0)],
    'deep.icecave': [('b', -5., -4.2, 2.9), ('b', 3.4, .6, 2.9), ('b', -2.4, 5.4, 2.9)], 'deep.icehead': [('b', -.6, .4, 2.5)],
    'deep.turbine': [('t', -5.6, -7.6), ('t', 4.8, -3), ('d', 0, 3), ('t', -5.4, 3), ('t', 5.6, 8.4)], 'deep.turbineway': [('t', 0, 0)], 'deep.liftway': [('t', 0, .4)], 'deep.quarryway': [('t', -12.6, 0), ('d', -5, 0), ('t', 4.4, 0), ('d', 10, 0), ('t', 15.4, 0)], 'deep.vault': [('t', -4.6, -.6), ('d', 4.6, -.6)]}
# structure, x, y over the sea, z, and the side it looks to
RED = [('d1-west', -130, 293.9, 363.52, 0), ('d1-ring', -77.66, 293.95, 381.2, -90), ('d1-ring', -128.86, 294., 402.5, 90), ('d1-ring', -77.66, 293.95, 413., -90), ('d1-ring', -130.94, 293.95, 400.2, 90), ('d1-cold', -131.1, 293.9, 376.94, 0), ('d1-cellar', -70.9, 294., 413, 90),
       ('d2-ring', -77.66, 286.95, 381.2, -90), ('d2-ring', -130.94, 286.95, 400.2, 90), ('d2-ring', -91.4, 286.95, 392.74, 180), ('d2-gallery', -66.3, 286.95, 417.44, 180), ('d2-west', -151.08, 286.9, 378, -90), ('d2-ring', -130.94, 286.95, 378, 90),
       ('d3-turbine', -128.5, 274.95, 407.06, 0), ('d3-turbine', -116.06, 275.4, 425, -90), ('d3-hall', -65.2, 275.1, 459.9, 180), ('d3-hall', -111.9, 275.3, 425, 90), ('d3-ice', -146.1, 275.1, 447.2, -90), ('d3-hall', -111.9, 275.1, 447.2, 90)]
def bracket(H, x, y, z, ax, sg, long):
    """an arm out of the wall that carries a tube over a quay or the water; the wall stands `long` metres behind it"""
    c = H.c('#474d4f', 'dry', 'foot', paint=.3, age=.5)
    for u in (-.5, .5):
        p = (lambda t, h: (x + u, y + h, z + sg * t)) if ax == 'z' else (lambda t, h: (x + sg * t, y + h, z + u)); H.rod('beam', 'steel', c, p(0, .06), p(long + .12, .06), .05, on=[]); H.rod('beam', 'steel', c, p(.1, .06), p(long + .12, .75), .035, on=[])
def hang(d):
    d.reds = getattr(d, 'reds', [])
    for n, rows in PLAN.items():
        v = d.by[n]; H = d.hut(v.of); x0, z0 = (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2; drop, wire = (.12, 0) if v.h < 4 else (1.5, 1.4); yaw = 0 if v.x1 - v.x0 > v.z1 - v.z0 else math.pi / 2
        for q in rows:
            if q[0] == 'b': y = q[3]; H.lamp(x0 + q[1], v.y0 + y, z0 + q[2], (stone.stands(n, H, 1, 1, x0 + q[1], 0, z0 + q[2])[1] - v.y0 if n in stone.CAVES else v.h) - y - .1)
            elif q[0] == 't': H.tube(x0 + q[1], v.y0 + v.h - drop, z0 + q[2], yaw, wire)
            else: dead(H, x0 + q[1], v.y0 + v.h - drop, z0 + q[2], yaw, wire)
    # the hall: over the quays and, small and far, along the rock on the other side of the water, so that one sees how large it is
    H = d.hut('d3-hall'); y = 272.5 + 3.2
    for x, on in ((-101, 1), (-93, 0), (-85, 1), (-73, 1)): (H.tube if on else lambda *a: dead(H, *a))(x, y, 419.7, 0); bracket(H, x, y, 419.7, 'z', -1, 1.7)
    for z, on in ((431, 1), (445.4, 1)): (H.tube if on else lambda *a: dead(H, *a))(-110.2, y, z, math.pi / 2); bracket(H, -110.2, y, z, 'x', -1, 1.8)
    for z, on in ((446, 1), (456.4, 1)): (H.tube if on else lambda *a: dead(H, *a))(-65.7, y, z, math.pi / 2); bracket(H, -65.7, y, z, 'x', 1, 1.7)
    for x, on in ((-104, 1), (-92.5, 1), (-81, 0), (-74, 1)): (H.tube if on else lambda *a: dead(H, *a))(x, y - .5, 458.7, 0); bracket(H, x, y - .5, 458.7, 'z', 1, 1.3)
    # the shafts one climbs: a lamp on the wall across from the rungs
    d.hut('d1-west').wall_lamp(-130, 296.3, 345.28, math.pi); d.hut('d1-cold').wall_lamp(-154.6, 297.2, 377.28, math.pi); d.hut('d2-west').wall_lamp(-156.5, 289.6, 380.23, math.pi)
    for of, x, y, z, a in RED:
        H = d.hut(of); a = math.radians(a); H.push(x, y, z, a); b = H.add('box', 'steel', H.c('#2d3133', 'dry', 'foot', paint=.2), (0, 0, .03), (.34, .15, .06), on=[]); H.add('box', 'electronics', H.look('#ff3b26', ['in', 'thing', 'led'], 0, .05), (0, 0, .064), (.28, .09, .012), on=[b]); H.pop()
        d.reds.append(dict(kind='red', at=[x + math.sin(a) * .16, y - .06, z + math.cos(a) * .16], to=None, power=1, on=1, place='deep'))
def dead(H, x, y, z, yaw=0., wire=0.):
    """a fitting whose tubes are grey"""
    H.push(x, y, z, yaw); h = H.add('box', 'painted', H.c('#a9aca6', 'in', 'thing', paint=.1, age=.6), (0, 0, 0), (1.30, .055, .15)); [H.add('glass', 'glass', H.c('#8f928c', 'in', 'thing', 'fine'), (u, -.042, 0), (.58, .024, .024), on=[h]) for u in (-.32, .33)]
    if wire: [H.add('pipe', 'wire', H.c('#1c1d1e', 'in', 'thing', 'fine'), (u, wire / 2, 0), (.006, wire, .006), on=[h]) for u in (-.5, .5)]
    H.pop()
