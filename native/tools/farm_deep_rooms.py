"""What stands in the halls under the farm. farm_deep.py makes the rooms and calls furnish(d); here every room gets its things.
H = d.into(room) is the toolbox of tools/farm_yard.py with its frame on the middle of the room's floor (x east, z south, world axes); H.pop() gives it back. boxnav() tells guards and machines what to go round."""
import math
import farm_soft as soft
from farm_yard import h01, turn, X, Y, Z, DARK, YELLOW, STEEL, drone
PI = math.pi; OLIVE_ = '#4c5439'; GREY = '#6b7074'
def free(d, name, x, z, r=1.25):
    """no thing in front of a door or an opening: x, z from the middle of the room"""
    v = d.by[name]; X0, Z0 = (v.x0 + v.x1) / 2 + x, (v.z0 + v.z1) / 2 + z
    return all(math.hypot(max(g.x0 - X0, 0, X0 - g.x1), max(g.z0 - Z0, 0, Z0 - g.z1)) > r for g in d.V if g is not v and not getattr(g, 'window', False) and (g.gate or min(abs(g.x0 - v.x1), abs(g.x1 - v.x0), abs(g.z0 - v.z1), abs(g.z1 - v.z0)) < .05) and g.y0 < v.y0 + 2 and g.x1 > v.x0 - .7 and g.x0 < v.x1 + .7 and g.z1 > v.z0 - .7 and g.z0 < v.z1 + .7 and abs(g.y0 - v.y0) < 1.5)
def size(d, name): v = d.by[name]; return (v.x1 - v.x0) / 2, (v.z1 - v.z0) / 2
def pipe(H, a, b, r, colour='#59666b', mat='steel'): return H.rod('pipe', mat, H.c(colour, 'in', 'thing', paint=.35, age=.6), a, b, r)
def flanges(H, a, b, r, colour, every=2.4, mat='steel'):
    p = pipe(H, a, b, r, colour, mat); L = math.dist(a, b); n = max(1, int(L / every)); ax = max(range(3), key=lambda i: abs(a[i] - b[i]))
    for k in range(n): f = (k + .5) / n; s = [r * 1.28] * 3; s[ax] = .05; c = [a[i] + (b[i] - a[i]) * f for i in range(3)]; H.add('box' if ax != 1 else 'cylinder', 'steel', H.c('#474d4f', 'in', 'thing', paint=.3, age=.6), c, s, on=[p])
    return p
def stencil(H, x, y, z, yaw, colour='#c9a227', w=1.2):
    """a painted sign on a wall: a field, a bar, no letters"""
    T = ['dry', 'foot', 'bed']; words = {'#8c2f24': 'FIRE DOOR', '#2c5a86': 'KEEP RIGHT', '#d8d2c0': 'QUIET AT TABLE'}.get(colour); H.push(x, y, z, yaw); H.add('plate', 'painted', H.look(colour, T + ['shape:field'], .3, .5), (0, 0, -.004), (w, .28, .006), on=[]); ink = '#17191a' if colour in ('#c9a227', '#d8d2c0') else '#e6e0cc'
    if words: H.add('plate', 'painted', H.look(ink, T + ['shape:rim'], .25, .4), (0, 0, -.0055), (w, .28, .006), on=[]); h = min(.13, .13 * (w - .12) / soft.width(words, .13)); H.add('plate', 'painted', H.look(ink, T + ['shape:say:B:' + words], .25, .4), (0, 0, -.006), (soft.width(words, h), h, .006), on=[])
    else: H.add('plate', 'painted', H.look(ink, T + ['shape:bars'], .4, .5), (0, 0, -.0055), (w, .28, .006), on=[])
    H.pop()
def drum(H, x, z, colour='#3f5a4a', y=0.): H.add('can', 'steel', H.c(colour, 'in', 'thing', paint=.35, age=.6), (x, y + .44, z), (.58, .88, .58)); H.boxnav(x - .3, x + .3, z - .3, z + .3, y, y + .9, 4)
def box(H, x, y, z, sx, sy, sz, colour, mat='painted', nav=True, *tags, **k):
    i = H.add('box', mat, H.c(colour, 'in', 'thing', *tags, paint=.3, age=.5), (x, y + sy / 2, z), (sx, sy, sz), **k); nav and H.boxnav(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2, y, y + sy, 4); return i
def bench(H, x, z, w=3.2):
    legs = [H.add('beam', 'steel', H.c('#4d5557', 'in', 'thing'), (x + u, .215, z), (.05, .43, .24)) for u in (-w * .4, w * .4)]; H.add('plank', 'pine', H.c('#8a6a44', 'in', 'thing', paint=.4, age=.5), (x, .45, z), (w, .04, .28), on=legs); H.boxnav(x - w / 2, x + w / 2, z - .14, z + .14, 0, .47, 4)
def led(H, x, y, z, s=(.04, .014, .006), colour='#3dff8c', on=None): return H.add('box', 'electronics', H.look(colour, ['in', 'thing', 'led', 'fine'], 0, .05), (x, y, z), s, on=on)
def straps(H, r=None, y=0.):
    """what a body of 2.16 m hangs on: a chain from the rail, a bar over its head, two straps down to the shoulders; y: how far under the rail of the nursery everything is"""
    S = H.c('#2d3133', 'in', 'thing', 'fine'); H.add('box', 'steel', H.c('#3a4042', 'in', 'thing', paint=.3), (0, 3.24 + y, -.06), (.16, .12, .14), on=r); c = H.add('pipe', 'steel', S, (0, 2.84 + y, -.06), (.022, .74, .022), on=r); b = H.add('box', 'steel', H.c(YELLOW, 'in', 'thing', paint=.35, age=.6), (0, 2.45 + y, -.06), (.52, .06, .06), on=[c])
    [H.add('plate', 'rubber', H.c('#1b1d1e', 'in', 'thing', 'fine'), (u, 2.05 + y, -.07), (.05, .78, .012), on=[b]) for u in (-.235, .235)]; H.add('plate', 'plastic', H.c('#c9c4b2', 'in', 'thing', 'fine', paint=.4), (0, 2.36 + y, -.02), (.16, .10, .004), on=[b]); return c
def body(H, x, y, z, yaw, k, what='robot/hand', r=None):
    """a machine on its hook, arms down; now and then one is still in its bag"""
    H.push(x, y, z, yaw); c = straps(H, r)
    if h01('bag', k) < .17: g = H.add('bag', 'cloth', H.c('#59605a', 'in', 'thing', paint=.7), (0, 1.12, -.02), (.74, 1.84, .50), on=[c]); [H.add('box', 'rubber', H.c('#1b1d1e', 'in', 'thing', 'fine'), (0, v, -.02), (.70, .05, .47), on=[g]) for v in (.62, 1.5)]
    else: H.prop(what, 0, .17 + .05 * h01('hang', k), 0, (h01('turn', k) - .5) * .35)
    H.boxnav(-.28, .28, -.28, .28, 0, 1.9, 4); H.pop()
def gauge(H, x, y, z, r=.09, yaw=0.):
    """a round dial that looks along -z"""
    H.push(x, y, z, yaw); g = H.add('cylinder', 'steel', H.c('#2d3133', 'in', 'thing', 'fine'), (0, 0, 0), (2 * r, .05, 2 * r), turn(X, PI / 2)); H.add('cylinder', 'paper', H.c('#ddd8c8', 'in', 'thing', 'fine'), (0, 0, -.027), (1.7 * r, .004, 1.7 * r), turn(X, PI / 2), on=[g]); H.add('box', 'steel', H.c('#a03028', 'in', 'thing', 'fine'), (r * .2, r * .2, -.031), (.012, r * .8, .003), turn(Z, -.9 + 1.6 * h01('dial', x, z)), on=[g]); H.pop()
def handwheel(H, x, y, z, r=.2, colour='#a03028', yaw=0.):
    H.push(x, y, z, yaw); C = H.c(colour, 'in', 'thing', paint=.4, age=.6); H.add('ring', 'iron', C, (0, 0, 0), (2 * r, .035, 2 * r), turn(X, PI / 2)); [H.add('box', 'iron', C, (0, 0, 0), (2 * r - .03, .026, .02), turn(Z, a)) for a in (0, PI / 3, -PI / 3)]; H.rod('pipe', 'steel', H.c('#8d9290', 'in', 'thing'), (0, 0, -.02), (0, 0, .26), .032); H.pop()
