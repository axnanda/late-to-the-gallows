# topp.py <name> : paint and finish a top. The picture is painted in strips, so that it needs little memory
import sys,pickle,gc,resource; sys.path.insert(0,sys.path[0]); from cloths import *; from fit import sdbox, button
name=sys.argv[1]; reset(); Z=pickle.load(open(f'{W}/tp_{name}.pkl','rb')); P,CF,b0,sl,idx,extra,sden=(Z[k] for k in('P','CF','b0','sl','idx','extra','sden')); B=base(); b=B['bones']; no=sum(len(q['v']) for q in P.parts[1:]); pad0=lambda a:np.concatenate([a,np.zeros((no,)+a.shape[1:])])
P.gU=P.gU.astype(np.float32); P.gV=P.gV.astype(np.float32); P.N=P.N.astype(np.float32); P.part=P.part.astype(np.int16); P.ix=P.ix.astype(np.int16)
F_=dict(pb=P.feat(pad0(b0[idx])),sm=P.feat(pad0(sl[idx])),cvf=P.feat(pad0(convex(Z['V'],Z['F'],14)[idx])),cvl=P.feat(pad0(convex(Z['V'],Z['F'],90)[idx])),hemf=P.feat(pad0((np.arange(len(idx))>=len(b0)).astype(float)))); gc.collect()
ENDS={}; v_=b0[idx[:len(b0)]]; q_=sl[idx[:len(b0)]]
for s,g in(('R',1),('L',-1)): # where each sleeve ends, from the points of the cloth
    S0,E,H=(b[s+k] for k in('_UpperArm','_Forearm','_Hand')); d=(H-E)/np.linalg.norm(H-E); u=(E-S0)/np.linalg.norm(E-S0); x=v_[q_*g>.5]; ENDS[s]=float(np.where((x-E)@d>0,(x-H)@-d,np.linalg.norm(H-E)+(x-E)@-u).min())
print('sleeve ends',ENDS); HT,WD=P.tid.shape; COL,HH,RR=np.zeros((HT,WD,3),np.float32),np.zeros((HT,WD),np.float32),np.zeros((HT,WD),np.float32); code=compile(open(os.path.dirname(os.path.abspath(__file__))+'/topp_paint.py').read(),'topp_paint.py','exec'); n_=[0]
def LC(): n_[0]+=1; return n_[0]*13%97
TILE={}
def light_scan(cl,name_,uv,size,m='Diffuse'): # the same as scan() and rel(), but only the brightness, read once, against the average of the whole scan
    if (name_,m) not in TILE:
        im=cv2.imread(f'{DL}/ph/{name_}_{m}_2k.jpg',cv2.IMREAD_UNCHANGED); 
        if m=='Diffuse': t_=lin(np.arange(256,dtype=np.float32)/255).astype(np.float32); l_=(t_*.0722)[im[...,0]]+(t_*.7152)[im[...,1]]+(t_*.2126)[im[...,2]]; im=l_/l_.mean()
        else: im=(im if im.ndim==2 else im[...,2]).astype(np.float32)/255
        TILE[name_,m]=im
    im=TILE[name_,m]; q=(uv/size)%1; return cv2.remap(im,(q[...,0]*im.shape[1]).astype(np.float32),(q[...,1]*im.shape[0]).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
import cloths; cloths.scan=lambda *a,**k:light_scan(cloths,*a,**k); cloths.rel=lambda l:l
STEP=192
for y0 in range(0,HT,STEP):
    c_=slice(y0,y0+STEP); n_[0]=0; G_=dict(globals()); G_.update(p=P.P[c_],N=P.N[c_],uv=P.uvmap[c_],PART=P.part[c_],AO=P.ao[c_],sh=P.part[c_]==0,**{k:F_[k][c_] for k in F_}); exec(code,G_); COL[c_],HH[c_],RR[c_]=G_['col'],G_['h'],G_['r']; G_=None; gc.collect()
print('painted, most memory so far',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss//1024,'MB')
del F_,P.P,P.uvmap,P.ao,P.part; Z=None; gc.collect()
P.finish(COL,HH,RR,26000,lods=(.30,.075),err=(.0035,.014,.04)); json.dump(dict(ppm=float(P.ppm)),open(f'{W}/top-{name}.meta','w'))
print('most memory',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss//1024,'MB')
