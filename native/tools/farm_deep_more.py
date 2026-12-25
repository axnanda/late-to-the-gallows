"""The last hand over the rooms below: printed sheets on the walls, books on empty shelves, pipes under basins, labels on boxes, what hangs in a kitchen. Called at the end of dress() (farm_deep_dress.py)."""
import math
import farm_soft as soft
from farm_yard import h01, turn, X, Y, Z
PI = math.pi; T = ['dry', 'foot', 'bed']; PAPER = ('#d6cba8', '#cfc8b4', '#c9b98e', '#d9d2bf'); INK = {'red': '#8c2f24', 'blue': '#28455f', 'green': '#3c5238', 'black': '#1d1f20', 'ochre': '#a87420'}
def place(r, side, u, y, w, h, reach=2.4):
    """a free piece of wall w by h near u, y its middle; None when there is none"""
    big = r.hx if side in 'ns' else r.hz
    for k in range(int(reach / .15) * 2 + 1):
        v = u + (k + 1) // 2 * .15 * (1 if k % 2 else -1); (px, _, pz), yaw = r.at(side, v, y, .02)
        if abs(v) + w / 2 > big - .12: continue
        X_, Z_ = r.cx + px, r.cz + pz; hx, hz = (w / 2, .016) if side in 'ns' else (.016, w / 2)
        if r.free(X_, r.y0 + y - h / 2, Z_, hx, h, hz, .03, .12): return v
def sheet(r, side, u, words, ink='red', sign='!', w=.58, h=.82, y=1.62, foot='', tilt=None):
    """a printed notice: a coloured head with its sign, the words under it, a line at the foot; the corners are held by tacks"""
    v = place(r, side, u, y, w, h)
    if v is None: return
    (px, py, pz), yaw = r.at(side, v, y, .004); H = r.H; k = h01(r.name, words, u); c = INK[ink]; P = PAPER[int(k * 3.99)]; a = turn(Z, (.05 * (k - .5)) if tilt is None else tilt); H.push(px, py, pz, yaw); L = words if isinstance(words, (list, tuple)) else [words]
    def put(look, x, y_, s): t = 2 * math.atan2(a[2], a[3]); co, si = math.cos(t), math.sin(t); H.add('plate', 'painted' if look[0] != 'p' else 'concrete', look[1], (x * co - y_ * si, x * si + y_ * co, 0), s, a, on=[])
    put(('p', H.look(P, T + ['shape:field'], .7, .5)), 0, 0, (w, h, .003)); put(('i', H.look(c, T + ['shape:bars' if sign == 'bars' else 'shape:field'], .15, .5)), 0, h * .29, (w * .84, h * .30, .0046))
    if sign and sign != 'bars': q = h * .21; put(('i', H.look(P, T + [f'shape:say:B:{sign}'], .15, .5)), 0, h * .29, (min(soft.width(sign, q), w * .76), q, .006))
    n = len(L); g = min(.115, h * .42 / n); f = min([g * .74] + [g * .74 * w * .84 / max(soft.width(t, g * .74), .01) for t in L]); ink_ = H.look
    for j, t in enumerate(L): put(('i', H.look(INK['black'] if j % 2 and n > 1 else c, T + [f'shape:say:B:{t}'], .15, .5)), 0, h * .06 - g * j - (h * .42 - g * n) / 2, (soft.width(t, f), f, .005))
    if foot: q = h * .036; put(('i', H.look(INK['black'], T + [f'shape:say:B:{foot}'], .15, .5)), 0, -h * .43, (min(soft.width(foot, q), w * .8), q, .005))
    [put(('i', H.look('#8f938f', T + ['shape:field'], .1, .3)), e * w * .46, g_ * h * .47, (.013, .013, .008)) for e in (-1, 1) for g_ in (-1, 1)]; H.pop(); r.sync()
