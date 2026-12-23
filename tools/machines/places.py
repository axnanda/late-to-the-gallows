# The charging dock and the operator's seat: shapes of tools/robots/own_places.py, now made of the new surfaces.
from cadin import *; import own_places
def split(q):
    out=[]; v,f,m=q['v'],q['f'],np.asarray(q['m']); a=fnormal(v,f)[1]
    for k in np.unique(m):
        s=m==k; vv,ff=prune(v,f[s]); t=max(24,int(q['tris']*.9*(a[s].sum()/a.sum())**.8)); 
        if len(ff)<=t*1.15: fn=None; out.append(dict(name=q['name'],v=vv,f=ff,m=np.full(len(ff),k,np.uint8),g=np.zeros(len(ff),np.uint8),place=q['place'],own=True)); continue
        out.append(cadpiece(q['name'],vv,ff,int(k),q['place'],t,.0022,.006))
    return out
def dock(): return sum((split(q) for q in own_places.dock()),[])
def rig(): return sum((split(q) for q in own_places.rig()),[])
