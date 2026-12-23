# Makers' parts: read, put into the game's frame, hidden triangles off, thinned without a new skin; normals come from the fine part.
from geo import *; import meshoptimizer as mo; from scipy.spatial import cKDTree
def seen(v,f,need=.015,n=36,far=None):
    """which triangles can be seen from outside (or from a gap) of this rigid part alone"""
    nn,a=fnormal(v,f); R=Rays(v,f); c=v[f].mean(1); t,b=frame(nn); s=np.zeros(len(f),np.int16); s2=np.zeros(len(f),np.int16)
    for h in hemi(n,7):
        d=t*h[0]+b*h[1]+nn*h[2]; s+=R.hit(c+nn*2e-4,d)[0]<0
        d=t*h[0]+b*h[1]-nn*h[2]; s2+=R.hit(c-nn*2e-4,d)[0]<0
    flip=(s2>s*3)&(s2>n*need*3); return s/n,s2/n,flip
def simp(v,f,tris,err):
    P=np.ascontiguousarray(v,np.float32); I=np.ascontiguousarray(f.reshape(-1),np.uint32); s=mo.simplify_scale(P); out=np.zeros_like(I); r=np.zeros(1,np.float32); n=mo.simplify(out,I,P,target_index_count=int(tris*3),target_error=float(err/s),options=mo.SIMPLIFY_PRUNE,result_error=r); return out[:n].astype(np.int64).reshape(-1,3)
def drop_small(v,f,c,lim):
    n=c.max()+1; lo=np.full((n,3),9.); hi=-lo; e=v[f]
    for k in range(3): np.minimum.at(lo,c,e[:,k]); np.maximum.at(hi,c,e[:,k])
    return np.linalg.norm(hi-lo,axis=1)[c]>=lim
