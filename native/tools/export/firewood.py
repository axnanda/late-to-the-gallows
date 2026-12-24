"""Firewood that was split and thrown on a pile: the stacks of woodpile, ell and woodshed in data/farm/places.json.gz were boxes cut by a diagonal. Every billet becomes a slice of a round log (kinds split60, split90, split180 = the angle
of the slice, or a whole small log), falls into the outline of its old stack (pymunk, only needed here) and lies where it came to rest. Number of parts and their order stay, bonds are the places where two really touch.
    python3 tools/export/firewood.py [data/farm/places.json.gz]          run ONCE; a file that has it already is left alone"""
import sys, json, gzip, math, collections, numpy as np
import pymunk
from scipy.optimize import linear_sum_assignment
F = sys.argv[1] if len(sys.argv) > 1 else 'data/farm/places.json.gz'
KIND = [(90, .46), (60, .24), (180, .17), (0, .13)]
def outline(a, r, n=7):
    """slice of a log, heart at 0, in its own frame: middle of its box at 0, the heart below, bark above"""
    if a == 0: return [(r * math.cos(t), r * math.sin(t)) for t in np.arange(12) / 12 * 2 * math.pi], (2 * r, 2 * r)
    t = np.linspace(-a / 2, a / 2, n) / 180 * math.pi; q = [(r * math.sin(k), r * math.cos(k)) for k in t] + ([(0, 0)] if a < 180 else []); return [(x, y - r / 2) for x, y in q], (2 * r * math.sin(math.radians(a / 2)), r)
def settle(n, wide, tall, seed):
    """n billets in a bin of this width -> [(angle, radius, x, y, turn)], their contacts; the size is found so that the pile is as high as the old one"""
    k = math.sqrt(wide * tall / n) * .93
    for tries in range(6):
        rng = np.random.default_rng(seed); s = pymunk.Space(); s.gravity = (0, -9.8); s.iterations = 30; b = s.static_body; walls = [pymunk.Segment(b, (-9, -.05), (9, -.05), .05), pymunk.Segment(b, (-wide / 2 - .05, -1), (-wide / 2 - .05, 9), .05), pymunk.Segment(b, (wide / 2 + .05, -1), (wide / 2 + .05, 9), .05)]
        for w in walls: w.friction = .3; s.add(w)
        L = []; x = 0
        for i in range(n):
            a = int(rng.choice([v[0] for v in KIND], p=[v[1] for v in KIND])); r = k * {0: .52, 60: 1.36, 90: 1.13, 180: .80}[a] * rng.uniform(.86, 1.12); q, box = outline(a, r); m = pymunk.Poly(None, q, radius=.001); c = m.center_of_gravity; body = pymunk.Body(1, pymunk.moment_for_poly(1, q, (-c[0], -c[1])))
            p = pymunk.Poly(body, [(u - c[0], v - c[1]) for u, v in q], radius=.001); p.friction = .22; x = (x + .37 * wide) % (wide - .3); top = max([o[0].position.y for o in L] + [0]); body.position = (x - wide / 2 + .15, top + .28); body.angle = rng.choice([0, math.pi, math.pi / 2, -math.pi / 2]) + rng.normal() * .3; s.add(body, p); L.append((body, a, r, c, p))
            for _ in range(24): s.step(1 / 120)
        for f in range(500):                                           # shaken a little, as a hand that sets each one right
            if f < 260 and f % 20 == 0:
                for o in L: o[0].apply_impulse_at_local_point((rng.normal() * .10, rng.normal() * .10), (0, 0)); o[0].angular_velocity += rng.normal() * .6
            s.step(1 / 120)
        tops = [max(o[0].local_to_world(v).y for v in o[4].get_vertices()) for o in L]; h = np.percentile(tops, 96)
        if abs(h - tall) < .025 or tries == 5: break
        k *= (tall / h) ** .55
    out = []
    for body, a, r, c, p in L: w = body.local_to_world((-c[0], -c[1])); out.append((a, r, w.x, w.y, body.angle))
    touch = []
    for i in range(n):
        for j in range(i):
            if (L[i][0].position - L[j][0].position).length > L[i][2] + L[j][2] + .02: continue
            try: q = [v.point_a for v in L[i][4].shapes_collide(L[j][4]).points if v.distance < .004]
            except AssertionError: q = []                               # its way to say that they do not meet
            if not q:
                v = L[i][4].point_query(L[j][0].position); e = L[j][4].point_query(v.point); q = [v.point] if abs(e.distance) < .008 else []
            if q: touch.append((j, i, sum(v.x for v in q) / len(q), sum(v.y for v in q) / len(q), .012 if len(q) < 2 else max(.02, (q[0] - q[1]).length) * .36))
    return out, touch, h, k
def quat(z, yaw, pitch):
    def mul(a, b): x, y, w, v = a; p, q, r, s = b; return [v * p + x * s + y * r - w * q, v * q - x * r + y * s + w * p, v * r + x * q - y * p + w * s, v * s - x * p - y * q - w * r]
    return mul(mul([0, math.sin(yaw / 2), 0, math.cos(yaw / 2)], [math.sin(pitch / 2), 0, 0, math.cos(pitch / 2)]), [0, 0, math.sin(z / 2), math.cos(z / 2)])
