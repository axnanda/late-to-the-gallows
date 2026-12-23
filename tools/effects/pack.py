# pack.py: PNG sheets -> WebP for the game. The colour under empty points is kept (exact), or the light would be wrong at soft rims.
from PIL import Image; import numpy as np, os
for a, b in (('big/smoke_a.png', 'smoke_a.webp'), ('big/smoke_b.png', 'smoke_b.webp')): Image.open(a).save('web/' + b, quality=80, alpha_quality=90, exact=True, method=5)
im = Image.open('out/throw_256.png'); im.save('web/throw_big.webp', quality=80, alpha_quality=92, exact=True, method=5)
q = np.asarray(im).astype(float) / 255; al = q[..., 3:]; f = lambda x: x.reshape(512, 2, 512, 2, -1).mean((1, 3)); A = f(al); C = np.where(A > 1e-3, f(q[..., :3] * al) / np.maximum(A, 1e-3), f(q[..., :3])); Image.fromarray((np.concatenate([C, A], -1).clip(0, 1) * 255 + .5).astype('uint8'), 'RGBA').save('web/throw.webp', quality=84, alpha_quality=95, exact=True, method=5)
for f in sorted(os.listdir('web')): print(f, os.path.getsize('web/' + f))
