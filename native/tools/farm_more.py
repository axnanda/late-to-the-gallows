"""What the plan of the farm (data/farm/places.json.gz) leaves out and a visitor misses: a rail round the stairwell, mortar behind the cellar's stones, the corners of the gable walls,
curtains instead of black plates in the operators' trailer, keys, cables and wheels under the chairs. Called by cook_farm.py before anything is measured; parts are only ever added at the end
of a blueprint, so the numbers of all others stay. Each new part is a real one: it has weight, hangs on a neighbour and breaks."""
import math
def h01(*a):
    h = 2166136261
    for v in a:
        for c in str(v).encode(): h = (h ^ c) * 16777619 & 0xffffffff
    h ^= h >> 15; h = h * 0x2c1b3c6d & 0xffffffff; h ^= h >> 12; return (h & 0xffffff) / 16777216
def turn(ax, a): s = math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, math.cos(a / 2)]
class Adder:
    def __init__(s, b): s.b, s.P, s.first, s.L = b, b['parts'], len(b['parts']), {}
    def look(s, colour, tags, paint=0, age=.3):
        k = (str(colour), tuple(tags), paint, age)
        if k not in s.L: s.b['looks'].append([colour, list(tags), paint, age]); s.L[k] = len(s.b['looks']) - 1
        return s.L[k]
    def add(s, kind, mat, look, at, size, q=(0, 0, 0, 1), on=None, strong=900):
        """on: numbers of parts it is fastened to; without them it takes the nearest that touches"""
        i = len(s.P); s.P.append([kind, mat, look, *(round(v, 4) for v in at), *(round(v, 4) for v in size), *q])
        for k in on if on is not None else s.near(i): s.b['bonds'].append([k, i, 'auto', *(round(v, 3) for v in at), .002, strong])
        return i
    def gap(s, p, x):
        q = p[9:13]; d = [x[k] - p[3 + k] for k in range(3)]; ux, uy, uz, w = -q[0], -q[1], -q[2], q[3]; t = [2 * (uy * d[2] - uz * d[1]), 2 * (uz * d[0] - ux * d[2]), 2 * (ux * d[1] - uy * d[0])]; l = [d[0] + w * t[0] + uy * t[2] - uz * t[1], d[1] + w * t[1] + uz * t[0] - ux * t[2], d[2] + w * t[2] + ux * t[1] - uy * t[0]]
        return math.sqrt(sum(max(0, abs(l[k]) - p[6 + k] / 2) ** 2 for k in range(3)))
    def near(s, i, n=2):
        me = s.P[i]; c = me[3:6]; best = []
        for k, p in enumerate(s.P[:i]):
            if max(abs(p[3 + a] - c[a]) for a in range(3)) > max(p[6:9]) / 2 + max(me[6:9]) / 2 + .06: continue
            x = [p[3 + a] for a in range(3)]; g = s.gap(p, c) - min(me[6:9]) / 2 if max(me[6:9]) < .3 else min(s.gap(p, [c[a] + f * e[a] for a in range(3)]) for f in (-.98, -.5, 0, .5, .98) for e in s.ends(me)) - min(me[6:9]) / 2; del x
            best.append((g, k))
        best.sort(); return [k for g, k in best[:n] if g < .05] or [k for _, k in best[:1]]
    @staticmethod
    def ends(p):
        a = max(range(3), key=lambda k: p[6 + k]); e = [0, 0, 0]; e[a] = p[6 + a] / 2; x, y, z, w = p[9:13]; t = [2 * (y * e[2] - z * e[1]), 2 * (z * e[0] - x * e[2]), 2 * (x * e[1] - y * e[0])]; return [[e[0] + w * t[0] + y * t[2] - z * t[1], e[1] + w * t[1] + z * t[0] - x * t[2], e[2] + w * t[2] + x * t[1] - y * t[0]]]
    def rod(s, kind, mat, look, a, b, d, **k):
        """something round or square from a to b"""
        v = [b[i] - a[i] for i in range(3)]; l = math.sqrt(sum(x * x for x in v)); v = [x / l for x in v]; ax = [v[2], 0, -v[0]]; n = math.hypot(ax[0], ax[2]); q = [0, 0, 0, 1] if n < 1e-6 else turn([ax[0] / n, 0, ax[2] / n], math.acos(max(-1, min(1, v[1]))))
        return s.add(kind, mat, look, [(a[i] + b[i]) / 2 for i in range(3)], [d, l, d], q, **k)