def cull(v,f,s,lim=.015,area=2.5e-4):
    """throw away hidden surface, but only in large pieces: a hole cut round every screw would cost more triangles than the screw"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    a=fnormal(v,f)[1]; hid=s<=lim; e=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),1); k=e[:,0].astype(np.int64)*(len(v)+1)+e[:,1]; o=np.argsort(k); k=k[o]; t=np.tile(np.arange(len(f)),3)[o]; m=k[1:]==k[:-1]; A,B=t[:-1][m],t[1:][m]; m=hid[A]==hid[B]; c=connected_components(coo_matrix((np.ones(m.sum()),(A[m],B[m])),shape=(len(f),len(f))),directed=False)[1]; ar=np.bincount(c,a); return ~(hid&(ar[c]>area))
def seen_big(v,f,n=20):
    """a light part has large triangles: look from seven places on each, the best one counts"""
    nn,_=fnormal(v,f); R=Rays(v,f); t,b=frame(nn); best=np.zeros(len(f),np.int16); H=hemi(n,7)
    for w in((1,1,1),(8,1,1),(1,8,1),(1,1,8),(4,4,1),(1,4,4),(4,1,4)):
        w=np.array(w,float)/sum(w); c=np.einsum('ijk,j->ik',v[f],w)+nn*2e-4; s=np.zeros(len(f),np.int16)
        for h in H: s+=R.hit(c,t*h[0]+b*h[1]+nn*h[2])[0]<0
        best=np.maximum(best,s)
    return best/n
def light(v,f,tris,err,small):
    """thin a closed part, then drop what cannot be seen, until about `tris` are left"""
    want=tris; best=None
    for turn in range(4):
        for e in(err*.35,err*.6,err,err*1.6,err*2.4):
            q=simp(v,f,want,e)
            if len(q)<=want*1.12: break
        if len(q)<12: return q
        c=components(v,q); q=q[drop_small(v,q,c,small)]; s=seen_big(v,q); q=q[cull(v,q,s,.012,2e-5)]
        if best is None or abs(len(q)-tris)<abs(len(best)-tris): best=q
        if .88*tris<=len(q)<=1.1*tris or (len(q)<tris and turn>1): break
        want=int(want*np.clip(tris/max(len(q),1),.5,1.6))
        if want>len(f): break
    return best
def thin(v,f,tris,err=.0012,small=.007,vis=True):
    """fine part -> light part with corner normals of the fine one. returns v,f,n(corners)"""
    v,f=weld(v,f,2e-5); f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
    if vis: s,s2,fl=seen(v,f); f=np.where(fl[:,None],f[:,::-1],f)[cull(v,f,np.where(fl,1,s))]
    c=components(v,f); f=f[drop_small(v,f,c,small)]; v,f=prune(v,f); g=light(v,f,tris,err,small); return (*prune(v,g),),normals_from(v,f,*prune(v,g))
def normals_from(v,f,lv,lf,deg=34,step=.0016):
    """corner normals of the light part, read from points strewn over the fine surface"""
    n=cnormals(v,f,deg); a=fnormal(v,f)[1]; r=np.random.default_rng(1); m=int(min(max(a.sum()/step**2,4000),220000)); t=np.r_[np.searchsorted(np.cumsum(a),r.random(m)*a.sum()).clip(0,len(f)-1),np.arange(len(f))]; u=r.random((len(t),2)); q=np.sqrt(u[:,:1]); w=np.c_[1-q,q*(1-u[:,1:]),q*u[:,1:]]; p=(v[f[t]]*w[...,None]).sum(1); k=(n[t]*w[...,None]).sum(1); k/=np.maximum(np.linalg.norm(k,axis=1),1e-9)[:,None]
    fn=fnormal(lv,lf)[0]; ce=lv[lf].mean(1); e=np.linalg.norm(lv[lf]-ce[:,None],axis=2); pull=np.clip(.0012/np.maximum(e,1e-6),.03,.3)[...,None]; pts=(lv[lf]*(1-pull)+ce[:,None]*pull).reshape(-1,3); dd,ii=cKDTree(p).query(pts,k=24); F=np.repeat(fn,3,0); c=k[ii]; dot=(c*F[:,None]).sum(2); w=np.where(dot>.55,1/(dd+4e-4)**2,0); s=(c*w[...,None]).sum(1); l=np.linalg.norm(s,axis=1); bad=l<1e-6; s[bad]=F[bad]; return (s/np.maximum(np.linalg.norm(s,axis=1),1e-12)[:,None]).reshape(-1,3,3)
def cadpiece(name,v,f,m,place,tris,err=.0012,small=.007,g=0,vis=True):
    """m: material id, or function(points of triangle centres, normals, component sizes) -> ids"""
    import hashlib,pickle,inspect; key=hashlib.md5(b''.join([v.astype(np.float32).tobytes(),f.astype(np.int32).tobytes(),repr((tris,err,small,vis)).encode(),*[inspect.getsource(x).encode() for x in(cull,seen_big,light,thin,normals_from,simp)]])).hexdigest(); fn_=OUTW+'cache/'+key+'.pkl'; os.makedirs(OUTW+'cache',exist_ok=True)
    if os.path.exists(fn_): (lv,lf),nn=pickle.load(open(fn_,'rb'))
    else: (lv,lf),nn=thin(v,f,tris,err,small,vis); pickle.dump(((lv,lf),nn),open(fn_,'wb'))
    fn,_=fnormal(lv,lf); mm=np.full(len(lf),m,np.uint8) if np.isscalar(m) else m(lv[lf].mean(1),fn,lv,lf); return dict(name=name,v=lv,f=lf,m=mm,g=np.full(len(lf),g,np.uint8),n=nn,place=place)
_N1=None
def n1():
    """Fourier N1 (Apache-2.0): body name -> [(mesh, v, f)] in the game's frame"""
    global _N1
    if _N1: return _N1
    g,tree,files=mjcf('fourier_n1','n1.xml'); Z=M(ZUP); o={}; done=set()
    for q in g:
        if q['mesh'] not in files or (q['mesh'],q['body']) in done or not os.path.exists(files[q['mesh']][0]): continue
        done.add((q['mesh'],q['body'])); fn,sc=files[q['mesh']]; v,f=read(fn); m=Z@q['m']; v=(v*np.array(sc))@m[:3,:3].T+m[:3,3]; o.setdefault(q['body'],[]).append((q['mesh'],v,f))
    _N1=(o,{k:(Z@t['m'])[:3,3] for k,t in tree.items()}); return _N1
