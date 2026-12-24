"""What the machines fight with, all made here from boxes with round edges and turned parts, our own work: model/robot/hornet (the small attack drone: body, rot0..3), pod (the light gun under a drone), tube (smoke cans on a dog's back), nest (the rack the hornets hang in).
Shapes for a game, not drawings of anything real. The pictures of the surfaces are those of cook_robots.py (robot/paint_c ...), so this part adds almost nothing to the package. Forward is -z, metres."""
import numpy as np
from cooklib import *
from cook_robots import box_uv, SKIN, TILES, LAYER, SPAN
INPUTS = []
def look(skin, col, rough=.7, metal=0., bump=.6):
    d = {'cast': 'metal', 'mill': 'metal'}.get(skin, skin); m = SKIN[skin][0]
    return material(f'arms.{skin}.{"".join("%02x" % int(255 * min(1, x)) for x in col)}', color=f'robot/{skin}_c', surf=f'robot/{skin}_s', normal=f'robot/{skin}_n', tint=(*np.clip(np.array(col) / m * .85, 0, 1), 1), rough=rough, metal=metal, detail='detail/robot_' + d, detailScale=TILES[LAYER.index(d)] * SPAN, flags=DETAIL, bump=bump)
CARBON = look('carbon', (.035, .036, .038), .62); BLACK = look('plastic', (.03, .031, .033), .8); GREY = look('plastic', (.12, .125, .125), .85); STEEL = look('cast', (.20, .20, .205), .6, 1.); ALU = look('mill', (.42, .42, .43), .5, 1.); OLIVE = look('paint', (.13, .15, .085), .95, 1.); ORANGE = look('plastic', (.62, .16, .02), .8); RUBBER = look('rubber', (.022, .022, .022), .95)
GLASS_ = material('arms.lens', tint=(.004, .004, .006, 1), rough=.05, spec=.9); RED = material('arms.red', tint=(.6, .012, .008, 1), rough=.25, flags=GLOW, glowPower=3.); BLUR = material('robot.blur', tint=(.016, .016, .017, .22), rough=.5, flags=GLASS | TWOSIDED)
def turn(axis, a):
    x, y, z = np.array(axis, float) / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c; m = np.eye(4); m[:3, :3] = [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]; return m
def at(x, y, z, r=None): m = np.eye(4) if r is None else r.copy(); m[:3, 3] = x, y, z; return m
class Shape:
    def __init__(self, model): self.m = model
    def net(self, p, n, i, mat, piece, M):
        p, n = transform(M, p, n); src, uv, inv = box_uv(p, n, i.astype(np.uint32)); self.m.add(p[src], n[src], uv / SPAN, inv, mat, piece)
    def box(self, size, mat, M=None, piece=0, r=None):                                             # edges are round: they catch the light
        h = np.array(size, float) / 2; r = min(h) * .45 if r is None else min(r, min(h) * .999); inner = h - r; P_, N_, I_ = [], [], []; k = 0
        for ax in range(3):
            for s in (-1, 1):
                u, v = (ax + 1) % 3, (ax + 2) % 3; g = lambda q: np.array([-h[q], -h[q] + r * .35, -inner[q], inner[q], h[q] - r * .35, h[q]]); a, b = np.meshgrid(g(u), g(v), indexing='ij'); p = np.zeros((36, 3)); p[:, ax] = s * h[ax]; p[:, u] = a.ravel(); p[:, v] = b.ravel(); c = np.clip(p, -inner, inner); d = p - c; n = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); P_.append(c + n * r); N_.append(n)
                for i in range(5):
                    for j in range(5): q = k + i * 6 + j; f = [q, q + 6, q + 7, q, q + 7, q + 1]; I_ += f if s > 0 else f[::-1]
                k += 36
        self.net(np.concatenate(P_), np.concatenate(N_), np.array(I_), mat, piece, np.eye(4) if M is None else M)
    def lathe(self, prof, mat, M=None, piece=0, n=18):                                             # prof: (radius, height along z); each stretch has its own normals, so edges stay sharp
        P_, N_, I_ = [], [], []; k = 0; a = np.linspace(0, 2 * np.pi, n + 1); c, s = np.cos(a), np.sin(a)
        for (r0, z0), (r1, z1) in zip(prof[:-1], prof[1:]):
            d = np.hypot(r1 - r0, z1 - z0)
            if d < 1e-9: continue
            nr, nz = (z1 - z0) / d, -(r1 - r0) / d
            for r, z in ((r0, z0), (r1, z1)): P_.append(np.stack([c * r, s * r, np.full(n + 1, z)], 1)); N_.append(np.stack([c * nr, s * nr, np.full(n + 1, nz)], 1))
            for i in range(n): I_ += [k + i, k + i + 1, k + n + 2 + i, k + i, k + n + 2 + i, k + n + 1 + i]
            k += 2 * (n + 1)
        self.net(np.concatenate(P_), np.concatenate(N_), np.array(I_), mat, piece, np.eye(4) if M is None else M)
    def rod(self, a, b, r, mat, piece=0, n=10):
        a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); d /= l; x = np.cross([0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0], d); x /= np.linalg.norm(x); M = np.eye(4); M[:3, 0] = x; M[:3, 1] = np.cross(d, x); M[:3, 2] = d; M[:3, 3] = a; self.lathe([(0, 0), (r, 0), (r, l), (0, l)], mat, M, piece, n)
