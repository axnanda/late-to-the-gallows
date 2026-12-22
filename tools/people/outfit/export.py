# export.py <piece> [qc] [qn] [normal scale] : work/<piece>_L.npz + pictures -> one file the game loads
import sys,os,json,subprocess,struct,io; import numpy as np; from PIL import Image
W=os.path.dirname(os.path.abspath(__file__))+'/../work'; ROOT=os.path.abspath(W+'/../..'); OUT=os.environ.get('OUT','assets/models/you'); os.makedirs(OUT,exist_ok=True)
n=sys.argv[1]; qc=int(sys.argv[2]) if len(sys.argv)>2 else 62; qn=int(sys.argv[3]) if len(sys.argv)>3 else 66; ns=float(sys.argv[4]) if len(sys.argv)>4 else 1.
d=np.load(f'{W}/{n}_L.npz'); V=d['v']; N=d['n']; w=d['w'].astype(float); uv=d['uv']; size=d['size']; lods=[d[f'lod{i}'] for i in range(3)]; nv=len(V)
TIGHT={'head-beanie':(.94,.95,1),'head-boonie':(.93,.94,1),'head-headset':(.90,.93,1),'head-helmet':(.95,.96,1),'head-rig':(.85,.93,.97)}.get(n) # hats were cut on a head that wore a cap: bring them down to the bare one
if TIGHT: s_=np.array(TIGHT); c_=np.array([0,.012,1.70]); V=c_+(V-c_)*s_; N=N/s_; N=N/np.linalg.norm(N,axis=1,keepdims=True)
i4=np.argsort(-w,1)[:,:4]; w4=np.take_along_axis(w,i4,1); w4/=w4.sum(1,keepdims=True); q=np.floor(w4*255).astype(int); q[:,0]+=255-q.sum(1); i4=np.where(q>0,i4,0)
SC=1.3; P=np.clip(np.round((V[:,[0,2,1]]*[1,1,-1]-[0,1,0])/SC*32767),-32767,32767).astype(np.int16); NN=N[:,[0,2,1]]*[1,1,-1]; NN=NN/np.maximum(np.linalg.norm(NN,axis=1,keepdims=True),1e-9); NN=np.round(NN*127).astype(np.int8)
# blender (x, y ahead, z up) -> game (x, y up, -z ahead) keeps the winding: (x,y,z)->(x,z,-y) is a rotation
U=np.round(np.clip(uv,0,1)*65535).astype(np.uint16); part=np.c_[np.round(d['skin']*255),np.round(d['eye']*255) if 'eye' in d else np.where(d['flag']>0,255,0) if 'flag' in d else np.zeros(nv),d['detail'],np.clip(np.round(d['dens']/20),1,255)].astype(np.uint8)
if n.startswith('top-'): # the collar is marked like a hat: not drawn for the one who wears it
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    _,inv=np.unique(np.round(V*1e4).astype(int),axis=0,return_inverse=True); inv=inv.ravel(); fw=inv[lods[0]]; e=np.concatenate([fw[:,[0,1]],fw[:,[1,2]]]); k,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(inv.max()+1,)*2),directed=False); l=l[inv]; hi=np.full(k,-9.); lo=np.full(k,9.); np.maximum.at(hi,l,V[:,2]); np.minimum.at(lo,l,V[:,2]); co=((hi>1.54)&(lo>1.35))[l]; part[co,1]=100; print('collar',int(co.sum()))
f=f'{W}/{n}.x'; np.c_[P,np.zeros(nv,np.int16)].astype(np.int16).tofile(f+'p'); np.c_[NN,np.zeros(nv,np.int8)].astype(np.int8).tofile(f+'n'); U.tofile(f+'u'); i4.astype(np.uint8).tofile(f+'i'); q.astype(np.uint8).tofile(f+'w'); part.tofile(f+'t'); np.concatenate([l.ravel() for l in lods]).astype(np.uint32).tofile(f+'x')
r=subprocess.run(['node',os.path.dirname(os.path.abspath(__file__))+'/enc.mjs',ROOT+'/npm/node_modules',f,str(nv),*[str(l.size) for l in lods]],capture_output=True,text=True); assert r.returncode==0,r.stderr
H=json.loads(r.stdout); blob=open(f+'z','rb').read()
def pic(im,ql): b=io.BytesIO(); im.save(b,'AVIF',quality=ql,subsampling='4:4:4' if ql==qn else '4:2:0',speed=7); return b.getvalue()
c=Image.open(f'{W}/{n}_c.png').convert('RGB'); m=Image.open(f'{W}/{n}_n.png').convert('RGB'); 
if ns!=1: m=m.resize((int(m.size[0]*ns),int(m.size[1]*ns)),Image.BOX)
sc=float(os.environ.get('SC','1'))
if sc!=1: c,m=[x.resize((int(round(x.size[0]*sc/4)*4),int(round(x.size[1]*sc/4)*4)),Image.LANCZOS) for x in(c,m)]
cb,nb=pic(c,qc),pic(m,qn); pad=lambda b:b+b'\0'*(-len(b)%4); H.update(size=[int(size[0]),int(size[1])],scale=SC,color=[len(blob),len(cb)]); blob=pad(blob+b''); H['color']=[len(blob),len(cb)]; blob=pad(blob+cb); H['normal']=[len(blob),len(nb)]; blob+=nb
if n.startswith(('vest-','pack-')): # how far the jacket it was cut on stands out from the body, by direction and height (same sums as girth() in people-outfit.js)
    t=np.load(f'{W}/top-canvas_L.npz'); X=t['v'][:,[0,2,1]]*[1,1,-1]; ww=t['w'].astype(float); ii=np.argsort(-ww,1)[:,:4]; w4=np.take_along_axis(ww,ii,1); w4/=w4.sum(1,keepdims=True); arm=np.where(((ii>6)&(ii<14)&(ii!=10))|(ii>26),w4,0).sum(1); X=X[arm<=110/255]; GA,GR=48,26; x,y,z=X.T; cy=np.minimum(y,1.36); dy=y-cy; dz=z-.012; hh=np.hypot(x,dz); r=np.hypot(hh,dy); a=(np.arctan2(x,-dz)/(2*np.pi)+.5)*GA; v=np.clip(np.where(y<=1.36,(y-.84)/.04,13+np.arctan2(dy,hh)/(np.pi/2)*12),0,GR-1.01); M=np.zeros((GR,GA)); np.maximum.at(M,(np.floor(v).astype(int),np.floor(a).astype(int)%GA),r)
    for _ in range(40):
        if (M>0).all(): break
        S_=np.zeros_like(M); C=np.zeros_like(M)
        for dr,da in((0,1),(0,-1),(1,0),(-1,0)): q=np.roll(M,-da,1); q=q[np.clip(np.arange(GR)+dr,0,GR-1)]; S_+=q; C+=q>0
        M=np.where((M==0)&(C>0),S_/np.maximum(C,1),M)
    H['girth']=np.round(M*1000).astype(int).ravel().tolist()
g=f'{W}/{n}.groups'; 
if os.path.exists(g): H['groups']=json.load(open(g))
h=json.dumps(H,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(f'{OUT}/{n}.bin','wb').write(struct.pack('<I',len(h))+h+blob); print(n,nv,[len(l) for l in lods],'mesh',H['color'][0]//1024,'KB colour',len(cb)//1024,'KB normal',len(nb)//1024,'KB total',os.path.getsize(f'{OUT}/{n}.bin')//1024,'KB')
[os.remove(f+k) for k in 'pnuiwtxz']
