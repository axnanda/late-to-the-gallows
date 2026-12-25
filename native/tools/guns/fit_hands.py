#!/usr/bin/env python3
"""Closes the player's fingers round every gun he can hold, once, at the desk:  python3 tools/guns/fit_hands.py guns.pack[:more.pack] people.pack [gun,gun]
Reads the places below (where a palm lies on a gun, where the fingers point, where the palm looks) and the cooked models, bends each finger joint by joint until its skin touches, and writes src/player/grips.inc, which hands.cpp reads.
Gun space as in the cook: metres, -z to the muzzle, +y up, +x right; written for a right-handed man."""
import os, sys, json
import numpy as np
from pathlib import Path
from scipy.spatial import cKDTree
H = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(H)); import lf, look
# name of the gun, name of the place: hand (R L), p = middle of what is held, d = fingers, n = palm looks, out = palm bone to p (0 = to be found: the palm lies on the thing), how: grip (all fingers close), trigger (the first lies along the trigger), flat, pinch (tips only)
SPOTS = {}
def spot(gun, name, hand, p, d, n, how='grip', out=0., along=.070, most=1., part=''): SPOTS[(gun, name)] = dict(hand=hand, p=np.array(p, float), d=np.array(d, float), n=np.array(n, float), how=how, out=out, along=along, most=most, part=part)
exec((Path(__file__).with_name('grips.txt')).read_text())
unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
ortho = lambda v, a: unit(v - a * (v @ a))
def turn(axis, a): a_ = unit(np.asarray(axis, float)); K = np.array([[0, -a_[2], a_[1]], [a_[2], 0, -a_[0]], [-a_[1], a_[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def pair(a0, h0, a1, h1):
    c = a0 @ a1; q = turn(h0, np.pi) if c < -.9999 else (lambda x: np.eye(3) + np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]) + (lambda K: K @ K / (1 + c))(np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])))(np.cross(a0, a1)); s = q @ h0; return turn(a1, np.arctan2(np.cross(s, h1) @ a1, s @ h1)) @ q
class Hand:
    """bones and skin of one hand, as src/anim/rig.cpp bends them"""
    def __init__(s, d, side):
        r = lf.read_model(Path(d) / 'model/people/top-wool.lfm'); B = json.loads(r['BONE']); bind = []
        for b in B: bind.append(np.array(b['rest'][:3]) + (bind[b['parent']] if b['parent'] >= 0 else 0))
        s.side = side; A = 11 if side else 7; s.h = A + 2; s.F = F = 42 if side else 27; s.b = np.array(bind); b = s.b; s.Q = None; own = H.parent / 'data/people/palms.npz'
        if own.exists():                                                         # the player's own hands are bound half bent: src/anim/rig.cpp, Frame::ownHands
            z = np.load(own); M = np.diag([1. if side else -1., 1., 1.])
            if abs(b[F:F + 15] - b[s.h] - (z['bind'] - z['origin']) @ M).max() < .0025: s.Q = [M @ q @ M for q in z['turns']]; b = b.copy(); b[F:F + 15] = b[s.h] + z['straight'] @ M; print('the hands are the new ones')
        s.dir = unit(b[F + 6] - b[A + 2]); pm = np.cross(s.dir, unit(b[F + 3] - b[F + 12])); pm = -pm if side else pm; s.palm = ortho(pm, s.dir); s.curl = unit(np.cross(s.dir, s.palm)); s.thumb = unit(np.cross(unit(b[F + 2] - b[F]), s.palm)); s.s = 1. if side else -1.
        m = look.load([d], 'people/hands-wool'); k = np.frombuffer(lf.read_model(Path(d) / 'model/people/hands-wool.lfm')['SKN_'], 'u1').reshape(-1, 8); own = k[np.arange(len(k)), k[:, 4:].argmax(1)]; s.pts = {}
        keep = k[:, 4:].max(1) > 150
        for i in [s.h] + list(range(F, F + 15)):
            v = m['pos'][keep & (own == i)] - s.b[i]; n = m['nrm'][keep & (own == i)]
            if i == s.h: a = v @ s.palm; v = v[(n @ s.palm > .2)]                 # only the palm's side touches
            if len(v) > 60: v = v[np.random.default_rng(1).choice(len(v), 60, replace=False)]
            s.pts[i] = v
    def lay(s, S, out):
        d = unit(S['d']); n = ortho(S['n'], d); return pair(s.dir, s.palm, d, n), S['p'] - d * S['along'] - n * out
    def finger(s, R, o, f, bend):
        """places of the skin of the three links"""
        r = []; q, at, par = R, o, s.b[s.h]
        for j in range(3):
            i = s.F + f * 3 + j; at = at + q @ (s.b[i] - par); par = s.b[i]; v = bend[j]; t = turn(s.curl if f or v < 0 else s.thumb, v)
            if not f and not j: t = turn(s.palm, -s.s * bend[3]) @ turn(s.dir, s.s * bend[4]) @ t
            if s.Q is not None: k = f * 3 + j; t = (s.Q[k - 1].T @ t if j else t) @ s.Q[k]
            q = q @ t; r.append(at + s.pts[i] @ q.T)
        return r
