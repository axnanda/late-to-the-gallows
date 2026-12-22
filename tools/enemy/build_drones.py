# Builds WARDEN's machines and the player's recon quad. Usage: python build_drones.py <textures> <out.glb> [names...] [-noao]
# Moving parts are separate objects with their origin at the joint.
import sys, math, numpy as np
import build_site as S
from build_site import *
from mesh import *
import mesh, bl
S.OBJ.clear(); obj = S.obj; decal, louvre, F, B_, L_ = S.decal, S.louvre, S.F, S.B_, S.L_
INK = np.array([.105, .11, .115]); GREY = np.array([.42, .44, .45]); PALE = np.array([.60, .63, .65]); OD = np.array([.26, .27, .20]); UP = rotX(-math.pi / 2); DN = rotX(math.pi / 2); R_ = rotY(-math.pi / 2)

# Moulded polymer: pale, fine grain, scuffs and hairline scratches (no rust: these are plastic and composite).
def polymer(tx):
    from scipy.ndimage import gaussian_filter as gf; from PIL import Image, ImageDraw; n = 512; g = np.random.default_rng(4); W = lambda s: (lambda q: q / q.std())(gf(g.normal(size=(n, n)), s, mode='wrap')); I = Image.new('L', (n * 2, n * 2), 0); d = ImageDraw.Draw(I)
    for _ in range(46): x, y, a, l = g.random() * n * 2, g.random() * n * 2, g.normal(0, .5) + (g.random() < .3) * 1.5, 20 + g.random() ** 3 * 260; d.line([(x, y), (x + math.cos(a) * l, y + math.sin(a) * l)], fill=int(60 + g.random() * 150), width=int(1 + g.random() * 2))
    scr = np.asarray(I.resize((n, n), Image.LANCZOS)) / 255.; big = W(40) * .5 + W(12) * .5; sp = np.clip(W(1.2) - 2.6, 0, 1); dirt = np.clip(big * .5 + W(3) * .15, 0, 1.4)
    c = .86 - .10 * dirt + .10 * scr * .6 - .12 * sp + .012 * W(.7); C = np.stack([c, c - .012 * dirt, c - .03 * dirt], -1); Image.fromarray((np.clip(C, 0, 1) * 255).astype('u1')).save(tx + '/poly_d.png')
    r = np.clip(.52 + .13 * dirt - .16 * scr + .03 * W(1), .2, .95); Image.fromarray((np.stack([np.ones((n, n)), r, np.zeros((n, n))], -1) * 255).astype('u1')).save(tx + '/poly_a.png'); h = W(.8) * .25 - scr * 1.5 - sp; gy, gx = np.gradient(h); N = nrm(np.stack([-gx * .10, gy * .10, np.ones((n, n))], -1)); Image.fromarray(((N * .5 + .5) * 255).astype('u1')).save(tx + '/poly_n.png')
bl.TEX['poly'] = 'poly'; mesh.SC['poly'] = 1.

# Smooth body through superellipse sections (z, centre y, half width, half height, power), front first.
def loft(m, mat, sec, n=28, tint=1., cap=True, sc=None, x0=0, axis=None):
    from scipy.interpolate import PchipInterpolator as PI
    sec = np.array(sec, float); w = np.concatenate([np.linspace(i, i + 1, 4)[:-1] for i in range(len(sec) - 1)] + [[len(sec) - 1.]]); arc = lambda t: PI(np.arange(len(sec)), sec)(t); sec = arc(w) if len(sec) > 6 else sec
    k = 1 / (sc or mesh.SC.get(mat, 1)); a = np.linspace(0, 2 * np.pi, n + 1); P, U_ = [], []
    for z, cy, hw, hh, p in sec:
        c, s = np.cos(a), np.sin(a); P.append(np.stack([x0 + np.sign(c) * np.abs(c) ** (2 / p) * hw, cy + np.sign(s) * np.abs(s) ** (2 / p) * hh, np.full(n + 1, z)], -1)); U_.append(np.stack([a / (2 * np.pi) * max(1, round(4 * (hw + hh) * k)), np.full(n + 1, z * k)], -1))
    P = np.array(P); du = np.zeros_like(P); du[:, 1:-1] = P[:, 2:] - P[:, :-2]; du[:, 0] = du[:, -1] = P[:, 1] - P[:, -2]; dv = np.gradient(P, axis=0); N = nrm(np.cross(du, dv)); C = np.array([[0, s[1], s[0]] for s in sec]); out = np.einsum('ijk,ijk->ij', N, P - np.stack([np.full(len(sec), x0), C[:, 1], C[:, 2]], -1)[:, None]); N[out < 0] *= -1
    q = lambda i, j: i * (n + 1) + j; f = [(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)) for i in range(len(sec) - 1) for j in range(n)]; T = np.ones(3) * tint
    if axis is not None: P = P @ axis.T; N = N @ axis.T
    m.raw(mat, P.reshape(-1, 3), N.reshape(-1, 3), np.concatenate(U_), T, f)
    if cap:
        for i, sg in ((0, -1), (len(sec) - 1, 1)):
            if sec[i][2] < .002: continue
            c = P[i].mean(0); d = np.array([0, 0, sg]) @ (np.eye(3) if axis is None else axis.T); m.raw(mat, np.vstack([c, P[i]]), np.tile(d, (n + 2, 1)), np.vstack([[.5, .5], .5 + (P[i] - c)[:, :2] * k]), T * .9, [(0, 1 + j, 2 + j) for j in range(n)])
