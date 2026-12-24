"""What can kill one in the halls and what is worth the way: the torn cables in the water, the bad air at the fall and its fan, thirty things to carry off. src/deep/perils.cpp knows all of it by its spots (deep.wet.*, deep.fan, deep.find.*).
Called by farm_deep.py after farm_deep_rooms.furnish(), so that nothing here stands in a thing of there."""
import math
from farm_yard import h01, turn, X, Y, Z, DARK, YELLOW
PI = math.pi
def size(d, n): v = d.by[n]; return (v.x1 - v.x0) / 2, (v.z1 - v.z0) / 2
def open_(d, n, x, z, r):
    """no door and no opening within r of this place"""
    v = d.by[n]; a, b = (v.x0 + v.x1) / 2 + x, (v.z0 + v.z1) / 2 + z
    return all(math.hypot(max(g.x0 - a, 0, a - g.x1), max(g.z0 - b, 0, b - g.z1)) > r for g in d.V if g is not v and (g.gate or min(abs(g.x0 - v.x1), abs(g.x1 - v.x0), abs(g.z0 - v.z1), abs(g.z1 - v.z0)) < .05) and g.y0 < v.y0 + 2 and g.x1 > v.x0 - .7 and g.x0 < v.x1 + .7 and g.z1 > v.z0 - .7 and g.z0 < v.z1 + .7 and abs(g.y0 - v.y0) < 1.5)
def empty(H, x, z, r):
    """nothing that one walks round stands here (frame of the room)"""
    a, _, b, _ = H.world_of(x, 0, z)
    for px, pz, yaw, hx, hz, *_ in H.nav:
        c, s = math.cos(yaw), math.sin(yaw); dx, dz = a - px, b - pz
        if abs(dx * c - dz * s) < hx + r and abs(dx * s + dz * c) < hz + r: return False
    return True
def corner(d, n, key, r=.42, off=.34):
    """a free place at a wall: x, z and the yaw of somebody who looks at the wall"""
    hx, hz = size(d, n); H = d.into(n); out = None
    for wide in (r, r * .6, 0.):
        for k in range(60):
            q = int(h01('peril', n, key, k) * 3.999); f = 2 * h01('peril2', n, key, k) - 1
            x, z, yaw = ((-hx + off, f * (hz - .6), PI / 2), (hx - off, f * (hz - .6), -PI / 2), (f * (hx - .6), -hz + off, 0.), (f * (hx - .6), hz - off, PI))[q]
            if open_(d, n, x, z, 1.05) and empty(H, x, z, wide): out = (x, z, yaw); break
        if out: break
    H.pop(); return out or (0., 0., 0.)
def chest(H, colour):
    """a steel box on two blocks, its lid a hand open"""
    b = H.add('box', 'steel', H.c(colour, 'in', 'thing', paint=.35, age=.6), (0, .20, 0), (.62, .34, .38)); H.add('plate', 'steel', H.c(colour, 'in', 'thing', paint=.35, age=.6), (0, .43, -.10), (.64, .02, .40), turn(X, .35), on=[b]); [H.add('box', 'steel', H.c('#2d3133', 'in', 'thing', 'fine'), (u, .30, .195), (.05, .07, .015), on=[b]) for u in (-.2, .2)]
def stand(H, colour):
    """a small cupboard with an open front"""
    s = [H.add('plate', 'steel', H.c(colour, 'in', 'thing', paint=.3, age=.5), (u, .42, 0), (.02, .84, .36)) for u in (-.28, .28)]; [H.add('plate', 'steel', H.c(colour, 'in', 'thing', paint=.3, age=.5), (0, y, 0), (.56, .02, .36), on=s) for y in (.05, .42, .84)]; H.add('plate', 'steel', H.c(colour, 'in', 'thing', paint=.3, age=.5), (0, .42, -.17), (.56, .80, .012), on=s)