def house(b):
    A = Adder(b); white = ['in']; W = A.look('#cfcabb', white, .9, .35); rail = A.look('#4a3020', ['in'], .55, .4); y0 = 3.018
    # the landing: newels, a rail and balusters round the open side of the stairwell. One baluster has been missing for years
    x1, z0, z1 = .035, -2.80, .74; post = [A.add('beam', 'wood', rail, [x, y0 + .52, z], [.085, 1.04, .085]) for x, z in ((x1, z1), (x1, z0), (-.90, z0))]
    for x, z in ((x1, z1), (x1, z0), (-.90, z0)): A.add('beam', 'wood', rail, [x, y0 + 1.055, z], [.105, .03, .105], on=[post[[(x1, z1), (x1, z0), (-.90, z0)].index((x, z))]])
    top = [A.add('beam', 'wood', rail, [x1, y0 + .93, (z0 + z1) / 2], [.062, .045, z1 - z0 - .085], on=post[:2]), A.add('beam', 'wood', rail, [(x1 - .90) / 2, y0 + .93, z0], [x1 + .90 - .085, .045, .062], on=post[1:])]
    shoe = [A.add('beam', 'wood', W, [x1, y0 + .012, (z0 + z1) / 2], [.07, .024, z1 - z0 - .085]), A.add('beam', 'wood', W, [(x1 - .90) / 2, y0 + .012, z0], [x1 + .90 - .085, .024, .07])]
    n = 30
    for k in range(1, n):
        if k == 11: continue
        z = z0 + (z1 - z0) * k / n; lean = turn([1, 0, 0], (h01('lean', k) - .5) * (.012 if k != 12 else .10)); A.add('beam', 'wood', W, [x1, y0 + .465, z], [.027, .885, .027], lean, on=[top[0], shoe[0]])
    for k in range(1, 8): A.add('beam', 'wood', W, [x1 - (x1 + .90) * k / 8, y0 + .465, z0], [.027, .885, .027], on=[top[1], shoe[1]])
    # upstairs the plaster of the gable walls ended before the sloping ceiling did
    C = A.look('#cbc2ac', ['in', 'deep'], 1, .05); s2 = math.sqrt(.5)
    for sx in (1, -1):
        for sz in (1, -1):
            for k in range(4):
                a, c = 2.895 + .19 * k, 2.895 + .19 * (k + 1); hi = 5.76 - (a - 2.87) * .985 + .05; lo = 4.72; hi = min(hi, 5.76)
                if hi - lo > .1: A.add('plate', 'concrete', C, [sx * 4.4015, (lo + hi) / 2, sz * (a + c) / 2], [c - a, hi - lo, .0135], [0, -sx * s2, 0, s2])
    # the cellar and the footing: field stones lie in lime mortar, not in air
    M = A.look('#8b8373', ['dry', 'deep', 'foot'], 0, .5)
    for x, z, l, t in ((-1.33, -2.56, 3.60, 0), (-1.33, 1.97, 3.60, 0), (-3.25, -.30, 4.45, 1), (.46, -.30, 4.45, 1)): A.add('plate', 'concrete', M, [x, -.90, z], [l, 2.36, .16], [0, s2, 0, s2] if t else [0, 0, 0, 1])
    for x, z, l, t in ((0, -3.59, 8.9, 0), (0, 3.59, 8.9, 0), (-4.27, 0, 7.1, 1), (4.27, 0, 7.1, 1)): A.add('plate', 'concrete', M, [x, -.28, z], [l, 1.0, .16], [0, s2, 0, s2] if t else [0, 0, 0, 1])
