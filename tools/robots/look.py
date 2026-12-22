# quick clay pictures of pieces in their places, coloured by material
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *
PAL={'shell':(.33,.36,.28),'frame':(.10,.10,.11),'alu':(.52,.52,.53),'steel':(.45,.45,.46),'black':(.045,.045,.05),'rubber':(.04,.04,.04),'nylon':(.075,.075,.08),'glass':(.012,.012,.02),'cable':(.03,.03,.03),'accent':(.85,.25,.03),'battery':(.16,.17,.18),'lamp':(.2,1.2,.5),'vest':(.65,.85,.05),'canvas':(.36,.24,.12),'tape':(.7,.7,.72),'wool':(.95,.25,.02),'copper':(.6,.3,.15),'screen':(.1,.3,.5),'wood':(.45,.30,.17),'tarp':(.07,.17,.42),'shell2':(.20,.22,.19),'white':(.8,.8,.78),'carbon':(.05,.05,.055),'label':(.8,.78,.6),'brown':(.25,.15,.08),'glow':(1.2,1.,.7),'fabric':(.10,.11,.10),'galv':(.5,.52,.54),'foam':(.06,.06,.065),'red':(.6,.05,.04),'skin':(.5,.3,.2),'paper':(.75,.72,.62)}
COL=np.zeros((40,3)); 
for k,c in PAL.items(): COL[MAT[k]]=c
def world(p,hide=()):
    P=[];K=[]
    for q in p:
        if q['name'] in hide: continue
        for b,T in q['place']:
            v=q['v']@T[:3,:3].T+T[:3,3]; P.append((v,q['f'][:,::-1] if np.linalg.det(T[:3,:3])<0 else q['f'])); K.append(COL[q['m']])
    v,f=join(P); return v,f,np.concatenate(K)
def show(p,name,views,hide=(),w=640,h=800,ground=True,cols=4,ao=8):
    v,f,c=world(p,hide); print(name,'high',len(f),'target low',sum(q['tris']*len(q['place']) for q in p)); fs=[]
    from PIL import Image
    for i,(e,a,fov) in enumerate(views): fn=W+f'out/{name}{i}.jpg'; shot(fn,v,f,c,eye=e,at=a,fov=fov,w=w,h=h,ao=ao,ground=ground); fs.append(Image.open(fn))
    r=-(-len(fs)//cols); S=Image.new('RGB',(w*min(cols,len(fs)),h*r)); [S.paste(x,(k%cols*w,k//cols*h)) for k,x in enumerate(fs)]; S.save(W+f'out/{name}.jpg',quality=88)
