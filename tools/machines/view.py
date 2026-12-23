# clay and colour previews of a machine at rest: NH=... python view.py biped out.jpg  (drawn on the processor)
from cadin import *; import importlib; from PIL import Image; from mats import colour
def world(P,hide=()):
    V=[];F=[];C=[];N=[];n=0
    for q in P:
        if q['name'].split('/')[1] in hide: continue
        cn=q.get('n'); cn=soft(q['v'],q['f']) if cn is None else cn
        for b,T in q['place']:
            v=q['v']@T[:3,:3].T+T[:3,3]; nn=cn@T[:3,:3].T; f=q['f']
            if np.linalg.det(T[:3,:3])<0: f=f[:,::-1]; nn=nn[:,::-1]
            V.append(v); F.append(f+n); n+=len(v); C.append(colour(q['m'])); N.append(nn)
    return np.concatenate(V),np.concatenate(F),np.concatenate(C),np.concatenate(N)
def soft(v,f,deg=50):
    """normals of our own solids: soft over broken edges, the large face wins"""
    w,g=weld(v,f,1e-6); n,a=fnormal(w,g); from collections import defaultdict; m=len(g); order=np.argsort(g.reshape(-1),kind='stable'); start=np.searchsorted(g.reshape(-1)[order],np.arange(len(w)+1)); import common; return common._cn(g.astype(np.int64),n,np.repeat(a[:,None],3,1),order.astype(np.int64),start.astype(np.int64),np.cos(np.radians(deg)))
def sheet(P,out,views,w=520,h=640,cols=4,hide=(),ao=6,**k):
    v,f,c,n=world(P,hide); print(out,'triangles',len(f),flush=True); ims=[]
    for e,a,fov in views: shot(OUTW+'v.jpg',v,f,c,eye=e,at=a,fov=fov,w=w,h=h,ao=ao,nor=n,**k); ims.append(Image.open(OUTW+'v.jpg').copy())
    r=-(-len(ims)//cols); S=Image.new('RGB',(w*min(cols,len(ims)),h*r)); [S.paste(m,(w*(i%cols),h*(i//cols))) for i,m in enumerate(ims)]; S.save(OUTW+out,quality=88)
VIEWS=dict(mule=[((2.0,1.6,-2.6),(0,.62,0),34),((-2.1,1.6,2.5),(0,.62,0),34),((-.75,1.50,-.75),(.05,1.12,.2),34),((-.9,1.45,1.35),(0,.90,.45),34),((.9,1.35,-1.1),(.05,.85,-.2),40),((.75,.75,-1.6),(.1,.52,-.70),30)],
 hunter=[((.42,.30,-.62),(0,.0,0),32),((-.45,.34,.55),(0,.0,0),32),((.14,.02,-.30),(0,-.02,-.05),34),((.05,.75,.02),(0,0,0),34)],fibre=[((.48,.32,-.66),(0,.0,0),32),((-.50,.30,.60),(0,.0,0),32),((.14,.10,-.34),(0,.04,-.05),34),((.05,.80,.02),(0,0,0),34)],hound=[((1.35,1.15,-1.75),(0,.50,-.05),34),((-1.4,1.25,1.7),(0,.50,0),34),((.42,.92,-1.15),(0,.74,-.47),26),((.75,1.10,.75),(0,.76,.02),30),((.95,.45,-.95),(.23,.36,-.40),24),((-.1,1.25,-.75),(0,.77,-.15),26)],biped=[((-1.2,1.35,-2.5),(0,.92,0),38),((1.5,1.6,2.2),(0,.92,0),38),((-.28,1.78,-.62),(0,1.62,-.02),34),((.55,1.62,.85),(.02,1.36,.08),34),((-.55,1.40,-.85),(-.05,1.25,0),36),((.62,.98,-.35),(.235,.80,.03),24),((-.7,.55,-.9),(-.05,.35,.02),34),((-.95,.75,.7),(-.08,.72,.02),36)])
if __name__=='__main__':
    t=sys.argv[1]; P=importlib.import_module(t).pieces(); tr={}; ONLY=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 and sys.argv[3][0].isdigit() else None
    for q in P: tr[q['name']]=tr.get(q['name'],0)+len(q['f'])*len(q['place'])
    print(sum(tr.values()),{k.split('/')[1]:v for k,v in tr.items()}); import pickle; pickle.dump(P,open(OUTW+t+'.pkl','wb')); 'dry' in sys.argv and sys.exit(); sheet(P,(sys.argv[2] if len(sys.argv)>2 and sys.argv[2].endswith('.jpg') else t+'.jpg'),VIEWS[t] if ONLY is None else [VIEWS[t][i] for i in ONLY],hide=('inside',) if 'open' not in sys.argv else ('cover','plate'))
