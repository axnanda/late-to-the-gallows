import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from common import *
import meshoptimizer as mo
def simplify(v,f,tris,err=.004,prune_=True,lock=None):
    """fewer triangles, edges kept where they show; err in metres"""
    if len(f)<=tris: return v,f
    P=np.ascontiguousarray(v,np.float32); I=np.ascontiguousarray(f.reshape(-1),np.uint32); s=mo.simplify_scale(P); out=np.zeros_like(I); r=np.zeros(1,np.float32)
    n=mo.simplify(out,I,P,target_index_count=int(tris*3),target_error=float(err/s),options=mo.SIMPLIFY_PRUNE if prune_ else 0,result_error=r)
    return prune(v,out[:n].astype(np.int64).reshape(-1,3))
def low(p,k=1.,err=.004):
    if 'lv' in p: return p['lv'],p['lf']
    v,f=p['v'],p['f']
    if 'small' in p and p['small'].any(): v,f=prune(v,f[~p['small']])
    v,f=weld(v,f,1e-4); return simplify(v,f,int(p['tris']*k),err)
def shrinkwrap(v,f,h=.0025,r=.009,fat=None):
    """one closed skin around a pile of open CAD solids: air may enter only through gaps wider than 2r and never crosses a wall; then the skin is pulled back onto the parts"""
    from scipy import ndimage as nd; from scipy.spatial import cKDTree; from skimage.measure import marching_cubes
    fat=.45*h if fat is None else fat; n,a=fnormal(v,f); g=np.random.default_rng(0); k=g.choice(len(f),int(min(3e6,max(4000,a.sum()/(h*.35)**2))),p=a/a.sum()); u=g.random((len(k),2)); s=u.sum(1)>1; u[s]=1-u[s]; P=v[f[k,0]]*(1-u.sum(1))[:,None]+v[f[k,1]]*u[:,:1]+v[f[k,2]]*u[:,1:]; P=np.r_[P,v]
    pad=r+5*h; lo=v.min(0)-pad; dim=np.ceil((v.max(0)+pad-lo)/h).astype(int); I=((P-lo)/h).astype(int); o=np.zeros(dim,bool); o[tuple(I.T)]=True; d=nd.distance_transform_edt(~o)*h; lab,_=nd.label(d>r); out=nd.binary_dilation(lab==lab[0,0,0],nd.generate_binary_structure(3,2),int(np.ceil(r/h))+2,mask=~o)
    phi=(nd.distance_transform_edt(out)-nd.distance_transform_edt(~out))*h; phi=np.where(phi>0,phi-h/2,phi+h/2); phi=nd.gaussian_filter(phi,.75); V,F,_,_=marching_cubes(phi-fat,0.); V=lo+(V+.5)*h; F=F[:,::-1] if (np.cross(V[F[:,0]],V[F[:,1]])*V[F[:,2]]).sum()<0 else F
    c=components(V,F); z=np.bincount(c); F=F[z[c]>min(200,z.max()*.5)]; V,F=prune(V,F); t=cKDTree(P)
    for _ in range(3):
        nn=fnormal(V,F)[0]; vn=np.zeros_like(V); [np.add.at(vn,F[:,i],nn) for i in range(3)]; vn/=np.maximum(np.linalg.norm(vn,axis=1),1e-9)[:,None]; D,j=t.query(V,k=4); q=P[j].mean(1); m=((q-V)*vn).sum(1); m=np.where(D[:,0]<2.2*h,np.clip(m,-h,h),0); V=V+vn*m[:,None]
        L=np.zeros_like(V); w=np.zeros(len(V)); 
        for a_,b_ in((0,1),(1,2),(2,0)): np.add.at(L,F[:,a_],V[F[:,b_]]); np.add.at(w,F[:,a_],1)
        V=V+(L/np.maximum(w,1)[:,None]-V)*.25
    return V,F
