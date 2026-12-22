# Step 1: read the makers' meshes, put every mesh in its body's frame of the game world (zero pose), throw away what can never be seen from outside.
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from common import *
H=hemi(56,7)
def visible(v,f,R=None,far=None,need=.03):
    """share of the outward half-sphere from which a triangle can be seen"""
    n,a=fnormal(v,f); R=R or Rays(v,f); c=v[f].mean(1); t,b=frame(n); s=np.zeros(len(f)); 
    for h in H:
        d=t*h[0]+b*h[1]+n*h[2]; s+=R.hit(c+n*2e-4,d)[0]<0
    return s/len(H)
def run(path,xml,name,keep=lambda x:True):
    g,tree,files=mjcf(path,xml); bodies={}
    for x in g:
        if not keep(x): continue
        fn,sc=files[x['mesh']]; v,f=read(fn); v=v*np.array(sc); m=M(ZUP)@x['m']; v=v@m[:3,:3].T+m[:3,3]
        if np.linalg.det(m[:3,:3])*np.prod(sc)<0: f=f[:,::-1]
        bodies.setdefault(x['body'],[]).append((x['mesh'],v,f))
    out={}
    for b,l in bodies.items():
        v,f=join([(q[1],q[2]) for q in l]); src=np.concatenate([np.full(len(q[2]),i) for i,q in enumerate(l)]); s=visible(v,f)
        ok=s>.02; f2=f[ok]; vv,ff=prune(v,f2); cid=components(v,f)[ok]
        out[b]=(vv,ff,cid,src[ok],s[ok]); print(name,b,[q[0] for q in l],len(f),'->',len(ff),'parts',len(np.unique(cid)),flush=True)
    d={}
    for b,(v,f,c,s,vis) in out.items(): d[b+'|v']=v; d[b+'|f']=f; d[b+'|c']=c; d[b+'|s']=s; d[b+'|o']=vis
    np.savez(W+f'out/{name}_clean.npz',**d)
    import json; json.dump({k:dict(parent=t['parent'],at=(M(ZUP)@t['m'])[:3,3].tolist(),joints=[(j[0],(ZUP@t['m'][:3,:3]@np.array(j[1])).tolist(),j[2]) for j in t['joints']],m=(M(ZUP)@t['m']).tolist()) for k,t in tree.items()},open(W+f'out/{name}_tree.json','w'),indent=0)
if __name__=='__main__':
    if 'apollo' in sys.argv: run('apptronik_apollo','apptronik_apollo.xml','apollo',lambda x:not x['body'].startswith('l_') and x['body']!='neck_pitch_link')
    if 'anymal' in sys.argv: run('anybotics_anymal_c','anymal_c.xml','anymal',lambda x:x['body'] in('base','LF_HIP','LF_THIGH','LF_SHANK','RF_HIP','RF_THIGH','RF_SHANK'))