def chart(r, side, u, y=1.7):
    """letters for the eyes, smaller from line to line"""
    v = place(r, side, u, y, .52, .92)
    if v is None: return
    (px, py, pz), yaw = r.at(side, v, y, .004); H = r.H; H.push(px, py, pz, yaw); H.add('plate', 'concrete', H.look('#dcd8c8', T + ['shape:field'], .7, .5), (0, 0, 0), (.52, .92, .003), on=[]); q = .36
    for t, h in (('E', .15), ('W H', .10), ('O A R', .075), ('E Y O U', .055), ('W E S E E', .040), ('Y O U T O O', .028)): H.add('plate', 'painted', H.look(INK['black'], T + [f'shape:say:B:{t}'], .1, .5), (0, q - h / 2, 0), (min(soft.width(t, h), .44), h, .005), on=[]); q -= h + .045
    H.pop(); r.sync()
def books(r):
    """the tall worn shelf stood empty in every room: rows of spines, some fallen over, a gap here and there"""
    H = r.H; D = ('#5a2f28', '#2f3f4c', '#4a4a38', '#6a5a3a', '#3a3230', '#7a3a2a', '#31453a', '#8a7a58')
    for n, x, y, z, a in list(H.props):
        if n != 'wooden_bookshelf_worn' or not (r.X0 < x + r.ox < r.X1 and r.Z0 < z + r.oz < r.Z1 and abs(y + r.oy - r.y0) < .3): continue
        H.push(x + r.ox - r.cx, 0, z + r.oz - r.cz, a)
        for b, yb in enumerate((.11, .39, .67, .96, 1.28)):
            u = -.60; i = 0
            while u < .52:
                q = h01(r.name, x, b, i); i += 1
                if q < .10: u += .12 + .5 * q; continue
                w, h, d = .022 + .035 * h01(b, i, x), .17 + .08 * h01(b, i, z), .15 + .05 * q; lean = .22 if q > .93 else 0.; H.add('box', 'cloth', H.look(D[int(h01(i, b, x) * 7.99)], ['in', 'dry', 'foot', 'fine'], .5, .6), (u + w / 2 + lean * .1, yb + h / 2 + .002, .06 + .02 * q), (w, h, d), turn(Z, -lean), on=[]); u += w + .003 + lean * .2
        H.pop()
def basins(r):
    """what hangs on a wall as a basin has a trap and two brackets"""
    H = r.H; C = H.look('#a5a7a2', ['in', 'dry', 'foot', 'fine'], .1, .3)
    def under(px, pz, y, yaw): H.push(px, 0, pz, yaw); H.rod('pipe', 'steel', C, (0, y, -.02), (0, y - .16, -.02), .034, on=[]); H.rod('pipe', 'steel', C, (0, y - .16, -.02), (0, y - .16, .10), .034, on=[]); H.rod('pipe', 'steel', C, (0, y - .16, .10), (0, y - .08, .10), .034, on=[]); H.rod('pipe', 'steel', C, (0, y - .08, .10), (0, y - .08, .27), .034, on=[]); [H.add('wedge', 'iron', H.look('#d5d9d5', ['in', 'dry', 'foot', 'fine'], .3, .5), (e * .20, y - .05, .16), (.018, .12, .22), turn(X, PI), on=[]) for e in (-1, 1)]; H.pop()
    for p in [p for p in H.P if p[0] == 'box' and p[1] == 'concrete' and p[3] is not None and p[6:9] == [.52, .2, .44]]:
        x, y, z = p[3] + r.ox, p[4] + r.oy, p[5] + r.oz
        if r.X0 < x < r.X1 and r.Z0 < z < r.Z1 and abs(y - r.y0) < 2: under(x - r.cx, z - r.cz, y - r.y0 - .10, 0. if z > r.cz else PI)
    for n, x, y, z, a in list(H.props):
        if n == 'basin_01' and r.X0 < x + r.ox < r.X1 and r.Z0 < z + r.oz < r.Z1: under(x + r.ox - r.cx, z + r.oz - r.cz, y + r.oy - r.y0 + .03, a + PI)
