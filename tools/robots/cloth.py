# People dress their robots: garments cut from flat patterns, dropped over the machine and left to fall (position based cloth, own code).
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from common import *
from scipy import ndimage as nd
from scipy.spatial import Delaunay, cKDTree
def sdf(v,f,h=.005,pad=.12,close=.02,lo=None,hi=None):
    lo=v.min(0)-pad if lo is None else np.array(lo,float); hi=v.max(0)+pad if hi is None else np.array(hi,float); n=np.ceil((hi-lo)/h).astype(int); g=np.zeros(n,bool); a=fnormal(v,f)[1]; k=np.minimum(400,np.ceil(a/(h*h)*4)+1).astype(int); t=np.repeat(np.arange(len(f)),k); r=np.random.default_rng(1).random((len(t),2)); s=np.sqrt(r[:,:1]); p=v[f[t,0]]*(1-s)+v[f[t,1]]*s*(1-r[:,1:])+v[f[t,2]]*s*r[:,1:]; i=((p-lo)/h).astype(int); ok=((i>=0)&(i<n)).all(1); i=i[ok]; g[i[:,0],i[:,1],i[:,2]]=True
    d=nd.distance_transform_edt(~g); shell=g; big=int(.075/h); q=np.pad(d<=big,1); out=nd.label(~q)[0]; q=out!=out[0,0,0]; core=nd.distance_transform_edt(q)[1:-1,1:-1,1:-1]>big+2; k=int(close/h); g=nd.distance_transform_edt(d<=k)>k if k else g; g=g|core|shell; s=(nd.distance_transform_edt(~g)-nd.distance_transform_edt(g))*h; return nd.gaussian_filter(s,1.2).astype(np.float64),lo,h
def inside(p,poly):
    x,y=p[:,0],p[:,1]; q=np.asarray(poly,float); r=np.roll(q,-1,0); c=np.zeros(len(p),bool)
    for (x1,y1),(x2,y2) in zip(q,r):
        if y1!=y2: c^=((y1>y)!=(y2>y))&(x<(x2-x1)*(y-y1)/(y2-y1)+x1)
    return c
def resample(poly,step):
    q=np.asarray(poly,float); o=[]
    for a,b in zip(q,np.roll(q,-1,0)): n=max(1,int(round(np.linalg.norm(b-a)/step))); o+=[a+(b-a)*k/n for k in range(n)]
    return np.array(o)
def cut(outline,holes=(),step=.0125):
    ed=[resample(outline,step)]+[resample(h,step) for h in holes]; e=np.concatenate(ed); lo,hi=e.min(0),e.max(0); ys=np.arange(lo[1],hi[1],step*.866); P=[]
    for i,y in enumerate(ys): x=np.arange(lo[0]+(i%2)*step/2,hi[0],step); P.append(np.c_[x,np.full(len(x),y)])
    P=np.concatenate(P); ok=inside(P,outline)
    for h in holes: ok&=~inside(P,h)
    P=P[ok]; P=P[cKDTree(e).query(P)[0]>step*.6]; P=np.r_[e,P]+np.random.default_rng(1).normal(0,step*.02,(len(e)+len(P),2)); P[:len(e)]=e; T=Delaunay(P).simplices; c=P[T].mean(1); ok=inside(c,outline)
    for h in holes: ok&=~inside(c,h)
    T=T[ok]; a=np.cross(np.c_[P[T[:,1]]-P[T[:,0]],np.zeros(len(T))],np.c_[P[T[:,2]]-P[T[:,0]],np.zeros(len(T))])[:,2]; T=T[np.abs(a)>1e-7]; a=a[np.abs(a)>1e-7]; T[a<0]=T[a<0][:,::-1]; return P,T