def shell(m, c, r=.16, n=90000):
    P, I = m['pos'], m['idx'].reshape(-1, 3); a = P[I]; near_ = np.linalg.norm(a.mean(1) - c, axis=1) < r; a, N = a[near_], m['nrm'][I[near_]]
    if not len(a): return None
    f = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); ar = np.linalg.norm(f, axis=1); rng = np.random.default_rng(2); k = rng.choice(len(a), n, p=ar / ar.sum()); u = rng.random((n, 2)); u[u.sum(1) > 1] = 1 - u[u.sum(1) > 1]; w = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1); return cKDTree((a[k] * w[..., None]).sum(1)), (N[k] * w[..., None]).sum(1)
def deep(sh, p, gap):
    """how many of these places lie on or under the surface"""
    t, N = sh; d, i = t.query(p, distance_upper_bound=.02); ok = np.isfinite(d)
    if not ok.any(): return 9.
    q = p[ok]; e = ((q - t.data[i[ok]]) * N[i[ok]]).sum(1); e = np.where(d[ok] < .012, e, np.maximum(e, d[ok] * np.sign(e))); return float(np.quantile(e, .06)) - gap
LIMIT = {'grip': (1.25, 1.65, 1.05), 'trigger': (.42, .85, .40), 'flat': (.45, .5, .35), 'pinch': (.8, 1.0, .7), 'soft': (.8, 1.0, .6)}
def thumb(hand, R, o, sh, fingers, S):
    """The thumb has five ways to move and no single way in: closing it link by link left it lying straight along the gun wherever it began too near. So many poses are tried: the pad of the last link has to touch, nothing may go in, the joints like to be a little bent and hate to be bent backwards."""
    if S['how'] == 'flat': return [.05, .10, .10, 0, 0]
    rng = np.random.default_rng(5); lo, hi = np.array([-.55, 0, 0, -.55, -.55]), np.array([.75, .95, .85, .55, .55]); like = np.array([.12, .34, .40, 0, 0]); dear = np.array([.0035, .0022, .0022, .0030, .0020])
    def cost(b):
        q = hand.finger(R, o, 0, b); d, i = sh[0].query(np.concatenate(q), distance_upper_bound=.06); far = ~np.isfinite(d); i = np.where(far, 0, i); v = np.concatenate(q) - sh[0].data[i]; e = np.where(far, .06, (v * sh[1][i]).sum(1)); d = np.where(far, .06, d); e = np.where(d < .012, e, np.maximum(e, d * np.sign(e)))
        n = np.cumsum([len(x) for x in q]); a, m, z = e[:n[0]], e[n[0]:n[1]], e[n[1]:]; inside = sum(max(0., -float(np.quantile(x, .05)) - .0010) * w for x, w in ((a, 1.), (m, 3.), (z, 4.)))
        return inside * 2 + max(0., abs(float(np.quantile(z, .08)))) * 2.4 + max(0., float(np.quantile(m, .08))) * .8 + float((dear * ((b - like) / (hi - lo) * 2) ** 2).sum()) + (.006 * (-b[0]) if b[0] < 0 else 0)
    all_ = [like] + list(lo + (hi - lo) * rng.random((420, 5))); c = [cost(b) for b in all_]; k = np.argsort(c)[:3]; best = (9, None)
    for i in k:                                                                 # the five best are led on in ever smaller steps
        b, e = np.array(all_[i]), c[i]
        for step in (.16, .08, .04, .02):
            for _ in range(28):
                t = np.clip(b + rng.normal(0, step, 5), lo, hi); f = cost(t)
                if f < e: b, e = t, f
        if e < best[0]: best = (e, b)
    return [float(x) for x in best[1]]
