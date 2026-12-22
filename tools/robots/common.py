# Shared helpers for the robot pipeline: read CAD meshes, place them, weld, split, trace rays, draw quick previews.
import numpy as np, struct, os, sys, xml.etree.ElementTree as ET
W=os.environ.get('NH', '.') + '/robots/'; DL=W+'dl/'; sys.path.insert(0,W+'pylib')

# ---- matrices. World of the game: metres, Y up, a robot faces -Z, +X is its right hand.
def quat(q):
    w,x,y,z=np.asarray(q,float)/np.linalg.norm(q); return np.array([[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],[2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]])
def axis(a,t):
    a=np.asarray(a,float); a=a/np.linalg.norm(a); c,s=np.cos(t),np.sin(t); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+s*K+(1-c)*K@K
def M(R=None,t=None):
    m=np.eye(4)
    if R is not None: m[:3,:3]=R
    if t is not None: m[:3,3]=t
    return m
def euler(x=0,y=0,z=0): return axis([0,0,1],np.radians(z))@axis([0,1,0],np.radians(y))@axis([1,0,0],np.radians(x))
ZUP=np.array([[0,-1,0],[0,0,1],[-1,0,0]],float)   # maker's files: x forward, y left, z up
def nums(s): return [float(v) for v in s.split()]

# ---- files
def read(f):
    if f.lower().endswith('.stl'):
        d=open(f,'rb').read(); n=struct.unpack('<I',d[80:84])[0]; a=np.frombuffer(d,np.dtype([('n','<3f4'),('v','<9f4'),('a','<u2')]),n,84); v=a['v'].reshape(-1,3).astype(float); return weld(v,np.arange(len(v)).reshape(-1,3))
    V=[];F=[]
    for l in open(f,errors='ignore'):
        if l[:2]=='v ': V.append(l.split()[1:4])
        elif l[:2]=='f ':
            i=[int(t.split('/')[0]) for t in l.split()[1:]]; i=[k-1 if k>0 else len(V)+k for k in i]
            for k in range(1,len(i)-1): F.append((i[0],i[k],i[k+1]))
    return weld(np.array(V,float),np.array(F))
def weld(v,f,eps=1e-5):
    if not len(f): return v,f
    k=np.round(v/eps).astype(np.int64); _,first,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); f=inv.reshape(-1)[f]; v=v[first]
    ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,2]!=f[:,0]); f=f[ok]; _,u=np.unique(np.sort(f,1),axis=0,return_index=True); f=f[np.sort(u)]; return prune(v,f)
def prune(v,f):
    u,i=np.unique(f,return_inverse=True); return v[u],i.reshape(-1,3)
def join(parts):
    V=[];F=[];o=0
    for v,f in parts: V.append(v);F.append(f+o);o+=len(v)
    return (np.concatenate(V),np.concatenate(F)) if V else (np.zeros((0,3)),np.zeros((0,3),int))
def components(v,f):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n=len(v); a=np.r_[f[:,0],f[:,1]]; b=np.r_[f[:,1],f[:,2]]; _,l=connected_components(coo_matrix((np.ones(len(a)),(a,b)),(n,n)),False); return np.unique(l[f[:,0]],return_inverse=True)[1]
def fnormal(v,f):
    n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); l=np.linalg.norm(n,axis=1); return n/np.maximum(l,1e-20)[:,None],l/2
def cnormals(v,f,deg=35):
    """a normal for every corner: smooth over edges flatter than deg (angle and area weighted)"""
    import numba as nb
    n,a=fnormal(v,f); order=np.argsort(f.reshape(-1),kind='stable'); start=np.searchsorted(f.reshape(-1)[order],np.arange(len(v)+1)); e=[v[f[:,(k+1)%3]]-v[f[:,k]] for k in range(3)]
    ang=np.stack([np.arccos(np.clip(-(e[k]*e[(k+2)%3]).sum(1)/np.maximum(np.linalg.norm(e[k],axis=1)*np.linalg.norm(e[(k+2)%3],axis=1),1e-20),-1,1)) for k in range(3)],1); w=ang*np.sqrt(a+1e-14)[:,None]
    return _cn(f.astype(np.int64),n,w,order.astype(np.int64),start.astype(np.int64),np.cos(np.radians(deg)))