UP = turn((1, 0, 0), -np.pi / 2)                                                                   # z of a turned part shows up
def hornet(out):
    m = Model('robot/hornet'); s = Shape(m); m.piece('body')
    for y in (-.012, .014): s.box((.062, .004, .205), CARBON, at(0, y, 0), r=.0018)
    for x in (-.024, .024):
        for z in (-.085, -.03, .03, .085): s.rod((x, -.012, z), (x, .014, z), .0032, ALU, n=8)
    s.box((.036, .017, .05), GREY, at(0, .001, .012)); s.box((.03, .012, .036), BLACK, at(0, .001, -.045))
    s.box((.038, .030, .092), BLACK, at(0, .033, .022), r=.005); s.box((.0405, .0325, .013), ORANGE, at(0, .033, .002), r=.003); s.box((.0405, .0325, .013), ORANGE, at(0, .033, .046), r=.003)
    s.lathe([(0, -.115), (.008, -.113), (.017, -.100), (.0225, -.078), (.0225, .046), (.019, .052), (0, .052)], STEEL, at(0, -.037, -.012), n=24); s.lathe([(.0231, -.03), (.0237, -.029), (.0237, -.014), (.0231, -.013)], ORANGE, at(0, -.037, -.012), n=24)
    for z in (-.045, .015): s.lathe([(.0232, z), (.025, z + .001), (.025, z + .007), (.0232, z + .008)], BLACK, at(0, -.037, -.005), n=24)
    s.box((.026, .024, .02), BLACK, at(0, .026, -.098, turn((1, 0, 0), .35)), r=.004); s.lathe([(0, -.012), (.0075, -.011), (.0085, 0), (.0085, .01)], GLASS_, at(0, .029, -.108, turn((1, 0, 0), .35)), n=16)
    for x in (-1, 1): s.rod((.02 * x, .012, .098), (.05 * x, .075, .135), .0022, BLACK, n=8); s.rod((.05 * x, .075, .135), (.056 * x, .088, .143), .0042, ORANGE, n=8)
    s.box((.03, .006, .006), RED, at(0, .002, .104), r=.002); s.lathe([(0, -.006), (.006, -.004), (.007, 0)], RED, at(0, -.064, .02, UP), n=12)
    for i, (x, z) in enumerate(((.105, -.095), (-.105, -.095), (.105, .095), (-.105, .095))):
        a = np.arctan2(x * .8, z * .72); s.box((.014, .0065, .115), CARBON, at(x * .58, .001, z * .62, turn((0, 1, 0), a)), r=.0025); s.rod((x * .3, .006, z * .4), (x * .92, .006, z * .92), .0021, BLACK, n=6)
        s.lathe([(0, -.004), (.0135, -.004), (.0135, .004), (.0115, .005), (.0115, .007), (.0142, .008), (.0142, .017), (.011, .020), (.0035, .0205), (.0035, .026), (0, .027)], ALU, at(x, 0, z, UP), n=20)
        p = m.piece(f'rot{i}', trs((x, .024, z)), 0); s.lathe([(0, -.002), (.0075, -.002), (.0075, .004), (0, .005)], GREY, UP, p, 14); w = 1 if i in (0, 3) else -1
        for b in range(3):
            q = turn((0, 1, 0), b * 2 * np.pi / 3)
            for r0, r1, c, tw in ((.006, .026, .012, .5), (.024, .046, .0135, .32), (.044, .063, .010, .2)): s.box((r1 - r0, .0016, c), GREY, q @ at((r0 + r1) / 2, .001, 0, turn((1, 0, 0), tw * w)), p, r=.0007)
        s.lathe([(.064, .0012), (.012, .0014)], BLUR, UP, p, 28)
    m.point('eye', trs((0, .029, -.12)), 0); m.point('lamp', trs((0, -.064, .02)), 0); m.occlusion(reach=.06, rays=40); return m.write(out)
