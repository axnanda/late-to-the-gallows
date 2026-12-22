import sys, numpy as np
from PIL import Image
A='assets/tex/'; O='work/trees/rt/'
for n in sys.argv[1:]:
    im=Image.open(A+n+'.webp').convert('RGBA'); a=np.asarray(im)
    if "bark" in n: a=np.asarray(im.resize((512,4096),Image.BOX))
    a.tofile(O+n+'.raw'); print(n,a.shape)
    if n.endswith('-n'): open(O+n+'.txt','w').write(str(a.shape[1]))
