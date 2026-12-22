# Slingshot: a forked branch whittled flat, black bands, a leather pouch. The bands are the part 'pouch' (a pull of 1 is .38 m; the game stretches bandL and bandR).
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from gl import *
reset(); A = []; a = A.append
def limb(pts, rs, mt, n=20, res=7, e=2.2):
    P = catmull([V(p) for p in pts], res); m = len(P); k = lambda t: rs[min(int(t * (len(rs) - 1)), len(rs) - 2)] * (1 - (t * (len(rs) - 1) % 1 if t < 1 else 1)) + rs[min(int(t * (len(rs) - 1)) + 1, len(rs) - 1)] * (t * (len(rs) - 1) % 1 if t < 1 else 1)
    return strand(P, [(x, y) for x, y in sup(2.0, 2.0, e, n)], mt, angle=60, scale=lambda t: k(t) * (1 + .035 * math.sin(t * 23) + .02 * math.sin(t * 57)))
a(limb([(.0015, .004, -.112), (0, 0, -.095), (-.0015, -.003, -.060), (.0005, -.002, -.025), (0, .002, .002), (.0005, .003, .012), (.0008, .0035, .020)], [.0125, .0150, .0148, .0140, .0158, .0140, .0030], 'birch', 26, 9))
a(limb([(.002, .003, .000), (-.012, .004, .024), (-.034, .006, .050), (-.043, .007, .080), (-.045, .006, .112)], [.0140, .0120, .0100, .0092, .0095], 'birch')); a(limb([(-.002, .003, .000), (.013, .004, .022), (.036, .005, .047), (.044, .006, .078), (.0445, .007, .110)], [.0140, .0118, .0098, .0090, .0093], 'birch'))
A.append(cyl(.0116, .002, (.0016, .0042, -.1125), 'Z', 'tan', .0006, 22)) if 0 else None; a(limb([(0, -.002, -.092), (-.001, -.003, -.060), (0, -.002, -.030)], [.0158, .0160, .0156], 'tape', 26, 9)); a(tube([(.009, .006, -.104), (.020, .012, -.112), (.014, .020, -.135), (-.006, .018, -.140), (-.016, .008, -.122), (-.008, .000, -.104)], .0016, 'leather', 8, closed=True, res=6))
extra = []
for sx in (-1, 1):
    x = sx * .0448; [a(lathe([(.0094, 0), (.0112, .0005), (.0112, .0040), (.0094, .0045)], (x, .0065, .092 + i * .0048), 'Z', 'rubber', 20)) for i in range(2)]; a(lathe([(.0092, 0), (.0102, .0008), (.0100, .0060), (.0092, .0066)], (x, .0065, .1045), 'Z', 'web', 18))
    b = pivot(join([strap([(x, .004, .0985), (x * .82, -.030, .0975), (x * .30, -.115, .0965)], .0125, .0022, 'rubber', 5)], 'bandL' if sx < 0 else 'bandR'), 'bandL' if sx < 0 else 'bandR', (x, .004, .0985)); extra.append(b)
def pch(): 
    rings = []
    for i in range(9): t = i / 8 * 2 - 1; w = .0185 * (1 - abs(t) ** 2.6 * .62); rings.append([V((t * .030, -.116 - .010 * (1 - t * t) + s, .0965 + z * w)) for z, s in ((-.5, 0), (-.2, -.0015), (.2, -.0015), (.5, 0), (.5, .0016), (.2, .0001), (-.2, .0001), (-.5, .0016))])
    return loft(rings, 'leather', True, 50)
po = pivot(join([pch()], 'pouch'), 'pouch', (0, -.120, .0965)); st = pivot(join([lathe([(0, -.0048), (.0024, -.0042), (.0042, -.0024), (.0048, 0), (.0042, .0024), (.0024, .0042), (0, .0048)], (0, -.1205, .0965), 'Z', 'dksteel', 20)], 'round'), 'round', (0, -.1205, .0965)); body = join(A, 'body')
ship('sling', [body, *extra, po, st], dict(grip=(0, 0, -.055), fore=(0, -.125, .0965), muzzle=(0, .01, .0965), sight=(0, -.02, .125), front=(.0445, .006, .116), mag_s=(0, -.125, .0965), load=(0, -.125, .0965), butt=(0, 0, -.11), rail=(0, 0, .05), barrel=(0, 0, .02)), views=[((.5, -1, .3), (0, -.03, 0), .56), ((-.6, 1, .35), (0, -.03, 0), .56), ((1, -.3, .3), (0, -.03, 0), .56), ((.1, -1, .7), (0, -.05, .09), .15)], small=.005, target=1600)