# Wing between two airfoil sections: (x, y, z of leading edge, chord, thickness, twist)
def wing(m, mat, secs, tint=1., n=11, sc=None):
    t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; y = lambda c: 5 * c * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1015 * t ** 4); k = 1 / (sc or mesh.SC.get(mat, 1)); P = []; UV = []
    for x, yy, z, ch, th, tw in secs:
        up = np.stack([t, y(th) + .035 * 4 * t * (1 - t)], -1)[::-1]; lo = np.stack([t, -y(th) * .75 + .035 * 4 * t * (1 - t)], -1)[1:]; q = np.vstack([up, lo]) * ch; P.append(np.stack([np.full(len(q), x), yy + q[:, 1] - q[:, 0] * tw, z + q[:, 0]], -1)); UV.append(np.stack([q[:, 0] * k, np.full(len(q), x * k)], -1))
    P = np.array(P); w = P.shape[1]; du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); N = nrm(np.cross(du, dv)); mid = P.mean(1, keepdims=True); s = np.sign(np.einsum('ijk,ijk->ij', N, P - mid)); s[:, w // 2] = 1; f1 = np.where(N[:, :w // 2, 1].mean() < 0, -1, 1); N *= f1
    m.raw(mat, P.reshape(-1, 3), N.reshape(-1, 3), np.concatenate(UV), np.ones(3) * tint, [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(len(P) - 1) for j in range(w - 1)])
    for i in (0, len(P) - 1): c = P[i].mean(0); d = np.array([-1. if P[i][0][0] < P[0 if i else -1][0][0] else 1., 0, 0]); m.raw(mat, np.vstack([c, P[i]]), np.tile(d, (w + 1, 1)), np.zeros((w + 1, 2)), np.ones(3) * tint, [(0, 1 + j, 2 + j) for j in range(w - 1)])
def screw(m, c, r=.004, R=None, t=.45): m.lathe('steel', c, [(r, 0), (r, r * .6), (r * .8, r * .9), (r * .45, r * .9), (r * .45, r * .3), (0, r * .3)], 8, t, R)
def lens(m, c, r, Rm=F, ring=1.35, body='paint', tint=.35):                    # Rm turns +z into the way it looks
    R1 = Rm @ rotX(math.pi / 2); m.lathe(body, c, [(r * ring, -r * .9), (r * ring, r * .25), (r * ring * .93, r * .35), (r * 1.05, r * .35), (r, r * .1), (r * .95, -r * .2)], 24, INK * tint * 3, R1); a = [(r * .97 * math.sin(q), r * (-.35 + .42 * math.cos(q))) for q in np.linspace(math.pi / 2, 0, 6)]; m.lathe('lens', c, a, 24, 1, R1)
def motor(m, c, r=.014, h=.016, t=INK):                                        # outrunner: base, windings, slotted bell
    m.lathe('paint', c, [(r * .95, -h * .5), (r * .95, 0), (0, 0)], 20, t); m.lathe('steel', c, [(r * .8, 0), (r * .8, h * .3)], 20, np.array([.5, .26, .12])); m.lathe('steel', c, [(r * .95, h * .3), (r, h * .34), (r, h), (r * .85, h * 1.18), (r * .3, h * 1.22), (0, h * 1.22)], 24, t * 2.2)
    for i in range(9): a = i * 2 * math.pi / 9; m.box('shadow', np.array(c) + [math.cos(a) * r * .62, h * 1.2, math.sin(a) * r * .62], (r * .36, h * .1, r * .16), rotY(-a), 0)
def rotor(R0, blades, chord, tint=1., pitch=.42):                              # propeller around +y
    m = Mesh(); m.lathe('paint', (0, 0, 0), [(R0 * .07, -.004), (R0 * .07, .006), (R0 * .045, .009), (0, .009)], 16, INK); m.lathe('steel', (0, .009, 0), [(R0 * .03, 0), (R0 * .03, .006), (R0 * .015, .008), (0, .008)], 6, .5)
    for b in range(blades):
        A_ = rotY(b * 2 * math.pi / blades); r = np.linspace(.06, 1, 11); c = chord * np.interp(r, [.06, .2, .4, .8, .94, 1], [.45, .8, 1, .7, .45, .12]); p = pitch * (1.35 - r); x = np.linspace(-.5, .5, 5); P = []
        for i, q in enumerate(r):
            for u in x: P.append((q * R0, .002 + (u * c[i]) * math.sin(p[i]) + .06 * c[i] * (1 - 4 * u * u), u * c[i] * math.cos(p[i]) - .12 * chord * (q - .5) ** 2))
        P = np.array(P); f = [(i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j) for i in range(10) for j in range(4)]; N = np.tile([0, 1, 0.], (55, 1)); uv = np.stack([P[:, 0], P[:, 2]], -1); c1 = np.where(P[:, :1] > R0 * .9, 1., 1.) * tint
        m.raw('carbon', P @ A_.T, N, uv, c1 * np.ones(3), f); m.raw('carbon', P @ A_.T - [0, .0012, 0], -N, uv, c1 * np.ones(3), f)
    return m
ln = lambda m, c, s, Rm=None: m.box('shadow', c, s, Rm, 0)                      # panel gap

# ---------------------------------------------------------------- hunter quad: 0.56 m, carbon plates, cooled thermal eye
ARM = [(sx * .185, sz * .17) for sx in (-1, 1) for sz in (-1, 1)]
@obj
def hunter_body():
    m = Mesh()
    for y, w, l, t in ((-.022, .078, .25, .003), (.026, .074, .23, .0025)): m.box('carbon', (0, y, 0), (w, t, l), None, .0008)
    loft(m, 'paint', [(-.165, .004, .004, .004, 2), (-.155, .004, .024, .014, 2.6), (-.13, .003, .036, .022, 3.2), (-.08, .002, .041, .0255, 4), (.07, .002, .041, .0255, 4), (.115, .003, .036, .021, 3.5), (.13, .003, .028, .015, 3)], 32, INK, sc=.5)
    for z in (-.06, .02, .085): ln(m, (0, .0275, z), (.066, .0012, .0012)); [ln(m, (s * .0412, .002, z), (.001, .034, .0012)) for s in (-1, 1)]
    m.box('paint', (0, .047, .012), (.052, .036, .128), None, .005, INK * 1.25, sc=.4); [m.box('rubber', (0, .047, z), (.055, .038, .014), None, .003) for z in (-.022, .046)]; m.box('led_g', (.014, .0655, -.044), (.012, .001, .003), None, 0); m.tube('rubber', [(.012, .05, .075), (.014, .055, .095), (.01, .03, .11), (.006, .015, .115)], .0032, 7); m.tube('rubber', [(-.012, .05, .075), (-.014, .053, .093), (-.01, .03, .108), (-.006, .015, .115)], .0032, 7, np.array([6, .7, .5]))
    for x, z in ARM:                                                       # tapering arms, motor, foot, braided wire, status light
        L_v = np.array([x, 0, z]); d = nrm(L_v); a = d * .05 + [0, .002, 0]; b = L_v - d * .004; yaw = math.atan2(d[0], d[2]); m.box('carbon', (a + b) / 2, (.019, .0065, np.linalg.norm(b - a)), rotY(yaw), .0014); m.tube('rubber', [a + [0, .005, 0], (a + b) / 2 + [0, .0062, 0], b + [0, .006, 0] - d * .012], .0022, 6)
        for q in (.3, .7): p = a + (b - a) * q; m.box('rubber', p + [0, .001, 0], (.022, .0125, .006), rotY(yaw), .001)
        motor(m, (x, .012, z), .0145, .0145); m.lathe('paint', (x, .003, z), [(.0165, -.007), (.0175, -.002), (.0175, .004), (.015, .006), (0, .006)], 18, INK * 1.4, sc=.4); m.tube('rubber', [(x, -.002, z), (x + d[0] * .01, -.034, z + d[2] * .01)], [.0055, .0038], 8); m.lathe('rubber', (x + d[0] * .01, -.036, z + d[2] * .01), [(0, -.004), (.0055, -.002), (.0055, .004), (0, .005)], 10)
        p = a + (b - a) * .86 - [0, .0045, 0]; m.box('led_r' if z < 0 else 'led_w', p, (.008, .003, .008), rotY(yaw), 0)
        # half ring guard on the outside: thin carbon tube on two stays
        g = np.linspace(-1.25, 1.25, 17) + math.atan2(d[2], d[0]); rr = .098; G = np.stack([x + np.cos(g) * rr, np.full(17, .012), z + np.sin(g) * rr], -1); m.tube('carbon', G, .0024, 6); [m.tube('carbon', [(x + d[0] * .008, .001, z + d[2] * .008), G[i] - [0, .001, 0]], .0018, 5) for i in (4, 12)]
    [screw(m, (x, .0275, z), .0022) for x in (-.03, .03) for z in (-.1, -.04, .06, .1)]
    m.tube('paint', [(.022, .02, .115), (.03, .075, .14)], [.0032, .0022], 7, INK); m.tube('paint', [(-.022, .02, .115), (-.03, .075, .14)], [.0032, .0022], 7, INK); m.lathe('paint', (0, .066, -.075), [(.017, -.038), (.017, 0), (.012, .005), (0, .006)], 20, PALE * .6, sc=.4)       # antennas, GPS puck
    m.box('paint', (0, -.034, .045), (.042, .022, .075), None, .004, INK * 1.1, sc=.4); [m.tube('steel', [(x, -.034, .006), (x, -.034, -.012)], .0065, 10, .3) for x in (-.011, .011)]; ln(m, (0, -.034, -.0135), (.03, .008, .001))                       # marker launcher
    decal(m, 'nostep', (0, .0292, .0), .001, UP); decal(m, 'warden', (.0418, .004, .03), .062, rotY(math.pi / 2)); decal(m, 'warden', (-.0418, .004, .03), .062, R_); decal(m, 'fid', (0, .0657, .02), .022, UP)
    return m
@obj
def hunter_gimbal():                                                       # origin at the ball, looks along -z
    m = Mesh(); m.lathe('paint', (0, .024, 0), [(.0, -.006), (.022, -.006), (.022, .004), (.013, .010), (0, .010)], 20, INK * 1.2, sc=.4)
    for s in (-1, 1): m.box('paint', (s * .031, .006, .0), (.006, .042, .02), None, .0025, INK * 1.3, sc=.4)
    m.box('paint', (0, .024, 0), (.066, .007, .022), None, .003, INK * 1.3, sc=.4); loft(m, 'paint', [(-.024, 0, .016, .013, 3), (-.018, 0, .025, .021, 2.6), (0, 0, .0275, .0245, 2.4), (.018, 0, .023, .02, 2.4), (.026, 0, .010, .010, 2)], 28, INK * .8, sc=.4); lens(m, (-.0095, .002, -.0235), .0092); lens(m, (.0125, .005, -.0225), .0052); m.box('led_r', (.0125, -.008, -.0235), (.0036, .0036, .002), None, 0); return m
@obj
def hunter_rotor(): return rotor(.079, 3, .019)

# ---------------------------------------------------------------- the player's folding recon quad, 0.42 m
RA = [(-.145, -.115), (.145, -.115), (-.155, .12), (.155, .12)]
@obj
def recon_body():
    m = Mesh(); c = GREY * .8
    loft(m, 'paint', [(-.118, .002, .012, .010, 2.4), (-.112, .002, .026, .02, 2.8), (-.095, .002, .037, .028, 3.4), (-.05, .003, .0435, .032, 4.5), (.06, .003, .0435, .032, 4.5), (.105, .002, .038, .026, 4), (.114, .002, .03, .02, 3)], 36, c, sc=.5)
    m.box('paint', (0, .0345, .036), (.066, .012, .118), None, .005, c * .72, sc=.4); ln(m, (0, .034, -.028), (.07, .004, .0014)); [m.box('led_g', (-.015 + i * .01, .0408, .068), (.004, .0008, .0025), None, 0) for i in range(4)]; louvre(m, (.0436, .003, .035), .05, .022, rotY(math.pi / 2), 6, c * .6) if False else None
    for s in (-1, 1): [ln(m, (s * .0437, .006 + i * .005, .03), (.001, .0018, .05)) for i in range(4)]; ln(m, (s * .0432, .0, -.045), (.0012, .05, .0012))
    for s in (-1, 1): lens(m, (s * .024, .013, -.106), .0052); lens(m, (s * .0235, -.0285, .045), .0045, rotX(math.pi / 2))
    for i, (x, z) in enumerate(RA):
        sx = np.sign(x); fr = z < 0; h = np.array([sx * .043, .012 if fr else -.012, -.075 if fr else .07]); t = np.array([x, .010 if fr else -.002, z]); d = nrm(t - h); L_ = np.linalg.norm(t - h); Rm = np.stack([nrm(np.cross([0, 1, 0], d)), nrm(np.cross(d, np.cross([0, 1, 0], d))), d], 1)
        m.lathe('paint', h, [(.0, -.013), (.0125, -.013), (.0125, .011), (.010, .013), (0, .013)], 18, c * .7, sc=.4); m.box('paint', (h + t) / 2, (.0165, .0125, L_), Rm, .004, c * .9, sc=.4); ln(m, (h + t) / 2 + [0, .0066, 0], (.0012, .001, L_ * .6), Rm)
        m.lathe('paint', t, [(0, -.012), (.0125, -.012), (.0145, -.006), (.0145, .007), (0, .007)], 20, c * .9, sc=.4); motor(m, t + [0, .009, 0], .0125, .011, INK * 1.4); m.tube('paint', [t + [0, -.01, 0], t + [0, -.036, 0]], [.0055, .0042], 8, c * .8); m.box('led_g' if not fr else 'led_r', t + [0, -.0125, 0], (.007, .002, .007), None, 0)
    m.box('rubber', (0, .0322, -.07), (.05, .0015, .03), None, .0004); [screw(m, (x, .035, z), .0018) for x in (-.034, .034) for z in (-.055, -.088)]
    return m
@obj
def recon_gimbal():
    m = Mesh(); m.box('paint', (0, .024, .012), (.034, .01, .03), None, .003, INK * 1.4, sc=.4); m.box('paint', (.026, .006, .004), (.005, .036, .014), None, .002, INK * 1.6, sc=.4); m.box('paint', (.013, .024, .004), (.03, .006, .014), None, .002, INK * 1.6, sc=.4); m.box('paint', (0, 0, 0), (.042, .034, .036), None, .006, INK * 1.1, sc=.4); lens(m, (-.008, .002, -.0185), .0095); lens(m, (.0125, .006, -.0175), .0052); lens(m, (.0125, -.008, -.0175), .004); return m
@obj
def recon_rotor(): return rotor(.082, 2, .02, 1.2)

# ---------------------------------------------------------------- "the big bird": 3.4 m survey aircraft, pusher propeller, twin booms
@obj
def uav_body():
    m = Mesh(); c = PALE * .92
    loft(m, 'paint', [(-.98, -.02, .004, .004, 2), (-.965, -.02, .035, .032, 2), (-.90, -.018, .075, .07, 2.1), (-.76, -.012, .112, .112, 2.3), (-.5, 0, .135, .14, 2.6), (-.1, .008, .138, .146, 2.8), (.3, .012, .128, .135, 2.6), (.55, .016, .1, .105, 2.4), (.68, .018, .07, .072, 2.1)], 40, c, sc=1.2)
    for z in (-.72, -.38, .12): m.tube('shadow', [(math.cos(a) * (.1155 if z < -.6 else .1375) , .004 + math.sin(a) * (.117 if z < -.6 else .1435), z) for a in np.linspace(0, 2 * math.pi, 33)], .0011, 4, caps=False)
    m.box('paint', (0, .147, -.24), (.13, .008, .3), None, .003, c * .93); [screw(m, (x, .151, z), .004) for x in (-.055, .055) for z in (-.37, -.24, -.11)]
    yW = .135
    for s in (-1, 1):                                                       # wing: root, break at the boom, tip with winglet
        q = [(s * .0, yW, -.19, .36, .13, .0), (s * .62, yW + .012, -.18, .335, .125, .01), (s * 1.3, yW + .03, -.145, .25, .115, .025), (s * 1.62, yW + .043, -.115, .185, .105, .035), (s * 1.69, yW + .065, -.095, .15, .1, .035), (s * 1.725, yW + .13, -.045, .11, .09, .02), (s * 1.735, yW + .2, .0, .07, .085, 0)]; wing(m, 'paint', q, c)
        for x0, x1, z0, z1 in ((.70, 1.28, .055, .022), (.12, .5, .087, .075)):                   # aileron and flap gaps, servo fairings
            for up in (1, -1): p = lambda x, z: np.array([s * x, yW + .012 + (x - .6) * .025 + (.016 if up > 0 else -.004), z]); m.tube('shadow', [p(x0, z0), p(x1, z1)], .0013, 4); 
        m.box('paint', (s * .95, yW + .006, .0), (.022, .02, .07), None, .006, c * .95); m.tube('steel', [(s * .95, yW - .002, .02), (s * .95, yW + .004, .075)], .0014, 5)
        loft(m, 'carbon', [(-.19, .128, .012, .014, 2), (-.15, .128, .018, .021, 2.2), (.3, .128, .0165, .0185, 2.2), (.86, .128, .013, .015, 2), (.9, .128, .004, .004, 2)], 14, 1.6, x0=s * .46)
        wing(m, 'paint', [(0, 0, 0, .2, .1, 0), (.17, 0, .03, .15, .09, 0), (.31, 0, .06, .105, .08, 0)], c) if False else None
        # inverted V tail
        a = np.array([s * .46, .14, .68]); b = np.array([s * .02, .50, .74]); n_ = nrm([s * -.36, -.44, 0]); t = np.linspace(0, 1, 9); P = []; 
        for e, ch in ((a, .19), (b, .15)):
            for sg in (1, -1): 
                for u in t: P.append(e + np.array([0, 0, u * ch]) + n_ * sg * .011 * math.sqrt(max(0, math.sin(math.pi * u ** .6))))
        P = np.array(P).reshape(2, 18, 3); 
        for sg, o in ((1, 0), (-1, 9)): Q = np.vstack([P[0, o:o + 9], P[1, o:o + 9]]); m.raw('paint', Q, np.tile(n_ * sg, (18, 1)), Q[:, [1, 2]] / 1.6, c, [(j, j + 1, j + 10, j + 9) for j in range(8)])
        m.tube('shadow', [a + [0, 0, .135] + n_ * .009, b + [0, 0, .105] + n_ * .009], .0013, 4)
        m.box('led_g' if s > 0 else 'led_r', (s * 1.7, yW + .075, -.1), (.014, .012, .03), None, 0)
        decal(m, 'warden', (s * .95, yW + .048, -.055), .30, UP); decal(m, 'nostep', (s * .28, yW + .038, .055), .14, UP); decal(m, 'unit', (s * .1385, .0, .12), .22, rotY(s * math.pi / 2)); decal(m, 'warden', (s * .1395, .015, -.24), .30, rotY(s * math.pi / 2))
    # engine: small two-cylinder pusher, cooling fins, exhaust
    m.lathe('paint', (0, .02, .66), [(.062, 0), (.062, .05), (.03, .085), (.03, .11), (0, .11)], 20, INK * 1.4, rotX(math.pi / 2))
    for s in (-1, 1): [m.lathe('steel', (s * (.05 + i * .009), .02, .7), [(.03, -.0018), (.03, .0018)], 14, .5, rotZ(math.pi / 2)) for i in range(6)]; m.lathe('steel', (s * .11, .02, .7), [(.0, .0), (.026, 0), (.024, .012), (0, .014)], 14, .4, rotZ(-s * math.pi / 2)); m.tube('steel', [(s * .075, -.008, .7), (s * .08, -.06, .68), (s * .06, -.08, .6), (s * .05, -.085, .46)], .011, 9, np.array([.45, .34, .28]))
    louvre(m, (.129, .03, .42), .14, .06, rotY(math.pi / 2), 5, c * .7); louvre(m, (-.129, .03, .42), .14, .06, R_, 5, c * .7)
    m.lathe('paint', (0, .148, .3), [(.045, 0), (.045, .02), (.03, .034), (0, .038)], 22, c * 1.05); m.tube('steel', [(-.05, .14, -.52), (-.05, .3, -.47)], [.004, .0025], 6, .5); m.tube('rubber', [(.04, -.12, .25), (.05, -.27, .33)], .004, 6); m.box('paint', (0, -.135, .12), (.09, .02, .3), None, .008, INK * 1.5); m.tube('steel', [(-.075, .03, -.95), (-.075, .03, -1.05)], .003, 6, .6)
    decal(m, 'hot', (0, .135, .47), .07, UP); return m
@obj
def uav_gimbal():                                                          # belly turret, 0.2 m ball
    m = Mesh(); m.lathe('paint', (0, .115, 0), [(.0, -.03), (.112, -.03), (.112, .02), (.1, .035), (0, .035)], 32, INK * 1.7)
    for s in (-1, 1): m.box('paint', (s * .108, .03, 0), (.022, .13, .08), None, .008, PALE * .7)
    prof = [(.1 * math.sin(a), .1 * math.cos(a)) for a in np.linspace(0, math.pi, 15)]; m.lathe('paint', (0, 0, 0), prof[::-1], 32, PALE * .75, rotZ(math.pi / 2)); m.box('paint', (0, .0, -.075), (.13, .12, .05), None, .012, PALE * .7); lens(m, (-.027, .012, -.102), .032); lens(m, (.037, .026, -.102), .018); lens(m, (.037, -.022, -.102), .014); lens(m, (-.012, -.042, -.102), .009); return m
@obj
def uav_prop(): return rotor(.29, 2, .045, 1.)

# ---------------------------------------------------------------- tracked sentry: 1.5 m long, sensor mast, machine gun
WH = [(-.60, .30, .125), (.60, .27, .105)]                                     # drive sprocket, idler: z, y, r
def track_path(n=240):                                                       # closed line round the wheels, side view (z, y)
    import scipy.spatial as sp; pts = []
    for z, y, r in WH + [(-.33, .125, .1), (-.11, .125, .1), (.11, .125, .1), (.33, .125, .1)]: a = np.linspace(0, 2 * np.pi, 40); pts += list(zip(z + np.cos(a) * (r + .018), y + np.sin(a) * (r + .018)))
    P = np.array(pts); h = sp.ConvexHull(P); return P[h.vertices]
@obj
def sentry_body():
    m = Mesh(); c = OD; P = lambda q, s, t=1., g=None, Rm=None, b=.008, mt='paint': m.box(mt, q, s, Rm, b, c * t, g, sc=1.1)
    # hull: sloped armour plates, welded tub
    def prism(secs, xs, tint=1.):                                               # side outline extruded across x, with a chamfer
        S_ = np.array(secs, float); n = len(S_); cen = S_.mean(0)
        for i in range(n):
            a, b = S_[i], S_[(i + 1) % n]; e = b - a; nn = np.array([e[1], -e[0]]); nn = nn / np.linalg.norm(nn); nn = -nn if nn @ ((a + b) / 2 - cen) < 0 else nn; L = np.linalg.norm(e); m.box('paint', (0, (a[1] + b[1]) / 2 - nn[1] * .006, (a[0] + b[0]) / 2 - nn[0] * .006), (2 * xs, .012, L), rotX(-math.atan2(e[1], e[0])), .004, c * tint * U(.94, 1.04), 0, 2, sc=1.1); [m.tube('paint', [(sx * (xs - .002), a[1], a[0]), (sx * (xs - .002), b[1], b[0])], .005, 5, c * .8) for sx in (-1, 1)]
        for sx in (-1, 1): m.raw('paint', [(sx * xs, cen[1], cen[0])] + [(sx * xs, q[1], q[0]) for q in S_], np.tile([sx, 0, 0.], (n + 1, 1)), [(cen[0], cen[1])] + [(q[0], q[1]) for q in S_], c * tint, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)])
    prism([(-.66, .24), (-.72, .36), (-.50, .52), (.56, .54), (.68, .46), (.68, .22), (.5, .12), (-.5, .12)], .27)
    for s in (-1, 1):                                                          # track guards, side frame, bogies
        P((s * .385, .475, .0), (.23, .012, 1.42), 1.02, 2); P((s * .385, .44, -.735), (.23, .012, .1), 1, 0, rotX(-.75)); P((s * .385, .44, .735), (.23, .012, .1), 1, 0, rotX(.75)); P((s * .496, .455, .0), (.008, .045, 1.4), .95, 2); [m.box('steel', (s * .385, .484, z), (.05, .008, .03), None, .002, .4) for z in (-.5, 0, .5)]
        P((s * .285, .23, 0), (.03, .1, 1.05), .7, 2); [m.tube('steel', [(s * .27, y, z), (s * .47, y, z)], .02, 10, .3) for z, y, r in WH]; m.box('rubber', (s * .385, .44, -.785), (.22, .09, .006), rotX(.1), .002)
        [m.box('steel', (s * .3, .185, z), (.02, .16, .05), rotX(q), .005, .35) for z, q in ((-.33, .3), (-.11, -.3), (.11, .3), (.33, -.3))]
        # stowage and battery box with louvres
        P((s * .385, .535, .30), (.2, .1, .42), .93, 2, None, .012); louvre(m, (s * .487, .535, .3), .3, .06, rotY(s * math.pi / 2), 3, c * .8); [m.box('steel', (s * .489, .56, z), (.008, .03, .02), None, .002, .4) for z in (.14, .46)]; P((s * .385, .52, -.22), (.19, .07, .36), 1.05, 2, None, .012)
        decal(m, 'warden', (s * .4015, .50, -.22), .001, UP); decal(m, 'hazard', (s * .5005, .455, -.52), .2, rotY(s * math.pi / 2)); decal(m, 'unit', (s * .2705, .33, .0), .001, rotY(s * math.pi / 2))
    # front: lights, bumper camera, tow eyes, lidar puck; back: louvres (weak side), whip antennas, handles
    for s in (-1, 1): m.box('paint', (s * .19, .42, -.66), (.1, .07, .04), rotX(.8), .008, INK * 1.6); m.box('led_w', (s * .19, .427, -.679), (.075, .035, .004), rotX(.8), 0); m.lathe('steel', (s * .18, .2, -.68), [(.03, -.01), (.03, .01), (.018, .01), (.018, -.01), (.03, -.01)], 16, .35, rotZ(math.pi / 2))
    lens(m, (0, .345, -.722), .016); P((0, .345, -.712), (.1, .055, .03), .55); m.lathe('paint', (0, .535, -.43), [(.045, 0), (.045, .022), (.05, .022), (.05, .03)], 26, INK * 1.6); m.lathe('lens', (0, .565, -.43), [(.046, 0), (.046, .035)], 26, 1); m.lathe('paint', (0, .60, -.43), [(.05, 0), (.05, .012), (.04, .02), (0, .02)], 26, INK * 1.6)
    louvre(m, (0, .34, .682), .4, .2, B_, 8, c * .85); decal(m, 'volt', (.24, .5, .56), .001, UP); decal(m, 'hot', (-.205, .425, .687), .07, B_); [m.tube('steel', [(x, .3, .69), (x, .3, .73), (x, .4, .73), (x, .4, .69)], .007, 7, .35) for x in (-.24, .24)]
    for x, h in ((-.23, .95), (.23, .62)): m.lathe('rubber', (x, .545, .5), [(.022, 0), (.018, .03), (.012, .09), (0, .09)], 12); m.tube('steel', [(x, .6, .5), (x * 1.02, .6 + h * .5, .515), (x * 1.06, .6 + h, .56)], [.004, .003, .0018], 6, .25)
    m.lathe('paint', (0, .54, .06), [(.23, 0), (.23, .02), (.2, .03), (.2, .045), (0, .045)], 36, c * .7); [screw(m, (math.cos(a) * .215, .56, .06 + math.sin(a) * .215), .008) for a in np.linspace(0, 2 * math.pi, 13)[:-1]]
    m.box('rubber', (0, .552, -.2), (.3, .004, .16), None, .001); decal(m, 'fid', (0, .549, .42), .1, UP); return m