def ladles(r, y=2.02, z=-.4):
    """a rail under the hood of the kitchen with what a cook needs"""
    H = r.H; S = H.look('#a9aba8', ['in', 'dry', 'foot', 'fine'], .05, .3); B = H.look('#2b2d2e', ['in', 'dry', 'foot', 'fine'], .2, .6)
    for e in (-1, 1):
        zz = z + e * .52; H.rod('pipe', 'steel', S, (-4.2, y, zz), (4.2, y, zz), .022, on=[]); [H.rod('pipe', 'steel', S, (x, y, zz), (x, y + .26, zz), .012, on=[]) for x in (-4.1, -1.4, 1.4, 4.1)]
        for k in range(26):
            x = -3.95 + .31 * k; q = h01('ladle', e, k)
            if q < .30: continue
            H.rod('pipe', 'steel', S, (x, y + .015, zz), (x, y - .04, zz), .008, on=[])
            if q < .52: H.rod('pipe', 'steel', S, (x, y - .03, zz), (x + .01, y - .34, zz), .011, on=[]); H.add('sphere', 'steel', S, (x + .01, y - .37, zz), (.085, .065, .085), on=[])
            elif q < .70: H.rod('pipe', 'steel', S, (x, y - .03, zz), (x, y - .26, zz), .012, on=[]); H.add('plate', 'steel', S, (x, y - .32, zz), (.075, .12, .004), on=[])
            elif q < .90: H.rod('pipe', 'iron', B, (x, y - .03, zz), (x, y - .22, zz), .018, on=[]); s = .18 + .10 * h01(k, 'pan'); H.add('cylinder', 'iron', B, (x, y - .20 - s / 2, zz), (s, .036, s), turn(X, PI / 2), on=[])
            else: [H.rod('pipe', 'steel', S, (x + .018 * j, y - .16, zz), (x + .030 * j, y - .30, zz), .004, on=[]) for j in (-1, 0, 1)]; H.rod('pipe', 'steel', S, (x, y - .03, zz), (x, y - .16, zz), .012, on=[])
def labels(r):
    """a paper on the front of every second box in the racks"""
    H = r.H; n = 0
    for p in [p for p in H.P if p[0] == 'box' and p[1] == 'paper' and p[3] is not None and p[6] > .16 and p[7] > .12 and p[8] > .3]:
        x, y, z = p[3] + r.ox, p[4] + r.oy, p[5] + r.oz
        if not (r.X0 < x < r.X1 and r.Z0 < z < r.Z1 and 0 < y - r.y0 < 2.4) or h01(x, y, z) < .45: continue
        for sg in (-1, 1):
            a = 2 * math.atan2(p[10], p[12]); s, c = math.sin(a), math.cos(a); d = p[8] / 2 + .002; H.add('plate', 'concrete', H.look('#d8d2bf', ['in', 'dry', 'foot', 'fine'], .7, .5), (x - r.cx + s * d * sg, y - r.y0 + .01, z - r.cz + c * d * sg), (min(.11, p[6] * .5), .065, .002), p[9:13], on=[]); n += 1
    return n