def chiller(H, x, z, k):
    """a pressure tank on two saddles with its compressor beside it; dials and wheels at the end that looks to the middle of the room (sg)"""
    sg = 1 if z < 0 else -1; H.push(x, 0, z, 0 if sg < 0 else PI); G = H.c('#59605f', 'in', 'thing', paint=.35, age=.6); T = H.c(('#7d8b90', '#6f7f76', '#8a8778')[k % 3], 'in', 'thing', paint=.35, age=.6); R = H.c('#474d4f', 'in', 'thing', paint=.3, age=.7)
    b = box(H, 0, 0, 0, 2.7, .22, 3.9, '#6f6e66', 'concrete'); X_ = -.5
    s_ = [H.add('box', 'steel', G, (X_, .46, v), (.98, .50, .16), on=[b]) for v in (-1.05, 1.05)]; t = H.add('cylinder', 'steel', T, (X_, 1.22, 0), (1.24, 2.9, 1.24), turn(X, PI / 2), on=s_); [H.add('sphere', 'steel', T, (X_, 1.22, v), (1.22, 1.22, .62), on=[t]) for v in (-1.45, 1.45)]; [H.add('cylinder', 'steel', R, (X_, 1.22, v), (1.33, .07, 1.33), turn(X, PI / 2), on=[t]) for v in (-1.42, -.35, .75, 1.42)]
    flanges(H, (X_, 1.8, .2), (X_, 4.62, .2), .22, '#8fa0a6', 1.1); p = pipe(H, (X_ + .5, 1.5, -.9), (.62, 1.5, -.9), .07, '#b9c6ca'); pipe(H, (.62, 1.5, -.9), (.62, 1.05, -.9), .07, '#b9c6ca'); handwheel(H, X_ + .28, 2.02, -.9, .16); pipe(H, (X_ + .28, 1.7, -.75), (X_ + .28, 2.0, -.75), .05)
    f = [H.add('box', 'steel', G, (.72, .34, v), (.62, .26, .10), on=[b]) for v in (-.75, .25)]; m = H.add('cylinder', 'iron', H.c('#41584a', 'in', 'thing', paint=.3, age=.5), (.72, .86, -.25), (.78, 1.25, .78), turn(X, PI / 2), on=f); [H.add('cylinder', 'iron', H.c('#35483d', 'in', 'thing', paint=.3, age=.5), (.72, .86, -.62 + .13 * v), (.86, .03, .86), turn(X, PI / 2), on=[m]) for v in range(6)]; H.add('cylinder', 'steel', R, (.72, .86, .62), (.62, .5, .62), turn(X, PI / 2), on=[m]); box(H, .72, 1.22, -.2, .30, .20, .34, '#2f3a36', 'steel', False, on=[m])
    q = box(H, .72, .22, 1.35, .50, 1.35, .42, '#59646a', 'painted', False, on=[b]); H.push(.72, 0, 1.35, 0); [gauge(H, u, 1.38, -.235, .075) for u in (-.12, .10)]; [led(H, u, 1.18, -.215, (.03, .03, .01), c) for u, c in ((-.14, '#3dff8c'), (-.04, '#ffb13d'), (.06, ('#ff4a3d', '#3dff8c')[k % 3 > 0]))]; H.pop()
    gauge(H, X_, 1.62, -1.70, .12); handwheel(H, X_ - .28, 1.0, -1.95, .15, '#c9a227'); [pipe(H, (X_ + .05 + .16 * v, .30, -1.6), (X_ + .05 + .16 * v, .30, -1.93), .035) for v in range(3)]; H.cov(0, 0, 0, 1.3, 1); H.pop()
def pump(H, x, z, k, red):
    """motor, coupling, snail; the suction comes out of the floor, the pressure goes up"""
    H.push(x, 0, z); b = box(H, 0, 0, 0, 1.8, .28, 3.4, '#6f6e66', 'concrete'); F = H.c('#474d4f', 'in', 'thing', paint=.3, age=.7); B = H.c('#6a3a2c' if red else '#35506a', 'in', 'thing', paint=.35, age=.6); V = H.c('#4b5a50', 'in', 'thing', paint=.3, age=.7)
    f = H.add('box', 'steel', F, (0, .36, .1), (.95, .16, 3.0), on=[b]); m = H.add('cylinder', 'iron', B, (0, .98, .95), (.90, 1.15, .90), turn(X, PI / 2), on=[f]); [H.add('cylinder', 'iron', B, (0, .98, .50 + .15 * v), (1.0, .035, 1.0), turn(X, PI / 2), on=[m]) for v in range(7)]; [H.add('box', 'iron', B, (u, .52, .95), (.12, .20, .9), on=[f]) for u in (-.34, .34)]; H.add('cylinder', 'steel', F, (0, .98, 1.60), (.80, .22, .80), turn(X, PI / 2), on=[m]); box(H, .0, 1.40, .9, .36, .22, .42, '#2f3a36', 'steel', False, on=[m])
    H.add('cylinder', 'steel', H.c('#c9a227', 'in', 'thing', paint=.4, age=.5), (0, .98, .22), (.46, .42, .46), turn(X, PI / 2), on=[f]); s_ = H.add('cylinder', 'iron', V, (0, .98, -.42), (1.30, .52, 1.30), turn(X, PI / 2), on=[f]); H.add('cylinder', 'iron', V, (0, .98, -.42), (1.44, .10, 1.44), turn(X, PI / 2), on=[s_]); H.add('cone', 'iron', V, (0, .98, -.86), (.86, .40, .86), turn(X, -PI / 2), on=[s_]); flanges(H, (0, .98, -1.0), (0, .98, -1.42), .27, '#59666b', 1.); H.add('sphere', 'iron', V, (0, .98, -1.46), (.60, .60, .60), on=[s_]); flanges(H, (0, .98, -1.46), (0, .02, -1.46), .27, '#59666b', 1.)
    [H.add('cylinder', 'steel', F, (.60 * math.cos(a), .98 + .60 * math.sin(a), -.70), (.05, .04, .05), turn(X, PI / 2), on=[s_]) for a in [q * PI / 4 + .2 for q in range(8)]]; flanges(H, (0, 1.55, -.42), (0, 4.3, -.42), .36, '#59666b', 1.3); H.add('cylinder', 'iron', V, (0, 2.12, -.42), (.92, .42, .92), on=[s_]); handwheel(H, 0, 2.12, -1.10, .26, '#a03028' if not red else '#c9a227'); gauge(H, .42, 1.75, -.72, .085); pipe(H, (.30, 1.52, -.6), (.42, 1.75, -.66), .03)
    q = box(H, -.72, .28, 1.35, .22, 1.15, .34, '#59646a', 'painted', False, on=[b]); led(H, -.72, 1.30, 1.175, (.05, .05, .01), '#ff4a3d' if red else '#3dff8c'); H.cov(0, 0, 0, 1., 1); H.pop()
def arm(H, x, y, z, yaw, k):
    """an arm that builds arms: bolted to a bench"""
    H.push(x, y, z, yaw); O = H.c('#c46a22', 'in', 'thing', paint=.3, age=.4); D_ = H.c('#23282a', 'in', 'thing', paint=.1); b = H.add('cylinder', 'steel', D_, (0, .05, 0), (.30, .10, .30)); c = H.add('cylinder', 'steel', O, (0, .20, 0), (.22, .22, .22), on=[b]); a = .5 + .3 * h01('arm', k); e = (.0, .32 + .52 * math.cos(a * .4), -.52 * math.sin(a * .4)); w = (0, e[1] - .10 - .1 * h01('wr', k), e[2] - .46)
    H.add('cylinder', 'steel', D_, (0, .34, 0), (.17, .26, .17), turn(Z, PI / 2), on=[c]); H.rod('beam', 'steel', O, (0, .34, 0), e, .11, on=[c]); H.add('cylinder', 'steel', D_, e, (.14, .20, .14), turn(Z, PI / 2), on=[c]); H.rod('beam', 'steel', O, e, w, .08, on=[c]); H.add('cylinder', 'steel', D_, w, (.10, .14, .10), turn(Z, PI / 2), on=[c]); H.rod('pipe', 'aluminium', H.c('#c0c4c2', 'in', 'thing'), w, (0, w[1] - .20, w[2] - .03), .05, on=[c]); [H.add('box', 'steel', D_, (u, w[1] - .26, w[2] - .03), (.015, .12, .03), on=[c]) for u in (-.04, .04)]; H.rod('pipe', 'rubber', D_, (.08, .30, .05), (.09, e[1] - .02, e[2] + .06), .025, on=[c]); H.pop()