@nb.njit
def _sim(x,v,edges,rest,comp,sew,sews,steps,dt,g,lo,h,S,thick,fric,damp,belt,it):
    n=len(x); nx,ny,nz=S.shape; p=x.copy(); lam=0.
    for st in range(steps):
        k=min(1.,max(0.,(st/steps-.25)/.35)); 
        for i in range(n):
            v[i,1]-=g*dt
            for c in range(3): v[i,c]*=damp; p[i,c]=x[i,c]+v[i,c]*dt
        for q in range(it):
            for e in range(len(edges)):
                a,b=edges[e,0],edges[e,1]; dx=p[a,0]-p[b,0]; dy=p[a,1]-p[b,1]; dz=p[a,2]-p[b,2]; l=(dx*dx+dy*dy+dz*dz)**.5+1e-9; d=l-rest[e]; s=comp[e]
                if s<.2 and d>0: s=.2 if e%1==0 and False else s
                c=.5*s*d/l; p[a,0]-=dx*c; p[a,1]-=dy*c; p[a,2]-=dz*c; p[b,0]+=dx*c; p[b,1]+=dy*c; p[b,2]+=dz*c
            if k>0:
                for e in range(len(sew)):
                    a,b=sew[e,0],sew[e,1]; dx=p[a,0]-p[b,0]; dy=p[a,1]-p[b,1]; dz=p[a,2]-p[b,2]; l=(dx*dx+dy*dy+dz*dz)**.5+1e-9; t=max(sews[e],l*(1-.08*k)) if k<1 else max(sews[e],l*.9)
                    if l>t: c=.5*(l-t)/l; p[a,0]-=dx*c; p[a,1]-=dy*c; p[a,2]-=dz*c; p[b,0]+=dx*c; p[b,1]+=dy*c; p[b,2]+=dz*c
            for i in range(n):
                fx=(p[i,0]-lo[0])/h-.5; fy=(p[i,1]-lo[1])/h-.5; fz=(p[i,2]-lo[2])/h-.5
                if fx<1 or fy<1 or fz<1 or fx>nx-3 or fy>ny-3 or fz>nz-3: continue
                a=int(fx); b=int(fy); c=int(fz); u=fx-a; w=fy-b; t=fz-c
                def_=0.; gx=0.; gy=0.; gz=0.
                for ii in range(2):
                    for jj in range(2):
                        for kk in range(2):
                            s=S[a+ii,b+jj,c+kk]; wx=u if ii else 1-u; wy=w if jj else 1-w; wz=t if kk else 1-t; def_+=s*wx*wy*wz; gx+=s*(1 if ii else -1)*wy*wz; gy+=s*(1 if jj else -1)*wx*wz; gz+=s*(1 if kk else -1)*wx*wy
                if belt[i]>0 and st>steps*.35 and def_>belt[i]:
                    l=(gx*gx+gy*gy+gz*gz)**.5+1e-9; m=min(def_-belt[i],.004)*.5/l; p[i,0]-=gx*m; p[i,1]-=gy*m*.2; p[i,2]-=gz*m
                if def_<thick:
                    l=(gx*gx+gy*gy+gz*gz)**.5+1e-9; m=(thick-def_)/l; p[i,0]+=gx*m; p[i,1]+=gy*m; p[i,2]+=gz*m
                    for c2 in range(3): p[i,c2]-=(p[i,c2]-x[i,c2])*fric
        for i in range(n):
            for c in range(3): v[i,c]=(p[i,c]-x[i,c])/dt; x[i,c]=p[i,c]
    return x
def edges_of(P,T):
    e=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); o=np.concatenate([T[:,2],T[:,0],T[:,1]]); k=np.lexsort((e[:,1],e[:,0])); e=e[k]; o=o[k]; same=(e[1:]==e[:-1]).all(1); b=np.stack([o[:-1][same],o[1:][same]],1); return np.unique(e,axis=0),b
def drape(P,T,x0,S,sew=(),sew_len=0.,steps=260,thick=.006,stiff=1.,bend=.12,shrink=1.,fric=.25,g=9.8,it=14,damp=.985,belt=None,crumple=0.):
    e,b=edges_of(P,T); rng=np.random.default_rng(4); e=e[rng.permutation(len(e))]; E=np.r_[e,b]; r=np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)*shrink; m=(P[E[:,0]]+P[E[:,1]])/2; r*=1+crumple*np.sin(m[:,0]*61+3*np.sin(m[:,1]*23))*np.sin(m[:,1]*47+2*np.sin(m[:,0]*37)); belt=np.zeros(len(P)) if belt is None else belt; c=np.r_[np.full(len(e),stiff),np.full(len(b),bend)]; sew=np.array(sew,int).reshape(-1,2); s,lo,h=S
    return _sim(x0.astype(float).copy(),np.zeros_like(x0,float),E,r,c,sew,np.full(len(sew),sew_len),steps,1/60,g,lo,h,s,thick,fric,damp,belt,it)
def loop(v,t,extra=None):
    """one round of smooth subdivision; extra: per point values carried along"""
    e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1); u,inv,cnt=np.unique(e,axis=0,return_inverse=True,return_counts=True); inv=inv.reshape(-1); opp=np.concatenate([t[:,2],t[:,0],t[:,1]]); so=np.zeros((len(u),3)); np.add.at(so,inv,v[opp]); mid=(v[u[:,0]]+v[u[:,1]])/2; inn=cnt==2; ne=mid.copy(); ne[inn]=mid[inn]*.75+so[inn]*.125
    n=len(v); val=np.zeros(n); s=np.zeros((n,3)); 
    for a,b in((0,1),(1,0)): np.add.at(s,u[:,a],v[u[:,b]]); np.add.at(val,u[:,a],1)
    bd=np.zeros(n,bool); be=u[~inn]; bd[be]=True; bs=np.zeros((n,3)); 
    for a,b in((0,1),(1,0)): np.add.at(bs,be[:,a],v[be[:,b]])
    B=3/(8*np.maximum(val,3)); nv=v*(1-B*val)[:,None]+s*B[:,None]; nv[bd]=v[bd]*.75+bs[bd]*.125
    m=len(t); a,b,c=inv[:m]+n,inv[m:2*m]+n,inv[2*m:]+n; f=np.concatenate([np.stack(q,1) for q in((t[:,0],a,c),(a,t[:,1],b),(c,b,t[:,2]),(a,b,c))]); out=(np.r_[nv,ne],f); return out+((np.r_[extra,(extra[u[:,0]]+extra[u[:,1]])/2],) if extra is not None else ())