def trailer(b):
    P, L = b['parts'], b['looks']; A = Adder(b); hung = {}
    # blankets over the windows and across the room: gathered cloth, not black plates
    for p in list(P):
        if p[1] == 'cloth' and p[0] in ('plate', 'sheet') and min(p[6:9]) < .012 and p[7] > .6:
            c = '#23262b' if p[7] < 1 else '#2b2a27'; p[2] = A.look(c, ['in', 'ribbed'], 0, .4); p[0] = 'sheet'
            if p[7] < 1:
                l = p[6] + .10; q = p[9:13]; inward = {(0, 0): (0, .03), (0, 1): (0, -.03), (1, 0): (.03, 0)}[(int(abs(q[1]) > .5 and abs(q[1]) < .9), int(abs(q[1]) > .9))]; p[3] += inward[0]; p[5] += inward[1]; p[7] += .08; A.add('handle', 'steel', A.look(0, ['in', 'dry'], 0, .35), [p[3], p[4] + p[7] / 2 + .012, p[5]], [l, .016, .016], q)
    key, key2, cab, grey, lab, red = (A.look(c, ['in', 'thing', 'fine'], 0, .3) for c in ('#3a3c40', '#2a2c30', '#141516', '#8f8f88', '#d6d2c0', '#7a231a')); tape = A.look('#c9c2a4', ['in', 'thing', 'fine'], 0, .4)
    for n, x in enumerate((-1., 1., 3.)):
        for r in range(5):                                              # rows of keys, the long one in the middle of the last
            y, z = 1.5655 + .0016 * (4 - r), .905 + .0262 * r
            if r < 4:
                for c in range(14 if r else 15): A.add('box', 'electronics', key if (c + r) % 5 else key2, [x - .186 + .0232 * c + .006 * (r % 2), y, 1.019 - .0262 * r], [.0185, .008, .0195])
            else:
                for c, w in ((-.17, .03), (-.13, .03), (-.02, .15), (.08, .03), (.12, .03), (.16, .03)): A.add('box', 'electronics', key, [x + c, y + .0016, .906], [w, .008, .0195])
        A.add('box', 'electronics', key2, [x + .27, 1.557, .93], [.062, .032, .105], turn([0, 1, 0], .2 - .15 * n)); A.rod('pipe', 'rubber', cab, [x + .27, 1.546, .99], [x + .33, 1.546, 1.30], .005)
        for m, dx in enumerate((-.57, 0, .57)):                          # each screen's lead falls behind the table, held by a tie
            a, c = [x + dx, 1.80, 1.285 - .09 * abs(m - 1)], [x + dx * .6, 1.545, 1.425]; A.rod('pipe', 'rubber', cab, a, c, .009); A.rod('pipe', 'rubber', cab, c, [x + .30 + .12 * m, 1.10 + .05 * m, 1.425], .009)
        A.rod('pipe', 'rubber', cab, [x + .55, 1.40, 1.42], [x + .62, .81, 1.41], .011); A.rod('pipe', 'rubber', cab, [x + .62, .797, 1.40], [x - .95, .797, 1.405], .011)
        # the machine under the table: a front with a slot, a button and air holes
        X = x + .66
        for r in range(7): A.add('box', 'electronics', key2, [X, .86 + .022 * r, .937], [.15, .006, .004])
        A.add('box', 'electronics', key, [X, 1.185, .9365], [.148, .042, .005]); A.add('box', 'electronics', grey, [X + .06, 1.13, .937], [.014, .014, .006]); A.add('box', 'paper', lab, [X - .04, 1.07, .9375], [.06, .03, .001])
        A.add('plate', 'paper', tape, [x - .22 + .1 * n, 1.735, 1.095 if n % 2 else 1.10], [.05, .05, .001], turn([0, 0, 1], .1 * (n - 1)))
        # chairs: castors and the seam of the seat
        for (qx, qy, qz, qw) in [p[9:13] for p in P[:A.first] if p[0] == 'beam' and p[1] == 'plastic' and abs(p[4] - .79) < .012 and abs(p[3] - x) < .02 and abs(p[6] - .56) < .01]:
            a = 2 * math.atan2(qy, qw); A.add('cylinder', 'rubber', A.look('#17181a', ['in', 'thing'], 0, .4), [x + .265 * math.cos(a), .803, .22 - .265 * math.sin(a)], [.048, .022, .048], turn([0, 0, 1], math.pi / 2)); break
    # what twelve hours of shift leave behind
    for k, (x, z, c) in enumerate(((-1.62, .93, 0), (.36, .83, 1), (2.30, .82, 0), (2.36, .93, 1), (3.72, .84, 0))): A.add('can', 'aluminium' if c else 'paper', A.look('#a9342a' if c else '#cfc7b4', ['in', 'thing'], .8, .3), [x, 1.536 + (.0615 if c else .055), z], [.066, .123, .066] if c else [.078, .11, .078])
    for k, (x, z, a) in enumerate(((.62, .80, .2), (1.30, .79, -.3), (2.82, .79, .1), (3.34, .80, .5), (3.30, .81, .9))): A.add('plate', 'paper', A.look('#d8d4c6' if k % 2 else '#cfd6cf', ['in', 'thing'], 1, .2), [x, 1.5385 + .0012 * (k % 3), z], [.21, .001, .148], turn([0, 1, 0], a))
    # the bins on the shelf get a strip to write on; two blankets and a coil lie on top
    for y, z in ((.98, -.75), (1.44, -.75), (1.90, -.75), (2.36, -.75)): A.add('plate', 'paper', lab, [4.066, y + .055, z + .12], [.001, .045, .13], turn([1, 0, 0], .03))
    # rails along both flights of steps
    pine = A.look(0, ['thing'], 0, .3)
    for x in (-3.97, -2.93): A.rod('beam', 'pine', pine, [x, 1.03, -2.52], [x, 1.70, -1.63], .04); A.rod('beam', 'pine', pine, [x, .62, -2.49], [x, 1.25, -1.64], .035)
    for z in (.26, 1.25): A.rod('beam', 'pine', pine, [5.52, 1.03, z], [4.63, 1.70, z], .04); A.rod('beam', 'pine', pine, [5.49, .62, z], [4.65, 1.25, z], .035)