# what lies on it: a shape or two that say from three metres what it is
def thing(H, kind, y):
    a = lambda k, m, c, p, s, q=(0, 0, 0, 1), **w: H.add(k, m, H.c(c, 'in', 'thing', 'fine', **w), p, s, q, strong=40)
    if kind == 'mask': a('sphere', 'rubber', '#1f2322', (0, y + .10, 0), (.20, .22, .20)); [a('cylinder', 'glass', '#6d7a72', (u, y + .13, .09), (.07, .02, .07), turn(X, PI / 2)) for u in (-.045, .045)]; a('can', 'steel', '#5b6a4a', (0, y + .03, .13), (.10, .07, .10), turn(X, PI / 2))
    elif kind == 'med': a('box', 'painted', '#d8d8d0', (0, y + .08, 0), (.34, .16, .22)); [a('plate', 'painted', '#a03028', (0, y + .08, .1115), s) for s in ((.10, .03, .002), (.03, .10, .002))]
    elif kind == 'rounds': [a('box', 'painted', ('#4c5439', '#5a4a34')[k % 2], (-.12 + .13 * k, y + .05, .02 * k), (.11, .10, .17)) for k in range(3)]
    elif kind == 'cells': [a('can', 'plastic', '#c9a227', (-.12 + .06 * k, y + .04, 0), (.035, .08, .035)) for k in range(5)]
    elif kind == 'roll': a('cylinder', 'paper', '#d8cfb4', (0, y + .04, 0), (.07, .34, .07), turn(Z, PI / 2)); a('box', 'cloth', '#5a2e2a', (.02, y + .02, .10), (.24, .035, .17))
    elif kind == 'reel': a('cylinder', 'steel', '#9a9c98', (0, y + .02, 0), (.27, .03, .27)); a('cylinder', 'plastic', '#17191a', (0, y + .02, 0), (.20, .035, .20))
    elif kind == 'dial': a('box', 'painted', '#c9a227', (0, y + .08, 0), (.24, .14, .13)); a('cylinder', 'glass', '#d8d6c8', (.04, y + .10, .066), (.09, .01, .09), turn(X, PI / 2)); a('pipe', 'steel', '#a5a7a2', (-.05, y + .19, 0), (.02, .16, .02), turn(Z, PI / 2))
    elif kind == 'gold': [a('box', 'copper', '#c8a24a', (-.09 + .09 * (k % 3), y + .02 + .038 * (k // 3), 0), (.08, .036, .19)) for k in range(5)]
    elif kind == 'cloth': a('box', 'canvas', '#4c5439', (0, y + .06, 0), (.40, .11, .28), paint=.8)
    elif kind == 'eye': a('sphere', 'glass', '#1b1d1e', (0, y + .07, 0), (.14, .14, .14)); a('cylinder', 'electronics', '#a03028', (0, y + .07, .066), (.04, .012, .04), turn(X, PI / 2))
    elif kind == 'coil': a('ring', 'cloth', '#8a7a52', (0, y + .03, 0), (.30, .07, .30)); a('ring', 'cloth', '#8a7a52', (.01, y + .08, 0), (.27, .06, .27))
    elif kind == 'food': [a('can', 'steel', ('#9a3324', '#7a7a3c', '#3f5a6a')[k % 3], (-.15 + .10 * k, y + .055, .04 * (k % 2)), (.075, .11, .075)) for k in range(4)]
    else: a('box', 'painted', '#5b6a5a', (0, y + .07, 0), (.26, .13, .18))
# id (as in perils.cpp), room, what it looks like, on what
FINDS = (('mask', 'deep.lock', 'mask', 0), ('mask2', 'deep.falleast', 'mask', 1), ('med', 'deep.sickbay', 'med', 0), ('med2', 'deep.icehead', 'med', 1), ('tins', 'deep.kitchen', 'food', 0), ('tins2', 'deep.icecave', 'food', 1), ('cells', 'deep.radio', 'cells', 0), ('cells2', 'deep.coldplant', 'cells', 1), ('rounds', 'deep.dorm2', 'rounds', 1), ('rounds2', 'deep.assembly', 'rounds', 1), ('rounds3', 'deep.turbine', 'rounds', 1), ('rounds4', 'deep.dorm1', 'rounds', 1),
         ('dial', 'deep.maproom', 'dial', 0), ('roll', 'deep.archive', 'roll', 0), ('tape', 'deep.radio', 'reel', 0), ('film', 'deep.gallery', 'reel', 0), ('deed', 'deep.vault', 'roll', 0), ('gold', 'deep.vault', 'gold', 1), ('plates', 'deep.vault', 'cloth', 1), ('cord', 'deep.cistern', 'coil', 1), ('cord2', 'deep.lobby3', 'coil', 1), ('foil', 'deep.coldplant', 'box', 0), ('strips', 'deep.assembly', 'box', 0), ('noisebox', 'deep.assembly', 'box', 1), ('tag', 'deep.nursery', 'eye', 1),
         ('earstone', 'deep.office', 'box', 0), ('whisper', 'deep.gallery', 'box', 1), ('lunch', 'deep.icecave', 'box', 1), ('lamp', 'deep.generator', 'box', 1), ('pliers', 'deep.pumps', 'box', 0))
def finds(d):
    for i, (key, n, kind, on) in enumerate(FINDS):
        x, z, yaw = corner(d, n, key); H = d.into(n); H.push(x, 0, z, yaw + PI); c = ('#5b6a5a', '#56615c', '#6d5a2a', '#4c6273')[i % 4]
        if on: chest(H, c); y = .37; H.push(0, 0, .0, 0)
        else: stand(H, c); y = .85; H.push(0, 0, .02, 0)
        thing(H, kind, y); H.spot('deep.find.' + key, 'find', 0, y + .06, 0); H.pop(); H.boxnav(-.32, .32, -.2, .2, 0, .6 if on else .9, 4); H.pop(); H.pop()
def wet(d, key, n, at, half, ceiling):
    """water on the floor of a passage and the cable that hangs into it. at: along z or x from the middle of the room"""
    v = d.by[n]; H = d.into(n, *at); hx, hz = half
    for k in range(9):                                                     # a pool has no corners: flat round pieces one over the other
        a = k * 2.4; f = .55 * math.sqrt(k / 8); r = .9 + .9 * h01('pool', key, k); x, z = f * hx * math.cos(a), f * hz * math.sin(a); H.add('cylinder', 'glass', H.look('#20302e', ['in', 'thing', 'fine', 'skin:concwet'], .1, .1), (x, .004 + .0006 * k, z), (min(2 * hx - .06 - 2 * abs(x), r * hx * 1.1), .006, min(2 * hz - .06 - 2 * abs(z), r * hz * .8)), strong=20)
    s = -1 if h01(key) < .5 else 1; e = (s * (hx - .14), 0) if hx < hz else (0, s * (hz - .14)); H.cable([(e[0], ceiling - .02, e[1]), (e[0] * .93, ceiling * .55, e[1] * .93), (e[0] * .7, .5, e[1] * .7), (e[0] * .45, .03, e[1] * .45)], .022, '#14161a'); H.add('box', 'steel', H.c('#59605f', 'in', 'thing', paint=.3, age=.6), (e[0], ceiling - .10, e[1]), (.26, .18, .26)); H.add('cone', 'copper', H.c('#b87a4a', 'in', 'thing', 'fine'), (e[0] * .44, .04, e[1] * .44), (.05, .08, .05), turn(Z, 1.2))
    H.spot('deep.wet.' + key, 'livewater', 0, 0, 0); H.spot('deep.wetend.' + key, 'livewater', e[0] * .45, .05, e[1] * .45); long = hx > hz; H.pop()
    for sg in (-1, 1):                                                     # somebody has put up a board, on both sides
        H = d.into(n, at[0] + (sg * (hx + .7) if long else v.x1 - v.x0 > 2.2 and .7 or .5), at[1] + (.5 if long else sg * (hz + .7))); H.push(0, 0, 0, (-PI / 2 if sg > 0 else PI / 2) if long else (0 if sg > 0 else PI)); b = H.add('plate', 'painted', H.c(YELLOW, 'in', 'thing', paint=.4, age=.4), (0, .32, 0), (.34, .60, .012), turn(X, .2), strong=60); H.add('cone', 'painted', H.c('#17191a', 'in', 'thing', 'fine'), (0, .36, .012), (.16, .24, .012), turn(X, .2), on=[b]); H.pop(); H.pop()
def air(d):
    """the fan at the fall: a duct along the ceiling into the rubble, a red knife switch; pipes that end in the stone"""
    n = 'deep.falleast'; hx, hz = size(d, n); H = d.into(n); D = H.c('#7c817c', 'in', 'thing', 'ribbed', paint=.2, age=.5); H.add('cylinder', 'steel', D, (-.6, 1.98, -hz + .30), (.46, 2 * hx - 1.6, .46), turn(Z, PI / 2)); f = H.add('box', 'steel', H.c('#41584a', 'in', 'thing', paint=.35, age=.6), (hx - 1.05, 1.86, -hz + .36), (.8, .7, .62)); H.add('cylinder', 'iron', H.c('#2d3133', 'in', 'thing', paint=.2), (hx - .62, 1.86, -hz + .36), (.52, .06, .52), turn(Z, PI / 2), on=[f])
    b = H.add('box', 'painted', H.c('#8c2f24', 'in', 'thing', paint=.4, age=.4), (hx - 1.05, 1.22, -hz + .10), (.30, .40, .14)); H.add('box', 'steel', H.c(YELLOW, 'in', 'thing', paint=.2), (hx - 1.05, 1.28, -hz + .20), (.05, .20, .06), on=[b]); H.rod('pipe', 'steel', H.c('#59666b', 'in', 'thing'), (hx - 1.05, 1.42, -hz + .08), (hx - 1.05, 1.55, -hz + .08), .03, on=[b]); H.spot('deep.fan', 'switch', hx - 1.05, 1.25, -hz + .22); H.pop()
    H = d.into('deep.fallwest'); hx, hz = size(d, 'deep.fallwest'); b = H.add('plate', 'painted', H.c(YELLOW, 'in', 'thing', paint=.4, age=.6), (-hx + .9, 1.45, hz - .03), (.50, .36, .01), strong=60); H.add('sphere', 'painted', H.c('#17191a', 'in', 'thing', 'fine'), (-hx + .9, 1.48, hz - .04), (.15, .16, .012), on=[b]); [H.add('plate', 'painted', H.c('#17191a', 'in', 'thing', 'fine'), (-hx + .9, 1.36, hz - .038), (.24, .025, .008), turn(Z, a), on=[b]) for a in (-.5, .5)]; H.pop()
def furnish(d): air(d); wet(d, 'a', 'deep.loweast', (0., 4.2), (1.2, 3.), 2.8); wet(d, 'b', 'deep.quarryway', (-9., 0.), (2.4, 1.2), 2.5); finds(d)
