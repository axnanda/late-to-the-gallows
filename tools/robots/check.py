# Quick ray-traced look at the low-poly machines with their baked pages, without a browser.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *; import pickle, os
from PIL import Image
def view(name,parts,views,N=2048,hide=(),w=640,h=800,cols=3,ao=8,liv=((.33,.36,.25),(.10,.105,.10))):
    A=pickle.load(open(W+'out/low.pkl','rb')); Z={}; V=[];F=[];UV=[];PG=[];FL=[];o=0; NN=[]
    for q in A[parts]:
        if q['name'].split('/')[1] in hide: continue
        for b,Tm in q['place']:
            v=q['lv'][q['um']]@Tm[:3,:3].T+Tm[:3,3]; f=q['uf']; fl=np.linalg.det(Tm[:3,:3])<0; n0=lnormals(q['lv'],q['um'][f],58)@Tm[:3,:3].T; f2=f[:,::-1] if fl else f; n0=n0[:,::-1] if fl else n0; V.append(v);F.append(f2+o);o+=len(v);UV.append(q['uv']);PG.append(np.full(len(f),q['page']));NN.append(n0); FL.append(np.full(len(f),fl))
    V,F,UV,PG,NN,FL=[np.concatenate(x) for x in(V,F,UV,PG,NN,FL)]
    for g in np.unique(PG): Z[g]={k:x for k,x in np.load(W+f'out/page{g}_{N}.npz').items()}
    liv=np.array(liv)
    def colfn(t,b,n,p):
        uv=(UV[F[t]]*b[...,None]).sum(1); X=np.clip((uv[:,0]*N).astype(int),0,N-1); Y=np.clip((uv[:,1]*N).astype(int),0,N-1); c=np.zeros((len(t),3)); r=np.zeros(len(t)); m=n.copy()
        for g in Z:
            k=PG[t]==g; z=Z[g]; x0=z['T0'][Y[k],X[k]]/65535.; x1=z['T1'][Y[k],X[k]]/255.; x2=z['T2'][Y[k],X[k]]/255.; a=ss_(.6,.9,x2[:,2])[:,None]; b2=ss_(.1,.4,x2[:,2])[:,None]*(1-a); col=x0*(1+(liv[0]-1)*a)*(1+(liv[1]-1)*b2); c[k]=col*x2[:,:1]*(1-.35*x2[:,1:2]); r[k]=x1[:,2]
            f=F[t[k]]; e1=V[f[:,1]]-V[f[:,0]]; e2=V[f[:,2]]-V[f[:,0]]; du=UV[f[:,1]]-UV[f[:,0]]; dv=UV[f[:,2]]-UV[f[:,0]]; G=np.cross(e1,e2); g2=np.maximum((G*G).sum(1),1e-24)[:,None]; c1=np.cross(e2,G)/g2; c2=np.cross(G,e1)/g2; nn=n[k]; Gu=c1*du[:,:1]+c2*dv[:,:1]; Gv=c1*du[:,1:]+c2*dv[:,1:]; Gu-=nn*(Gu*nn).sum(1)[:,None]; Gv-=nn*(Gv*nn).sum(1)[:,None]; s=1/np.sqrt(np.maximum(np.maximum((Gu*Gu).sum(1),(Gv*Gv).sum(1)),1e-24))[:,None]; xy=x1[:,:2]*2-1; zz=np.sqrt(np.clip(1-(xy**2).sum(1),0.05,1)); q=Gu*s*xy[:,:1]+Gv*s*xy[:,1:]+nn*zz[:,None]; m[k]=q/np.linalg.norm(q,axis=1)[:,None]
        return c,np.clip(r,.06,1),m
    fs=[]
    for i,(e,a,fov) in enumerate(views): fn=W+f'out/{name}{i}.jpg'; shot(fn,V,F,None,eye=e,at=a,fov=fov,w=w,h=h,ao=ao,nor=NN,colfn=colfn); fs.append(Image.open(fn))
    r=-(-len(fs)//cols); S=Image.new('RGB',(w*min(cols,len(fs)),h*r)); [S.paste(x,(k%cols*w,k//cols*h)) for k,x in enumerate(fs)]; S.save(W+f'out/{name}.jpg',quality=88); print(name,len(F))
ss_=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
VIEWS=dict(biped=[((1.1,1.5,-2.3),(0,.93,0),44),((-1.3,1.5,2.0),(0,.93,0),44),((.35,1.6,-.95),(0,1.42,0),42)],hound=[((1.2,1.1,-1.5),(0,.5,0),42),((-1.3,1.2,1.3),(0,.5,0),42),((.3,1.05,-1.25),(0,.72,-.45),32)],mule=[((1.9,1.5,-2.0),(0,.65,0),42),((-1.9,1.5,2.2),(0,.65,0),42),((1.2,1.4,-.7),(.1,.95,.2),40)],hunter=[((.45,.35,-.5),(0,0,0),36),((-.4,.3,.5),(0,0,0),36)],fibre=[((.45,.35,-.5),(0,0,0),36),((-.4,.3,.5),(0,0,0),36)],dock=[((1.9,1.7,-2.2),(0,.72,.1),40),((.4,1.3,-.8),(0,.85,.7),44)],rig=[((1.7,1.75,1.3),(0,.62,-.35),40),((.35,1.45,.55),(.05,.85,-.75),48),((.5,1.6,-.7),(0,1.0,-.1),44)])
if __name__=='__main__':
    N=int(os.environ.get('BAKE','2048')); k=sys.argv[1]; view('ck_'+k,k,VIEWS[k],N,tuple(sys.argv[2].split(',')) if len(sys.argv)>2 else (),h=700 if k!='biped' else 860)