def bale(b):
    """tied with sisal, not with garden hose"""
    L = Adder(b).look('#94835a', ['dry'], 0, .5)
    for p in b['parts']:
        if p[0] == 'ring': p[1], p[2] = 'rope', L; p[6:9] = [p[6] - .006, .005, p[8] - .006]
def mailbox(b):
    """its round roof lies on the box (it had been turned twice and stood upright through it); a door with a knob, a number"""
    p = next(p for p in b['parts'] if p[0] == 'cylinder'); p[9:13] = [0, 0, 0, 1]; L = Adder(b); steel = L.look('#7d817d', ['fine', 'far2'], .3, .5); dark = L.look('#1d1f20', ['fine', 'far2'], .6, .2)
    L.add('panel', 'painted', steel, (-.06, 1.225, .196), (.155, .15, .008)); L.add('cylinder', 'steel', steel, (-.06, 1.30, .206), (.018, .018, .02))
    for k in range(3): L.add('panel', 'painted', dark, (.0265, 1.215, -.02 - .05 * k), (.002, .05, .026 if k != 1 else .010))
def milk(b):
    """a room where milk was cooled, not an empty box: hose on its hook, pails, strainer, shelf with jars, broom, drain"""
    A = Adder(b); T = ['in', 'thing']; F = T + ['fine', 'far2']; zinc = A.look(0, T, .3, .5); hose = A.look('#2c3a30', T, 0, .5); wood = A.look('#c4c6bf', T, .8, .5); raw = A.look(0, T, 0, .6); iron = A.look(0, T, .6, .7); y = .125
    for k in range(5): A.add('ring', 'rubber', hose, (-.74 + .010 * (k % 2), 1.38 - .012 * k, 2.10 - .026 * (k % 3)), (.46 - .02 * k, .022, .46 - .02 * k), turn((1, 0, 0), math.pi / 2 + .05 * (k - 2)))
    A.add('beam', 'iron', iron, (-.74, 1.585, 2.085), (.030, .018, .15)); A.rod('rope', 'rubber', hose, (-.57, 1.16, 2.07), (-.45, y + .02, 2.0), .022); A.rod('rope', 'rubber', hose, (-.45, y + .012, 2.0), (-.62, y + .012, 1.1), .022)
    for sg in (-1, 1): p = next(p for p in b['parts'] if p[:2] == ['plank', 'wood'] and p[3] < -1.6 and p[5] * sg > 2 and p[7] > 1.5); A.add('plank', 'wood', p[2], (-1.905, 1.17, sg * 2.21), (.17, 2.5, .03))      # against the boards of the barn
    s = A.add('plank', 'pine', wood, (1.545, 1.62, 1.12), (.20, .022, .78))
    for z in (.82, 1.42): A.add('beam', 'iron', iron, (1.60, 1.56, z), (.09, .10, .016), on=[s])
    glass = A.look('#9fb6a8', F, 0, .2); lid = A.look('#8d8f86', F, .2, .5)
    for k, (z, h) in enumerate(((.80, .17), (.91, .17), (1.03, .13), (1.17, .17), (1.38, .13))):
        x = 1.54 + .03 * h01('jar', k); j = A.add('bottle' if h > .15 else 'cylinder', 'glass', glass, (x, 1.632 + h / 2, z), (.078, h, .078), on=[s]); A.add('cylinder', 'steel', lid, (x, 1.632 + h + .006, z), (.045 if h > .15 else .074, .016, .045 if h > .15 else .074), on=[j])
    for x, z, a in ((-.52, 1.86, .4), (.02, 1.90, 1.3)): A.add('bucket', 'steel', zinc, (x, y + .145, z), (.29, .28, .29), turn((0, 1, 0), a)); 
    A.add('cone', 'steel', zinc, (1.33, 1.13, 1.72), (.26, .20, .26), turn((1, 0, 0), math.pi)); A.add('cylinder', 'steel', zinc, (1.33, 1.24, 1.72), (.27, .05, .27))
    A.rod('handle', 'wood', raw, (1.44, y + .16, -1.92), (1.47, 1.52, -2.135), .026); A.add('beam', 'burlap', raw, (1.44, y + .08, -1.905), (.30, .17, .07), turn((1, 0, 0), .15))
    A.add('cylinder', 'iron', iron, (-.05, y + .001, .35), (.24, .010, .24))
    for k in range(4): A.add('beam', 'iron', A.look('#141210', F, .4, .5), (-.05, y + .0075, .35 + (k - 1.5) * .045), (.15, .003, .014))