def lnormals(v,f,deg=58):
    """corner normals by smoothing groups: corners that touch over soft edges share one normal, so few points have to be doubled"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n,a=fnormal(v,f); m=len(f); e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); c0=np.concatenate([np.arange(m)*3+k for k in range(3)]); c1=np.concatenate([np.arange(m)*3+(k+1)%3 for k in range(3)]); t=np.tile(np.arange(m),3)
    sw=e[:,0]>e[:,1]; lo=np.where(sw,e[:,1],e[:,0]); hi=np.where(sw,e[:,0],e[:,1]); A=np.where(sw,c1,c0); B=np.where(sw,c0,c1); key=lo*len(v)+hi; o=np.argsort(key,kind='stable'); same=key[o][1:]==key[o][:-1]; i,j=o[:-1][same],o[1:][same]; ok=(n[t[i]]*n[t[j]]).sum(1)>np.cos(np.radians(deg)); i,j=i[ok],j[ok]
    r=np.r_[A[i],B[i]]; q=np.r_[A[j],B[j]]; _,g=connected_components(coo_matrix((np.ones(len(r),np.int8),(r,q)),shape=(3*m,3*m)),directed=False)
    ed=[v[f[:,(k+1)%3]]-v[f[:,k]] for k in range(3)]; ang=np.stack([np.arccos(np.clip(-(ed[k]*ed[(k+2)%3]).sum(1)/np.maximum(np.linalg.norm(ed[k],axis=1)*np.linalg.norm(ed[(k+2)%3],axis=1),1e-20),-1,1)) for k in range(3)],1); w=(ang*np.sqrt(a+1e-14)[:,None]).reshape(-1)
    N=np.zeros((g.max()+1,3)); nn=np.repeat(n,3,0)*w[:,None]
    for k in range(3): N[:,k]=np.bincount(g,nn[:,k],len(N))
    l=np.linalg.norm(N,axis=1); N=N/np.maximum(l,1e-12)[:,None]; out=N[g]; bad=l[g]<1e-10; out[bad]=np.repeat(n,3,0)[bad]; flip=(out*np.repeat(n,3,0)).sum(1)<.12; out[flip]=np.repeat(n,3,0)[flip]; return out.reshape(-1,3,3)
import numba as nb
@nb.njit(cache=False)
def _cn(f,n,w,order,start,c):
    out=np.zeros((len(f),3,3))
    for t in range(len(f)):
        for k in range(3):
            v=f[t,k]; x=y=z=0.
            for j in range(start[v],start[v+1]):
                q=order[j]//3; d=n[q,0]*n[t,0]+n[q,1]*n[t,1]+n[q,2]*n[t,2]
                if d>=c: g=w[q,order[j]%3]; x+=n[q,0]*g; y+=n[q,1]*g; z+=n[q,2]*g
            l=(x*x+y*y+z*z)**.5
            if l>1e-12: out[t,k,0]=x/l; out[t,k,1]=y/l; out[t,k,2]=z/l
            else: out[t,k]=n[t]
    return out

# ---- makers' model files (MJCF): body tree, where each mesh sits
def mjcf(path,xml):
    root=ET.parse(DL+path+'/'+xml).getroot(); comp=root.find('compiler').attrib; md=comp.get('meshdir',comp.get('assetdir','')); rad=comp.get('angle')=='radian'; seq=comp.get('eulerseq','xyz'); files={}
    for m in root.iter('mesh'):
        if m.get('file'): files[m.get('name') or os.path.basename(m.get('file')).rsplit('.',1)[0]]=(os.path.join(DL+path,md,m.get('file')),nums(m.get('scale','1 1 1')))
    dq={}
    def defs(d,inh):
        g=d.find('geom'); q=dict(inh); q.update(g.attrib if g is not None else {}); dq[d.get('class','main')]=q
        for c in d.findall('default'): defs(c,q)
    for d in root.findall('default'): defs(d,{})
    def pose(e,base={}):
        a={**base,**e.attrib}; R=np.eye(3)
        if 'quat' in a: R=quat(nums(a['quat']))
        elif 'euler' in a:
            for ch,t in zip(seq,nums(a['euler'])): R=R@axis([ch=='x',ch=='y',ch=='z'],t if rad else np.radians(t))
        return M(R,nums(a.get('pos','0 0 0')))
    out=[];tree={}
    def walk(e,m,body,cls):
        for c in e:
            if c.tag=='body':
                w=m@pose(c); n=c.get('name'); tree[n]=dict(parent=body,m=w,joints=[(j.get('name'),nums(j.get('axis','0 0 1')),nums(j.get('range','0 0'))) for j in c.findall('joint')]); walk(c,w,n,c.get('childclass',cls))
            elif c.tag=='frame': walk(c,m@pose(c),body,cls)
            elif c.tag=='geom' and c.get('mesh'): out.append(dict(body=body,mesh=c.get('mesh'),cls=c.get('class',''),mat=c.get('material',''),m=m@pose(c,dq.get(c.get('class',cls or ''),{}) and {k:v for k,v in dq.get(c.get('class',cls or ''),{}).items() if k in('quat','pos','euler')})))
    walk(root.find('worldbody'),np.eye(4),None,None); return out,tree,files

# ---- rays
class Rays:
    def __init__(s,v,f):
        from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
        s.v=v.astype(np.float32); s.f=f.astype(np.int32); s.scene=rs.EmbreeScene(); s.mesh=TriangleMesh(s.scene,s.v,s.f)
    def hit(s,o,d,far=None):
        """first hit: triangle id (or -1), distance, u, v"""
        n=len(o); T=np.full(n,-1,np.int64); D=np.full(n,1e9); U=np.zeros(n); Vv=np.zeros(n)
        for a in range(0,n,400000):
            b=min(n,a+400000); r=s.scene.run(o[a:b].astype(np.float32),d[a:b].astype(np.float32),output=1) if far is None else s.scene.run(o[a:b].astype(np.float32),d[a:b].astype(np.float32),dists=far[a:b].astype(np.float32),output=1)
            T[a:b]=r['primID']; ok=r['primID']>=0; D[a:b]=np.where(ok,r['tfar'],1e9); U[a:b]=r['u']; Vv[a:b]=r['v']
        return T,D,U,Vv
def hemi(n,seed=1):
    r=np.random.default_rng(seed); u=r.random(n); a=2*np.pi*(np.arange(n)*.61803399%1); s=np.sqrt(u); return np.stack([s*np.cos(a),s*np.sin(a),np.sqrt(1-u)],1)
def frame(n):
    a=np.where(np.abs(n[:,:1])<.9,[[1.,0,0]],[[0,1.,0]]); t=np.cross(n,a); t/=np.linalg.norm(t,axis=1)[:,None]; return t,np.cross(n,t)

# ---- quick picture of triangles with colours (clay look: sun, sky, contact shade)
def shot(path,v,f,col=None,eye=(1.8,1.5,-2.4),at=(0,.85,0),fov=32,w=700,h=900,ao=10,deg=35,rough=None,nor=None,ground=True,colfn=None,sun=(-.75,.55,-.55)):
    from PIL import Image
    v=np.asarray(v,float); n0=len(f); C=np.full((n0,3),.55) if col is None else np.asarray(col,float)
    N=cnormals(v,f,deg) if nor is None else nor
    if ground: g=np.array([[-9,0,-9],[9,0,-9],[9,0,9],[-9,0,9]],float); k=len(v); v=np.r_[v,g]; f=np.r_[f,[[k,k+2,k+1],[k,k+3,k+2]]]; C=np.r_[C,[[.20,.17,.13]]*2]; N=np.r_[N,np.tile([0,1.,0],(2,3,1))]
    R=Rays(v,f); eye=np.array(eye,float); z=np.array(at,float)-eye; z/=np.linalg.norm(z); x=np.cross(z,[0,1,0]); x/=np.linalg.norm(x); y=np.cross(x,z); s=np.tan(np.radians(fov)/2); ss=2; W2,H2=w*ss,h*ss
    px,py=np.meshgrid((np.arange(W2)+.5)/W2*2-1,1-(np.arange(H2)+.5)/H2*2); d=z+(px[...,None]*x*w/h+py[...,None]*y)*s; d=d.reshape(-1,3); d/=np.linalg.norm(d,axis=1)[:,None]; o=np.broadcast_to(eye,d.shape)
    T,D,U,Vv=R.hit(o,d); img=np.zeros((len(d),3))+np.array([.62,.68,.74]); k=np.flatnonzero(T>=0); t=T[k]; b=np.stack([1-U[k]-Vv[k],U[k],Vv[k]],1); n=(N[t]*b[...,None]).sum(1); n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]; back=(n*d[k]).sum(1)>0; n[back]*=-1; p=eye+d[k]*D[k,None]; ro=np.full(len(k),.55); 
    c=C[t]
    if colfn is not None:
        m=t<n0; r=colfn(t[m],b[m],n[m],p[m]); c=c.copy(); c[m]=r[0]; ro[m]=r[1]; n[m]=r[2]
    po=p+n*4e-4; L=np.array(sun,float); L/=np.linalg.norm(L); sh=R.hit(po,np.broadcast_to(L,po.shape))[0]<0; ndl=np.clip((n*L).sum(1),0,1)*sh; tt,bb=frame(n); amb=np.zeros((len(k),3)); hs=hemi(ao,3)
    rng=np.random.default_rng(5); rot=rng.random(len(k))*6.283
    for q in hs:
        cx=q[0]*np.cos(rot)-q[1]*np.sin(rot); cy=q[0]*np.sin(rot)+q[1]*np.cos(rot); dd=tt*cx[:,None]+bb*cy[:,None]+n*q[2]; free=R.hit(po,dd)[0]<0; up=dd[:,1:2]*.5+.5; amb+=free[:,None]*(np.array([.16,.13,.10])*(1-up)+np.array([.62,.75,.95])*up)
    amb/=ao; H=L-d[k]; H/=np.linalg.norm(H,axis=1)[:,None]; e=2/np.maximum(ro,.08)**4-2; spec=np.clip((n*H).sum(1),0,1)**e*(e+8)/60*ndl; fr=.04+.5*(1-np.clip(-(n*d[k]).sum(1),0,1))**5; rd=d[k]-2*(n*d[k]).sum(1)[:,None]*n; sky=np.where(rd[:,1:2]>0,[[.6,.7,.85]],[[.15,.12,.1]])
    img[k]=c*(ndl[:,None]*np.array([2.6,2.2,1.7])+amb*.9)+spec[:,None]*.5+sky*(fr*(1-ro)**2)[:,None]*.8
    img=img*.8; img=np.clip((img*(2.51*img+.03))/(img*(2.43*img+.59)+.14),0,1)**(1/2.2); img=img.reshape(H2,W2,3).reshape(h,ss,w,ss,3).mean((1,3)); Image.fromarray((img*255).astype(np.uint8)).save(path,quality=90)