def pod(out):
    m = Model('robot/pod'); s = Shape(m); m.piece('body')
    s.box((.034, .046, .175), GREY, at(0, 0, 0), r=.006); s.box((.026, .014, .14), BLACK, at(0, .028, -.01), r=.003); s.lathe([(0, .0), (.0125, 0), (.0125, .085), (.0075, .09), (.0075, .15), (.0115, .152), (.0115, .185), (.0055, .185), (.0055, .175), (0, .175)], STEEL, at(0, .004, -.085, turn((1, 0, 0), np.pi)), n=18)
    for k in range(5): s.lathe([(.0128, k * .015 + .006), (.0148, k * .015 + .007), (.0148, k * .015 + .012), (.0128, k * .015 + .013)], BLACK, at(0, .004, -.085, turn((1, 0, 0), np.pi)), n=18)
    side = turn((0, 1, 0), np.pi / 2); s.lathe([(0, -.017), (.034, -.017), (.037, -.014), (.037, .014), (.034, .017), (0, .017)], BLACK, at(0, -.052, .012, side), n=28); s.lathe([(.012, .0165), (.014, .019), (0, .019)], ORANGE, at(0, -.052, .012, side), n=16); s.box((.026, .03, .05), BLACK, at(0, -.026, .012), r=.003)
    for x in (-1, 1): s.box((.006, .062, .03), ALU, at(.021 * x, .032, .01), r=.002); s.lathe([(0, 0), (.009, 0), (.009, .004), (0, .004)], STEEL, at(.024 * x, .004, .01, turn((0, 1, 0), x * np.pi / 2)), n=12)
    s.box((.056, .006, .05), ALU, at(0, .064, .01), r=.002); s.box((.02, .022, .04), BLACK, at(.027, -.002, -.05), r=.004); s.lathe([(0, 0), (.0085, 0), (.0085, .006), (0, .004)], GLASS_, at(.027, -.002, -.07, turn((1, 0, 0), np.pi)), n=16); s.lathe([(0, 0), (.004, 0), (.004, .003), (0, .004)], RED, at(.027, .012, -.058, UP), n=10)
    m.point('muzzle', trs((0, .004, -.27)), 0); m.occlusion(reach=.06, rays=40); return m.write(out)