def latrine(b):
    """a sign on the door"""
    A = Adder(b); L = ['leaf', 'fine', 'far2']
    A.add('panel', 'plastic', A.look('#e2e4dd', L, 0, .3), (0, 1.62, -.600), (.16, .20, .006), on=[15, 17]); A.add('panel', 'plastic', A.look('#27486b', L, 0, .3), (0, 1.62, -.604), (.13, .035, .004), on=[15, 17])
def jerry(b):
    """a flat can with a cross pressed into both sides and a seam round it, not a round drum"""
    A = Adder(b); q = b['parts'][0]; q[0] = 'panel'; q[6:9] = [.335, .385, .150]; L = q[2]; A.add('panel', 'painted', L, (0, .2, 0), (.347, .397, .010), on=[0])
    for z in (-.0765, .0765):
        for a in (-1, 1): A.add('beam', 'painted', L, (0, .2, z), (.40, .030, .007), turn((0, 0, 1), a * .86), on=[0])
    A.add('panel', 'painted', L, (-.13, .398, 0), (.075, .03, .075), on=[0, 6])
def boots(b):
    """rubber boots with a sole, a round toe and an open shaft"""
    A = Adder(b); P = b['parts']; sole = A.look('#15181a', ['thing', 'fine'], 0, .5); L = P[1][2]; dark = A.look('#0b0d0c', ['thing', 'fine'], 0, .2)
    for i, x in ((0, -.085), (2, .085)):
        P[i][3:9] = [x, .013, .035, .098, .026, .285]; P[i][2] = sole; A.add('box', 'rubber', sole, (x, .034, -.062), (.094, .03, .085), on=[i])
        A.add('sphere', 'rubber', L, (x, .050, .100), (.097, .080, .160), on=[i]); A.add('sphere', 'rubber', L, (x, .062, .035), (.096, .112, .235), on=[i, i + 1]); A.add('sphere', 'rubber', L, (x, .062, -.055), (.098, .125, .115), on=[i, i + 1])
        A.add('ring', 'rubber', L, (x, .333, -.04), (.113, .012, .123), on=[i + 1]); A.add('cylinder', 'rubber', dark, (x, .3335, -.04), (.094, .004, .104), on=[i + 1])
def gas(b):
    """collar on three posts, a hand wheel, a foot"""
    A = Adder(b); P = b['parts']; c = P[1]; c[3:9] = [0, .505, 0, .215, .020, .215]; L = c[2]; b['bonds'] = [q for q in b['bonds'] if 1 not in q[:2]]
    for k in range(3): a = k * 2.094 + .5; A.add('beam', 'painted', L, (.098 * math.cos(a), .445, .098 * math.sin(a)), (.012, .125, .045), turn((0, 1, 0), -a), on=[0, 1])
    A.add('cylinder', 'painted', L, (0, .395, 0), (.235, .022, .235), on=[0]); A.add('ring', 'painted', L, (0, .012, 0), (.27, .024, .27), on=[0]); A.add('ring', 'iron', A.look('#31506b', ['thing', 'fine'], .3, .4), (0, .487, 0), (.075, .014, .075), on=[2]); A.add('cylinder', 'steel', P[2][2], (.035, .455, 0), (.05, .022, .022), on=[2])