def hosebox(H, x, z, yaw):
    """a cabinet for the fire hose: door with a handle, a pane, a white field"""
    H.push(x, 0, z, yaw); b = H.add('box', 'painted', H.c('#8c2f24', 'in', 'thing', paint=.35, age=.55), (0, .62, .02), (.46, 1.16, .24)); H.add('box', 'steel', H.c('#2d3133', 'in', 'thing', paint=.3), (0, .03, .02), (.40, .06, .20), on=[b]); w = H.add('panel', 'painted', H.c('#9a3428', 'in', 'thing', paint=.4, age=.45), (0, .63, -.112), (.41, 1.06, .018), on=[b])
    H.add('plate', 'glass', H.c('#1c2628', 'in', 'thing', age=.2), (0, .88, -.124), (.27, .36, .006), on=[w], strong=20); H.add('box', 'steel', H.c('#a5a7a2', 'in', 'thing', 'fine'), (-.15, .56, -.135), (.03, .12, .025), on=[w]); H.add('plate', 'painted', H.c('#d8d2c0', 'in', 'thing', 'fine', paint=.4), (.02, .40, -.123), (.24, .10, .003), on=[w]); H.boxnav(-.23, .23, -.14, .14, 0, 1.2, 4); H.pop()
def sickbed(H, x, z, straps=False):
    """a bed on wheels, head at the wall (-z)"""
    H.push(x, 0, z, 0.); F = H.c('#b9beb8', 'in', 'thing', paint=.35, age=.5); p = [H.add('pipe', 'steel', F, (u * .42, (1.02 if v < 0 else .80) / 2 + .05, v * .97), (.034, 1.02 if v < 0 else .80, .034)) for u in (-1, 1) for v in (-1, 1)]; [H.add('cylinder', 'rubber', H.c('#17191a', 'in', 'thing', 'fine'), (u * .42, .05, v * .97), (.10, .035, .10), turn(Z, PI / 2)) for u in (-1, 1) for v in (-1, 1)]
    fr = [H.add('beam', 'steel', F, (u * .42, .46, 0), (.035, .055, 1.92), on=p) for u in (-1, 1)]; [H.rod('pipe', 'steel', F, (-.42, y, v * .97), (.42, y, v * .97), .026, on=p) for v, ys in ((-1, (.62, .82, 1.02)), (1, (.60, .80))) for y in ys]
    H.push(0, 0, 0, PI); q = h01('sick', x); H.bedding(.488, ('sick', x), ('#7d8a86', '#8b8f86', '#76827a')[int(q * 2.99)], 0, fr, .84, 1.88, q < .4, ('made', 'slept', 'thrown', 'slept')[int(q * 3.99)], True, .20); H.pop(); H.boxnav(-.45, .45, -1, 1, 0, .8, 4); H.pop()
def diesel(H, x, e, k):
    """what makes a green box an engine: feet, covers with bolts, heads, a pipe for the exhaust, a wheel, dials"""
    F = H.c('#2f3a36', 'in', 'thing', paint=.3, age=.7); G = H.c('#4b5a50', 'in', 'thing', paint=.35, age=.6); R = H.c('#6a4a3a', 'in', 'thing', paint=.1, age=.9)
    H.add('box', 'steel', F, (x, .47, -.8), (1.62, .24, 3.75), on=[e])
    for j in range(6):
        z = -2.25 + .58 * j; H.add('box', 'iron', G, (x, 1.80, z), (.78, .22, .44), on=[e]); H.add('box', 'steel', F, (x, 1.95, z), (.50, .10, .34), on=[e]); [H.add('box', 'iron', G, (x + u * .665, 1.02, z), (.05, .52, .44), on=[e]) for u in (-1, 1)]; [H.add('cylinder', 'steel', F, (x + u * .70, 1.02 + w, z + v), (.035, .02, .035), turn(Z, PI / 2), on=[e]) for u in (-1, 1) for w in (-.2, .2) for v in (-.16, .16)]; H.rod('pipe', 'steel', R, (x - .30, 1.72, z), (x - .74, 1.86, z), .09, on=[e])
    H.rod('pipe', 'steel', R, (x - .76, 1.90, -2.6), (x - .76, 1.90, .85), .20, on=[e]); H.rod('pipe', 'steel', R, (x - .76, 1.90, -2.6), (x, 2.02, -2.6), .20, on=[e]); H.add('cylinder', 'iron', F, (x, .98, 1.02), (1.36, .12, 1.36), turn(X, PI / 2), on=[e]); H.add('box', 'steel', H.c('#59646a', 'in', 'thing', paint=.3), (x + .1, 1.25, -2.72), (.80, .50, .16), on=[e]); [gauge(H, x - .14 + .24 * u, 1.32, -2.81, .085) for u in range(3)]; [led(H, x - .2 + .1 * u, 1.10, -2.81, (.03, .03, .01), ('#3dff8c', '#ffb13d')[u % 2]) for u in range(4)]
    [H.add('cylinder', 'steel', F, (x, 1.05, v), (1.45, .06, 1.45), turn(X, PI / 2), on=[e]) for v in (1.25, 2.1, 2.95)]; [H.add('box', 'steel', F, (x + u * .5, .52, 2.1), (.16, .36, 1.5), on=[e]) for u in (-1, 1)]; H.add('box', 'steel', H.c('#35454f', 'in', 'thing', paint=.3), (x, 1.82, 2.1), (.6, .24, .9), on=[e])