@obj
def sentry_wheel():                                                         # road wheel, radius .1, axis x
    m = Mesh(); A_ = rotZ(-math.pi / 2)
    for x in (-.045, .045): m.lathe('rubber', (x, 0, 0), [(.082, -.024), (.095, -.024), (.1, -.018), (.1, .018), (.095, .024), (.082, .024)], 28, 1, A_); m.lathe('paint', (x, 0, 0), [(0, -.02), (.03, -.02), (.034, -.012), (.07, -.01), (.082, -.022)] if x < 0 else [(.082, .022), (.07, .010), (.034, .012), (.03, .02), (0, .02)], 24, OD * .8, A_)
    for i in range(6): a = i * math.pi / 3; [m.lathe('steel', (x, math.cos(a) * .05, math.sin(a) * .05), [(.007, -.002), (.007, .006), (0, .007)] , 6, .4, rotZ(-math.pi / 2 * np.sign(x))) for x in (-.058, .058)]
    m.lathe('steel', (.066, 0, 0), [(.022, 0), (.02, .012), (0, .014)], 14, .35, A_); m.lathe('steel', (-.066, 0, 0), [(.022, 0), (.02, .012), (0, .014)], 14, .35, rotZ(math.pi / 2)); return m
@obj
def sentry_sprocket():
    m = Mesh(); A_ = rotZ(-math.pi / 2)
    for x in (-.05, .05):
        m.lathe('steel', (x, 0, 0), [(0, -.008), (.1, -.008), (.1, .008), (0, .008)], 28, .35, A_)
        for i in range(12): a = i * math.pi / 6; m.box('steel', (x, math.cos(a) * .108, math.sin(a) * .108), (.014, .028, .022), rotX(a), .003, .45)
        for i in range(5): a = i * 2 * math.pi / 5; m.box('shadow', (x * 1.17, math.cos(a) * .06, math.sin(a) * .06), (.002, .026, .026), rotX(a), 0)
    m.lathe('paint', (.06, 0, 0), [(.035, 0), (.032, .02), (0, .022)], 14, OD * .8, A_); m.lathe('paint', (-.06, 0, 0), [(.035, 0), (.032, .02), (0, .022)], 14, OD * .8, rotZ(math.pi / 2)); m.tube('steel', [(-.05, 0, 0), (.05, 0, 0)], .04, 14, .3); return m