def tube(out):
    m = Model('robot/tube'); s = Shape(m); m.piece('body'); tilt = turn((1, 0, 0), .42)
    for x in (-.034, .034):
        M = at(x, .045, .02, tilt @ turn((1, 0, 0), np.pi)); s.lathe([(0, -.13), (.026, -.13), (.029, -.125), (.029, .15), (.032, .152), (.032, .172), (.026, .172), (.025, .06), (0, .06)], OLIVE, M, n=26); s.lathe([(0, .10), (.0245, .10)], ORANGE, M, n=20)
        for z in (-.09, .07): s.lathe([(.0292, z), (.0325, z + .001), (.0325, z + .013), (.0292, z + .014)], BLACK, M, n=26)
    s.box((.15, .012, .15), ALU, at(0, -.028, .02), r=.004); s.box((.012, .06, .05), STEEL, at(-.055, .0, .055), r=.003); s.box((.012, .06, .05), STEEL, at(.055, 0, .055), r=.003); s.box((.05, .035, .06), GREY, at(0, -.005, .10), r=.006); s.box((.03, .006, .006), RED, at(0, .015, .125), r=.002); s.rod((.02, -.01, .125), (.05, -.05, .17), .004, RUBBER)
    m.point('muzzle', trs((0, .11, -.15)), 0); m.occlusion(reach=.1, rays=40); return m.write(out)
def nest(out):
    m = Model('robot/nest'); s = Shape(m); m.piece('body'); wide = .46 * 4 + .06
    for x in (-wide / 2, wide / 2):
        s.box((.045, 1.62, .045), OLIVE, at(x, .81, .36), r=.006); s.box((.045, 1.1, .045), OLIVE, at(x, .55, -.36), r=.006); s.box((.04, .04, .92), OLIVE, at(x, 1.30, 0, turn((1, 0, 0), .62)), r=.006); s.box((.11, .02, .95), STEEL, at(x, .012, 0), r=.005); s.box((.04, .04, .72), OLIVE, at(x, .30, 0), r=.006)
    for y, z in ((1.16, .16), (.74, -.16)):
        s.box((wide, .03, .03), OLIVE, at(0, y - .115, z + .17), r=.005); s.box((wide, .03, .03), OLIVE, at(0, y - .115, z - .17), r=.005)
        for k in range(4):
            x = (k - 1.5) * .46; s.box((.40, .012, .33), GREY, at(x, y - .095, z), r=.004); s.box((.012, .035, .33), BLACK, at(x - .20, y - .075, z), r=.004); s.box((.012, .035, .33), BLACK, at(x + .20, y - .075, z), r=.004); s.box((.05, .014, .05), RUBBER, at(x, y - .082, z), r=.004); s.box((.09, .003, .05), ORANGE, at(x + .13, y - .0885, z - .13), r=.001); s.lathe([(0, 0), (.006, 0), (.006, .004), (0, .006)], material('arms.green', tint=(.02, .5, .08, 1), rough=.3, flags=GLOW, glowPower=2.), at(x - .16, y - .0885, z - .15, UP), n=10)
    s.box((wide - .12, .30, .46), OLIVE, at(0, .20, .04), r=.02); s.box((wide - .3, .012, .012), BLACK, at(0, .27, -.192), r=.003); s.box((.18, .12, .01), GREY, at(.55, .2, -.193), r=.003); s.box((.05, .05, .02), BLACK, at(-.6, .2, -.195), r=.004)
    for k in range(9): s.box((.02, .1, .006), BLACK, at(-.3 + k * .045, .18, -.191), r=.002)
    s.box((wide + .16, .02, .95), OLIVE, at(0, 1.61, .10, turn((1, 0, 0), .16)), r=.006); s.rod((-.5, .1, .27), (-.75, .02, .55), .012, RUBBER); s.rod((-.75, .02, .55), (-1.6, .012, .8), .012, RUBBER)
    m.occlusion(reach=.3, rays=48); return m.write(out)
def jobs(A): return ['hornet', 'pod', 'tube', 'nest']
def one(job, out, assets, data): return {'hornet': hornet, 'pod': pod, 'tube': tube, 'nest': nest}[job](out)