def shelter(d):
    # ---- the lock: hoses, showers, coats that nobody took
    hx, hz = size(d, 'deep.lock'); H = d.into('deep.lock')
    rail = H.add('beam', 'pine', H.c('#8a6a44', 'in', 'thing', paint=.4, age=.6), (-hx + 1.62, 1.76, -hz + .03), (2.9, .10, .035))
    for k in range(5):
        x = -hx + .42 + k * .58; c = H.c(('#8a8f6a', '#6f7458', '#a39a72')[k % 3], 'in', 'thing', paint=.8, age=.6); H.add('pipe', 'steel', H.c('#a5a7a2', 'in', 'thing', 'fine'), (x, 1.74, -hz + .10), (.022, .022, .13), on=[rail])
        if k == 3: continue                                                 # one peg is empty
        H.coat(x, 1.73, -hz + .055, PI, ('#8a8f6a', '#6f7458', '#a39a72', '#4d5458', '#5a4a3a')[k], 1.12 + .10 * h01('long', k), .47, [rail], kind='cape' if k == 1 else 'coat')
    for u in (-1, 1):
        r = flanges(H, (u * (hx - .5), 2.55, -hz + .4), (u * (hx - .5), 2.55, hz - .4), .06, '#7f8a86'); [H.add('cone', 'steel', H.c('#a5a7a2', 'in', 'thing', 'fine'), (u * (hx - .5), 2.44, z), (.16, .10, .16), on=[r]) for z in (-2, -.7, .7, 2)]
    H.add('plate', 'steel', H.c('#7c817c', 'in', 'thing', 'ribbed', paint=.3), (0, .012, 0), (3.2, .02, 3.6)); stencil(H, -hx + .02, 2.1, 0, -PI / 2, w=1.8); stencil(H, hx - .02, 2.1, 0, PI / 2, w=1.8); H.pop()
    # ---- two rooms of bunks: one kept, one left
    for n, m in (('deep.dorm1', 0), ('deep.dorm2', 1)):
        hx, hz = size(d, n); H = d.into(n); k = 0
        for z in (-hz + 1.3, hz - 1.3):
            for i in range(9):
                x = -hx + 1. + i * 1.72; k += 1
                if x < hx - .7 and free(d, n, x, z, 1.5) and h01(n, k) > .1 + .22 * m: H.bunk(x, z, PI if z < 0 else 0, ('#55603f', '#4a5560', '#6a5a48')[k % 3], messy=int(h01('mess', n, k) < .3 + .4 * m))
        for i in range(3):
            x = -4.6 + i * 4.6; free(d, n, x, 0, 1.6) and (H.table(x, 0, 0, 1.9, .8, .75), H.chair(x - .5, -.8, PI), H.chair(x + .5, .8, 0, colour='#5a3b30'), H.sheet(x + .3, .75, .1, .4))
        for x, yaw in ((-hx + .3, -PI / 2), (hx - .3, PI / 2)): [free(d, n, x, z, 1.4) and H.locker(x, z, yaw, 3, '#5b6a5a', open_=int(h01(n, x, z) * 5) - 1) for z in (-1.6, 1.6)]
        if m: [H.add('chunk', 'concrete', H.c(0, 'dry', age=.6), (2 + 3 * h01('rub', i), .1, -1.8 + 3 * h01('rub2', i)), (.2 + .3 * h01(i), .18, .25), turn(Y, i)) for i in range(12)]
        H.pop()
    # ---- the canteen: long tables, cups upside down
    hx, hz = size(d, 'deep.canteen'); H = d.into('deep.canteen')
    for i in range(3):
        for j in range(3):
            x, z = -5 + 5 * i, -4.4 + 3.6 * j
            if not free(d, 'deep.canteen', x, z, 2.): continue
            H.table(x, z, 0, 3.4, .85, .75); bench(H, x, z - .85); bench(H, x, z + .85)
            for k in range(6): h01('cup', i, j, k) < .8 and H.add('can', 'painted', H.c('#d8d6c8', 'in', 'thing', 'fine', paint=.2), (x - 1.4 + .55 * k, .80, z + (.22 if k % 2 else -.22)), (.08, .09, .08), strong=40)
    [free(d, 'deep.canteen', x, hz - .4) and box(H, x, 0, hz - .45, 1.9, .95, .7, '#8d938c') for x in (-6, -4, 4, 6)]; stencil(H, 0, 2.4, -hz + .02, PI, '#d8d2c0', 2.6); H.pop()
    hx, hz = size(d, 'deep.kitchen'); H = d.into('deep.kitchen')
    for k, x in enumerate((-6.4, -4.2, -2., 2., 4.2, 6.4)): free(d, 'deep.kitchen', x, hz - .5) and H.shelf(x, hz - .4, 0, 2., 2.1, .55, load=('food', 'jars', 'food', 'box', 'jars', 'food')[k], seed=k)
    for x in (-3.2, 0, 3.2): b_ = box(H, x, .08, -.4, 2.3, .78, .78, '#868d89', 'steel'); H.add('box', 'steel', H.c('#2d3133', 'in', 'thing'), (x, .04, -.4), (2.1, .08, .6)); H.add('plate', 'steel', H.c('#9da39f', 'in', 'thing', paint=.05, age=.4), (x, .88, -.4), (2.4, .04, .9), on=[b_]); [(H.add('panel', 'steel', H.c('#959c98', 'in', 'thing', paint=.2, age=.5), (x - .855 + .57 * j, .47, -.4 + e * .397), (.54, .68, .014), on=[b_]), H.add('box', 'steel', H.c('#3a4042', 'in', 'thing', 'fine'), (x - .855 + .57 * j, .74, -.4 + e * .412), (.22, .02, .02), on=[b_])) for j in range(4) for e in (-1, 1)]; [H.add('bucket', 'aluminium', H.c('#9a9c98', 'in', 'thing', paint=.05), (x - .7 + .65 * k, 1.05, -.4), (.36, .30, .36)) for k in range(3) if h01('pot', x, k) < .7]
    H.add('panel', 'steel', H.c('#7c817c', 'in', 'thing', paint=.2), (0, 2.5, -.4), (9.2, .45, 1.3)); [H.rod('pipe', 'steel', H.c('#59605f', 'in', 'thing', 'fine'), (x, 2.72, -.4 + e * .5), (x, 3.2, -.4 + e * .5), .02) for x in (-4.3, 0, 4.3) for e in (-1, 1)]; [H.add('cylinder', 'sheetmetal', H.c('#8d938c', 'in', 'thing', paint=.2, age=.6), (x, 2.96, -.4), (.5, .48, .5)) for x in (-2.4, 2.4)]; H.add('plate', 'steel', H.c('#23282a', 'in', 'thing', 'ribbed'), (0, 2.27, -.4), (8.8, .02, 1.0)); H.pop()
    # ---- the room where they moved pencils over the county
    hx, hz = size(d, 'deep.maproom'); H = d.into('deep.maproom'); H.table(0, 0, 0, 4.6, 2.4, .86); H.sheet(0, .86, 0, 0, 3.9, 2.0, '#cfd2b6'); [H.add('cylinder', 'plastic', H.c(('#a03028', '#2c5a86', '#c9a227')[k % 3], 'in', 'thing', 'fine'), (-1.7 + 3.4 * h01('m', k), .89, -.8 + 1.6 * h01('n', k)), (.05, .05, .05), strong=20) for k in range(17)]
    for x, z, a in ((-1.5, -1.62, PI), (.1, -1.70, PI - .25), (1.6, -1.60, PI + .1), (.95, 1.62, .1), (1.95, 1.75, -.35), (2.85, -.1, PI / 2 + .2)): H.chair(x, z, a, colour='#4a3a2e')      # none in the way of the rows before the screen
    for x in (-4.6, -1.6, 1.6, 4.6): free(d, 'deep.maproom', x, -hz + .3) and H.poster(x, 1.75, -hz + .02, PI, 2.2, 1.5, ('#cbd0b8', '#b9c6cc')[int(x > 0)])
    [free(d, 'deep.maproom', -hx + .5, z) and (H.table(-hx + .5, z, PI / 2, 1.7, .7, .75), H.monitor(-hx + .4, .75, z, -PI / 2, '#24403a'), H.chair(-hx + 1.3, z, PI / 2)) for z in (-3.6, -1.2, 1.2, 3.6)]; H.pop()
    hx, hz = size(d, 'deep.archive'); H = d.into('deep.archive')
    for i in range(5):
        for z in (-2.7, .6, 3.4): x = -5 + 2.5 * i; free(d, 'deep.archive', x, z, 1.5) and H.shelf(x, z, PI / 2, 2.4, 2.3, .55, n=5, load='box', seed=i * 7 + int(z))
    H.pop()
    # ---- the old diesel, cold for forty years
    hx, hz = size(d, 'deep.generator'); H = d.into('deep.generator')
    for k, x in enumerate((-3.6, 2.6)):
        b = box(H, x, 0, 0, 2.2, .35, 6.4, '#6f6e66', 'concrete'); e = box(H, x, .35, -.8, 1.3, 1.35, 3.6, '#41584a', on=[b]); diesel(H, x, e, k); H.add('cylinder', 'steel', H.c('#35454f', 'in', 'thing', paint=.3), (x, 1.05, 2.1), (1.35, 1.9, 1.35), turn(X, PI / 2), on=[b]); [H.rod('pipe', 'copper', H.c('#8a5a3a', 'in', 'thing', 'fine'), (x + .7, .8 + .1 * j, -2.4), (x + .7, .8 + .1 * j, .8), .03, on=[e]) for j in range(4)]; flanges(H, (x, 2.0, -2.6), (x, 4.4, -2.6), .30, '#5a4236', 1.2); H.cov(x, 0, 0, 1.2, 1)
    for x in (-6.6, -5.4, -4.2): free(d, 'deep.generator', x, hz - .4) and box(H, x, 0, hz - .35, 1.1, 2.1, .5, '#56615c') and [led(H, x - .3 + .2 * j, 1.7, hz - .605, colour=('#ffb13d', '#3dff8c', '#ff4a3d')[j]) for j in range(3)] and ([gauge(H, x + u, 1.42, hz - .615, .08) for u in (-.25, .02, .29)], [H.add('box', 'steel', H.c('#2d3133', 'in', 'thing', 'fine'), (x + u, y, hz - .61), (.44, .012, .008)) for u in (-.24, .24) for y in (.5, .58, .66)], H.add('box', 'steel', H.c('#2d3133', 'in', 'thing', 'fine'), (x, 1.05, hz - .61), (.012, 2.0, .008)))
    [drum(H, hx - .6 - .7 * (k % 3), hz - .7 - .7 * (k // 3), ('#3f5a4a', '#7a4a2c')[k % 2]) for k in range(7) if free(d, 'deep.generator', hx - .6 - .7 * (k % 3), hz - .7 - .7 * (k // 3))]; H.pop()
    # ---- care, water, words
    hx, hz = size(d, 'deep.sickbay'); H = d.into('deep.sickbay')
    for k, x in enumerate((-4.4, -2.2, 0, 2.2, 4.4)):
        if free(d, 'deep.sickbay', x, -hz + 1.2, 1.4): sickbed(H, x, -hz + 1.12); H.push(x, 0, -hz + 1.12, 0); k % 2 and (H.rod('pipe', 'steel', H.c('#a5a7a2', 'in', 'thing', 'fine'), (.62, 2.02, -1.0), (.62, 2.02, 1.0), .02), H.rod('pipe', 'steel', H.c('#a5a7a2', 'in', 'thing', 'fine'), (.62, 0, 1.0), (.62, 2.02, 1.0), .024), [H.add('cloth', 'cloth', H.c('#7f9a94', 'in', 'thing', paint=.8, age=.5), (.62 + .035 * (-1) ** j, 1.22, -.86 + .155 * j), (.014, 1.56, .175), turn(Y, .42 * (-1) ** j)) for j in range(12)]); H.pop()
    [free(d, 'deep.sickbay', x, hz - .4) and H.shelf(x, hz - .35, 0, 1.8, 1.9, .4, load='jars', seed=int(x)) for x in (-4, 3.6)]; H.pop()
    hx, hz = size(d, 'deep.washroom'); H = d.into('deep.washroom')
    for k in range(6): x = -4.6 + 1.1 * k; free(d, 'deep.washroom', x, hz - .3, 1.) and (box(H, x, .72, hz - .28, .52, .20, .44, '#d5d9d5', 'concrete', False), H.rod('pipe', 'copper', H.c('#8a6a4a', 'in', 'thing', 'fine'), (x, .95, hz - .06), (x, 1.15, hz - .12), .02), H.add('plate', 'glass', H.c('#a8b8b8', 'in', 'thing'), (x, 1.55, hz - .02), (.45, .6, .008)))
    for x in (-3.4, -1.2, 1.): free(d, 'deep.washroom', x, -hz + 1, 1.) and H.add('panel', 'painted', H.c('#6f8a84', 'in', 'thing', paint=.3), (x, 1.05, -hz + .8), (.04, 1.9, 1.5))
    H.pop(); hx, hz = size(d, 'deep.radio'); H = d.into('deep.radio')
    for k in range(4): x = -3.6 + 2.4 * k; free(d, 'deep.radio', x, -hz + .5) and (H.table(x, -hz + .45, 0, 2.2, .8, .76), H.prop('vintage_radio_transceiver', x - .5, .76, -hz + .4, PI), H.chair(x, -hz + 1.3, 0.), H.monitor(x + .5, .76, -hz + .35, PI, '#2a4a30'))
    [free(d, 'deep.radio', x, hz - .5) and H.rack(x, hz - .55, 0, 0, 2.1, 5) for x in (-3.4, -2.75, -2.1, 2.1, 2.75, 3.4)]; H.pop()
    H = d.into('deep.office'); H.table(0, -1.6, 0, 2.0, .95, .77); H.chair(0, -2.5, PI, colour='#4a3a2e'); H.monitor(-.4, .77, -1.6, 0.); H.sheet(.4, .77, -1.5, .3); H.prop('drawer_cabinet', -3.08, 0, 2.5, PI / 2, (1.2, .5, 1.9)); H.add('cloth', 'wool', H.c('#5a2e2a', 'in', 'thing', paint=.8), (0, .01, .3), (3.0, .012, 2.2)); H.pop()

def ribs(d, n, step, h):
    """beams of concrete under a wide ceiling; the lining is flat and says nothing about the hill on top of it"""
    hx, hz = size(d, n); H = d.into(n); v = d.by[n]; C = H.look('#7f8078', ['dry', 'foot', 'bed'], .2, .6); long = hx > hz; L = hx if long else hz; k = max(1, round(2 * L / step))
    for i in range(1, k): u = -L + 2 * L * i / k; H.add('beam', 'concrete', C, (u, v.h - h / 2, 0) if long else (0, v.h - h / 2, u), (.36, h, 2 * hz) if long else (2 * hx, h, .36), on=[])
    H.pop()
def works(d):
    ribs(d, 'deep.coldplant', 4.8, .22); ribs(d, 'deep.assembly', 5.4, .22); ribs(d, 'deep.nursery', 4.8, .32); ribs(d, 'deep.pumps', 4.6, .32); ribs(d, 'deep.generator', 4.4, .22)
    # ---- compressors and tubes: the cold for what sits below
    hx, hz = size(d, 'deep.coldplant'); H = d.into('deep.coldplant')
    for i in range(3):
        for z in (-5., 3.6):
            x = -6.2 + 6.2 * i
            if not free(d, 'deep.coldplant', x, z, 2.6): continue
            chiller(H, x, z, i * 2 + (z > 0))
    for k, z in enumerate((-hz + .5, -hz + 1.1, hz - .5)): flanges(H, (-hx + .3, 4.2, z), (hx - .3, 4.2, z), .34, ('#8fa0a6', '#7a4a2c', '#8fa0a6')[k], 3.)
    H.pop()
    # ---- where they put them together: benches in rows, legs and arms in crates
    hx, hz = size(d, 'deep.assembly'); H = d.into('deep.assembly')
    for i in range(4):
        for j in range(3):
            x, z = -9.6 + 6.4 * i, -5.6 + 5.6 * j
            if not free(d, 'deep.assembly', x, z, 2.2): continue
            H.table(x, z, 0, 3., 1.1, .88, 'steel'); r = h01('bench', i, j); H.push(x, 0, z, 0)
            if r < .3: H.prop('robot/dog', 0, .9, 0, PI / 2 + r)
            elif r < .5: drone(H, -.4, .9, 0, r * 9); drone(H, .7, .9, .1, r * 5, 1., '', 4, False)
            elif r < .72: [H.rod('pipe', 'aluminium', H.c('#c0c4c2', 'in', 'thing', paint=.05), (-1 + .5 * k, .95, -.35), (-1 + .5 * k + .1, .95, .3), .07) for k in range(5)]
            else: arm(H, -1.05, .88, .25, .3, i + 7 * j), arm(H, 1.05, .88, .25, -.3, i + 9 * j + 3), H.add('box', 'electronics', H.c('#2b2f31', 'in', 'thing', paint=.1), (0, .94, -.1), (.42, .12, .3)), [H.rod('pipe', 'aluminium', H.c('#c0c4c2', 'in', 'thing', paint=.05), (-.5 + .25 * k, .925, -.38), (-.36 + .25 * k, .925, -.30), .05) for k in range(5)]
            H.lamp(0, 2.5, 0, 2.2); H.pop(); r > .5 and H.crate(x + 2.2, z + .3, r, 1., .7, .8)
    c = H.add('beam', 'steel', H.c(YELLOW, 'in', 'thing', paint=.35), (0, 4.45, 2.8), (2 * hx - .4, .24, .16), strong=90000); [H.add('box', 'steel', H.c('#3a4042', 'in', 'thing'), (x, 4.2, 2.8), (.5, .3, .4), on=[c]) for x in (-11.4, -6.4, 0., 6.4)]
    for k, x in enumerate((-11.4, -6.4, 0., 6.4)):                          # the finished ones ride under the crane to the nursery
        if free(d, 'deep.assembly', x, 2.8, 1.6): H.push(x, 0, 2.8, PI / 2); straps(H, [c], .86); H.prop('robot/hand', 0, 1.03, 0, .2 * (h01('ride', k) - .5)); H.boxnav(-.28, .28, -.28, .28, 1.0, 3.1, 4); H.pop()
    H.pop()
    # ---- the nursery: they hang in rows with their hands open, and wait
    hx, hz = size(d, 'deep.nursery'); H = d.into('deep.nursery'); k = 0
    for z in (-5.4, -1.8, 1.8, 5.4):
        r = H.add('beam', 'steel', H.c('#4a5153', 'in', 'thing', paint=.3), (0, 3.36, z), (2 * hx - 1.2, .16, .10), strong=90000); [H.add('beam', 'steel', H.c('#4a5153', 'in', 'thing', 'fine'), (x, 4.4, z), (.06, 2., .06), on=[r]) for x in (-9, -3, 3, 9)]
        for i in range(12):
            x = -hx + 1.6 + 1.85 * i; k += 1
            if abs(z) < 2 and i in (2, 4, 6, 8) and free(d, 'deep.nursery', x, z, 1.2):   # these eight are alive: the game hangs them there (src/deep/dwellers.cpp), here only the chain and its bar
                H.push(x, 0, z, 0 if z < 0 else PI); straps(H, [r]); H.pop(); H.push(x, 0, z, PI if z < 0 else 0); H.spot('deep.hook.%d' % (i // 2 - 1 + (4 if z > 0 else 0)), 'hook', 0, 0, 0, 0.); H.pop()   # a machine looks along -z, a model along +z: all faces are turned to the middle
            elif x < hx - 1 and free(d, 'deep.nursery', x, z, 1.8) and h01('empty', k) > .24: body(H, x, 0, z, 0 if z < 0 else PI, k, r=[r])
            elif x < hx - 1: H.push(x, 0, z, 0 if z < 0 else PI); straps(H, [r]); H.pop()
        H.add('plate', 'steel', H.c('#3a4042', 'in', 'thing', 'ribbed', paint=.2, age=.8), (0, .006, z), (2 * hx - 2.4, .012, .34))
    for x in (-hx + .5, hx - .5): [free(d, 'deep.nursery', x, z) and H.rack(x, z, PI / 2 if x < 0 else -PI / 2, 0, 2., 7) for z in (-3.6, 0, 3.6)]
    H.add('plate', 'steel', H.c('#59605f', 'in', 'thing', 'ribbed'), (0, .012, 0), (2 * hx - 1, .02, 1.6)); H.pop()
    # ---- pumps: the quarry wants to fill up to the roof
    hx, hz = size(d, 'deep.pumps'); H = d.into('deep.pumps')
    for k, x in enumerate((-8, -4, 0, 4, 8)):
        if not free(d, 'deep.pumps', x, 1.4, 2.2): continue
        pump(H, x, 1.4, k, k == 2)
    for y, c in ((4.4, '#59666b'), (3.7, '#7a4a2c')): flanges(H, (-hx + .3, y, .98 if y > 4 else -.1), (hx - .3, y, .98 if y > 4 else -.1), .60 if y > 4 else .36, c, 3.2)
    H.add('plate', 'glass', H.c('#20302e', 'in', 'thing', age=.1), (2, .008, -4.5), (7, .006, 4), strong=20) if 0 else None; H.pop()
    # ---- the gallery: chairs with helmets, a row of screens under the glass
    hx, hz = size(d, 'deep.gallery'); H = d.into('deep.gallery')
    for i in range(14):
        x = -hx + 3 + 4.1 * i
        if x < hx - 2 and free(d, 'deep.gallery', x, hz - .8, 1.8): H.table(x, hz - .75, 0, 2.6, .75, .78, 'steel'); [H.monitor(x + u, .78, hz - .6, 0, c) for u, c in ((-.8, '#2a4a48'), (0, '#20383a'), (.8, '#3a3a24')) if h01('scr', i, u) < .75]; H.chair(x, hz - 1.7, 0 + PI * 0 + .3 * (h01('ch', i) - .5) + PI, colour='#23282a'); h01('hel', i) < .5 and H.add('sphere', 'plastic', H.c('#1b1d1e', 'in', 'thing', paint=.1), (x + 1.05, .90, hz - .9), (.26, .24, .30))
    [free(d, 'deep.gallery', x, -hz + .6) and H.rack(x, -hz + .52, PI, 0, 2., 6) for x in (-24, -23.35, -14, -13.35, -4, -3.35, 7, 7.65, 17, 17.65)]; H.pop()

def deep(d):
    # ---- the island in the black water: eight cabinets round a column that thinks
    H = d.into('deep.hall'); v = d.by['deep.hall']; H.pop(); H.push(-88, 272.5, 440, 0.)
    base = H.add('cylinder', 'steel', H.c('#3a4042', 'in', 'thing', paint=.2, age=.4), (0, .15, 0), (4.4, .3, 4.4)); core = H.add('cylinder', 'steel', H.c('#15181a', 'in', 'thing', paint=.1, age=.15), (0, 3.3, 0), (1.5, 6., 1.5), on=[base]); H.boxnav(-1.6, 1.6, -1.6, 1.6, 0, 3, 0)
    for k in range(12):
        a = k * PI / 6; H.push(0, 0, 0, a)
        H.add('box', 'electronics', H.look('#53d8ff', ['in', 'thing', 'beacon'], 0, .05), (0, 3.25, -.762), (.045, 4.9, .016), on=[core])            # slits full of blue light between black ribs, from the foot to the hood
        for u in (-.155, .155): H.add('box', 'steel', H.c('#0f1213', 'in', 'thing', paint=.05, age=.1), (u, 3.25, -.80), (.07, 5.3, .20), on=[core])
        if k % 3 != 1:                                                         # eight cabinets, their lights outwards, each with a blue seam
            H.rack(0, -3.1, 0, 0, 2.6, 8, '#1a1d1f', False); H.add('box', 'electronics', H.look('#53d8ff', ['in', 'thing', 'beacon'], 0, .05), (.324, 1.35, -3.57), (.018, 2.2, .012), on=[]); H.cable([(0, 2.62, -2.8), (0, 3.3, -2.0), (0, 3.5, -1.05)], .05, '#101214')
        H.pop()
    for y in (1.2, 3.5, 5.6): H.add('ring', 'steel', H.c('#59605f', 'in', 'thing', paint=.2), (0, y, 0), (2.2, .10, 2.2), on=[core])
    hood = H.add('cylinder', 'steel', H.c('#23282a', 'in', 'thing', paint=.1, age=.3), (0, 6.35, 0), (3.3, .5, 3.3), on=[core]); H.add('cylinder', 'steel', H.c('#15181a', 'in', 'thing', paint=.1, age=.2), (0, 6.8, 0), (2.3, .5, 2.3), on=[hood]); H.add('ring', 'electronics', H.look('#53d8ff', ['in', 'thing', 'beacon'], 0, .05), (0, 6.35, 0), (3.36, .05, 3.36), on=[hood]); H.add('ring', 'electronics', H.look('#53d8ff', ['in', 'thing', 'beacon'], 0, .05), (0, .22, 0), (4.44, .04, 4.44), on=[base])   # a crown over it, a seam of light round its foot
    for k in range(6): a = k * PI / 3 + .26; c, s = math.cos(a), math.sin(a); H.cable([(1.0 * c, 5.6, 1.0 * s), (2.2 * c, 4.4, 2.2 * s), (3.1 * c, 2.7, 3.1 * s)], .06, '#101214'); flanges(H, (.45 * c, 6.2, .45 * s), (.45 * c, 14.9, .45 * s), .18, ('#59666b', '#7a4a2c')[k % 2], 2.6)
    for k, (x, z) in enumerate(((-5.9, -4.6), (5.9, -4.6), (-5.9, 4.6), (5.9, 4.6))): p = H.add('beam', 'steel', H.c('#3a4042', 'in', 'thing'), (x, 1.5, z), (.10, 3., .10)); H.add('box', 'steel', H.c(DARK, 'in', 'thing'), (x, 3.05, z), (.34, .2, .34), on=[p]); H.glow(x, 2.88, z, .16, .05, .16, '#bfeaff', on=[p])
    H.table(3.9, 5.0, 0, 2., .8, .8, 'steel'); H.monitor(3.5, .8, 5.1, PI, '#1f4a50', .7); H.monitor(4.3, .8, 5.1, PI, '#1f4a50', .7); H.chair(3.9, 4.1, PI); H.spot('deep.core', 'deepgoal', 0, 0, -2.6, 0.); H.pop()
    # ---- turbines: what the water gives
    hx, hz = size(d, 'deep.turbine'); H = d.into('deep.turbine')
    for z in (-6., 0., 6.):
        if not free(d, 'deep.turbine', -.6, z, 2.6): continue
        b = box(H, -.6, 0, z, 6.8, .4, 3., '#6f6e66', 'concrete'); H.add('cylinder', 'steel', H.c('#35506a', 'in', 'thing', paint=.3, age=.5), (-1.9, 1.55, z), (2.3, 2.6, 2.3), turn(Z, PI / 2), on=[b]); H.add('cylinder', 'iron', H.c('#4b5a50', 'in', 'thing', paint=.3, age=.6), (1.5, 1.35, z), (1.7, 1.5, 1.7), turn(Z, PI / 2), on=[b]); H.add('pipe', 'steel', H.c('#a5a7a2', 'in', 'thing'), (.2, 1.4, z), (.24, 1.4, .24), turn(Z, PI / 2), on=[b]); flanges(H, (1.5, 2.1, z), (1.5, 5.2, z), .5, '#59666b', 1.5); led(H, -1.9, 1.6, z - 1.16, (.3, .03, .01), '#ffb13d'); H.cov(-.6, 0, z, 1.6, 1)
        for u in (-3.0, -2.35, -1.45, -.8): H.add('ring', 'steel', H.c('#2b4256', 'in', 'thing', paint=.3, age=.5), (u, 1.55, z), (2.46, .11, 2.46), turn(Z, PI / 2), on=[b])       # ribs of the generator, bolted covers of the turbine, a hand wheel, feet, a board with two gauges
        for u in (.72, 2.28): H.add('cylinder', 'iron', H.c('#39463e', 'in', 'thing', paint=.3, age=.6), (u, 1.35, z), (1.98, .09, 1.98), turn(Z, PI / 2), on=[b]); [H.add('cylinder', 'steel', H.c('#8b8f8c', 'in', 'thing', 'fine'), (u + (.06 if u > 1 else -.06), 1.35 + .90 * math.cos(q * PI / 5), z + .90 * math.sin(q * PI / 5)), (.07, .05, .07), turn(Z, PI / 2), on=[b]) for q in range(10)]
        H.add('ring', 'iron', H.c('#a03028', 'in', 'thing', paint=.4), (2.62, 1.35, z), (.72, .05, .72), turn(Z, PI / 2), on=[b]); [H.add('pipe', 'steel', H.c('#a03028', 'in', 'thing', 'fine'), (2.62, 1.35, z), (.035, .68, .035), turn(X, q * PI / 3), on=[b]) for q in range(3)]; H.add('pipe', 'steel', H.c('#a5a7a2', 'in', 'thing'), (2.48, 1.35, z), (.07, .34, .07), turn(Z, PI / 2), on=[b])
        for u in (-2.8, -1.0): H.add('box', 'iron', H.c('#2b4256', 'in', 'thing', paint=.3, age=.5), (u, .55, z), (.34, .42, 1.9), on=[b])
        H.add('box', 'painted', H.c('#6b7074', 'in', 'thing', paint=.3), (-1.9, 2.92, z), (1.0, .30, .55), on=[b]); [(H.add('cylinder', 'painted', H.c('#ddd8c8', 'in', 'thing', 'fine'), (-2.1 + .4 * q, 2.93, z - .285), (.20, .02, .20), turn(X, PI / 2), on=[b]), H.add('box', 'steel', H.c('#a03028', 'in', 'thing', 'fine'), (-2.1 + .4 * q + .02, 2.96, z - .298), (.008, .08, .004), turn(Z, .5 - q), on=[b])) for q in range(2)]
    [free(d, 'deep.turbine', hx - .5, z) and box(H, hx - .45, 0, z, .55, 2.2, 1.2, '#56615c') for z in (-7, -5.6, 5.6, 7)]; H.pop()
    hx, hz = size(d, 'deep.vault'); H = d.into('deep.vault')
    for x in (-5.4, -3.6, 3.6, 5.4): [free(d, 'deep.vault', x, z, 1.4) and H.shelf(x, z, PI / 2, 2.4, 2.4, .55, n=5, load='box', seed=int(x * 3 + z)) for z in (-2.6, 1.4)]
    free(d, 'deep.vault', 0, 0, 1.6) and (H.table(0, 0, 0, 2.2, 1., .78), H.chair(0, 1., 0.), H.lamp(0, 2.1, 0, 1.3)); H.pop()
    # ---- at the way out somebody has been waiting: a bed of blankets, tins
    H = d.into('deep.wellroom', -1.1, -1.5); H.bedding(.012, ('well',), '#5a4a3a', 1, (), .80, 1.80, how='thrown'); [H.add('can', 'steel', H.c('#9a3324', 'in', 'thing', paint=.3), (.6 + .1 * k, .06, .5 - .13 * k), (.075, .11, .075)) for k in range(4)]; H.pop()

def ways(d):
    """corridors: pipes and a tray of cables under the ceiling, a line of paint at the doors, what was left standing"""
    for n in ('deep.ringwest', 'deep.ringnorth', 'deep.spine', 'deep.ringeast', 'deep.ringsouth', 'deep.lowwest', 'deep.lowspine', 'deep.loweast', 'deep.coldway', 'deep.lockpass', 'deep.liftway', 'deep.turbineway'):
        if n not in d.by: continue
        v = d.by[n]; hx, hz = size(d, n); H = d.into(n); long = hx > hz; L, w = (hx, hz) if long else (hz, hx); low = n.startswith('deep.low') or n in ('deep.liftway', 'deep.turbineway')
        P = lambda u, y, e: (u, y, e) if long else (e, y, u)
        for e, y, r, c in ((-w + .16, v.h - .17, .11, '#8a4a32'), (-w + .34, v.h - .12, .07, '#c9c4b2'), (w - .2, v.h - .22, .16 if low else .09, '#59666b')):
            pipe(H, P(-L + .05, y, e), P(L - .05, y, e), r, c); [H.add('box', 'steel', H.c('#2d3133', 'in', 'thing', 'fine'), P(-L + 1.2 + 2.6 * k, y + r * .55, e), (.05, .10, r * 1.7) if long else (r * 1.7, .10, .05)) for k in range(max(1, int((2 * L - 1) / 2.6)))]
        for k in range(int(L / 2.4)):                                       # what somebody left in a corridor, never in the middle
            u = -L + 1.5 + (2 * L - 3) * h01(n, 'u', k); e = (w - .42) * (1 if h01(n, 'e', k) < .5 else -1); x, z = P(u, 0, e)[0], P(u, 0, e)[2]; q = h01(n, 'q', k)
            if w < .95 or not free(d, n, x, z, 1.2): continue
            if q < .25: H.crate(x, z, (0 if long else PI / 2) + .1 * q, .7, .5, .5)
            elif q < .45: drum(H, x, z, ('#3f5a4a', '#7a4a2c')[k % 2])
            elif q < .6: H.chair(x, z, q * 20)
            elif q < .8: (lambda e_: hosebox(H, *((x, P(0, 0, e_ * (w - .16))[2], 0. if e_ > 0 else PI) if long else (P(0, 0, e_ * (w - .16))[0], z, PI / 2 if e_ > 0 else -PI / 2))))(1 if e > 0 else -1)
            else: [H.add('chunk', 'concrete', H.c(0, 'dry', age=.6), (x + .3 * h01(k, j), .06, z + .3 * h01(j, k)), (.12 + .16 * h01(j), .11, .14), turn(Y, j)) for j in range(4)]
        for g in d.V:
            if not (g.gate and not g.door and g.x1 > v.x0 - .1 and g.x0 < v.x1 + .1 and g.z1 > v.z0 - .1 and g.z0 < v.z1 + .1 and abs(g.y0 - v.y0) < .3): continue
            X0, Z0 = (g.x0 + g.x1) / 2 - (v.x0 + v.x1) / 2, (g.z0 + g.z1) / 2 - (v.z0 + v.z1) / 2; c = ('#c9a227', '#8c2f24', '#2c5a86')[int(h01('sign', g.x0, g.z0) * 2.99)]
            if abs(Z0) > hz: sg = 1 if Z0 > 0 else -1; stencil(H, X0 + (g.x1 - g.x0) / 2 + .55, 1.75, sg * (hz - .012), 0 if sg > 0 else PI, c, .7)
            elif abs(X0) > hx: sg = 1 if X0 > 0 else -1; stencil(H, sg * (hx - .012), 1.75, Z0 + (g.z1 - g.z0) / 2 + .55, PI / 2 if sg > 0 else -PI / 2, c, .7)
        H.pop()
def rock(d):
    # ---- ice head, cistern, the pits below the hatches
    for n in ('deep.coldpit', 'deep.pit', 'deep.icehead'):
        hx, hz = size(d, n); H = d.into(n)
        for k in range(9):
            x, z = (hx - .5) * (2 * h01(n, k, 1) - 1), (hz - .5) * (2 * h01(n, k, 2) - 1)
            if math.hypot(x, z) < 2.2 or not free(d, n, x, z, 1.4): continue
            q = h01(n, k, 3)
            if q < .35: H.crate(x, z, q * 9, .9, .6, .65)
            elif q < .6: drum(H, x, z, ('#35506a', '#7a4a2c', '#3f5a4a')[k % 3])
            else: s_ = .3 + .5 * h01(n, k, 4); H.add('rock', 'ice' if n == 'deep.icehead' else 'stone', H.c(0, 'dry', age=.5), (x, s_ * .25, z), (s_, s_ * .7, s_ * .9), turn(Y, k)); H.boxnav(x - s_ / 2, x + s_ / 2, z - s_ / 2, z + s_ / 2, 0, s_ * .6, 4)
        H.pop()
    hx, hz = size(d, 'deep.cistern'); H = d.into('deep.cistern')
    for u in (-.5, .5):
        x = u * hx
        if free(d, 'deep.cistern', x, 0, 1.6): t = H.add('cylinder', 'steel', H.c('#6d7a7c', 'in', 'thing', 'ribbed', paint=.3, age=.7), (x, 1.2, 0), (2.2, 2.3, 2.2)); H.boxnav(x - 1.1, x + 1.1, -1.1, 1.1, 0, 2.4, 0); flanges(H, (x, 2.3, 0), (x, 2.95, 0), .2, '#59666b', 1.); [H.add('cylinder', 'steel', H.c('#59605f', 'in', 'thing', paint=.3, age=.8), (x, y, 0), (2.28, .07, 2.28), on=[t]) for y in (.12, .8, 1.55, 2.28)]; H.rod('pipe', 'glass', H.c('#6f8f8a', 'in', 'thing', 'fine'), (x + .35, .35, 1.16), (x + .35, 2.0, 1.16), .035, on=[t]); H.add('cylinder', 'iron', H.c('#474d4f', 'in', 'thing', paint=.3, age=.8), (x - .3, .62, 1.10), (.62, .10, .62), turn(X, PI / 2), on=[t]); [H.add('cylinder', 'steel', H.c('#8d9290', 'in', 'thing', 'fine'), (x - .3 + .25 * math.cos(a), .62 + .25 * math.sin(a), 1.17), (.045, .04, .045), turn(X, PI / 2), on=[t]) for a in [q * PI / 4 for q in range(8)]]; pipe(H, (x + .7, .25, .9), (x + .7, .25, 1.35), .12); handwheel(H, x + .7, .25, 1.62, .13, yaw=PI); H.cov(x, 0, 0, 1.2, 1)
    H.pop()

def story(d):
    """breakers, keys and papers: src/deep/story.cpp knows them by their spots. Places are searched along the walls, never at a door"""
    def wall(n, t, r=1.1, off=.12):
        """a free place on a wall of this room: x, z, and the yaw that looks at the wall"""
        hx, hz = size(d, n)
        for k in range(40):
            q = int(h01(n, t, k) * 3.999); f = 2 * h01(n, t, k, 'f') - 1; x, z, yaw = ((-hx + off, f * (hz - .8), PI / 2), (hx - off, f * (hz - .8), -PI / 2), (f * (hx - .8), -hz + off, 0), (f * (hx - .8), hz - off, PI))[q]
            if free(d, n, x, z, r): return x, z, yaw
        return 0, 0, 0
    for c, n in (('a', 'deep.generator'), ('b', 'deep.pumps'), ('c', 'deep.turbine'), ('d', 'deep.icehead')):
        x, z, yaw = wall(n, 'breaker', 1.3, .10); H = d.into(n); H.push(x, 0, z, yaw); b = H.add('box', 'painted', H.c('#8c2f24', 'in', 'thing', paint=.4, age=.4), (0, 1.35, .0), (.55, .80, .18)); H.add('box', 'steel', H.c('#c9a227', 'in', 'thing', paint=.2), (.12, 1.42, -.15), (.06, .26, .14), on=[b]); led(H, -.14, 1.6, -.10, (.05, .05, .01), '#3dff8c', on=[b]); H.add('pipe', 'steel', H.c('#59666b', 'in', 'thing'), (0, 2.2, .02), (.06, .9, .06), on=[b]); H.spot('deep.breaker.' + c, 'switch', 0, 1.35, -.1); H.pop(); H.pop()
    H = d.into('deep.office'); H.add('box', 'steel', H.c('#c0a24a', 'in', 'thing', 'fine'), (.75, .785, -1.75), (.07, .012, .03)); H.spot('deep.key.archive', 'find', .75, .79, -1.75); H.pop()
    H = d.into('deep.archive'); H.table(0, -4.6 if free(d, 'deep.archive', 0, -4.6, 1.2) else 4.6, 0, 1.4, .7, .76) if 0 else None; hx, hz = size(d, 'deep.archive'); x, z, yaw = wall('deep.archive', 'keybox', 1.2, .08); H.push(x, 0, z, yaw); H.add('box', 'painted', H.c('#3c4a42', 'in', 'thing', paint=.3), (0, 1.45, 0), (.34, .42, .10)); H.add('box', 'steel', H.c('#c0a24a', 'in', 'thing', 'fine'), (0, 1.44, -.06), (.03, .12, .012)); H.spot('deep.key.vault', 'find', 0, 1.44, -.06); H.pop(); H.pop()
    for i, n in (('rules', 'deep.lock'), ('ration', 'deep.canteen'), ('count', 'deep.dorm1'), ('diesel', 'deep.generator'), ('nurse', 'deep.sickbay'), ('map', 'deep.maproom'), ('pump', 'deep.pumps'), ('hook', 'deep.nursery'), ('gallery', 'deep.gallery'), ('ice', 'deep.icecave'), ('vault', 'deep.vault'), ('wellnote', 'deep.wellroom')):
        x, z, yaw = wall(n, 'paper', .9, .02 if n != 'deep.icecave' else .3); H = d.into(n); H.push(x, 0, z, yaw)
        if i not in ('ice',): H.add('plate', 'paper', H.c('#ded8c6' if i != 'pump' else '#b0463a', 'in', 'thing', 'fine'), (0, 1.5, -.004), (.30, .42, .003), strong=30)
        H.spot('deep.read.' + i, 'read', 0, 1.5, 0); H.pop(); H.pop()
def furnish(d):
    story(d); shelter(d); works(d); deep(d); ways(d); rock(d)
    import farm_deep_dress; farm_deep_dress.dress(d)                         # every room its own face, scanned furniture, words on the walls, spots, the cable to the core