@obj
def sentry_link():                                                         # one rubber-padded track shoe: x across, z along, +y outward
    m = Mesh(); m.box('rubber', (0, 0, 0), (.19, .014, .043), None, .003); m.box('rubber', (0, .013, -.006), (.186, .016, .017), None, .004); [m.box('rubber', (x, .012, .010), (.05, .012, .012), rotY(q), .003) for x, q in ((-.06, .5), (.06, -.5))]; m.box('steel', (0, -.012, 0), (.022, .022, .018), None, .004, .35); [m.box('steel', (x, 0, 0), (.012, .02, .05), None, .003, .3) for x in (-.092, .092)]; return m
@obj
def sentry_turret():                                                       # origin on the ring, y up
    m = Mesh(); c = OD; P = lambda q, s, t=1., g=None, Rm=None, b=.008: m.box('paint', q, s, Rm, b, c * t, g, sc=1.1)
    m.lathe('paint', (0, 0, 0), [(.185, 0), (.185, .035), (.17, .045), (0, .045)], 36, c * .85); P((0, .065, .02), (.27, .05, .34), 1)
    for s in (-1, 1): P((s * .125, .2, 0), (.022, .26, .2), .95, 1, None, .01); P((s * .125, .335, 0), (.022, .05, .12), .95, 2, None, .01); m.lathe('steel', (s * .137, .30, 0), [(0, 0), (.032, 0), (.03, .012), (0, .014)], 18, .4, rotZ(-s * math.pi / 2)); [screw(m, (s * .137, y, z), .006, rotZ(-s * math.pi / 2)) for y in (.11, .16) for z in (-.07, .07)]
    # smoke tubes
    for s in (-1, 1):
        for i in range(4): a = s * (.35 + i * .2); d = np.array([math.sin(a), .5, -math.cos(a)]); d = nrm(d); q = np.array([s * (.15 + .012 * i), .085, -.06 + i * .055]); m.tube('paint', [q, q + d * .11], .02, 12, INK * 1.5); m.lathe('rubber', q + d * .11, [(.0205, -.006), (.0205, .004), (0, .005)], 12, 1, np.stack([nrm(np.cross(d, [0, 0, 1.])), d, nrm(np.cross(nrm(np.cross(d, [0, 0, 1.])), d))], 1))
    # ammunition box on the left with feed chute, spent-case bag
    P((-.255, .23, .05), (.13, .22, .28), .9, 1, None, .012); P((-.255, .345, .05), (.136, .014, .29), 1.05, 2); m.box('steel', (-.322, .3, .05), (.006, .03, .06), None, .002, .4); decal(m, 'warden', (-.3205, .22, .05), .2, R_)
    m.tube('steel', [(-.255, .35, -.02), (-.24, .41, -.03), (-.16, .42, -.03), (-.07, .35, -.02)], .027, 4, .32); [m.box('steel', p, (.012, .064, .064), rotZ(q), .003, .42) for p, q in (((-.245, .385, -.025), 1.2), ((-.215, .413, -.03), .5), ((-.18, .42, -.03), .0), ((-.145, .41, -.03), -.4), ((-.11, .385, -.026), -.7))]
    # mast
    m.box('paint', (.17, .09, .13), (.09, .1, .09), None, .01, c * .9); m.tube('steel', [(.17, .1, .13), (.17, .72, .13)], .026, 16, .5); m.tube('paint', [(.17, .1, .13), (.17, .46, .13)], .034, 16, c * .9); m.lathe('paint', (.17, .46, .13), [(.04, -.02), (.042, 0), (.042, .025), (.03, .035)], 16, c * .8); m.tube('rubber', [(.205, .12, .15), (.22, .3, .16), (.2, .5, .17), (.205, .7, .14)], .008, 7); return m