def sofa(doc):
    """the sofa in the parlor stood with its back to the room and its seat against the wall: turned round where it stands"""
    B = doc['bps']['house']; P = B['parts']; S = [i for i, p in enumerate(P) if p[0] == 'box' and p[1] == 'cloth' and 3.5 < p[3] < 4.1 and -.3 < p[5] < 1.4]; back = [i for i in S if P[i][8] == .2 and P[i][6] > 1]
    if len(S) != 6 or len(back) != 1 or P[back[0]][3] > 3.95: return 0
    for i in S: p = P[i]; x, y, z, w = p[9:13]; p[3] = round(7.9 - p[3], 4); p[5] = round(1.1 - p[5], 4); p[9:13] = [round(v, 5) for v in (z, w, -x, -y)]
    for b in B['bonds']:
        if b[0] in S or b[1] in S: b[3] = round(7.9 - b[3], 3); b[5] = round(1.1 - b[5], 3)
    return 1
def others(doc):
    """the wood of the camp and of the sugar house keeps its places: only the square sticks between the round ones become split ones, each turned its own way"""
    n = 0
    for name in ('camp_cabin', 'sugarhouse'):
        for i, p in enumerate(doc['bps'][name]['parts']):
            if p[0] != 'beam' or p[1] != 'pine' or not .3 < p[8] < .5 or not .05 < min(p[6:8]) < .16: continue
            rng = np.random.default_rng(i); h = math.pi / 4 * int(rng.integers(4)); a = (90, 90, 180)[int(rng.integers(3))]; R = max(p[6:8]) * (.92 if a == 90 else .62); x, y, z, w = p[9:13]; sn, cs = math.sin(h), math.cos(h); p[0] = f'split{a}'; p[6:9] = [round(R * (1.41 if a == 90 else 2), 4), round(R, 4), p[8]]; p[9:13] = [round(v, 4) for v in (x * cs + y * sn, y * cs - x * sn, z * cs + w * sn, w * cs - z * sn)]; n += 1
    m = doc['bps']['camp_cabin']['parts'][1036]
    if m[:2] == ['plank', 'wood'] and m[6:9] == [1, .02, .6]: m[0], m[1] = 'sheet', 'wool'; n += 1      # the mat before the bunks was a painted board
    return n
def main():
    doc = json.load(gzip.open(F))
    if any(p[0].startswith('split') for p in doc['bps']['woodpile']['parts']): print('has it already'); n = others(doc) + sofa(doc); print(n, 'more split or mended'); n and open(F, 'wb').write(gzip.compress(json.dumps(doc, separators=(',', ':')).encode(), 9, mtime=0)); return
    others(doc); sofa(doc)
    draw = []
    for name in ('woodpile', 'ell', 'woodshed'):
        bp = doc['bps'][name]; P = bp['parts']; ids = [i for i, p in enumerate(P) if p[0] in ('wedge', 'log') and p[1] in ('wood', 'pine', 'greenwood') and {'split', 'lie'} & set(bp['looks'][p[2]][1]) and .3 < max(p[6:9]) < .6]; ids.sort(key=lambda i: P[i][5]); stacks = [[ids[0]]]
        for i in ids[1:]:
            if P[i][5] - P[stacks[-1][-1]][5] > .2: stacks.append([])
            stacks[-1].append(i)
        for S in stacks:
            if len(S) < 30: continue
            A = np.array([P[i][3:9] for i in S]); lo, hi = A[:, 0].min() - .1, A[:, 0].max() + .1; y0 = A[:, 1].min() - .066 - (.016 if name == 'woodpile' else 0); y1 = A[:, 1].max() + .07; z0 = float(np.median(A[:, 2])); mx = (lo + hi) / 2; rng = np.random.default_rng(len(S)); new, touch, h, k = settle(len(S), hi - lo, y1 - y0, len(S))
            cost = ((A[:, None, 0] - np.array([[n[2] + mx for n in new]])) ** 2 + (A[:, None, 1] - np.array([[n[3] + y0 for n in new]])) ** 2); old, neu = linear_sum_assignment(cost); at = {int(n): S[int(o)] for o, n in zip(old, neu)}; own = set(S)
            for n, i in at.items():
                a, r, x, y, t = new[n]; _, (w, d) = outline(a, r); length = float(np.clip(rng.normal(.405, .022), .35, .46)); m = P[i][1] if a else 'greenwood'
                P[i][:] = [f'split{a}' if a else 'log', m, P[i][2], round(x + mx, 4), round(y + y0, 4), round(z0 + rng.normal() * .016, 4), round(w, 4), round(d, 4), round(length, 4), *[round(v, 4) for v in quat(t, rng.normal() * .025, rng.normal() * .012)], *P[i][13:]]
            typ = 'auto' if name == 'woodpile' else 'rest'; bp['bonds'] = [b for b in bp['bonds'] if not (b[0] in own and b[1] in own)] + [[*sorted((at[a], at[b])), typ, round(x + mx, 3), round(y + y0, 3), round(z0, 3), round(ar, 4), 9000 if typ == 'auto' else 90] for a, b, x, y, ar in touch]; bp['bonds'].sort(key=lambda b: (b[0], b[1])); print(name, len(S), 'billets,', len(touch), 'touch, height', round(h, 2), 'of', round(y1 - y0, 2), 'size', round(k, 3)); draw.append((name, new, hi - lo, y1 - y0))
    with open(F, 'wb') as f: f.write(gzip.compress(json.dumps(doc, separators=(',', ':')).encode(), 9, mtime=0))
    return draw
if __name__ == '__main__': main()
