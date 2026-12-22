# The two scanned guns: bolt-action rifle on iron sights, and an old service pistol given a suppressor. Muzzle +Y, origin at the grip.
#   python arms.py <folder with the Poly Haven glTFs>
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
D = sys.argv[-1].rstrip('/') + '/'; reset()
def bring(f, keep, org): # glTF length axis is X; turn it to +Y and put the grip at 0
    ms = import_glb(D + f + '/' + f + '.gltf', keep); m = Matrix.Rotation(R(90), 4, 'Z') @ Matrix.Translation(-V(org))
    for o in ms: o.data.transform(m)
    return {o.name: o for o in ms}, (lambda x, z, y=0: m @ V((x, y, z)))
# ---------- rifle ----------
b = 'bolt_action_rifle_7_62'; g, at = bring(b, lambda n: not n.endswith('scope') and not n.endswith('54mm'), (-.335, 0, -.012))
B = join([g[b], g[b + '_wrap'], g[b + '_trigger']], 'body') if 0 else g[b]; B.name = 'body'; g[b + '_wrap'].name = 'wrap'; g[b + '_trigger'].name = 'trigger'
pivot(g[b + '_bolt_a'], 'bolt_a', at(-.237, .0507)); pivot(g[b + '_bolt_b'], 'bolt_b', at(-.237, .0507))
for n, p in dict(grip=at(-.335, -.012), fore=at(.10, .012), muzzle=at(.597, .0505), sight=at(-.340, .0733), eject=at(-.20, .055, -.02), mag=at(-.21, -.04), butt=at(-.632, -.05)).items(): empty(n, p)
export(sys.argv[-2] + '/bolt_raw.glb', 92, 'JPEG'); shot(SCR + 'shots/bolt_a.png', (1, -.5, .35), spp=20)
# ---------- pistol ----------
reset(); g, at = bring('service_pistol', lambda n: n.endswith('_a') or n.endswith('magazine_empty'), (.004, 0, .013))
mg = g['service_pistol_magazine_empty']; mg.name = 'mag'
lo, hi = bounds([mg]); c = (lo + hi) / 2; mg.data.transform(Matrix.Translation(-c)); mg.data.transform(Matrix.Rotation(R(-14), 4, 'X') if 0 else Matrix()); mg.location = at(-.022, 0); mg.hide_render = False
g['service_pistol_pistol_a'].name = 'body'; pivot(g['service_pistol_slide_a'], 'slide', at(.03, .061)); g['service_pistol_hammer_a'].name = 'hammer'; g['service_pistol_trigger_a'].name = 'trigger'
simple('suppressor', (.026, .026, .027), .46, .55); y0 = at(.166, .0605); L = .118; r = .0138; p = [(.0060, 0), (.0115, 0), (r, .002)]
for y in (.008, .012, .016, .020): p += [(r, y), (r - .0007, y + .0006), (r - .0007, y + .0020), (r, y + .0026)]
p += [(r, L - .016), (r - .0006, L - .0152), (r - .0006, L - .0136), (r, L - .013), (r, L - .002), (r - .0015, L), (.0058, L), (.0052, L - .0016), (.0044, L - .010), (0, L - .011)]
s = lathe(p, y0, 'Y', 'black', 48, angle=30); s.name = 'suppressor'; s.data.materials.clear(); s.data.materials.append(MATS['suppressor'])
for n, p in dict(grip=at(.004, .013), fore=at(.012, .0, .004), muzzle=y0 + V((0, L, 0)), sight=at(-.36, .0786), eject=at(.03, .072, -.012), mag_s=at(-.022, 0), butt=at(-.045, .035)).items(): empty(n, p)
export(sys.argv[-2] + '/pistol_raw.glb', 92, 'JPEG'); shot(SCR + 'shots/pistol_a.png', (1, -.5, .35), spp=20)