@obj
def sentry_head():                                                         # sensor head, origin at the mast top: the weak spot
    m = Mesh(); c = OD; P = lambda q, s, t=1., g=None, Rm=None, b=.008: m.box('paint', q, s, Rm, b, c * t, g, sc=1.1)
    m.lathe('paint', (0, 0, 0), [(.045, 0), (.05, .01), (.05, .03), (.038, .04), (0, .04)], 22, INK * 1.6); P((0, .115, 0), (.24, .14, .17), 1, 0, None, .016); P((0, .192, -.01), (.25, .012, .21), .9); m.box('paint', (0, .115, -.087), (.215, .118, .012), None, .006, INK * 1.4); lens(m, (-.058, .122, -.098), .036); lens(m, (.035, .14, -.098), .019); lens(m, (.035, .092, -.098), .014); lens(m, (.08, .115, -.098), .01); m.box('led_r', (.082, .15, -.095), (.01, .01, .004), None, 0)
    louvre(m, (0, .115, .087), .17, .08, B_, 5, c * .8); m.lathe('paint', (0, .198, .03), [(.03, 0), (.03, .03), (.02, .042), (0, .045)], 20, PALE * .5); [m.box('steel', (s * .124, .115, 0), (.006, .06, .08), None, .003, .4) for s in (-1, 1)]; decal(m, 'serial', (0, .063, -.0935), .13, F); return m