def even(t):
    """a finger that found nothing to touch closed as far as it goes and stood out from the others: it goes no further than its neighbours"""
    t = [list(x) for x in t]
    for i in (1, 2, 3, 4):
        near_ = [t[j] for j in (i - 1, i + 1) if 1 <= j <= 4]; t[i] = [min(t[i][j], max(x[j] for x in near_) + (.14, .22, .16)[j]) for j in range(3)]
    return t
def fit(hand, S, sh, was=None):
    out = S['out']
    if was: out = was[0]                                                        # the place is the old one: palm and fingers stay, only the thumb is found anew
    if not out:                                                                 # the palm sinks until it lies on the thing
        for out in np.arange(.085, .008, -.001):
            R, o = hand.lay(S, out)
            if deep(sh, o + hand.pts[hand.h] @ R.T, .0) < .0: break
        out += .001
    R, o = hand.lay(S, out); table = []
    for f in range(5):
        lim = np.array(LIMIT['trigger' if S['how'] == 'trigger' and f == 1 else 'grip' if S['how'] == 'trigger' else S['how']]) * S['most']
        if f and was: table.append(was[1][f])
        elif f:
            best = None
            for start in (-.25, 0., .2, -.55):                                          # begins open, outside the thing
                b = np.array([start, .05, .05]); stop = [False] * 3
                if min(deep(sh, q, 0) for q in hand.finger(R, o, f, b)) < -.003: continue
                for _ in range(80):
                    if all(stop): break
                    for j in range(3):
                        if stop[j]: continue
                        t = b.copy(); t[j] += .035 * (.8, 1.1, .75)[j]
                        if t[j] > lim[j]: stop[j] = True; continue
                        q = hand.finger(R, o, f, t); hit = [deep(sh, x, .0002) < 0 for x in q]
                        if any(hit[j:]):
                            stop[j] = True
                            for k in range(j): stop[k] = stop[k] or hit[j]
                        else: b = t
                    
                best = b if best is None or b.sum() > best.sum() + .3 else best
            table.append([*(best if best is not None else [.1, .15, .1])])
        else:
            table.append(thumb(hand, R, o, sh, table, S)); continue
    return out, even(table) if S['how'] in ('grip', 'trigger') else table
def known(line, p, d, n):
    if not line: return None
    import re; v = [float(x) for x in re.findall(r'-?\d[\d.]*(?:e-?\d+)?', line.split('", ', 1)[1].split('"')[-1])]
    return (v[10], [v[11:16], *[v[16 + 3 * i:19 + 3 * i] for i in range(4)]]) if len(v) == 28 and np.abs(np.array(v[:9]) - np.concatenate([p, d, n])).max() < .002 else None
def main():
    g, p = [look.loose(x) for x in sys.argv[1].split(':')], look.loose(sys.argv[2]); hands = [Hand(p, 0), Hand(p, 1)]; only = sys.argv[3].split(',') if len(sys.argv) > 3 else None; inc = H.parent / 'src/player/grips.inc'; old = {}
    if inc.exists():
        for l in inc.read_text().splitlines():
            if l.startswith('{"'): q = l.split('"'); old[(q[1], q[3])] = l
    lines = []; models = {}
    for (gun, name), S in SPOTS.items():
        if only and gun not in only and (gun, name) in old: lines.append(old[(gun, name)]); continue
        if gun not in models: models[gun] = look.load(g, 'gun/' + gun)
        sh = shell(models[gun], S['p']); h = hands[S['hand'] == 'R']
        if sh is None: print('nothing there:', gun, name); continue
        d = unit(S['d']); n = ortho(S['n'], d); out, t = fit(h, S, sh, known(old.get((gun, name)), S['p'], d, n)); F = lambda a: '{' + ', '.join(f'{x:.4g}f' if '.' in f'{x:.4g}' or 'e' in f'{x:.4g}' else f'{x:.4g}' for x in a) + '}'
        lines.append(f'{{"{gun}", "{name}", "{S["part"]}", {F(S["p"])}, {F(d)}, {F(n)}, {F([S["along"]])[1:-1]}, {F([out])[1:-1]}, {{' + ', '.join(F(x) for x in t) + '}},'); print(gun, name, f'out {out:.3f}', [[round(float(x), 2) for x in q] for q in t], flush=True)
    inc.write_text('// Made by tools/guns/fit_hands.py from tools/guns/grips.txt and the cooked guns: where each hand lies on each gun, and how far each finger closes until it touches. Do not write here.\n' + '\n'.join(lines) + '\n')
if __name__ == '__main__': main()