SHEETS = {
    'deep.lock': (('e', 1.4, ['HANDS FIRST', 'THEN FACE'], 'blue', '1', 'CIVIL DEFENSE 1961'), ('w', .6, ['NOTHING COMES', 'IN DRY'], 'red', '!', '')),
    'deep.dorm1': (('w', 2.6, ['LIGHTS OUT', '21:00'], 'blue', '21', ''), ('e', .8, ['COUNT', 'THE BEDS'], 'red', '9', 'EVERY EVENING'), ('s', -2.4, ['BOOTS OFF', 'VOICES OFF'], 'green', '?', '')),
    'deep.dorm2': (('w', 3.4, ['LIGHTS OUT', '21:00'], 'blue', '21', ''), ('n', -5.4, ['ONE BAG', 'ONE PERSON'], 'ochre', '1', ''), ('s', 1.6, ['WHO SLEPT', 'IN BED TEN?'], 'red', '10', '')),
    'deep.canteen': (('n', 2.2, ['CLEAN PLATE', 'CLEAN MIND'], 'green', '%', 'EAT SLOWLY'), ('w', 2.2, ['MONDAY BEANS', 'TUESDAY BEANS', 'WEDNESDAY', '- - - - -'], 'black', 'MENU', ''), ('w', -2.0, ['NO SEAT IS', 'YOUR SEAT'], 'blue', 'X', ''), ('e', -2.4, ['A FULL TABLE', 'TELLS NOTHING'], 'red', '!', ''), ('s', 2.4, ['RETURN YOUR', 'TRAY'], 'ochre', '>', '')),
    'deep.kitchen': (('e', 1.2, ['WASH', 'HANDS'], 'blue', '!', ''), ('n', -3.4, ['400 X 3', '= 1200', 'A DAY'], 'green', '+', 'COUNT THE TINS'), ('w', -.6, ['KNIVES', 'ARE COUNTED'], 'red', '14', '')),
    'deep.maproom': (('e', 3.4, ['A LIGHT IS', 'A TARGET'], 'black', '!', ''), ('w', 2.4, ['41 HOUSES', '39 ASLEEP'], 'red', '2', 'SINCE APRIL')),
    'deep.archive': (('w', -2.6, ['WHAT IS FILED', 'IS TRUE'], 'green', '&', ''), ('e', -3.0, ['NO LAMPS', 'NO FLAMES'], 'red', 'bars', '')),
    'deep.generator': (('w', -1.2, ['EARS', 'EYES', 'FINGERS'], 'ochre', '3', 'IN THIS ORDER'), ('s', 5., ['NO FLAME', 'WITHIN 6 M'], 'red', 'bars', ''), ('n', -3.4, ['STOP BOTH', 'BEFORE ONE'], 'blue', '2', '')),
    'deep.sickbay': (('s', 2.4, ['COUGH INTO', 'YOUR SLEEVE'], 'green', '+', ''), ('w', 1.4, ['PAIN IS', 'INFORMATION'], 'red', '?', 'TELL SOMEBODY')),
    'deep.washroom': (('e', -.6, ['BOIL IT', 'FIRST'], 'blue', '!', ''), ('w', -2.2, ['2 MINUTES', 'IS 8 LITRES'], 'green', '2', '')),
    'deep.radio': (('w', -2., ['THEY HEAR', 'YOU TOO'], 'red', '!', ''), ('e', 1.2, ['WRITE DOWN', 'EVERY NUMBER'], 'blue', '5', 'EVEN THE SILENCE')),
    'deep.office': (('e', .4, ['DOORS HAVE', 'A SCHEDULE'], 'black', '7', ''),),
    'deep.cistern': (('s', 1.4, ['NO BATHING'], 'blue', '-', 'DEPTH 3 M'), ('w', 1., ['DO NOT DRINK', 'DO NOT LISTEN'], 'red', '!', '')),
    'deep.coldplant': (('s', -3., ['GLOVES', 'ALWAYS'], 'blue', '-31', 'SKIN STICKS'), ('w', 3., ['LEAK = LEAVE'], 'ochre', 'bars', ''), ('e', -4., ['4 RUNNING', '2 RESTING'], 'green', '6', '')),
    'deep.assembly': (('n', -4., ['COUNT YOUR', 'FINGERS'], 'red', '10', 'BEFORE AND AFTER'), ('n', 4., ['LEFT HANDS', 'LEFT SIDE'], 'blue', '<', ''), ('s', -6., ['THANK THE', 'MACHINE'], 'green', '&', ''), ('s', 5., ['31 A WEEK'], 'black', '%', 'NOVEMBER')),
    'deep.nursery': (('w', 2., ['DO NOT WAKE'], 'red', '!', 'ONE AT A TIME'), ('e', -3., ['WALK', 'DO NOT RUN'], 'ochre', 'bars', '')),
    'deep.pumps': (('w', -3., ['IF IT STOPS', 'CLIMB'], 'red', '^', ''), ('e', 3., ['9 M OVER', 'YOUR HEAD'], 'blue', '9', ''), ('s', 2., ['OIL WEDNESDAY'], 'green', '3', '')),
    'deep.gallery': (('n', -22., ['EYES ON', 'THE GLASS'], 'blue', '&', ''), ('n', -14., ['ONE MAN', 'TWELVE HANDS'], 'green', '12', ''), ('n', -3., ['SHIFT 1 OPEN', 'SHIFT 2 OPEN', 'SHIFT 3 OPEN'], 'black', 'SHIFTS', ''), ('n', 5., ['YOU ARE', 'REPLACEABLE'], 'red', '!', 'SO ARE YOUR HANDS'), ('n', 14., ['BLINK', 'LATER'], 'ochre', '%', ''), ('n', 23., ['EYES ON', 'THE GLASS'], 'blue', '&', '')),
    'deep.turbine': (('w', 4., ['STAND CLEAR', 'WHEN IT SINGS'], 'red', 'bars', ''), ('e', 3., ['412 KW', 'FOR 1 HEAD'], 'black', '1', '')),
    'deep.vault': (('e', 1., ['PAID IN FULL'], 'green', '%', '1100 DEEDS'),),
    'deep.lobby1': (('s', 0., ['6 PERSONS', 'OR 1 MACHINE'], 'black', '6', '900 KG'),), 'deep.lobby2': (('s', 0., ['MACHINES', 'FIRST'], 'black', '>', '900 KG'),), 'deep.lobby3': (('s', 0., ['WET FEET', 'LIVE WIRES'], 'red', '\x01', ''),),
    'deep.ringwest': (('e', -9., ['KEEP TO', 'THE RIGHT'], 'blue', '^', ''), ('e', 13., ['REPORT', 'EACH OTHER'], 'red', '!', 'LEVEL 1 OFFICE')), 'deep.spine': (('n', -12., ['DRY FEET', 'LONG LIFE'], 'green', '+', ''), ('n', 9., ['LAST ONE OUT', 'LOCKS'], 'ochre', '1', '')), 'deep.ringeast': (('w', 4., ['STAIRS', 'ARE HEALTHY'], 'green', '^', ''),), 'deep.ringsouth': (('n', -4., ['THE WALLS', 'ARE THICK'], 'black', '3', 'METRES OF GRANITE'),),
    'deep.lowwest': (('w', 5., ['TALK TO NOBODY', 'BELOW'], 'red', '?', ''),), 'deep.lowspine': (('n', -14., ['IT LEARNED', 'YOUR WALK'], 'red', '!', ''), ('s', 6., ['TOOLS GO HOME', 'AT SIX'], 'blue', '6', '')), 'deep.loweast': (('e', -2., ['DEEP WATER', 'AHEAD'], 'blue', '~', ''),)}
def finish(d, Room):
    n = 0
    for name in {*SHEETS, 'deep.archive', 'deep.vault', 'deep.radio', 'deep.office', 'deep.cellarfoot'}:
        if name not in d.by: continue
        r = Room(d, name); first = len(r.H.P)
        if name in ('deep.archive', 'deep.vault', 'deep.kitchen'): labels(r)
        if name == 'deep.kitchen': ladles(r)
        if name in ('deep.kitchen', 'deep.washroom'): basins(r)
        if name == 'deep.sickbay': chart(r, 'e', 2.6)
        for s in SHEETS.get(name, ()): narrow = min(r.hx, r.hz) < 1.6; sheet(r, s[0], s[1], s[2], s[3], s[4] if s[4] != '~' else '!', *((.44, .62) if narrow else (.58, .82)), foot=s[5])
        books(r); n += len(r.H.P) - first; r.done()
    return n