@obj
def sentry_gun():                                                          # 7.62 machine gun on its cradle, origin at the trunnion, fires along -z
    m = Mesh(); g = np.array([.30, .30, .31]); st = lambda q, s, t=1., gr=None, b=.004: m.box('steel', q, s, None, b, g * t, gr, sc=.6)
    m.box('paint', (0, -.035, 0), (.2, .02, .34), None, .006, OD * .9); [m.box('paint', (s * .092, 0, 0), (.014, .08, .16), None, .006, OD) for s in (-1, 1)]
    st((0, .02, .03), (.062, .1, .44), 1, 2, .006); st((0, .078, .01), (.056, .022, .26), .9, 2, .008); st((0, .02, .27), (.05, .08, .05), .8); st((-.05, .045, -.03), (.05, .05, .12), .9); st((.036, .03, .05), (.012, .014, .2), .6); m.box('rubber', (0, .02, .32), (.04, .1, .05), None, .01)
    m.tube('steel', [(0, .035, -.18), (0, .035, -.62)], .011, 14, g * .8); m.tube('steel', [(0, .0, -.18), (0, .0, -.42)], .0095, 12, g * .8); st((0, .018, -.42), (.03, .05, .03), .9)
    m.tube('steel', [(0, .035, -.19), (0, .035, -.43)], .023, 16, g * .7, caps=False)
    for z in np.arange(-.41, -.2, .035):
        for a in np.linspace(0, 2 * math.pi, 9)[:-1]: m.box('shadow', (math.cos(a) * .0232, .035 + math.sin(a) * .0232, z), (.003, .009, .02), rotZ(a), 0)
    m.lathe('steel', (0, .035, -.62), [(.011, 0), (.017, .004), (.017, .07), (.013, .075), (.008, .075), (.008, .05)], 16, g * .6, rotX(-math.pi / 2)); [m.box('shadow', (math.cos(a) * .0168, .035 + math.sin(a) * .0168, -.66), (.002, .006, .036), rotZ(a), 0) for a in np.linspace(0, 2 * math.pi, 6)[:-1]]; st((0, .055, -.5), (.006, .035, .012), .7)
    m.box('paint', (.075, .085, -.05), (.05, .05, .13), None, .006, INK * 1.6, sc=.5); lens(m, (.075, .085, -.12), .015); return m

if __name__ == '__main__':
    names = [n for n in S.OBJ if not S.ONLY or any(n.startswith(o) for o in S.ONLY)]; made = []
    for n in names:
        mesh.rng = S.R = np.random.default_rng(sum(map(ord, n))); m = S.OBJ[n]()
        if not n.startswith('sentry') and 'paint' in m.m: m.m['poly'] = m.m.pop('paint')
        made.append((n, m)); print(n, m.count(), 'triangles', flush=True)
    polymer(S.TX); P = track_path(); print('track', [[round(float(a), 3), round(float(b), 3)] for a, b in P[::3]])
    bl.export(made, S.TX, S.OUT, ao=0 if '-noao' in sys.argv else 1)