def case(b):
    """latches, rope handles, iron corners and battens"""
    A = Adder(b); st = A.look('#6f716c', ['thing', 'fine', 'far2'], .35, .5); L = b['parts'][0][2]; rope = A.look('#8a7a55', ['thing', 'fine', 'far2'], 0, .6); dark = A.look('#1d1e1a', ['thing', 'fine', 'far2'], .2, .5)
    for sg in (-1, 1):
        A.add('beam', 'steel', st, (sg * .24, .285, -.256), (.045, .085, .012), on=[0]); A.add('beam', 'steel', st, (sg * .24, .312, -.266), (.03, .035, .010), on=[1])
        for z in (-1, 1): A.add('beam', 'steel', st, (sg * .425, .155, z * .245), (.022, .292, .022), on=[0]); A.add('plank', 'plywood', L, (sg * .33, .155, z * .256), (.06, .288, .014), on=[0])
        A.add('plank', 'plywood', L, (sg * .437, .20, 0), (.018, .06, .30), on=[0]); A.rod('rope', 'rope', rope, (sg * .452, .19, -.10), (sg * .468, .155, 0), .016, on=[0]); A.rod('rope', 'rope', rope, (sg * .468, .155, 0), (sg * .452, .19, .10), .016, on=[0])
    A.add('panel', 'painted', dark, (-.02, .15, -.2515), (.20, .022, .002), on=[0]); A.add('panel', 'painted', dark, (-.045, .115, -.2515), (.15, .022, .002), on=[0])
def antennas(b):
    """the tripod stood on its head"""
    for p in b['parts'][:3]: p[9:12] = [-v for v in p[9:12]]
def ell(b):
    """the case on the kitchen table was two bare black boxes, a slab for whoever stood beside it: ribs, corners, a joint, catches, a grip and a paper label make a case of it"""
    k = [i for i, p in enumerate(b['parts']) if p[0] == 'panel' and p[1] == 'plastic' and p[3] is not None and .5 < p[6] < .6]
    if len(k) != 2: return
    A = Adder(b); low, lid = (b['parts'][i] for i in k); c, d = math.cos(.2094), math.sin(.2094); q = [round(v, 5) for v in turn((0, 1, 0), .2094)]; T = ['in', 'thing']; O = '#565d49'; low[2] = lid[2] = A.look(O, T, .3, .4); G = A.look('#4a5140', T, .3, .4); S = A.look('#8f938f', [*T, 'fine'], .1, .3); K = A.look('#1d2021', [*T, 'fine'], .1, .3); x0, z0 = low[3], low[5]; y0, y1 = low[4] - low[7] / 2, lid[4] + lid[7] / 2; m = lid[4] - lid[7] / 2
    def put(kind, mat, look, x, y, z, s, on=k[0]): A.add(kind, mat, look, (x0 + x * c + z * d, y, z0 - x * d + z * c), s, q, on=[on])
    put('box', 'plastic', K, 0, m, 0, (.556, .008, .386)); [put('box', 'plastic', G, u, (y0 + m) / 2, v * .192, (.030, m - y0 - .03, .010)) for u in (-.22, -.075, .075, .22) for v in (-1, 1)]; [put('box', 'plastic', G, u * .277, (y0 + m) / 2, v, (.010, m - y0 - .03, .030)) for u in (-1, 1) for v in (-.10, .10)]; [put('box', 'plastic', G, u, y1 + .003, 0, (.030, .008, .33), k[1]) for u in (-.20, -.10, .10, .20)]
    [put('box', 'plastic', G, u * .262, y, v * .177, (.042, .05, .042), i) for u in (-1, 1) for v in (-1, 1) for y, i in ((y0 + .026, k[0]), (y1 - .022, k[1]))]; [(put('box', 'steel', S, u, m - .012, v * .197, (.045, .060, .010)), put('box', 'steel', S, u, m + .022, v * .200, (.030, .012, .014), k[1])) for u in (-.15, .15) for v in (-1, 1)]
    [put('box', 'plastic', K, u, m - .045, v * .205, (.014, .020, .030)) for u in (-.055, .055) for v in (-1, 1)]; [put('box', 'rubber', K, 0, m - .045, v * .218, (.125, .020, .014)) for v in (-1, 1)]; put('plate', 'paper', A.look('#d9d4c4', [*T, 'fine'], .2, .4), 0, y1 + .001, .02, (.13, .002, .085), k[1]); [put('plate', 'plastic', K, -.004, y1 + .0026, .044 - .016 * j, (.10 - .02 * (j % 2), .0008, .005), k[1]) for j in range(4)]
def mend(doc):
    for n, f in (('jerry', jerry), ('boots', boots), ('gas', gas), ('case', case), ('antennas', antennas), ('milk', milk), ('latrine', latrine), ('mailbox', mailbox), ('house', house), ('trailer', trailer), ('bale', bale), ('ell', ell)):
        if n in doc['bps']: f(doc['bps'][n])
