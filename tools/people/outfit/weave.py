# the small tiling structure of each cloth: R nx, G ny (image down), B height
from cloths import *
N_=512
def tileable(im,n=1024,f=160,o=(200,300)):
    a=im[o[0]:o[0]+n+f,o[1]:o[1]+n+f].astype(np.float32); w=np.linspace(0,1,f)[:,None,None]; a[:f]=a[:f]*w+a[n:n+f]*(1-w); a=a[:n]; w=w.reshape(1,f,1); a[:,:f]=a[:,:f]*w+a[:,n:n+f]*(1-w); return a[:,:n]
def from_scan(name,k=1.,n=1024):
    nm=cv2.imread(f'{DL}/ph/{name}_nor_gl_2k.jpg')[...,::-1].astype(np.float32)/127.5-1; d=cv2.imread(f'{DL}/ph/{name}_Displacement_2k.jpg'); d=(d[...,0] if d is not None else np.full(nm.shape[:2],128)).astype(np.float32)/255; c=cv2.imread(f'{DL}/ph/{name}_Diffuse_2k.jpg').astype(np.float32).mean(-1); c=c/cv2.GaussianBlur(c,(0,0),40); a=tileable(np.dstack([nm[...,0],-nm[...,1],c]),n); a=cv2.resize(a,(N_,N_),interpolation=cv2.INTER_AREA); a[...,:2]-=a[...,:2].mean((0,1)); a[...,:2]*=k; return a
def from_height(h,px,k=1.):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*px); gy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*px); l=np.sqrt(1+gx*gx+gy*gy); hh=(h-h.mean())/max(h.std(),1e-9); return np.dstack([-gx/l*k,-gy/l*k,1+hh*.10])
g=np.arange(N_); X_,Y_=np.meshgrid(g,g); T=.135; px=T/N_; u,v=X_*px,Y_*px; tor=lambda f,o,s:_tor(f,o,s)
def _tor(f,o,s): # noise that repeats: walk round two circles is 4D, so blend four copies instead
    a=noise(np.stack([u*f,v*f,0*u],-1),1,o,s); b_=noise(np.stack([(u-T)*f,v*f,0*u],-1),1,o,s); c=noise(np.stack([u*f,(v-T)*f,0*u],-1),1,o,s); d=noise(np.stack([(u-T)*f,(v-T)*f,0*u],-1),1,o,s); x,y=u/T,v/T; return (a*(1-x)+b_*x)*(1-y)+(c*(1-x)+d*x)*y
L=[]; L.append(from_scan('denim_fabric_05',1.2)); L.append(from_scan('caban',1.25)); n_=108; s_=2*np.pi*n_/T; L.append(from_height(.10*mm*np.sin(u*s_)*np.sin(v*s_)+.03*mm*tor(1500,2,3),px)); L.append(from_scan('brown_leather',1.0,1300)); L.append(from_scan('bi_stretch',1.1,1024))
fz=tor(700,3,5); fz2=noise(np.stack([u*0+np.sin(2*np.pi*u/T)*40,v*2600,np.cos(2*np.pi*u/T)*40],-1),1,2,8); L.append(from_height(.10*mm*fz+.05*mm*fz2,px)); L.append(from_scan('terlenka',1.3)); 
w1,w2=worley(np.stack([u,v,0*u],-1),1100,3); c=np.clip((w2-w1)*2.2,0,1); L.append(from_height(.030*mm*c+.03*mm*tor(420,3,4),px)); L.append(from_height(.05*mm*tor(1100,2,9)+.04*mm*tor(260,3,2),px))
A_=np.concatenate(L); im=np.dstack([A_[...,0]*.5+.5,A_[...,1]*.5+.5,np.clip(A_[...,2]*.5,0,1)]); im=(np.clip(im,0,1)*255+.5).astype(np.uint8); Image.fromarray(im).save(W+'/weave.png'); out='assets/models/you/weave.avif'; Image.fromarray(im).save(out,quality=68,subsampling='4:4:4',speed=6); print(os.path.getsize(out)//1024,'KB',[l[...,:2].std().round(3) for l in L])
Image.fromarray(np.concatenate([im[i*512:(i+1)*512] for i in range(9)],1)).resize((2304,256)).save(ROOT+'/hero/out/weave.jpg')
